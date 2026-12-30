import { buildNote, deckPath, deleteNotes, ensureDeckPath, updateNote } from './collection';
import { mergeLinkedProgress } from './quicksync';
import { all, get, getRaw, patch, put, remove } from './store';
import type { StudySet } from './types';
import { DEFAULT_PRESET, NO_LIMIT, getSettings } from './seed';
import type { AnyRec, Card, Note, Preset } from './types';
import { escapeHtml } from './util';

/*
 * Built-in GCSE decks, written in a tiny text format (src/content/*.txt):
 *   @deck Subject         @board Exam board description
 *   # Topic               ## Subtopic
 *   Question :: Answer    (" ;; " = line break, **bold**)
 *   C: Cloze text with {{c1::deletions}}
 *   German <> English   (vocabulary: makes a card in each direction)
 */

const files = import.meta.glob('../content/*.txt', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;

/** Cards removed from the starter decks for being more detailed than the exam needs (verbatim content lines). */
const retiredFiles = import.meta.glob('../content/retired/*.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface StarterNote { deckPath: string; type: 'basic' | 'reversed' | 'cloze'; front: string; back: string; topic: string; sub: string }
export interface StarterDeck {
  key: string;
  name: string;
  board: string;
  notes: StarterNote[];
  topics: string[];
  /** `@renamed old front => new front`: an improved card replaces an installed one (progress kept) */
  renames?: { from: string; to: string }[];
  /** cards retired from this deck (see content/retired/) */
  retired?: StarterNote[];
  /** `@combined`: each topic also gets one Quick Learn set with all its cards (its parts stay too) */
  combined?: boolean;
}

export const STARTER_PRESET_ID = 'preset-gcse-starter';

/**
 * Decks whose text uses *single asterisks* for italics (book and film titles). Only these
 * decks get it: elsewhere "*" means multiplication (Computer Science) or is part of a card
 * front, where changing the text would change the card's identity.
 */
const ITALIC_DECKS = ['historyrows', 'omampack', 'poetry'];

function fmt(s: string, italics = false): string {
  const esc = escapeHtml(s.trim());
  // ***bold italic*** first, so the bold rule doesn't split it
  const out = (italics ? esc.replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>') : esc).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return (italics ? out.replace(/(?<![*\w])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![*\w])/g, '<i>$1</i>') : out).replace(/\s*;;\s*/g, '<br>');
}

export function parseStarter(key: string, text: string): StarterDeck {
  const f = (x: string) => fmt(x, ITALIC_DECKS.includes(key));
  let name = key;
  let board = '';
  let topic = '';
  let sub = '';
  const notes: StarterNote[] = [];
  const topics: string[] = [];
  const renames: { from: string; to: string }[] = [];
  let combined = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('@deck ')) { name = line.slice(6).trim(); continue; }
    if (line.startsWith('@board ')) { board = line.slice(7).trim(); continue; }
    if (line === '@combined') { combined = true; continue; }
    if (line.startsWith('@renamed ')) {
      const [from, to] = line.slice(9).split(' => ');
      if (from && to) renames.push({ from: f(from), to: f(to) });
      continue;
    }
    if (line.startsWith('## ')) { sub = line.slice(3).trim(); continue; }
    if (line.startsWith('# ')) { topic = line.slice(2).trim(); sub = ''; topics.push(topic); continue; }
    const path = [name, topic, sub].filter(Boolean).join('::');
    if (line.startsWith('C: ')) {
      notes.push({ deckPath: path, type: 'cloze', front: f(line.slice(3)), back: '', topic, sub });
      continue;
    }
    const i = line.indexOf(' :: ');
    if (i > 0) {
      notes.push({ deckPath: path, type: 'basic', front: f(line.slice(0, i)), back: f(line.slice(i + 4)), topic, sub });
      continue;
    }
    const j = line.indexOf(' <> ');
    if (j > 0) notes.push({ deckPath: path, type: 'reversed', front: f(line.slice(0, j)), back: f(line.slice(j + 4)), topic, sub });
  }
  return { key, name, board, notes, topics, renames, ...(combined ? { combined } : {}) };
}

/** Starter decks. Subjects that were removed (no cards left) are only included for clean-up (includeRemoved). */
export async function loadStarterDecks(includeRemoved = false): Promise<StarterDeck[]> {
  const out: StarterDeck[] = [];
  for (const [path, load] of Object.entries(files)) {
    const key = path.split('/').pop()!.replace('.txt', '');
    const deck = parseStarter(key, await load());
    const r = Object.entries(retiredFiles).find(([f]) => f.endsWith(`/retired/${key}.txt`))?.[1];
    if (r) deck.retired = parseStarter(key, r).notes;
    out.push(deck);
  }
  const order = ['biology', 'chemistry', 'physics', 'history', 'historyessay', 'historyrows', 'historydates', 'historyfixes', 'elizatop50', 'dt', 'cie0478', 'cs82', 'igcsecs82', 'englishlit', 'macbeth20', 'omam20', 'omampack', 'poetry', 'german', 'germanvocab', 'german6', 'geography'];
  return out.filter((d) => includeRemoved || d.notes.length > 0).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

export function hash(s: string): string {
  let h1 = 0x811c9dc5, h2 = 0;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0;
    h2 = (h2 * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

/** The tag every starter note gets for its topic, e.g. "biology::2h_transport". */
export const topicTag = (deckName: string, topic: string) => `${slug(deckName)}::${slug(topic)}`;

const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

export function ensureStarterPreset(newPerDay: number) {
  const existing = get('preset', STARTER_PRESET_ID);
  if (existing) {
    if (existing.newPerDay !== newPerDay) patch('preset', STARTER_PRESET_ID, { newPerDay });
    return;
  }
  const p: Preset = {
    ...DEFAULT_PRESET,
    id: STARTER_PRESET_ID,
    name: 'GCSE exam decks',
    newPerDay,
    reviewsPerDay: 9999,
    desiredRetention: 0.9,
    maxInterval: 120,
  };
  put(p);
}

/** Install a starter deck. Notes already installed (matched by guid) are skipped. Returns cards added. */
export function installStarter(deck: StarterDeck, opts: { skipDeleted?: boolean } = {}): { notes: number; cards: number; skipped: number } {
  const have = new Set(all('note').map((n) => n.guid).filter(Boolean));
  const firstInstall = !deck.notes.some((n) => have.has(noteGuid(deck, n.front)));
  const deckIds = new Map<string, string>();
  const recs: AnyRec[] = [];
  let notes = 0, cards = 0, skipped = 0;
  const oldGuid = renamedFrom(deck);
  for (const n of deck.notes) {
    const guid = noteGuid(deck, n.front);
    // an installed older version of this card is upgraded via "Improved cards" instead
    if (have.has(guid) || (oldGuid.has(guid) && have.has(oldGuid.get(guid)!))) { skipped++; continue; }
    // automatic updates never bring back a card the student deleted (or one that was retired)
    if (opts.skipDeleted && (getRaw('note', `n-${guid}`) as { deleted?: boolean } | undefined)?.deleted) { skipped++; continue; }
    let deckId = deckIds.get(n.deckPath);
    if (!deckId) {
      deckId = ensureDeckPath(n.deckPath, STARTER_PRESET_ID, (path) => `d-starter:${hash(path)}`);
      deckIds.set(n.deckPath, deckId);
    }
    const tags = [slug(deck.name), topicTag(deck.name, n.topic)];
    const r =
      n.type === 'cloze'
        ? buildNote({ noteTypeId: 'nt-cloze', deckId, fields: { Text: n.front, 'Back Extra': '' }, tags, guid })
        : buildNote({ noteTypeId: n.type === 'reversed' ? 'nt-basic-reversed' : 'nt-basic', deckId, fields: { Front: n.front, Back: n.back }, tags, guid });
    if (!r) continue;
    // fixed ids: adding the same deck on two devices gives identical records, not duplicates
    const noteId = `n-${guid}`;
    r.note.id = noteId;
    for (const c of r.cards) { c.noteId = noteId; c.id = `${noteId}:${c.ord}`; }
    recs.push(r.note, ...r.cards);
    notes++;
    cards += r.cards.length;
  }
  if (recs.length) put(recs);
  const top = all('deck').find((d) => !d.parentId && d.name === deck.name);
  // first install only: start collapsed so the deck list stays short, and use the exam preset.
  // Later updates must not undo the user's own choices.
  if (top) patch('deck', top.id, firstInstall ? { description: deck.board, presetId: STARTER_PRESET_ID, collapsed: true } : { description: deck.board });
  markSeen('cards', deck);
  return { notes, cards, skipped };
}

/* ───────────── updates: tell the user when new starter content exists ───────────── */

const sig = (parts: string[]) => hash(parts.join('\u0001'));
const cardsSig = (d: StarterDeck) => sig(d.notes.map((n) => n.front));
const setsSig = (d: StarterDeck) => sig(buildSets(d).flatMap((s) => [s.id, ...s.terms.map((t) => t.id)]));
const noteGuid = (d: StarterDeck, front: string) => `starter:${d.key}:${hash(front)}`;
/** new guid → guid of the card it replaces */
const renamedFrom = (d: StarterDeck) => new Map((d.renames || []).map((r) => [noteGuid(d, r.to), noteGuid(d, r.from)]));

/** Guids of a starter deck's notes that pass a test, including the guids of their older (renamed) versions. */
export function starterGuids(d: StarterDeck, keep: (n: StarterNote) => boolean): Set<string> {
  const out = new Set(d.notes.filter(keep).map((n) => noteGuid(d, n.front)));
  for (const [to, from] of renamedFrom(d)) if (out.has(to)) out.add(from);
  return out;
}

/** A starter deck's name for display: "Computer Science::Unit 8.2 …" → "Computer Science › Unit 8.2 …". */
export const starterLabel = (d: Pick<StarterDeck, 'name'>) => d.name.split('::').join(' › ');

/**
 * Sections the student asked for (e.g. a school unit before an assessment) are added to
 * Flashcards and Quick Learn automatically, once, and later changes to them (cards added,
 * improved or removed) are applied automatically too. If removed, they stay removed.
 */
const AUTO_INSTALL = ['cs82', 'igcsecs82', 'cie0478', 'historyessay', 'historyrows', 'historydates', 'historyfixes', 'macbeth20', 'omam20', 'omampack', 'poetry', 'germanvocab', 'dt'];

/**
 * Decks the student already has that get new cards (and new Quick Learn terms) automatically.
 * Nothing is removed or overwritten, and cards or sets the student deleted stay deleted.
 */
const AUTO_ADD = ['history'];

/**
 * Sections of a big deck that are added on their own, automatically: the student's own exam
 * mistakes, and the exact facts to learn by heart (short list, then the normal one). The rest of the deck is left exactly as it is (added or not), and cards or sets
 * the student deleted stay deleted.
 */
const AUTO_SECTIONS = [
  { key: 'biology', topic: 'Knowledge fixes' },
  { key: 'chemistry', topic: 'Knowledge fixes' },
  { key: 'biology', topic: '0 Must learn: nitrogen and carbon cycles' },
  { key: 'biology', topic: '0 Must learn: fermenters' },
  { key: 'physics', topic: 'Knowledge fixes' },
  ...['biology', 'chemistry', 'physics'].flatMap((key) =>
    ['0 Must know (key stuff)', '0 Must know (normal)'].map((topic) => ({ key, topic }))),
];

/** Adds or updates one topic of a deck; does nothing once its current content has been applied. */
function autoInstallSection(full: StarterDeck, topic: string): number {
  const notes = full.notes.filter((x) => x.topic === topic);
  if (!notes.length) return 0;
  const d: StarterDeck = { ...full, notes, topics: [topic], retired: full.retired?.filter((x) => x.topic === topic) };
  const own = `section:${full.key}:${topic}`;
  const value = sig(notes.flatMap((x) => [x.sub, x.front, x.back]));
  const before = getSettings().starterSig || {};
  if (before[own] === value) return 0;
  if (!get('preset', STARTER_PRESET_ID)) ensureStarterPreset(NO_LIMIT);
  // cards listed under this section's name in content/retired/ go straight away; the rest of the deck's are left alone
  const n = applyRetired(d) + applyFixes(d) + installStarter(d, { skipDeleted: true }).cards + installSets(d, { skipDeleted: true }).terms;
  // what the student has seen of the whole deck is unchanged: only this section was handled here
  const cur = getSettings();
  const next: Record<string, string> = { ...(cur.starterSig || {}), [own]: value };
  for (const k of [`cards:${full.key}`, `sets:${full.key}`]) {
    if (k in before) next[k] = before[k];
    else delete next[k];
  }
  put({ ...cur, starterSig: next });
  return n;
}

/**
 * Sections that only go into Quick Learn (no long-term Flashcards), e.g. vocabulary for a
 * topic test. Added once, then kept up to date; sets the student deleted stay deleted.
 */
const AUTO_SETS = ['german6', 'elizatop50'];

let autoRunning: Promise<number> | null = null;
export function autoInstallStarter(decks?: StarterDeck[]): Promise<number> {
  autoRunning ??= runAutoInstall(decks).finally(() => { autoRunning = null; });
  return autoRunning;
}

/**
 * Starter decks taken out of the app because they are not for the student's exam (e.g. a
 * different exam board). Their installed cards and Quick Learn sets are removed, along with
 * folders left empty; the student's own cards and other decks in the same subject stay.
 */
const REMOVED_DECKS: { key: string; name: string }[] = [
  { key: 'computerscience', name: 'Computer Science' }, // Edexcel 4CP0 – the student sits Cambridge 0478
  { key: 'omamcontext', name: 'English Lit' }, // added then undone at the student's request
];

export function removeStarterDeck(key: string, name: string): number {
  const notes = all('note').filter((x) => x.guid?.startsWith(`starter:${key}:`));
  const sets = all('set').filter((x) => x.id.startsWith(`starter-set:${key}:`));
  if (!notes.length && !sets.length) return 0;
  if (notes.length) deleteNotes(notes.map((x) => x.id));
  if (sets.length) {
    remove('set', sets.map((x) => x.id));
    remove('setprogress', sets.map((x) => `prog-${x.id}`));
  }
  removeEmptyDecks(name);
  return notes.length + sets.length;
}

async function runAutoInstall(decks?: StarterDeck[]): Promise<number> {
  const list = decks || (await loadStarterDecks(true));
  let n = 0;
  for (const r of REMOVED_DECKS) n += removeStarterDeck(r.key, r.name);
  for (const key of AUTO_INSTALL) {
    const d = list.find((x) => x.key === key);
    if (!d) continue;
    n += renameDeck(d);
    const seen = getSettings().starterSig || {};
    // first time: add it to Flashcards and Quick Learn
    if (!(`cards:${key}` in seen)) {
      if (!get('preset', STARTER_PRESET_ID)) ensureStarterPreset(NO_LIMIT);
      n += installStarter(d).cards;
    }
    const firstSets = !(`sets:${key}` in seen);
    if (firstSets) n += installSets(d).terms;
    // subdecks renamed in the content keep their cards (before anything new is added to them)
    n += renameSubdecks(d);
    // a topic split into subtopics in the content moves its installed cards into them
    n += moveIntoSubdecks(d);
    // afterwards: changes the student asked for apply straight away (each check is a no-op once
    // applied, and if the section was deleted there is nothing to update)
    if (pendingRetired(d).total) n += applyRetired(d);
    if (pendingFixes(d)) n += applyFixes(d);
    if (pendingCards(d)) n += installStarter(d, { skipDeleted: true }).cards;
    // new terms and improved answers reach Quick Learn too (a no-op when nothing changed)
    if (!firstSets) n += installSets(d, { skipDeleted: true }).terms;
    // sets whose parts were renamed (e.g. numbered so they sort in order) follow along
    if (!firstSets) n += dropOldSets(d);
    if (KEEP_ORDER.includes(key)) n += applyOrder(d);
  }
  for (const key of AUTO_ADD) {
    const d = list.find((x) => x.key === key);
    if (!d) continue;
    if (pendingCards(d)) n += installStarter(d, { skipDeleted: true }).cards;
    if (pendingSets(d)) n += installSets(d, { skipDeleted: true }).terms;
  }
  for (const { key, topic } of AUTO_SECTIONS) {
    const d = list.find((x) => x.key === key);
    if (d) n += autoInstallSection(d, topic);
  }
  for (const key of AUTO_SETS) {
    const d = list.find((x) => x.key === key);
    if (!d) continue;
    const first = !(`sets:${key}` in (getSettings().starterSig || {}));
    if (first) n += installSets(d).terms;
    // later: new terms and improved answers apply straight away (a no-op when nothing changed)
    else n += installSets(d, { skipDeleted: true }).terms;
    // sets the section no longer has (e.g. parts merged into one set per section) are tidied away
    if (!first) n += dropOldSets(d);
  }
  return n;
}

/** Decks whose cards are listed in the order to learn them: a new order in the content reaches installed cards too. */
const KEEP_ORDER = ['omampack'];

/**
 * Put a deck's installed cards and Quick Learn terms in the content's order. The cards swap
 * places among the positions they already hold, so other decks and all progress are untouched.
 * Runs once per order, so the student's own later repositioning is kept.
 */
function applyOrder(d: StarterDeck): number {
  const own = `order:${d.key}`;
  const value = cardsSig(d);
  if (getSettings().starterSig?.[own] === value) return 0;
  const rank = new Map(d.notes.map((n, i) => [`n-${noteGuid(d, n.front)}`, i]));
  const cards = all('card').filter((c) => rank.has(c.noteId));
  const slots = cards.map((c) => c.position).sort((a, b) => a - b);
  const sorted = [...cards].sort((a, b) => rank.get(a.noteId)! - rank.get(b.noteId)! || a.ord - b.ord);
  const recs: AnyRec[] = sorted.flatMap((c, i) => (c.position === slots[i] ? [] : [{ ...c, position: slots[i] }]));
  for (const s of buildSets(d)) {
    const cur = get('set', s.id);
    if (!cur) continue;
    const at = new Map(s.terms.map((t, i) => [t.id, i]));
    const known = cur.terms.filter((t) => at.has(t.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!);
    // terms the student added themselves stay where they are
    let k = 0;
    const terms = cur.terms.map((t) => (at.has(t.id) ? known[k++] : t));
    if (terms.some((t, i) => t.id !== cur.terms[i].id)) recs.push({ ...cur, terms });
  }
  if (recs.length) put(recs);
  const now = getSettings();
  put({ ...now, starterSig: { ...(now.starterSig || {}), [own]: value } });
  return recs.length;
}

/** Remove installed sets of a deck that its current content no longer makes. */
function dropOldSets(d: StarterDeck): number {
  const ids = new Set(buildSets(d).map((s) => s.id));
  const old = all('set').filter((s) => s.id.startsWith(`starter-set:${d.key}:`) && !ids.has(s.id));
  if (!old.length) return 0;
  // progress on their terms carries over to the sets that now hold them
  mergeLinkedProgress();
  put(old.map((s) => ({ id: s.id, kind: 'set', deleted: true, auto: true }) as unknown as StudySet));
  return old.length;
}

/** Starter decks whose name changed: key → the full name they were installed under before. */
const RENAMED_DECKS: Record<string, string> = { historyfixes: 'History::Essay mistakes to fix' };

/** Rename an installed starter deck (and its Quick Learn folder) in place, so its cards and progress stay put. */
function renameDeck(d: StarterDeck): number {
  const old = RENAMED_DECKS[d.key];
  if (!old) return 0;
  const recs: AnyRec[] = all('set').filter((s) => s.id.startsWith(`starter-set:${d.key}:`) && s.folder === old).map((s) => ({ ...s, folder: d.name }));
  const paths = new Map(all('deck').map((x) => [deckPath(x), x]));
  const deck = paths.get(old);
  if (deck && !paths.has(d.name)) recs.push({ ...deck, name: d.name.split('::').pop()! });
  if (recs.length) put(recs);
  return recs.length;
}

/** A subdeck renamed in the content (e.g. "Medieval: …" → "1 Medieval: …") is renamed in Flashcards too. */
function renameSubdecks(d: StarterDeck): number {
  const wanted = new Map<string, string>(); // old path → new name
  for (const n of d.notes) {
    const m = /^\d+ (.+)$/.exec(n.sub);
    if (m) wanted.set(`${d.name}::${n.topic}::${m[1]}`, n.sub);
  }
  if (!wanted.size) return 0;
  const taken = new Set(all('deck').map((x) => deckPath(x)));
  const renames = all('deck').flatMap((x) => {
    const path = deckPath(x);
    const name = wanted.get(path);
    return name && !taken.has(path.slice(0, -x.name.length) + name) ? [{ ...x, name }] : [];
  });
  if (renames.length) put(renames);
  return renames.length;
}

/**
 * A topic that is split into subtopics in the content (e.g. a German Kapitel into its lessons):
 * installed cards still sitting in the topic's own folder move into their subtopic folder,
 * keeping their progress. Cards the student moved elsewhere are left alone.
 */
function moveIntoSubdecks(d: StarterDeck): number {
  const withSub = d.notes.filter((n) => n.sub);
  if (!withSub.length) return 0;
  const pathOf = new Map(all('deck').map((x) => [x.id, deckPath(x)]));
  const recs: AnyRec[] = [];
  const targets = new Map<string, string>();
  let cardsOf: Map<string, AnyRec[]> | null = null;
  for (const n of withSub) {
    const note = get('note', `n-${noteGuid(d, n.front)}`);
    if (!note || pathOf.get(note.deckId) !== `${d.name}::${n.topic}`) continue;
    let to = targets.get(n.deckPath);
    if (!to) { to = ensureDeckPath(n.deckPath, STARTER_PRESET_ID, (path) => `d-starter:${hash(path)}`); targets.set(n.deckPath, to); }
    const from = note.deckId;
    recs.push({ ...note, deckId: to });
    if (!cardsOf) {
      cardsOf = new Map();
      for (const c of all('card')) cardsOf.set(c.noteId, [...(cardsOf.get(c.noteId) || []), c]);
    }
    for (const c of (cardsOf.get(note.id) || []) as Card[]) {
      if (c.deckId === from) recs.push({ ...c, deckId: to });
      else if (c.odid === from) recs.push({ ...c, odid: to });
    }
  }
  if (recs.length) put(recs);
  return recs.filter((r) => r.kind === 'note').length;
}

/** Remember that the user has seen (added or dismissed) the current content of a starter deck. */
export function markSeen(kind: 'cards' | 'sets', d: StarterDeck) {
  const cur = getSettings();
  const key = `${kind}:${d.key}`;
  const value = kind === 'cards' ? cardsSig(d) : setsSig(d);
  if (cur.starterSig?.[key] === value) return;
  put({ ...cur, starterSig: { ...(cur.starterSig || {}), [key]: value } });
}

/** How many starter notes are missing from a deck the user already added (0 if never added or already seen). */
export function pendingCards(d: StarterDeck): number {
  const prefix = `starter:${d.key}:`;
  const have = new Set(all('note').filter((n) => n.guid?.startsWith(prefix)).map((n) => n.guid));
  if (!have.size) return 0;
  if (getSettings().starterSig?.[`cards:${d.key}`] === cardsSig(d)) return 0;
  const old = renamedFrom(d);
  return d.notes.filter((n) => { const g = noteGuid(d, n.front); return !have.has(g) && !have.has(old.get(g) || ''); }).length;
}

/** The fields a starter note is installed with. */
const starterFields = (n: StarterNote): Record<string, string> => (n.type === 'cloze' ? { Text: n.front } : { Front: n.front, Back: n.back });

/** Installed starter notes whose content has since been improved (same question, better answer). */
export function changedCards(d: StarterDeck): { note: Note; fields: Record<string, string>; guid: string }[] {
  const prefix = `starter:${d.key}:`;
  const byGuid = new Map(all('note').filter((n) => n.guid?.startsWith(prefix)).map((n) => [n.guid!, n]));
  const old = renamedFrom(d);
  const out: { note: Note; fields: Record<string, string>; guid: string }[] = [];
  for (const s of d.notes) {
    const guid = noteGuid(d, s.front);
    const n = byGuid.get(guid) || byGuid.get(old.get(guid) || '');
    if (!n) continue;
    const f = starterFields(s);
    if (n.guid !== guid || Object.entries(f).some(([k, v]) => (n.fields[k] ?? '') !== v)) out.push({ note: n, fields: f, guid });
  }
  return out;
}

const fixSig = (changes: { note: Note; fields: Record<string, string>; guid: string }[]) => sig(changes.map((c) => `${c.note.guid}\u0002${Object.values(c.fields).join('\u0002')}`));

/** How many installed cards have an improved version the user hasn't applied or dismissed. */
export function pendingFixes(d: StarterDeck): number {
  const c = changedCards(d);
  if (!c.length || getSettings().starterSig?.[`fix:${d.key}`] === fixSig(c)) return 0;
  return c.length;
}

/** Bring installed cards up to date. Review history and scheduling are kept. */
export function applyFixes(d: StarterDeck): number {
  const c = changedCards(d);
  for (const { note, fields, guid } of c) updateNote({ ...note, guid, fields: { ...note.fields, ...fields } });
  return c.length;
}

export function dismissFixes(d: StarterDeck) {
  const cur = getSettings();
  put({ ...cur, starterSig: { ...(cur.starterSig || {}), [`fix:${d.key}`]: fixSig(changedCards(d)) } });
}

/* ───────────── retired cards: too detailed for the exam ───────────── */

/** Installed notes (and the cards in them) that the deck no longer includes. */
function retiredNotes(d: StarterDeck): Note[] {
  if (!d.retired?.length) return [];
  const guids = new Set(d.retired.map((n) => noteGuid(d, n.front)));
  // an installed older version of a retired card (see @renamed) is retired too
  for (const [to, from] of renamedFrom(d)) if (guids.has(to)) guids.add(from);
  // a card that was later re-added (same front) isn't retired
  for (const n of d.notes) guids.delete(noteGuid(d, n.front));
  return all('note').filter((n) => n.guid && guids.has(n.guid));
}

export function pendingRetired(d: StarterDeck): { total: number; studied: number } {
  const notes = retiredNotes(d);
  if (!notes.length) return { total: 0, studied: 0 };
  if (getSettings().starterSig?.[`retire:${d.key}`] === sig(notes.map((n) => n.guid!).sort())) return { total: 0, studied: 0 };
  const ids = new Set(notes.map((n) => n.id));
  const studiedNotes = new Set(all('card').filter((c) => ids.has(c.noteId) && c.reps > 0).map((c) => c.noteId));
  return { total: notes.length, studied: studiedNotes.size };
}

export function dismissRetired(d: StarterDeck) {
  const cur = getSettings();
  put({ ...cur, starterSig: { ...(cur.starterSig || {}), [`retire:${d.key}`]: sig(retiredNotes(d).map((n) => n.guid!).sort()) } });
}

/** Delete the retired cards (and their terms in Quick Learn sets), then tidy topic folders left empty. */
export function applyRetired(d: StarterDeck): number {
  const notes = retiredNotes(d);
  if (!notes.length) return 0;
  deleteNotes(notes.map((n) => n.id));
  const termIds = new Set((d.retired || []).map((n) => `t-${hash(n.front)}`));
  for (const s of all('set')) {
    if (!s.id.startsWith(`starter-set:${d.key}:`)) continue;
    const terms = s.terms.filter((t) => !termIds.has(t.id));
    if (terms.length === s.terms.length) continue;
    if (terms.length) put({ ...s, terms });
    else remove('set', s.id);
  }
  removeEmptyDecks(d.name);
  return notes.length;
}

/** Remove the folders under a subject that no longer hold any cards (and the subject itself if empty). */
function removeEmptyDecks(rootName: string) {
  const root = all('deck').find((x) => !x.parentId && x.name === rootName);
  if (root) {
    const decks = all('deck');
    const cards = all('card');
    const children = (id: string) => decks.filter((x) => x.parentId === id);
    const hasCards = (id: string): boolean => cards.some((c) => c.deckId === id || c.odid === id) || children(id).some((c) => hasCards(c.id));
    const empty: string[] = [];
    const sub = (id: string): string[] => [id, ...children(id).flatMap((c) => sub(c.id))];
    const walk = (id: string) => children(id).forEach((c) => { if (!hasCards(c.id)) empty.push(...sub(c.id)); else walk(c.id); });
    walk(root.id);
    // a subject removed entirely leaves nothing behind
    if (!hasCards(root.id)) empty.push(root.id);
    if (empty.length) remove('deck', empty);
  }
}

/** How many topic-set terms are missing for a subject whose sets the user already added. */
export function pendingSets(d: StarterDeck): number {
  if (!installedSetCount(d)) return 0;
  if (getSettings().starterSig?.[`sets:${d.key}`] === setsSig(d)) return 0;
  let missing = 0;
  for (const s of buildSets(d)) {
    const cur = get('set', s.id);
    if (!cur) missing += s.terms.length;
    else {
      const have = new Map(cur.terms.map((t) => [t.id, t.definition]));
      missing += s.terms.filter((t) => have.get(t.id) !== t.definition).length;
    }
  }
  return missing;
}


/* ───────────── Quick Learn sets (one per topic) ───────────── */

const MIN_SET = 6;

/** Starter-deck HTML (escaped text, <b>, <br>) → plain text for Quick Learn terms. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

const CLOZE_RE = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;

/** "The {{c1::mitochondria}} makes ATP" → term "The […] makes ATP", definition "mitochondria". */
export function clozeToTerm(html: string): { term: string; definition: string } {
  const answers: string[] = [];
  const text = html.replace(CLOZE_RE, (_m, _n: string, ans: string, hint?: string) => {
    answers.push(htmlToText(ans));
    return hint ? `[${htmlToText(hint)}]` : '[…]';
  });
  return {
    term: htmlToText(text),
    definition: answers.length === 1 ? answers[0] : answers.map((a, i) => `${i + 1}. ${a}`).join('\n'),
  };
}

export interface StarterSetData {
  id: string;
  subject: string;
  board: string;
  title: string;
  terms: { id: string; term: string; definition: string }[];
}

/** A starter card as a Quick Learn term; the id ties it back to the long-term note. */
export function starterTerm(n: StarterNote): { id: string; term: string; definition: string } {
  const t = n.type === 'cloze' ? clozeToTerm(n.front) : { term: htmlToText(n.front), definition: htmlToText(n.back) };
  return { id: `t-${hash(n.front)}`, ...t };
}

/** One set per topic (or topic + subtopic); tiny neighbouring topics are joined so no set is trivially small. */
export function buildSets(deck: StarterDeck): StarterSetData[] {
  const groups: { title: string; topics: string[]; notes: StarterNote[] }[] = [];
  const index = new Map<string, number>();
  for (const n of deck.notes) {
    const key = `${n.topic}\u0000${n.sub}`;
    let i = index.get(key);
    if (i === undefined) {
      i = groups.length;
      index.set(key, i);
      groups.push({ title: n.sub ? `${n.topic} – ${n.sub}` : n.topic, topics: [key], notes: [] });
    }
    groups[i].notes.push(n);
  }
  // join runs of tiny groups with the following group (or the previous one at the end).
  // Decks with whole-topic sets (@combined) keep one set per subsection, however small:
  // the topic's own set already covers it, and merging could join two different topics.
  const merged: typeof groups = [];
  if (deck.combined) merged.push(...groups);
  else {
    let carry: (typeof groups)[number] | null = null;
    for (const g of groups) {
      if (carry) {
        g.title = `${carry.title} + ${g.title}`;
        g.topics = [...carry.topics, ...g.topics];
        g.notes = [...carry.notes, ...g.notes];
        carry = null;
      }
      if (g.notes.length < MIN_SET) carry = g;
      else merged.push(g);
    }
    if (carry) {
      if (merged.length) {
        const last = merged[merged.length - 1];
        last.title = `${last.title} + ${carry.title}`;
        last.topics = [...last.topics, ...carry.topics];
        last.notes = [...last.notes, ...carry.notes];
      } else merged.push(carry);
    }
  }
  const sets = merged.map((g) => ({
    id: `starter-set:${deck.key}:${hash(g.topics[0])}`,
    subject: deck.name,
    board: deck.board,
    title: g.title,
    terms: g.notes.map(starterTerm).filter((t) => t.term && t.definition),
  }));
  if (!deck.combined) return sets;
  // the whole topic as one set as well: it becomes the topic's row in Quick Learn, with the parts under it
  const whole = deck.topics
    .filter((topic) => sets.some((s) => s.title.startsWith(`${topic} – `)))
    .map((topic) => ({
      id: `starter-set:${deck.key}:all:${hash(topic)}`,
      subject: deck.name,
      board: deck.board,
      title: topic,
      terms: deck.notes.filter((n) => n.topic === topic).map(starterTerm).filter((t) => t.term && t.definition),
    }));
  return [...sets, ...whole];
}

/** Install a subject's topic sets. Existing sets keep their progress and edits; only missing terms are added. */
export function installSets(deck: StarterDeck, opts: { skipDeleted?: boolean } = {}): { sets: number; terms: number; updated: number } {
  const out: StudySet[] = [];
  let sets = 0, terms = 0, updated = 0;
  // a renamed card's term replaces its old version in place
  const renamedTerm = new Map((deck.renames || []).map((r) => [`t-${hash(r.from)}`, `t-${hash(r.to)}`]));
  for (const d of buildSets(deck)) {
    if (opts.skipDeleted && (getRaw('set', d.id) as { deleted?: boolean } | undefined)?.deleted) continue;
    const found = get('set', d.id);
    const cur = found && { ...found, terms: found.terms.map((t) => (renamedTerm.has(t.id) && d.terms.some((x) => x.id === renamedTerm.get(t.id)) ? { ...t, id: renamedTerm.get(t.id)! } : t)) };
    if (cur) {
      const have = new Set(cur.terms.map((t) => t.id));
      const extra = d.terms.filter((t) => !have.has(t.id));
      // improved answers replace the old ones (stars are kept)
      const fresh = new Map(d.terms.map((t) => [t.id, t]));
      const changed = cur.terms.filter((t) => fresh.has(t.id) && fresh.get(t.id)!.definition !== t.definition);
      const renamed = cur.terms.filter((t, i) => t.id !== found!.terms[i].id).length;
      if (extra.length || changed.length || renamed) {
        const merged = cur.terms.map((t) => (fresh.has(t.id) ? { ...t, term: fresh.get(t.id)!.term, definition: fresh.get(t.id)!.definition } : t));
        out.push({ ...cur, terms: [...merged, ...extra] });
        terms += extra.length + Math.max(changed.length, renamed);
        updated++;
      }
      continue;
    }
    out.push({ id: d.id, kind: 'set', updatedAt: 0, title: d.title, description: d.board, folder: d.subject, terms: d.terms, createdAt: Date.now() });
    sets++;
    terms += d.terms.length;
  }
  if (out.length) put(out);
  markSeen('sets', deck);
  return { sets, terms, updated };
}

export function installedSetCount(deck: StarterDeck): number {
  const prefix = `starter-set:${deck.key}:`;
  return all('set').filter((s) => s.id.startsWith(prefix)).length;
}
