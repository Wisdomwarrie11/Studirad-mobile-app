import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useRequests, PrivateClassRequest } from '../../context/RequestContext';
import {
  subscribeUserEnrolledCourses,
  EnrolledCourseRecord,
  subscribeUserQuizAttempts,
  subscribeUserTutorBookings,
  subscribeOpportunities,
  loadUserGameProgress,
  GameAttemptRecord
} from '../../services/firebaseDataService';
import { subscribeLocums } from '../../services/locumService';
import {
  subscribeProfileViewsForUser,
  subscribeUserWorkProfile,
} from '../../services/careerService';
import { Opportunity, LocumProfile, QuizAttemptRecord, TutorBooking, WorkProfile, ProfileViewRecord } from '../../types';
import { formatTime12h, formatDateTime12h } from '../../utils/timeFormat';
import { 
  X, 
  Award, 
  DownloadCloud, 
  BookOpen, 
  Moon, 
  Sun,
  Bell, 
  ShieldCheck, 
  LogOut, 
  Trash2, 
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Calendar,
  Bookmark,
  HelpCircle,
  FileCheck2,
  FileText,
  Clock,
  Briefcase,
  Building2,
  Eye
} from 'lucide-react';
import { TutorApplicationModal } from '../modals/TutorApplicationModal';
import { InstructorStudioModal } from '../modals/InstructorStudioModal';
import { WorkProfileCVModal } from '../career/WorkProfileCVModal';
import { OrganizationPortalModal } from '../career/OrganizationPortalModal';
import { ProfileViewsModal } from '../career/ProfileViewsModal';

interface ProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onEditTopics: () => void;
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  isOpen,
  onClose,
  onEditTopics,
}) => {
  const {
    currentUser,
    signOut,
    deleteAccount,
    setScreen,
    openAuthWithTab,
    setActiveTab,
    updateUserPreferences,
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { requests } = useRequests();

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showTutorAppModal, setShowTutorAppModal] = useState(false);
  const [showInstructorStudioModal, setShowInstructorStudioModal] = useState(false);
  const [activeModalInfo, setActiveModalInfo] = useState<{
    title: string;
    content: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [enrolledCourses, setEnrolledCourses] = useState<EnrolledCourseRecord[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);
  const [gameActivity, setGameActivity] = useState<GameAttemptRecord[]>([]);
  const [tutorBookings, setTutorBookings] = useState<Array<TutorBooking & { referenceCode?: string; createdAt?: string }>>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [allLocums, setAllLocums] = useState<LocumProfile[]>([]);
  const [workProfile, setWorkProfile] = useState<WorkProfile | null>(null);
  const [profileViews, setProfileViews] = useState<ProfileViewRecord[]>([]);
  const [showWorkModal, setShowWorkModal] = useState(false);
  const [showOrgPortalModal, setShowOrgPortalModal] = useState(false);
  const [showViewsModal, setShowViewsModal] = useState(false);
  const [showSignOutModal, setShowSignOutModal] = useState(false);

  // Real enrolled courses
  useEffect(() => {
    if (currentUser?.id) {
      const unsub = subscribeUserEnrolledCourses(currentUser.id, (records) => {
        setEnrolledCourses(records || []);
      });
      return () => unsub?.();
    } else {
      setEnrolledCourses([]);
    }
  }, [currentUser?.id]);

  // Real quiz attempts + game practice history
  useEffect(() => {
    const uid = currentUser?.id || 'guest';
    const unsubQuiz = subscribeUserQuizAttempts(uid, (attempts) => {
      setQuizAttempts(attempts || []);
    });
    loadUserGameProgress(uid)
      .then((prog) => setGameActivity(Array.isArray(prog?.recentActivity) ? prog.recentActivity : []))
      .catch(() => {});
    return () => unsubQuiz?.();
  }, [currentUser?.id]);

  // Real 1-on-1 bookings + saved jobs & locums directory
  useEffect(() => {
    if (!currentUser?.id && !currentUser?.email) {
      setTutorBookings([]);
    }
    const unsubBookings = currentUser?.id || currentUser?.email
      ? subscribeUserTutorBookings(
          { userId: currentUser?.id, email: currentUser?.email },
          (list) => setTutorBookings(list || [])
        )
      : undefined;
    const unsubOpps = subscribeOpportunities((list) => setOpportunities(list || []));
    const unsubLocums = subscribeLocums((list) => setAllLocums(list || []));
    const unsubWork = currentUser?.id ? subscribeUserWorkProfile(currentUser.id, setWorkProfile) : undefined;
    const unsubViews = currentUser?.id ? subscribeProfileViewsForUser(currentUser.id, setProfileViews) : undefined;
    return () => {
      unsubBookings?.();
      unsubOpps?.();
      unsubLocums?.();
      unsubWork?.();
      unsubViews?.();
    };
  }, [currentUser?.id, currentUser?.email]);

  // Real scheduled 1-on-1 requests + bookings
  const privateClassRequests = requests.filter((r: any): r is PrivateClassRequest => r?.category === 'private_class');
  const totalScheduledCount = tutorBookings.length + privateClassRequests.length;

  // Real saved opportunity IDs & locum keys
  const savedOppIds: (string | number)[] = (() => {
    if (Array.isArray(currentUser?.savedOpportunityIds)) return currentUser.savedOpportunityIds;
    try {
      return JSON.parse(localStorage.getItem('studirad_saved_opps') || '[]');
    } catch {
      return [];
    }
  })();

  const savedLocumIds: string[] = (() => {
    if (Array.isArray(currentUser?.savedLocumIds)) return currentUser.savedLocumIds;
    try {
      return JSON.parse(localStorage.getItem('studirad_saved_locums') || '[]');
    } catch {
      return [];
    }
  })();

  const savedOpportunitiesList = opportunities.filter((opp) =>
    savedOppIds.some((id) => String(id) === String(opp.id))
  );
  const savedLocumsList = allLocums.filter((locum) => {
    const key = String(locum.email || locum.id || '').trim().toLowerCase();
    return key && savedLocumIds.some((k) => String(k).trim().toLowerCase() === key);
  });

  const mergedQuizAttempts: QuizAttemptRecord[] = (() => {
    const map = new Map<string, QuizAttemptRecord>();
    [...(quizAttempts || []), ...((currentUser?.quizScores as QuizAttemptRecord[] | undefined) || [])].forEach((item, idx) => {
      if (!item?.quizTitle) return;
      const k = item.id || `${item.quizTitle}_${item.date}_${idx}`;
      if (!map.has(k)) map.set(k, item);
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
    );
  })();

  if (!isOpen || !currentUser || currentUser.isGuest) return null;

  const classAlertsEnabled = currentUser?.classAlerts !== false;
  const pushAlertsEnabled = currentUser?.pushAlerts !== false;
  const wifiOnlyEnabled = Boolean(currentUser?.wifiOnlyDownloads);

  const topicDisplayNames: Record<string, string> = {
    xray: 'X-Ray & Plain Film',
    ct: 'Computed Tomography (CT)',
    mri: 'Magnetic Resonance Imaging (MRI)',
    ultrasound: 'Ultrasound & Sonography',
    mammography: 'Mammography',
    anatomy: 'Sectional Radiographic Anatomy',
    hospital_practice: 'Hospital Practice & Governance',
    rad_physics: 'Radiation Physics & IR(ME)R',
    general_radiography: 'General Radiography',
    ct_mri: 'CT & MRI',
    radiation_protection: 'Radiation Protection',
    research_cpd: 'Research & Academic Study',
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    await deleteAccount();
    setIsDeleting(false);
    setShowDeleteModal(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs transition-opacity animate-fadeIn text-slate-800 dark:text-slate-100 select-none">
      <div className="absolute inset-0" onClick={onClose}></div>

      {/* Slide-out Drawer Container */}
      <div 
        className="relative w-full max-w-sm h-full bg-[#F8FAFC] dark:bg-[#0B0F17] shadow-2xl flex flex-col z-10 overflow-hidden animate-slideLeft border-l border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white dark:bg-[#121824] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Account & Profile</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
          {/* User Profile Card */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#002147] text-white flex items-center justify-center font-bold text-base shrink-0">
                {currentUser?.fullName ? currentUser.fullName.charAt(0) : 'R'}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {currentUser?.fullName || 'Radiography Professional'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {currentUser?.email || 'authenticated'}
                </p>
                <span className="inline-block mt-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-[#002147] dark:text-blue-300 text-[10px] font-bold">
                  {currentUser?.isGuest ? 'Guest Learner' : currentUser?.role || 'Qualified Radiographer'}
                </span>
              </div>
            </div>

            {/* Enrolled Courses Metric */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400 font-medium flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#f59e0b]" />
                <span>Enrolled Courses</span>
              </span>
              <span className="font-bold text-[#002147] dark:text-[#38BDF8] font-mono">
                {enrolledCourses.length} active
              </span>
            </div>
          </div>

          {/* Be a Tutor / Instructor CTA Card */}
          {currentUser?.isInstructor || currentUser?.role === 'Clinical Instructor / Tutor' ? (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-[#002147] via-[#0A3266] to-[#002147] text-white border border-slate-700 shadow-sm space-y-2.5 text-left">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b] block">
                      Teaching Faculty
                    </span>
                    <h4 className="text-xs font-bold text-white">
                      Instructor Studio
                    </h4>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                  Approved
                </span>
              </div>
              <p className="text-[11px] text-slate-200 leading-snug">
                Manage your video courses and 1-on-1 private tutorial student bookings.
              </p>
              <button
                type="button"
                onClick={() => setShowInstructorStudioModal(true)}
                className="w-full py-2 px-3 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                <span>Open Instructor Studio</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : currentUser?.instructorStatus === 'pending' ? (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-left space-y-1.5">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <Clock className="w-4 h-4 text-[#f59e0b]" />
                <h4 className="text-xs font-bold">
                  Tutor Application Under Review
                </h4>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                Please check your email inbox within <strong>24–72 hours</strong> for verification feedback.
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-[#002147] via-[#0A3266] to-[#002147] text-white border border-slate-700 shadow-sm space-y-2.5 text-left">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b] block">
                      Teaching Faculty
                    </span>
                    <h4 className="text-xs font-bold text-white">
                      Be a Tutor / Instructor
                    </h4>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[#f59e0b] text-[10px] font-bold border border-amber-500/30">
                  Join
                </span>
              </div>
              <p className="text-[11px] text-slate-200 leading-snug">
                Upload specialized courses and offer 1-on-1 private tutorials to radiography scholars.
              </p>
              <button
                type="button"
                onClick={() => setShowTutorAppModal(true)}
                className="w-full py-2 px-3 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Be a Tutor / Instructor</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}


          {/* Section 0: Career, CV & Organizations */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Career, CV &amp; Hiring
            </span>

            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() => setShowWorkModal(true)}
                className="w-full p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Work Profile &amp; CV
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {workProfile?.isAvailable
                        ? `Available (${workProfile.openTo}) · ${(workProfile.averageRating || workProfile.selfRating || 5).toFixed(1)} ★`
                        : 'Set job/internship availability & build PDF CV'}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => setShowViewsModal(true)}
                className="w-full p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-[#f59e0b] flex items-center justify-center">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      {Math.max(profileViews.length, workProfile?.profileViewsCount || 0)}{' '}
                      {Math.max(profileViews.length, workProfile?.profileViewsCount || 0) === 1 ? 'person' : 'people'} viewed your profile
                    </span>
                    <span className="text-[10px] text-slate-400">
                      View names, qualifications &amp; organizations
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => setShowOrgPortalModal(true)}
                className="w-full p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Organization &amp; Post Opportunity
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Register org, add 3 members &amp; source talent
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>

          {/* Section 1: Learning, Courses & Quizzes */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Learning & Records
            </span>

            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-2xs">
              {/* My Courses & Progress */}
              <div 
                onClick={() => {
                  if (enrolledCourses.length === 0) {
                    setActiveModalInfo({
                      title: 'Enrolled Courses',
                      content: 'You have not enrolled in any courses yet. Browse the Learn library to start clinical imaging modules.',
                      actionLabel: 'Browse Courses',
                      onAction: () => {
                        onClose();
                        setActiveTab('learn');
                      }
                    });
                  } else {
                    const list = enrolledCourses.map((c, i) => `${i + 1}. ${c.title} — ${c.progressPercent}% complete`).join('\n');
                    setActiveModalInfo({
                      title: `Enrolled Courses (${enrolledCourses.length})`,
                      content: list,
                      actionLabel: 'Go to Learn',
                      onAction: () => {
                        onClose();
                        setActiveTab('learn');
                      }
                    });
                  }
                }}
                className="p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      My Enrolled Courses ({enrolledCourses.length})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {enrolledCourses.length === 0 ? 'No courses enrolled yet' : `${enrolledCourses.length} active course${enrolledCourses.length > 1 ? 's' : ''} in progress`}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              {/* Edit Specialty Topics */}
              <button
                onClick={onEditTopics}
                className="w-full p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-[#f59e0b] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Learning Interests ({currentUser?.selectedTopics?.length || 0})
                    </span>
                    <span className="text-[10px] text-slate-400 truncate block">
                      {currentUser?.selectedTopics && currentUser.selectedTopics.length > 0
                        ? currentUser.selectedTopics.map((id) => topicDisplayNames[id] || id).join(', ')
                        : 'No interests selected yet'}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {/* Quiz History */}
              <div 
                onClick={() => {
                  const totalHistoryCount = mergedQuizAttempts.length + gameActivity.length;
                  if (totalHistoryCount === 0) {
                    setActiveModalInfo({
                      title: 'Quiz & Practice History',
                      content: 'No completed quiz attempts or game practice runs recorded yet. Take a timed quiz in Learn or play Radiography Games to build your record.',
                      actionLabel: 'Browse Quizzes',
                      onAction: () => {
                        onClose();
                        setActiveTab('learn');
                      }
                    });
                  } else {
                    const quizLines = mergedQuizAttempts
                      .slice(0, 5)
                      .map((q, i) => `${i + 1}. ${q.quizTitle}: ${q.score}/${q.total} (${q.percent}%)`)
                      .join('\n');
                    const gameLines = gameActivity
                      .slice(0, 4)
                      .map((g, i) => `• ${g.category} (${g.mode.replace('_', ' ')}): ${g.points > 0 ? `+${g.points} pts` : g.correct ? 'Solved' : 'Attempted'}`)
                      .join('\n');
                    const combinedText = [
                      quizLines ? `Quizzes:\n${quizLines}` : '',
                      gameLines ? `Recent Practice:\n${gameLines}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n\n');
                    setActiveModalInfo({
                      title: `Quiz & Practice History (${totalHistoryCount})`,
                      content: combinedText,
                      actionLabel: 'Go to Learn',
                      onAction: () => {
                        onClose();
                        setActiveTab('learn');
                      }
                    });
                  }
                }}
                className="p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-400 flex items-center justify-center">
                    <HelpCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Quiz Scores &amp; Practice History ({mergedQuizAttempts.length + gameActivity.length})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {mergedQuizAttempts.length > 0
                        ? `Latest: ${mergedQuizAttempts[0].score}/${mergedQuizAttempts[0].total} (${mergedQuizAttempts[0].percent}%)`
                        : gameActivity.length > 0
                        ? `${gameActivity.length} practice runs logged`
                        : 'No attempts logged yet'}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              {/* My Bookings */}
              <div 
                onClick={() => {
                  if (totalScheduledCount === 0) {
                    setActiveModalInfo({
                      title: 'My 1-on-1 Sessions',
                      content: 'No scheduled 1-on-1 sessions yet. Book a clinical tutor session from Home or Services.',
                      actionLabel: 'Book a Session',
                      onAction: () => {
                        onClose();
                        setActiveTab('services');
                      }
                    });
                  } else {
                    const bkLines = tutorBookings.map(
                      (b, i) => `${i + 1}. ${b.topic} — ${b.tutorName} (${b.date} at ${formatTime12h(b.timeSlot) || b.timeSlot}) [${b.status}]`
                    );
                    const reqLines = privateClassRequests.map(
                      (s, i) => `${bkLines.length + i + 1}. ${s.subjectTopic} [${s.status}] (Ref: ${s.referenceCode})`
                    );
                    setActiveModalInfo({
                      title: `My 1-on-1 Sessions (${totalScheduledCount})`,
                      content: [...bkLines, ...reqLines].join('\n'),
                      actionLabel: 'Manage in Services',
                      onAction: () => {
                        onClose();
                        setActiveTab('services');
                      }
                    });
                  }
                }}
                className="p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      My 1-on-1 Sessions ({totalScheduledCount})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {totalScheduledCount === 0
                        ? 'No scheduled sessions'
                        : `${totalScheduledCount} active session${totalScheduledCount > 1 ? 's' : ''}`}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              {/* Saved Opportunities & Locums */}
              <div 
                onClick={() => {
                  const totalSaved = savedOpportunitiesList.length + savedLocumsList.length;
                  if (totalSaved === 0) {
                    setActiveModalInfo({
                      title: 'Saved Locum & Job Vacancies',
                      content: 'No saved vacancies or locum radiographers yet. Bookmark hospital jobs, internships, or locums in the Opportunities tab.',
                      actionLabel: 'Browse Opportunities',
                      onAction: () => {
                        onClose();
                        setActiveTab('explore');
                      }
                    });
                  } else {
                    const oppLines = savedOpportunitiesList.map((o, i) => `${i + 1}. ${o.title} — ${o.organisation} (${o.location})`);
                    const locLines = savedLocumsList.map((l, i) => `${oppLines.length + i + 1}. Locum: ${l.fullName} (${l.specialties?.slice(0, 2).join(', ') || 'Radiographer'})`);
                    setActiveModalInfo({
                      title: `Saved Locum & Job Vacancies (${totalSaved})`,
                      content: [...oppLines, ...locLines].join('\n'),
                      actionLabel: 'Go to Opportunities',
                      onAction: () => {
                        onClose();
                        setActiveTab('explore');
                      }
                    });
                  }
                }}
                className="p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center">
                    <Bookmark className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Saved Locum &amp; Job Vacancies ({savedOpportunitiesList.length + savedLocumsList.length})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {savedOpportunitiesList.length + savedLocumsList.length === 0
                        ? 'No saved vacancies'
                        : `${savedOpportunitiesList.length} job${savedOpportunitiesList.length === 1 ? '' : 's'} · ${savedLocumsList.length} locum${savedLocumsList.length === 1 ? '' : 's'}`}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </div>
          </div>

          {/* Section 2: App Preferences */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Settings & Offline
            </span>

            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-2xs">
              {/* Dark Contrast */}
              <div className="p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-amber-400 flex items-center justify-center">
                    {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-500" />}
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Clinical Dark Mode
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Currently {isDark ? 'Active' : 'Off (Light Mode)'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={toggleTheme}
                  role="switch"
                  aria-checked={isDark}
                  aria-label="Toggle Clinical Dark Mode"
                  className={`w-10 h-6 rounded-full transition-colors relative p-0.5 ${
                    isDark ? 'bg-[#002147] border border-blue-600' : 'bg-slate-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      isDark ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Class Alerts */}
              <div className="p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-amber-400 flex items-center justify-center">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Class &amp; Live Alerts
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Reminders for live classes &amp; tutorials
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={classAlertsEnabled}
                  aria-label="Toggle Class and Live Alerts"
                  onClick={() => updateUserPreferences({ classAlerts: !classAlertsEnabled })}
                  className={`w-10 h-6 rounded-full transition-colors relative p-0.5 cursor-pointer ${
                    classAlertsEnabled ? 'bg-[#f59e0b]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      classAlertsEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Push Alerts */}
              <div className="p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-sky-400 flex items-center justify-center">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Job &amp; System Push Alerts
                    </span>
                    <span className="text-[10px] text-slate-400">
                      New vacancies, bookings &amp; updates
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={pushAlertsEnabled}
                  aria-label="Toggle Job and System Push Alerts"
                  onClick={() => updateUserPreferences({ pushAlerts: !pushAlertsEnabled })}
                  className={`w-10 h-6 rounded-full transition-colors relative p-0.5 cursor-pointer ${
                    pushAlertsEnabled ? 'bg-[#f59e0b]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      pushAlertsEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Wi-Fi Only Downloads */}
              <div className="p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-emerald-400 flex items-center justify-center">
                    <DownloadCloud className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Download Over Wi-Fi Only
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Save mobile data on clinical rounds
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={wifiOnlyEnabled}
                  aria-label="Toggle Download Over Wi-Fi Only"
                  onClick={() => updateUserPreferences({ wifiOnlyDownloads: !wifiOnlyEnabled })}
                  className={`w-10 h-6 rounded-full transition-colors relative p-0.5 cursor-pointer ${
                    wifiOnlyEnabled ? 'bg-[#002147] dark:bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      wifiOnlyEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Section 3: Legal, Terms & Support */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Legal & Support
            </span>

            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-2xs">
              <div 
                onClick={() => setActiveModalInfo({
                  title: 'Help & Academic Support',
                  content: 'Reach our academic team at support@studirad.org for curriculum guidance, tutoring bookings, research assistance, and technical support. Note: StudiRad provides educational enrichment only and does not issue CPD certificates at this time.'
                })}
                className="p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Help & Academic Support
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              <div 
                onClick={() => setActiveModalInfo({
                  title: 'Privacy Policy & Terms of Service',
                  content: 'Effective date: 8 December 2026. StudiRad collects only the information needed for accounts, learning features, AI Tutor, and file uploads (Firebase, Google Gemini, Cloudinary; no Paystack in the current mobile app). We do not sell personal data, and you can delete your account anytime in-app or at https://studirad.org/delete-account.',
                  actionLabel: 'Read Full Privacy Policy',
                  onAction: () => {
                    onClose();
                    window.history.pushState({}, '', '/privacy');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }
                })}
                className="p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Privacy Policy & Terms of Service
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </div>
          </div>

          {/* Section 4: Account Actions & App Store Account Deletion */}
          <div className="space-y-1.5 pt-2">
            <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-2xs">
              {/* Faculty & Admin Portal */}
              <button
                onClick={() => {
                  onClose();
                  if (currentUser?.isAdmin) {
                    setScreen('admin');
                  } else {
                    openAuthWithTab('adminLogin');
                  }
                }}
                className="w-full p-3 flex items-center justify-between text-left hover:bg-amber-50/50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Faculty & Admin Portal
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Push courses, classes & opportunities
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              {/* Sign Out */}
              <button
                type="button"
                onClick={() => setShowSignOutModal(true)}
                className="w-full p-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                    <LogOut className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Sign Out of StudiRad
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              {/* App Store Mandated Account Deletion (Guideline 5.1.1(v)) */}
              <button
                onClick={() => setShowDeleteModal(true)}
                className="w-full p-3 flex items-center justify-between text-left hover:bg-red-50/50 dark:hover:bg-red-950/30 transition-colors group cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-red-600 dark:text-red-400 block">
                      Delete Account
                    </span>
                    <span className="text-[10px] text-slate-400">
                      App Store Guideline 5.1.1(v) Compliant
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-red-400" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* QUICK INFO POPUP MODAL */}
      {activeModalInfo && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div 
            className="w-full max-w-sm bg-white dark:bg-[#121824] rounded-2xl p-5 shadow-2xl text-left space-y-3 animate-scaleIn border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#002147] dark:text-[#38BDF8]">
                {activeModalInfo.title}
              </span>
              <button
                onClick={() => setActiveModalInfo(null)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {activeModalInfo.content}
            </p>
            <div className="flex items-center gap-2 pt-1">
              {activeModalInfo.actionLabel && (
                <button
                  onClick={() => {
                    activeModalInfo.onAction?.();
                    setActiveModalInfo(null);
                  }}
                  className="flex-1 py-2 bg-[#f59e0b] hover:bg-[#e06820] text-white text-xs font-bold rounded-xl transition-colors"
                >
                  {activeModalInfo.actionLabel}
                </button>
              )}
              <button
                onClick={() => setActiveModalInfo(null)}
                className={`${activeModalInfo.actionLabel ? 'px-4' : 'w-full'} py-2 bg-[#002147] dark:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* APP STORE ACCOUNT DELETION CONFIRMATION MODAL */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div 
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-red-100 flex flex-col text-left animate-scaleIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-10 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-3">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <h3 className="text-sm font-bold text-slate-900 mb-1">
              Delete StudiRad Account?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed mb-3">
              Pursuant to Apple App Store privacy policies, deleting your account will permanently wipe all stored data:
            </p>

            <ul className="text-[11px] text-slate-600 space-y-1 mb-4 bg-red-50/50 p-3 rounded-xl border border-red-100">
              <li className="text-red-700">• All saved course progress and learning records</li>
              <li className="text-red-700">• Course progress and clinical quiz submissions</li>
              <li className="text-red-700">• Bookmarked hospital locum vacancies</li>
              <li className="text-red-700">• Scheduled 1-on-1 tutor bookings</li>
            </ul>

            <div className="flex flex-col gap-2">
              <button
                onClick={handleDeleteAccount}
                disabled={isDeleting}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-70"
              >
                {isDeleting ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>Permanently Delete Account</span>
                )}
              </button>

              <button
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="w-full py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tutor Application Modal */}
      <TutorApplicationModal
        isOpen={showTutorAppModal}
        onClose={() => setShowTutorAppModal(false)}
      />

      {/* Instructor Studio Modal */}
      <InstructorStudioModal
        isOpen={showInstructorStudioModal}
        onClose={() => setShowInstructorStudioModal(false)}
      />

      {/* Sign Out Confirmation Modal */}
      {showSignOutModal && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setShowSignOutModal(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#121824] rounded-3xl p-5 shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col text-left animate-scaleIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center mb-3">
              <LogOut className="w-5 h-5" />
            </div>

            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
              Sign Out of StudiRad?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
              Are you sure you want to sign out of your account? You can sign back in anytime.
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSignOutModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignOutModal(false);
                  signOut();
                  onClose();
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#002147] hover:bg-[#001733] text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Yes, Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Work Profile & CV Builder Modal */}
      <WorkProfileCVModal
        isOpen={showWorkModal}
        onClose={() => setShowWorkModal(false)}
      />

      {/* Organization Hiring & Opportunity Posting Portal */}
      <OrganizationPortalModal
        isOpen={showOrgPortalModal}
        onClose={() => setShowOrgPortalModal(false)}
      />

      {/* Profile Views List Modal */}
      <ProfileViewsModal
        isOpen={showViewsModal}
        onClose={() => setShowViewsModal(false)}
        views={profileViews}
      />
    </div>
  );
};
