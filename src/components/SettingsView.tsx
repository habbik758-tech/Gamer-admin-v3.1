import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  ListChecks,
  LogOut,
  MessageCircle,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCog,
} from 'lucide-react';
import type {
  AdminCrestTheme,
  AdminProfile,
  BugReportRecord,
  BugReportStatus,
  CustomerSupportSettings,
  UserPanelSettings,
} from '../types';
import {
  ADMIN_CREST_THEMES,
  ADMIN_ROLES,
  formatDateTimeShort,
  formatPhoneDisplay,
  normalizePhoneNumber,
} from '../data/seed';
import { ConfirmDialog } from './ConfirmDialog';
import { UserPanelManagement } from './UserPanelManagement';

interface SettingsViewProps {
  whatsapp: string;
  rules: string;
  adminProfile: AdminProfile;
  envManagedPasscode: boolean;
  userPanelSettings: UserPanelSettings;
  bugReports: BugReportRecord[];
  stats: {
    totalMatches: number;
    activePlayers: number;
    paidPayouts: number;
  };
  onSaveSettings: (wa: string, rules: string) => boolean;
  onSaveAdminProfile: (profile: {
    name: string;
    handle: string;
    role: string;
    phone: string;
    email: string;
    avatarTheme: AdminCrestTheme;
  }) => boolean;
  onChangeAdminPasscode: (
    currentPasscode: string,
    nextPasscode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSaveQrPayment: (payload: {
    enabled: boolean;
    upiId: string;
    payeeName: string;
    paymentNote: string;
    publish: boolean;
  }) => Promise<boolean>;
  onSaveCustomerSupport: (
    payload: Omit<CustomerSupportSettings, 'published' | 'publishedAt' | 'updatedAt'> & {
      publish: boolean;
    }
  ) => Promise<boolean>;
  onSaveAboutPage: (payload: {
    title: string;
    subtitle: string;
    content: string;
    publish: boolean;
  }) => Promise<boolean>;
  onSaveTermsPage: (payload: {
    title: string;
    effectiveDate: string;
    content: string;
    publish: boolean;
  }) => Promise<boolean>;
  onSavePrivacyPage: (payload: {
    title: string;
    effectiveDate: string;
    content: string;
    publish: boolean;
  }) => Promise<boolean>;
  onSaveBugConfig: (payload: {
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
  }) => Promise<boolean>;
  onUpdateBugReport: (
    id: string,
    payload: { status?: BugReportStatus; adminNote?: string }
  ) => Promise<boolean>;
  onDeleteBugReport: (id: string) => Promise<boolean>;
  onLogout: () => void;
  onResetDemo: () => void;
}

const RULE_PRESETS = [
  {
    label: 'No Emulators',
    text: 'Mobile devices only. Emulator or controller players will be kicked without refund.',
  },
  {
    label: 'Kill Proof',
    text: 'Keep match end screenshot ready for kill verification and prize disputes.',
  },
  {
    label: 'Lobby Punctuality',
    text: 'Join the custom room at least 5 minutes before start time. Room launches on schedule.',
  },
  {
    label: 'Fair Play',
    text: 'Abusive chat, bug exploits, or stream sniping leads to prize forfeiture.',
  },
] as const;

function parseRulesLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim())
    .filter(Boolean);
}

function serializeRulesLines(items: string[]): string {
  return items
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item, idx) => `${idx + 1}. ${item}`)
    .join('\n');
}

function formatWaPreview(wa: string): string {
  const digits = wa.replace(/\D/g, '');
  if (digits === '910000000000' || digits.length < 12) return 'Helpline not set';
  return `+${digits.slice(0, 2)} ${digits.slice(2, 7)} ${digits.slice(7, 12)}`;
}

function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'BZ';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function SettingsView({
  whatsapp,
  rules,
  adminProfile,
  envManagedPasscode,
  userPanelSettings,
  bugReports,
  stats,
  onSaveSettings,
  onSaveAdminProfile,
  onChangeAdminPasscode,
  onSaveQrPayment,
  onSaveCustomerSupport,
  onSaveAboutPage,
  onSaveTermsPage,
  onSavePrivacyPage,
  onSaveBugConfig,
  onUpdateBugReport,
  onDeleteBugReport,
  onLogout,
  onResetDemo,
}: SettingsViewProps) {
  const [waInput, setWaInput] = useState(whatsapp);
  const [rulesInput, setRulesInput] = useState(rules);
  const [ruleItems, setRuleItems] = useState<string[]>(() => parseRulesLines(rules));
  const [ruleMode, setRuleMode] = useState<'builder' | 'preview' | 'raw'>('builder');
  const [newRuleText, setNewRuleText] = useState('');
  const [copiedWa, setCopiedWa] = useState(false);
  const [supportSectionOpen, setSupportSectionOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const [profileSection, setProfileSection] = useState<'identity' | 'security' | null>(null);
  const [adminName, setAdminName] = useState(adminProfile.name);
  const [adminHandle, setAdminHandle] = useState(adminProfile.handle);
  const [adminRole, setAdminRole] = useState(adminProfile.role);
  const [adminPhone, setAdminPhone] = useState(adminProfile.phone);
  const [adminEmail, setAdminEmail] = useState(adminProfile.email);
  const [avatarTheme, setAvatarTheme] = useState<AdminCrestTheme>(adminProfile.avatarTheme);

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showCurrentPasscode, setShowCurrentPasscode] = useState(false);
  const [showNewPasscode, setShowNewPasscode] = useState(false);
  const [passcodeError, setPasscodeError] = useState('');
  const [passcodeSaving, setPasscodeSaving] = useState(false);
  const [identityError, setIdentityError] = useState('');

  useEffect(() => {
    setWaInput(whatsapp);
    setRulesInput(rules);
    setRuleItems(parseRulesLines(rules));
  }, [whatsapp, rules]);

  useEffect(() => {
    setAdminName(adminProfile.name);
    setAdminHandle(adminProfile.handle);
    setAdminRole(adminProfile.role);
    setAdminPhone(adminProfile.phone);
    setAdminEmail(adminProfile.email);
    setAvatarTheme(adminProfile.avatarTheme);
  }, [adminProfile]);

  const activeTheme = ADMIN_CREST_THEMES[avatarTheme] ?? ADMIN_CREST_THEMES.violet;
  const previewName = adminName.trim() || adminProfile.name;
  const previewHandle = adminHandle.trim() || '@battlezone.admin';
  const normalizedPreviewHandle = previewHandle.startsWith('@')
    ? previewHandle
    : `@${previewHandle}`;
  const previewInitials = getInitials(previewName);

  const parsedRules = ruleMode === 'raw' ? parseRulesLines(rulesInput) : ruleItems;
  const nonEmptyRuleCount = parsedRules.filter((r) => r.trim().length > 0).length;
  const serializedRules =
    ruleMode === 'raw' ? rulesInput : serializeRulesLines(ruleItems);
  const hasSettingsChanges = waInput.trim() !== whatsapp || serializedRules !== rules;
  const isValidWa = /^91\d{10}$/.test(waInput.trim()) && waInput.trim() !== '910000000000';

  const handleSettingsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawWaDigits = waInput.replace(/\D/g, '');
    const normalizedWa =
      rawWaDigits.length === 10 ? `91${rawWaDigits}` : waInput.trim();
    const finalRules =
      ruleMode === 'raw' ? rulesInput : serializeRulesLines(ruleItems);
    setWaInput(normalizedWa);
    setRuleItems(parseRulesLines(finalRules));
    setRulesInput(finalRules);
    const ok = onSaveSettings(normalizedWa, finalRules);
    if (ok) {
      setSupportSectionOpen(false);
    }
  };

  const syncRuleItems = (next: string[]) => {
    setRuleItems(next);
    setRulesInput(serializeRulesLines(next));
  };

  const updateRuleAt = (index: number, nextValue: string) => {
    const cleaned = nextValue.replace(/\r?\n/g, ' ');
    const next = ruleItems.map((item, idx) => (idx === index ? cleaned : item));
    syncRuleItems(next);
  };

  const removeRuleAt = (index: number) => {
    const next = ruleItems.filter((_, idx) => idx !== index);
    syncRuleItems(next);
  };

  const moveRule = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= ruleItems.length) return;
    const next = [...ruleItems];
    [next[index], next[target]] = [next[target], next[index]];
    syncRuleItems(next);
  };

  const appendRuleText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const exists = ruleItems.some(
      (r) => r.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) return;
    syncRuleItems([...ruleItems, trimmed]);
  };

  const switchRuleMode = (nextMode: 'builder' | 'preview' | 'raw') => {
    if (ruleMode === 'raw' && nextMode !== 'raw') {
      setRuleItems(parseRulesLines(rulesInput));
    } else if (nextMode === 'raw' && ruleMode !== 'raw') {
      setRulesInput(serializeRulesLines(ruleItems));
    }
    setRuleMode(nextMode);
  };

  const handleAddRule = () => {
    if (!newRuleText.trim()) return;
    appendRuleText(newRuleText);
    setNewRuleText('');
  };

  const handleUseAdminPhoneForWa = () => {
    const digits = normalizePhoneNumber(adminProfile.phone);
    if (digits.length === 10) {
      setWaInput(`91${digits}`);
    }
  };

  const handleCopyWaLink = async () => {
    const digits = waInput.replace(/\D/g, '');
    if (!digits) return;
    const link = `https://wa.me/${digits}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const handleIdentitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIdentityError('');

    const cleanedName = adminName.trim();
    if (!cleanedName) {
      setIdentityError('Please enter an Admin Name.');
      return;
    }

    const cleanedPhone = normalizePhoneNumber(adminPhone);
    if (cleanedPhone && cleanedPhone.length !== 10) {
      setIdentityError('Enter a valid 10-digit mobile number.');
      return;
    }

    const cleanedEmail = adminEmail.trim();
    if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setIdentityError('Enter a valid email address.');
      return;
    }

    const ok = onSaveAdminProfile({
      name: cleanedName,
      handle: normalizedPreviewHandle,
      role: adminRole.trim() || 'Head Organizer',
      phone: cleanedPhone,
      email: cleanedEmail,
      avatarTheme,
    });
    if (ok) {
      setIdentityError('');
      setProfileSection(null);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError('');

    if (envManagedPasscode) {
      setPasscodeError('Passcode is managed via ADMIN_PASSCODE in server environment secrets.');
      return;
    }

    const trimmedCurrent = currentPasscode.trim();
    const trimmedNew = newPasscode.trim();
    const trimmedConfirm = confirmPasscode.trim();

    if (trimmedNew.length < 4 || trimmedNew.length > 32) {
      setPasscodeError('New passcode must be 4 to 32 characters (letters, numbers, or symbols).');
      return;
    }
    if (trimmedNew !== trimmedConfirm) {
      setPasscodeError('New passcode and confirmation do not match.');
      return;
    }
    if (trimmedNew === trimmedCurrent) {
      setPasscodeError('Choose a new passcode different from your current passcode.');
      return;
    }

    setPasscodeSaving(true);
    const res = await onChangeAdminPasscode(trimmedCurrent, trimmedNew);
    setPasscodeSaving(false);
    if (!res.ok) {
      setPasscodeError(res.error || 'Current passcode is incorrect.');
      return;
    }

    setCurrentPasscode('');
    setNewPasscode('');
    setConfirmPasscode('');
    setShowCurrentPasscode(false);
    setShowNewPasscode(false);
    setProfileSection(null);
  };

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <UserPanelManagement
        settings={userPanelSettings}
        bugReports={bugReports}
        accentColor={activeTheme.primary}
        accentSoft={activeTheme.soft}
        accentBorder={activeTheme.border}
        onSaveQrPayment={onSaveQrPayment}
        onSaveCustomerSupport={onSaveCustomerSupport}
        onSaveAboutPage={onSaveAboutPage}
        onSaveTermsPage={onSaveTermsPage}
        onSavePrivacyPage={onSavePrivacyPage}
        onSaveBugConfig={onSaveBugConfig}
        onUpdateBugReport={onUpdateBugReport}
        onDeleteBugReport={onDeleteBugReport}
      />

      <section className="lg:col-span-6 bg-[#0B0B10] border border-[#241D35] rounded-2xl overflow-hidden">
        <div
          className="relative p-5 sm:p-6 border-b border-[#241D35]"
          style={{
            background: `radial-gradient(120% 90% at 100% 0%, ${activeTheme.soft} 0%, rgba(11, 11, 16, 0) 68%)`,
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 w-3 h-3 border-t border-l"
            style={{ borderColor: activeTheme.border }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 w-3 h-3 border-t border-r"
            style={{ borderColor: activeTheme.border }}
          />

          <div className="flex items-start gap-4">
            <div className="relative shrink-0 w-16 h-16 flex items-center justify-center">
              <svg
                viewBox="0 0 64 64"
                className="w-16 h-16"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="bz-admin-crest" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={activeTheme.primary} stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#050507" stopOpacity="0.95" />
                  </linearGradient>
                </defs>
                <polygon
                  points="32,3 57,14 53,43 32,61 11,43 7,14"
                  fill="url(#bz-admin-crest)"
                  stroke={activeTheme.border}
                  strokeWidth="1.75"
                />
                <polygon
                  points="32,9 51,18 48,40 32,54 16,40 13,18"
                  fill="none"
                  stroke={activeTheme.primary}
                  strokeOpacity="0.28"
                  strokeWidth="1"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-display italic font-extrabold text-xl tracking-wider text-white select-none">
                {previewInitials}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#9C94B8]">
                BattleZone Organizer Pass
              </p>
              <h2 className="font-display italic font-bold text-2xl sm:text-3xl tracking-wide text-white truncate mt-0.5">
                {previewName}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#D8B4FE] mt-1">
                <span style={{ color: activeTheme.primary }} className="font-semibold">
                  {adminRole || 'Head Organizer'}
                </span>
                <span aria-hidden="true" className="text-[#5A5273]">
                  ·
                </span>
                <span className="font-mono text-[#9C94B8] truncate">
                  {normalizedPreviewHandle}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9C94B8] mt-2">
                <span className="font-mono tabular-nums">
                  {formatPhoneDisplay(adminPhone)}
                </span>
                {adminEmail.trim() ? (
                  <>
                    <span aria-hidden="true" className="text-[#5A5273]">
                      ·
                    </span>
                    <span className="truncate">{adminEmail.trim()}</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 mt-5 pt-4 border-t border-[#241D35]">
            <div>
              <p className="text-[11px] font-medium text-[#9C94B8]">Matches Hosted</p>
              <p className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                {stats.totalMatches}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#9C94B8]">Active Players</p>
              <p className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                {stats.activePlayers}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#9C94B8]">Payouts Paid</p>
              <p className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                {stats.paidPayouts}
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div
            aria-label="Admin profile sections"
            className="grid grid-cols-2 gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-xl"
          >
            <button
              type="button"
              aria-expanded={profileSection === 'identity'}
              onClick={() =>
                setProfileSection((prev) => (prev === 'identity' ? null : 'identity'))
              }
              className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                profileSection === 'identity'
                  ? 'bg-[#171225] text-white border border-[#2F2449]'
                  : 'text-[#9C94B8] hover:text-white border border-transparent'
              }`}
            >
              <UserCog className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit Identity</span>
            </button>
            <button
              type="button"
              aria-expanded={profileSection === 'security'}
              onClick={() =>
                setProfileSection((prev) => (prev === 'security' ? null : 'security'))
              }
              className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                profileSection === 'security'
                  ? 'bg-[#171225] text-white border border-[#2F2449]'
                  : 'text-[#9C94B8] hover:text-white border border-transparent'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Passcode</span>
            </button>
          </div>

          {profileSection === 'identity' ? (
            <form onSubmit={handleIdentitySubmit} noValidate className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#9C94B8]">
                    Crest Signature Color
                  </span>
                  <span className="text-xs text-white font-medium">
                    {activeTheme.label}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {(Object.keys(ADMIN_CREST_THEMES) as AdminCrestTheme[]).map((themeKey) => {
                    const theme = ADMIN_CREST_THEMES[themeKey];
                    const selected = avatarTheme === themeKey;
                    return (
                      <button
                        key={themeKey}
                        type="button"
                        onClick={() => setAvatarTheme(themeKey)}
                        aria-label={`Select ${theme.label} theme`}
                        aria-pressed={selected}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-transform cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                          selected ? 'scale-105 ring-2 ring-white ring-offset-2 ring-offset-[#0B0B10]' : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: theme.swatch }}
                      >
                        {selected ? (
                          <Check className="w-4 h-4 text-[#050507] stroke-[2.75]" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    Admin Name
                  </span>
                  <input
                    type="text"
                    maxLength={28}
                    value={adminName}
                    onChange={(e) => {
                      setAdminName(e.target.value);
                      if (identityError) setIdentityError('');
                    }}
                    placeholder="BattleZone Host"
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    Organizer Handle
                  </span>
                  <input
                    type="text"
                    maxLength={28}
                    value={adminHandle}
                    onChange={(e) => setAdminHandle(e.target.value)}
                    placeholder="@battlezone.admin"
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </label>
              </div>

              <div>
                <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                  Admin Role
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {ADMIN_ROLES.map((roleOption) => {
                    const active = adminRole === roleOption;
                    return (
                      <button
                        key={roleOption}
                        type="button"
                        onClick={() => setAdminRole(roleOption)}
                        className={`px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer border whitespace-nowrap truncate ${
                          active
                            ? 'bg-[#171225] text-white border-[#A855F7]/70'
                            : 'bg-[#050507] text-[#9C94B8] border-[#241D35] hover:text-white'
                        }`}
                      >
                        {roleOption}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    Admin Mobile (10 digits)
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={18}
                    value={adminPhone}
                    onChange={(e) => {
                      setAdminPhone(e.target.value);
                      if (identityError) setIdentityError('');
                    }}
                    placeholder="9876543210"
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    Contact Email
                  </span>
                  <input
                    type="email"
                    maxLength={60}
                    value={adminEmail}
                    onChange={(e) => {
                      setAdminEmail(e.target.value);
                      if (identityError) setIdentityError('');
                    }}
                    placeholder="admin@battlezone.gg"
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </label>
              </div>

              {identityError ? (
                <p role="alert" className="text-xs text-[#FB7185]">
                  {identityError}
                </p>
              ) : null}

              <div className="pt-2 border-t border-[#241D35] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#9C94B8]">
                  Member since {formatDateTimeShort(adminProfile.createdAt)}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIdentityError('');
                      setProfileSection(null);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-[#241D35] text-xs font-semibold text-[#9C94B8] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
                  >
                    <Save className="w-4 h-4" aria-hidden="true" />
                    <span>Save Profile</span>
                  </button>
                </div>
              </div>
            </form>
          ) : null}

          {profileSection === 'security' ? (
            <form onSubmit={handlePasscodeSubmit} className="mt-5 space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#241D35]">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {envManagedPasscode
                      ? 'Environment Secret Passcode Active'
                      : 'Server-Hashed Passcode Active'}
                  </p>
                  <p className="text-xs text-[#9C94B8] mt-0.5">
                    {envManagedPasscode
                      ? 'Managed via ADMIN_PASSCODE environment secret. Update it in Secrets to rotate.'
                      : `Verified on server · Last updated ${formatDateTimeShort(adminProfile.passcodeUpdatedAt)}`}
                  </p>
                </div>
                <ShieldCheck
                  className="w-5 h-5 shrink-0 text-[#34D399]"
                  aria-hidden="true"
                />
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                  Current Passcode
                </span>
                <div className="relative">
                  <input
                    type={showCurrentPasscode ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={32}
                    disabled={envManagedPasscode || passcodeSaving}
                    value={currentPasscode}
                    onChange={(e) => {
                      setCurrentPasscode(e.target.value);
                      if (passcodeError) setPasscodeError('');
                    }}
                    placeholder="Enter current passcode"
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg pl-3.5 pr-10 py-2.5 text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPasscode((v) => !v)}
                    aria-label={showCurrentPasscode ? 'Hide current passcode' : 'Show current passcode'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#9C94B8] hover:text-white cursor-pointer"
                  >
                    {showCurrentPasscode ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    New Passcode
                  </span>
                  <div className="relative">
                    <input
                      type={showNewPasscode ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={32}
                      value={newPasscode}
                      onChange={(e) => {
                        setNewPasscode(e.target.value);
                        if (passcodeError) setPasscodeError('');
                      }}
                      placeholder="e.g. Arena@2026"
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg pl-3.5 pr-10 py-2.5 text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPasscode((v) => !v)}
                      aria-label={showNewPasscode ? 'Hide new passcode' : 'Show new passcode'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#9C94B8] hover:text-white cursor-pointer"
                    >
                      {showNewPasscode ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    Confirm New Passcode
                  </span>
                  <input
                    type={showNewPasscode ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={32}
                    value={confirmPasscode}
                    onChange={(e) => {
                      setConfirmPasscode(e.target.value);
                      if (passcodeError) setPasscodeError('');
                    }}
                    placeholder="Re-enter passcode"
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </label>
              </div>

              {passcodeError ? (
                <p role="alert" className="text-xs text-[#FB7185]">
                  {passcodeError}
                </p>
              ) : null}

              <div className="pt-2 border-t border-[#241D35] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPasscodeError('');
                    setProfileSection(null);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#241D35] text-xs font-semibold text-[#9C94B8] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={envManagedPasscode || passcodeSaving}
                  className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{passcodeSaving ? 'Updating...' : 'Update Passcode'}</span>
                </button>
              </div>
            </form>
          ) : null}

          <div className="mt-4 pt-4 border-t border-[#241D35] flex items-center justify-between gap-3">
            <span className="text-xs text-[#9C94B8]">
              End current admin session
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#FB7185]/40 bg-[#FB7185]/10 hover:bg-[#FB7185]/20 text-xs font-semibold text-[#FDA4AF] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </section>

      <form
        onSubmit={handleSettingsSubmit}
        className="lg:col-span-6 bg-[#0B0B10] border border-[#241D35] rounded-2xl overflow-hidden"
      >
        <div
          className="relative p-5 sm:p-6 border-b border-[#241D35]"
          style={{
            background: `radial-gradient(120% 90% at 100% 0%, ${activeTheme.soft} 0%, rgba(11, 11, 16, 0) 68%)`,
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 w-3 h-3 border-t border-l"
            style={{ borderColor: activeTheme.border }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 w-3 h-3 border-t border-r"
            style={{ borderColor: activeTheme.border }}
          />

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#9C94B8]">
                Player Helpdesk &amp; Fair Play Charter
              </p>
              <h2 className="font-display italic font-bold text-2xl sm:text-3xl tracking-wide text-white mt-0.5">
                Support &amp; Tournament Rules
              </h2>
            </div>

            {hasSettingsChanges ? (
              <span className="text-xs font-semibold text-[#F59E0B] pt-1">
                Unsaved edits
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9C94B8] mt-2">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-white">
              <MessageCircle
                className="w-3.5 h-3.5"
                style={{ color: isValidWa ? '#34D399' : '#9C94B8' }}
                aria-hidden="true"
              />
              <span>{formatWaPreview(waInput)}</span>
            </span>
            <span aria-hidden="true" className="text-[#5A5273]">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {nonEmptyRuleCount} {nonEmptyRuleCount === 1 ? 'Rule' : 'Rules'} Active
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              aria-expanded={supportSectionOpen}
              onClick={() => setSupportSectionOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                supportSectionOpen
                  ? 'bg-[#171225] text-white border-[#2F2449]'
                  : 'bg-[#050507] text-white hover:border-[#A855F7]/70 border-[#241D35]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#C084FC]" aria-hidden="true" />
              <span>{supportSectionOpen ? 'Hide Support & Rules' : 'Edit Support & Rules'}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2.5 rounded-xl border border-[#241D35] text-[#9C94B8] hover:text-white hover:border-[#FB7185]/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Initial Data</span>
            </button>
          </div>

          {supportSectionOpen ? (
            <div className="mt-5 pt-5 border-t border-[#241D35] space-y-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="bz-wa-helpline"
                className="text-xs font-medium text-[#9C94B8]"
              >
                WhatsApp Support Helpline (91 + 10 digits)
              </label>
              <div className="flex items-center gap-3">
                {normalizePhoneNumber(adminProfile.phone).length === 10 ? (
                  <button
                    type="button"
                    onClick={handleUseAdminPhoneForWa}
                    className="text-[11px] font-semibold text-[#C084FC] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Use Admin Mobile
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleCopyWaLink}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9C94B8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedWa ? (
                    <>
                      <Check className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                      <span className="text-[#34D399]">Copied Link</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Copy wa.me</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3.5 text-xs font-mono text-[#9C94B8]">
                +
              </span>
              <input
                id="bz-wa-helpline"
                type="text"
                inputMode="numeric"
                maxLength={12}
                value={waInput}
                onChange={(e) => setWaInput(e.target.value.replace(/\D/g, ''))}
                placeholder="919876543210"
                className="w-full bg-[#050507] border border-[#241D35] rounded-lg pl-7 pr-3.5 py-2.5 text-sm font-mono tabular-nums text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#241D35] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#9C94B8]">
                Match Rulebook
              </span>

              <div
                role="tablist"
                aria-label="Rulebook view mode"
                className="inline-flex items-center gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={ruleMode === 'builder'}
                  onClick={() => switchRuleMode('builder')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    ruleMode === 'builder'
                      ? 'bg-[#171225] text-white'
                      : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  <ListChecks className="w-3 h-3" aria-hidden="true" />
                  <span>Builder</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={ruleMode === 'preview'}
                  onClick={() => switchRuleMode('preview')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    ruleMode === 'preview'
                      ? 'bg-[#171225] text-white'
                      : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  <Eye className="w-3 h-3" aria-hidden="true" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={ruleMode === 'raw'}
                  onClick={() => switchRuleMode('raw')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    ruleMode === 'raw'
                      ? 'bg-[#171225] text-white'
                      : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  <FileText className="w-3 h-3" aria-hidden="true" />
                  <span>Raw</span>
                </button>
              </div>
            </div>

            {ruleMode === 'builder' ? (
              <div className="space-y-3">
                {parsedRules.length === 0 ? (
                  <p className="text-xs text-[#9C94B8] py-4 text-center border-y border-[#241D35]">
                    No rules added yet. Add a rule below or tap a quick preset.
                  </p>
                ) : (
                  <div className="divide-y divide-[#241D35] border-y border-[#241D35]">
                    {parsedRules.map((ruleText, idx) => (
                      <div
                        key={idx}
                        className="py-2.5 flex items-center gap-2.5"
                      >
                        <span
                          className="font-mono tabular-nums text-xs font-semibold w-6 shrink-0"
                          style={{ color: activeTheme.primary }}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          value={ruleText}
                          onChange={(e) => updateRuleAt(idx, e.target.value)}
                          aria-label={`Rule ${idx + 1}`}
                          className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-[#5A5273] focus:outline-none focus:bg-[#050507] rounded px-2 py-1 transition-colors"
                        />
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveRule(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Move rule ${idx + 1} up`}
                            className="p-1.5 text-[#9C94B8] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveRule(idx, 1)}
                            disabled={idx === parsedRules.length - 1}
                            aria-label={`Move rule ${idx + 1} down`}
                            className="p-1.5 text-[#9C94B8] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRuleAt(idx)}
                            aria-label={`Delete rule ${idx + 1}`}
                            className="p-1.5 text-[#9C94B8] hover:text-[#FB7185] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newRuleText}
                    onChange={(e) => setNewRuleText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddRule();
                      }
                    }}
                    placeholder="Add new tournament rule..."
                    className="flex-1 min-w-0 bg-[#050507] border border-[#241D35] rounded-lg px-3 py-2 text-sm text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                  <button
                    type="button"
                    onClick={handleAddRule}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171225] hover:bg-[#221A36] border border-[#2F2449] text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Rule</span>
                  </button>
                </div>

                <div>
                  <p className="text-[11px] font-medium text-[#9C94B8] mb-2">
                    Quick Add Presets
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {RULE_PRESETS.map((preset) => {
                      const alreadyAdded = parsedRules.some(
                        (r) => r.toLowerCase() === preset.text.toLowerCase()
                      );
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => appendRuleText(preset.text)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                            alreadyAdded
                              ? 'border-[#241D35] text-[#5A5273] cursor-not-allowed'
                              : 'border-[#241D35] bg-[#050507] text-[#D8B4FE] hover:border-[#A855F7]/70 hover:text-white cursor-pointer'
                          }`}
                        >
                          {alreadyAdded ? (
                            <Check className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                          ) : (
                            <Plus className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {ruleMode === 'preview' ? (
              <div className="border-y border-[#241D35] py-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-[#9C94B8]">
                  <span>How players see your Match Charter</span>
                  <span className="font-mono tabular-nums">
                    {parsedRules.length} clauses
                  </span>
                </div>
                {parsedRules.length === 0 ? (
                  <p className="text-xs text-[#5A5273] py-2">
                    No tournament rules configured yet.
                  </p>
                ) : (
                  <ol className="space-y-2.5">
                    {parsedRules.map((ruleText, idx) => (
                      <li key={idx} className="flex items-baseline gap-3 text-sm text-white leading-relaxed">
                        <span
                          className="font-mono tabular-nums text-xs font-semibold shrink-0"
                          style={{ color: activeTheme.primary }}
                        >
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span>{ruleText}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <div className="pt-3 border-t border-[#241D35] flex items-center justify-between text-xs text-[#9C94B8]">
                  <span>Official Support WhatsApp</span>
                  <span className="font-mono tabular-nums text-white">
                    {formatWaPreview(waInput)}
                  </span>
                </div>
              </div>
            ) : null}

            {ruleMode === 'raw' ? (
              <label className="block">
                <span className="sr-only">Tournament Rules Raw Text</span>
                <textarea
                  rows={8}
                  value={rulesInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRulesInput(val);
                    setRuleItems(parseRulesLines(val));
                  }}
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                />
              </label>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#241D35]">
            <button
              type="button"
              onClick={() => setSupportSectionOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-[#241D35] text-xs font-semibold text-[#9C94B8] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Close
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Save Settings</span>
            </button>
          </div>
            </div>
          ) : null}
        </div>
      </form>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Admin Data?"
        message="This will restore matches, players, withdrawals, deposits, admin profile, and rules back to the initial baseline records. Any unsaved changes will be lost."
        confirmLabel="Reset Data"
        tone="danger"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          onResetDemo();
        }}
      />
    </div>
  );
}
