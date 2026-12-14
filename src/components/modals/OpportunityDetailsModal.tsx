import React, { useState, useLayoutEffect, useEffect, useRef } from 'react';
import { Opportunity, WorkProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatPriceString } from '../../utils/currency';
import {
  buildSendCvMailto,
  extractEmailFromText,
  subscribeUserWorkProfile,
} from '../../services/careerService';
import { downloadCvAsPdf } from '../../utils/cvPdfGenerator';
import { WorkProfileCVModal } from '../career/WorkProfileCVModal';
import {
  X,
  Building2,
  MapPin,
  Clock,
  CheckCircle2,
  Briefcase,
  Bookmark,
  Send,
  Download,
  ExternalLink,
  Mail,
} from 'lucide-react';

interface OpportunityDetailsModalProps {
  opportunity: Opportunity | null;
  onClose: () => void;
}

export const OpportunityDetailsModal: React.FC<OpportunityDetailsModalProps> = ({
  opportunity,
  onClose,
}) => {
  const { currentUser, requireAuth, toggleSavedOpportunity } = useAuth();
  const { currency } = useCurrency();
  const [applied, setApplied] = useState(false);
  const [workProfile, setWorkProfile] = useState<WorkProfile | null>(null);
  const [showSendCvSheet, setShowSendCvSheet] = useState(false);
  const [customRecipientEmail, setCustomRecipientEmail] = useState('');
  const [showWorkModal, setShowWorkModal] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (opportunity && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setShowSendCvSheet(false);
    setApplied(false);
    if (opportunity) {
      const detectedEmail =
        opportunity.employerEmail ||
        extractEmailFromText(opportunity.contactInfo) ||
        extractEmailFromText(opportunity.howToApply);
      setCustomRecipientEmail(detectedEmail);
    }
  }, [opportunity?.id]);

  useEffect(() => {
    if (!currentUser?.id || currentUser.isGuest) {
      setWorkProfile(null);
      return;
    }
    const unsub = subscribeUserWorkProfile(currentUser.id, (prof) => {
      setWorkProfile(prof);
    });
    return () => unsub();
  }, [currentUser?.id, currentUser?.isGuest]);

  if (!opportunity) return null;

  const isSaved = (() => {
    const targetId = String(opportunity.id);
    if (currentUser && Array.isArray(currentUser.savedOpportunityIds)) {
      return currentUser.savedOpportunityIds.some((x) => String(x) === targetId);
    }
    try {
      const cached: (string | number)[] = JSON.parse(localStorage.getItem('studirad_saved_opps') || '[]');
      return cached.some((x) => String(x) === targetId);
    } catch {
      return false;
    }
  })();

  const hasCvReady = Boolean(
    workProfile?.cvData?.fullName &&
      (workProfile.cvData.summary ||
        workProfile.cvData.experience?.some((e) => e.role || e.organization) ||
        workProfile.cvData.education?.some((e) => e.degree || e.institution))
  );

  const recipientEmail =
    customRecipientEmail.trim() ||
    opportunity.employerEmail ||
    extractEmailFromText(opportunity.contactInfo) ||
    extractEmailFromText(opportunity.howToApply) ||
    '';

  const handleOpenSendCv = () => {
    if (
      !requireAuth({
        title: 'Sign In to Send CV',
        message: 'Sign in or create an account to send your StudiRad CV directly to employers.',
        actionText: 'Send CV',
      })
    ) {
      return;
    }

    if (!hasCvReady) {
      setShowWorkModal(true);
      return;
    }

    setShowSendCvSheet((prev) => !prev);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs transition-opacity animate-fadeIn text-slate-900 dark:text-slate-100 select-none">
      <div className="absolute inset-0" onClick={onClose}></div>

      <div
        className="relative w-full max-w-lg bg-white dark:bg-[#121824] rounded-t-3xl sm:rounded-3xl max-h-[88vh] flex flex-col shadow-2xl z-10 overflow-hidden text-left animate-slideUp border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-[#121824]">
          <div className="flex items-center gap-2 text-sm font-bold text-[#002147] dark:text-[#38BDF8]">
            <Briefcase className="w-5 h-5" />
            <span>Opportunity Details</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={async () => {
                if (
                  !requireAuth({
                    title: 'Sign In to Save Opportunity',
                    message: 'Sign in or register to bookmark radiography vacancies and access them in your profile.',
                    actionText: 'Save Opportunity',
                  })
                ) {
                  return;
                }
                await toggleSavedOpportunity(opportunity.id);
              }}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isSaved
                  ? 'text-[#f59e0b] bg-amber-50 dark:bg-amber-950/40'
                  : 'text-slate-400 hover:text-slate-700 bg-slate-100 dark:bg-slate-800'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#f59e0b]' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div ref={scrollBodyRef} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 no-scrollbar">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                {opportunity.type}
              </span>
              {opportunity.urgent && (
                <span className="px-2.5 py-0.5 rounded-md bg-[#f59e0b]/15 text-[#f59e0b] text-xs font-bold">
                  Urgent Vacancy
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
              {opportunity.title}
            </h2>
          </div>

          {/* Org & Location Strip */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 space-y-2 text-sm">
            <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-semibold">
              <Building2 className="w-4 h-4 text-slate-400" />
              <span>{opportunity.organisation}</span>
            </div>
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400" />
                <span>{opportunity.location}</span>
              </span>
              <span className="flex items-center gap-1.5 text-slate-500 font-medium">
                <Clock className="w-4 h-4 text-[#f59e0b]" />
                <span>{opportunity.deadline}</span>
              </span>
            </div>
          </div>

          {/* Rate / Remuneration Card */}
          <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Remuneration / Band:</span>
            <span className="text-base font-bold text-[#002147] dark:text-[#38BDF8]">
              {formatPriceString(opportunity.rate, currency)}
            </span>
          </div>

          {/* Description */}
          {opportunity.description && (
            <div className="space-y-1.5">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Clinical Overview</h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {opportunity.description}
              </p>
            </div>
          )}

          {/* Requirements */}
          {opportunity.requirements && opportunity.requirements.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Requirements</h4>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                {opportunity.requirements.map((req, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Send CV & Email Composer Sheet */}
          {showSendCvSheet && workProfile && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-[#002147]/30 dark:border-[#38BDF8]/30 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#002147] dark:text-[#38BDF8]">
                  Send CV via Email Client
                </span>
                <button
                  type="button"
                  onClick={() => downloadCvAsPdf(workProfile)}
                  className="text-xs font-bold text-[#f59e0b] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Organization Email
                </label>
                <input
                  type="email"
                  value={customRecipientEmail}
                  onChange={(e) => setCustomRecipientEmail(e.target.value)}
                  placeholder="employer@organization.org"
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Your email app will open pre-filled with your CV details and space at the top to write your cover letter.
              </p>

              <a
                href={buildSendCvMailto({
                  recipientEmail,
                  opportunity,
                  workProfile,
                })}
                onClick={() => setApplied(true)}
                className="w-full h-11 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
              >
                <Mail className="w-4 h-4" />
                <span>Open Email &amp; Send CV</span>
              </a>
            </div>
          )}

          {/* Safety Notice */}
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <span className="font-bold block uppercase tracking-wider text-[10px]">
              Important Safety Notice
            </span>
            <p className="leading-relaxed text-[11px] opacity-90">
              Please verify the facility and perform your own due diligence before accepting any offer. StudiRad acts as a facilitator and will not be responsible for any disputes that may arise.
            </p>
          </div>

          {/* Application Protocol Contact Info */}
          {(opportunity.contactInfo || opportunity.howToApply || opportunity.employerEmail) && (
            <div className="p-4 rounded-xl bg-slate-900 text-white space-y-1.5 shadow-sm">
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#f59e0b]">
                Application Protocol
              </span>
              <p className="text-xs sm:text-sm font-medium leading-relaxed">
                {opportunity.contactInfo || opportunity.howToApply || opportunity.employerEmail}
              </p>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenSendCv}
            className="flex-1 min-w-[140px] h-11 px-4 rounded-xl bg-[#002147] dark:bg-[#1B447A] hover:bg-[#001733] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <Send className="w-4 h-4 text-[#f59e0b]" />
            <span>{hasCvReady ? 'Send CV' : 'Create & Send CV'}</span>
          </button>

          {opportunity.link ? (
            <a
              href={opportunity.link}
              target="_blank"
              rel="noopener noreferrer"
              className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
            >
              <span>Link</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : null}
        </div>
      </div>

      <WorkProfileCVModal
        isOpen={showWorkModal}
        onClose={() => setShowWorkModal(false)}
        initialTab="cv"
      />
    </div>
  );
};
