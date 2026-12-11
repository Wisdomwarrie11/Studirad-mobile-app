import React, { useState, useEffect } from 'react';
import {
  GameLevel,
  GameMode,
  generateContestCode,
} from '../../data/radiographicGameData';
import {
  createFirestoreContest,
  buildContestInviteUrl,
  buildWhatsAppInviteHref,
  buildEmailInviteHref,
  formatGameModeLabel,
  formatDurationCompact,
  sendDirectGameInviteFirestore,
} from '../../services/contestService';
import { contestSocket } from '../../services/contestSocketService';
import { useAuth } from '../../context/AuthContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import type { FirestoreContestRecord, RecentOpponentRecord } from '../../types/contest';
import {
  X,
  Copy,
  Check,
  MessageCircle,
  Mail,
  Swords,
  Clock,
  Users,
  Sparkles,
  ArrowRight,
  Hash,
  KeyRound,
  Minus,
  Plus,
  WifiOff,
  Phone,
  RotateCcw,
} from 'lucide-react';

interface ContestInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: { userId: string; fullName: string; role: string };
  initialMode?: GameMode;
  initialLevel?: GameLevel;
  initialDurationSec?: number;
  initialTurnDurationSec?: number;
  initialQuestionCount?: number;
  lockMode?: boolean;
  targetPlayer?: { userId: string; fullName: string; role: string; isOnline?: boolean } | null;
  recentOpponents?: RecentOpponentRecord[];
  onEnterArena: (contest: FirestoreContestRecord, joinAs: 'live' | 'async') => void;
  onJoinByCode: (code: string) => void;
}

const MODES: { id: GameMode; label: string }[] = [
  { id: 'word_scramble', label: 'Word Scramble' },
  { id: 'memory_match', label: 'Memory Match' },
  { id: 'true_false', label: 'True or False' },
];

const LEVELS: { id: GameLevel; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'difficult', label: 'Difficult' },
];

const QUESTION_COUNT_PRESETS: number[] = [5, 10, 15, 20, 30, 40];

const DURATION_PRESETS: { sec: number; label: string }[] = [
  { sec: 60, label: '1m' },
  { sec: 120, label: '2m' },
  { sec: 180, label: '3m' },
  { sec: 300, label: '5m' },
  { sec: 600, label: '10m' },
  { sec: 900, label: '15m' },
];

const TURN_DURATION_PRESETS: number[] = [20, 30, 45, 60, 90];

function getDefaultDurationFor(mode: GameMode, level: GameLevel, questionCount: number = 10): number {
  if (mode === 'memory_match') return level === 'difficult' ? 180 : 135;
  if (mode === 'word_scramble') return level === 'difficult' ? 300 : 240;
  if (mode === 'clinical_case') return Math.min(900, Math.max(150, questionCount * 18));
  if (mode === 'true_false') return Math.min(900, Math.max(60, questionCount * 8));
  return Math.min(900, Math.max(90, questionCount * 12));
}

export const ContestInviteModal: React.FC<ContestInviteModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  initialMode = 'word_scramble',
  initialLevel = 'easy',
  initialDurationSec,
  initialTurnDurationSec = 45,
  initialQuestionCount = 10,
  lockMode = false,
  targetPlayer = null,
  recentOpponents = [],
  onEnterArena,
  onJoinByCode,
}) => {
  const safeInitialMode: GameMode =
    initialMode === 'clinical_case' ? 'word_scramble' : initialMode;
  const isOnline = useOnlineStatus();
  const { currentUser: authUser, updateWhatsappPhone } = useAuth();
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [mode, setMode] = useState<GameMode>(safeInitialMode);
  const [level, setLevel] = useState<GameLevel>(initialLevel);
  const [questionCount, setQuestionCount] = useState<number>(
    Math.max(5, Math.min(40, Math.round(initialQuestionCount || 10)))
  );
  const [durationSec, setDurationSec] = useState<number>(
    initialDurationSec || getDefaultDurationFor(safeInitialMode, initialLevel, initialQuestionCount)
  );
  const [turnDurationSec, setTurnDurationSec] = useState<number>(
    Math.max(15, Math.min(180, Math.round(initialTurnDurationSec || 45)))
  );
  const [whatsappPhoneInput, setWhatsappPhoneInput] = useState<string>(
    authUser?.whatsappPhone || ''
  );
  const [contestType, setContestType] = useState<'live' | 'async'>('live');
  const [createdContest, setCreatedContest] = useState<FirestoreContestRecord | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const clampedQ = Math.max(5, Math.min(40, Math.round(initialQuestionCount || 10)));
      const nextMode: GameMode = initialMode === 'clinical_case' ? 'word_scramble' : initialMode;
      setTab('create');
      setMode(nextMode);
      setLevel(initialLevel);
      setQuestionCount(clampedQ);
      setDurationSec(
        typeof initialDurationSec === 'number' && initialDurationSec >= 30
          ? Math.min(900, initialDurationSec)
          : getDefaultDurationFor(nextMode, initialLevel, clampedQ)
      );
      setTurnDurationSec(
        Math.max(15, Math.min(180, Math.round(initialTurnDurationSec || 45)))
      );
      setWhatsappPhoneInput(authUser?.whatsappPhone || '');
      setContestType('live');
      setCreatedContest(null);
      setJoinCodeInput('');
      setErrorText(null);
    }
  }, [
    isOpen,
    initialMode,
    initialLevel,
    initialDurationSec,
    initialTurnDurationSec,
    initialQuestionCount,
    targetPlayer,
    authUser?.whatsappPhone,
  ]);

  if (!isOpen) return null;

  const adjustDuration = (delta: number) => {
    setDurationSec((prev) => Math.min(900, Math.max(30, prev + delta)));
  };

  const adjustQuestionCount = (delta: number) => {
    setQuestionCount((prev) => {
      const next = Math.min(40, Math.max(5, prev + delta));
      setDurationSec(getDefaultDurationFor(mode, level, next));
      return next;
    });
  };

  const handleSelectMode = (nextMode: GameMode) => {
    setMode(nextMode);
    setDurationSec(getDefaultDurationFor(nextMode, level, questionCount));
  };

  const handleSelectQuestionPreset = (count: number) => {
    const clamped = Math.min(40, Math.max(5, count));
    setQuestionCount(clamped);
    setDurationSec(getDefaultDurationFor(mode, level, clamped));
  };

  const handleCreate = async () => {
    if (!isOnline) {
      setErrorText('You are currently offline. Reconnect to the internet to invite or play with a friend.');
      return;
    }
    setErrorText(null);
    setIsCreating(true);
    try {
      const cleanPhone = whatsappPhoneInput.trim();
      if (cleanPhone && cleanPhone !== (authUser?.whatsappPhone || '').trim()) {
        updateWhatsappPhone(cleanPhone).catch(() => {});
      }

      const code = generateContestCode();
      const effectiveQuestionCount =
        mode === 'memory_match' || mode === 'word_scramble' ? undefined : questionCount;
      const effectiveTurnSec = mode === 'word_scramble' ? turnDurationSec : undefined;
      const record = await createFirestoreContest({
        roomCode: code,
        mode,
        level,
        contestType,
        durationSec,
        turnDurationSec: effectiveTurnSec,
        questionCount: effectiveQuestionCount,
        host: { ...currentUser, phone: cleanPhone || undefined },
        invitedUserId: targetPlayer?.userId,
        invitedName: targetPlayer?.fullName,
      });

      if (contestType === 'live' && targetPlayer?.userId) {
        contestSocket.sendDirectChallenge({
          targetUserId: targetPlayer.userId,
          roomCode: record.roomCode,
          mode: record.mode,
          level: record.level,
          seed: record.seed,
          questionCount: effectiveQuestionCount,
          durationSec: record.durationSec,
          turnDurationSec: effectiveTurnSec,
          phone: cleanPhone || undefined,
          userId: currentUser.userId,
          fullName: currentUser.fullName,
          role: currentUser.role,
        });
        await sendDirectGameInviteFirestore(targetPlayer.userId, {
          roomCode: record.roomCode,
          fromUserId: currentUser.userId,
          fromName: currentUser.fullName,
          fromRole: currentUser.role,
          mode: record.mode,
          level: record.level,
          durationSec: record.durationSec,
          turnDurationSec: effectiveTurnSec,
          questionCount: effectiveQuestionCount,
          isRematch: false,
        });
      }

      setCreatedContest(record);
    } catch (err: any) {
      setErrorText(err?.message || 'Could not create game invite right now.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleQuickRematchOpponent = async (opp: RecentOpponentRecord) => {
    if (!isOnline) {
      setErrorText('You are currently offline. Reconnect to play with a friend.');
      return;
    }
    setErrorText(null);
    setIsCreating(true);
    try {
      const cleanPhone = whatsappPhoneInput.trim();
      const targetMode = mode === 'clinical_case' ? 'word_scramble' : mode;
      const effectiveQuestionCount =
        targetMode === 'memory_match' || targetMode === 'word_scramble' ? undefined : questionCount;
      const effectiveTurnSec = targetMode === 'word_scramble' ? turnDurationSec : undefined;
      const code = generateContestCode();
      const record = await createFirestoreContest({
        roomCode: code,
        mode: targetMode,
        level,
        contestType: 'live',
        durationSec,
        turnDurationSec: effectiveTurnSec,
        questionCount: effectiveQuestionCount,
        host: { ...currentUser, phone: cleanPhone || undefined },
        invitedUserId: opp.opponentId,
        invitedName: opp.opponentName,
      });

      contestSocket.sendDirectChallenge({
        targetUserId: opp.opponentId,
        roomCode: record.roomCode,
        mode: record.mode,
        level: record.level,
        seed: record.seed,
        questionCount: effectiveQuestionCount,
        durationSec: record.durationSec,
        turnDurationSec: effectiveTurnSec,
        phone: cleanPhone || undefined,
        userId: currentUser.userId,
        fullName: currentUser.fullName,
        role: currentUser.role,
      });
      await sendDirectGameInviteFirestore(opp.opponentId, {
        roomCode: record.roomCode,
        fromUserId: currentUser.userId,
        fromName: currentUser.fullName,
        fromRole: currentUser.role,
        mode: record.mode,
        level: record.level,
        durationSec: record.durationSec,
        turnDurationSec: effectiveTurnSec,
        questionCount: effectiveQuestionCount,
        isRematch: true,
      });

      onEnterArena(record, 'live');
      onClose();
    } catch (err: any) {
      setErrorText(err?.message || 'Could not start match with friend.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {}
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setErrorText('You are currently offline. Reconnect to join a friend’s game.');
      return;
    }
    const cleaned = joinCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) {
      setErrorText('Enter the 6-character invite code your friend shared.');
      return;
    }
    onJoinByCode(cleaned);
    onClose();
  };

  const inviteUrl = createdContest ? buildContestInviteUrl(createdContest.roomCode) : '';
  const whatsappHref = createdContest
    ? buildWhatsAppInviteHref({
        roomCode: createdContest.roomCode,
        hostName: currentUser.fullName,
        mode: createdContest.mode,
        level: createdContest.level,
        contestType: createdContest.contestType,
        durationSec: createdContest.durationSec,
      })
    : '#';
  const emailHref = createdContest
    ? buildEmailInviteHref({
        roomCode: createdContest.roomCode,
        hostName: currentUser.fullName,
        mode: createdContest.mode,
        level: createdContest.level,
        contestType: createdContest.contestType,
        durationSec: createdContest.durationSec,
      })
    : '#';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contest-invite-modal-title"
    >
      <div className="w-full max-w-md my-auto rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-left">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-[#002147] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#f59e0b]/20 text-[#f59e0b] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="contest-invite-modal-title" className="text-base font-black truncate">
                {targetPlayer
                  ? `Invite ${targetPlayer.fullName}`
                  : lockMode
                  ? `${formatGameModeLabel(mode)} · With a Friend`
                  : 'Play with a Friend'}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Invite 1 friend · Code &amp; link expire in 15 mins
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
            aria-label="Close invite modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        {!createdContest && !targetPlayer && (
          <div className="px-4 pt-4">
            <div className="p-1 rounded-2xl bg-slate-100 dark:bg-[#161F30] grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => {
                  setTab('create');
                  setErrorText(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer min-h-[40px] ${
                  tab === 'create'
                    ? 'bg-[#002147] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Create Invite
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('join');
                  setErrorText(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer min-h-[40px] ${
                  tab === 'join'
                    ? 'bg-[#002147] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Join with Code
              </button>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-5 space-y-4">
          {!isOnline && (
            <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <WifiOff className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-black">You are currently offline</p>
                <p className="font-medium opacity-90">
                  Playing with friends is unavailable offline. Close this popup to keep playing Solo offline — your scores will sync automatically later.
                </p>
              </div>
            </div>
          )}

          {errorText && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs font-bold text-rose-600 dark:text-rose-300">
              {errorText}
            </div>
          )}

          {tab === 'join' && !createdContest ? (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Enter 6-Letter Invite Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. X7K9M2"
                    maxLength={10}
                    disabled={!isOnline}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-sm font-black tracking-widest uppercase text-slate-900 dark:text-white focus:outline-none focus:border-[#f59e0b] disabled:opacity-50"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={!isOnline}
                className="w-full py-3.5 rounded-2xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed min-h-[44px]"
              >
                <span>{isOnline ? 'Join Game' : 'Internet Required'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : !createdContest ? (
            <>
              {/* Quick Continue Playing with Recent Opponents (No New Code Needed) */}
              {!targetPlayer && recentOpponents.length > 0 && (
                <div className="space-y-2 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Continue Playing (No Code Needed)
                  </span>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {recentOpponents.slice(0, 4).map((opp) => (
                      <div
                        key={opp.opponentId}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {opp.opponentName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {opp.matchesPlayed} {opp.matchesPlayed === 1 ? 'match' : 'matches'} · Last: {formatGameModeLabel(opp.lastMode)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isCreating || !isOnline}
                          onClick={() => handleQuickRematchOpponent(opp)}
                          className="px-3 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] disabled:opacity-45 text-[#002147] text-[11px] font-black inline-flex items-center gap-1 cursor-pointer shrink-0 min-h-[34px]"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Play Again</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Select Game */}
              {!lockMode && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Choose Game
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectMode(m.id)}
                        className={`py-2.5 px-2 rounded-xl border text-xs font-extrabold text-center transition-all cursor-pointer min-h-[44px] ${
                          mode === m.id
                            ? 'bg-[#002147] text-white border-[#002147]'
                            : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#f59e0b]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Select Level */}
              <div className="space-y-1.5">
                <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Difficulty Level
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {LEVELS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setLevel(l.id)}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold text-center transition-all cursor-pointer min-h-[42px] ${
                        level === l.id
                          ? 'bg-[#f59e0b] text-[#002147] border-[#f59e0b]'
                          : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Number of Questions (max 40) */}
              {mode !== 'memory_match' && mode !== 'word_scramble' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5 text-[#f59e0b]" />
                      <span>Questions (Max 40)</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustQuestionCount(-1)}
                        disabled={questionCount <= 5}
                        className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                        aria-label="Decrease question count"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="min-w-[48px] text-center text-xs font-black tabular-nums text-slate-900 dark:text-white">
                        {questionCount} Qs
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQuestionCount(1)}
                        disabled={questionCount >= 40}
                        className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                        aria-label="Increase question count"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {QUESTION_COUNT_PRESETS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSelectQuestionPreset(q)}
                        className={`py-2 rounded-xl border text-xs font-extrabold text-center transition-colors cursor-pointer min-h-[38px] ${
                          questionCount === q
                            ? 'bg-[#002147] text-white border-[#002147]'
                            : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#f59e0b]'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Adjustable Game Timer (up to 15 min) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#f59e0b]" />
                    <span>Time Limit</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustDuration(-30)}
                      disabled={durationSec <= 30}
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      aria-label="Decrease time 30 seconds"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="min-w-[54px] text-center text-xs font-black tabular-nums text-slate-900 dark:text-white">
                      {formatDurationCompact(durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustDuration(30)}
                      disabled={durationSec >= 900}
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      aria-label="Increase time 30 seconds"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {DURATION_PRESETS.map((p) => (
                    <button
                      key={p.sec}
                      type="button"
                      onClick={() => setDurationSec(p.sec)}
                      className={`py-2 rounded-xl border text-xs font-extrabold text-center transition-colors cursor-pointer min-h-[38px] ${
                        durationSec === p.sec
                          ? 'bg-[#002147] text-white border-[#002147]'
                          : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#f59e0b]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrabble Max Turn Time (-1 pt if missed) */}
              {mode === 'word_scramble' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Turn Time
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      -1 pt if missed
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {TURN_DURATION_PRESETS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setTurnDurationSec(sec)}
                        className={`py-2 rounded-xl border text-xs font-extrabold text-center transition-colors cursor-pointer min-h-[38px] ${
                          turnDurationSec === sec
                            ? 'bg-[#002147] text-white border-[#002147]'
                            : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#f59e0b]'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional WhatsApp Number for Voice Call during game */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Your WhatsApp # (optional, to talk while playing)</span>
                </label>
                <input
                  type="tel"
                  value={whatsappPhoneInput}
                  onChange={(e) => setWhatsappPhoneInput(e.target.value)}
                  placeholder="+234 801 234 5678"
                  maxLength={30}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Plain-English Play Style */}
              <div className="space-y-1.5">
                <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  How do you want to play?
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setContestType('live')}
                    className={`p-3 rounded-2xl border text-left space-y-1 transition-all cursor-pointer ${
                      contestType === 'live'
                        ? 'bg-emerald-500/12 border-emerald-500 text-slate-900 dark:text-white'
                        : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <Users className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Play Together Now</span>
                    </div>
                    <p className="text-[11px] opacity-80 leading-snug">
                      Wait in the room together — starts right when your friend joins
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setContestType('async')}
                    className={`p-3 rounded-2xl border text-left space-y-1 transition-all cursor-pointer ${
                      contestType === 'async'
                        ? 'bg-amber-500/12 border-[#f59e0b] text-slate-900 dark:text-white'
                        : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <Clock className="w-4 h-4 text-[#f59e0b] shrink-0" />
                      <span>Play First &amp; Share</span>
                    </div>
                    <p className="text-[11px] opacity-80 leading-snug">
                      Play your round first, then send your link to beat your score
                    </p>
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={isCreating || !isOnline}
                onClick={handleCreate}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#002147] to-[#0A3266] hover:opacity-95 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed min-h-[48px]"
              >
                <Sparkles className="w-4 h-4 text-[#f59e0b]" />
                <span>
                  {!isOnline
                    ? 'Internet Required to Invite'
                    : isCreating
                    ? 'Creating Invite...'
                    : contestType === 'live'
                    ? 'Create Invite & Go to Waiting Room'
                    : 'Create Invite & Start Playing'}
                </span>
              </button>
            </>
          ) : (
            <div className="space-y-4">
              {/* Created Room Info */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {formatGameModeLabel(createdContest.mode)} · {createdContest.level.toUpperCase()} ·{' '}
                    {createdContest.questionCount ? `${createdContest.questionCount} Qs · ` : ''}
                    {formatDurationCompact(createdContest.durationSec)}
                  </span>
                  <span className="text-[11px] font-extrabold text-[#f59e0b] uppercase">
                    {createdContest.contestType === 'live' ? 'Play Together' : 'Beat My Score'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Invite Code (1 Friend Max · 15m Expiry)
                    </p>
                    <p className="text-2xl font-black tracking-widest text-slate-900 dark:text-white tabular-nums">
                      {createdContest.roomCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(createdContest.roomCode, 'code')}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                  >
                    {copiedType === 'code' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {createdContest.contestType === 'live'
                    ? 'Share this code or link with 1 friend (expires in 15 mins). Once you are both in the waiting room, the game starts automatically.'
                    : 'Play your round first, then share the link with 1 friend to try and beat your score (expires in 15 mins).'}
                </p>
              </div>

              {/* Share Buttons: Copy Link, WhatsApp, Email */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(inviteUrl, 'link')}
                  className="py-2.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 flex flex-col items-center justify-center gap-1 cursor-pointer min-h-[56px]"
                >
                  {copiedType === 'link' ? (
                    <Check className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Copy className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  )}
                  <span>{copiedType === 'link' ? 'Copied!' : 'Copy Link'}</span>
                </button>

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-2 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex flex-col items-center justify-center gap-1 min-h-[56px]"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={emailHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-2 rounded-xl bg-blue-500/12 hover:bg-blue-500/20 border border-blue-500/30 text-xs font-extrabold text-blue-700 dark:text-blue-300 flex flex-col items-center justify-center gap-1 min-h-[56px]"
                >
                  <Mail className="w-4 h-4" />
                  <span>Email</span>
                </a>
              </div>

              <button
                type="button"
                onClick={() => {
                  onEnterArena(createdContest, createdContest.contestType);
                  onClose();
                }}
                className="w-full py-3.5 rounded-2xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer min-h-[48px]"
              >
                <span>
                  {createdContest.contestType === 'live'
                    ? 'Go to Waiting Room'
                    : 'Start My Round'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
