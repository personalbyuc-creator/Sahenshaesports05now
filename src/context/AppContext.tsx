import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ScreenType,
  BottomTab,
  UserProfile,
  Match,
  GameItem,
  Transaction,
  AppNotification,
  ChatMessage,
  LuckyDrawItem,
  ProductItem,
  ProductOrder,
  MyMatchEntry,
  DepositRequest,
  WithdrawalRequest,
} from '../types';
import { calculateTotalBalance, pickWheelSegment, WheelSegment } from '../utils/rewards';
import { sound } from '../utils/sound';
import { auth, db } from '../config/firebase';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  User as FirebaseUser,
} from 'firebase/auth';
import { ref, set, get, onValue, query, limitToLast, orderByChild } from 'firebase/database';
import { isAdminEmail } from '../config/admin';
import { toList, makeId, formatTs, num } from '../utils/format';
import { applyReward, logTx, friendlyError } from '../services/wallet';
import { joinMatchTx } from '../services/matches';
import {
  submitDepositRequest,
  submitWithdrawal,
  redeemPromoCode,
  placeStoreOrder,
  buyLuckyTicket,
} from '../services/payments';

const deduplicateById = <T extends { id?: string | number }>(list: T[]): T[] => {
  const seen = new Set<string>();
  return list.filter((item) => {
    if (!item) return false;
    const key = item.id !== undefined && item.id !== null ? String(item.id) : '';
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const friendlyAuthError = (e: any): string => {
  const code = String(e?.code || '');
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
    return 'Wrong email or password.';
  if (code.includes('invalid-email')) return 'Please enter a valid email address.';
  if (code.includes('email-already-in-use')) return 'This email is already registered. Please login.';
  if (code.includes('weak-password')) return 'Password must be at least 6 characters.';
  if (code.includes('too-many-requests')) return 'Too many attempts. Please wait a few minutes and try again.';
  if (code.includes('network')) return 'Network problem. Please check your internet connection.';
  return friendlyError(e);
};

export interface AuthResult {
  ok: boolean;
  error?: string;
  info?: string;
}

interface AppContextType {
  // Navigation
  currentScreen: ScreenType;
  screenHistory: ScreenType[];
  activeTab: BottomTab;
  selectedGameId: string;
  navigateTo: (screen: ScreenType, gameId?: string) => void;
  goBack: () => void;
  setActiveTab: (tab: BottomTab) => void;
  isLoading: boolean;
  triggerLoading: (nextScreen?: ScreenType, durationMs?: number) => void;

  // Auth
  authReady: boolean;
  user: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  isAuthenticated: boolean;
  /** Verified Super Admin (email matches AND is verified). Drives every admin screen. */
  isAdmin: boolean;
  /** Logged in with the admin email but the email is not verified yet. */
  adminNeedsVerification: boolean;
  login: (email: string, pass: string) => Promise<AuthResult>;
  register: (name: string, email: string, pass: string, inviteCode?: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<AuthResult>;
  resendVerification: () => Promise<AuthResult>;
  refreshAuth: () => Promise<void>;

  // Wallet (live from database)
  depositBalance: number;
  winningsBalance: number;
  bonusBalance: number;
  totalBalance: number;
  transactions: Transaction[];
  deposits: DepositRequest[];
  withdrawals: WithdrawalRequest[];
  requestDeposit: (amount: number, utr: string, method: string) => Promise<{ success: boolean; message: string }>;
  withdrawFunds: (
    amount: number,
    method: 'upi' | 'bank',
    address: string,
    isInstant?: boolean
  ) => Promise<{ success: boolean; message: string }>;
  redeemCode: (code: string) => Promise<{ success: boolean; message: string }>;
  applyPromo: (code: string) => Promise<{ success: boolean; message: string }>;

  // Rewards (Spin & Scratch)
  spinTickets: number;
  spinEarnedCoins: number;
  spinMatchProgress: number; // 0 to 4
  scratchCards: number;
  scratchEarnedCoins: number;
  scratchMatchProgress: number; // 0 to 6
  executeSpin: () => Promise<WheelSegment>;
  executeScratch: () => Promise<{ amount: number; type: 'deposit' | 'coins' | 'spin' }>;

  // Matches & Games
  games: GameItem[];
  matches: Match[];
  myMatches: Record<string, MyMatchEntry>;
  /** Matches the player is currently registered in (not refunded). */
  userJoinedMatchIds: string[];
  joinMatch: (matchId: string, inGameName: string, inGameId: string) => Promise<{ success: boolean; message: string }>;

  // Lucky Draw
  luckyDraws: LuckyDrawItem[];
  buyLuckyDraw: (drawId: string) => Promise<{ success: boolean; message: string }>;

  // Store
  products: ProductItem[];
  orders: ProductOrder[];
  submitProductOrder: (
    productId: string,
    orderData: { playerUid: string; inGameName: string; whatsappNumber: string; deliveryAddress: string; notes?: string }
  ) => Promise<{ success: boolean; message: string }>;

  // Notifications
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationsAsRead: () => void;
  clearNotifications: () => void;
  activePushToast: AppNotification | null;
  showToast: (title: string, message: string, type?: 'system' | 'match' | 'reward') => void;
  dismissPushToast: () => void;

  // AI Help Chat
  chatMessages: ChatMessage[];
  sendAiMessage: (text: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const BASE_GAMES: Omit<GameItem, 'activeMatches'>[] = [
  { id: 'hh', name: 'hh', tagline: 'Custom Elite Squads & Duos', bannerColor: 'from-emerald-950 to-teal-900', thumbnail: '150 × 150' },
  { id: 'bgmi', name: 'Battle Royale MAX', tagline: 'Erangel / Miramar Classic', bannerColor: 'from-amber-950 to-orange-900', thumbnail: 'BGMI' },
  { id: 'freefire', name: 'Free Fire e-Sport', tagline: 'Bermuda Clash Squad 4v4', bannerColor: 'from-cyan-950 to-blue-900', thumbnail: 'FF MAX' },
];

export const DEFAULT_PRODUCTS: ProductItem[] = [
  { id: 'prod-ff-1060', title: 'Free Fire 1060 Diamonds + 106 Bonus', category: 'diamonds', price: 799, originalPrice: 899, thumbnail: '💎', description: 'Direct top-up to Free Fire character UID. Instant delivery within 5-15 mins.', inStock: true, tag: 'HOT SELLER' },
  { id: 'prod-ff-520', title: 'Free Fire 520 Diamonds Pack', category: 'diamonds', price: 399, originalPrice: 450, thumbnail: '💎', description: 'Official direct top-up to player UID.', inStock: true, tag: 'POPULAR' },
  { id: 'prod-pass-weekly', title: 'Free Fire Weekly Membership', category: 'pass', price: 159, originalPrice: 190, thumbnail: '🎫', description: '450 Diamonds total over 7 days + Special badge.', inStock: true },
  { id: 'prod-pass-monthly', title: 'Free Fire Monthly VIP Membership', category: 'pass', price: 799, originalPrice: 999, thumbnail: '👑', description: '2600 Diamonds total + Exclusive VIP gun skin box daily.', inStock: true, tag: 'BEST VALUE' },
  { id: 'prod-jersey-pro', title: 'Sahensha Pro Esports Jersey (Personalized IGN)', category: 'merch', price: 649, originalPrice: 999, thumbnail: '👕', description: 'Breathable dry-fit fabric with your custom Free Fire In-Game Name printed on back.', inStock: true, tag: 'LIMITED EDITION' },
  { id: 'prod-finger-sleeves', title: 'Pro Gaming Carbon Fiber Finger Sleeves (Set of 4)', category: 'accessories', price: 199, originalPrice: 349, thumbnail: '🧤', description: 'High sensitivity zero-friction touch control for rapid headshots and drag aim.', inStock: true },
];

const readLS = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const writeLS = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Navigation
  const [currentScreen, setCurrentScreen] = useState<ScreenType>('login');
  const [screenHistory, setScreenHistory] = useState<ScreenType[]>(['login']);
  const [activeTab, setActiveTabState] = useState<BottomTab>('home');
  const [selectedGameId, setSelectedGameId] = useState<string>('hh');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Auth
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);

  const uid = firebaseUser?.uid || null;
  const isAdmin = !!firebaseUser && isAdminEmail(firebaseUser.email); // email OTP/verification removed on request
  const adminNeedsVerification = false;

  // Wallet (all values come from the database – nothing is stored only in the browser)
  const [depositBalance, setDepositBalance] = useState(0);
  const [winningsBalance, setWinningsBalance] = useState(0);
  const [bonusBalance, setBonusBalance] = useState(0);
  const [spinTickets, setSpinTickets] = useState(0);
  const [scratchCards, setScratchCards] = useState(0);
  const [spinMatchCount, setSpinMatchCount] = useState(0);
  const [scratchMatchCount, setScratchMatchCount] = useState(0);
  const [legacyTx, setLegacyTx] = useState<Transaction[]>([]);
  const [txList, setTxList] = useState<Transaction[]>([]);
  const [deposits, setDeposits] = useState<DepositRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);

  // Data
  const [matches, setMatches] = useState<Match[]>([]);
  const [myMatches, setMyMatches] = useState<Record<string, MyMatchEntry>>({});
  const [luckyDraws, setLuckyDraws] = useState<LuckyDrawItem[]>([]);
  const [dbProducts, setDbProducts] = useState<ProductItem[]>([]);
  const [orders, setOrders] = useState<ProductOrder[]>([]);

  // Notifications
  const [globalNotifs, setGlobalNotifs] = useState<AppNotification[]>([]);
  const [personalNotifs, setPersonalNotifs] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [clearedBefore, setClearedBefore] = useState<number>(0);
  const [activePushToast, setActivePushToast] = useState<AppNotification | null>(null);
  const toastSeen = useRef<Set<string>>(new Set());
  const toastArmed = useRef(false);
  const sessionStart = useRef(Date.now());

  /* ----------------------------- navigation ----------------------------- */
  const tabFor = (screen: ScreenType): BottomTab | null =>
    screen === 'home' ? 'home' : screen === 'hall_of_fame' ? 'rank' : screen === 'earn' ? 'earn' : screen === 'wallet' ? 'wallet' : screen === 'profile' ? 'profile' : null;

  const guardScreen = (screen: ScreenType): ScreenType => {
    if ((screen === 'admin_panel' || screen === 'challenge_admin') && !(isAdmin || (screen === 'admin_panel' && adminNeedsVerification))) {
      return 'home';
    }
    return screen;
  };

  const navigateTo = (rawScreen: ScreenType, gameId?: string) => {
    const screen = guardScreen(rawScreen);
    sound.playTap();
    if (gameId) setSelectedGameId(gameId);
    setScreenHistory((prev) => [...prev, screen]);
    setCurrentScreen(screen);
    const t = tabFor(screen);
    if (t) setActiveTabState(t);
  };

  const resetTo = (screen: ScreenType) => {
    setScreenHistory([screen]);
    setCurrentScreen(screen);
    const t = tabFor(screen);
    if (t) setActiveTabState(t);
  };

  const goBack = () => {
    sound.playTap();
    if (screenHistory.length > 1) {
      const newHistory = [...screenHistory];
      newHistory.pop();
      const prev = newHistory[newHistory.length - 1];
      setScreenHistory(newHistory);
      setCurrentScreen(prev);
      const t = tabFor(prev);
      if (t) setActiveTabState(t);
    } else {
      resetTo('home');
    }
  };

  const setActiveTab = (tab: BottomTab) => {
    sound.playTap();
    setActiveTabState(tab);
    if (tab === 'home') navigateTo('home');
    else if (tab === 'rank') navigateTo('hall_of_fame');
    else if (tab === 'earn') navigateTo('earn');
    else if (tab === 'wallet') navigateTo('wallet');
    else if (tab === 'profile') navigateTo('profile');
  };

  const triggerLoading = (nextScreen?: ScreenType, durationMs = 1200) => {
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      if (nextScreen) navigateTo(nextScreen);
    }, durationMs);
  };

  /* -------------------------------- auth -------------------------------- */
  const ensureUserNode = async (fbUser: FirebaseUser, displayName?: string, inviteCode?: string): Promise<void> => {
    const userRef = ref(db, `users/${fbUser.uid}`);
    const snap = await get(userRef);
    if (snap.exists()) return;

    const email = (fbUser.email || '').toLowerCase();
    let referralBonus = 0;
    let referredBy: string | undefined;
    const code = inviteCode?.trim().toUpperCase();
    if (code) {
      try {
        const inv = await get(ref(db, `inviteCodes/${code}`));
        if (inv.exists() && inv.val() !== fbUser.uid) {
          referralBonus = 25;
          referredBy = code;
        }
      } catch {
        /* invalid code – ignore */
      }
    }
    const myCode = 'HENSHA' + Math.floor(1000 + Math.random() * 9000);
    const signupBonus = 50;
    const totalBonus = signupBonus + referralBonus;
    const profile: UserProfile = {
      name: displayName?.trim() || fbUser.displayName || email.split('@')[0] || 'Player',
      email,
      inviteCode: myCode,
      isVip: false,
      vipDaysLeft: 0,
      level: 1,
      loginStreak: 1,
      friendsInvited: 0,
      bonusEarned: totalBonus,
      ...(referredBy ? { referredBy } : {}),
    };
    // New accounts start with a ₹0 real-money wallet. Only the signup bonus is given (rules cap it at ₹75).
    await set(userRef, {
      profile,
      depositBalance: 0,
      winningsBalance: 0,
      bonusBalance: totalBonus,
      spinTickets: 1,
      scratchCards: 1,
      spinProgress: 0,
      scratchProgress: 0,
      ledger: { signup: { bonus: totalBonus, deposit: 0, winnings: 0, kind: 'reward', at: Date.now() } },
    });
    await set(ref(db, `inviteCodes/${myCode}`), fbUser.uid).catch(() => {});
    await logTx(fbUser.uid, {
      id: 'SIGNUP',
      type: 'bonus',
      title: referralBonus ? 'Welcome Signup Bonus (₹50) + Referral (₹25)' : 'Welcome Signup Bonus',
      amount: totalBonus,
      isCredit: true,
      referenceId: 'REG-BONUS',
    });
  };

  const login = async (email: string, pass: string): Promise<AuthResult> => {
    sound.playTap();
    if (!email.trim() || !pass) return { ok: false, error: 'Please enter both email and password.' };
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), pass);
      await ensureUserNode(cred.user).catch(() => {});
      return { ok: true };
    } catch (e) {
      return { ok: false, error: friendlyAuthError(e) };
    }
  };

  const register = async (name: string, email: string, pass: string, inviteCode?: string): Promise<AuthResult> => {
    sound.playTap();
    if (!name.trim() || !email.trim() || !pass) return { ok: false, error: 'Please fill in all required fields.' };
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), pass);
      await ensureUserNode(cred.user, name, inviteCode);
      await sendEmailVerification(cred.user).catch(() => {});
      return { ok: true, info: 'Account created! A verification link was sent to your email.' };
    } catch (e) {
      return { ok: false, error: friendlyAuthError(e) };
    }
  };

  const resetPassword = async (email: string): Promise<AuthResult> => {
    if (!email.trim()) return { ok: false, error: 'Enter your email first.' };
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      return { ok: true, info: 'Password reset link sent. Check your inbox (and spam).' };
    } catch (e) {
      return { ok: false, error: friendlyAuthError(e) };
    }
  };

  const resendVerification = async (): Promise<AuthResult> => {
    if (!auth.currentUser) return { ok: false, error: 'Not logged in.' };
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true, info: `Verification link sent to ${auth.currentUser.email}.` };
    } catch (e) {
      return { ok: false, error: friendlyAuthError(e) };
    }
  };

  /** Re-reads the email-verified flag and refreshes the login token (needed right after verifying). */
  const refreshAuth = async () => {
    const u = auth.currentUser;
    if (!u) return;
    try {
      await u.reload();
      await u.getIdToken(true);
    } catch {
      /* ignore */
    }
    setEmailVerified(!!auth.currentUser?.emailVerified);
  };

  const logout = async () => {
    sound.playTap();
    try {
      await signOut(auth);
    } catch {
      /* ignore */
    }
  };

  /* ------------------- auth state → live data subscriptions ------------------- */
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setEmailVerified(!!fbUser?.emailVerified);
      setAuthReady(true);
      if (fbUser) {
        setScreenHistory((h) => (h.length === 1 && ['login', 'register'].includes(h[0]) ? ['home'] : h));
        setCurrentScreen((s) => (s === 'login' || s === 'register' ? 'home' : s));
        setActiveTabState('home');
      } else {
        setUser(null);
        setScreenHistory(['login']);
        setCurrentScreen('login');
      }
    });
    return () => unsub();
  }, []);

  // everyone logged in: matches, products, draws, broadcasts
  useEffect(() => {
    if (!uid) {
      setMatches([]);
      setLuckyDraws([]);
      setDbProducts([]);
      setGlobalNotifs([]);
      return;
    }
    const unsubs: (() => void)[] = [];
    unsubs.push(onValue(ref(db, 'matches'), (s) => setMatches(toList<Match>(s.val())), () => {}));
    unsubs.push(onValue(ref(db, 'luckyDraws'), (s) => setLuckyDraws(toList<LuckyDrawItem>(s.val())), () => {}));
    unsubs.push(onValue(ref(db, 'products'), (s) => setDbProducts(toList<ProductItem>(s.val())), () => {}));
    unsubs.push(
      onValue(query(ref(db, 'notifications'), orderByChild('createdAt'), limitToLast(30)), (s) => setGlobalNotifs(toList<AppNotification>(s.val())), () => {})
    );
    return () => unsubs.forEach((u) => u());
  }, [uid]);

  // per-player data
  useEffect(() => {
    if (!uid || !firebaseUser) {
      setDepositBalance(0);
      setWinningsBalance(0);
      setBonusBalance(0);
      setSpinTickets(0);
      setScratchCards(0);
      setSpinMatchCount(0);
      setScratchMatchCount(0);
      setTxList([]);
      setLegacyTx([]);
      setMyMatches({});
      setOrders([]);
      setDeposits([]);
      setWithdrawals([]);
      setPersonalNotifs([]);
      return;
    }
    setReadIds(new Set((readLS(`readNotifs:${uid}`) || '').split(',').filter(Boolean)));
    setClearedBefore(Number(readLS(`clearedNotifs:${uid}`) || 0));
    toastArmed.current = false;

    const unsubs: (() => void)[] = [];
    unsubs.push(
      onValue(
        ref(db, `users/${uid}`),
        (snap) => {
          if (!snap.exists()) {
            ensureUserNode(firebaseUser).catch(() => {});
            return;
          }
          const d = snap.val();
          if (d.profile) setUser(d.profile as UserProfile);
          setDepositBalance(num(d.depositBalance));
          setWinningsBalance(num(d.winningsBalance));
          setBonusBalance(num(d.bonusBalance));
          setSpinTickets(num(d.spinTickets));
          setScratchCards(num(d.scratchCards));
          setSpinMatchCount(num(d.spinProgress));
          setScratchMatchCount(num(d.scratchProgress));
          if (Array.isArray(d.transactions)) setLegacyTx(deduplicateById(d.transactions as Transaction[]));
        },
        () => {}
      )
    );
    unsubs.push(onValue(query(ref(db, `userTx/${uid}`), orderByChild('createdAt'), limitToLast(150)), (s) => setTxList(toList<Transaction>(s.val())), () => {}));
    unsubs.push(onValue(ref(db, `userMatches/${uid}`), (s) => setMyMatches((s.val() as Record<string, MyMatchEntry>) || {}), () => {}));
    unsubs.push(onValue(ref(db, `storeOrders/${uid}`), (s) => setOrders(toList<ProductOrder>(s.val()).filter((o: any) => o.status !== 'creating')), () => {}));
    unsubs.push(onValue(ref(db, `depositRequests/${uid}`), (s) => setDeposits(toList<DepositRequest>(s.val())), () => {}));
    unsubs.push(onValue(ref(db, `withdrawals/${uid}`), (s) => setWithdrawals(toList<WithdrawalRequest>(s.val()).filter((w: any) => w.status !== 'creating')), () => {}));
    unsubs.push(onValue(query(ref(db, `userNotifs/${uid}`), orderByChild('createdAt'), limitToLast(50)), (s) => setPersonalNotifs(toList<AppNotification>(s.val())), () => {}));
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  /* ----------------------------- derived data ----------------------------- */
  const transactions = useMemo(() => {
    const merged = deduplicateById([...txList, ...legacyTx]);
    return merged.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [txList, legacyTx]);

  const totalBalance = calculateTotalBalance({ deposit: depositBalance, winnings: winningsBalance, bonus: bonusBalance });

  const games: GameItem[] = useMemo(
    () =>
      BASE_GAMES.map((g) => ({
        ...g,
        activeMatches: matches.filter((m) => m.gameId === g.id && (m.status === 'upcoming' || m.status === 'ongoing')).length,
      })),
    [matches]
  );

  const sortedMatches = useMemo(
    () =>
      [...matches].sort((a, b) => {
        const done = (m: Match) => (m.status === 'results' || m.status === 'cancelled' ? 1 : 0);
        if (done(a) !== done(b)) return done(a) - done(b);
        return done(a) ? (b.startAt || 0) - (a.startAt || 0) : (a.startAt || 0) - (b.startAt || 0);
      }),
    [matches]
  );

  const userJoinedMatchIds = useMemo(
    () => (Object.values(myMatches) as MyMatchEntry[]).filter((m) => m.status === 'joined' || m.status === 'settled' || m.status === 'joining').map((m) => m.matchId),
    [myMatches]
  );

  const products = dbProducts.length > 0 ? dbProducts : DEFAULT_PRODUCTS;

  const spinEarnedCoins = useMemo(() => transactions.filter((t) => t.type === 'spin_win').reduce((s, t) => s + t.amount, 0), [transactions]);
  const scratchEarnedCoins = useMemo(() => transactions.filter((t) => t.type === 'scratch_win').reduce((s, t) => s + t.amount, 0), [transactions]);

  const notifications = useMemo(() => {
    return deduplicateById([...personalNotifs, ...globalNotifs])
      .filter((n) => (n.createdAt || 0) > clearedBefore)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map((n) => ({ ...n, read: readIds.has(n.id) }));
  }, [personalNotifs, globalNotifs, readIds, clearedBefore]);
  const unreadCount = notifications.filter((n) => !n.read).length;

  // live toast for notifications that arrive while the app is open
  useEffect(() => {
    if (!uid) return;
    if (!toastArmed.current) {
      notifications.forEach((n) => toastSeen.current.add(n.id));
      if (notifications.length > 0 || (personalNotifs.length === 0 && globalNotifs.length === 0)) toastArmed.current = true;
      return;
    }
    const fresh = notifications.find((n) => !toastSeen.current.has(n.id) && (n.createdAt || 0) >= sessionStart.current - 60000);
    notifications.forEach((n) => toastSeen.current.add(n.id));
    if (fresh) {
      sound.playCoin();
      setActivePushToast(fresh);
      setTimeout(() => setActivePushToast((c) => (c?.id === fresh.id ? null : c)), 6000);
    }
  }, [notifications, uid, personalNotifs.length, globalNotifs.length]);

  /* ------------------------------- wallet ------------------------------- */
  const who = () => ({ uid: uid as string, name: user?.name || 'Player', email: user?.email || firebaseUser?.email || '' });

  const requestDeposit = async (amount: number, utr: string, method: string) => {
    sound.playTap();
    if (!uid) return { success: false, message: 'Please login again.' };
    const r = await submitDepositRequest(who(), amount, utr, method);
    if (!r.ok) return { success: false, message: r.error || 'Failed to submit deposit request.' };
    return { success: true, message: `Deposit request of ₹${amount} submitted. Your wallet will be credited as soon as the admin verifies the payment (usually within a few minutes).` };
  };

  const withdrawFunds = async (amount: number, method: 'upi' | 'bank', address: string, isInstant = false) => {
    sound.playTap();
    if (!uid) return { success: false, message: 'Please login again.' };
    const r = await submitWithdrawal(who(), amount, method, address, isInstant, winningsBalance);
    if (!r.ok) return { success: false, message: r.error || 'Failed to process withdrawal.' };
    sound.playCoin();
    return { success: true, message: r.message || 'Withdrawal submitted.' };
  };

  const redeemCode = async (code: string) => {
    sound.playTap();
    if (!uid) return { success: false, message: 'Please login again.' };
    const r = await redeemPromoCode(uid, code);
    if (r.success) sound.playJackpot();
    return r;
  };
  const applyPromo = redeemCode;

  /* ------------------------------- rewards ------------------------------- */
  const executeSpin = async (): Promise<WheelSegment> => {
    if (!uid) throw new Error('Please login again.');
    if (spinTickets <= 0) throw new Error('No spin tickets available.');
    const segment = pickWheelSegment();
    const key = makeId('spin');
    const r = await applyReward(uid, key, { bonus: segment.value }, 'spin');
    if (!r.ok) throw new Error(r.error || 'Failed to apply reward');
    await logTx(uid, { id: key.toUpperCase(), type: 'spin_win', title: `Spin to Win: Won ${segment.value} Bonus Coins`, amount: segment.value, isCredit: true, referenceId: 'SPIN-' + segment.id });
    return segment;
  };

  const executeScratch = async (): Promise<{ amount: number; type: 'deposit' | 'coins' | 'spin' }> => {
    if (!uid) throw new Error('Please login again.');
    if (scratchCards <= 0) throw new Error('No scratch cards available.');
    const prizes = [5, 10, 15, 20, 25, 50];
    const amount = prizes[Math.floor(Math.random() * prizes.length)];
    const key = makeId('scr');
    const r = await applyReward(uid, key, { bonus: amount }, 'scratch');
    if (!r.ok) throw new Error(r.error || 'Failed to apply reward');
    await logTx(uid, { id: key.toUpperCase(), type: 'scratch_win', title: `Scratch Card: Won ₹${amount} Bonus Cash`, amount, isCredit: true, referenceId: 'SCRATCH-CARD' });
    return { amount, type: 'coins' };
  };

  /* ------------------------------- matches ------------------------------- */
  const joinMatch = async (matchId: string, inGameName: string, inGameId: string) => {
    sound.playTap();
    if (!uid) return { success: false, message: 'Please login again.' };
    const r = await joinMatchTx(matchId, uid, user?.name || 'Player', inGameName, inGameId);
    if (!r.ok) return { success: false, message: r.error || 'Failed to join match.' };
    sound.playCoin();
    return { success: true, message: r.message || 'Joined match successfully.' };
  };

  const buyLuckyDraw = async (drawId: string) => {
    sound.playTap();
    const draw = luckyDraws.find((d) => d.id === drawId);
    if (!draw || !uid) return { success: false, message: 'Draw not found.' };
    const r = await buyLuckyTicket(who(), draw);
    if (!r.ok) return { success: false, message: r.error || 'Failed to buy ticket.' };
    sound.playCoin();
    return { success: true, message: r.message || 'Ticket purchased.' };
  };

  const submitProductOrder = async (
    productId: string,
    orderData: { playerUid: string; inGameName: string; whatsappNumber: string; deliveryAddress: string; notes?: string }
  ) => {
    sound.playTap();
    const product = products.find((p) => p.id === productId);
    if (!product || !uid) return { success: false, message: 'Product not found.' };
    const r = await placeStoreOrder(who(), product, orderData);
    if (!r.ok) return { success: false, message: r.error || 'Failed to place order.' };
    sound.playJackpot();
    return { success: true, message: `Order ${r.id} placed successfully! We will contact you on WhatsApp (${orderData.whatsappNumber}).` };
  };

  /* ---------------------------- notifications ---------------------------- */
  const showToast = (title: string, message: string, type: 'system' | 'match' | 'reward' = 'system') => {
    sound.playCoin();
    const n: AppNotification = { id: makeId('toast'), title, message, time: formatTs(Date.now()), createdAt: Date.now(), read: true, type };
    setActivePushToast(n);
    setTimeout(() => setActivePushToast((c) => (c?.id === n.id ? null : c)), 6000);
  };

  const dismissPushToast = () => setActivePushToast(null);

  const markNotificationsAsRead = useCallback(() => {
    if (!uid) return;
    const next = new Set(readIds);
    notifications.forEach((n) => next.add(n.id));
    setReadIds(next);
    writeLS(`readNotifs:${uid}`, Array.from(next).slice(-300).join(','));
  }, [uid, readIds, notifications]);

  const clearNotifications = () => {
    if (!uid) return;
    const now = Date.now();
    setClearedBefore(now);
    writeLS(`clearedNotifs:${uid}`, String(now));
  };

  /* -------------------------------- AI chat -------------------------------- */
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  useEffect(() => {
    setChatMessages([{ id: 'c1', sender: 'ai', text: `Hi, ${user?.email || 'player'}\nHow can I help you?`, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const sendAiMessage = (text: string) => {
    sound.playTap();
    const clean = text.trim();
    if (!clean) return;
    const nowT = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setChatMessages((prev) => [...prev, { id: makeId('usr'), sender: 'user', text: clean, time: nowT() }]);
    setTimeout(() => {
      const lower = clean.toLowerCase();
      let reply: string;
      if (lower.includes('spin') || lower.includes('ticket')) {
        reply = 'You earn 1 free spin for every 5 matches (₹10 or more entry fee) whose results are declared. Spin winnings are credited to your Bonus wallet.';
      } else if (lower.includes('scratch') || lower.includes('card')) {
        reply = 'You earn 1 free scratch card for every 7 matches (₹5 or more entry fee) whose results are declared. Prizes are credited as Bonus cash.';
      } else if (lower.includes('refund') || lower.includes('cancel')) {
        reply = 'If a match is cancelled, your full entry fee is refunded automatically to the same wallets you paid from (Bonus → Bonus, Deposit → Deposit, Winnings → Winnings). Check Wallet → History.';
      } else if (lower.includes('deposit') || lower.includes('add money') || lower.includes('add cash')) {
        reply = 'Open Wallet → Deposit, pay by UPI and submit the UTR number. The admin verifies it and your Deposit wallet is credited.';
      } else if (lower.includes('withdraw') || lower.includes('payout')) {
        reply = 'You can withdraw your Winnings from the Wallet tab. Minimum withdrawal is ₹50. Standard payouts are free (2-4 hours); Instant payouts (5-10 min) have a 2% fee.';
      } else if (lower.includes('room') || lower.includes('password') || lower.includes('id')) {
        reply = 'Room ID & Password appear inside your joined match card (and in Notifications) once the admin releases them, usually 10-15 minutes before start. Only joined players can see them.';
      } else if (lower.includes('vip') || lower.includes('membership')) {
        reply = 'VIP Membership gives you 0% withdrawal processing fee, direct WhatsApp Admin support and exclusive tournaments. Contact the admin to activate VIP.';
      } else if (lower.includes('refer') || lower.includes('invite')) {
        reply = `Share your invite code "${user?.inviteCode || ''}". Friends who register with it get ₹25 extra bonus cash.`;
      } else {
        reply = `As of now your wallet has ₹${totalBalance} and you have ${spinTickets} spin tickets and ${scratchCards} scratch cards. Ask me about matches, refunds, deposits or withdrawals!`;
      }
      setChatMessages((prev) => [...prev, { id: 'ai-' + Date.now(), sender: 'ai', text: reply, time: nowT() }]);
    }, 500);
  };

  return (
    <AppContext.Provider
      value={{
        currentScreen,
        screenHistory,
        activeTab,
        selectedGameId,
        navigateTo,
        goBack,
        setActiveTab,
        isLoading,
        triggerLoading,
        authReady,
        user,
        firebaseUser,
        isAuthenticated: !!firebaseUser,
        isAdmin,
        adminNeedsVerification,
        login,
        register,
        logout,
        resetPassword,
        resendVerification,
        refreshAuth,
        depositBalance,
        winningsBalance,
        bonusBalance,
        totalBalance,
        transactions,
        deposits,
        withdrawals,
        requestDeposit,
        withdrawFunds,
        redeemCode,
        applyPromo,
        spinTickets,
        spinEarnedCoins,
        spinMatchProgress: spinMatchCount,
        scratchCards,
        scratchEarnedCoins,
        scratchMatchProgress: scratchMatchCount,
        executeSpin,
        executeScratch,
        games,
        matches: sortedMatches,
        myMatches,
        userJoinedMatchIds,
        joinMatch,
        luckyDraws,
        buyLuckyDraw,
        products,
        orders,
        submitProductOrder,
        notifications,
        unreadCount,
        markNotificationsAsRead,
        clearNotifications,
        activePushToast,
        showToast,
        dismissPushToast,
        chatMessages,
        sendAiMessage,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};
