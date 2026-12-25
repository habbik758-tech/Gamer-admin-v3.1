export type TabId = 'Dashboard' | 'Matches' | 'Players' | 'Withdrawals' | 'Settings';

export type MatchMode = 'Solo' | 'Duo' | 'Squad' | 'Clash Squad';
export type MatchMap = 'Bermuda' | 'Purgatory' | 'Kalahari' | 'Alpine' | 'Nexterra';
export type MatchStatus = 'Published' | 'Live' | 'Completed';

export interface TournamentMatch {
  id: number;
  code: string;
  title: string;
  mode: MatchMode;
  map: MatchMap;
  prize: number;
  perKill?: string;
  fee: number;
  time: string;
  slots: number;
  joined: number;
  room: string;
  pass: string;
  winner: string;
  winnerPlayerId?: number | null;
  done: boolean;
  published: boolean;
  status: MatchStatus;
  registeredPlayerIds: number[];
}

export interface PlayerRecord {
  id: number;
  ign: string;
  uid: string;
  phone: string;
  wins: number;
  coins: number;
  totalDeposited: number;
  banned: boolean;
  joinedAt: string;
}

export type WithdrawalStatus = 'Pending' | 'Paid' | 'Rejected';

export interface WithdrawalRecord {
  id: number;
  pid: number;
  amt: number;
  upi: string;
  st: WithdrawalStatus;
  ref: string;
  createdAt: string;
  processedAt?: string;
}

export interface DepositRecord {
  id: number;
  pid: number;
  amt: number;
  method: string;
  ref: string;
  createdAt: string;
}

export type TransactionKind =
  | 'Deposit'
  | 'Payout'
  | 'Refund'
  | 'Prize'
  | 'Coin Credit'
  | 'Coin Debit';

export interface TransactionRecord {
  id: number;
  kind: TransactionKind;
  pid: number;
  playerName: string;
  amt: number;
  ref: string;
  note: string;
  createdAt: string;
}

export type AdminCrestTheme = 'violet' | 'amber' | 'emerald' | 'crimson' | 'cyan';

export interface AdminProfile {
  name: string;
  handle: string;
  role: string;
  phone: string;
  email: string;
  avatarTheme: AdminCrestTheme;
  passcodeUpdatedAt: string;
  createdAt: string;
}

export interface QrPaymentSettings {
  enabled: boolean;
  upiId: string;
  payeeName: string;
  paymentNote: string;
  upiUri: string;
  qrCodeDataUrl: string;
  published: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export interface TelegramChannelConfig {
  enabled: boolean;
  usernameOrLink: string;
  resolvedUrl: string;
  buttonName: string;
  message: string;
}

export interface GmailChannelConfig {
  enabled: boolean;
  email: string;
  buttonName: string;
  subject: string;
  message: string;
}

export interface WhatsAppChannelConfig {
  enabled: boolean;
  numberOrLink: string;
  resolvedUrl: string;
  buttonName: string;
  message: string;
}

export interface CustomerSupportSettings {
  title: string;
  description: string;
  welcomeMessage: string;
  workingHours: string;
  contactInfo: string;
  channels: {
    telegram: TelegramChannelConfig;
    gmail: GmailChannelConfig;
    whatsapp: WhatsAppChannelConfig;
  };
  published: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export interface AboutPageSettings {
  title: string;
  subtitle: string;
  content: string;
  published: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export interface LegalPageSettings {
  title: string;
  effectiveDate: string;
  content: string;
  published: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export interface BugReportFormSettings {
  enabled: boolean;
  title: string;
  instructions: string;
  categories: string[];
  requireScreenshotUrl: boolean;
  requireMatchCode: boolean;
  allowAnonymous: boolean;
  submitButtonLabel: string;
  successMessage: string;
  published: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export type BugReportStatus = 'Open' | 'In Review' | 'Resolved' | 'Dismissed';

export interface BugReportRecord {
  id: string;
  playerIgn: string;
  playerUid: string;
  contact: string;
  category: string;
  title: string;
  description: string;
  matchCode: string;
  deviceInfo: string;
  screenshotUrl: string;
  status: BugReportStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserPanelSettings {
  version: number;
  updatedAt: string;
  qrPayment: QrPaymentSettings;
  customerSupport: CustomerSupportSettings;
  aboutPage: AboutPageSettings;
  termsPage: LegalPageSettings;
  privacyPage: LegalPageSettings;
  bugReportConfig: BugReportFormSettings;
}

export interface BattleZoneData {
  matches: TournamentMatch[];
  players: PlayerRecord[];
  pay: WithdrawalRecord[];
  deposits: DepositRecord[];
  transactions: TransactionRecord[];
  wa: string;
  rules: string;
  adminProfile: AdminProfile;
  userPanelSettings: UserPanelSettings;
  bugReports: BugReportRecord[];
}

export interface AuthStatusResponse {
  setupRequired: boolean;
  envManaged: boolean;
  adminProfile: AdminProfile;
}
