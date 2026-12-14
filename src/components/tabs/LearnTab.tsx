import React, { useState, useMemo, useEffect, useLayoutEffect } from 'react';
import { Course, LiveClass, StudyMaterial } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatPriceString } from '../../utils/currency';
import { formatTime12h } from '../../utils/timeFormat';
import { scrollToTopInstant } from '../../utils/scrollTop';
import { subscribeClasses, subscribeStudyMaterials, subscribeCourses } from '../../services/firebaseDataService';
import { MaterialReaderModal } from '../modals/MaterialReaderModal';
import { 
  Lock, 
  ChevronRight,
  Clock,
  Video,
  FileText,
  Search,
  Share2,
  ExternalLink,
  BookOpen,
  Sparkles,
  Calendar,
  CheckCircle2,
  Link as LinkIcon,
  User,
  GraduationCap,
  Play,
  Layers,
  HelpCircle,
  Award,
  WifiOff,
  Download,
  Heart
} from 'lucide-react';
import { OfflineStudyPackModal } from '../modals/OfflineStudyPackModal';
import { StarRatingWidget } from '../common/StarRatingWidget';
import { getYouTubeThumbnail } from '../../utils/youtube';
import {
  COURSE_CATEGORIES_LIST,
  getCourseDisplayCategory,
  resolveClassImage,
  resolveCourseImage,
} from '../../utils/courseMedia';
import classesImg from '../../assets/images/onboarding_classes_1792606674536.jpg';

interface LearnTabProps {
  onSelectCourse: (course: Course) => void;
  onOpenPlayer: (course: Course) => void;
  onSelectLiveClass: (liveClass: LiveClass) => void;
  onStartQuiz: () => void;
}

type LearnMainView = 'classes' | 'materials' | 'courses';
type ClassStatusFilter = 'all' | 'upcoming' | 'completed';

// Categories matching web app's ClassesPage
const CLASS_CATEGORIES = ['All', 'X-ray', 'Ultrasound', 'MRI', 'CT', 'Nuclear Medicine'];

// Categories matching web app's MaterialsPage
const MATERIAL_COURSES = [
  'All',
  'Anatomy',
  'Physiology',
  'Rad Tech',
  'Rad Equipment',
  'Pathology',
  'CT',
  'MRI',
  'USS',
  'Projects',
  'Professional Exams PQ',
  'Others'
];

// Color palette matching web app's MaterialsPage
const MATERIAL_COLORS: Record<string, { main: string; light: string; border: string }> = {
  Anatomy: { main: 'text-blue-600', light: 'bg-blue-50 dark:bg-blue-950/50', border: 'border-blue-200 dark:border-blue-800' },
  Physiology: { main: 'text-emerald-600', light: 'bg-emerald-50 dark:bg-emerald-950/50', border: 'border-emerald-200 dark:border-emerald-800' },
  'Rad Tech': { main: 'text-purple-600', light: 'bg-purple-50 dark:bg-purple-950/50', border: 'border-purple-200 dark:border-purple-800' },
  'Rad Equipment': { main: 'text-rose-600', light: 'bg-rose-50 dark:bg-rose-950/50', border: 'border-rose-200 dark:border-rose-800' },
  Pathology: { main: 'text-red-600', light: 'bg-red-50 dark:bg-red-950/50', border: 'border-red-200 dark:border-red-800' },
  CT: { main: 'text-cyan-600', light: 'bg-cyan-50 dark:bg-cyan-950/50', border: 'border-cyan-200 dark:border-cyan-800' },
  MRI: { main: 'text-amber-600', light: 'bg-amber-50 dark:bg-amber-950/50', border: 'border-amber-200 dark:border-amber-800' },
  USS: { main: 'text-teal-600', light: 'bg-teal-50 dark:bg-teal-950/50', border: 'border-teal-200 dark:border-teal-800' },
  Projects: { main: 'text-indigo-600', light: 'bg-indigo-50 dark:bg-indigo-950/50', border: 'border-indigo-200 dark:border-indigo-800' },
  'Professional Exams PQ': { main: 'text-slate-600', light: 'bg-slate-100 dark:bg-slate-800', border: 'border-slate-200 dark:border-slate-700' },
  Others: { main: 'text-pink-600', light: 'bg-pink-50 dark:bg-pink-950/50', border: 'border-pink-200 dark:border-pink-800' },
  All: { main: 'text-[#002147] dark:text-[#38BDF8]', light: 'bg-slate-100 dark:bg-slate-800', border: 'border-slate-200 dark:border-slate-700' },
};

export const LearnTab: React.FC<LearnTabProps> = ({
  onSelectCourse,
  onSelectLiveClass,
}) => {
  const { currentUser, setScreen, learnInitialView, requireAuth, isFavorited, toggleFavoriteItem } = useAuth();
  const { currency } = useCurrency();

  // Navigation mode: Classes, Study Materials, or Courses
  const [activeMainView, setActiveMainView] = useState<LearnMainView>(learnInitialView || 'classes');

  // Sync when navigation trigger changes from Home or other tabs
  useEffect(() => {
    if (learnInitialView) {
      setActiveMainView(learnInitialView);
    }
  }, [learnInitialView]);

  useLayoutEffect(() => {
    scrollToTopInstant();
  }, [activeMainView]);

  // --- Classes State ---
  const [classesList, setClassesList] = useState<LiveClass[]>([]);
  const [selectedClassCategory, setSelectedClassCategory] = useState<string>('All');
  const [classStatusFilter, setClassStatusFilter] = useState<ClassStatusFilter>('all');
  const [classSearchTerm, setClassSearchTerm] = useState('');

  // --- Materials State ---
  const [materialsList, setMaterialsList] = useState<StudyMaterial[]>([]);
  const [selectedMaterialCourse, setSelectedMaterialCourse] = useState<string>('All');
  const [materialTypeFilter, setMaterialTypeFilter] = useState<'all' | 'reading' | 'videos'>('all');
  const [materialSearchTerm, setMaterialSearchTerm] = useState('');
  const [selectedMaterialForReader, setSelectedMaterialForReader] = useState<StudyMaterial | null>(null);
  const [showOfflinePackModal, setShowOfflinePackModal] = useState(false);

  // --- Courses State (Real-time Firestore) ---
  const [coursesList, setCoursesList] = useState<Course[]>([]);
  const [selectedCourseCategory, setSelectedCourseCategory] = useState<string>('All');

  const populatedCourseSections = useMemo(() => {
    const visibleCourses = coursesList.filter((course) => {
      const st = String(course.status || '').toLowerCase();
      return st !== 'draft' && st !== 'rejected';
    });

    return COURSE_CATEGORIES_LIST.map((categoryName) => ({
      category: categoryName,
      courses: visibleCourses.filter((course) => getCourseDisplayCategory(course) === categoryName),
    })).filter((section) => section.courses.length > 0);
  }, [coursesList]);

  useEffect(() => {
    if (
      selectedCourseCategory !== 'All' &&
      !populatedCourseSections.some((sec) => sec.category === selectedCourseCategory)
    ) {
      setSelectedCourseCategory('All');
    }
  }, [selectedCourseCategory, populatedCourseSections]);

  const toggleCourseLike = (course: Course, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleFavoriteItem({
      id: course.id,
      itemType: 'course',
      title: course.title,
      subtitle: course.instructor || 'StudiRad Faculty',
      category: getCourseDisplayCategory(course),
      image: resolveCourseImage(course, ''),
    });
  };

  // Authentication guard modal
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<'class' | 'material'>('class');

  // Real-time Firestore Subscriptions
  useEffect(() => {
    const unsubClasses = subscribeClasses((liveCls) => {
      setClassesList(liveCls || []);
    });

    const unsubMaterials = subscribeStudyMaterials((mats) => {
      setMaterialsList(mats || []);
    });

    const unsubCourses = subscribeCourses((crs) => {
      setCoursesList(crs || []);
    });

    return () => {
      unsubClasses?.();
      unsubMaterials?.();
      unsubCourses?.();
    };
  }, []);

  const isUserAuthenticated = currentUser && !currentUser.isGuest;

  const handleClassClick = (cls: LiveClass) => {
    // Users can explore class syllabus & details; registration is guarded inside modal
    onSelectLiveClass(cls);
  };

  const handleMaterialClick = (mat: StudyMaterial) => {
    if (!requireAuth({
      title: 'Sign In to Access Study Materials',
      message: 'Sign in or register for a free account to read clinical protocols, lecture slides, and stream educational video lectures.',
      actionText: 'Study Materials',
    })) {
      return;
    }
    setSelectedMaterialForReader(mat);
  };

  const handleShareMaterial = (e: React.MouseEvent, mat: StudyMaterial) => {
    e.stopPropagation();
    if (navigator.share) {
      navigator.share({
        title: `${mat.title} | StudiRad Material`,
        text: `Check out this radiography study material on ${mat.course}!`,
        url: mat.link || window.location.href,
      }).catch(() => {});
    } else {
      if (mat.link) {
        navigator.clipboard.writeText(mat.link);
      }
    }
  };

  // --- Filtered Classes (matching web app ClassesPage) ---
  const filteredClasses = useMemo(() => {
    return classesList.filter((cls) => {
      // Category match (match both explicit category label and normalized modality)
      const clsCat = (cls.category || '').toLowerCase();
      const clsMod = String(cls.modality || '').toLowerCase();
      const selectedLower = selectedClassCategory.toLowerCase();
      const matchesCategory =
        selectedClassCategory === 'All' ||
        clsCat.includes(selectedLower) ||
        (selectedLower === 'x-ray' && (clsMod === 'xray' || clsCat.includes('xray') || clsCat.includes('radiograph') || clsCat.includes('chest'))) ||
        (selectedLower === 'ultrasound' && (clsMod === 'ultrasound' || clsCat.includes('uss') || clsCat.includes('sono'))) ||
        (selectedLower === 'mri' && clsMod === 'mri') ||
        (selectedLower === 'ct' && clsMod === 'ct') ||
        (selectedLower === 'nuclear medicine' && (clsMod.includes('nuclear') || clsCat.includes('nuclear')));

      // Status match (Upcoming vs Completed)
      const isCompleted = cls.cohortStatus === 'completed' || cls.status === 'completed';
      const matchesStatus = 
        classStatusFilter === 'all' 
          ? true 
          : classStatusFilter === 'completed' 
            ? isCompleted 
            : !isCompleted;

      // Search match
      const matchesSearch = 
        !classSearchTerm.trim() || 
        cls.title.toLowerCase().includes(classSearchTerm.toLowerCase()) || 
        (cls.instructor && cls.instructor.toLowerCase().includes(classSearchTerm.toLowerCase()));

      return matchesCategory && matchesStatus && matchesSearch;
    }).sort((a, b) => {
      const rank = (c: LiveClass) =>
        c.cohortStatus === 'completed' || c.status === 'completed'
          ? 2
          : c.cohortStatus === 'coming-soon' || c.status === 'coming-soon'
          ? 1
          : 0;
      return rank(a) - rank(b);
    });
  }, [classesList, selectedClassCategory, classStatusFilter, classSearchTerm]);

  // --- Filtered Materials (matching web app MaterialsPage) ---
  const filteredMaterials = useMemo(() => {
    return materialsList.filter((mat) => {
      // Course match
      const matchesCourse = selectedMaterialCourse === 'All' || mat.course === selectedMaterialCourse;

      // Type match (all vs reading vs videos)
      const lowerLink = (mat.link || '').toLowerCase();
      const isVideo =
        mat.type === 'video' ||
        lowerLink.includes('youtube.com') ||
        lowerLink.includes('youtu.be') ||
        lowerLink.includes('docs.google.com/videos/') ||
        /\.(mp4|webm|ogg|mov)($|\?)/i.test(lowerLink);
      const matchesType =
        materialTypeFilter === 'all'
          ? true
          : materialTypeFilter === 'videos'
            ? isVideo
            : !isVideo;

      // Search match
      const matchesSearch = 
        !materialSearchTerm.trim() ||
        mat.title.toLowerCase().includes(materialSearchTerm.toLowerCase()) ||
        mat.uploader.toLowerCase().includes(materialSearchTerm.toLowerCase());

      return matchesCourse && matchesType && matchesSearch;
    });
  }, [materialsList, selectedMaterialCourse, materialTypeFilter, materialSearchTerm]);

  return (
    <div className="w-full min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col pb-28 select-none overflow-x-hidden text-left">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-6 sm:space-y-8">
        
        {/* ================= MAIN NAVIGATION TABS ================= */}
        {/* Classes | Study Materials | Courses */}
        <div className="p-1 rounded-2xl bg-slate-200/80 dark:bg-[#161F30] flex items-center justify-between shadow-inner">
          <button
            onClick={() => setActiveMainView('classes')}
            className={`flex-1 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeMainView === 'classes'
                ? 'bg-[#002147] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Video className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Classes</span>
          </button>

          <button
            onClick={() => setActiveMainView('materials')}
            className={`flex-1 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeMainView === 'materials'
                ? 'bg-[#002147] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Study Materials</span>
          </button>

          <button
            onClick={() => setActiveMainView('courses')}
            className={`flex-1 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeMainView === 'courses'
                ? 'bg-[#002147] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
            <span>Courses</span>
          </button>
        </div>

        {/* =========================================================================
            VIEW 1: LIVE CLASSES (Upcoming & Completed Cohorts)
        ========================================================================= */}
        {activeMainView === 'classes' && (
          <div className="space-y-4">
            
            {/* Header: Strictly "Top classes" as requested */}
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Top classes
              </h2>

              {/* Status Filter: All | Upcoming | Completed */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#161F30] p-1 rounded-xl">
                {(['all', 'upcoming', 'completed'] as ClassStatusFilter[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => setClassStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize transition-colors ${
                      classStatusFilter === st
                        ? 'bg-white dark:bg-[#002147] text-[#002147] dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Modality Filter Chips (Matching ClassesPage: All, X-ray, Ultrasound, MRI, CT, Nuclear Medicine) */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
              {CLASS_CATEGORIES.map((cat) => {
                const isSelected = selectedClassCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedClassCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shadow-2xs ${
                      isSelected
                        ? 'bg-[#002147] text-white shadow-sm'
                        : 'bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Search classes input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search live cohorts by title or instructor..."
                value={classSearchTerm}
                onChange={(e) => setClassSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#002147]"
              />
            </div>

            {/* Horizontal Track: At least 2 cards visible per view on mobile */}
            {filteredClasses.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <Calendar className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-white">No classes in this view</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Try switching between Upcoming or Completed cohorts, or select another modality.
                </p>
              </div>
            ) : (
              <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                {filteredClasses.map((cls) => {
                  const isCompleted = cls.cohortStatus === 'completed' || cls.status === 'completed';
                  const isComingSoon = cls.cohortStatus === 'coming-soon' || cls.status === 'coming-soon';

                  return (
                    <div
                      key={cls.id}
                      onClick={() => handleClassClick(cls)}
                      className={`w-[calc(50%-6px)] min-w-[145px] max-w-[185px] sm:w-[210px] shrink-0 bg-white dark:bg-[#121824] rounded-2xl p-2.5 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between overflow-hidden transition-all cursor-pointer hover:border-[#002147] dark:hover:border-slate-600 group ${
                        isCompleted ? 'opacity-90' : ''
                      }`}
                    >
                      <div>
                        {/* Card Image */}
                        <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-900">
                          <img
                            src={resolveClassImage(cls, classesImg)}
                            alt={cls.title}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover transition-transform duration-300 ${!isCompleted ? 'group-hover:scale-105' : ''}`}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = classesImg;
                            }}
                          />

                          {/* Favorite Heart Toggle */}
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
                                image: resolveClassImage(cls, ''),
                              });
                            }}
                            aria-label={isFavorited('class', cls.id) ? 'Remove from Favorites' : 'Add to Favorites'}
                            className={`absolute top-2 left-2 z-10 w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md transition-all cursor-pointer ${
                              isFavorited('class', cls.id)
                                ? 'bg-rose-500 text-white shadow-sm'
                                : 'bg-black/45 hover:bg-black/65 text-white'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isFavorited('class', cls.id) ? 'fill-white text-white' : ''}`} />
                          </button>

                          {/* Category Badge */}
                          <div className="absolute top-2 right-2">
                            <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-black/70 backdrop-blur-xs text-white">
                              {cls.category || 'Cohort'}
                            </span>
                          </div>

                          {/* Completed / Upcoming / Coming Soon Badge */}
                          <div className="absolute bottom-2 left-2">
                            <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${
                              isCompleted
                                ? 'bg-slate-800 text-slate-300'
                                : isComingSoon
                                  ? 'bg-blue-600 text-white shadow-xs'
                                  : 'bg-[#f59e0b] text-white shadow-xs'
                            }`}>
                              {isCompleted ? 'Completed' : isComingSoon ? 'Coming Soon' : 'Upcoming'}
                            </span>
                          </div>
                        </div>

                        {/* Title */}
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 mt-2 leading-snug">
                          {cls.title}
                        </h3>

                        {/* Time & Date */}
                        <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                          <Clock className="w-3 h-3 text-[#f59e0b] shrink-0" />
                          <span className="truncate">{cls.date || formatTime12h(cls.time) || 'Scheduled Cohort'}</span>
                        </div>
                      </div>

                      {/* Register Link / Status Badge */}
                      <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#002147] dark:text-[#38BDF8]">
                          {formatPriceString(cls.price, currency) || 'Free Cohort'}
                        </span>

                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          isCompleted || isComingSoon
                            ? 'text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800'
                            : 'text-[#f59e0b] bg-[#f59e0b]/10'
                        }`}>
                          {isCompleted ? 'Completed' : isComingSoon ? 'Coming Soon' : 'Register'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            VIEW 2: STUDY MATERIALS (Academic Repository: Reading & Video Lectures)
        ========================================================================= */}
        {activeMainView === 'materials' && (
          <div className="space-y-4">
            
            {/* Header & Sub-filter (All | Reading Materials | Video Lectures) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Study Materials
              </h2>

              {/* Type Switcher */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#161F30] p-1 rounded-xl shrink-0">
                <button
                  onClick={() => setMaterialTypeFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    materialTypeFilter === 'all'
                      ? 'bg-white dark:bg-[#002147] text-[#002147] dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setMaterialTypeFilter('reading')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
                    materialTypeFilter === 'reading'
                      ? 'bg-white dark:bg-[#002147] text-[#002147] dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <FileText className="w-3 h-3" />
                  <span>Reading</span>
                </button>
                <button
                  onClick={() => setMaterialTypeFilter('videos')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
                    materialTypeFilter === 'videos'
                      ? 'bg-white dark:bg-[#002147] text-[#002147] dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Video className="w-3 h-3 text-red-500" />
                  <span>Videos</span>
                </button>
              </div>
            </div>


            {/* Course Category Chips (Matching MaterialsPage) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
              {MATERIAL_COURSES.map((course) => {
                const isSelected = selectedMaterialCourse === course;
                const colors = MATERIAL_COLORS[course] || MATERIAL_COLORS.All;

                return (
                  <button
                    key={course}
                    onClick={() => setSelectedMaterialCourse(course)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                      isSelected
                        ? `${colors.main} ${colors.light} ${colors.border}`
                        : 'bg-white dark:bg-[#121824] border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {course}
                  </button>
                );
              })}
            </div>

            {/* Search materials */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by title, topic, or uploader..."
                value={materialSearchTerm}
                onChange={(e) => setMaterialSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#002147]"
              />
            </div>

            {/* Study Materials Cards List */}
            {filteredMaterials.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-[#121824] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <Search className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-white">No materials found</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Try clearing the search term or switching to "All" course categories.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredMaterials.map((mat) => {
                  const config = MATERIAL_COLORS[mat.course] || MATERIAL_COLORS.All;
                  const lowerMatLink = (mat.link || '').toLowerCase();
                  const isVideo =
                    mat.type === 'video' ||
                    lowerMatLink.includes('youtube.com') ||
                    lowerMatLink.includes('youtu.be') ||
                    lowerMatLink.includes('docs.google.com/videos/') ||
                    /\.(mp4|webm|ogg|mov)($|\?)/i.test(lowerMatLink);
                  const isLink = mat.type === 'link';

                  return (
                    <div
                      key={mat.id}
                      onClick={() => handleMaterialClick(mat)}
                      className="group relative bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#002147] dark:hover:border-slate-600 transition-all flex flex-col justify-between cursor-pointer"
                    >
                      {/* Course colored accent edge */}
                      <div className={`absolute left-0 top-6 w-1 h-8 rounded-r-full ${config.main.replace('text-', 'bg-')}`}></div>

                      <div>
                        {/* Top Icon & Course Tag */}
                        <div className="flex items-center justify-between mb-2 pl-2">
                          <div className="flex items-center gap-2">
                            <div className={`p-1.5 rounded-lg ${config.light} ${config.main}`}>
                              {isVideo ? (
                                <Video className="w-4 h-4 text-red-500" />
                              ) : isLink ? (
                                <LinkIcon className="w-4 h-4" />
                              ) : (
                                <FileText className="w-4 h-4" />
                              )}
                            </div>
                            <span className={`text-[10px] font-black uppercase tracking-wider ${config.main}`}>
                              {mat.course}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavoriteItem({
                                  id: mat.id,
                                  itemType: isVideo ? 'video' : 'material',
                                  title: mat.title,
                                  subtitle: mat.uploader || 'StudiRad',
                                  category: mat.course || 'Study',
                                  image: isVideo && mat.link ? getYouTubeThumbnail(mat.link) || mat.thumbnailUrl || '' : mat.thumbnailUrl || '',
                                  link: mat.link || '',
                                  mediaType: mat.type || '',
                                  uploader: mat.uploader || '',
                                });
                              }}
                              aria-label={isFavorited(isVideo ? 'video' : 'material', mat.id) ? 'Remove from Favorites' : 'Add to Favorites'}
                              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                                isFavorited(isVideo ? 'video' : 'material', mat.id)
                                  ? 'bg-rose-500/15 text-rose-500'
                                  : 'text-slate-400 hover:text-rose-500'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${isFavorited(isVideo ? 'video' : 'material', mat.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
                            </button>
                            <button
                              onClick={(e) => handleShareMaterial(e, mat)}
                              title="Share Material"
                              className="p-1 text-slate-400 hover:text-[#002147] dark:hover:text-white transition-colors"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Title */}
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug pl-2 group-hover:text-[#002147] dark:group-hover:text-[#38BDF8] transition-colors">
                          {mat.title}
                        </h3>

                        {/* Uploader & Rating */}
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 pl-2 mt-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <User className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{mat.uploader}</span>
                          </div>
                          <StarRatingWidget itemType="material" itemId={mat.id} compact />
                        </div>
                      </div>

                      {/* Action Button */}
                      <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 pl-2">
                        <span className={`w-full py-1.5 px-3 rounded-lg text-center text-xs font-bold flex items-center justify-center gap-1.5 ${
                          isVideo
                            ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                            : 'bg-[#002147]/10 dark:bg-slate-800 text-[#002147] dark:text-[#38BDF8]'
                        }`}>
                          {isVideo ? (
                            <>
                              <Video className="w-3.5 h-3.5" />
                              <span>Watch Video</span>
                            </>
                          ) : isLink ? (
                            <>
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Visit Link</span>
                            </>
                          ) : (
                            <>
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>Read Document</span>
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            VIEW 3: COURSES (CATEGORY FILTER + HORIZONTAL CATEGORY CAROUSELS)
        ========================================================================= */}
        {activeMainView === 'courses' && (
          <div className="space-y-5">
            {populatedCourseSections.length === 0 ? (
              <div className="py-10 px-6 rounded-3xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  No course for now
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Courses added by instructors or admin will appear here automatically.
                </p>
              </div>
            ) : (
              <>
                {/* Category Filter Pills (Only categories with courses) */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                  {['All', ...populatedCourseSections.map((sec) => sec.category)].map((category) => {
                    const isActive = selectedCourseCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => setSelectedCourseCategory(category)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-[#002147] dark:bg-[#f59e0b] text-white shadow-xs'
                            : 'bg-white dark:bg-[#121824] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-[#002147] dark:hover:border-slate-600'
                        }`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>

                {/* Horizontal Category Sections (Only categories with courses) */}
                <div className="space-y-6">
                  {(selectedCourseCategory === 'All'
                    ? populatedCourseSections
                    : populatedCourseSections.filter((sec) => sec.category === selectedCourseCategory)
                  ).map(({ category: categoryName, courses: categoryCourses }) => (
                    <section key={categoryName} className="space-y-2.5 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                          {categoryName}
                        </h3>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {categoryCourses.length === 1 ? '1 course' : `${categoryCourses.length} courses`}
                        </span>
                      </div>

                      <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                        {categoryCourses.map((course) => {
                          const modulesCount = course.modules?.length || 0;
                          const materialsCount = course.materials?.length || 0;
                          const quizCount = course.quiz?.length || 0;

                          return (
                            <div
                              key={course.id}
                              onClick={() => onSelectCourse(course)}
                              className="w-[41vw] min-w-[146px] max-w-[215px] sm:w-[240px] shrink-0 snap-start bg-white dark:bg-[#121824] rounded-2xl p-2.5 sm:p-3 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-[#002147] dark:hover:border-slate-600 transition-all cursor-pointer flex flex-col justify-between group"
                            >
                              <div className="space-y-2">
                                {/* Course Cover Thumbnail */}
                                <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-900">
                                  <img
                                    src={resolveCourseImage(course, classesImg)}
                                    alt={course.title}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = classesImg;
                                    }}
                                  />

                                  <button
                                    type="button"
                                    onClick={(e) => toggleCourseLike(course, e)}
                                    className={`absolute top-2 right-2 z-10 w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md transition-all cursor-pointer ${
                                      isFavorited('course', course.id)
                                        ? 'bg-rose-500 text-white shadow-sm'
                                        : 'bg-black/45 hover:bg-black/65 text-white'
                                    }`}
                                    aria-label={isFavorited('course', course.id) ? 'Remove from Favorites' : 'Add to Favorites'}
                                  >
                                    <Heart className={`w-3.5 h-3.5 ${isFavorited('course', course.id) ? 'fill-white text-white' : ''}`} />
                                  </button>

                                  <div className="absolute bottom-2 left-2">
                                    <span className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-black/70 backdrop-blur-xs text-white">
                                      {categoryName}
                                    </span>
                                  </div>
                                </div>

                                {/* Instructor, Rating & Title */}
                                <div>
                                  <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                    <span className="flex items-center gap-1 min-w-0 truncate">
                                      <GraduationCap className="w-3 h-3 text-[#f59e0b] shrink-0" />
                                      <span className="truncate">{course.instructor || 'StudiRad Faculty'}</span>
                                    </span>
                                    <StarRatingWidget itemType="course" itemId={course.id} compact />
                                  </div>

                                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#002147] dark:group-hover:text-[#38BDF8] transition-colors">
                                    {course.title}
                                  </h4>
                                </div>

                                {/* Compact Feature Counts */}
                                {(modulesCount > 0 || materialsCount > 0 || quizCount > 0) && (
                                  <div className="hidden sm:flex items-center gap-1 flex-wrap text-[10px]">
                                    {modulesCount > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 font-semibold flex items-center gap-0.5">
                                        <Layers className="w-2.5 h-2.5" />
                                        <span>{modulesCount}</span>
                                      </span>
                                    )}
                                    {materialsCount > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-0.5">
                                        <FileText className="w-2.5 h-2.5" />
                                        <span>{materialsCount}</span>
                                      </span>
                                    )}
                                    {quizCount > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 font-semibold flex items-center gap-0.5">
                                        <HelpCircle className="w-2.5 h-2.5" />
                                        <span>{quizCount}</span>
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Footer Actions */}
                              <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                                <span className="text-[11px] font-bold text-[#002147] dark:text-[#38BDF8] truncate">
                                  {formatPriceString(course.price, currency) || 'Free'}
                                </span>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectCourse(course);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#002147] hover:bg-[#001733] text-white text-[10px] sm:text-xs font-bold flex items-center gap-1 transition-all shadow-xs shrink-0"
                                >
                                  <Play className="w-2.5 h-2.5 fill-white" />
                                  <span>View</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

      </div>

      {/* Reader / Video Modal */}
      <MaterialReaderModal
        isOpen={!!selectedMaterialForReader}
        onClose={() => setSelectedMaterialForReader(null)}
        material={selectedMaterialForReader}
      />

      {/* Auth Guard Modal for Guest Users */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn text-slate-900 dark:text-slate-100 select-none">
          <div className="w-full max-w-sm bg-white dark:bg-[#121824] rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl text-center space-y-4 animate-scaleUp">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-[#f59e0b]" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Account Required
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {authModalReason === 'class'
                  ? 'Sign in or create your free account to register for live cohort masterclasses.'
                  : 'Sign in or create your free account to access full study materials and video lectures.'}
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <button
                onClick={() => {
                  setShowAuthModal(false);
                  setScreen('auth');
                }}
                className="w-full py-3 rounded-xl bg-[#002147] hover:bg-[#001733] text-white font-bold text-xs sm:text-sm shadow-md transition-all"
              >
                Sign In / Register
              </button>
              <button
                onClick={() => setShowAuthModal(false)}
                className="w-full py-2.5 rounded-xl text-slate-500 hover:text-slate-800 text-xs font-semibold"
              >
                Continue Exploring
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Radiography Study Pack Modal */}
      <OfflineStudyPackModal
        isOpen={showOfflinePackModal}
        onClose={() => setShowOfflinePackModal(false)}
      />
    </div>
  );
};
