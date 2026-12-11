import type {
  GameLevel,
  GameMode,
  ContestQuestionPublic,
  ContestDeckPublic,
} from '../data/radiographicGameData';
import type {
  BoardCellTile,
  ScrabbleBoard,
  ScrabbleTile,
  WordFormedScore,
} from '../data/scrabbleEngine';

export type ContestPlayVariant = 'solo' | 'live' | 'async';
export type ContestRoomStatus = 'waiting' | 'countdown' | 'active' | 'completed';

export interface ScrabbleMoveRecord {
  id: string;
  userId: string;
  playerName: string;
  type: 'play' | 'swap' | 'pass';
  points: number;
  wordsFormed: WordFormedScore[];
  swappedCount?: number;
  timedOut?: boolean;
  createdAt: number;
}

export interface ScrabblePublicState {
  board: ScrabbleBoard;
  bagCount: number;
  myRack: ScrabbleTile[];
  opponentRackCount: number;
  rackCounts: Record<string, number>;
  turnUserId: string | null;
  turnDeadlineAt: number | null;
  turnDurationSec: number;
  passStreak: number;
  turnNumber: number;
  moveHistory: ScrabbleMoveRecord[];
}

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

export interface ContestSharedMatchClaim {
  userId: string;
  playerName: string;
}

export interface ContestQuestionSolverState {
  firstSolverId: string;
  firstSolverName: string;
  firstPoints: number;
  solvedByIds: string[];
  solvedPoints?: Record<string, number>;
}

export interface ContestRoomSnapshot {
  roomCode: string;
  mode: GameMode;
  level: GameLevel;
  seed: string;
  status: ContestRoomStatus;
  hostId: string;
  durationSec: number;
  questionCount?: number;
  countdownSec: number;
  remainingSec: number;
  players: ContestPlayerState[];
  winnerId: string | null; // userId, 'draw', or null
  forfeitByUserId?: string;
  hostPhone?: string;
  opponentPhone?: string;
  questions?: ContestQuestionPublic[];
  deck?: ContestDeckPublic | null;
  sharedRoundIndex?: number;
  sharedRoundDeadlineAt?: number | null;
  sharedMatchedPairs?: Record<string, ContestSharedMatchClaim>;
  questionSolvers?: Record<string, ContestQuestionSolverState>;
  scrabble?: ScrabblePublicState;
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
  runnerUp?: boolean;
  firstSolverName?: string;
  pathologyCorrect?: boolean;
  modalityCorrect?: boolean;
  careCorrect?: boolean;
  correctPathology?: string;
  correctModality?: string;
  correctCare?: string;
  stepsCorrect?: number;
}

export interface ContestMemoryFeedback {
  roomCode: string;
  uidA: string;
  uidB: string;
  matched: boolean;
  alreadyClaimed?: boolean;
  claimedByName?: string;
  pairId?: string;
  matchedPairIds: string[];
  sharedMatchedPairs?: Record<string, ContestSharedMatchClaim>;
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
  turnDurationSec?: number;
  questionCount?: number;
  createdAt: string;
}

export interface PresenceSnapshot {
  onlineUserIds: string[];
  openToContestUserIds: string[];
}

export interface FirestoreScrabbleState {
  boardCells: Record<string, BoardCellTile>;
  bag: ScrabbleTile[];
  hostRack: ScrabbleTile[];
  opponentRack: ScrabbleTile[];
  turnUserId: string;
  turnDeadlineAt: number | null;
  turnDurationSec: number;
  passStreak: number;
  turnNumber: number;
  moveHistory: ScrabbleMoveRecord[];
}

export interface RecentOpponentRecord {
  opponentId: string;
  opponentName: string;
  opponentRole: string;
  opponentPhone?: string;
  lastMode: GameMode;
  lastLevel: GameLevel;
  lastRoomCode?: string;
  matchesPlayed: number;
  wins: number;
  lastPlayedAt: string;
}

export interface DirectGameInviteRecord {
  id: string;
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
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  expiresAt: string;
}

export interface FirestoreContestRecord {
  id: string;
  roomCode: string;
  mode: GameMode;
  level: GameLevel;
  seed: string;
  questionIds: string[];
  questionCount?: number;
  deckId?: string;
  durationSec?: number;
  turnDurationSec?: number;
  contestType: 'live' | 'async';
  status: 'waiting' | 'awaiting_opponent' | 'active' | 'completed' | 'declined';
  expiresAt?: string;
  countdownStartedAt?: string;
  hostId: string;
  hostName: string;
  hostRole: string;
  hostPhone?: string;
  hostPresent?: boolean;
  hostScore: number;
  hostCorrectCount: number;
  hostRoundIndex?: number;
  hostFinished?: boolean;
  hostElapsedMs: number;
  hostCompletedAt?: string;
  opponentId?: string;
  opponentName?: string;
  opponentRole?: string;
  opponentPhone?: string;
  opponentPresent?: boolean;
  opponentScore: number;
  opponentCorrectCount: number;
  opponentRoundIndex?: number;
  opponentFinished?: boolean;
  opponentElapsedMs: number;
  opponentCompletedAt?: string;
  invitedUserId?: string;
  sharedRoundIndex?: number;
  sharedRoundDeadlineAt?: number | null;
  sharedMatchedPairs?: Record<string, ContestSharedMatchClaim>;
  questionSolvers?: Record<string, ContestQuestionSolverState>;
  scrabbleState?: FirestoreScrabbleState;
  rematchRequestedBy?: Record<string, boolean>;
  rematchRoomCode?: string;
  rematchMode?: GameMode;
  rematchLevel?: GameLevel;
  winnerId?: string | null;
  forfeitByUserId?: string;
  createdAt: string;
  updatedAt: string;
}
