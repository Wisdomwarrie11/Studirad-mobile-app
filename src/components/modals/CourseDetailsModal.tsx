import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Course } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatPriceString, formatAmountInCurrency } from '../../utils/currency';
import { enrollUserInCourse } from '../../services/firebaseDataService';
import { getYouTubeThumbnail } from '../../utils/youtube';
import { resolveCourseImage } from '../../utils/courseMedia';
import { 
  X, 
  Star, 
  Clock, 
  Award, 
  CheckCircle2, 
  Play, 
  BookOpen, 
  Tv,
  Heart
} from 'lucide-react';

import { PrivateTutorialBookingModal } from './PrivateTutorialBookingModal';
import { StarRatingWidget } from '../common/StarRatingWidget';

interface CourseDetailsModalProps {
  course: Course | null;
  onClose: () => void;
  onOpenPlayer: (course: Course) => void;
}

export const CourseDetailsModal: React.FC<CourseDetailsModalProps> = ({
  course,
  onClose,
  onOpenPlayer,
}) => {
  const { currentUser, requireAuth, isFavorited, toggleFavoriteItem } = useAuth();
  const { currency } = useCurrency();
  const [showBookingModal, setShowBookingModal] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (course && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [course?.id]);

  if (!course) return null;

  const liked = isFavorited('course', course.id);

  const toggleLike = () => {
    toggleFavoriteItem({
      id: course.id,
      itemType: 'course',
      title: course.title,
      subtitle: course.instructor || 'StudiRad Faculty',
      category: course.category || course.level || 'Course',
      image: resolveCourseImage(course, ''),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs transition-opacity animate-fadeIn text-slate-900 dark:text-slate-100 select-none">
      <div className="absolute inset-0" onClick={onClose}></div>

      <div 
        className="relative w-full max-w-lg bg-white dark:bg-[#121824] rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col shadow-2xl z-10 overflow-hidden text-left animate-slideUp border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-[#121824]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]"></span>
            <span className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Recorded Video Course
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLike}
              className={`p-2 rounded-full border transition-all cursor-pointer ${
                liked
                  ? 'border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 text-rose-500'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-400 hover:text-slate-700 dark:hover:text-white'
              }`}
              title={liked ? 'Remove from Favorites' : 'Add to Favorites'}
            >
              <Heart className={`w-4 h-4 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div ref={scrollBodyRef} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 no-scrollbar">
          {/* Hero Thumbnail */}
          <div className="relative w-full h-48 sm:h-52 rounded-2xl overflow-hidden bg-slate-900 shadow-sm group">
            <img
              src={resolveCourseImage(course, '/artifacts.jpeg')}
              alt={course.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/artifacts.jpeg';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex flex-col justify-end p-4 sm:p-5">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-lg bg-[#f59e0b] text-white text-xs font-bold">
                  {course.isFree ? 'Free Access' : formatPriceString(course.price, currency)}
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-black/60 text-white text-xs font-semibold uppercase">
                  {course.modality || 'Clinical'}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white leading-tight">
                {course.title}
              </h2>
            </div>
          </div>

          {/* Instructor & Institution */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Lead Clinical Instructor
              </span>
              <h3 className="text-sm sm:text-base font-bold text-[#002147] dark:text-white mt-0.5">
                {course.instructor}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {course.instructorRole}
              </p>
            </div>
            <div className="text-right shrink-0">
              <StarRatingWidget itemType="course" itemId={course.id} compact />
            </div>
          </div>

          {/* Interactive Rating */}
          <StarRatingWidget itemType="course" itemId={course.id} interactive />

          {/* Key Facts Strip */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="p-3 rounded-2xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 shadow-xs">
              <Clock className="w-4 h-4 text-slate-400 mx-auto mb-1" />
              <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs sm:text-sm">{course.duration}</span>
              <span className="text-xs text-slate-400">Self-Paced</span>
            </div>
            <div className="p-3 rounded-2xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 shadow-xs">
              <BookOpen className="w-4 h-4 text-slate-400 mx-auto mb-1" />
              <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs sm:text-sm">{course.modules.length} {course.modules.length === 1 ? 'Module' : 'Modules'}</span>
              <span className="text-xs text-slate-400">Videos & Lessons</span>
            </div>
            <div className="p-3 rounded-2xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 shadow-xs">
              <Award className="w-4 h-4 text-[#f59e0b] mx-auto mb-1" />
              <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs sm:text-sm">
                {(() => {
                  const totalQs =
                    (course.quiz?.length || 0) +
                    (course.modules || []).reduce(
                      (sum, m) =>
                        sum +
                        (m.quiz?.length || 0) +
                        (m.lessons || []).reduce((ls, l) => ls + (l.quiz?.length || 0), 0),
                      0
                    );
                  return totalQs > 0 ? `${totalQs} Quiz Qs` : 'Interactive';
                })()}
              </span>
              <span className="text-xs text-slate-400">Module Quizzes</span>
            </div>
          </div>

          {/* Overview */}
          <div className="space-y-1.5">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Course Overview</h4>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {course.overview}
            </p>
          </div>

          {/* Learning Outcomes */}
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">What You Will Learn</h4>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {course.learningOutcomes.map((outcome, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
                  <span>{outcome}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Available to Tutor Rundown */}
          {course.tutorAvailability?.enabled && (
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h4 className="text-xs sm:text-sm font-bold text-[#002147] dark:text-[#f59e0b]">
                    Available to Tutor
                  </h4>
                </div>
                <span className="text-xs font-extrabold text-[#002147] dark:text-white px-2.5 py-1 rounded-lg bg-white dark:bg-[#121824] border border-amber-200 dark:border-amber-800/60 shadow-2xs">
                  {formatAmountInCurrency(course.tutorAvailability.ratePer30Min, course.tutorAvailability.currency || '£', currency)} / 30 min
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {course.instructor} is available for bespoke 1-on-1 private tutorials to guide you through this course, review case studies, and clarify radiologic concepts.
              </p>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="p-2 rounded-xl bg-white/80 dark:bg-[#121824]/80 border border-amber-100 dark:border-amber-900/40">
                  <span className="font-bold text-slate-700 dark:text-slate-300 block mb-0.5">Available Days:</span>
                  <span className="truncate block">{course.tutorAvailability.days?.join(', ') || 'Flexible'}</span>
                </div>
                <div className="p-2 rounded-xl bg-white/80 dark:bg-[#121824]/80 border border-amber-100 dark:border-amber-900/40">
                  <span className="font-bold text-slate-700 dark:text-slate-300 block mb-0.5">Duration:</span>
                  <span>30 min – 1 hr</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!requireAuth({
                    title: 'Sign In to Request Tutorial',
                    message: 'Please sign in or create an account to book a private 1-on-1 session with this course instructor.',
                    actionText: 'Book Tutorial'
                  })) {
                    return;
                  }
                  setShowBookingModal(true);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-[#002147] hover:bg-[#001733] dark:bg-[#f59e0b] dark:hover:bg-[#ff8f4a] text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <span>Request Private Tutorial</span>
              </button>
            </div>
          )}

          {/* Curriculum Preview */}
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Recorded Modules Breakdown</h4>
            <div className="space-y-2">
              {course.modules.map((mod) => {
                const quizCount = Array.isArray(mod.quiz) ? mod.quiz.length : 0;
                const lessons = Array.isArray(mod.lessons) ? mod.lessons : [];
                return (
                  <div key={mod.id} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161F30]">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-[#002147] dark:text-white">
                      <span className="truncate">{mod.title}</span>
                      <span className="text-xs text-slate-400 font-normal shrink-0">
                        {lessons.length > 0
                          ? `${lessons.length} ${lessons.length === 1 ? 'lesson' : 'lessons'}`
                          : mod.videoUrl
                          ? mod.duration || '1 video'
                          : '0 lessons'}
                        {quizCount > 0 ? ` · ${quizCount} quiz Qs` : ''}
                      </span>
                    </div>
                    {lessons.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300 pl-2 border-l border-slate-200 dark:border-slate-700">
                        {lessons.map((les) => (
                          <li key={les.id} className="flex items-center justify-between py-1">
                            <span className="truncate pr-2">• {les.title}</span>
                            <span className="text-slate-400 shrink-0 font-mono text-xs">
                              {les.duration}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Sticky Action Bar */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] flex items-center justify-between shrink-0">
          <div>
            <span className="text-xs text-slate-400 font-medium block">Tuition</span>
            <span className="text-base font-bold text-[#002147] dark:text-white">
              {course.isFree ? 'Free Access' : formatPriceString(course.price, currency)}
            </span>
          </div>

          <button
            onClick={() => {
              if (!requireAuth({
                title: 'Sign In to Watch Course',
                message: 'Create a free account or sign in to watch full curriculum video lectures and take quizzes.',
                actionText: 'Watch Course',
              })) {
                return;
              }
              if (currentUser?.id) {
                enrollUserInCourse(currentUser.id, course).catch(() => {});
              }
              onClose();
              onOpenPlayer(course);
            }}
            className="py-3 px-5 rounded-xl bg-[#002147] hover:bg-[#001733] text-white font-bold text-sm flex items-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Watch Recorded Lessons</span>
          </button>
        </div>
      </div>

      {/* Private Tutorial Booking Modal */}
      <PrivateTutorialBookingModal
        course={course}
        isOpen={showBookingModal}
        onClose={() => setShowBookingModal(false)}
      />
    </div>
  );
};
