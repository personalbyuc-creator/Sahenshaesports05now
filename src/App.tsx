import React, { useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ChallengeProvider } from './context/ChallengeContext';
import { ChatProvider } from './context/ChatContext';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { AiHelpFab } from './components/AiHelpFab';
import { LoadingScreen } from './components/LoadingScreen';
import { ChampionCelebration } from './components/ChampionsHall';
import { AnnouncementsModal } from './components/AnnouncementsModal';

// Views
import { LoginView } from './views/LoginView';
import { RegisterView } from './views/RegisterView';
import { HomeView } from './views/HomeView';
import { MatchesView } from './views/MatchesView';
import { MatchDetailView } from './views/MatchDetailView';
import { HallOfFameView } from './views/HallOfFameView';
import { EarnView } from './views/EarnView';
import { SpinToWinView } from './views/SpinToWinView';
import { ScratchCardView } from './views/ScratchCardView';
import { ReferEarnView } from './views/ReferEarnView';
import { LuckyDrawView } from './views/LuckyDrawView';
import { WalletView } from './views/WalletView';
import { ProfileView } from './views/ProfileView';
import { AiHelpView } from './views/AiHelpView';
import { VipView } from './views/VipView';
import { BonusView } from './views/BonusView';
import { NotificationsView } from './views/NotificationsView';
import { LiveChatView } from './views/LiveChatView';
import { ChallengeModeView } from './views/challenge/ChallengeModeView';
import { ChallengeAdminView } from './views/challenge/ChallengeAdminView';
import { CmAutomation } from './views/challenge/CmAutomation';
import { GrandLeagueView } from './views/GrandLeagueView';
import { AdminView } from './views/AdminView';
import { BellRing, X } from 'lucide-react';

const AppContent: React.FC = () => {
  const { currentScreen: requestedScreen, isLoading, navigateTo, handleGatewayReturn, activePushToast, dismissPushToast, authReady, isAuthenticated, isAdmin, adminNeedsVerification, isStaff, can } = useApp();
  const [showAnnouncements, setShowAnnouncements] = useState(false);

  // Check URL query parameters for ?autostart=1 or direct screen
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const screenParam = params.get('screen');
    if (screenParam && isAuthenticated) {
      navigateTo(screenParam as any); // admin screens are blocked inside navigateTo for non-admins
    }
  }, [isAuthenticated]);

  // Coming back from the ZapUPI payment page: ?order_id=XXX&utr=YYY (these values are only a hint –
  // the server re-checks the payment with ZapUPI before any money is added)
  useEffect(() => {
    if (!isAuthenticated) return;
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('order_id');
    if (!orderId) return;
    window.history.replaceState({}, '', window.location.pathname); // clean URL so a refresh does not re-run it
    void handleGatewayReturn(orderId);
  }, [isAuthenticated]);

  // Never trust the stored screen name: logged-out users only see login/register and
  // admin screens are rendered ONLY for the verified admin (everyone else silently gets Home).
  const adminScreens = ['admin_panel', 'challenge_admin'];
  const currentScreen = !isAuthenticated
    ? requestedScreen === 'register'
      ? 'register'
      : 'login'
    : adminScreens.includes(requestedScreen) && !(isAdmin || (requestedScreen === 'admin_panel' && (adminNeedsVerification || isStaff)) || (requestedScreen === 'challenge_admin' && isStaff && can('duels')))
    ? 'home'
    : requestedScreen;

  const screensWithCustomTopBar = [
    'login',
    'register',
    'profile',
    'matches',
    'match_detail',
    'spin_to_win',
    'scratch_card',
    'refer_earn',
    'lucky_draw',
    'ai_help',
    'vip',
    'bonus',
    'notifications',
    'live_chat',
    'challenge_mode',
    'challenge_detail',
    'challenge_admin',
    'grand_league',
    'admin_panel',
  ];

  const screensWithBottomNav = [
    'home',
    'hall_of_fame',
    'earn',
    'wallet',
    'profile',
    'matches',
    'spin_to_win',
    'scratch_card',
    'refer_earn',
    'lucky_draw',
    'ai_help',
    'vip',
    'bonus',
    'challenge_mode',
    'challenge_detail',
    'challenge_admin',
    'grand_league',
    'admin_panel',
  ];

  const showDefaultTopBar = !screensWithCustomTopBar.includes(currentScreen);
  const showNav = screensWithBottomNav.includes(currentScreen);

  if (!authReady) return <LoadingScreen />;

  return (
    <div className="min-h-screen bg-[#030605] flex justify-center text-slate-100">
      {/* Mobile container matching the screenshots (approx 390px to 440px wide) */}
      <main className="w-full max-w-md min-h-screen bg-[#060b09] flex flex-col relative shadow-[0_0_50px_rgba(0,0,0,0.9)] border-x border-emerald-950/30 overflow-x-hidden">
        {/* Live Push Notification Toast Overlay ("10- push notifications bhi") */}
        {activePushToast && (
          <div className="absolute top-3 left-3 right-3 z-50 animate-bounce-short">
            <div className="bg-[#091814] border-2 border-emerald-400 p-3.5 rounded-2xl shadow-[0_10px_30px_rgba(16,229,165,0.4)] flex items-start justify-between gap-3 backdrop-blur-md">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                  <BellRing className="w-4 h-4 animate-pulse" />
                </div>
                <div>
                  <h4 className="font-heading font-bold text-xs text-slate-100 uppercase tracking-wide">
                    {activePushToast.title}
                  </h4>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-tight">{activePushToast.message}</p>
                </div>
              </div>
              <button
                onClick={dismissPushToast}
                className="text-slate-400 hover:text-slate-100 p-1 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Default TopBar for home / main tabs */}
        {showDefaultTopBar && (
          <TopBar
            showBack={currentScreen !== 'home'}
            onOpenAnnouncements={() => setShowAnnouncements(true)}
          />
        )}

        {/* View Switcher */}
        <div className="flex-1 flex flex-col relative">
          {currentScreen === 'login' && <LoginView />}
          {currentScreen === 'register' && <RegisterView />}
          {currentScreen === 'home' && <HomeView />}
          {currentScreen === 'matches' && <MatchesView />}
          {currentScreen === 'match_detail' && <MatchDetailView />}
          {currentScreen === 'hall_of_fame' && <HallOfFameView />}
          {currentScreen === 'earn' && <EarnView />}
          {currentScreen === 'spin_to_win' && <SpinToWinView />}
          {currentScreen === 'scratch_card' && <ScratchCardView />}
          {currentScreen === 'refer_earn' && <ReferEarnView />}
          {currentScreen === 'lucky_draw' && <LuckyDrawView />}
          {currentScreen === 'wallet' && <WalletView />}
          {currentScreen === 'profile' && <ProfileView />}
          {currentScreen === 'ai_help' && <AiHelpView />}
          {currentScreen === 'vip' && <VipView />}
          {currentScreen === 'bonus' && <BonusView />}
          {currentScreen === 'notifications' && <NotificationsView />}
          {currentScreen === 'live_chat' && <LiveChatView />}
          {currentScreen === 'challenge_mode' && <ChallengeModeView />}
          {currentScreen === 'challenge_detail' && <ChallengeModeView />}
          {currentScreen === 'challenge_admin' && <ChallengeAdminView />}
          {currentScreen === 'grand_league' && <GrandLeagueView />}
          {currentScreen === 'admin_panel' && <AdminView />}
        </div>

        {/* Floating AI Help FAB */}
        <AiHelpFab />

        {/* Bottom 5-Tab Navigation */}
        {showNav && <BottomNav />}

        {/* Loading Overlay */}
        {isLoading && <LoadingScreen />}

        {/* Grand League champion celebration (music + confetti, shown once per win) */}
        {isAuthenticated && <ChampionCelebration />}

        {/* Announcements Modal */}
        <AnnouncementsModal
          isOpen={showAnnouncements}
          onClose={() => setShowAnnouncements(false)}
        />
      </main>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <ChallengeProvider>
        <ChatProvider>
          <AppContent />
          <CmAutomation />
        </ChatProvider>
      </ChallengeProvider>
    </AppProvider>
  );
}
