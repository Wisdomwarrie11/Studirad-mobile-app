import { Course, LiveClass } from '../types';
import { getYouTubeThumbnail } from './youtube';

export const COURSE_FILTER_CATEGORIES = [
  'All',
  'Conventional Radiography',
  'CT',
  'MRI',
  'Ultrasound',
  'Mammography',
  'Patient Care',
  'Radiotherapy',
  'General',
] as const;

export type CourseDisplayCategory =
  | 'Conventional Radiography'
  | 'CT'
  | 'MRI'
  | 'Ultrasound'
  | 'Mammography'
  | 'Patient Care'
  | 'Radiotherapy'
  | 'General';

export const COURSE_CATEGORIES_LIST: CourseDisplayCategory[] = [
  'Conventional Radiography',
  'CT',
  'MRI',
  'Ultrasound',
  'Mammography',
  'Patient Care',
  'Radiotherapy',
  'General',
];

/**
 * Checks whether an image string is empty or an auto-baked default placeholder asset
 * rather than a genuinely uploaded/custom image URL.
 */
export function isPlaceholderOrDefaultImage(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed === '/artifacts.jpeg') return true;
  if (trimmed.includes('onboarding_radiography_') || trimmed.includes('onboarding_classes_') || trimmed.includes('onboarding_careers_')) {
    return true;
  }
  return false;
}

/**
 * Strips baked Vite placeholder asset URLs so forms only hold real user-uploaded/pasted image URLs.
 */
export function normalizeCustomImageInput(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (isPlaceholderOrDefaultImage(trimmed)) return '';
  return trimmed;
}

/**
 * Resolves the best display image for a Course.
 * Prioritizes an explicitly uploaded/custom image FIRST, then a YouTube video thumbnail,
 * then any remaining fallback image.
 */
export function resolveCourseImage(
  course?: Partial<Pick<Course, 'image' | 'videoUrl' | 'modules'>> | null,
  fallbackImg: string = '/artifacts.jpeg'
): string {
  if (!course) return fallbackImg;
  const customImage = normalizeCustomImageInput(course.image);
  if (customImage) return customImage;

  const firstModuleVideoUrl = course.modules?.reduce<string | undefined>((found, mod) => {
    if (found) return found;
    if (mod?.videoUrl && mod.videoUrl.trim()) return mod.videoUrl.trim();
    const lesUrl = mod?.lessons?.find((l) => l?.videoUrl && l.videoUrl.trim())?.videoUrl;
    return lesUrl ? lesUrl.trim() : undefined;
  }, undefined);

  const ytThumb = course.videoUrl
    ? getYouTubeThumbnail(course.videoUrl)
    : firstModuleVideoUrl
    ? getYouTubeThumbnail(firstModuleVideoUrl)
    : null;
  if (ytThumb) return ytThumb;

  if (course.image && course.image.trim()) return course.image.trim();
  return fallbackImg;
}

/**
 * Resolves the best display image for a LiveClass.
 * Prioritizes uploaded/custom image/thumbnail FIRST, then fallback.
 */
export function resolveClassImage(
  cls?: Pick<LiveClass, 'image' | 'thumbnail'> | null,
  fallbackImg: string = '/artifacts.jpeg'
): string {
  if (!cls) return fallbackImg;
  const customImage = normalizeCustomImageInput(cls.image) || normalizeCustomImageInput(cls.thumbnail);
  if (customImage) return customImage;

  if (cls.image && cls.image.trim()) return cls.image.trim();
  if (cls.thumbnail && cls.thumbnail.trim()) return cls.thumbnail.trim();
  return fallbackImg;
}

/**
 * Maps any Course record (legacy modality slugs or explicit category strings)
 * cleanly into one of the 8 official Courses page categories.
 */
export function getCourseDisplayCategory(
  course?: Partial<Pick<Course, 'category' | 'modality' | 'title'>> | null
): CourseDisplayCategory {
  const rawCat = String(course?.category || '').toLowerCase().trim();
  const rawMod = String(course?.modality || '').toLowerCase().trim();
  const combined = `${rawCat} ${rawMod}`.trim();

  if (combined.includes('mammogra')) return 'Mammography';
  if (combined.includes('radiother') || combined.includes('therapy') || combined.includes('oncology')) {
    return 'Radiotherapy';
  }
  if (combined.includes('patient care') || combined.includes('hospital_practice') || combined.includes('patient') || combined.includes('nursing') || combined.includes('care')) {
    return 'Patient Care';
  }
  if (combined.includes('conventional') || combined.includes('x-ray') || combined.includes('xray') || combined.includes('plain film')) {
    return 'Conventional Radiography';
  }
  if (rawCat === 'ct' || rawMod === 'ct' || combined.includes('computed tomography')) {
    return 'CT';
  }
  if (rawCat === 'mri' || rawMod === 'mri' || combined.includes('magnetic resonance')) {
    return 'MRI';
  }
  if (combined.includes('ultrasound') || combined.includes('sonograph') || rawCat === 'uss') {
    return 'Ultrasound';
  }
  if (combined.includes('general')) {
    return 'General';
  }

  // Fallback mapping for legacy modality codes
  if (rawMod === 'xray') return 'Conventional Radiography';
  if (rawMod === 'hospital_practice') return 'Patient Care';
  return 'General';
}
