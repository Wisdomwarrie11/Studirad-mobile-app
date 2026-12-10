import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { scrollToTopInstant } from '../../utils/scrollTop';
import { Course, LiveClass, Opportunity, Tutor, ResearchService, TutorBooking } from '../../types';
import { MOCK_QUIZ } from '../../data/mockData';
import { AppHeader } from './AppHeader';
import { BottomTabBar } from './BottomTabBar';
import { NotificationCenter } from '../drawers/NotificationCenter';
import { ProfileDrawer } from '../drawers/ProfileDrawer';
import { HomeTab } from '../tabs/HomeTab';
import { LearnTab } from '../tabs/LearnTab';
import { SearchTab } from '../tabs/SearchTab';
import { ProfileTab } from '../tabs/ProfileTab';
import { AiTutorTab } from '../tabs/AiTutorTab';
import { ServicesTab } from '../tabs/ServicesTab';
import { ExploreTab } from '../tabs/ExploreTab';
import { RadiographyMarbleGame } from '../game/RadiographyMarbleGame';
import { contestSocket } from '../../services/contestSocketService';
import { formatGameModeLabel } from '../../services/contestService';
import {
  createTutorBookingInFirestore,
  subscribeUserTutorBookings,
  saveQuizAttemptToFirestore,
} from '../../services/firebaseDataService';
import type { IncomingChallengePayload } from '../../types/contest';
import { ArrowLeft, Swords, X } from 'lucide-react';

// Interactive Modals
import { CourseDetailsModal } from '../modals/CourseDetailsModal';
import { CoursePlayerModal } from '../modals/CoursePlayerModal';
import { LiveClassModal } from '../modals/LiveClassModal';
import { QuizRunnerModal } from '../modals/QuizRunnerModal';
import { OpportunityDetailsModal } from '../modals/OpportunityDetailsModal';
import { TutorBookingModal } from '../modals/TutorBookingModal';
import { ResearchRequestModal } from '../modals/ResearchRequestModal';
import { AuthRequiredModal } from '../modals/AuthRequiredModal';
import { OfflineIndicator } from '../common/OfflineIndicator';
import { OfflineStudyPackModal } from '../modals/OfflineStudyPackModal';

export const MainAppShell: React.FC = () => {
  const { 
    currentUser,
    activeTab, 
    setActiveTab, 
    setScreen, 
    authPrompt, 
    closeAuthPrompt, 
    requireAuth,
    learnInitialView,
    setPendingContestCode
  } = useAuth();
  const mainScrollRef = useRef<HTMLElement>(null);
  const hasAccount = Boolean(currentUser && !currentUser.isGuest && currentUser.emailVerified !== false);
  const [globalChallenge, setGlobalChallenge] = useState<IncomingChallengePayload | null>(null);

  // Maintain live WebSocket presence & incoming challenge listener while signed in
  useEffect(() => {
    const unsub = contestSocket.subscribe((evt) => {
      if (evt.event === 'challenge:incoming' && activeTab !== 'game') {
        setGlobalChallenge(evt.data);
      }
    });

    if (hasAccount && currentUser) {
      let savedOpen = false;
      try {
        savedOpen = localStorage.getItem(`studirad_open_to_contest_${currentUser.id}`) === 'true';
      } catch {}
      contestSocket.identify({
        userId: currentUser.id,
        fullName: currentUser.fullName,
        role: currentUser.role,
        openToContest: savedOpen,
      });
    } else {
      contestSocket.clearIdentity();
      setGlobalChallenge(null);
    }

    return () => unsub();
  }, [hasAccount, currentUser?.id, currentUser?.fullName, currentUser?.role, activeTab]);

  // Restrict guest users without an account from accessing Account / Profile
  useEffect(() => {
    if (!hasAccount && activeTab === 'profile') {
      setActiveTab('home');
    }
  }, [hasAccount, activeTab, setActiveTab]);

  // Automatically reset scroll position to top whenever user switches tabs or routes
  useLayoutEffect(() => {
    scrollToTopInstant(mainScrollRef.current);
  }, [activeTab, learnInitialView]);

  // Drawer states
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Modal active item states
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [playerCourse, setPlayerCourse] = useState<Course | null>(null);
  const [selectedLiveClass, setSelectedLiveClass] = useState<LiveClass | null>(null);
  const [isQuizActive, setIsQuizActive] = useState(false);
  const [selectedOpportunity, setSelectedOpportunity] = useState<Opportunity | null>(null);
  const [selectedTutor, setSelectedTutor] = useState<Tutor | null>(null);
  const [selectedResearchService, setSelectedResearchService] = useState<ResearchService | null>(null);
  const [isOfflineStudyPackOpen, setIsOfflineStudyPackOpen] = useState(false);

  // Active bookings state (persisted in Firestore)
  const [activeBookings, setActiveBookings] = useState<TutorBooking[]>([]);

  useEffect(() => {
    if (!currentUser?.id || currentUser.isGuest) {
      setActiveBookings([]);
      return;
    }
    const unsub = subscribeUserTutorBookings(
      { userId: currentUser.id, email: currentUser.email },
      (list) => setActiveBookings(list || [])
    );
    return () => unsub?.();
  }, [currentUser?.id, currentUser?.email, currentUser?.isGuest]);

  const handleOpenPlayer = (course: Course) => {
    if (!requireAuth({
      title: 'Sign In to Stream Courses',
      message: 'Create a free account or sign in to watch comprehensive video lecture modules, access study attachments, and track course progress.',
      actionText: 'Watch Course',
    })) {
      return;
    }
    setPlayerCourse(course);
  };

  const handleOpenGame = () => {
    setActiveTab('game');
  };

  const handleBookTutor = (tutor: Tutor) => {
    if (!requireAuth({
      title: 'Sign In to Book Mentorship',
      message: 'Sign in or register to schedule live 1-on-1 tutorials with verified clinical tutors.',
      actionText: 'Book Mentorship',
    })) {
      return;
    }
    setSelectedTutor(tutor);
  };

  const handleRequestResearch = (srv: ResearchService) => {
    if (!requireAuth({
      title: 'Sign In to Request Services',
      message: 'Create an account or sign in to submit research analysis, clinical audit, and dissertation support requests.',
      actionText: 'Request Research',
    })) {
      return;
    }
    setSelectedResearchService(srv);
  };

  const handleConfirmBooking = async (details: {
    tutorName: string;
    tutorRole: string;
    topic: string;
    date: string;
    timeSlot: string;
  }) => {
    if (!requireAuth({
      title: 'Sign In to Confirm Booking',
      message: 'Sign in or register to complete your 1-on-1 booking and receive meeting calendar links.',
      actionText: 'Confirm Session',
    })) {
      return;
    }
    try {
      const savedBooking = await createTutorBookingInFirestore({
        userId: currentUser?.id || '',
        userEmail: currentUser?.email || '',
        userName: currentUser?.fullName || 'StudiRad Scholar',
        tutorName: details.tutorName,
        tutorRole: details.tutorRole,
        topic: details.topic,
        date: details.date,
        timeSlot: details.timeSlot,
      });
      setActiveBookings((prev) => [savedBooking, ...prev.filter((b) => b.id !== savedBooking.id)]);
    } catch {
      const fallbackBooking: TutorBooking = {
        id: 'bk_' + Date.now(),
        tutorName: details.tutorName,
        tutorRole: details.tutorRole,
        topic: details.topic,
        date: details.date,
        timeSlot: details.timeSlot,
        status: 'Confirmed',
        meetingUrl: 'https://meet.studirad.org/room/' + Math.random().toString(36).substring(2, 7),
      };
      setActiveBookings((prev) => [fallbackBooking, ...prev]);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-between bg-[#F8FAFC] dark:bg-[#0B0F17] relative text-slate-900 dark:text-slate-100">
      {/* Persistent App Header with Search and Profile at the top */}
      <AppHeader
        onOpenNotifications={() => setIsNotificationOpen(true)}
        onOpenProfile={() => {
          if (hasAccount) setIsProfileOpen(true);
        }}
      />

      {/* Global Incoming Live Challenge Alert when browsing non-game tabs */}
      {globalChallenge && activeTab !== 'game' && (
        <div className="px-4 pt-3 max-w-4xl mx-auto w-full z-30">
          <div className="p-3.5 rounded-2xl bg-[#002147] text-white border border-[#f59e0b]/50 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#f59e0b]/20 text-[#f59e0b] flex items-center justify-center shrink-0">
                <Swords className="w-4 h-4" />
              </div>
              <div className="min-w-0 text-left">
                <p className="text-[11px] font-extrabold text-[#f59e0b]">
                  Live Contest Invite · #{globalChallenge.roomCode}
                </p>
                <p className="text-xs font-bold text-white truncate">
                  {globalChallenge.fromName} challenged you in {formatGameModeLabel(globalChallenge.mode)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  contestSocket.declineChallenge(
                    globalChallenge.roomCode,
                    currentUser?.id || '',
                    currentUser?.fullName || 'Scholar'
                  );
                  setGlobalChallenge(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 cursor-pointer flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Decline</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const code = globalChallenge.roomCode;
                  setGlobalChallenge(null);
                  setPendingContestCode(code);
                  setActiveTab('game');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-white text-xs font-black cursor-pointer"
              >
                Accept Duel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main ref={mainScrollRef} className="flex-1 w-full flex flex-col relative">
        {activeTab === 'home' && (
          <HomeTab
            onSelectCourse={(course) => setSelectedCourse(course)}
            onOpenPlayer={handleOpenPlayer}
            onSelectLiveClass={(lc) => setSelectedLiveClass(lc)}
            onSelectOpportunity={(opp) => setSelectedOpportunity(opp)}
            onStartQuiz={handleOpenGame}
            onOpenNotifications={() => setIsNotificationOpen(true)}
          />
        )}

        {activeTab === 'learn' && (
          <LearnTab
            onSelectCourse={(course) => setSelectedCourse(course)}
            onOpenPlayer={handleOpenPlayer}
            onSelectLiveClass={(lc) => setSelectedLiveClass(lc)}
            onStartQuiz={handleOpenGame}
          />
        )}

        {activeTab === 'search' && (
          <SearchTab
            onSelectCourse={(course) => setSelectedCourse(course)}
            onOpenPlayer={handleOpenPlayer}
            onSelectLiveClass={(lc) => setSelectedLiveClass(lc)}
            onSelectOpportunity={(opp) => setSelectedOpportunity(opp)}
          />
        )}

        {activeTab === 'aiTutor' && <AiTutorTab />}

        {activeTab === 'services' && (
          <ServicesTab
            onBookTutor={handleBookTutor}
            onRequestResearch={handleRequestResearch}
            activeBookings={activeBookings}
          />
        )}

        {activeTab === 'explore' && (
          <ExploreTab
            onSelectOpportunity={(opp) => setSelectedOpportunity(opp)}
          />
        )}

        {activeTab === 'game' && (
          <div className="w-full min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F17] pb-28">
            <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-4">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#f59e0b] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#f59e0b]" />
                <span>Back to Home</span>
              </button>
              <RadiographyMarbleGame onNavigateTab={(tab) => setActiveTab(tab)} />
            </div>
          </div>
        )}

        {activeTab === 'profile' && hasAccount && (
          <ProfileTab
            onEditTopics={() => setScreen('personalise')}
            onOpenPlayer={handleOpenPlayer}
          />
        )}
      </main>

      {/* Persistent 5-Item Bottom Navigation Bar */}
      <BottomTabBar />

      {/* Notification Center Drawer */}
      <NotificationCenter
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
        onNavigateTab={(tab) => setActiveTab(tab)}
      />

      {/* Profile Drawer (Account holders only) */}
      {hasAccount && (
        <ProfileDrawer
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          onEditTopics={() => {
            setIsProfileOpen(false);
            setScreen('personalise');
          }}
        />
      )}

      {/* Interactive Modals */}
      <CourseDetailsModal
        course={selectedCourse}
        onClose={() => setSelectedCourse(null)}
        onOpenPlayer={handleOpenPlayer}
      />

      <CoursePlayerModal
        course={playerCourse}
        onClose={() => setPlayerCourse(null)}
        onOpenQuiz={() => setIsQuizActive(true)}
      />

      <LiveClassModal
        liveClass={selectedLiveClass}
        onClose={() => setSelectedLiveClass(null)}
      />

      <QuizRunnerModal
        quiz={isQuizActive ? MOCK_QUIZ : null}
        onClose={() => setIsQuizActive(false)}
        onSaveScore={(score, total) => {
          if (currentUser?.id) {
            saveQuizAttemptToFirestore(currentUser.id, {
              quizId: MOCK_QUIZ.id,
              quizTitle: MOCK_QUIZ.title,
              courseTitle: playerCourse?.title || 'Clinical Practice',
              score,
              total,
            }).catch(() => {});
          }
        }}
      />

      <OpportunityDetailsModal
        opportunity={selectedOpportunity}
        onClose={() => setSelectedOpportunity(null)}
      />

      <TutorBookingModal
        tutor={selectedTutor}
        onClose={() => setSelectedTutor(null)}
        onConfirmBooking={handleConfirmBooking}
      />

      <ResearchRequestModal
        service={selectedResearchService}
        onClose={() => setSelectedResearchService(null)}
        onSubmitRequest={(req) => console.log('Submitted research request', req)}
      />

      {/* Account Required Interceptor Modal */}
      {authPrompt && (
        <AuthRequiredModal
          isOpen={authPrompt.isOpen}
          onClose={closeAuthPrompt}
          title={authPrompt.title}
          message={authPrompt.message}
          actionText={authPrompt.actionText}
        />
      )}

      {/* Connectivity & Offline Educational Cache Indicator */}
      <OfflineIndicator onOpenOfflinePack={() => setIsOfflineStudyPackOpen(true)} />

      {/* Offline Radiography Study Pack Modal */}
      <OfflineStudyPackModal
        isOpen={isOfflineStudyPackOpen}
        onClose={() => setIsOfflineStudyPackOpen(false)}
      />
    </div>
  );
};
