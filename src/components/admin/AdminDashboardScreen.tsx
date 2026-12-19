import React, { useState, useEffect, useLayoutEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useCurrency } from '../../context/CurrencyContext';
import { scrollToTopInstant } from '../../utils/scrollTop';
import { 
  Course, 
  LiveClass, 
  Opportunity, 
  ClinicalResource, 
  ClinicalModality,
  CourseMaterialLink,
  CourseQuizQuestion,
  CourseModule,
  Lesson,
  TutorApplication,
  TutorialRequest,
  PrivateClass,
  PrivateClassCategory,
  PrivateClassBookingRequest
} from '../../types';
import { getYouTubeEmbedUrl, extractYouTubeId, getYouTubeThumbnail, getVideoEmbedUrl, isPlayableVideoUrl } from '../../utils/youtube';
import {
  COURSE_CATEGORIES_LIST,
  getCourseDisplayCategory,
  normalizeCustomImageInput,
  resolveClassImage,
  resolveCourseImage,
} from '../../utils/courseMedia';
import { formatMoney, formatPriceString, formatAmountInCurrency } from '../../utils/currency';
import { formatTime12h, formatDateTime12h } from '../../utils/timeFormat';
import { 
  subscribeCourses, 
  subscribeClasses, 
  subscribeOpportunities, 
  subscribeMaterials,
  pushCourseToFirestore,
  deleteCourseFromFirestore,
  pushClassToFirestore,
  deleteClassFromFirestore,
  pushOpportunityToFirestore,
  deleteOpportunityFromFirestore,
  pushMaterialToFirestore,
  pushVideoToFirestore,
  deleteMaterialFromFirestore,
  approveMaterialOrVideoByAdmin,
  subscribeAdminNotifications,
  markNotificationAsRead,
  subscribeTutorApplications,
  reviewTutorApplication,
  subscribeTutorialRequests,
  updateTutorialRequestStatus,
  notifyInstructorOfTutorialRequest,
  approveCourseByAdmin,
  subscribeAllRequests,
  updateResearchRequestStatus,
  subscribePrivateClasses,
  pushPrivateClassToFirestore,
  approvePrivateClassByAdmin,
  deletePrivateClassFromFirestore,
  subscribePrivateClassBookings,
  notifyInstructorOfPrivateBooking,
  updatePrivateClassBookingStatus
} from '../../services/firebaseDataService';
import { uploadFileToCloudinary } from '../../services/cloudinaryService';
import { Wordmark } from '../brand/Wordmark';
import { PrivateClassCreatorTerms } from '../common/PrivateClassCreatorTerms';
import { useContentRatingsMap } from '../../hooks/useContentRatings';
import { 
  BookOpen, 
  Video, 
  Briefcase, 
  FileText, 
  Plus, 
  Trash2, 
  Edit3, 
  ExternalLink, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  LogOut, 
  Search, 
  RefreshCw,
  Clock,
  Sparkles,
  ShieldCheck,
  X,
  Calendar,
  Building2,
  MapPin,
  Tag,
  Upload,
  Loader2,
  Paperclip,
  Check,
  HelpCircle,
  Link as LinkIcon,
  Play,
  Tv,
  ListPlus,
  Layers,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Info,
  ImageIcon,
  Bell,
  GraduationCap,
  UserCheck,
  ClipboardList,
  MessageCircle,
  Star,
  Phone
} from 'lucide-react';
import classesImg from '../../assets/images/onboarding_classes_1792606674536.jpg';
import radiographyImg from '../../assets/images/onboarding_radiography_1792606674447.jpg';
import careersImg from '../../assets/images/onboarding_careers_1792606674049.jpg';

type AdminTab = 'courses' | 'classes' | 'opportunities' | 'materials' | 'tutors' | 'tutorials' | 'research' | 'private_classes';

const PRIVATE_CLASS_CATEGORIES: PrivateClassCategory[] = [
  'X-Ray & Plain Film',
  'CT Imaging',
  'MRI Physics & Protocols',
  'Ultrasound & Sonography',
  'Radiographic Anatomy',
  'Radiation Physics',
  'Exam & Board Prep',
];

const PC_DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const COURSE_CATEGORIES = [
  'Anatomy',
  'Physiology',
  'Rad Tech',
  'Rad Equipment',
  'Pathology',
  'MRI',
  'CT',
  'Ultrasound',
  'Projects',
  'Professional Exams PQ',
  'Others'
];

const ROLES_OPTIONS = ['Radiographer', 'Sonographer', 'Lecturer', 'Others'];
const REQUIREMENTS_OPTIONS = [
  'Application letter', 
  'CV', 
  'Birth certificate', 
  'All Basic, Secondary and University credentials', 
  'State of Origin', 
  'Others'
];

export const AdminDashboardScreen: React.FC = () => {
  const { setScreen, signOut, adminSignOut, currentUser } = useAuth();
  const { theme } = useTheme();
  const { currency: appCurrency, toggleCurrency } = useCurrency();

  const [activeTab, setActiveTab] = useState<AdminTab>('courses');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Real-time collections
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [materials, setMaterials] = useState<ClinicalResource[]>([]);
  const [tutorApplications, setTutorApplications] = useState<TutorApplication[]>([]);
  const [tutorialRequests, setTutorialRequests] = useState<TutorialRequest[]>([]);
  const [researchRequests, setResearchRequests] = useState<any[]>([]);
  const [privateClasses, setPrivateClasses] = useState<PrivateClass[]>([]);
  const [privateClassBookings, setPrivateClassBookings] = useState<PrivateClassBookingRequest[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<any[]>([]);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);

  // Private Classes Admin View & Modals
  const [privateClassSubTab, setPrivateClassSubTab] = useState<'bookings' | 'catalog'>('bookings');

  useLayoutEffect(() => {
    scrollToTopInstant();
  }, [activeTab, privateClassSubTab]);
  const [isPrivateClassModalOpen, setIsPrivateClassModalOpen] = useState(false);
  const [pcSlotDraft, setPcSlotDraft] = useState('');
  const [isSavingPcAdmin, setIsSavingPcAdmin] = useState(false);
  const [pcTermsAccepted, setPcTermsAccepted] = useState(false);
  const [playingPromiseVideo, setPlayingPromiseVideo] = useState<{
    title: string;
    instructorName: string;
    url: string;
  } | null>(null);
  const ratingsMap = useContentRatingsMap();
  const [selectedPcBookingForStatus, setSelectedPcBookingForStatus] = useState<PrivateClassBookingRequest | null>(null);
  const [pcBookingStatusInput, setPcBookingStatusInput] = useState<PrivateClassBookingRequest['status']>('Scheduled');
  const [pcBookingMeetingInput, setPcBookingMeetingInput] = useState('');
  const [pcBookingFeedbackInput, setPcBookingFeedbackInput] = useState('');
  const [privateClassForm, setPrivateClassForm] = useState<{
    id: string;
    title: string;
    category: PrivateClassCategory;
    level: string;
    image: string;
    daysAvailable: string[];
    timeSlots: string[];
    durationMinutes: number;
    overview: string;
    introVideoUrl: string;
    instructorName: string;
    instructorRole: string;
    academicExperience: string;
    instructorBio: string;
    rating: number;
    instructorPhone: string;
    chargePerHourNGN: number;
    chargePerHourUSD: number;
    monthlyChargeNGN: number;
    monthlyChargeUSD: number;
    status: 'published' | 'pending_approval';
  }>({
    id: '',
    title: '',
    category: 'CT Imaging',
    level: 'Undergraduate / BSc',
    image: '',
    daysAvailable: ['Monday', 'Wednesday', 'Friday'],
    timeSlots: ['5:00 PM - 7:00 PM WAT', '7:30 PM - 9:00 PM WAT'],
    durationMinutes: 60,
    overview: '',
    introVideoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    instructorName: currentUser?.fullName || 'Dr. Chidi Okafor',
    instructorRole: 'Senior Clinical Educator',
    academicExperience: '8 Years Clinical & University Lecturing',
    instructorBio: '',
    rating: 0,
    instructorPhone: '2349029729621',
    chargePerHourNGN: 8000,
    chargePerHourUSD: 5,
    monthlyChargeNGN: 45000,
    monthlyChargeUSD: 28,
    status: 'published',
  });
  const [isUploadingPcImg, setIsUploadingPcImg] = useState(false);

  // Meeting Link & Feedback Modals state
  const [selectedTutorialForMeeting, setSelectedTutorialForMeeting] = useState<TutorialRequest | null>(null);
  const [meetingLinkInput, setMeetingLinkInput] = useState('https://meet.studirad.org/room/tutorial-');
  const [selectedAppForFeedback, setSelectedAppForFeedback] = useState<TutorApplication | null>(null);
  const [tutorFeedbackNotes, setTutorFeedbackNotes] = useState('');

  // Subscriptions to live projects
  useEffect(() => {
    setIsSyncing(true);
    const unsubCourses = subscribeCourses((list) => {
      setCourses(list);
      setIsSyncing(false);
    });
    const unsubClasses = subscribeClasses((list) => {
      setClasses(list);
    });
    const unsubOpps = subscribeOpportunities((list) => {
      setOpportunities(list);
    });
    const unsubMats = subscribeMaterials((list) => {
      setMaterials(list);
    });
    const unsubApps = subscribeTutorApplications((list) => {
      setTutorApplications(list);
    });
    const unsubRequests = subscribeTutorialRequests((list) => {
      setTutorialRequests(list);
    });
    const unsubResearch = subscribeAllRequests((list) => {
      setResearchRequests(list.filter((r) => !r.category || r.category === 'research'));
    });
    const unsubPrivateClasses = subscribePrivateClasses((list) => {
      setPrivateClasses(list);
    });
    const unsubPrivateBookings = subscribePrivateClassBookings((list) => {
      setPrivateClassBookings(list);
    });
    const unsubNotifs = subscribeAdminNotifications((list) => {
      setAdminNotifications(list);
    });

    return () => {
      unsubCourses();
      unsubClasses();
      unsubOpps();
      unsubMats();
      unsubApps();
      unsubRequests();
      unsubResearch();
      unsubPrivateClasses();
      unsubPrivateBookings();
      unsubNotifs();
    };
  }, []);

  const triggerSuccess = (msg: string) => {
    setSuccessBanner(msg);
    setTimeout(() => {
      setSuccessBanner(null);
    }, 4500);
  };

  const buildInstructorWhatsappHref = (phone: string | undefined, message: string) => {
    let digits = (phone || '').replace(/[^\d]/g, '');
    if (digits.startsWith('0') && digits.length === 11) {
      digits = `234${digits.slice(1)}`;
    }
    return digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
  };

  // Modals state
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [isOppModalOpen, setIsOppModalOpen] = useState(false);
  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);

  // Deletion confirm state
  const [itemToDelete, setItemToDelete] = useState<{ type: AdminTab; id: string | number; title: string; sourceColl?: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // ----------------------------------------------------
  // Form states: Course (Comprehensive Builder)
  // ----------------------------------------------------
  type CourseModalTab = 'basics' | 'curriculum' | 'materials' | 'quiz' | 'availability';
  const [courseModalTab, setCourseModalTab] = useState<CourseModalTab>('basics');

  const [courseForm, setCourseForm] = useState<{
    id: string;
    title: string;
    instructor: string;
    instructorRole: string;
    institution: string;
    modality: ClinicalModality;
    category: string;
    duration: string;
    cpdCredits: string;
    price: string;
    isFree: boolean;
    videoUrl: string;
    overview: string;
    image: string;
    createdAt?: any;
    modules: CourseModule[];
    materials: CourseMaterialLink[];
    links: CourseMaterialLink[];
    quiz: CourseQuizQuestion[];
    availableToTutor: boolean;
    tutoringDays: string[];
    tutoringTimeSlots: string[];
    ratePer30Min: number;
    currency: string;
    status: 'published' | 'pending_approval' | 'draft';
  }>({
    id: '',
    title: '',
    instructor: currentUser?.fullName || 'Dr. Marcus Thorne',
    instructorRole: 'Lead Clinical Specialist',
    institution: 'StudiRad Clinical Academy',
    modality: 'xray' as ClinicalModality,
    category: 'Conventional Radiography',
    duration: '3 Weeks · 2 hrs/week',
    cpdCredits: '',
    price: 'Free with Membership',
    isFree: true,
    videoUrl: '',
    overview: '',
    image: '',
    createdAt: undefined,
    modules: [],
    materials: [],
    links: [],
    quiz: [],
    availableToTutor: true,
    tutoringDays: ['Monday', 'Wednesday', 'Friday'],
    tutoringTimeSlots: ['10:00 AM - 12:00 PM BST', '2:00 PM - 4:00 PM BST', '6:00 PM - 8:00 PM BST'],
    ratePer30Min: 25,
    currency: '£',
    status: 'published',
  });

  const [isUploadingCourseImg, setIsUploadingCourseImg] = useState(false);
  const [courseImgUploadError, setCourseImgUploadError] = useState<string | null>(null);
  const [isUploadingClassImg, setIsUploadingClassImg] = useState(false);
  const [classImgUploadError, setClassImgUploadError] = useState<string | null>(null);
  const [pcImgUploadError, setPcImgUploadError] = useState<string | null>(null);
  const [isUploadingMaterialFile, setIsUploadingMaterialFile] = useState(false);

  // Builder draft states
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionVideoUrl, setNewSectionVideoUrl] = useState('');
  const [newSectionDuration, setNewSectionDuration] = useState('');
  const [showBulkModuleLinks, setShowBulkModuleLinks] = useState(false);
  const [bulkModuleLinksText, setBulkModuleLinksText] = useState('');
  const [previewModuleId, setPreviewModuleId] = useState<string | null>(null);
  const [activeSectionIdForLesson, setActiveSectionIdForLesson] = useState<string | null>(null);
  const [activeSectionIdForQuiz, setActiveSectionIdForQuiz] = useState<string | null>(null);
  const [quizTargetModuleId, setQuizTargetModuleId] = useState<string>('course');
  const [newLessonDraft, setNewLessonDraft] = useState({
    title: '',
    duration: '20 min',
    videoUrl: '',
    summary: '',
  });

  const [newMaterialDraft, setNewMaterialDraft] = useState<{
    title: string;
    url: string;
    type: 'pdf' | 'doc' | 'link' | 'video';
  }>({
    title: '',
    url: '',
    type: 'pdf',
  });

  const [newLinkDraft, setNewLinkDraft] = useState({
    title: '',
    url: '',
  });

  const [newQuizDraft, setNewQuizDraft] = useState<{
    question: string;
    options: [string, string, string, string];
    correctAnswerIndex: number;
    explanation: string;
  }>({
    question: '',
    options: ['', '', '', ''],
    correctAnswerIndex: 0,
    explanation: '',
  });

  const resetCourseBuilderDrafts = (defaultQuizTarget: string = 'course') => {
    setNewSectionTitle('');
    setNewSectionVideoUrl('');
    setNewSectionDuration('');
    setShowBulkModuleLinks(false);
    setBulkModuleLinksText('');
    setPreviewModuleId(null);
    setActiveSectionIdForLesson(null);
    setActiveSectionIdForQuiz(null);
    setQuizTargetModuleId(defaultQuizTarget);
    setNewLessonDraft({ title: '', duration: '20 min', videoUrl: '', summary: '' });
    setNewQuizDraft({ question: '', options: ['', '', '', ''], correctAnswerIndex: 0, explanation: '' });
  };

  const totalCourseQuizCount = useMemo(() => {
    const modTotal = (courseForm.modules || []).reduce(
      (sum, m) => sum + (Array.isArray(m.quiz) ? m.quiz.length : 0),
      0
    );
    return (Array.isArray(courseForm.quiz) ? courseForm.quiz.length : 0) + modTotal;
  }, [courseForm.modules, courseForm.quiz]);

  // ----------------------------------------------------
  // Form states: Class
  // ----------------------------------------------------
  const [classForm, setClassForm] = useState({
    id: '',
    title: '',
    instructor: currentUser?.fullName || 'Dr. David Chen',
    instructorRole: 'Consultant Clinical Educator',
    modality: 'xray' as ClinicalModality,
    cohortStatus: 'upcoming' as 'upcoming' | 'coming-soon' | 'completed',
    date: 'Thursday, Nov 12',
    time: '6:00 PM BST',
    duration: '50 minutes',
    meetingLink: 'https://meet.studirad.org/room/masterclass',
    cpdCredits: '',
    description: '',
    image: '',
    createdAt: undefined as any,
  });

  // ----------------------------------------------------
  // Form states: Opportunity (Matched with AdminPostOpportunity web app)
  // ----------------------------------------------------
  const [oppForm, setOppForm] = useState({
    id: '' as string | number,
    selectedRole: ROLES_OPTIONS[0],
    customRole: '',
    organisation: 'Guy’s & St Thomas’ NHS Foundation Trust',
    location: 'London, UK',
    type: 'job' as 'job' | 'internship' | 'scholarship' | string,
    rate: '£38.50 - £45.00 / hour',
    specialty: 'Diagnostic CT / Plain Film',
    modality: 'xray' as ClinicalModality,
    deadline: '2026-11-30',
    experienceLevel: 'Band 6 / 2+ Years Clinical',
    urgent: true,
    description: '',
    link: 'https://hospital.com/careers',
    contactInfo: 'hr@hospital.com',
    requirements: ['Application letter', 'CV'] as string[],
    selectedReq: REQUIREMENTS_OPTIONS[0],
    customReq: '',
  });

  // ----------------------------------------------------
  // Form states: Material (Matched with AdminMaterialsPage web app)
  // ----------------------------------------------------
  const [materialForm, setMaterialForm] = useState({
    id: '',
    submissionType: 'file' as 'file' | 'link' | 'video',
    course: 'Anatomy',
    title: '',
    uploader: currentUser?.fullName || 'Wisdom Warrie',
    link: '',
    description: '',
    selectedFile: null as File | null,
    isUploading: false,
  });
  const [materialUploadError, setMaterialUploadError] = useState<string | null>(null);

  const getYoutubeThumbnail = (url: string) => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) 
      ? `https://img.youtube.com/vi/${match[2]}/hqdefault.jpg` 
      : null;
  };

  // ----------------------------------------------------
  // Handlers: Save Course
  // ----------------------------------------------------
  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseForm.title.trim() || !courseForm.instructor.trim()) return;

    const courseId = courseForm.id || `course_${Date.now()}`;

    // Ensure modules preserve videoUrl, duration, dedicated quiz, and lessons cleanly
    const finalModules: CourseModule[] = courseForm.modules && courseForm.modules.length > 0
      ? courseForm.modules.map((mod) => ({
          ...mod,
          title: (mod.title || 'Module').trim(),
          videoUrl: (mod.videoUrl || '').trim(),
          duration: (mod.duration || '').trim(),
          quiz: Array.isArray(mod.quiz) ? mod.quiz : [],
          lessons: Array.isArray(mod.lessons) ? mod.lessons : [],
        }))
      : [
          {
            id: `mod_${courseId}_1`,
            title: 'Module 1: Clinical Masterclass & Core Foundations',
            videoUrl: courseForm.videoUrl.trim(),
            duration: courseForm.duration || '25 min',
            quiz: Array.isArray(courseForm.quiz) ? courseForm.quiz : [],
            lessons: [
              {
                id: `les_${courseId}_1`,
                title: courseForm.title,
                duration: courseForm.duration || '25 min',
                completed: false,
                type: 'video',
                videoUrl: courseForm.videoUrl.trim(),
                summary: courseForm.overview,
              }
            ]
          }
        ];

    const newCourse: Partial<Course> = {
      id: courseId,
      title: courseForm.title.trim(),
      instructor: courseForm.instructor.trim(),
      instructorRole: courseForm.instructorRole.trim(),
      institution: courseForm.institution.trim() || 'StudiRad Clinical Academy',
      modality: courseForm.modality,
      category: courseForm.category || getCourseDisplayCategory({ modality: courseForm.modality }),
      duration: courseForm.duration,
      cpdCredits: courseForm.cpdCredits,
      price: courseForm.isFree ? 'Free with Membership' : (courseForm.price || '£49.99'),
      isFree: courseForm.isFree,
      videoUrl: courseForm.videoUrl.trim(),
      overview: courseForm.overview.trim() || 'Comprehensive clinical masterclass with high-yield case studies.',
      image: normalizeCustomImageInput(courseForm.image),
      modules: finalModules,
      materials: courseForm.materials || [],
      links: courseForm.links || [],
      quiz: courseForm.quiz || [],
      tutorAvailability: {
        enabled: courseForm.availableToTutor,
        days: courseForm.tutoringDays,
        timeSlots: courseForm.tutoringTimeSlots,
        minDurationMinutes: 30,
        maxDurationMinutes: 60,
        ratePer30Min: courseForm.ratePer30Min,
        currency: courseForm.currency,
      },
      status: courseForm.status || 'published',
      createdAt: courseForm.id ? courseForm.createdAt : new Date().toISOString(),
    };

    const res = await pushCourseToFirestore(newCourse);
    if (res.success) {
      setIsCourseModalOpen(false);
      triggerSuccess(`Course "${newCourse.title}" successfully synced to live web app & mobile with in-app video!`);
    }
  };

  // ----------------------------------------------------
  // Handlers: Save Class
  // ----------------------------------------------------
  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classForm.title.trim() || !classForm.instructor.trim()) return;

    const classId = classForm.id || `live_${Date.now()}`;
    const mappedCategory = classForm.modality === 'ct' ? 'CT' : classForm.modality === 'mri' ? 'MRI' : classForm.modality === 'ultrasound' ? 'Ultrasound' : 'X-ray';
    const cleanClassImage = normalizeCustomImageInput(classForm.image);

    const newClass: Partial<LiveClass> = {
      id: classId,
      title: classForm.title.trim(),
      instructor: classForm.instructor.trim(),
      instructorRole: classForm.instructorRole.trim(),
      category: mappedCategory,
      modality: classForm.modality,
      date: classForm.date,
      time: classForm.time,
      duration: classForm.duration,
      meetingLink: classForm.meetingLink || 'https://meet.studirad.org/room/masterclass',
      registerLink: classForm.meetingLink || 'https://meet.studirad.org/room/masterclass',
      cpdCredits: classForm.cpdCredits,
      description: classForm.description.trim() || 'Live interactive cohort session with real clinical case clearing.',
      isLiveNow: false,
      isRegistered: false,
      status:
        classForm.cohortStatus === 'completed'
          ? 'completed'
          : classForm.cohortStatus === 'coming-soon'
          ? 'coming-soon'
          : 'published',
      cohortStatus: classForm.cohortStatus || 'upcoming',
      price: 'Free',
      image: cleanClassImage,
      thumbnail: cleanClassImage,
      createdAt: classForm.id ? classForm.createdAt : new Date().toISOString(),
    };

    const res = await pushClassToFirestore(newClass);
    if (res.success) {
      setIsClassModalOpen(false);
      triggerSuccess(`Live cohort class "${newClass.title}" scheduled and live!`);
    }
  };

  // ----------------------------------------------------
  // Handlers: Save Opportunity (Synchronizes with web app AdminPostOpportunity)
  // ----------------------------------------------------
  const handleSaveOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    const roleTitle = oppForm.selectedRole === 'Others' ? oppForm.customRole.trim() : oppForm.selectedRole;
    if (!roleTitle || !oppForm.organisation.trim()) return;

    const oppId = oppForm.id || `opp_${Date.now()}`;
    const newOpp: Partial<Opportunity> = {
      id: oppId,
      title: roleTitle,
      organisation: oppForm.organisation.trim(),
      location: oppForm.location.trim(),
      type: oppForm.type,
      rate: oppForm.rate.trim(),
      specialty: oppForm.specialty.trim() || roleTitle,
      modality: oppForm.modality,
      deadline: oppForm.deadline,
      experienceLevel: oppForm.experienceLevel,
      urgent: oppForm.urgent,
      description: oppForm.description.trim() || 'Exciting radiography opportunity within an NHS teaching hospital.',
      howToApply: oppForm.link || oppForm.contactInfo || 'Apply directly through the StudiRad portal.',
      link: oppForm.link,
      contactInfo: oppForm.contactInfo,
      requirements: oppForm.requirements,
      opportunityType: oppForm.type as any,
    };

    const res = await pushOpportunityToFirestore(newOpp);
    if (res.success) {
      setIsOppModalOpen(false);
      triggerSuccess(`Opportunity "${roleTitle}" synchronized to web app & mobile!`);
    }
  };

  const addRequirement = () => {
    let reqToAdd = oppForm.selectedReq;
    if (oppForm.selectedReq === 'Others') {
      if (!oppForm.customReq.trim()) return;
      reqToAdd = oppForm.customReq.trim();
    }
    if (!oppForm.requirements.includes(reqToAdd)) {
      setOppForm((prev) => ({
        ...prev,
        requirements: [...prev.requirements, reqToAdd],
        customReq: '',
        selectedReq: REQUIREMENTS_OPTIONS[0],
      }));
    }
  };

  const removeRequirement = (index: number) => {
    setOppForm((prev) => ({
      ...prev,
      requirements: prev.requirements.filter((_, i) => i !== index),
    }));
  };

  // ----------------------------------------------------
  // Handlers: Save Material or Video (Synchronizes with AdminMaterialsPage)
  // ----------------------------------------------------
  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!materialForm.course || !materialForm.uploader) return;

    setMaterialUploadError(null);
    setMaterialForm((prev) => ({ ...prev, isUploading: true }));

    try {
      if (materialForm.submissionType === 'video') {
        if (!materialForm.title || !materialForm.link) {
          setMaterialUploadError('Please enter both a video title and video URL.');
          setMaterialForm((prev) => ({ ...prev, isUploading: false }));
          return;
        }

        const thumb = getYoutubeThumbnail(materialForm.link);
        const res = await pushVideoToFirestore({
          course: materialForm.course,
          title: materialForm.title.trim(),
          uploader: materialForm.uploader.trim(),
          link: materialForm.link.trim(),
          thumbnailUrl: thumb || 'https://images.unsplash.com/photo-1611162617474-5b21e879e113?q=80&w=1000&auto=format&fit=crop',
        });

        if (res.success) {
          setIsMaterialModalOpen(false);
          triggerSuccess(`Video "${materialForm.title}" published live!`);
        } else {
          setMaterialUploadError(res.error || 'Failed to publish video.');
        }
      } else {
        // File or Link
        let resourceUrl = materialForm.link.trim();

        if (materialForm.submissionType === 'file') {
          if (materialForm.selectedFile) {
            resourceUrl = await uploadFileToCloudinary(materialForm.selectedFile, 'materials');
          } else if (!resourceUrl) {
            setMaterialUploadError('Please select a PDF, document, or slide file from your device before publishing.');
            setMaterialForm((prev) => ({ ...prev, isUploading: false }));
            return;
          }
        } else if (!resourceUrl) {
          setMaterialUploadError('Please enter a valid document link URL.');
          setMaterialForm((prev) => ({ ...prev, isUploading: false }));
          return;
        }

        const fileExt = materialForm.selectedFile?.name.split('.').pop()?.toLowerCase() || '';
        const detectedFormat =
          materialForm.submissionType === 'link'
            ? resourceUrl.toLowerCase().includes('.pdf')
              ? 'PDF'
              : 'Guideline'
            : fileExt === 'pdf'
            ? 'PDF'
            : ['ppt', 'pptx'].includes(fileExt)
            ? 'Slide Deck'
            : ['doc', 'docx', 'txt', 'md'].includes(fileExt)
            ? 'Document'
            : ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(fileExt)
            ? 'Image'
            : 'PDF';

        const matTitle = materialForm.title.trim() || materialForm.selectedFile?.name || `${materialForm.course} Protocol`;
        const res = await pushMaterialToFirestore({
          id: materialForm.id || `mat_${Date.now()}`,
          title: matTitle,
          category: materialForm.course,
          format: detectedFormat,
          size: materialForm.selectedFile ? `${(materialForm.selectedFile.size / (1024 * 1024)).toFixed(1)} MB` : '1.8 MB',
          downloadUrl: resourceUrl,
          course: materialForm.course,
          uploader: materialForm.uploader,
          description: materialForm.description.trim() || `Clinical protocol for ${materialForm.course}`,
        });

        if (res.success) {
          setIsMaterialModalOpen(false);
          triggerSuccess(`Clinical material "${matTitle}" published and synced!`);
        } else {
          setMaterialUploadError(res.error || 'Failed to save material.');
        }
      }
    } catch (err: any) {
      console.error('Error saving material:', err);
      setMaterialUploadError(err?.message || 'File upload failed. Please try again.');
    } finally {
      setMaterialForm((prev) => ({ ...prev, isUploading: false }));
    }
  };

  // ----------------------------------------------------
  // Confirm Delete
  // ----------------------------------------------------
  const confirmDelete = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);

    if (itemToDelete.type === 'courses') {
      const courseId = String(itemToDelete.id);
      setCourses((prev) => prev.filter((c) => String(c.id) !== courseId));
      await deleteCourseFromFirestore(courseId);
      triggerSuccess('Course deleted from live database.');
    } else if (itemToDelete.type === 'classes') {
      const classId = String(itemToDelete.id);
      setClasses((prev) => prev.filter((cls) => String(cls.id) !== classId));
      await deleteClassFromFirestore(classId);
      triggerSuccess('Class removed from live database.');
    } else if (itemToDelete.type === 'opportunities') {
      setOpportunities((prev) => prev.filter((o) => o.id !== itemToDelete.id));
      await deleteOpportunityFromFirestore(itemToDelete.id, itemToDelete.sourceColl);
      triggerSuccess('Opportunity removed from live database.');
    } else if (itemToDelete.type === 'materials') {
      const matId = String(itemToDelete.id);
      setMaterials((prev) => prev.filter((m) => String(m.id) !== matId));
      await deleteMaterialFromFirestore(matId);
      triggerSuccess('Material removed from live database.');
    } else if (itemToDelete.type === 'private_classes') {
      const pcId = String(itemToDelete.id);
      setPrivateClasses((prev) => prev.filter((p) => p.id !== pcId));
      await deletePrivateClassFromFirestore(pcId);
      triggerSuccess('Private class removed from live catalog.');
    }

    setIsDeleting(false);
    setItemToDelete(null);
  };

  // ----------------------------------------------------
  // Filtered lists
  // ----------------------------------------------------
  const filteredCourses = useMemo(() => {
    if (!searchQuery.trim()) return courses;
    return courses.filter((c) =>
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.instructor.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.modality?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [courses, searchQuery]);

  const filteredClasses = useMemo(() => {
    if (!searchQuery.trim()) return classes;
    return classes.filter((cls) =>
      cls.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (cls.instructor && cls.instructor.toLowerCase().includes(searchQuery.toLowerCase())) ||
      cls.modality?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [classes, searchQuery]);

  const filteredOpportunities = useMemo(() => {
    if (!searchQuery.trim()) return opportunities;
    return opportunities.filter((opp) =>
      opp.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      opp.organisation.toLowerCase().includes(searchQuery.toLowerCase()) ||
      opp.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      opp.type.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [opportunities, searchQuery]);

  const filteredMaterials = useMemo(() => {
    if (!searchQuery.trim()) return materials;
    return materials.filter((m) =>
      m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.format.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [materials, searchQuery]);

  return (
    <div className="min-h-screen w-full bg-[#0B0F17] text-slate-100 flex flex-col font-sans selection:bg-[#f59e0b] selection:text-white">
      {/* Top Navbar */}
      <header className="w-full bg-[#121824] border-b border-slate-800 sticky top-0 z-30">
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center min-w-0 shrink-0">
            <Wordmark size="sm" theme="dark" />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Currency Toggle */}
            <button
              type="button"
              onClick={toggleCurrency}
              className="h-9 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-extrabold text-slate-100 flex items-center justify-center gap-1 cursor-pointer shrink-0"
              title={`Switch currency (currently ${appCurrency})`}
            >
              <span className="text-[#f59e0b] font-mono">{appCurrency === 'NGN' ? '₦' : '$'}</span>
              <span>{appCurrency}</span>
            </button>

            {/* Notification Bell */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowNotificationsDropdown((prev) => !prev)}
                className="relative h-9 w-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/70 text-slate-200 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                title="Admin Notifications"
                aria-label="Admin Notifications"
              >
                <Bell className="w-4 h-4 text-[#f59e0b]" />
                {adminNotifications.filter((n) => !n.read).length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white font-bold text-[10px] flex items-center justify-center shadow-sm">
                    {adminNotifications.filter((n) => !n.read).length}
                  </span>
                )}
              </button>

              {/* Notifications Modal / Dropdown */}
              {showNotificationsDropdown && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/50 sm:bg-transparent"
                    onClick={() => setShowNotificationsDropdown(false)}
                  />
                  <div
                    className="fixed inset-x-4 top-[4.5rem] sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-96 bg-[#161F30] rounded-2xl shadow-2xl border border-slate-700 p-3.5 sm:p-3 z-50 text-left space-y-2.5 animate-scaleIn max-h-[75vh] sm:max-h-[80vh] flex flex-col"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800 px-1 shrink-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Bell className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                        <span className="font-bold text-xs text-white truncate">Admin Notifications</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400">
                          {adminNotifications.filter((n) => !n.read).length} unread
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowNotificationsDropdown(false)}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                          aria-label="Close notifications"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="overflow-y-auto space-y-2 flex-1 max-h-[60vh] sm:max-h-72 no-scrollbar pr-0.5">
                      {adminNotifications.length === 0 ? (
                        <p className="text-xs text-slate-500 text-center py-6">
                          No notifications yet
                        </p>
                      ) : (
                        adminNotifications.map((n) => (
                          <div
                            key={n.id}
                            onClick={async () => {
                              await markNotificationAsRead(n.id);
                              setShowNotificationsDropdown(false);
                              if (n.linkTab && ['courses', 'classes', 'opportunities', 'materials', 'tutors', 'tutorials', 'research', 'private_classes'].includes(n.linkTab)) {
                                setActiveTab(n.linkTab as AdminTab);
                              } else if (n.type === 'research_request') {
                                setActiveTab('research');
                              }
                            }}
                            className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                              n.read
                                ? 'bg-slate-900/60 border-slate-800 text-slate-400'
                                : 'bg-slate-800/90 border-[#f59e0b]/40 text-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-[11px] mb-0.5">
                              <span className={`truncate ${n.read ? 'text-slate-300' : 'text-[#f59e0b]'}`}>
                                {n.title}
                              </span>
                              {!n.read && (
                                <span className="w-2 h-2 rounded-full bg-[#f59e0b] shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] leading-relaxed text-slate-300 line-clamp-2 break-words">
                              {n.message}
                            </p>
                            <span className="text-[9px] text-slate-500 block mt-1">
                              {n.createdAt ? formatDateTime12h(n.createdAt) : 'Recently'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Switch to learner view */}
            <button
              type="button"
              onClick={() => setScreen('app')}
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/70 text-xs font-semibold text-slate-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
              title="Preview app as a learner"
              aria-label="Preview app as a learner"
            >
              <Eye className="w-4 h-4 text-[#f59e0b] shrink-0" />
              <span className="hidden sm:inline">Learner App</span>
            </button>

            {/* Logout */}
            <button
              type="button"
              onClick={() => {
                adminSignOut();
              }}
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-xl bg-red-950/40 hover:bg-red-900/60 border border-red-800/50 text-xs font-semibold text-red-300 transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
              title="Sign out of Admin Portal"
              aria-label="Sign out of Admin Portal"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Success Notification Banner */}
      {successBanner && (
        <div className="bg-emerald-600 text-white px-4 py-2.5 text-xs font-semibold flex items-center justify-between animate-fadeIn sticky top-14 z-20 shadow-md">
          <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="text-white/80 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Metric Cards Banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <div 
            onClick={() => setActiveTab('courses')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'courses' 
                ? 'bg-slate-800/90 border-[#f59e0b] shadow-lg shadow-[#f59e0b]/10' 
                : 'bg-[#121824] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Courses</span>
              <BookOpen className="w-3.5 h-3.5 text-[#f59e0b]" />
            </div>
            <div className="text-xl font-bold font-mono text-white flex items-center justify-between">
              <span>{courses.length}</span>
              {courses.filter((c) => c.status === 'pending_approval').length > 0 && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {courses.filter((c) => c.status === 'pending_approval').length} pending
                </span>
              )}
            </div>
            <span className="text-[9px] text-slate-400 mt-1 block truncate">Learn Library</span>
          </div>

          <div 
            onClick={() => setActiveTab('classes')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'classes' 
                ? 'bg-slate-800/90 border-[#f59e0b] shadow-lg shadow-[#f59e0b]/10' 
                : 'bg-[#121824] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Live Classes</span>
              <Video className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-xl font-bold font-mono text-white">{classes.length}</div>
            <span className="text-[9px] text-slate-400 mt-1 block truncate">Masterclasses</span>
          </div>

          <div 
            onClick={() => setActiveTab('opportunities')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'opportunities' 
                ? 'bg-slate-800/90 border-[#f59e0b] shadow-lg shadow-[#f59e0b]/10' 
                : 'bg-[#121824] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Opportunities</span>
              <Briefcase className="w-3.5 h-3.5 text-blue-400" />
            </div>
            <div className="text-xl font-bold font-mono text-white">{opportunities.length}</div>
            <span className="text-[9px] text-slate-400 mt-1 block truncate">Jobs & Locums</span>
          </div>

          <div 
            onClick={() => setActiveTab('materials')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'materials' 
                ? 'bg-slate-800/90 border-[#f59e0b] shadow-lg shadow-[#f59e0b]/10' 
                : 'bg-[#121824] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Materials</span>
              <FileText className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-xl font-bold font-mono text-white">{materials.length}</div>
            <span className="text-[9px] text-slate-400 mt-1 block truncate">Protocols & PDFs</span>
          </div>

          <div 
            onClick={() => setActiveTab('tutors')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'tutors' 
                ? 'bg-slate-800/90 border-[#f59e0b] shadow-lg shadow-[#f59e0b]/10' 
                : 'bg-[#121824] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Tutors</span>
              <GraduationCap className="w-3.5 h-3.5 text-purple-400" />
            </div>
            <div className="text-xl font-bold font-mono text-white flex items-center justify-between">
              <span>{tutorApplications.length}</span>
              {tutorApplications.filter((a) => a.status === 'pending').length > 0 && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  {tutorApplications.filter((a) => a.status === 'pending').length} new
                </span>
              )}
            </div>
            <span className="text-[9px] text-slate-400 mt-1 block truncate">Faculty Register</span>
          </div>

          <div 
            onClick={() => setActiveTab('tutorials')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'tutorials' 
                ? 'bg-slate-800/90 border-[#f59e0b] shadow-lg shadow-[#f59e0b]/10' 
                : 'bg-[#121824] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Tutorials</span>
              <UserCheck className="w-3.5 h-3.5 text-rose-400" />
            </div>
            <div className="text-xl font-bold font-mono text-white flex items-center justify-between">
              <span>{tutorialRequests.length}</span>
              {tutorialRequests.filter((r) => r.status === 'pending').length > 0 && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  {tutorialRequests.filter((r) => r.status === 'pending').length} req
                </span>
              )}
            </div>
            <span className="text-[9px] text-slate-400 mt-1 block truncate">1-on-1 Requests</span>
          </div>

          <div
            onClick={() => setActiveTab('research')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'research'
                ? 'bg-slate-800/90 border-[#f59e0b] shadow-lg shadow-[#f59e0b]/10'
                : 'bg-[#121824] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Research</span>
              <ClipboardList className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-xl font-bold font-mono text-white flex items-center justify-between">
              <span>{researchRequests.length}</span>
              {researchRequests.filter((r) => r.status === 'New Request' || r.status === 'Submitted').length > 0 && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {researchRequests.filter((r) => r.status === 'New Request' || r.status === 'Submitted').length} new
                </span>
              )}
            </div>
            <span className="text-[9px] text-slate-400 mt-1 block truncate">Research Desk</span>
          </div>

          <div
            onClick={() => setActiveTab('private_classes')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'private_classes'
                ? 'bg-slate-800/90 border-[#f59e0b] shadow-lg shadow-[#f59e0b]/10'
                : 'bg-[#121824] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Private Classes</span>
              <GraduationCap className="w-3.5 h-3.5 text-[#f59e0b]" />
            </div>
            <div className="text-xl font-bold font-mono text-white flex items-center justify-between">
              <span>{privateClasses.length}</span>
              {(privateClassBookings.filter((b) => b.status === 'New Request').length + privateClasses.filter((p) => p.status === 'pending_approval').length) > 0 && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#f59e0b]/20 text-[#f59e0b] border border-[#f59e0b]/30">
                  {privateClassBookings.filter((b) => b.status === 'New Request').length + privateClasses.filter((p) => p.status === 'pending_approval').length} act
                </span>
              )}
            </div>
            <span className="text-[9px] text-slate-400 mt-1 block truncate">{privateClassBookings.length} Bookings</span>
          </div>
        </div>

        {/* Action Header & Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          {/* Navigation Pill Tabs */}
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[#121824] border border-slate-800 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveTab('courses')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'courses' ? 'bg-[#f59e0b] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>Courses</span>
              {courses.filter((c) => c.status === 'pending_approval').length > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-400" />
              )}
            </button>
            <button
              onClick={() => setActiveTab('classes')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'classes' ? 'bg-[#f59e0b] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Live Classes
            </button>
            <button
              onClick={() => setActiveTab('opportunities')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'opportunities' ? 'bg-[#f59e0b] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Opportunities
            </button>
            <button
              onClick={() => setActiveTab('materials')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'materials' ? 'bg-[#f59e0b] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Materials & Videos
            </button>
            <button
              onClick={() => setActiveTab('tutors')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'tutors' ? 'bg-[#f59e0b] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>Tutors Register</span>
              {tutorApplications.filter((a) => a.status === 'pending').length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-purple-500 text-white text-[9px] font-bold">
                  {tutorApplications.filter((a) => a.status === 'pending').length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('tutorials')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'tutorials' ? 'bg-[#f59e0b] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>Tutorial Inquiries</span>
              {tutorialRequests.filter((r) => r.status === 'pending').length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-bold">
                  {tutorialRequests.filter((r) => r.status === 'pending').length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('research')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'research' ? 'bg-[#f59e0b] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>Research Requests</span>
              {researchRequests.filter((r) => r.status === 'New Request' || r.status === 'Submitted').length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[9px] font-bold">
                  {researchRequests.filter((r) => r.status === 'New Request' || r.status === 'Submitted').length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('private_classes')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'private_classes' ? 'bg-[#f59e0b] text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>Private Classes</span>
              {(privateClassBookings.filter((b) => b.status === 'New Request').length + privateClasses.filter((p) => p.status === 'pending_approval').length) > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[9px] font-bold">
                  {privateClassBookings.filter((b) => b.status === 'New Request').length + privateClasses.filter((p) => p.status === 'pending_approval').length}
                </span>
              )}
            </button>
          </div>

          {/* Action Trigger Button */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 w-4 h-4 text-slate-500 pointer-events-none top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search items..."
                className="w-full pl-9 pr-3 h-9 rounded-xl bg-[#121824] border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
              />
            </div>

            {activeTab === 'courses' && (
              <button
                onClick={() => {
                  setCourseForm({
                    id: '',
                    title: '',
                    instructor: currentUser?.fullName || 'Dr. Marcus Thorne',
                    instructorRole: 'Lead Clinical Specialist',
                    institution: 'StudiRad Clinical Academy',
                    modality: 'xray',
                    category: 'Conventional Radiography',
                    duration: '4 Weeks · 2 hrs/week',
                    cpdCredits: '',
                    price: 'Free with Membership',
                    isFree: true,
                    videoUrl: '',
                    overview: '',
                    image: '',
                    createdAt: undefined,
                    modules: [],
                    materials: [],
                    links: [],
                    quiz: [],
                    availableToTutor: true,
                    tutoringDays: ['Monday', 'Wednesday', 'Friday'],
                    tutoringTimeSlots: ['10:00 AM - 12:00 PM BST', '2:00 PM - 4:00 PM BST', '6:00 PM - 8:00 PM BST'],
                    ratePer30Min: 25,
                    currency: '£',
                    status: 'published',
                  });
                  setCourseImgUploadError(null);
                  resetCourseBuilderDrafts('course');
                  setCourseModalTab('basics');
                  setIsCourseModalOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 h-10 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs sm:text-sm font-bold shadow-md shadow-[#f59e0b]/25 transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Push Course</span>
              </button>
            )}

            {activeTab === 'classes' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setClassForm({
                      id: '',
                      title: '',
                      instructor: currentUser?.fullName || '',
                      instructorRole: 'Consultant Clinical Educator',
                      modality: 'xray',
                      cohortStatus: 'upcoming',
                      date: 'Thursday, Nov 12',
                      time: '6:00 PM BST',
                      duration: '50 minutes',
                      meetingLink: 'https://meet.studirad.org/room/masterclass',
                      cpdCredits: '',
                      description: '',
                      image: '',
                      createdAt: undefined,
                    });
                    setClassImgUploadError(null);
                    setIsClassModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-bold shadow-md shadow-[#f59e0b]/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Schedule Class</span>
                </button>
              </div>
            )}

            {activeTab === 'opportunities' && (
              <button
                onClick={() => {
                  setOppForm({
                    id: '',
                    selectedRole: ROLES_OPTIONS[0],
                    customRole: '',
                    organisation: 'Lagoon Hospital',
                    location: 'London, UK',
                    type: 'job',
                    rate: '£40.00 / hour',
                    specialty: 'CT & Plain Film',
                    modality: 'xray',
                    deadline: '2026-11-30',
                    experienceLevel: 'Band 6 / 2+ Years Clinical',
                    urgent: true,
                    description: '',
                    link: 'https://hospital.com/careers',
                    contactInfo: 'hr@hospital.com',
                    requirements: ['Application letter', 'CV'],
                    selectedReq: REQUIREMENTS_OPTIONS[0],
                    customReq: '',
                  });
                  setIsOppModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-bold shadow-md shadow-[#f59e0b]/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Post Opportunity</span>
              </button>
            )}

            {activeTab === 'materials' && (
              <button
                onClick={() => {
                  setMaterialForm({
                    id: '',
                    submissionType: 'file',
                    course: 'Anatomy',
                    title: '',
                    uploader: currentUser?.fullName || 'Wisdom Warrie',
                    link: '',
                    description: '',
                    selectedFile: null,
                    isUploading: false,
                  });
                  setIsMaterialModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-bold shadow-md shadow-[#f59e0b]/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Publish Content</span>
              </button>
            )}

            {activeTab === 'private_classes' && (
              <button
                onClick={() => {
                  setPrivateClassForm({
                    id: '',
                    title: '',
                    category: 'CT Imaging',
                    level: 'Undergraduate / BSc',
                    image: '',
                    daysAvailable: ['Monday', 'Wednesday', 'Friday'],
                    timeSlots: ['5:00 PM - 7:00 PM WAT', '7:30 PM - 9:00 PM WAT'],
                    durationMinutes: 60,
                    overview: '',
                    introVideoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
                    instructorName: currentUser?.fullName || 'Dr. Chidi Okafor',
                    instructorRole: 'Senior Clinical Educator',
                    academicExperience: '8 Years Clinical & University Lecturing',
                    instructorBio: '',
                    rating: 0,
                    instructorPhone: '2349029729621',
                    chargePerHourNGN: 8000,
                    chargePerHourUSD: 5,
                    monthlyChargeNGN: 45000,
                    monthlyChargeUSD: 28,
                    status: 'published',
                  });
                  setPcSlotDraft('');
                  setPcTermsAccepted(false);
                  setIsPrivateClassModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-bold shadow-md shadow-[#f59e0b]/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Private Class</span>
              </button>
            )}
          </div>
        </div>

        {/* ---------------------------------------------------- */}
        {/* TAB 1: COURSES LIST */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'courses' && (
          <div className="space-y-3">
            {filteredCourses.length === 0 ? (
              <div className="p-8 text-center bg-[#121824] rounded-2xl border border-slate-800 text-slate-400 text-xs">
                No courses found. Click "+ Push Course" to create your first course.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCourses.map((c) => {
                  const courseThumb = resolveCourseImage(c, classesImg);
                  return (
                    <div key={c.id} className="p-4 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-all">
                      <div>
                        {/* 16:9 Thumbnail Preview with Video Badge */}
                        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-900 mb-3 group">
                          <img 
                            src={courseThumb} 
                            alt={c.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => { (e.target as HTMLImageElement).src = classesImg; }}
                          />
                          <div className="absolute top-2 left-2 flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-xs text-blue-400 text-[10px] font-bold uppercase tracking-wider">
                              {getCourseDisplayCategory(c)}
                            </span>
                            {c.status === 'pending_approval' && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-500 text-black text-[10px] font-black uppercase tracking-wider animate-pulse">
                                Pending Approval
                              </span>
                            )}
                          </div>
                          {c.videoUrl && (
                            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-red-600/90 text-white text-[10px] font-bold flex items-center gap-1 shadow-sm">
                              <Play className="w-2.5 h-2.5 fill-white" />
                              <span>YouTube Video</span>
                            </div>
                          )}
                          <div className="absolute top-2 right-2">
                            <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-xs text-[10px] font-bold text-emerald-400">
                              {c.isFree ? 'Free' : formatPriceString(c.price, appCurrency) || 'Free'}
                            </span>
                          </div>
                        </div>

                        <h3 className="text-sm font-bold text-white line-clamp-2 mb-1.5">
                          {c.title}
                        </h3>
                      <p className="text-xs text-slate-400 mb-2 font-medium">
                        Instructor: <span className="text-slate-200">{c.instructor}</span>
                      </p>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
                        {c.overview}
                      </p>

                      {/* Course Curriculum & Accompanying Items Badges */}
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
                          c.videoUrl 
                            ? 'bg-red-500/10 text-red-400 border border-red-500/20' 
                            : 'bg-slate-800 text-slate-400'
                        }`}>
                          <Tv className="w-3 h-3" />
                          <span>{c.videoUrl ? 'In-App Video' : 'No Video'}</span>
                        </span>

                        <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-semibold text-slate-300 flex items-center gap-1">
                          <BookOpen className="w-3 h-3 text-[#f59e0b]" />
                          <span>{c.modules?.length || 1} {c.modules?.length === 1 ? 'Section' : 'Sections'}</span>
                        </span>

                        {c.tutorAvailability?.enabled && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-[#f59e0b] border border-amber-500/30 text-[10px] font-semibold flex items-center gap-1">
                            <UserCheck className="w-3 h-3" />
                            <span>
                              Tutor: {formatAmountInCurrency(c.tutorAvailability.ratePer30Min || 25, c.tutorAvailability.currency || '£', appCurrency)}/30m
                            </span>
                          </span>
                        )}

                        {(c.materials?.length || 0) + (c.links?.length || 0) > 0 && (
                          <span className="px-2 py-0.5 rounded bg-blue-950/50 text-blue-300 border border-blue-900/40 text-[10px] font-semibold flex items-center gap-1">
                            <FileText className="w-3 h-3" />
                            <span>{(c.materials?.length || 0) + (c.links?.length || 0)} Materials</span>
                          </span>
                        )}

                        {(c.quiz?.length || 0) > 0 && (
                          <span className="px-2 py-0.5 rounded bg-amber-950/50 text-amber-300 border border-amber-900/40 text-[10px] font-semibold flex items-center gap-1">
                            <HelpCircle className="w-3 h-3" />
                            <span>{c.quiz?.length} Quiz MCQs</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                      <span className="text-[11px] font-medium text-slate-400">{c.duration || 'Flexible'}</span>
                      <div className="flex items-center gap-1.5">
                        {c.status === 'pending_approval' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await approveCourseByAdmin(c.id, c.creatorId, c.title);
                              if (res.success) {
                                triggerSuccess(`Course "${c.title}" approved and published to all learners!`);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                            title="Approve and make course live to students"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setCourseForm({
                              id: c.id,
                              title: c.title,
                              instructor: c.instructor,
                              instructorRole: c.instructorRole || '',
                              institution: c.institution || '',
                              modality: c.modality || 'xray',
                              category: getCourseDisplayCategory(c),
                              duration: c.duration || '',
                              cpdCredits: c.cpdCredits || '',
                              price: c.price || 'Free with Membership',
                              isFree: !!c.isFree,
                              videoUrl: c.videoUrl || '',
                              overview: c.overview || '',
                              image: normalizeCustomImageInput(c.image),
                              createdAt: c.createdAt,
                              modules: c.modules || [],
                              materials: c.materials || [],
                              links: c.links || [],
                              quiz: c.quiz || [],
                              availableToTutor: c.tutorAvailability?.enabled ?? true,
                              tutoringDays: c.tutorAvailability?.days || ['Monday', 'Wednesday', 'Friday'],
                              tutoringTimeSlots: (c.tutorAvailability?.timeSlots || ['10:00 AM - 12:00 PM BST', '2:00 PM - 4:00 PM BST', '6:00 PM - 8:00 PM BST']).map((s) => formatTime12h(s)),
                              ratePer30Min: c.tutorAvailability?.ratePer30Min || 25,
                              currency: c.tutorAvailability?.currency || '£',
                              status: c.status || 'published',
                            });
                            setCourseImgUploadError(null);
                            resetCourseBuilderDrafts(c.modules?.[0]?.id || 'course');
                            setCourseModalTab('basics');
                            setIsCourseModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                          title="Manage & Edit Course, Modules, Materials & Quiz"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setItemToDelete({ type: 'courses', id: c.id, title: c.title })}
                          className="p-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 text-red-300 transition-colors cursor-pointer"
                          title="Delete course"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* TAB 2: LIVE CLASSES LIST */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'classes' && (
          <div className="space-y-3">
            {filteredClasses.length === 0 ? (
              <div className="p-8 text-center bg-[#121824] rounded-2xl border border-slate-800 text-slate-400 text-xs">
                No cohort classes scheduled. Click "+ Schedule Class" to create one.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredClasses.map((cls) => {
                  const isCompleted = cls.cohortStatus === 'completed' || cls.status === 'completed';
                  const isComingSoon = !isCompleted && (cls.cohortStatus === 'coming-soon' || cls.status === 'coming-soon');
                  const classThumb = resolveClassImage(cls, classesImg);
                  return (
                  <div key={cls.id} className="p-4 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-all">
                    <div>
                      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-900 mb-3">
                        <img
                          src={classThumb}
                          alt={cls.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          onError={(e) => { (e.target as HTMLImageElement).src = classesImg; }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                            {cls.modality || 'General'}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            isCompleted
                              ? 'bg-slate-800 text-slate-300'
                              : isComingSoon
                              ? 'bg-blue-500/15 text-blue-300'
                              : 'bg-[#f59e0b]/15 text-[#f59e0b]'
                          }`}>
                            {isCompleted ? 'Completed' : isComingSoon ? 'Coming Soon' : 'Upcoming'}
                          </span>
                        </div>
                        <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Clock className="w-3 h-3 text-[#f59e0b]" />
                          <span>{cls.duration}</span>
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-white line-clamp-2 mb-1.5">
                        {cls.title}
                      </h3>
                      <p className="text-xs text-slate-400 mb-1.5">
                        {cls.instructor} · <span className="text-slate-500">{cls.instructorRole}</span>
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-[#f59e0b] font-semibold mb-2">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{cls.date} at {formatTime12h(cls.time)}</span>
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
                        {cls.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                      <span>{cls.cpdCredits}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setClassForm({
                              id: cls.id,
                              title: cls.title,
                              instructor: cls.instructor || '',
                              instructorRole: cls.instructorRole || '',
                              modality: (cls.modality as ClinicalModality) || 'xray',
                              cohortStatus: isCompleted ? 'completed' : isComingSoon ? 'coming-soon' : 'upcoming',
                              date: cls.date || '',
                              time: formatTime12h(cls.time || ''),
                              duration: cls.duration || 'Session',
                              meetingLink: cls.meetingLink || '',
                              cpdCredits: cls.cpdCredits || '',
                              description: cls.description || '',
                              image: normalizeCustomImageInput(cls.image || cls.thumbnail),
                              createdAt: cls.createdAt,
                            });
                            setClassImgUploadError(null);
                            setIsClassModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                          title="Edit class"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setItemToDelete({ type: 'classes', id: cls.id, title: cls.title })}
                          className="p-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 text-red-300 transition-colors"
                          title="Delete class"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* TAB 3: OPPORTUNITIES LIST (Live Synced with AdminPostOpportunity) */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'opportunities' && (
          <div className="space-y-3">
            {filteredOpportunities.length === 0 ? (
              <div className="p-8 text-center bg-[#121824] rounded-2xl border border-slate-800 text-slate-400 text-xs">
                No opportunities in database yet. Click "+ Post Opportunity" to publish to web app and mobile.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOpportunities.map((opp) => (
                  <div key={opp.id} className="p-4 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-all">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 text-[10px] font-bold uppercase tracking-wider">
                          {opp.type}
                        </span>
                        {opp.urgent && (
                          <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 text-[10px] font-bold">
                            Urgent
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-white line-clamp-2 mb-1.5">
                        {opp.title}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-300 mb-1">
                        <Building2 className="w-3.5 h-3.5 text-slate-500" />
                        <span className="truncate">{opp.organisation}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                        <span>{opp.location}</span>
                      </div>

                      <div className="p-2 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-[#f59e0b] font-mono font-bold mb-3">
                        {opp.rate}
                      </div>

                      {opp.requirements && opp.requirements.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-3">
                          {opp.requirements.slice(0, 3).map((req, idx) => (
                            <span key={idx} className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-400">
                              {req}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                      <span>Deadline: {opp.deadline}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setOppForm({
                              id: opp.id,
                              selectedRole: ROLES_OPTIONS.includes(opp.title) ? opp.title : 'Others',
                              customRole: ROLES_OPTIONS.includes(opp.title) ? '' : opp.title,
                              organisation: opp.organisation,
                              location: opp.location,
                              type: opp.opportunityType || opp.type || 'job',
                              rate: opp.rate,
                              specialty: opp.specialty,
                              modality: opp.modality || 'xray',
                              deadline: opp.deadline,
                              experienceLevel: opp.experienceLevel,
                              urgent: opp.urgent,
                              description: opp.description,
                              link: opp.link || '',
                              contactInfo: opp.contactInfo || '',
                              requirements: opp.requirements || [],
                              selectedReq: REQUIREMENTS_OPTIONS[0],
                              customReq: '',
                            });
                            setIsOppModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                          title="Edit opportunity"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setItemToDelete({ type: 'opportunities', id: opp.id, title: opp.title, sourceColl: opp.sourceCollection })}
                          className="p-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 text-red-300 transition-colors"
                          title="Delete opportunity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* TAB 4: MATERIALS LIST (Live Synced with AdminMaterialsPage) */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'materials' && (
          <div className="space-y-3">
            {filteredMaterials.length === 0 ? (
              <div className="p-8 text-center bg-[#121824] rounded-2xl border border-slate-800 text-slate-400 text-xs">
                No materials or videos in database yet. Click "+ Publish Content" to post.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredMaterials.map((m) => {
                  const isVideoItem = m.format?.toLowerCase() === 'video';
                  const matRating = ratingsMap[`${isVideoItem ? 'video' : 'material'}_${m.id}`];
                  return (
                    <div key={m.id} className="p-4 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-all">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 text-[10px] font-bold uppercase tracking-wider">
                              {m.format}
                            </span>
                            {m.status === 'pending_approval' ? (
                              <span className="px-2 py-0.5 rounded bg-amber-500 text-black text-[10px] font-black uppercase tracking-wider">
                                Pending Approval
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                                Live
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {matRating && matRating.count > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-400">
                                <Star className="w-3 h-3 fill-amber-400" />
                                {matRating.average.toFixed(1)} ({matRating.count})
                              </span>
                            )}
                            <span className="text-[11px] text-slate-400 font-mono">
                              {m.size}
                            </span>
                          </div>
                        </div>

                        <h3 className="text-sm font-bold text-white line-clamp-2 mb-1.5">
                          {m.title}
                        </h3>
                        <p className="text-xs text-slate-400 mb-1">
                          Course: <span className="text-slate-200 font-semibold">{m.category}</span>
                        </p>
                        {m.uploader && (
                          <p className="text-xs text-slate-500 mb-2">
                            Uploader: {m.uploader}
                          </p>
                        )}
                        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
                          {m.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 gap-2">
                        {m.downloadUrl ? (
                          <a
                            href={m.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-[#f59e0b] hover:underline font-semibold"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>View Link</span>
                          </a>
                        ) : (
                          <span className="capitalize">{m.modality || 'General'}</span>
                        )}
                        <div className="flex items-center gap-1.5">
                          {m.status === 'pending_approval' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await approveMaterialOrVideoByAdmin(m.id, isVideoItem);
                                if (res.success) {
                                  triggerSuccess(`${isVideoItem ? 'Video' : 'Material'} "${m.title}" approved and published!`);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                          )}
                          <button
                            onClick={() => setItemToDelete({ type: 'materials', id: m.id, title: m.title })}
                            className="p-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 text-red-300 transition-colors cursor-pointer"
                            title="Delete material"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* TAB 5: TUTORS & INSTRUCTORS REGISTER */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'tutors' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Tutor & Clinical Instructor Register
                </h3>
                <p className="text-xs text-slate-400">
                  Review applicant qualifications, verify clinical experience, and approve instructor privileges.
                </p>
              </div>
              <span className="text-xs text-slate-400 font-semibold">
                {tutorApplications.length} total applications ({tutorApplications.filter(a => a.status === 'pending').length} pending)
              </span>
            </div>

            {tutorApplications.length === 0 ? (
              <div className="p-12 text-center bg-[#121824] rounded-2xl border border-slate-800 text-slate-400 text-xs space-y-2">
                <GraduationCap className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="font-semibold text-slate-300">No tutor applications submitted yet</p>
                <p className="text-[11px] text-slate-500">
                  When radiographers apply via the "Be a Tutor / Instructor" CTA on the user side, their submissions will be listed here for verification.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tutorApplications
                  .filter((app) => 
                    !searchQuery.trim() || 
                    app.fullName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    app.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    app.academicBackground?.toLowerCase().includes(searchQuery.toLowerCase())
                  )
                  .map((app) => (
                    <div
                      key={app.id}
                      className="p-5 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-all space-y-4 text-left"
                    >
                      <div className="space-y-3">
                        {/* Header: Name, Status, Date */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-[#002147] to-[#0A3266] text-white flex items-center justify-center font-bold text-sm shrink-0">
                              {app.fullName?.split(' ').map(n => n[0]).slice(0, 2).join('') || 'TR'}
                            </div>
                            <div>
                              <h4 className="text-sm font-extrabold text-white">
                                {app.fullName}
                              </h4>
                              <p className="text-[11px] text-slate-400">
                                {app.email} {app.phone ? `· ${app.phone}` : ''}
                              </p>
                            </div>
                          </div>

                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                            app.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : app.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/30 animate-pulse'
                          }`}>
                            {app.status === 'approved' ? 'Approved Instructor' : app.status === 'rejected' ? 'Declined' : 'Pending Review'}
                          </span>
                        </div>

                        {/* Qualifications, Country & Experience */}
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
                            <span className="text-[10px] text-slate-500 font-bold uppercase block mb-0.5">
                              Academic Qualification
                            </span>
                            <span className="font-semibold text-slate-200 line-clamp-2">
                              {app.academicQualification || app.academicBackground}
                            </span>
                          </div>

                          <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
                            <span className="text-[10px] text-slate-500 font-bold uppercase block mb-0.5">
                              Country & Experience
                            </span>
                            <span className="font-semibold text-slate-200 block">
                              {app.country || 'Not provided'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {app.experienceYears || '3+ years'}
                            </span>
                          </div>
                        </div>

                        {app.academicQualification && app.academicBackground && app.academicQualification !== app.academicBackground && (
                          <div className="p-2.5 rounded-xl bg-slate-900/40 border border-slate-800/70 text-[11px] text-slate-300">
                            <span className="text-[10px] text-slate-500 font-bold uppercase block mb-0.5">
                              Credentials / Institution
                            </span>
                            {app.academicBackground}
                          </div>
                        )}

                        {/* Modality Expertise Chips */}
                        {app.areaOfExpertise && app.areaOfExpertise.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[10px] text-slate-500 font-bold uppercase block">
                              Clinical Expertise
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {app.areaOfExpertise.map((mod) => (
                                <span
                                  key={mod}
                                  className="px-2 py-0.5 rounded-md bg-purple-950/40 text-purple-300 border border-purple-800/30 text-[10px] font-medium"
                                >
                                  {mod}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Bio & Summary */}
                        <div className="space-y-1 text-xs">
                          <p className="text-slate-300 leading-relaxed bg-slate-900/30 p-2.5 rounded-xl border border-slate-800/60 line-clamp-3">
                            <strong className="text-slate-400 font-semibold block text-[10px] uppercase mb-0.5">Bio:</strong>
                            {app.bio}
                          </p>
                          {app.summary && (
                            <p className="text-slate-400 text-[11px] leading-relaxed italic px-1 pt-1">
                              "{app.summary}"
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Footer Actions */}
                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
                        <span className="text-[10px] text-slate-500">
                          Applied: {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : 'Recently'}
                        </span>

                        <div className="flex items-center gap-2">
                          {app.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAppForFeedback(app);
                                  setTutorFeedbackNotes('');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-all cursor-pointer"
                              >
                                Decline...
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await reviewTutorApplication(
                                    app.id,
                                    app.userId,
                                    'approved',
                                    'Approved by StudiRad Admin Team. Welcome to the teaching faculty!'
                                  );
                                  if (res.success) {
                                    triggerSuccess(`Tutor application for ${app.fullName} approved! Role updated to Clinical Instructor.`);
                                  }
                                }}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve as Instructor</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">
                              Status: {app.status}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* TAB 6: PRIVATE TUTORIAL INQUIRIES */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'tutorials' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Private 1-on-1 Tutorial Inquiries
                </h3>
                <p className="text-xs text-slate-400">
                  Student booking inquiries for course private tutorials. Confirm schedules and assign video meeting room links.
                </p>
              </div>
              <span className="text-xs text-slate-400 font-semibold">
                {tutorialRequests.length} total bookings ({tutorialRequests.filter(r => r.status === 'pending').length} pending)
              </span>
            </div>

            {tutorialRequests.length === 0 ? (
              <div className="p-12 text-center bg-[#121824] rounded-2xl border border-slate-800 text-slate-400 text-xs space-y-2">
                <UserCheck className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="font-semibold text-slate-300">No private tutorial requests received yet</p>
                <p className="text-[11px] text-slate-500">
                  When students click "Request Private Tutorial" on a course, their inquiry and preferred time slot will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tutorialRequests
                  .filter((req) =>
                    !searchQuery.trim() ||
                    req.studentName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    req.studentEmail?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    req.courseTitle?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    req.instructorName?.toLowerCase().includes(searchQuery.toLowerCase())
                  )
                  .map((req) => (
                    <div
                      key={req.id}
                      className="p-5 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-all space-y-4 text-left"
                    >
                      <div className="space-y-3">
                        {/* Student Info & Status */}
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                              Learner Inquiry
                            </span>
                            <h4 className="text-sm font-extrabold text-white">
                              {req.studentName}
                            </h4>
                            <p className="text-[11px] text-slate-400">
                              {req.studentEmail}
                            </p>
                          </div>

                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                            req.status === 'confirmed'
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : req.status === 'declined'
                              ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/30 animate-pulse'
                          }`}>
                            {req.status}
                          </span>
                        </div>

                        {/* Course & Instructor Info */}
                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold text-white">
                            <span className="truncate pr-2">{req.courseTitle}</span>
                            <span className="text-[#f59e0b] font-mono shrink-0">
                              {formatAmountInCurrency(req.calculatedRate, req.currency, appCurrency)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Instructor: <span className="text-slate-300 font-medium">{req.instructorName}</span>
                          </p>
                        </div>

                        {/* Requested Day, Slot & Duration */}
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                            <span className="text-[10px] text-slate-500 block">Requested Day</span>
                            <span className="font-bold text-slate-200 text-[11px]">{req.selectedDay}</span>
                          </div>
                          <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                            <span className="text-[10px] text-slate-500 block">Time Slot</span>
                            <span className="font-bold text-slate-200 text-[11px]">{formatTime12h(req.selectedTimeSlot)}</span>
                          </div>
                          <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                            <span className="text-[10px] text-slate-500 block">Duration</span>
                            <span className="font-bold text-[#f59e0b] text-[11px]">{req.durationMinutes} min</span>
                          </div>
                        </div>

                        {/* Student Specific Focus */}
                        {req.specificFocusTopic && (
                          <div className="p-2.5 rounded-xl bg-slate-900/40 border border-slate-800/60 text-xs text-slate-300 space-y-0.5">
                            <strong className="text-[10px] text-slate-500 font-bold uppercase block">
                              Focus Area / Questions:
                            </strong>
                            <p className="leading-relaxed line-clamp-3">
                              {req.specificFocusTopic}
                            </p>
                          </div>
                        )}

                        {/* Confirmed Meeting Link */}
                        {req.meetingLink && (
                          <div className="p-2.5 rounded-xl bg-blue-950/40 border border-blue-800/40 text-xs text-blue-300 flex items-center justify-between">
                            <span className="truncate pr-2 font-mono text-[11px]">{req.meetingLink}</span>
                            <a
                              href={req.meetingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-white hover:underline shrink-0 text-[11px] font-bold"
                            >
                              Open Room
                            </a>
                          </div>
                        )}
                      </div>

                      {/* Admin -> Instructor Notification Bar (Profile + WhatsApp) */}
                      <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Notify Instructor ({req.instructorName})
                          </span>
                          {req.sharedWithInstructor && (
                            <span className="text-[10px] font-bold text-emerald-400">
                              Sent to Profile
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await notifyInstructorOfTutorialRequest(req);
                              if (res.success) {
                                triggerSuccess(`Forwarded tutorial inquiry to ${req.instructorName}'s profile & notifications.`);
                              }
                            }}
                            className={`h-9 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                              req.sharedWithInstructor
                                ? 'bg-emerald-950/60 border border-emerald-700/50 text-emerald-300'
                                : 'bg-[#002147] hover:bg-[#0b3161] border border-blue-800/40 text-white'
                            }`}
                          >
                            <Bell className="w-3.5 h-3.5" />
                            <span>{req.sharedWithInstructor ? 'Resend Profile Alert' : 'Send to Profile'}</span>
                          </button>

                          <a
                            href={buildInstructorWhatsappHref(
                              req.instructorPhone,
                              `Hello ${req.instructorName}, StudiRad Admin here. Student ${req.studentName} (${req.studentEmail}) requested a ${req.durationMinutes}m tutorial for "${req.courseTitle}" on ${req.selectedDay} (${formatTime12h(req.selectedTimeSlot)}). Focus: ${req.specificFocusTopic || 'General review'}. Please review in your Instructor Studio.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-9 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp Instructor</span>
                          </a>
                        </div>
                      </div>

                      {/* Footer Actions */}
                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
                        <span className="text-[10px] text-slate-500">
                          Logged: {req.createdAt ? new Date(req.createdAt).toLocaleDateString() : 'Recently'}
                        </span>

                        <div className="flex items-center gap-2">
                          {req.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  await updateTutorialRequestStatus(
                                    req.id,
                                    'declined',
                                    'Slot unavailable, please pick another window',
                                    undefined,
                                    req.studentId,
                                    req.courseTitle
                                  );
                                  triggerSuccess('Tutorial request marked as declined.');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-all cursor-pointer"
                              >
                                Decline
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTutorialForMeeting(req);
                                  setMeetingLinkInput(`https://meet.studirad.org/room/tutorial-${req.id.slice(-6)}`);
                                }}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Confirm Session</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTutorialForMeeting(req);
                                setMeetingLinkInput(req.meetingLink || `https://meet.studirad.org/room/tutorial-${req.id.slice(-6)}`);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all cursor-pointer"
                            >
                              Update Link
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* TAB 7: RESEARCH ASSISTANCE REQUESTS                  */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'research' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Research Assistance Requests
                </h3>
                <p className="text-xs text-slate-400">
                  Track incoming BSc, PGD, and MSc research inquiries, representative traffic routing, and review statuses.
                </p>
              </div>
              <span className="text-xs text-slate-400 font-semibold">
                {researchRequests.length} total requests ({researchRequests.filter((r) => r.status === 'New Request' || r.status === 'Submitted').length} new)
              </span>
            </div>

            {researchRequests.length === 0 ? (
              <div className="p-12 text-center bg-[#121824] rounded-2xl border border-slate-800 text-slate-400 text-xs space-y-2">
                <ClipboardList className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="font-semibold text-slate-300">No research assistance requests logged yet</p>
                <p className="text-[11px] text-slate-500">
                  Requests submitted via the Research Assistance workflow will appear here immediately with assigned representative details.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {researchRequests
                  .filter((req) =>
                    !searchQuery.trim() ||
                    req.userName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    req.userEmail?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    req.researchTitle?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    req.serviceCategory?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    req.academicLevel?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    req.referenceCode?.toLowerCase().includes(searchQuery.toLowerCase())
                  )
                  .map((req) => {
                    const selectedList: string[] = Array.isArray(req.selectedServices) ? req.selectedServices : [];
                    const repDisplay = req.assignedRepPhone
                      ? `${req.assignedRepLabel || 'Rep'} (${req.assignedRepPhone})`
                      : 'Unassigned';

                    return (
                      <div
                        key={req.id}
                        className="p-5 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-all space-y-4 text-left"
                      >
                        <div className="space-y-3">
                          {/* Top Row: Reference, Name & Status */}
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-bold text-[#f59e0b]">
                                  {req.referenceCode || req.id}
                                </span>
                                {req.academicLevel && (
                                  <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30 text-[10px] font-bold">
                                    {req.academicLevel}
                                  </span>
                                )}
                              </div>
                              <h4 className="text-sm font-extrabold text-white mt-1">
                                {req.userName || 'Researcher'}
                              </h4>
                              <p className="text-[11px] text-slate-400">
                                {req.userEmail}
                              </p>
                            </div>

                            <span
                              className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                                req.status === 'Completed'
                                  ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                                  : req.status === 'Scheduled'
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : req.status === 'In Progress'
                                  ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                                  : req.status === 'Under Review'
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40'
                              }`}
                            >
                              {req.status || 'New Request'}
                            </span>
                          </div>

                          {/* Topic & Category/Price */}
                          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                              <span className="truncate">{req.serviceCategory || req.assistanceType || 'Research Service'}</span>
                              {req.priceDisplay && (
                                <span className="text-[#f59e0b] font-mono shrink-0">{req.priceDisplay}</span>
                              )}
                            </div>
                            <p className="text-xs text-slate-200 font-semibold">
                              Topic: {req.researchTitle}
                            </p>
                            {selectedList.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {selectedList.map((srv) => (
                                  <span
                                    key={srv}
                                    className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300 border border-slate-700"
                                  >
                                    {srv}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Stage, Deadline & Assigned Rep */}
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                              <span className="text-[10px] text-slate-500 block">Stage</span>
                              <span className="font-semibold text-slate-200 text-[11px] line-clamp-1">
                                {req.currentStage || 'N/A'}
                              </span>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                              <span className="text-[10px] text-slate-500 block">Deadline</span>
                              <span className="font-mono font-bold text-slate-200 text-[11px]">
                                {req.deadline || 'N/A'}
                              </span>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                              <span className="text-[10px] text-slate-500 block">Assigned Rep</span>
                              <span className="font-bold text-[#f59e0b] text-[11px] line-clamp-1">
                                {req.assignedRepPhone || 'Unassigned'}
                              </span>
                            </div>
                          </div>

                          {/* Additional description if provided */}
                          {(req.othersDescription || req.supportDetails) && (
                            <div className="p-2.5 rounded-xl bg-slate-900/40 border border-slate-800/60 text-xs text-slate-300 space-y-0.5">
                              <strong className="text-[10px] text-slate-500 font-bold uppercase block">
                                Brief / Description
                              </strong>
                              <p className="leading-relaxed line-clamp-3">
                                {req.othersDescription || req.supportDetails}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Footer: Submission timestamp & Admin Status Action */}
                        <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div className="text-[10px] text-slate-400">
                            <div>Submitted: {req.submittedAt ? formatDateTime12h(req.submittedAt) : 'Recently'}</div>
                            <div>Routed to: {repDisplay}</div>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={req.status || 'New Request'}
                              onChange={async (e) => {
                                const nextStatus = e.target.value as
                                  | 'New Request'
                                  | 'Under Review'
                                  | 'In Progress'
                                  | 'Scheduled'
                                  | 'Completed';
                                const res = await updateResearchRequestStatus(
                                  req.id,
                                  nextStatus,
                                  `Updated to "${nextStatus}" by StudiRad Admin.`,
                                  req.userId,
                                  req.referenceCode
                                );
                                if (res.success) {
                                  triggerSuccess(`Research request ${req.referenceCode || req.id} updated to "${nextStatus}".`);
                                }
                              }}
                              className="h-8 px-2.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b] cursor-pointer"
                            >
                              <option value="New Request">New Request</option>
                              <option value="Under Review">Under Review</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Scheduled">Scheduled</option>
                              <option value="Completed">Completed</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* TAB 8: PRIVATE CLASSES & ADMIN-FIRST BOOKING REQUESTS */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'private_classes' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Private Classes & Instructor Dispatch
                </h3>
                <p className="text-xs text-slate-400">
                  Manage live private classes (max 3 days/week, max 2 hrs/session) and dispatch student booking requests to instructors via Profile + WhatsApp.
                </p>
              </div>

              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#121824] border border-slate-800 self-start">
                <button
                  type="button"
                  onClick={() => setPrivateClassSubTab('bookings')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    privateClassSubTab === 'bookings' ? 'bg-[#f59e0b] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Student Bookings ({privateClassBookings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPrivateClassSubTab('catalog')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    privateClassSubTab === 'catalog' ? 'bg-[#f59e0b] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Classes Catalog ({privateClasses.length})
                </button>
              </div>
            </div>

            {privateClassSubTab === 'bookings' ? (
              privateClassBookings.length === 0 ? (
                <div className="p-12 text-center bg-[#121824] rounded-2xl border border-slate-800 text-slate-400 text-xs space-y-2">
                  <GraduationCap className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="font-semibold text-slate-300">No private class bookings submitted yet</p>
                  <p className="text-[11px] text-slate-500">
                    All private class bookings submitted by students arrive here first before being forwarded to instructors.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {privateClassBookings
                    .filter(
                      (bk) =>
                        !searchQuery.trim() ||
                        bk.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        bk.studentEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        bk.classTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        bk.instructorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        bk.referenceCode.toLowerCase().includes(searchQuery.toLowerCase())
                    )
                    .map((bk) => {
                      const matchedClass = privateClasses.find((c) => c.id === bk.classId);
                      const resolvedPhone = bk.instructorPhone || matchedClass?.instructorPhone;

                      return (
                        <div
                          key={bk.id}
                          className="p-5 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between space-y-4 text-left"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[11px] font-bold text-[#f59e0b]">
                                    {bk.referenceCode}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-semibold text-slate-300">
                                    {bk.planType === 'monthly' ? 'Monthly Subscription' : `${bk.selectedDays.length} Day(s)/Wk`}
                                  </span>
                                </div>
                                <h4 className="text-sm font-extrabold text-white mt-1">
                                  {bk.studentName}
                                </h4>
                                <p className="text-[11px] text-slate-400">
                                  {bk.studentEmail} {bk.studentRole ? `· ${bk.studentRole}` : ''}
                                </p>
                              </div>

                              <span
                                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase shrink-0 ${
                                  bk.status === 'Scheduled'
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                    : bk.status === 'Instructor Notified'
                                    ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                                    : bk.status === 'Completed'
                                    ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                                    : bk.status === 'Declined'
                                    ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                }`}
                              >
                                {bk.status}
                              </span>
                            </div>

                            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                                <span className="truncate">{bk.classTitle}</span>
                                <span className="text-[#f59e0b] font-mono shrink-0">
                                  {formatMoney(bk.amountNGN, appCurrency, bk.amountUSD)}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400">
                                Instructor: <span className="text-slate-200 font-semibold">{bk.instructorName}</span>
                                {resolvedPhone ? ` · ${resolvedPhone}` : ''}
                              </p>
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-xs">
                              <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                                <span className="text-[10px] text-slate-500 block">Selected Days</span>
                                <span className="font-semibold text-slate-200 text-[11px]">
                                  {bk.selectedDays.join(', ')}
                                </span>
                              </div>
                              <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                                <span className="text-[10px] text-slate-500 block">Time Window</span>
                                <span className="font-semibold text-slate-200 text-[11px]">
                                  {formatTime12h(bk.selectedTimeSlot)}
                                </span>
                              </div>
                              <div className="p-2 rounded-xl bg-slate-900/40 border border-slate-800/60">
                                <span className="text-[10px] text-slate-500 block">Start Date</span>
                                <span className="font-mono font-bold text-[#f59e0b] text-[11px]">
                                  {bk.startDate}
                                </span>
                              </div>
                            </div>

                            {bk.notes && (
                              <div className="p-2.5 rounded-xl bg-slate-900/40 border border-slate-800/60 text-xs text-slate-300">
                                <strong className="text-[10px] text-slate-500 uppercase block mb-0.5">
                                  Student Notes & Goals
                                </strong>
                                <p className="line-clamp-3">{bk.notes}</p>
                              </div>
                            )}

                            {/* Dual Instructor Notification Panel */}
                            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Notify Instructor ({bk.instructorName})
                                </span>
                                {bk.sharedWithInstructor && (
                                  <span className="text-[10px] font-bold text-emerald-400">
                                    In-App Notified
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await notifyInstructorOfPrivateBooking(bk);
                                    if (res.success) {
                                      if (bk.status === 'New Request') {
                                        await updatePrivateClassBookingStatus(
                                          bk.id,
                                          'Instructor Notified',
                                          undefined,
                                          undefined,
                                          bk.studentId,
                                          bk.classTitle,
                                          bk.referenceCode
                                        );
                                      }
                                      triggerSuccess(`Sent private class request ${bk.referenceCode} to ${bk.instructorName}'s profile!`);
                                    }
                                  }}
                                  className={`h-9 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                    bk.sharedWithInstructor
                                      ? 'bg-emerald-950/60 border border-emerald-700/50 text-emerald-300'
                                      : 'bg-[#002147] hover:bg-[#0b3161] border border-blue-800/40 text-white'
                                  }`}
                                >
                                  <Bell className="w-3.5 h-3.5" />
                                  <span>{bk.sharedWithInstructor ? 'Resend Profile Alert' : 'Send to Profile'}</span>
                                </button>

                                <a
                                  href={buildInstructorWhatsappHref(
                                    resolvedPhone,
                                    `Hello ${bk.instructorName}, StudiRad Admin here. New Private Class booking (${bk.referenceCode}): Student ${bk.studentName} (${bk.studentEmail}) booked "${bk.classTitle}" (${bk.planType === 'monthly' ? 'Monthly Subscription' : 'Custom Days'}: ${bk.selectedDays.join(', ')} at ${formatTime12h(bk.selectedTimeSlot)}, starting ${bk.startDate}). Please confirm availability in your Instructor Studio.`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-9 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WhatsApp Instructor</span>
                                </a>
                              </div>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
                            <span className="text-[10px] text-slate-500">
                              {bk.createdAt ? formatDateTime12h(bk.createdAt) : 'Recently'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPcBookingForStatus(bk);
                                setPcBookingStatusInput(bk.status);
                                setPcBookingMeetingInput(
                                  bk.meetingLink || `https://meet.studirad.org/room/${bk.referenceCode.toLowerCase()}`
                                );
                                setPcBookingFeedbackInput(bk.adminFeedback || '');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Update Status & Link
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {privateClasses
                  .filter(
                    (pc) =>
                      !searchQuery.trim() ||
                      pc.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      pc.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      pc.instructorName.toLowerCase().includes(searchQuery.toLowerCase())
                  )
                  .map((pc) => (
                    <div
                      key={pc.id}
                      className="p-4 rounded-2xl bg-[#121824] border border-slate-800 flex flex-col justify-between space-y-3 hover:border-slate-700 transition-all text-left"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-bold text-[#f59e0b]">
                            {pc.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              pc.status === 'published'
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {pc.status === 'published' ? 'Live' : 'Pending Approval'}
                          </span>
                        </div>

                        <h4 className="text-sm font-extrabold text-white line-clamp-2">{pc.title}</h4>
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>{pc.instructorName}</span>
                          {(() => {
                            const rSummary = ratingsMap[`private_class_${pc.id}`];
                            return rSummary && rSummary.count > 0 ? (
                              <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                                <Star className="w-3 h-3 fill-amber-400" />
                                <span>{rSummary.average.toFixed(1)} ({rSummary.count})</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-500">New</span>
                            );
                          })()}
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-2">{pc.overview}</p>

                        <div className="flex flex-wrap gap-1">
                          {pc.daysAvailable.map((d) => (
                            <span
                              key={d}
                              className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-slate-300"
                            >
                              {d}
                            </span>
                          ))}
                          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-[#f59e0b] font-bold">
                            {pc.durationMinutes} min
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between text-xs">
                          <span>
                            <strong className="text-[#f59e0b] font-mono">
                              {formatMoney(pc.chargePerHourNGN, appCurrency, pc.chargePerHourUSD)}
                            </strong>
                            <span className="text-[10px] text-slate-500"> /hr</span>
                          </span>
                          <span>
                            <strong className="text-emerald-400 font-mono">
                              {formatMoney(pc.monthlyChargeNGN, appCurrency, pc.monthlyChargeUSD)}
                            </strong>
                            <span className="text-[10px] text-slate-500"> /mo</span>
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPlayingPromiseVideo({
                                title: pc.title,
                                instructorName: pc.instructorName,
                                url: pc.introVideoUrl || '',
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[#f59e0b] border border-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Watch tutor promise video before approving"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Watch Video</span>
                          </button>
                          {pc.status === 'pending_approval' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await approvePrivateClassByAdmin(pc.id, pc.creatorId, pc.title);
                                if (res.success) {
                                  triggerSuccess(`Private class "${pc.title}" approved and published!`);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-500 truncate max-w-[100px]">
                              {pc.academicExperience}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPrivateClassForm({
                                id: pc.id,
                                title: pc.title,
                                category: pc.category,
                                level: pc.level,
                                image: normalizeCustomImageInput(pc.image),
                                daysAvailable: pc.daysAvailable.slice(0, 3),
                                timeSlots: (pc.timeSlots || ['5:00 PM - 7:00 PM WAT']).map((s) => formatTime12h(s)),
                                durationMinutes: Math.min(120, Math.max(30, pc.durationMinutes || 60)),
                                overview: pc.overview,
                                introVideoUrl: pc.introVideoUrl || '',
                                instructorName: pc.instructorName,
                                instructorRole: pc.instructorRole || 'Clinical Educator',
                                academicExperience: pc.academicExperience,
                                instructorBio: pc.instructorBio,
                                rating: pc.rating || 0,
                                instructorPhone: pc.instructorPhone || '',
                                chargePerHourNGN: pc.chargePerHourNGN,
                                chargePerHourUSD: pc.chargePerHourUSD,
                                monthlyChargeNGN: pc.monthlyChargeNGN,
                                monthlyChargeUSD: pc.monthlyChargeUSD,
                                status: pc.status === 'pending_approval' ? 'pending_approval' : 'published',
                              });
                              setPcSlotDraft('');
                              setPcTermsAccepted(true);
                              setIsPrivateClassModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                            title="Edit Private Class"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setItemToDelete({
                                type: 'private_classes',
                                id: pc.id,
                                title: pc.title,
                              })
                            }
                            className="p-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 text-red-400 cursor-pointer"
                            title="Delete Private Class"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ---------------------------------------------------- */}
      {/* MODAL 1: COMPREHENSIVE COURSE BUILDER MODAL */}
      {/* ---------------------------------------------------- */}
      {isCourseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-5 bg-black/85 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-3xl bg-[#121824] border border-slate-800 rounded-3xl shadow-2xl text-left my-auto animate-scaleIn max-h-[calc(100dvh-1.25rem)] flex flex-col overflow-hidden">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0 bg-[#121824]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#f59e0b]/10 flex items-center justify-center text-[#f59e0b] shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    {courseForm.id ? 'Edit Clinical Course' : 'Create & Push Clinical Course'}
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Embed in-app YouTube video lectures, modules, handouts, and quiz
                  </span>
                </div>
              </div>
              <button
                onClick={() => setIsCourseModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Builder Sub-Navigation Tabs */}
            <div className="px-6 py-2.5 border-b border-slate-800/80 bg-slate-900/50 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar shrink-0">
              <button
                type="button"
                onClick={() => setCourseModalTab('basics')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  courseModalTab === 'basics'
                    ? 'bg-[#f59e0b] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white bg-slate-900/60'
                }`}
              >
                <Info className="w-3.5 h-3.5" />
                <span>1. Basics & Info</span>
              </button>

              <button
                type="button"
                onClick={() => setCourseModalTab('curriculum')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  courseModalTab === 'curriculum'
                    ? 'bg-[#f59e0b] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white bg-slate-900/60'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span>2. Video & Modules ({courseForm.modules.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setCourseModalTab('materials')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  courseModalTab === 'materials'
                    ? 'bg-[#f59e0b] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white bg-slate-900/60'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>3. Materials & Links ({courseForm.materials.length + courseForm.links.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (courseForm.modules.length > 0 && quizTargetModuleId === 'course') {
                    setQuizTargetModuleId(courseForm.modules[0].id);
                  }
                  setCourseModalTab('quiz');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  courseModalTab === 'quiz'
                    ? 'bg-[#f59e0b] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white bg-slate-900/60'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>4. Module Quizzes ({totalCourseQuizCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setCourseModalTab('availability')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  courseModalTab === 'availability'
                    ? 'bg-[#f59e0b] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white bg-slate-900/60'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>5. Private Tutoring {courseForm.availableToTutor ? '(Enabled)' : '(Disabled)'}</span>
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form id="course-builder-form" onSubmit={handleSaveCourse} className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs no-scrollbar">
              
              {/* TAB 1: BASICS & INFO */}
              {courseModalTab === 'basics' && (
                <div className="space-y-3.5 animate-fadeIn">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Course Title *</label>
                    <input
                      type="text"
                      required
                      value={courseForm.title}
                      onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                      placeholder="e.g. Chest Radiography Mastery: Silhouette Signs & Pathology"
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Course Category *</label>
                      <select
                        value={courseForm.category}
                        onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      >
                        {COURSE_CATEGORIES_LIST.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Modality *</label>
                      <select
                        value={courseForm.modality}
                        onChange={(e) => {
                          const nextMod = e.target.value as ClinicalModality;
                          setCourseForm((prev) => ({
                            ...prev,
                            modality: nextMod,
                          }));
                        }}
                        className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      >
                        <option value="xray">Conventional Radiography / X-ray</option>
                        <option value="ct">Computed Tomography (CT)</option>
                        <option value="mri">Magnetic Resonance (MRI)</option>
                        <option value="ultrasound">Ultrasound & Sonography</option>
                        <option value="anatomy">Anatomy & Physiology</option>
                        <option value="hospital_practice">Patient Care / Governance</option>
                        <option value="rad_physics">Radiation Physics / General</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Duration & Schedule</label>
                      <input
                        type="text"
                        value={courseForm.duration}
                        onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
                        placeholder="e.g. 4 Weeks · 2 hrs/week"
                        className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Instructor Name *</label>
                      <input
                        type="text"
                        required
                        value={courseForm.instructor}
                        onChange={(e) => setCourseForm({ ...courseForm, instructor: e.target.value })}
                        placeholder="e.g. Dr. Marcus Thorne"
                        className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Course Tag</label>
                      <input
                        type="text"
                        value={courseForm.cpdCredits}
                        onChange={(e) => setCourseForm({ ...courseForm, cpdCredits: e.target.value })}
                        placeholder="e.g. Clinical Mastery"
                        className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Price Label</label>
                      <input
                        type="text"
                        value={courseForm.price}
                        onChange={(e) => setCourseForm({ ...courseForm, price: e.target.value })}
                        placeholder="Free with Membership"
                        className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                    </div>

                    <div className="pt-4 flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="isFreeCourse"
                        checked={courseForm.isFree}
                        onChange={(e) => setCourseForm({ ...courseForm, isFree: e.target.checked })}
                        className="w-4 h-4 rounded text-[#f59e0b] bg-slate-900 border-slate-700 focus:ring-0"
                      />
                      <label htmlFor="isFreeCourse" className="font-semibold text-slate-300 cursor-pointer">
                        Free for Members
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Overview & Key Learning Outcomes</label>
                    <textarea
                      rows={3}
                      value={courseForm.overview}
                      onChange={(e) => setCourseForm({ ...courseForm, overview: e.target.value })}
                      placeholder="Comprehensive overview of topics, anatomy, and clinical patterns covered..."
                      className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                    />
                  </div>

                  {/* Course Cover Image (Custom Upload or Default) */}
                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-white flex items-center gap-1.5">
                        <ImageIcon className="w-4 h-4 text-[#f59e0b]" />
                        <span>Course Cover Image (Custom or Default)</span>
                      </label>
                      {courseForm.image ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          Custom Image Applied
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                          Using Modality Default
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-3">
                      {/* Thumbnail Preview */}
                      <div className="relative w-full sm:w-40 aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-800 shrink-0">
                        <img
                          src={courseForm.image || (courseForm.modality === 'ct' ? classesImg : courseForm.modality === 'ultrasound' ? careersImg : radiographyImg)}
                          alt="Course cover preview"
                          className="w-full h-full object-cover"
                        />
                        {courseForm.image && (
                          <button
                            type="button"
                            onClick={() => setCourseForm({ ...courseForm, image: '' })}
                            className="absolute top-1 right-1 p-1 rounded-full bg-red-600 hover:bg-red-700 text-white shadow-xs cursor-pointer"
                            title="Revert to default image"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Upload / Paste Options */}
                      <div className="flex-1 w-full space-y-2">
                        <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-slate-700 hover:border-[#f59e0b] bg-slate-950/60 hover:bg-slate-950 text-slate-300 text-xs font-semibold cursor-pointer transition-colors">
                          {isUploadingCourseImg ? (
                            <Loader2 className="w-4 h-4 animate-spin text-[#f59e0b]" />
                          ) : (
                            <Upload className="w-4 h-4 text-[#f59e0b]" />
                          )}
                          <span>{isUploadingCourseImg ? 'Uploading image from device...' : 'Upload or drop image from local device'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isUploadingCourseImg}
                            onChange={async (e) => {
                              const inputEl = e.target;
                              const file = inputEl.files?.[0];
                              if (!file) return;
                              setCourseImgUploadError(null);
                              setIsUploadingCourseImg(true);
                              try {
                                const url = await uploadFileToCloudinary(file, 'course_covers');
                                if (url) {
                                  setCourseForm((prev) => ({ ...prev, image: url }));
                                  triggerSuccess('Course cover image uploaded! Click Save/Push to apply.');
                                } else {
                                  setCourseImgUploadError('Upload returned an empty URL. Please try again.');
                                }
                              } catch (err: any) {
                                setCourseImgUploadError(err?.message || 'Could not upload cover image.');
                              } finally {
                                setIsUploadingCourseImg(false);
                                inputEl.value = '';
                              }
                            }}
                          />
                        </label>

                        <input
                          type="text"
                          value={courseForm.image}
                          onChange={(e) => {
                            setCourseImgUploadError(null);
                            setCourseForm({ ...courseForm, image: e.target.value });
                          }}
                          placeholder="Or paste image URL: https://..."
                          className="w-full h-8 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                        />
                        {courseImgUploadError && (
                          <p className="text-[11px] font-semibold text-rose-400">{courseImgUploadError}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CURRICULUM, VIDEO MODULES, LESSONS & MODULE QUIZZES */}
              {courseModalTab === 'curriculum' && (
                <div className="space-y-4 animate-fadeIn">
                  {/* Optional Fallback / Intro Course Video Link */}
                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <label className="font-bold text-white flex items-center gap-1.5">
                          <Tv className="w-4 h-4 text-[#f59e0b]" />
                          <span>Course Intro / Fallback Video (Optional)</span>
                        </label>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Used if a module has no video link of its own. Add individual video links as modules below.
                        </p>
                      </div>
                      {courseForm.videoUrl && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                          isPlayableVideoUrl(courseForm.videoUrl)
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-400'
                        }`}>
                          {isPlayableVideoUrl(courseForm.videoUrl) ? 'Valid Link' : 'Invalid Link'}
                        </span>
                      )}
                    </div>

                    <input
                      type="text"
                      value={courseForm.videoUrl}
                      onChange={(e) => setCourseForm({ ...courseForm, videoUrl: e.target.value })}
                      placeholder="Optional YouTube or Google Drive link: https://youtube.com/... or https://drive.google.com/file/d/..."
                      className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                    />

                    {courseForm.videoUrl && isPlayableVideoUrl(courseForm.videoUrl) && (
                      <div className="pt-1">
                        <span className="text-[11px] text-slate-400 block mb-1">In-App Live Preview:</span>
                        <div className="w-full max-w-sm aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black">
                          <iframe
                            className="w-full h-full border-0"
                            src={getVideoEmbedUrl(courseForm.videoUrl) || ''}
                            title="Video Preview"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modules Builder */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-white flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-[#f59e0b]" />
                          <span>Video Modules ({courseForm.modules.length})</span>
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          Add as many video links as needed — each acts as a module with optional lessons and its own dedicated quiz.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBulkModuleLinks((prev) => !prev)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <ListPlus className="w-3.5 h-3.5 text-[#f59e0b]" />
                        <span>{showBulkModuleLinks ? 'Hide Bulk Add' : 'Bulk Add Links'}</span>
                      </button>
                    </div>

                    {/* Bulk Add Video Links Panel */}
                    {showBulkModuleLinks && (
                      <div className="p-3.5 rounded-2xl bg-slate-900 border border-[#f59e0b]/40 space-y-2.5">
                        <div>
                          <span className="text-xs font-bold text-[#f59e0b] block">
                            Paste Multiple Video Links (1 per line)
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Format: <span className="text-slate-200">Module Title | https://youtube.com/...</span> or paste URLs directly to auto-number them.
                          </span>
                        </div>
                        <textarea
                          rows={4}
                          value={bulkModuleLinksText}
                          onChange={(e) => setBulkModuleLinksText(e.target.value)}
                          placeholder={`Module 1: Anatomy Overview | https://youtu.be/...\nModule 2: Patient Positioning | https://drive.google.com/file/d/...\nhttps://youtu.be/...`}
                          className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowBulkModuleLinks(false);
                              setBulkModuleLinksText('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const lines = bulkModuleLinksText
                                .split('\n')
                                .map((l) => l.trim())
                                .filter(Boolean);
                              if (lines.length === 0) return;
                              const startIndex = courseForm.modules.length;
                              const newMods: CourseModule[] = lines.map((line, i) => {
                                const pipeIdx = line.indexOf('|');
                                let title = `Module ${startIndex + i + 1}`;
                                let url = line;
                                if (pipeIdx !== -1) {
                                  const rawTitle = line.slice(0, pipeIdx).trim();
                                  const rawUrl = line.slice(pipeIdx + 1).trim();
                                  if (rawTitle) title = rawTitle;
                                  url = rawUrl;
                                }
                                return {
                                  id: `mod_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
                                  title,
                                  videoUrl: url,
                                  duration: '',
                                  quiz: [],
                                  lessons: [],
                                };
                              });
                              setCourseForm({
                                ...courseForm,
                                modules: [...courseForm.modules, ...newMods],
                              });
                              if (quizTargetModuleId === 'course' && newMods[0]) {
                                setQuizTargetModuleId(newMods[0].id);
                              }
                              setBulkModuleLinksText('');
                              setShowBulkModuleLinks(false);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Create Video Modules</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Single Add Video Module Form */}
                    <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                      <span className="text-[11px] font-bold text-slate-300 block">
                        Add a Video Module
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          value={newSectionTitle}
                          onChange={(e) => setNewSectionTitle(e.target.value)}
                          placeholder={`Module ${courseForm.modules.length + 1}: Title *`}
                          className="sm:col-span-3 h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                        />
                        <input
                          type="text"
                          value={newSectionDuration}
                          onChange={(e) => setNewSectionDuration(e.target.value)}
                          placeholder="Duration (e.g. 25 min)"
                          className="h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div className="relative flex-1">
                          <input
                            type="text"
                            value={newSectionVideoUrl}
                            onChange={(e) => setNewSectionVideoUrl(e.target.value)}
                            placeholder="Module Video Link (YouTube or Google Drive URL)"
                            className="w-full h-9 px-3 pr-20 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                          />
                          {newSectionVideoUrl.trim() && (
                            <span className={`absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              isPlayableVideoUrl(newSectionVideoUrl)
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-rose-500/15 text-rose-400'
                            }`}>
                              {isPlayableVideoUrl(newSectionVideoUrl) ? 'Valid' : 'Invalid'}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const title = newSectionTitle.trim() || `Module ${courseForm.modules.length + 1}`;
                            if (!newSectionTitle.trim() && !newSectionVideoUrl.trim()) return;
                            const newMod: CourseModule = {
                              id: `mod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                              title,
                              videoUrl: newSectionVideoUrl.trim(),
                              duration: newSectionDuration.trim(),
                              quiz: [],
                              lessons: [],
                            };
                            setCourseForm({
                              ...courseForm,
                              modules: [...courseForm.modules, newMod],
                            });
                            if (quizTargetModuleId === 'course') {
                              setQuizTargetModuleId(newMod.id);
                            }
                            setNewSectionTitle('');
                            setNewSectionVideoUrl('');
                            setNewSectionDuration('');
                          }}
                          className="px-4 h-9 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Video Module</span>
                        </button>
                      </div>
                    </div>

                    {/* Existing Modules List */}
                    <div className="space-y-3 pt-1">
                      {courseForm.modules.length === 0 ? (
                        <div className="p-6 rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 text-center space-y-1">
                          <Video className="w-6 h-6 text-slate-600 mx-auto" />
                          <p className="text-xs font-semibold text-slate-400">
                            No video modules added yet.
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Add each video link as a module above, then attach optional lessons and a dedicated quiz to each module.
                          </p>
                        </div>
                      ) : (
                        courseForm.modules.map((module, mIdx) => {
                          const moduleQuizCount = Array.isArray(module.quiz) ? module.quiz.length : 0;
                          const hasValidModVideo = Boolean(module.videoUrl && isPlayableVideoUrl(module.videoUrl));
                          const isPreviewOpen = previewModuleId === module.id;
                          const isQuizOpen = activeSectionIdForQuiz === module.id;
                          const isLessonOpen = activeSectionIdForLesson === module.id;

                          return (
                            <div
                              key={module.id || mIdx}
                              className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3"
                            >
                              {/* Module Header */}
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="w-6 h-6 rounded-lg bg-[#f59e0b]/20 text-[#f59e0b] text-[11px] font-bold flex items-center justify-center shrink-0">
                                    {mIdx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={module.title}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setCourseForm({
                                        ...courseForm,
                                        modules: courseForm.modules.map((m) =>
                                          m.id === module.id ? { ...m, title: val } : m
                                        ),
                                      });
                                    }}
                                    placeholder="Module title"
                                    className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg bg-slate-950/70 border border-slate-800 focus:border-[#f59e0b] text-white font-bold text-xs focus:outline-none"
                                  />
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveSectionIdForQuiz(isQuizOpen ? null : module.id);
                                      setActiveSectionIdForLesson(null);
                                      setNewQuizDraft({
                                        question: '',
                                        options: ['', '', '', ''],
                                        correctAnswerIndex: 0,
                                        explanation: '',
                                      });
                                    }}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                                      isQuizOpen
                                        ? 'bg-amber-500 text-white'
                                        : moduleQuizCount > 0
                                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                    }`}
                                  >
                                    <HelpCircle className="w-3 h-3" />
                                    <span>Quiz ({moduleQuizCount})</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveSectionIdForLesson(isLessonOpen ? null : module.id);
                                      setActiveSectionIdForQuiz(null);
                                    }}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                                      isLessonOpen
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                    }`}
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Lesson ({module.lessons.length})</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const remaining = courseForm.modules.filter((m) => m.id !== module.id);
                                      setCourseForm({ ...courseForm, modules: remaining });
                                      if (quizTargetModuleId === module.id) {
                                        setQuizTargetModuleId(remaining[0]?.id || 'course');
                                      }
                                      if (activeSectionIdForQuiz === module.id) setActiveSectionIdForQuiz(null);
                                      if (activeSectionIdForLesson === module.id) setActiveSectionIdForLesson(null);
                                      if (previewModuleId === module.id) setPreviewModuleId(null);
                                    }}
                                    className="p-1.5 rounded-lg hover:bg-red-950/40 text-red-400 cursor-pointer"
                                    title="Delete Module"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Module Video URL & Duration Row */}
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pl-0 sm:pl-8">
                                <div className="sm:col-span-3 relative flex items-center gap-1.5">
                                  <div className="relative flex-1">
                                    <Tv className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                      type="text"
                                      value={module.videoUrl || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setCourseForm({
                                          ...courseForm,
                                          modules: courseForm.modules.map((m) =>
                                            m.id === module.id ? { ...m, videoUrl: val } : m
                                          ),
                                        });
                                      }}
                                      placeholder="Module video URL (YouTube or Google Drive)"
                                      className="w-full h-8 pl-8 pr-16 rounded-lg bg-slate-950 border border-slate-800 focus:border-[#f59e0b] text-slate-200 text-[11px] focus:outline-none"
                                    />
                                    {module.videoUrl?.trim() && (
                                      <span className={`absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                        hasValidModVideo
                                          ? 'bg-emerald-500/15 text-emerald-400'
                                          : 'bg-rose-500/15 text-rose-400'
                                      }`}>
                                        {hasValidModVideo ? 'Valid' : 'Invalid'}
                                      </span>
                                    )}
                                  </div>
                                  {hasValidModVideo && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewModuleId(isPreviewOpen ? null : module.id)}
                                      className="px-2 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                                      title="Preview Module Video"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span className="hidden sm:inline">{isPreviewOpen ? 'Hide' : 'Preview'}</span>
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={module.duration || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setCourseForm({
                                      ...courseForm,
                                      modules: courseForm.modules.map((m) =>
                                        m.id === module.id ? { ...m, duration: val } : m
                                      ),
                                    });
                                  }}
                                  placeholder="Duration (e.g. 20 min)"
                                  className="h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-800 focus:border-[#f59e0b] text-slate-200 text-[11px] focus:outline-none"
                                />
                              </div>

                              {/* Optional Inline Module Video Preview */}
                              {isPreviewOpen && hasValidModVideo && (
                                <div className="pl-0 sm:pl-8">
                                  <div className="w-full max-w-sm aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black">
                                    <iframe
                                      className="w-full h-full border-0"
                                      src={getVideoEmbedUrl(module.videoUrl || '') || ''}
                                      title={`${module.title} preview`}
                                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                      allowFullScreen
                                    />
                                  </div>
                                </div>
                              )}

                              {/* Lessons inside Module */}
                              {module.lessons.length > 0 && (
                                <div className="space-y-1.5 pl-0 sm:pl-8">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                                    Lessons ({module.lessons.length})
                                  </span>
                                  {module.lessons.map((les, lIdx) => (
                                    <div
                                      key={les.id || lIdx}
                                      className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between text-[11px]"
                                    >
                                      <div className="flex items-center gap-2 truncate pr-2">
                                        <Play className="w-3 h-3 text-[#f59e0b] shrink-0" />
                                        <span className="font-semibold text-slate-200 truncate">{les.title}</span>
                                        <span className="text-slate-500 shrink-0">({les.duration})</span>
                                        {les.videoUrl && les.videoUrl !== module.videoUrl && (
                                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 shrink-0">
                                            Own Video
                                          </span>
                                        )}
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updatedModules = courseForm.modules.map((m) => {
                                            if (m.id !== module.id) return m;
                                            return {
                                              ...m,
                                              lessons: m.lessons.filter((l) => l.id !== les.id),
                                            };
                                          });
                                          setCourseForm({ ...courseForm, modules: updatedModules });
                                        }}
                                        className="p-1 hover:text-red-400 text-slate-500 cursor-pointer"
                                        title="Delete Lesson"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* New Lesson Form for this Module */}
                              {isLessonOpen && (
                                <div className="ml-0 sm:ml-8 p-3 rounded-xl bg-slate-950 border border-blue-500/30 space-y-2">
                                  <span className="font-bold text-[11px] text-blue-300 block">
                                    Add Lesson to {module.title}
                                  </span>

                                  <div className="grid grid-cols-3 gap-2">
                                    <input
                                      type="text"
                                      value={newLessonDraft.title}
                                      onChange={(e) => setNewLessonDraft({ ...newLessonDraft, title: e.target.value })}
                                      placeholder="Lesson Title *"
                                      className="col-span-2 h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                                    />
                                    <input
                                      type="text"
                                      value={newLessonDraft.duration}
                                      onChange={(e) => setNewLessonDraft({ ...newLessonDraft, duration: e.target.value })}
                                      placeholder="e.g. 20 min"
                                      className="h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                                    />
                                  </div>

                                  <input
                                    type="text"
                                    value={newLessonDraft.videoUrl}
                                    onChange={(e) => setNewLessonDraft({ ...newLessonDraft, videoUrl: e.target.value })}
                                    placeholder="Optional lesson video URL (leave blank to use this module's video link)"
                                    className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                                  />

                                  <div className="flex justify-end gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => setActiveSectionIdForLesson(null)}
                                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 text-[10px] font-semibold cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!newLessonDraft.title.trim()) return;
                                        const createdLesson: Lesson = {
                                          id: `les_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                          title: newLessonDraft.title.trim(),
                                          duration: newLessonDraft.duration || '20 min',
                                          videoUrl: newLessonDraft.videoUrl.trim() || module.videoUrl || courseForm.videoUrl,
                                          completed: false,
                                          type: 'video',
                                          summary: newLessonDraft.summary,
                                        };

                                        const updatedModules = courseForm.modules.map((m) => {
                                          if (m.id !== module.id) return m;
                                          return {
                                            ...m,
                                            lessons: [...m.lessons, createdLesson],
                                          };
                                        });

                                        setCourseForm({ ...courseForm, modules: updatedModules });
                                        setNewLessonDraft({ title: '', duration: '20 min', videoUrl: '', summary: '' });
                                        setActiveSectionIdForLesson(null);
                                      }}
                                      className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                                    >
                                      Save Lesson
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Inline Dedicated Module Quiz Builder */}
                              {isQuizOpen && (
                                <div className="ml-0 sm:ml-8 p-3.5 rounded-xl bg-slate-950 border border-amber-500/35 space-y-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <div>
                                      <span className="font-bold text-[11px] text-amber-400 flex items-center gap-1.5">
                                        <HelpCircle className="w-3.5 h-3.5" />
                                        <span>Dedicated Quiz for {module.title}</span>
                                      </span>
                                      <span className="text-[10px] text-slate-400">
                                        Learners take these questions when completing this module.
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setQuizTargetModuleId(module.id);
                                        setCourseModalTab('quiz');
                                      }}
                                      className="text-[10px] font-bold text-slate-300 hover:text-amber-400 underline cursor-pointer shrink-0"
                                    >
                                      Open in Quiz Tab
                                    </button>
                                  </div>

                                  <div className="space-y-2">
                                    <textarea
                                      rows={2}
                                      value={newQuizDraft.question}
                                      onChange={(e) => setNewQuizDraft({ ...newQuizDraft, question: e.target.value })}
                                      placeholder="Question prompt for this module *"
                                      className="w-full p-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                                    />
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                      {newQuizDraft.options.map((opt, optIdx) => (
                                        <div key={optIdx} className="flex items-center gap-1.5">
                                          <input
                                            type="radio"
                                            name={`modCorrect_${module.id}`}
                                            checked={newQuizDraft.correctAnswerIndex === optIdx}
                                            onChange={() => setNewQuizDraft({ ...newQuizDraft, correctAnswerIndex: optIdx })}
                                            className="w-3.5 h-3.5 text-[#f59e0b] bg-slate-900 border-slate-700 cursor-pointer"
                                          />
                                          <input
                                            type="text"
                                            value={opt}
                                            onChange={(e) => {
                                              const nextOpts = [...newQuizDraft.options] as [string, string, string, string];
                                              nextOpts[optIdx] = e.target.value;
                                              setNewQuizDraft({ ...newQuizDraft, options: nextOpts });
                                            }}
                                            placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                                            className="flex-1 h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                                          />
                                        </div>
                                      ))}
                                    </div>
                                    <input
                                      type="text"
                                      value={newQuizDraft.explanation}
                                      onChange={(e) => setNewQuizDraft({ ...newQuizDraft, explanation: e.target.value })}
                                      placeholder="Clinical rationale / explanation (optional)"
                                      className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                                    />
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setActiveSectionIdForQuiz(null)}
                                        className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 text-[10px] font-semibold cursor-pointer"
                                      >
                                        Done
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!newQuizDraft.question.trim() || newQuizDraft.options.some((o) => !o.trim())) return;
                                          const qItem: CourseQuizQuestion = {
                                            id: `quiz_q_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                            question: newQuizDraft.question.trim(),
                                            options: newQuizDraft.options.map((o) => o.trim()),
                                            correctAnswerIndex: newQuizDraft.correctAnswerIndex,
                                            explanation: newQuizDraft.explanation.trim(),
                                          };
                                          setCourseForm({
                                            ...courseForm,
                                            modules: courseForm.modules.map((m) =>
                                              m.id === module.id
                                                ? { ...m, quiz: [...(Array.isArray(m.quiz) ? m.quiz : []), qItem] }
                                                : m
                                            ),
                                          });
                                          setNewQuizDraft({
                                            question: '',
                                            options: ['', '', '', ''],
                                            correctAnswerIndex: 0,
                                            explanation: '',
                                          });
                                        }}
                                        className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3" />
                                        <span>Add Question</span>
                                      </button>
                                    </div>
                                  </div>

                                  {moduleQuizCount > 0 && (
                                    <div className="space-y-1.5 pt-2 border-t border-slate-800">
                                      {(module.quiz || []).map((q, qIdx) => (
                                        <div
                                          key={q.id || qIdx}
                                          className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] space-y-1"
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            <span className="font-semibold text-white">
                                              {qIdx + 1}. {q.question}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setCourseForm({
                                                  ...courseForm,
                                                  modules: courseForm.modules.map((m) =>
                                                    m.id === module.id
                                                      ? { ...m, quiz: (m.quiz || []).filter((_, i) => i !== qIdx) }
                                                      : m
                                                  ),
                                                });
                                              }}
                                              className="p-0.5 hover:text-red-400 text-slate-500 cursor-pointer shrink-0"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </div>
                                          <div className="text-[10px] text-emerald-400 font-semibold">
                                            Correct: {String.fromCharCode(65 + q.correctAnswerIndex)}) {q.options[q.correctAnswerIndex]}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: ACCOMPANYING MATERIALS & REFERENCE LINKS */}
              {courseModalTab === 'materials' && (
                <div className="space-y-4 animate-fadeIn">
                  {/* Add Study Material Form */}
                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3.5">
                    <div>
                      <h4 className="font-bold text-white flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-blue-400" />
                        <span>Add Accompanying Study Material / Handout</span>
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Drag files from your local device, browse your computer, or paste a Google Drive / document link
                      </p>
                    </div>

                    {/* Drag-and-Drop / Local File Upload Zone */}
                    <div
                      tabIndex={0}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const files = Array.from(e.dataTransfer.files);
                        if (!files || files.length === 0) return;
                        setIsUploadingMaterialFile(true);
                        try {
                          for (const file of files) {
                            const url = await uploadFileToCloudinary(file, 'course_materials');
                            const ext = file.name.split('.').pop()?.toLowerCase() || '';
                            const detectedType: 'pdf' | 'doc' | 'video' | 'link' = 
                              ext === 'pdf' ? 'pdf' :
                              ['mp4', 'webm', 'mov'].includes(ext) ? 'video' :
                              ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'].includes(ext) ? 'doc' : 'pdf';
                            
                            const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
                            const newMat: CourseMaterialLink = {
                              id: `mat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                              title: cleanTitle,
                              url,
                              type: detectedType,
                            };
                            setCourseForm((prev) => ({
                              ...prev,
                              materials: [...prev.materials, newMat],
                            }));
                          }
                        } finally {
                          setIsUploadingMaterialFile(false);
                        }
                      }}
                      onPaste={async (e) => {
                        const items = Array.from(e.clipboardData?.items || []);
                        const fileItems = items.filter((item) => item.kind === 'file');
                        if (fileItems.length === 0) return;
                        e.preventDefault();
                        setIsUploadingMaterialFile(true);
                        try {
                          for (const item of fileItems) {
                            const file = item.getAsFile();
                            if (!file) continue;
                            const url = await uploadFileToCloudinary(file, 'course_materials');
                            const ext = file.name.split('.').pop()?.toLowerCase() || '';
                            const detectedType: 'pdf' | 'doc' | 'video' | 'link' = 
                              ext === 'pdf' ? 'pdf' :
                              ['mp4', 'webm', 'mov'].includes(ext) ? 'video' :
                              ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'].includes(ext) ? 'doc' : 'pdf';
                            
                            const cleanTitle = file.name.replace(/\.[^/.]+$/, '') || 'Pasted Resource';
                            const newMat: CourseMaterialLink = {
                              id: `mat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                              title: cleanTitle,
                              url,
                              type: detectedType,
                            };
                            setCourseForm((prev) => ({
                              ...prev,
                              materials: [...prev.materials, newMat],
                            }));
                          }
                        } finally {
                          setIsUploadingMaterialFile(false);
                        }
                      }}
                      className="p-4 rounded-2xl border-2 border-dashed border-slate-700 hover:border-[#f59e0b] focus:border-[#f59e0b] focus:outline-none bg-slate-950/60 hover:bg-slate-950 text-center space-y-1.5 transition-all cursor-pointer"
                    >
                      <label className="cursor-pointer block">
                        <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center mx-auto mb-1">
                          {isUploadingMaterialFile ? (
                            <Loader2 className="w-5 h-5 animate-spin text-[#f59e0b]" />
                          ) : (
                            <Upload className="w-5 h-5 text-blue-400" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-white block">
                          {isUploadingMaterialFile ? 'Uploading file from device...' : 'Drag & drop files from your computer, or click to browse'}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          PDF guides, PPTX slides, Word documents, or video clips
                        </span>
                        <input
                          type="file"
                          multiple
                          accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.mp4,.webm,.png,.jpg"
                          disabled={isUploadingMaterialFile}
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []);
                            if (files.length === 0) return;
                            setIsUploadingMaterialFile(true);
                            try {
                              for (const file of files) {
                                const url = await uploadFileToCloudinary(file, 'course_materials');
                                const ext = file.name.split('.').pop()?.toLowerCase() || '';
                                const detectedType: 'pdf' | 'doc' | 'video' | 'link' = 
                                  ext === 'pdf' ? 'pdf' :
                                  ['mp4', 'webm', 'mov'].includes(ext) ? 'video' :
                                  ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'].includes(ext) ? 'doc' : 'pdf';
                                
                                const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
                                const newMat: CourseMaterialLink = {
                                  id: `mat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                                  title: cleanTitle,
                                  url,
                                  type: detectedType,
                                };
                                setCourseForm((prev) => ({
                                  ...prev,
                                  materials: [...prev.materials, newMat],
                                }));
                              }
                            } finally {
                              setIsUploadingMaterialFile(false);
                            }
                          }}
                        />
                      </label>
                    </div>

                    <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-400 font-semibold">
                      <div className="flex-1 h-px bg-slate-800" />
                      <span>OR ADD BY LINK / URL</span>
                      <div className="flex-1 h-px bg-slate-800" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={newMaterialDraft.title}
                        onChange={(e) => setNewMaterialDraft({ ...newMaterialDraft, title: e.target.value })}
                        placeholder="Material Title (e.g. Artifacts Reference Guide)"
                        className="sm:col-span-2 h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                      <select
                        value={newMaterialDraft.type}
                        onChange={(e) => setNewMaterialDraft({ ...newMaterialDraft, type: e.target.value as any })}
                        className="h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      >
                        <option value="pdf">PDF Document</option>
                        <option value="doc">Word / Doc</option>
                        <option value="video">Lecture Clip</option>
                        <option value="link">Resource Link</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newMaterialDraft.url}
                        onChange={(e) => setNewMaterialDraft({ ...newMaterialDraft, url: e.target.value })}
                        placeholder="Document URL (e.g. Google Drive link, PDF URL)"
                        className="flex-1 h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newMaterialDraft.title.trim() || !newMaterialDraft.url.trim()) return;
                          const matItem: CourseMaterialLink = {
                            id: `mat_${Date.now()}`,
                            title: newMaterialDraft.title.trim(),
                            url: newMaterialDraft.url.trim(),
                            type: newMaterialDraft.type,
                          };
                          setCourseForm({
                            ...courseForm,
                            materials: [...courseForm.materials, matItem],
                          });
                          setNewMaterialDraft({ title: '', url: '', type: 'pdf' });
                        }}
                        className="px-3.5 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Material</span>
                      </button>
                    </div>

                    {/* Materials List */}
                    {courseForm.materials.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Added Materials ({courseForm.materials.length})
                        </span>
                        {courseForm.materials.map((mat) => (
                          <div
                            key={mat.id}
                            className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                              <span className="font-semibold text-white truncate">{mat.title}</span>
                              <span className="text-[10px] text-slate-500 uppercase">{mat.type}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setCourseForm({
                                  ...courseForm,
                                  materials: courseForm.materials.filter((m) => m.id !== mat.id),
                                });
                              }}
                              className="p-1 hover:text-red-400 text-slate-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Add External Reference Links Form */}
                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <div>
                      <h4 className="font-bold text-white flex items-center gap-1.5">
                        <LinkIcon className="w-4 h-4 text-emerald-400" />
                        <span>Add Accompanying Clinical Reference Links</span>
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Link external guidelines (NICE, Radiopaedia, WHO, etc.)
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newLinkDraft.title}
                        onChange={(e) => setNewLinkDraft({ ...newLinkDraft, title: e.target.value })}
                        placeholder="Link Label (e.g. Royal College Guidelines)"
                        className="w-1/2 h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                      <input
                        type="text"
                        value={newLinkDraft.url}
                        onChange={(e) => setNewLinkDraft({ ...newLinkDraft, url: e.target.value })}
                        placeholder="https://..."
                        className="flex-1 h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newLinkDraft.title.trim() || !newLinkDraft.url.trim()) return;
                          const linkItem: CourseMaterialLink = {
                            id: `link_${Date.now()}`,
                            title: newLinkDraft.title.trim(),
                            url: newLinkDraft.url.trim(),
                            type: 'link',
                          };
                          setCourseForm({
                            ...courseForm,
                            links: [...courseForm.links, linkItem],
                          });
                          setNewLinkDraft({ title: '', url: '' });
                        }}
                        className="px-3.5 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Link</span>
                      </button>
                    </div>

                    {/* Links List */}
                    {courseForm.links.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Added Reference Links ({courseForm.links.length})
                        </span>
                        {courseForm.links.map((link) => (
                          <div
                            key={link.id}
                            className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              <LinkIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span className="font-semibold text-white truncate">{link.title}</span>
                              <span className="text-[10px] text-slate-500 truncate">{link.url}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setCourseForm({
                                  ...courseForm,
                                  links: courseForm.links.filter((l) => l.id !== link.id),
                                });
                              }}
                              className="p-1 hover:text-red-400 text-slate-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: DEDICATED MODULE QUIZZES & COURSE QUIZ BUILDER */}
              {courseModalTab === 'quiz' && (
                <div className="space-y-4 animate-fadeIn">
                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <div>
                      <h4 className="font-bold text-white flex items-center gap-1.5">
                        <HelpCircle className="w-4 h-4 text-amber-400" />
                        <span>Add Dedicated Module Quiz Question (MCQ)</span>
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Select a module to assign this question directly to that module&apos;s quiz, or choose General Course-wide.
                      </p>
                    </div>

                    {/* Target Module Selector */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Assign Question To *
                      </label>
                      <select
                        value={
                          quizTargetModuleId !== 'course' &&
                          courseForm.modules.some((m) => m.id === quizTargetModuleId)
                            ? quizTargetModuleId
                            : 'course'
                        }
                        onChange={(e) => setQuizTargetModuleId(e.target.value)}
                        className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      >
                        {courseForm.modules.map((mod, idx) => (
                          <option key={mod.id} value={mod.id}>
                            Module {idx + 1}: {mod.title} ({Array.isArray(mod.quiz) ? mod.quiz.length : 0} Qs)
                          </option>
                        ))}
                        <option value="course">
                          General Course-wide Fallback ({courseForm.quiz.length} Qs)
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Question Prompt *
                      </label>
                      <textarea
                        rows={2}
                        value={newQuizDraft.question}
                        onChange={(e) => setNewQuizDraft({ ...newQuizDraft, question: e.target.value })}
                        placeholder="e.g. Which of the following artifact types is caused by total acoustic reflection at a soft tissue-gas interface?"
                        className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[11px] font-semibold text-slate-300">
                        4 Multiple Choice Options (Select radio for correct answer) *
                      </label>
                      {newQuizDraft.options.map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="correctOpt"
                            checked={newQuizDraft.correctAnswerIndex === optIdx}
                            onChange={() => setNewQuizDraft({ ...newQuizDraft, correctAnswerIndex: optIdx })}
                            className="w-4 h-4 text-[#f59e0b] bg-slate-900 border-slate-700 focus:ring-0 cursor-pointer"
                          />
                          <span className="text-[11px] font-bold text-slate-400 w-4">
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const updatedOpts = [...newQuizDraft.options] as [string, string, string, string];
                              updatedOpts[optIdx] = e.target.value;
                              setNewQuizDraft({ ...newQuizDraft, options: updatedOpts });
                            }}
                            placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                            className="flex-1 h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                          />
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Clinical Rationale / Explanation
                      </label>
                      <input
                        type="text"
                        value={newQuizDraft.explanation}
                        onChange={(e) => setNewQuizDraft({ ...newQuizDraft, explanation: e.target.value })}
                        placeholder="e.g. Reverberation occurs when acoustic impedance mismatch between soft tissue and gas creates multiple echoes..."
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                      />
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!newQuizDraft.question.trim() || newQuizDraft.options.some((o) => !o.trim())) return;
                          const questionItem: CourseQuizQuestion = {
                            id: `quiz_q_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                            question: newQuizDraft.question.trim(),
                            options: newQuizDraft.options.map((o) => o.trim()),
                            correctAnswerIndex: newQuizDraft.correctAnswerIndex,
                            explanation: newQuizDraft.explanation.trim(),
                          };

                          const targetExists = courseForm.modules.some((m) => m.id === quizTargetModuleId);
                          if (targetExists) {
                            setCourseForm({
                              ...courseForm,
                              modules: courseForm.modules.map((m) =>
                                m.id === quizTargetModuleId
                                  ? { ...m, quiz: [...(Array.isArray(m.quiz) ? m.quiz : []), questionItem] }
                                  : m
                              ),
                            });
                          } else {
                            setCourseForm({
                              ...courseForm,
                              quiz: [...courseForm.quiz, questionItem],
                            });
                          }

                          setNewQuizDraft({
                            question: '',
                            options: ['', '', '', ''],
                            correctAnswerIndex: 0,
                            explanation: '',
                          });
                        }}
                        className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {courseForm.modules.some((m) => m.id === quizTargetModuleId)
                            ? 'Add Question to Module'
                            : 'Add Course-wide Question'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Grouped Module Quizzes List */}
                  {courseForm.modules.map((mod, mIdx) => {
                    const modQuiz = Array.isArray(mod.quiz) ? mod.quiz : [];
                    return (
                      <div key={mod.id} className="space-y-2 p-3.5 rounded-2xl bg-slate-900/50 border border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white flex items-center gap-2 truncate">
                            <span className="w-5 h-5 rounded-md bg-amber-500/20 text-amber-400 text-[10px] font-bold flex items-center justify-center shrink-0">
                              {mIdx + 1}
                            </span>
                            <span className="truncate">{mod.title}</span>
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                            modQuiz.length > 0
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-slate-800 text-slate-500'
                          }`}>
                            {modQuiz.length} {modQuiz.length === 1 ? 'Question' : 'Questions'}
                          </span>
                        </div>

                        {modQuiz.length === 0 ? (
                          <p className="text-[11px] text-slate-500 pl-7">
                            No quiz questions added for this module yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5 pl-0 sm:pl-7">
                            {modQuiz.map((q, idx) => (
                              <div
                                key={q.id || idx}
                                className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1 text-xs"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-semibold text-white">
                                    {idx + 1}. {q.question}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCourseForm({
                                        ...courseForm,
                                        modules: courseForm.modules.map((m) =>
                                          m.id === mod.id
                                            ? { ...m, quiz: (m.quiz || []).filter((_, i) => i !== idx) }
                                            : m
                                        ),
                                      });
                                    }}
                                    className="p-1 hover:text-red-400 text-slate-500 cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="text-[11px] text-emerald-400 font-semibold">
                                  Correct: {String.fromCharCode(65 + q.correctAnswerIndex)}) {q.options[q.correctAnswerIndex]}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Course-wide Fallback Quiz Questions */}
                  {courseForm.quiz.length > 0 && (
                    <div className="space-y-2 p-3.5 rounded-2xl bg-slate-900/50 border border-slate-800">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        General Course-wide Fallback Quiz ({courseForm.quiz.length})
                      </span>
                      {courseForm.quiz.map((q, idx) => (
                        <div
                          key={q.id || idx}
                          className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-white">
                              {idx + 1}. {q.question}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCourseForm({
                                  ...courseForm,
                                  quiz: courseForm.quiz.filter((_, i) => i !== idx),
                                });
                              }}
                              className="p-1 hover:text-red-400 text-slate-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-[11px] text-emerald-400 font-semibold">
                            Correct: {String.fromCharCode(65 + q.correctAnswerIndex)}) {q.options[q.correctAnswerIndex]}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SUB-TAB 5: PRIVATE TUTORING AVAILABILITY (User Requirement 2) */}
              {courseModalTab === 'availability' && (
                <div className="space-y-4 animate-fadeIn">
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-white text-xs sm:text-sm flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-[#f59e0b]" />
                        <span>Available to Tutor (Private 1-on-1 Sessions)</span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Enable to display "Available to Tutor" on the course rundown and let students request 1-on-1 private tutorials.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={courseForm.availableToTutor}
                        onChange={(e) => setCourseForm({ ...courseForm, availableToTutor: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#f59e0b]"></div>
                    </label>
                  </div>

                  {courseForm.availableToTutor && (
                    <div className="space-y-4 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                      {/* Days of Week */}
                      <div className="space-y-2">
                        <label className="block text-[11px] font-semibold text-slate-300">
                          Available Days of the Week
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => {
                            const isChecked = courseForm.tutoringDays.includes(day);
                            return (
                              <button
                                type="button"
                                key={day}
                                onClick={() => {
                                  const nextDays = isChecked
                                    ? courseForm.tutoringDays.filter((d) => d !== day)
                                    : [...courseForm.tutoringDays, day];
                                  setCourseForm({ ...courseForm, tutoringDays: nextDays });
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                  isChecked
                                    ? 'bg-[#f59e0b] text-white border-[#f59e0b]'
                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                }`}
                              >
                                {day}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Time of Day Windows */}
                      <div className="space-y-2">
                        <label className="block text-[11px] font-semibold text-slate-300">
                          Available Time of Day Windows
                        </label>
                        <div className="flex flex-wrap gap-2 mb-2">
                          {courseForm.tutoringTimeSlots.map((slot) => (
                            <span
                              key={slot}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5"
                            >
                              <span>{formatTime12h(slot)}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setCourseForm({
                                    ...courseForm,
                                    tutoringTimeSlots: courseForm.tutoringTimeSlots.filter((s) => s !== slot),
                                  });
                                }}
                                className="text-slate-400 hover:text-red-400 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="e.g. 6:00 PM - 8:00 PM BST (Press Enter to Add)"
                            className="flex-1 h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const val = formatTime12h((e.target as HTMLInputElement).value.trim());
                                if (val && !courseForm.tutoringTimeSlots.includes(val)) {
                                  setCourseForm({
                                    ...courseForm,
                                    tutoringTimeSlots: [...courseForm.tutoringTimeSlots, val],
                                  });
                                  (e.target as HTMLInputElement).value = '';
                                }
                              }
                            }}
                          />
                        </div>
                      </div>

                      {/* Duration & Charge Rate */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-300">
                            Session Duration Limit
                          </label>
                          <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 font-mono">
                            Min 30 min — Max 1 hr (Supported: 30m, 45m, 60m)
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-300">
                            Charge per 30 Minutes
                          </label>
                          <div className="flex items-center gap-2">
                            <select
                              value={courseForm.currency}
                              onChange={(e) => setCourseForm({ ...courseForm, currency: e.target.value })}
                              className="w-16 h-9 px-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-bold"
                            >
                              <option value="£">£</option>
                              <option value="$">$</option>
                              <option value="₦">₦</option>
                              <option value="€">€</option>
                            </select>
                            <input
                              type="number"
                              min="5"
                              step="1"
                              value={courseForm.ratePer30Min}
                              onChange={(e) => setCourseForm({ ...courseForm, ratePer30Min: Number(e.target.value) })}
                              className="flex-1 h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-bold"
                            />
                          </div>
                          <p className="text-[10px] text-slate-500">
                            Tuition increases dynamically with duration (e.g. 1hr = {courseForm.currency}{courseForm.ratePer30Min * 2}).
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

            </form>

            {/* Bottom Docked Action Bar */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-800 bg-[#121824] flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-lg w-full box-border">
              <button
                type="button"
                onClick={() => setIsCourseModalOpen(false)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>

              <div className="flex flex-wrap items-center justify-end gap-2 flex-1 min-w-0">
                {courseModalTab !== 'availability' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (courseModalTab === 'basics') setCourseModalTab('curriculum');
                      else if (courseModalTab === 'curriculum') setCourseModalTab('materials');
                      else if (courseModalTab === 'materials') setCourseModalTab('quiz');
                      else if (courseModalTab === 'quiz') setCourseModalTab('availability');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <span>Next Section</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="submit"
                  form="course-builder-form"
                  disabled={isUploadingCourseImg}
                  className="px-4 sm:px-5 py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] disabled:opacity-50 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#f59e0b]/25 transition-all cursor-pointer active:scale-95 max-w-full min-w-0"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {isUploadingCourseImg
                      ? 'Uploading Cover...'
                      : courseForm.id
                      ? 'Save & Push Changes'
                      : 'Push Live to Learners'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 2: LIVE CLASS SCHEDULE MODAL */}
      {/* ---------------------------------------------------- */}
      {isClassModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-[#121824] border border-slate-800 rounded-3xl shadow-2xl text-left my-auto max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden animate-scaleIn">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between border-b border-slate-800 shrink-0 bg-[#121824]">
              <div className="flex items-center gap-2 min-w-0 pr-2">
                <Video className="w-5 h-5 text-emerald-400 shrink-0" />
                <h3 className="text-sm font-bold text-white truncate">
                  {classForm.id ? 'Edit Live Class' : 'Schedule New Live Cohort Class'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsClassModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClass} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Class Title *</label>
                <input
                  type="text"
                  required
                  value={classForm.title}
                  onChange={(e) => setClassForm({ ...classForm, title: e.target.value })}
                  placeholder="e.g. Acute Stroke CT Neuroimaging & ASPECTS Protocol"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Modality *</label>
                  <select
                    value={classForm.modality}
                    onChange={(e) => setClassForm({ ...classForm, modality: e.target.value as ClinicalModality })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  >
                    <option value="xray">X-ray / Image Interpretation</option>
                    <option value="ct">Computed Tomography (CT)</option>
                    <option value="mri">Magnetic Resonance (MRI)</option>
                    <option value="ultrasound">Ultrasound</option>
                    <option value="anatomy">Anatomy</option>
                    <option value="hospital_practice">Hospital & Patient Care</option>
                    <option value="rad_physics">Radiation Physics</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Instructor Name *</label>
                  <input
                    type="text"
                    required
                    value={classForm.instructor}
                    onChange={(e) => setClassForm({ ...classForm, instructor: e.target.value })}
                    placeholder="Dr. David Chen"
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Date *</label>
                  <input
                    type="text"
                    required
                    value={classForm.date}
                    onChange={(e) => setClassForm({ ...classForm, date: e.target.value })}
                    placeholder="e.g. Thursday, Nov 12"
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Time & Timezone *</label>
                  <input
                    type="text"
                    required
                    value={classForm.time}
                    onChange={(e) => setClassForm({ ...classForm, time: e.target.value })}
                    placeholder="6:30 PM BST"
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Duration</label>
                  <input
                    type="text"
                    value={classForm.duration}
                    onChange={(e) => setClassForm({ ...classForm, duration: e.target.value })}
                    placeholder="50 minutes"
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Cohort Status</label>
                  <select
                    value={classForm.cohortStatus}
                    onChange={(e) =>
                      setClassForm({
                        ...classForm,
                        cohortStatus: e.target.value as 'upcoming' | 'coming-soon' | 'completed',
                      })
                    }
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  >
                    <option value="upcoming">Upcoming / Active</option>
                    <option value="coming-soon">Coming Soon</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Session Tag</label>
                <input
                  type="text"
                  value={classForm.cpdCredits}
                  onChange={(e) => setClassForm({ ...classForm, cpdCredits: e.target.value })}
                  placeholder="e.g. Live Clinical Review"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Meeting Link / Room URL *</label>
                <input
                  type="text"
                  required
                  value={classForm.meetingLink}
                  onChange={(e) => setClassForm({ ...classForm, meetingLink: e.target.value })}
                  placeholder="https://meet.studirad.org/room/..."
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Session Description</label>
                <textarea
                  rows={3}
                  value={classForm.description}
                  onChange={(e) => setClassForm({ ...classForm, description: e.target.value })}
                  placeholder="Detailed breakdown of topics covered, interactive quiz format, etc."
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                />
              </div>

              {/* Class Cover Image / Device Upload */}
              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-white flex items-center gap-1.5 text-xs">
                    <ImageIcon className="w-3.5 h-3.5 text-[#f59e0b]" />
                    <span>Class Cover Image</span>
                  </label>
                  <span className="text-[10px] text-slate-400">
                    {classForm.image ? 'Custom image active' : 'Default modality image in use'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative w-24 h-16 rounded-xl overflow-hidden bg-slate-950 border border-slate-700 shrink-0">
                    <img
                      src={classForm.image?.trim() || (classForm.modality === 'ct' ? classesImg : classForm.modality === 'ultrasound' ? careersImg : radiographyImg)}
                      alt="Class thumbnail preview"
                      className="w-full h-full object-cover"
                    />
                    {isUploadingClassImg && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                        <Upload className="w-4 h-4 text-[#f59e0b] animate-bounce" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <label className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer border border-slate-700 transition-colors">
                        <Upload className="w-3.5 h-3.5 text-[#f59e0b]" />
                        <span>{isUploadingClassImg ? 'Uploading...' : 'Choose from Device'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={isUploadingClassImg}
                          onChange={async (e) => {
                            const inputEl = e.target;
                            const file = inputEl.files?.[0];
                            if (!file) return;
                            setClassImgUploadError(null);
                            setIsUploadingClassImg(true);
                            try {
                              const url = await uploadFileToCloudinary(file, 'class_covers');
                              if (url) {
                                setClassForm((prev) => ({ ...prev, image: url }));
                                triggerSuccess('Class cover image uploaded!');
                              } else {
                                setClassImgUploadError('Upload returned an empty URL. Please try again.');
                              }
                            } catch (err: any) {
                              setClassImgUploadError(err?.message || 'Could not upload class image.');
                            } finally {
                              setIsUploadingClassImg(false);
                              inputEl.value = '';
                            }
                          }}
                        />
                      </label>
                      {classForm.image && (
                        <button
                          type="button"
                          onClick={() => setClassForm((prev) => ({ ...prev, image: '' }))}
                          className="text-[11px] text-slate-400 hover:text-red-400 underline cursor-pointer"
                        >
                          Reset to default
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={classForm.image}
                      onChange={(e) => {
                        setClassImgUploadError(null);
                        setClassForm({ ...classForm, image: e.target.value });
                      }}
                      placeholder="Or paste image link: https://..."
                      className="w-full h-8 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                    />
                    {classImgUploadError && (
                      <p className="text-[11px] font-semibold text-rose-400">{classImgUploadError}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="submit"
                  disabled={isUploadingClassImg}
                  className="flex-1 h-11 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {isUploadingClassImg
                      ? 'Uploading Image...'
                      : classForm.id
                      ? 'Save & Push Changes'
                      : 'Schedule & Push Live'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsClassModalOpen(false)}
                  className="px-4 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 3: OPPORTUNITY POST MODAL (Synced with AdminPostOpportunity web app) */}
      {/* ---------------------------------------------------- */}
      {isOppModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-[#121824] border border-slate-800 rounded-3xl shadow-2xl text-left my-auto max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden animate-scaleIn">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between border-b border-slate-800 shrink-0 bg-[#121824]">
              <div className="flex items-center gap-2 min-w-0 pr-2">
                <Briefcase className="w-5 h-5 text-blue-400 shrink-0" />
                <h3 className="text-sm font-bold text-white truncate">
                  {oppForm.id ? 'Edit Opportunity' : 'Post Clinical Opportunity'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOppModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOpp} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-3.5 text-xs">
              <div className="flex items-center gap-2 p-1 bg-slate-900 rounded-xl border border-slate-700">
                {(['job', 'internship', 'scholarship'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setOppForm({ ...oppForm, type })}
                    className={`flex-1 py-1.5 rounded-lg font-bold capitalize transition-all ${
                      oppForm.type === type ? 'bg-[#f59e0b] text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {type}s
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Role / Title *</label>
                <div className="flex gap-2">
                  <select
                    value={oppForm.selectedRole}
                    onChange={(e) => setOppForm({ ...oppForm, selectedRole: e.target.value })}
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  >
                    {ROLES_OPTIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  {oppForm.selectedRole === 'Others' && (
                    <input
                      type="text"
                      required
                      value={oppForm.customRole}
                      onChange={(e) => setOppForm({ ...oppForm, customRole: e.target.value })}
                      placeholder="Specify role..."
                      className="flex-1 h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Hospital / Organisation *</label>
                  <input
                    type="text"
                    required
                    value={oppForm.organisation}
                    onChange={(e) => setOppForm({ ...oppForm, organisation: e.target.value })}
                    placeholder="e.g. Lagoon Hospital"
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Location *</label>
                  <input
                    type="text"
                    required
                    value={oppForm.location}
                    onChange={(e) => setOppForm({ ...oppForm, location: e.target.value })}
                    placeholder="e.g. Lagos, Nigeria"
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Deadline Date</label>
                  <input
                    type="date"
                    value={oppForm.deadline}
                    onChange={(e) => setOppForm({ ...oppForm, deadline: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Salary / Pay Rate</label>
                  <input
                    type="text"
                    value={oppForm.rate}
                    onChange={(e) => setOppForm({ ...oppForm, rate: e.target.value })}
                    placeholder="e.g. £38.50 - £44.00 / hour"
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>
              </div>

              {/* Requirements selection from web app */}
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Requirements</label>
                <div className="flex gap-2 mb-2">
                  <select
                    value={oppForm.selectedReq}
                    onChange={(e) => setOppForm({ ...oppForm, selectedReq: e.target.value })}
                    className="flex-1 h-9 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                  >
                    {REQUIREMENTS_OPTIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  {oppForm.selectedReq === 'Others' && (
                    <input
                      type="text"
                      value={oppForm.customReq}
                      onChange={(e) => setOppForm({ ...oppForm, customReq: e.target.value })}
                      placeholder="Custom requirement..."
                      className="flex-1 h-9 px-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                    />
                  )}
                  <button
                    type="button"
                    onClick={addRequirement}
                    className="px-3 h-9 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs"
                  >
                    Add
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {oppForm.requirements.map((req, i) => (
                    <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] text-slate-300">
                      <span>{req}</span>
                      <X className="w-3 h-3 text-slate-500 hover:text-red-400 cursor-pointer" onClick={() => removeRequirement(i)} />
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Application Link / Email</label>
                <input
                  type="text"
                  value={oppForm.link}
                  onChange={(e) => setOppForm({ ...oppForm, link: e.target.value })}
                  placeholder="https://hospital.com/careers or hr@hospital.com"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={oppForm.description}
                  onChange={(e) => setOppForm({ ...oppForm, description: e.target.value })}
                  placeholder="Details about the opportunity, shifts, clinical protocols..."
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                />
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{oppForm.id ? 'Save & Sync Changes' : 'Post to Live Web App & Mobile'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOppModalOpen(false)}
                  className="px-4 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 4: MATERIAL UPLOAD MODAL (Synced with AdminMaterialsPage & Storage) */}
      {/* ---------------------------------------------------- */}
      {isMaterialModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-[#121824] border border-slate-800 rounded-3xl shadow-2xl text-left my-auto max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden animate-scaleIn">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between border-b border-slate-800 shrink-0 bg-[#121824]">
              <div className="flex items-center gap-2 min-w-0 pr-2">
                <FileText className="w-5 h-5 text-amber-400 shrink-0" />
                <h3 className="text-sm font-bold text-white truncate">
                  Publish Content to Web App & Mobile
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMaterialModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMaterial} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-3.5 text-xs">
              {/* Type Switcher: file | link | video */}
              <div className="flex items-center gap-2 p-1 bg-slate-900 rounded-xl border border-slate-700">
                {(['file', 'link', 'video'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setMaterialForm({ ...materialForm, submissionType: type })}
                    className={`flex-1 py-1.5 rounded-lg font-bold capitalize transition-all ${
                      materialForm.submissionType === type ? 'bg-[#f59e0b] text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Course Category *</label>
                  <select
                    value={materialForm.course}
                    onChange={(e) => setMaterialForm({ ...materialForm, course: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  >
                    {COURSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Author / Uploader *</label>
                  <input
                    type="text"
                    required
                    value={materialForm.uploader}
                    onChange={(e) => setMaterialForm({ ...materialForm, uploader: e.target.value })}
                    placeholder="e.g. Wisdom Warrie"
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Title {materialForm.submissionType === 'file' ? '(Optional if uploading file)' : '*'}
                </label>
                <input
                  type="text"
                  required={materialForm.submissionType !== 'file'}
                  value={materialForm.title}
                  onChange={(e) => setMaterialForm({ ...materialForm, title: e.target.value })}
                  placeholder="e.g. Upper Limb Positioning Protocol"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                />
              </div>

              {/* File upload from device to Firebase Storage */}
              {materialForm.submissionType === 'file' ? (
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Select File (PDF, DOCX, PPT)</label>
                  <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-slate-700 hover:border-[#f59e0b] bg-slate-900/60 cursor-pointer transition-colors">
                    <Upload className="w-6 h-6 text-slate-400 mb-1" />
                    <span className="text-xs font-semibold text-slate-300">
                      {materialForm.selectedFile ? materialForm.selectedFile.name : 'Click to choose file from device'}
                    </span>
                    <span className="text-[10px] text-slate-500 mt-0.5">
                      {materialForm.selectedFile 
                        ? `${(materialForm.selectedFile.size / (1024 * 1024)).toFixed(2)} MB` 
                        : 'PDF, DOCX, PPT, Images (Up to 50MB)'}
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setMaterialForm({
                            ...materialForm,
                            selectedFile: e.target.files[0],
                            title: materialForm.title || e.target.files[0].name.replace(/\.[^/.]+$/, "")
                          });
                        }
                      }}
                    />
                  </label>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    {materialForm.submissionType === 'video' ? 'YouTube / Video URL *' : 'Document Link / Download URL *'}
                  </label>
                  <input
                    type="url"
                    required
                    value={materialForm.link}
                    onChange={(e) => setMaterialForm({ ...materialForm, link: e.target.value })}
                    placeholder="https://..."
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                  />
                  {materialForm.submissionType === 'video' && materialForm.link && getYoutubeThumbnail(materialForm.link) && (
                    <div className="mt-2 flex items-center gap-2 p-1.5 bg-slate-900 rounded-lg border border-slate-700">
                      <img src={getYoutubeThumbnail(materialForm.link)!} alt="Thumbnail preview" className="h-10 rounded" />
                      <span className="text-[11px] text-emerald-400 font-bold">YouTube video detected</span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Brief Description</label>
                <textarea
                  rows={2}
                  value={materialForm.description}
                  onChange={(e) => setMaterialForm({ ...materialForm, description: e.target.value })}
                  placeholder="Outline clinical utility or instructions..."
                  className="w-full p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
                />
              </div>

              {materialUploadError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-medium">
                  {materialUploadError}
                </div>
              )}

              <div className="pt-3 flex gap-2">
                <button
                  type="submit"
                  disabled={materialForm.isUploading}
                  className="flex-1 h-11 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-60"
                >
                  {materialForm.isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Uploading Material...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Publish to Web App & Mobile</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsMaterialModalOpen(false)}
                  disabled={materialForm.isUploading}
                  className="px-4 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* DELETE CONFIRMATION MODAL */}
      {/* ---------------------------------------------------- */}
      {itemToDelete && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[#121824] border border-red-900/60 rounded-3xl p-5 shadow-2xl text-left animate-scaleIn">
            <div className="w-10 h-10 rounded-2xl bg-red-950/60 text-red-400 flex items-center justify-center mb-3">
              <Trash2 className="w-5 h-5" />
            </div>

            <h3 className="text-sm font-bold text-white mb-1">
              Delete from Database?
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed mb-4">
              Are you sure you want to remove <span className="text-white font-semibold">"{itemToDelete.title}"</span>? This will immediately remove it from both the live web app and mobile app.
            </p>

            <div className="flex gap-2">
              <button
                onClick={confirmDelete}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isDeleting ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>Confirm Delete</span>
                )}
              </button>
              <button
                onClick={() => setItemToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ---------------------------------------------------- */}
      {/* MEETING LINK DIALOG FOR TUTORIAL CONFIRMATION */}
      {/* ---------------------------------------------------- */}
      {selectedTutorialForMeeting && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
          <div className="bg-[#121824] border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 text-left shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#f59e0b]" />
                <h4 className="text-sm font-bold text-white">
                  Confirm Tutorial Session
                </h4>
              </div>
              <button
                onClick={() => setSelectedTutorialForMeeting(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-300 space-y-1.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800">
              <p>
                Student: <strong className="text-white">{selectedTutorialForMeeting.studentName}</strong> ({selectedTutorialForMeeting.studentEmail})
              </p>
              <p>
                Course: <strong className="text-white">{selectedTutorialForMeeting.courseTitle}</strong>
              </p>
              <p>
                Schedule: <strong className="text-[#f59e0b]">{selectedTutorialForMeeting.selectedDay} · {formatTime12h(selectedTutorialForMeeting.selectedTimeSlot)}</strong> ({selectedTutorialForMeeting.durationMinutes} min)
              </p>
              <p>
                Fee: <strong>{formatAmountInCurrency(selectedTutorialForMeeting.calculatedRate, selectedTutorialForMeeting.currency, appCurrency)}</strong>
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 block">
                Video Meeting Room Link (Google Meet / Zoom / StudiRad Room)
              </label>
              <input
                type="url"
                value={meetingLinkInput}
                onChange={(e) => setMeetingLinkInput(e.target.value)}
                placeholder="https://meet.studirad.org/room/..."
                className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-1 focus:ring-[#f59e0b]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedTutorialForMeeting(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await updateTutorialRequestStatus(
                    selectedTutorialForMeeting.id,
                    'confirmed',
                    'Session schedule confirmed. Room link attached.',
                    meetingLinkInput.trim(),
                    selectedTutorialForMeeting.studentId,
                    selectedTutorialForMeeting.courseTitle
                  );
                  if (res.success) {
                    triggerSuccess(`Tutorial session confirmed for ${selectedTutorialForMeeting.studentName}! Notification sent to student.`);
                    setSelectedTutorialForMeeting(null);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirm & Send Alert</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TUTOR APPLICATION FEEDBACK / DECLINE MODAL */}
      {/* ---------------------------------------------------- */}
      {selectedAppForFeedback && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
          <div className="bg-[#121824] border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 text-left shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h4 className="text-sm font-bold text-white">
                Decline Tutor Application
              </h4>
              <button
                onClick={() => setSelectedAppForFeedback(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Provide guidance notes for <strong>{selectedAppForFeedback.fullName}</strong>. They will receive this feedback in their email and account within 24–72 hours.
            </p>

            <textarea
              rows={3}
              value={tutorFeedbackNotes}
              onChange={(e) => setTutorFeedbackNotes(e.target.value)}
              placeholder="e.g. Please gain additional postgraduate clinical teaching experience before reapplying..."
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs resize-none focus:outline-none focus:ring-1 focus:ring-red-500"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedAppForFeedback(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await reviewTutorApplication(
                    selectedAppForFeedback.id,
                    selectedAppForFeedback.userId,
                    'rejected',
                    tutorFeedbackNotes.trim()
                  );
                  if (res.success) {
                    triggerSuccess(`Application for ${selectedAppForFeedback.fullName} declined with feedback.`);
                    setSelectedAppForFeedback(null);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Confirm Decline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* CREATE / EDIT PRIVATE CLASS MODAL */}
      {/* ---------------------------------------------------- */}
      {isPrivateClassModalOpen && (
        <div className="fixed inset-0 z-60 flex items-start sm:items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#121824] border border-slate-800 rounded-3xl shadow-2xl text-left my-auto animate-scaleIn max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {privateClassForm.id ? 'Edit Private Class & Schedule' : 'Publish New Private Class'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Max 3 available days/week · Max 2 hours (120 mins) per session
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPrivateClassModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!privateClassForm.title.trim() || privateClassForm.daysAvailable.length === 0 || !pcTermsAccepted) return;
                setIsSavingPcAdmin(true);
                const res = await pushPrivateClassToFirestore({
                  ...privateClassForm,
                  id: privateClassForm.id || undefined,
                  daysAvailable: privateClassForm.daysAvailable.slice(0, 3),
                  durationMinutes: Math.min(120, Math.max(30, Number(privateClassForm.durationMinutes) || 60)),
                  creatorRole: 'admin',
                  status: 'published',
                });
                setIsSavingPcAdmin(false);
                if (res.success) {
                  setIsPrivateClassModalOpen(false);
                  triggerSuccess(`Private class "${privateClassForm.title}" saved & live!`);
                }
              }}
              className="p-6 overflow-y-auto space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="font-bold text-slate-300 block">Private Class Title</label>
                  <input
                    type="text"
                    required
                    value={privateClassForm.title}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, title: e.target.value })}
                    placeholder="e.g. CT Head Stroke & Trauma Protocol Coaching"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="font-bold text-slate-300 flex items-center justify-between">
                    <span>Class Cover Image (Optional URL or Upload)</span>
                    {isUploadingPcImg && <span className="text-[10px] text-[#f59e0b]">Uploading...</span>}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={privateClassForm.image}
                      onChange={(e) => setPrivateClassForm({ ...privateClassForm, image: e.target.value })}
                      placeholder="Paste cover image URL or upload file"
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                    />
                    <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1 cursor-pointer shrink-0 border border-slate-700">
                      <Upload className="w-3.5 h-3.5 text-[#f59e0b]" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={isUploadingPcImg}
                        onChange={async (e) => {
                          const inputEl = e.target;
                          const file = inputEl.files?.[0];
                          if (!file) return;
                          setPcImgUploadError(null);
                          setIsUploadingPcImg(true);
                          try {
                            const url = await uploadFileToCloudinary(file, 'private_classes');
                            if (url) {
                              setPrivateClassForm((prev) => ({ ...prev, image: url }));
                              triggerSuccess('Private class image uploaded!');
                            } else {
                              setPcImgUploadError('Upload returned an empty URL.');
                            }
                          } catch (err: any) {
                            setPcImgUploadError(err?.message || 'Could not upload private class image.');
                          } finally {
                            setIsUploadingPcImg(false);
                            inputEl.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                  {pcImgUploadError && (
                    <p className="text-[11px] font-semibold text-rose-400">{pcImgUploadError}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-300 block">Category</label>
                  <select
                    value={privateClassForm.category}
                    onChange={(e) =>
                      setPrivateClassForm({ ...privateClassForm, category: e.target.value as PrivateClassCategory })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  >
                    {PRIVATE_CLASS_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-300 block">Level</label>
                  <input
                    type="text"
                    value={privateClassForm.level}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, level: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-300 block">Duration per Session (Max 2 hrs)</label>
                  <select
                    value={privateClassForm.durationMinutes}
                    onChange={(e) =>
                      setPrivateClassForm({
                        ...privateClassForm,
                        durationMinutes: Math.min(120, Number(e.target.value)),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                  >
                    <option value={30}>30 minutes</option>
                    <option value={45}>45 minutes</option>
                    <option value={60}>60 minutes (1 Hour)</option>
                    <option value={90}>90 minutes (1.5 Hours)</option>
                    <option value={120}>120 minutes (2 Hours Max)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-300 block">Instructor WhatsApp Number</label>
                  <input
                    type="tel"
                    value={privateClassForm.instructorPhone}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, instructorPhone: e.target.value })}
                    placeholder="2349029729621"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
              </div>

              {/* Max 3 Days/Week Selector */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-300 flex items-center justify-between">
                  <span>Available Days (Max 3 days/week)</span>
                  <span className="text-[#f59e0b]">{privateClassForm.daysAvailable.length}/3 selected</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PC_DAYS_OF_WEEK.map((day) => {
                    const isSel = privateClassForm.daysAvailable.includes(day);
                    const locked = !isSel && privateClassForm.daysAvailable.length >= 3;
                    return (
                      <button
                        type="button"
                        key={day}
                        disabled={locked}
                        onClick={() => {
                          setPrivateClassForm((prev) => ({
                            ...prev,
                            daysAvailable: isSel
                              ? prev.daysAvailable.filter((d) => d !== day)
                              : prev.daysAvailable.length >= 3
                              ? prev.daysAvailable
                              : [...prev.daysAvailable, day],
                          }));
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                          isSel
                            ? 'bg-[#f59e0b] border-[#f59e0b] text-white cursor-pointer'
                            : locked
                            ? 'bg-slate-900 border-slate-800 text-slate-600 opacity-50 cursor-not-allowed'
                            : 'bg-slate-900 border-slate-700 text-slate-300 cursor-pointer'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Adjustable Time Slots */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-300 block">Available Time Slots (Adjustable)</label>
                <div className="flex flex-wrap gap-1.5">
                  {privateClassForm.timeSlots.map((slot) => (
                    <span
                      key={slot}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs flex items-center gap-1.5"
                    >
                      <span>{formatTime12h(slot)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPrivateClassForm((prev) => ({
                            ...prev,
                            timeSlots: prev.timeSlots.filter((s) => s !== slot),
                          }))
                        }
                        className="text-slate-400 hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pcSlotDraft}
                    onChange={(e) => setPcSlotDraft(e.target.value)}
                    placeholder="e.g. 8:00 PM - 9:30 PM WAT"
                    className="flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = formatTime12h(pcSlotDraft.trim());
                      if (trimmed && !privateClassForm.timeSlots.includes(trimmed)) {
                        setPrivateClassForm((prev) => ({
                          ...prev,
                          timeSlots: [...prev.timeSlots, trimmed],
                        }));
                        setPcSlotDraft('');
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                  >
                    + Add Slot
                  </button>
                </div>
              </div>

              {/* Dual Currency Rates */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Hourly (₦ NGN)</label>
                  <input
                    type="number"
                    min={500}
                    value={privateClassForm.chargePerHourNGN}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, chargePerHourNGN: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Hourly ($ USD)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.5"
                    value={privateClassForm.chargePerHourUSD}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, chargePerHourUSD: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Monthly (₦ NGN)</label>
                  <input
                    type="number"
                    min={1000}
                    value={privateClassForm.monthlyChargeNGN}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, monthlyChargeNGN: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Monthly ($ USD)</label>
                  <input
                    type="number"
                    min={5}
                    step="1"
                    value={privateClassForm.monthlyChargeUSD}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, monthlyChargeUSD: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                </div>
              </div>

              {/* Instructor Info & Promise Video */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-300 block mb-1">Instructor Name</label>
                  <input
                    type="text"
                    required
                    value={privateClassForm.instructorName}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, instructorName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-300 block mb-1">Academic Experience</label>
                  <input
                    type="text"
                    value={privateClassForm.academicExperience}
                    onChange={(e) => setPrivateClassForm({ ...privateClassForm, academicExperience: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-300 block mb-1">
                  Instructor Promise Video URL (Shown to student before payment)
                </label>
                <input
                  type="url"
                  value={privateClassForm.introVideoUrl}
                  onChange={(e) => setPrivateClassForm({ ...privateClassForm, introVideoUrl: e.target.value })}
                  placeholder="https://www.youtube.com/watch?v=... or Google Drive"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-300 block mb-1">
                  Instructor Details (In relation to this course)
                </label>
                <input
                  type="text"
                  value={privateClassForm.instructorBio}
                  onChange={(e) => setPrivateClassForm({ ...privateClassForm, instructorBio: e.target.value })}
                  placeholder="Brief credentials and track record for this class..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-300 block mb-1">Class Overview</label>
                <textarea
                  rows={3}
                  required
                  value={privateClassForm.overview}
                  onChange={(e) => setPrivateClassForm({ ...privateClassForm, overview: e.target.value })}
                  placeholder="Describe the syllabus, clinical outcomes, and mentorship structure..."
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white resize-none"
                />
              </div>

              <PrivateClassCreatorTerms
                accepted={pcTermsAccepted}
                onChange={setPcTermsAccepted}
                variant="admin"
              />

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPrivateClassModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPcAdmin || !pcTermsAccepted || isUploadingPcImg}
                  className="px-5 py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {isUploadingPcImg ? 'Uploading Image...' : isSavingPcAdmin ? 'Saving...' : 'Save & Publish Private Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* UPDATE PRIVATE CLASS BOOKING STATUS & LINK MODAL */}
      {/* ---------------------------------------------------- */}
      {selectedPcBookingForStatus && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
          <div className="bg-[#121824] border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 text-left shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h4 className="text-sm font-bold text-white">
                Update Booking ({selectedPcBookingForStatus.referenceCode})
              </h4>
              <button
                type="button"
                onClick={() => setSelectedPcBookingForStatus(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-300 space-y-1">
              <p>Student: <strong className="text-white">{selectedPcBookingForStatus.studentName}</strong></p>
              <p>Class: <strong className="text-white">{selectedPcBookingForStatus.classTitle}</strong></p>
              <p>
                Total: <strong className="text-[#f59e0b]">{formatMoney(selectedPcBookingForStatus.amountNGN, appCurrency, selectedPcBookingForStatus.amountUSD)}</strong>
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-300 block mb-1">Booking Status</label>
                <select
                  value={pcBookingStatusInput}
                  onChange={(e) => setPcBookingStatusInput(e.target.value as PrivateClassBookingRequest['status'])}
                  className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
                >
                  <option value="New Request">New Request</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Instructor Notified">Instructor Notified</option>
                  <option value="Scheduled">Scheduled</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="Declined">Declined</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-300 block mb-1">Classroom / Video Meeting Link</label>
                <input
                  type="url"
                  value={pcBookingMeetingInput}
                  onChange={(e) => setPcBookingMeetingInput(e.target.value)}
                  placeholder="https://meet.studirad.org/room/..."
                  className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-300 block mb-1">Coordinator / Instructor Note</label>
                <textarea
                  rows={2}
                  value={pcBookingFeedbackInput}
                  onChange={(e) => setPcBookingFeedbackInput(e.target.value)}
                  placeholder="Optional payment or schedule instructions for the student..."
                  className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedPcBookingForStatus(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await updatePrivateClassBookingStatus(
                    selectedPcBookingForStatus.id,
                    pcBookingStatusInput,
                    pcBookingFeedbackInput.trim(),
                    pcBookingMeetingInput.trim(),
                    selectedPcBookingForStatus.studentId,
                    selectedPcBookingForStatus.classTitle,
                    selectedPcBookingForStatus.referenceCode
                  );
                  if (res.success) {
                    triggerSuccess(`Booking ${selectedPcBookingForStatus.referenceCode} updated & student notified.`);
                    setSelectedPcBookingForStatus(null);
                  }
                }}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                Save & Notify Student
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* ADMIN PROMISE VIDEO PREVIEW MODAL */}
      {/* ---------------------------------------------------- */}
      {playingPromiseVideo && (
        <div
          className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
          onClick={() => setPlayingPromiseVideo(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#121824] border border-slate-800 rounded-3xl overflow-hidden shadow-2xl text-left animate-scaleIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-white truncate">
                  {playingPromiseVideo.title}
                </h4>
                <p className="text-[11px] text-slate-400">
                  Tutor Promise Video · {playingPromiseVideo.instructorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlayingPromiseVideo(null)}
                className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-black aspect-video flex items-center justify-center">
              {!playingPromiseVideo.url.trim() || !isPlayableVideoUrl(playingPromiseVideo.url) ? (
                <div className="p-6 text-center text-xs text-slate-400 space-y-2">
                  <Video className="w-8 h-8 text-slate-600 mx-auto" />
                  <p>No valid intro / promise video link was attached by the tutor.</p>
                </div>
              ) : /\.(mp4|webm|ogg)(\?.*)?$/i.test(playingPromiseVideo.url) ? (
                <video
                  src={playingPromiseVideo.url}
                  controls
                  autoPlay
                  className="w-full h-full"
                />
              ) : (
                <iframe
                  src={getVideoEmbedUrl(playingPromiseVideo.url, true) || undefined}
                  title={`Promise video for ${playingPromiseVideo.title}`}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Firebase Live Sync Status Footer */}
      <footer className="w-full max-w-7xl mx-auto px-4 sm:px-6 pb-6 pt-2 flex items-center justify-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span>Firebase Sync Active: studirad-platform-new</span>
        </div>
      </footer>
    </div>
  );
};
