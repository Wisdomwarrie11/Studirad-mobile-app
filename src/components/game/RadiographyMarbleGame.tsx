import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { scrollToTopInstant } from '../../utils/scrollTop';
import {
  CLINICAL_CASE_ITEMS,
  WORD_SCRAMBLE_ITEMS,
  MEMORY_MATCH_DECKS,
  TRUE_FALSE_ITEMS,
  GameLevel,
  GameMode,
  resolveClinicalCaseDisplay,
  gradeContestClinicalAnswer,
  seededShuffle,
} from '../../data/radiographicGameData';
import { getPatientAvatarSrc } from '../../utils/patientAvatars';
import {
  loadUserGameProgress,
  saveUserGameProgress,
  subscribePlayerScores,
  setPlayerContestAvailability,
  getSoloRankInfo,
  getContestRankInfo,
  UserGameProgress,
  PlayerScoreRecord,
  GameAttemptRecord,
} from '../../services/firebaseDataService';
import {
  getFirestoreContest,
  formatGameModeLabel,
  isContestInviteExpired,
} from '../../services/contestService';
import { contestSocket, ContestWsEvent } from '../../services/contestSocketService';
import { ContestArena } from './ContestArena';
import { ContestInviteModal } from './ContestInviteModal';
import type {
  FirestoreContestRecord,
  IncomingChallengePayload,
  PresenceSnapshot,
} from '../../types/contest';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Clock,
  Flame,
  Trophy,
  KeyRound,
  RotateCcw,
  Volume2,
  VolumeX,
  CheckCircle2,
  XCircle,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Shuffle,
  Layers,
  HelpCircle,
  Grid2x2Check,
  Delete,
  Check,
  Play,
  Radio,
  Stethoscope,
  Swords,
  Target,
  Medal,
  UserCheck,
  UserRound,
  Minus,
  Plus,
  Hash,
} from 'lucide-react';

interface RadiographyMarbleGameProps {
  onNavigateTab?: (tab: 'home' | 'learn' | 'search' | 'profile') => void;
}

const LEVELS: { id: GameLevel; label: string; activeClass: string }[] = [
  {
    id: 'easy',
    label: 'Easy',
    activeClass: 'bg-emerald-500 text-white border-b-4 border-emerald-700 shadow-md',
  },
  {
    id: 'medium',
    label: 'Medium',
    activeClass: 'bg-amber-500 text-[#002147] border-b-4 border-amber-700 shadow-md',
  },
  {
    id: 'difficult',
    label: 'Difficult',
    activeClass: 'bg-rose-500 text-white border-b-4 border-rose-700 shadow-md',
  },
];

const GAME_CATALOG: {
  id: GameMode;
  title: string;
  tagline: string;
  countLabel: string;
  icon: React.FC<{ className?: string }>;
  cardSurface: string;
  iconBoxClass: string;
  titleClass: string;
  subtextClass: string;
  ctaClass: string;
  accentHex: string;
}[] = [
  {
    id: 'clinical_case',
    title: 'Clinical Case',
    tagline: 'Identify pathology, imaging modality & patient care',
    countLabel: `${CLINICAL_CASE_ITEMS.length} Cases`,
    icon: Stethoscope,
    cardSurface:
      'bg-gradient-to-br from-[#002147] via-[#092C5C] to-[#123D7A] text-white border border-blue-400/25 shadow-lg shadow-slate-950/25',
    iconBoxClass: 'bg-[#f59e0b]/20 border border-[#f59e0b]/40 text-[#f59e0b]',
    titleClass: 'text-white',
    subtextClass: 'text-slate-200',
    ctaClass: 'bg-[#f59e0b] text-[#002147]',
    accentHex: '#002147',
  },
  {
    id: 'word_scramble',
    title: 'Word Scramble',
    tagline: 'Unscramble shuffled radiography terminology',
    countLabel: `${WORD_SCRAMBLE_ITEMS.length} Questions`,
    icon: Shuffle,
    cardSurface:
      'bg-gradient-to-br from-[#f59e0b] via-[#FBBF24] to-[#D97706] text-[#002147] border border-amber-300/60 shadow-lg shadow-amber-950/20',
    iconBoxClass: 'bg-[#002147]/12 border border-[#002147]/20 text-[#002147]',
    titleClass: 'text-[#002147]',
    subtextClass: 'text-[#002147]/85',
    ctaClass: 'bg-[#002147] text-white',
    accentHex: '#f59e0b',
  },
  {
    id: 'memory_match',
    title: 'Memory Match',
    tagline: 'Pair clinical concepts, signs & views',
    countLabel: `${MEMORY_MATCH_DECKS.length} Card Decks`,
    icon: Layers,
    cardSurface:
      'bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] text-white border border-emerald-400/30 shadow-lg shadow-emerald-950/20',
    iconBoxClass: 'bg-white/15 border border-white/25 text-white',
    titleClass: 'text-white',
    subtextClass: 'text-emerald-100',
    ctaClass: 'bg-white text-[#065F46]',
    accentHex: '#059669',
  },
  {
    id: 'true_false',
    title: 'True or False',
    tagline: 'Rapid safety, physics & positioning checks',
    countLabel: `${TRUE_FALSE_ITEMS.length} Questions`,
    icon: Grid2x2Check,
    cardSurface:
      'bg-gradient-to-br from-[#9F1239] via-[#E11D48] to-[#BE123C] text-white border border-rose-400/30 shadow-lg shadow-rose-950/20',
    iconBoxClass: 'bg-white/15 border border-white/25 text-white',
    titleClass: 'text-white',
    subtextClass: 'text-rose-100',
    ctaClass: 'bg-white text-[#9F1239]',
    accentHex: '#E11D48',
  },
];

const SOLO_TIMER_OPTIONS: { sec: number | null; label: string }[] = [
  { sec: null, label: 'No Limit' },
  { sec: 60, label: '1m' },
  { sec: 120, label: '2m' },
  { sec: 180, label: '3m' },
  { sec: 300, label: '5m' },
  { sec: 600, label: '10m' },
];

const CHALLENGE_TIMER_OPTIONS: { sec: number; label: string }[] = [
  { sec: 60, label: '1m' },
  { sec: 120, label: '2m' },
  { sec: 180, label: '3m' },
  { sec: 300, label: '5m' },
  { sec: 600, label: '10m' },
  { sec: 900, label: '15m' },
];

const CHALLENGE_QUESTION_COUNTS: number[] = [5, 10, 15, 20, 30, 40];

function formatTimerClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatTimerShort(sec: number): string {
  if (sec % 60 === 0) return `${sec / 60} min`;
  return `${sec}s`;
}

// Vibrant high-contrast arcade palette for blank spaces & tiles
const TILE_COLORS = [
  {
    solid: 'bg-blue-500 hover:bg-blue-600 border-blue-700 text-white shadow-blue-500/25',
    slotEmpty: 'bg-blue-500/10 dark:bg-blue-500/15 border-blue-400/70 dark:border-blue-400/60 text-blue-500 dark:text-blue-300',
    slotFilled: 'bg-blue-500 border-blue-700 text-white shadow-md shadow-blue-500/30',
  },
  {
    solid: 'bg-amber-500 hover:bg-amber-600 border-amber-700 text-white shadow-amber-500/25',
    slotEmpty: 'bg-amber-500/10 dark:bg-amber-500/15 border-amber-400/70 dark:border-amber-400/60 text-amber-600 dark:text-amber-300',
    slotFilled: 'bg-amber-500 border-amber-700 text-white shadow-md shadow-amber-500/30',
  },
  {
    solid: 'bg-emerald-500 hover:bg-emerald-600 border-emerald-700 text-white shadow-emerald-500/25',
    slotEmpty: 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-400/70 dark:border-emerald-400/60 text-emerald-600 dark:text-emerald-300',
    slotFilled: 'bg-emerald-500 border-emerald-700 text-white shadow-md shadow-emerald-500/30',
  },
  {
    solid: 'bg-violet-500 hover:bg-violet-600 border-violet-700 text-white shadow-violet-500/25',
    slotEmpty: 'bg-violet-500/10 dark:bg-violet-500/15 border-violet-400/70 dark:border-violet-400/60 text-violet-600 dark:text-violet-300',
    slotFilled: 'bg-violet-500 border-violet-700 text-white shadow-md shadow-violet-500/30',
  },
  {
    solid: 'bg-rose-500 hover:bg-rose-600 border-rose-700 text-white shadow-rose-500/25',
    slotEmpty: 'bg-rose-500/10 dark:bg-rose-500/15 border-rose-400/70 dark:border-rose-400/60 text-rose-600 dark:text-rose-300',
    slotFilled: 'bg-rose-500 border-rose-700 text-white shadow-md shadow-rose-500/30',
  },
  {
    solid: 'bg-cyan-500 hover:bg-cyan-600 border-cyan-700 text-white shadow-cyan-500/25',
    slotEmpty: 'bg-cyan-500/10 dark:bg-cyan-500/15 border-cyan-400/70 dark:border-cyan-400/60 text-cyan-600 dark:text-cyan-300',
    slotFilled: 'bg-cyan-500 border-cyan-700 text-white shadow-md shadow-cyan-500/30',
  },
];

// Lightweight Web Audio FX engine
function useGameAudio(muted: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);

  const playTone = useCallback(
    (freq: number, duration = 0.08, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) => {
      if (muted || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!ctxRef.current) ctxRef.current = new AudioCtx();
        const ctx = ctxRef.current;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});

        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration);
      } catch {}
    },
    [muted]
  );

  return useMemo(
    () => ({
      tap: () => playTone(520, 0.055, 'triangle', 0.07),
      remove: () => playTone(360, 0.055, 'sine', 0.05),
      flip: () => playTone(440, 0.06, 'sine', 0.06),
      success: () => {
        playTone(523.25, 0.09, 'triangle', 0.09, 0);
        playTone(659.25, 0.1, 'triangle', 0.09, 0.07);
        playTone(783.99, 0.14, 'triangle', 0.1, 0.14);
      },
      error: () => {
        playTone(240, 0.12, 'sawtooth', 0.06, 0);
        playTone(190, 0.15, 'sawtooth', 0.06, 0.09);
      },
      victory: () => {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
          playTone(f, 0.15, 'triangle', 0.09, idx * 0.08)
        );
      },
    }),
    [playTone]
  );
}

interface PlacedSlot {
  letter: string;
  bankIdx: number | null;
  colorIdx: number;
}

interface MemoryCardNode {
  uid: string;
  pairId: string;
  side: 'left' | 'right';
  text: string;
  colorIdx: number;
}

export const RadiographyMarbleGame: React.FC<RadiographyMarbleGameProps> = () => {
  const {
    currentUser,
    openAuthWithTab,
    requireAuth,
    pendingContestCode,
    clearPendingContestCode,
  } = useAuth();
  const userId = currentUser?.id || 'guest';
  const isSignedInAccount = Boolean(currentUser && !currentUser.isGuest && currentUser.emailVerified !== false);

  const [muted, setMuted] = useState(false);
  const sfx = useGameAudio(muted);

  // Selected game: null shows the Games Hub; clicking a game card enters that specific game
  const [selectedGame, setSelectedGame] = useState<GameMode | null>(null);
  // Hub sub-view: 'games' puts the 4 distinct game cards first; 'analysis' opens dedicated stats view
  const [hubView, setHubView] = useState<'games' | 'analysis'>('games');
  // Inside a selected game: 'solo' gameplay or 'compete' with other players
  const [gamePlayTab, setGamePlayTab] = useState<'solo' | 'compete'>('solo');

  // Custom Solo countdown timer (null = untimed practice)
  const [soloDurationSec, setSoloDurationSec] = useState<number | null>(null);
  const [soloRemainingSec, setSoloRemainingSec] = useState<number>(0);
  const [soloTimeUp, setSoloTimeUp] = useState(false);
  const [soloSessionScore, setSoloSessionScore] = useState(0);
  const [soloSessionSolved, setSoloSessionSolved] = useState(0);
  const [soloRunNonce, setSoloRunNonce] = useState(0);

  // Custom Challenge duration & question count when competing with others inside a game
  const [challengeDurationSec, setChallengeDurationSec] = useState<number>(120);
  const [challengeQuestionCount, setChallengeQuestionCount] = useState<number>(10);
  const [inGameJoinCode, setInGameJoinCode] = useState('');

  // Scoreboard tab: Contested Scoreboard vs Overall Individual Scoreboard
  const [scoreboardTab, setScoreboardTab] = useState<'contested' | 'overall'>('contested');

  // Active Contest Arena (live WebSocket or async challenge link)
  const [activeArena, setActiveArena] = useState<{
    kind: 'live' | 'async';
    mode: GameMode;
    level: GameLevel;
    contest?: FirestoreContestRecord | null;
  } | null>(null);

  // Invite Modal & Target Challenger state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteModalInitialMode, setInviteModalInitialMode] = useState<GameMode>('clinical_case');
  const [inviteModalLockMode, setInviteModalLockMode] = useState<boolean>(false);
  const [inviteTargetPlayer, setInviteTargetPlayer] = useState<{
    userId: string;
    fullName: string;
    role: string;
    isOnline?: boolean;
  } | null>(null);

  // Online Presence & Incoming Live Challenge state
  const [openToContest, setOpenToContest] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`studirad_open_to_contest_${userId}`) === 'true';
    } catch {
      return false;
    }
  });
  const [presence, setPresence] = useState<PresenceSnapshot>(() => contestSocket.getLastPresence());
  const [incomingChallenge, setIncomingChallenge] = useState<IncomingChallengePayload | null>(null);
  const [contestLoadNotice, setContestLoadNotice] = useState<string | null>(null);

  // Session seed rotates every time the user enters or leaves a game so question ordering refreshes dynamically
  const [sessionSeed, setSessionSeed] = useState<string>(
    () => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  );
  const [sessionSolvedBaseline, setSessionSolvedBaseline] = useState<string[]>([]);

  // Real live leaderboard records from Firestore
  const [leaderboard, setLeaderboard] = useState<PlayerScoreRecord[]>([]);

  const [progress, setProgress] = useState<UserGameProgress>({
    activeMode: 'clinical_case',
    currentLevel: 'easy',
    levelIndices: { easy: 0, medium: 0, difficult: 0 },
    clinicalIndices: { easy: 0, medium: 0, difficult: 0 },
    scrambleIndices: { easy: 0, medium: 0, difficult: 0 },
    trueFalseIndices: { easy: 0, medium: 0, difficult: 0 },
    memoryCompletedDecks: [],
    solvedQuestionIds: [],
    totalScore: 0,
    streak: 0,
    bestStreak: 0,
    marblesCount: 0,
    modeScores: { clinical_case: 0, word_scramble: 0, memory_match: 0, true_false: 0 },
    modeSolved: { clinical_case: 0, word_scramble: 0, memory_match: 0, true_false: 0 },
    gamesPlayed: 0,
    correctAnswers: 0,
    attemptsCount: 0,
    recentActivity: [],
    lastPlayedAt: new Date().toISOString(),
  });
  const [isLoaded, setIsLoaded] = useState(false);

  const rotateSeed = useCallback(
    (solvedSnapshot?: string[]) => {
      setSessionSeed(`${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
      setSessionSolvedBaseline(solvedSnapshot || progress.solvedQuestionIds || []);
    },
    [progress.solvedQuestionIds]
  );

  const currentLevel: GameLevel = progress.currentLevel || 'easy';

  // Load saved progress on mount or user switch
  useEffect(() => {
    let active = true;
    loadUserGameProgress(userId).then((loaded) => {
      if (active) {
        setProgress(loaded);
        setSessionSolvedBaseline(loaded.solvedQuestionIds || []);
        setIsLoaded(true);
        if (isSignedInAccount && (loaded.totalScore > 0 || loaded.solvedQuestionIds.length > 0)) {
          saveUserGameProgress(userId, loaded, {
            fullName: currentUser?.fullName,
            role: currentUser?.role,
          });
        }
      }
    });
    return () => {
      active = false;
    };
  }, [userId, isSignedInAccount, currentUser?.fullName, currentUser?.role]);

  // Subscribe to real Firestore player scores for live scoreboard & sync initial openToContest
  useEffect(() => {
    const unsub = subscribePlayerScores((players) => {
      setLeaderboard(players);
      if (isSignedInAccount) {
        const me = players.find((p) => p.userId === userId);
        if (me && typeof me.openToContest === 'boolean') {
          setOpenToContest(me.openToContest);
          try {
            localStorage.setItem(`studirad_open_to_contest_${userId}`, String(me.openToContest));
          } catch {}
        }
      }
    });
    return () => unsub?.();
  }, [isSignedInAccount, userId]);

  // WebSocket presence identification & real-time incoming challenge subscription
  useEffect(() => {
    const unsub = contestSocket.subscribe((evt: ContestWsEvent) => {
      if (evt.event === 'presence:snapshot') {
        setPresence(evt.data);
      } else if (evt.event === 'challenge:incoming') {
        setIncomingChallenge(evt.data);
      }
    });

    if (isSignedInAccount && currentUser) {
      contestSocket.identify({
        userId: currentUser.id,
        fullName: currentUser.fullName,
        role: currentUser.role,
        openToContest,
      });
    } else {
      contestSocket.clearIdentity();
    }

    return () => {
      unsub();
    };
  }, [isSignedInAccount, currentUser?.id, currentUser?.fullName, currentUser?.role, openToContest]);

  const handleToggleOpenToContest = async () => {
    if (!requireAuth({
      title: 'Registered Account Required',
      message: "Please sign in with a verified StudiRad account to show you're available to play on the scoreboard.",
      actionText: 'Sign In',
    })) {
      return;
    }
    sfx.tap();
    const nextVal = !openToContest;
    setOpenToContest(nextVal);
    try {
      localStorage.setItem(`studirad_open_to_contest_${userId}`, String(nextVal));
    } catch {}
    contestSocket.toggleOpenToContest(nextVal);
    await setPlayerContestAvailability(userId, nextVal, {
      fullName: currentUser?.fullName,
      role: currentUser?.role,
    });
  };

  const handleOpenContestByCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!code) return;
      if (!requireAuth({
        title: 'Registered Users Only',
        message: 'Both players must be signed into verified StudiRad accounts to play together.',
        actionText: 'Sign In / Register',
      })) {
        return;
      }

      setContestLoadNotice(null);
      const record = await getFirestoreContest(code);
      if (!record) {
        setContestLoadNotice(
          `No active game invite found for code #${code}. Check the code or ask your friend for a new invite (invites expire after 15 minutes).`
        );
        return;
      }

      if (isContestInviteExpired(record)) {
        setContestLoadNotice(
          `Invite code #${code} has expired. Game invites and links last for 15 minutes.`
        );
        return;
      }

      if (
        record.contestType === 'live' &&
        record.opponentId &&
        record.opponentId !== userId &&
        record.hostId !== userId
      ) {
        setContestLoadNotice(
          `Game invite #${code} is already full (only 1 invited friend can join).`
        );
        return;
      }

      const useAsync =
        record.contestType === 'async' ||
        record.status === 'awaiting_opponent';
      setSelectedGame(null);
      setActiveArena({
        kind: useAsync ? 'async' : 'live',
        mode: record.mode,
        level: record.level,
        contest: record,
      });
    },
    [requireAuth, userId]
  );

  // Consume deep-linked ?contest=<CODE> once verified user reaches Game Arena
  useEffect(() => {
    if (!pendingContestCode || !isSignedInAccount) return;
    const code = pendingContestCode;
    clearPendingContestCode();
    handleOpenContestByCode(code);
  }, [pendingContestCode, isSignedInAccount, clearPendingContestCode, handleOpenContestByCode]);

  const persistProgress = useCallback(
    (next: UserGameProgress) => {
      const updated = { ...next, lastPlayedAt: new Date().toISOString() };
      setProgress(updated);
      saveUserGameProgress(userId, updated, {
        fullName: currentUser?.fullName,
        role: currentUser?.role,
      });
    },
    [userId, currentUser?.fullName, currentUser?.role]
  );

  // Record a completed/attempted challenge and push stats to profile + leaderboard
  const recordOutcome = useCallback(
    (
      mode: GameMode,
      challengeId: string,
      category: string,
      points: number,
      isCorrect: boolean,
      markDeckCompleted?: string,
      partialEarnedPoints?: number
    ) => {
      const prevModeScores = progress.modeScores || {
        clinical_case: 0,
        word_scramble: 0,
        memory_match: 0,
        true_false: 0,
      };
      const prevModeSolved = progress.modeSolved || {
        clinical_case: 0,
        word_scramble: 0,
        memory_match: 0,
        true_false: 0,
      };

      const isAlreadySolved = markDeckCompleted
        ? (progress.memoryCompletedDecks || []).includes(markDeckCompleted)
        : progress.solvedQuestionIds.includes(challengeId);

      const streakBonus = isCorrect && !isAlreadySolved ? Math.min(progress.streak, 5) * 15 : 0;
      const earned = isCorrect
        ? isAlreadySolved
          ? markDeckCompleted
            ? 40
            : 0
          : points + streakBonus
        : typeof partialEarnedPoints === 'number' && partialEarnedPoints > 0 && !isAlreadySolved
        ? partialEarnedPoints
        : 0;
      const nextStreak = isCorrect ? progress.streak + 1 : 0;

      const activityEntry: GameAttemptRecord = {
        id: `${challengeId}_${Date.now()}`,
        mode,
        category,
        points: earned,
        correct: isCorrect,
        timestamp: new Date().toISOString(),
      };

      persistProgress({
        ...progress,
        activeMode: mode,
        solvedQuestionIds:
          isCorrect && !markDeckCompleted && !isAlreadySolved
            ? [...progress.solvedQuestionIds, challengeId]
            : progress.solvedQuestionIds,
        memoryCompletedDecks:
          isCorrect && markDeckCompleted && !isAlreadySolved
            ? [...(progress.memoryCompletedDecks || []), markDeckCompleted]
            : progress.memoryCompletedDecks || [],
        totalScore: progress.totalScore + earned,
        streak: nextStreak,
        bestStreak: Math.max(progress.bestStreak, nextStreak),
        marblesCount: progress.marblesCount + (isCorrect && !isAlreadySolved ? 1 : 0),
        modeScores: {
          ...prevModeScores,
          [mode]: (prevModeScores[mode] || 0) + earned,
        },
        modeSolved: {
          ...prevModeSolved,
          [mode]:
            isCorrect && !isAlreadySolved
              ? (prevModeSolved[mode] || 0) + 1
              : prevModeSolved[mode] || 0,
        },
        gamesPlayed: (progress.gamesPlayed || 0) + (isCorrect ? 1 : 0),
        correctAnswers: (progress.correctAnswers || 0) + (isCorrect ? 1 : 0),
        attemptsCount: (progress.attemptsCount || 0) + 1,
        recentActivity: [activityEntry, ...(progress.recentActivity || [])].slice(0, 15),
      });
    },
    [progress, persistProgress]
  );

  // =========================================================================
  // ANTI-PATTERN-MASTERY LEVEL POOLS (Unseen items served first + randomized)
  // =========================================================================
  const orderUnseenFirst = useCallback(
    <T extends { id: string }>(shuffled: T[]) => {
      const seenSet = new Set(sessionSolvedBaseline);
      return [
        ...shuffled.filter((q) => !seenSet.has(q.id)),
        ...shuffled.filter((q) => seenSet.has(q.id)),
      ];
    },
    [sessionSolvedBaseline]
  );

  const clinicalLevelItems = useMemo(
    () =>
      orderUnseenFirst(
        seededShuffle(
          CLINICAL_CASE_ITEMS.filter((q) => q.level === currentLevel),
          `${userId}_clinical_${currentLevel}_${sessionSeed}`
        )
      ),
    [currentLevel, userId, sessionSeed, orderUnseenFirst]
  );
  const scrambleLevelItems = useMemo(
    () =>
      orderUnseenFirst(
        seededShuffle(
          WORD_SCRAMBLE_ITEMS.filter((q) => q.level === currentLevel),
          `${userId}_scramble_${currentLevel}_${sessionSeed}`
        )
      ),
    [currentLevel, userId, sessionSeed, orderUnseenFirst]
  );
  const tfLevelItems = useMemo(
    () =>
      orderUnseenFirst(
        seededShuffle(
          TRUE_FALSE_ITEMS.filter((q) => q.level === currentLevel),
          `${userId}_tf_${currentLevel}_${sessionSeed}`
        )
      ),
    [currentLevel, userId, sessionSeed, orderUnseenFirst]
  );
  const memoryLevelDecks = useMemo(
    () =>
      seededShuffle(
        MEMORY_MATCH_DECKS.filter((d) => d.level === currentLevel),
        `${userId}_memory_${currentLevel}_${sessionSeed}`
      ),
    [currentLevel, userId, sessionSeed]
  );

  const rawClinicalIdx = progress.clinicalIndices?.[currentLevel] ?? 0;
  const clinicalComplete = rawClinicalIdx >= clinicalLevelItems.length;
  const currentClinicalItem = !clinicalComplete ? clinicalLevelItems[rawClinicalIdx] : null;
  const currentClinicalDisplay = useMemo(
    () =>
      currentClinicalItem
        ? resolveClinicalCaseDisplay(currentClinicalItem, `${currentClinicalItem.id}_${sessionSeed}`)
        : null,
    [currentClinicalItem, sessionSeed]
  );

  const rawScrambleIdx = progress.scrambleIndices?.[currentLevel] ?? 0;
  const scrambleComplete = rawScrambleIdx >= scrambleLevelItems.length;
  const currentScrambleItem = !scrambleComplete ? scrambleLevelItems[rawScrambleIdx] : null;

  const rawTfIdx = progress.trueFalseIndices?.[currentLevel] ?? 0;
  const tfComplete = rawTfIdx >= tfLevelItems.length;
  const currentTfItem = !tfComplete ? tfLevelItems[rawTfIdx] : null;

  // Scroll cleanly to top whenever opening a game, switching tiers, or returning to Hub
  useLayoutEffect(() => {
    scrollToTopInstant();
  }, [selectedGame, currentLevel, hubView]);

  // Solo countdown interval when user selects a timed Solo run inside a game
  useEffect(() => {
    if (!selectedGame || gamePlayTab !== 'solo' || soloDurationSec === null) {
      setSoloTimeUp(false);
      setSoloRemainingSec(0);
      return;
    }

    setSoloTimeUp(false);
    setSoloRemainingSec(soloDurationSec);
    setSoloSessionScore(0);
    setSoloSessionSolved(0);

    const interval = setInterval(() => {
      setSoloRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setSoloTimeUp(true);
          sfx.victory();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [selectedGame, gamePlayTab, soloDurationSec, soloRunNonce, currentLevel]);

  const handleTimedSoloOutcomeTrack = useCallback((points: number, isCorrect: boolean) => {
    if (soloDurationSec === null) return;
    if (isCorrect) {
      setSoloSessionScore((s) => s + points);
      setSoloSessionSolved((c) => c + 1);
    }
  }, [soloDurationSec]);

  // Active word puzzle reference for Word Scramble
  const activeWordItem = useMemo(() => {
    if (selectedGame === 'word_scramble' && currentScrambleItem) {
      return {
        id: currentScrambleItem.id,
        targetWord: currentScrambleItem.word.toUpperCase().replace(/[^A-Z]/g, ''),
        question: currentScrambleItem.clue,
        clue: currentScrambleItem.clue,
        category: currentScrambleItem.category,
        explanation: currentScrambleItem.explanation,
        points: currentScrambleItem.points,
      };
    }
    return null;
  }, [selectedGame, currentScrambleItem]);

  const [scrambleReshuffleCount, setScrambleReshuffleCount] = useState(0);
  const [wordCooldownUntil, setWordCooldownUntil] = useState<number>(0);

  const letterBank = useMemo(() => {
    if (!activeWordItem) return [];
    const chars = activeWordItem.targetWord.split('');
    let shuffled = seededShuffle(chars, `${activeWordItem.id}_ws_${scrambleReshuffleCount}`);
    if (shuffled.join('') === activeWordItem.targetWord && chars.length > 1) {
      shuffled = [...shuffled.slice(1), shuffled[0]];
    }
    return shuffled;
  }, [activeWordItem, scrambleReshuffleCount]);

  const [slots, setSlots] = useState<(PlacedSlot | null)[]>([]);
  const [wordStatus, setWordStatus] = useState<'playing' | 'correct' | 'wrong'>('playing');

  useEffect(() => {
    if (activeWordItem) {
      setSlots(new Array(activeWordItem.targetWord.length).fill(null));
      setWordStatus('playing');
    }
  }, [activeWordItem?.id, selectedGame, currentLevel]);

  // Brief ticker while 1.2s wrong-attempt cooldown is active
  const [, setCooldownTick] = useState(0);
  useEffect(() => {
    if (wordCooldownUntil <= Date.now()) return;
    const t = setInterval(() => setCooldownTick((x) => x + 1), 200);
    return () => clearInterval(t);
  }, [wordCooldownUntil]);

  const usedBankIndices = useMemo(() => {
    const set = new Set<number>();
    slots.forEach((s) => {
      if (s && s.bankIdx !== null) set.add(s.bankIdx);
    });
    return set;
  }, [slots]);

  const handleTilePick = useCallback(
    (letter: string, bankIdx: number) => {
      if (!activeWordItem || wordStatus === 'correct') return;
      if (wordCooldownUntil > Date.now()) return;
      if (usedBankIndices.has(bankIdx)) return;

      const emptyIdx = slots.findIndex((s) => s === null);
      if (emptyIdx === -1) return;

      sfx.tap();
      const next = [...slots];
      next[emptyIdx] = {
        letter,
        bankIdx,
        colorIdx: bankIdx % TILE_COLORS.length,
      };
      setSlots(next);
      if (wordStatus === 'wrong') setWordStatus('playing');
    },
    [activeWordItem, wordStatus, wordCooldownUntil, usedBankIndices, slots, sfx]
  );

  const handleRemoveSlot = useCallback(
    (slotIdx: number) => {
      if (wordStatus === 'correct') return;
      if (!slots[slotIdx]) return;
      sfx.remove();
      const next = [...slots];
      next[slotIdx] = null;
      setSlots(next);
      if (wordStatus === 'wrong') setWordStatus('playing');
    },
    [wordStatus, slots, sfx]
  );

  const handleBackspace = useCallback(() => {
    if (wordStatus === 'correct') return;
    const lastFilled = [...slots].reverse().findIndex((s) => s !== null);
    if (lastFilled === -1) return;
    handleRemoveSlot(slots.length - 1 - lastFilled);
  }, [wordStatus, slots, handleRemoveSlot]);

  const handleClearSlots = useCallback(() => {
    if (!activeWordItem || wordStatus === 'correct') return;
    sfx.remove();
    setSlots(new Array(activeWordItem.targetWord.length).fill(null));
    setWordStatus('playing');
  }, [activeWordItem, wordStatus, sfx]);

  const handleRevealOneLetter = useCallback(() => {
    if (!activeWordItem || wordStatus === 'correct') return;
    const emptyIdx = slots.findIndex((s) => s === null);
    if (emptyIdx === -1) return;

    const neededChar = activeWordItem.targetWord[emptyIdx];
    const availBankIdx = letterBank.findIndex(
      (ch, idx) => ch === neededChar && !usedBankIndices.has(idx)
    );

    sfx.tap();
    const next = [...slots];
    next[emptyIdx] = {
      letter: neededChar,
      bankIdx: availBankIdx !== -1 ? availBankIdx : null,
      colorIdx: (availBankIdx !== -1 ? availBankIdx : emptyIdx) % TILE_COLORS.length,
    };
    setSlots(next);
    setWordStatus('playing');
  }, [activeWordItem, wordStatus, slots, letterBank, usedBankIndices, sfx]);

  const handleCheckWord = useCallback(() => {
    if (!activeWordItem || wordStatus === 'correct' || !selectedGame) return;
    if (slots.some((s) => s === null)) return;

    const guess = slots.map((s) => s!.letter).join('');
    if (guess === activeWordItem.targetWord) {
      sfx.success();
      setWordStatus('correct');
      handleTimedSoloOutcomeTrack(activeWordItem.points, true);
      recordOutcome(
        selectedGame,
        activeWordItem.id,
        activeWordItem.category,
        activeWordItem.points,
        true
      );
    } else {
      sfx.error();
      setWordStatus('wrong');
      setWordCooldownUntil(Date.now() + 1200);
      recordOutcome(selectedGame, activeWordItem.id, activeWordItem.category, 0, false);
    }
  }, [activeWordItem, wordStatus, selectedGame, slots, sfx, recordOutcome, handleTimedSoloOutcomeTrack]);

  useEffect(() => {
    if (
      selectedGame === 'word_scramble' &&
      activeWordItem &&
      wordStatus === 'playing' &&
      slots.length === activeWordItem.targetWord.length &&
      slots.length > 0 &&
      slots.every((s) => s !== null)
    ) {
      handleCheckWord();
    }
  }, [slots, selectedGame, activeWordItem, wordStatus, handleCheckWord]);

  useEffect(() => {
    if (gamePlayTab !== 'solo' || soloTimeUp) return;
    if (selectedGame !== 'word_scramble') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (wordCooldownUntil > Date.now()) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        const ch = e.key.toUpperCase();
        const idx = letterBank.findIndex((b, bi) => b === ch && !usedBankIndices.has(bi));
        if (idx !== -1) {
          handleTilePick(ch, idx);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gamePlayTab, soloTimeUp, selectedGame, letterBank, usedBankIndices, wordCooldownUntil, handleTilePick, handleBackspace]);

  const handleNextWordPuzzle = () => {
    sfx.tap();
    if (selectedGame === 'word_scramble') {
      persistProgress({
        ...progress,
        scrambleIndices: {
          ...(progress.scrambleIndices || { easy: 0, medium: 0, difficult: 0 }),
          [currentLevel]: rawScrambleIdx + 1,
        },
      });
    }
  };

  // =========================================================================
  // SOLO CLINICAL CASE STATE (Pathology -> Modality & Exam -> Patient Care)
  // =========================================================================
  const [clinicalPathology, setClinicalPathology] = useState('');
  const [clinicalModality, setClinicalModality] = useState('');
  const [clinicalCare, setClinicalCare] = useState('');
  const [clinicalAvatarBroken, setClinicalAvatarBroken] = useState(false);
  const [clinicalResult, setClinicalResult] = useState<{
    correct: boolean;
    pathologyCorrect: boolean;
    modalityCorrect: boolean;
    careCorrect: boolean;
    correctPathology: string;
    correctModality: string;
    correctCare: string;
    stepsCorrect: number;
    earned: number;
    explanation: string;
  } | null>(null);

  useEffect(() => {
    setClinicalPathology('');
    setClinicalModality('');
    setClinicalCare('');
    setClinicalResult(null);
    setClinicalAvatarBroken(false);
  }, [currentClinicalItem?.id, currentLevel]);

  const handleClinicalSubmit = () => {
    if (!currentClinicalItem || clinicalResult || !clinicalPathology || !clinicalModality || !clinicalCare) {
      return;
    }
    const graded = gradeContestClinicalAnswer(currentClinicalItem.id, {
      pathology: clinicalPathology,
      modality: clinicalModality,
      care: clinicalCare,
    });
    if (!graded.valid) return;

    if (graded.correct) sfx.success();
    else if (graded.points > 0) sfx.tap();
    else sfx.error();

    setClinicalResult({
      correct: graded.correct,
      pathologyCorrect: graded.pathologyCorrect,
      modalityCorrect: graded.modalityCorrect,
      careCorrect: graded.careCorrect,
      correctPathology: graded.correctPathology,
      correctModality: graded.correctModality,
      correctCare: graded.correctCare,
      stepsCorrect: graded.stepsCorrect,
      earned: graded.points,
      explanation: graded.explanation,
    });

    handleTimedSoloOutcomeTrack(graded.points, graded.points > 0);
    recordOutcome(
      'clinical_case',
      currentClinicalItem.id,
      currentClinicalItem.category,
      currentClinicalItem.points,
      graded.correct,
      undefined,
      graded.correct ? undefined : graded.points
    );
  };

  const handleNextClinical = () => {
    sfx.tap();
    persistProgress({
      ...progress,
      clinicalIndices: {
        ...(progress.clinicalIndices || { easy: 0, medium: 0, difficult: 0 }),
        [currentLevel]: rawClinicalIdx + 1,
      },
    });
  };

  // =========================================================================
  // MEMORY MATCH STATE
  // =========================================================================
  const [selectedDeckIdx, setSelectedDeckIdx] = useState(0);
  const activeDeck = memoryLevelDecks[selectedDeckIdx] || memoryLevelDecks[0];

  const memoryCards = useMemo<MemoryCardNode[]>(() => {
    if (!activeDeck) return [];
    const raw: MemoryCardNode[] = [];
    activeDeck.pairs.forEach((pair, idx) => {
      const colorIdx = idx % TILE_COLORS.length;
      raw.push({ uid: `${activeDeck.id}_${pair.id}_L`, pairId: pair.id, side: 'left', text: pair.left, colorIdx });
      raw.push({ uid: `${activeDeck.id}_${pair.id}_R`, pairId: pair.id, side: 'right', text: pair.right, colorIdx });
    });
    return seededShuffle(raw, `${activeDeck.id}_cards_${userId}_${sessionSeed}`);
  }, [activeDeck, userId, sessionSeed]);

  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [memoryMoves, setMemoryMoves] = useState(0);
  const [memoryLocked, setMemoryLocked] = useState(false);

  const resetMemoryBoard = useCallback(() => {
    setFlippedUids([]);
    setMatchedPairIds([]);
    setMemoryMoves(0);
    setMemoryLocked(false);
  }, []);

  useEffect(() => {
    setSelectedDeckIdx(0);
  }, [currentLevel]);

  useEffect(() => {
    resetMemoryBoard();
  }, [activeDeck?.id, resetMemoryBoard]);

  const handleCardFlip = (card: MemoryCardNode) => {
    if (memoryLocked) return;
    if (matchedPairIds.includes(card.pairId)) return;
    if (flippedUids.includes(card.uid)) return;

    sfx.flip();
    const nextFlipped = [...flippedUids, card.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length === 2) {
      setMemoryMoves((m) => m + 1);
      setMemoryLocked(true);

      const firstCard = memoryCards.find((c) => c.uid === nextFlipped[0]);
      const secondCard = card;

      if (firstCard && firstCard.pairId === secondCard.pairId && firstCard.uid !== secondCard.uid) {
        const nextMatched = [...matchedPairIds, secondCard.pairId];
        setTimeout(() => {
          sfx.success();
          setMatchedPairIds(nextMatched);
          setFlippedUids([]);
          setMemoryLocked(false);

          if (activeDeck && nextMatched.length === activeDeck.pairs.length) {
            sfx.victory();
            handleTimedSoloOutcomeTrack(activeDeck.points, true);
            recordOutcome(
              'memory_match',
              activeDeck.id,
              activeDeck.category,
              activeDeck.points,
              true,
              activeDeck.id
            );
          }
        }, 300);
      } else {
        setTimeout(() => {
          sfx.error();
          setFlippedUids([]);
          setMemoryLocked(false);
        }, 800);
      }
    }
  };

  // =========================================================================
  // TRUE OR FALSE STATE
  // =========================================================================
  const [tfAnswer, setTfAnswer] = useState<boolean | null>(null);

  useEffect(() => {
    setTfAnswer(null);
  }, [currentTfItem?.id, currentLevel]);

  const handleTrueFalsePick = (choice: boolean) => {
    if (!currentTfItem || tfAnswer !== null) return;
    setTfAnswer(choice);

    const isCorrect = choice === currentTfItem.isTrue;
    if (isCorrect) sfx.success();
    else sfx.error();

    handleTimedSoloOutcomeTrack(currentTfItem.points, isCorrect);
    recordOutcome(
      'true_false',
      currentTfItem.id,
      currentTfItem.category,
      currentTfItem.points,
      isCorrect
    );
  };

  const handleNextTrueFalse = () => {
    sfx.tap();
    persistProgress({
      ...progress,
      trueFalseIndices: {
        ...(progress.trueFalseIndices || { easy: 0, medium: 0, difficult: 0 }),
        [currentLevel]: rawTfIdx + 1,
      },
    });
  };

  const handleReplayTier = () => {
    sfx.tap();
    rotateSeed();
    if (selectedGame === 'clinical_case') {
      persistProgress({
        ...progress,
        clinicalIndices: {
          ...(progress.clinicalIndices || { easy: 0, medium: 0, difficult: 0 }),
          [currentLevel]: 0,
        },
      });
    } else if (selectedGame === 'word_scramble') {
      persistProgress({
        ...progress,
        scrambleIndices: {
          ...(progress.scrambleIndices || { easy: 0, medium: 0, difficult: 0 }),
          [currentLevel]: 0,
        },
      });
    } else if (selectedGame === 'true_false') {
      persistProgress({
        ...progress,
        trueFalseIndices: {
          ...(progress.trueFalseIndices || { easy: 0, medium: 0, difficult: 0 }),
          [currentLevel]: 0,
        },
      });
    }
  };

  const handleJumpPuzzle = (delta: number) => {
    if (selectedGame === 'clinical_case') {
      const next = Math.max(0, Math.min(clinicalLevelItems.length - 1, rawClinicalIdx + delta));
      persistProgress({
        ...progress,
        clinicalIndices: {
          ...(progress.clinicalIndices || { easy: 0, medium: 0, difficult: 0 }),
          [currentLevel]: next,
        },
      });
    } else if (selectedGame === 'word_scramble') {
      const next = Math.max(0, Math.min(scrambleLevelItems.length - 1, rawScrambleIdx + delta));
      persistProgress({
        ...progress,
        scrambleIndices: { ...(progress.scrambleIndices || { easy: 0, medium: 0, difficult: 0 }), [currentLevel]: next },
      });
    } else if (selectedGame === 'true_false') {
      const next = Math.max(0, Math.min(tfLevelItems.length - 1, rawTfIdx + delta));
      persistProgress({
        ...progress,
        trueFalseIndices: { ...(progress.trueFalseIndices || { easy: 0, medium: 0, difficult: 0 }), [currentLevel]: next },
      });
    }
  };

  const myLeaderboardEntry = useMemo(
    () => leaderboard.find((p) => p.userId === userId) || null,
    [leaderboard, userId]
  );

  const soloRank = useMemo(() => getSoloRankInfo(progress.totalScore), [progress.totalScore]);
  const contestRank = useMemo(
    () =>
      getContestRankInfo(
        myLeaderboardEntry?.contestWins || 0,
        myLeaderboardEntry?.contestScore || 0
      ),
    [myLeaderboardEntry?.contestWins, myLeaderboardEntry?.contestScore]
  );

  const contestedLeaderboard = useMemo(() => {
    return leaderboard
      .filter((p) => (p.contestPlayed || 0) > 0 || (p.contestWins || 0) > 0)
      .sort((a, b) => {
        if ((b.contestWins || 0) !== (a.contestWins || 0)) {
          return (b.contestWins || 0) - (a.contestWins || 0);
        }
        if ((b.contestScore || 0) !== (a.contestScore || 0)) {
          return (b.contestScore || 0) - (a.contestScore || 0);
        }
        const aPct = (a.contestWins || 0) / Math.max(1, a.contestPlayed || 1);
        const bPct = (b.contestWins || 0) / Math.max(1, b.contestPlayed || 1);
        if (bPct !== aPct) return bPct - aPct;
        return b.totalScore - a.totalScore;
      });
  }, [leaderboard]);

  if (!isLoaded) {
    return (
      <div className="w-full min-h-[55vh] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#f59e0b] to-amber-500 mx-auto animate-bounce" />
          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
            Loading Radiography Games...
          </p>
        </div>
      </div>
    );
  }

  // Real calculated player summary stats
  const totalSolvedCount =
    progress.solvedQuestionIds.length + (progress.memoryCompletedDecks?.length || 0);
  const accuracyPct =
    progress.attemptsCount && progress.attemptsCount > 0
      ? Math.round(((progress.correctAnswers || 0) / progress.attemptsCount) * 100)
      : 0;

  // =========================================================================
  // VIEW 0: ACTIVE MULTIPLAYER / ASYNC CONTEST ARENA
  // =========================================================================
  if (activeArena) {
    return (
      <ContestArena
        arenaKind={activeArena.kind}
        contestRecord={activeArena.contest}
        initialMode={activeArena.mode}
        initialLevel={activeArena.level}
        currentUser={{
          userId,
          fullName: currentUser?.fullName || 'Guest Scholar',
          role: currentUser?.role || 'Radiographer',
          isGuest: !isSignedInAccount,
        }}
        sfx={sfx}
        onExit={() => {
          setActiveArena(null);
          rotateSeed();
        }}
        onStatsUpdated={() => {
          loadUserGameProgress(userId).then((loaded) => setProgress(loaded));
        }}
      />
    );
  }

  // Reusable Performance Analysis Section (placed at bottom of Hub or on dedicated Analysis view)
  const renderAnalysisSection = () => {
    const rankProgressPct = soloRank.progressPct;

    return (
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#002147] via-[#092C5C] to-[#0E1E38] text-white border border-slate-700/70 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#f59e0b]/20 border border-[#f59e0b]/40 text-[#f59e0b] flex items-center justify-center font-black text-sm shrink-0">
              {currentUser?.fullName
                ? currentUser.fullName
                    .split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()
                : 'PL'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-white">
                  {isSignedInAccount ? `${currentUser?.fullName}'s Analysis` : 'Your Performance Analysis'}
                </h2>
                {isSignedInAccount && (
                  <span className="text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Verified</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                Rank: <strong className="text-[#f59e0b]">{soloRank.title}</strong>
                {(myLeaderboardEntry?.contestPlayed || 0) > 0 && (
                  <> · Contest Title: <strong className="text-emerald-300">{contestRank.title}</strong></>
                )}
              </p>
            </div>
          </div>

          {!isSignedInAccount && (
            <button
              type="button"
              onClick={() => openAuthWithTab('signIn')}
              className="px-3.5 py-2 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] text-xs font-black cursor-pointer transition-colors min-h-[40px]"
            >
              Sign In to Save &amp; Compete
            </button>
          )}
        </div>

        {/* Psychological Rank Progression Meter */}
        <div className="p-3 rounded-2xl bg-white/8 border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-[#f59e0b]">
              <Award className="w-3.5 h-3.5" />
              <span>{soloRank.title} Tier</span>
            </span>
            <span className="text-slate-300 tabular-nums">
              {soloRank.nextTitle
                ? `${soloRank.pointsToNext.toLocaleString()} pts to ${soloRank.nextTitle}`
                : 'Top Rank Unlocked'}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#f59e0b] rounded-full transition-all duration-300"
              style={{ width: `${rankProgressPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>Score</span>
            </div>
            <div className="text-lg font-black tabular-nums mt-0.5">
              {progress.totalScore.toLocaleString()}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <Flame className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>Best Streak</span>
            </div>
            <div className="text-lg font-black tabular-nums mt-0.5">
              {progress.bestStreak}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Solved</span>
            </div>
            <div className="text-lg font-black tabular-nums mt-0.5">
              {totalSolvedCount}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <Target className="w-3.5 h-3.5 text-cyan-300" />
              <span>Accuracy</span>
            </div>
            <div className="text-lg font-black tabular-nums mt-0.5">
              {progress.attemptsCount ? `${accuracyPct}%` : '—'}
            </div>
          </div>
        </div>

        {/* Per-game Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {GAME_CATALOG.map((g) => (
            <div key={g.id} className="p-2.5 rounded-2xl bg-white/8 border border-white/10">
              <p className="text-[11px] font-bold text-slate-300 truncate">{g.title}</p>
              <p className="text-sm font-black tabular-nums text-white mt-0.5">
                {(progress.modeScores?.[g.id] ?? 0).toLocaleString()} pts
              </p>
              <p className="text-[10px] text-slate-400">
                {progress.modeSolved?.[g.id] ?? 0} solved
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // =========================================================================
  // VIEW A: GAMES HUB / SELECTION LIST (when no game is open yet)
  // =========================================================================
  if (selectedGame === null) {
    return (
      <div className="w-full space-y-5 select-none text-left">
        {/* Clean Hub Header with Games vs Analysis Switcher */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Games
            </h1>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Choose a game to play alone or with a friend
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setHubView((v) => (v === 'games' ? 'analysis' : 'games'));
              }}
              className={`min-h-[44px] px-3.5 rounded-2xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                hubView === 'analysis'
                  ? 'bg-[#002147] border-[#002147] text-white'
                  : 'bg-white dark:bg-[#121824] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#f59e0b]'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-[#f59e0b]" />
              <span>{hubView === 'analysis' ? 'Back to Games' : 'My Analysis'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
            </button>
          </div>
        </div>

        {/* Incoming Real-Time Game Invite Banner */}
        {incomingChallenge && (
          <div className="p-4 rounded-3xl bg-[#002147] text-white border border-[#f59e0b]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#f59e0b]/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                <Swords className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#f59e0b]">
                  Game Invite · #{incomingChallenge.roomCode}
                  {incomingChallenge.durationSec ? ` · ${formatTimerShort(incomingChallenge.durationSec)}` : ''}
                </p>
                <p className="text-sm font-bold text-white truncate">
                  {incomingChallenge.fromName} wants to play{' '}
                  {formatGameModeLabel(incomingChallenge.mode)} ({incomingChallenge.level})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  contestSocket.declineChallenge(
                    incomingChallenge.roomCode,
                    userId,
                    currentUser?.fullName || 'Scholar'
                  );
                  setIncomingChallenge(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 cursor-pointer min-h-[40px]"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={async () => {
                  const chal = incomingChallenge;
                  setIncomingChallenge(null);
                  const latest = await getFirestoreContest(chal.roomCode);
                  if (latest && isContestInviteExpired(latest)) {
                    setContestLoadNotice(
                      `Invite #${chal.roomCode} has expired (invites last 15 minutes).`
                    );
                    return;
                  }
                  if (
                    latest &&
                    latest.opponentId &&
                    latest.opponentId !== userId &&
                    latest.hostId !== userId
                  ) {
                    setContestLoadNotice(
                      `Invite #${chal.roomCode} is already full (1 invited friend max).`
                    );
                    return;
                  }
                  setActiveArena({
                    kind: 'live',
                    mode: latest?.mode || chal.mode,
                    level: latest?.level || chal.level,
                    contest: latest || {
                      id: chal.roomCode,
                      roomCode: chal.roomCode,
                      mode: chal.mode,
                      level: chal.level,
                      seed: chal.roomCode,
                      questionIds: [],
                      durationSec: chal.durationSec,
                      contestType: 'live',
                      status: 'waiting',
                      hostId: chal.fromUserId,
                      hostName: chal.fromName,
                      hostRole: chal.fromRole,
                      hostScore: 0,
                      hostCorrectCount: 0,
                      hostElapsedMs: 0,
                      opponentScore: 0,
                      opponentCorrectCount: 0,
                      opponentElapsedMs: 0,
                      createdAt: chal.createdAt,
                      updatedAt: chal.createdAt,
                    },
                  });
                }}
                className="px-4 py-2 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] text-xs font-black cursor-pointer min-h-[40px]"
              >
                Join Game
              </button>
            </div>
          </div>
        )}

        {contestLoadNotice && (
          <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs font-bold text-amber-800 dark:text-amber-200">
            {contestLoadNotice}
          </div>
        )}

        {hubView === 'analysis' ? (
          renderAnalysisSection()
        ) : (
          <>
            {/* DISTINCT COLOR-CODED GAME CARDS — SHOWN FIRST AT THE TOP */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {GAME_CATALOG.map((game) => {
                const Icon = game.icon;
                const modeScore = progress.modeScores?.[game.id] ?? 0;

                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      rotateSeed();
                      setGamePlayTab('solo');
                      setSoloTimeUp(false);
                      setSelectedGame(game.id);
                      persistProgress({ ...progress, activeMode: game.id });
                    }}
                    className={`group p-5 sm:p-6 rounded-3xl ${game.cardSurface} text-left flex flex-col justify-between gap-5 transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer min-h-[168px]`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-13 h-13 rounded-2xl ${game.iconBoxClass} flex items-center justify-center shrink-0`}
                      >
                        <Icon className="w-6 h-6" />
                      </div>
                      <span className={`text-xs font-extrabold tabular-nums ${game.subtextClass}`}>
                        {game.countLabel}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h2 className={`text-xl font-black tracking-tight ${game.titleClass}`}>
                        {game.title}
                      </h2>
                      <p className={`text-xs font-semibold leading-snug ${game.subtextClass}`}>
                        {game.tagline}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className={`text-xs font-extrabold tabular-nums ${game.subtextClass}`}>
                        {modeScore > 0 ? `${modeScore.toLocaleString()} pts earned` : 'Ready to play'}
                      </span>
                      <span
                        className={`px-4 py-2 rounded-xl ${game.ctaClass} text-xs font-black inline-flex items-center gap-1.5 shadow-sm`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Open Game</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* SEPARATE CONTESTED VS INDIVIDUAL SCOREBOARDS WITH PSYCHOLOGICAL RANKS */}
            <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-500 flex items-center justify-center">
                    <Medal className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                      {scoreboardTab === 'contested' ? 'Contested Scoreboard' : 'Individual Scoreboard'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {scoreboardTab === 'contested'
                        ? `Head-to-head winners · ${contestedLeaderboard.length} competitors`
                        : `All registered players · ${leaderboard.length} ranked`}
                    </p>
                  </div>
                </div>

                {isSignedInAccount && (
                  <button
                    type="button"
                    onClick={handleToggleOpenToContest}
                    aria-pressed={openToContest}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all min-h-[38px] ${
                      openToContest
                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>{openToContest ? 'Available to Play: ON' : 'Available to Play: OFF'}</span>
                  </button>
                )}
              </div>

              {/* Segmented Switcher: Contested vs Individual */}
              <div className="p-1 rounded-2xl bg-slate-100 dark:bg-[#161F30] grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    setScoreboardTab('contested');
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer min-h-[40px] flex items-center justify-center gap-1.5 ${
                    scoreboardTab === 'contested'
                      ? 'bg-[#002147] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Swords className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span>Contested ({contestedLeaderboard.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    setScoreboardTab('overall');
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer min-h-[40px] flex items-center justify-center gap-1.5 ${
                    scoreboardTab === 'overall'
                      ? 'bg-[#002147] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span>Individual ({leaderboard.length})</span>
                </button>
              </div>

              {(() => {
                const activeList = scoreboardTab === 'contested' ? contestedLeaderboard : leaderboard;
                if (activeList.length === 0) {
                  return (
                    <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 text-center space-y-1">
                      <Trophy className="w-6 h-6 text-slate-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        {scoreboardTab === 'contested'
                          ? 'No head-to-head matches completed yet — invite a friend to claim top rank!'
                          : 'No scores yet'}
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-2">
                    {activeList.slice(0, 15).map((player, idx) => {
                      const isSelf = isSignedInAccount && player.userId === userId;
                      const isWsOnline = presence.onlineUserIds.includes(player.userId);
                      const isWsOpen = presence.openToContestUserIds.includes(player.userId);
                      const isOpen = isWsOpen || Boolean(player.openToContest);
                      const rankInfo =
                        scoreboardTab === 'contested'
                          ? getContestRankInfo(player.contestWins || 0, player.contestScore || 0)
                          : getSoloRankInfo(player.totalScore);
                      const winRate =
                        (player.contestPlayed || 0) > 0
                          ? Math.round(((player.contestWins || 0) / (player.contestPlayed || 1)) * 100)
                          : 0;

                      return (
                        <div
                          key={player.userId}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                            isSelf
                              ? 'bg-[#f59e0b]/10 border-[#f59e0b]/40'
                              : 'bg-slate-50 dark:bg-[#161F30] border-slate-100 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                                idx === 0
                                  ? 'bg-amber-500 text-[#002147]'
                                  : idx === 1
                                  ? 'bg-slate-400 text-white'
                                  : idx === 2
                                  ? 'bg-orange-700 text-white'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                  {player.playerName}
                                </span>
                                <span
                                  className={`text-[11px] font-black uppercase ${
                                    rankInfo.title === 'Legend'
                                      ? 'text-amber-500'
                                      : rankInfo.title === 'Grandmaster'
                                      ? 'text-rose-500 dark:text-rose-400'
                                      : rankInfo.title === 'Master'
                                      ? 'text-purple-600 dark:text-purple-400'
                                      : rankInfo.title === 'Specialist'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : rankInfo.title === 'Apprentice'
                                      ? 'text-sky-600 dark:text-sky-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  · {rankInfo.title}
                                </span>
                                {isSelf && (
                                  <span className="text-[#f59e0b] text-[10px] font-black uppercase">
                                    · You
                                  </span>
                                )}
                                {isOpen && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                                    <Radio className="w-3 h-3" />
                                    <span>{isWsOnline ? 'Online · Ready' : 'Open'}</span>
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {scoreboardTab === 'contested'
                                  ? `${player.contestWins || 0} wins · ${player.contestPlayed || 0} matches · ${winRate}% win · ${(player.contestScore || 0).toLocaleString()} contest pts`
                                  : `${player.solvedCount} solved · ${player.contestWins || 0} contest wins · ${player.totalScore.toLocaleString()} pts`}
                              </p>
                            </div>
                          </div>

                          {!isSelf ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (!requireAuth({
                                  title: 'Registered Users Only',
                                  message: 'Please sign in with a verified StudiRad account to invite players from the scoreboard.',
                                  actionText: 'Sign In',
                                })) {
                                  return;
                                }
                                sfx.tap();
                                setInviteTargetPlayer({
                                  userId: player.userId,
                                  fullName: player.playerName,
                                  role: player.role,
                                  isOnline: isWsOnline,
                                });
                                setInviteModalLockMode(false);
                                setInviteModalInitialMode(progress.activeMode || 'clinical_case');
                                setIsInviteModalOpen(true);
                              }}
                              className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 min-h-[40px] transition-colors ${
                                isOpen
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                  : 'bg-[#002147] hover:bg-[#0A3266] text-white'
                              }`}
                            >
                              <Swords className="w-3.5 h-3.5" />
                              <span>Invite</span>
                            </button>
                          ) : (
                            <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                              {scoreboardTab === 'contested'
                                ? `${player.contestWins || 0} W`
                                : `${player.totalScore.toLocaleString()} pts`}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* ANALYSIS SECTION PLACED AT THE BOTTOM OF GAMES HUB */}
            {renderAnalysisSection()}
          </>
        )}

        <ContestInviteModal
          isOpen={isInviteModalOpen}
          onClose={() => {
            setIsInviteModalOpen(false);
            setInviteTargetPlayer(null);
            setInviteModalLockMode(false);
          }}
          currentUser={{
            userId,
            fullName: currentUser?.fullName || 'Radiography Scholar',
            role: currentUser?.role || 'Radiographer',
          }}
          initialMode={inviteModalInitialMode}
          initialLevel={currentLevel}
          initialDurationSec={challengeDurationSec}
          initialQuestionCount={challengeQuestionCount}
          lockMode={inviteModalLockMode}
          targetPlayer={inviteTargetPlayer}
          onEnterArena={(contest, joinAs) => {
            setActiveArena({
              kind: joinAs,
              mode: contest.mode,
              level: contest.level,
              contest,
            });
          }}
          onJoinByCode={(code) => handleOpenContestByCode(code)}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW B: ACTIVE SELECTED GAME ONLY (SOLO + COMPETE + CUSTOM TIMER)
  // =========================================================================
  const activeMeta = GAME_CATALOG.find((m) => m.id === selectedGame) || GAME_CATALOG[0];

  const isTierCompleted =
    (selectedGame === 'clinical_case' && clinicalComplete) ||
    (selectedGame === 'word_scramble' && scrambleComplete) ||
    (selectedGame === 'true_false' && tfComplete);

  const deckSolved =
    selectedGame === 'memory_match' &&
    activeDeck &&
    matchedPairIds.length === activeDeck.pairs.length;

  return (
    <div className="w-full space-y-4 select-none text-left">
      {/* ACTIVE GAME TOP HUD */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              rotateSeed();
              setSoloDurationSec(null);
              setSoloTimeUp(false);
              setSelectedGame(null);
            }}
            className="min-h-[44px] px-3.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:border-[#f59e0b] cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#f59e0b]" />
            <span>Games</span>
          </button>
          <div className="min-w-0 flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: activeMeta.accentHex }}
              aria-hidden="true"
            />
            <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
              {activeMeta.title}
            </h1>
          </div>
        </div>

        {/* Live Timer (if timed Solo), Streak, Total Score & Sound Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {gamePlayTab === 'solo' && soloDurationSec !== null && (
            <div
              className={`px-2.5 sm:px-3 py-2 rounded-2xl border flex items-center gap-1.5 font-black text-xs tabular-nums ${
                soloRemainingSec <= 15
                  ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-300'
                  : 'bg-[#002147] border-[#002147] text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>{formatTimerClock(soloRemainingSec)}</span>
            </div>
          )}
          <div className="px-2.5 sm:px-3 py-2 rounded-2xl bg-amber-500/12 border border-amber-500/30 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-black tabular-nums text-amber-600 dark:text-amber-300">
              {progress.streak}
            </span>
          </div>
          <div className="hidden sm:flex px-3 py-2 rounded-2xl bg-blue-500/12 border border-blue-500/30 items-center gap-1.5">
            <Trophy className="w-4 h-4 text-blue-500 dark:text-blue-400" />
            <span className="text-xs font-black tabular-nums text-blue-700 dark:text-blue-300">
              {progress.totalScore}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label={muted ? 'Unmute game sounds' : 'Mute game sounds'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
          </button>
        </div>
      </div>

      {/* PER-GAME MODE SWITCHER (SOLO VS COMPETE WITH OTHERS) */}
      <div className="p-1.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            sfx.tap();
            setGamePlayTab('solo');
          }}
          className={`py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[42px] ${
            gamePlayTab === 'solo'
              ? 'bg-[#002147] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Play Solo</span>
        </button>

        <button
          type="button"
          onClick={() => {
            sfx.tap();
            setGamePlayTab('compete');
          }}
          className={`py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[42px] ${
            gamePlayTab === 'compete'
              ? 'bg-[#f59e0b] text-[#002147] shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Swords className="w-3.5 h-3.5" />
          <span>Play with a Friend</span>
        </button>
      </div>

      {/* DIFFICULTY TIER SELECTOR */}
      <div className="bg-white dark:bg-[#121824] p-2 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-3 gap-2">
          {LEVELS.map((lvl) => {
            const isActive = currentLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => {
                  sfx.tap();
                  persistProgress({ ...progress, currentLevel: lvl.id });
                }}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer min-h-[40px] ${
                  isActive
                    ? lvl.activeClass
                    : 'bg-slate-100 dark:bg-[#182030] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {lvl.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* PLAY WITH A FRIEND VIEW INSIDE SELECTED GAME */}
      {gamePlayTab === 'compete' && (
        <div className="space-y-4">
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-5 shadow-sm">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                {activeMeta.title} · Play with a Friend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pick your time limit, invite 1 friend (expires in 15 mins), and start playing together right away once you both join.
              </p>
            </div>

            {contestLoadNotice && (
              <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs font-bold text-amber-800 dark:text-amber-200">
                {contestLoadNotice}
              </div>
            )}

            {/* Number of Questions Selector (max 40) */}
            {selectedGame !== 'memory_match' && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Hash className="w-4 h-4 text-[#f59e0b]" />
                    <span>Number of Questions (Max 40)</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setChallengeQuestionCount((q) => Math.max(5, q - 1))
                      }
                      disabled={challengeQuestionCount <= 5}
                      className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      aria-label="Decrease question count"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="min-w-[54px] text-center text-xs font-black tabular-nums text-slate-900 dark:text-white">
                      {challengeQuestionCount} Qs
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setChallengeQuestionCount((q) => Math.min(40, q + 1))
                      }
                      disabled={challengeQuestionCount >= 40}
                      className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      aria-label="Increase question count"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-6 gap-1.5">
                  {CHALLENGE_QUESTION_COUNTS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        sfx.tap();
                        setChallengeQuestionCount(cnt);
                      }}
                      className={`py-2 rounded-xl border text-xs font-extrabold text-center transition-colors cursor-pointer min-h-[38px] ${
                        challengeQuestionCount === cnt
                          ? 'bg-[#002147] text-white border-[#002147]'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Adjustable Game Timer (up to 15 min) */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#f59e0b]" />
                  <span>Time Limit</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setChallengeDurationSec((d) => Math.max(30, d - 30))
                    }
                    disabled={challengeDurationSec <= 30}
                    className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    aria-label="Subtract 30 seconds"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="min-w-[54px] text-center text-xs font-black tabular-nums text-slate-900 dark:text-white">
                    {formatTimerShort(challengeDurationSec)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setChallengeDurationSec((d) => Math.min(900, d + 30))
                    }
                    disabled={challengeDurationSec >= 900}
                    className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    aria-label="Add 30 seconds"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {CHALLENGE_TIMER_OPTIONS.map((opt) => (
                  <button
                    key={opt.sec}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      setChallengeDurationSec(opt.sec);
                    }}
                    className={`py-2 rounded-xl border text-xs font-extrabold text-center transition-colors cursor-pointer min-h-[38px] ${
                      challengeDurationSec === opt.sec
                        ? 'bg-[#002147] text-white border-[#002147]'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!requireAuth({
                  title: 'Registered Users Only',
                  message: 'Sign in or create a free verified account to invite a friend to play.',
                  actionText: 'Sign In / Sign Up',
                })) {
                  return;
                }
                sfx.tap();
                setInviteTargetPlayer(null);
                setInviteModalInitialMode(selectedGame);
                setInviteModalLockMode(true);
                setIsInviteModalOpen(true);
              }}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#002147] to-[#0A3266] hover:opacity-95 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer min-h-[48px]"
            >
              <Swords className="w-4 h-4 text-[#f59e0b]" />
              <span>Create Game Invite</span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = inGameJoinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
                if (clean.length < 4) return;
                handleOpenContestByCode(clean);
              }}
              className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
            >
              <div className="relative flex-1">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inGameJoinCode}
                  onChange={(e) => setInGameJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter 6-letter invite code"
                  maxLength={10}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs font-black tracking-widest uppercase text-slate-900 dark:text-white focus:outline-none focus:border-[#f59e0b] min-h-[44px]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] text-xs font-black cursor-pointer min-h-[44px]"
              >
                Join Game
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SOLO ADJUSTABLE GAME TIMER BAR */}
      {gamePlayTab === 'solo' && (
        <div className="p-3 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#f59e0b]" />
              <span>
                Game Timer:{' '}
                <strong className="text-[#002147] dark:text-[#f59e0b]">
                  {soloDurationSec === null ? 'No Limit' : formatTimerShort(soloDurationSec)}
                </strong>
              </span>
            </span>

            {soloDurationSec !== null && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSoloDurationSec((d) => (d === null ? 60 : Math.max(30, d - 15)))
                  }
                  disabled={soloDurationSec <= 30}
                  className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  aria-label="Decrease Solo time 15 seconds"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSoloDurationSec((d) => (d === null ? 60 : Math.min(600, d + 15)))
                  }
                  disabled={soloDurationSec >= 600}
                  className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  aria-label="Increase Solo time 15 seconds"
                >
                  <Plus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    setSoloRunNonce((n) => n + 1);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Restart Clock
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {SOLO_TIMER_OPTIONS.map((opt) => {
              const active = soloDurationSec === opt.sec;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    setSoloDurationSec(opt.sec);
                    setSoloRunNonce((n) => n + 1);
                  }}
                  className={`py-1.5 px-1 rounded-xl border text-[11px] font-extrabold text-center transition-colors cursor-pointer min-h-[36px] ${
                    active
                      ? 'bg-[#002147] text-white border-[#002147]'
                      : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#f59e0b]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SOLO TIMED SPRINT FINISHED SUMMARY */}
      {gamePlayTab === 'solo' && soloTimeUp && (
        <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-3xl bg-[#002147] text-[#f59e0b] flex items-center justify-center mx-auto shadow-lg">
            <Clock className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-black text-slate-900 dark:text-white">
              Time&apos;s Up!
            </h2>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {soloSessionScore.toLocaleString()} pts earned · {soloSessionSolved} solved in{' '}
              {formatTimerShort(soloDurationSec || 60)}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                rotateSeed();
                setSoloRunNonce((n) => n + 1);
              }}
              className="px-5 py-3 rounded-2xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] text-xs font-black flex items-center gap-2 shadow-md cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setSoloDurationSec(null);
                setSoloTimeUp(false);
              }}
              className="px-5 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white cursor-pointer min-h-[44px]"
            >
              Play Without Timer
            </button>
          </div>
        </div>
      )}

      {/* LEVEL COMPLETED SUMMARY STATE */}
      {gamePlayTab === 'solo' && !soloTimeUp && isTierCompleted && (
        <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center mx-auto shadow-lg">
            <Trophy className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-black text-slate-900 dark:text-white">
              {currentLevel.toUpperCase()} Complete
            </h2>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {progress.totalScore.toLocaleString()} pts
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleReplayTier}
              className="px-5 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Replay</span>
            </button>
            {currentLevel !== 'difficult' && (
              <button
                type="button"
                onClick={() =>
                  persistProgress({
                    ...progress,
                    currentLevel: currentLevel === 'easy' ? 'medium' : 'difficult',
                  })
                }
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-amber-500 text-white text-xs font-extrabold flex items-center gap-2 shadow-md cursor-pointer"
              >
                <span>Next Tier</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* MODE 1: CLINICAL CASE (Pathology -> Modality & Exam -> Patient Care) */}
      {gamePlayTab === 'solo' &&
        !soloTimeUp &&
        selectedGame === 'clinical_case' &&
        !isTierCompleted &&
        currentClinicalItem &&
        currentClinicalDisplay && (
          <div className="space-y-4">
            {/* Mandatory Educational Disclaimer */}
            <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
              <p className="leading-snug font-semibold">
                <strong>Educational Purpose Only:</strong> These patient cases are simulated study exercises for radiography training and do not provide clinical diagnosis or medical advice.
              </p>
            </div>

            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-xl bg-[#002147]/10 dark:bg-[#002147] text-[#002147] dark:text-[#f59e0b] text-[11px] font-extrabold uppercase tracking-wider">
                  {currentClinicalItem.category}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleJumpPuzzle(-1)}
                    disabled={rawClinicalIdx === 0}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    aria-label="Previous case"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-extrabold tabular-nums text-slate-600 dark:text-slate-300 px-1.5">
                    {rawClinicalIdx + 1} / {clinicalLevelItems.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleJumpPuzzle(1)}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer"
                    aria-label="Next case"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Patient Avatar + Symptoms Presentation */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex items-start gap-3.5">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-[#002147] text-[#f59e0b] flex items-center justify-center shrink-0 border-2 border-[#f59e0b]/40">
                  {!clinicalAvatarBroken ? (
                    <img
                      src={getPatientAvatarSrc(currentClinicalItem.avatarKey)}
                      alt={`${currentClinicalDisplay.patientName} portrait`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={() => setClinicalAvatarBroken(true)}
                    />
                  ) : (
                    <UserRound className="w-8 h-8" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-black text-slate-900 dark:text-white">
                      {currentClinicalDisplay.patientName}
                    </h2>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {currentClinicalItem.patientAge} yrs ·{' '}
                      {currentClinicalItem.patientSex === 'female' ? 'Female' : 'Male'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {currentClinicalItem.presentation}
                  </p>
                </div>
              </div>

              {/* Step 1: Suspected Pathology */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1. Find the Suspected Pathology / Problem
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {currentClinicalDisplay.pathologyOptions.map((opt) => {
                    const selected = clinicalPathology === opt;
                    let cls =
                      'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-[#f59e0b]';
                    if (clinicalResult) {
                      if (opt === clinicalResult.correctPathology) {
                        cls = 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                      } else if (selected && !clinicalResult.pathologyCorrect) {
                        cls = 'bg-rose-500/15 border-rose-500 text-rose-800 dark:text-rose-200';
                      }
                    } else if (selected) {
                      cls = 'bg-[#002147] text-white border-[#002147] shadow-sm';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(clinicalResult)}
                        onClick={() => {
                          sfx.tap();
                          setClinicalPathology(opt);
                        }}
                        className={`p-3 rounded-2xl border text-xs font-bold text-left transition-all cursor-pointer min-h-[44px] ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Modality & Examination */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  2. Choose Appropriate Modality &amp; Examination
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {currentClinicalDisplay.modalityOptions.map((opt) => {
                    const selected = clinicalModality === opt;
                    let cls =
                      'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-[#f59e0b]';
                    if (clinicalResult) {
                      if (opt === clinicalResult.correctModality) {
                        cls = 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                      } else if (selected && !clinicalResult.modalityCorrect) {
                        cls = 'bg-rose-500/15 border-rose-500 text-rose-800 dark:text-rose-200';
                      }
                    } else if (selected) {
                      cls = 'bg-[#002147] text-white border-[#002147] shadow-sm';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(clinicalResult)}
                        onClick={() => {
                          sfx.tap();
                          setClinicalModality(opt);
                        }}
                        className={`p-3 rounded-2xl border text-xs font-bold text-left transition-all cursor-pointer min-h-[44px] ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Patient Care & Safety */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  3. Select Patient Care &amp; Safety Step
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {currentClinicalDisplay.careOptions.map((opt) => {
                    const selected = clinicalCare === opt;
                    let cls =
                      'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-[#f59e0b]';
                    if (clinicalResult) {
                      if (opt === clinicalResult.correctCare) {
                        cls = 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                      } else if (selected && !clinicalResult.careCorrect) {
                        cls = 'bg-rose-500/15 border-rose-500 text-rose-800 dark:text-rose-200';
                      }
                    } else if (selected) {
                      cls = 'bg-[#002147] text-white border-[#002147] shadow-sm';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(clinicalResult)}
                        onClick={() => {
                          sfx.tap();
                          setClinicalCare(opt);
                        }}
                        className={`p-3 rounded-2xl border text-xs font-bold text-left transition-all cursor-pointer min-h-[44px] ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!clinicalResult && (
                <button
                  type="button"
                  disabled={!clinicalPathology || !clinicalModality || !clinicalCare}
                  onClick={handleClinicalSubmit}
                  className="w-full py-3.5 rounded-2xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 min-h-[48px]"
                >
                  <Stethoscope className="w-4 h-4" />
                  <span>Submit Case Assessment</span>
                </button>
              )}
            </div>

            {clinicalResult && (
              <div
                className={`p-5 rounded-3xl border space-y-3 animate-fadeIn ${
                  clinicalResult.correct
                    ? 'bg-emerald-500/12 border-emerald-500/35'
                    : 'bg-amber-500/12 border-amber-500/35'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-black text-sm">
                  <div className="flex items-center gap-2">
                    {clinicalResult.correct ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-[#f59e0b]" />
                    )}
                    <span className="text-slate-900 dark:text-white">
                      {clinicalResult.stepsCorrect}/3 Steps Accurate · +{clinicalResult.earned} pts
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/70">
                    <span className="font-extrabold text-slate-500 block">Pathology</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {clinicalResult.pathologyCorrect ? '✓ ' : '✗ '}
                      {clinicalResult.correctPathology}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/70">
                    <span className="font-extrabold text-slate-500 block">Examination</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {clinicalResult.modalityCorrect ? '✓ ' : '✗ '}
                      {clinicalResult.correctModality}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/70">
                    <span className="font-extrabold text-slate-500 block">Patient Care</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {clinicalResult.careCorrect ? '✓ ' : '✗ '}
                      {clinicalResult.correctCare}
                    </span>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {clinicalResult.explanation}
                </p>

                <button
                  type="button"
                  onClick={handleNextClinical}
                  className="w-full py-3 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                >
                  <span>Next Case</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

      {/* MODE 2: WORD SCRAMBLE */}
      {gamePlayTab === 'solo' &&
        !soloTimeUp &&
        selectedGame === 'word_scramble' &&
        !isTierCompleted &&
        activeWordItem && (
          <div className="space-y-4">
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-xl bg-indigo-500/12 border border-indigo-500/25 text-indigo-600 dark:text-indigo-300 text-[11px] font-extrabold uppercase tracking-wider">
                  {activeWordItem.category}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleJumpPuzzle(-1)}
                    disabled={rawScrambleIdx === 0}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    aria-label="Previous puzzle"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-extrabold tabular-nums text-slate-600 dark:text-slate-300 px-1.5">
                    {rawScrambleIdx + 1} / {scrambleLevelItems.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleJumpPuzzle(1)}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer"
                    aria-label="Skip puzzle"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                {activeWordItem.question}
              </h2>

              {/* COLORFUL BLANK LETTER SPACES */}
              <div className="pt-1">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
                  {slots.map((placed, idx) => {
                    const colorTheme = TILE_COLORS[idx % TILE_COLORS.length];
                    const isCorrect = wordStatus === 'correct';
                    const isWrong = wordStatus === 'wrong';

                    let slotClass = colorTheme.slotEmpty;
                    if (isCorrect) {
                      slotClass =
                        'bg-emerald-500 border-emerald-700 text-white shadow-lg shadow-emerald-500/30 scale-105';
                    } else if (isWrong && placed) {
                      slotClass =
                        'bg-rose-500 border-rose-700 text-white shadow-md shadow-rose-500/30';
                    } else if (placed) {
                      slotClass = TILE_COLORS[placed.colorIdx].slotFilled;
                    }

                    const compactSize =
                      activeWordItem.targetWord.length >= 12
                        ? 'w-9 h-11 sm:w-11 sm:h-12 text-base sm:text-lg'
                        : activeWordItem.targetWord.length >= 9
                        ? 'w-10 h-12 sm:w-12 sm:h-14 text-lg sm:text-xl'
                        : 'w-11 h-13 sm:w-13 sm:h-14 text-xl sm:text-2xl';

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleRemoveSlot(idx)}
                        disabled={!placed || isCorrect}
                        className={`${compactSize} rounded-2xl border-2 border-b-4 font-black uppercase flex items-center justify-center transition-all duration-150 ${slotClass} ${
                          placed && !isCorrect ? 'cursor-pointer active:translate-y-0.5' : 'cursor-default'
                        }`}
                        aria-label={`Letter space ${idx + 1}`}
                      >
                        {placed ? placed.letter : ''}
                      </button>
                    );
                  })}
                </div>

                {wordStatus === 'wrong' && (
                  <p className="text-center text-xs font-extrabold text-rose-500 dark:text-rose-400 mt-3 flex items-center justify-center gap-1.5">
                    <XCircle className="w-4 h-4" />
                    <span>
                      {wordCooldownUntil > Date.now()
                        ? 'Brief cooldown — check spelling...'
                        : 'Try again — tap a tile to swap'}
                    </span>
                  </p>
                )}
              </div>

              {wordStatus !== 'correct' && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleRevealOneLetter}
                    className="px-3 py-2 rounded-xl bg-violet-500/12 hover:bg-violet-500/20 border border-violet-500/30 text-violet-700 dark:text-violet-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Letter</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      handleClearSlots();
                      setScrambleReshuffleCount((c) => c + 1);
                    }}
                    className="px-3 py-2 rounded-xl bg-cyan-500/12 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Shuffle</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleBackspace}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                  >
                    <Delete className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClearSlots}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
              )}
            </div>

            {wordStatus !== 'correct' && (
              <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-sm">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
                  {letterBank.map((letter, idx) => {
                    const isUsed = usedBankIndices.has(idx);
                    const palette = TILE_COLORS[idx % TILE_COLORS.length];
                    return (
                      <button
                        key={`${activeWordItem.id}_${idx}_${letter}`}
                        type="button"
                        disabled={isUsed || wordCooldownUntil > Date.now()}
                        onClick={() => handleTilePick(letter, idx)}
                        className={`w-12 h-12 sm:w-13 sm:h-13 rounded-2xl border-b-4 font-black text-lg sm:text-xl uppercase flex items-center justify-center transition-all duration-150 ${
                          isUsed
                            ? 'bg-slate-200 dark:bg-slate-800/60 border-slate-300 dark:border-slate-800 text-transparent scale-90 opacity-35 cursor-default'
                            : `${palette.solid} cursor-pointer active:translate-y-0.5 active:border-b-2 shadow-md disabled:opacity-60`
                        }`}
                        aria-label={`Letter ${letter}`}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {wordStatus === 'correct' && (
              <div className="p-4 sm:p-5 rounded-3xl bg-emerald-500/12 border border-emerald-500/35 space-y-3 animate-fadeIn">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-black text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    <span>+{activeWordItem.points} pts</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-xs font-extrabold">
                    {activeWordItem.targetWord}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeWordItem.explanation}
                </p>
                <button
                  type="button"
                  onClick={handleNextWordPuzzle}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer transition-transform active:scale-[0.99]"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

      {/* MODE 3: MEMORY MATCH BOARD (Expanded 20–24 Tiles) */}
      {gamePlayTab === 'solo' && !soloTimeUp && selectedGame === 'memory_match' && activeDeck && (
        <div className="space-y-4">
          <div className="p-4 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {activeDeck.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {memoryMoves} moves ·{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {matchedPairIds.length}/{activeDeck.pairs.length} pairs
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  resetMemoryBoard();
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {memoryLevelDecks.map((deck, dIdx) => {
                const isCurrent = dIdx === selectedDeckIdx;
                const isDone = (progress.memoryCompletedDecks || []).includes(deck.id);
                return (
                  <button
                    key={deck.id}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      setSelectedDeckIdx(dIdx);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isCurrent
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {isDone && <Check className="w-3.5 h-3.5" />}
                    <span>Deck {dIdx + 1}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
            {memoryCards.map((card, cIdx) => {
              const isFlipped = flippedUids.includes(card.uid);
              const isMatched = matchedPairIds.includes(card.pairId);
              const isRevealed = isFlipped || isMatched;
              const backTheme = TILE_COLORS[cIdx % TILE_COLORS.length];

              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleCardFlip(card)}
                  disabled={isMatched}
                  className={`min-h-[82px] sm:min-h-[92px] p-2 rounded-2xl border-2 border-b-4 flex items-center justify-center text-center transition-all duration-200 cursor-pointer ${
                    isMatched
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 scale-[0.98]'
                      : isRevealed
                      ? card.side === 'left'
                        ? 'bg-blue-500/15 border-blue-500 text-slate-900 dark:text-white shadow-md'
                        : 'bg-amber-500/15 border-amber-500 text-slate-900 dark:text-white shadow-md'
                      : `${backTheme.solid} active:translate-y-0.5`
                  }`}
                >
                  {isRevealed ? (
                    <span className="text-[11px] sm:text-xs font-extrabold leading-tight line-clamp-3">
                      {card.text}
                    </span>
                  ) : (
                    <HelpCircle className="w-5 h-5 opacity-90" />
                  )}
                </button>
              );
            })}
          </div>

          {deckSolved && (
            <div className="p-4 sm:p-5 rounded-3xl bg-emerald-500/12 border border-emerald-500/35 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Trophy className="w-7 h-7 text-emerald-500 shrink-0" />
                <div>
                  <h3 className="text-sm font-black text-emerald-700 dark:text-emerald-300">
                    Cleared in {memoryMoves} moves (+{activeDeck.points} pts)
                  </h3>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetMemoryBoard}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Replay
                </button>
                {selectedDeckIdx < memoryLevelDecks.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedDeckIdx((i) => i + 1)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold cursor-pointer flex items-center gap-1"
                  >
                    <span>Next Deck</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 4: TRUE OR FALSE */}
      {gamePlayTab === 'solo' && !soloTimeUp && selectedGame === 'true_false' && !isTierCompleted && currentTfItem && (
        <div className="space-y-4">
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-[11px] font-extrabold uppercase tracking-wider">
                {currentTfItem.category}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleJumpPuzzle(-1)}
                  disabled={rawTfIdx === 0}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  aria-label="Previous statement"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-extrabold tabular-nums text-slate-600 dark:text-slate-300 px-1.5">
                  {rawTfIdx + 1} / {tfLevelItems.length}
                </span>
                <button
                  type="button"
                  onClick={() => handleJumpPuzzle(1)}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer"
                  aria-label="Skip statement"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white leading-relaxed">
              {currentTfItem.statement}
            </h2>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={tfAnswer !== null}
                onClick={() => handleTrueFalsePick(true)}
                className={`py-4 px-4 rounded-2xl border-b-4 font-black text-base flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[56px] ${
                  tfAnswer === null
                    ? 'bg-emerald-500 hover:bg-emerald-600 border-emerald-700 text-white shadow-md active:translate-y-0.5'
                    : currentTfItem.isTrue
                    ? 'bg-emerald-500 border-emerald-700 text-white ring-4 ring-emerald-400/40'
                    : tfAnswer === true
                    ? 'bg-rose-500 border-rose-700 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 opacity-60'
                }`}
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>TRUE</span>
              </button>

              <button
                type="button"
                disabled={tfAnswer !== null}
                onClick={() => handleTrueFalsePick(false)}
                className={`py-4 px-4 rounded-2xl border-b-4 font-black text-base flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[56px] ${
                  tfAnswer === null
                    ? 'bg-rose-500 hover:bg-rose-600 border-rose-700 text-white shadow-md active:translate-y-0.5'
                    : !currentTfItem.isTrue
                    ? 'bg-emerald-500 border-emerald-700 text-white ring-4 ring-emerald-400/40'
                    : tfAnswer === false
                    ? 'bg-rose-500 border-rose-700 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 opacity-60'
                }`}
              >
                <XCircle className="w-5 h-5" />
                <span>FALSE</span>
              </button>
            </div>
          </div>

          {tfAnswer !== null && (
            <div
              className={`p-4 sm:p-5 rounded-3xl border space-y-3 animate-fadeIn ${
                tfAnswer === currentTfItem.isTrue
                  ? 'bg-emerald-500/12 border-emerald-500/35'
                  : 'bg-rose-500/12 border-rose-500/35'
              }`}
            >
              <div className="flex items-center gap-2 font-black text-sm">
                {tfAnswer === currentTfItem.isTrue ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    <span className="text-emerald-700 dark:text-emerald-300">
                      +{currentTfItem.points} pts
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-rose-500" />
                    <span className="text-rose-700 dark:text-rose-300">
                      Answer: {currentTfItem.isTrue ? 'TRUE' : 'FALSE'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {currentTfItem.explanation}
              </p>
              <button
                type="button"
                onClick={handleNextTrueFalse}
                className="w-full py-3 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Keep ContestInviteModal mounted inside selected game too */}
      <ContestInviteModal
        isOpen={isInviteModalOpen}
        onClose={() => {
          setIsInviteModalOpen(false);
          setInviteTargetPlayer(null);
          setInviteModalLockMode(false);
        }}
        currentUser={{
          userId,
          fullName: currentUser?.fullName || 'Radiography Scholar',
          role: currentUser?.role || 'Radiographer',
        }}
        initialMode={inviteModalInitialMode}
        initialLevel={currentLevel}
        initialDurationSec={challengeDurationSec}
        initialQuestionCount={challengeQuestionCount}
        lockMode={inviteModalLockMode}
        targetPlayer={inviteTargetPlayer}
        onEnterArena={(contest, joinAs) => {
          setSelectedGame(null);
          setActiveArena({
            kind: joinAs,
            mode: contest.mode,
            level: contest.level,
            contest,
          });
        }}
        onJoinByCode={(code) => handleOpenContestByCode(code)}
      />
    </div>
  );
};
