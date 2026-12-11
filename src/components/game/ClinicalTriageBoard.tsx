import React, { useState, useEffect, useMemo } from 'react';
import {
  ClinicalCaseItem,
  RADIOLOGY_UNITS,
  RadiologyUnit,
  resolveClinicalTriageCardFlow,
} from '../../data/radiographicGameData';
import { getPatientAvatarSrc } from '../../utils/patientAvatars';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Crosshair,
  Eye,
  FileSearch,
  Layers,
  Magnet,
  Radiation,
  RotateCcw,
  Scan,
  Stethoscope,
  UserRound,
  Waves,
  XCircle,
  Zap,
} from 'lucide-react';

export type TriageCardStep = 1 | 2 | 3 | 4 | 5;

export interface ClinicalTriageResult {
  correct: boolean;
  earned: number;
  attempts: number;
  explanation: string;
}

interface FailedAttemptInfo {
  step: 1 | 2 | 4 | 5;
  stepTitle: string;
  chosenLabel: string;
  feedback: string;
}

interface ClinicalTriageBoardProps {
  caseItem: ClinicalCaseItem;
  seed: string;
  sfx: {
    tap: () => void;
    remove: () => void;
    flip: () => void;
    success: () => void;
    error: () => void;
  };
  disabled?: boolean;
  caseNumberLabel?: string;
  disclaimerText?: string;
  comboStreak?: number;
  onPrevCase?: () => void;
  canPrevCase?: boolean;
  onNextCase?: () => void;
  onCaseCompleted?: (result: ClinicalTriageResult) => void;
  onCaseFailed?: (step: number) => void;
  onAdvanceAfterResult?: () => void;
  advanceLabel?: string;
}

const STEP_LABELS: { step: TriageCardStep; short: string }[] = [
  { step: 1, short: 'Unit' },
  { step: 2, short: 'Body Part' },
  { step: 3, short: 'Findings' },
  { step: 4, short: 'Diagnosis' },
  { step: 5, short: 'Next Step' },
];

const UNIT_ICON_MAP: Record<RadiologyUnit, React.FC<{ className?: string }>> = {
  'Plain X-Ray': Radiation,
  Ultrasound: Waves,
  CT: Scan,
  MRI: Magnet,
  'Special Studies': Layers,
};

export const ClinicalTriageBoard: React.FC<ClinicalTriageBoardProps> = ({
  caseItem,
  seed,
  sfx,
  disabled = false,
  caseNumberLabel,
  disclaimerText = 'Educational Simulation Only: Simulated study cases for radiography training — not clinical medical advice.',
  comboStreak = 0,
  onPrevCase,
  canPrevCase = false,
  onNextCase,
  onCaseCompleted,
  onCaseFailed,
  onAdvanceAfterResult,
  advanceLabel = 'Next Patient Case',
}) => {
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [attempts, setAttempts] = useState(1);
  const [currentStep, setCurrentStep] = useState<TriageCardStep>(1);
  const [selectedUnit, setSelectedUnit] = useState<RadiologyUnit | null>(null);
  const [selectedBodyPart, setSelectedBodyPart] = useState<string | null>(null);
  const [selectedDiagnosis, setSelectedDiagnosis] = useState<string | null>(null);
  const [selectedNextStep, setSelectedNextStep] = useState<string | null>(null);
  const [failedInfo, setFailedInfo] = useState<FailedAttemptInfo | null>(null);
  const [completedResult, setCompletedResult] = useState<ClinicalTriageResult | null>(null);
  const [showFindingsPeek, setShowFindingsPeek] = useState(false);

  // Reset cleanly whenever the patient case changes
  useEffect(() => {
    setAvatarBroken(false);
    setRetryNonce(0);
    setAttempts(1);
    setCurrentStep(1);
    setSelectedUnit(null);
    setSelectedBodyPart(null);
    setSelectedDiagnosis(null);
    setSelectedNextStep(null);
    setFailedInfo(null);
    setCompletedResult(null);
    setShowFindingsPeek(false);
  }, [caseItem.id]);

  // Resolve shuffled 5-step flow (re-shuffles fresh on every retry so options cannot be memorized by position)
  const flow = useMemo(
    () => resolveClinicalTriageCardFlow(caseItem, `${seed}_try_${retryNonce}`),
    [caseItem, seed, retryNonce]
  );

  const handleRestartCase = () => {
    sfx.flip();
    setRetryNonce((n) => n + 1);
    setAttempts((a) => a + 1);
    setCurrentStep(1);
    setSelectedUnit(null);
    setSelectedBodyPart(null);
    setSelectedDiagnosis(null);
    setSelectedNextStep(null);
    setFailedInfo(null);
    setCompletedResult(null);
    setShowFindingsPeek(false);
  };

  const triggerFailure = (
    step: 1 | 2 | 4 | 5,
    stepTitle: string,
    chosenLabel: string,
    feedback: string
  ) => {
    sfx.error();
    setFailedInfo({ step, stepTitle, chosenLabel, feedback });
    onCaseFailed?.(step);
  };

  // Step 1: Send to Radiology Unit
  const handleSelectUnit = (unit: RadiologyUnit) => {
    if (disabled || failedInfo || completedResult) return;
    if (unit === flow.correctUnit) {
      sfx.tap();
      setSelectedUnit(unit);
      setCurrentStep(2);
    } else {
      triggerFailure(
        1,
        'Radiology Unit',
        unit,
        `${unit} is not the best first-line unit for this patient. Re-read the clinical case carefully and start again.`
      );
    }
  };

  // Step 2: Select Body Part(s) of Interest
  const handleSelectBodyPart = (bodyPart: string) => {
    if (disabled || failedInfo || completedResult) return;
    if (bodyPart === flow.correctBodyPart) {
      sfx.tap();
      setSelectedBodyPart(bodyPart);
      setCurrentStep(3);
    } else {
      triggerFailure(
        2,
        'Body Part to Examine',
        bodyPart,
        `"${bodyPart}" does not match the primary clinical presentation. Re-read the patient case and start again.`
      );
    }
  };

  // Step 3 -> Step 4: Acknowledge Findings Card
  const handleProceedToDiagnosis = () => {
    if (disabled || failedInfo || completedResult) return;
    sfx.flip();
    setCurrentStep(4);
    setShowFindingsPeek(false);
  };

  // Step 4: Possible Diagnosis (3 confusing plausible options)
  const handleSelectDiagnosis = (diagnosis: string) => {
    if (disabled || failedInfo || completedResult) return;
    if (diagnosis === flow.correctDiagnosis) {
      sfx.tap();
      setSelectedDiagnosis(diagnosis);
      setCurrentStep(5);
      setShowFindingsPeek(false);
    } else {
      triggerFailure(
        4,
        'Possible Diagnosis',
        diagnosis,
        `"${diagnosis}" does not best fit both the patient presentation and imaging findings. Review carefully and start again.`
      );
    }
  };

  // Step 5: Clinical Next Step
  const handleSelectNextStep = (nextStep: string) => {
    if (disabled || failedInfo || completedResult) return;
    if (nextStep === flow.correctNextStep) {
      sfx.success();
      setSelectedNextStep(nextStep);
      const earned = Math.max(80, flow.points - (attempts > 1 ? 25 : 0));
      const result: ClinicalTriageResult = {
        correct: true,
        earned,
        attempts,
        explanation: `${flow.diagnosisReason} ${flow.nextStepReason}`,
      };
      setCompletedResult(result);
      onCaseCompleted?.(result);
    } else {
      triggerFailure(
        5,
        'Next Clinical Step',
        nextStep,
        `"${nextStep}" is unsafe or inappropriate for ${flow.correctDiagnosis}. Start the case again from Step 1.`
      );
    }
  };

  return (
    <div className="space-y-3.5 select-none">
      {/* ================================================================= */}
      {/* PERSISTENT PATIENT CASE CARD — Always visible across every card!  */}
      {/* ================================================================= */}
      <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-[#002147] via-[#092C5C] to-[#0E1F3A] text-white border border-blue-400/25 shadow-md space-y-3.5">
        {/* Top Meta + Prev/Next Case Navigation */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <span className="text-[#f59e0b]">{flow.category}</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="text-slate-200 tabular-nums">+{flow.points} pts</span>
            {attempts > 1 && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-amber-300 text-[11px]">Attempt #{attempts}</span>
              </>
            )}
            {comboStreak > 1 && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-emerald-300 inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" />
                  <span>{comboStreak}x</span>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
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

        {/* Patient Avatar + Persistent Clinical Presentation / Question */}
        <div className="flex items-start gap-3.5">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-[#001836] text-[#f59e0b] flex items-center justify-center shrink-0 border-2 border-[#f59e0b]/45">
            {!avatarBroken && flow.avatarKey ? (
              <img
                src={getPatientAvatarSrc(flow.avatarKey)}
                alt={`${flow.patientName} portrait`}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                onError={() => setAvatarBroken(true)}
              />
            ) : (
              <UserRound className="w-8 h-8" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-white leading-tight">
                {flow.patientName}
              </h2>
              <span className="text-xs font-bold text-slate-300">
                {flow.patientAge} yrs · {flow.patientSex === 'female' ? 'Female' : 'Male'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed font-medium">
              {flow.presentation}
            </p>
          </div>
        </div>

        {/* 5-Step Progress Rail */}
        <div className="pt-2 border-t border-white/10 grid grid-cols-5 gap-1.5">
          {STEP_LABELS.map((item) => {
            const isDone =
              Boolean(completedResult) || (!failedInfo && currentStep > item.step);
            const isActive = !failedInfo && !completedResult && currentStep === item.step;
            const isFailedHere = failedInfo?.step === item.step;

            return (
              <div
                key={item.step}
                className={`px-2 py-1.5 rounded-xl text-center transition-all border ${
                  isFailedHere
                    ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                    : isDone
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : isActive
                    ? 'bg-[#f59e0b] border-[#f59e0b] text-[#002147] shadow-sm'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                <div className="text-[10px] sm:text-[11px] font-black leading-tight flex items-center justify-center gap-1">
                  {isDone ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  ) : isFailedHere ? (
                    <XCircle className="w-3 h-3 shrink-0" />
                  ) : (
                    <span>{item.step}.</span>
                  )}
                  <span className="truncate">{item.short}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Confirmed Clinical Trail Summary (only shows decisions made so far) */}
        {(selectedUnit || selectedBodyPart || selectedDiagnosis) && !failedInfo && (
          <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-bold text-slate-200">
            {selectedUnit && (
              <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">
                Unit: <strong className="text-[#f59e0b]">{selectedUnit}</strong>
              </span>
            )}
            {selectedBodyPart && (
              <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">
                Exam: <strong className="text-emerald-300">{selectedBodyPart}</strong>
              </span>
            )}
            {selectedDiagnosis && (
              <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">
                Dx: <strong className="text-sky-300">{selectedDiagnosis}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* FAILURE CARD — Strict Fail & Start Again from Step 1              */}
      {/* ================================================================= */}
      {failedInfo && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border-2 border-rose-500/60 shadow-md space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <XCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Step {failedInfo.step} Failed · {failedInfo.stepTitle}
              </p>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Wrong Choice — Start Case Again
              </h3>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-1.5">
            <p className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
              You selected: {failedInfo.chosenLabel}
            </p>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {failedInfo.feedback}
            </p>
          </div>

          <button
            type="button"
            onClick={handleRestartCase}
            className="w-full py-3.5 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer min-h-[48px] transition-colors"
          >
            <RotateCcw className="w-4 h-4 text-[#f59e0b]" />
            <span>Start Case Again (Step 1)</span>
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 1 CARD — Send to Radiology Unit                              */}
      {/* ================================================================= */}
      {!failedInfo && !completedResult && currentStep === 1 && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-[#b45309] dark:text-[#f59e0b]">
                Card 1 of 5 · Send to Radiology Unit
              </p>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
                Which radiology unit should examine this patient?
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {RADIOLOGY_UNITS.map((unit) => {
              const Icon = UNIT_ICON_MAP[unit.id];
              return (
                <button
                  key={unit.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectUnit(unit.id)}
                  className="p-3.5 rounded-2xl border-2 border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#161F30] hover:border-[#f59e0b] hover:bg-amber-500/8 text-left transition-all cursor-pointer flex items-start gap-3 min-h-[68px] group active:scale-[0.99]"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#002147] text-[#f59e0b] flex items-center justify-center shrink-0 group-hover:bg-[#f59e0b] group-hover:text-[#002147] transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                      {unit.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {unit.shortDesc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 2 CARD — Body Part(s) of Interest                            */}
      {/* ================================================================= */}
      {!failedInfo && !completedResult && currentStep === 2 && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Sent to {selectedUnit} · Card 2 of 5</span>
              </p>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
                Select the body part(s) of interest to examine
              </h3>
            </div>
            <Crosshair className="w-5 h-5 text-[#f59e0b] shrink-0 mt-1" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {flow.bodyPartOptions.map((part, idx) => (
              <button
                key={`${part}_${idx}`}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectBodyPart(part)}
                className="p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#161F30] hover:border-[#f59e0b] hover:bg-amber-500/8 text-left transition-all cursor-pointer flex items-center gap-3 min-h-[56px] active:scale-[0.99]"
              >
                <span className="w-7 h-7 rounded-lg bg-[#002147] text-white font-black text-xs flex items-center justify-center shrink-0">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                  {part}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 3 CARD — Imaging Findings Card                               */}
      {/* ================================================================= */}
      {!failedInfo && !completedResult && currentStep === 3 && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border-2 border-[#002147]/25 dark:border-sky-400/30 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-[#002147] dark:text-sky-300 flex items-center gap-1.5">
                <FileSearch className="w-3.5 h-3.5 text-[#f59e0b]" />
                <span>Card 3 of 5 · Imaging Findings ({selectedUnit})</span>
              </p>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
                Findings for {selectedBodyPart}
              </h3>
            </div>
          </div>

          <div className="space-y-2.5">
            {flow.imagingFindings.map((entry, idx) => (
              <div
                key={`${entry.bodyPart}_${idx}`}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#161F30] border-l-4 border-l-[#f59e0b] border border-slate-200 dark:border-slate-700/80 space-y-1"
              >
                <p className="text-xs font-black text-[#002147] dark:text-sky-300 uppercase tracking-wide">
                  {entry.bodyPart}
                </p>
                <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
                  {entry.finding}
                </p>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={handleProceedToDiagnosis}
            className="w-full py-3.5 rounded-2xl bg-[#f59e0b] hover:bg-[#d97706] text-[#002147] font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer min-h-[48px] transition-colors"
          >
            <span>Proceed to Possible Diagnosis</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 4 CARD — Possible Diagnosis (Exact 3 Confusing Options)      */}
      {/* ================================================================= */}
      {!failedInfo && !completedResult && currentStep === 4 && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-[#b45309] dark:text-[#f59e0b] flex items-center gap-1.5">
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Card 4 of 5 · Possible Diagnosis (Pick 1 of 3)</span>
              </p>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
                What is the most likely diagnosis?
              </h3>
            </div>

            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setShowFindingsPeek((p) => !p);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer min-h-[34px]"
            >
              <Eye className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>{showFindingsPeek ? 'Hide Findings' : 'Review Findings'}</span>
            </button>
          </div>

          {showFindingsPeek && (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 space-y-1.5">
              {flow.imagingFindings.map((entry, idx) => (
                <p key={idx} className="text-xs text-slate-700 dark:text-slate-200 leading-snug">
                  <strong className="text-[#002147] dark:text-sky-300">{entry.bodyPart}:</strong>{' '}
                  {entry.finding}
                </p>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {flow.diagnosisOptions.map((dx, idx) => (
              <button
                key={`${dx}_${idx}`}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectDiagnosis(dx)}
                className="w-full p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#161F30] hover:border-[#f59e0b] hover:bg-amber-500/8 text-left transition-all cursor-pointer flex items-center gap-3 min-h-[58px] active:scale-[0.99]"
              >
                <span className="w-8 h-8 rounded-xl bg-[#002147] text-[#f59e0b] font-black text-xs flex items-center justify-center shrink-0">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                  {dx}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 5 CARD — Next Clinical Step                                  */}
      {/* ================================================================= */}
      {!failedInfo && !completedResult && currentStep === 5 && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" />
                <span>Diagnosis Confirmed · Card 5 of 5</span>
              </p>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
                Choose the best next clinical step
              </h3>
            </div>
            <ClipboardList className="w-5 h-5 text-[#f59e0b] shrink-0 mt-1" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {flow.nextStepOptions.map((stepOpt, idx) => (
              <button
                key={`${stepOpt}_${idx}`}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectNextStep(stepOpt)}
                className="p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#161F30] hover:border-[#f59e0b] hover:bg-amber-500/8 text-left transition-all cursor-pointer flex items-start gap-3 min-h-[58px] active:scale-[0.99]"
              >
                <span className="w-7 h-7 rounded-lg bg-[#002147] text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                  {stepOpt}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* CASE COMPLETED CARD                                               */}
      {/* ================================================================= */}
      {completedResult && (
        <div className="p-5 sm:p-6 rounded-3xl bg-emerald-500/10 border-2 border-emerald-500/45 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  Case Cleared! +{completedResult.earned} pts
                </h3>
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  All 5 clinical triage cards completed accurately
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="p-3 rounded-2xl bg-white/80 dark:bg-[#121824] border border-emerald-500/25">
              <p className="text-[10px] font-black uppercase text-slate-500">Radiology Unit & Body Part</p>
              <p className="font-extrabold text-slate-900 dark:text-white mt-0.5">
                {selectedUnit} — {selectedBodyPart}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-white/80 dark:bg-[#121824] border border-emerald-500/25">
              <p className="text-[10px] font-black uppercase text-slate-500">Diagnosis & Next Step</p>
              <p className="font-extrabold text-slate-900 dark:text-white mt-0.5">
                {selectedDiagnosis} → {selectedNextStep}
              </p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {completedResult.explanation}
          </p>

          {onAdvanceAfterResult && (
            <button
              type="button"
              onClick={onAdvanceAfterResult}
              className="w-full py-3.5 rounded-2xl bg-[#002147] hover:bg-[#0A3266] text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer min-h-[48px] shadow-md transition-colors"
            >
              <span>{advanceLabel}</span>
              <ArrowRight className="w-4 h-4 text-[#f59e0b]" />
            </button>
          )}
        </div>
      )}

      {/* Subtle Bottom Educational Disclaimer (keeps playable cards right at the top!) */}
      <div className="px-3.5 py-2.5 rounded-2xl bg-amber-500/8 border border-amber-500/25 flex items-center gap-2 text-[11px] text-amber-900 dark:text-amber-200/90">
        <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
        <p className="leading-snug font-medium">{disclaimerText}</p>
      </div>
    </div>
  );
};
