import React, { useState, useEffect } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Download,
  Mail,
  MapPin,
  Star,
  X,
} from 'lucide-react';
import { OrganizationProfile, WorkProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  buildEmployerReachOutMailto,
  getUserPrimaryOrganization,
  recordProfileView,
  submitWorkProfileRating,
} from '../../services/careerService';
import { downloadCvAsPdf } from '../../utils/cvPdfGenerator';
import { CvRenderer } from './CvRenderer';

interface CandidateProfileModalProps {
  candidate: WorkProfile | null;
  onClose: () => void;
  viewerOrgName?: string;
}

export const CandidateProfileModal: React.FC<CandidateProfileModalProps> = ({
  candidate,
  onClose,
  viewerOrgName,
}) => {
  const { currentUser, requireAuth } = useAuth();
  const [hoverStar, setHoverStar] = useState<number>(0);
  const [selectedStar, setSelectedStar] = useState<number>(0);
  const [avgRating, setAvgRating] = useState<number>(0);
  const [ratingCount, setRatingCount] = useState<number>(0);
  const [savingRating, setSavingRating] = useState(false);
  const [ratingSuccess, setRatingSuccess] = useState(false);
  const [activeOrg, setActiveOrg] = useState<OrganizationProfile | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  useEffect(() => {
    if (!candidate) return;
    setAvgRating(Number(candidate.averageRating) || Number(candidate.selfRating) || 5);
    setRatingCount(candidate.ratingCount || 1);
    setSelectedStar(0);
    setRatingSuccess(false);
    setDownloadNote(null);

    if (currentUser && !currentUser.isGuest && currentUser.id) {
      getUserPrimaryOrganization({ id: currentUser.id, email: currentUser.email })
        .then((org) => {
          setActiveOrg(org);
          if (currentUser.id !== candidate.userId) {
            recordProfileView({
              targetUserId: candidate.userId,
              viewer: {
                id: currentUser.id,
                fullName: currentUser.fullName,
                qualification: currentUser.role || 'Healthcare Professional',
                email: currentUser.email,
              },
              viewerOrganization: viewerOrgName || org?.name,
            });
          }
        })
        .catch(() => {});
    }
  }, [candidate?.userId, currentUser?.id]);

  if (!candidate) return null;

  const isSelf = currentUser?.id === candidate.userId;
  const openToLabel =
    candidate.openTo === 'both'
      ? 'Open for Job & Internship'
      : candidate.openTo === 'internship'
      ? 'Open for Internship'
      : 'Open for Job';

  const handleRateCandidate = async (star: number) => {
    if (!requireAuth({
      title: 'Sign In to Rate Candidate',
      message: 'Please sign in to submit a real rating for this candidate.',
      actionText: 'Submit Rating',
    })) {
      return;
    }
    if (!currentUser?.id) return;
    setSavingRating(true);
    setSelectedStar(star);
    try {
      const res = await submitWorkProfileRating({
        targetUserId: candidate.userId,
        raterUserId: currentUser.id,
        raterName: currentUser.fullName,
        score: star,
      });
      setAvgRating(res.averageRating);
      setRatingCount(res.ratingCount);
      setRatingSuccess(true);
    } finally {
      setSavingRating(false);
    }
  };

  const handleDownloadPdf = () => {
    const file = downloadCvAsPdf(candidate);
    setDownloadNote(`Downloaded ${file}`);
  };

  const mailtoHref = buildEmployerReachOutMailto({
    candidate,
    organizationName: viewerOrgName || activeOrg?.name,
    senderName: currentUser && !currentUser.isGuest ? currentUser.fullName : undefined,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 text-left"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white dark:bg-[#121824] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#f59e0b]">
              {openToLabel}
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
              {candidate.fullName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Candidate Summary & Rating Bar */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {candidate.headline || candidate.qualification}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span>{candidate.qualification}</span>
                </span>
                {candidate.cvData?.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{candidate.cvData.location}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1">
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4 fill-[#f59e0b] text-[#f59e0b]" />
                <span className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {avgRating.toFixed(1)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  ({ratingCount} {ratingCount === 1 ? 'rating' : 'ratings'})
                </span>
              </div>

              {!isSelf && (
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-slate-500 mr-1">Rate:</span>
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = (hoverStar || selectedStar) >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        disabled={savingRating}
                        onMouseEnter={() => setHoverStar(star)}
                        onMouseLeave={() => setHoverStar(0)}
                        onClick={() => handleRateCandidate(star)}
                        className="p-0.5 cursor-pointer"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`w-4 h-4 transition-colors ${
                            active
                              ? 'fill-[#f59e0b] text-[#f59e0b]'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      </button>
                    );
                  })}
                  {ratingSuccess && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 ml-1" />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Styled CV Preview */}
          <CvRenderer profile={candidate} />

          {downloadNote && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{downloadNote}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="flex-1 h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#f59e0b]" />
            <span>Download CV (PDF)</span>
          </button>

          <a
            href={mailtoHref}
            className="flex-1 h-11 px-4 rounded-xl bg-[#002147] dark:bg-[#1B447A] hover:bg-[#001733] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm"
          >
            <Mail className="w-4 h-4 text-[#f59e0b]" />
            <span>Reach Out via Email</span>
          </a>
        </div>
      </div>
    </div>
  );
};
