import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { scrollToTopInstant } from '../../utils/scrollTop';
import { cacheGameAssetsOffline } from '../../utils/offlineStorage';
import { PATIENT_AVATAR_MAP } from '../../utils/patientAvatars';
import {
  CLINICAL_CASE_ITEMS,
  MEMORY_MATCH_DECKS,
  TRUE_FALSE_ITEMS,
  GameLevel,
  GameMode,
  seededShuffle,
} from '../../data/radiographicGameData';
import { ScrabbleBoardGame } from './ScrabbleBoardGame';
import { ClinicalTriageBoard, ClinicalTriageResult } from './ClinicalTriageBoard';
import {
  getVoiceEnabled,
  setVoiceEnabled as saveVoiceEnabled,
  speakGameCue,
  pickPositiveCheerCue,
} from '../../utils/gameVoiceAudio';
import {
  loadUserGameProgress,
  saveUserGameProgress,
  subscribePlayerScores,
  setPlayerContestAvailability,
  getSoloRankInfo,
  getContestRankInfo,
  getCachedLeaderboard,
  getPendingGameSync,
  getPendingGameSyncCount,
  syncPendingOfflineGameProgress,
  UserGameProgress,
  PlayerScoreRecord,
  GameAttemptRecord,
  GameOutcomeDelta,
} from '../../services/firebaseDataService';
import {
  getFirestoreContest,
  createFirestoreContest,
  formatGameModeLabel,
  isContestInviteExpired,
  loadCachedRecentOpponents,
  subscribeRecentOpponents,
  subscribeIncomingGameInvites,
  sendDirectGameInviteFirestore,
  respondDirectGameInviteFirestore,
} from '../../services/contestService';
import { contestSocket, ContestWsEvent } from '../../services/contestSocketService';
import { ContestArena } from './ContestArena';
import { ContestInviteModal } from './ContestInviteModal';
import type {
  FirestoreContestRecord,
  IncomingChallengePayload,
  PresenceSnapshot,
  RecentOpponentRecord,
  DirectGameInviteRecord,
} from '../../types/contest';
import {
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
  Check,
  Play,
  Radio,
  Stethoscope,
  Swords,
  Target,
  Medal,
  UserCheck,
  Minus,
  Plus,
  Hash,
  WifiOff,
  RefreshCw,
  Cpu,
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
    id: 'word_scramble',
    title: 'Word Scramble',
    tagline: 'Build radiography words & abbreviations on an interactive Scrabble board',
    countLabel: '11×11 Board · 100 Tiles',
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
  {
    id: 'clinical_case',
    title: 'Clinical Triage',
    tagline: 'Solo 5-step card triage: unit, body part, findings, diagnosis & next step',
    countLabel: `Solo · ${CLINICAL_CASE_ITEMS.length} Cases`,
    icon: Stethoscope,
    cardSurface:
      'bg-gradient-to-br from-[#002147] via-[#092C5C] to-[#123D7A] text-white border border-blue-400/25 shadow-lg shadow-slate-950/25',
    iconBoxClass: 'bg-[#f59e0b]/20 border border-[#f59e0b]/40 text-[#f59e0b]',
    titleClass: 'text-white',
    subtextClass: 'text-slate-200',
    ctaClass: 'bg-[#f59e0b] text-[#002147]',
    accentHex: '#002147',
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
const SCRABBLE_TURN_OPTIONS: number[] = [20, 30, 45, 60, 90];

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
  const isOnline = useOnlineStatus();

  const [muted, setMuted] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => getVoiceEnabled());
  const sfx = useGameAudio(muted);

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      saveVoiceEnabled(next);
      return next;
    });
  }, []);

  // Selected game: null shows the Games Hub; clicking a game card enters that specific game
  const [selectedGame, setSelectedGame] = useState<GameMode | null>(null);
  // Hub sub-view: 'games' puts the 4 distinct game cards first; 'analysis' opens dedicated stats view
  const [hubView, setHubView] = useState<'games' | 'analysis'>('games');
  // Inside a selected game: 'solo', 'vs_computer' (for Scrabble & Memory Match), or 'compete'
  const [gamePlayTab, setGamePlayTab] = useState<'solo' | 'vs_computer' | 'compete'>('solo');

  // Offline cache & deferred cloud sync status
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getPendingGameSyncCount(userId));
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const isSyncingRef = useRef(false);

  // Custom Solo countdown timer (null = untimed practice)
  const [soloDurationSec, setSoloDurationSec] = useState<number | null>(null);
  const [soloRemainingSec, setSoloRemainingSec] = useState<number>(0);
  const [soloTimeUp, setSoloTimeUp] = useState(false);
  const [soloSessionScore, setSoloSessionScore] = useState(0);
  const [soloSessionSolved, setSoloSessionSolved] = useState(0);
  const [soloRunNonce, setSoloRunNonce] = useState(0);

  // Custom Challenge duration, per-turn Scrabble timer & question count
  const [challengeDurationSec, setChallengeDurationSec] = useState<number>(120);
  const [scrabbleTurnDurationSec, setScrabbleTurnDurationSec] = useState<number>(45);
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
  const [inviteModalInitialMode, setInviteModalInitialMode] = useState<GameMode>('word_scramble');
  const [inviteModalLockMode, setInviteModalLockMode] = useState<boolean>(false);
  const [inviteTargetPlayer, setInviteTargetPlayer] = useState<{
    userId: string;
    fullName: string;
    role: string;
    isOnline?: boolean;
  } | null>(null);

  // Compact header popover toggle for Solo Timer / Turn Time
  const [showTimerPopover, setShowTimerPopover] = useState(false);

  // Recent Opponents (Continue Playing without new codes) & Firestore Direct Invites
  const [recentOpponents, setRecentOpponents] = useState<RecentOpponentRecord[]>(() =>
    loadCachedRecentOpponents(userId)
  );
  const [incomingFirestoreInvites, setIncomingFirestoreInvites] = useState<
    DirectGameInviteRecord[]
  >([]);
  const [continuingOpponentId, setContinuingOpponentId] = useState<string | null>(null);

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

  // Real live leaderboard records from Firestore (seeded from local cache for offline viewing)
  const [leaderboard, setLeaderboard] = useState<PlayerScoreRecord[]>(() => getCachedLeaderboard());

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

  // Precache bundled patient avatar images into Cache Storage while online so Clinical Triage works fully offline
  useEffect(() => {
    if (!isOnline) return;
    cacheGameAssetsOffline(Object.values(PATIENT_AVATAR_MAP)).catch(() => {});
  }, [isOnline]);

  // Flush queued offline game plays to Firestore automatically when back online
  const flushOfflineSync = useCallback(
    async (showSuccessBanner: boolean = true) => {
      if (!isOnline || !isSignedInAccount || isSyncingRef.current) return;
      const pending = getPendingGameSync(userId);
      const count = pending?.pendingActions || 0;
      if (count === 0 && !pending?.hasIndexUpdate) return;

      isSyncingRef.current = true;
      setIsSyncingOffline(true);
      try {
        const res = await syncPendingOfflineGameProgress(userId, {
          fullName: currentUser?.fullName,
          role: currentUser?.role,
        });
        setPendingSyncCount(res.pendingCount);
        if (res.synced) {
          if (res.progress) {
            setProgress(res.progress);
          }
          if (showSuccessBanner && res.syncedActions > 0) {
            setSyncNotice(
              `Synced ${res.syncedActions} offline ${res.syncedActions === 1 ? 'play' : 'plays'} to your account.`
            );
          }
        }
      } finally {
        isSyncingRef.current = false;
        setIsSyncingOffline(false);
      }
    },
    [isOnline, isSignedInAccount, userId, currentUser?.fullName, currentUser?.role]
  );

  useEffect(() => {
    if (!syncNotice) return;
    const t = setTimeout(() => setSyncNotice(null), 5000);
    return () => clearTimeout(t);
  }, [syncNotice]);

  useEffect(() => {
    setPendingSyncCount(getPendingGameSyncCount(userId));
  }, [userId]);

  useEffect(() => {
    if (isOnline && isLoaded && isSignedInAccount) {
      setContestLoadNotice((prev) =>
        prev && prev.toLowerCase().includes('offline') ? null : prev
      );
      flushOfflineSync(true);
    }
  }, [isOnline, isLoaded, isSignedInAccount, flushOfflineSync]);

  // Load saved progress on mount or user switch (works seamlessly offline from cache)
  useEffect(() => {
    let active = true;
    const hadPendingBeforeLoad = getPendingGameSyncCount(userId);
    loadUserGameProgress(userId)
      .then((loaded) => {
        if (active) {
          setProgress(loaded);
          setSessionSolvedBaseline(loaded.solvedQuestionIds || []);
          const remainingPending = getPendingGameSyncCount(userId);
          setPendingSyncCount(remainingPending);
          setIsLoaded(true);
          if (isSignedInAccount && hadPendingBeforeLoad > 0 && remainingPending === 0 && isOnline) {
            setSyncNotice(
              `Synced ${hadPendingBeforeLoad} offline ${hadPendingBeforeLoad === 1 ? 'play' : 'plays'} to your account.`
            );
          } else if (
            isOnline &&
            isSignedInAccount &&
            (loaded.totalScore > 0 || loaded.solvedQuestionIds.length > 0)
          ) {
            saveUserGameProgress(userId, loaded, {
              fullName: currentUser?.fullName,
              role: currentUser?.role,
            })
              .then((res) => {
                if (active) setPendingSyncCount(res.pendingCount);
              })
              .catch(() => {});
          }
        }
      })
      .catch(() => {
        if (active) setIsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [userId, isSignedInAccount, currentUser?.fullName, currentUser?.role, isOnline]);

  // Subscribe to real Firestore player scores for live scoreboard & sync initial openToContest
  useEffect(() => {
    const unsub = subscribePlayerScores((players) => {
      if (players.length > 0) {
        setLeaderboard(players);
      }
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

  // WebSocket presence identification & real-time incoming challenge subscription (paused offline)
  useEffect(() => {
    if (!isOnline) {
      setIncomingChallenge(null);
      return;
    }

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
  }, [isOnline, isSignedInAccount, currentUser?.id, currentUser?.fullName, currentUser?.role, openToContest]);

  // Subscribe to recent multiplayer opponents & real-time Firestore direct invites (no code needed!)
  useEffect(() => {
    setRecentOpponents(loadCachedRecentOpponents(userId));
    if (!isSignedInAccount || !isOnline) {
      setIncomingFirestoreInvites([]);
      return;
    }
    const unsubOpponents = subscribeRecentOpponents(userId, (list) => {
      setRecentOpponents(list);
    });
    const unsubInvites = subscribeIncomingGameInvites(userId, (invites) => {
      setIncomingFirestoreInvites(invites);
    });
    return () => {
      unsubOpponents();
      unsubInvites();
    };
  }, [userId, isSignedInAccount, isOnline]);

  // One-tap Continue Playing with a past opponent — creates live room + pings them directly (zero codes)
  const handleQuickContinueWithOpponent = useCallback(
    async (opponent: RecentOpponentRecord, overrideMode?: GameMode) => {
      if (!isOnline) {
        setContestLoadNotice('Connect to the internet to continue playing with a friend.');
        return;
      }
      if (
        !requireAuth({
          title: 'Registered Users Only',
          message: 'Sign in with a verified StudiRad account to continue playing with friends.',
          actionText: 'Sign In',
        })
      ) {
        return;
      }

      const targetMode: GameMode =
        overrideMode && overrideMode !== 'clinical_case'
          ? overrideMode
          : opponent.lastMode && opponent.lastMode !== 'clinical_case'
          ? opponent.lastMode
          : 'word_scramble';
      const targetLevel: GameLevel = opponent.lastLevel || currentLevel;
      const duration = targetMode === 'word_scramble' ? Math.max(180, challengeDurationSec) : challengeDurationSec;

      sfx.tap();
      setContinuingOpponentId(opponent.opponentId);
      setContestLoadNotice(null);
      try {
        const hostName = currentUser?.fullName || 'Radiography Scholar';
        const hostRole = currentUser?.role || 'Radiographer';
        const record = await createFirestoreContest({
          mode: targetMode,
          level: targetLevel,
          contestType: 'live',
          host: {
            userId,
            fullName: hostName,
            role: hostRole,
          },
          invitedUserId: opponent.opponentId,
          invitedName: opponent.opponentName,
          durationSec: duration,
          turnDurationSec: targetMode === 'word_scramble' ? scrabbleTurnDurationSec : undefined,
          questionCount: targetMode === 'true_false' ? challengeQuestionCount : undefined,
        });

        contestSocket.sendDirectChallenge({
          targetUserId: opponent.opponentId,
          userId,
          fullName: hostName,
          role: hostRole,
          roomCode: record.roomCode,
          mode: record.mode,
          level: record.level,
          durationSec: record.durationSec,
          turnDurationSec: record.turnDurationSec,
        });

        await sendDirectGameInviteFirestore(opponent.opponentId, {
          roomCode: record.roomCode,
          fromUserId: userId,
          fromName: hostName,
          fromRole: hostRole,
          mode: record.mode,
          level: record.level,
          durationSec: record.durationSec,
          turnDurationSec: record.turnDurationSec,
          isRematch: true,
        }).catch(() => {});

        setSelectedGame(null);
        setActiveArena({
          kind: 'live',
          mode: record.mode,
          level: record.level,
          contest: record,
        });
      } catch (err) {
        console.warn('Quick continue error:', err);
        setContestLoadNotice('Could not start the match right now. Please try again.');
      } finally {
        setContinuingOpponentId(null);
      }
    },
    [
      isOnline,
      requireAuth,
      currentLevel,
      challengeDurationSec,
      scrabbleTurnDurationSec,
      challengeQuestionCount,
      sfx,
      userId,
      currentUser?.fullName,
      currentUser?.role,
    ]
  );

  const handleAcceptDirectInvite = useCallback(
    async (invite: DirectGameInviteRecord) => {
      sfx.tap();
      respondDirectGameInviteFirestore(userId, invite.id, 'accepted').catch(() => {});
      setIncomingFirestoreInvites((prev) => prev.filter((i) => i.id !== invite.id));
      const latest = await getFirestoreContest(invite.roomCode);
      if (latest && isContestInviteExpired(latest)) {
        setContestLoadNotice(`Invite #${invite.roomCode} has expired.`);
        return;
      }
      setSelectedGame(null);
      setActiveArena({
        kind: 'live',
        mode: latest?.mode || invite.mode,
        level: latest?.level || invite.level,
        contest: latest || {
          id: invite.roomCode,
          roomCode: invite.roomCode,
          mode: invite.mode,
          level: invite.level,
          seed: invite.roomCode,
          questionIds: [],
          durationSec: invite.durationSec,
          turnDurationSec: invite.turnDurationSec,
          contestType: 'live',
          status: 'waiting',
          hostId: invite.fromUserId,
          hostName: invite.fromName,
          hostRole: invite.fromRole,
          hostScore: 0,
          hostCorrectCount: 0,
          hostElapsedMs: 0,
          opponentScore: 0,
          opponentCorrectCount: 0,
          opponentElapsedMs: 0,
          createdAt: invite.createdAt,
          updatedAt: invite.createdAt,
        },
      });
    },
    [sfx, userId]
  );

  const handleDeclineDirectInvite = useCallback(
    (invite: DirectGameInviteRecord) => {
      sfx.tap();
      respondDirectGameInviteFirestore(userId, invite.id, 'declined').catch(() => {});
      contestSocket.declineChallenge(
        invite.roomCode,
        userId,
        currentUser?.fullName || 'Scholar'
      );
      setIncomingFirestoreInvites((prev) => prev.filter((i) => i.id !== invite.id));
    },
    [sfx, userId, currentUser?.fullName]
  );

  const handleToggleOpenToContest = async () => {
    if (!isOnline) {
      setContestLoadNotice('Availability status can only be changed when online.');
      return;
    }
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
      if (!isOnline) {
        setContestLoadNotice(
          'Playing with a friend is unavailable offline. Connect to the internet to join or create invites.'
        );
        return;
      }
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
    [isOnline, requireAuth, userId]
  );

  // Consume deep-linked ?contest=<CODE> once verified user reaches Game Arena online
  useEffect(() => {
    if (!pendingContestCode || !isSignedInAccount || !isOnline) return;
    const code = pendingContestCode;
    clearPendingContestCode();
    handleOpenContestByCode(code);
  }, [pendingContestCode, isSignedInAccount, isOnline, clearPendingContestCode, handleOpenContestByCode]);

  const persistProgress = useCallback(
    (next: UserGameProgress, delta?: GameOutcomeDelta) => {
      const updated = { ...next, lastPlayedAt: new Date().toISOString() };
      setProgress(updated);
      saveUserGameProgress(
        userId,
        updated,
        {
          fullName: currentUser?.fullName,
          role: currentUser?.role,
        },
        delta
      )
        .then((res) => {
          setPendingSyncCount(res.pendingCount);
        })
        .catch(() => {});
    },
    [userId, currentUser?.fullName, currentUser?.role]
  );

  // Record a completed/attempted challenge and push stats to profile + leaderboard (or queue offline)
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
      const isNewlySolved = isCorrect && !isAlreadySolved;

      const activityEntry: GameAttemptRecord = {
        id: `${challengeId}_${Date.now()}`,
        mode,
        category,
        points: earned,
        correct: isCorrect,
        timestamp: new Date().toISOString(),
      };

      const delta: GameOutcomeDelta = {
        mode,
        pointsEarned: earned,
        isCorrect,
        isNewlySolved,
        solvedQuestionId: isNewlySolved && !markDeckCompleted ? challengeId : undefined,
        memoryDeckId: isNewlySolved && markDeckCompleted ? markDeckCompleted : undefined,
        activityEntry,
      };

      persistProgress(
        {
          ...progress,
          activeMode: mode,
          solvedQuestionIds:
            isNewlySolved && !markDeckCompleted
              ? [...progress.solvedQuestionIds, challengeId]
              : progress.solvedQuestionIds,
          memoryCompletedDecks:
            isNewlySolved && markDeckCompleted
              ? [...(progress.memoryCompletedDecks || []), markDeckCompleted]
              : progress.memoryCompletedDecks || [],
          totalScore: progress.totalScore + earned,
          streak: nextStreak,
          bestStreak: Math.max(progress.bestStreak, nextStreak),
          marblesCount: progress.marblesCount + (isNewlySolved ? 1 : 0),
          modeScores: {
            ...prevModeScores,
            [mode]: (prevModeScores[mode] || 0) + earned,
          },
          modeSolved: {
            ...prevModeSolved,
            [mode]: isNewlySolved ? (prevModeSolved[mode] || 0) + 1 : prevModeSolved[mode] || 0,
          },
          gamesPlayed: (progress.gamesPlayed || 0) + (isCorrect ? 1 : 0),
          correctAnswers: (progress.correctAnswers || 0) + (isCorrect ? 1 : 0),
          attemptsCount: (progress.attemptsCount || 0) + 1,
          recentActivity: [activityEntry, ...(progress.recentActivity || [])].slice(0, 15),
        },
        delta
      );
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

  // =========================================================================
  // SOLO CLINICAL TRIAGE HANDLERS (5-Step Card Workflow — Strictly Solo)
  // =========================================================================
  const handleClinicalCardCompleted = (result: ClinicalTriageResult) => {
    if (!currentClinicalItem) return;
    handleTimedSoloOutcomeTrack(result.earned, true);
    recordOutcome(
      'clinical_case',
      currentClinicalItem.id,
      currentClinicalItem.category,
      currentClinicalItem.points,
      true,
      undefined,
      result.earned
    );
  };

  const handleClinicalCardFailed = () => {
    if (!currentClinicalItem) return;
    // Reset active streak when a step fails so the player must clear all 5 cards cleanly
    if (progress.streak > 0) {
      persistProgress({ ...progress, streak: 0 });
    }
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
  const [memoryShuffleNonce, setMemoryShuffleNonce] = useState(0);
  const activeDeck = memoryLevelDecks[selectedDeckIdx] || memoryLevelDecks[0];

  const memoryCards = useMemo<MemoryCardNode[]>(() => {
    if (!activeDeck) return [];
    const raw: MemoryCardNode[] = [];
    activeDeck.pairs.forEach((pair, idx) => {
      const colorIdx = idx % TILE_COLORS.length;
      raw.push({ uid: `${activeDeck.id}_${pair.id}_L`, pairId: pair.id, side: 'left', text: pair.left, colorIdx });
      raw.push({ uid: `${activeDeck.id}_${pair.id}_R`, pairId: pair.id, side: 'right', text: pair.right, colorIdx });
    });
    return seededShuffle(raw, `${activeDeck.id}_cards_${userId}_${sessionSeed}_${memoryShuffleNonce}`);
  }, [activeDeck, userId, sessionSeed, memoryShuffleNonce]);

  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [memoryMoves, setMemoryMoves] = useState(0);
  const [memoryLocked, setMemoryLocked] = useState(false);

  // Real-time Computer Opponent state for Memory Match
  const [cpuClaimedMap, setCpuClaimedMap] = useState<Record<string, 'player' | 'cpu'>>({});
  const [cpuFlippedUids, setCpuFlippedUids] = useState<string[]>([]);
  const [cpuPlayerScore, setCpuPlayerScore] = useState(0);
  const [cpuBotScore, setCpuBotScore] = useState(0);
  const [cpuStatusMsg, setCpuStatusMsg] = useState<string | null>(null);
  const cpuSeenCardsRef = useRef<Map<string, MemoryCardNode>>(new Map());
  const cpuOutcomeRecordedRef = useRef(false);

  const resetMemoryBoard = useCallback(() => {
    setFlippedUids([]);
    setMatchedPairIds([]);
    setMemoryMoves(0);
    setMemoryLocked(false);
    setCpuClaimedMap({});
    setCpuFlippedUids([]);
    setCpuPlayerScore(0);
    setCpuBotScore(0);
    setCpuStatusMsg(null);
    cpuSeenCardsRef.current.clear();
    cpuOutcomeRecordedRef.current = false;
    setMemoryShuffleNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    setSelectedDeckIdx(0);
  }, [currentLevel]);

  useEffect(() => {
    resetMemoryBoard();
  }, [activeDeck?.id, gamePlayTab, resetMemoryBoard]);

  // Computer real-time Memory Match loop (runs concurrently as user plays)
  useEffect(() => {
    if (
      selectedGame !== 'memory_match' ||
      gamePlayTab !== 'vs_computer' ||
      !activeDeck ||
      matchedPairIds.length >= activeDeck.pairs.length
    ) {
      return;
    }

    let revealTimeout: ReturnType<typeof setTimeout> | null = null;

    const botTick = setInterval(() => {
      const unclaimed = memoryCards.filter(
        (c) =>
          !matchedPairIds.includes(c.pairId) &&
          !flippedUids.includes(c.uid) &&
          !cpuFlippedUids.includes(c.uid)
      );
      if (unclaimed.length < 2) return;

      let pickA: MemoryCardNode | undefined;
      let pickB: MemoryCardNode | undefined;

      // With ~65% memory recall, Computer checks previously seen cards for a matching pair
      if (Math.random() < 0.65) {
        const seenByPair = new Map<string, MemoryCardNode[]>();
        unclaimed.forEach((c) => {
          if (cpuSeenCardsRef.current.has(c.uid)) {
            const list = seenByPair.get(c.pairId) || [];
            list.push(c);
            seenByPair.set(c.pairId, list);
          }
        });
        for (const list of seenByPair.values()) {
          if (list.length >= 2) {
            pickA = list[0];
            pickB = list[1];
            break;
          }
        }
      }

      if (!pickA || !pickB) {
        const idxA = Math.floor(Math.random() * unclaimed.length);
        pickA = unclaimed[idxA];
        // Check if Computer remembers the mate of pickA
        const mate = unclaimed.find(
          (c) =>
            c.uid !== pickA!.uid &&
            c.pairId === pickA!.pairId &&
            cpuSeenCardsRef.current.has(c.uid) &&
            Math.random() < 0.6
        );
        if (mate) {
          pickB = mate;
        } else {
          const rest = unclaimed.filter((c) => c.uid !== pickA!.uid);
          pickB = rest[Math.floor(Math.random() * rest.length)];
        }
      }

      if (!pickA || !pickB) return;

      cpuSeenCardsRef.current.set(pickA.uid, pickA);
      cpuSeenCardsRef.current.set(pickB.uid, pickB);
      setCpuFlippedUids([pickA.uid, pickB.uid]);

      revealTimeout = setTimeout(() => {
        setCpuFlippedUids([]);
        if (pickA!.pairId === pickB!.pairId) {
          setMatchedPairIds((prev) => {
            if (prev.includes(pickA!.pairId)) return prev;
            const next = [...prev, pickA!.pairId];
            const ptsPerPair = Math.round(activeDeck.points / Math.max(1, activeDeck.pairs.length));
            setCpuClaimedMap((m) => ({ ...m, [pickA!.pairId]: 'cpu' }));
            setCpuBotScore((s) => s + ptsPerPair);
            setCpuStatusMsg(`Computer matched a pair (+${ptsPerPair})`);
            return next;
          });
        }
      }, 720);
    }, 2400);

    return () => {
      clearInterval(botTick);
      if (revealTimeout) clearTimeout(revealTimeout);
    };
  }, [
    selectedGame,
    gamePlayTab,
    activeDeck,
    memoryCards,
    matchedPairIds,
    flippedUids,
    cpuFlippedUids,
  ]);

  // Detect Vs Computer Memory Match completion to announce Win/Loss/Draw & persist points
  useEffect(() => {
    if (
      selectedGame !== 'memory_match' ||
      gamePlayTab !== 'vs_computer' ||
      !activeDeck ||
      matchedPairIds.length < activeDeck.pairs.length ||
      cpuOutcomeRecordedRef.current
    ) {
      return;
    }
    cpuOutcomeRecordedRef.current = true;
    const won = cpuPlayerScore > cpuBotScore;
    const draw = cpuPlayerScore === cpuBotScore;
    if (won) {
      sfx.victory();
      speakGameCue('win', voiceEnabled);
    } else if (draw) {
      sfx.tap();
      speakGameCue('draw', voiceEnabled);
    } else {
      sfx.error();
      speakGameCue('lose', voiceEnabled);
    }
    if (cpuPlayerScore > 0) {
      recordOutcome(
        'memory_match',
        `${activeDeck.id}_cpu_${Date.now()}`,
        activeDeck.category,
        cpuPlayerScore,
        won || draw,
        won ? activeDeck.id : undefined,
        cpuPlayerScore
      );
    }
  }, [
    selectedGame,
    gamePlayTab,
    activeDeck,
    matchedPairIds.length,
    cpuPlayerScore,
    cpuBotScore,
    voiceEnabled,
  ]);

  const handleCardFlip = (card: MemoryCardNode) => {
    if (memoryLocked) return;
    if (matchedPairIds.includes(card.pairId)) return;
    if (flippedUids.includes(card.uid)) return;
    if (gamePlayTab === 'vs_computer' && cpuFlippedUids.includes(card.uid)) return;

    sfx.flip();
    cpuSeenCardsRef.current.set(card.uid, card);
    const nextFlipped = [...flippedUids, card.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length === 2) {
      setMemoryMoves((m) => m + 1);
      setMemoryLocked(true);

      const firstCard = memoryCards.find((c) => c.uid === nextFlipped[0]);
      const secondCard = card;

      if (firstCard && firstCard.pairId === secondCard.pairId && firstCard.uid !== secondCard.uid) {
        setTimeout(() => {
          setFlippedUids([]);
          setMemoryLocked(false);

          setMatchedPairIds((prev) => {
            if (prev.includes(secondCard.pairId)) return prev;
            const nextMatched = [...prev, secondCard.pairId];
            sfx.success();

            if (gamePlayTab === 'vs_computer' && activeDeck) {
              const ptsPerPair = Math.round(activeDeck.points / Math.max(1, activeDeck.pairs.length));
              setCpuClaimedMap((m) => ({ ...m, [secondCard.pairId]: 'player' }));
              setCpuPlayerScore((s) => s + ptsPerPair);
              setCpuStatusMsg(`You matched! +${ptsPerPair} pts`);
              speakGameCue(pickPositiveCheerCue(ptsPerPair), voiceEnabled);
              return nextMatched;
            }

            if (activeDeck && nextMatched.length === activeDeck.pairs.length) {
              sfx.victory();
              speakGameCue('perfect', voiceEnabled);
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
            return nextMatched;
          });
        }, 280);
      } else {
        setTimeout(() => {
          sfx.error();
          setFlippedUids([]);
          setMemoryLocked(false);
        }, 720);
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
        key={activeArena.contest?.roomCode || `${activeArena.mode}_${activeArena.kind}`}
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
        onSwitchContest={(nextContest, joinAs) => {
          setActiveArena({
            kind: joinAs,
            mode: nextContest.mode,
            level: nextContest.level,
            contest: nextContest,
          });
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

        {/* Contextual Offline & Deferred Cloud Sync Notice */}
        {(!isOnline || (isSignedInAccount && pendingSyncCount > 0) || syncNotice) && (
          <div
            className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
              !isOnline
                ? 'bg-amber-500/12 border-amber-500/35 text-amber-900 dark:text-amber-200'
                : syncNotice
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                : 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {!isOnline ? (
                <WifiOff className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              ) : syncNotice ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <RefreshCw
                  className={`w-4 h-4 text-blue-500 shrink-0 mt-0.5 ${isSyncingOffline ? 'animate-spin' : ''}`}
                />
              )}
              <div className="min-w-0 space-y-0.5">
                <p className="font-black">
                  {!isOnline
                    ? 'Offline Mode · Solo Games Ready'
                    : syncNotice
                    ? syncNotice
                    : `${pendingSyncCount} offline ${pendingSyncCount === 1 ? 'play' : 'plays'} waiting to sync`}
                </p>
                {!isOnline && (
                  <p className="font-medium opacity-90">
                    All 4 solo games work offline. Your progress is cached locally
                    {isSignedInAccount && pendingSyncCount > 0
                      ? ` (${pendingSyncCount} queued to sync)`
                      : ''}{' '}
                    and pushes automatically once connected. Playing with friends is disabled offline.
                  </p>
                )}
              </div>
            </div>

            {isOnline && isSignedInAccount && pendingSyncCount > 0 && (
              <button
                type="button"
                disabled={isSyncingOffline}
                onClick={() => flushOfflineSync(true)}
                className="px-3.5 py-2 rounded-xl bg-[#002147] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 min-h-[38px]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingOffline ? 'animate-spin' : ''}`} />
                <span>{isSyncingOffline ? 'Syncing...' : 'Sync Now'}</span>
              </button>
            )}
          </div>
        )}

        {/* Incoming Real-Time Game Invite Banner */}
        {isOnline && incomingChallenge && (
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

        {/* Real-Time Firestore Direct Invite / Rematch Banner */}
        {isOnline && incomingFirestoreInvites.length > 0 && (
          <div className="space-y-2">
            {incomingFirestoreInvites.slice(0, 2).map((inv) => (
              <div
                key={inv.id}
                className="p-3.5 rounded-3xl bg-[#002147] text-white border border-emerald-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-lg"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                    <Swords className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold text-emerald-300">
                      {inv.isRematch ? 'Continue Playing · Direct Match' : 'Direct Game Invite'}
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-white truncate">
                      {inv.fromName} invited you to {formatGameModeLabel(inv.mode)} ({inv.level})
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDeclineDirectInvite(inv)}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 cursor-pointer min-h-[38px]"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAcceptDirectInvite(inv)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black cursor-pointer min-h-[38px]"
                  >
                    Join Now
                  </button>
                </div>
              </div>
            ))}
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
                      setShowTimerPopover(false);
                      setSoloTimeUp(false);
                      setChallengeDurationSec(game.id === 'word_scramble' ? 240 : 120);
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

            {/* CONTINUE PLAYING WITH PAST OPPONENTS — NO NEW CODE NEEDED */}
            {isOnline && isSignedInAccount && recentOpponents.length > 0 && (
              <div className="p-4 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Swords className="w-4 h-4 text-[#f59e0b]" />
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Continue Playing (No Code Needed)
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Past partners
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {recentOpponents.slice(0, 4).map((opp) => {
                    const isOnlineNow = presence.onlineUserIds.includes(opp.opponentId);
                    const isLaunching = continuingOpponentId === opp.opponentId;
                    return (
                      <div
                        key={opp.opponentId}
                        className="p-3 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {opp.opponentName}
                            </p>
                            {isOnlineNow && (
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Online now" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {formatGameModeLabel(opp.lastMode)} · {opp.matchesPlayed}{' '}
                            {opp.matchesPlayed === 1 ? 'match' : 'matches'} ({opp.wins}W)
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isLaunching}
                          onClick={() => handleQuickContinueWithOpponent(opp)}
                          className="px-3 py-2 rounded-xl bg-[#002147] hover:bg-[#0A3266] text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 min-h-[38px]"
                        >
                          <Play className="w-3 h-3 fill-current text-[#f59e0b]" />
                          <span>{isLaunching ? 'Starting...' : 'Continue'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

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
                      {!isOnline
                        ? `Cached scoreboard shown offline · Connect to invite friends`
                        : scoreboardTab === 'contested'
                        ? `Head-to-head winners · ${contestedLeaderboard.length} competitors`
                        : `All registered players · ${leaderboard.length} ranked`}
                    </p>
                  </div>
                </div>

                {isSignedInAccount && (
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={handleToggleOpenToContest}
                    aria-pressed={openToContest}
                    title={!isOnline ? 'Reconnect to the internet to update availability' : undefined}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all min-h-[38px] ${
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
                              disabled={!isOnline}
                              title={!isOnline ? 'Playing with friends requires an internet connection' : undefined}
                              onClick={() => {
                                if (!isOnline) {
                                  setContestLoadNotice(
                                    'Playing with friends is unavailable offline. Reconnect to send invites.'
                                  );
                                  return;
                                }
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
                                setInviteModalInitialMode(
                                  progress.activeMode && progress.activeMode !== 'clinical_case'
                                    ? progress.activeMode
                                    : 'word_scramble'
                                );
                                setIsInviteModalOpen(true);
                              }}
                              className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 min-h-[40px] transition-colors ${
                                isOpen
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                  : 'bg-[#002147] hover:bg-[#0A3266] text-white'
                              }`}
                            >
                              {isOnline ? <Swords className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                              <span>{isOnline ? 'Invite' : 'Offline'}</span>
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
          initialTurnDurationSec={scrabbleTurnDurationSec}
          initialQuestionCount={challengeQuestionCount}
          lockMode={inviteModalLockMode}
          targetPlayer={inviteTargetPlayer}
          recentOpponents={recentOpponents}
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
    (selectedGame === 'true_false' && tfComplete);

  const deckSolved =
    selectedGame === 'memory_match' &&
    activeDeck &&
    matchedPairIds.length === activeDeck.pairs.length;

  const isSoloOnlyGame = selectedGame === 'clinical_case';

  return (
    <div className="w-full space-y-2.5 select-none text-left">
      {/* ================================================================= */}
      {/* COMPACT UNIFIED TOP BAR (Back, Title, Tier, Timer Popover, Audio) */}
      {/* ================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              rotateSeed();
              setSoloDurationSec(null);
              setSoloTimeUp(false);
              setShowTimerPopover(false);
              setSelectedGame(null);
            }}
            className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:border-[#f59e0b] cursor-pointer transition-colors shrink-0"
            aria-label="Back to Games"
          >
            <ArrowLeft className="w-4 h-4 text-[#f59e0b]" />
            <span className="hidden xs:inline sm:inline">Games</span>
          </button>

          <div className="min-w-0 flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: activeMeta.accentHex }}
              aria-hidden="true"
            />
            <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
              {activeMeta.title}
            </h1>
            {isSoloOnlyGame && (
              <span className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-md bg-[#002147]/10 dark:bg-sky-400/15 text-[#002147] dark:text-sky-300 shrink-0">
                Solo
              </span>
            )}
          </div>
        </div>

        {/* Inline Compact Controls: Tier pills (when relevant) + Timer toggle + Streak + Sound */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {selectedGame !== 'word_scramble' && (
            <div className="p-0.5 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 inline-flex items-center gap-0.5">
              {LEVELS.map((lvl) => {
                const isActive = currentLevel === lvl.id;
                const shortLabel = lvl.id === 'difficult' ? 'Hard' : lvl.id === 'medium' ? 'Med' : 'Easy';
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      persistProgress({ ...progress, currentLevel: lvl.id });
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer min-h-[32px] ${
                      isActive
                        ? lvl.id === 'easy'
                          ? 'bg-emerald-500 text-white'
                          : lvl.id === 'medium'
                          ? 'bg-amber-500 text-[#002147]'
                          : 'bg-rose-500 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact Timer / Turn-Time Popover Trigger */}
          {(gamePlayTab === 'solo' || (selectedGame === 'word_scramble' && gamePlayTab === 'vs_computer')) && (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setShowTimerPopover((o) => !o);
              }}
              className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-black inline-flex items-center gap-1 tabular-nums cursor-pointer transition-colors ${
                gamePlayTab === 'solo' && soloDurationSec !== null
                  ? soloRemainingSec <= 15
                    ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-300'
                    : 'bg-[#002147] border-[#002147] text-white'
                  : showTimerPopover
                  ? 'bg-[#002147] border-[#002147] text-white'
                  : 'bg-white dark:bg-[#121824] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#f59e0b]'
              }`}
              title="Game timer settings"
            >
              <Clock className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>
                {gamePlayTab === 'vs_computer' && selectedGame === 'word_scramble'
                  ? `${scrabbleTurnDurationSec}s`
                  : soloDurationSec !== null
                  ? formatTimerClock(soloRemainingSec)
                  : 'Timer'}
              </span>
            </button>
          )}

          <div className="px-2 py-1.5 rounded-xl bg-amber-500/12 border border-amber-500/30 flex items-center gap-1 min-h-[38px]">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span className="text-[11px] font-black tabular-nums text-amber-600 dark:text-amber-300">
              {progress.streak}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="min-w-[38px] min-h-[38px] rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label={muted ? 'Unmute game sounds' : 'Mute game sounds'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
          </button>
        </div>
      </div>

      {/* COLLAPSIBLE INLINE TIMER / TURN-TIME POPOVER (Hidden by default — 0 wasted space!) */}
      {showTimerPopover && (
        <div className="p-3 rounded-2xl bg-white dark:bg-[#121824] border border-[#f59e0b]/45 shadow-md space-y-2">
          {selectedGame === 'word_scramble' && gamePlayTab === 'vs_computer' ? (
            <>
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                <span>Max Turn Time (-1 pt if elapsed)</span>
                <span className="text-[#002147] dark:text-[#f59e0b]">{scrabbleTurnDurationSec}s</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {SCRABBLE_TURN_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      setScrabbleTurnDurationSec(sec);
                      setShowTimerPopover(false);
                    }}
                    className={`py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer min-h-[34px] ${
                      scrabbleTurnDurationSec === sec
                        ? 'bg-[#002147] text-white border-[#002147]'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                <span>
                  Solo Timer:{' '}
                  <strong className="text-[#002147] dark:text-[#f59e0b]">
                    {soloDurationSec === null ? 'No Limit' : formatTimerShort(soloDurationSec)}
                  </strong>
                </span>
                {soloDurationSec !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      setSoloRunNonce((n) => n + 1);
                      setShowTimerPopover(false);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    Restart
                  </button>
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
                        setShowTimerPopover(false);
                      }}
                      className={`py-1.5 px-1 rounded-xl border text-[11px] font-extrabold text-center transition-colors cursor-pointer min-h-[34px] ${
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
            </>
          )}
        </div>
      )}

      {/* COMPACT MODE SWITCHER — Hidden completely for Solo-Only Clinical Triage! */}
      {!isSoloOnlyGame && (
        <div
          className={`p-1 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 grid gap-1 ${
            selectedGame === 'word_scramble' || selectedGame === 'memory_match'
              ? 'grid-cols-3'
              : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              setShowTimerPopover(false);
              setGamePlayTab('solo');
            }}
            className={`py-1.5 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer min-h-[36px] ${
              gamePlayTab === 'solo'
                ? 'bg-[#002147] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Play className="w-3 h-3 fill-current shrink-0" />
            <span>Solo</span>
          </button>

          {(selectedGame === 'word_scramble' || selectedGame === 'memory_match') && (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setShowTimerPopover(false);
                setGamePlayTab('vs_computer');
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer min-h-[36px] ${
                gamePlayTab === 'vs_computer'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" />
              <span>Vs Computer</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sfx.tap();
              setShowTimerPopover(false);
              setGamePlayTab('compete');
            }}
            className={`py-1.5 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer min-h-[36px] ${
              gamePlayTab === 'compete'
                ? 'bg-[#f59e0b] text-[#002147] shadow-xs'
                : !isOnline
                ? 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {isOnline ? <Swords className="w-3.5 h-3.5 shrink-0" /> : <WifiOff className="w-3.5 h-3.5 shrink-0" />}
            <span>{isOnline ? 'With Friend' : 'Offline'}</span>
          </button>
        </div>
      )}

      {/* SLIM INCOMING DIRECT INVITE ALERT INSIDE ACTIVE GAME */}
      {isOnline && incomingFirestoreInvites.length > 0 && (
        <div className="px-3 py-2 rounded-2xl bg-[#002147] text-white border border-emerald-400/50 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold truncate">
            {incomingFirestoreInvites[0].fromName} invited you to{' '}
            {formatGameModeLabel(incomingFirestoreInvites[0].mode)}!
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleDeclineDirectInvite(incomingFirestoreInvites[0])}
              className="px-2 py-1 rounded-lg bg-white/10 text-[11px] font-bold cursor-pointer"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={() => handleAcceptDirectInvite(incomingFirestoreInvites[0])}
              className="px-3 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-black cursor-pointer"
            >
              Join
            </button>
          </div>
        </div>
      )}

      {/* SLIM OFFLINE / SYNC CHIP (Only appears when offline or syncing) */}
      {gamePlayTab === 'solo' && (!isOnline || (isSignedInAccount && pendingSyncCount > 0) || syncNotice) && (
        <div
          className={`px-3 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-[11px] ${
            !isOnline
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
              : syncNotice
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {!isOnline ? (
              <WifiOff className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            ) : syncNotice ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            ) : (
              <RefreshCw
                className={`w-3.5 h-3.5 text-blue-500 shrink-0 ${isSyncingOffline ? 'animate-spin' : ''}`}
              />
            )}
            <span className="font-bold truncate">
              {!isOnline
                ? `Offline · Saved locally${
                    isSignedInAccount && pendingSyncCount > 0 ? ` (${pendingSyncCount} queued)` : ''
                  }`
                : syncNotice
                ? syncNotice
                : `${pendingSyncCount} offline ${pendingSyncCount === 1 ? 'play' : 'plays'} ready to sync`}
            </span>
          </div>
          {isOnline && isSignedInAccount && pendingSyncCount > 0 && (
            <button
              type="button"
              disabled={isSyncingOffline}
              onClick={() => flushOfflineSync(true)}
              className="px-2 py-0.5 rounded-lg bg-[#002147] text-white text-[10px] font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isSyncingOffline ? 'Syncing...' : 'Sync'}
            </button>
          )}
        </div>
      )}

      {/* PLAY WITH A FRIEND VIEW INSIDE SELECTED GAME (Never shown for Solo-Only Clinical Triage) */}
      {!isSoloOnlyGame && gamePlayTab === 'compete' && (
        <div className="space-y-4">
          {!isOnline ? (
            <div className="p-6 rounded-3xl bg-white dark:bg-[#121824] border border-amber-500/35 text-center space-y-4 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
                <WifiOff className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  Playing with a Friend Requires Internet
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  You are currently offline. Play Solo offline and your scores will sync automatically once connected.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  setGamePlayTab('solo');
                }}
                className="px-5 py-3 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer min-h-[44px]"
              >
                <Play className="w-4 h-4 fill-current text-[#f59e0b]" />
                <span>Switch to Play Solo Offline</span>
              </button>
            </div>
          ) : (
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              {/* Quick 1-Tap Continue with Past Opponents */}
              {isSignedInAccount && recentOpponents.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/8 border border-emerald-500/30 space-y-2">
                  <p className="text-xs font-black text-emerald-700 dark:text-emerald-300">
                    Continue With Past Partner (No Code Needed)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {recentOpponents.slice(0, 4).map((opp) => (
                      <button
                        key={opp.opponentId}
                        type="button"
                        disabled={continuingOpponentId === opp.opponentId}
                        onClick={() =>
                          handleQuickContinueWithOpponent(opp, selectedGame || 'word_scramble')
                        }
                        className="px-3 py-2 rounded-xl bg-[#002147] hover:bg-[#0A3266] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[38px]"
                      >
                        <Play className="w-3 h-3 fill-current text-[#f59e0b]" />
                        <span>
                          {continuingOpponentId === opp.opponentId
                            ? 'Starting...'
                            : opp.opponentName}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {activeMeta.title} · Play with a Friend
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pick your time limit, invite 1 friend (expires in 15 mins), and play together in real time.
                </p>
              </div>

              {contestLoadNotice && (
                <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs font-bold text-amber-800 dark:text-amber-200">
                  {contestLoadNotice}
                </div>
              )}

              {/* Number of Questions Selector (max 40) */}
              {selectedGame !== 'memory_match' && selectedGame !== 'word_scramble' && (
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

              {selectedGame === 'word_scramble' && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#f59e0b]" />
                      <span>Turn Time (-1 pt if missed)</span>
                    </span>
                    <span className="text-xs font-black tabular-nums text-[#002147] dark:text-[#f59e0b]">
                      {scrabbleTurnDurationSec}s
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {SCRABBLE_TURN_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => {
                          sfx.tap();
                          setScrabbleTurnDurationSec(sec);
                        }}
                        className={`py-2 rounded-xl border text-xs font-extrabold text-center transition-colors cursor-pointer min-h-[38px] ${
                          scrabbleTurnDurationSec === sec
                            ? 'bg-[#002147] text-white border-[#002147]'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              )}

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
          )}
        </div>
      )}

      {/* Solo Timer Controls are cleanly tucked into the compact top-bar popover */}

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

      {/* MODE 4: CLINICAL TRIAGE (Strictly Solo 5-Step Card Workflow) */}
      {!soloTimeUp &&
        selectedGame === 'clinical_case' &&
        !isTierCompleted &&
        currentClinicalItem && (
          <ClinicalTriageBoard
            caseItem={currentClinicalItem}
            seed={`${userId}_${sessionSeed}`}
            sfx={sfx}
            caseNumberLabel={`${rawClinicalIdx + 1} / ${clinicalLevelItems.length}`}
            comboStreak={progress.streak}
            canPrevCase={rawClinicalIdx > 0}
            onPrevCase={() => handleJumpPuzzle(-1)}
            onNextCase={() => handleJumpPuzzle(1)}
            onCaseCompleted={handleClinicalCardCompleted}
            onCaseFailed={handleClinicalCardFailed}
            onAdvanceAfterResult={handleNextClinical}
            advanceLabel="Next Patient Case"
          />
        )}

      {/* MODE 2: WORD SCRAMBLE (Solo OR Vs Computer) */}
      {(gamePlayTab === 'solo' || gamePlayTab === 'vs_computer') &&
        !soloTimeUp &&
        selectedGame === 'word_scramble' && (
          <div className="space-y-2.5">
            <ScrabbleBoardGame
              mode={gamePlayTab === 'vs_computer' ? 'vs_computer' : 'solo'}
              seed={`${userId}_${sessionSeed}_${currentLevel}_${soloRunNonce}_${gamePlayTab}`}
              currentUserId={userId}
              currentUserName={currentUser?.fullName || 'Scholar'}
              opponentName="Computer"
              turnDurationSec={scrabbleTurnDurationSec}
              voiceEnabled={voiceEnabled}
              onToggleVoice={toggleVoice}
              disabled={soloTimeUp}
              onSoloMoveScored={({ totalPoints, wordsFormed }) => {
                sfx.success();
                handleTimedSoloOutcomeTrack(totalPoints, true);
                recordOutcome(
                  'word_scramble',
                  `scrabble_${wordsFormed.map((w) => w.word).join('_')}_${Date.now()}`,
                  wordsFormed[0]?.category || 'Radiography Scrabble',
                  totalPoints,
                  true,
                  undefined,
                  totalPoints
                );
              }}
              onBotMatchFinished={({ myScore, won, wordsCount }) => {
                if (won) sfx.victory();
                else sfx.tap();
                if (myScore > 0 && wordsCount === 0) {
                  recordOutcome(
                    'word_scramble',
                    `scrabble_bot_${Date.now()}`,
                    'Scrabble vs Computer',
                    myScore,
                    won,
                    undefined,
                    myScore
                  );
                }
              }}
            />
          </div>
        )}

      {/* MODE 3: MEMORY MATCH BOARD (Solo OR Real-Time Vs Computer) */}
      {(gamePlayTab === 'solo' || gamePlayTab === 'vs_computer') &&
        !soloTimeUp &&
        selectedGame === 'memory_match' &&
        activeDeck && (
        <div className="space-y-4">
          {gamePlayTab === 'vs_computer' && (
            <div className="p-3.5 rounded-3xl bg-gradient-to-r from-[#002147] to-[#0A3266] text-white grid grid-cols-2 gap-3 shadow-sm">
              <div className="p-2.5 rounded-2xl bg-white/10 border border-white/15">
                <p className="text-[11px] font-bold text-slate-200 truncate">
                  {currentUser?.fullName || 'You'}
                </p>
                <p className="text-xl font-black tabular-nums text-[#f59e0b] mt-0.5">
                  {cpuPlayerScore} pts
                </p>
              </div>
              <div className="p-2.5 rounded-2xl bg-white/10 border border-white/15">
                <p className="text-[11px] font-bold text-slate-200 flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>Computer</span>
                </p>
                <p className="text-xl font-black tabular-nums text-white mt-0.5">
                  {cpuBotScore} pts
                </p>
              </div>
            </div>
          )}

          {gamePlayTab === 'vs_computer' && cpuStatusMsg && (
            <div className="px-3.5 py-2 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
              <span>{cpuStatusMsg}</span>
              <span className="text-[11px] opacity-80">
                {matchedPairIds.length}/{activeDeck.pairs.length} pairs
              </span>
            </div>
          )}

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
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleVoice}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer min-h-[40px] ${
                    voiceEnabled
                      ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{voiceEnabled ? 'Voice On' : 'Muted'}</span>
                </button>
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

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 auto-rows-fr">
            {memoryCards.map((card, cIdx) => {
              const isFlipped = flippedUids.includes(card.uid);
              const isCpuFlipped =
                gamePlayTab === 'vs_computer' && cpuFlippedUids.includes(card.uid);
              const isMatched = matchedPairIds.includes(card.pairId);
              const claimSide = cpuClaimedMap[card.pairId];
              const isRevealed = isFlipped || isCpuFlipped || isMatched;
              const backTheme = TILE_COLORS[cIdx % TILE_COLORS.length];
              const len = card.text.length;
              const labelSizeClass =
                len > 26
                  ? 'text-[10px] sm:text-[11px]'
                  : len > 16
                  ? 'text-[11px] sm:text-xs'
                  : 'text-xs sm:text-sm';

              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleCardFlip(card)}
                  disabled={isMatched}
                  className={`min-h-[96px] sm:min-h-[108px] h-full p-2.5 rounded-2xl border-2 border-b-4 flex flex-col items-center justify-center gap-1 text-center transition-all duration-200 cursor-pointer ${
                    isMatched
                      ? claimSide === 'cpu'
                        ? 'bg-sky-500/15 border-sky-500 text-sky-700 dark:text-sky-300 scale-[0.98]'
                        : 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 scale-[0.98]'
                      : isCpuFlipped
                      ? 'bg-rose-500/15 border-rose-500 text-slate-900 dark:text-white shadow-md'
                      : isRevealed
                      ? card.side === 'left'
                        ? 'bg-blue-500/15 border-blue-500 text-slate-900 dark:text-white shadow-md'
                        : 'bg-amber-500/15 border-amber-500 text-slate-900 dark:text-white shadow-md'
                      : `${backTheme.solid} active:translate-y-0.5`
                  }`}
                >
                  {isRevealed ? (
                    <>
                      <span className={`${labelSizeClass} font-extrabold leading-snug break-words w-full`}>
                        {card.text}
                      </span>
                      {isMatched && gamePlayTab === 'vs_computer' && (
                        <span className="text-[9px] font-black uppercase opacity-80">
                          {claimSide === 'cpu' ? 'Computer' : 'You'}
                        </span>
                      )}
                    </>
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
                    {gamePlayTab === 'vs_computer'
                      ? cpuPlayerScore > cpuBotScore
                        ? `You Win! (${cpuPlayerScore} – ${cpuBotScore} pts)`
                        : cpuPlayerScore === cpuBotScore
                        ? `It's a Draw! (${cpuPlayerScore} – ${cpuBotScore} pts)`
                        : `Computer Won (${cpuBotScore} – ${cpuPlayerScore} pts)`
                      : `Cleared in ${memoryMoves} moves (+${activeDeck.points} pts)`}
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
        initialTurnDurationSec={scrabbleTurnDurationSec}
        initialQuestionCount={challengeQuestionCount}
        lockMode={inviteModalLockMode}
        targetPlayer={inviteTargetPlayer}
        recentOpponents={recentOpponents}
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
