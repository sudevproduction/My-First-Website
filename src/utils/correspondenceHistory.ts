import {
  ProjectCorrespondenceDraftDoc,
  ProjectCorrespondenceItem,
  ProjectCorrespondenceStatus,
} from '../types';

export interface ComposerSnapshot {
  composerMode: 'word-outward' | 'inward-entry';
  refNo: string;
  date: string;
  fromParty: string;
  toParty: string;
  subject: string;
  letterReference: string;
  category: ProjectCorrespondenceItem['category'];
  emailLink: string;
  recipientEmail: string;
  status: ProjectCorrespondenceStatus;
  remarks: string;
  draftDoc: ProjectCorrespondenceDraftDoc;
}

export interface ComposerHistoryState {
  past: ComposerSnapshot[];
  present: ComposerSnapshot;
  future: ComposerSnapshot[];
  lastChangedKey: string;
  lastEditedAt: number;
}

const MAX_HISTORY_STEPS = 80;
const TYPING_COALESCE_MS = 750;

export function cloneComposerSnapshot(snap: ComposerSnapshot): ComposerSnapshot {
  return structuredClone(snap);
}

export function createInitialHistoryState(snap: ComposerSnapshot): ComposerHistoryState {
  return {
    past: [],
    present: cloneComposerSnapshot(snap),
    future: [],
    lastChangedKey: '',
    lastEditedAt: 0,
  };
}

function detectChangedField(
  prev: ComposerSnapshot,
  next: ComposerSnapshot
): { key: string; isSmallTextEdit: boolean } {
  if (prev.composerMode !== next.composerMode) return { key: 'mode', isSmallTextEdit: false };
  if (prev.category !== next.category) return { key: 'category', isSmallTextEdit: false };
  if (prev.status !== next.status) return { key: 'status', isSmallTextEdit: false };
  if (prev.date !== next.date) return { key: 'date', isSmallTextEdit: false };

  const topTextKeys = [
    'refNo',
    'fromParty',
    'toParty',
    'subject',
    'letterReference',
    'emailLink',
    'recipientEmail',
    'remarks',
  ] as const;

  const changedTop: string[] = [];
  for (const k of topTextKeys) {
    if (prev[k] !== next[k]) changedTop.push(k);
  }

  const pd = prev.draftDoc;
  const nd = next.draftDoc;

  if (
    pd.fontFamily !== nd.fontFamily ||
    pd.fontSizePt !== nd.fontSizePt ||
    pd.pageSize !== nd.pageSize ||
    pd.orientation !== nd.orientation ||
    pd.bodyAlign !== nd.bodyAlign ||
    pd.letterheadSpaceMm !== nd.letterheadSpaceMm
  ) {
    return { key: 'layout', isSmallTextEdit: false };
  }

  if (JSON.stringify(pd.tables || []) !== JSON.stringify(nd.tables || [])) {
    return { key: 'tables', isSmallTextEdit: false };
  }

  const docTextKeys = [
    'letterhead',
    'letterSubhead',
    'recipientDesignation',
    'recipientAddress',
    'salutation',
    'bodyText',
    'enclosures',
    'signatoryName',
    'signatoryDesignation',
    'ccList',
  ] as const;

  const changedDoc: string[] = [];
  for (const k of docTextKeys) {
    if ((pd[k] ?? '') !== (nd[k] ?? '')) changedDoc.push(k);
  }

  // Note: toParty and draftDoc.recipientDesignation stay synced together when typing recipient
  if (
    changedTop.length === 1 &&
    changedTop[0] === 'toParty' &&
    changedDoc.length === 1 &&
    changedDoc[0] === 'recipientDesignation'
  ) {
    const lenDiff = Math.abs(prev.toParty.length - next.toParty.length);
    return { key: 'text:recipientDesignation', isSmallTextEdit: lenDiff <= 2 };
  }

  if (changedTop.length + changedDoc.length === 1) {
    const fieldName = changedTop[0] || changedDoc[0];
    const prevVal = String(changedTop[0] ? prev[changedTop[0] as keyof ComposerSnapshot] : pd[changedDoc[0] as keyof ProjectCorrespondenceDraftDoc] ?? '');
    const nextVal = String(changedTop[0] ? next[changedTop[0] as keyof ComposerSnapshot] : nd[changedDoc[0] as keyof ProjectCorrespondenceDraftDoc] ?? '');
    const lenDiff = Math.abs(prevVal.length - nextVal.length);
    const hasNewlineAdded = nextVal.split('\n').length !== prevVal.split('\n').length;
    const hasTableTagChange = /\[\[TABLE:\d+\]\]/i.test(nextVal) !== /\[\[TABLE:\d+\]\]/i.test(prevVal);
    return {
      key: `text:${fieldName}`,
      isSmallTextEdit: lenDiff <= 2 && !hasNewlineAdded && !hasTableTagChange,
    };
  }

  return { key: 'multi', isSmallTextEdit: false };
}

export function pushComposerSnapshot(
  state: ComposerHistoryState,
  nextSnap: ComposerSnapshot,
  nowMs: number = Date.now()
): { state: ComposerHistoryState; changed: boolean } {
  if (JSON.stringify(state.present) === JSON.stringify(nextSnap)) {
    return { state, changed: false };
  }

  const { key, isSmallTextEdit } = detectChangedField(state.present, nextSnap);
  const canCoalesce =
    isSmallTextEdit &&
    key.startsWith('text:') &&
    key === state.lastChangedKey &&
    nowMs - state.lastEditedAt < TYPING_COALESCE_MS &&
    state.past.length > 0;

  if (canCoalesce) {
    return {
      changed: true,
      state: {
        ...state,
        present: cloneComposerSnapshot(nextSnap),
        future: [],
        lastEditedAt: nowMs,
      },
    };
  }

  const nextPast = [...state.past, cloneComposerSnapshot(state.present)];
  if (nextPast.length > MAX_HISTORY_STEPS) {
    nextPast.shift();
  }

  return {
    changed: true,
    state: {
      past: nextPast,
      present: cloneComposerSnapshot(nextSnap),
      future: [],
      lastChangedKey: key,
      lastEditedAt: nowMs,
    },
  };
}

export function stepUndo(
  state: ComposerHistoryState
): { state: ComposerHistoryState; restored: ComposerSnapshot | null } {
  if (state.past.length === 0) {
    return { state, restored: null };
  }
  const previous = cloneComposerSnapshot(state.past[state.past.length - 1]);
  const nextPast = state.past.slice(0, -1);
  const nextFuture = [cloneComposerSnapshot(state.present), ...state.future].slice(
    0,
    MAX_HISTORY_STEPS
  );
  return {
    restored: previous,
    state: {
      past: nextPast,
      present: previous,
      future: nextFuture,
      lastChangedKey: '',
      lastEditedAt: 0,
    },
  };
}

export function stepRedo(
  state: ComposerHistoryState
): { state: ComposerHistoryState; restored: ComposerSnapshot | null } {
  if (state.future.length === 0) {
    return { state, restored: null };
  }
  const next = cloneComposerSnapshot(state.future[0]);
  const nextFuture = state.future.slice(1);
  const nextPast = [...state.past, cloneComposerSnapshot(state.present)].slice(-MAX_HISTORY_STEPS);
  return {
    restored: next,
    state: {
      past: nextPast,
      present: next,
      future: nextFuture,
      lastChangedKey: '',
      lastEditedAt: 0,
    },
  };
}
