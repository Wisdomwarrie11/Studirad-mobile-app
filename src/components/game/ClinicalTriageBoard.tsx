import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { seededShuffle, ClinicalAvatarKey } from '../../data/radiographicGameData';
import { getPatientAvatarSrc } from '../../utils/patientAvatars';
import {
  AlertTriangle,
  CheckCircle2,
  GripVertical,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRound,
  X,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Zap,
} from 'lucide-react';

export type TriageBayId = 'pathology' | 'modality' | 'care';

export interface TriageCasePayload {
  id: string;
  category: string;
  patientName: string;
  patientAge: number;
  patientSex: 'male' | 'female';
  avatarKey?: ClinicalAvatarKey;
  presentation: string;
  pathologyOptions: string[];
  modalityOptions: string[];
  careOptions: string[];
  points: number;
}

export interface ClinicalTriageResult {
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
}

interface TriageDeckCard {
  uid: string;
  text: string;
  group: TriageBayId;
}

interface DragSession {
  card: TriageDeckCard;
  sourceBay: TriageBayId | null;
  startX: number;
  startY: number;
  x: number;
  y: number;
  width: number;
  active: boolean;
}

interface ClinicalTriageBoardProps {
  caseData: TriageCasePayload;
  seed: string;
  sfx: {
    tap: () => void;
    remove: () => void;
    flip: () => void;
    success: () => void;
    error: () => void;
  };
  disabled?: boolean;
  submitting?: boolean;
  submittingLabel?: string;
  caseNumberLabel?: string;
  disclaimerText?: string;
  comboStreak?: number;
  // Optional Solo-only pagination & hint answers (omitted in Multiplayer for anti-cheat)
  knownAnswers?: {
    pathology: string;
    modality: string;
    care: string;
  };
  soloResult?: ClinicalTriageResult | null;
  onPrevCase?: () => void;
  canPrevCase?: boolean;
  onNextCase?: () => void;
  onAdvanceAfterResult?: () => void;
  advanceLabel?: string;
  onSubmit: (selection: {
    pathology: string;
    modality: string;
    care: string;
    hintUsed: boolean;
  }) => void;
}

const BAY_META: {
  id: TriageBayId;
  title: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
  emptyClass: string;
  hoverClass: string;
  filledClass: string;
  labelClass: string;
}[] = [
  {
    id: 'pathology',
    title: 'Problem / Finding',
    hint: 'Drop suspected pathology here',
    icon: Stethoscope,
    emptyClass:
      'border-[#002147]/35 dark:border-sky-400/35 bg-slate-50/80 dark:bg-[#141E30]/70',
    hoverClass:
      'border-[#002147] dark:border-sky-400 bg-sky-500/12 ring-2 ring-[#002147]/30 dark:ring-sky-400/40 scale-[1.01]',
    filledClass:
      'border-[#002147] dark:border-sky-500/70 bg-[#002147] text-white shadow-md',
    labelClass: 'text-[#002147] dark:text-sky-300',
  },
  {
    id: 'modality',
    title: 'Imaging Exam',
    hint: 'Drop scan or X-ray view here',
    icon: ScanLine,
    emptyClass:
      'border-emerald-600/35 dark:border-emerald-400/35 bg-slate-50/80 dark:bg-[#141E30]/70',
    hoverClass:
      'border-emerald-600 dark:border-emerald-400 bg-emerald-500/12 ring-2 ring-emerald-500/35 scale-[1.01]',
    filledClass:
      'border-emerald-700 bg-emerald-700 text-white shadow-md',
    labelClass: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    id: 'care',
    title: 'Care & Safety',
    hint: 'Drop priority patient care here',
    icon: ShieldCheck,
    emptyClass:
      'border-[#f59e0b]/45 bg-slate-50/80 dark:bg-[#141E30]/70',
    hoverClass:
      'border-[#f59e0b] bg-amber-500/15 ring-2 ring-[#f59e0b]/40 scale-[1.01]',
    filledClass:
      'border-[#d97706] bg-[#f59e0b] text-[#002147] shadow-md',
    labelClass: 'text-[#b45309] dark:text-[#f59e0b]',
  },
];

export const ClinicalTriageBoard: React.FC<ClinicalTriageBoardProps> = ({
  caseData,
  seed,
  sfx,
  disabled = false,
  submitting = false,
  submittingLabel = 'Checking Triage...',
  caseNumberLabel,
  disclaimerText = 'Educational Simulation Only: These patient cases are simulated study exercises for radiography training and do not provide clinical diagnosis or medical advice.',
  comboStreak = 0,
  knownAnswers,
  soloResult = null,
  onPrevCase,
  canPrevCase = false,
  onNextCase,
  onAdvanceAfterResult,
  advanceLabel = 'Next Patient',
  onSubmit,
}) => {
  const [avatarBroken, setAvatarBroken] = useState(false);

  // Build unified mixed action deck from all 3 option pools so it plays like a tactile sorting board, not MCQ
  const deckCards = useMemo<TriageDeckCard[]>(() => {
    const raw: TriageDeckCard[] = [];
    (caseData.pathologyOptions || []).forEach((text, i) => {
      raw.push({ uid: `${caseData.id}_p_${i}`, text, group: 'pathology' });
    });
    (caseData.modalityOptions || []).forEach((text, i) => {
      raw.push({ uid: `${caseData.id}_m_${i}`, text, group: 'modality' });
    });
    (caseData.careOptions || []).forEach((text, i) => {
      raw.push({ uid: `${caseData.id}_c_${i}`, text, group: 'care' });
    });
    return seededShuffle(raw, `triage_deck_${caseData.id}_${seed}`);
  }, [caseData, seed]);

  const [slots, setSlots] = useState<Record<TriageBayId, TriageDeckCard | null>>({
    pathology: null,
    modality: null,
    care: null,
  });
  const [selectedCard, setSelectedCard] = useState<{
    card: TriageDeckCard;
    sourceBay: TriageBayId | null;
  } | null>(null);
  const [eliminatedUids, setEliminatedUids] = useState<string[]>([]);
  const [hintUsed, setHintUsed] = useState(false);
  const [dragState, setDragState] = useState<DragSession | null>(null);
  const [hoveredTarget, setHoveredTarget] = useState<TriageBayId | 'tray' | null>(null);

  const dragRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);

  // Reset board cleanly whenever the patient case changes
  useEffect(() => {
    setSlots({ pathology: null, modality: null, care: null });
    setSelectedCard(null);
    setEliminatedUids([]);
    setHintUsed(false);
    setDragState(null);
    dragRef.current = null;
    setHoveredTarget(null);
    setAvatarBroken(false);
  }, [caseData.id]);

  const isLocked = disabled || submitting || Boolean(soloResult);

  const slottedUids = useMemo(() => {
    const set = new Set<string>();
    if (slots.pathology) set.add(slots.pathology.uid);
    if (slots.modality) set.add(slots.modality.uid);
    if (slots.care) set.add(slots.care.uid);
    return set;
  }, [slots]);

  const remainingTrayCards = useMemo(
    () => deckCards.filter((c) => !slottedUids.has(c.uid) && !eliminatedUids.includes(c.uid)),
    [deckCards, slottedUids, eliminatedUids]
  );

  const filledCount =
    (slots.pathology ? 1 : 0) + (slots.modality ? 1 : 0) + (slots.care ? 1 : 0);

  const placeCardInBay = useCallback(
    (card: TriageDeckCard, targetBay: TriageBayId, sourceBay: TriageBayId | null) => {
      if (isLocked) return;
      sfx.tap();
      setSlots((prev) => {
        const next = { ...prev };
        const displaced = prev[targetBay];
        if (sourceBay && sourceBay !== targetBay) {
          next[sourceBay] = displaced || null;
        } else if (sourceBay === targetBay) {
          return prev;
        }
        next[targetBay] = card;
        return next;
      });
      setSelectedCard(null);
    },
    [isLocked, sfx]
  );

  const returnCardToTray = useCallback(
    (bayId: TriageBayId) => {
      if (isLocked) return;
      sfx.remove();
      setSlots((prev) => ({ ...prev, [bayId]: null }));
      setSelectedCard(null);
    },
    [isLocked, sfx]
  );

  const handleClearBays = () => {
    if (isLocked || filledCount === 0) return;
    sfx.remove();
    setSlots({ pathology: null, modality: null, care: null });
    setSelectedCard(null);
  };

  const handleUseScanHint = () => {
    if (isLocked || hintUsed || !knownAnswers) return;
    const decoys: string[] = [];
    const pickDecoy = (group: TriageBayId, correctText: string) => {
      const candidate = deckCards.find(
        (c) =>
          c.group === group &&
          c.text !== correctText &&
          !slottedUids.has(c.uid) &&
          !eliminatedUids.includes(c.uid)
      );
      if (candidate) decoys.push(candidate.uid);
    };
    pickDecoy('pathology', knownAnswers.pathology);
    pickDecoy('modality', knownAnswers.modality);
    pickDecoy('care', knownAnswers.care);

    if (decoys.length === 0) return;
    sfx.flip();
    setEliminatedUids((prev) => [...prev, ...decoys]);
    setHintUsed(true);
    if (selectedCard && decoys.includes(selectedCard.card.uid)) {
      setSelectedCard(null);
    }
  };

  const detectDropZone = useCallback((clientX: number, clientY: number): TriageBayId | 'tray' | null => {
    if (typeof document === 'undefined') return null;
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const bay = (el as HTMLElement).dataset?.dropBay as TriageBayId | undefined;
      if (bay === 'pathology' || bay === 'modality' || bay === 'care') {
        return bay;
      }
      if ((el as HTMLElement).dataset?.dropTray === 'true') {
        return 'tray';
      }
    }
    return null;
  }, []);

  const beginPointerDrag = useCallback(
    (
      e: React.PointerEvent<HTMLElement>,
      card: TriageDeckCard,
      sourceBay: TriageBayId | null,
      forceImmediateOnTouch: boolean = false
    ) => {
      if (isLocked) return;
      // On touch, allow natural page scroll on card body; only drag via grip handle unless tapped
      if (e.pointerType !== 'mouse' && !forceImmediateOnTouch) {
        return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const rect = e.currentTarget.getBoundingClientRect();
      const session: DragSession = {
        card,
        sourceBay,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        width: Math.min(320, Math.max(200, rect.width || 240)),
        active: false,
      };
      dragRef.current = session;
    },
    [isLocked]
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);
      if (!current.active && dist < 6) return;

      if (!current.active) {
        sfx.flip();
        suppressClickRef.current = true;
      }
      const next: DragSession = {
        ...current,
        x: e.clientX,
        y: e.clientY,
        active: true,
      };
      dragRef.current = next;
      setDragState(next);
      setHoveredTarget(detectDropZone(e.clientX, e.clientY));
    };

    const onEnd = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      dragRef.current = null;
      setDragState(null);
      const target = current.active ? detectDropZone(e.clientX, e.clientY) : null;
      setHoveredTarget(null);

      if (current.active) {
        if (target === 'pathology' || target === 'modality' || target === 'care') {
          placeCardInBay(current.card, target, current.sourceBay);
        } else if (target === 'tray' && current.sourceBay) {
          returnCardToTray(current.sourceBay);
        }
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [detectDropZone, placeCardInBay, returnCardToTray, sfx]);

  const handleCardTap = (card: TriageDeckCard, sourceBay: TriageBayId | null) => {
    if (isLocked || suppressClickRef.current) return;
    sfx.tap();
    if (selectedCard?.card.uid === card.uid) {
      setSelectedCard(null);
    } else {
      setSelectedCard({ card, sourceBay });
    }
  };

  const handleBayTap = (bayId: TriageBayId) => {
    if (isLocked || suppressClickRef.current) return;
    if (selectedCard) {
      placeCardInBay(selectedCard.card, bayId, selectedCard.sourceBay);
      return;
    }
    const slotted = slots[bayId];
    if (slotted) {
      handleCardTap(slotted, bayId);
    }
  };

  const handleTrayTap = () => {
    if (isLocked || suppressClickRef.current) return;
    if (selectedCard && selectedCard.sourceBay) {
      returnCardToTray(selectedCard.sourceBay);
    }
  };

  const handleDispatchSubmit = () => {
    if (isLocked || !slots.pathology || !slots.modality || !slots.care) return;
    onSubmit({
      pathology: slots.pathology.text,
      modality: slots.modality.text,
      care: slots.care.text,
      hintUsed,
    });
  };

  return (
    <div className="space-y-4 select-none">
      {/* Educational Disclaimer */}
      <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
        <p className="leading-snug font-semibold">{disclaimerText}</p>
      </div>

      {/* Patient Emergency Chart */}
      <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-[#002147] via-[#092C5C] to-[#0E1F3A] text-white border border-blue-400/25 shadow-md space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#f59e0b]">
            <span>{caseData.category}</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="text-slate-200 tabular-nums">+{caseData.points} pts</span>
            {comboStreak > 1 && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-emerald-300 inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" />
                  <span>{comboStreak}x Triage Streak</span>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {onPrevCase && (
              <button
                type="button"
                onClick={onPrevCase}
                disabled={!canPrevCase}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                aria-label="Previous case"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            {caseNumberLabel && (
              <span className="text-xs font-extrabold tabular-nums text-slate-200 px-1.5">
                {caseNumberLabel}
              </span>
            )}
            {onNextCase && (
              <button
                type="button"
                onClick={onNextCase}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                aria-label="Next case"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-[#001836] text-[#f59e0b] flex items-center justify-center shrink-0 border-2 border-[#f59e0b]/45">
            {!avatarBroken && caseData.avatarKey ? (
              <img
                src={getPatientAvatarSrc(caseData.avatarKey)}
                alt={`${caseData.patientName} portrait`}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                onError={() => setAvatarBroken(true)}
              />
            ) : (
              <UserRound className="w-8 h-8" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-white">
                {caseData.patientName}
              </h2>
              <span className="text-xs font-bold text-slate-300">
                {caseData.patientAge} yrs · {caseData.patientSex === 'female' ? 'Female' : 'Male'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
              {caseData.presentation}
            </p>
          </div>
        </div>
      </div>

      {/* 3 Triage Drop Boxes */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            Drag each clinical card into the matching triage box ({filledCount}/3 placed)
          </p>
          {selectedCard && !isLocked && (
            <span className="text-[11px] font-extrabold text-[#b45309] dark:text-[#f59e0b]">
              Card picked up — tap any box below to drop
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {BAY_META.map((bay) => {
            const Icon = bay.icon;
            const slotted = slots[bay.id];
            const isHovered = hoveredTarget === bay.id;
            const isSelectedSlotted = slotted && selectedCard?.card.uid === slotted.uid;

            const resultCorrect =
              soloResult &&
              (bay.id === 'pathology'
                ? soloResult.pathologyCorrect
                : bay.id === 'modality'
                ? soloResult.modalityCorrect
                : soloResult.careCorrect);

            const expectedAnswerText =
              soloResult &&
              (bay.id === 'pathology'
                ? soloResult.correctPathology
                : bay.id === 'modality'
                ? soloResult.correctModality
                : soloResult.correctCare);

            let boxCls = bay.emptyClass;
            if (soloResult) {
              boxCls = resultCorrect
                ? 'border-emerald-500 bg-emerald-500/12 text-slate-900 dark:text-white'
                : 'border-rose-500 bg-rose-500/12 text-slate-900 dark:text-white';
            } else if (isHovered) {
              boxCls = bay.hoverClass;
            } else if (slotted) {
              boxCls = bay.filledClass;
            } else if (selectedCard) {
              boxCls = `${bay.emptyClass} ring-2 ring-[#f59e0b]/45 border-[#f59e0b]`;
            }

            return (
              <div
                key={bay.id}
                data-drop-bay={bay.id}
                onClick={() => handleBayTap(bay.id)}
                className={`p-3.5 rounded-2xl border-2 transition-all duration-150 min-h-[116px] flex flex-col justify-between gap-2.5 ${
                  !isLocked ? 'cursor-pointer' : ''
                } ${isSelectedSlotted ? 'ring-2 ring-[#f59e0b]' : ''} ${boxCls}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        soloResult
                          ? resultCorrect
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                          : slotted
                          ? 'opacity-90'
                          : bay.labelClass
                      }`}
                    />
                    <span
                      className={`text-xs font-black tracking-tight ${
                        soloResult
                          ? 'text-slate-900 dark:text-white'
                          : slotted
                          ? ''
                          : bay.labelClass
                      }`}
                    >
                      {bay.title}
                    </span>
                  </div>

                  {!isLocked && slotted && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        returnCardToTray(bay.id);
                      }}
                      className="p-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
                      aria-label={`Remove from ${bay.title}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {soloResult && (
                    <span
                      className={`text-[11px] font-black ${
                        resultCorrect
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {resultCorrect ? 'Matched' : 'Mismatch'}
                    </span>
                  )}
                </div>

                {slotted ? (
                  <div
                    onPointerDown={(e) => beginPointerDrag(e, slotted, bay.id, false)}
                    className={`flex items-start gap-2 rounded-xl p-2 bg-black/10 ${
                      !isLocked ? 'cursor-grab active:cursor-grabbing' : ''
                    }`}
                  >
                    {!isLocked && (
                      <span
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          beginPointerDrag(e, slotted, bay.id, true);
                        }}
                        className="touch-none pt-0.5 opacity-80 shrink-0"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                    )}
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-bold leading-snug">{slotted.text}</p>
                      {soloResult && !resultCorrect && expectedAnswerText && (
                        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          Correct: {expectedAnswerText}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 rounded-xl border border-dashed border-current/25 flex items-center justify-center px-2 py-3 text-center">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {bay.hint}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mixed Triage Action Deck (Hidden once Solo result resolves) */}
      {!soloResult && (
        <div
          data-drop-tray="true"
          onClick={handleTrayTap}
          className={`p-4 rounded-3xl bg-white dark:bg-[#121824] border transition-all space-y-3 shadow-sm ${
            hoveredTarget === 'tray'
              ? 'border-[#f59e0b] ring-2 ring-[#f59e0b]/30'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
              Clinical Action Deck ({remainingTrayCards.length} cards)
            </span>
            <div className="flex items-center gap-2">
              {knownAnswers && !hintUsed && !isLocked && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleUseScanHint();
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 text-[#b45309] dark:text-[#f59e0b] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer min-h-[34px]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Eliminate 3 Decoys (-25 pts)</span>
                </button>
              )}
              {filledCount > 0 && !isLocked && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleClearBays();
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer min-h-[34px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {remainingTrayCards.map((card) => {
              const isSelected = selectedCard?.card.uid === card.uid;
              const isBeingDragged =
                dragState?.active && dragState.card.uid === card.uid;

              return (
                <div
                  key={card.uid}
                  onPointerDown={(e) => beginPointerDrag(e, card, null, false)}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCardTap(card, null);
                  }}
                  className={`p-3 rounded-2xl border text-xs font-bold flex items-start gap-2 transition-all duration-150 min-h-[48px] ${
                    !isLocked ? 'cursor-grab active:cursor-grabbing' : 'opacity-60'
                  } ${
                    isBeingDragged
                      ? 'opacity-30 scale-95 border-dashed border-[#f59e0b]'
                      : isSelected
                      ? 'bg-[#002147] text-white border-[#f59e0b] ring-2 ring-[#f59e0b]/45 shadow-md -translate-y-0.5'
                      : 'bg-slate-50 dark:bg-[#161F30] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-[#f59e0b]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isLocked}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      beginPointerDrag(e, card, null, true);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className={`touch-none pt-0.5 shrink-0 ${
                      isSelected ? 'text-[#f59e0b]' : 'text-slate-400'
                    }`}
                    aria-label="Drag card"
                  >
                    <GripVertical className="w-4 h-4" />
                  </button>
                  <span className="leading-snug flex-1 text-left">{card.text}</span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isLocked || filledCount < 3}
            onClick={(e) => {
              e.stopPropagation();
              handleDispatchSubmit();
            }}
            className="w-full py-3.5 rounded-2xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 min-h-[48px] transition-colors"
          >
            <Stethoscope className="w-4 h-4" />
            <span>
              {submitting
                ? submittingLabel
                : filledCount < 3
                ? `Fill All 3 Boxes to Dispatch (${filledCount}/3)`
                : 'Confirm Triage Dispatch'}
            </span>
          </button>
        </div>
      )}

      {/* Solo Result Summary Card */}
      {soloResult && (
        <div
          className={`p-5 rounded-3xl border space-y-3 ${
            soloResult.correct
              ? 'bg-emerald-500/12 border-emerald-500/35'
              : 'bg-amber-500/12 border-amber-500/35'
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-black text-sm">
            <div className="flex items-center gap-2">
              {soloResult.correct ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-[#f59e0b]" />
              )}
              <span className="text-slate-900 dark:text-white">
                {soloResult.stepsCorrect}/3 Boxes Accurate · +{soloResult.earned} pts
              </span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {soloResult.explanation}
          </p>

          {onAdvanceAfterResult && (
            <button
              type="button"
              onClick={onAdvanceAfterResult}
              className="w-full py-3.5 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
            >
              <span>{advanceLabel}</span>
              <ArrowRight className="w-4 h-4 text-[#f59e0b]" />
            </button>
          )}
        </div>
      )}

      {/* Floating Drag Ghost Preview */}
      {dragState?.active && (
        <div
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            width: dragState.width,
            transform: `translate3d(${dragState.x - dragState.width / 2}px, ${dragState.y - 24}px, 0) rotate(1.5deg) scale(1.03)`,
            pointerEvents: 'none',
            zIndex: 9999,
          }}
          className="p-3 rounded-2xl bg-[#002147] text-white border-2 border-[#f59e0b] shadow-2xl text-xs font-extrabold flex items-start gap-2"
        >
          <GripVertical className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
          <span className="leading-snug">{dragState.card.text}</span>
        </div>
      )}
    </div>
  );
};
