import React, { useState, useEffect, useMemo } from 'react';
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
} from '../../data/scrabbleEngine';
import type { ScrabbleMoveRecord, ScrabblePublicState } from '../../types/contest';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
  PackageOpen,
  RotateCcw,
  Send,
  Shuffle,
  SkipForward,
  Sparkles,
  X,
  AlertCircle,
} from 'lucide-react';

interface ScrabbleBoardGameProps {
  mode: 'solo' | 'contest_live' | 'contest_async';
  seed: string;
  currentUserId: string;
  currentUserName: string;
  opponentName?: string;
  contestScrabbleState?: ScrabblePublicState;
  remainingSec?: number;
  disabled?: boolean;
  onSoloMoveScored?: (result: {
    totalPoints: number;
    wordsFormed: WordFormedScore[];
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

export const ScrabbleBoardGame: React.FC<ScrabbleBoardGameProps> = ({
  mode,
  seed,
  currentUserId,
  currentUserName,
  opponentName = 'Opponent',
  contestScrabbleState,
  disabled = false,
  onSoloMoveScored,
  onAsyncScoreChange,
  onContestPlayMove,
  onContestSwapTiles,
  onContestPassTurn,
}) => {
  const isLiveServerBoard = mode === 'contest_live' && Boolean(contestScrabbleState);

  // Local Solo / Seeded Async state
  const [localBoard, setLocalBoard] = useState<ScrabbleBoard>(() => createEmptyScrabbleBoard());
  const [localBag, setLocalBag] = useState<ScrabbleTile[]>([]);
  const [localRack, setLocalRack] = useState<ScrabbleTile[]>([]);
  const [localScore, setLocalScore] = useState(0);
  const [localWordsCount, setLocalWordsCount] = useState(0);
  const [localMoves, setLocalMoves] = useState<ScrabbleMoveRecord[]>([]);
  const [swapUsedCount, setSwapUsedCount] = useState(0);

  // Initialize or reset local board when seed changes in solo / async mode
  useEffect(() => {
    if (isLiveServerBoard) return;
    const fullBag = createSeededTileBag(seed);
    const { drawn, remainingBag } = drawScrabbleTiles(fullBag, 7);
    setLocalBoard(createEmptyScrabbleBoard());
    setLocalRack(drawn);
    setLocalBag(remainingBag);
    setLocalScore(0);
    setLocalWordsCount(0);
    setLocalMoves([]);
    setSwapUsedCount(0);
    setPlacements([]);
    setSelectedRackTileId(null);
  }, [seed, isLiveServerBoard]);

  // Resolved authoritative board, rack, bag count, turns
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
    : true;

  // Live countdown ticker for multiplayer turn clock
  const [turnSecLeft, setTurnSecLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!isLiveServerBoard || !contestScrabbleState?.turnDeadlineAt) {
      setTurnSecLeft(null);
      return;
    }
    const updateTick = () => {
      const diff = Math.max(
        0,
        Math.ceil(((contestScrabbleState.turnDeadlineAt || 0) - Date.now()) / 1000)
      );
      setTurnSecLeft(diff);
    };
    updateTick();
    const timer = setInterval(updateTick, 500);
    return () => clearInterval(timer);
  }, [isLiveServerBoard, contestScrabbleState?.turnDeadlineAt]);

  // Tentative tile placements on board before submitting
  const [placements, setPlacements] = useState<ScrabblePlacement[]>([]);
  const [selectedRackTileId, setSelectedRackTileId] = useState<string | null>(null);
  const [draggedTileId, setDraggedTileId] = useState<string | null>(null);
  const [rackOrderIds, setRackOrderIds] = useState<string[]>([]);

  // Keep local visual rack ordering synced with incoming rack tiles
  useEffect(() => {
    setRackOrderIds((prev) => {
      const currentIds = new Set(activeRack.map((t) => t.id));
      const kept = prev.filter((id) => currentIds.has(id));
      const missing = activeRack
        .map((t) => t.id)
        .filter((id) => !kept.includes(id));
      return [...kept, ...missing];
    });
    // Remove any tentative placements whose tiles are no longer in rack (e.g., after server accepted move)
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

  // Wildcard '?' letter picker modal
  const [pendingWildcardTarget, setPendingWildcardTarget] = useState<{
    tile: ScrabbleTile;
    row: number;
    col: number;
  } | null>(null);

  // Dip into Bag / Swap Tiles modal
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [swapSelectedIds, setSwapSelectedIds] = useState<Set<string>>(new Set());

  // Rad Lexicon Quick Reference Modal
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

  // Feedback banner for last play / error
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Live validation preview of tentative placements
  const liveValidation: MoveValidationResult | null = useMemo(() => {
    if (placements.length === 0) return null;
    return validateAndScoreScrabbleMove(activeBoard, placements, currentUserId);
  }, [activeBoard, placements, currentUserId]);

  const placeTileAtCell = (tile: ScrabbleTile, row: number, col: number) => {
    if (disabled || (isLiveServerBoard && !isMyTurn)) return;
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
      // Clicking an already placed tentative tile returns it to rack
      const next = [...placements];
      next.splice(tentativeIdx, 1);
      setPlacements(next);
      setSelectedRackTileId(null);
      return;
    }

    if (activeBoard[row]?.[col]) return;

    if (isLiveServerBoard && !isMyTurn) {
      setFeedbackBanner({
        kind: 'info',
        text: `Wait for ${opponentName}'s turn to place tiles on the shared board.`,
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
    if (disabled || placements.length === 0) return;
    if (isLiveServerBoard && !isMyTurn) return;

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
      setFeedbackBanner({
        kind: 'success',
        text: `Submitted ${check.wordsFormed.map((w) => w.word).join(', ')} (+${check.totalPoints} pts)!`,
      });
      return;
    }

    // Apply Solo / Seeded Async move locally
    const usedIds = new Set(placements.map((p) => p.tile.id));
    const keptRack = localRack.filter((t) => !usedIds.has(t.id));
    const drawNeeded = Math.max(0, 7 - keptRack.length);
    const { drawn, remainingBag } = drawScrabbleTiles(localBag, drawNeeded);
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
    setLocalRack([...keptRack, ...drawn]);
    setLocalBag(remainingBag);
    setLocalScore(nextScore);
    setLocalWordsCount(nextWordsCount);
    setLocalMoves((prev) => [newMoveRecord, ...prev].slice(0, 20));
    setPlacements([]);
    setSelectedRackTileId(null);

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
  };

  const handleConfirmSwap = () => {
    const ids = Array.from(swapSelectedIds);
    if (ids.length === 0 || bagCount === 0) return;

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
    setLocalRack([...kept, ...newTiles]);
    setLocalBag(nextBag);
    setSwapUsedCount((n) => n + 1);
    setShowSwapModal(false);
    setSwapSelectedIds(new Set());
    setPlacements([]);
    setFeedbackBanner({
      kind: 'info',
      text: `Dipped into tile bag and swapped ${toReturn.length} tile${toReturn.length > 1 ? 's' : ''}.`,
    });
  };

  const handleResetSoloBoard = () => {
    if (isLiveServerBoard) return;
    const fullBag = createSeededTileBag(`${seed}_${Date.now()}`);
    const { drawn, remainingBag } = drawScrabbleTiles(fullBag, 7);
    setLocalBoard(createEmptyScrabbleBoard());
    setLocalRack(drawn);
    setLocalBag(remainingBag);
    setLocalScore(0);
    setLocalWordsCount(0);
    setLocalMoves([]);
    setPlacements([]);
    setSelectedRackTileId(null);
    setFeedbackBanner(null);
  };

  return (
    <div className="space-y-3 select-none text-left">
      {/* Top Status Strip: Bag, Turn Timer, Lexicon */}
      <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-extrabold">
            <PackageOpen className="w-3.5 h-3.5" />
            <span>Bag: {bagCount}</span>
          </span>

          {isLiveServerBoard ? (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-extrabold ${
                isMyTurn
                  ? 'bg-emerald-500 text-white shadow-xs animate-pulse'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {isMyTurn ? 'Your Turn' : `${opponentName.split(' ')[0]}'s Turn`}
                {turnSecLeft !== null ? ` · ${turnSecLeft}s` : ''}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#002147] dark:text-[#38BDF8] text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>Board Score: {localScore} pts</span>
            </span>
          )}

          {isLiveServerBoard && (
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Opponent tiles: {contestScrabbleState!.opponentRackCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLexicon(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Rad Lexicon</span>
          </button>

          {!isLiveServerBoard && (
            <button
              type="button"
              onClick={handleResetSoloBoard}
              title="Start fresh board"
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Board</span>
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
                    title="Tap to return tile to rack"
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

      {/* Live Word Validation Preview / Move Feedback */}
      {(liveValidation || feedbackBanner) && (
        <div
          className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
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
                  {liveValidation.radBonusPoints > 0 && ' · +50% Rad Term Bonus'}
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
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            {selectedRackTileId
              ? 'Now tap an empty board square to place your letter'
              : 'Tap or drag a tile onto the board · Radiography terms earn +50% bonus!'}
          </span>
        </div>

        <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
          {orderedRack.map((tile) => {
            const isPlaced = placedTileIds.has(tile.id);
            const isSelected = selectedRackTileId === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                disabled={isPlaced || disabled}
                draggable={!isPlaced && !disabled}
                onDragStart={(e) => {
                  setDraggedTileId(tile.id);
                  e.dataTransfer.setData('text/plain', tile.id);
                }}
                onClick={() => {
                  if (isPlaced || disabled) return;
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
            disabled={bagCount === 0 || disabled || (isLiveServerBoard && !isMyTurn)}
            className="px-3 py-2.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/30 disabled:opacity-45 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PackageOpen className="w-3.5 h-3.5" />
            <span>Dip Bag ({bagCount})</span>
          </button>

          {isLiveServerBoard && (
            <button
              type="button"
              onClick={() => onContestPassTurn?.()}
              disabled={disabled || !isMyTurn}
              className="px-3 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 disabled:opacity-45 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Pass Turn</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSubmitMove}
            disabled={
              disabled ||
              (isLiveServerBoard && !isMyTurn) ||
              !liveValidation?.valid
            }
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

      {/* Move History & Clinical Definitions Feed */}
      {moveHistory.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Recent Plays &amp; Clinical Meanings
          </div>
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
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
                      : 'Passed turn'}
                  </span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                    {mv.type === 'play' ? `+${mv.points} pts` : '—'}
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
                Assign Wildcard (?) Letter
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

      {/* DIP INTO BAG (SWAP TILES) MODAL */}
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
                  Dip into Tile Bag
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select tiles to trade back ({bagCount} tiles left in bag)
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
                Swap {swapSelectedIds.size || ''} Tile{swapSelectedIds.size === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RADIOGRAPHY LEXICON MODAL */}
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
                  <span>Radiography Abbreviations &amp; Lexicon</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Play any term below for a +50% clinical score bonus!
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
              placeholder="Search KVP, MRI, ALARA, FOOSH, thorax..."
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
