import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  Briefcase,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  CVData,
  CVTemplateId,
  ProfileViewRecord,
  WorkOpenToType,
  WorkProfile,
} from '../../types';
import {
  createEmptyCVData,
  saveWorkProfile,
  subscribeProfileViewsForUser,
  subscribeUserWorkProfile,
} from '../../services/careerService';
import {
  CV_TEMPLATES,
  downloadCvAsPdf,
  pickDefaultTemplateForUser,
} from '../../utils/cvPdfGenerator';
import { CvRenderer } from './CvRenderer';
import { ProfileViewsModal } from './ProfileViewsModal';

interface WorkProfileCVModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'availability' | 'cv';
}

function parseCommaOrLineList(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const WorkProfileCVModal: React.FC<WorkProfileCVModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'availability',
}) => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'availability' | 'cv'>(initialTab);
  const [existingProfile, setExistingProfile] = useState<WorkProfile | null>(null);
  const [views, setViews] = useState<ProfileViewRecord[]>([]);
  const [showViewsModal, setShowViewsModal] = useState(false);

  // Availability & Profile State
  const [qualification, setQualification] = useState('');
  const [headline, setHeadline] = useState('');
  const [openTo, setOpenTo] = useState<WorkOpenToType>('job');
  const [isAvailable, setIsAvailable] = useState(true);
  const [publicConsentAccepted, setPublicConsentAccepted] = useState(false);
  const [selfRating, setSelfRating] = useState<number>(5);
  const [cvTemplateId, setCvTemplateId] = useState<CVTemplateId>('navy_executive');

  // CV Form State
  const [cvData, setCvData] = useState<CVData>(() => createEmptyCVData());
  const [certsInput, setCertsInput] = useState('');
  const [membershipsInput, setMembershipsInput] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [interestsInput, setInterestsInput] = useState('');

  // Feedback
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen || !currentUser?.id) return;

    const unsubProf = subscribeUserWorkProfile(currentUser.id, (prof) => {
      if (prof) {
        setExistingProfile(prof);
        setQualification(prof.qualification || currentUser.role || 'Qualified Radiographer');
        setHeadline(prof.headline || prof.cvData?.headline || '');
        setOpenTo(prof.openTo || 'job');
        setIsAvailable(Boolean(prof.isAvailable));
        setPublicConsentAccepted(Boolean(prof.publicConsentAccepted));
        setSelfRating(Number(prof.selfRating) || 5);
        setCvTemplateId(prof.cvTemplateId || pickDefaultTemplateForUser(currentUser.id));
        const loadedCv = prof.cvData || createEmptyCVData({
          fullName: currentUser.fullName,
          email: currentUser.email,
          qualification: currentUser.role,
        });
        setCvData(loadedCv);
        setCertsInput((loadedCv.certifications || []).join(', '));
        setMembershipsInput((loadedCv.memberships || []).join(', '));
        setSkillsInput((loadedCv.skills || []).join(', '));
        setInterestsInput((loadedCv.interests || []).join(', '));
      } else {
        setExistingProfile(null);
        setQualification(currentUser.role || 'Qualified Radiographer');
        setHeadline(currentUser.role || 'Radiographer');
        setCvTemplateId(pickDefaultTemplateForUser(currentUser.id));
        setCvData(
          createEmptyCVData({
            fullName: currentUser.fullName,
            email: currentUser.email,
            qualification: currentUser.role,
          })
        );
      }
    });

    const unsubViews = subscribeProfileViewsForUser(currentUser.id, (list) => {
      setViews(list);
    });

    return () => {
      unsubProf();
      unsubViews();
    };
  }, [isOpen, currentUser?.id]);

  if (!isOpen || !currentUser) return null;

  const buildCurrentProfileDraft = (): Omit<
    WorkProfile,
    'createdAt' | 'updatedAt' | 'averageRating' | 'ratingCount'
  > => {
    const cleanCv: CVData = {
      ...cvData,
      fullName: (cvData.fullName || currentUser.fullName || '').trim(),
      email: (cvData.email || currentUser.email || '').trim(),
      headline: (cvData.headline || headline || qualification).trim(),
      certifications: parseCommaOrLineList(certsInput),
      memberships: parseCommaOrLineList(membershipsInput),
      skills: parseCommaOrLineList(skillsInput),
      interests: parseCommaOrLineList(interestsInput),
    };

    return {
      id: currentUser.id,
      userId: currentUser.id,
      fullName: cleanCv.fullName || currentUser.fullName,
      email: cleanCv.email || currentUser.email,
      qualification: qualification.trim() || currentUser.role || 'Radiography Professional',
      headline: headline.trim() || cleanCv.headline || qualification.trim(),
      openTo,
      isAvailable,
      publicConsentAccepted,
      cvTemplateId,
      cvData: cleanCv,
      selfRating,
      profileViewsCount: Math.max(views.length, existingProfile?.profileViewsCount || 0),
    };
  };

  const handleSaveProfile = async (options?: { downloadPdfAfter?: boolean; previewAfter?: boolean }) => {
    setErrorMsg(null);
    setStatusMsg(null);

    if (isAvailable && !publicConsentAccepted) {
      setErrorMsg('Please confirm the public visibility notice before publishing your availability.');
      setActiveTab('availability');
      return;
    }

    const draft = buildCurrentProfileDraft();
    if (!draft.fullName || !draft.email) {
      setErrorMsg('Please provide your full name and email address.');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveWorkProfile(draft);
      setExistingProfile(saved);
      if (options?.previewAfter) setShowPreview(true);
      if (options?.downloadPdfAfter) {
        const fileName = downloadCvAsPdf(saved);
        setStatusMsg(`CV saved and downloaded as ${fileName}.`);
      } else if (options?.previewAfter) {
        setStatusMsg('Modern CV created and saved to your work profile.');
      } else {
        setStatusMsg(
          saved.isAvailable
            ? 'Your availability & work profile are now live on StudiRad.'
            : 'Work profile saved privately.'
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save work profile right now.');
    } finally {
      setSaving(false);
    }
  };

  const previewProfile: WorkProfile = {
    ...buildCurrentProfileDraft(),
    averageRating: existingProfile?.averageRating || selfRating,
    ratingCount: existingProfile?.ratingCount || 1,
    createdAt: existingProfile?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const viewCount = Math.max(views.length, existingProfile?.profileViewsCount || 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 text-left"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white dark:bg-[#121824] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#002147] text-[#f59e0b] flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                Work Profile &amp; CV
              </h2>
              <button
                type="button"
                onClick={() => setShowViewsModal(true)}
                className="text-xs font-semibold text-[#002147] dark:text-[#38BDF8] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#f59e0b]" />
                <span>{viewCount} {viewCount === 1 ? 'person' : 'people'} viewed your profile</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Nav Tabs */}
        <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F17]/60 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('availability')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'availability'
                  ? 'bg-[#002147] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Availability
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cv')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'cv'
                  ? 'bg-[#002147] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              CV Builder
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* ================= TAB 1: AVAILABILITY ================= */}
          {activeTab === 'availability' && (
            <div className="space-y-4">
              {/* Public Notice Box */}
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    <strong>Public Showcase Notice:</strong> All posted work availabilities, ratings, and CV profiles are visible to all employers, organizations, and users on StudiRad.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publicConsentAccepted}
                    onChange={(e) => setPublicConsentAccepted(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#002147]"
                  />
                  <span>I understand my availability and CV will be publicly visible</span>
                </label>
              </div>

              {/* Publish Availability Switch */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Show as Available for Work
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Appear in the Home showcase &amp; employer sourcing list
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isAvailable}
                  onClick={() => setIsAvailable(!isAvailable)}
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                    isAvailable ? 'bg-[#f59e0b]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      isAvailable ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Open For */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Open For
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'job' as WorkOpenToType, label: 'Job' },
                    { id: 'internship' as WorkOpenToType, label: 'Internship' },
                    { id: 'both' as WorkOpenToType, label: 'Job & Internship' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOpenTo(opt.id)}
                      className={`h-11 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        openTo === opt.id
                          ? 'bg-[#002147] text-white border-[#002147]'
                          : 'bg-white dark:bg-[#161F30] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Qualification / Cadre
                  </label>
                  <input
                    type="text"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="e.g., B.Sc. Radiography / MRI Technologist"
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Role Headline
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g., CT & Ultrasound Radiographer"
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Real Self-Rating (Ranking Driver) */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-[#f59e0b]" />
                      <span>Your Self-Rating</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Highest-rated profiles lead the top of the Home showcase
                    </p>
                  </div>
                  <span className="text-sm font-extrabold text-[#002147] dark:text-[#38BDF8] tabular-nums">
                    {(existingProfile?.averageRating || selfRating).toFixed(1)} ★
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setSelfRating(star)}
                      className="p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label={`Set self-rating ${star}`}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          selfRating >= star
                            ? 'fill-[#f59e0b] text-[#f59e0b]'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 ml-1">
                    {selfRating} / 5
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveProfile()}
                className="w-full h-11 rounded-xl bg-[#002147] dark:bg-[#1B447A] hover:bg-[#001733] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>Save Availability Profile</span>
              </button>
            </div>
          )}

          {/* ================= TAB 2: CV BUILDER & PDF ================= */}
          {activeTab === 'cv' && (
            <div className="space-y-4">
              {/* Template Picker */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Modern CV Design Style
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CV_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setCvTemplateId(tpl.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        cvTemplateId === tpl.id
                          ? 'border-[#002147] dark:border-[#38BDF8] bg-slate-50 dark:bg-[#161F30] ring-1 ring-[#002147]'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: tpl.accentHex }}
                        />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {tpl.name}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {tpl.tagline}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Core Identity Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Full Name</label>
                  <input
                    type="text"
                    value={cvData.fullName}
                    onChange={(e) => setCvData({ ...cvData, fullName: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Email</label>
                  <input
                    type="email"
                    value={cvData.email}
                    onChange={(e) => setCvData({ ...cvData, email: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Phone</label>
                  <input
                    type="text"
                    value={cvData.phone}
                    onChange={(e) => setCvData({ ...cvData, phone: e.target.value })}
                    placeholder="+234..."
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Location</label>
                  <input
                    type="text"
                    value={cvData.location}
                    onChange={(e) => setCvData({ ...cvData, location: e.target.value })}
                    placeholder="City, Country"
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Summary */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Professional Summary
                </label>
                <textarea
                  rows={3}
                  value={cvData.summary}
                  onChange={(e) => setCvData({ ...cvData, summary: e.target.value })}
                  placeholder="Concise overview of your clinical imaging experience, strengths, and career goals..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                />
              </div>

              {/* Work Experience */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Work Experience
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCvData({
                        ...cvData,
                        experience: [
                          ...cvData.experience,
                          { id: `exp_${Date.now()}`, role: '', organization: '', period: '', highlights: '' },
                        ],
                      })
                    }
                    className="text-xs font-bold text-[#002147] dark:text-[#38BDF8] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Role</span>
                  </button>
                </div>
                {cvData.experience.map((exp, idx) => (
                  <div key={exp.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Role / Title"
                        value={exp.role}
                        onChange={(e) => {
                          const next = [...cvData.experience];
                          next[idx] = { ...exp, role: e.target.value };
                          setCvData({ ...cvData, experience: next });
                        }}
                        className="h-10 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Hospital / Center"
                        value={exp.organization}
                        onChange={(e) => {
                          const next = [...cvData.experience];
                          next[idx] = { ...exp, organization: e.target.value };
                          setCvData({ ...cvData, experience: next });
                        }}
                        className="h-10 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Period (e.g. 2023–Present)"
                          value={exp.period}
                          onChange={(e) => {
                            const next = [...cvData.experience];
                            next[idx] = { ...exp, period: e.target.value };
                            setCvData({ ...cvData, experience: next });
                          }}
                          className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        {cvData.experience.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCvData({
                                ...cvData,
                                experience: cvData.experience.filter((_, i) => i !== idx),
                              })
                            }
                            className="p-2 text-rose-500 cursor-pointer"
                            aria-label="Remove role"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Key duties & achievements..."
                      value={exp.highlights}
                      onChange={(e) => {
                        const next = [...cvData.experience];
                        next[idx] = { ...exp, highlights: e.target.value };
                        setCvData({ ...cvData, experience: next });
                      }}
                      className="w-full p-2.5 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                ))}
              </div>

              {/* Educational Qualifications */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Educational Qualifications
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCvData({
                        ...cvData,
                        education: [
                          ...cvData.education,
                          { id: `edu_${Date.now()}`, degree: '', institution: '', year: '' },
                        ],
                      })
                    }
                    className="text-xs font-bold text-[#002147] dark:text-[#38BDF8] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Qualification</span>
                  </button>
                </div>
                {cvData.education.map((edu, idx) => (
                  <div key={edu.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Degree / Diploma"
                      value={edu.degree}
                      onChange={(e) => {
                        const next = [...cvData.education];
                        next[idx] = { ...edu, degree: e.target.value };
                        setCvData({ ...cvData, education: next });
                      }}
                      className="h-10 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="University / Institution"
                      value={edu.institution}
                      onChange={(e) => {
                        const next = [...cvData.education];
                        next[idx] = { ...edu, institution: e.target.value };
                        setCvData({ ...cvData, education: next });
                      }}
                      className="h-10 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Year"
                        value={edu.year}
                        onChange={(e) => {
                          const next = [...cvData.education];
                          next[idx] = { ...edu, year: e.target.value };
                          setCvData({ ...cvData, education: next });
                        }}
                        className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      {cvData.education.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCvData({
                              ...cvData,
                              education: cvData.education.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-2 text-rose-500 cursor-pointer"
                          aria-label="Remove education"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Comma-separated Vital Sections */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Certifications (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={certsInput}
                    onChange={(e) => setCertsInput(e.target.value)}
                    placeholder="RRBN License, BLS, MRI Safety"
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Memberships (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={membershipsInput}
                    onChange={(e) => setMembershipsInput(e.target.value)}
                    placeholder="ARN, ISRRT, SoR"
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Skills (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={skillsInput}
                    onChange={(e) => setSkillsInput(e.target.value)}
                    placeholder="CT Contrast Protocols, Doppler US, PACS"
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Interests (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={interestsInput}
                    onChange={(e) => setInterestsInput(e.target.value)}
                    placeholder="Interventional Radiology, Clinical Research"
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Other Vital Information
                </label>
                <textarea
                  rows={2}
                  value={cvData.additionalInfo || ''}
                  onChange={(e) => setCvData({ ...cvData, additionalInfo: e.target.value })}
                  placeholder="Languages, license registration number, earliest start date, referees available on request..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveProfile({ previewAfter: true })}
                  className="flex-1 h-11 rounded-xl bg-[#002147] dark:bg-[#1B447A] hover:bg-[#001733] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4 text-[#f59e0b]" />}
                  <span>Create CV</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveProfile({ previewAfter: true, downloadPdfAfter: true })}
                  className="flex-1 h-11 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>Download CV (PDF)</span>
                </button>
              </div>

              {showPreview && (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Live CV Preview
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadCvAsPdf(previewProfile)}
                      className="text-xs font-bold text-[#002147] dark:text-[#38BDF8] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                  <CvRenderer profile={previewProfile} />
                </div>
              )}
            </div>
          )}

     
        </div>
      </div>

      {/* Profile Views List Modal */}
      <ProfileViewsModal
        isOpen={showViewsModal}
        onClose={() => setShowViewsModal(false)}
        views={views}
      />
    </div>
  );
};
