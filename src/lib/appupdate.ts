/**
 * Keeps the installed app (e.g. on an iPhone home screen) on the latest version.
 *
 * The service worker downloads a new version in the background, but the page already open keeps
 * running the old one until it reloads, and reopening a home-screen app usually brings that same
 * page back. So: look for a new version whenever the app is opened, and reload once it is ready –
 * only on list pages, and never while the student is doing something.
 */
import { flushNow } from './store';

/** Pages with nothing in progress, so a reload loses nothing. */
const CALM = new Set(['/', '/timetable', '/calendar', '/cards', '/cards/stats', '/quick', '/tools']);
const CHECK_GAP = 30_000;

/** Is it fine to reload now? `touched`: the student has tapped or typed since opening the app or changing page. */
export function canReload(path: string, touched: boolean, dialogOpen: boolean): boolean {
  return CALM.has(path) && !touched && !dialogOpen;
}

let ready = false;
let touched = false;
let reloading = false;
let lastCheck = 0;

const currentPath = () => (location.hash.replace(/^#/, '').split('?')[0] || '/').replace(/(.)\/$/, '$1');

async function reloadIfSafe() {
  if (!ready || reloading || document.visibilityState !== 'visible') return;
  if (!canReload(currentPath(), touched, !!document.querySelector('[role="dialog"], dialog[open]'))) return;
  reloading = true;
  try { await flushNow(); } catch { /* the save is retried after the reload */ }
  location.reload();
}

async function check() {
  if (Date.now() - lastCheck < CHECK_GAP) return;
  lastCheck = Date.now();
  try { await (await navigator.serviceWorker.getRegistration())?.update(); } catch { /* offline: try next time */ }
}

/** Called on every page change: arriving on a list page is a good moment to switch over. */
export function pageChanged() {
  touched = false;
  void reloadIfSafe();
}

export function startAppUpdates() {
  let sw: ServiceWorkerContainer | undefined;
  // just reading this throws inside a sandboxed frame, where there is nothing to update anyway
  try { sw = navigator.serviceWorker; } catch { /* sandboxed */ }
  if (!sw) return;
  // the very first install also takes control of the page, but that is the version already showing
  let hadVersion = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (hadVersion) ready = true;
    hadVersion = true;
    void reloadIfSafe();
  });
  const touch = () => { touched = true; };
  window.addEventListener('pointerdown', touch, true);
  window.addEventListener('keydown', touch, true);
  const opened = () => {
    if (document.visibilityState !== 'visible') return;
    touched = false;
    void reloadIfSafe();
    void check();
  };
  document.addEventListener('visibilitychange', opened);
  window.addEventListener('pageshow', opened);
  window.addEventListener('online', () => void check());
  setInterval(() => { if (document.visibilityState === 'visible') void check(); }, 10 * 60_000);
}
