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
      ? `I just finished my round in StudiRad (${modeLabel} · ${levelLabel}${timerNote}). Think you can beat my score?`
      : `Join me right now for a live 1v1 radiography duel in StudiRad (${modeLabel} · ${levelLabel}${timerNote})!`;

  const msg = `${params.hostName} challenged you on StudiRad!\n\n${kindText}\nRoom Code: ${params.roomCode}\nAccept Challenge: ${url}\n\n(Sign up or sign in to enter the arena)`;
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
  const subject = `StudiRad Contest Challenge: ${modeLabel} (${levelLabel}) — Code ${params.roomCode}`;
  const body =
    `Hi,\n\n` +
    `${params.hostName} invited you to a 1-on-1 Radiography Contest on StudiRad!\n\n` +
    `Game: ${modeLabel}\n` +
    `Level: ${levelLabel}\n` +
    `Time Limit: ${timerNote}\n` +
    `Format: ${params.contestType === 'async' ? 'Score Challenge (Play Anytime)' : 'Live Real-Time Duel'}\n` +
    `Room Code: ${params.roomCode}\n\n` +
    `Open your challenge link below to join (free registration required if you are new to StudiRad):\n` +
    `${url}\n\n` +
    `See you in the arena,\nStudiRad`;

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
  const nowIso = new Date().toISOString();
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
    hostId: params.host.userId,
    hostName: params.host.fullName || 'Radiography Scholar',
    hostRole: params.host.role || 'Radiographer',
    hostScore: 0,
    hostCorrectCount: 0,
    hostElapsedMs: 0,
    opponentScore: 0,
    opponentCorrectCount: 0,
    opponentElapsedMs: 0,
    opponentId: params.invitedUserId,
    opponentName: params.invitedName,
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
        title: `Game Challenge from ${record.hostName}`,
        message: `${record.hostName} challenged you to ${formatGameModeLabel(params.mode)} (${params.level}). Room code: ${roomCode}.`,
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
  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const u = onSnapshot(
        doc(targetDb, 'game_contests', cleanCode),
        (snap) => {
          if (snap.exists()) {
            onUpdate({ id: snap.id, ...(snap.data() as Omit<FirestoreContestRecord, 'id'>) });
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
      title: `Challenge Completed (${cleanCode})`,
      message: `${opponent.fullName} played your ${formatGameModeLabel(contest.mode)} challenge and ${hostResultText}`,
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
