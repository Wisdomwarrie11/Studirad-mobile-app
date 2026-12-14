import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Mail,
  Plus,
  Search,
  Star,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { OrganizationProfile, WorkProfile } from '../../types';
import {
  createOrganizationOpportunity,
  isUserEligibleForOrganization,
  normalizeOrganizationMembers,
  saveOrganizationProfile,
  subscribeAvailableWorkProfiles,
  subscribeOrganizations,
} from '../../services/careerService';
import { CandidateProfileModal } from './CandidateProfileModal';

interface OrganizationPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'post' | 'candidates' | 'org';
}

export const OrganizationPortalModal: React.FC<OrganizationPortalModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'post',
}) => {
  const { currentUser, requireAuth } = useAuth();
  const [activeTab, setActiveTab] = useState<'post' | 'candidates' | 'org'>(initialTab);
  const [organizations, setOrganizations] = useState<OrganizationProfile[]>([]);
  const [candidates, setCandidates] = useState<WorkProfile[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<WorkProfile | null>(null);

  // Selected Org ID for posting or editing
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');

  // Org Registration Form
  const [editingOrgId, setEditingOrgId] = useState<string>('');
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgLocation, setOrgLocation] = useState('');
  const [orgWebsite, setOrgWebsite] = useState('');
  const [orgDescription, setOrgDescription] = useState('');
  const [memberInputs, setMemberInputs] = useState<string[]>(['', '', '']);

  // Post Opportunity Form
  const [oppTitle, setOppTitle] = useState('');
  const [oppCategory, setOppCategory] = useState<'job' | 'internship' | 'scholarship'>('job');
  const [oppTypeLabel, setOppTypeLabel] = useState('Full-time');
  const [oppEmployerEmail, setOppEmployerEmail] = useState('');
  const [oppLocation, setOppLocation] = useState('');
  const [oppRate, setOppRate] = useState('');
  const [oppSpecialty, setOppSpecialty] = useState('');
  const [oppDeadline, setOppDeadline] = useState('');
  const [oppExperience, setOppExperience] = useState('');
  const [oppUrgent, setOppUrgent] = useState(false);
  const [oppRequirements, setOppRequirements] = useState('');
  const [oppDescription, setOppDescription] = useState('');
  const [oppLink, setOppLink] = useState('');

  // Candidate Search
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidateFilter, setCandidateFilter] = useState<'all' | 'job' | 'internship'>('all');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const u1 = subscribeOrganizations((list) => setOrganizations(list));
    const u2 = subscribeAvailableWorkProfiles((list) => setCandidates(list));
    return () => {
      u1();
      u2();
    };
  }, [isOpen]);

  const myOrganizations = useMemo(() => {
    if (!currentUser || currentUser.isGuest) return [];
    return organizations.filter((org) => isUserEligibleForOrganization(org, currentUser));
  }, [organizations, currentUser]);

  const activePostingOrg = useMemo(() => {
    if (myOrganizations.length === 0) return null;
    return myOrganizations.find((o) => o.id === selectedOrgId) || myOrganizations[0];
  }, [myOrganizations, selectedOrgId]);

  useEffect(() => {
    if (activePostingOrg) {
      if (!selectedOrgId) setSelectedOrgId(activePostingOrg.id);
      if (!oppEmployerEmail) setOppEmployerEmail(activePostingOrg.email);
      if (!oppLocation) setOppLocation(activePostingOrg.location);
    }
  }, [activePostingOrg?.id]);

  const filteredCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      const matchesFilter =
        candidateFilter === 'all' ||
        c.openTo === 'both' ||
        c.openTo === candidateFilter;
      const matchesQuery =
        !q ||
        c.fullName.toLowerCase().includes(q) ||
        c.qualification.toLowerCase().includes(q) ||
        c.headline.toLowerCase().includes(q) ||
        (c.cvData?.skills || []).some((s) => s.toLowerCase().includes(q));
      return matchesFilter && matchesQuery;
    });
  }, [candidates, candidateSearch, candidateFilter]);

  if (!isOpen) return null;

  const loadOrgForEdit = (org: OrganizationProfile) => {
    setEditingOrgId(org.id);
    setOrgName(org.name);
    setOrgEmail(org.email);
    setOrgLocation(org.location);
    setOrgWebsite(org.website || '');
    setOrgDescription(org.description || '');
    const members = [...(org.memberEmails || [])];
    while (members.length < 3) members.push('');
    setMemberInputs(members.slice(0, 3));
    setErrorMsg(null);
    setStatusMsg(null);
  };

  const resetOrgForm = () => {
    setEditingOrgId('');
    setOrgName('');
    setOrgEmail(currentUser?.email || '');
    setOrgLocation('');
    setOrgWebsite('');
    setOrgDescription('');
    setMemberInputs(['', '', '']);
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (!requireAuth({
      title: 'Sign In to Register Organization',
      message: 'Sign in or create an account to register an organization and post opportunities.',
      actionText: 'Register Organization',
    })) {
      return;
    }
    if (!currentUser?.id || !orgName.trim() || !orgEmail.trim()) {
      setErrorMsg('Organization name and official email are required.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await saveOrganizationProfile({
        id: editingOrgId || undefined,
        name: orgName,
        email: orgEmail,
        location: orgLocation || 'Nigeria',
        website: orgWebsite,
        description: orgDescription,
        ownerUid: currentUser.id,
        ownerEmail: currentUser.email,
        ownerName: currentUser.fullName,
        memberEmails: normalizeOrganizationMembers(memberInputs, currentUser.email),
      });
      setSelectedOrgId(saved.id);
      setOppEmployerEmail(saved.email);
      setOppLocation(saved.location);
      setStatusMsg(
        `Organization "${saved.name}" saved with ${saved.memberEmails.length} additional eligible member(s).`
      );
      resetOrgForm();
      setActiveTab('post');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save organization right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostOpportunity = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (!requireAuth({
      title: 'Sign In to Post Opportunity',
      message: 'Please sign in as an organization owner or eligible member to publish openings.',
      actionText: 'Post Opportunity',
    })) {
      return;
    }
    if (!activePostingOrg || !currentUser?.id) {
      setErrorMsg('Register or join an organization first before posting an opportunity.');
      setActiveTab('org');
      return;
    }
    if (!oppTitle.trim() || !oppDescription.trim()) {
      setErrorMsg('Role title and description are required.');
      return;
    }

    setSubmitting(true);
    try {
      await createOrganizationOpportunity({
        organization: activePostingOrg,
        postedByUid: currentUser.id,
        postedByName: currentUser.fullName,
        title: oppTitle,
        opportunityType: oppCategory,
        typeLabel:
          oppCategory === 'internship'
            ? 'Internship'
            : oppCategory === 'scholarship'
            ? 'Scholarship'
            : oppTypeLabel,
        location: oppLocation || activePostingOrg.location,
        rate: oppRate,
        specialty: oppSpecialty,
        deadline: oppDeadline,
        experienceLevel: oppExperience,
        urgent: oppUrgent,
        employerEmail: oppEmployerEmail || activePostingOrg.email,
        description: oppDescription,
        requirements: oppRequirements
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        link: oppLink,
      });

      setStatusMsg(`Published "${oppTitle.trim()}" under ${activePostingOrg.name}.`);
      setOppTitle('');
      setOppRate('');
      setOppSpecialty('');
      setOppDeadline('');
      setOppExperience('');
      setOppRequirements('');
      setOppDescription('');
      setOppLink('');
      setOppUrgent(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to post opportunity.');
    } finally {
      setSubmitting(false);
    }
  };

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
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#002147] text-[#f59e0b] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Organization Hiring &amp; Opportunities
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Post vacancies &amp; source verified StudiRad talent
              </p>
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
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('post')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'post'
                  ? 'bg-[#002147] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Post Opportunity
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('candidates')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'candidates'
                  ? 'bg-[#002147] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Source Talent ({candidates.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('org')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'org'
                  ? 'bg-[#002147] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Organizations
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

          {/* ================= TAB 1: POST OPPORTUNITY ================= */}
          {activeTab === 'post' && (
            <>
              {myOrganizations.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 text-center space-y-3">
                  <Building2 className="w-8 h-8 text-[#f59e0b] mx-auto" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Register Your Organization First
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                    Register your hospital, imaging center, or organization—and optionally add up to 3 team member emails eligible to post openings.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('org')}
                    className="h-11 px-5 rounded-xl bg-[#002147] text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#f59e0b]" />
                    <span>Register Organization</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handlePostOpportunity} className="space-y-3.5">
                  {/* Select Eligible Organization */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Posting Organization
                    </label>
                    <select
                      value={activePostingOrg?.id || ''}
                      onChange={(e) => {
                        const found = myOrganizations.find((o) => o.id === e.target.value);
                        setSelectedOrgId(e.target.value);
                        if (found) {
                          setOppEmployerEmail(found.email);
                          setOppLocation(found.location);
                        }
                      }}
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold"
                    >
                      {myOrganizations.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name} ({org.ownerUid === currentUser?.id ? 'Owner' : 'Eligible Member'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Category
                      </label>
                      <select
                        value={oppCategory}
                        onChange={(e) => setOppCategory(e.target.value as 'job' | 'internship' | 'scholarship')}
                        className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                      >
                        <option value="job">Job Vacancy</option>
                        <option value="internship">Clinical Internship</option>
                        <option value="scholarship">Scholarship / Fellowship</option>
                      </select>
                    </div>

                    {oppCategory === 'job' && (
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Employment Type
                        </label>
                        <select
                          value={oppTypeLabel}
                          onChange={(e) => setOppTypeLabel(e.target.value)}
                          className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                        >
                          <option value="Full-time">Full-time</option>
                          <option value="Permanent">Permanent</option>
                          <option value="NHS Locum">Locum</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Role / Opportunity Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={oppTitle}
                        onChange={(e) => setOppTitle(e.target.value)}
                        placeholder="e.g. Senior MRI Radiographer"
                        className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Receiving Email for CVs *
                      </label>
                      <input
                        type="email"
                        required
                        value={oppEmployerEmail}
                        onChange={(e) => setOppEmployerEmail(e.target.value)}
                        placeholder="careers@hospital.org"
                        className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Location
                      </label>
                      <input
                        type="text"
                        value={oppLocation}
                        onChange={(e) => setOppLocation(e.target.value)}
                        placeholder="Lagos / London"
                        className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Remuneration / Band
                      </label>
                      <input
                        type="text"
                        value={oppRate}
                        onChange={(e) => setOppRate(e.target.value)}
                        placeholder="Competitive / Band 6"
                        className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Deadline
                      </label>
                      <input
                        type="date"
                        value={oppDeadline}
                        onChange={(e) => setOppDeadline(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Modality / Specialty
                      </label>
                      <input
                        type="text"
                        value={oppSpecialty}
                        onChange={(e) => setOppSpecialty(e.target.value)}
                        placeholder="CT, MRI, Ultrasound"
                        className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        External Link (Optional)
                      </label>
                      <input
                        type="url"
                        value={oppLink}
                        onChange={(e) => setOppLink(e.target.value)}
                        placeholder="https://..."
                        className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Overview &amp; Role Description *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={oppDescription}
                      onChange={(e) => setOppDescription(e.target.value)}
                      placeholder="Describe responsibilities, equipment/modalities, shift pattern..."
                      className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Requirements (one per line or comma-separated)
                    </label>
                    <textarea
                      rows={2}
                      value={oppRequirements}
                      onChange={(e) => setOppRequirements(e.target.value)}
                      placeholder="Valid practicing license, 2+ years CT experience"
                      className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={oppUrgent}
                      onChange={(e) => setOppUrgent(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#002147]"
                    />
                    <span>Mark as Urgent Vacancy</span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 rounded-xl bg-[#002147] dark:bg-[#1B447A] hover:bg-[#001733] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Briefcase className="w-4 h-4 text-[#f59e0b]" />}
                    <span>Publish Opportunity</span>
                  </button>
                </form>
              )}
            </>
          )}

          {/* ================= TAB 2: SOURCE CANDIDATES ================= */}
          {activeTab === 'candidates' && (
            <div className="space-y-3.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 flex items-center gap-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={candidateSearch}
                    onChange={(e) => setCandidateSearch(e.target.value)}
                    placeholder="Search candidates by name, modality, or qualification..."
                    className="w-full bg-transparent text-xs sm:text-sm focus:outline-none"
                  />
                </div>
                <select
                  value={candidateFilter}
                  onChange={(e) => setCandidateFilter(e.target.value as 'all' | 'job' | 'internship')}
                  className="h-11 px-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  <option value="all">All Available</option>
                  <option value="job">Open for Jobs</option>
                  <option value="internship">Open for Internships</option>
                </select>
              </div>

              {filteredCandidates.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 text-center space-y-1.5">
                  <Users className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800 dark:text-white">No matching candidates yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Registered professionals who publish their work availability and CV will appear here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredCandidates.map((cand) => {
                    const openLabel =
                      cand.openTo === 'both'
                        ? 'Job & Internship'
                        : cand.openTo === 'internship'
                        ? 'Internship'
                        : 'Job';
                    const ratingVal = Number(cand.averageRating) || Number(cand.selfRating) || 5;
                    return (
                      <div
                        key={cand.id}
                        onClick={() => setSelectedCandidate(cand)}
                        className="p-4 rounded-2xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 hover:border-[#002147] dark:hover:border-[#38BDF8] transition-all cursor-pointer space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {cand.fullName}
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {cand.headline || cand.qualification}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900 dark:text-white shrink-0">
                            <Star className="w-3.5 h-3.5 fill-[#f59e0b] text-[#f59e0b]" />
                            {ratingVal.toFixed(1)}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#f59e0b]">
                            Open for {openLabel}
                          </span>
                          <span className="font-bold text-[#002147] dark:text-[#38BDF8] flex items-center gap-0.5">
                            <span>View CV</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 3: REGISTER ORGANIZATION & ELIGIBLE MEMBERS ================= */}
          {activeTab === 'org' && (
            <div className="space-y-5">
              {myOrganizations.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Your Eligible Organizations
                  </p>
                  <div className="space-y-2">
                    {myOrganizations.map((org) => (
                      <div
                        key={org.id}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {org.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {org.email} · {org.memberEmails.length}/3 member emails
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {org.ownerUid === currentUser?.id && (
                            <button
                              type="button"
                              onClick={() => loadOrgForEdit(org)}
                              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrgId(org.id);
                              setOppEmployerEmail(org.email);
                              setOppLocation(org.location);
                              setActiveTab('post');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#002147] text-white text-xs font-bold cursor-pointer"
                          >
                            Post
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveOrg} className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {editingOrgId ? 'Edit Organization & Members' : 'Register New Organization'}
                  </h3>
                  {editingOrgId && (
                    <button
                      type="button"
                      onClick={resetOrgForm}
                      className="text-xs font-bold text-[#f59e0b] cursor-pointer"
                    >
                      + New Org
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Organization Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="e.g. Crestline Imaging Center"
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Official Organization Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={orgEmail}
                      onChange={(e) => setOrgEmail(e.target.value)}
                      placeholder="hr@organization.org"
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Location
                    </label>
                    <input
                      type="text"
                      value={orgLocation}
                      onChange={(e) => setOrgLocation(e.target.value)}
                      placeholder="City / State / Country"
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Website (Optional)
                    </label>
                    <input
                      type="url"
                      value={orgWebsite}
                      onChange={(e) => setOrgWebsite(e.target.value)}
                      placeholder="https://..."
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                {/* Up to 3 Eligible Member Emails */}
                <div className="space-y-2 pt-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-[#f59e0b]" />
                    <span>Eligible Organization Member Emails (Optional, max 3)</span>
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Registered StudiRad users with these emails can also post opportunities under this organization.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {memberInputs.map((val, idx) => (
                      <input
                        key={idx}
                        type="email"
                        value={val}
                        onChange={(e) => {
                          const next = [...memberInputs];
                          next[idx] = e.target.value;
                          setMemberInputs(next);
                        }}
                        placeholder={`Member ${idx + 1} email`}
                        className="h-10 px-3 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-xl bg-[#002147] dark:bg-[#1B447A] hover:bg-[#001733] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{editingOrgId ? 'Update Organization' : 'Register Organization'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Candidate CV & Reach-Out Modal */}
      <CandidateProfileModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidate(null)}
        viewerOrgName={activePostingOrg?.name}
      />
    </div>
  );
};
