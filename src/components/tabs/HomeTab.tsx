import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { LiveClass, Opportunity, Course, StudyMaterial, FavoriteItem, WorkProfile } from '../../types';
import { 
  subscribeOpportunities, 
  subscribeClasses, 
  subscribeCourses,
  subscribeStudyMaterials,
  subscribeUserRegisteredClasses
} from '../../services/firebaseDataService';
import {
  subscribeAvailableWorkProfiles,
  syncCachedWorkProfileIfMissing,
} from '../../services/careerService';
import { getYouTubeThumbnail } from '../../utils/youtube';
import { 
  Video, 
  ChevronRight, 
  Gamepad2, 
  FileText, 
  Bot, 
  Clock, 
  Briefcase,
  Building2,
  Calendar,
  GraduationCap,
  Heart,
  X,
  BookOpen,
  Star,
  Users
} from 'lucide-react';
import classesImg from '../../assets/images/onboarding_classes_1792606674536.jpg';
import { DashboardSkeleton } from '../common/Skeletons';
import { MaterialReaderModal } from '../modals/MaterialReaderModal';
import { CandidateProfileModal } from '../career/CandidateProfileModal';
import { WorkProfileCVModal } from '../career/WorkProfileCVModal';

interface HomeTabProps {
  onSelectCourse?: (course: any) => void;
  onOpenPlayer?: (course: any) => void;
  onSelectLiveClass: (liveClass: LiveClass) => void;
  onSelectOpportunity: (opportunity: Opportunity) => void;
  onStartQuiz: () => void;
  onOpenNotifications?: () => void;
}

// Categories matching web app ClassesPage.tsx:
// const categories = ["X-ray", "Ultrasound", "MRI", "CT", "Nuclear Medicine"];
const CLASS_MODALITIES = ['All', 'X-ray', 'Ultrasound', 'MRI', 'CT', 'Nuclear Medicine'];

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

function parsePublishedMs(val: any): number | null {
  if (!val) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  onSelectCourse,
  onSelectLiveClass,
  onSelectOpportunity,
  onStartQuiz,
}) => {
  const {
    currentUser,
    setActiveTab,
    navigateToLearn,
    requireAuth,
    favoriteItems,
    isFavorited,
    toggleFavoriteItem,
    removeFavoriteItem,
  } = useAuth();
  
  // Real Firestore state
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [liveOpps, setLiveOpps] = useState<Opportunity[]>([]);
  const [liveClassesList, setLiveClassesList] = useState<LiveClass[]>([]);
  const [liveCoursesList, setLiveCoursesList] = useState<Course[]>([]);
  const [liveMaterialsList, setLiveMaterialsList] = useState<StudyMaterial[]>([]);
  const [registeredClassIds, setRegisteredClassIds] = useState<string[]>([]);
  const [selectedMaterialForReader, setSelectedMaterialForReader] = useState<StudyMaterial | null>(null);
  const [availableCandidates, setAvailableCandidates] = useState<WorkProfile[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<WorkProfile | null>(null);
  const [showWorkProfileModal, setShowWorkProfileModal] = useState(false);

  // Real-time subscriptions to Firestore
  useEffect(() => {
    let received = 0;
    const markReceived = () => {
      received++;
      if (received >= 2) {
        setIsLoading(false);
      }
    };

    const safetyTimer = setTimeout(() => {
      setIsLoading(false);
    }, 550);

    const unsubOpps = subscribeOpportunities((opps) => {
      setLiveOpps(opps || []);
      markReceived();
    });

    const unsubCls = subscribeClasses((cls) => {
      setLiveClassesList(cls || []);
      markReceived();
    });

    const unsubCourses = subscribeCourses((courses) => {
      setLiveCoursesList(courses || []);
      markReceived();
    });

    const unsubMaterials = subscribeStudyMaterials((mats) => {
      setLiveMaterialsList(mats || []);
    });

    const unsubCandidates = subscribeAvailableWorkProfiles((profiles) => {
      setAvailableCandidates(profiles || []);
    });

    return () => {
      clearTimeout(safetyTimer);
      unsubOpps?.();
      unsubCls?.();
      unsubCandidates?.();
      unsubCourses?.();
      unsubMaterials?.();
    };
  }, []);

  // Listen strictly to authenticated user's real registered classes
  useEffect(() => {
    if (currentUser?.id && !currentUser.isGuest) {
      syncCachedWorkProfileIfMissing(currentUser.id).catch(() => {});
      const unsubRegistered = subscribeUserRegisteredClasses(currentUser.id, (ids) => {
        setRegisteredClassIds(ids || []);
      });
      return () => unsubRegistered?.();
    } else {
      setRegisteredClassIds([]);
    }
  }, [currentUser?.id, currentUser?.isGuest]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const firstName = currentUser?.fullName?.split(' ')[0] || 'Radiographer';

  // Show Registered Cohort ONLY if authenticated user actually registered for a real class
  const registeredClass = useMemo(() => {
    if (!currentUser || currentUser.isGuest) return undefined;
    return liveClassesList.find((c) => registeredClassIds.includes(c.id));
  }, [currentUser, liveClassesList, registeredClassIds]);

  // Upcoming live classes
  const upcomingClasses = useMemo(() => {
    return liveClassesList.filter((c) => c.cohortStatus !== 'completed' && c.status === 'published').slice(0, 2);
  }, [liveClassesList]);

  // What's New: courses, classes, materials & videos published within the last 5 days
  const whatsNewItems = useMemo(() => {
    const now = Date.now();
    const isWithinFiveDays = (createdAt: any, updatedAt?: any) => {
      const ts = parsePublishedMs(createdAt) ?? parsePublishedMs(updatedAt);
      if (ts === null) return false;
      const age = now - ts;
      return age >= -60_000 && age <= FIVE_DAYS_MS;
    };

    type WhatsNewEntry = {
      key: string;
      id: string;
      itemType: 'course' | 'class' | 'material' | 'video';
      kindLabel: string;
      title: string;
      subtitle: string;
      category: string;
      image?: string;
      publishedAtMs: number;
      courseObj?: Course;
      classObj?: LiveClass;
      materialObj?: StudyMaterial;
    };

    const collected: WhatsNewEntry[] = [];

    liveCoursesList.forEach((course) => {
      if (isWithinFiveDays(course.createdAt, course.updatedAt)) {
        const ts = parsePublishedMs(course.createdAt) ?? parsePublishedMs(course.updatedAt) ?? now;
        collected.push({
          key: `course_${course.id}`,
          id: course.id,
          itemType: 'course',
          kindLabel: 'Course',
          title: course.title,
          subtitle: course.instructor || 'StudiRad Faculty',
          category: course.category || course.level || 'Course',
          image: (course.videoUrl ? getYouTubeThumbnail(course.videoUrl) : null) || course.image || classesImg,
          publishedAtMs: ts,
          courseObj: course,
        });
      }
    });

    liveClassesList.forEach((cls) => {
      if (isWithinFiveDays(cls.createdAt, (cls as any).updatedAt)) {
        const ts = parsePublishedMs(cls.createdAt) ?? parsePublishedMs((cls as any).updatedAt) ?? now;
        collected.push({
          key: `class_${cls.id}`,
          id: cls.id,
          itemType: 'class',
          kindLabel: 'Class',
          title: cls.title,
          subtitle: cls.instructor || 'Live Cohort',
          category: cls.category || 'Class',
          image: cls.image || cls.thumbnail || classesImg,
          publishedAtMs: ts,
          classObj: cls,
        });
      }
    });

    liveMaterialsList.forEach((mat) => {
      if (isWithinFiveDays(mat.createdAt, (mat as any).updatedAt)) {
        const ts = parsePublishedMs(mat.createdAt) ?? parsePublishedMs((mat as any).updatedAt) ?? now;
        const lowerLink = (mat.link || '').toLowerCase();
        const isVideo =
          mat.type === 'video' ||
          lowerLink.includes('youtube.com') ||
          lowerLink.includes('youtu.be') ||
          lowerLink.includes('docs.google.com/videos/') ||
          /\.(mp4|webm|ogg|mov)($|\?)/i.test(lowerLink);
        collected.push({
          key: `${isVideo ? 'video' : 'material'}_${mat.id}`,
          id: mat.id,
          itemType: isVideo ? 'video' : 'material',
          kindLabel: isVideo ? 'Video' : 'Material',
          title: mat.title,
          subtitle: mat.uploader || 'StudiRad',
          category: mat.course || 'Study',
          image: isVideo && mat.link ? getYouTubeThumbnail(mat.link) || mat.thumbnailUrl : mat.thumbnailUrl,
          publishedAtMs: ts,
          materialObj: mat,
        });
      }
    });

    return collected.sort((a, b) => b.publishedAtMs - a.publishedAtMs);
  }, [liveCoursesList, liveClassesList, liveMaterialsList]);

  const openMaterialWithGuard = (mat: StudyMaterial) => {
    if (!requireAuth({
      title: 'Sign In to Access Study Materials',
      message: 'Sign in or register for a free account to read clinical protocols and stream video lectures.',
      actionText: 'Study Materials',
    })) {
      return;
    }
    setSelectedMaterialForReader(mat);
  };

  const handleOpenFavorite = (fav: FavoriteItem) => {
    if (fav.itemType === 'course') {
      const liveCourse = liveCoursesList.find((c) => c.id === fav.id);
      if (liveCourse && onSelectCourse) {
        onSelectCourse(liveCourse);
      } else {
        navigateToLearn('courses');
      }
      return;
    }
    if (fav.itemType === 'class') {
      const liveClass = liveClassesList.find((c) => c.id === fav.id);
      if (liveClass) {
        onSelectLiveClass(liveClass);
      } else {
        navigateToLearn('classes');
      }
      return;
    }
    const liveMat = liveMaterialsList.find((m) => m.id === fav.id);
    if (liveMat) {
      openMaterialWithGuard(liveMat);
    } else if (fav.link) {
      openMaterialWithGuard({
        id: fav.id,
        title: fav.title,
        course: fav.category || 'Others',
        uploader: fav.uploader || 'StudiRad',
        link: fav.link,
        type: fav.itemType === 'video' ? 'video' : (fav.mediaType as any) || 'pdf',
        thumbnailUrl: fav.image,
      });
    } else {
      navigateToLearn('materials');
    }
  };

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="w-full min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col pb-28 select-none overflow-x-hidden">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-6 sm:space-y-8">
        
        {/* ================= 1. PERSONALIZED DASHBOARD HEADER ================= */}
        <section className="text-left space-y-3">
          {/* Greeting & Subtitle */}
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#002147] dark:text-white tracking-tight">
              {getGreeting()}, {firstName}
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-0.5">
              Keep growing. Your clinical development is right on track.
            </p>
          </div>
       

          {/* ================= HERO: TRANSFORM YOUR RADIOGRAPHY JOURNEY ================= */}
          <div className="relative w-full rounded-3xl overflow-hidden shadow-sm group border border-slate-200/80 dark:border-slate-800">
            <div className="relative h-48 sm:h-64 md:h-72 lg:h-80 w-full bg-[#002147] overflow-hidden">
              <img
                src="/transform_radiography.jpg"
                alt="Transform your radiography journey"
                className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500 opacity-85"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = classesImg;
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#002147]/95 via-[#002147]/45 to-transparent flex flex-col justify-end p-5 text-left">
                <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                  Transform your radiography journey
                </h2>
              </div>
            </div>
          </div>

          {/* ================= REGISTERED COHORT (ONLY IF USER ACTUALLY REGISTERED) ================= */}
          {registeredClass && (
            <div
              onClick={() => onSelectLiveClass(registeredClass)}
              className="w-full bg-white dark:bg-[#121824] rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-[#002147] dark:hover:border-slate-600 transition-all group"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#f59e0b] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#f59e0b] animate-pulse"></span>
                  Your Registered Cohort
                </span>
                <span className="text-xs font-bold text-[#002147] dark:text-[#38BDF8]">
                  {registeredClass.category || 'Live Cohort'}
                </span>
              </div>

              <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug group-hover:text-[#002147] dark:group-hover:text-[#38BDF8] transition-colors">
                {registeredClass.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                Instructor: {registeredClass.instructor} · {registeredClass.date || registeredClass.time || 'Upcoming Session'}
              </p>

              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">Tap to access live class details</span>
                <span className="font-bold text-[#f59e0b] flex items-center gap-1">
                  <span>Enter Cohort</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          )}

          {/* Quick Access Shortcuts Grid */}
          <div className="grid grid-cols-4 gap-2 text-center pt-1">
            <button
              onClick={() => navigateToLearn('classes')}
              className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#002147] active:scale-95 transition-all group"
            >
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center group-hover:scale-105 transition-transform">
                <Video className="w-5 h-5 text-[#f59e0b]" />
              </div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Classes
              </span>
            </button>

            <button
              onClick={() => navigateToLearn('materials')}
              className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#002147] active:scale-95 transition-all group"
            >
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center group-hover:scale-105 transition-transform">
                <FileText className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Materials
              </span>
            </button>

            <button
              onClick={() => setActiveTab('aiTutor')}
              className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#002147] active:scale-95 transition-all group"
            >
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center group-hover:scale-105 transition-transform">
                <Bot className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                AI Tutor
              </span>
            </button>

            <button
              onClick={onStartQuiz}
              className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#002147] active:scale-95 transition-all group cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center group-hover:scale-105 transition-transform">
                <Gamepad2 className="w-5 h-5 text-[#f59e0b]" />
              </div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Game
              </span>
            </button>
          </div>
        </section>

        {/* ================= 2. TOP COURSES (REAL DATA FROM FIRESTORE) ================= */}
        <section className="text-left space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Top courses
            </h2>
            <button
              onClick={() => navigateToLearn('courses')}
              className="text-xs sm:text-sm font-semibold text-[#002147] dark:text-[#38BDF8] hover:text-[#f59e0b] transition-colors"
            >
              Browse
            </button>
          </div>

          {liveCoursesList.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0">
              {liveCoursesList.map((course) => (
                <div
                  key={course.id}
                  onClick={() => onSelectCourse ? onSelectCourse(course) : navigateToLearn('courses')}
                  className="w-[calc(50%-6px)] min-w-[155px] max-w-[195px] sm:w-[220px] shrink-0 bg-white dark:bg-[#121824] rounded-2xl p-2.5 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between overflow-hidden cursor-pointer hover:border-[#002147] dark:hover:border-slate-600 transition-all group"
                >
                  <div>
                    <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-900">
                      <img
                        src={(course.videoUrl ? getYouTubeThumbnail(course.videoUrl) : null) || course.image || classesImg}
                        alt={course.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = classesImg;
                        }}
                      />
                      <div className="absolute top-2 left-2">
                        <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-black/70 backdrop-blur-xs text-white">
                          {course.level || 'Course'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteItem({
                            id: course.id,
                            itemType: 'course',
                            title: course.title,
                            subtitle: course.instructor || 'Faculty',
                            category: course.category || course.level || 'Course',
                            image: (course.videoUrl ? getYouTubeThumbnail(course.videoUrl) : null) || course.image || '',
                          });
                        }}
                        aria-label={isFavorited('course', course.id) ? 'Remove from Favorites' : 'Add to Favorites'}
                        className={`absolute top-2 right-2 z-10 w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md transition-all cursor-pointer ${
                          isFavorited('course', course.id)
                            ? 'bg-rose-500 text-white shadow-sm'
                            : 'bg-black/45 hover:bg-black/65 text-white'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFavorited('course', course.id) ? 'fill-white text-white' : ''}`} />
                      </button>
                    </div>

                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 mt-2 leading-snug group-hover:text-[#002147] dark:group-hover:text-[#38BDF8] transition-colors">
                      {course.title}
                    </h3>

                    <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                      <GraduationCap className="w-3 h-3 text-[#f59e0b] shrink-0" />
                      <span className="truncate">{course.instructor || 'Faculty'}</span>
                    </div>
                  </div>

                  <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#002147] dark:text-[#38BDF8]">
                      {course.price || 'Free'}
                    </span>
                    <span className="text-[11px] font-bold text-[#f59e0b] group-hover:underline flex items-center gap-0.5">
                      <span>View</span>
                      <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                <GraduationCap className="w-6 h-6 text-[#f59e0b]" />
              </div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                No courses for now or no course uploaded
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                When courses are uploaded from the admin side, they will be reflected here and in the course page.
              </p>
            </div>
          )}
        </section>

        {/* ================= 4. UPCOMING CLASSES ================= */}
        <section className="text-left space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Upcoming Classes
            </h2>
            <button
              onClick={() => setActiveTab('learn')}
              className="text-xs sm:text-sm font-semibold text-[#002147] dark:text-[#38BDF8] hover:text-[#f59e0b] transition-colors"
            >
              Schedule
            </button>
          </div>

          {upcomingClasses.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcomingClasses.map((cls) => {
                const isComingSoon = cls.cohortStatus === 'coming-soon' || cls.status === 'coming-soon';
                return (
                <div
                  key={cls.id}
                  onClick={() => onSelectLiveClass(cls)}
                  className="w-full bg-[#002147] text-white rounded-2xl p-5 shadow-sm relative overflow-hidden cursor-pointer hover:shadow-md transition-all group"
                >
                  <div className="relative z-10 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${isComingSoon ? 'bg-blue-400' : 'bg-[#f59e0b] animate-pulse'}`}></span>
                        <span className="text-xs font-bold uppercase tracking-wider text-blue-200">
                          {isComingSoon ? 'Coming Soon' : 'Upcoming Live'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-300 font-medium">
                          {cls.category || cls.level || 'Cohort'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteItem({
                              id: cls.id,
                              itemType: 'class',
                              title: cls.title,
                              subtitle: cls.instructor || 'Live Cohort',
                              category: cls.category || 'Class',
                              image: cls.image || cls.thumbnail || '',
                            });
                          }}
                          aria-label={isFavorited('class', cls.id) ? 'Remove from Favorites' : 'Add to Favorites'}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                            isFavorited('class', cls.id)
                              ? 'bg-rose-500 text-white'
                              : 'bg-white/15 hover:bg-white/25 text-white'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${isFavorited('class', cls.id) ? 'fill-white text-white' : ''}`} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                        {cls.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-300 mt-0.5 line-clamp-1">
                        Instructor: {cls.instructor}
                      </p>
                    </div>

                    <div className="pt-2.5 flex items-center justify-between border-t border-white/15 text-xs sm:text-sm">
                      <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                        <Clock className="w-4 h-4 text-[#f59e0b] shrink-0" />
                        <span>{cls.date || cls.time || 'Upcoming Cohort'}</span>
                      </div>

                      {isComingSoon ? (
                        <button
                          type="button"
                          disabled
                          className="px-3.5 py-1.5 rounded-xl bg-white/15 text-slate-300 font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-xs cursor-not-allowed opacity-80"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Coming Soon</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectLiveClass(cls);
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <span>View Class</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-1">
              <Calendar className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No upcoming live cohorts scheduled right now.
              </p>
            </div>
          )}
        </section>

        {/* ================= 4B. WHAT'S NEW (5-DAY WINDOW, NO WRITE-UP) ================= */}
        <section className="text-left space-y-3 pt-1">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            What&apos;s New
          </h2>

          {whatsNewItems.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0">
              {whatsNewItems.map((item) => {
                const favState = isFavorited(item.itemType, item.id);
                return (
                  <div
                    key={item.key}
                    onClick={() => {
                      if (item.itemType === 'course' && item.courseObj) {
                        if (onSelectCourse) onSelectCourse(item.courseObj);
                        else navigateToLearn('courses');
                      } else if (item.itemType === 'class' && item.classObj) {
                        onSelectLiveClass(item.classObj);
                      } else if (item.materialObj) {
                        openMaterialWithGuard(item.materialObj);
                      }
                    }}
                    className="w-[calc(50%-6px)] min-w-[165px] max-w-[210px] sm:w-[225px] shrink-0 bg-white dark:bg-[#121824] rounded-2xl p-3 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between cursor-pointer hover:border-[#002147] dark:hover:border-slate-600 transition-all group"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#f59e0b]">
                          {item.kindLabel}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteItem({
                              id: item.id,
                              itemType: item.itemType,
                              title: item.title,
                              subtitle: item.subtitle,
                              category: item.category,
                              image: item.image || '',
                              link: item.materialObj?.link || '',
                              mediaType: item.materialObj?.type || '',
                              uploader: item.materialObj?.uploader || '',
                            });
                          }}
                          aria-label={favState ? 'Remove from Favorites' : 'Add to Favorites'}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                            favState
                              ? 'bg-rose-500 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${favState ? 'fill-white text-white' : ''}`} />
                        </button>
                      </div>

                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug group-hover:text-[#002147] dark:group-hover:text-[#38BDF8] transition-colors">
                        {item.title}
                      </h3>
                    </div>

                    <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{item.category}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
              Nothing new for now.
            </div>
          )}
        </section>

        {/* ================= 4C. MY FAVORITE ================= */}
        <section className="text-left space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              My Favorite
            </h2>
            {favoriteItems.length > 0 && (
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {favoriteItems.length}
              </span>
            )}
          </div>

          {favoriteItems.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0">
              {favoriteItems.map((fav) => (
                <div
                  key={`${fav.itemType}_${fav.id}`}
                  onClick={() => handleOpenFavorite(fav)}
                  className="w-[calc(50%-6px)] min-w-[165px] max-w-[215px] sm:w-[225px] shrink-0 bg-white dark:bg-[#121824] rounded-2xl p-3 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between cursor-pointer hover:border-[#002147] dark:hover:border-slate-600 transition-all group"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#002147] dark:text-[#38BDF8]">
                        {fav.itemType === 'video' ? (
                          <Video className="w-3 h-3 text-[#f59e0b]" />
                        ) : fav.itemType === 'course' ? (
                          <GraduationCap className="w-3 h-3 text-[#f59e0b]" />
                        ) : fav.itemType === 'class' ? (
                          <Calendar className="w-3 h-3 text-[#f59e0b]" />
                        ) : (
                          <BookOpen className="w-3 h-3 text-[#f59e0b]" />
                        )}
                        <span>{fav.itemType}</span>
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFavoriteItem(fav.itemType, fav.id);
                        }}
                        aria-label="Remove from Favorites"
                        title="Remove"
                        className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-rose-500 hover:text-white text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug group-hover:text-[#002147] dark:group-hover:text-[#38BDF8] transition-colors">
                      {fav.title}
                    </h3>
                  </div>

                  <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">{fav.category || fav.subtitle || 'Saved'}</span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Heart className="w-4 h-4 text-[#f59e0b] shrink-0" />
              <span>Tap the heart icon on any course, class, or study material to save it here.</span>
            </div>
          )}
        </section>

        {/* ================= 5. LATEST OPPORTUNITIES ================= */}
        <section className="text-left space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-[#002147] dark:text-[#38BDF8]" />
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Latest Opportunities
              </h2>
            </div>
            <button
              onClick={() => setActiveTab('explore')}
              className="text-xs sm:text-sm font-semibold text-[#002147] dark:text-[#38BDF8] hover:text-[#f59e0b] transition-colors"
            >
              View all
            </button>
          </div>

          {/* Simple Cards with Little Snippets of Info from Firestore */}
          {liveOpps && liveOpps.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {liveOpps.slice(0, 3).map((job) => (
                <div
                  key={job.id}
                  onClick={() => onSelectOpportunity(job)}
                  className="w-full bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#002147] dark:hover:border-slate-600 transition-all cursor-pointer group text-left space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                      {job.type}
                    </span>
                    <span className="text-xs text-slate-400">
                      {job.deadline}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white line-clamp-1 group-hover:text-[#002147] dark:group-hover:text-[#38BDF8] transition-colors">
                    {job.title}
                  </h3>

                  <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-500">
                    <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="truncate">{job.organisation}</span>
                    <span>·</span>
                    <span>{job.location}</span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs sm:text-sm">
                    <span className="font-bold text-[#002147] dark:text-[#38BDF8]">
                      {job.rate}
                    </span>
                    <span className="text-xs font-semibold text-[#002147] dark:text-[#38BDF8] flex items-center gap-0.5">
                      <span>Details</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-1.5">
              <Briefcase className="w-6 h-6 text-slate-400 mx-auto" />
              <h4 className="text-sm sm:text-base font-bold text-slate-800 dark:text-white">
                No opportunities posted yet
              </h4>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                New clinical posts and locums will appear here automatically.
              </p>
            </div>
          )}
        </section>

        {/* ================= 6. AVAILABLE FOR WORK (RANKED BY REAL RATINGS) ================= */}
        <section className="text-left space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#002147] dark:text-[#38BDF8]" />
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Available for Work
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!requireAuth({
                  title: 'Set Up Your Work Profile',
                  message: 'Sign in or register to showcase your availability and create a modern CV.',
                  actionText: 'Set Availability',
                })) {
                  return;
                }
                setShowWorkProfileModal(true);
              }}
              className="text-xs sm:text-sm font-semibold text-[#002147] dark:text-[#38BDF8] hover:text-[#f59e0b] transition-colors cursor-pointer"
            >
              Set my availability
            </button>
          </div>

          {availableCandidates.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {availableCandidates.slice(0, 6).map((person) => {
                const openLabel =
                  person.openTo === 'both'
                    ? 'Open for Job & Internship'
                    : person.openTo === 'internship'
                    ? 'Open for Internship'
                    : 'Open for Job';
                const ratingScore = Number(person.averageRating) || Number(person.selfRating) || 5;

                return (
                  <div
                    key={person.id}
                    onClick={() => setSelectedCandidate(person)}
                    className="w-full bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#002147] dark:hover:border-slate-600 transition-all cursor-pointer group text-left space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate group-hover:text-[#002147] dark:group-hover:text-[#38BDF8] transition-colors">
                          {person.fullName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {person.headline || person.qualification}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900 dark:text-white shrink-0">
                        <Star className="w-3.5 h-3.5 fill-[#f59e0b] text-[#f59e0b]" />
                        <span className="tabular-nums">{ratingScore.toFixed(1)}</span>
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#f59e0b]">
                        {openLabel}
                      </span>
                      <span className="font-semibold text-[#002147] dark:text-[#38BDF8] flex items-center gap-0.5">
                        <span>View CV</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-1.5">
              <Users className="w-6 h-6 text-slate-400 mx-auto" />
              <h4 className="text-sm sm:text-base font-bold text-slate-800 dark:text-white">
                No candidates listed yet
              </h4>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Publish your availability &amp; CV to be discovered by employers.
              </p>
            </div>
          )}
        </section>

      </div>

      <MaterialReaderModal
        isOpen={!!selectedMaterialForReader}
        onClose={() => setSelectedMaterialForReader(null)}
        material={selectedMaterialForReader}
      />

      <CandidateProfileModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidate(null)}
      />

      <WorkProfileCVModal
        isOpen={showWorkProfileModal}
        onClose={() => setShowWorkProfileModal(false)}
      />
    </div>
  );
};
