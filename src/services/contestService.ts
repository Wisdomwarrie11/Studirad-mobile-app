import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { appletDb, db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeForFirestore, writeDocToAllDbs } from './firebaseDataService';
import {
  GameLevel,
  GameMode,
  MAX_CONTEST_QUESTIONS,
  generateContestCode,
  selectContestPackIds,
} from '../data/radiographicGameData';
import {
  SCRABBLE_BOARD_SIZE,
  BoardCellTile,
  ScrabbleBoard,
  ScrabblePlacement,
  ScrabbleTile,
  createEmptyScrabbleBoard,
  createSeededTileBag,
  drawScrabbleTiles,
  swapScrabbleTilesInBag,
  validateAndScoreScrabbleMove,
  computeEndOfGameRackDelta,
} from '../data/scrabbleEngine';
import type {
  ContestQuestionSolverState,
  ContestSharedMatchClaim,
  DirectGameInviteRecord,
  FirestoreContestRecord,
  FirestoreScrabbleState,
  RecentOpponentRecord,
  ScrabbleMoveRecord,
  ScrabblePublicState,
} from '../types/contest';

export const CONTEST_INVITE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function formatGameModeLabel(mode: GameMode): string {
  switch (mode) {
    case 'clinical_case':
      return 'Clinical Triage';
    case 'word_scramble':
      return 'Word Scramble';
    case 'memory_match':
      return 'Memory Match';
    case 'true_false':
      return 'True or False';
  }
}

export const PLAY_STORE_APP_URL = 'https://play.google.com/store/apps/details?id=org.studirad.app';

export function buildContestInviteUrl(roomCode: string): string {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return PLAY_STORE_APP_URL;
  return `${PLAY_STORE_APP_URL}&contest=${encodeURIComponent(cleanCode)}`;
}

export function formatDurationCompact(sec?: number): string {
  const s = Math.min(900, Math.max(30, Math.round(sec || 90)));
  if (s % 60 === 0) return `${s / 60} min`;
  return `${s}s`;
}

export function isContestInviteExpired(record?: Pick<FirestoreContestRecord, 'status' | 'expiresAt' | 'createdAt'> | null): boolean {
  if (!record) return false;
  if (record.status === 'active' || record.status === 'completed') return false;
  const expiryMs = record.expiresAt
    ? Date.parse(record.expiresAt)
    : record.createdAt
    ? Date.parse(record.createdAt) + CONTEST_INVITE_TTL_MS
    : NaN;
  if (!Number.isFinite(expiryMs)) return false;
  return Date.now() > expiryMs;
}

export function buildWhatsAppInviteHref(params: {
  roomCode: string;
  hostName: string;
  mode: GameMode;
  level: GameLevel;
  contestType: 'live' | 'async';
  durationSec?: number;
  questionCount?: number;
}): string {
  const url = buildContestInviteUrl(params.roomCode);
  const modeLabel = formatGameModeLabel(params.mode);
  const levelLabel = params.level.charAt(0).toUpperCase() + params.level.slice(1);
  const countNote =
    params.mode !== 'memory_match' && params.questionCount
      ? ` · ${params.questionCount} questions`
      : '';
  const timerNote = params.durationSec ? ` · ${formatDurationCompact(params.durationSec)}` : '';
  const kindText =
    params.contestType === 'async'
      ? `I just played ${modeLabel} (${levelLabel}${countNote}${timerNote}) on StudiRad. Think you can beat my score?`
      : `Join my waiting room on StudiRad so we can play ${modeLabel} (${levelLabel}${countNote}${timerNote}) together!`;

  const msg = `${params.hostName} invited you to a 1-on-1 game on StudiRad!\n\n${kindText}\nInvite Code: ${params.roomCode} (expires in 15 mins)\nTap to Join: ${url}\n\n(Sign in or register for free to play)`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function buildEmailInviteHref(params: {
  roomCode: string;
  hostName: string;
  mode: GameMode;
  level: GameLevel;
  contestType: 'live' | 'async';
  durationSec?: number;
  questionCount?: number;
}): string {
  const url = buildContestInviteUrl(params.roomCode);
  const modeLabel = formatGameModeLabel(params.mode);
  const levelLabel = params.level.charAt(0).toUpperCase() + params.level.slice(1);
  const timerNote = params.durationSec ? formatDurationCompact(params.durationSec) : 'Standard';
  const countLine =
    params.mode !== 'memory_match' && params.questionCount
      ? `Questions: ${params.questionCount}\n`
      : '';
  const subject = `StudiRad Game Invite: ${modeLabel} (${levelLabel}) — Code ${params.roomCode}`;
  const body =
    `Hi,\n\n` +
    `${params.hostName} invited you to a 1-on-1 Radiography Game on StudiRad!\n\n` +
    `Game: ${modeLabel}\n` +
    `Difficulty: ${levelLabel}\n` +
    countLine +
    `Time Limit: ${timerNote}\n` +
    `How to Play: ${params.contestType === 'async' ? 'Play & Beat Their Score' : 'Play Together Now (starts as soon as you both enter the room)'}\n` +
    `Invite Code: ${params.roomCode} (expires in 15 minutes · 1 player only)\n\n` +
    `Open the link below to join (free sign-up required if you are new to StudiRad):\n` +
    `${url}\n\n` +
    `See you in the game,\nStudiRad`;

  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppCallHref(phone?: string | null): string | null {
  const digits = String(phone || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}`;
}

export async function updateContestPhoneFirestore(
  roomCode: string,
  isHostUser: boolean,
  phone: string
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  const cleanPhone = String(phone || '').trim();
  if (!cleanCode) return;
  const nowIso = new Date().toISOString();
  const patch = isHostUser
    ? { hostPhone: cleanPhone || undefined, updatedAt: nowIso }
    : { opponentPhone: cleanPhone || undefined, updatedAt: nowIso };
  await writeDocToAllDbs('game_contests', cleanCode, sanitizeForFirestore(patch), false).catch(() => {});
}

export async function createFirestoreContest(params: {
  roomCode?: string;
  mode: GameMode;
  level: GameLevel;
  contestType: 'live' | 'async';
  durationSec?: number;
  turnDurationSec?: number;
  questionCount?: number;
  host: { userId: string; fullName: string; role: string; phone?: string };
  invitedUserId?: string;
  invitedName?: string;
}): Promise<FirestoreContestRecord> {
  const roomCode = (params.roomCode || generateContestCode()).toUpperCase();
  const seed = `${roomCode}_${Date.now()}`;
  const clampedCount =
    params.mode === 'memory_match'
      ? undefined
      : Math.max(5, Math.min(MAX_CONTEST_QUESTIONS, Math.round(params.questionCount || 10)));
  const selected = selectContestPackIds(params.mode, params.level, seed, clampedCount || 10);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + CONTEST_INVITE_TTL_MS).toISOString();
  const defaultDuration =
    params.mode === 'memory_match'
      ? params.level === 'difficult'
        ? 180
        : 135
      : params.mode === 'clinical_case'
      ? Math.min(900, Math.max(150, (clampedCount || 10) * 18))
      : params.mode === 'true_false'
      ? Math.min(900, Math.max(60, (clampedCount || 10) * 8))
      : Math.min(900, Math.max(90, (clampedCount || 10) * 12));

  const clampedDuration =
    typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
      ? Math.min(900, Math.max(30, Math.round(params.durationSec)))
      : defaultDuration;

  const clampedTurnDuration =
    params.mode === 'word_scramble' &&
    typeof params.turnDurationSec === 'number' &&
    Number.isFinite(params.turnDurationSec)
      ? Math.min(180, Math.max(15, Math.round(params.turnDurationSec)))
      : params.mode === 'word_scramble'
      ? 45
      : undefined;

  const record: FirestoreContestRecord = {
    id: roomCode,
    roomCode,
    mode: params.mode,
    level: params.level,
    seed,
    questionIds: selected.questionIds,
    questionCount: clampedCount,
    deckId: selected.deckId,
    durationSec: clampedDuration,
    turnDurationSec: clampedTurnDuration,
    contestType: params.contestType,
    status: 'waiting',
    expiresAt: expiresAtIso,
    hostId: params.host.userId,
    hostName: params.host.fullName || 'Radiography Scholar',
    hostRole: params.host.role || 'Radiographer',
    hostPhone: params.host.phone?.trim() || undefined,
    hostPresent: false,
    hostScore: 0,
    hostCorrectCount: 0,
    hostRoundIndex: 0,
    hostFinished: false,
    hostElapsedMs: 0,
    opponentScore: 0,
    opponentCorrectCount: 0,
    opponentRoundIndex: 0,
    opponentFinished: false,
    opponentElapsedMs: 0,
    opponentId: params.invitedUserId,
    opponentName: params.invitedName,
    opponentPresent: false,
    invitedUserId: params.invitedUserId,
    sharedRoundIndex: 0,
    sharedRoundDeadlineAt: null,
    sharedMatchedPairs: {},
    questionSolvers: {},
    winnerId: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await writeDocToAllDbs('game_contests', roomCode, sanitizeForFirestore(record), false);

  if (params.invitedUserId && params.invitedUserId !== params.host.userId) {
    const notifId = `contest_invite_${roomCode}_${params.invitedUserId}`;
    const qNote = clampedCount ? ` · ${clampedCount} Qs` : '';
    await writeDocToAllDbs(
      'notifications',
      notifId,
      {
        userId: params.invitedUserId,
        title: `Game Invite from ${record.hostName}`,
        message: `${record.hostName} invited you to play ${formatGameModeLabel(params.mode)} (${params.level}${qNote}). Code: ${roomCode} (valid for 15 mins).`,
        type: 'contest_challenge',
        relatedId: roomCode,
        read: false,
        createdAt: nowIso,
      },
      false
    ).catch(() => {});
  }

  return record;
}

export function serializeBoardForFirestore(board: ScrabbleBoard): Record<string, BoardCellTile> {
  const cells: Record<string, BoardCellTile> = {};
  for (let r = 0; r < board.length; r++) {
    const row = board[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      const tile = row[c];
      if (tile) {
        cells[`${r}_${c}`] = tile;
      }
    }
  }
  return cells;
}

export function deserializeBoardFromFirestore(
  boardCells?: Record<string, BoardCellTile> | null
): ScrabbleBoard {
  const board = createEmptyScrabbleBoard();
  if (!boardCells) return board;
  Object.entries(boardCells).forEach(([key, tile]) => {
    if (!tile) return;
    const [rStr, cStr] = key.split('_');
    const r = Number(rStr);
    const c = Number(cStr);
    if (
      Number.isInteger(r) &&
      Number.isInteger(c) &&
      r >= 0 &&
      r < SCRABBLE_BOARD_SIZE &&
      c >= 0 &&
      c < SCRABBLE_BOARD_SIZE
    ) {
      board[r][c] = tile;
    }
  });
  return board;
}

export function buildInitialFirestoreScrabbleState(
  seed: string,
  hostId: string,
  turnDurationSec: number = 45
): FirestoreScrabbleState {
  const fullBag = createSeededTileBag(seed);
  const hostDraw = drawScrabbleTiles(fullBag, 7);
  const oppDraw = drawScrabbleTiles(hostDraw.remainingBag, 7);
  const clampedTurnSec = Math.max(15, Math.min(180, Math.round(turnDurationSec || 45)));
  return {
    boardCells: {},
    bag: oppDraw.remainingBag,
    hostRack: hostDraw.drawn,
    opponentRack: oppDraw.drawn,
    turnUserId: hostId,
    turnDeadlineAt: Date.now() + clampedTurnSec * 1000,
    turnDurationSec: clampedTurnSec,
    passStreak: 0,
    turnNumber: 1,
    moveHistory: [],
  };
}

export function toPublicScrabbleState(
  fsState: FirestoreScrabbleState | undefined | null,
  viewerUserId: string,
  hostId: string,
  opponentId?: string
): ScrabblePublicState | undefined {
  if (!fsState) return undefined;
  const isHost = viewerUserId === hostId;
  const myRack = isHost ? fsState.hostRack || [] : fsState.opponentRack || [];
  const otherRack = isHost ? fsState.opponentRack || [] : fsState.hostRack || [];
  const rackCounts: Record<string, number> = {
    [hostId]: (fsState.hostRack || []).length,
  };
  if (opponentId) {
    rackCounts[opponentId] = (fsState.opponentRack || []).length;
  }
  return {
    board: deserializeBoardFromFirestore(fsState.boardCells),
    bagCount: (fsState.bag || []).length,
    myRack,
    opponentRackCount: otherRack.length,
    rackCounts,
    turnUserId: fsState.turnUserId || hostId,
    turnDeadlineAt: fsState.turnDeadlineAt ?? null,
    turnDurationSec: fsState.turnDurationSec || 45,
    passStreak: fsState.passStreak || 0,
    turnNumber: fsState.turnNumber || 1,
    moveHistory: fsState.moveHistory || [],
  };
}

export async function getFirestoreContest(roomCode: string): Promise<FirestoreContestRecord | null> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return null;

  const primaryDb = appletDb || db;
  if (primaryDb) {
    try {
      const snap = await getDoc(doc(primaryDb, 'game_contests', cleanCode));
      if (snap.exists()) {
        return { id: snap.id, ...(snap.data() as Omit<FirestoreContestRecord, 'id'>) };
      }
    } catch {}
  }
  if (db && db !== primaryDb) {
    try {
      const snap = await getDoc(doc(db, 'game_contests', cleanCode));
      if (snap.exists()) {
        return { id: snap.id, ...(snap.data() as Omit<FirestoreContestRecord, 'id'>) };
      }
    } catch {}
  }
  return null;
}

export function subscribeFirestoreContest(
  roomCode: string,
  onUpdate: (contest: FirestoreContestRecord | null) => void
): () => void {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return () => {};

  const primaryDb = appletDb || db;
  if (!primaryDb) return () => {};

  try {
    return onSnapshot(
      doc(primaryDb, 'game_contests', cleanCode),
      (snap) => {
        if (snap.exists()) {
          const rec = { id: snap.id, ...(snap.data() as Omit<FirestoreContestRecord, 'id'>) };
          onUpdate(rec);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `game_contests/${cleanCode}`);
      }
    );
  } catch {
    return () => {};
  }
}

/**
 * Atomically marks host or invited player as present in the live waiting room via Firestore transaction.
 * Prevents the first-attempt race condition when both players enter near the same time:
 * as soon as BOTH hostPresent and opponentPresent are true, status immediately flips to 'active'
 * and shared Scrabble board/racks are initialized atomically.
 */
export async function enterLiveWaitingRoomFirestore(
  roomCode: string,
  user: { userId: string; fullName: string; role: string; phone?: string }
): Promise<{ ok: boolean; reason?: 'expired' | 'full' | 'completed'; record?: FirestoreContestRecord }> {
  const cleanCode = roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) return { ok: false };

  const ref = doc(primaryDb, 'game_contests', cleanCode);
  let result: {
    ok: boolean;
    reason?: 'expired' | 'full' | 'completed';
    record?: FirestoreContestRecord;
  } = { ok: false };

  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        result = { ok: false };
        return;
      }
      const existing = {
        id: snap.id,
        ...(snap.data() as Omit<FirestoreContestRecord, 'id'>),
      };

      if (existing.status === 'completed') {
        result = { ok: false, reason: 'completed', record: existing };
        return;
      }

      if (isContestInviteExpired(existing)) {
        result = { ok: false, reason: 'expired', record: existing };
        return;
      }

      const isHostUser = existing.hostId === user.userId;
      if (!isHostUser && existing.opponentId && existing.opponentId !== user.userId) {
        result = { ok: false, reason: 'full', record: existing };
        return;
      }

      const nowIso = new Date().toISOString();
      const nextHostPresent = isHostUser ? true : Boolean(existing.hostPresent);
      const nextOppPresent = !isHostUser ? true : Boolean(existing.opponentPresent);

      const patch: Partial<FirestoreContestRecord> = {
        updatedAt: nowIso,
      };

      if (isHostUser) {
        patch.hostPresent = true;
        patch.hostName = user.fullName || existing.hostName;
        patch.hostRole = user.role || existing.hostRole;
        if (user.phone?.trim()) patch.hostPhone = user.phone.trim();
      } else {
        patch.opponentId = user.userId;
        patch.opponentName = user.fullName || 'Invited Friend';
        patch.opponentRole = user.role || 'Radiographer';
        patch.opponentPresent = true;
        if (user.phone?.trim()) patch.opponentPhone = user.phone.trim();
      }

      // Start immediately as soon as both players are in the room
      const shouldActivate =
        existing.status === 'waiting' && nextHostPresent && nextOppPresent;

      if (shouldActivate) {
        patch.status = 'active';
        patch.countdownStartedAt = existing.countdownStartedAt || nowIso;
      }

      // Initialize shared Scrabble state atomically once both players are present or already active
      if (
        existing.mode === 'word_scramble' &&
        !existing.scrabbleState &&
        (shouldActivate || existing.status === 'active')
      ) {
        patch.scrabbleState = buildInitialFirestoreScrabbleState(
          existing.seed || existing.roomCode,
          existing.hostId,
          existing.turnDurationSec || 45
        );
      }

      tx.update(ref, sanitizeForFirestore(patch));
      result = { ok: true, record: { ...existing, ...patch } };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_contests/${cleanCode}`);
    // Fallback single read in case transient contention happened
    const latest = await getFirestoreContest(cleanCode);
    if (latest) {
      return { ok: true, record: latest };
    }
  }

  return result;
}

export async function leaveLiveWaitingRoomFirestore(
  roomCode: string,
  userId: string
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) return;

  const ref = doc(primaryDb, 'game_contests', cleanCode);
  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const existing = snap.data() as FirestoreContestRecord;
      if (existing.status !== 'waiting') return;

      const nowIso = new Date().toISOString();
      if (existing.hostId === userId) {
        tx.update(ref, { hostPresent: false, updatedAt: nowIso });
      } else if (existing.opponentId === userId) {
        tx.update(ref, { opponentPresent: false, updatedAt: nowIso });
      }
    });
  } catch {}
}

export async function syncLiveFirestoreProgress(
  roomCode: string,
  isHostUser: boolean,
  player: { userId: string; fullName: string; role: string },
  state: {
    score: number;
    correctCount: number;
    roundIndex: number;
    finished: boolean;
    elapsedMs: number;
  },
  completeCheck?: { otherFinished?: boolean; otherScore?: number; otherCorrect?: number; otherElapsedMs?: number; otherId?: string }
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return;
  const nowIso = new Date().toISOString();

  const patch: Record<string, any> = isHostUser
    ? {
        hostScore: Math.round(state.score),
        hostCorrectCount: Math.round(state.correctCount),
        hostRoundIndex: Math.round(state.roundIndex),
        hostFinished: state.finished,
        hostElapsedMs: Math.round(state.elapsedMs),
        updatedAt: nowIso,
      }
    : {
        opponentId: player.userId,
        opponentName: player.fullName,
        opponentRole: player.role,
        opponentScore: Math.round(state.score),
        opponentCorrectCount: Math.round(state.correctCount),
        opponentRoundIndex: Math.round(state.roundIndex),
        opponentFinished: state.finished,
        opponentElapsedMs: Math.round(state.elapsedMs),
        updatedAt: nowIso,
      };

  if (state.finished && completeCheck?.otherFinished) {
    const myScore = Math.round(state.score);
    const otherScore = Math.round(completeCheck.otherScore || 0);
    const otherId = completeCheck.otherId || '';
    let winnerId = 'draw';
    if (myScore !== otherScore) {
      winnerId = myScore > otherScore ? player.userId : otherId || 'draw';
    } else if (state.correctCount !== (completeCheck.otherCorrect || 0)) {
      winnerId = state.correctCount > (completeCheck.otherCorrect || 0) ? player.userId : otherId || 'draw';
    } else if (state.elapsedMs !== (completeCheck.otherElapsedMs || 0)) {
      winnerId = state.elapsedMs < (completeCheck.otherElapsedMs || 0) ? player.userId : otherId || 'draw';
    }
    patch.status = 'completed';
    patch.winnerId = winnerId;
  }

  await writeDocToAllDbs('game_contests', cleanCode, sanitizeForFirestore(patch), false).catch(() => {});
}

export async function finalizeFirestoreMatchOnTimeout(
  roomCode: string,
  latest: FirestoreContestRecord
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode || latest.status === 'completed') return;

  const hScore = latest.hostScore || 0;
  const oScore = latest.opponentScore || 0;
  let winnerId = 'draw';
  if (hScore !== oScore) {
    winnerId = hScore > oScore ? latest.hostId : latest.opponentId || 'draw';
  } else if ((latest.hostCorrectCount || 0) !== (latest.opponentCorrectCount || 0)) {
    winnerId =
      (latest.hostCorrectCount || 0) > (latest.opponentCorrectCount || 0)
        ? latest.hostId
        : latest.opponentId || 'draw';
  }

  await writeDocToAllDbs(
    'game_contests',
    cleanCode,
    sanitizeForFirestore({
      status: 'completed',
      winnerId,
      updatedAt: new Date().toISOString(),
    }),
    false
  ).catch(() => {});
}

export async function submitHostAsyncScore(
  roomCode: string,
  result: { score: number; correctCount: number; elapsedMs: number }
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  const nowIso = new Date().toISOString();
  await writeDocToAllDbs(
    'game_contests',
    cleanCode,
    {
      contestType: 'async',
      status: 'awaiting_opponent',
      hostScore: Math.round(result.score),
      hostCorrectCount: Math.round(result.correctCount),
      hostElapsedMs: Math.round(result.elapsedMs),
      hostCompletedAt: nowIso,
      updatedAt: nowIso,
    },
    false
  );
}

export async function submitOpponentAsyncScore(
  contest: FirestoreContestRecord,
  opponent: { userId: string; fullName: string; role: string },
  result: { score: number; correctCount: number; elapsedMs: number }
): Promise<{ winnerId: string }> {
  const cleanCode = contest.roomCode.trim().toUpperCase();
  const nowIso = new Date().toISOString();

  let winnerId = 'draw';
  if (result.score !== contest.hostScore) {
    winnerId = result.score > contest.hostScore ? opponent.userId : contest.hostId;
  } else if (result.correctCount !== contest.hostCorrectCount) {
    winnerId = result.correctCount > contest.hostCorrectCount ? opponent.userId : contest.hostId;
  } else if (result.elapsedMs !== contest.hostElapsedMs) {
    winnerId = result.elapsedMs < contest.hostElapsedMs ? opponent.userId : contest.hostId;
  }

  await writeDocToAllDbs(
    'game_contests',
    cleanCode,
    {
      status: 'completed',
      opponentId: opponent.userId,
      opponentName: opponent.fullName,
      opponentRole: opponent.role,
      opponentScore: Math.round(result.score),
      opponentCorrectCount: Math.round(result.correctCount),
      opponentElapsedMs: Math.round(result.elapsedMs),
      opponentCompletedAt: nowIso,
      winnerId,
      updatedAt: nowIso,
    },
    false
  );

  // Send real-time Firestore notification to host with outcome
  const hostResultText =
    winnerId === 'draw'
      ? `tied ${result.score}–${contest.hostScore}`
      : winnerId === contest.hostId
      ? `scored ${result.score} vs your ${contest.hostScore} — you won!`
      : `scored ${result.score} vs your ${contest.hostScore} to win`;

  await writeDocToAllDbs(
    'notifications',
    `contest_done_${cleanCode}_${opponent.userId}`,
    {
      userId: contest.hostId,
      title: `Game Completed (${cleanCode})`,
      message: `${opponent.fullName} played your ${formatGameModeLabel(contest.mode)} invite and ${hostResultText}`,
      type: 'contest_result',
      relatedId: cleanCode,
      read: false,
      createdAt: nowIso,
    },
    false
  ).catch(() => {});

  return { winnerId };
}

export async function finalizeLiveContestRecord(params: {
  roomCode: string;
  opponent?: { userId: string; fullName: string; role: string };
  hostScore: number;
  hostCorrectCount: number;
  hostElapsedMs: number;
  opponentScore: number;
  opponentCorrectCount: number;
  opponentElapsedMs: number;
  winnerId: string | null;
}): Promise<void> {
  const cleanCode = params.roomCode.trim().toUpperCase();
  const nowIso = new Date().toISOString();
  await writeDocToAllDbs(
    'game_contests',
    cleanCode,
    sanitizeForFirestore({
      status: 'completed',
      opponentId: params.opponent?.userId,
      opponentName: params.opponent?.fullName,
      opponentRole: params.opponent?.role,
      hostScore: params.hostScore,
      hostCorrectCount: params.hostCorrectCount,
      hostElapsedMs: params.hostElapsedMs,
      opponentScore: params.opponentScore,
      opponentCorrectCount: params.opponentCorrectCount,
      opponentElapsedMs: params.opponentElapsedMs,
      winnerId: params.winnerId,
      updatedAt: nowIso,
    }),
    false
  ).catch(() => {});
}

export async function claimSharedMemoryPairFirestore(params: {
  roomCode: string;
  userId: string;
  playerName: string;
  playerRole: string;
  pairId: string;
  deckPoints: number;
  deckPairCount: number;
  elapsedMs: number;
  remainingSec: number;
}): Promise<{
  ok: boolean;
  alreadyClaimed: boolean;
  claimedByName?: string;
  earned: number;
  newScore: number;
  newCorrectCount: number;
  sharedMatchedPairs: Record<string, ContestSharedMatchClaim>;
  finished: boolean;
}> {
  const cleanCode = params.roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) {
    return {
      ok: false,
      alreadyClaimed: false,
      earned: 0,
      newScore: 0,
      newCorrectCount: 0,
      sharedMatchedPairs: {},
      finished: false,
    };
  }

  const ref = doc(primaryDb, 'game_contests', cleanCode);
  let resultSummary = {
    ok: false,
    alreadyClaimed: false,
    claimedByName: undefined as string | undefined,
    earned: 0,
    newScore: 0,
    newCorrectCount: 0,
    sharedMatchedPairs: {} as Record<string, ContestSharedMatchClaim>,
    finished: false,
    mirrorPatch: null as Record<string, any> | null,
  };

  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreContestRecord;
      if (data.status === 'completed') {
        resultSummary.sharedMatchedPairs = data.sharedMatchedPairs || {};
        resultSummary.finished = true;
        return;
      }

      const existingMap: Record<string, ContestSharedMatchClaim> = {
        ...(data.sharedMatchedPairs || {}),
      };
      const existingClaim = existingMap[params.pairId];
      if (existingClaim) {
        const isHost = data.hostId === params.userId;
        resultSummary = {
          ok: false,
          alreadyClaimed: true,
          claimedByName: existingClaim.playerName,
          earned: 0,
          newScore: isHost ? data.hostScore || 0 : data.opponentScore || 0,
          newCorrectCount: isHost ? data.hostCorrectCount || 0 : data.opponentCorrectCount || 0,
          sharedMatchedPairs: existingMap,
          finished: false,
          mirrorPatch: null,
        };
        return;
      }

      existingMap[params.pairId] = {
        userId: params.userId,
        playerName: params.playerName,
      };

      const isHost = data.hostId === params.userId;
      const earned = Math.round(params.deckPoints / Math.max(1, params.deckPairCount));
      const totalMatched = Object.keys(existingMap).length;
      const boardComplete = totalMatched >= params.deckPairCount;
      const prevScore = isHost ? data.hostScore || 0 : data.opponentScore || 0;
      const prevCorrect = isHost ? data.hostCorrectCount || 0 : data.opponentCorrectCount || 0;
      const newScore = prevScore + earned;
      const newCorrect = prevCorrect + 1;
      const nowIso = new Date().toISOString();

      const patch: Record<string, any> = {
        sharedMatchedPairs: existingMap,
        updatedAt: nowIso,
      };
      if (isHost) {
        patch.hostScore = newScore;
        patch.hostCorrectCount = newCorrect;
        patch.hostRoundIndex = totalMatched;
        patch.hostElapsedMs = Math.round(params.elapsedMs);
        if (boardComplete) patch.hostFinished = true;
      } else {
        patch.opponentId = params.userId;
        patch.opponentName = params.playerName;
        patch.opponentRole = params.playerRole;
        patch.opponentScore = newScore;
        patch.opponentCorrectCount = newCorrect;
        patch.opponentRoundIndex = totalMatched;
        patch.opponentElapsedMs = Math.round(params.elapsedMs);
        if (boardComplete) patch.opponentFinished = true;
      }

      if (boardComplete) {
        const finalH = isHost ? newScore : data.hostScore || 0;
        const finalO = !isHost ? newScore : data.opponentScore || 0;
        let winnerId = 'draw';
        if (finalH !== finalO) {
          winnerId = finalH > finalO ? data.hostId : data.opponentId || params.userId;
        }
        patch.hostFinished = true;
        patch.opponentFinished = true;
        patch.status = 'completed';
        patch.winnerId = winnerId;
      }

      tx.update(ref, sanitizeForFirestore(patch));
      resultSummary = {
        ok: true,
        alreadyClaimed: false,
        claimedByName: undefined,
        earned,
        newScore,
        newCorrectCount: newCorrect,
        sharedMatchedPairs: existingMap,
        finished: boardComplete,
        mirrorPatch: patch,
      };
    });

    if (resultSummary.mirrorPatch && db && db !== primaryDb) {
      await writeDocToAllDbs('game_contests', cleanCode, sanitizeForFirestore(resultSummary.mirrorPatch), false).catch(() => {});
    }
  } catch {}

  return {
    ok: resultSummary.ok,
    alreadyClaimed: resultSummary.alreadyClaimed,
    claimedByName: resultSummary.claimedByName,
    earned: resultSummary.earned,
    newScore: resultSummary.newScore,
    newCorrectCount: resultSummary.newCorrectCount,
    sharedMatchedPairs: resultSummary.sharedMatchedPairs,
    finished: resultSummary.finished,
  };
}

export async function submitSharedWordSolveFirestore(params: {
  roomCode: string;
  userId: string;
  playerName: string;
  playerRole: string;
  itemId: string;
  basePoints: number;
  streak: number;
  remainingSec: number;
  durationSec: number;
  totalQuestions: number;
  currentRoundIndex: number;
  elapsedMs: number;
  isSkip?: boolean;
}): Promise<{
  ok: boolean;
  earned: number;
  runnerUp: boolean;
  firstSolverName?: string;
  sharedRoundIndex: number;
  sharedRoundDeadlineAt: number | null;
  finished: boolean;
  newScore: number;
  newCorrectCount: number;
}> {
  const cleanCode = params.roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) {
    return {
      ok: false,
      earned: 0,
      runnerUp: false,
      sharedRoundIndex: params.currentRoundIndex,
      sharedRoundDeadlineAt: null,
      finished: false,
      newScore: 0,
      newCorrectCount: 0,
    };
  }

  const ref = doc(primaryDb, 'game_contests', cleanCode);
  let out = {
    ok: false,
    earned: 0,
    runnerUp: false,
    firstSolverName: undefined as string | undefined,
    sharedRoundIndex: params.currentRoundIndex,
    sharedRoundDeadlineAt: null as number | null,
    finished: false,
    newScore: 0,
    newCorrectCount: 0,
    mirrorPatch: null as Record<string, any> | null,
  };

  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreContestRecord;
      if (data.status === 'completed') {
        out.finished = true;
        return;
      }

      const activeRound = typeof data.sharedRoundIndex === 'number' ? data.sharedRoundIndex : 0;
      if (activeRound !== params.currentRoundIndex) {
        out.sharedRoundIndex = activeRound;
        out.sharedRoundDeadlineAt = data.sharedRoundDeadlineAt ?? null;
        return;
      }

      const solvers: Record<string, ContestQuestionSolverState> = {
        ...(data.questionSolvers || {}),
      };
      const existing = solvers[params.itemId];
      const isHost = data.hostId === params.userId;
      const prevScore = isHost ? data.hostScore || 0 : data.opponentScore || 0;
      const prevCorrect = isHost ? data.hostCorrectCount || 0 : data.opponentCorrectCount || 0;

      if (existing && existing.solvedByIds.includes(params.userId)) {
        out.sharedRoundIndex = activeRound;
        out.sharedRoundDeadlineAt = data.sharedRoundDeadlineAt ?? null;
        out.newScore = prevScore;
        out.newCorrectCount = prevCorrect;
        return;
      }

      let earned = 0;
      let runnerUp = false;
      let firstSolverName: string | undefined;

      if (params.isSkip) {
        if (!existing) {
          solvers[params.itemId] = {
            firstSolverId: '',
            firstSolverName: '',
            firstPoints: 0,
            solvedByIds: [params.userId],
            solvedPoints: { [params.userId]: 0 },
          };
        } else {
          solvers[params.itemId] = {
            ...existing,
            solvedByIds: [...existing.solvedByIds, params.userId],
            solvedPoints: { ...(existing.solvedPoints || {}), [params.userId]: 0 },
          };
        }
      } else if (!existing || !existing.firstSolverId) {
        const speedBonus =
          Math.round((Math.max(0, params.remainingSec) / Math.max(1, params.durationSec)) * 30) +
          25;
        const streakBonus = Math.min(Math.max(0, params.streak - 1), 5) * 15;
        earned = params.basePoints + speedBonus + streakBonus;
        solvers[params.itemId] = {
          firstSolverId: params.userId,
          firstSolverName: params.playerName,
          firstPoints: earned,
          solvedByIds: [...(existing?.solvedByIds || []), params.userId],
          solvedPoints: { ...(existing?.solvedPoints || {}), [params.userId]: earned },
        };
      } else {
        runnerUp = true;
        firstSolverName = existing.firstSolverName;
        const streakBonus = Math.min(Math.max(0, params.streak - 1), 5) * 15;
        earned = Math.max(
          20,
          Math.min(existing.firstPoints - 25, Math.round(params.basePoints * 0.65) + Math.min(streakBonus, 15))
        );
        solvers[params.itemId] = {
          ...existing,
          solvedByIds: [...existing.solvedByIds, params.userId],
          solvedPoints: { ...(existing.solvedPoints || {}), [params.userId]: earned },
        };
      }

      const solverEntry = solvers[params.itemId];
      const bothHandled = solverEntry.solvedByIds.length >= 2;
      const nextRoundIndex = bothHandled
        ? Math.min(params.totalQuestions, activeRound + 1)
        : activeRound;
      const nextDeadlineAt = bothHandled ? null : data.sharedRoundDeadlineAt || Date.now() + 6000;
      const isDone = nextRoundIndex >= params.totalQuestions;

      const newScore = prevScore + earned;
      const newCorrect = prevCorrect + (params.isSkip ? 0 : 1);
      const nowIso = new Date().toISOString();

      const patch: Record<string, any> = {
        questionSolvers: solvers,
        sharedRoundIndex: nextRoundIndex,
        sharedRoundDeadlineAt: nextDeadlineAt,
        updatedAt: nowIso,
      };

      if (isHost) {
        patch.hostScore = newScore;
        patch.hostCorrectCount = newCorrect;
        patch.hostRoundIndex = nextRoundIndex;
        patch.hostElapsedMs = Math.round(params.elapsedMs);
        if (isDone) patch.hostFinished = true;
      } else {
        patch.opponentId = params.userId;
        patch.opponentName = params.playerName;
        patch.opponentRole = params.playerRole;
        patch.opponentScore = newScore;
        patch.opponentCorrectCount = newCorrect;
        patch.opponentRoundIndex = nextRoundIndex;
        patch.opponentElapsedMs = Math.round(params.elapsedMs);
        if (isDone) patch.opponentFinished = true;
      }

      if (isDone) {
        const finalH = isHost ? newScore : data.hostScore || 0;
        const finalO = !isHost ? newScore : data.opponentScore || 0;
        let winnerId = 'draw';
        if (finalH !== finalO) {
          winnerId = finalH > finalO ? data.hostId : data.opponentId || params.userId;
        }
        patch.hostFinished = true;
        patch.opponentFinished = true;
        patch.status = 'completed';
        patch.winnerId = winnerId;
      }

      tx.update(ref, sanitizeForFirestore(patch));
      out = {
        ok: true,
        earned,
        runnerUp,
        firstSolverName,
        sharedRoundIndex: nextRoundIndex,
        sharedRoundDeadlineAt: nextDeadlineAt,
        finished: isDone,
        newScore,
        newCorrectCount: newCorrect,
        mirrorPatch: patch,
      };
    });

    if (out.mirrorPatch && db && db !== primaryDb) {
      await writeDocToAllDbs('game_contests', cleanCode, sanitizeForFirestore(out.mirrorPatch), false).catch(() => {});
    }
  } catch {}

  return {
    ok: out.ok,
    earned: out.earned,
    runnerUp: out.runnerUp,
    firstSolverName: out.firstSolverName,
    sharedRoundIndex: out.sharedRoundIndex,
    sharedRoundDeadlineAt: out.sharedRoundDeadlineAt,
    finished: out.finished,
    newScore: out.newScore,
    newCorrectCount: out.newCorrectCount,
  };
}

export async function advanceSharedWordRoundFirestore(
  roomCode: string,
  expectedRoundIndex: number,
  totalQuestions: number
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) return;

  const ref = doc(primaryDb, 'game_contests', cleanCode);
  let mirrorPatch: Record<string, any> | null = null;
  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreContestRecord;
      if (data.status === 'completed') return;
      const activeRound = typeof data.sharedRoundIndex === 'number' ? data.sharedRoundIndex : 0;
      if (activeRound !== expectedRoundIndex) return;
      if (!data.sharedRoundDeadlineAt || Date.now() < data.sharedRoundDeadlineAt - 300) return;

      const nextRoundIndex = Math.min(totalQuestions, activeRound + 1);
      const isDone = nextRoundIndex >= totalQuestions;
      const nowIso = new Date().toISOString();
      const patch: Record<string, any> = {
        sharedRoundIndex: nextRoundIndex,
        sharedRoundDeadlineAt: null,
        hostRoundIndex: nextRoundIndex,
        opponentRoundIndex: nextRoundIndex,
        updatedAt: nowIso,
      };
      if (isDone) {
        const hScore = data.hostScore || 0;
        const oScore = data.opponentScore || 0;
        let winnerId = 'draw';
        if (hScore !== oScore) {
          winnerId = hScore > oScore ? data.hostId : data.opponentId || 'draw';
        }
        patch.hostFinished = true;
        patch.opponentFinished = true;
        patch.status = 'completed';
        patch.winnerId = winnerId;
      }
      tx.update(ref, sanitizeForFirestore(patch));
      mirrorPatch = patch;
    });

    if (mirrorPatch && db && db !== primaryDb) {
      await writeDocToAllDbs('game_contests', cleanCode, sanitizeForFirestore(mirrorPatch), false).catch(() => {});
    }
  } catch {}
}

// ============================================================================
// REAL-TIME SHARED FIRESTORE SCRABBLE MUTATIONS (ATOMIC TRANSACTIONS)
// Guarantees both players ALWAYS share the exact same board, bag, racks & turns
// even across Cloud Run instances or WebSocket reconnects.
// ============================================================================

export async function ensureScrabbleStateInitializedFirestore(
  roomCode: string
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) return;
  const ref = doc(primaryDb, 'game_contests', cleanCode);
  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreContestRecord;
      if (data.mode !== 'word_scramble' || data.scrabbleState || data.status === 'completed') return;
      const nextScrabble = buildInitialFirestoreScrabbleState(
        data.seed || data.roomCode,
        data.hostId,
        data.turnDurationSec || 45
      );
      tx.update(
        ref,
        sanitizeForFirestore({
          scrabbleState: nextScrabble,
          updatedAt: new Date().toISOString(),
        })
      );
    });
  } catch {}
}

export async function playScrabbleMoveFirestore(params: {
  roomCode: string;
  userId: string;
  playerName: string;
  placements: ScrabblePlacement[];
}): Promise<{ ok: boolean; error?: string }> {
  const cleanCode = params.roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) return { ok: false, error: 'Room unavailable.' };

  const ref = doc(primaryDb, 'game_contests', cleanCode);
  let out: { ok: boolean; error?: string } = { ok: false };

  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        out = { ok: false, error: 'Match not found.' };
        return;
      }
      const data = snap.data() as FirestoreContestRecord;
      if (data.status === 'completed') {
        out = { ok: false, error: 'Match already ended.' };
        return;
      }

      const scrabble =
        data.scrabbleState ||
        buildInitialFirestoreScrabbleState(
          data.seed || data.roomCode,
          data.hostId,
          data.turnDurationSec || 45
        );

      if (scrabble.turnUserId !== params.userId) {
        out = { ok: false, error: 'Wait for your turn.' };
        return;
      }

      const isHost = data.hostId === params.userId;
      const myRack: ScrabbleTile[] = isHost
        ? scrabble.hostRack || []
        : scrabble.opponentRack || [];
      const rackMap = new Map(myRack.map((t) => [t.id, t]));

      const resolvedPlacements: ScrabblePlacement[] = [];
      for (const p of params.placements) {
        const owned = rackMap.get(p.tile.id);
        if (!owned) {
          out = { ok: false, error: 'Tile is no longer in your rack.' };
          return;
        }
        resolvedPlacements.push({
          row: p.row,
          col: p.col,
          tile: owned,
          assignedLetter: p.assignedLetter || p.tile.assignedLetter,
        });
      }

      const currentBoard = deserializeBoardFromFirestore(scrabble.boardCells);
      const validation = validateAndScoreScrabbleMove(
        currentBoard,
        resolvedPlacements,
        params.userId
      );
      if (!validation.valid || !validation.nextBoard) {
        out = { ok: false, error: validation.error || 'Invalid word placement.' };
        return;
      }

      const usedIds = new Set(resolvedPlacements.map((p) => p.tile.id));
      const keptRack = myRack.filter((t) => !usedIds.has(t.id));
      const drawNeeded = Math.max(0, 7 - keptRack.length);
      const { drawn, remainingBag } = drawScrabbleTiles(scrabble.bag || [], drawNeeded);
      const nextMyRack = [...keptRack, ...drawn];

      const nextHostRack = isHost ? nextMyRack : scrabble.hostRack || [];
      const nextOppRack = !isHost ? nextMyRack : scrabble.opponentRack || [];

      const nextHostScore = isHost
        ? (data.hostScore || 0) + validation.totalPoints
        : data.hostScore || 0;
      const nextOppScore = !isHost
        ? (data.opponentScore || 0) + validation.totalPoints
        : data.opponentScore || 0;
      const nextHostWords = isHost
        ? (data.hostCorrectCount || 0) + validation.wordsFormed.length
        : data.hostCorrectCount || 0;
      const nextOppWords = !isHost
        ? (data.opponentCorrectCount || 0) + validation.wordsFormed.length
        : data.opponentCorrectCount || 0;

      const moveRec: ScrabbleMoveRecord = {
        id: `fs_mv_${Date.now()}_${scrabble.turnNumber}`,
        userId: params.userId,
        playerName: params.playerName,
        type: 'play',
        points: validation.totalPoints,
        wordsFormed: validation.wordsFormed,
        createdAt: Date.now(),
      };

      const nextTurnUserId = isHost
        ? data.opponentId || data.hostId
        : data.hostId;
      const turnDurSec = scrabble.turnDurationSec || data.turnDurationSec || 45;
      const isGameOver = nextMyRack.length === 0 && remainingBag.length === 0;

      const nextScrabble: FirestoreScrabbleState = {
        boardCells: serializeBoardForFirestore(validation.nextBoard),
        bag: remainingBag,
        hostRack: nextHostRack,
        opponentRack: nextOppRack,
        turnUserId: nextTurnUserId,
        turnDeadlineAt: isGameOver ? null : Date.now() + turnDurSec * 1000,
        turnDurationSec: turnDurSec,
        passStreak: 0,
        turnNumber: (scrabble.turnNumber || 1) + 1,
        moveHistory: [moveRec, ...(scrabble.moveHistory || [])].slice(0, 24),
      };

      const nowIso = new Date().toISOString();
      let finalH = nextHostScore;
      let finalO = nextOppScore;
      const patch: Record<string, any> = {
        scrabbleState: nextScrabble,
        hostScore: finalH,
        opponentScore: finalO,
        hostCorrectCount: nextHostWords,
        opponentCorrectCount: nextOppWords,
        updatedAt: nowIso,
      };

      if (isGameOver) {
        const oppId = data.opponentId || 'opponent';
        const deltas = computeEndOfGameRackDelta({
          [data.hostId]: nextHostRack,
          [oppId]: nextOppRack,
        });
        finalH = Math.max(0, finalH + (deltas[data.hostId] || 0));
        finalO = Math.max(0, finalO + (deltas[oppId] || 0));
        patch.hostScore = finalH;
        patch.opponentScore = finalO;
        patch.hostFinished = true;
        patch.opponentFinished = true;
        patch.status = 'completed';
        patch.winnerId =
          finalH === finalO ? 'draw' : finalH > finalO ? data.hostId : oppId;
      }

      tx.update(ref, sanitizeForFirestore(patch));
      out = { ok: true };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_contests/${cleanCode}`);
    out = { ok: false, error: 'Could not sync move. Try again.' };
  }

  return out;
}

export async function swapScrabbleTilesFirestore(params: {
  roomCode: string;
  userId: string;
  playerName: string;
  tileIds: string[];
}): Promise<{ ok: boolean; error?: string }> {
  const cleanCode = params.roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) return { ok: false, error: 'Room unavailable.' };

  const ref = doc(primaryDb, 'game_contests', cleanCode);
  let out: { ok: boolean; error?: string } = { ok: false };

  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreContestRecord;
      if (data.status === 'completed' || !data.scrabbleState) return;
      const scrabble = data.scrabbleState;
      if (scrabble.turnUserId !== params.userId) {
        out = { ok: false, error: 'Wait for your turn.' };
        return;
      }
      if ((scrabble.bag || []).length === 0) {
        out = { ok: false, error: 'Tile bag is empty.' };
        return;
      }

      const isHost = data.hostId === params.userId;
      const myRack = isHost ? scrabble.hostRack || [] : scrabble.opponentRack || [];
      const pickSet = new Set(params.tileIds);
      const toReturn = myRack.filter((t) => pickSet.has(t.id));
      const kept = myRack.filter((t) => !pickSet.has(t.id));
      if (toReturn.length === 0) return;

      const { newTiles, nextBag } = swapScrabbleTilesInBag(
        scrabble.bag || [],
        toReturn,
        `${data.seed}_${scrabble.turnNumber}`
      );
      const nextMyRack = [...kept, ...newTiles];
      const nextHostRack = isHost ? nextMyRack : scrabble.hostRack || [];
      const nextOppRack = !isHost ? nextMyRack : scrabble.opponentRack || [];

      const moveRec: ScrabbleMoveRecord = {
        id: `fs_swap_${Date.now()}_${scrabble.turnNumber}`,
        userId: params.userId,
        playerName: params.playerName,
        type: 'swap',
        points: 0,
        swappedCount: toReturn.length,
        wordsFormed: [],
        createdAt: Date.now(),
      };

      const nextPassStreak = (scrabble.passStreak || 0) + 1;
      const isGameOver = nextPassStreak >= 4;
      const turnDurSec = scrabble.turnDurationSec || data.turnDurationSec || 45;
      const nextTurnUserId = isHost ? data.opponentId || data.hostId : data.hostId;

      const nextScrabble: FirestoreScrabbleState = {
        ...scrabble,
        bag: nextBag,
        hostRack: nextHostRack,
        opponentRack: nextOppRack,
        turnUserId: nextTurnUserId,
        turnDeadlineAt: isGameOver ? null : Date.now() + turnDurSec * 1000,
        passStreak: nextPassStreak,
        turnNumber: (scrabble.turnNumber || 1) + 1,
        moveHistory: [moveRec, ...(scrabble.moveHistory || [])].slice(0, 24),
      };

      const patch: Record<string, any> = {
        scrabbleState: nextScrabble,
        updatedAt: new Date().toISOString(),
      };

      if (isGameOver) {
        const oppId = data.opponentId || 'opponent';
        const deltas = computeEndOfGameRackDelta({
          [data.hostId]: nextHostRack,
          [oppId]: nextOppRack,
        });
        const finalH = Math.max(0, (data.hostScore || 0) + (deltas[data.hostId] || 0));
        const finalO = Math.max(0, (data.opponentScore || 0) + (deltas[oppId] || 0));
        patch.hostScore = finalH;
        patch.opponentScore = finalO;
        patch.hostFinished = true;
        patch.opponentFinished = true;
        patch.status = 'completed';
        patch.winnerId =
          finalH === finalO ? 'draw' : finalH > finalO ? data.hostId : oppId;
      }

      tx.update(ref, sanitizeForFirestore(patch));
      out = { ok: true };
    });
  } catch {}

  return out;
}

export async function passOrTimeoutScrabbleTurnFirestore(params: {
  roomCode: string;
  expectedTurnNumber?: number;
  actingUserId: string;
  actingPlayerName: string;
  timedOut: boolean;
}): Promise<{ ok: boolean }> {
  const cleanCode = params.roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) return { ok: false };

  const ref = doc(primaryDb, 'game_contests', cleanCode);
  let ok = false;

  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreContestRecord;
      if (data.status === 'completed' || !data.scrabbleState) return;
      const scrabble = data.scrabbleState;

      if (
        typeof params.expectedTurnNumber === 'number' &&
        scrabble.turnNumber !== params.expectedTurnNumber
      ) {
        return;
      }
      if (!params.timedOut && scrabble.turnUserId !== params.actingUserId) return;
      if (
        params.timedOut &&
        scrabble.turnDeadlineAt &&
        Date.now() < scrabble.turnDeadlineAt - 400
      ) {
        return;
      }

      const activeTurnUserId = scrabble.turnUserId;
      const isHostTurn = activeTurnUserId === data.hostId;
      const turnPlayerName = isHostTurn
        ? data.hostName
        : data.opponentName || params.actingPlayerName;

      const penalty = params.timedOut ? -1 : 0;
      const nextHostScore = isHostTurn
        ? Math.max(0, (data.hostScore || 0) + penalty)
        : data.hostScore || 0;
      const nextOppScore = !isHostTurn
        ? Math.max(0, (data.opponentScore || 0) + penalty)
        : data.opponentScore || 0;

      const moveRec: ScrabbleMoveRecord = {
        id: `fs_${params.timedOut ? 'to' : 'pass'}_${Date.now()}_${scrabble.turnNumber}`,
        userId: activeTurnUserId,
        playerName: turnPlayerName,
        type: 'pass',
        points: penalty,
        timedOut: params.timedOut,
        wordsFormed: [],
        createdAt: Date.now(),
      };

      const nextPassStreak = (scrabble.passStreak || 0) + 1;
      const isGameOver = nextPassStreak >= 4;
      const turnDurSec = scrabble.turnDurationSec || data.turnDurationSec || 45;
      const nextTurnUserId = isHostTurn ? data.opponentId || data.hostId : data.hostId;

      const nextScrabble: FirestoreScrabbleState = {
        ...scrabble,
        turnUserId: nextTurnUserId,
        turnDeadlineAt: isGameOver ? null : Date.now() + turnDurSec * 1000,
        passStreak: nextPassStreak,
        turnNumber: (scrabble.turnNumber || 1) + 1,
        moveHistory: [moveRec, ...(scrabble.moveHistory || [])].slice(0, 24),
      };

      const patch: Record<string, any> = {
        scrabbleState: nextScrabble,
        hostScore: nextHostScore,
        opponentScore: nextOppScore,
        updatedAt: new Date().toISOString(),
      };

      if (isGameOver) {
        const oppId = data.opponentId || 'opponent';
        const deltas = computeEndOfGameRackDelta({
          [data.hostId]: scrabble.hostRack || [],
          [oppId]: scrabble.opponentRack || [],
        });
        const finalH = Math.max(0, nextHostScore + (deltas[data.hostId] || 0));
        const finalO = Math.max(0, nextOppScore + (deltas[oppId] || 0));
        patch.hostScore = finalH;
        patch.opponentScore = finalO;
        patch.hostFinished = true;
        patch.opponentFinished = true;
        patch.status = 'completed';
        patch.winnerId =
          finalH === finalO ? 'draw' : finalH > finalO ? data.hostId : oppId;
      }

      tx.update(ref, sanitizeForFirestore(patch));
      ok = true;
    });
  } catch {}

  return { ok };
}

// ============================================================================
// CONTINUE PLAYING / INSTANT REMATCH (NO NEW CODE NEEDED)
// ============================================================================

export async function requestOrAcceptRematchFirestore(params: {
  roomCode: string;
  user: { userId: string; fullName: string; role: string; phone?: string };
  nextMode?: GameMode;
  nextLevel?: GameLevel;
}): Promise<{ ok: boolean; rematchContest?: FirestoreContestRecord; waitingForOpponent?: boolean }> {
  const cleanCode = params.roomCode.trim().toUpperCase();
  const primaryDb = appletDb || db;
  if (!cleanCode || !primaryDb) return { ok: false };

  const current = await getFirestoreContest(cleanCode);
  if (!current) return { ok: false };

  // If rematch room was already generated by the other player, join it right away!
  if (current.rematchRoomCode) {
    const nextRec = await getFirestoreContest(current.rematchRoomCode);
    if (nextRec) {
      return { ok: true, rematchContest: nextRec };
    }
  }

  const targetMode: GameMode =
    params.nextMode || current.rematchMode || (current.mode === 'clinical_case' ? 'word_scramble' : current.mode);
  const targetLevel: GameLevel = params.nextLevel || current.rematchLevel || current.level;

  const isHost = current.hostId === params.user.userId;
  const otherUserId = isHost ? current.opponentId : current.hostId;
  const otherName = isHost ? current.opponentName || 'Friend' : current.hostName;
  const otherRole = isHost ? current.opponentRole || 'Radiographer' : current.hostRole;
  const otherPhone = isHost ? current.opponentPhone : current.hostPhone;

  // Generate the linked next match right away so whoever clicks "Continue Playing" enters immediately,
  // and the opponent sees a 1-tap "Continue Playing" button on their screen (and auto-links without any code!)
  const nextContest = await createFirestoreContest({
    mode: targetMode,
    level: targetLevel,
    contestType: current.contestType === 'async' ? 'live' : current.contestType,
    durationSec: current.durationSec,
    turnDurationSec: current.turnDurationSec,
    questionCount: current.questionCount,
    host: {
      userId: params.user.userId,
      fullName: params.user.fullName,
      role: params.user.role,
      phone: params.user.phone || (isHost ? current.hostPhone : current.opponentPhone),
    },
    invitedUserId: otherUserId,
    invitedName: otherName,
  });

  // Pre-seed opponent metadata (not yet present until they click Continue)
  if (otherUserId) {
    const nextRef = doc(primaryDb, 'game_contests', nextContest.roomCode);
    await updateDoc(
      nextRef,
      sanitizeForFirestore({
        opponentId: otherUserId,
        opponentName: otherName,
        opponentRole: otherRole,
        opponentPhone: otherPhone || undefined,
        hostPresent: true,
        updatedAt: new Date().toISOString(),
      })
    ).catch(() => {});
  }

  // Link rematchRoomCode atomically on the completed contest (first writer wins)
  const oldRef = doc(primaryDb, 'game_contests', cleanCode);
  let winningRoomCode = nextContest.roomCode;
  try {
    await runTransaction(primaryDb, async (tx) => {
      const snap = await tx.get(oldRef);
      if (!snap.exists()) return;
      const latest = snap.data() as FirestoreContestRecord;
      if (latest.rematchRoomCode) {
        winningRoomCode = latest.rematchRoomCode;
        return;
      }
      const nextRequests = {
        ...(latest.rematchRequestedBy || {}),
        [params.user.userId]: true,
      };
      tx.update(
        oldRef,
        sanitizeForFirestore({
          rematchRequestedBy: nextRequests,
          rematchRoomCode: nextContest.roomCode,
          rematchMode: targetMode,
          rematchLevel: targetLevel,
          updatedAt: new Date().toISOString(),
        })
      );
    });
  } catch {}

  const finalContest =
    winningRoomCode === nextContest.roomCode
      ? { ...nextContest, hostPresent: true }
      : (await getFirestoreContest(winningRoomCode)) || nextContest;

  // Also send a direct Firestore invite so even if opponent already left the screen they get a 1-tap banner
  if (otherUserId && otherUserId !== params.user.userId && winningRoomCode === nextContest.roomCode) {
    await sendDirectGameInviteFirestore(otherUserId, {
      roomCode: finalContest.roomCode,
      fromUserId: params.user.userId,
      fromName: params.user.fullName,
      fromRole: params.user.role,
      mode: targetMode,
      level: targetLevel,
      durationSec: finalContest.durationSec,
      turnDurationSec: finalContest.turnDurationSec,
      questionCount: finalContest.questionCount,
      isRematch: true,
    });
  }

  return { ok: true, rematchContest: finalContest };
}

// ============================================================================
// RECENT OPPONENTS HISTORY & DIRECT IN-APP INVITES (PLAY AGAIN WITHOUT CODES)
// ============================================================================

const RECENT_OPPONENTS_STORAGE_PREFIX = 'studirad_recent_opponents_v1_';

export function loadCachedRecentOpponents(userId: string): RecentOpponentRecord[] {
  if (!userId || userId === 'guest') return [];
  try {
    const raw = localStorage.getItem(`${RECENT_OPPONENTS_STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedRecentOpponents(userId: string, list: RecentOpponentRecord[]): void {
  if (!userId || userId === 'guest') return;
  try {
    localStorage.setItem(`${RECENT_OPPONENTS_STORAGE_PREFIX}${userId}`, JSON.stringify(list.slice(0, 12)));
  } catch {}
}

export async function recordRecentOpponentFirestore(
  userId: string,
  entry: {
    opponentId: string;
    opponentName: string;
    opponentRole: string;
    opponentPhone?: string;
    mode: GameMode;
    level: GameLevel;
    roomCode: string;
    didWin: boolean;
  }
): Promise<void> {
  if (!userId || userId === 'guest' || !entry.opponentId || entry.opponentId === userId) return;

  const nowIso = new Date().toISOString();
  const cached = loadCachedRecentOpponents(userId);
  const prevLocal = cached.find((o) => o.opponentId === entry.opponentId);
  const nextLocalRecord: RecentOpponentRecord = {
    opponentId: entry.opponentId,
    opponentName: entry.opponentName || prevLocal?.opponentName || 'Friend',
    opponentRole: entry.opponentRole || prevLocal?.opponentRole || 'Radiographer',
    opponentPhone: entry.opponentPhone || prevLocal?.opponentPhone,
    lastMode: entry.mode === 'clinical_case' ? 'word_scramble' : entry.mode,
    lastLevel: entry.level,
    lastRoomCode: entry.roomCode,
    matchesPlayed: (prevLocal?.matchesPlayed || 0) + 1,
    wins: (prevLocal?.wins || 0) + (entry.didWin ? 1 : 0),
    lastPlayedAt: nowIso,
  };
  const mergedLocal = [
    nextLocalRecord,
    ...cached.filter((o) => o.opponentId !== entry.opponentId),
  ].slice(0, 12);
  saveCachedRecentOpponents(userId, mergedLocal);

  const primaryDb = appletDb || db;
  if (!primaryDb) return;
  const ref = doc(primaryDb, 'users', userId, 'game_opponents', entry.opponentId);
  try {
    const existingSnap = await getDoc(ref);
    const existing = existingSnap.exists() ? (existingSnap.data() as RecentOpponentRecord) : null;
    const payload: RecentOpponentRecord = {
      opponentId: entry.opponentId,
      opponentName: entry.opponentName || existing?.opponentName || 'Friend',
      opponentRole: entry.opponentRole || existing?.opponentRole || 'Radiographer',
      opponentPhone: entry.opponentPhone || existing?.opponentPhone,
      lastMode: entry.mode === 'clinical_case' ? 'word_scramble' : entry.mode,
      lastLevel: entry.level,
      lastRoomCode: entry.roomCode,
      matchesPlayed: (existing?.matchesPlayed || 0) + 1,
      wins: (existing?.wins || 0) + (entry.didWin ? 1 : 0),
      lastPlayedAt: nowIso,
    };
    await setDoc(ref, sanitizeForFirestore(payload), { merge: true });
  } catch {}
}

export function subscribeRecentOpponents(
  userId: string,
  onUpdate: (opponents: RecentOpponentRecord[]) => void
): () => void {
  if (!userId || userId === 'guest') {
    onUpdate([]);
    return () => {};
  }
  const primaryDb = appletDb || db;
  if (!primaryDb) {
    onUpdate(loadCachedRecentOpponents(userId));
    return () => {};
  }

  try {
    const q = query(
      collection(primaryDb, 'users', userId, 'game_opponents'),
      orderBy('lastPlayedAt', 'desc'),
      limit(12)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: RecentOpponentRecord[] = [];
        snap.forEach((d) => {
          list.push(d.data() as RecentOpponentRecord);
        });
        saveCachedRecentOpponents(userId, list);
        onUpdate(list);
      },
      () => {
        onUpdate(loadCachedRecentOpponents(userId));
      }
    );
  } catch {
    onUpdate(loadCachedRecentOpponents(userId));
    return () => {};
  }
}

export async function sendDirectGameInviteFirestore(
  targetUserId: string,
  invite: {
    roomCode: string;
    fromUserId: string;
    fromName: string;
    fromRole: string;
    mode: GameMode;
    level: GameLevel;
    durationSec?: number;
    turnDurationSec?: number;
    questionCount?: number;
    isRematch?: boolean;
  }
): Promise<void> {
  const primaryDb = appletDb || db;
  if (!primaryDb || !targetUserId || targetUserId === invite.fromUserId) return;
  const nowMs = Date.now();
  const rec: DirectGameInviteRecord = {
    id: invite.roomCode,
    roomCode: invite.roomCode,
    fromUserId: invite.fromUserId,
    fromName: invite.fromName,
    fromRole: invite.fromRole,
    mode: invite.mode,
    level: invite.level,
    durationSec: invite.durationSec,
    turnDurationSec: invite.turnDurationSec,
    questionCount: invite.questionCount,
    isRematch: Boolean(invite.isRematch),
    status: 'pending',
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + CONTEST_INVITE_TTL_MS).toISOString(),
  };
  try {
    await setDoc(
      doc(primaryDb, 'users', targetUserId, 'game_invites', invite.roomCode),
      sanitizeForFirestore(rec),
      { merge: true }
    );
  } catch {}
}

export function subscribeIncomingGameInvites(
  userId: string,
  onUpdate: (invites: DirectGameInviteRecord[]) => void
): () => void {
  if (!userId || userId === 'guest') {
    onUpdate([]);
    return () => {};
  }
  const primaryDb = appletDb || db;
  if (!primaryDb) return () => {};

  try {
    const q = query(
      collection(primaryDb, 'users', userId, 'game_invites'),
      orderBy('createdAt', 'desc'),
      limit(5)
    );
    return onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const active: DirectGameInviteRecord[] = [];
        snap.forEach((d) => {
          const data = d.data() as DirectGameInviteRecord;
          const exp = Date.parse(data.expiresAt || '');
          if (data.status === 'pending' && (!Number.isFinite(exp) || exp > now)) {
            active.push({ ...data, id: d.id });
          }
        });
        onUpdate(active);
      },
      () => {}
    );
  } catch {
    return () => {};
  }
}

export async function respondDirectGameInviteFirestore(
  userId: string,
  inviteId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const primaryDb = appletDb || db;
  if (!primaryDb || !userId || !inviteId) return;
  try {
    await updateDoc(doc(primaryDb, 'users', userId, 'game_invites', inviteId), {
      status,
    });
  } catch {}
}
