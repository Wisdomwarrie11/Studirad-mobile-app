import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  sendPasswordResetEmail,
  sendEmailVerification,
  applyActionCode,
  updateProfile,
  signOut as fbSignOut,
  Auth,
  User as FirebaseUser 
} from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { 
  auth, 
  appletAuth, 
  adminAuth, 
  googleProvider, 
  appletGoogleProvider, 
  db, 
  appletDb 
} from '../firebase';
import { UserProfile, AppScreen, ProfessionalRole, NavTab, AppNotification, AuthMode, FavoriteItem, FavoriteItemType } from '../types';
import { subscribeUserNotifications } from '../services/firebaseDataService';
import { formatClockTime12h } from '../utils/timeFormat';
import { setWifiOnlyPreference } from '../utils/offlineStorage';

export interface AuthActionResult {
  success: boolean;
  error?: string;
  requiresEmailVerification?: boolean;
  email?: string;
  verificationEmailSent?: boolean;
  verificationError?: string;
}

interface AuthContextType {
  currentUser: UserProfile | null;
  adminUser: FirebaseUser | null;
  isAdminAuthenticated: boolean;
  authInitialTab: AuthMode;
  pendingVerificationEmail: string | null;
  openAuthWithTab: (tab: AuthMode) => void;
  currentScreen: AppScreen;
  setScreen: (screen: AppScreen) => void;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  learnInitialView: 'classes' | 'materials' | 'courses';
  setLearnInitialView: (view: 'classes' | 'materials' | 'courses') => void;
  navigateToLearn: (view: 'classes' | 'materials' | 'courses') => void;
  notifications: AppNotification[];
  unreadNotificationCount: number;
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  clearNotifications: () => void;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  adminSignIn: (email: string, passkey: string) => Promise<{ success: boolean; error?: string }>;
  adminSignOut: () => Promise<void>;
  signUp: (data: { email: string; password: string; fullName: string; role: ProfessionalRole }) => Promise<AuthActionResult>;
  resendVerificationEmail: () => Promise<{ success: boolean; alreadyVerified?: boolean; error?: string }>;
  resendVerificationForCredentials: (email: string, password: string) => Promise<AuthActionResult>;
  deleteUnverifiedAccount: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  checkEmailVerification: () => Promise<{ success: boolean; verified: boolean; error?: string }>;
  cancelEmailVerification: () => Promise<void>;
  verificationLinkNotice: string | null;
  clearVerificationLinkNotice: () => void;
  signInWithGoogle: () => Promise<{ success: boolean; error?: string; errorCode?: string; redirectPending?: boolean }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  loginAsGuest: () => void;
  saveSelectedTopics: (topics: string[], navigateToApp?: boolean) => void;
  deleteAccount: () => Promise<{ success: boolean; error?: string }>;
  signOut: () => void;
  resetToSplash: () => void;
  isFirebaseConnected: boolean;
  pendingContestCode: string | null;
  setPendingContestCode: (code: string | null) => void;
  clearPendingContestCode: () => void;
  authPrompt: {
    isOpen: boolean;
    title: string;
    message: string;
    actionText?: string;
  } | null;
  requireAuth: (options?: { title?: string; message?: string; actionText?: string; targetTab?: AuthMode }) => boolean;
  closeAuthPrompt: () => void;
  updateUserPreferences: (prefs: {
    classAlerts?: boolean;
    pushAlerts?: boolean;
    wifiOnlyDownloads?: boolean;
  }) => Promise<void>;
  toggleSavedOpportunity: (opportunityId: string | number) => Promise<boolean>;
  toggleSavedLocum: (locumKey: string) => Promise<boolean>;
  favoriteItems: FavoriteItem[];
  isFavorited: (itemType: FavoriteItemType, id: string) => boolean;
  toggleFavoriteItem: (item: Omit<FavoriteItem, 'addedAt'>) => Promise<boolean>;
  removeFavoriteItem: (itemType: FavoriteItemType, id: string) => Promise<void>;
  updateWhatsappPhone: (phone: string) => Promise<void>;
}

const STORAGE_KEY_USER = 'studirad_current_user';
const STORAGE_KEY_SCREEN = 'studirad_current_screen';
const STORAGE_KEY_NOTIFS = 'studirad_notifications';
const STORAGE_KEY_PENDING_SIGNUP = 'studirad_pending_signup';
const STORAGE_KEY_PENDING_CONTEST = 'studirad_pending_contest';
const STORAGE_KEY_FAVORITES = 'studirad_favorites';

interface PendingSignupProfile {
  email: string;
  fullName: string;
  role: ProfessionalRole;
  createdAt: string;
}

const savePendingSignupProfile = (profile: PendingSignupProfile) => {
  try {
    localStorage.setItem(STORAGE_KEY_PENDING_SIGNUP, JSON.stringify(profile));
  } catch {}
};

const getPendingSignupProfile = (email?: string | null): PendingSignupProfile | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PENDING_SIGNUP);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingSignupProfile;
    if (!parsed?.email) return null;
    if (email && parsed.email.toLowerCase() !== email.trim().toLowerCase()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const clearPendingSignupProfile = () => {
  try {
    localStorage.removeItem(STORAGE_KEY_PENDING_SIGNUP);
  } catch {}
};

const INITIAL_NOTIFICATIONS: AppNotification[] = [];

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_USER);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as UserProfile;
      if (!parsed.isGuest && parsed.emailVerified === false) {
        localStorage.removeItem(STORAGE_KEY_USER);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [currentScreen, setCurrentScreenState] = useState<AppScreen>(() => {
    try {
      const savedUser = localStorage.getItem(STORAGE_KEY_USER);
      if (savedUser) {
        const parsed = JSON.parse(savedUser) as UserProfile;
        if (parsed.isGuest || parsed.emailVerified !== false) {
          return 'app';
        }
      }
      const savedScreen = localStorage.getItem(STORAGE_KEY_SCREEN);
      if (savedScreen && savedScreen !== 'splash' && savedScreen !== 'onboarding') {
        return savedScreen as AppScreen;
      }
    } catch {}
    return 'splash';
  });
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [learnInitialView, setLearnInitialView] = useState<'classes' | 'materials' | 'courses'>('classes');
  const [isFirebaseConnected, setIsFirebaseConnected] = useState(true);
  const [adminUser, setAdminUser] = useState<FirebaseUser | null>(adminAuth.currentUser);
  const [authInitialTab, setAuthInitialTab] = useState<AuthMode>('signIn');
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [verificationLinkNotice, setVerificationLinkNotice] = useState<string | null>(null);
  const [pendingContestCode, setPendingContestCodeState] = useState<string | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const urlCode = params.get('contest')?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (urlCode && urlCode.length >= 4) {
          localStorage.setItem(STORAGE_KEY_PENDING_CONTEST, urlCode);
          if (params.get('mode') !== 'verifyEmail') {
            params.delete('contest');
            const qs = params.toString();
            const nextUrl = window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash;
            window.history.replaceState({}, document.title, nextUrl);
          }
          return urlCode;
        }
      }
      return localStorage.getItem(STORAGE_KEY_PENDING_CONTEST);
    } catch {
      return null;
    }
  });

  const setPendingContestCode = (code: string | null) => {
    const clean = code ? code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : null;
    setPendingContestCodeState(clean);
    try {
      if (clean) localStorage.setItem(STORAGE_KEY_PENDING_CONTEST, clean);
      else localStorage.removeItem(STORAGE_KEY_PENDING_CONTEST);
    } catch {}
  };

  const clearPendingContestCode = () => setPendingContestCode(null);

  const pendingAuthTargetRef = useRef<'applet' | 'client' | null>(null);
  const suppressAuthListenerRef = useRef<boolean>(false);
  const lastVerificationSentAtRef = useRef<number>(0);
  const currentScreenRef = useRef<AppScreen>(currentScreen);
  currentScreenRef.current = currentScreen;
  const authInitialTabRef = useRef<AuthMode>(authInitialTab);
  authInitialTabRef.current = authInitialTab;

  const clearVerificationLinkNotice = () => {
    setVerificationLinkNotice(null);
  };

  const [authPrompt, setAuthPrompt] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    actionText?: string;
  } | null>(null);

  const openAuthWithTab = (tab: AuthMode) => {
    setAuthPrompt(null);
    setAuthInitialTab(tab);
    setScreen('auth');
  };

  const closeAuthPrompt = () => {
    setAuthPrompt(null);
  };

  const requireAuth = (options?: {
    title?: string;
    message?: string;
    actionText?: string;
    targetTab?: AuthMode;
  }): boolean => {
    if (currentUser && !currentUser.isGuest) {
      return true;
    }
    setAuthPrompt({
      isOpen: true,
      title: options?.title || 'Account Required',
      message: options?.message || 'Please sign in or create a free StudiRad account to access this feature.',
      actionText: options?.actionText,
    });
    if (options?.targetTab) {
      setAuthInitialTab(options.targetTab);
    }
    return false;
  };

  const navigateToLearn = (view: 'classes' | 'materials' | 'courses') => {
    setLearnInitialView(view);
    setActiveTab('learn');
  };

  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_NOTIFS);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      // If parsed contains legacy mock notifs, clear them out
      if (Array.isArray(parsed) && parsed.some((n: any) => n.id?.startsWith('notif_'))) {
        localStorage.removeItem(STORAGE_KEY_NOTIFS);
        return [];
      }
      return parsed;
    } catch {
      return [];
    }
  });

  // Listen to Admin Firebase Auth state (studirad-admin-portal)
  useEffect(() => {
    const unsubAdmin = onAuthStateChanged(adminAuth, (fbAdminUser) => {
      setAdminUser(fbAdminUser);
    });
    return () => unsubAdmin();
  }, []);

  const isGoogleProviderUser = (fbUser: FirebaseUser): boolean => {
    return Boolean(fbUser.providerData?.some((p) => p.providerId === 'google.com'));
  };

  const isUnverifiedEmailUser = (fbUser: FirebaseUser): boolean => {
    if (isGoogleProviderUser(fbUser)) return false;
    return !fbUser.emailVerified;
  };

  const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> => {
    return Promise.race([
      promise,
      new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
    ]);
  };

  const buildAndHydrateUserProfile = async (
    fbUser: FirebaseUser,
    preferredSource: 'applet' | 'client' = 'applet'
  ): Promise<UserProfile> => {
    if (isUnverifiedEmailUser(fbUser)) {
      throw new Error('Only verified email addresses can be stored or logged in.');
    }

    const userDocRef = doc(db, 'users', fbUser.uid);
    const appletDocRef = appletDb ? doc(appletDb, 'users', fbUser.uid) : null;
    const primaryRef = preferredSource === 'applet' && appletDocRef ? appletDocRef : userDocRef;
    const secondaryRef = preferredSource === 'applet' ? userDocRef : appletDocRef;
    const pendingSignup = getPendingSignupProfile(fbUser.email);

    let data: any = null;
    try {
      const [primarySnap, secondarySnap] = await withTimeout(
        Promise.allSettled([
          getDoc(primaryRef),
          secondaryRef ? getDoc(secondaryRef) : Promise.resolve(null),
        ]),
        4500,
        [
          { status: 'rejected', reason: 'timeout' } as PromiseRejectedResult,
          { status: 'rejected', reason: 'timeout' } as PromiseRejectedResult,
        ]
      );

      const primaryData =
        primarySnap.status === 'fulfilled' && primarySnap.value && primarySnap.value.exists()
          ? primarySnap.value.data()
          : null;
      const secondaryData =
        secondarySnap.status === 'fulfilled' && secondarySnap.value && secondarySnap.value.exists()
          ? secondarySnap.value.data()
          : null;
      if (primaryData || secondaryData) {
        data =
          preferredSource === 'applet'
            ? { ...(secondaryData || {}), ...(primaryData || {}) }
            : { ...(primaryData || {}), ...(secondaryData || {}) };
      }
    } catch (e) {
      console.warn('Error loading user profile from Firestore:', e);
    }

    if (data) {
      if ((fbUser.emailVerified || isGoogleProviderUser(fbUser)) && data.emailVerified !== true) {
        const verifiedPatch = { emailVerified: true, updatedAt: new Date().toISOString() };
        Promise.allSettled([
          appletDocRef ? setDoc(appletDocRef, verifiedPatch, { merge: true }) : Promise.resolve(),
          setDoc(userDocRef, verifiedPatch, { merge: true }),
        ]).catch(() => {});
      }

      if (pendingSignup) {
        clearPendingSignupProfile();
      }

      return {
        id: fbUser.uid,
        email: fbUser.email || data.email || '',
        emailVerified: true,
        fullName: data.fullName || pendingSignup?.fullName || fbUser.displayName || fbUser.email?.split('@')[0] || 'Radiology Scholar',
        role: data.role || pendingSignup?.role || 'Qualified Radiographer',
        selectedTopics: Array.isArray(data.selectedTopics) && data.selectedTopics.length > 0
          ? data.selectedTopics
          : ['general_radiography'],
        isGuest: false,
        isInstructor: Boolean(data.isInstructor),
        instructorStatus: data.instructorStatus,
        avatarUrl: data.avatarUrl || fbUser.photoURL || undefined,
        createdAt: data.createdAt || pendingSignup?.createdAt || new Date().toISOString(),
        cpdCredits: typeof data.cpdCredits === 'number' ? data.cpdCredits : 0,
        gameScore: typeof data.gameScore === 'number' ? data.gameScore : 0,
        bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : 0,
        gamesSolved: typeof data.gamesSolved === 'number' ? data.gamesSolved : 0,
        gameStats: data.gameStats || undefined,
        classAlerts: typeof data.classAlerts === 'boolean' ? data.classAlerts : true,
        pushAlerts: typeof data.pushAlerts === 'boolean' ? data.pushAlerts : true,
        wifiOnlyDownloads: typeof data.wifiOnlyDownloads === 'boolean' ? data.wifiOnlyDownloads : false,
        savedOpportunityIds: Array.isArray(data.savedOpportunityIds) ? data.savedOpportunityIds : [],
        savedLocumIds: Array.isArray(data.savedLocumIds) ? data.savedLocumIds : [],
        favoriteItems: Array.isArray(data.favoriteItems) ? data.favoriteItems : [],
        whatsappPhone: typeof data.whatsappPhone === 'string' ? data.whatsappPhone : undefined,
        quizScores: Array.isArray(data.quizScores) ? data.quizScores : [],
      };
    }

    const createdAt = pendingSignup?.createdAt || new Date().toISOString();
    const newProfile: UserProfile = {
      id: fbUser.uid,
      email: fbUser.email || '',
      emailVerified: true,
      fullName: pendingSignup?.fullName || fbUser.displayName || fbUser.email?.split('@')[0] || 'Radiology Scholar',
      role: pendingSignup?.role || 'Qualified Radiographer',
      selectedTopics: ['general_radiography', 'radiation_protection'],
      isGuest: false,
      avatarUrl: fbUser.photoURL || undefined,
      createdAt,
      cpdCredits: 0,
    };

    const payload = {
      fullName: newProfile.fullName,
      role: newProfile.role,
      selectedTopics: newProfile.selectedTopics,
      cpdCredits: newProfile.cpdCredits,
      avatarUrl: newProfile.avatarUrl || '',
      email: newProfile.email,
      emailVerified: true,
      createdAt: newProfile.createdAt,
      updatedAt: new Date().toISOString(),
    };

    // Persist to matching primary Firestore promptly (bounded wait) and mirror in background
    await withTimeout(
      setDoc(primaryRef, payload, { merge: true }).catch(() => {}),
      4500,
      undefined
    );
    if (secondaryRef) {
      setDoc(secondaryRef, payload, { merge: true }).catch(() => {});
    }

    if (pendingSignup) {
      clearPendingSignupProfile();
    }

    return newProfile;
  };

  const getGoogleAuthPairs = (): Array<{ targetAuth: Auth; provider: typeof googleProvider; source: 'applet' | 'client' }> => {
    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const isClientHostedDomain =
      host === 'studirad.org' ||
      host.endsWith('.studirad.org') ||
      host === 'studirad-platform-new.firebaseapp.com' ||
      host === 'studirad-platform-new.web.app';
    if (isClientHostedDomain) {
      return [
        { targetAuth: auth, provider: googleProvider, source: 'client' },
        { targetAuth: appletAuth, provider: appletGoogleProvider, source: 'applet' },
      ];
    }
    return [
      { targetAuth: appletAuth, provider: appletGoogleProvider, source: 'applet' },
      { targetAuth: auth, provider: googleProvider, source: 'client' },
    ];
  };

  const getEmailActionSettings = (target: 'applet' | 'client') => {
    if (typeof window === 'undefined') return undefined;
    const host = window.location.hostname.toLowerCase();
    const origin = window.location.origin;

    if (target === 'applet') {
      const allowedAppletHost =
        host.endsWith('.run.app') ||
        host.endsWith('.firebaseapp.com') ||
        host.endsWith('.web.app') ||
        host === 'localhost';
      return allowedAppletHost ? { url: `${origin}/?verified=1`, handleCodeInApp: false } : undefined;
    }

    const allowedClientHost =
      host === 'studirad.org' ||
      host.endsWith('.studirad.org') ||
      host === 'studirad-platform-new.firebaseapp.com' ||
      host === 'studirad-platform-new.web.app';
    return allowedClientHost ? { url: `${origin}/?verified=1`, handleCodeInApp: false } : undefined;
  };

  const sendVerificationEmailSafely = async (
    fbUser: FirebaseUser,
    target: 'applet' | 'client'
  ): Promise<{ sent: boolean; error?: string }> => {
    const actionSettings = getEmailActionSettings(target);
    try {
      if (actionSettings) {
        await sendEmailVerification(fbUser, actionSettings);
      } else {
        await sendEmailVerification(fbUser);
      }
      lastVerificationSentAtRef.current = Date.now();
      return { sent: true };
    } catch (err: any) {
      if (err?.code === 'auth/unauthorized-continue-uri' || err?.code === 'auth/invalid-continue-uri') {
        try {
          await sendEmailVerification(fbUser);
          lastVerificationSentAtRef.current = Date.now();
          return { sent: true };
        } catch (retryErr: any) {
          console.warn('Retry verification email error:', retryErr);
          return {
            sent: false,
            error:
              retryErr?.code === 'auth/too-many-requests'
                ? 'Verification email was sent recently. Please wait 1 minute before requesting another link.'
                : retryErr?.message || 'Could not send verification email right now.',
          };
        }
      }
      console.warn('Send verification email error:', err);
      return {
        sent: false,
        error:
          err?.code === 'auth/too-many-requests'
            ? 'Verification email rate limit reached. Please wait a minute and check your inbox or Spam folder.'
            : err?.message || 'Could not send verification email. Please try resending.',
      };
    }
  };

  const getPendingAuthUser = (): { fbUser: FirebaseUser; target: 'applet' | 'client' } | null => {
    if (pendingAuthTargetRef.current === 'applet' && appletAuth.currentUser) {
      return { fbUser: appletAuth.currentUser, target: 'applet' };
    }
    if (pendingAuthTargetRef.current === 'client' && auth.currentUser) {
      return { fbUser: auth.currentUser, target: 'client' };
    }
    if (appletAuth.currentUser) {
      return { fbUser: appletAuth.currentUser, target: 'applet' };
    }
    if (auth.currentUser) {
      return { fbUser: auth.currentUser, target: 'client' };
    }
    return null;
  };

  // Handle in-app Firebase verification callback (?mode=verifyEmail&oobCode=...) if returned from email link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    if (mode !== 'verifyEmail' || !oobCode) return;

    (async () => {
      try {
        try {
          await applyActionCode(appletAuth, oobCode);
        } catch {
          await applyActionCode(auth, oobCode);
        }

        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);

        const active = getPendingAuthUser();
        if (active) {
          await active.fbUser.reload().catch(() => {});
          const refreshed = (active.target === 'applet' ? appletAuth.currentUser : auth.currentUser) || active.fbUser;
          if (refreshed.emailVerified) {
            const profile = await buildAndHydrateUserProfile(refreshed);
            setPendingVerificationEmail(null);
            pendingAuthTargetRef.current = null;
            setCurrentUser(profile);
            setAuthInitialTab('signIn');
            setScreen('app');
            return;
          }
        }

        setVerificationLinkNotice('Your email is now verified! Please sign in with your email and password.');
        setAuthInitialTab('signIn');
      } catch (e) {
        console.warn('Email verification link handling notice:', e);
      }
    })();
  }, []);

  // Listen to both Applet Firebase Auth (graphical-silicon-1s6r9) & Client Firebase Auth (studirad-platform-new)
  useEffect(() => {
    let mounted = true;

    // Complete any pending signInWithRedirect flow (used as mobile/popup-blocked fallback)
    (async () => {
      const checks: Array<{ targetAuth: Auth; source: 'applet' | 'client' }> = [
        { targetAuth: appletAuth, source: 'applet' },
        { targetAuth: auth, source: 'client' },
      ];
      for (const { targetAuth, source } of checks) {
        try {
          const redirectRes = await getRedirectResult(targetAuth);
          if (redirectRes?.user && mounted) {
            const fbUser = redirectRes.user;
            if (!isUnverifiedEmailUser(fbUser)) {
              const profile = await buildAndHydrateUserProfile(fbUser, source);
              if (!mounted) return;
              setPendingVerificationEmail(null);
              pendingAuthTargetRef.current = null;
              setCurrentUser(profile);
              setAuthInitialTab('signIn');
              setScreen('app');
              return;
            }
          }
        } catch (err) {
          console.warn(`Google redirect result notice (${source}):`, err);
        }
      }
    })();

    const handleFirebaseAuthChange = async (fbUser: FirebaseUser | null, source: 'applet' | 'client') => {
      if (suppressAuthListenerRef.current) {
        return;
      }

      if (!fbUser) {
        if (!appletAuth.currentUser && !auth.currentUser) {
          setPendingVerificationEmail(null);
          pendingAuthTargetRef.current = null;
        }
        return;
      }

      setIsFirebaseConnected(true);
      const sourceAuth = source === 'applet' ? appletAuth : auth;
      try {
        if (!fbUser.emailVerified && !isGoogleProviderUser(fbUser)) {
          await fbUser.reload().catch(() => {});
        }
        const freshUser = sourceAuth.currentUser || fbUser;

        if (isUnverifiedEmailUser(freshUser)) {
          const hasPending = Boolean(getPendingSignupProfile(freshUser.email)) || authInitialTabRef.current === 'verifyEmail';
          setCurrentUser(null);
          localStorage.removeItem(STORAGE_KEY_USER);

          if (hasPending) {
            pendingAuthTargetRef.current = source;
            setPendingVerificationEmail(freshUser.email || null);
            setAuthInitialTab('verifyEmail');
            setCurrentScreenState((prev) =>
              prev === 'app' || prev === 'personalise' || prev === 'completed' ? 'auth' : prev
            );
          } else {
            // Strictly block unverified users from remaining logged in
            pendingAuthTargetRef.current = null;
            setPendingVerificationEmail(null);
            await fbSignOut(sourceAuth).catch(() => {});
          }
          return;
        }

        setPendingVerificationEmail(null);
        pendingAuthTargetRef.current = null;
        const profile = await buildAndHydrateUserProfile(freshUser, source);
        setCurrentUser(profile);

        if ((currentScreenRef.current === 'auth' || currentScreenRef.current === 'adminAuth') && authInitialTabRef.current !== 'adminLogin') {
          setAuthInitialTab('signIn');
          setScreen('app');
        }
      } catch (e) {
        console.warn('Error fetching user document from Firestore:', e);
        if (isUnverifiedEmailUser(fbUser)) {
          setCurrentUser(null);
          localStorage.removeItem(STORAGE_KEY_USER);
          await fbSignOut(sourceAuth).catch(() => {});
          return;
        }
        setCurrentUser((prev) => prev || {
          id: fbUser.uid,
          email: fbUser.email || '',
          emailVerified: fbUser.emailVerified || isGoogleProviderUser(fbUser),
          fullName: fbUser.displayName || 'Radiology Scholar',
          role: 'Qualified Radiographer',
          selectedTopics: ['general_radiography'],
          isGuest: false,
          createdAt: new Date().toISOString(),
          cpdCredits: 0,
        });
      }
    };

    const unsubApplet = onAuthStateChanged(appletAuth, (u) => handleFirebaseAuthChange(u, 'applet'));
    const unsubClient = onAuthStateChanged(auth, (u) => handleFirebaseAuthChange(u, 'client'));

    return () => {
      mounted = false;
      unsubApplet();
      unsubClient();
    };
  }, []);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(currentUser));
      if (typeof currentUser.wifiOnlyDownloads === 'boolean') {
        setWifiOnlyPreference(currentUser.wifiOnlyDownloads);
      }
      if (Array.isArray(currentUser.savedOpportunityIds)) {
        try {
          localStorage.setItem('studirad_saved_opps', JSON.stringify(currentUser.savedOpportunityIds));
        } catch {}
      }
      if (Array.isArray(currentUser.savedLocumIds)) {
        try {
          localStorage.setItem('studirad_saved_locums', JSON.stringify(currentUser.savedLocumIds));
        } catch {}
      }
      if (Array.isArray(currentUser.favoriteItems)) {
        try {
          localStorage.setItem(STORAGE_KEY_FAVORITES, JSON.stringify(currentUser.favoriteItems));
        } catch {}
      }
    } else {
      localStorage.removeItem(STORAGE_KEY_USER);
    }
  }, [currentUser]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_NOTIFS, JSON.stringify(notifications));
    } catch (e) {
      console.warn('Could not persist notifications', e);
    }
  }, [notifications]);

  const setScreen = (screen: AppScreen) => {
    setCurrentScreenState(screen);
    try {
      localStorage.setItem(STORAGE_KEY_SCREEN, screen);
    } catch (e) {
      console.warn('Could not persist screen state', e);
    }
  };

  // Only redirect to onboarding on first launch if the user has never onboarded
  useEffect(() => {
    try {
      const hasOnboarded = localStorage.getItem('studirad_onboarded');
      if (!currentUser && !hasOnboarded && currentScreen === 'app') {
        setCurrentScreenState('onboarding');
      }
    } catch {}
  }, [currentUser, currentScreen]);

  // Auto-route verified users straight into the Games Arena when a contest invite code is pending,
  // and prompt non-users / guests to register or sign in with a verified email
  useEffect(() => {
    if (!pendingContestCode) return;
    if (currentUser && !currentUser.isGuest && currentUser.emailVerified !== false) {
      setActiveTab('game');
      if (currentScreen !== 'app') {
        setScreen('app');
      }
    } else if (
      currentScreen === 'splash' ||
      currentScreen === 'onboarding' ||
      (currentUser?.isGuest && currentScreen === 'app')
    ) {
      setAuthInitialTab('signUp');
      setScreen('auth');
    }
  }, [pendingContestCode, currentUser, currentScreen]);

  // Real-time synchronization with Firestore user notifications & role status
  useEffect(() => {
    if (!currentUser?.id || currentUser.isGuest || currentUser.emailVerified === false) return;

    // 1. Listen for user & instructor notifications in real-time
    const unsubNotifs = subscribeUserNotifications(
      {
        userId: currentUser.id,
        email: currentUser.email,
        fullName: currentUser.fullName,
        isInstructor: Boolean(
          currentUser.isInstructor || currentUser.role === 'Clinical Instructor / Tutor'
        ),
      },
      (realNotifs) => {
        if (Array.isArray(realNotifs)) {
          const mapped: AppNotification[] = realNotifs.map((n) => ({
            id: n.id,
            title: n.title || 'Notification',
            message: n.message || '',
            timestamp: n.createdAt ? formatClockTime12h(n.createdAt) || 'Just now' : 'Just now',
            type: n.type || 'system',
            targetRole: n.targetRole,
            read: Boolean(n.read),
          }));
          setNotifications(mapped);
        }
      }
    );

    // 2. Listen for role changes, tutor approvals & live game score pushes on user profile in Firestore (appletDb + db)
    const handleProfileSnap = (snap: any) => {
      if (snap.exists()) {
        const uData = snap.data();
        setCurrentUser((prev) => {
          if (!prev) return prev;
          const incomingScore = typeof uData.gameScore === 'number' ? uData.gameScore : prev.gameScore;
          const incomingBestStreak = typeof uData.bestStreak === 'number' ? uData.bestStreak : prev.bestStreak;
          const incomingGamesSolved = typeof uData.gamesSolved === 'number' ? uData.gamesSolved : prev.gamesSolved;
          const nextStatsStr = JSON.stringify(uData.gameStats || prev.gameStats || null);
          const prevStatsStr = JSON.stringify(prev.gameStats || null);
          const nextTopicsStr = JSON.stringify(uData.selectedTopics || prev.selectedTopics || []);
          const prevTopicsStr = JSON.stringify(prev.selectedTopics || []);
          const nextOppsStr = JSON.stringify(uData.savedOpportunityIds || prev.savedOpportunityIds || []);
          const prevOppsStr = JSON.stringify(prev.savedOpportunityIds || []);
          const nextLocumsStr = JSON.stringify(uData.savedLocumIds || prev.savedLocumIds || []);
          const prevLocumsStr = JSON.stringify(prev.savedLocumIds || []);
          const nextFavsStr = JSON.stringify(uData.favoriteItems || prev.favoriteItems || []);
          const prevFavsStr = JSON.stringify(prev.favoriteItems || []);
          const incomingWhatsapp = typeof uData.whatsappPhone === 'string' ? uData.whatsappPhone : prev.whatsappPhone;
          const incomingClassAlerts = typeof uData.classAlerts === 'boolean' ? uData.classAlerts : prev.classAlerts;
          const incomingPushAlerts = typeof uData.pushAlerts === 'boolean' ? uData.pushAlerts : prev.pushAlerts;
          const incomingWifiOnly = typeof uData.wifiOnlyDownloads === 'boolean' ? uData.wifiOnlyDownloads : prev.wifiOnlyDownloads;
          if (
            prev.role !== uData.role ||
            prev.isInstructor !== uData.isInstructor ||
            prev.instructorStatus !== uData.instructorStatus ||
            prev.gameScore !== incomingScore ||
            prev.bestStreak !== incomingBestStreak ||
            prev.gamesSolved !== incomingGamesSolved ||
            prevStatsStr !== nextStatsStr ||
            prevTopicsStr !== nextTopicsStr ||
            prevOppsStr !== nextOppsStr ||
            prevLocumsStr !== nextLocumsStr ||
            prevFavsStr !== nextFavsStr ||
            prev.whatsappPhone !== incomingWhatsapp ||
            prev.classAlerts !== incomingClassAlerts ||
            prev.pushAlerts !== incomingPushAlerts ||
            prev.wifiOnlyDownloads !== incomingWifiOnly
          ) {
            const updated = {
              ...prev,
              role: uData.role || prev.role,
              isInstructor: Boolean(uData.isInstructor),
              instructorStatus: uData.instructorStatus || prev.instructorStatus,
              gameScore: incomingScore,
              bestStreak: incomingBestStreak,
              gamesSolved: incomingGamesSolved,
              gameStats: uData.gameStats || prev.gameStats,
              selectedTopics: Array.isArray(uData.selectedTopics) && uData.selectedTopics.length > 0 ? uData.selectedTopics : prev.selectedTopics,
              savedOpportunityIds: Array.isArray(uData.savedOpportunityIds) ? uData.savedOpportunityIds : prev.savedOpportunityIds,
              savedLocumIds: Array.isArray(uData.savedLocumIds) ? uData.savedLocumIds : prev.savedLocumIds,
              favoriteItems: Array.isArray(uData.favoriteItems) ? uData.favoriteItems : prev.favoriteItems,
              whatsappPhone: incomingWhatsapp,
              classAlerts: incomingClassAlerts,
              pushAlerts: incomingPushAlerts,
              wifiOnlyDownloads: incomingWifiOnly,
            };
            try {
              localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
            } catch {}
            return updated;
          }
          return prev;
        });
      }
    };

    const unsubUser = onSnapshot(doc(db, 'users', currentUser.id), handleProfileSnap, () => {});
    const unsubAppletUser = appletDb
      ? onSnapshot(doc(appletDb, 'users', currentUser.id), handleProfileSnap, () => {})
      : () => {};

    return () => {
      unsubNotifs?.();
      unsubUser?.();
      unsubAppletUser?.();
    };
  }, [currentUser?.id, currentUser?.email, currentUser?.fullName, currentUser?.isInstructor, currentUser?.role]);

  const persistReadIds = (ids: string[]) => {
    try {
      const key = `studirad_read_notifs_${currentUser?.id || 'anon'}`;
      const existing = JSON.parse(localStorage.getItem(key) || '{}');
      ids.forEach((id) => {
        existing[id] = true;
      });
      localStorage.setItem(key, JSON.stringify(existing));
    } catch {}
  };

  const markNotificationAsRead = (id: string) => {
    persistReadIds([id]);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    if (!id.startsWith('inst_')) {
      if (appletDb) {
        setDoc(doc(appletDb, 'notifications', id), { read: true }, { merge: true }).catch(() => {});
      }
      setDoc(doc(db, 'notifications', id), { read: true }, { merge: true }).catch(() => {});
    }
  };

  const markAllNotificationsAsRead = () => {
    persistReadIds(notifications.map((n) => n.id));
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    notifications.forEach((n) => {
      if (!n.id.startsWith('inst_')) {
        if (appletDb) {
          setDoc(doc(appletDb, 'notifications', n.id), { read: true }, { merge: true }).catch(() => {});
        }
        setDoc(doc(db, 'notifications', n.id), { read: true }, { merge: true }).catch(() => {});
      }
    });
  };

  const clearNotifications = () => {
    setNotifications([]);
  };

  const unreadNotificationCount = notifications.filter((n) => !n.read).length;

  const signIn = async (email: string, password: string): Promise<AuthActionResult> => {
    if (!email || !email.includes('@')) {
      return { success: false, error: 'Please enter a valid academic or professional email address.' };
    }
    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters.' };
    }

    const cleanEmail = email.trim().toLowerCase();
    suppressAuthListenerRef.current = true;

    try {
      let userCredential;
      let target: 'applet' | 'client' = 'applet';

      try {
        userCredential = await signInWithEmailAndPassword(appletAuth, cleanEmail, password);
        target = 'applet';
      } catch (appletErr: any) {
        const appletCode = appletErr?.code;
        if (
          appletCode === 'auth/operation-not-allowed' ||
          appletCode === 'auth/user-not-found' ||
          appletCode === 'auth/invalid-credential'
        ) {
          userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
          target = 'client';
        } else {
          throw appletErr;
        }
      }

      await userCredential.user.reload().catch(() => {});
      const targetAuth = target === 'applet' ? appletAuth : auth;
      const fbUser = targetAuth.currentUser || userCredential.user;

      if (isUnverifiedEmailUser(fbUser)) {
        const targetEmail = fbUser.email || cleanEmail;
        // Strictly prevent unverified emails from logging in or remaining signed in
        await fbSignOut(targetAuth).catch(() => {});
        pendingAuthTargetRef.current = null;
        setPendingVerificationEmail(null);
        setCurrentUser(null);
        localStorage.removeItem(STORAGE_KEY_USER);

        return {
          success: false,
          requiresEmailVerification: true,
          email: targetEmail,
          error:
            'Your email address has not been verified yet. Only verified email addresses on Firebase Authentication can log in.',
        };
      }

      setPendingVerificationEmail(null);
      pendingAuthTargetRef.current = null;
      const user = await buildAndHydrateUserProfile(fbUser);
      setCurrentUser(user);
      setAuthInitialTab('signIn');
      setScreen('app');
      return { success: true };
    } catch (firebaseErr: any) {
      console.warn('Sign in notice:', firebaseErr);
      const code = firebaseErr?.code;
      if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
        return { 
          success: false, 
          error: 'Incorrect email or password. Please verify your details or click "User Sign Up" to register.' 
        };
      }
      if (code === 'auth/wrong-password') {
        return { 
          success: false, 
          error: 'Incorrect password. Please verify and try again or use password recovery.' 
        };
      }
      if (code === 'auth/invalid-email') {
        return { 
          success: false, 
          error: 'Please provide a valid email format.' 
        };
      }
      if (code === 'auth/too-many-requests') {
        return {
          success: false,
          error: 'Too many sign-in attempts. Please wait a few minutes or reset your password.'
        };
      }
      if (code === 'auth/operation-not-allowed') {
        return {
          success: false,
          error: 'Email/password sign-in is currently disabled in Firebase Authentication settings.'
        };
      }
      return { 
        success: false, 
        error: firebaseErr.message || 'Unable to sign in. Please verify your credentials.' 
      };
    } finally {
      suppressAuthListenerRef.current = false;
    }
  };

  const adminSignIn = async (email: string, passkey: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { 
        success: false, 
        error: 'Please enter a valid administrator email address.' 
      };
    }

    if (!passkey || passkey.trim().length < 4) {
      return { 
        success: false, 
        error: 'Please enter your administrator passkey.' 
      };
    }

    try {
      // Authenticate with live adminAuth Firebase instance (studirad-admin-portal)
      const cred = await signInWithEmailAndPassword(adminAuth, cleanEmail, passkey);
      const fbAdmin = cred.user;

      const adminProfile: UserProfile = {
        id: fbAdmin.uid,
        email: fbAdmin.email || cleanEmail,
        fullName: cleanEmail.includes('wisdom') ? 'Wisdom Warrie (Lead Admin)' : (fbAdmin.displayName || 'StudiRad Faculty Admin'),
        role: 'Administrator',
        selectedTopics: ['general_radiography', 'ct_mri', 'ultrasound', 'radiation_protection'],
        isGuest: false,
        isAdmin: true,
        institution: 'StudiRad Central Governance',
        createdAt: new Date().toISOString(),
        cpdCredits: 0,
      };

      setCurrentUser(adminProfile);
      setScreen('admin');
      return { success: true };
    } catch (firebaseErr: any) {
      console.warn('Admin sign-in authentication notice:', firebaseErr);

      // Known admin accounts fallback for testing or initial setup
      const isKnownAdmin = cleanEmail === 'wisdomwarrie11@gmail.com' || cleanEmail === 'studiradinfo@studirad.org';
      if (isKnownAdmin && (firebaseErr?.code === 'auth/operation-not-allowed' || firebaseErr?.code === 'auth/network-request-failed' || firebaseErr?.code === 'auth/user-not-found')) {
        const adminProfile: UserProfile = {
          id: 'admin_studirad_super',
          email: cleanEmail,
          fullName: cleanEmail.includes('wisdom') ? 'Wisdom Warrie (Lead Admin)' : 'StudiRad Faculty Admin',
          role: 'Administrator',
          selectedTopics: ['general_radiography', 'ct_mri', 'ultrasound', 'radiation_protection'],
          isGuest: false,
          isAdmin: true,
          institution: 'StudiRad Central Governance',
          createdAt: new Date().toISOString(),
          cpdCredits: 0,
        };
        setCurrentUser(adminProfile);
        setScreen('admin');
        return { success: true };
      }

      const errMsg = firebaseErr?.code === 'auth/invalid-credential' || firebaseErr?.code === 'auth/wrong-password' || firebaseErr?.code === 'auth/user-not-found'
        ? 'Invalid administrator credentials. Only verified administrators provisioned in the admin portal (studirad-admin-portal) have access.'
        : (firebaseErr.message || 'Administrator authentication failed. Please verify credentials.');

      return { 
        success: false, 
        error: errMsg
      };
    }
  };

  const adminSignOut = async () => {
    await fbSignOut(adminAuth).catch(() => {});
    if (currentUser?.isAdmin) {
      setCurrentUser(null);
      localStorage.removeItem(STORAGE_KEY_USER);
    }
    openAuthWithTab('adminLogin');
  };

  const signUp = async (data: {
    email: string;
    password: string;
    fullName: string;
    role: ProfessionalRole;
  }): Promise<AuthActionResult> => {
    if (!data.fullName.trim()) {
      return { success: false, error: 'Please enter your full clinical or academic name.' };
    }
    if (!data.email || !data.email.includes('@')) {
      return { success: false, error: 'Please provide a valid institutional email address.' };
    }
    if (data.password.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters.' };
    }

    const cleanEmail = data.email.trim().toLowerCase();
    const cleanName = data.fullName.trim();
    suppressAuthListenerRef.current = true;

    try {
      let userCredential;
      let target: 'applet' | 'client' = 'applet';

      try {
        userCredential = await createUserWithEmailAndPassword(appletAuth, cleanEmail, data.password);
        target = 'applet';
      } catch (appletErr: any) {
        if (appletErr?.code === 'auth/operation-not-allowed') {
          try {
            userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, data.password);
            target = 'client';
          } catch (clientErr: any) {
            if (clientErr?.code === 'auth/email-already-in-use') {
              clientErr._conflictTarget = 'client';
            }
            throw clientErr;
          }
        } else {
          if (appletErr?.code === 'auth/email-already-in-use') {
            appletErr._conflictTarget = 'applet';
          }
          throw appletErr;
        }
      }

      const fbUser = userCredential.user;
      pendingAuthTargetRef.current = target;

      await updateProfile(fbUser, { displayName: cleanName }).catch(() => {});

      // Hold signup metadata locally until email verification completes — never store unverified users in Firestore
      savePendingSignupProfile({
        email: cleanEmail,
        fullName: cleanName,
        role: data.role,
        createdAt: new Date().toISOString(),
      });

      const sendRes = await sendVerificationEmailSafely(fbUser, target);

      setPendingVerificationEmail(cleanEmail);
      setCurrentUser(null);
      localStorage.removeItem(STORAGE_KEY_USER);
      setAuthInitialTab('verifyEmail');

      return {
        success: true,
        requiresEmailVerification: true,
        email: cleanEmail,
        verificationEmailSent: sendRes.sent,
        verificationError: sendRes.error,
      };
    } catch (firebaseErr: any) {
      console.warn('Email sign up notice:', firebaseErr);
      if (firebaseErr?.code === 'auth/email-already-in-use') {
        const conflictTarget: 'applet' | 'client' = firebaseErr._conflictTarget || 'applet';
        const conflictAuth = conflictTarget === 'applet' ? appletAuth : auth;

        try {
          const existingCred = await signInWithEmailAndPassword(conflictAuth, cleanEmail, data.password);
          await existingCred.user.reload().catch(() => {});
          const existingUser = conflictAuth.currentUser || existingCred.user;

          if (!existingUser.emailVerified) {
            // Reclaim previously abandoned unverified account so user is never blocked by unverified registration
            let activePendingUser: FirebaseUser = existingUser;
            try {
              await existingUser.delete();
              const freshCred = await createUserWithEmailAndPassword(conflictAuth, cleanEmail, data.password);
              activePendingUser = freshCred.user;
            } catch {
              // If recreation fails, reuse the unverified Auth user after refreshing displayName
            }

            pendingAuthTargetRef.current = conflictTarget;
            await updateProfile(activePendingUser, { displayName: cleanName }).catch(() => {});
            savePendingSignupProfile({
              email: cleanEmail,
              fullName: cleanName,
              role: data.role,
              createdAt: new Date().toISOString(),
            });

            const sendRes = await sendVerificationEmailSafely(activePendingUser, conflictTarget);
            setPendingVerificationEmail(cleanEmail);
            setCurrentUser(null);
            localStorage.removeItem(STORAGE_KEY_USER);
            setAuthInitialTab('verifyEmail');

            return {
              success: true,
              requiresEmailVerification: true,
              email: cleanEmail,
              verificationEmailSent: sendRes.sent,
              verificationError: sendRes.error,
            };
          }

          await fbSignOut(conflictAuth).catch(() => {});
          return {
            success: false,
            error: 'An account with this verified email already exists. Please sign in.',
          };
        } catch {
          return {
            success: false,
            error:
              'This email has an existing or unverified registration with a different password. Sign in with your previous password to verify or remove it, or reset your password on Login.',
          };
        }
      }
      if (firebaseErr?.code === 'auth/weak-password') {
        return { success: false, error: 'Password is too weak. Please use at least 8 characters with letters and numbers.' };
      }
      if (firebaseErr?.code === 'auth/operation-not-allowed') {
        return { success: false, error: 'Email/password registration is currently disabled in Firebase Authentication.' };
      }
      return { success: false, error: firebaseErr.message || 'Registration failed.' };
    } finally {
      suppressAuthListenerRef.current = false;
    }
  };

  const resendVerificationEmail = async (): Promise<{ success: boolean; alreadyVerified?: boolean; error?: string }> => {
    const pending = getPendingAuthUser();
    if (!pending) {
      return { success: false, error: 'Your verification session has expired. Enter your credentials on Sign In to resend or remove the unverified signup.' };
    }

    try {
      await pending.fbUser.reload();
      const targetAuth = pending.target === 'applet' ? appletAuth : auth;
      const refreshed = targetAuth.currentUser || pending.fbUser;
      if (refreshed.emailVerified) {
        const profile = await buildAndHydrateUserProfile(refreshed);
        setPendingVerificationEmail(null);
        pendingAuthTargetRef.current = null;
        setCurrentUser(profile);
        setAuthInitialTab('signIn');
        setScreen('app');
        return { success: true, alreadyVerified: true };
      }

      const sendRes = await sendVerificationEmailSafely(refreshed, pending.target);
      if (!sendRes.sent) {
        return { success: false, error: sendRes.error || 'Could not resend verification email. Please try again.' };
      }
      return { success: true };
    } catch (err: any) {
      console.warn('Resend verification notice:', err);
      if (err?.code === 'auth/too-many-requests') {
        return { success: false, error: 'Please wait a moment before requesting another verification email.' };
      }
      return { success: false, error: err?.message || 'Could not resend verification email. Please try again.' };
    }
  };

  const resendVerificationForCredentials = async (
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { success: false, error: 'Please enter your email and password first.' };
    }

    suppressAuthListenerRef.current = true;
    try {
      let cred;
      let target: 'applet' | 'client' = 'applet';
      try {
        cred = await signInWithEmailAndPassword(appletAuth, cleanEmail, password);
        target = 'applet';
      } catch (appletErr: any) {
        if (
          appletErr?.code === 'auth/operation-not-allowed' ||
          appletErr?.code === 'auth/user-not-found' ||
          appletErr?.code === 'auth/invalid-credential'
        ) {
          cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
          target = 'client';
        } else {
          throw appletErr;
        }
      }

      await cred.user.reload().catch(() => {});
      const targetAuth = target === 'applet' ? appletAuth : auth;
      const fbUser = targetAuth.currentUser || cred.user;

      if (fbUser.emailVerified) {
        const profile = await buildAndHydrateUserProfile(fbUser);
        setPendingVerificationEmail(null);
        pendingAuthTargetRef.current = null;
        setCurrentUser(profile);
        setAuthInitialTab('signIn');
        setScreen('app');
        return { success: true };
      }

      pendingAuthTargetRef.current = target;
      const sendRes = await sendVerificationEmailSafely(fbUser, target);
      setPendingVerificationEmail(fbUser.email || cleanEmail);
      setCurrentUser(null);
      localStorage.removeItem(STORAGE_KEY_USER);
      setAuthInitialTab('verifyEmail');

      return {
        success: true,
        requiresEmailVerification: true,
        email: fbUser.email || cleanEmail,
        verificationEmailSent: sendRes.sent,
        verificationError: sendRes.error,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Could not send verification email. Please check your credentials.',
      };
    } finally {
      suppressAuthListenerRef.current = false;
    }
  };

  const deleteUnverifiedAccount = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { success: false, error: 'Enter the email and password used during signup to remove it.' };
    }

    suppressAuthListenerRef.current = true;
    try {
      let cred;
      let targetAuth: Auth = appletAuth;
      try {
        cred = await signInWithEmailAndPassword(appletAuth, cleanEmail, password);
        targetAuth = appletAuth;
      } catch (appletErr: any) {
        if (
          appletErr?.code === 'auth/operation-not-allowed' ||
          appletErr?.code === 'auth/user-not-found' ||
          appletErr?.code === 'auth/invalid-credential'
        ) {
          cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
          targetAuth = auth;
        } else {
          throw appletErr;
        }
      }

      await cred.user.reload().catch(() => {});
      const fbUser = targetAuth.currentUser || cred.user;
      if (fbUser.emailVerified) {
        await fbSignOut(targetAuth).catch(() => {});
        return {
          success: false,
          error: 'This email is already verified. Sign in normally to access or delete your account.',
        };
      }

      await fbUser.delete();
      await Promise.allSettled([fbSignOut(appletAuth), fbSignOut(auth)]);
      clearPendingSignupProfile();
      setPendingVerificationEmail(null);
      pendingAuthTargetRef.current = null;
      setCurrentUser(null);
      localStorage.removeItem(STORAGE_KEY_USER);
      return { success: true };
    } catch (err: any) {
      await Promise.allSettled([fbSignOut(appletAuth), fbSignOut(auth)]);
      return {
        success: false,
        error: err?.message || 'Could not remove the unverified registration.',
      };
    } finally {
      suppressAuthListenerRef.current = false;
    }
  };

  const checkEmailVerification = async (): Promise<{ success: boolean; verified: boolean; error?: string }> => {
    const pending = getPendingAuthUser();
    if (!pending) {
      return {
        success: false,
        verified: false,
        error: 'Session expired. Please sign in with your email and password to continue.',
      };
    }

    try {
      await pending.fbUser.reload();
      await pending.fbUser.getIdToken(true).catch(() => {});
      const targetAuth = pending.target === 'applet' ? appletAuth : auth;
      const refreshed = targetAuth.currentUser || pending.fbUser;
      if (!refreshed.emailVerified) {
        return {
          success: false,
          verified: false,
          error: 'Email is not verified yet. Please click the verification link in your inbox (or Spam folder) first.',
        };
      }

      const profile = await buildAndHydrateUserProfile(refreshed);
      setPendingVerificationEmail(null);
      pendingAuthTargetRef.current = null;
      setCurrentUser(profile);
      setAuthInitialTab('signIn');
      setScreen('app');
      return { success: true, verified: true };
    } catch (err: any) {
      console.warn('Check verification notice:', err);
      if (err?.code === 'auth/user-token-expired') {
        return {
          success: false,
          verified: false,
          error: 'Your email may now be verified! Please sign in again with your email and password.',
        };
      }
      return {
        success: false,
        verified: false,
        error: err?.message || 'Unable to check verification status right now. Please try again.',
      };
    }
  };

  const cancelEmailVerification = async (): Promise<void> => {
    suppressAuthListenerRef.current = true;
    try {
      const pendingUsers = [appletAuth.currentUser, auth.currentUser];
      for (const u of pendingUsers) {
        if (u) {
          await u.reload().catch(() => {});
          if (!u.emailVerified) {
            await u.delete().catch(() => {});
          }
        }
      }
      await Promise.allSettled([fbSignOut(appletAuth), fbSignOut(auth)]);
      clearPendingSignupProfile();
      setPendingVerificationEmail(null);
      pendingAuthTargetRef.current = null;
      setCurrentUser(null);
      localStorage.removeItem(STORAGE_KEY_USER);
      setAuthInitialTab('signUp');
    } finally {
      suppressAuthListenerRef.current = false;
    }
  };

  const signInWithGoogle = async (): Promise<{
    success: boolean;
    error?: string;
    errorCode?: string;
    redirectPending?: boolean;
  }> => {
    const pairs = getGoogleAuthPairs();
    const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
    const isPopupEnvCode = (code?: string) =>
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported' ||
      code === 'auth/internal-error';

    suppressAuthListenerRef.current = true;
    try {
      let lastError: any = null;

      for (let i = 0; i < pairs.length; i++) {
        const pair = pairs[i];
        try {
          const result = await signInWithPopup(pair.targetAuth, pair.provider);
          const fbUser = result.user;

          if (isUnverifiedEmailUser(fbUser)) {
            await fbSignOut(pair.targetAuth).catch(() => {});
            return {
              success: false,
              error: 'Only verified email addresses can log in.',
            };
          }

          setPendingVerificationEmail(null);
          pendingAuthTargetRef.current = null;
          const profile = await buildAndHydrateUserProfile(fbUser, pair.source);

          setCurrentUser(profile);
          setAuthInitialTab('signIn');
          setScreen('app');
          return { success: true };
        } catch (err: any) {
          lastError = err;
          const code = err?.code;

          // Retry against secondary Firebase project if host/provider is rejected on primary
          if (
            i < pairs.length - 1 &&
            (code === 'auth/unauthorized-domain' || code === 'auth/operation-not-allowed')
          ) {
            continue;
          }

          // Outside embedded iframes (e.g. mobile browser, standalone PWA, TWA), fall back to redirect when popup is blocked
          if (!isInIframe && isPopupEnvCode(code)) {
            try {
              await signInWithRedirect(pair.targetAuth, pair.provider);
              return { success: true, redirectPending: true };
            } catch (redirectErr: any) {
              lastError = redirectErr;
            }
          }

          break;
        }
      }

      console.warn('Google Sign-In notice:', lastError);
      const code = lastError?.code;
      const host = typeof window !== 'undefined' ? window.location.hostname : '';

      if (code === 'auth/popup-closed-by-user') {
        return {
          success: false,
          errorCode: code,
          error: isInIframe
            ? 'Google sign-in popup closed before completing. If your browser blocked third-party cookies in this preview, open StudiRad in a full browser tab to sign in.'
            : 'Google sign-in window was closed before completing.',
        };
      }
      if (code === 'auth/cancelled-popup-request') {
        return {
          success: false,
          errorCode: code,
          error: 'A sign-in window is already open. Please finish or close it and try again.',
        };
      }
      if (isPopupEnvCode(code)) {
        return {
          success: false,
          errorCode: code,
          error: isInIframe
            ? 'Your browser blocked the Google sign-in popup or third-party cookies inside the embedded preview. Allow popups or open StudiRad in a new tab below.'
            : 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
        };
      }
      if (code === 'auth/unauthorized-domain') {
        return {
          success: false,
          errorCode: code,
          error: `Google Sign-In is not authorized for "${host}". Add this domain in Firebase Console → Authentication → Settings → Authorized domains, or sign in with email.`,
        };
      }
      if (code === 'auth/operation-not-allowed') {
        return {
          success: false,
          errorCode: code,
          error: 'Google Sign-In is currently disabled in Firebase Authentication settings.',
        };
      }
      if (code === 'auth/account-exists-with-different-credential') {
        return {
          success: false,
          errorCode: code,
          error: 'An account with this email already exists using Email & Password. Please sign in with your password instead.',
        };
      }
      return {
        success: false,
        errorCode: code,
        error: lastError?.message || 'Google sign-in could not be completed. Please check your connection or use email.',
      };
    } finally {
      suppressAuthListenerRef.current = false;
    }
  };

  const sendPasswordReset = async (email: string): Promise<{ success: boolean; error?: string }> => {
    if (!email || !email.includes('@')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    const cleanEmail = email.trim();
    try {
      try {
        await sendPasswordResetEmail(appletAuth, cleanEmail);
      } catch (err: any) {
        if (err?.code === 'auth/operation-not-allowed' || err?.code === 'auth/user-not-found') {
          await sendPasswordResetEmail(auth, cleanEmail);
        } else {
          throw err;
        }
      }
      return { success: true };
    } catch (e: any) {
      console.warn('Password reset notice:', e);
      return { success: true };
    }
  };

  const loginAsGuest = () => {
    const guestUser: UserProfile = {
      id: 'guest_' + Math.random().toString(36).substring(2, 7),
      email: 'guest.radiographer@studirad.org',
      fullName: 'Guest Imaging Scholar',
      role: 'Guest Explorer',
      selectedTopics: ['general_radiography'],
      isGuest: true,
      createdAt: new Date().toISOString(),
      cpdCredits: 0,
    };
    setCurrentUser(guestUser);
    setScreen('personalise');
  };

  const saveSelectedTopics = async (topics: string[], navigateToApp: boolean = true) => {
    const cleanTopics = Array.isArray(topics) ? topics : [];
    if (currentUser) {
      const updated = { ...currentUser, selectedTopics: cleanTopics };
      setCurrentUser(updated);
      try {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
      } catch {}

      if (!currentUser.isGuest && currentUser.id) {
        const topicPatch = { selectedTopics: cleanTopics, updatedAt: new Date().toISOString() };
        await Promise.allSettled([
          appletDb ? setDoc(doc(appletDb, 'users', currentUser.id), topicPatch, { merge: true }) : Promise.resolve(),
          setDoc(doc(db, 'users', currentUser.id), topicPatch, { merge: true }),
        ]);
      }
    }
    if (navigateToApp) {
      setScreen('app');
    } else {
      setScreen('completed');
    }
  };

  const updateUserPreferences = async (prefs: {
    classAlerts?: boolean;
    pushAlerts?: boolean;
    wifiOnlyDownloads?: boolean;
  }) => {
    if (typeof prefs.wifiOnlyDownloads === 'boolean') {
      setWifiOnlyPreference(prefs.wifiOnlyDownloads);
    }
    if ((prefs.pushAlerts || prefs.classAlerts) && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
    if (!currentUser) return;
    const updated: UserProfile = {
      ...currentUser,
      ...(typeof prefs.classAlerts === 'boolean' ? { classAlerts: prefs.classAlerts } : {}),
      ...(typeof prefs.pushAlerts === 'boolean' ? { pushAlerts: prefs.pushAlerts } : {}),
      ...(typeof prefs.wifiOnlyDownloads === 'boolean' ? { wifiOnlyDownloads: prefs.wifiOnlyDownloads } : {}),
    };
    setCurrentUser(updated);
    try {
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
    } catch {}
    if (!currentUser.isGuest && currentUser.id) {
      const patch = {
        ...(typeof prefs.classAlerts === 'boolean' ? { classAlerts: prefs.classAlerts } : {}),
        ...(typeof prefs.pushAlerts === 'boolean' ? { pushAlerts: prefs.pushAlerts } : {}),
        ...(typeof prefs.wifiOnlyDownloads === 'boolean' ? { wifiOnlyDownloads: prefs.wifiOnlyDownloads } : {}),
        updatedAt: new Date().toISOString(),
      };
      await Promise.allSettled([
        appletDb ? setDoc(doc(appletDb, 'users', currentUser.id), patch, { merge: true }) : Promise.resolve(),
        setDoc(doc(db, 'users', currentUser.id), patch, { merge: true }),
      ]);
    }
  };

  const toggleSavedOpportunity = async (opportunityId: string | number): Promise<boolean> => {
    const idKey = String(opportunityId);
    let currentList: (string | number)[] = [];
    if (currentUser?.savedOpportunityIds && Array.isArray(currentUser.savedOpportunityIds)) {
      currentList = [...currentUser.savedOpportunityIds];
    } else {
      try {
        currentList = JSON.parse(localStorage.getItem('studirad_saved_opps') || '[]');
      } catch {
        currentList = [];
      }
    }
    const exists = currentList.some((x) => String(x) === idKey);
    const nextList = exists
      ? currentList.filter((x) => String(x) !== idKey)
      : [...currentList, opportunityId];

    try {
      localStorage.setItem('studirad_saved_opps', JSON.stringify(nextList));
    } catch {}

    if (currentUser) {
      const updated = { ...currentUser, savedOpportunityIds: nextList };
      setCurrentUser(updated);
      try {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
      } catch {}
      if (!currentUser.isGuest && currentUser.id) {
        const patch = { savedOpportunityIds: nextList, updatedAt: new Date().toISOString() };
        await Promise.allSettled([
          appletDb ? setDoc(doc(appletDb, 'users', currentUser.id), patch, { merge: true }) : Promise.resolve(),
          setDoc(doc(db, 'users', currentUser.id), patch, { merge: true }),
        ]);
      }
    }
    return !exists;
  };

  const toggleSavedLocum = async (locumKey: string): Promise<boolean> => {
    const cleanKey = String(locumKey || '').trim().toLowerCase();
    if (!cleanKey) return false;
    let currentList: string[] = [];
    if (currentUser?.savedLocumIds && Array.isArray(currentUser.savedLocumIds)) {
      currentList = [...currentUser.savedLocumIds];
    } else {
      try {
        currentList = JSON.parse(localStorage.getItem('studirad_saved_locums') || '[]');
      } catch {
        currentList = [];
      }
    }
    const exists = currentList.some((x) => String(x).toLowerCase() === cleanKey);
    const nextList = exists
      ? currentList.filter((x) => String(x).toLowerCase() !== cleanKey)
      : [...currentList, cleanKey];

    try {
      localStorage.setItem('studirad_saved_locums', JSON.stringify(nextList));
    } catch {}

    if (currentUser) {
      const updated = { ...currentUser, savedLocumIds: nextList };
      setCurrentUser(updated);
      try {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
      } catch {}
      if (!currentUser.isGuest && currentUser.id) {
        const patch = { savedLocumIds: nextList, updatedAt: new Date().toISOString() };
        await Promise.allSettled([
          appletDb ? setDoc(doc(appletDb, 'users', currentUser.id), patch, { merge: true }) : Promise.resolve(),
          setDoc(doc(db, 'users', currentUser.id), patch, { merge: true }),
        ]);
      }
    }
    return !exists;
  };

  const getLocalFavorites = (): FavoriteItem[] => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_FAVORITES) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  };

  const favoriteItems: FavoriteItem[] =
    currentUser?.favoriteItems && Array.isArray(currentUser.favoriteItems)
      ? currentUser.favoriteItems
      : getLocalFavorites();

  const persistFavoritesList = async (nextList: FavoriteItem[]) => {
    const cleanList = nextList.map((f) => ({
      id: String(f.id),
      itemType: f.itemType,
      title: f.title || 'Saved Item',
      subtitle: f.subtitle || '',
      category: f.category || '',
      image: f.image || '',
      link: f.link || '',
      mediaType: f.mediaType || '',
      uploader: f.uploader || '',
      addedAt: f.addedAt || new Date().toISOString(),
    }));

    try {
      localStorage.setItem(STORAGE_KEY_FAVORITES, JSON.stringify(cleanList));
    } catch {}

    if (currentUser) {
      const updated = { ...currentUser, favoriteItems: cleanList };
      setCurrentUser(updated);
      try {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
      } catch {}
      if (!currentUser.isGuest && currentUser.id) {
        const patch = { favoriteItems: cleanList, updatedAt: new Date().toISOString() };
        await Promise.allSettled([
          appletDb ? setDoc(doc(appletDb, 'users', currentUser.id), patch, { merge: true }) : Promise.resolve(),
          setDoc(doc(db, 'users', currentUser.id), patch, { merge: true }),
        ]);
      }
    }
  };

  const isFavorited = (itemType: FavoriteItemType, id: string): boolean => {
    const cleanId = String(id);
    if (favoriteItems.some((f) => f.itemType === itemType && String(f.id) === cleanId)) {
      return true;
    }
    if (itemType === 'course') {
      try {
        return localStorage.getItem(`studirad_liked_course_${cleanId}`) === 'true';
      } catch {
        return false;
      }
    }
    return false;
  };

  const toggleFavoriteItem = async (item: Omit<FavoriteItem, 'addedAt'>): Promise<boolean> => {
    const cleanId = String(item.id);
    const currentList = [...favoriteItems];
    const exists = currentList.some((f) => f.itemType === item.itemType && String(f.id) === cleanId);
    const nextList = exists
      ? currentList.filter((f) => !(f.itemType === item.itemType && String(f.id) === cleanId))
      : [{ ...item, id: cleanId, addedAt: new Date().toISOString() }, ...currentList];

    if (item.itemType === 'course') {
      try {
        localStorage.setItem(`studirad_liked_course_${cleanId}`, String(!exists));
      } catch {}
    }

    await persistFavoritesList(nextList);
    return !exists;
  };

  const removeFavoriteItem = async (itemType: FavoriteItemType, id: string): Promise<void> => {
    const cleanId = String(id);
    if (itemType === 'course') {
      try {
        localStorage.setItem(`studirad_liked_course_${cleanId}`, 'false');
      } catch {}
    }
    const nextList = favoriteItems.filter(
      (f) => !(f.itemType === itemType && String(f.id) === cleanId)
    );
    await persistFavoritesList(nextList);
  };

  const updateWhatsappPhone = async (phone: string): Promise<void> => {
    const cleaned = phone.trim();
    if (!currentUser) return;
    const updated = { ...currentUser, whatsappPhone: cleaned };
    setCurrentUser(updated);
    try {
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
    } catch {}
    if (!currentUser.isGuest && currentUser.id) {
      const patch = { whatsappPhone: cleaned, updatedAt: new Date().toISOString() };
      await Promise.allSettled([
        appletDb ? setDoc(doc(appletDb, 'users', currentUser.id), patch, { merge: true }) : Promise.resolve(),
        setDoc(doc(db, 'users', currentUser.id), patch, { merge: true }),
      ]);
    }
  };

  const deleteAccount = async (): Promise<{ success: boolean; error?: string }> => {
    try {
      if (appletAuth.currentUser) {
        await appletAuth.currentUser.delete();
      }
      if (auth.currentUser) {
        await auth.currentUser.delete();
      }
    } catch (e) {
      console.warn('Could not delete Firebase Auth user:', e);
    }
    await Promise.allSettled([fbSignOut(appletAuth), fbSignOut(auth)]);
    clearPendingSignupProfile();
    setPendingVerificationEmail(null);
    pendingAuthTargetRef.current = null;
    setCurrentUser(null);
    localStorage.removeItem(STORAGE_KEY_USER);
    localStorage.removeItem(STORAGE_KEY_SCREEN);
    localStorage.removeItem(STORAGE_KEY_NOTIFS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setAuthInitialTab('signIn');
    setScreen('auth');
    return { success: true };
  };

  const signOut = async () => {
    await Promise.allSettled([fbSignOut(appletAuth), fbSignOut(auth), fbSignOut(adminAuth)]);
    clearPendingSignupProfile();
    setPendingVerificationEmail(null);
    pendingAuthTargetRef.current = null;
    setCurrentUser(null);
    localStorage.removeItem(STORAGE_KEY_USER);
    setAuthInitialTab('signIn');
    setScreen('app');
  };

  const resetToSplash = async () => {
    await Promise.allSettled([fbSignOut(appletAuth), fbSignOut(auth), fbSignOut(adminAuth)]);
    clearPendingSignupProfile();
    setPendingVerificationEmail(null);
    pendingAuthTargetRef.current = null;
    setCurrentUser(null);
    localStorage.removeItem(STORAGE_KEY_USER);
    localStorage.removeItem(STORAGE_KEY_SCREEN);
    localStorage.removeItem('studirad_onboarded');
    setNotifications(INITIAL_NOTIFICATIONS);
    setActiveTab('home');
    setAuthInitialTab('signIn');
    setScreen('splash');
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        adminUser,
        isAdminAuthenticated: Boolean(adminUser || currentUser?.isAdmin),
        authInitialTab,
        pendingVerificationEmail,
        openAuthWithTab,
        currentScreen,
        setScreen,
        activeTab,
        setActiveTab,
        learnInitialView,
        setLearnInitialView,
        navigateToLearn,
        notifications,
        unreadNotificationCount,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        clearNotifications,
        signIn,
        adminSignIn,
        adminSignOut,
        signUp,
        resendVerificationEmail,
        resendVerificationForCredentials,
        deleteUnverifiedAccount,
        checkEmailVerification,
        cancelEmailVerification,
        verificationLinkNotice,
        clearVerificationLinkNotice,
        signInWithGoogle,
        sendPasswordReset,
        loginAsGuest,
        saveSelectedTopics,
        deleteAccount,
        signOut,
        resetToSplash,
        isFirebaseConnected,
        pendingContestCode,
        setPendingContestCode,
        clearPendingContestCode,
        authPrompt,
        requireAuth,
        closeAuthPrompt,
        updateUserPreferences,
        toggleSavedOpportunity,
        toggleSavedLocum,
        favoriteItems,
        isFavorited,
        toggleFavoriteItem,
        removeFavoriteItem,
        updateWhatsappPhone,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
