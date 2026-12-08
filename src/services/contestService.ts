import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { appletDb, db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeForFirestore, writeDocToAllDbs } from './firebaseDataService';
import {
  GameLevel,
  GameMode,
  generateContestCode,
  selectContestPackIds,
} from '../data/radiographicGameData';
import type { FirestoreContestRecord } from '../types/contest';

export const CONTEST_INVITE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function formatGameModeLabel(mode: GameMode): string {
  switch (mode) {
    case 'fill_blank':
      return 'Fill in the Blanks';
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
  const s = Math.min(600, Math.max(30, Math.round(sec || 90)));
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
}): string {
  const url = buildContestInviteUrl(params.roomCode);
  const modeLabel = formatGameModeLabel(params.mode);
  const levelLabel = params.level.charAt(0).toUpperCase() + params.level.slice(1);
  const timerNote = params.durationSec ? ` · ${formatDurationCompact(params.durationSec)}` : '';
  const kindText =
    params.contestType === 'async'
      ? `I just played ${modeLabel} (${levelLabel}${timerNote}) on StudiRad. Think you can beat my score?`
      : `Join my waiting room on StudiRad so we can play ${modeLabel} (${levelLabel}${timerNote}) together!`;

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
}): string {
  const url = buildContestInviteUrl(params.roomCode);
  const modeLabel = formatGameModeLabel(params.mode);
  const levelLabel = params.level.charAt(0).toUpperCase() + params.level.slice(1);
  const timerNote = params.durationSec ? formatDurationCompact(params.durationSec) : 'Standard';
  const subject = `StudiRad Game Invite: ${modeLabel} (${levelLabel}) — Code ${params.roomCode}`;
  const body =
    `Hi,\n\n` +
    `${params.hostName} invited you to a 1-on-1 Radiography Game on StudiRad!\n\n` +
    `Game: ${modeLabel}\n` +
    `Difficulty: ${levelLabel}\n` +
    `Time Limit: ${timerNote}\n` +
    `How to Play: ${params.contestType === 'async' ? 'Play & Beat Their Score' : 'Play Together Now (starts as soon as you both enter the room)'}\n` +
    `Invite Code: ${params.roomCode} (expires in 15 minutes · 1 player only)\n\n` +
    `Open the link below to join (free sign-up required if you are new to StudiRad):\n` +
    `${url}\n\n` +
    `See you in the game,\nStudiRad`;

  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function createFirestoreContest(params: {
  roomCode?: string;
  mode: GameMode;
  level: GameLevel;
  contestType: 'live' | 'async';
  durationSec?: number;
  host: { userId: string; fullName: string; role: string };
  invitedUserId?: string;
  invitedName?: string;
}): Promise<FirestoreContestRecord> {
  const roomCode = (params.roomCode || generateContestCode()).toUpperCase();
  const seed = `${roomCode}_${Date.now()}`;
  const selected = selectContestPackIds(params.mode, params.level, seed);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + CONTEST_INVITE_TTL_MS).toISOString();
  const clampedDuration =
    typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
      ? Math.min(600, Math.max(30, Math.round(params.durationSec)))
      : params.mode === 'memory_match'
      ? params.level === 'difficult'
        ? 135
        : 105
      : params.mode === 'true_false'
      ? 75
      : 105;

  const record: FirestoreContestRecord = {
    id: roomCode,
    roomCode,
    mode: params.mode,
    level: params.level,
    seed,
    questionIds: selected.questionIds,
    deckId: selected.deckId,
    durationSec: clampedDuration,
    contestType: params.contestType,
    status: 'waiting',
    expiresAt: expiresAtIso,
    hostId: params.host.userId,
    hostName: params.host.fullName || 'Radiography Scholar',
    hostRole: params.host.role || 'Radiographer',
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
    winnerId: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await writeDocToAllDbs('game_contests', roomCode, sanitizeForFirestore(record), false);

  if (params.invitedUserId && params.invitedUserId !== params.host.userId) {
    const notifId = `contest_invite_${roomCode}_${params.invitedUserId}`;
    await writeDocToAllDbs(
      'notifications',
      notifId,
      {
        userId: params.invitedUserId,
        title: `Game Invite from ${record.hostName}`,
        message: `${record.hostName} invited you to play ${formatGameModeLabel(params.mode)} (${params.level}). Code: ${roomCode} (valid for 15 mins).`,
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
  user: { userId: string; fullName: string; role: string }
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
  } else {
    patch.opponentId = user.userId;
    patch.opponentName = user.fullName || 'Invited Friend';
    patch.opponentRole = user.role || 'Radiographer';
    patch.opponentPresent = true;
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
