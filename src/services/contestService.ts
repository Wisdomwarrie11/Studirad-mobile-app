import { doc, getDoc, onSnapshot, runTransaction } from 'firebase/firestore';
import { appletDb, db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeForFirestore, writeDocToAllDbs } from './firebaseDataService';
import {
  GameLevel,
  GameMode,
  MAX_CONTEST_QUESTIONS,
  generateContestCode,
  selectContestPackIds,
} from '../data/radiographicGameData';
import type {
  ContestQuestionSolverState,
  ContestSharedMatchClaim,
  FirestoreContestRecord,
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

export function buildContestInviteUrl(roomCode: string): string {
  const cleanCode = roomCode.trim().toUpperCase();
  if (typeof window === 'undefined') return `https://studirad.org/?contest=${cleanCode}`;
  return `${window.location.origin}/?contest=${encodeURIComponent(cleanCode)}`;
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

export async function getFirestoreContest(roomCode: string): Promise<FirestoreContestRecord | null> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return null;

  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const snap = await getDoc(doc(targetDb, 'game_contests', cleanCode));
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

  const unsubs: (() => void)[] = [];
  let bestUpdatedAt = '';
  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const u = onSnapshot(
        doc(targetDb, 'game_contests', cleanCode),
        (snap) => {
          if (snap.exists()) {
            const rec = { id: snap.id, ...(snap.data() as Omit<FirestoreContestRecord, 'id'>) };
            // Avoid stale secondary DB snapshots rolling back newer progress
            if (!bestUpdatedAt || !rec.updatedAt || rec.updatedAt >= bestUpdatedAt) {
              if (rec.updatedAt) bestUpdatedAt = rec.updatedAt;
              onUpdate(rec);
            }
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `game_contests/${cleanCode}`);
        }
      );
      unsubs.push(u);
    } catch {}
  }
  return () => unsubs.forEach((u) => u());
}

/**
 * Marks host or invited player as present in the live waiting room via Firestore.
 * Guarantees that as soon as BOTH hostPresent and opponentPresent are true,
 * the game status transitions immediately to 'active' with a shared countdownStartedAt,
 * working reliably even across separate server containers or URLs.
 */
export async function enterLiveWaitingRoomFirestore(
  roomCode: string,
  user: { userId: string; fullName: string; role: string; phone?: string }
): Promise<{ ok: boolean; reason?: 'expired' | 'full' | 'completed'; record?: FirestoreContestRecord }> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return { ok: false };

  const existing = await getFirestoreContest(cleanCode);
  if (!existing) return { ok: false };

  if (existing.status === 'completed') {
    return { ok: false, reason: 'completed', record: existing };
  }

  if (isContestInviteExpired(existing)) {
    return { ok: false, reason: 'expired', record: existing };
  }

  const isHostUser = existing.hostId === user.userId;
  if (!isHostUser && existing.opponentId && existing.opponentId !== user.userId) {
    return { ok: false, reason: 'full', record: existing };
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

  // If both host and invited player are now in the waiting room, start immediately!
  if (existing.status === 'waiting' && nextHostPresent && nextOppPresent) {
    patch.status = 'active';
    patch.countdownStartedAt = nowIso;
  }

  await writeDocToAllDbs('game_contests', cleanCode, sanitizeForFirestore(patch), false);
  return { ok: true, record: { ...existing, ...patch } };
}

export async function leaveLiveWaitingRoomFirestore(
  roomCode: string,
  userId: string
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return;
  const existing = await getFirestoreContest(cleanCode);
  if (!existing || existing.status !== 'waiting') return;

  const isHostUser = existing.hostId === userId;
  const nowIso = new Date().toISOString();
  if (isHostUser) {
    await writeDocToAllDbs(
      'game_contests',
      cleanCode,
      { hostPresent: false, updatedAt: nowIso },
      false
    ).catch(() => {});
  } else if (existing.opponentId === userId) {
    await writeDocToAllDbs(
      'game_contests',
      cleanCode,
      { opponentPresent: false, updatedAt: nowIso },
      false
    ).catch(() => {});
  }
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
