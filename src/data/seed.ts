import type {
  AdminCrestTheme,
  AdminProfile,
  BattleZoneData,
  BugReportRecord,
  MatchStatus,
  PlayerRecord,
  TournamentMatch,
  UserPanelSettings,
  WithdrawalRecord,
} from '../types.ts';

const STORAGE_KEY = 'bz-admin-v1';

export const MATCH_MODES = ['Solo', 'Duo', 'Squad', 'Clash Squad'] as const;
export const MATCH_MAPS = ['Bermuda', 'Purgatory', 'Kalahari', 'Alpine', 'Nexterra'] as const;
export const ADMIN_ROLES = [
  'Head Organizer',
  'Arena Director',
  'Match Host',
  'Finance Admin',
] as const;

export const ADMIN_CREST_THEMES: Record<
  AdminCrestTheme,
  {
    label: string;
    primary: string;
    soft: string;
    border: string;
    glow: string;
    swatch: string;
  }
> = {
  violet: {
    label: 'Royal Violet',
    primary: '#B64CFF',
    soft: 'rgba(168, 85, 247, 0.16)',
    border: 'rgba(168, 85, 247, 0.45)',
    glow: 'rgba(168, 85, 247, 0.35)',
    swatch: '#A855F7',
  },
  amber: {
    label: 'Solar Gold',
    primary: '#F59E0B',
    soft: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.45)',
    glow: 'rgba(245, 158, 11, 0.32)',
    swatch: '#F59E0B',
  },
  emerald: {
    label: 'Jade Strike',
    primary: '#10B981',
    soft: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(16, 185, 129, 0.45)',
    glow: 'rgba(16, 185, 129, 0.32)',
    swatch: '#10B981',
  },
  crimson: {
    label: 'Crimson Edge',
    primary: '#F43F5E',
    soft: 'rgba(244, 63, 94, 0.16)',
    border: 'rgba(244, 63, 94, 0.45)',
    glow: 'rgba(244, 63, 94, 0.32)',
    swatch: '#F43F5E',
  },
  cyan: {
    label: 'Arctic Cyan',
    primary: '#06B6D4',
    soft: 'rgba(6, 182, 212, 0.16)',
    border: 'rgba(6, 182, 212, 0.45)',
    glow: 'rgba(6, 182, 212, 0.32)',
    swatch: '#06B6D4',
  },
};

export function isValidUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9.\-_]{2,120}@[a-zA-Z0-9]{2,64}$/.test(upiId.trim());
}

export function buildUpiPaymentUri(upiId: string, payeeName: string): string {
  const cleanUpi = upiId.trim();
  const cleanName = payeeName.trim() || 'BattleZone';
  if (!cleanUpi) return '';
  return `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(cleanName)}&cu=INR`;
}

export function resolveTelegramUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 't.me' || parsed.hostname === 'telegram.me')
      ) {
        return parsed.toString();
      }
    } catch {
      return '';
    }
    return '';
  }
  const handle = trimmed.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
  if (!handle) return '';
  return `https://t.me/${handle}`;
}

export function resolveWhatsAppUrl(rawInput: string, prefillMessage = ''): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const encodedMsg = prefillMessage.trim()
    ? `?text=${encodeURIComponent(prefillMessage.trim())}`
    : '';

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'wa.me' || parsed.hostname === 'api.whatsapp.com')
      ) {
        if (prefillMessage.trim() && !parsed.searchParams.has('text')) {
          parsed.searchParams.set('text', prefillMessage.trim());
        }
        return parsed.toString();
      }
    } catch {
      return '';
    }
    return '';
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  const fullDigits = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${fullDigits}${encodedMsg}`;
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function createDefaultUserPanelSettings(
  isoNow = new Date().toISOString()
): UserPanelSettings {
  const defaultUpi = 'battlezone@upi';
  const defaultPayee = 'Gamer Adda Official';
  return {
    version: 1,
    updatedAt: isoNow,
    qrPayment: {
      enabled: true,
      upiId: defaultUpi,
      payeeName: defaultPayee,
      paymentNote:
        'Scan this official QR using PhonePe, Google Pay, or Paytm. Enter the exact deposit amount and submit your 12-digit UTR number for wallet verification.',
      upiUri: buildUpiPaymentUri(defaultUpi, defaultPayee),
      qrCodeDataUrl: '',
      published: true,
      publishedAt: isoNow,
      updatedAt: isoNow,
    },
    customerSupport: {
      title: 'Customer Support',
      description:
        'Need help with match rooms, deposits, withdrawals, or fair play disputes? Reach our official Gamer Adda desk directly.',
      welcomeMessage:
        'Welcome to Gamer Adda Support! Keep your Free Fire UID, Match Code, or 12-digit UTR handy so we can resolve your request quickly.',
      workingHours: 'Daily · 9:00 AM – 11:00 PM IST',
      contactInfo:
        'Official support responds within 15 minutes during active tournament hours. Never share your OTP or UPI PIN with anyone.',
      channels: {
        telegram: {
          enabled: true,
          usernameOrLink: '@GamerAddaSupport',
          resolvedUrl: 'https://t.me/GamerAddaSupport',
          buttonName: 'Join Telegram Support',
          message: 'Instant lobby updates, room announcements & direct support tickets.',
        },
        gmail: {
          enabled: true,
          email: 'support@gameradda.gg',
          buttonName: 'Email Support Desk',
          subject: 'Gamer Adda Support Request',
          message: 'Write to us for payment audits, account recovery, or partnership queries.',
        },
        whatsapp: {
          enabled: true,
          numberOrLink: '919876543210',
          resolvedUrl:
            'https://wa.me/919876543210?text=Hi%20Gamer%20Adda%20Support%2C%20I%20need%20help%20with%20my%20account.',
          buttonName: 'Chat on WhatsApp',
          message: 'Hi Gamer Adda Support, I need help with my account.',
        },
      },
      published: true,
      publishedAt: isoNow,
      updatedAt: isoNow,
    },
    aboutPage: {
      title: 'About Gamer Adda',
      subtitle: 'India’s Competitive Free Fire Tournament Platform',
      content:
        'Gamer Adda (powered by BattleZone) is a competitive esports tournament arena built for mobile gamers across India.\n\nWe host daily Solo, Duo, Squad, and Clash Squad custom room tournaments with transparent per-kill rewards, verified room reveals, and fast UPI prize settlements.\n\nOur Mission:\n- Fair-play custom lobbies with active anti-cheat verification.\n- Instant wallet ledger tracking for every deposit, match entry, and winning payout.\n- Dedicated community support via Telegram, WhatsApp, and Email.',
      published: true,
      publishedAt: isoNow,
      updatedAt: isoNow,
    },
    termsPage: {
      title: 'Terms & Conditions',
      effectiveDate: '2026-12-01',
      content:
        '1. Eligibility: Players must provide an accurate Free Fire UID and active mobile number to participate in tournaments.\n\n2. Fair Play Policy: Any use of hacks, mods, scripts, emulators, or teaming in Solo/Duo lobbies leads to immediate disqualification and permanent account ban without refund.\n\n3. Room Credentials: Room ID and Password are revealed 10 minutes before match start. Sharing credentials outside registered players is strictly prohibited.\n\n4. Deposits & Withdrawals: All deposits require a valid 12-digit UTR verification. Withdrawals are processed to the player’s verified UPI ID after match result verification.\n\n5. Final Decision: In case of technical disconnections or disputes, the BattleZone Organizer’s decision based on match screenshots is final.',
      published: true,
      publishedAt: isoNow,
      updatedAt: isoNow,
    },
    privacyPage: {
      title: 'Privacy Policy',
      effectiveDate: '2026-12-01',
      content:
        '1. Information We Collect: We collect your In-Game Name (IGN), Free Fire UID, mobile number, UPI ID (for payouts), and transaction references strictly to operate tournaments and settle winnings.\n\n2. How We Use Information: Your data is used to register tournament slots, verify deposits, process UPI withdrawals, prevent duplicate accounts, and deliver customer support.\n\n3. Data Protection: We never sell or share player contact details with third-party marketers. Administrative access is restricted to authorized tournament hosts.\n\n4. Payment Security: Gamer Adda never asks for your UPI PIN, OTP, or banking passwords. All deposits are verified solely using your submitted UTR reference.\n\n5. Contact Us: For account removal or privacy questions, contact our official support team listed in the Customer Support section.',
      published: true,
      publishedAt: isoNow,
      updatedAt: isoNow,
    },
    bugReportConfig: {
      enabled: true,
      title: 'Report a Bug',
      instructions:
        'Found a glitch in the app, QR deposit flow, or match lobby? Select a category, describe what happened, and include your Match Code or device model so our engineers can fix it fast.',
      categories: [
        'QR / Payment Issue',
        'Tournament Room',
        'Wallet & Withdrawals',
        'App Crash / Freeze',
        'UI / Display Glitch',
        'Other',
      ],
      requireScreenshotUrl: false,
      requireMatchCode: false,
      allowAnonymous: false,
      submitButtonLabel: 'Submit Bug Report',
      successMessage:
        'Thank you! Your bug report has been logged and sent directly to the BattleZone Admin team.',
      published: true,
      publishedAt: isoNow,
      updatedAt: isoNow,
    },
  };
}

export function createSeedBugReports(isoNow = new Date().toISOString()): BugReportRecord[] {
  const earlier = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
  return [
    {
      id: 'BUG-1001',
      playerIgn: 'VIPER•OP',
      playerUid: '2847561930',
      contact: '9876543210',
      category: 'QR / Payment Issue',
      title: 'QR image clipped on compact mobile screen',
      description:
        'When opening the QR Payment drawer on a 360px screen, the bottom copy UPI button overlaps slightly with the instructions.',
      matchCode: '#401',
      deviceInfo: 'Android 14 · Chrome Mobile',
      screenshotUrl: '',
      status: 'Open',
      adminNote: '',
      createdAt: earlier,
      updatedAt: earlier,
    },
    {
      id: 'BUG-1002',
      playerIgn: 'ShadowYT',
      playerUid: '1938475621',
      contact: '9823415670',
      category: 'Tournament Room',
      title: 'Countdown timer stayed at 00:00 until refresh',
      description:
        'Match #749 went live while my phone was locked and the room password appeared only after tapping reload.',
      matchCode: '#749',
      deviceInfo: 'Android 13 · Poco X5',
      screenshotUrl: '',
      status: 'In Review',
      adminNote: 'Checking WebSocket reconnect behavior after mobile wake.',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];
}

function createDefaultAdminProfile(isoNow = new Date().toISOString()): AdminProfile {
  return {
    name: 'BattleZone Host',
    handle: '@battlezone.admin',
    role: 'Head Organizer',
    phone: '9876543210',
    email: 'admin@battlezone.gg',
    avatarTheme: 'violet',
    passcodeUpdatedAt: isoNow,
    createdAt: isoNow,
  };
}

export function normalizeMatchCode(raw: string): string {
  const digits = raw.trim().replace(/^#/, '').replace(/\s+/g, '');
  if (!digits) return '';
  return `#${digits}`;
}

export function isValidMatchCode(code: string): boolean {
  return /^#\d{3}$/.test(code);
}

export function generateMatchCode(existingCodes: Iterable<string> = []): string {
  const used = new Set(Array.from(existingCodes, (c) => c.trim()));
  for (let attempt = 0; attempt < 500; attempt++) {
    const num = Math.floor(100 + Math.random() * 900);
    const candidate = `#${num}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  for (let n = 100; n <= 999; n++) {
    const candidate = `#${n}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return '#200';
}

export function toLocalDateTimeInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function getNextMatchSlot(
  baseMs: number,
  leadMinutes = 20,
  stepMinutes = 10
): string {
  const stepMs = stepMinutes * 60 * 1000;
  const targetMs =
    Math.ceil((baseMs + Math.max(1, leadMinutes - 5) * 60 * 1000) / stepMs) * stepMs;
  return toLocalDateTimeInput(targetMs);
}

export function createSeedData(): BattleZoneData {
  const now = Date.now();
  const isoNow = new Date(now).toISOString();
  const earlierIso = new Date(now - 36 * 60 * 60 * 1000).toISOString();
  const twoHoursAgoIso = new Date(now - 2 * 60 * 60 * 1000).toISOString();

  return {
    matches: [
      {
        id: 1,
        code: '#401',
        title: 'Squad Per Kill + Top Prize',
        mode: 'Squad',
        map: 'Bermuda',
        prize: 350,
        perKill: '₹7',
        fee: 8,
        time: getNextMatchSlot(now, 20),
        slots: 48,
        joined: 3,
        room: '',
        pass: '',
        winner: '',
        winnerPlayerId: null,
        done: false,
        published: true,
        status: 'Published',
        registeredPlayerIds: [1, 2, 3],
      },
      {
        id: 2,
        code: '#749',
        title: 'Solo Rush',
        mode: 'Solo',
        map: 'Purgatory',
        prize: 310,
        perKill: '₹6',
        fee: 7,
        time: getNextMatchSlot(now, 50),
        slots: 48,
        joined: 2,
        room: '',
        pass: '',
        winner: '',
        winnerPlayerId: null,
        done: false,
        published: true,
        status: 'Published',
        registeredPlayerIds: [1, 2],
      },
      {
        id: 3,
        code: '#200',
        title: 'Friday Night Squad',
        mode: 'Squad',
        map: 'Bermuda',
        prize: 2000,
        perKill: '₹20',
        fee: 50,
        time: getNextMatchSlot(now, 120),
        slots: 48,
        joined: 3,
        room: '',
        pass: '',
        winner: '',
        winnerPlayerId: null,
        done: false,
        published: true,
        status: 'Published',
        registeredPlayerIds: [1, 2, 3],
      },
    ],
    players: [
      {
        id: 1,
        ign: 'VIPER•OP',
        uid: '2847561930',
        phone: '9876543210',
        wins: 540,
        coins: 640,
        totalDeposited: 300,
        banned: false,
        joinedAt: earlierIso,
      },
      {
        id: 2,
        ign: 'ShadowYT',
        uid: '1938475621',
        phone: '9823415670',
        wins: 320,
        coins: 420,
        totalDeposited: 200,
        banned: false,
        joinedAt: earlierIso,
      },
      {
        id: 3,
        ign: 'NoScope07',
        uid: '3029184756',
        phone: '9765401289',
        wins: 90,
        coins: 140,
        totalDeposited: 100,
        banned: false,
        joinedAt: isoNow,
      },
    ],
    pay: [
      {
        id: 1,
        pid: 1,
        amt: 200,
        upi: 'viper@bank',
        st: 'Pending',
        ref: '',
        createdAt: twoHoursAgoIso,
      },
      {
        id: 2,
        pid: 2,
        amt: 100,
        upi: 'shadow@bank',
        st: 'Pending',
        ref: '',
        createdAt: isoNow,
      },
    ],
    deposits: [
      {
        id: 1,
        pid: 1,
        amt: 300,
        method: 'UPI',
        ref: 'DEP100124',
        createdAt: earlierIso,
      },
      {
        id: 2,
        pid: 2,
        amt: 200,
        method: 'UPI',
        ref: 'DEP100125',
        createdAt: earlierIso,
      },
      {
        id: 3,
        pid: 3,
        amt: 100,
        method: 'UPI',
        ref: 'DEP100126',
        createdAt: isoNow,
      },
    ],
    transactions: [
      {
        id: 1,
        kind: 'Deposit',
        pid: 1,
        playerName: 'VIPER•OP',
        amt: 300,
        ref: 'DEP100124',
        note: 'Initial UPI wallet top-up',
        createdAt: earlierIso,
      },
      {
        id: 2,
        kind: 'Deposit',
        pid: 2,
        playerName: 'ShadowYT',
        amt: 200,
        ref: 'DEP100125',
        note: 'Initial UPI wallet top-up',
        createdAt: earlierIso,
      },
      {
        id: 3,
        kind: 'Deposit',
        pid: 3,
        playerName: 'NoScope07',
        amt: 100,
        ref: 'DEP100126',
        note: 'Initial UPI wallet top-up',
        createdAt: isoNow,
      },
    ],
    wa: '919876543210',
    rules:
      '1. Hacking, mods, or third-party scripts result in a permanent ban.\n2. Teaming in Solo or Duo lobbies is strictly prohibited.\n3. Do not share Room ID or Password outside registered players.',
    adminProfile: createDefaultAdminProfile(isoNow),
    userPanelSettings: createDefaultUserPanelSettings(isoNow),
    bugReports: createSeedBugReports(isoNow),
  };
}

function deriveMatchStatus(raw: Partial<TournamentMatch>): MatchStatus {
  if (raw.done || raw.status === 'Completed') return 'Completed';
  if (raw.status === 'Live') return 'Live';
  if (typeof raw.time === 'string' && raw.time) {
    const targetMs = new Date(raw.time).getTime();
    if (!Number.isNaN(targetMs) && targetMs <= Date.now()) {
      return 'Live';
    }
  }
  return 'Published';
}

export function hydrateUserPanelSettings(
  raw: Partial<UserPanelSettings> | undefined,
  fallback: UserPanelSettings
): UserPanelSettings {
  if (!raw || typeof raw !== 'object') return fallback;

  const qrRaw = raw.qrPayment;
  const upiId =
    typeof qrRaw?.upiId === 'string' && qrRaw.upiId.trim()
      ? qrRaw.upiId.trim()
      : fallback.qrPayment.upiId;
  const payeeName =
    typeof qrRaw?.payeeName === 'string' && qrRaw.payeeName.trim()
      ? qrRaw.payeeName.trim()
      : fallback.qrPayment.payeeName;

  const csRaw = raw.customerSupport;
  const tgRaw = csRaw?.channels?.telegram;
  const gmRaw = csRaw?.channels?.gmail;
  const waRaw = csRaw?.channels?.whatsapp;

  const tgUsernameOrLink =
    typeof tgRaw?.usernameOrLink === 'string'
      ? tgRaw.usernameOrLink.trim()
      : fallback.customerSupport.channels.telegram.usernameOrLink;
  const waNumberOrLink =
    typeof waRaw?.numberOrLink === 'string'
      ? waRaw.numberOrLink.trim()
      : fallback.customerSupport.channels.whatsapp.numberOrLink;
  const waMessage =
    typeof waRaw?.message === 'string'
      ? waRaw.message
      : fallback.customerSupport.channels.whatsapp.message;

  const bugRaw = raw.bugReportConfig;
  const categories =
    Array.isArray(bugRaw?.categories) && bugRaw.categories.length > 0
      ? bugRaw.categories
          .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
          .map((c) => c.trim())
      : fallback.bugReportConfig.categories;

  return {
    version: typeof raw.version === 'number' && raw.version > 0 ? raw.version : fallback.version,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : fallback.updatedAt,
    qrPayment: {
      enabled: typeof qrRaw?.enabled === 'boolean' ? qrRaw.enabled : fallback.qrPayment.enabled,
      upiId,
      payeeName,
      paymentNote:
        typeof qrRaw?.paymentNote === 'string' ? qrRaw.paymentNote : fallback.qrPayment.paymentNote,
      upiUri: buildUpiPaymentUri(upiId, payeeName),
      qrCodeDataUrl:
        typeof qrRaw?.qrCodeDataUrl === 'string' &&
        qrRaw.qrCodeDataUrl.startsWith('data:image/png;base64,')
          ? qrRaw.qrCodeDataUrl
          : fallback.qrPayment.qrCodeDataUrl,
      published:
        typeof qrRaw?.published === 'boolean' ? qrRaw.published : fallback.qrPayment.published,
      publishedAt:
        typeof qrRaw?.publishedAt === 'string' || qrRaw?.publishedAt === null
          ? qrRaw.publishedAt
          : fallback.qrPayment.publishedAt,
      updatedAt:
        typeof qrRaw?.updatedAt === 'string' ? qrRaw.updatedAt : fallback.qrPayment.updatedAt,
    },
    customerSupport: {
      title:
        typeof csRaw?.title === 'string' && csRaw.title.trim()
          ? csRaw.title
          : fallback.customerSupport.title,
      description:
        typeof csRaw?.description === 'string'
          ? csRaw.description
          : fallback.customerSupport.description,
      welcomeMessage:
        typeof csRaw?.welcomeMessage === 'string'
          ? csRaw.welcomeMessage
          : fallback.customerSupport.welcomeMessage,
      workingHours:
        typeof csRaw?.workingHours === 'string'
          ? csRaw.workingHours
          : fallback.customerSupport.workingHours,
      contactInfo:
        typeof csRaw?.contactInfo === 'string'
          ? csRaw.contactInfo
          : fallback.customerSupport.contactInfo,
      channels: {
        telegram: {
          enabled:
            typeof tgRaw?.enabled === 'boolean'
              ? tgRaw.enabled
              : fallback.customerSupport.channels.telegram.enabled,
          usernameOrLink: tgUsernameOrLink,
          resolvedUrl: resolveTelegramUrl(tgUsernameOrLink),
          buttonName:
            typeof tgRaw?.buttonName === 'string' && tgRaw.buttonName.trim()
              ? tgRaw.buttonName
              : fallback.customerSupport.channels.telegram.buttonName,
          message:
            typeof tgRaw?.message === 'string'
              ? tgRaw.message
              : fallback.customerSupport.channels.telegram.message,
        },
        gmail: {
          enabled:
            typeof gmRaw?.enabled === 'boolean'
              ? gmRaw.enabled
              : fallback.customerSupport.channels.gmail.enabled,
          email:
            typeof gmRaw?.email === 'string'
              ? gmRaw.email.trim()
              : fallback.customerSupport.channels.gmail.email,
          buttonName:
            typeof gmRaw?.buttonName === 'string' && gmRaw.buttonName.trim()
              ? gmRaw.buttonName
              : fallback.customerSupport.channels.gmail.buttonName,
          subject:
            typeof gmRaw?.subject === 'string'
              ? gmRaw.subject
              : fallback.customerSupport.channels.gmail.subject,
          message:
            typeof gmRaw?.message === 'string'
              ? gmRaw.message
              : fallback.customerSupport.channels.gmail.message,
        },
        whatsapp: {
          enabled:
            typeof waRaw?.enabled === 'boolean'
              ? waRaw.enabled
              : fallback.customerSupport.channels.whatsapp.enabled,
          numberOrLink: waNumberOrLink,
          resolvedUrl: resolveWhatsAppUrl(waNumberOrLink, waMessage),
          buttonName:
            typeof waRaw?.buttonName === 'string' && waRaw.buttonName.trim()
              ? waRaw.buttonName
              : fallback.customerSupport.channels.whatsapp.buttonName,
          message: waMessage,
        },
      },
      published:
        typeof csRaw?.published === 'boolean'
          ? csRaw.published
          : fallback.customerSupport.published,
      publishedAt:
        typeof csRaw?.publishedAt === 'string' || csRaw?.publishedAt === null
          ? csRaw.publishedAt
          : fallback.customerSupport.publishedAt,
      updatedAt:
        typeof csRaw?.updatedAt === 'string'
          ? csRaw.updatedAt
          : fallback.customerSupport.updatedAt,
    },
    aboutPage: {
      title:
        typeof raw.aboutPage?.title === 'string' && raw.aboutPage.title.trim()
          ? raw.aboutPage.title
          : fallback.aboutPage.title,
      subtitle:
        typeof raw.aboutPage?.subtitle === 'string'
          ? raw.aboutPage.subtitle
          : fallback.aboutPage.subtitle,
      content:
        typeof raw.aboutPage?.content === 'string'
          ? raw.aboutPage.content
          : fallback.aboutPage.content,
      published:
        typeof raw.aboutPage?.published === 'boolean'
          ? raw.aboutPage.published
          : fallback.aboutPage.published,
      publishedAt:
        typeof raw.aboutPage?.publishedAt === 'string' || raw.aboutPage?.publishedAt === null
          ? raw.aboutPage.publishedAt
          : fallback.aboutPage.publishedAt,
      updatedAt:
        typeof raw.aboutPage?.updatedAt === 'string'
          ? raw.aboutPage.updatedAt
          : fallback.aboutPage.updatedAt,
    },
    termsPage: {
      title:
        typeof raw.termsPage?.title === 'string' && raw.termsPage.title.trim()
          ? raw.termsPage.title
          : fallback.termsPage.title,
      effectiveDate:
        typeof raw.termsPage?.effectiveDate === 'string'
          ? raw.termsPage.effectiveDate
          : fallback.termsPage.effectiveDate,
      content:
        typeof raw.termsPage?.content === 'string'
          ? raw.termsPage.content
          : fallback.termsPage.content,
      published:
        typeof raw.termsPage?.published === 'boolean'
          ? raw.termsPage.published
          : fallback.termsPage.published,
      publishedAt:
        typeof raw.termsPage?.publishedAt === 'string' || raw.termsPage?.publishedAt === null
          ? raw.termsPage.publishedAt
          : fallback.termsPage.publishedAt,
      updatedAt:
        typeof raw.termsPage?.updatedAt === 'string'
          ? raw.termsPage.updatedAt
          : fallback.termsPage.updatedAt,
    },
    privacyPage: {
      title:
        typeof raw.privacyPage?.title === 'string' && raw.privacyPage.title.trim()
          ? raw.privacyPage.title
          : fallback.privacyPage.title,
      effectiveDate:
        typeof raw.privacyPage?.effectiveDate === 'string'
          ? raw.privacyPage.effectiveDate
          : fallback.privacyPage.effectiveDate,
      content:
        typeof raw.privacyPage?.content === 'string'
          ? raw.privacyPage.content
          : fallback.privacyPage.content,
      published:
        typeof raw.privacyPage?.published === 'boolean'
          ? raw.privacyPage.published
          : fallback.privacyPage.published,
      publishedAt:
        typeof raw.privacyPage?.publishedAt === 'string' || raw.privacyPage?.publishedAt === null
          ? raw.privacyPage.publishedAt
          : fallback.privacyPage.publishedAt,
      updatedAt:
        typeof raw.privacyPage?.updatedAt === 'string'
          ? raw.privacyPage.updatedAt
          : fallback.privacyPage.updatedAt,
    },
    bugReportConfig: {
      enabled:
        typeof bugRaw?.enabled === 'boolean' ? bugRaw.enabled : fallback.bugReportConfig.enabled,
      title:
        typeof bugRaw?.title === 'string' && bugRaw.title.trim()
          ? bugRaw.title
          : fallback.bugReportConfig.title,
      instructions:
        typeof bugRaw?.instructions === 'string'
          ? bugRaw.instructions
          : fallback.bugReportConfig.instructions,
      categories,
      requireScreenshotUrl:
        typeof bugRaw?.requireScreenshotUrl === 'boolean'
          ? bugRaw.requireScreenshotUrl
          : fallback.bugReportConfig.requireScreenshotUrl,
      requireMatchCode:
        typeof bugRaw?.requireMatchCode === 'boolean'
          ? bugRaw.requireMatchCode
          : fallback.bugReportConfig.requireMatchCode,
      allowAnonymous:
        typeof bugRaw?.allowAnonymous === 'boolean'
          ? bugRaw.allowAnonymous
          : fallback.bugReportConfig.allowAnonymous,
      submitButtonLabel:
        typeof bugRaw?.submitButtonLabel === 'string' && bugRaw.submitButtonLabel.trim()
          ? bugRaw.submitButtonLabel
          : fallback.bugReportConfig.submitButtonLabel,
      successMessage:
        typeof bugRaw?.successMessage === 'string'
          ? bugRaw.successMessage
          : fallback.bugReportConfig.successMessage,
      published:
        typeof bugRaw?.published === 'boolean'
          ? bugRaw.published
          : fallback.bugReportConfig.published,
      publishedAt:
        typeof bugRaw?.publishedAt === 'string' || bugRaw?.publishedAt === null
          ? bugRaw.publishedAt
          : fallback.bugReportConfig.publishedAt,
      updatedAt:
        typeof bugRaw?.updatedAt === 'string'
          ? bugRaw.updatedAt
          : fallback.bugReportConfig.updatedAt,
    },
  };
}

export function hydrateBattleZoneData(parsed: Partial<BattleZoneData>): BattleZoneData {
  const fallback = createSeedData();

  const rawPlayers = Array.isArray(parsed.players) ? parsed.players : fallback.players;
  const hydratedPlayers: PlayerRecord[] = rawPlayers.map((p) => {
    const fallbackPhone = fallback.players.find((fp) => fp.id === p.id)?.phone ?? '';
    const rawPhone = typeof p.phone === 'string' ? normalizePhoneNumber(p.phone) : '';
    return {
      id: typeof p.id === 'number' ? p.id : Date.now(),
      ign: typeof p.ign === 'string' ? p.ign : 'Unknown Player',
      uid: typeof p.uid === 'string' ? p.uid : '00000000',
      phone: rawPhone || fallbackPhone,
      wins: typeof p.wins === 'number' ? p.wins : 0,
      coins: typeof p.coins === 'number' ? p.coins : typeof p.wins === 'number' ? p.wins : 0,
      totalDeposited: typeof p.totalDeposited === 'number' ? p.totalDeposited : 0,
      banned: Boolean(p.banned),
      joinedAt: typeof p.joinedAt === 'string' ? p.joinedAt : new Date().toISOString(),
    };
  });

  const parsedMatches = Array.isArray(parsed.matches) ? parsed.matches : fallback.matches;
  const usedCodes: string[] = [];
  const hydratedMatches: TournamentMatch[] = parsedMatches.map((m) => {
    const existing = typeof m.code === 'string' ? normalizeMatchCode(m.code) : '';
    const code =
      isValidMatchCode(existing) && !usedCodes.includes(existing)
        ? existing
        : generateMatchCode(usedCodes);
    usedCodes.push(code);
    const status = deriveMatchStatus(m);
    const registeredPlayerIds = Array.isArray(m.registeredPlayerIds)
      ? m.registeredPlayerIds.filter((id): id is number => typeof id === 'number')
      : [];
    const joined =
      typeof m.joined === 'number'
        ? Math.max(m.joined, registeredPlayerIds.length)
        : registeredPlayerIds.length;

    return {
      ...m,
      code,
      perKill: typeof m.perKill === 'string' ? m.perKill : '',
      status,
      published: true,
      done: status === 'Completed' || Boolean(m.done),
      registeredPlayerIds,
      joined,
      winnerPlayerId: typeof m.winnerPlayerId === 'number' ? m.winnerPlayerId : null,
    };
  });

  const rawPay = Array.isArray(parsed.pay) ? parsed.pay : fallback.pay;
  const hydratedPay: WithdrawalRecord[] = rawPay.map((w) => ({
    ...w,
    createdAt: typeof w.createdAt === 'string' ? w.createdAt : new Date().toISOString(),
    processedAt: typeof w.processedAt === 'string' ? w.processedAt : undefined,
  }));

  const hydratedDeposits = Array.isArray(parsed.deposits) ? parsed.deposits : fallback.deposits;
  const hydratedTransactions = Array.isArray(parsed.transactions)
    ? parsed.transactions
    : fallback.transactions;

  const rawAdmin =
    parsed.adminProfile && typeof parsed.adminProfile === 'object'
      ? (parsed.adminProfile as Partial<AdminProfile> & { pinUpdatedAt?: string })
      : {};
  const defaultAdmin = fallback.adminProfile;
  const validThemes: AdminCrestTheme[] = ['violet', 'amber', 'emerald', 'crimson', 'cyan'];
  const avatarTheme = validThemes.includes(rawAdmin.avatarTheme as AdminCrestTheme)
    ? (rawAdmin.avatarTheme as AdminCrestTheme)
    : defaultAdmin.avatarTheme;
  const rawUpdatedAt =
    typeof rawAdmin.passcodeUpdatedAt === 'string'
      ? rawAdmin.passcodeUpdatedAt
      : typeof rawAdmin.pinUpdatedAt === 'string'
        ? rawAdmin.pinUpdatedAt
        : defaultAdmin.passcodeUpdatedAt;

  const hydratedAdminProfile: AdminProfile = {
    name:
      typeof rawAdmin.name === 'string' && rawAdmin.name.trim()
        ? rawAdmin.name.trim()
        : defaultAdmin.name,
    handle:
      typeof rawAdmin.handle === 'string' && rawAdmin.handle.trim()
        ? rawAdmin.handle.trim()
        : defaultAdmin.handle,
    role:
      typeof rawAdmin.role === 'string' && rawAdmin.role.trim()
        ? rawAdmin.role.trim()
        : defaultAdmin.role,
    phone:
      typeof rawAdmin.phone === 'string' && normalizePhoneNumber(rawAdmin.phone)
        ? normalizePhoneNumber(rawAdmin.phone)
        : defaultAdmin.phone,
    email:
      typeof rawAdmin.email === 'string' && rawAdmin.email.trim()
        ? rawAdmin.email.trim()
        : defaultAdmin.email,
    avatarTheme,
    passcodeUpdatedAt: rawUpdatedAt,
    createdAt:
      typeof rawAdmin.createdAt === 'string' ? rawAdmin.createdAt : defaultAdmin.createdAt,
  };

  const hydratedUserPanelSettings = hydrateUserPanelSettings(
    parsed.userPanelSettings,
    fallback.userPanelSettings
  );

  const hydratedBugReports: BugReportRecord[] = Array.isArray(parsed.bugReports)
    ? parsed.bugReports
        .filter((b): b is BugReportRecord => Boolean(b && typeof b === 'object' && typeof b.id === 'string'))
        .map((b) => ({
          id: b.id,
          playerIgn: typeof b.playerIgn === 'string' ? b.playerIgn : 'Anonymous',
          playerUid: typeof b.playerUid === 'string' ? b.playerUid : '',
          contact: typeof b.contact === 'string' ? b.contact : '',
          category: typeof b.category === 'string' ? b.category : 'Other',
          title: typeof b.title === 'string' ? b.title : 'Untitled Report',
          description: typeof b.description === 'string' ? b.description : '',
          matchCode: typeof b.matchCode === 'string' ? b.matchCode : '',
          deviceInfo: typeof b.deviceInfo === 'string' ? b.deviceInfo : '',
          screenshotUrl:
            typeof b.screenshotUrl === 'string' && isSafeHttpUrl(b.screenshotUrl)
              ? b.screenshotUrl
              : '',
          status:
            b.status === 'Open' ||
            b.status === 'In Review' ||
            b.status === 'Resolved' ||
            b.status === 'Dismissed'
              ? b.status
              : 'Open',
          adminNote: typeof b.adminNote === 'string' ? b.adminNote : '',
          createdAt: typeof b.createdAt === 'string' ? b.createdAt : new Date().toISOString(),
          updatedAt: typeof b.updatedAt === 'string' ? b.updatedAt : new Date().toISOString(),
        }))
    : fallback.bugReports;

  return {
    matches: hydratedMatches,
    players: hydratedPlayers,
    pay: hydratedPay,
    deposits: hydratedDeposits,
    transactions: hydratedTransactions,
    wa: typeof parsed.wa === 'string' ? parsed.wa : fallback.wa,
    rules: typeof parsed.rules === 'string' ? parsed.rules : fallback.rules,
    adminProfile: hydratedAdminProfile,
    userPanelSettings: hydratedUserPanelSettings,
    bugReports: hydratedBugReports,
  };
}

export function loadBattleZoneData(): BattleZoneData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedData();
    const parsed = JSON.parse(raw) as Partial<BattleZoneData>;
    return hydrateBattleZoneData(parsed);
  } catch {
    return createSeedData();
  }
}

export function saveBattleZoneData(data: BattleZoneData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function formatMatchTime(isoTime: string): string {
  if (!isoTime) return 'Time not set';
  const parsed = new Date(isoTime);
  if (Number.isNaN(parsed.getTime())) {
    return isoTime.replace('T', ' ');
  }
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatMatchCardDateParts(isoTime: string): {
  date: string;
  time: string;
} {
  if (!isoTime) return { date: 'Not set', time: '' };
  const parsed = new Date(isoTime);
  if (Number.isNaN(parsed.getTime())) {
    return { date: isoTime.replace('T', ' '), time: '' };
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${pad(parsed.getDate())}/${pad(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
  const h24 = parsed.getHours();
  const ampm = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 || 12;
  const time = `${pad(h12)}:${pad(parsed.getMinutes())} ${ampm}`;
  return { date, time };
}

export function formatDateTimeShort(isoTime?: string | null): string {
  if (!isoTime) return '—';
  const parsed = new Date(isoTime);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatLiveClock(ms: number): string {
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function formatDurationShort(diffMs: number): string {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return `${days}d ${hours}h ${mins}m ${secs}s`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function getRelativeMatchTiming(
  isoTime: string,
  nowMs: number
): { label: string; isLive: boolean } {
  const targetMs = new Date(isoTime).getTime();
  if (!isoTime || Number.isNaN(targetMs)) {
    return { label: 'Time not set', isLive: false };
  }

  const diff = targetMs - nowMs;
  if (diff > 0) {
    return {
      label: `Starts in ${formatDurationShort(diff)}`,
      isLive: false,
    };
  }

  const elapsedSec = Math.floor(Math.abs(diff) / 1000);
  if (elapsedSec < 60) {
    return { label: `Live · Started ${elapsedSec}s ago`, isLive: true };
  }
  if (elapsedSec < 3600) {
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;
    return { label: `Live · Started ${mins}m ${secs}s ago`, isLive: true };
  }
  if (elapsedSec < 86400) {
    const hours = Math.floor(elapsedSec / 3600);
    const mins = Math.floor((elapsedSec % 3600) / 60);
    return { label: `Live · Started ${hours}h ${mins}m ago`, isLive: true };
  }
  const days = Math.floor(elapsedSec / 86400);
  const hours = Math.floor((elapsedSec % 86400) / 3600);
  return { label: `Live · Started ${days}d ${hours}h ago`, isLive: true };
}

const ROOM_REVEAL_LEAD_MS = 10 * 60 * 1000;

export function getRoomRevealStatus(
  isoTime: string,
  hasRoom: boolean,
  nowMs: number
): {
  isRevealWindow: boolean;
  revealTimeLabel: string;
  statusText: string;
  tone: 'emerald' | 'gold' | 'red' | 'muted';
} {
  const targetMs = new Date(isoTime).getTime();
  if (!isoTime || Number.isNaN(targetMs)) {
    return {
      isRevealWindow: false,
      revealTimeLabel: '',
      statusText: 'Match schedule not set',
      tone: 'muted',
    };
  }

  const revealAtMs = targetMs - ROOM_REVEAL_LEAD_MS;
  const revealTimeLabel = new Date(revealAtMs).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const isRevealWindow = nowMs >= revealAtMs;

  if (hasRoom) {
    if (isRevealWindow) {
      return {
        isRevealWindow: true,
        revealTimeLabel,
        statusText: 'Revealed to players (10-min window active)',
        tone: 'emerald',
      };
    }
    return {
      isRevealWindow: false,
      revealTimeLabel,
      statusText: `Saved · Auto-reveals at ${revealTimeLabel} (in ${formatDurationShort(
        revealAtMs - nowMs
      )})`,
      tone: 'gold',
    };
  }

  if (isRevealWindow) {
    return {
      isRevealWindow: true,
      revealTimeLabel,
      statusText: 'Reveal window active — enter Room ID & Password now',
      tone: 'red',
    };
  }

  return {
    isRevealWindow: false,
    revealTimeLabel,
    statusText: `Player reveal at ${revealTimeLabel} (in ${formatDurationShort(
      revealAtMs - nowMs
    )})`,
    tone: 'muted',
  };
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function formatPhoneDisplay(phone?: string): string {
  if (!phone) return 'Not added';
  const normalized = normalizePhoneNumber(phone);
  if (normalized.length === 10) {
    return `+91 ${normalized.slice(0, 5)} ${normalized.slice(5)}`;
  }
  return phone;
}

export function sortMatchesForDisplay(matches: TournamentMatch[]): TournamentMatch[] {
  const getGroupRank = (m: TournamentMatch): number => {
    if (m.done || m.status === 'Completed') return 2;
    if (m.status === 'Live') return 0;
    return 1;
  };

  return [...matches].sort((a, b) => {
    const rankDiff = getGroupRank(a) - getGroupRank(b);
    if (rankDiff !== 0) return rankDiff;

    const aTime = new Date(a.time).getTime();
    const bTime = new Date(b.time).getTime();
    const aValid = !Number.isNaN(aTime);
    const bValid = !Number.isNaN(bTime);

    if (aValid && bValid && aTime !== bTime) {
      return getGroupRank(a) === 2 ? bTime - aTime : aTime - bTime;
    }
    if (aValid !== bValid) return aValid ? -1 : 1;

    return b.id - a.id;
  });
}
