import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Course, CourseModule, Lesson, CourseMaterialLink, CourseQuizQuestion, StudyMaterial } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { enrollUserInCourse, saveQuizAttemptToFirestore } from '../../services/firebaseDataService';
import { getVideoEmbedUrl, extractYouTubeId, extractGoogleDriveId } from '../../utils/youtube';
import { MaterialReaderModal } from './MaterialReaderModal';
import { StarRatingWidget } from '../common/StarRatingWidget';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  CheckCircle2, 
  BookOpen, 
  FileText, 
  Link as LinkIcon, 
  HelpCircle, 
  Play, 
  Info, 
  Check, 
  Heart,
  Maximize2,
  Minimize2,
  Lock,
  RotateCcw
} from 'lucide-react';

interface CoursePlayerModalProps {
  course: Course | null;
  onClose: () => void;
  onOpenQuiz?: () => void;
}

type PlayerTab = 'curriculum' | 'materials' | 'quiz' | 'overview';

interface PlayerEntry {
  lesson: Lesson;
  module: CourseModule;
  moduleIndex: number;
  isModuleMainVideo: boolean;
}

export const CoursePlayerModal: React.FC<CoursePlayerModalProps> = ({
  course,
  onClose,
  onOpenQuiz,
}) => {
  // 1. All Hooks called unconditionally at top of component (Rules of Hooks compliant)
  const { currentUser } = useAuth();

  // Build unified playable entries preserving parent module video & dedicated quiz metadata
  const playerEntries: PlayerEntry[] = useMemo(() => {
    if (!course) return [];
    const entries: PlayerEntry[] = [];

    if (course.modules && course.modules.length > 0) {
      course.modules.forEach((mod, modIdx) => {
        const modLessons = Array.isArray(mod.lessons) ? mod.lessons : [];
        if (modLessons.length > 0) {
          modLessons.forEach((les) => {
            entries.push({
              lesson: {
                ...les,
                videoUrl: les.videoUrl?.trim() || mod.videoUrl?.trim() || course.videoUrl?.trim() || '',
              },
              module: mod,
              moduleIndex: modIdx,
              isModuleMainVideo: false,
            });
          });
        } else {
          // Standalone video module without nested child lessons
          entries.push({
            lesson: {
              id: `mod_vid_${mod.id || modIdx}`,
              title: mod.title || `Module ${modIdx + 1}`,
              duration: mod.duration || 'Video Module',
              completed: false,
              type: 'video',
              videoUrl: mod.videoUrl?.trim() || course.videoUrl?.trim() || '',
              summary: mod.description || course.overview || 'Clinical radiographic module video.',
              quiz: mod.quiz,
            },
            module: mod,
            moduleIndex: modIdx,
            isModuleMainVideo: true,
          });
        }
      });
    }

    if (entries.length > 0) return entries;

    const fallbackMod: CourseModule = {
      id: `mod_${course.id}_intro`,
      title: course.title || 'Course Lecture',
      videoUrl: course.videoUrl,
      duration: course.duration || '25 min',
      quiz: course.quiz,
      lessons: [],
    };
    return [
      {
        lesson: {
          id: `les_${course.id}_intro`,
          title: course.title || 'Course Lecture',
          duration: course.duration || '25 min',
          completed: false,
          type: 'video',
          videoUrl: course.videoUrl,
          summary: course.overview || 'Clinical radiographic masterclass video lecture.',
        },
        module: fallbackMod,
        moduleIndex: 0,
        isModuleMainVideo: true,
      },
    ];
  }, [course]);

  const allLessons: Lesson[] = useMemo(
    () => playerEntries.map((entry) => entry.lesson),
    [playerEntries]
  );

  const [currentLessonIndex, setCurrentLessonIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<PlayerTab>('curriculum');
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>([]);
  const [isVideoExpanded, setIsVideoExpanded] = useState(false);
  const [likedCourse, setLikedCourse] = useState(false);
  const [likedLessonIds, setLikedLessonIds] = useState<Record<string, boolean>>({});

  // In-app interactive quiz state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [submittedQuiz, setSubmittedQuiz] = useState(false);
  const [readingMaterial, setReadingMaterial] = useState<StudyMaterial | null>(null);
  const [quizNotice, setQuizNotice] = useState<string | null>(null);

  // Initialize completed lessons and likes from localStorage
  useEffect(() => {
    if (!course?.id) return;
    try {
      const savedCompleted = localStorage.getItem(`studirad_completed_${course.id}`);
      if (savedCompleted) {
        setCompletedLessonIds(JSON.parse(savedCompleted));
      } else {
        const initial = allLessons.filter((l) => l.completed).map((l) => l.id);
        setCompletedLessonIds(initial);
      }

      const savedLike = localStorage.getItem(`studirad_liked_course_${course.id}`);
      if (savedLike) {
        setLikedCourse(savedLike === 'true');
      }
    } catch (e) {
      // safe fallback
    }
  }, [course?.id, allLessons]);

  // Sync completed lessons to localStorage
  useEffect(() => {
    if (course?.id && completedLessonIds.length > 0) {
      try {
        localStorage.setItem(`studirad_completed_${course.id}`, JSON.stringify(completedLessonIds));
      } catch (e) {}
    }
  }, [course?.id, completedLessonIds]);

  // Auto-record active course enrollment in Firestore for this learner
  useEffect(() => {
    if (currentUser?.id && course) {
      enrollUserInCourse(currentUser.id, course).catch(() => {});
    }
  }, [currentUser?.id, course]);

  const videoContainerRef = useRef<HTMLDivElement>(null);

  // Sync with native browser fullscreen exit (e.g., mobile back/ESC)
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && isVideoExpanded) {
        // Keep CSS fullscreen active if user didn't click exit, or sync if native exited
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [isVideoExpanded]);

  const handleToggleVideoExpand = () => {
    const next = !isVideoExpanded;
    setIsVideoExpanded(next);
    try {
      if (next && videoContainerRef.current?.requestFullscreen) {
        videoContainerRef.current.requestFullscreen().catch(() => {});
      } else if (!next && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Fallback to CSS full-screen viewport
    }
  };

  // Handle ESC key to exit expanded video
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isVideoExpanded) {
        setIsVideoExpanded(false);
        try {
          if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          }
        } catch {}
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVideoExpanded]);

  // Reset quiz inputs when changing lesson
  useEffect(() => {
    setSelectedAnswers({});
    setSubmittedQuiz(false);
    setQuizNotice(null);
  }, [currentLessonIndex]);

  const currentEntry: PlayerEntry | undefined = playerEntries[currentLessonIndex] || playerEntries[0];
  const currentModule: CourseModule | undefined = currentEntry?.module;
  const currentLesson: Lesson = currentEntry?.lesson || {
    id: 'placeholder',
    title: 'Radiography Lecture',
    duration: '20 min',
    completed: false,
    type: 'video',
  };

  const isCurrentCompleted = completedLessonIds.includes(currentLesson.id);

  // Extract active video URL (supports lesson -> module -> course hierarchy, YouTube & Google Drive)
  const activeVideoUrl = currentLesson.videoUrl || currentModule?.videoUrl || course?.videoUrl || '';
  const embedUrl = getVideoEmbedUrl(activeVideoUrl, false);
  const driveId = extractGoogleDriveId(activeVideoUrl);

  // Aggregate all course and lesson materials & links
  const accompanyingMaterials: CourseMaterialLink[] = useMemo(() => {
    if (!course) return [];
    const list: CourseMaterialLink[] = [];
    if (course.materials && Array.isArray(course.materials)) {
      list.push(...course.materials);
    }
    if (currentLesson?.materials && Array.isArray(currentLesson.materials)) {
      list.push(...currentLesson.materials);
    }
    return list;
  }, [course, currentLesson]);

  const accompanyingLinks: CourseMaterialLink[] = useMemo(() => {
    if (!course) return [];
    const list: CourseMaterialLink[] = [];
    if (course.links && Array.isArray(course.links)) {
      list.push(...course.links);
    }
    if (currentLesson?.links && Array.isArray(currentLesson.links)) {
      list.push(...currentLesson.links);
    }
    return list;
  }, [course, currentLesson]);

  // Resolve quiz questions: lesson quiz -> dedicated module quiz -> course quiz -> clinical fallback
  const quizMeta = useMemo((): { questions: CourseQuizQuestion[]; label: string; isDedicated: boolean } => {
    if (currentLesson?.quiz && currentLesson.quiz.length > 0 && !currentEntry?.isModuleMainVideo) {
      return {
        questions: currentLesson.quiz,
        label: `Lesson Quiz · ${currentLesson.title}`,
        isDedicated: true,
      };
    }
    if (currentModule?.quiz && currentModule.quiz.length > 0) {
      return {
        questions: currentModule.quiz,
        label: `Module Quiz · ${currentModule.title}`,
        isDedicated: true,
      };
    }
    if (currentLesson?.quiz && currentLesson.quiz.length > 0) {
      return {
        questions: currentLesson.quiz,
        label: `Module Quiz · ${currentLesson.title}`,
        isDedicated: true,
      };
    }
    if (course?.quiz && course.quiz.length > 0) {
      return {
        questions: course.quiz,
        label: `Course Quiz · ${currentModule?.title || course.title}`,
        isDedicated: true,
      };
    }
    // High-yield clinical check questions tailored to module/lesson
    const modalityName = course?.modality ? course.modality.toUpperCase() : 'Radiographic';
    const focusTitle = currentModule?.title || currentLesson?.title || 'this procedure';
    return {
      isDedicated: false,
      label: `Knowledge Check · ${focusTitle}`,
      questions: [
        {
          id: `chk_${currentLesson?.id || 1}_1`,
          question: `In clinical radiography for "${focusTitle}", what is the primary technical check for diagnostic accuracy?`,
          options: [
            'Correct anatomical centering, collimation, and sharp trabecular bone definition',
            'Intentionally increasing exposure distance without compensating mAs',
            'Excluding primary region of clinical interest from collimation field',
            'Using non-standard projection angles without physician indication',
          ],
          correctAnswerIndex: 0,
          explanation: 'Accurate centering, precise anatomical collimation, and diagnostic sharpness are required for reliable clinical interpretation.',
        },
        {
          id: `chk_${currentLesson?.id || 1}_2`,
          question: `Under standard radiation protection and ALARA principles, which practice is essential during ${modalityName} imaging?`,
          options: [
            'Optimizing exposure factors and applying protective shielding where appropriate',
            'Doubling the dose without adjusting technical factors',
            'Omitting collimation to include unnecessary adjacent anatomy',
            'Using continuous exposure without immobilization verification',
          ],
          correctAnswerIndex: 0,
          explanation: 'ALARA dictates using the lowest radiation dose compatible with diagnostic image quality, alongside collimation and shielding.',
        },
      ],
    };
  }, [course, currentLesson, currentModule, currentEntry]);

  const courseQuizQuestions = quizMeta.questions;

  // Real-time Course Completion Loader Calculation
  const progressPercent = useMemo(() => {
    if (!allLessons || allLessons.length === 0) return 0;
    return Math.round((completedLessonIds.length / allLessons.length) * 100);
  }, [completedLessonIds, allLessons]);

  const [isCourseFinished, setIsCourseFinished] = useState(false);

  // Handlers
  const handleFinishCourse = () => {
    if (!isCurrentCompleted) {
      setQuizNotice('Please complete the quiz to finish this course.');
      setActiveTab('quiz');
      return;
    }
    setIsCourseFinished(true);
  };

  const handleNextLesson = () => {
    if (!isCurrentCompleted) {
      setQuizNotice('Please complete the lesson quiz to mark this video done and advance.');
      setActiveTab('quiz');
      return;
    }
    if (currentLessonIndex < allLessons.length - 1) {
      setCurrentLessonIndex((prev) => prev + 1);
      setActiveTab('curriculum');
    } else {
      handleFinishCourse();
    }
  };

  const handlePrevLesson = () => {
    if (currentLessonIndex > 0) {
      setCurrentLessonIndex((prev) => prev - 1);
    }
  };

  const toggleCourseLike = () => {
    const next = !likedCourse;
    setLikedCourse(next);
    if (course?.id) {
      try {
        localStorage.setItem(`studirad_liked_course_${course.id}`, String(next));
      } catch (e) {}
    }
  };

  const toggleLessonLike = (lessonId: string) => {
    setLikedLessonIds((prev) => ({
      ...prev,
      [lessonId]: !prev[lessonId],
    }));
  };

  const handleOptionSelect = (qIdx: number, optIdx: number) => {
    if (submittedQuiz) return;
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const calculateScore = () => {
    let correct = 0;
    courseQuizQuestions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctAnswerIndex) {
        correct++;
      }
    });
    return correct;
  };

  const handleSubmitQuiz = () => {
    setSubmittedQuiz(true);
    // Automatically mark the lesson as completed upon taking the quiz!
    if (!completedLessonIds.includes(currentLesson.id)) {
      setCompletedLessonIds((prev) => [...prev, currentLesson.id]);
    }
    if (currentUser?.id && courseQuizQuestions.length > 0) {
      const score = calculateScore();
      saveQuizAttemptToFirestore(currentUser.id, {
        quizId: `course_${course?.id || 'mod'}_${currentModule?.id || currentLesson.id}`,
        quizTitle: quizMeta.label,
        courseTitle: course?.title || 'Radiography Course',
        score,
        total: courseQuizQuestions.length,
      }).catch(() => {});
    }
  };

  // Safe early exit AFTER all hooks have executed
  if (!course || !currentUser) {
    return null;
  }

  const isLessonLiked = Boolean(likedLessonIds[currentLesson.id]);
  const hasNextLesson = currentLessonIndex < allLessons.length - 1;

  return (
    <div className={`fixed inset-0 ${isVideoExpanded ? 'z-[100] bg-black' : 'z-50 flex items-center justify-center bg-black/85 backdrop-blur-xs'} transition-opacity text-slate-900 dark:text-slate-100 select-none`}>
      <div 
        className={`relative flex flex-col overflow-hidden text-left transition-all ${
          isVideoExpanded 
            ? 'fixed inset-0 w-screen h-[100dvh] bg-black rounded-none border-0 shadow-none z-[100]' 
            : 'w-full h-[100dvh] sm:max-w-4xl md:max-w-5xl sm:h-[96vh] bg-white dark:bg-[#121824] rounded-none sm:rounded-3xl shadow-2xl border-0 sm:border border-slate-200 dark:border-slate-800 animate-scaleIn'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header (Hidden in expanded fullscreen video mode so video covers entire device screen) */}
        {!isVideoExpanded && (
          <div className="px-4 sm:px-5 py-3 bg-[#002147] text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 truncate pr-2">
              <span className="px-2 py-0.5 rounded-lg bg-white/10 text-[11px] font-bold text-[#f59e0b] uppercase tracking-wider shrink-0">
                {course.modality || 'Course'}
              </span>
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                {course.title}
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Like Course Button */}
              <button
                type="button"
                onClick={toggleCourseLike}
                className={`p-1.5 rounded-full flex items-center gap-1 text-xs font-semibold transition-all cursor-pointer ${
                  likedCourse
                    ? 'bg-rose-500/20 text-rose-400'
                    : 'bg-white/10 hover:bg-white/20 text-slate-300'
                }`}
                title={likedCourse ? 'Unlike Course' : 'Like Course'}
              >
                <Heart className={`w-4 h-4 ${likedCourse ? 'fill-rose-500 text-rose-500' : ''}`} />
                <span className="text-[11px] pr-1">{(course.likes || 24) + (likedCourse ? 1 : 0)}</span>
              </button>

              {/* Expand / Minimize Fullscreen Toggle */}
              <button
                type="button"
                onClick={handleToggleVideoExpand}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                title={isVideoExpanded ? 'Collapse Video' : 'Expand Video to Cover Screen'}
              >
                {isVideoExpanded ? (
                  <Minimize2 className="w-4 h-4 text-[#f59e0b]" />
                ) : (
                  <Maximize2 className="w-4 h-4 text-white" />
                )}
              </button>

              {/* Close Modal */}
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                aria-label="Close Course Player"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Sleek Course Progress Line */}
        {!isVideoExpanded && (
          <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 shrink-0">
            <div
              className="h-full bg-[#f59e0b] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}

        {/* Video Player Container */}
        <div
          ref={videoContainerRef}
          className={`relative w-full bg-black flex flex-col justify-between shrink-0 overflow-hidden ${
            isVideoExpanded ? 'flex-1 w-screen h-[100dvh]' : 'aspect-video'
          }`}
        >
          {embedUrl ? (
            <div className="relative w-full h-full">
              <iframe
                key={embedUrl}
                className="w-full h-full border-0"
                src={embedUrl}
                title={currentLesson.title || course.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                // Sandbox restricts opening external popups or navigating away to Google Drive
                sandbox="allow-scripts allow-same-origin allow-presentation"
              />

              {/* Secure Top-Right Shield: Prevents accidental clicks on Google Drive popout icon */}
              {Boolean(driveId) && (
                <div 
                  className="absolute top-0 right-0 w-24 h-16 z-20 pointer-events-auto bg-transparent cursor-default"
                  title="StudiRad In-App Secure Player"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                />
              )}
            </div>
          ) : (
            /* Fallback when no valid Video URL is present */
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-white space-y-2">
              <div className="w-12 h-12 rounded-xl bg-[#002147] border border-[#f59e0b]/40 flex items-center justify-center text-[#f59e0b]">
                <Play className="w-6 h-6 ml-0.5" />
              </div>
              <h4 className="text-sm font-bold text-white">
                {currentLesson.title}
              </h4>
              <p className="text-xs text-slate-400">
                Video currently unavailable.
              </p>
            </div>
          )}

          {/* Floating Expand/Collapse Button Overlay in Video Container */}
          <div className={`absolute ${isVideoExpanded ? 'bottom-4 right-4' : 'bottom-2 right-2'} z-30 flex items-center gap-1.5`}>
            <button
              type="button"
              onClick={handleToggleVideoExpand}
              className="px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black/90 backdrop-blur-xs text-white text-xs font-semibold flex items-center gap-1.5 border border-white/25 transition-all cursor-pointer shadow-lg"
            >
              {isVideoExpanded ? (
                <>
                  <Minimize2 className="w-4 h-4 text-[#f59e0b]" />
                  <span>Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Expand Video</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* If video is not expanded, render tabs, quiz action, curriculum & footer */}
        {!isVideoExpanded && (
          <>
            {/* Action Bar */}
            <div className="px-4 sm:px-5 py-2 bg-slate-50 dark:bg-[#161F30] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="min-w-0">
                  {currentModule && !currentEntry?.isModuleMainVideo && (course.modules?.length || 0) > 0 && (
                    <span className="text-[10px] font-bold text-[#f59e0b] uppercase tracking-wider truncate block leading-tight">
                      {currentModule.title}
                    </span>
                  )}
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate block leading-tight">
                    {currentLesson.title}
                  </span>
                </div>
                {isCurrentCompleted && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold shrink-0 flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    <span>Done</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Like current lesson */}
                <button
                  type="button"
                  onClick={() => toggleLessonLike(currentLesson.id)}
                  className={`p-1.5 rounded-xl border text-xs flex items-center gap-1 transition-all cursor-pointer ${
                    isLessonLiked
                      ? 'border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 text-rose-500'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121824] text-slate-500 hover:text-slate-800 dark:hover:text-white'
                  }`}
                  title={isLessonLiked ? 'Liked' : 'Like'}
                >
                  <Heart className={`w-3.5 h-3.5 ${isLessonLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>

                {/* Take Quiz Button */}
                <button
                  type="button"
                  onClick={() => setActiveTab('quiz')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
                    activeTab === 'quiz'
                      ? 'bg-[#f59e0b] text-white shadow-xs'
                      : isCurrentCompleted
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      : 'bg-[#f59e0b] hover:bg-[#d97706] text-white'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>{isCurrentCompleted ? 'Quiz' : 'Take Quiz'}</span>
                </button>
              </div>
            </div>

            {/* Lesson Sub-Navigation & Tabs */}
            <div className="flex items-center justify-between px-4 sm:px-5 py-2 bg-white dark:bg-[#121824] border-b border-slate-200 dark:border-slate-800 text-xs shrink-0">
              <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
                <button
                  onClick={() => setActiveTab('curriculum')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'curriculum'
                      ? 'bg-[#002147] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span>Curriculum</span>
                </button>

                <button
                  onClick={() => setActiveTab('quiz')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'quiz'
                      ? 'bg-[#002147] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5 text-amber-500" />
                  <span>Quiz</span>
                </button>

                <button
                  onClick={() => setActiveTab('materials')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'materials'
                      ? 'bg-[#002147] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 text-blue-500" />
                  <span>Materials</span>
                </button>

                <button
                  onClick={() => setActiveTab('overview')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'overview'
                      ? 'bg-[#002147] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Info className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Overview</span>
                </button>
              </div>
            </div>

            {/* Alert / Notice if user tries to jump without quiz */}
            {quizNotice && (
              <div className="mx-4 sm:mx-5 mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-center justify-between">
                <span>{quizNotice}</span>
                <button
                  onClick={() => setQuizNotice(null)}
                  className="text-amber-800 dark:text-amber-200 hover:opacity-75 font-bold"
                >
                  ×
                </button>
              </div>
            )}

            {/* Tab Content Body */}
            <div
              key={`${course.id}_${activeTab}`}
              className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 no-scrollbar text-slate-800 dark:text-slate-200"
            >
              
              {/* TAB 1: CURRICULUM */}
              {activeTab === 'curriculum' && (
                <div className="space-y-3">
                  {course.modules && course.modules.length > 0 ? (
                    course.modules.map((module, mIdx) => {
                      const modEntries = playerEntries.filter((e) => e.moduleIndex === mIdx);
                      const modQuizCount = Array.isArray(module.quiz) ? module.quiz.length : 0;
                      const firstEntryIndex = playerEntries.findIndex((e) => e.moduleIndex === mIdx);
                      const isModuleDone =
                        modEntries.length > 0 &&
                        modEntries.every((e) => completedLessonIds.includes(e.lesson.id));

                      return (
                        <div
                          key={module.id || mIdx}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-[#121824]"
                        >
                          <div className="px-3.5 py-2.5 bg-slate-100/80 dark:bg-[#161F30] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="w-5 h-5 rounded-md bg-[#f59e0b]/20 text-[#f59e0b] text-[10px] font-bold flex items-center justify-center shrink-0">
                                {mIdx + 1}
                              </span>
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {module.title}
                              </span>
                              {isModuleDone && (
                                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (firstEntryIndex !== -1) {
                                  setCurrentLessonIndex(firstEntryIndex);
                                }
                                setActiveTab('quiz');
                              }}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                                modQuizCount > 0
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                                  : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                              }`}
                            >
                              <HelpCircle className="w-3 h-3" />
                              <span>{modQuizCount > 0 ? `Quiz (${modQuizCount})` : 'Quiz'}</span>
                            </button>
                          </div>

                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {modEntries.map((entry) => {
                              const flatIdx = playerEntries.findIndex((e) => e.lesson.id === entry.lesson.id);
                              const isActive = flatIdx === currentLessonIndex;
                              const isDone = completedLessonIds.includes(entry.lesson.id);

                              return (
                                <button
                                  key={entry.lesson.id}
                                  onClick={() => {
                                    if (flatIdx !== -1) setCurrentLessonIndex(flatIdx);
                                  }}
                                  className={`w-full p-3 flex items-center justify-between text-left transition-colors cursor-pointer ${
                                    isActive
                                      ? 'bg-blue-50/70 dark:bg-[#1B2942] text-[#002147] dark:text-[#38BDF8]'
                                      : 'hover:bg-slate-50 dark:hover:bg-[#161F30] text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                    <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                      isActive
                                        ? 'bg-[#f59e0b] text-white'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                                    }`}>
                                      <Play className="w-3 h-3 fill-current ml-0.5" />
                                    </div>
                                    <div className="truncate">
                                      <span className="text-xs font-semibold block truncate">
                                        {entry.isModuleMainVideo ? 'Watch Module Video' : entry.lesson.title}
                                      </span>
                                      <span className="text-[10px] text-slate-400">
                                        {entry.lesson.duration}
                                      </span>
                                    </div>
                                  </div>

                                  {isDone && (
                                    <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                                      <Check className="w-3.5 h-3.5" />
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                      {allLessons[0]?.title} ({allLessons[0]?.duration})
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: TAKE QUIZ */}
              {activeTab === 'quiz' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {quizMeta.label}
                    </h4>

                    {submittedQuiz && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-600 text-xs font-bold shrink-0">
                        Score: {calculateScore()} / {courseQuizQuestions.length}
                      </span>
                    )}
                  </div>

                  {submittedQuiz && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold">Quiz passed! Lesson marked as completed.</span>
                      </div>
                      {hasNextLesson ? (
                        <button
                          type="button"
                          onClick={handleNextLesson}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <span>Next Lesson</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleFinishCourse}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Complete Course</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    {courseQuizQuestions.map((q, qIdx) => {
                      const isCorrect = submittedQuiz && selectedAnswers[qIdx] === q.correctAnswerIndex;

                      return (
                        <div
                          key={q.id || qIdx}
                          className={`p-3.5 rounded-2xl border transition-all ${
                            submittedQuiz
                              ? isCorrect
                                ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                                : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800'
                              : 'bg-white dark:bg-[#161F30] border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-start gap-2 mb-2.5">
                            <span className="w-5 h-5 rounded-full bg-[#002147] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {qIdx + 1}
                            </span>
                            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                              {q.question}
                            </span>
                          </div>

                          <div className="space-y-1.5 pl-7">
                            {q.options.map((opt, optIdx) => {
                              const isSelected = selectedAnswers[qIdx] === optIdx;
                              const isRightAnswer = submittedQuiz && optIdx === q.correctAnswerIndex;
                              const isWrongSelection = submittedQuiz && isSelected && !isRightAnswer;

                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  onClick={() => handleOptionSelect(qIdx, optIdx)}
                                  disabled={submittedQuiz}
                                  className={`w-full p-2.5 rounded-xl border text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                                    isRightAnswer
                                      ? 'bg-emerald-100 dark:bg-emerald-950/80 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold'
                                      : isWrongSelection
                                      ? 'bg-rose-100 dark:bg-rose-950/80 border-rose-500 text-rose-900 dark:text-rose-200 font-bold'
                                      : isSelected
                                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-[#002147] dark:text-[#38BDF8] font-semibold'
                                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                                  }`}
                                >
                                  <span>{opt}</span>
                                  {isRightAnswer && (
                                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {submittedQuiz && q.explanation && (
                            <div className="mt-2.5 ml-7 p-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed border border-slate-200 dark:border-slate-700">
                              {q.explanation}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div className="pt-1 flex items-center justify-end gap-2">
                      {submittedQuiz ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSubmittedQuiz(false);
                            setSelectedAnswers({});
                          }}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Retake</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSubmitQuiz}
                          disabled={Object.keys(selectedAnswers).length < courseQuizQuestions.length}
                          className="px-4 py-2 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-bold transition-all disabled:opacity-40 cursor-pointer shadow-xs flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Submit Quiz</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: ACCOMPANYING MATERIALS */}
              {activeTab === 'materials' && (
                <div className="space-y-3">
                  {accompanyingMaterials.length === 0 && accompanyingLinks.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 space-y-2">
                      <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-medium text-slate-500">
                        No materials added yet.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {accompanyingMaterials.map((mat, idx) => (
                        <div
                          key={mat.id || idx}
                          className="p-3 rounded-2xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shadow-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#002147] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {mat.title}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const matUrl = (mat?.url || (mat as any)?.link || '').trim();
                              const lowerMatUrl = matUrl.toLowerCase();
                              const isVid = mat?.type === 'video' || lowerMatUrl.includes('youtube') || lowerMatUrl.includes('youtu.be');
                              const isPdf = mat?.type === 'pdf' || lowerMatUrl.includes('.pdf') || lowerMatUrl.includes('/raw/upload/');
                              setReadingMaterial({
                                id: mat?.id || `mat_${idx}`,
                                title: mat?.title || 'Course Material',
                                course: course?.title || 'Course',
                                type: isVid ? 'video' : isPdf ? 'pdf' : 'document',
                                fileSize: mat?.size || (mat as any)?.fileSize || 'In-App Material',
                                link: matUrl,
                                uploader: course?.instructor || 'StudiRad Faculty',
                              });
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#002147] text-white hover:bg-[#0A3266] text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                          >
                            <span>Open</span>
                          </button>
                        </div>
                      ))}

                      {accompanyingLinks.map((link, idx) => (
                        <div
                          key={link.id || idx}
                          className="p-3 rounded-2xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shadow-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
                              <LinkIcon className="w-4 h-4" />
                            </div>
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {link.title}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const linkUrl = (link?.url || (link as any)?.link || '').trim();
                              const isVid = linkUrl.includes('youtube') || linkUrl.includes('youtu.be');
                              setReadingMaterial({
                                id: link?.id || `link_${idx}`,
                                title: link?.title || 'Resource Link',
                                course: course?.title || 'Course',
                                type: isVid ? 'video' : 'document',
                                fileSize: 'Clinical Resource',
                                link: linkUrl,
                                uploader: course?.instructor || 'StudiRad Faculty',
                              });
                            }}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                          >
                            <span>Open</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {course.overview || 'Comprehensive clinical radiography course module.'}
                    </p>
                    {course.instructor && (
                      <p className="text-xs text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
                        Instructor: {course.instructor}
                      </p>
                    )}
                  </div>
                  <StarRatingWidget itemType="course" itemId={course.id} interactive />
                </div>
              )}

            </div>

            {/* Footer Navigation Bar */}
            <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={handlePrevLesson}
                disabled={currentLessonIndex === 0}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold disabled:opacity-40 flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <span className="text-xs text-slate-400 font-medium">
                Lesson {currentLessonIndex + 1} of {allLessons.length}
              </span>

              <button
                type="button"
                onClick={handleNextLesson}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  !isCurrentCompleted
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : hasNextLesson
                    ? 'bg-[#002147] dark:bg-[#1B447A] text-white hover:opacity-95'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                }`}
              >
                <span>{hasNextLesson ? 'Next Lesson' : 'Complete Course'}</span>
                {!isCurrentCompleted && hasNextLesson ? (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                ) : hasNextLesson ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
              </button>
            </div>
          </>
        )}

        {/* Course Completed Celebration Overlay */}
        {isCourseFinished && (
          <div className="absolute inset-0 z-40 bg-[#002147]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white space-y-4 animate-scaleIn">
            <div className="w-16 h-16 rounded-3xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div className="space-y-1 max-w-sm">
              <span className="text-xs font-bold text-[#f59e0b] uppercase tracking-wider">
                {course.modality || 'Course'} Finished
              </span>
              <h3 className="text-xl font-bold text-white">
                Course Successfully Completed!
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                You have completed all {allLessons.length} lessons and quizzes for "{course.title}". Your progress is recorded in your profile.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsCourseFinished(false)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all cursor-pointer"
              >
                Review Lessons
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                Finish & Exit
              </button>
            </div>
          </div>
        )}
      </div>

      {readingMaterial && (
        <MaterialReaderModal
          material={readingMaterial}
          onClose={() => setReadingMaterial(null)}
        />
      )}
    </div>
  );
};
