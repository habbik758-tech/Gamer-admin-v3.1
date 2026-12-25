import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  LayoutDashboard,
  LogOut,
  Settings,
  Swords,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  AdminCrestTheme,
  BattleZoneData,
  BugReportRecord,
  BugReportStatus,
  CustomerSupportSettings,
  MatchMap,
  MatchMode,
  TabId,
  UserPanelSettings,
} from './types';
import {
  buildUpiPaymentUri,
  createSeedData,
  generateMatchCode,
  getRoomRevealStatus,
  isValidMatchCode,
  normalizeMatchCode,
  normalizePhoneNumber,
  resolveTelegramUrl,
  resolveWhatsAppUrl,
} from './data/seed';
import { PinGate } from './components/PinGate';
import {
  ApiError,
  changeAdminPasscodeApi,
  deleteBugReportApi,
  fetchAuthStatus,
  getWebSocketUrl,
  loginAdmin,
  logoutAdmin,
  resetAdminStateApi,
  saveAboutPageSettingsApi,
  saveAdminStateApi,
  saveBugConfigSettingsApi,
  saveCustomerSupportSettingsApi,
  savePrivacyPageSettingsApi,
  saveQrPaymentSettingsApi,
  saveTermsPageSettingsApi,
  setupInitialAdminPasscode,
  updateBugReportApi,
} from './services/api';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const MatchesView = lazy(() =>
  import('./components/MatchesView').then((m) => ({ default: m.MatchesView }))
);
const PlayersView = lazy(() =>
  import('./components/PlayersView').then((m) => ({ default: m.PlayersView }))
);
const WithdrawalsView = lazy(() =>
  import('./components/WithdrawalsView').then((m) => ({ default: m.WithdrawalsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'Dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'Matches', label: 'Matches', icon: Swords },
  { id: 'Players', label: 'Players', icon: Users },
  { id: 'Withdrawals', label: 'Withdrawals', icon: Wallet },
  { id: 'Settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [data, setData] = useState<BattleZoneData>(() => createSeedData());
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [envManagedPasscode, setEnvManagedPasscode] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('Dashboard');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [logoError, setLogoError] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const authTokenRef = useRef(authToken);
  authTokenRef.current = authToken;

  const loggedIn = Boolean(authToken) || demoMode;

  const showToast = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    setToast({ message, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAuthStatus()
      .then((status) => {
        if (!active) return;
        setSetupRequired(status.setupRequired);
        setEnvManagedPasscode(status.envManaged);
        setData((prev) => ({
          ...prev,
          adminProfile: status.adminProfile,
        }));
      })
      .catch(() => {
        if (!active) return;
        setStorageError('Unable to reach BattleZone backend server.');
      })
      .finally(() => {
        if (!active) return;
        setIsCheckingAuth(false);
        setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Real-time WebSocket connection for authenticated Admin sessions
  useEffect(() => {
    if (!authToken) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closedByCleanup = false;

    const connect = () => {
      if (closedByCleanup) return;
      try {
        socket = new WebSocket(getWebSocketUrl());
      } catch {
        return;
      }

      socket.addEventListener('open', () => {
        socket?.send(JSON.stringify({ type: 'auth', token: authToken }));
      });

      socket.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as { type?: string; payload?: unknown };
          if (msg.type === 'user_panel_settings:updated' && msg.payload) {
            const nextSettings = msg.payload as UserPanelSettings;
            setData((prev) => ({ ...prev, userPanelSettings: nextSettings }));
          } else if (msg.type === 'bug_report:created' && msg.payload) {
            const report = msg.payload as BugReportRecord;
            setData((prev) => {
              if (prev.bugReports.some((r) => r.id === report.id)) return prev;
              return { ...prev, bugReports: [report, ...prev.bugReports] };
            });
            showToast(`New bug report ${report.id} from ${report.playerIgn}.`);
          } else if (msg.type === 'bug_report:updated' && msg.payload) {
            const updated = msg.payload as BugReportRecord;
            setData((prev) => ({
              ...prev,
              bugReports: prev.bugReports.map((r) => (r.id === updated.id ? updated : r)),
            }));
          } else if (msg.type === 'bug_report:deleted' && msg.payload) {
            const { id } = msg.payload as { id: string };
            setData((prev) => ({
              ...prev,
              bugReports: prev.bugReports.filter((r) => r.id !== id),
            }));
          }
        } catch {
          // Ignore malformed frames
        }
      });

      socket.addEventListener('close', () => {
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      });
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [authToken, showToast]);

  const handleSessionError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        setAuthToken(null);
        showToast('Admin session expired. Please sign in again.', 'error');
        return;
      }
      const message = err instanceof Error ? err.message : fallbackMessage;
      showToast(message, 'error');
    },
    [showToast]
  );

  const commitData = useCallback(
    (updater: (prev: BattleZoneData) => BattleZoneData) => {
      setData((prev) => {
        const next = updater(prev);
        const token = authTokenRef.current;
        if (token) {
          saveAdminStateApi(token, next)
            .then(() => {
              setStorageError(null);
            })
            .catch((err) => {
              if (err instanceof ApiError && err.status === 401) {
                setAuthToken(null);
                showToast('Admin session expired. Please sign in again.', 'error');
              } else {
                setStorageError('Unable to persist changes to BattleZone backend database.');
              }
            });
        }
        return next;
      });
    },
    [showToast]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (isLoading || !loggedIn) return;

    const syncMatchesWithRealTime = () => {
      const nowMs = Date.now();
      const wentLive = dataRef.current.matches.filter((m) => {
        if (m.done || m.status !== 'Published') return false;
        const targetMs = new Date(m.time).getTime();
        return !Number.isNaN(targetMs) && targetMs <= nowMs;
      });
      if (wentLive.length === 0) return;

      const wentLiveIds = new Set(wentLive.map((m) => m.id));
      commitData((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          wentLiveIds.has(m.id) && !m.done && m.status === 'Published'
            ? { ...m, status: 'Live' as const }
            : m
        ),
      }));

      if (wentLive.length === 1) {
        showToast(`Match ${wentLive[0].code} (${wentLive[0].title}) is now Live!`);
      } else {
        showToast(`${wentLive.length} matches are now Live!`);
      }
    };

    syncMatchesWithRealTime();
    const timer = window.setInterval(syncMatchesWithRealTime, 1000);
    window.addEventListener('focus', syncMatchesWithRealTime);
    document.addEventListener('visibilitychange', syncMatchesWithRealTime);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncMatchesWithRealTime);
      document.removeEventListener('visibilitychange', syncMatchesWithRealTime);
    };
  }, [isLoading, loggedIn, commitData, showToast]);

  const handleNavigate = (nextTab: TabId) => {
    setTab(nextTab);
    if (nextTab !== 'Matches') {
      setEditingId(null);
    }
  };

  const handleSetupPasscode = async (
    username: string,
    passcode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await setupInitialAdminPasscode(username, passcode);
      setDemoMode(false);
      setAuthToken(res.token);
      setData(res.data);
      setSetupRequired(false);
      setStorageError(null);
      showToast('Admin access configured and signed in.');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to set up admin access.',
      };
    }
  };

  const handleUnlock = async (
    username: string,
    passcode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await loginAdmin(username, passcode);
      setDemoMode(false);
      setAuthToken(res.token);
      setData(res.data);
      setStorageError(null);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid Username or Passcode.',
      };
    }
  };

  const handleEnterDemo = () => {
    const demoSeed = createSeedData();
    demoSeed.adminProfile = {
      ...demoSeed.adminProfile,
      name: 'Demo Admin',
      handle: '@demo.admin',
      role: 'Head Organizer',
    };
    setAuthToken(null);
    setDemoMode(true);
    setData(demoSeed);
    setStorageError(null);
    showToast('Signed in with Demo ID (@demo.admin) in sandbox preview.');
  };

  const handleLock = () => {
    const token = authTokenRef.current;
    setAuthToken(null);
    setDemoMode(false);
    if (token) {
      logoutAdmin(token).catch(() => {
        // Ignore network failures during sign out
      });
    }
  };

  const handleSaveMatch = (
    payload: {
      code: string;
      title: string;
      mode: MatchMode;
      map: MatchMap;
      time: string;
      prize: number;
      perKill: string;
      fee: number;
      slots: number;
    },
    editId: number | null
  ): boolean => {
    if (
      !payload.title ||
      !payload.time ||
      Number.isNaN(new Date(payload.time).getTime()) ||
      Number.isNaN(payload.prize) ||
      payload.prize < 0 ||
      Number.isNaN(payload.fee) ||
      payload.fee < 0 ||
      Number.isNaN(payload.slots) ||
      payload.slots <= 0
    ) {
      showToast('Please enter a valid match title, schedule, prize, and slot count.', 'error');
      return false;
    }

    if (editId === null && new Date(payload.time).getTime() < Date.now() - 60_000) {
      showToast('Schedule cannot be in the past. Choose an upcoming date and time.', 'error');
      return false;
    }

    if (editId !== null) {
      const existing = data.matches.find((m) => m.id === editId);
      if (!existing) {
        showToast('Match record no longer exists.', 'error');
        return false;
      }
      if (payload.slots < existing.joined) {
        showToast('Total slots cannot be lower than already joined players.', 'error');
        return false;
      }
      const lockedCode = existing.code;
      const targetMs = new Date(payload.time).getTime();
      const nextStatus = existing.done
        ? 'Completed'
        : !Number.isNaN(targetMs) && targetMs <= Date.now()
          ? 'Live'
          : 'Published';

      commitData((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === editId
            ? {
                ...m,
                code: lockedCode,
                title: payload.title,
                mode: payload.mode,
                map: payload.map,
                time: payload.time,
                prize: payload.prize,
                perKill: payload.perKill,
                fee: payload.fee,
                slots: payload.slots,
                published: true,
                status: nextStatus,
              }
            : m
        ),
      }));
      setEditingId(null);
      showToast(`Match ${lockedCode} updated.`);
      return true;
    }

    const usedCodes = data.matches.map((m) => m.code);
    const candidate = normalizeMatchCode(payload.code);
    const finalCode =
      isValidMatchCode(candidate) && !usedCodes.includes(candidate)
        ? candidate
        : generateMatchCode(usedCodes);

    const createdStatus =
      !Number.isNaN(new Date(payload.time).getTime()) &&
      new Date(payload.time).getTime() <= Date.now()
        ? 'Live'
        : 'Published';

    commitData((prev) => ({
      ...prev,
      matches: [
        ...prev.matches,
        {
          id: Date.now(),
          code: finalCode,
          title: payload.title,
          mode: payload.mode,
          map: payload.map,
          time: payload.time,
          prize: payload.prize,
          perKill: payload.perKill,
          fee: payload.fee,
          slots: payload.slots,
          joined: 0,
          room: '',
          pass: '',
          winner: '',
          winnerPlayerId: null,
          done: false,
          published: true,
          status: createdStatus,
          registeredPlayerIds: [],
        },
      ],
    }));
    showToast(`Match ${finalCode} created.`);
    return true;
  };

  const handleDeleteMatch = (id: number) => {
    commitData((prev) => ({
      ...prev,
      matches: prev.matches.filter((m) => m.id !== id),
    }));
    if (editingId === id) {
      setEditingId(null);
    }
    showToast('Match deleted.');
  };

  const handleStartMatch = (id: number) => {
    const target = data.matches.find((m) => m.id === id);
    if (!target || target.done) return;
    if (!target.room || !target.pass) {
      showToast('Set Room ID and Password before starting the match.', 'error');
      return;
    }
    commitData((prev) => ({
      ...prev,
      matches: prev.matches.map((m) =>
        m.id === id ? { ...m, published: true, status: 'Live' } : m
      ),
    }));
    showToast(`Match ${target.code} is now Live.`);
  };

  const handleSaveRoom = (id: number, room: string, pass: string): boolean => {
    if (!room || !pass) {
      showToast('Both Room ID and Password are required.', 'error');
      return false;
    }
    const target = data.matches.find((m) => m.id === id);
    commitData((prev) => ({
      ...prev,
      matches: prev.matches.map((m) => (m.id === id ? { ...m, room, pass } : m)),
    }));
    const reveal = target ? getRoomRevealStatus(target.time, true, Date.now()) : null;
    if (reveal?.isRevealWindow) {
      showToast('Room credentials saved and revealed to players.');
    } else {
      showToast(`Room credentials saved — auto-reveals at ${reveal?.revealTimeLabel ?? ''}.`);
    }
    return true;
  };

  const handleDeclareResult = (id: number, winnerPlayerId: number): boolean => {
    const winner = data.players.find((p) => p.id === winnerPlayerId);
    const match = data.matches.find((m) => m.id === id);
    if (!winner || !match) {
      showToast('Please select a valid winning player.', 'error');
      return false;
    }
    if (match.done || match.status === 'Completed') {
      showToast('Result has already been declared for this match.', 'error');
      return false;
    }
    if (winner.banned) {
      showToast('Cannot award prize to a banned player.', 'error');
      return false;
    }

    const nowIso = new Date().toISOString();
    commitData((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === winner.id
          ? { ...p, wins: p.wins + match.prize, coins: p.coins + match.prize }
          : p
      ),
      matches: prev.matches.map((m) =>
        m.id === id
          ? {
              ...m,
              winner: winner.ign,
              winnerPlayerId: winner.id,
              done: true,
              status: 'Completed',
            }
          : m
      ),
      transactions: [
        {
          id: Date.now(),
          kind: 'Prize',
          pid: winner.id,
          playerName: winner.ign,
          amt: match.prize,
          ref: match.code,
          note: `Match winner prize (${match.title})`,
          createdAt: nowIso,
        },
        ...prev.transactions,
      ],
    }));
    showToast(`₹${match.prize} credited to ${winner.ign}.`);
    return true;
  };

  const handleRegisterPlayer = (matchId: number, playerId: number): boolean => {
    const match = data.matches.find((m) => m.id === matchId);
    const player = data.players.find((p) => p.id === playerId);
    if (!match || !player) return false;
    if (player.banned) {
      showToast('Banned players cannot join matches.', 'error');
      return false;
    }
    if (match.registeredPlayerIds.includes(playerId)) {
      showToast(`${player.ign} is already registered in ${match.code}.`, 'error');
      return false;
    }
    if (match.joined >= match.slots) {
      showToast(`${match.code} lobby is already full.`, 'error');
      return false;
    }

    commitData((prev) => ({
      ...prev,
      matches: prev.matches.map((m) =>
        m.id === matchId
          ? {
              ...m,
              registeredPlayerIds: [...m.registeredPlayerIds, playerId],
              joined: m.joined + 1,
            }
          : m
      ),
    }));
    showToast(`${player.ign} added to ${match.code}.`);
    return true;
  };

  const handleUnregisterPlayer = (matchId: number, playerId: number) => {
    commitData((prev) => ({
      ...prev,
      matches: prev.matches.map((m) => {
        if (m.id !== matchId) return m;
        if (!m.registeredPlayerIds.includes(playerId)) return m;
        return {
          ...m,
          registeredPlayerIds: m.registeredPlayerIds.filter((id) => id !== playerId),
          joined: Math.max(0, m.joined - 1),
        };
      }),
    }));
    showToast('Player removed from match lobby.');
  };

  const handleToggleBan = (id: number) => {
    const target = data.players.find((p) => p.id === id);
    if (!target) return;
    commitData((prev) => ({
      ...prev,
      players: prev.players.map((p) => (p.id === id ? { ...p, banned: !p.banned } : p)),
    }));
    showToast(target.banned ? `${target.ign} has been unbanned.` : `${target.ign} has been banned.`);
  };

  const handleAddPlayer = (ign: string, uid: string, phone: string): boolean => {
    const cleanPhone = normalizePhoneNumber(phone);
    if (!ign || !/^\d{6,14}$/.test(uid)) {
      showToast('Enter a valid IGN and 6-14 digit Free Fire UID.', 'error');
      return false;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      showToast('Enter a valid 10-digit mobile number.', 'error');
      return false;
    }
    if (data.players.some((p) => p.uid === uid)) {
      showToast('A player with this UID already exists.', 'error');
      return false;
    }
    commitData((prev) => ({
      ...prev,
      players: [
        {
          id: Date.now(),
          ign,
          uid,
          phone: cleanPhone,
          wins: 0,
          coins: 0,
          totalDeposited: 0,
          banned: false,
          joinedAt: new Date().toISOString(),
        },
        ...prev.players,
      ],
    }));
    showToast(`${ign} added to roster.`);
    return true;
  };

  const handleUpdatePlayerPhone = (playerId: number, phone: string): boolean => {
    const cleanPhone = normalizePhoneNumber(phone);
    if (!/^\d{10}$/.test(cleanPhone)) {
      showToast('Enter a valid 10-digit mobile number.', 'error');
      return false;
    }
    const target = data.players.find((p) => p.id === playerId);
    if (!target) return false;
    commitData((prev) => ({
      ...prev,
      players: prev.players.map((p) => (p.id === playerId ? { ...p, phone: cleanPhone } : p)),
    }));
    showToast(`Mobile number updated for ${target.ign}.`);
    return true;
  };

  const handleAdjustPlayerCoins = (
    playerId: number,
    action: 'credit' | 'debit',
    amount: number,
    note: string
  ): boolean => {
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
      showToast('Enter a valid whole coin amount greater than 0.', 'error');
      return false;
    }
    const target = data.players.find((p) => p.id === playerId);
    if (!target) return false;
    if (action === 'debit' && amount > target.coins) {
      showToast(
        `Cannot debit ${amount} coins — ${target.ign} only has ${target.coins} coins.`,
        'error'
      );
      return false;
    }

    const nowIso = new Date().toISOString();
    const txId = Date.now();
    const cleanNote =
      note.trim() || (action === 'credit' ? 'Admin coin credit' : 'Admin coin debit');

    commitData((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              coins: action === 'credit' ? p.coins + amount : Math.max(0, p.coins - amount),
            }
          : p
      ),
      transactions: [
        {
          id: txId,
          kind: action === 'credit' ? 'Coin Credit' : 'Coin Debit',
          pid: playerId,
          playerName: target.ign,
          amt: amount,
          ref: `${action === 'credit' ? 'CR' : 'DR'}-${String(txId).slice(-6)}`,
          note: cleanNote,
          createdAt: nowIso,
        },
        ...prev.transactions,
      ],
    }));

    showToast(
      action === 'credit'
        ? `${amount.toLocaleString('en-IN')} coins added to ${target.ign}.`
        : `${amount.toLocaleString('en-IN')} coins debited from ${target.ign}.`
    );
    return true;
  };

  const handleMarkPaid = (id: number, utr: string): boolean => {
    if (!/^\d{12}$/.test(utr)) {
      showToast('Enter a valid 12-digit UTR number.', 'error');
      return false;
    }
    const record = data.pay.find((x) => x.id === id);
    if (!record) {
      showToast('Withdrawal request not found.', 'error');
      return false;
    }
    if (record.st !== 'Pending') {
      showToast('This withdrawal has already been processed (duplicate payout blocked).', 'error');
      return false;
    }
    if (data.pay.some((x) => x.st === 'Paid' && x.ref === utr)) {
      showToast('Duplicate UTR detected — this UTR was already used for another payout.', 'error');
      return false;
    }

    const player = data.players.find((p) => p.id === record.pid);
    const nowIso = new Date().toISOString();
    commitData((prev) => ({
      ...prev,
      pay: prev.pay.map((x) =>
        x.id === id ? { ...x, st: 'Paid', ref: utr, processedAt: nowIso } : x
      ),
      transactions: [
        {
          id: Date.now(),
          kind: 'Payout',
          pid: record.pid,
          playerName: player?.ign ?? `Player #${record.pid}`,
          amt: record.amt,
          ref: utr,
          note: `UPI payout to ${record.upi}`,
          createdAt: nowIso,
        },
        ...prev.transactions,
      ],
    }));
    showToast('Withdrawal approved and marked as Paid.');
    return true;
  };

  const handleRejectWithdrawal = (id: number) => {
    const record = data.pay.find((x) => x.id === id);
    if (!record) return;
    if (record.st !== 'Pending') {
      showToast('This withdrawal has already been processed.', 'error');
      return;
    }
    const player = data.players.find((p) => p.id === record.pid);
    const nowIso = new Date().toISOString();
    commitData((prev) => ({
      ...prev,
      pay: prev.pay.map((x) =>
        x.id === id ? { ...x, st: 'Rejected', processedAt: nowIso } : x
      ),
      players: prev.players.map((p) =>
        p.id === record.pid
          ? { ...p, wins: p.wins + record.amt, coins: p.coins + record.amt }
          : p
      ),
      transactions: [
        {
          id: Date.now(),
          kind: 'Refund',
          pid: record.pid,
          playerName: player?.ign ?? `Player #${record.pid}`,
          amt: record.amt,
          ref: `REJ-${record.id}`,
          note: `Rejected withdrawal refunded (${record.upi})`,
          createdAt: nowIso,
        },
        ...prev.transactions,
      ],
    }));
    showToast('Withdrawal rejected and refunded to player balance.');
  };

  const handleSaveSettings = (wa: string, rules: string): boolean => {
    if (!/^91\d{10}$/.test(wa)) {
      showToast('Enter a valid 12-digit WhatsApp number starting with 91.', 'error');
      return false;
    }
    commitData((prev) => ({ ...prev, wa, rules }));
    showToast('Support helpline and tournament rules saved.');
    return true;
  };

  const handleSaveAdminProfile = (profile: {
    name: string;
    handle: string;
    role: string;
    phone: string;
    email: string;
    avatarTheme: AdminCrestTheme;
  }): boolean => {
    if (!profile.name) {
      showToast('Please enter an Admin Name.', 'error');
      return false;
    }
    if (profile.phone && profile.phone.length !== 10) {
      showToast('Enter a valid 10-digit admin mobile number.', 'error');
      return false;
    }
    if (profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) {
      showToast('Enter a valid email address.', 'error');
      return false;
    }

    commitData((prev) => ({
      ...prev,
      adminProfile: {
        ...prev.adminProfile,
        name: profile.name,
        handle: profile.handle,
        role: profile.role,
        phone: profile.phone,
        email: profile.email,
        avatarTheme: profile.avatarTheme,
      },
    }));
    showToast('Admin profile updated.');
    return true;
  };

  const handleChangeAdminPasscode = async (
    currentPasscode: string,
    nextPasscode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (demoMode) {
      return {
        ok: false,
        error: 'Sign in with your real Admin Username & Passcode to update credentials.',
      };
    }
    if (!authToken) return { ok: false, error: 'Admin session expired.' };
    try {
      const res = await changeAdminPasscodeApi(authToken, currentPasscode, nextPasscode);
      setData((prev) => ({
        ...prev,
        adminProfile: {
          ...prev.adminProfile,
          passcodeUpdatedAt: res.passcodeUpdatedAt,
        },
      }));
      showToast('Admin passcode updated securely on server.');
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthToken(null);
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to update passcode.',
      };
    }
  };

  const handleResetDemo = async () => {
    if (demoMode) {
      setEditingId(null);
      const fresh = createSeedData();
      fresh.adminProfile = { ...fresh.adminProfile, name: 'Demo Admin', handle: '@demo.admin' };
      setData(fresh);
      showToast('Demo sandbox reset to baseline records.');
      return;
    }
    if (!authToken) return;
    try {
      setEditingId(null);
      const fresh = await resetAdminStateApi(authToken);
      setData(fresh);
      showToast('Admin data reset to baseline records.');
    } catch (err) {
      handleSessionError(err, 'Failed to reset baseline records.');
    }
  };

  // =========================================================================
  // USER PANEL MANAGEMENT HANDLERS (ADMIN -> EXPRESS/JSON DB -> WS -> USER PANEL)
  // =========================================================================

  const handleSaveQrPayment = async (payload: {
    enabled: boolean;
    upiId: string;
    payeeName: string;
    paymentNote: string;
    publish: boolean;
  }): Promise<boolean> => {
    if (demoMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        userPanelSettings: {
          ...prev.userPanelSettings,
          version: prev.userPanelSettings.version + 1,
          updatedAt: nowIso,
          qrPayment: {
            ...prev.userPanelSettings.qrPayment,
            enabled: payload.enabled,
            upiId: payload.upiId,
            payeeName: payload.payeeName,
            paymentNote: payload.paymentNote,
            upiUri: buildUpiPaymentUri(payload.upiId, payload.payeeName),
            published: payload.publish,
            publishedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      }));
      showToast('QR Payment updated in Demo preview (sign in as Admin to publish live).');
      return true;
    }
    if (!authToken) return false;
    try {
      const updated = await saveQrPaymentSettingsApi(authToken, payload);
      setData((prev) => ({ ...prev, userPanelSettings: updated }));
      showToast('QR Payment settings saved and published to User Panel.');
      return true;
    } catch (err) {
      handleSessionError(err, 'Failed to save QR Payment settings.');
      return false;
    }
  };

  const handleSaveCustomerSupport = async (
    payload: Omit<CustomerSupportSettings, 'published' | 'publishedAt' | 'updatedAt'> & {
      publish: boolean;
    }
  ): Promise<boolean> => {
    if (demoMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        userPanelSettings: {
          ...prev.userPanelSettings,
          version: prev.userPanelSettings.version + 1,
          updatedAt: nowIso,
          customerSupport: {
            ...payload,
            channels: {
              telegram: {
                ...payload.channels.telegram,
                resolvedUrl: resolveTelegramUrl(payload.channels.telegram.usernameOrLink),
              },
              gmail: payload.channels.gmail,
              whatsapp: {
                ...payload.channels.whatsapp,
                resolvedUrl: resolveWhatsAppUrl(
                  payload.channels.whatsapp.numberOrLink,
                  payload.channels.whatsapp.message
                ),
              },
            },
            published: payload.publish,
            publishedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      }));
      showToast('Customer Support updated in Demo preview.');
      return true;
    }
    if (!authToken) return false;
    try {
      const updated = await saveCustomerSupportSettingsApi(authToken, payload);
      setData((prev) => ({ ...prev, userPanelSettings: updated }));
      showToast('Customer Support settings saved and published to User Panel.');
      return true;
    } catch (err) {
      handleSessionError(err, 'Failed to save Customer Support settings.');
      return false;
    }
  };

  const handleSaveAboutPage = async (payload: {
    title: string;
    subtitle: string;
    content: string;
    publish: boolean;
  }): Promise<boolean> => {
    if (demoMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        userPanelSettings: {
          ...prev.userPanelSettings,
          version: prev.userPanelSettings.version + 1,
          updatedAt: nowIso,
          aboutPage: {
            title: payload.title,
            subtitle: payload.subtitle,
            content: payload.content,
            published: payload.publish,
            publishedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      }));
      showToast('About Gamer Adda updated in Demo preview.');
      return true;
    }
    if (!authToken) return false;
    try {
      const updated = await saveAboutPageSettingsApi(authToken, payload);
      setData((prev) => ({ ...prev, userPanelSettings: updated }));
      showToast('About Gamer Adda page saved and published to User Panel.');
      return true;
    } catch (err) {
      handleSessionError(err, 'Failed to save About Gamer Adda page.');
      return false;
    }
  };

  const handleSaveTermsPage = async (payload: {
    title: string;
    effectiveDate: string;
    content: string;
    publish: boolean;
  }): Promise<boolean> => {
    if (demoMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        userPanelSettings: {
          ...prev.userPanelSettings,
          version: prev.userPanelSettings.version + 1,
          updatedAt: nowIso,
          termsPage: {
            title: payload.title,
            effectiveDate: payload.effectiveDate,
            content: payload.content,
            published: payload.publish,
            publishedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      }));
      showToast('Terms & Conditions updated in Demo preview.');
      return true;
    }
    if (!authToken) return false;
    try {
      const updated = await saveTermsPageSettingsApi(authToken, payload);
      setData((prev) => ({ ...prev, userPanelSettings: updated }));
      showToast('Terms & Conditions saved and published to User Panel.');
      return true;
    } catch (err) {
      handleSessionError(err, 'Failed to save Terms & Conditions.');
      return false;
    }
  };

  const handleSavePrivacyPage = async (payload: {
    title: string;
    effectiveDate: string;
    content: string;
    publish: boolean;
  }): Promise<boolean> => {
    if (demoMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        userPanelSettings: {
          ...prev.userPanelSettings,
          version: prev.userPanelSettings.version + 1,
          updatedAt: nowIso,
          privacyPage: {
            title: payload.title,
            effectiveDate: payload.effectiveDate,
            content: payload.content,
            published: payload.publish,
            publishedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      }));
      showToast('Privacy Policy updated in Demo preview.');
      return true;
    }
    if (!authToken) return false;
    try {
      const updated = await savePrivacyPageSettingsApi(authToken, payload);
      setData((prev) => ({ ...prev, userPanelSettings: updated }));
      showToast('Privacy Policy saved and published to User Panel.');
      return true;
    } catch (err) {
      handleSessionError(err, 'Failed to save Privacy Policy.');
      return false;
    }
  };

  const handleSaveBugConfig = async (payload: {
    enabled: boolean;
    title: string;
    instructions: string;
    categories: string[];
    requireScreenshotUrl: boolean;
    requireMatchCode: boolean;
    allowAnonymous: boolean;
    submitButtonLabel: string;
    successMessage: string;
    publish: boolean;
  }): Promise<boolean> => {
    if (demoMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        userPanelSettings: {
          ...prev.userPanelSettings,
          version: prev.userPanelSettings.version + 1,
          updatedAt: nowIso,
          bugReportConfig: {
            ...payload,
            published: payload.publish,
            publishedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      }));
      showToast('Bug Report settings updated in Demo preview.');
      return true;
    }
    if (!authToken) return false;
    try {
      const updated = await saveBugConfigSettingsApi(authToken, payload);
      setData((prev) => ({ ...prev, userPanelSettings: updated }));
      showToast('Bug Report form settings saved and published to User Panel.');
      return true;
    } catch (err) {
      handleSessionError(err, 'Failed to save Bug Report settings.');
      return false;
    }
  };

  const handleUpdateBugReport = async (
    id: string,
    payload: { status?: BugReportStatus; adminNote?: string }
  ): Promise<boolean> => {
    if (demoMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        bugReports: prev.bugReports.map((r) =>
          r.id === id
            ? {
                ...r,
                status: payload.status ?? r.status,
                adminNote: payload.adminNote ?? r.adminNote,
                updatedAt: nowIso,
              }
            : r
        ),
      }));
      showToast(`Bug report ${id} updated in Demo preview.`);
      return true;
    }
    if (!authToken) return false;
    try {
      const updated = await updateBugReportApi(authToken, id, payload);
      setData((prev) => ({
        ...prev,
        bugReports: prev.bugReports.map((r) => (r.id === id ? updated : r)),
      }));
      showToast(`Bug report ${id} updated.`);
      return true;
    } catch (err) {
      handleSessionError(err, 'Failed to update bug report.');
      return false;
    }
  };

  const handleDeleteBugReport = async (id: string): Promise<boolean> => {
    if (demoMode) {
      setData((prev) => ({
        ...prev,
        bugReports: prev.bugReports.filter((r) => r.id !== id),
      }));
      showToast(`Bug report ${id} removed in Demo preview.`);
      return true;
    }
    if (!authToken) return false;
    try {
      await deleteBugReportApi(authToken, id);
      setData((prev) => ({
        ...prev,
        bugReports: prev.bugReports.filter((r) => r.id !== id),
      }));
      showToast(`Bug report ${id} deleted.`);
      return true;
    } catch (err) {
      handleSessionError(err, 'Failed to delete bug report.');
      return false;
    }
  };

  if (!loggedIn) {
    return (
      <PinGate
        adminProfile={data.adminProfile}
        setupRequired={setupRequired}
        envManaged={envManagedPasscode}
        isCheckingAuth={isCheckingAuth}
        onUnlock={handleUnlock}
        onSetupPasscode={handleSetupPasscode}
        onEnterDemo={handleEnterDemo}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#050507] text-white flex flex-col overflow-x-hidden">
      <header className="border-b border-[#241D35] bg-[#050507]">
        <div className="max-w-7xl mx-auto h-14 sm:h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-2.5 shrink-0">
            {!logoError ? (
              <img
                src="/assets/aistudio/file_00000000e7e88211b2f496c11a2456c6_f4cf55ad.png"
                alt="BattleZone Admin Logo"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-9 h-9 rounded-lg object-cover border border-[#241D35] bg-[#0B0B10] shrink-0"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-9 h-9 rounded-lg border border-[#241D35] bg-[#0B0B10] flex items-center justify-center font-display italic font-extrabold text-sm text-white shrink-0"
              >
                BZ
              </div>
            )}
            <span className="font-display italic font-extrabold text-2xl tracking-wide text-white whitespace-nowrap shrink-0">
              BATTLE<span className="text-[#B64CFF]">ZONE</span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleLock}
            className="inline-flex items-center gap-2 text-xs font-semibold text-white hover:text-[#FDA4AF] border border-[#241D35] hover:border-[#FB7185]/60 bg-[#0B0B10] px-3.5 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 text-[#FB7185]" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24">
        {storageError ? (
          <div
            role="alert"
            className="mb-4 bg-[#0B0B10] border border-[#FB7185]/60 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-[#FB7185]"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{storageError}</span>
          </div>
        ) : null}

        <Suspense
          fallback={
            <div className="space-y-4 animate-pulse" aria-busy="true">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-24 bg-[#0B0B10] border border-[#241D35] rounded-xl"
                  />
                ))}
              </div>
              <div className="h-64 bg-[#0B0B10] border border-[#241D35] rounded-2xl" />
            </div>
          }
        >
          {tab === 'Dashboard' ? (
            <DashboardView
              data={data}
              isLoading={isLoading}
              onNavigate={handleNavigate}
              onEditMatch={(id) => {
                setEditingId(id);
                setTab('Matches');
              }}
            />
          ) : null}

          {tab === 'Matches' ? (
            <MatchesView
              matches={data.matches}
              players={data.players}
              editingId={editingId}
              onSaveMatch={handleSaveMatch}
              onStartEdit={(id) => setEditingId(id)}
              onCancelEdit={() => setEditingId(null)}
              onDeleteMatch={handleDeleteMatch}
              onStartMatch={handleStartMatch}
              onSaveRoom={handleSaveRoom}
              onDeclareResult={handleDeclareResult}
              onRegisterPlayer={handleRegisterPlayer}
              onUnregisterPlayer={handleUnregisterPlayer}
              onNotify={(msg) => showToast(msg)}
            />
          ) : null}

          {tab === 'Players' ? (
            <PlayersView
              players={data.players}
              matches={data.matches}
              deposits={data.deposits}
              onToggleBan={handleToggleBan}
              onAddPlayer={handleAddPlayer}
              onUpdatePhone={handleUpdatePlayerPhone}
              onAdjustCoins={handleAdjustPlayerCoins}
              onNotify={(msg) => showToast(msg)}
            />
          ) : null}

          {tab === 'Withdrawals' ? (
            <WithdrawalsView
              withdrawals={data.pay}
              players={data.players}
              transactions={data.transactions}
              onMarkPaid={handleMarkPaid}
              onReject={handleRejectWithdrawal}
              onNotify={(msg) => showToast(msg)}
            />
          ) : null}

          {tab === 'Settings' ? (
            <SettingsView
              whatsapp={data.wa}
              rules={data.rules}
              adminProfile={data.adminProfile}
              envManagedPasscode={envManagedPasscode}
              userPanelSettings={data.userPanelSettings}
              bugReports={data.bugReports}
              stats={{
                totalMatches: data.matches.length,
                activePlayers: data.players.filter((p) => !p.banned).length,
                paidPayouts: data.pay.filter((w) => w.st === 'Paid').length,
              }}
              onSaveSettings={handleSaveSettings}
              onSaveAdminProfile={handleSaveAdminProfile}
              onChangeAdminPasscode={handleChangeAdminPasscode}
              onSaveQrPayment={handleSaveQrPayment}
              onSaveCustomerSupport={handleSaveCustomerSupport}
              onSaveAboutPage={handleSaveAboutPage}
              onSaveTermsPage={handleSaveTermsPage}
              onSavePrivacyPage={handleSavePrivacyPage}
              onSaveBugConfig={handleSaveBugConfig}
              onUpdateBugReport={handleUpdateBugReport}
              onDeleteBugReport={handleDeleteBugReport}
              onLogout={handleLock}
              onResetDemo={handleResetDemo}
            />
          ) : null}
        </Suspense>
      </main>

      <nav
        aria-label="Bottom navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-[#050507]/95 backdrop-blur-md border-t border-[#241D35]"
      >
        <div className="max-w-4xl mx-auto px-1.5 sm:px-6 h-16 grid grid-cols-5 items-center gap-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-3 h-12 rounded-xl transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] ${
                  active
                    ? 'bg-[#A855F7]/15 text-white shadow-[0_0_20px_-8px_rgba(168,85,247,0.85)]'
                    : 'text-[#9C94B8] hover:text-white hover:bg-[#0B0B10]'
                }`}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-0.5 bg-[#A855F7] rounded-full shadow-[0_0_12px_#A855F7]"
                  />
                ) : null}
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#C084FC]' : 'text-current'}`}
                  aria-hidden="true"
                />
                <span className="text-[10px] sm:text-xs font-semibold leading-none whitespace-nowrap truncate max-w-full tabular-nums">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 right-4 left-4 sm:left-auto sm:max-w-sm bg-[#0B0B10] border text-white text-sm font-medium px-4 py-3 rounded-xl z-50 ${
            toast.tone === 'error'
              ? 'border-[#FB7185]/70 shadow-[0_12px_36px_-10px_rgba(251,113,133,0.45)]'
              : 'border-[#A855F7]/70 shadow-[0_12px_36px_-10px_rgba(168,85,247,0.55)]'
          }`}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
