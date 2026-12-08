import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  GameLevel,
  GameMode,
  ContestQuestionPublic,
  ContestDeckPublic,
  selectContestPackIds,
  buildPublicContestQuestions,
  buildPublicContestMemoryDeck,
  gradeContestWordAnswer,
  gradeContestTrueFalseAnswer,
  validateContestMemoryPair,
} from '../../data/radiographicGameData';
import {
  buildContestInviteUrl,
  buildWhatsAppInviteHref,
  buildEmailInviteHref,
  formatGameModeLabel,
  submitHostAsyncScore,
  submitOpponentAsyncScore,
  finalizeLiveContestRecord,
  subscribeFirestoreContest,
} from '../../services/contestService';
import { recordContestOutcomeStats } from '../../services/firebaseDataService';
import { contestSocket, ContestWsEvent } from '../../services/contestSocketService';
import type {
  ContestRoomSnapshot,
  FirestoreContestRecord,
} from '../../types/contest';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Delete,
  Flame,
  HelpCircle,
  Lightbulb,
  Mail,
  MessageCircle,
  Radio,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  Swords,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';

interface ContestArenaProps {
  arenaKind: 'live' | 'async' | 'computer';
  contestRecord?: FirestoreContestRecord | null;
  initialMode: GameMode;
  initialLevel: GameLevel;
  currentUser: { userId: string; fullName: string; role: string; isGuest: boolean };
  sfx: {
    tap: () => void;
    remove: () => void;
    flip: () => void;
    success: () => void;
    error: () => void;
    victory: () => void;
  };
  onExit: () => void;
  onStatsUpdated?: () => void;
}

const TILE_COLORS = [
  {
    solid: 'bg-blue-500 hover:bg-blue-600 border-blue-700 text-white shadow-blue-500/25',
    slotEmpty: 'bg-blue-500/10 dark:bg-blue-500/15 border-blue-400/70 text-blue-500 dark:text-blue-300',
    slotFilled: 'bg-blue-500 border-blue-700 text-white shadow-md',
  },
  {
    solid: 'bg-amber-500 hover:bg-amber-600 border-amber-700 text-white shadow-amber-500/25',
    slotEmpty: 'bg-amber-500/10 dark:bg-amber-500/15 border-amber-400/70 text-amber-600 dark:text-amber-300',
    slotFilled: 'bg-amber-500 border-amber-700 text-white shadow-md',
  },
  {
    solid: 'bg-emerald-500 hover:bg-emerald-600 border-emerald-700 text-white shadow-emerald-500/25',
    slotEmpty: 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-400/70 text-emerald-600 dark:text-emerald-300',
    slotFilled: 'bg-emerald-500 border-emerald-700 text-white shadow-md',
  },
  {
    solid: 'bg-violet-500 hover:bg-violet-600 border-violet-700 text-white shadow-violet-500/25',
    slotEmpty: 'bg-violet-500/10 dark:bg-violet-500/15 border-violet-400/70 text-violet-600 dark:text-violet-300',
    slotFilled: 'bg-violet-500 border-violet-700 text-white shadow-md',
  },
  {
    solid: 'bg-rose-500 hover:bg-rose-600 border-rose-700 text-white shadow-rose-500/25',
    slotEmpty: 'bg-rose-500/10 dark:bg-rose-500/15 border-rose-400/70 text-rose-600 dark:text-rose-300',
    slotFilled: 'bg-rose-500 border-rose-700 text-white shadow-md',
  },
  {
    solid: 'bg-cyan-500 hover:bg-cyan-600 border-cyan-700 text-white shadow-cyan-500/25',
    slotEmpty: 'bg-cyan-500/10 dark:bg-cyan-500/15 border-cyan-400/70 text-cyan-600 dark:text-cyan-300',
    slotFilled: 'bg-cyan-500 border-cyan-700 text-white shadow-md',
  },
];

interface PlacedSlot {
  letter: string;
  bankIdx: number | null;
  colorIdx: number;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const ContestArena: React.FC<ContestArenaProps> = ({
  arenaKind,
  contestRecord = null,
  initialMode,
  initialLevel,
  currentUser,
  sfx,
  onExit,
  onStatsUpdated,
}) => {
  const effectiveMode = contestRecord?.mode || initialMode;
  const effectiveLevel = contestRecord?.level || initialLevel;
  const isHost = contestRecord ? contestRecord.hostId === currentUser.userId : true;

  // -------------------------------------------------------------------------
  // LIVE WEBSOCKET STATE
  // -------------------------------------------------------------------------
  const [liveRoom, setLiveRoom] = useState<ContestRoomSnapshot | null>(null);
  const [liveContestMeta, setLiveContestMeta] = useState<FirestoreContestRecord | null>(contestRecord);
  const [wsError, setWsError] = useState<string | null>(null);
  const [declinedBanner, setDeclinedBanner] = useState<string | null>(null);

  // -------------------------------------------------------------------------
  // LOCAL PACK FOR ASYNC & VS. COMPUTER
  // -------------------------------------------------------------------------
  const [compRunNonce, setCompRunNonce] = useState(1);
  const localPack = useMemo(() => {
    if (arenaKind === 'live') {
      return { questions: [] as ContestQuestionPublic[], deck: null as ContestDeckPublic | null };
    }
    if (arenaKind === 'async' && contestRecord) {
      const questions =
        contestRecord.mode === 'memory_match'
          ? []
          : buildPublicContestQuestions(contestRecord.mode, contestRecord.questionIds || [], contestRecord.seed);
      const deck =
        contestRecord.mode === 'memory_match'
          ? buildPublicContestMemoryDeck(contestRecord.deckId || contestRecord.questionIds?.[0] || '', contestRecord.seed)
          : null;
      return { questions, deck };
    }
    const seed = `bot_${effectiveMode}_${effectiveLevel}_${Date.now()}_${compRunNonce}`;
    const selected = selectContestPackIds(effectiveMode, effectiveLevel, seed);
    const questions =
      effectiveMode === 'memory_match'
        ? []
        : buildPublicContestQuestions(effectiveMode, selected.questionIds, seed);
    const deck =
      effectiveMode === 'memory_match'
        ? buildPublicContestMemoryDeck(selected.deckId || selected.questionIds[0], seed)
        : null;
    return { questions, deck };
  }, [arenaKind, contestRecord, effectiveMode, effectiveLevel, compRunNonce]);

  const durationSec = useMemo(() => {
    if (arenaKind === 'live' && liveRoom) return liveRoom.durationSec;
    return effectiveMode === 'memory_match'
      ? effectiveLevel === 'difficult'
        ? 135
        : 105
      : effectiveMode === 'true_false'
      ? 75
      : 105;
  }, [arenaKind, liveRoom, effectiveMode, effectiveLevel]);

  // -------------------------------------------------------------------------
  // SHARED ACTIVE GAMEPLAY STATE (Live uses server updates, Async/Bot use local)
  // -------------------------------------------------------------------------
  const [localScore, setLocalScore] = useState(0);
  const [localCorrect, setLocalCorrect] = useState(0);
  const [localRoundIdx, setLocalRoundIdx] = useState(0);
  const [localStreak, setLocalStreak] = useState(0);
  const [localFinished, setLocalFinished] = useState(false);
  const [localElapsedMs, setLocalElapsedMs] = useState(0);
  const [localRemainingSec, setLocalRemainingSec] = useState(durationSec);
  const localStartTsRef = useRef<number>(Date.now());

  // Computer Bot state
  const [botScore, setBotScore] = useState(0);
  const [botCorrect, setBotCorrect] = useState(0);
  const [botRoundIdx, setBotRoundIdx] = useState(0);
  const [botStreak, setBotStreak] = useState(0);
  const [botFinished, setBotFinished] = useState(false);
  const [botElapsedMs, setBotElapsedMs] = useState(0);

  // Word tile / Scramble UI state
  const [slots, setSlots] = useState<(PlacedSlot | null)[]>([]);
  const [showClue, setShowClue] = useState(false);
  const [wordStatus, setWordStatus] = useState<'playing' | 'wrong'>('playing');
  const [feedbackToast, setFeedbackToast] = useState<{
    correct: boolean;
    text: string;
    subtext?: string;
  } | null>(null);

  // Memory match UI state
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [memoryMoves, setMemoryMoves] = useState(0);
  const [memoryLocked, setMemoryLocked] = useState(false);

  // True/False pending animation
  const [tfPendingChoice, setTfPendingChoice] = useState<boolean | null>(null);

  // Copy feedback
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  // Track if final outcome stats already persisted for this round
  const statsRecordedRef = useRef(false);
  const [asyncWinnerId, setAsyncWinnerId] = useState<string | null>(contestRecord?.winnerId || null);
  const [asyncSubmitted, setAsyncSubmitted] = useState(false);

  // Subscribe to Firestore contest record in async or live mode (updates if async opponent finishes)
  useEffect(() => {
    if (!contestRecord?.roomCode || arenaKind === 'computer') return;
    const unsub = subscribeFirestoreContest(contestRecord.roomCode, (updated) => {
      if (updated) {
        setLiveContestMeta(updated);
        if (updated.winnerId) setAsyncWinnerId(updated.winnerId);
      }
    });
    return () => unsub();
  }, [contestRecord?.roomCode, arenaKind]);

  // Live WebSocket subscription
  useEffect(() => {
    if (arenaKind !== 'live') return;

    const handleEvent = (msg: ContestWsEvent) => {
      if (msg.event === 'contest:state') {
        setLiveRoom(msg.data);
        setWsError(null);
      } else if (msg.event === 'contest:finished') {
        setLiveRoom(msg.data);
        sfx.victory();
      } else if (msg.event === 'contest:error') {
        setWsError(msg.data.message);
      } else if (msg.event === 'challenge:declined') {
        setDeclinedBanner(`${msg.data.byName} declined the live challenge.`);
      } else if (msg.event === 'contest:answer_result') {
        const fb = msg.data;
        if (fb.correct) {
          sfx.success();
          setFeedbackToast({
            correct: true,
            text: `+${fb.pointsEarned} pts`,
            subtext: fb.targetWord || fb.explanation,
          });
        } else {
          sfx.error();
          setWordStatus('wrong');
          setFeedbackToast({
            correct: false,
            text: 'Not quite — try again',
          });
        }
        setTfPendingChoice(null);
      } else if (msg.event === 'contest:memory_result') {
        const mr = msg.data;
        setMemoryMoves(mr.movesCount);
        setMatchedPairIds(mr.matchedPairIds);
        setFlippedUids([]);
        setMemoryLocked(false);
        if (mr.matched) sfx.success();
        else sfx.error();
      }
    };

    const unsub = contestSocket.subscribe(handleEvent);
    const code = contestRecord?.roomCode || '';

    if (code) {
      contestSocket.createOrJoinRoom({
        action: isHost ? 'create' : 'join',
        roomCode: code,
        mode: effectiveMode,
        level: effectiveLevel,
        seed: contestRecord?.seed,
        questionIds: contestRecord?.questionIds,
        deckId: contestRecord?.deckId,
        userId: currentUser.userId,
        fullName: currentUser.fullName,
        role: currentUser.role,
      });
    }

    return () => {
      unsub();
      if (code) {
        contestSocket.leaveRoom(code, currentUser.userId);
      }
    };
  }, [arenaKind, contestRecord?.roomCode]);

  // Clear toast after 2.4s
  useEffect(() => {
    if (!feedbackToast) return;
    const t = setTimeout(() => setFeedbackToast(null), 2400);
    return () => clearTimeout(t);
  }, [feedbackToast]);

  // Async & Computer Countdown Timer
  useEffect(() => {
    if (arenaKind === 'live') return;
    if (arenaKind === 'async') {
      const m = liveContestMeta || contestRecord;
      if (m?.status === 'completed') return;
      if (m?.status === 'awaiting_opponent' && m.hostId === currentUser.userId) return;
    }

    localStartTsRef.current = Date.now();
    setLocalRemainingSec(durationSec);

    const timer = setInterval(() => {
      setLocalRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setLocalElapsedMs(Date.now() - localStartTsRef.current);
          setLocalFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [arenaKind, durationSec, compRunNonce, liveContestMeta?.status]);

  // Reset local gameplay state on Computer rematch
  const resetLocalRun = useCallback(() => {
    statsRecordedRef.current = false;
    setLocalScore(0);
    setLocalCorrect(0);
    setLocalRoundIdx(0);
    setLocalStreak(0);
    setLocalFinished(false);
    setLocalElapsedMs(0);
    setLocalRemainingSec(durationSec);
    setBotScore(0);
    setBotCorrect(0);
    setBotRoundIdx(0);
    setBotStreak(0);
    setBotFinished(false);
    setBotElapsedMs(0);
    setSlots([]);
    setShowClue(false);
    setWordStatus('playing');
    setFeedbackToast(null);
    setFlippedUids([]);
    setMatchedPairIds([]);
    setMemoryMoves(0);
    setMemoryLocked(false);
    setTfPendingChoice(null);
    localStartTsRef.current = Date.now();
  }, [durationSec]);

  // Calibrated Computer Bot Simulation (only active in 'computer' arenaKind)
  useEffect(() => {
    if (arenaKind !== 'computer') return;
    const totalRounds =
      effectiveMode === 'memory_match'
        ? localPack.deck?.pairCount || 6
        : localPack.questions.length;

    if (totalRounds === 0 || botFinished || (localFinished && botRoundIdx >= totalRounds)) return;

    const accuracy = effectiveLevel === 'easy' ? 0.58 : effectiveLevel === 'medium' ? 0.76 : 0.9;
    const minDelay = effectiveLevel === 'easy' ? 7500 : effectiveLevel === 'medium' ? 5500 : 4000;
    const spread = effectiveLevel === 'easy' ? 4000 : effectiveLevel === 'medium' ? 3000 : 2500;
    const delay = minDelay + Math.floor(Math.random() * spread);

    const timer = setTimeout(() => {
      if (localRemainingSec <= 0) {
        setBotFinished(true);
        setBotElapsedMs(Date.now() - localStartTsRef.current);
        return;
      }

      if (effectiveMode === 'memory_match' && localPack.deck) {
        const nextRound = botRoundIdx + 1;
        const ptsPerPair = Math.round(localPack.deck.points / totalRounds);
        setBotCorrect(nextRound);
        setBotRoundIdx(nextRound);
        setBotScore((prev) => prev + ptsPerPair);
        if (nextRound >= totalRounds) {
          const speedBonus = Math.max(0, localRemainingSec * 2);
          setBotScore((prev) => prev + speedBonus);
          setBotFinished(true);
          setBotElapsedMs(Date.now() - localStartTsRef.current);
        }
        return;
      }

      const q = localPack.questions[botRoundIdx];
      const isRight = Math.random() < accuracy;
      if (isRight && q) {
        const nextStreak = botStreak + 1;
        const bonus = Math.min(nextStreak - 1, 5) * 15;
        setBotStreak(nextStreak);
        setBotCorrect((c) => c + 1);
        setBotScore((s) => s + q.points + bonus);
      } else {
        setBotStreak(0);
      }

      const nextRound = botRoundIdx + 1;
      setBotRoundIdx(nextRound);
      if (nextRound >= totalRounds) {
        setBotFinished(true);
        setBotElapsedMs(Date.now() - localStartTsRef.current);
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [
    arenaKind,
    botRoundIdx,
    botFinished,
    botStreak,
    effectiveMode,
    effectiveLevel,
    localPack,
    localFinished,
    localRemainingSec,
  ]);

  // -------------------------------------------------------------------------
  // ACTIVE QUESTIONS / DECK RESOLUTION
  // -------------------------------------------------------------------------
  const activeQuestions = arenaKind === 'live' ? liveRoom?.questions || [] : localPack.questions;
  const activeDeck = arenaKind === 'live' ? liveRoom?.deck || null : localPack.deck;

  const myLivePlayer = useMemo(
    () => liveRoom?.players.find((p) => p.userId === currentUser.userId) || null,
    [liveRoom, currentUser.userId]
  );
  const opponentLivePlayer = useMemo(
    () => liveRoom?.players.find((p) => p.userId !== currentUser.userId) || null,
    [liveRoom, currentUser.userId]
  );

  const currentRoundIdx = arenaKind === 'live' ? myLivePlayer?.roundIndex ?? 0 : localRoundIdx;
  const totalRounds =
    effectiveMode === 'memory_match'
      ? activeDeck?.pairCount || 6
      : activeQuestions.length;

  const currentQuestion: ContestQuestionPublic | null =
    effectiveMode !== 'memory_match' && currentRoundIdx < activeQuestions.length
      ? activeQuestions[currentRoundIdx]
      : null;

  // Reset letter slots whenever current question changes
  useEffect(() => {
    if (currentQuestion && (effectiveMode === 'fill_blank' || effectiveMode === 'word_scramble')) {
      setSlots(new Array(currentQuestion.wordLength || 0).fill(null));
      setShowClue(false);
      setWordStatus('playing');
    }
  }, [currentQuestion?.id, effectiveMode]);

  const usedBankIndices = useMemo(() => {
    const s = new Set<number>();
    slots.forEach((slot) => {
      if (slot && slot.bankIdx !== null) s.add(slot.bankIdx);
    });
    return s;
  }, [slots]);

  // Persist stats when a contest concludes
  useEffect(() => {
    if (statsRecordedRef.current) return;

    if (arenaKind === 'live' && liveRoom?.status === 'completed' && myLivePlayer) {
      statsRecordedRef.current = true;
      const didWin = liveRoom.winnerId === currentUser.userId;
      recordContestOutcomeStats(currentUser.userId, didWin, myLivePlayer.score, {
        fullName: currentUser.fullName,
        role: currentUser.role,
      }).then(() => onStatsUpdated?.());

      if (liveRoom.hostId === currentUser.userId) {
        finalizeLiveContestRecord({
          roomCode: liveRoom.roomCode,
          opponent: opponentLivePlayer
            ? {
                userId: opponentLivePlayer.userId,
                fullName: opponentLivePlayer.fullName,
                role: opponentLivePlayer.role,
              }
            : undefined,
          hostScore: myLivePlayer.score,
          hostCorrectCount: myLivePlayer.correctCount,
          hostElapsedMs: myLivePlayer.elapsedMs,
          opponentScore: opponentLivePlayer?.score || 0,
          opponentCorrectCount: opponentLivePlayer?.correctCount || 0,
          opponentElapsedMs: opponentLivePlayer?.elapsedMs || 0,
          winnerId: liveRoom.winnerId,
        });
      }
      return;
    }

    if (arenaKind === 'computer' && localFinished) {
      statsRecordedRef.current = true;
      const compWin =
        localScore > botScore ||
        (localScore === botScore && localCorrect > botCorrect) ||
        (localScore === botScore && localCorrect === botCorrect && localElapsedMs < botElapsedMs);
      if (compWin) sfx.victory();

      if (!currentUser.isGuest) {
        recordContestOutcomeStats(currentUser.userId, compWin, localScore, {
          fullName: currentUser.fullName,
          role: currentUser.role,
        }).then(() => onStatsUpdated?.());
      }
      return;
    }

    if (arenaKind === 'async' && localFinished && contestRecord && !asyncSubmitted) {
      statsRecordedRef.current = true;
      setAsyncSubmitted(true);
      const activeMeta = liveContestMeta || contestRecord;
      if (activeMeta.hostId === currentUser.userId) {
        submitHostAsyncScore(activeMeta.roomCode, {
          score: localScore,
          correctCount: localCorrect,
          elapsedMs: localElapsedMs,
        }).then(() => onStatsUpdated?.());
      } else {
        submitOpponentAsyncScore(
          activeMeta,
          {
            userId: currentUser.userId,
            fullName: currentUser.fullName,
            role: currentUser.role,
          },
          {
            score: localScore,
            correctCount: localCorrect,
            elapsedMs: localElapsedMs,
          }
        ).then(({ winnerId }) => {
          setAsyncWinnerId(winnerId);
          const didWin = winnerId === currentUser.userId;
          if (didWin) sfx.victory();
          recordContestOutcomeStats(currentUser.userId, didWin, localScore, {
            fullName: currentUser.fullName,
            role: currentUser.role,
          }).then(() => onStatsUpdated?.());
        });
      }
    }
  }, [
    arenaKind,
    liveRoom,
    myLivePlayer,
    opponentLivePlayer,
    localFinished,
    localScore,
    botScore,
    localCorrect,
    botCorrect,
    localElapsedMs,
    botElapsedMs,
    contestRecord,
    liveContestMeta,
    asyncSubmitted,
    currentUser,
  ]);

  // -------------------------------------------------------------------------
  // INPUT HANDLERS (Live WebSocket vs Local Async/Computer)
  // -------------------------------------------------------------------------
  const submitWordGuess = useCallback(
    (guess: string) => {
      if (!currentQuestion) return;
      if (arenaKind === 'live') {
        if (!liveRoom || liveRoom.status !== 'active') return;
        contestSocket.submitWord(liveRoom.roomCode, currentUser.userId, currentQuestion.id, guess);
        return;
      }

      if (effectiveMode !== 'fill_blank' && effectiveMode !== 'word_scramble') return;
      const graded = gradeContestWordAnswer(effectiveMode, currentQuestion.id, guess);
      if (graded.correct) {
        sfx.success();
        const nextStreak = localStreak + 1;
        const streakBonus = Math.min(nextStreak - 1, 5) * 15;
        const earned = graded.points + streakBonus;
        setLocalStreak(nextStreak);
        setLocalCorrect((c) => c + 1);
        setLocalScore((s) => s + earned);
        setFeedbackToast({
          correct: true,
          text: `+${earned} pts`,
          subtext: graded.targetWord,
        });
        const nextIdx = localRoundIdx + 1;
        setLocalRoundIdx(nextIdx);
        if (nextIdx >= activeQuestions.length) {
          setLocalElapsedMs(Date.now() - localStartTsRef.current);
          setLocalFinished(true);
        }
      } else {
        sfx.error();
        setLocalStreak(0);
        setWordStatus('wrong');
        setFeedbackToast({
          correct: false,
          text: 'Incorrect spelling — try again',
        });
      }
    },
    [
      currentQuestion,
      arenaKind,
      liveRoom,
      currentUser.userId,
      effectiveMode,
      sfx,
      localStreak,
      localRoundIdx,
      activeQuestions.length,
    ]
  );

  const handleTilePick = useCallback(
    (letter: string, bankIdx: number) => {
      if (!currentQuestion || usedBankIndices.has(bankIdx)) return;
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

      if (next.every((s) => s !== null)) {
        const guess = next.map((s) => s!.letter).join('');
        submitWordGuess(guess);
      }
    },
    [currentQuestion, usedBankIndices, slots, sfx, wordStatus, submitWordGuess]
  );

  const handleRemoveSlot = useCallback(
    (slotIdx: number) => {
      if (!slots[slotIdx]) return;
      sfx.remove();
      const next = [...slots];
      next[slotIdx] = null;
      setSlots(next);
      if (wordStatus === 'wrong') setWordStatus('playing');
    },
    [slots, sfx, wordStatus]
  );

  const handleBackspace = useCallback(() => {
    const lastFilled = [...slots].reverse().findIndex((s) => s !== null);
    if (lastFilled === -1) return;
    handleRemoveSlot(slots.length - 1 - lastFilled);
  }, [slots, handleRemoveSlot]);

  const handleClearSlots = useCallback(() => {
    if (!currentQuestion) return;
    sfx.remove();
    setSlots(new Array(currentQuestion.wordLength || 0).fill(null));
    setWordStatus('playing');
  }, [currentQuestion, sfx]);

  const handleSkipRound = useCallback(() => {
    if (!currentQuestion) return;
    sfx.tap();
    if (arenaKind === 'live' && liveRoom) {
      contestSocket.skipRound(liveRoom.roomCode, currentUser.userId, currentQuestion.id);
      return;
    }
    setLocalStreak(0);
    const nextIdx = localRoundIdx + 1;
    setLocalRoundIdx(nextIdx);
    if (nextIdx >= activeQuestions.length) {
      setLocalElapsedMs(Date.now() - localStartTsRef.current);
      setLocalFinished(true);
    }
  }, [currentQuestion, sfx, arenaKind, liveRoom, currentUser.userId, localRoundIdx, activeQuestions.length]);

  const handleTrueFalsePick = (choice: boolean) => {
    if (!currentQuestion || tfPendingChoice !== null) return;
    setTfPendingChoice(choice);

    if (arenaKind === 'live' && liveRoom) {
      contestSocket.submitTrueFalse(liveRoom.roomCode, currentUser.userId, currentQuestion.id, choice);
      return;
    }

    const graded = gradeContestTrueFalseAnswer(currentQuestion.id, choice);
    if (graded.correct) {
      sfx.success();
      const nextStreak = localStreak + 1;
      const bonus = Math.min(nextStreak - 1, 5) * 15;
      const earned = graded.points + bonus;
      setLocalStreak(nextStreak);
      setLocalCorrect((c) => c + 1);
      setLocalScore((s) => s + earned);
      setFeedbackToast({
        correct: true,
        text: `+${earned} pts`,
        subtext: graded.explanation,
      });
    } else {
      sfx.error();
      setLocalStreak(0);
      setFeedbackToast({
        correct: false,
        text: `Answer: ${graded.expected ? 'TRUE' : 'FALSE'}`,
        subtext: graded.explanation,
      });
    }

    setTimeout(() => {
      setTfPendingChoice(null);
      const nextIdx = localRoundIdx + 1;
      setLocalRoundIdx(nextIdx);
      if (nextIdx >= activeQuestions.length) {
        setLocalElapsedMs(Date.now() - localStartTsRef.current);
        setLocalFinished(true);
      }
    }, 650);
  };

  const handleMemoryCardTap = (cardUid: string) => {
    if (!activeDeck || memoryLocked) return;
    if (flippedUids.includes(cardUid)) return;
    const parts = cardUid.split('::');
    if (parts.length >= 2 && matchedPairIds.includes(parts[1])) return;

    sfx.flip();
    const nextFlipped = [...flippedUids, cardUid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length === 2) {
      setMemoryLocked(true);

      if (arenaKind === 'live' && liveRoom) {
        contestSocket.submitMemoryPair(
          liveRoom.roomCode,
          currentUser.userId,
          nextFlipped[0],
          nextFlipped[1]
        );
        return;
      }

      setMemoryMoves((m) => m + 1);
      const res = validateContestMemoryPair(activeDeck.id, nextFlipped[0], nextFlipped[1]);
      if (res.matched && res.pairId) {
        setTimeout(() => {
          sfx.success();
          const nextMatched = [...matchedPairIds, res.pairId!];
          setMatchedPairIds(nextMatched);
          setFlippedUids([]);
          setMemoryLocked(false);

          const ptsPerPair = Math.round(activeDeck.points / activeDeck.pairCount);
          const timeBonus =
            nextMatched.length >= activeDeck.pairCount ? Math.max(0, localRemainingSec * 2) : 0;
          setLocalCorrect(nextMatched.length);
          setLocalRoundIdx(nextMatched.length);
          setLocalScore((s) => s + ptsPerPair + timeBonus);

          if (nextMatched.length >= activeDeck.pairCount) {
            setLocalElapsedMs(Date.now() - localStartTsRef.current);
            setLocalFinished(true);
          }
        }, 280);
      } else {
        setTimeout(() => {
          sfx.error();
          setFlippedUids([]);
          setMemoryLocked(false);
        }, 700);
      }
    }
  };

  // Physical keyboard support for word modes
  useEffect(() => {
    if (effectiveMode !== 'fill_blank' && effectiveMode !== 'word_scramble') return;
    if (!currentQuestion?.letterBank) return;
    if (arenaKind === 'live' && liveRoom?.status !== 'active') return;
    if (arenaKind !== 'live' && localFinished) return;

    const bank = currentQuestion.letterBank;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        const ch = e.key.toUpperCase();
        const idx = bank.findIndex((b, bi) => b === ch && !usedBankIndices.has(bi));
        if (idx !== -1) {
          handleTilePick(ch, idx);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    effectiveMode,
    currentQuestion,
    arenaKind,
    liveRoom?.status,
    localFinished,
    usedBankIndices,
    handleBackspace,
    handleTilePick,
  ]);

  const handleCopy = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {}
  };

  // -------------------------------------------------------------------------
  // RENDER HELPERS & SPECIFIC ARENA STATES
  // -------------------------------------------------------------------------
  const activeMeta = liveContestMeta || contestRecord;
  const roomCode = liveRoom?.roomCode || activeMeta?.roomCode || '';
  const shareUrl = roomCode ? buildContestInviteUrl(roomCode) : '';
  const whatsappHref = roomCode
    ? buildWhatsAppInviteHref({
        roomCode,
        hostName: currentUser.fullName,
        mode: effectiveMode,
        level: effectiveLevel,
        contestType: arenaKind === 'async' ? 'async' : 'live',
      })
    : '#';
  const emailHref = roomCode
    ? buildEmailInviteHref({
        roomCode,
        hostName: currentUser.fullName,
        mode: effectiveMode,
        level: effectiveLevel,
        contestType: arenaKind === 'async' ? 'async' : 'live',
      })
    : '#';

  // 1. ASYNC ALREADY COMPLETED OR HOST WAITING VIEW
  if (arenaKind === 'async' && activeMeta) {
    const isHostUser = activeMeta.hostId === currentUser.userId;
    const hostAlreadyLocked =
      activeMeta.status === 'awaiting_opponent' && isHostUser && !localFinished;
    const isAsyncDone =
      activeMeta.status === 'completed' || (localFinished && (asyncSubmitted || !isHostUser));

    if (activeMeta.status === 'completed') {
      const winner = activeMeta.winnerId || asyncWinnerId;
      const didIWin = winner === currentUser.userId;
      const isDraw = winner === 'draw';
      return (
        <div className="space-y-4 select-none text-left">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-3.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#f59e0b]" />
              <span>Games</span>
            </button>
            <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
              Async Challenge · #{activeMeta.roomCode}
            </span>
          </div>

          <div className="p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-5 shadow-sm">
            <div
              className={`w-16 h-16 rounded-3xl flex items-center justify-center mx-auto shadow-lg ${
                isDraw
                  ? 'bg-slate-600 text-white'
                  : didIWin
                  ? 'bg-gradient-to-br from-[#f59e0b] to-amber-600 text-white'
                  : 'bg-[#002147] text-white'
              }`}
            >
              <Trophy className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {isDraw ? "It's a Draw!" : didIWin ? 'You Won the Challenge!' : 'Challenge Completed'}
              </h2>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {formatGameModeLabel(activeMeta.mode)} · {activeMeta.level.toUpperCase()}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left">
              <div
                className={`p-4 rounded-2xl border ${
                  winner === activeMeta.hostId
                    ? 'bg-amber-500/12 border-[#f59e0b]'
                    : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  {activeMeta.hostName} {activeMeta.hostId === currentUser.userId ? '(You)' : ''}
                </p>
                <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {activeMeta.hostScore} pts
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {activeMeta.hostCorrectCount} correct · {Math.round((activeMeta.hostElapsedMs || 0) / 1000)}s
                </p>
              </div>

              <div
                className={`p-4 rounded-2xl border ${
                  winner === activeMeta.opponentId
                    ? 'bg-amber-500/12 border-[#f59e0b]'
                    : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  {activeMeta.opponentName || 'Challenger'}{' '}
                  {activeMeta.opponentId === currentUser.userId ? '(You)' : ''}
                </p>
                <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {activeMeta.opponentScore} pts
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {activeMeta.opponentCorrectCount} correct · {Math.round((activeMeta.opponentElapsedMs || 0) / 1000)}s
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="w-full py-3.5 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white font-black text-sm cursor-pointer"
            >
              Back to Games Hub
            </button>
          </div>
        </div>
      );
    }

    if ((hostAlreadyLocked || (localFinished && isHostUser)) && !isAsyncDone) {
      const displayScore = hostAlreadyLocked ? activeMeta.hostScore : localScore;
      return (
        <div className="space-y-4 select-none text-left">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-3.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#f59e0b]" />
              <span>Games</span>
            </button>
            <span className="text-xs font-extrabold text-[#f59e0b]">
              Code #{activeMeta.roomCode}
            </span>
          </div>

          <div className="p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-5 shadow-sm">
            <div className="w-14 h-14 rounded-3xl bg-[#002147] text-[#f59e0b] flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                Your Score Is Locked: {displayScore} pts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Send this challenge link via WhatsApp or Email. We will notify you as soon as your opponent plays!
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleCopy(shareUrl, 'link')}
                className="py-3 px-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-800 dark:text-slate-100 flex flex-col items-center gap-1 cursor-pointer"
              >
                {copiedType === 'link' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                <span>{copiedType === 'link' ? 'Copied!' : 'Copy Link'}</span>
              </button>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 px-2 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex flex-col items-center gap-1"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>

              <a
                href={emailHref}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 px-2 rounded-2xl bg-blue-500/12 border border-blue-500/30 text-xs font-extrabold text-blue-700 dark:text-blue-300 flex flex-col items-center gap-1"
              >
                <Mail className="w-4 h-4" />
                <span>Email</span>
              </a>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="w-full py-3 rounded-2xl bg-[#002147] text-white font-black text-sm cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      );
    }
  }

  // 2. LIVE LOBBY / COUNTDOWN / COMPLETED STATES
  if (arenaKind === 'live') {
    if (wsError) {
      return (
        <div className="p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <XCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="text-lg font-black text-slate-900 dark:text-white">Contest Room Notice</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">{wsError}</p>
          <button
            type="button"
            onClick={onExit}
            className="px-6 py-3 rounded-2xl bg-[#002147] text-white text-xs font-extrabold cursor-pointer"
          >
            Back to Games
          </button>
        </div>
      );
    }

    if (!liveRoom || liveRoom.status === 'waiting') {
      const playersCount = liveRoom?.players.length || 1;
      return (
        <div className="space-y-4 select-none text-left">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-3.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#f59e0b]" />
              <span>Leave Room</span>
            </button>
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
              <Radio className="w-4 h-4" />
              <span>Live Lobby · {playersCount}/2 Players</span>
            </div>
          </div>

          {declinedBanner && (
            <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs font-bold text-amber-800 dark:text-amber-200">
              {declinedBanner} You can still share this link with another friend below.
            </div>
          )}

          <div className="p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-5 text-center shadow-sm">
            <div className="w-14 h-14 rounded-3xl bg-[#002147] text-[#f59e0b] flex items-center justify-center mx-auto shadow-md">
              <Users className="w-7 h-7" />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {formatGameModeLabel(effectiveMode)} · {effectiveLevel}
              </p>
              <h2 className="text-3xl font-black tracking-widest text-slate-900 dark:text-white tabular-nums">
                #{roomCode}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                {playersCount < 2
                  ? 'Waiting for your opponent to join the room...'
                  : 'Both players connected! Starting match...'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {(liveRoom?.players || [
                {
                  userId: currentUser.userId,
                  fullName: currentUser.fullName,
                  role: currentUser.role,
                  connected: true,
                },
              ]).map((p) => (
                <div
                  key={p.userId}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {p.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {p.role}
                    </p>
                  </div>
                  <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                    Ready
                  </span>
                </div>
              ))}

              {playersCount < 2 && (
                <div className="p-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs font-bold text-slate-400">
                  Open Challenger Slot
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleCopy(shareUrl, 'link')}
                className="py-2.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-800 dark:text-slate-100 flex flex-col items-center gap-1 cursor-pointer"
              >
                {copiedType === 'link' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                <span>{copiedType === 'link' ? 'Copied!' : 'Copy Link'}</span>
              </button>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-2 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex flex-col items-center gap-1"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>

              <a
                href={emailHref}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-2 rounded-xl bg-blue-500/12 border border-blue-500/30 text-xs font-extrabold text-blue-700 dark:text-blue-300 flex flex-col items-center gap-1"
              >
                <Mail className="w-4 h-4" />
                <span>Email</span>
              </a>
            </div>
          </div>
        </div>
      );
    }

    if (liveRoom.status === 'countdown') {
      return (
        <div className="p-10 rounded-3xl bg-[#002147] text-white text-center space-y-4 shadow-xl">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#f59e0b]">
            Live 1v1 Duel Starting
          </p>
          <div className="text-6xl font-black tabular-nums text-white">
            {liveRoom.countdownSec}
          </div>
          <p className="text-xs text-slate-300">
            {liveRoom.players.map((p) => p.fullName).join(' vs ')}
          </p>
        </div>
      );
    }

    if (liveRoom.status === 'completed') {
      const didIWin = liveRoom.winnerId === currentUser.userId;
      const isDraw = liveRoom.winnerId === 'draw';
      return (
        <div className="space-y-4 select-none text-left">
          <div className="p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-5 shadow-sm">
            <div
              className={`w-16 h-16 rounded-3xl flex items-center justify-center mx-auto shadow-lg ${
                isDraw
                  ? 'bg-slate-600 text-white'
                  : didIWin
                  ? 'bg-gradient-to-br from-[#f59e0b] to-amber-600 text-white'
                  : 'bg-[#002147] text-white'
              }`}
            >
              <Trophy className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {isDraw ? "It's a Draw!" : didIWin ? 'Victory!' : 'Match Complete'}
              </h2>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {liveRoom.forfeitByUserId
                  ? didIWin
                    ? 'Opponent left the contest'
                    : 'You forfeited the round'
                  : `${formatGameModeLabel(liveRoom.mode)} · ${liveRoom.level.toUpperCase()}`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              {liveRoom.players.map((p) => {
                const isWinner = liveRoom.winnerId === p.userId;
                return (
                  <div
                    key={p.userId}
                    className={`p-4 rounded-2xl border ${
                      isWinner
                        ? 'bg-amber-500/12 border-[#f59e0b]'
                        : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                      {p.fullName} {p.userId === currentUser.userId ? '(You)' : ''}
                    </p>
                    <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {p.score} pts
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {p.correctCount}/{p.totalRounds} solved · {Math.round((p.elapsedMs || 0) / 1000)}s
                    </p>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onExit}
              className="w-full py-3.5 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white font-black text-sm cursor-pointer"
            >
              Back to Games Hub
            </button>
          </div>
        </div>
      );
    }
  }

  // 3. COMPUTER MATCH COMPLETED STATE
  if (arenaKind === 'computer' && localFinished) {
    const botDone = botFinished || localRemainingSec <= 0;
    const compWin =
      localScore > botScore ||
      (localScore === botScore && localCorrect > botCorrect) ||
      (localScore === botScore && localCorrect === botCorrect && localElapsedMs < botElapsedMs);
    const isDraw = localScore === botScore && localCorrect === botCorrect && !botDone;

    return (
      <div className="space-y-4 select-none text-left">
        <div className="p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-5 shadow-sm">
          <div
            className={`w-16 h-16 rounded-3xl flex items-center justify-center mx-auto shadow-lg ${
              compWin ? 'bg-gradient-to-br from-[#f59e0b] to-amber-600 text-white' : 'bg-[#002147] text-white'
            }`}
          >
            {compWin ? <Trophy className="w-8 h-8" /> : <Bot className="w-8 h-8 text-[#f59e0b]" />}
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">
              {compWin ? 'You Beat the Bot!' : isDraw ? "It's a Tie!" : 'Computer Wins This Round'}
            </h2>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {formatGameModeLabel(effectiveMode)} · {effectiveLevel.toUpperCase()}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left">
            <div
              className={`p-4 rounded-2xl border ${
                compWin
                  ? 'bg-amber-500/12 border-[#f59e0b]'
                  : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-800'
              }`}
            >
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                {currentUser.fullName}
              </p>
              <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                {localScore} pts
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {localCorrect}/{totalRounds} solved
              </p>
            </div>

            <div
              className={`p-4 rounded-2xl border ${
                !compWin
                  ? 'bg-amber-500/12 border-[#f59e0b]'
                  : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-800'
              }`}
            >
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                StudiRad Bot ({effectiveLevel})
              </p>
              <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                {botScore} pts
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {botCorrect}/{totalRounds} solved
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                resetLocalRun();
                setCompRunNonce((n) => n + 1);
              }}
              className="py-3.5 rounded-2xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>

            <button
              type="button"
              onClick={onExit}
              className="py-3.5 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white font-black text-sm cursor-pointer"
            >
              Back to Games
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 4. ACTIVE GAMEPLAY HUD + QUESTION ARENA
  // -------------------------------------------------------------------------
  const myScore = arenaKind === 'live' ? myLivePlayer?.score ?? 0 : localScore;
  const myStreak = arenaKind === 'live' ? myLivePlayer?.streak ?? 0 : localStreak;
  const myDone = arenaKind === 'live' ? Boolean(myLivePlayer?.finished) : localFinished;
  const clockSec = arenaKind === 'live' ? liveRoom?.remainingSec ?? 0 : localRemainingSec;

  const oppName =
    arenaKind === 'live'
      ? opponentLivePlayer?.fullName || 'Opponent'
      : arenaKind === 'computer'
      ? `Bot (${effectiveLevel})`
      : isHost
      ? 'Async Target'
      : activeMeta?.hostName || 'Host';

  const oppScore =
    arenaKind === 'live'
      ? opponentLivePlayer?.score ?? 0
      : arenaKind === 'computer'
      ? botScore
      : isHost
      ? 0
      : activeMeta?.hostScore ?? 0;

  const oppProgressLabel =
    arenaKind === 'live'
      ? `${opponentLivePlayer?.roundIndex ?? 0}/${totalRounds}`
      : arenaKind === 'computer'
      ? `${botRoundIdx}/${totalRounds}`
      : isHost
      ? 'First'
      : `${activeMeta?.hostCorrectCount ?? 0} solved`;

  return (
    <div className="space-y-4 select-none text-left">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-3.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:border-[#f59e0b] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#f59e0b]" />
          <span>Exit Match</span>
        </button>

        <div className="flex items-center gap-2">
          <div className="px-3 py-2 rounded-2xl bg-amber-500/12 border border-amber-500/30 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-black tabular-nums text-amber-600 dark:text-amber-300">
              {myStreak}
            </span>
          </div>
          <div
            className={`px-3 py-2 rounded-2xl border flex items-center gap-1.5 font-black text-xs tabular-nums ${
              clockSec <= 15
                ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-300'
                : 'bg-[#002147] border-[#002147] text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>{formatClock(clockSec)}</span>
          </div>
        </div>
      </div>

      {/* Dual Scoreboard Strip */}
      <div className="p-3.5 rounded-3xl bg-gradient-to-r from-[#002147] to-[#0A3266] text-white grid grid-cols-2 gap-3 shadow-sm">
        <div className="p-2.5 rounded-2xl bg-white/10 border border-white/10">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-200">
            <span className="truncate">{currentUser.fullName}</span>
            <span className="tabular-nums shrink-0">{currentRoundIdx}/{totalRounds}</span>
          </div>
          <div className="text-xl font-black tabular-nums text-[#f59e0b] mt-0.5">
            {myScore} pts
          </div>
        </div>

        <div className="p-2.5 rounded-2xl bg-white/10 border border-white/10">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-200">
            <span className="truncate flex items-center gap-1">
              {arenaKind === 'computer' && <Bot className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
              {arenaKind === 'live' && <Swords className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
              <span className="truncate">{oppName}</span>
            </span>
            <span className="tabular-nums shrink-0">{oppProgressLabel}</span>
          </div>
          <div className="text-xl font-black tabular-nums text-white mt-0.5">
            {arenaKind === 'async' && isHost ? 'Target Run' : `${oppScore} pts`}
          </div>
          {arenaKind === 'live' && opponentLivePlayer && !opponentLivePlayer.connected && (
            <p className="text-[10px] font-bold text-amber-300 mt-0.5">Reconnecting...</p>
          )}
        </div>
      </div>

      {/* Server/Local Answer Feedback Toast */}
      {feedbackToast && (
        <div
          className={`p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs font-extrabold ${
            feedbackToast.correct
              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedbackToast.correct ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{feedbackToast.text}</span>
          </div>
          {feedbackToast.subtext && (
            <span className="text-[11px] opacity-85 truncate max-w-[55%]">
              {feedbackToast.subtext}
            </span>
          )}
        </div>
      )}

      {/* Finished waiting for opponent in Live */}
      {myDone && arenaKind === 'live' && liveRoom?.status === 'active' && (
        <div className="p-8 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-3">
          <Sparkles className="w-9 h-9 text-[#f59e0b] mx-auto" />
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            Round Finished! ({myScore} pts)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Waiting for {oppName} to finish their questions or for the clock to reach 0:00...
          </p>
        </div>
      )}

      {/* WORD / FILL BLANK / SCRAMBLE GAMEPLAY */}
      {!myDone &&
        (effectiveMode === 'fill_blank' || effectiveMode === 'word_scramble') &&
        currentQuestion && (
          <div className="space-y-4">
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                  {currentQuestion.category} · +{currentQuestion.points} pts
                </span>
                <span className="text-xs font-extrabold tabular-nums text-slate-500 dark:text-slate-400">
                  Round {currentRoundIdx + 1} / {totalRounds}
                </span>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                {currentQuestion.prompt}
              </h2>

              {effectiveMode === 'fill_blank' && showClue && currentQuestion.clue && (
                <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/30 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200 font-semibold">
                  <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{currentQuestion.clue}</span>
                </div>
              )}

              {/* Letter Slots */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {slots.map((placed, idx) => {
                  const colorTheme = TILE_COLORS[idx % TILE_COLORS.length];
                  let slotClass = colorTheme.slotEmpty;
                  if (wordStatus === 'wrong' && placed) {
                    slotClass = 'bg-rose-500 border-rose-700 text-white shadow-md';
                  } else if (placed) {
                    slotClass = TILE_COLORS[placed.colorIdx].slotFilled;
                  }
                  const compactSize =
                    (currentQuestion.wordLength || 0) >= 12
                      ? 'w-9 h-11 text-base'
                      : (currentQuestion.wordLength || 0) >= 9
                      ? 'w-10 h-12 text-lg'
                      : 'w-11 h-12 text-xl';

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleRemoveSlot(idx)}
                      disabled={!placed}
                      className={`${compactSize} rounded-2xl border-2 border-b-4 font-black uppercase flex items-center justify-center transition-all ${slotClass} ${
                        placed ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      {placed ? placed.letter : ''}
                    </button>
                  );
                })}
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {effectiveMode === 'fill_blank' && (
                  <button
                    type="button"
                    onClick={() => setShowClue((s) => !s)}
                    className="px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{showClue ? 'Hide Hint' : 'Hint'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleBackspace}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <Delete className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearSlots}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>

                <button
                  type="button"
                  onClick={handleSkipRound}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Skip</span>
                </button>
              </div>
            </div>

            {/* Tile Bank */}
            <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {(currentQuestion.letterBank || []).map((letter, idx) => {
                  const isUsed = usedBankIndices.has(idx);
                  const palette = TILE_COLORS[idx % TILE_COLORS.length];
                  return (
                    <button
                      key={`${currentQuestion.id}_${idx}_${letter}`}
                      type="button"
                      disabled={isUsed}
                      onClick={() => handleTilePick(letter, idx)}
                      className={`w-12 h-12 rounded-2xl border-b-4 font-black text-lg uppercase flex items-center justify-center transition-all ${
                        isUsed
                          ? 'bg-slate-200 dark:bg-slate-800/60 border-slate-300 dark:border-slate-800 text-transparent scale-90 opacity-35 cursor-default'
                          : `${palette.solid} cursor-pointer active:translate-y-0.5 shadow-md`
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

      {/* TRUE / FALSE GAMEPLAY */}
      {!myDone && effectiveMode === 'true_false' && currentQuestion && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-300">
              {currentQuestion.category} · +{currentQuestion.points} pts
            </span>
            <span className="text-xs font-extrabold tabular-nums text-slate-500 dark:text-slate-400">
              {currentRoundIdx + 1} / {totalRounds}
            </span>
          </div>

          <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white leading-relaxed">
            {currentQuestion.prompt}
          </h2>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={tfPendingChoice !== null}
              onClick={() => handleTrueFalsePick(true)}
              className="py-4 px-4 rounded-2xl border-b-4 font-black text-base flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 border-emerald-700 text-white shadow-md cursor-pointer min-h-[56px] disabled:opacity-60"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>TRUE</span>
            </button>

            <button
              type="button"
              disabled={tfPendingChoice !== null}
              onClick={() => handleTrueFalsePick(false)}
              className="py-4 px-4 rounded-2xl border-b-4 font-black text-base flex items-center justify-center gap-2 bg-rose-500 hover:bg-rose-600 border-rose-700 text-white shadow-md cursor-pointer min-h-[56px] disabled:opacity-60"
            >
              <XCircle className="w-5 h-5" />
              <span>FALSE</span>
            </button>
          </div>
        </div>
      )}

      {/* MEMORY MATCH GAMEPLAY */}
      {!myDone && effectiveMode === 'memory_match' && activeDeck && (
        <div className="space-y-4">
          <div className="p-4 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {activeDeck.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {memoryMoves} moves · {matchedPairIds.length}/{activeDeck.pairCount} matched
              </p>
            </div>
            <Shuffle className="w-5 h-5 text-emerald-500 shrink-0" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {activeDeck.cards.map((card, cIdx) => {
              const parts = card.uid.split('::');
              const pairId = parts[1] || '';
              const isMatched = matchedPairIds.includes(pairId);
              const isFlipped = flippedUids.includes(card.uid);
              const isRevealed = isFlipped || isMatched;
              const backTheme = TILE_COLORS[cIdx % TILE_COLORS.length];

              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleMemoryCardTap(card.uid)}
                  disabled={isMatched || memoryLocked}
                  className={`min-h-[90px] p-3 rounded-2xl border-2 border-b-4 flex items-center justify-center text-center transition-all cursor-pointer ${
                    isMatched
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : isRevealed
                      ? card.side === 'left'
                        ? 'bg-blue-500/15 border-blue-500 text-slate-900 dark:text-white'
                        : 'bg-amber-500/15 border-amber-500 text-slate-900 dark:text-white'
                      : `${backTheme.solid}`
                  }`}
                >
                  {isRevealed ? (
                    <span className="text-xs sm:text-sm font-extrabold leading-snug">
                      {card.text}
                    </span>
                  ) : (
                    <HelpCircle className="w-6 h-6 opacity-90" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
