import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  SCRABBLE_BOARD_SIZE,
  ScrabbleBoard,
  ScrabbleTile,
  ScrabblePlacement,
  MoveValidationResult,
  WordFormedScore,
  getCellMultiplier,
  validateAndScoreScrabbleMove,
  createEmptyScrabbleBoard,
  createSeededTileBag,
  drawScrabbleTiles,
  swapScrabbleTilesInBag,
  getRadiographyLexiconEntries,
  findBestBotScrabbleMove,
  pickBotTilesToSwap,
  computeEndOfGameRackDelta,
} from '../../data/scrabbleEngine';
import {
  getVoiceEnabled,
  setVoiceEnabled as saveVoiceEnabled,
  speakGameCue,
  pickPositiveCheerCue,
} from '../../utils/gameVoiceAudio';
import type { ScrabbleMoveRecord, ScrabblePublicState } from '../../types/contest';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  HelpCircle,
  PackageOpen,
  RotateCcw,
  Send,
  Shuffle,
  SkipForward,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  AlertCircle,
} from 'lucide-react';

interface ScrabbleBoardGameProps {
  mode: 'solo' | 'vs_computer' | 'contest_live' | 'contest_async';
  seed: string;
  currentUserId: string;
  currentUserName: string;
  opponentName?: string;
  turnDurationSec?: number;
  contestScrabbleState?: ScrabblePublicState;
  remainingSec?: number;
  disabled?: boolean;
  voiceEnabled?: boolean;
  onToggleVoice?: () => void;
  onSoloMoveScored?: (result: {
    totalPoints: number;
    wordsFormed: WordFormedScore[];
  }) => void;
  onBotMatchFinished?: (summary: {
    myScore: number;
    botScore: number;
    won: boolean;
    draw: boolean;
    wordsCount: number;
  }) => void;
  onAsyncScoreChange?: (score: number, wordsCount: number) => void;
  onContestPlayMove?: (placements: ScrabblePlacement[]) => void;
  onContestSwapTiles?: (tileIds: string[]) => void;
  onContestPassTurn?: () => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const MULTIPLIER_STYLES: Record<string, { label: string; className: string }> = {
  TW: {
    label: '3W',
    className:
      'bg-rose-500/20 dark:bg-rose-500/25 border-rose-400/50 text-rose-700 dark:text-rose-200',
  },
  DW: {
    label: '2W',
    className:
      'bg-amber-500/20 dark:bg-amber-500/25 border-amber-400/50 text-amber-800 dark:text-amber-200',
  },
  TL: {
    label: '3L',
    className:
      'bg-sky-600/20 dark:bg-sky-500/25 border-sky-500/45 text-sky-800 dark:text-sky-200',
  },
  DL: {
    label: '2L',
    className:
      'bg-teal-500/18 dark:bg-teal-500/22 border-teal-400/45 text-teal-800 dark:text-teal-200',
  },
  CENTER: {
    label: '★',
    className:
      'bg-amber-500 text-white border-amber-600 font-black shadow-inner',
  },
  NONE: {
    label: '',
    className:
      'bg-slate-100/90 dark:bg-[#1A2234] border-slate-200/90 dark:border-slate-800 text-slate-400',
  },
};

interface TurnPopupBanner {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'turn' | 'cheer' | 'timeout' | 'bot';
}

export const ScrabbleBoardGame: React.FC<ScrabbleBoardGameProps> = ({
  mode,
  seed,
  currentUserId,
  currentUserName,
  opponentName = 'Opponent',
  turnDurationSec = 45,
  contestScrabbleState,
  disabled = false,
  voiceEnabled: controlledVoiceEnabled,
  onToggleVoice,
  onSoloMoveScored,
  onBotMatchFinished,
  onAsyncScoreChange,
  onContestPlayMove,
  onContestSwapTiles,
  onContestPassTurn,
}) => {
  const isLiveServerBoard = mode === 'contest_live' && Boolean(contestScrabbleState);
  const isBotMode = mode === 'vs_computer';
  const effectiveTurnSec = isLiveServerBoard
    ? contestScrabbleState?.turnDurationSec || turnDurationSec || 45
    : Math.max(15, Math.min(180, turnDurationSec || 45));

  const [uncontrolledVoice, setUncontrolledVoice] = useState<boolean>(() => getVoiceEnabled());
  const voiceOn = controlledVoiceEnabled !== undefined ? controlledVoiceEnabled : uncontrolledVoice;

  const handleToggleVoice = () => {
    if (onToggleVoice) {
      onToggleVoice();
      return;
    }
    setUncontrolledVoice((prev) => {
      const next = !prev;
      saveVoiceEnabled(next);
      return next;
    });
  };

  // Local Solo / Vs Computer / Seeded Async state
  const [localBoard, setLocalBoard] = useState<ScrabbleBoard>(() => createEmptyScrabbleBoard());
  const [localBag, setLocalBag] = useState<ScrabbleTile[]>([]);
  const [localRack, setLocalRack] = useState<ScrabbleTile[]>([]);
  const [botRack, setBotRack] = useState<ScrabbleTile[]>([]);
  const [localScore, setLocalScore] = useState(0);
  const [botScore, setBotScore] = useState(0);
  const [localWordsCount, setLocalWordsCount] = useState(0);
  const [localMoves, setLocalMoves] = useState<ScrabbleMoveRecord[]>([]);
  const [swapUsedCount, setSwapUsedCount] = useState(0);

  // Vs Computer turn & match lifecycle
  const [botTurnSide, setBotTurnSide] = useState<'player' | 'bot'>('player');
  const [botTurnSecLeft, setBotTurnSecLeft] = useState<number>(effectiveTurnSec);
  const [botPassStreak, setBotPassStreak] = useState(0);
  const [botMatchEnded, setBotMatchEnded] = useState<{
    myScore: number;
    botScore: number;
    winner: 'player' | 'bot' | 'draw';
  } | null>(null);

  // Floating popup alerts ("Your Turn!", "Well done!", "Time's Up! -1 pt")
  const [turnPopup, setTurnPopup] = useState<TurnPopupBanner | null>(null);
  const popupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showPopup = useCallback(
    (title: string, tone: TurnPopupBanner['tone'], subtitle?: string) => {
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
      setTurnPopup({ id: Date.now(), title, tone, subtitle });
      popupTimerRef.current = setTimeout(() => {
        setTurnPopup(null);
      }, 2200);
    },
    []
  );

  // Tentative placements & selection
  const [placements, setPlacements] = useState<ScrabblePlacement[]>([]);
  const [selectedRackTileId, setSelectedRackTileId] = useState<string | null>(null);
  const [draggedTileId, setDraggedTileId] = useState<string | null>(null);
  const [rackOrderIds, setRackOrderIds] = useState<string[]>([]);

  // Initialize or reset local board when seed/mode changes
  useEffect(() => {
    if (isLiveServerBoard) return;
    const fullBag = createSeededTileBag(seed);
    const { drawn: pDrawn, remainingBag: afterPlayer } = drawScrabbleTiles(fullBag, 7);
    let finalBag = afterPlayer;
    let initialBotRack: ScrabbleTile[] = [];
    if (isBotMode) {
      const bDraw = drawScrabbleTiles(afterPlayer, 7);
      initialBotRack = bDraw.drawn;
      finalBag = bDraw.remainingBag;
    }
    setLocalBoard(createEmptyScrabbleBoard());
    setLocalRack(pDrawn);
    setBotRack(initialBotRack);
    setLocalBag(finalBag);
    setLocalScore(0);
    setBotScore(0);
    setLocalWordsCount(0);
    setLocalMoves([]);
    setSwapUsedCount(0);
    setBotTurnSide('player');
    setBotTurnSecLeft(effectiveTurnSec);
    setBotPassStreak(0);
    setBotMatchEnded(null);
    setPlacements([]);
    setSelectedRackTileId(null);

    if (isBotMode) {
      showPopup('Your Turn!', 'turn', `${effectiveTurnSec}s to play`);
      speakGameCue('your_turn', voiceOn);
    }
  }, [seed, isLiveServerBoard, isBotMode]);

  useEffect(() => {
    return () => {
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
    };
  }, []);

  // Resolved authoritative state
  const activeBoard: ScrabbleBoard = isLiveServerBoard
    ? contestScrabbleState!.board
    : localBoard;
  const activeRack: ScrabbleTile[] = isLiveServerBoard
    ? contestScrabbleState!.myRack
    : localRack;
  const bagCount: number = isLiveServerBoard
    ? contestScrabbleState!.bagCount
    : localBag.length;
  const moveHistory: ScrabbleMoveRecord[] = isLiveServerBoard
    ? contestScrabbleState!.moveHistory || []
    : localMoves;

  const isMyTurn = isLiveServerBoard
    ? contestScrabbleState!.turnUserId === currentUserId
    : isBotMode
    ? botTurnSide === 'player' && !botMatchEnded
    : true;

  // Live countdown ticker for multiplayer turn clock
  const [liveTurnSecLeft, setLiveTurnSecLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!isLiveServerBoard || !contestScrabbleState?.turnDeadlineAt) {
      setLiveTurnSecLeft(null);
      return;
    }
    const updateTick = () => {
      const diff = Math.max(
        0,
        Math.ceil(((contestScrabbleState.turnDeadlineAt || 0) - Date.now()) / 1000)
      );
      setLiveTurnSecLeft(diff);
    };
    updateTick();
    const timer = setInterval(updateTick, 500);
    return () => clearInterval(timer);
  }, [isLiveServerBoard, contestScrabbleState?.turnDeadlineAt]);

  // Trigger popups and spoken cues on multiplayer turn transitions
  const lastObservedLiveTurnRef = useRef<number>(-1);
  const lastObservedLiveMoveIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isLiveServerBoard || !contestScrabbleState) return;
    const latestMove = contestScrabbleState.moveHistory?.[0] || null;
    const turnNum = contestScrabbleState.turnNumber;
    const myTurnNow = contestScrabbleState.turnUserId === currentUserId;

    if (lastObservedLiveTurnRef.current === -1) {
      lastObservedLiveTurnRef.current = turnNum;
      lastObservedLiveMoveIdRef.current = latestMove?.id || null;
      if (myTurnNow) {
        showPopup('Your Turn!', 'turn', `${effectiveTurnSec}s to play`);
        speakGameCue('your_turn', voiceOn);
      }
      return;
    }

    if (
      turnNum !== lastObservedLiveTurnRef.current ||
      (latestMove && latestMove.id !== lastObservedLiveMoveIdRef.current)
    ) {
      lastObservedLiveTurnRef.current = turnNum;
      lastObservedLiveMoveIdRef.current = latestMove?.id || null;

      if (latestMove?.timedOut) {
        const wasMe = latestMove.userId === currentUserId;
        showPopup(
          wasMe ? "Time's Up! -1 pt" : `${opponentName.split(' ')[0]} Timed Out! -1 pt`,
          'timeout',
          myTurnNow ? 'Your Turn!' : `${opponentName.split(' ')[0]}'s Turn`
        );
        speakGameCue(wasMe ? 'timeout' : 'your_turn', voiceOn);
      } else if (latestMove?.type === 'play' && latestMove.userId === currentUserId) {
        const cheer = pickPositiveCheerCue(latestMove.points);
        const label = cheer === 'wow' ? 'Wow!' : cheer === 'perfect' ? 'Perfect!' : 'Well done!';
        showPopup(`${label} +${latestMove.points} pts`, 'cheer', `${opponentName.split(' ')[0]}'s Turn`);
        speakGameCue(cheer, voiceOn);
      } else if (myTurnNow) {
        showPopup('Your Turn!', 'turn', `${effectiveTurnSec}s on the clock`);
        speakGameCue('your_turn', voiceOn);
      } else {
        showPopup(`${opponentName.split(' ')[0]}'s Turn`, 'bot');
      }
    }
  }, [
    isLiveServerBoard,
    contestScrabbleState?.turnNumber,
    contestScrabbleState?.turnUserId,
    contestScrabbleState?.moveHistory,
    currentUserId,
    opponentName,
    effectiveTurnSec,
    voiceOn,
    showPopup,
  ]);

  // Helper to conclude Vs Computer match
  const finishBotMatch = useCallback(
    (
      finalPlayerScore: number,
      finalBotScore: number,
      pRack: ScrabbleTile[],
      bRack: ScrabbleTile[],
      wordsCount: number
    ) => {
      const deltas = computeEndOfGameRackDelta({
        [currentUserId]: pRack,
        computer_bot: bRack,
      });
      const adjustedPlayer = Math.max(0, finalPlayerScore + (deltas[currentUserId] || 0));
      const adjustedBot = Math.max(0, finalBotScore + (deltas.computer_bot || 0));
      const winner: 'player' | 'bot' | 'draw' =
        adjustedPlayer > adjustedBot ? 'player' : adjustedBot > adjustedPlayer ? 'bot' : 'draw';

      setLocalScore(adjustedPlayer);
      setBotScore(adjustedBot);
      setBotMatchEnded({
        myScore: adjustedPlayer,
        botScore: adjustedBot,
        winner,
      });

      if (winner === 'player') speakGameCue('win', voiceOn);
      else if (winner === 'bot') speakGameCue('lose', voiceOn);
      else speakGameCue('draw', voiceOn);

      onBotMatchFinished?.({
        myScore: adjustedPlayer,
        botScore: adjustedBot,
        won: winner === 'player',
        draw: winner === 'draw',
        wordsCount,
      });
    },
    [currentUserId, voiceOn, onBotMatchFinished]
  );

  // Per-turn timer for Vs Computer (Player turn)
  useEffect(() => {
    if (!isBotMode || disabled || botMatchEnded || botTurnSide !== 'player') return;
    setBotTurnSecLeft(effectiveTurnSec);

    const interval = setInterval(() => {
      setBotTurnSecLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          // Timeout: deduct 1 point & pass turn to Computer
          setPlacements([]);
          setSelectedRackTileId(null);
          const penalizedScore = Math.max(0, localScore - 1);
          const nextPasses = botPassStreak + 1;
          setLocalScore(penalizedScore);
          setBotPassStreak(nextPasses);
          setLocalMoves((m) =>
            [
              {
                id: `mv_to_${Date.now()}`,
                userId: currentUserId,
                playerName: currentUserName,
                type: 'pass' as const,
                points: -1,
                timedOut: true,
                wordsFormed: [],
                createdAt: Date.now(),
              },
              ...m,
            ].slice(0, 20)
          );
          speakGameCue('timeout', voiceOn);
          showPopup("Time's Up! -1 pt", 'timeout', "Computer's Turn");
          if (nextPasses >= 4) {
            finishBotMatch(penalizedScore, botScore, localRack, botRack, localWordsCount);
          } else {
            setBotTurnSide('bot');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [
    isBotMode,
    disabled,
    botMatchEnded,
    botTurnSide,
    effectiveTurnSec,
    localScore,
    botScore,
    botPassStreak,
    localRack,
    botRack,
    localWordsCount,
    currentUserId,
    currentUserName,
    voiceOn,
    showPopup,
    finishBotMatch,
  ]);

  // Computer automated real-time turn execution
  useEffect(() => {
    if (!isBotMode || disabled || botMatchEnded || botTurnSide !== 'bot') return;

    const thinkingTimer = setTimeout(() => {
      const botPlacements = findBestBotScrabbleMove(localBoard, botRack, 'computer_bot');

      if (botPlacements && botPlacements.length > 0) {
        const res = validateAndScoreScrabbleMove(localBoard, botPlacements, 'computer_bot');
        if (res.valid && res.nextBoard) {
          const usedIds = new Set(botPlacements.map((p) => p.tile.id));
          const keptBotRack = botRack.filter((t) => !usedIds.has(t.id));
          const { drawn, remainingBag } = drawScrabbleTiles(
            localBag,
            Math.max(0, 7 - keptBotRack.length)
          );
          const nextBotRack = [...keptBotRack, ...drawn];
          const nextBotScore = botScore + res.totalPoints;

          setLocalBoard(res.nextBoard);
          setBotRack(nextBotRack);
          setLocalBag(remainingBag);
          setBotScore(nextBotScore);
          setBotPassStreak(0);
          setLocalMoves((m) =>
            [
              {
                id: `mv_bot_${Date.now()}`,
                userId: 'computer_bot',
                playerName: 'Computer',
                type: 'play' as const,
                points: res.totalPoints,
                wordsFormed: res.wordsFormed,
                createdAt: Date.now(),
              },
              ...m,
            ].slice(0, 20)
          );
          setFeedbackBanner({
            kind: 'info',
            text: `Computer played ${res.wordsFormed.map((w) => w.word).join(', ')} (+${res.totalPoints} pts)`,
          });

          if (nextBotRack.length === 0 && remainingBag.length === 0) {
            finishBotMatch(localScore, nextBotScore, localRack, nextBotRack, localWordsCount);
            return;
          }

          setBotTurnSide('player');
          showPopup('Your Turn!', 'turn', `Computer scored +${res.totalPoints} pts`);
          speakGameCue('your_turn', voiceOn);
          return;
        }
      }

      // No word found: swap up to 3 tiles if bag has tiles, else pass
      if (localBag.length > 0 && botRack.length > 0) {
        const swapIds = pickBotTilesToSwap(botRack, 3);
        const swapSet = new Set(swapIds);
        const returned = botRack.filter((t) => swapSet.has(t.id));
        const kept = botRack.filter((t) => !swapSet.has(t.id));
        const { newTiles, nextBag } = swapScrabbleTilesInBag(
          localBag,
          returned,
          `${seed}_bot_${Date.now()}`
        );
        const nextPasses = botPassStreak + 1;
        setBotRack([...kept, ...newTiles]);
        setLocalBag(nextBag);
        setBotPassStreak(nextPasses);
        setLocalMoves((m) =>
          [
            {
              id: `mv_bot_swap_${Date.now()}`,
              userId: 'computer_bot',
              playerName: 'Computer',
              type: 'swap' as const,
              points: 0,
              swappedCount: returned.length,
              wordsFormed: [],
              createdAt: Date.now(),
            },
            ...m,
          ].slice(0, 20)
        );
        if (nextPasses >= 4) {
          finishBotMatch(localScore, botScore, localRack, [...kept, ...newTiles], localWordsCount);
          return;
        }
        setBotTurnSide('player');
        showPopup('Your Turn!', 'turn', 'Computer swapped tiles');
        speakGameCue('your_turn', voiceOn);
      } else {
        const nextPasses = botPassStreak + 1;
        setBotPassStreak(nextPasses);
        setLocalMoves((m) =>
          [
            {
              id: `mv_bot_pass_${Date.now()}`,
              userId: 'computer_bot',
              playerName: 'Computer',
              type: 'pass' as const,
              points: 0,
              wordsFormed: [],
              createdAt: Date.now(),
            },
            ...m,
          ].slice(0, 20)
        );
        if (nextPasses >= 4) {
          finishBotMatch(localScore, botScore, localRack, botRack, localWordsCount);
          return;
        }
        setBotTurnSide('player');
        showPopup('Your Turn!', 'turn', 'Computer passed turn');
        speakGameCue('your_turn', voiceOn);
      }
    }, 1250);

    return () => clearTimeout(thinkingTimer);
  }, [
    isBotMode,
    disabled,
    botMatchEnded,
    botTurnSide,
    localBoard,
    botRack,
    localBag,
    botScore,
    localScore,
    localRack,
    localWordsCount,
    botPassStreak,
    seed,
    voiceOn,
    showPopup,
    finishBotMatch,
  ]);

  // Keep visual rack ordering synced
  useEffect(() => {
    setRackOrderIds((prev) => {
      const currentIds = new Set(activeRack.map((t) => t.id));
      const kept = prev.filter((id) => currentIds.has(id));
      const missing = activeRack
        .map((t) => t.id)
        .filter((id) => !kept.includes(id));
      return [...kept, ...missing];
    });
    setPlacements((prev) =>
      prev.filter((p) => activeRack.some((t) => t.id === p.tile.id))
    );
  }, [activeRack]);

  const orderedRack = useMemo(() => {
    const map = new Map<string, ScrabbleTile>();
    activeRack.forEach((t) => map.set(t.id, t));
    const list: ScrabbleTile[] = [];
    rackOrderIds.forEach((id) => {
      const found = map.get(id);
      if (found) list.push(found);
    });
    activeRack.forEach((t) => {
      if (!rackOrderIds.includes(t.id)) list.push(t);
    });
    return list;
  }, [activeRack, rackOrderIds]);

  const placedTileIds = useMemo(
    () => new Set(placements.map((p) => p.tile.id)),
    [placements]
  );

  // Wildcard modal & Swap modal & Lexicon modal state
  const [pendingWildcardTarget, setPendingWildcardTarget] = useState<{
    tile: ScrabbleTile;
    row: number;
    col: number;
  } | null>(null);

  const [showSwapModal, setShowSwapModal] = useState(false);
  const [swapSelectedIds, setSwapSelectedIds] = useState<Set<string>>(new Set());

  const [showLexicon, setShowLexicon] = useState(false);
  const [lexiconQuery, setLexiconQuery] = useState('');
  const lexiconEntries = useMemo(() => getRadiographyLexiconEntries(), []);
  const filteredLexicon = useMemo(() => {
    const q = lexiconQuery.trim().toLowerCase();
    if (!q) return lexiconEntries.slice(0, 60);
    return lexiconEntries
      .filter(
        (e) =>
          e.word.toLowerCase().includes(q) ||
          e.meaning.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [lexiconEntries, lexiconQuery]);

  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const liveValidation: MoveValidationResult | null = useMemo(() => {
    if (placements.length === 0) return null;
    return validateAndScoreScrabbleMove(activeBoard, placements, currentUserId);
  }, [activeBoard, placements, currentUserId]);

  const placeTileAtCell = (tile: ScrabbleTile, row: number, col: number) => {
    if (disabled || !isMyTurn) return;
    if (activeBoard[row]?.[col]) return;
    if (placements.some((p) => p.row === row && p.col === col)) return;

    setFeedbackBanner(null);

    if (tile.letter === '?' && !tile.assignedLetter) {
      setPendingWildcardTarget({ tile, row, col });
      return;
    }

    setPlacements((prev) => [
      ...prev.filter((p) => p.tile.id !== tile.id),
      { row, col, tile, assignedLetter: tile.assignedLetter },
    ]);
    setSelectedRackTileId(null);
    setDraggedTileId(null);
  };

  const handleCellClick = (row: number, col: number) => {
    if (disabled) return;
    const tentativeIdx = placements.findIndex((p) => p.row === row && p.col === col);
    if (tentativeIdx !== -1) {
      const next = [...placements];
      next.splice(tentativeIdx, 1);
      setPlacements(next);
      setSelectedRackTileId(null);
      return;
    }

    if (activeBoard[row]?.[col]) return;

    if (!isMyTurn) {
      setFeedbackBanner({
        kind: 'info',
        text: isBotMode
          ? 'Computer is taking its turn...'
          : `Wait for ${opponentName}'s turn.`,
      });
      return;
    }

    if (selectedRackTileId) {
      const tile = orderedRack.find((t) => t.id === selectedRackTileId);
      if (tile && !placedTileIds.has(tile.id)) {
        placeTileAtCell(tile, row, col);
      }
    }
  };

  const handleRecallAll = () => {
    setPlacements([]);
    setSelectedRackTileId(null);
    setFeedbackBanner(null);
  };

  const handleShuffleRack = () => {
    const ids = [...orderedRack.map((t) => t.id)];
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setRackOrderIds(ids);
  };

  const handleSubmitMove = () => {
    if (disabled || placements.length === 0 || !isMyTurn) return;

    const check = validateAndScoreScrabbleMove(activeBoard, placements, currentUserId);
    if (!check.valid || !check.nextBoard) {
      setFeedbackBanner({
        kind: 'error',
        text: check.error || 'Invalid move.',
      });
      return;
    }

    if (isLiveServerBoard) {
      onContestPlayMove?.(placements);
      setPlacements([]);
      setSelectedRackTileId(null);
      return;
    }

    // Apply Solo / Vs Computer / Async move locally
    const usedIds = new Set(placements.map((p) => p.tile.id));
    const keptRack = localRack.filter((t) => !usedIds.has(t.id));
    const drawNeeded = Math.max(0, 7 - keptRack.length);
    const { drawn, remainingBag } = drawScrabbleTiles(localBag, drawNeeded);
    const nextRack = [...keptRack, ...drawn];
    const nextScore = localScore + check.totalPoints;
    const nextWordsCount = localWordsCount + check.wordsFormed.length;

    const newMoveRecord: ScrabbleMoveRecord = {
      id: `mv_${Date.now()}`,
      userId: currentUserId,
      playerName: currentUserName,
      type: 'play',
      points: check.totalPoints,
      wordsFormed: check.wordsFormed,
      createdAt: Date.now(),
    };

    setLocalBoard(check.nextBoard);
    setLocalRack(nextRack);
    setLocalBag(remainingBag);
    setLocalScore(nextScore);
    setLocalWordsCount(nextWordsCount);
    setBotPassStreak(0);
    setLocalMoves((prev) => [newMoveRecord, ...prev].slice(0, 20));
    setPlacements([]);
    setSelectedRackTileId(null);

    const cheer = pickPositiveCheerCue(check.totalPoints);
    const cheerWord = cheer === 'wow' ? 'Wow!' : cheer === 'perfect' ? 'Perfect!' : 'Well done!';
    speakGameCue(cheer, voiceOn);

    const wordsSummary = check.wordsFormed
      .map((w) => `${w.word} (+${w.points})`)
      .join(' · ');
    setFeedbackBanner({
      kind: 'success',
      text: `${wordsSummary}${check.radBonusPoints > 0 ? ' · Rad Bonus!' : ''}${check.bingoBonus > 0 ? ' · +50 Full Rack!' : ''}`,
    });

    onSoloMoveScored?.({
      totalPoints: check.totalPoints,
      wordsFormed: check.wordsFormed,
    });
    onAsyncScoreChange?.(nextScore, nextWordsCount);

    if (isBotMode) {
      if (nextRack.length === 0 && remainingBag.length === 0) {
        finishBotMatch(nextScore, botScore, nextRack, botRack, nextWordsCount);
        return;
      }
      showPopup(`${cheerWord} +${check.totalPoints} pts`, 'cheer', "Computer's Turn");
      setBotTurnSide('bot');
    } else {
      showPopup(`${cheerWord} +${check.totalPoints} pts`, 'cheer');
    }
  };

  const handleConfirmSwap = () => {
    const ids = Array.from(swapSelectedIds);
    if (ids.length === 0 || bagCount === 0 || !isMyTurn) return;

    if (isLiveServerBoard) {
      onContestSwapTiles?.(ids);
      setShowSwapModal(false);
      setSwapSelectedIds(new Set());
      setPlacements([]);
      return;
    }

    const toReturn = localRack.filter((t) => swapSelectedIds.has(t.id));
    const kept = localRack.filter((t) => !swapSelectedIds.has(t.id));
    const { newTiles, nextBag } = swapScrabbleTilesInBag(
      localBag,
      toReturn,
      `${seed}_${swapUsedCount}`
    );
    const nextRack = [...kept, ...newTiles];
    setLocalRack(nextRack);
    setLocalBag(nextBag);
    setSwapUsedCount((n) => n + 1);
    setShowSwapModal(false);
    setSwapSelectedIds(new Set());
    setPlacements([]);
    setFeedbackBanner({
      kind: 'info',
      text: `Swapped ${toReturn.length} tile${toReturn.length > 1 ? 's' : ''}.`,
    });

    if (isBotMode) {
      const nextPasses = botPassStreak + 1;
      setBotPassStreak(nextPasses);
      if (nextPasses >= 4) {
        finishBotMatch(localScore, botScore, nextRack, botRack, localWordsCount);
        return;
      }
      showPopup("Computer's Turn", 'bot');
      setBotTurnSide('bot');
    }
  };

  const handlePassLocalTurn = () => {
    if (isLiveServerBoard) {
      onContestPassTurn?.();
      return;
    }
    if (!isBotMode || !isMyTurn) return;
    setPlacements([]);
    setSelectedRackTileId(null);
    const nextPasses = botPassStreak + 1;
    setBotPassStreak(nextPasses);
    setLocalMoves((m) =>
      [
        {
          id: `mv_pass_${Date.now()}`,
          userId: currentUserId,
          playerName: currentUserName,
          type: 'pass' as const,
          points: 0,
          wordsFormed: [],
          createdAt: Date.now(),
        },
        ...m,
      ].slice(0, 20)
    );
    if (nextPasses >= 4) {
      finishBotMatch(localScore, botScore, localRack, botRack, localWordsCount);
      return;
    }
    showPopup("Computer's Turn", 'bot');
    setBotTurnSide('bot');
  };

  const handleResetLocalBoard = () => {
    if (isLiveServerBoard) return;
    const fullBag = createSeededTileBag(`${seed}_${Date.now()}`);
    const { drawn, remainingBag } = drawScrabbleTiles(fullBag, 7);
    let finalBag = remainingBag;
    let initialBot: ScrabbleTile[] = [];
    if (isBotMode) {
      const bDraw = drawScrabbleTiles(remainingBag, 7);
      initialBot = bDraw.drawn;
      finalBag = bDraw.remainingBag;
    }
    setLocalBoard(createEmptyScrabbleBoard());
    setLocalRack(drawn);
    setBotRack(initialBot);
    setLocalBag(finalBag);
    setLocalScore(0);
    setBotScore(0);
    setLocalWordsCount(0);
    setLocalMoves([]);
    setBotTurnSide('player');
    setBotTurnSecLeft(effectiveTurnSec);
    setBotPassStreak(0);
    setBotMatchEnded(null);
    setPlacements([]);
    setSelectedRackTileId(null);
    setFeedbackBanner(null);
    if (isBotMode) {
      showPopup('Your Turn!', 'turn', `${effectiveTurnSec}s to play`);
      speakGameCue('your_turn', voiceOn);
    }
  };

  const displayTurnClock = isLiveServerBoard
    ? liveTurnSecLeft
    : isBotMode && botTurnSide === 'player' && !botMatchEnded
    ? botTurnSecLeft
    : null;

  return (
    <div className="space-y-2 select-none text-left relative">
      {/* Compact Vs Computer Scoreboard Strip */}
      {isBotMode && (
        <div className="px-3 py-2 rounded-2xl bg-gradient-to-r from-[#002147] to-[#0A3266] text-white grid grid-cols-2 gap-2 shadow-sm">
          <div
            className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
              botTurnSide === 'player' && !botMatchEnded
                ? 'bg-white/15 border-[#f59e0b]'
                : 'bg-white/8 border-white/10'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-slate-200 truncate">{currentUserName}</div>
              {botTurnSide === 'player' && !botMatchEnded && (
                <div className="text-[9px] font-black text-[#f59e0b] uppercase leading-tight">Your Turn</div>
              )}
            </div>
            <div className="text-base font-black tabular-nums text-[#f59e0b] shrink-0">
              {localScore}
            </div>
          </div>

          <div
            className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
              botTurnSide === 'bot' && !botMatchEnded
                ? 'bg-white/15 border-emerald-400'
                : 'bg-white/8 border-white/10'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-slate-200 truncate inline-flex items-center gap-1">
                <Cpu className="w-3 h-3 text-emerald-300 shrink-0" />
                <span>Computer</span>
              </div>
              {botTurnSide === 'bot' && !botMatchEnded && (
                <div className="text-[9px] font-black text-emerald-300 uppercase leading-tight">Playing...</div>
              )}
            </div>
            <div className="text-base font-black tabular-nums text-white shrink-0">
              {botScore}
            </div>
          </div>
        </div>
      )}

      {/* Vs Computer Match End Banner */}
      {isBotMode && botMatchEnded && (
        <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-2.5 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-[#002147] text-[#f59e0b] flex items-center justify-center mx-auto">
            <Trophy className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            {botMatchEnded.winner === 'player'
              ? 'You Win!'
              : botMatchEnded.winner === 'bot'
              ? 'Computer Won'
              : "It's a Draw!"}
          </h3>
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            You: {botMatchEnded.myScore} pts · Computer: {botMatchEnded.botScore} pts
          </p>
          <button
            type="button"
            onClick={handleResetLocalBoard}
            className="px-5 py-2 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Play Again</span>
          </button>
        </div>
      )}

      {/* Turn / Cheer Floating Pop-up */}
      {turnPopup && (
        <div
          key={turnPopup.id}
          className={`px-3.5 py-2 rounded-xl shadow-md border flex items-center justify-between gap-2 text-xs font-black transition-all ${
            turnPopup.tone === 'cheer'
              ? 'bg-emerald-500 text-white border-emerald-400'
              : turnPopup.tone === 'timeout'
              ? 'bg-rose-600 text-white border-rose-500'
              : turnPopup.tone === 'turn'
              ? 'bg-[#f59e0b] text-[#002147] border-amber-400'
              : 'bg-[#002147] text-white border-slate-700'
          }`}
        >
          <span className="text-xs sm:text-sm">{turnPopup.title}</span>
          {turnPopup.subtitle && (
            <span className="text-[11px] font-bold opacity-90">{turnPopup.subtitle}</span>
          )}
        </div>
      )}

      {/* Slim Single-Row Board Strip */}
      <div className="px-2.5 py-1.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1.5 shadow-2xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/12 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold shrink-0">
            <PackageOpen className="w-3 h-3" />
            <span>{bagCount}</span>
          </span>

          {isLiveServerBoard || isBotMode ? (
            <span
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-extrabold tabular-nums truncate ${
                isMyTurn
                  ? displayTurnClock !== null && displayTurnClock <= 10
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-emerald-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {isMyTurn
                  ? `Your Turn${displayTurnClock !== null ? ` · ${displayTurnClock}s` : ''}`
                  : isBotMode
                  ? 'Computer...'
                  : `${opponentName.split(' ')[0]}'s Turn`}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#002147] dark:text-[#38BDF8] text-[11px] font-extrabold tabular-nums">
              <Sparkles className="w-3 h-3 text-[#f59e0b]" />
              <span>{localScore} pts</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleToggleVoice}
            title={voiceOn ? 'Mute voice cheers' : 'Turn on voice cheers'}
            className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
              voiceOn
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
          >
            {voiceOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{voiceOn ? 'Voice' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLexicon(true)}
            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Words</span>
          </button>

          {!isLiveServerBoard && (
            <button
              type="button"
              onClick={handleResetLocalBoard}
              title="New board"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Reset board"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive 11x11 Scramble Board */}
      <div className="p-2 sm:p-3 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-sm">
        <div
          className="grid gap-1 mx-auto max-w-[520px]"
          style={{ gridTemplateColumns: `repeat(${SCRABBLE_BOARD_SIZE}, minmax(0, 1fr))` }}
        >
          {activeBoard.map((rowArr, r) =>
            rowArr.map((committedCell, c) => {
              const tentative = placements.find((p) => p.row === r && p.col === c);
              const mult = getCellMultiplier(r, c);
              const multStyle = MULTIPLIER_STYLES[mult];

              if (committedCell) {
                return (
                  <div
                    key={`${r}_${c}`}
                    className="aspect-square rounded-lg bg-[#f5e6c8] dark:bg-amber-200 text-[#1e1b18] border border-amber-500/70 border-b-2 flex items-center justify-center relative font-black shadow-2xs"
                  >
                    <span className="text-xs sm:text-sm leading-none">
                      {committedCell.letter}
                    </span>
                    <span className="absolute bottom-[1px] right-[2px] text-[7px] sm:text-[8px] font-bold opacity-75 leading-none">
                      {committedCell.isBlank ? '★' : committedCell.points}
                    </span>
                  </div>
                );
              }

              if (tentative) {
                const displayChar =
                  tentative.tile.letter === '?'
                    ? tentative.assignedLetter || '?'
                    : tentative.tile.letter;
                return (
                  <button
                    key={`${r}_${c}`}
                    type="button"
                    onClick={() => handleCellClick(r, c)}
                    title="Tap to return tile"
                    className="aspect-square rounded-lg bg-amber-400 text-[#002147] border-2 border-white dark:border-amber-200 ring-2 ring-amber-500 flex items-center justify-center relative font-black cursor-pointer shadow-md transition-transform hover:scale-105"
                  >
                    <span className="text-xs sm:text-sm leading-none">{displayChar}</span>
                    <span className="absolute bottom-[1px] right-[2px] text-[7px] sm:text-[8px] font-bold leading-none">
                      {tentative.tile.points}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={`${r}_${c}`}
                  type="button"
                  onClick={() => handleCellClick(r, c)}
                  onDragOver={(e) => {
                    e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/plain') || draggedTileId;
                    if (!id) return;
                    const tile = orderedRack.find((t) => t.id === id);
                    if (tile && !placedTileIds.has(tile.id)) {
                      placeTileAtCell(tile, r, c);
                    }
                  }}
                  className={`aspect-square rounded-lg border flex items-center justify-center text-[9px] sm:text-[10px] font-extrabold transition-all cursor-pointer ${
                    selectedRackTileId && isMyTurn
                      ? `${multStyle.className} hover:ring-2 hover:ring-amber-400`
                      : multStyle.className
                  }`}
                >
                  {multStyle.label}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Live Validation / Feedback */}
      {(liveValidation || feedbackBanner) && (
        <div
          className={`px-3.5 py-2 rounded-2xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
            liveValidation
              ? liveValidation.valid
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-300'
              : feedbackBanner?.kind === 'success'
              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : feedbackBanner?.kind === 'error'
              ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
              : 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-sky-300'
          }`}
        >
          {liveValidation ? (
            liveValidation.valid ? (
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {liveValidation.wordsFormed
                    .map((w) => `${w.word} (+${w.points})`)
                    .join(' · ')}
                  {liveValidation.radBonusPoints > 0 && ' · +50% Rad Bonus'}
                  {liveValidation.bingoBonus > 0 && ' · +50 Full Rack'}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{liveValidation.error}</span>
              </div>
            )
          ) : (
            <span>{feedbackBanner?.text}</span>
          )}
        </div>
      )}

      {/* Player's 7-Tile Rack + Actions */}
      <div className="p-3.5 sm:p-4 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
          {orderedRack.map((tile) => {
            const isPlaced = placedTileIds.has(tile.id);
            const isSelected = selectedRackTileId === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                disabled={isPlaced || disabled || Boolean(botMatchEnded)}
                draggable={!isPlaced && !disabled && !botMatchEnded}
                onDragStart={(e) => {
                  setDraggedTileId(tile.id);
                  e.dataTransfer.setData('text/plain', tile.id);
                }}
                onClick={() => {
                  if (isPlaced || disabled || botMatchEnded) return;
                  setSelectedRackTileId((cur) => (cur === tile.id ? null : tile.id));
                }}
                className={`w-11 h-12 sm:w-12 sm:h-13 rounded-xl font-black text-lg flex items-center justify-center relative transition-all ${
                  isPlaced
                    ? 'bg-slate-200 dark:bg-slate-800/50 text-transparent border border-dashed border-slate-300 dark:border-slate-700 cursor-default'
                    : isSelected
                    ? 'bg-amber-400 text-[#002147] border-2 border-[#002147] -translate-y-1 shadow-lg cursor-pointer'
                    : 'bg-[#f8ecd1] dark:bg-amber-100 text-[#1e1b18] border border-amber-500/70 border-b-4 shadow-sm hover:-translate-y-0.5 cursor-pointer'
                }`}
              >
                <span>{tile.letter}</span>
                {!isPlaced && (
                  <span className="absolute bottom-1 right-1.5 text-[9px] font-bold opacity-75 leading-none">
                    {tile.points}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Rack Action Bar */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleRecallAll}
            disabled={placements.length === 0 || disabled}
            className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-45 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Recall</span>
          </button>

          <button
            type="button"
            onClick={handleShuffleRack}
            disabled={disabled}
            className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSwapSelectedIds(new Set());
              setShowSwapModal(true);
            }}
            disabled={bagCount === 0 || disabled || !isMyTurn}
            className="px-3 py-2.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/30 disabled:opacity-45 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PackageOpen className="w-3.5 h-3.5" />
            <span>Swap ({bagCount})</span>
          </button>

          {(isLiveServerBoard || isBotMode) && (
            <button
              type="button"
              onClick={handlePassLocalTurn}
              disabled={disabled || !isMyTurn}
              className="px-3 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 disabled:opacity-45 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Pass</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSubmitMove}
            disabled={disabled || !isMyTurn || !liveValidation?.valid}
            className="col-span-2 sm:flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:from-slate-300 disabled:to-slate-400 dark:disabled:from-slate-800 dark:disabled:to-slate-800 disabled:text-slate-500 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {liveValidation?.valid
                ? `Play Word (+${liveValidation.totalPoints} pts)`
                : 'Play Word'}
            </span>
          </button>
        </div>
      </div>

      {/* Move History */}
      {moveHistory.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Recent Plays
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {moveHistory.slice(0, 6).map((mv) => (
              <div
                key={mv.id}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-slate-800 text-xs space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {mv.userId === currentUserId ? 'You' : mv.playerName}:{' '}
                    {mv.type === 'play'
                      ? mv.wordsFormed.map((w) => w.word).join(', ')
                      : mv.type === 'swap'
                      ? `Swapped ${mv.swappedCount || 0} tiles`
                      : mv.timedOut
                      ? 'Timed out'
                      : 'Passed turn'}
                  </span>
                  <span
                    className={`font-extrabold tabular-nums shrink-0 ${
                      mv.timedOut || mv.points < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {mv.type === 'play'
                      ? `+${mv.points} pts`
                      : mv.timedOut || mv.points < 0
                      ? `${mv.points} pt`
                      : '—'}
                  </span>
                </div>
                {mv.type === 'play' &&
                  mv.wordsFormed.some((w) => w.isRadiography && w.meaning) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {mv.wordsFormed
                        .filter((w) => w.isRadiography)
                        .map((w) => `${w.word}: ${w.meaning}`)
                        .join(' · ')}
                    </p>
                  )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* WILDCARD '?' LETTER MODAL */}
      {pendingWildcardTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
          onClick={() => setPendingWildcardTarget(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Pick Wildcard (?) Letter
              </h3>
              <button
                type="button"
                onClick={() => setPendingWildcardTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {ALPHABET.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    const target = pendingWildcardTarget;
                    setPendingWildcardTarget(null);
                    setPlacements((prev) => [
                      ...prev.filter((p) => p.tile.id !== target.tile.id),
                      {
                        row: target.row,
                        col: target.col,
                        tile: { ...target.tile, assignedLetter: ch },
                        assignedLetter: ch,
                      },
                    ]);
                    setSelectedRackTileId(null);
                  }}
                  className="py-2 rounded-lg bg-[#f8ecd1] hover:bg-amber-400 text-[#002147] font-black text-sm cursor-pointer transition-colors"
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SWAP TILES MODAL */}
      {showSwapModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
          onClick={() => setShowSwapModal(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Swap Tiles
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select tiles to trade ({bagCount} left in bag)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSwapModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {orderedRack.map((t) => {
                const picked = swapSelectedIds.has(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSwapSelectedIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(t.id)) next.delete(t.id);
                        else if (next.size < bagCount) next.add(t.id);
                        return next;
                      });
                    }}
                    className={`w-11 h-12 rounded-xl font-black text-lg flex items-center justify-center relative cursor-pointer transition-all ${
                      picked
                        ? 'bg-sky-500 text-white ring-2 ring-sky-300 -translate-y-0.5'
                        : 'bg-[#f8ecd1] text-[#1e1b18] border border-amber-500/60'
                    }`}
                  >
                    <span>{t.letter}</span>
                    <span className="absolute bottom-1 right-1.5 text-[9px] font-bold opacity-75">
                      {t.points}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSwapModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={swapSelectedIds.size === 0}
                onClick={handleConfirmSwap}
                className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-45 text-white text-xs font-extrabold cursor-pointer"
              >
                Swap {swapSelectedIds.size || ''}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RADIOGRAPHY WORD LIST MODAL */}
      {showLexicon && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
          onClick={() => setShowLexicon(false)}
        >
          <div
            className="w-full max-w-md max-h-[82vh] bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 flex flex-col gap-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-[#f59e0b]" />
                  <span>Radiography Word List</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Play any term below for +50% bonus points
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLexicon(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={lexiconQuery}
              onChange={(e) => setLexiconQuery(e.target.value)}
              placeholder="Search KVP, MRI, ALARA, thorax..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A2234] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:border-[#f59e0b]"
            />

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {filteredLexicon.map((entry) => (
                <div
                  key={entry.word}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-xs text-[#002147] dark:text-[#38BDF8]">
                      {entry.word}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      {entry.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                    {entry.meaning}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
