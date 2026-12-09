import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRequests, PrivateClassRequest } from '../../context/RequestContext';
import { 
  subscribeUserCompletedClasses, 
  UserCompletedRecord, 
  subscribeCourses, 
  subscribeUserEnrolledCourses, 
  EnrolledCourseRecord,
  subscribeOpportunities
} from '../../services/firebaseDataService';
import { subscribeLocumProfile, toggleLocumAvailability } from '../../services/locumService';
import { LocumProfile, Course, Opportunity } from '../../types';
import { getYouTubeThumbnail } from '../../utils/youtube';
import { 
  Award, 
  BookOpen, 
  LogOut, 
  Trash2, 
  AlertTriangle,
  ChevronRight,
  GraduationCap,
  Calendar,
  Clock,
  Briefcase,
  Bookmark,
  Power,
  Play,
  Smartphone,
  ExternalLink,
  MapPin,
  Building2,
  Gamepad2,
  Flame,
  Trophy,
  Bell
} from 'lucide-react';
import { ThemeToggle } from '../common/ThemeToggle';
import { ProfileSkeleton } from '../common/Skeletons';
import { PlayStoreModal } from '../modals/PlayStoreModal';
import { TutorApplicationModal } from '../modals/TutorApplicationModal';
import { InstructorStudioModal } from '../modals/InstructorStudioModal';

interface ProfileTabProps {
  onEditTopics: () => void;
  onOpenPlayer?: (course: Course) => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({ onEditTopics, onOpenPlayer }) => {
  const { currentUser, signOut, deleteAccount, setScreen, setActiveTab, unreadNotificationCount } = useAuth();
  const { requests } = useRequests();

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [completedClasses, setCompletedClasses] = useState<UserCompletedRecord[]>([]);
  const [locumProfile, setLocumProfile] = useState<LocumProfile | null>(null);
  const [togglingLocum, setTogglingLocum] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrolledCourses, setEnrolledCourses] = useState<EnrolledCourseRecord[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [savedOppIds, setSavedOppIds] = useState<(string | number)[]>([]);
  const [showPlayStoreModal, setShowPlayStoreModal] = useState(false);
  const [showTutorAppModal, setShowTutorAppModal] = useState(false);
  const [showInstructorStudioModal, setShowInstructorStudioModal] = useState(false);

  // Smooth perceived performance transition
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  // Real completed classes from Firestore
  useEffect(() => {
    if (currentUser?.id) {
      const unsub = subscribeUserCompletedClasses(currentUser.id, (records) => {
        setCompletedClasses(records || []);
      });
      return () => unsub?.();
    }
  }, [currentUser?.id]);

  // Real locum profile from Firestore
  useEffect(() => {
    if (currentUser?.email) {
      const unsub = subscribeLocumProfile(currentUser.email, (prof) => {
        setLocumProfile(prof);
      });
      return () => unsub?.();
    }
  }, [currentUser?.email]);

  // Real courses for enrolled verification
  useEffect(() => {
    const unsub = subscribeCourses((list) => {
      setCourses(list || []);
    });
    return () => unsub?.();
  }, []);

  // Real user enrolled courses from Firestore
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

  // Real opportunities & user saved bookmarks
  useEffect(() => {
    const unsub = subscribeOpportunities((list) => {
      setOpportunities(list || []);
    });
    try {
      const saved = JSON.parse(localStorage.getItem('studirad_saved_opps') || '[]');
      setSavedOppIds(saved);
    } catch {
      setSavedOppIds([]);
    }
    return () => unsub?.();
  }, []);

  const handleToggleLocum = async () => {
    if (!currentUser?.email) return;
    setTogglingLocum(true);
    const nextState = locumProfile ? !locumProfile.isAvailable : true;
    await toggleLocumAvailability(currentUser.email, nextState);
    setTogglingLocum(false);
  };

  const topicDisplayNames: Record<string, string> = {
    xray: 'X-Ray & Plain Film',
    ct: 'Computed Tomography (CT)',
    mri: 'Magnetic Resonance Imaging (MRI)',
    ultrasound: 'Ultrasound & Sonography',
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
  };

  const userJoinedDate = currentUser?.createdAt
    ? new Date(currentUser.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
    : 'Recently';

  // Filter real scheduled private tutoring / 1-on-1 requests
  const scheduledSessions = requests.filter((r: any): r is PrivateClassRequest => r?.category === 'private_class');

  // Filter real saved opportunities
  const savedOpportunitiesList = opportunities.filter((opp) => savedOppIds.includes(opp.id));

  if (isLoading) {
    return <ProfileSkeleton />;
  }

  return (
    <div className="w-full min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-800 dark:text-slate-100 flex flex-col pb-32 select-none text-left">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-6">
        
        {/* Top Header */}
        <header>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#002147] dark:text-white tracking-tight">
            Account & Profile
          </h1>
        </header>

        {/* If guest (no account), display concise inviting profile layout */}
        {!currentUser ? (
          <div className="max-w-2xl mx-auto space-y-6">
            {/* 1. Guest Identity Card */}
            <div className="w-full bg-gradient-to-br from-[#002147] via-[#0A3266] to-[#002147] text-white rounded-3xl p-6 sm:p-8 border border-slate-700 shadow-md relative overflow-hidden space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center font-bold text-xl text-white shadow-inner">
                  G
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#f59e0b]">Welcome Guest</span>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white">Join StudiRad</h2>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Sign in or create your free account to enroll in live masterclasses, save courses, track your learning progress, and request academic research assistance.
              </p>
              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                <button
                  onClick={() => setScreen('auth')}
                  className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs sm:text-sm shadow-sm transition-all text-center cursor-pointer"
                >
                  Create Free Account
                </button>
                <button
                  onClick={() => setScreen('auth')}
                  className="w-full sm:flex-initial py-3 px-6 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm border border-white/20 transition-all text-center cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </div>

            {/* 1b. Be a Tutor / Instructor CTA for Guests */}
            <div className="w-full bg-gradient-to-br from-[#002147] via-[#0A3266] to-[#002147] text-white rounded-3xl p-6 sm:p-7 border border-slate-700 shadow-sm space-y-3.5 text-left">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#f59e0b]">
                      Teaching Faculty
                    </span>
                    <h3 className="text-base sm:text-lg font-extrabold text-white">
                      Be a Tutor / Instructor
                    </h3>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-[#f59e0b] text-[10px] font-bold border border-amber-500/30">
                  Join Faculty
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Are you a qualified radiographer, sonographer, or clinical specialist? Join our teaching faculty to upload specialized courses, mentor radiography scholars, and offer 1-on-1 private tutorials.
              </p>

              <button
                type="button"
                onClick={() => setShowTutorAppModal(true)}
                className="w-full py-3 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Be a Tutor / Instructor</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* 2. Member Features Preview */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-3xl p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Member Features
              </h3>
              <div className="grid grid-cols-1 gap-3.5">
                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#1A2234] border border-slate-100 dark:border-slate-800">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-[#f59e0b] flex items-center justify-center shrink-0 mt-0.5">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">Curriculum & Video Classes</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Watch structured radiography modules, revision slides, and exam guides.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#1A2234] border border-slate-100 dark:border-slate-800">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 mt-0.5">
                    <Award className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">Learning Progress & Quizzes</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Take quizzes and track real-time lesson completion.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#1A2234] border border-slate-100 dark:border-slate-800">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0 mt-0.5">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">Academic Research Guidance</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Get expert review on dissertation topics, methodology, and biostatistics.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Settings & App Preferences */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-3xl p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Preferences
              </h3>
              <ThemeToggle variant="expanded" />
              <button
                onClick={() => setShowPlayStoreModal(true)}
                className="w-full py-3 px-4 rounded-xl hover:bg-slate-50 dark:hover:bg-[#1E293B] text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center justify-between transition-colors cursor-pointer border border-slate-100 dark:border-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  <Smartphone className="w-4 h-4 text-[#f59e0b]" />
                  <span>Download App on Android</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                    Ready
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            </div>
          </div>
        ) : (
          /* Responsive Full-Width Layout: Hero Banner + 2 Columns on Tablet / Laptop, 1 Column on Mobile */
          <div className="space-y-6">
            {/* Top Prominent Faculty & Tutor Hero Banner */}
            {currentUser?.isInstructor || currentUser?.role === 'Clinical Instructor / Tutor' ? (
              <div className="w-full bg-gradient-to-r from-[#002147] via-[#0A3266] to-[#002147] text-white rounded-2xl p-4 sm:p-5 border border-slate-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm sm:text-base font-extrabold text-white">
                        Instructor Studio Active
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                        Approved Tutor
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 mt-0.5">
                      Upload and manage your clinical courses and private 1-on-1 tutorial bookings.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInstructorStudioModal(true)}
                  className="py-2.5 px-5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Open Instructor Studio</span>
                  {unreadNotificationCount > 0 && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold">
                      <Bell className="w-2.5 h-2.5 fill-white" />
                      {unreadNotificationCount}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : currentUser?.instructorStatus === 'pending' ? (
              <div className="w-full bg-amber-50 dark:bg-amber-950/30 rounded-2xl p-4 sm:p-5 border border-amber-200 dark:border-amber-800/60 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5 text-[#f59e0b]" />
                </div>
                <div className="flex-1">
                  <h3 className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                    Tutor / Instructor Application Under Review
                  </h3>
                  <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                    Your application has been received. Please check your email inbox within <strong>24–72 hours</strong> for feedback from our clinical faculty team.
                  </p>
                </div>
              </div>
            ) : (
              <div className="w-full bg-gradient-to-r from-[#002147] via-[#0A3266] to-[#002147] text-white rounded-2xl p-4 sm:p-5 border border-slate-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">
                      Clinical Faculty & Mentorship
                    </span>
                    <h3 className="text-sm sm:text-base font-extrabold text-white">
                      Be a Tutor / Instructor
                    </h3>
                    <p className="text-xs text-slate-200 mt-0.5">
                      Join our teaching faculty to upload clinical courses, mentor radiography scholars, and offer 1-on-1 private tutorials.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTutorAppModal(true)}
                  className="py-2.5 px-5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Be a Tutor / Instructor</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* ================= LEFT COLUMN (Profile Card, CPD, Interests, Locum, Settings) ================= */}
            <div className="lg:col-span-5 space-y-5">
              {/* 1. User Identity Card */}
              <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs relative overflow-hidden">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#002147] to-[#0A3266] text-white flex items-center justify-center font-bold text-xl shadow-sm shrink-0 ring-4 ring-white dark:ring-[#1E293B]">
                    {currentUser?.fullName
                      ?.split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('') || 'SR'}
                  </div>

                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {currentUser?.fullName || 'Radiography Professional'}
                    </h2>
                    <p className="text-xs text-[#002147] dark:text-[#38BDF8] font-semibold mt-0.5 truncate">
                      {currentUser?.role || 'Qualified Radiographer'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {currentUser?.email || 'scholar@studirad.org'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Member since {userJoinedDate}</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    Account Active
                  </span>
                </div>
              </div>

              {/* 1b. Tutor / Instructor Card (Distinct profile and CTA) */}
              {currentUser?.isInstructor || currentUser?.role === 'Clinical Instructor / Tutor' ? (
                <div className="w-full bg-gradient-to-br from-[#002147] via-[#0A3266] to-[#002147] text-white rounded-2xl p-5 border border-slate-700 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                        <GraduationCap className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">
                          Teaching Faculty
                        </span>
                        <h3 className="text-sm font-extrabold text-white">
                          Instructor Studio
                        </h3>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                      Approved Tutor
                    </span>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed">
                    Build specialized courses, configure your private tutoring rates, and manage 1-on-1 student tutorial bookings.
                  </p>

                  <button
                    type="button"
                    onClick={() => setShowInstructorStudioModal(true)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>Open Instructor Studio</span>
                    {unreadNotificationCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold">
                        <Bell className="w-2.5 h-2.5 fill-white" />
                        {unreadNotificationCount}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              ) : currentUser?.instructorStatus === 'pending' ? (
                <div className="w-full bg-amber-50 dark:bg-amber-950/30 rounded-2xl p-5 border border-amber-200 dark:border-amber-800/60 space-y-2.5 text-left">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                    <Clock className="w-4 h-4 text-[#f59e0b]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider">
                      Instructor Application Under Review
                    </h3>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    Your tutor application is currently being evaluated by our clinical verification team. Please check your email inbox within <strong>24–72 hours</strong> for feedback.
                  </p>
                </div>
              ) : (
                <div className="w-full bg-gradient-to-br from-[#002147] to-[#0A3266] text-white rounded-2xl p-5 border border-slate-700 shadow-xs space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">
                        Clinical Faculty
                      </span>
                      <h3 className="text-sm font-extrabold text-white">
                        Be a Tutor / Instructor
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed">
                    Join our teaching faculty to upload specialized courses, guide radiography students, and offer 1-on-1 private tutorials.
                  </p>

                  <button
                    type="button"
                    onClick={() => setShowTutorAppModal(true)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>Be a Tutor / Instructor</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* 2. Course Progress Card */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center">
                    <Award className="w-5 h-5 text-[#f59e0b]" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Enrolled Courses & Progress
                    </h3>
                    <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                      {currentUser?.courses?.length || 0} Courses Enrolled
                    </span>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                  Active
                </span>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Track lesson completions and pass knowledge check quizzes.
                </p>
              </div>
            </div>

            {/* 2b. Radiography Games Real Scoreboard Card (Synced from Firestore) */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-[#f59e0b] flex items-center justify-center shrink-0">
                    <Gamepad2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Radiography Games Score
                    </h3>
                    <span className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {(currentUser?.gameScore ?? 0).toLocaleString()} pts
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('game')}
                  className="px-3 py-1.5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
                >
                  Play Games
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#1A2234] border border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Best Streak</div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {currentUser?.bestStreak ?? 0}
                    </div>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#1A2234] border border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div>
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Solved</div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {currentUser?.gamesSolved ?? 0}
                    </div>
                  </div>
                </div>
              </div>

              {currentUser?.gameStats && (
                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/8 text-amber-700 dark:text-amber-300 flex items-center justify-between font-semibold">
                    <span>Scramble</span>
                    <span className="font-bold tabular-nums">{currentUser.gameStats.word_scramble?.score ?? 0}</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/8 text-emerald-700 dark:text-emerald-300 flex items-center justify-between font-semibold">
                    <span>Memory</span>
                    <span className="font-bold tabular-nums">{currentUser.gameStats.memory_match?.score ?? 0}</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/8 text-rose-700 dark:text-rose-300 flex items-center justify-between font-semibold">
                    <span>True/False</span>
                    <span className="font-bold tabular-nums">{currentUser.gameStats.true_false?.score ?? 0}</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#002147]/8 dark:bg-sky-500/10 text-[#002147] dark:text-sky-300 flex items-center justify-between font-semibold">
                    <span>Clinical Triage</span>
                    <span className="font-bold tabular-nums">{currentUser.gameStats.clinical_case?.score ?? 0}</span>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Learning Interests & Specialties */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#002147] dark:text-[#38BDF8]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Learning Interests
                  </h3>
                </div>
                <button
                  onClick={onEditTopics}
                  className="text-xs font-bold text-[#f59e0b] hover:underline cursor-pointer"
                >
                  Edit
                </button>
              </div>

              {currentUser?.selectedTopics && currentUser.selectedTopics.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {currentUser.selectedTopics.map((topicId) => (
                    <span
                      key={topicId}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#1E293B] text-slate-700 dark:text-slate-300 text-xs font-semibold"
                    >
                      {topicDisplayNames[topicId] || topicId}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                    No learning interests selected yet.
                  </p>
                  <button
                    onClick={onEditTopics}
                    className="text-xs font-bold text-[#002147] dark:text-[#38BDF8]"
                  >
                    + Add Interests
                  </button>
                </div>
              )}
            </div>

            {/* 4. Locum & Opportunity Network Status */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    locumProfile?.isAvailable
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}>
                    <Power className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Open to Work (Locum Network)
                    </h3>
                    <span className={`text-[11px] font-bold ${
                      locumProfile?.isAvailable ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
                    }`}>
                      {locumProfile ? (locumProfile.isAvailable ? 'Available for Shifts' : 'Currently Offline') : 'Not Registered'}
                    </span>
                  </div>
                </div>

                {locumProfile ? (
                  <button
                    onClick={handleToggleLocum}
                    disabled={togglingLocum}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                      locumProfile.isAvailable
                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 border border-rose-200 dark:border-rose-800'
                        : 'bg-emerald-600 text-white shadow-xs'
                    }`}
                  >
                    {locumProfile.isAvailable ? 'Go Offline' : 'Go Online'}
                  </button>
                ) : (
                  <button
                    onClick={() => setActiveTab('explore')}
                    className="px-3 py-1.5 rounded-xl bg-[#002147] text-white text-xs font-bold"
                  >
                    Register
                  </button>
                )}
              </div>
            </div>

            {/* 5. Settings & Account Preferences */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="px-1 pt-0.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Settings & Preferences
                </h3>
              </div>

              {/* Theme Mode Option */}
              <ThemeToggle variant="expanded" />

              {/* Google Play Store & Direct Install */}
              <button
                onClick={() => setShowPlayStoreModal(true)}
                className="w-full py-2.5 px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#1E293B] text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center justify-between transition-colors cursor-pointer border border-slate-100 dark:border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#f59e0b]" />
                  <span>Google Play & App Install</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                    Ready
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>

              {/* Account Actions */}
              <div className="pt-1 space-y-1.5 border-t border-slate-100 dark:border-slate-800/80">
                {currentUser ? (
                  <>
                    <button
                      onClick={() => signOut()}
                      className="w-full py-2.5 px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#1E293B] text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <LogOut className="w-4 h-4 text-slate-400" />
                        <span>Sign Out</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    <button
                      onClick={() => setShowDeleteModal(true)}
                      className="w-full py-2.5 px-3 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 font-semibold text-xs flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Trash2 className="w-4 h-4 text-red-400" />
                        <span>Delete Account</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-red-400" />
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => setScreen('auth')}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#002147] hover:bg-[#001733] text-white font-bold text-xs flex items-center justify-between transition-colors cursor-pointer shadow-xs"
                  >
                    <span>Sign In or Register</span>
                    <ChevronRight className="w-4 h-4 text-[#f59e0b]" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ================= RIGHT COLUMN (Enrolled Courses, Classes, Sessions, Saved Jobs) ================= */}
          <div className="lg:col-span-7 space-y-5">
            {/* 6. Enrolled Courses (Real Firestore Data) */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#002147] dark:text-[#38BDF8]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Enrolled Courses ({enrolledCourses.length})
                  </h3>
                </div>
                <button
                  onClick={() => {
                    setActiveTab('learn');
                  }}
                  className="text-xs font-bold text-[#f59e0b] hover:underline"
                >
                  Browse
                </button>
              </div>

              {enrolledCourses.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-slate-800 text-center space-y-2">
                  <GraduationCap className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    No courses enrolled yet
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Explore available courses in the Learn library.
                  </p>
                  <button
                    onClick={() => setActiveTab('learn')}
                    className="mt-2 px-4 py-2 rounded-xl bg-[#002147] hover:bg-[#002e63] dark:bg-[#f59e0b] dark:hover:bg-[#ff8f4a] text-white font-bold text-xs transition-colors"
                  >
                    Explore Courses
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {enrolledCourses.map((enr) => {
                    const matchingCourse = courses.find((c) => c.id === enr.courseId);
                    const thumb = (matchingCourse?.videoUrl ? getYouTubeThumbnail(matchingCourse.videoUrl) : null) || matchingCourse?.image || enr.image || '/artifacts.jpeg';

                    return (
                      <div 
                        key={enr.courseId} 
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-slate-800 space-y-2.5 transition-all"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="w-14 h-14 rounded-lg overflow-hidden bg-slate-900 shrink-0">
                            <img 
                              src={thumb} 
                              alt={enr.title}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = '/artifacts.jpeg';
                              }}
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">
                              {enr.title}
                            </h4>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {enr.instructor || 'StudiRad Faculty'} {enr.duration ? `· ${enr.duration}` : ''}
                            </p>
                          </div>

                          <button
                            onClick={() => {
                              if (matchingCourse && onOpenPlayer) {
                                onOpenPlayer(matchingCourse);
                              } else {
                                setActiveTab('learn');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#002147] hover:bg-[#001733] text-white text-[11px] font-bold flex items-center gap-1 shrink-0 shadow-xs"
                          >
                            <Play className="w-3 h-3 fill-white" />
                            <span>Resume</span>
                          </button>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                            <span>Course Progress</span>
                            <span className="font-bold text-[#f59e0b]">{enr.progressPercent}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div 
                              className="h-full rounded-full bg-[#f59e0b] transition-all duration-300"
                              style={{ width: `${Math.max(5, enr.progressPercent)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 7. Completed Classes History */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#002147] dark:text-[#38BDF8]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Registered / Completed Classes ({completedClasses.length})
                  </h3>
                </div>
              </div>

              {completedClasses.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                  No completed classes logged yet.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {completedClasses.map((rec, idx) => (
                    <div
                      key={rec.classId || idx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white truncate max-w-[280px]">
                          {rec.title}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                          Verified Masterclass
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="uppercase font-semibold text-[#002147] dark:text-[#38BDF8]">{rec.modality || 'General'}</span>
                        <span>{new Date(rec.completedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 8. Scheduled 1-on-1 Sessions */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#f59e0b]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Scheduled 1-on-1 Sessions ({scheduledSessions.length})
                  </h3>
                </div>
                <button
                  onClick={() => setActiveTab('services')}
                  className="text-xs font-bold text-[#002147] dark:text-[#38BDF8] hover:underline"
                >
                  Book
                </button>
              </div>

              {scheduledSessions.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                  No scheduled 1-on-1 sessions. You can book bespoke private tutorials with senior radiographers in the Services tab.
                </p>
              ) : (
                <div className="space-y-2">
                  {scheduledSessions.map((session: PrivateClassRequest) => (
                    <div key={session.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white truncate">{session.subjectTopic}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-semibold">{session.status}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Format: {session.preferredFormat || 'Online 1-on-1'} · Ref: {session.referenceCode}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 9. Saved Locum & Job Vacancies */}
            <div className="w-full bg-white dark:bg-[#121824] rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-[#f59e0b]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Saved Opportunities ({savedOpportunitiesList.length})
                  </h3>
                </div>
                <button
                  onClick={() => setActiveTab('explore')}
                  className="text-xs font-bold text-[#002147] dark:text-[#38BDF8] hover:underline"
                >
                  Explore
                </button>
              </div>

              {savedOpportunitiesList.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                  No saved opportunities yet. Bookmark hospital locum positions and internships in the Opportunities tab.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {savedOpportunitiesList.map((opp) => (
                    <div
                      key={opp.id}
                      onClick={() => setActiveTab('explore')}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {opp.title}
                        </h4>
                        <span className="text-[10px] font-bold text-[#f59e0b] shrink-0">
                          {opp.type}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1 truncate">
                          <Building2 className="w-3 h-3 shrink-0" />
                          {opp.organisation}
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {opp.location}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      )}
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white dark:bg-[#121824] rounded-2xl max-w-sm w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl text-left">
            <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/50 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Delete Account?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                This will permanently delete your user profile and course progress.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all disabled:opacity-60 cursor-pointer"
              >
                {isDeleting ? 'Deleting...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Play Store & PWA Install Modal */}
      <PlayStoreModal
        isOpen={showPlayStoreModal}
        onClose={() => setShowPlayStoreModal(false)}
      />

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
    </div>
  );
};
