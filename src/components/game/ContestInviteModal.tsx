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
} from '../../services/contestService';
import { contestSocket } from '../../services/contestSocketService';
import type { FirestoreContestRecord } from '../../types/contest';
import {
  X,
  Copy,
  Check,
  MessageCircle,
  Mail,
  Swords,
  Clock,
  Radio,
  Sparkles,
  ArrowRight,
  KeyRound,
  Minus,
  Plus,
} from 'lucide-react';

interface ContestInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: { userId: string; fullName: string; role: string };
  initialMode?: GameMode;
  initialLevel?: GameLevel;
  initialDurationSec?: number;
  lockMode?: boolean;
  targetPlayer?: { userId: string; fullName: string; role: string; isOnline?: boolean } | null;
  onEnterArena: (contest: FirestoreContestRecord, joinAs: 'live' | 'async') => void;
  onJoinByCode: (code: string) => void;
}

const MODES: { id: GameMode; label: string }[] = [
  { id: 'fill_blank', label: 'Fill in the Blanks' },
  { id: 'word_scramble', label: 'Word Scramble' },
  { id: 'memory_match', label: 'Memory Match' },
  { id: 'true_false', label: 'True or False' },
];

const LEVELS: { id: GameLevel; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'difficult', label: 'Difficult' },
];

const DURATION_PRESETS: { sec: number; label: string }[] = [
  { sec: 45, label: '45s' },
  { sec: 60, label: '1m' },
  { sec: 90, label: '1.5m' },
  { sec: 120, label: '2m' },
  { sec: 180, label: '3m' },
  { sec: 300, label: '5m' },
];

function getDefaultDurationFor(mode: GameMode, level: GameLevel): number {
  if (mode === 'memory_match') return level === 'difficult' ? 135 : 105;
  if (mode === 'true_false') return 75;
  return 105;
}

export const ContestInviteModal: React.FC<ContestInviteModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  initialMode = 'fill_blank',
  initialLevel = 'easy',
  initialDurationSec,
  lockMode = false,
  targetPlayer = null,
  onEnterArena,
  onJoinByCode,
}) => {
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [mode, setMode] = useState<GameMode>(initialMode);
  const [level, setLevel] = useState<GameLevel>(initialLevel);
  const [durationSec, setDurationSec] = useState<number>(
    initialDurationSec || getDefaultDurationFor(initialMode, initialLevel)
  );
  const [contestType, setContestType] = useState<'live' | 'async'>('live');
  const [createdContest, setCreatedContest] = useState<FirestoreContestRecord | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab('create');
      setMode(initialMode);
      setLevel(initialLevel);
      setDurationSec(
        typeof initialDurationSec === 'number' && initialDurationSec >= 30
          ? initialDurationSec
          : getDefaultDurationFor(initialMode, initialLevel)
      );
      setContestType('live');
      setCreatedContest(null);
      setJoinCodeInput('');
      setErrorText(null);
    }
  }, [isOpen, initialMode, initialLevel, initialDurationSec, targetPlayer]);

  if (!isOpen) return null;

  const adjustDuration = (delta: number) => {
    setDurationSec((prev) => Math.min(600, Math.max(30, prev + delta)));
  };

  const handleCreate = async () => {
    setErrorText(null);
    setIsCreating(true);
    try {
      const code = generateContestCode();
      const record = await createFirestoreContest({
        roomCode: code,
        mode,
        level,
        contestType,
        durationSec,
        host: currentUser,
        invitedUserId: targetPlayer?.userId,
        invitedName: targetPlayer?.fullName,
      });

      if (contestType === 'live') {
        if (targetPlayer?.userId) {
          contestSocket.sendDirectChallenge({
            targetUserId: targetPlayer.userId,
            roomCode: record.roomCode,
            mode: record.mode,
            level: record.level,
            seed: record.seed,
            durationSec: record.durationSec,
            userId: currentUser.userId,
            fullName: currentUser.fullName,
            role: currentUser.role,
          });
        } else {
          contestSocket.createOrJoinRoom({
            action: 'create',
            roomCode: record.roomCode,
            mode: record.mode,
            level: record.level,
            seed: record.seed,
            questionIds: record.questionIds,
            deckId: record.deckId,
            durationSec: record.durationSec,
            userId: currentUser.userId,
            fullName: currentUser.fullName,
            role: currentUser.role,
          });
        }
      }

      setCreatedContest(record);
    } catch (err: any) {
      setErrorText(err?.message || 'Could not create contest room right now.');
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
    const cleaned = joinCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) {
      setErrorText('Enter a valid 6-character contest room code.');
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
                  ? `Challenge ${targetPlayer.fullName}`
                  : lockMode
                  ? `${formatGameModeLabel(mode)} Contest`
                  : 'Compete with Others'}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Live 1v1 duel or async challenge link
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
            aria-label="Close contest modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher if no specific targetPlayer and not yet created */}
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
                Create Challenge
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
                Join by Code
              </button>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-5 space-y-4">
          {errorText && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs font-bold text-rose-600 dark:text-rose-300">
              {errorText}
            </div>
          )}

          {tab === 'join' && !createdContest ? (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Contest Room Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. X7K9M2"
                    maxLength={10}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-sm font-black tracking-widest uppercase text-slate-900 dark:text-white focus:outline-none focus:border-[#f59e0b]"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] font-black text-sm flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
              >
                <span>Join Contest</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : !createdContest ? (
            <>
              {/* Select Game (hidden if launched locked inside a specific game) */}
              {!lockMode && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Game
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMode(m.id)}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold text-left transition-all cursor-pointer min-h-[44px] ${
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
                  Difficulty Tier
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

              {/* Adjustable Challenge Timer */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#f59e0b]" />
                    <span>Match Duration</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustDuration(-15)}
                      disabled={durationSec <= 30}
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      aria-label="Decrease duration 15 seconds"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="min-w-[54px] text-center text-xs font-black tabular-nums text-slate-900 dark:text-white">
                      {formatDurationCompact(durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustDuration(15)}
                      disabled={durationSec >= 600}
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      aria-label="Increase duration 15 seconds"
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

              {/* Contest Format: Live vs Async */}
              <div className="space-y-1.5">
                <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Contest Format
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
                      <Radio className="w-4 h-4 text-emerald-500" />
                      <span>Live Duel</span>
                    </div>
                    <p className="text-[11px] opacity-80 leading-snug">
                      Play side by side in real time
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
                      <Clock className="w-4 h-4 text-[#f59e0b]" />
                      <span>Async Link</span>
                    </div>
                    <p className="text-[11px] opacity-80 leading-snug">
                      Play now & send link to beat
                    </p>
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={isCreating}
                onClick={handleCreate}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#002147] to-[#0A3266] hover:opacity-95 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50 min-h-[48px]"
              >
                <Sparkles className="w-4 h-4 text-[#f59e0b]" />
                <span>
                  {isCreating
                    ? 'Creating Room...'
                    : contestType === 'live'
                    ? 'Create Live Room & Invite'
                    : 'Create Challenge & Play Now'}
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
                    {formatDurationCompact(createdContest.durationSec)}
                  </span>
                  <span className="text-[11px] font-extrabold text-[#f59e0b] uppercase">
                    {createdContest.contestType === 'live' ? 'Live Room' : 'Async'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Room Code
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
                  Invite friends or colleagues—new guests can sign up and verify their email right from the link to accept.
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
                    ? 'Enter Waiting Room'
                    : 'Start My Round Now'}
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
