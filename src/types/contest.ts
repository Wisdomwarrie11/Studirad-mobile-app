import type {
  GameLevel,
  GameMode,
  ContestQuestionPublic,
  ContestDeckPublic,
} from '../data/radiographicGameData';

export type ContestPlayVariant = 'solo' | 'live' | 'async';
export type ContestRoomStatus = 'waiting' | 'countdown' | 'active' | 'completed';

export interface ContestPlayerState {
  userId: string;
  fullName: string;
  role: string;
  score: number;
  correctCount: number;
  roundIndex: number;
  totalRounds: number;
  streak: number;
  movesCount?: number;
  finished: boolean;
  elapsedMs: number;
  connected: boolean;
}

export interface ContestRoomSnapshot {
  roomCode: string;
  mode: GameMode;
  level: GameLevel;
  seed: string;
  status: ContestRoomStatus;
  hostId: string;
  durationSec: number;
  countdownSec: number;
  remainingSec: number;
  players: ContestPlayerState[];
  winnerId: string | null; // userId, 'draw', or null
  forfeitByUserId?: string;
  questions?: ContestQuestionPublic[];
  deck?: ContestDeckPublic | null;
}

export interface ContestAnswerFeedback {
  roomCode: string;
  itemId: string;
  correct: boolean;
  pointsEarned: number;
  targetWord?: string;
  expected?: boolean;
  explanation?: string;
  streak: number;
  score: number;
  roundIndex: number;
  finished: boolean;
}

export interface ContestMemoryFeedback {
  roomCode: string;
  uidA: string;
  uidB: string;
  matched: boolean;
  pairId?: string;
  matchedPairIds: string[];
  score: number;
  movesCount: number;
  finished: boolean;
}

export interface IncomingChallengePayload {
  roomCode: string;
  fromUserId: string;
  fromName: string;
  fromRole: string;
  mode: GameMode;
  level: GameLevel;
  durationSec?: number;
  createdAt: string;
}

export interface PresenceSnapshot {
  onlineUserIds: string[];
  openToContestUserIds: string[];
}

export interface FirestoreContestRecord {
  id: string;
  roomCode: string;
  mode: GameMode;
  level: GameLevel;
  seed: string;
  questionIds: string[];
  deckId?: string;
  durationSec?: number;
  contestType: 'live' | 'async';
  status: 'waiting' | 'awaiting_opponent' | 'active' | 'completed' | 'declined';
  hostId: string;
  hostName: string;
  hostRole: string;
  hostScore: number;
  hostCorrectCount: number;
  hostElapsedMs: number;
  hostCompletedAt?: string;
  opponentId?: string;
  opponentName?: string;
  opponentRole?: string;
  opponentScore: number;
  opponentCorrectCount: number;
  opponentElapsedMs: number;
  opponentCompletedAt?: string;
  invitedUserId?: string;
  winnerId?: string | null;
  createdAt: string;
  updatedAt: string;
}
