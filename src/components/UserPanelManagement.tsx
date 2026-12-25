import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bug,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileEdit,
  Globe,
  Headphones,
  Info,
  Mail,
  MessageCircle,
  Plus,
  QrCode,
  Save,
  ScrollText,
  Search,
  Send,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BugReportRecord,
  BugReportStatus,
  CustomerSupportSettings,
  UserPanelSettings,
} from '../types';
import {
  buildUpiPaymentUri,
  formatDateTimeShort,
  isValidEmailAddress,
  isValidUpiId,
  resolveTelegramUrl,
  resolveWhatsAppUrl,
} from '../data/seed';
import { ConfirmDialog } from './ConfirmDialog';

type SectionTab =
  | 'qr'
  | 'support'
  | 'about'
  | 'terms'
  | 'privacy'
  | 'bugs';

interface UserPanelManagementProps {
  settings: UserPanelSettings;
  bugReports: BugReportRecord[];
  accentColor: string;
  accentSoft: string;
  accentBorder: string;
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
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] ${
        checked
          ? 'bg-[#A855F7] border-[#C084FC]'
          : 'bg-[#12101B] border-[#2F2449]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

const BUG_STATUS_OPTIONS: BugReportStatus[] = [
  'Open',
  'In Review',
  'Resolved',
  'Dismissed',
];

function getBugStatusStyle(status: BugReportStatus): string {
  switch (status) {
    case 'Open':
      return 'bg-[#FB7185]/15 text-[#FDA4AF] border-[#FB7185]/40';
    case 'In Review':
      return 'bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/40';
    case 'Resolved':
      return 'bg-[#10B981]/15 text-[#6EE7B7] border-[#10B981]/40';
    case 'Dismissed':
      return 'bg-[#9C94B8]/15 text-[#9C94B8] border-[#9C94B8]/30';
  }
}

export function UserPanelManagement({
  settings,
  bugReports,
  accentColor,
  accentSoft,
  accentBorder,
  onSaveQrPayment,
  onSaveCustomerSupport,
  onSaveAboutPage,
  onSaveTermsPage,
  onSavePrivacyPage,
  onSaveBugConfig,
  onUpdateBugReport,
  onDeleteBugReport,
}: UserPanelManagementProps) {
  const [activeSection, setActiveSection] = useState<SectionTab>('qr');
  const [showEndpoints, setShowEndpoints] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savingSection, setSavingSection] = useState<SectionTab | null>(null);

  // 1. QR Payment state
  const [qrEnabled, setQrEnabled] = useState(settings.qrPayment.enabled);
  const [upiId, setUpiId] = useState(settings.qrPayment.upiId);
  const [payeeName, setPayeeName] = useState(settings.qrPayment.payeeName);
  const [paymentNote, setPaymentNote] = useState(settings.qrPayment.paymentNote);
  const [liveQrDataUrl, setLiveQrDataUrl] = useState(settings.qrPayment.qrCodeDataUrl);
  const [qrError, setQrError] = useState('');

  // 2 & 7. Customer Support state
  const [supportViewMode, setSupportViewMode] = useState<'edit' | 'preview'>('edit');
  const [csTitle, setCsTitle] = useState(settings.customerSupport.title);
  const [csDesc, setCsDesc] = useState(settings.customerSupport.description);
  const [csWelcome, setCsWelcome] = useState(settings.customerSupport.welcomeMessage);
  const [csHours, setCsHours] = useState(settings.customerSupport.workingHours);
  const [csContactInfo, setCsContactInfo] = useState(settings.customerSupport.contactInfo);

  const [tgEnabled, setTgEnabled] = useState(settings.customerSupport.channels.telegram.enabled);
  const [tgInput, setTgInput] = useState(settings.customerSupport.channels.telegram.usernameOrLink);
  const [tgButton, setTgButton] = useState(settings.customerSupport.channels.telegram.buttonName);
  const [tgMessage, setTgMessage] = useState(settings.customerSupport.channels.telegram.message);

  const [gmEnabled, setGmEnabled] = useState(settings.customerSupport.channels.gmail.enabled);
  const [gmEmail, setGmEmail] = useState(settings.customerSupport.channels.gmail.email);
  const [gmButton, setGmButton] = useState(settings.customerSupport.channels.gmail.buttonName);
  const [gmSubject, setGmSubject] = useState(settings.customerSupport.channels.gmail.subject);
  const [gmMessage, setGmMessage] = useState(settings.customerSupport.channels.gmail.message);

  const [waEnabled, setWaEnabled] = useState(settings.customerSupport.channels.whatsapp.enabled);
  const [waInput, setWaInput] = useState(settings.customerSupport.channels.whatsapp.numberOrLink);
  const [waButton, setWaButton] = useState(settings.customerSupport.channels.whatsapp.buttonName);
  const [waMessage, setWaMessage] = useState(settings.customerSupport.channels.whatsapp.message);
  const [csError, setCsError] = useState('');

  // 3. About Gamer Adda state
  const [aboutMode, setAboutMode] = useState<'edit' | 'preview'>('edit');
  const [aboutTitle, setAboutTitle] = useState(settings.aboutPage.title);
  const [aboutSubtitle, setAboutSubtitle] = useState(settings.aboutPage.subtitle);
  const [aboutContent, setAboutContent] = useState(settings.aboutPage.content);

  // 4. Terms & Conditions state
  const [termsMode, setTermsMode] = useState<'edit' | 'preview'>('edit');
  const [termsTitle, setTermsTitle] = useState(settings.termsPage.title);
  const [termsDate, setTermsDate] = useState(settings.termsPage.effectiveDate);
  const [termsContent, setTermsContent] = useState(settings.termsPage.content);

  // 5. Privacy Policy state
  const [privacyMode, setPrivacyMode] = useState<'edit' | 'preview'>('edit');
  const [privacyTitle, setPrivacyTitle] = useState(settings.privacyPage.title);
  const [privacyDate, setPrivacyDate] = useState(settings.privacyPage.effectiveDate);
  const [privacyContent, setPrivacyContent] = useState(settings.privacyPage.content);

  // 6. Report Bugs state
  const [bugsSubTab, setBugsSubTab] = useState<'reports' | 'config'>('reports');
  const [bugEnabled, setBugEnabled] = useState(settings.bugReportConfig.enabled);
  const [bugTitle, setBugTitle] = useState(settings.bugReportConfig.title);
  const [bugInstructions, setBugInstructions] = useState(settings.bugReportConfig.instructions);
  const [bugCategories, setBugCategories] = useState<string[]>(settings.bugReportConfig.categories);
  const [newCategory, setNewCategory] = useState('');
  const [bugRequireScreenshot, setBugRequireScreenshot] = useState(
    settings.bugReportConfig.requireScreenshotUrl
  );
  const [bugRequireMatchCode, setBugRequireMatchCode] = useState(
    settings.bugReportConfig.requireMatchCode
  );
  const [bugAllowAnonymous, setBugAllowAnonymous] = useState(
    settings.bugReportConfig.allowAnonymous
  );
  const [bugSubmitLabel, setBugSubmitLabel] = useState(settings.bugReportConfig.submitButtonLabel);
  const [bugSuccessMessage, setBugSuccessMessage] = useState(
    settings.bugReportConfig.successMessage
  );

  // Bug reports inbox state
  const [bugStatusFilter, setBugStatusFilter] = useState<'All' | BugReportStatus>('All');
  const [bugSearch, setBugSearch] = useState('');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [draftStatuses, setDraftStatuses] = useState<Record<string, BugReportStatus>>({});
  const [savingReportId, setSavingReportId] = useState<string | null>(null);
  const [deleteReportTarget, setDeleteReportTarget] = useState<BugReportRecord | null>(null);

  // Keep form fields hydrated when server pushes updated settings
  useEffect(() => {
    setQrEnabled(settings.qrPayment.enabled);
    setUpiId(settings.qrPayment.upiId);
    setPayeeName(settings.qrPayment.payeeName);
    setPaymentNote(settings.qrPayment.paymentNote);
    if (settings.qrPayment.qrCodeDataUrl) {
      setLiveQrDataUrl(settings.qrPayment.qrCodeDataUrl);
    }

    setCsTitle(settings.customerSupport.title);
    setCsDesc(settings.customerSupport.description);
    setCsWelcome(settings.customerSupport.welcomeMessage);
    setCsHours(settings.customerSupport.workingHours);
    setCsContactInfo(settings.customerSupport.contactInfo);

    setTgEnabled(settings.customerSupport.channels.telegram.enabled);
    setTgInput(settings.customerSupport.channels.telegram.usernameOrLink);
    setTgButton(settings.customerSupport.channels.telegram.buttonName);
    setTgMessage(settings.customerSupport.channels.telegram.message);

    setGmEnabled(settings.customerSupport.channels.gmail.enabled);
    setGmEmail(settings.customerSupport.channels.gmail.email);
    setGmButton(settings.customerSupport.channels.gmail.buttonName);
    setGmSubject(settings.customerSupport.channels.gmail.subject);
    setGmMessage(settings.customerSupport.channels.gmail.message);

    setWaEnabled(settings.customerSupport.channels.whatsapp.enabled);
    setWaInput(settings.customerSupport.channels.whatsapp.numberOrLink);
    setWaButton(settings.customerSupport.channels.whatsapp.buttonName);
    setWaMessage(settings.customerSupport.channels.whatsapp.message);

    setAboutTitle(settings.aboutPage.title);
    setAboutSubtitle(settings.aboutPage.subtitle);
    setAboutContent(settings.aboutPage.content);

    setTermsTitle(settings.termsPage.title);
    setTermsDate(settings.termsPage.effectiveDate);
    setTermsContent(settings.termsPage.content);

    setPrivacyTitle(settings.privacyPage.title);
    setPrivacyDate(settings.privacyPage.effectiveDate);
    setPrivacyContent(settings.privacyPage.content);

    setBugEnabled(settings.bugReportConfig.enabled);
    setBugTitle(settings.bugReportConfig.title);
    setBugInstructions(settings.bugReportConfig.instructions);
    setBugCategories(settings.bugReportConfig.categories);
    setBugRequireScreenshot(settings.bugReportConfig.requireScreenshotUrl);
    setBugRequireMatchCode(settings.bugReportConfig.requireMatchCode);
    setBugAllowAnonymous(settings.bugReportConfig.allowAnonymous);
    setBugSubmitLabel(settings.bugReportConfig.submitButtonLabel);
    setBugSuccessMessage(settings.bugReportConfig.successMessage);
  }, [settings]);

  // Automatically regenerate live scannable UPI QR preview whenever UPI ID or Payee Name changes
  useEffect(() => {
    let active = true;
    const trimmedUpi = upiId.trim();
    const trimmedName = payeeName.trim();
    if (!isValidUpiId(trimmedUpi) || trimmedName.length < 2) {
      setLiveQrDataUrl('');
      return;
    }

    const uri = buildUpiPaymentUri(trimmedUpi, trimmedName);
    QRCode.toDataURL(uri, {
      type: 'image/png',
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 320,
      color: {
        dark: '#09090F',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setLiveQrDataUrl(url);
      })
      .catch(() => {
        if (active) setLiveQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [upiId, payeeName]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore restricted clipboard environments
    }
  };

  const handleDownloadQr = () => {
    if (!liveQrDataUrl) return;
    const link = document.createElement('a');
    link.href = liveQrDataUrl;
    const safeName = (payeeName.trim() || 'battlezone-upi')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeName}-qr.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrError('');
    if (!isValidUpiId(upiId)) {
      setQrError('Enter a valid UPI ID (e.g. gameradda@okaxis or battlezone@upi).');
      return;
    }
    if (payeeName.trim().length < 2) {
      setQrError('Enter a valid Payee Name (at least 2 characters).');
      return;
    }
    setSavingSection('qr');
    await onSaveQrPayment({
      enabled: qrEnabled,
      upiId: upiId.trim(),
      payeeName: payeeName.trim(),
      paymentNote: paymentNote.trim(),
      publish: true,
    });
    setSavingSection(null);
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCsError('');
    if (!csTitle.trim()) {
      setCsError('Customer Support title is required.');
      return;
    }
    if (tgEnabled && !resolveTelegramUrl(tgInput)) {
      setCsError('Enter a valid Telegram @username or https://t.me/... link.');
      return;
    }
    if (gmEnabled && !isValidEmailAddress(gmEmail)) {
      setCsError('Enter a valid Gmail / Email address.');
      return;
    }
    if (waEnabled && !resolveWhatsAppUrl(waInput, waMessage)) {
      setCsError('Enter a valid WhatsApp number or https://wa.me/... link.');
      return;
    }

    setSavingSection('support');
    await onSaveCustomerSupport({
      title: csTitle.trim(),
      description: csDesc.trim(),
      welcomeMessage: csWelcome.trim(),
      workingHours: csHours.trim(),
      contactInfo: csContactInfo.trim(),
      channels: {
        telegram: {
          enabled: tgEnabled,
          usernameOrLink: tgInput.trim(),
          resolvedUrl: resolveTelegramUrl(tgInput),
          buttonName: tgButton.trim() || 'Join Telegram Support',
          message: tgMessage.trim(),
        },
        gmail: {
          enabled: gmEnabled,
          email: gmEmail.trim(),
          buttonName: gmButton.trim() || 'Email Support Desk',
          subject: gmSubject.trim() || 'Gamer Adda Support Request',
          message: gmMessage.trim(),
        },
        whatsapp: {
          enabled: waEnabled,
          numberOrLink: waInput.trim(),
          resolvedUrl: resolveWhatsAppUrl(waInput, waMessage),
          buttonName: waButton.trim() || 'Chat on WhatsApp',
          message: waMessage.trim(),
        },
      },
      publish: true,
    });
    setSavingSection(null);
  };

  const handleAboutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('about');
    await onSaveAboutPage({
      title: aboutTitle.trim(),
      subtitle: aboutSubtitle.trim(),
      content: aboutContent.trim(),
      publish: true,
    });
    setSavingSection(null);
  };

  const handleTermsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('terms');
    await onSaveTermsPage({
      title: termsTitle.trim(),
      effectiveDate: termsDate.trim(),
      content: termsContent.trim(),
      publish: true,
    });
    setSavingSection(null);
  };

  const handlePrivacySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('privacy');
    await onSavePrivacyPage({
      title: privacyTitle.trim(),
      effectiveDate: privacyDate.trim(),
      content: privacyContent.trim(),
      publish: true,
    });
    setSavingSection(null);
  };

  const handleBugConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection('bugs');
    await onSaveBugConfig({
      enabled: bugEnabled,
      title: bugTitle.trim(),
      instructions: bugInstructions.trim(),
      categories: bugCategories,
      requireScreenshotUrl: bugRequireScreenshot,
      requireMatchCode: bugRequireMatchCode,
      allowAnonymous: bugAllowAnonymous,
      submitButtonLabel: bugSubmitLabel.trim() || 'Submit Bug Report',
      successMessage: bugSuccessMessage.trim(),
      publish: true,
    });
    setSavingSection(null);
  };

  const handleAddCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (bugCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setNewCategory('');
      return;
    }
    setBugCategories((prev) => [...prev, trimmed]);
    setNewCategory('');
  };

  const openBugCount = useMemo(
    () => bugReports.filter((r) => r.status === 'Open' || r.status === 'In Review').length,
    [bugReports]
  );

  const filteredBugReports = useMemo(() => {
    const q = bugSearch.trim().toLowerCase();
    return bugReports.filter((r) => {
      if (bugStatusFilter !== 'All' && r.status !== bugStatusFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.playerIgn.toLowerCase().includes(q) ||
        r.playerUid.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [bugReports, bugSearch, bugStatusFilter]);

  const qrHasUnsaved =
    qrEnabled !== settings.qrPayment.enabled ||
    upiId.trim() !== settings.qrPayment.upiId ||
    payeeName.trim() !== settings.qrPayment.payeeName ||
    paymentNote.trim() !== settings.qrPayment.paymentNote;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const wsUrl =
    typeof window !== 'undefined'
      ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`
      : '/ws';

  const TABS: {
    id: SectionTab;
    label: string;
    icon: typeof QrCode;
    badge?: number;
  }[] = [
    { id: 'qr', label: 'QR Payment', icon: QrCode },
    { id: 'support', label: 'Customer Support', icon: Headphones },
    { id: 'about', label: 'About Gamer Adda', icon: Info },
    { id: 'terms', label: 'Terms & Conditions', icon: ScrollText },
    { id: 'privacy', label: 'Privacy Policy', icon: Shield },
    { id: 'bugs', label: 'Report Bugs', icon: Bug, badge: openBugCount },
  ];

  return (
    <section className="lg:col-span-12 bg-[#0B0B10] border border-[#241D35] rounded-2xl overflow-hidden">
      {/* Header Banner */}
      <div
        className="relative p-5 sm:p-6 border-b border-[#241D35]"
        style={{
          background: `radial-gradient(120% 90% at 100% 0%, ${accentSoft} 0%, rgba(11, 11, 16, 0) 68%)`,
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 w-3 h-3 border-t border-l"
          style={{ borderColor: accentBorder }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 w-3 h-3 border-t border-r"
          style={{ borderColor: accentBorder }}
        />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#9C94B8]">
              Real-Time Express &amp; WebSocket Sync · Persistent JSON DB
            </p>
            <h2 className="font-display italic font-bold text-2xl sm:text-3xl tracking-wide text-white mt-0.5">
              User Panel Management
            </h2>
            <p className="text-xs text-[#9C94B8] mt-1">
              Publish live QR codes, Customer Support channels, legal pages, and Bug Report controls directly to your existing User Panel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-lg bg-[#050507] border border-[#241D35] text-xs font-mono tabular-nums text-[#D8B4FE]">
              v{settings.version} · Published {formatDateTimeShort(settings.updatedAt)}
            </div>
            <button
              type="button"
              onClick={() => setShowEndpoints((v) => !v)}
              aria-expanded={showEndpoints}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                showEndpoints
                  ? 'bg-[#171225] text-white border-[#A855F7]/70'
                  : 'bg-[#050507] text-[#9C94B8] hover:text-white border-[#241D35]'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-[#C084FC]" aria-hidden="true" />
              <span>User Panel Endpoints</span>
            </button>
          </div>
        </div>

        {/* Collapsible Integration Endpoints Panel for Existing User Panel */}
        {showEndpoints ? (
          <div className="mt-4 pt-4 border-t border-[#241D35] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {[
              {
                key: 'config',
                label: 'GET Live User Panel Config (JSON)',
                value: `${origin}/api/public/user-panel-config`,
              },
              {
                key: 'qrimg',
                label: 'GET Live QR Code Image (PNG)',
                value: `${origin}/api/public/qr-payment/image`,
              },
              {
                key: 'bugs',
                label: 'POST Submit Bug Report (JSON)',
                value: `${origin}/api/public/bug-reports`,
              },
              {
                key: 'ws',
                label: 'WebSocket Real-Time Updates (user_panel_config:updated)',
                value: wsUrl,
              },
            ].map((ep) => (
              <div
                key={ep.key}
                className="flex items-center justify-between gap-2 bg-[#050507] border border-[#241D35] rounded-xl px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#9C94B8]">{ep.label}</p>
                  <p className="font-mono text-white truncate mt-0.5">{ep.value}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(ep.key, ep.value)}
                  className="p-1.5 rounded-lg bg-[#141022] border border-[#241D35] text-[#D8B4FE] hover:text-white cursor-pointer shrink-0"
                  aria-label={`Copy ${ep.label}`}
                >
                  {copiedKey === ep.key ? (
                    <Check className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="User Panel Management sections"
          className="mt-5 flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {TABS.map(({ id, label, icon: Icon, badge }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSection(id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#171225] text-white border-[#A855F7]/70 shadow-[0_0_18px_-8px_rgba(168,85,247,0.85)]'
                    : 'bg-[#050507] text-[#9C94B8] border-[#241D35] hover:text-white'
                }`}
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: active ? accentColor : 'currentColor' }}
                  aria-hidden="true"
                />
                <span>{label}</span>
                {typeof badge === 'number' && badge > 0 ? (
                  <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-md bg-[#FB7185]/20 text-[#FDA4AF] border border-[#FB7185]/35">
                    {badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section Content Body */}
      <div className="p-5 sm:p-6">
        {/* ================================================================ */}
        {/* 1. QR PAYMENT SETTINGS                                           */}
        {/* ================================================================ */}
        {activeSection === 'qr' ? (
          <form onSubmit={handleQrSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#241D35]">
                <div>
                  <h3 className="text-base font-bold text-white">QR Payment Settings</h3>
                  <p className="text-xs text-[#9C94B8] mt-0.5">
                    Enter UPI ID and Payee Name to auto-generate and publish a scannable QR code to the User Panel.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-xs font-medium text-[#9C94B8]">
                    {qrEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                  <ToggleSwitch
                    checked={qrEnabled}
                    onChange={setQrEnabled}
                    label="Enable QR Payment in User Panel"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    UPI ID
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={upiId}
                    onChange={(e) => {
                      setUpiId(e.target.value);
                      if (qrError) setQrError('');
                    }}
                    placeholder="gameradda@okaxis"
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    Payee Name
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    value={payeeName}
                    onChange={(e) => {
                      setPayeeName(e.target.value);
                      if (qrError) setQrError('');
                    }}
                    placeholder="Gamer Adda Official"
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                  Payment Instructions for Players
                </span>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="Scan with any UPI app and submit your 12-digit UTR for instant wallet top-up."
                  className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#5A5273] leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                />
              </label>

              {qrError ? (
                <p role="alert" className="text-xs text-[#FB7185]">
                  {qrError}
                </p>
              ) : null}

              <div className="pt-3 border-t border-[#241D35] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#9C94B8]">
                  {qrHasUnsaved ? (
                    <span className="text-[#F59E0B] font-semibold">
                      Unsaved QR changes — publish to sync User Panel
                    </span>
                  ) : (
                    <span>
                      Last published {formatDateTimeShort(settings.qrPayment.publishedAt)}
                    </span>
                  )}
                </span>

                <button
                  type="submit"
                  disabled={savingSection === 'qr'}
                  className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>{savingSection === 'qr' ? 'Publishing...' : 'Save & Publish QR'}</span>
                </button>
              </div>
            </div>

            {/* Live Auto-Generated QR Preview */}
            <div className="lg:col-span-5 bg-[#050507] border border-[#241D35] rounded-2xl p-5 flex flex-col items-center text-center">
              <div className="w-full flex items-center justify-between gap-2 mb-4">
                <span className="text-xs font-semibold text-white">
                  Auto-Generated UPI QR
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    qrEnabled ? 'text-[#34D399]' : 'text-[#FB7185]'
                  }`}
                >
                  {qrEnabled ? 'Visible in User Panel' : 'Hidden in User Panel'}
                </span>
              </div>

              {liveQrDataUrl ? (
                <div className="bg-white p-3.5 rounded-2xl shadow-[0_12px_36px_-12px_rgba(168,85,247,0.5)]">
                  <img
                    src={liveQrDataUrl}
                    alt={`UPI QR code for ${payeeName || upiId}`}
                    className="w-52 h-52 object-contain block"
                  />
                </div>
              ) : (
                <div className="w-56 h-56 rounded-2xl border border-dashed border-[#2F2449] bg-[#0B0B10] flex flex-col items-center justify-center p-4 text-center">
                  <QrCode className="w-10 h-10 text-[#5A5273] mb-2" aria-hidden="true" />
                  <p className="text-xs text-[#9C94B8]">
                    Enter a valid UPI ID and Payee Name to generate QR automatically.
                  </p>
                </div>
              )}

              <div className="mt-4 w-full space-y-1">
                <p className="text-sm font-bold text-white truncate">
                  {payeeName.trim() || 'Payee Name'}
                </p>
                <p className="text-xs font-mono text-[#D8B4FE] break-all">
                  {upiId.trim() || 'upi@bank'}
                </p>
              </div>

              <div className="mt-4 w-full grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!upiId.trim()}
                  onClick={() => copyText('upi', upiId.trim())}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B0B10] border border-[#241D35] hover:border-[#A855F7]/70 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  {copiedKey === 'upi' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#C084FC]" aria-hidden="true" />
                      <span>Copy UPI ID</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!liveQrDataUrl}
                  onClick={handleDownloadQr}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B0B10] border border-[#241D35] hover:border-[#A855F7]/70 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#C084FC]" aria-hidden="true" />
                  <span>Download PNG</span>
                </button>
              </div>
            </div>
          </form>
        ) : null}

        {/* ================================================================ */}
        {/* 2 & 7. CUSTOMER SUPPORT (PAGE INFO + TELEGRAM/GMAIL/WHATSAPP)    */}
        {/* ================================================================ */}
        {activeSection === 'support' ? (
          <form onSubmit={handleSupportSubmit} className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#241D35]">
              <div>
                <h3 className="text-base font-bold text-white">
                  Customer Support &amp; Contact Channels
                </h3>
                <p className="text-xs text-[#9C94B8] mt-0.5">
                  Customize page details, welcome message, working hours, and enable/disable Telegram, Gmail, and WhatsApp support buttons.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-lg">
                <button
                  type="button"
                  onClick={() => setSupportViewMode('edit')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    supportViewMode === 'edit'
                      ? 'bg-[#171225] text-white'
                      : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSupportViewMode('preview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    supportViewMode === 'preview'
                      ? 'bg-[#171225] text-white'
                      : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>User Panel Preview</span>
                </button>
              </div>
            </div>

            {supportViewMode === 'edit' ? (
              <div className="space-y-6">
                {/* Page Details (#7) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Support Page Title
                    </span>
                    <input
                      type="text"
                      maxLength={80}
                      value={csTitle}
                      onChange={(e) => setCsTitle(e.target.value)}
                      placeholder="Customer Support"
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Working Hours
                    </span>
                    <input
                      type="text"
                      maxLength={120}
                      value={csHours}
                      onChange={(e) => setCsHours(e.target.value)}
                      placeholder="Daily · 9:00 AM – 11:00 PM IST"
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Description
                    </span>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={csDesc}
                      onChange={(e) => setCsDesc(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Welcome Message
                    </span>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={csWelcome}
                      onChange={(e) => setCsWelcome(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                    />
                  </label>

                  <label className="block md:col-span-2">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Additional Contact Information / Helpdesk Notice
                    </span>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={csContactInfo}
                      onChange={(e) => setCsContactInfo(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                    />
                  </label>
                </div>

                {/* Channels (#2) */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2 border-t border-[#241D35]">
                  {/* Telegram Card */}
                  <div className="bg-[#050507] border border-[#241D35] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Send className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
                        <span className="text-sm font-bold text-white">Telegram</span>
                      </div>
                      <ToggleSwitch
                        checked={tgEnabled}
                        onChange={setTgEnabled}
                        label="Enable Telegram Support"
                      />
                    </div>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Username or Link
                      </span>
                      <input
                        type="text"
                        value={tgInput}
                        onChange={(e) => setTgInput(e.target.value)}
                        placeholder="@GamerAddaSupport or https://t.me/..."
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Button Name
                      </span>
                      <input
                        type="text"
                        maxLength={48}
                        value={tgButton}
                        onChange={(e) => setTgButton(e.target.value)}
                        placeholder="Join Telegram Support"
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Message / Subtitle
                      </span>
                      <textarea
                        rows={2}
                        maxLength={300}
                        value={tgMessage}
                        onChange={(e) => setTgMessage(e.target.value)}
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-none"
                      />
                    </label>
                  </div>

                  {/* Gmail Card */}
                  <div className="bg-[#050507] border border-[#241D35] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Mail className="w-4 h-4 text-[#FB7185]" aria-hidden="true" />
                        <span className="text-sm font-bold text-white">Gmail / Email</span>
                      </div>
                      <ToggleSwitch
                        checked={gmEnabled}
                        onChange={setGmEnabled}
                        label="Enable Gmail Support"
                      />
                    </div>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Gmail Address
                      </span>
                      <input
                        type="email"
                        value={gmEmail}
                        onChange={(e) => setGmEmail(e.target.value)}
                        placeholder="support@gameradda.gg"
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Button Name
                      </span>
                      <input
                        type="text"
                        maxLength={48}
                        value={gmButton}
                        onChange={(e) => setGmButton(e.target.value)}
                        placeholder="Email Support Desk"
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Default Subject
                      </span>
                      <input
                        type="text"
                        maxLength={120}
                        value={gmSubject}
                        onChange={(e) => setGmSubject(e.target.value)}
                        placeholder="Gamer Adda Support Request"
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Message / Description
                      </span>
                      <textarea
                        rows={2}
                        maxLength={300}
                        value={gmMessage}
                        onChange={(e) => setGmMessage(e.target.value)}
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-none"
                      />
                    </label>
                  </div>

                  {/* WhatsApp Card */}
                  <div className="bg-[#050507] border border-[#241D35] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MessageCircle className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
                        <span className="text-sm font-bold text-white">WhatsApp</span>
                      </div>
                      <ToggleSwitch
                        checked={waEnabled}
                        onChange={setWaEnabled}
                        label="Enable WhatsApp Support"
                      />
                    </div>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Number or wa.me Link
                      </span>
                      <input
                        type="text"
                        value={waInput}
                        onChange={(e) => setWaInput(e.target.value)}
                        placeholder="919876543210 or https://wa.me/..."
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Button Name
                      </span>
                      <input
                        type="text"
                        maxLength={48}
                        value={waButton}
                        onChange={(e) => setWaButton(e.target.value)}
                        placeholder="Chat on WhatsApp"
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-[11px] font-medium text-[#9C94B8] mb-1">
                        Prefilled Chat Message
                      </span>
                      <textarea
                        rows={2}
                        maxLength={300}
                        value={waMessage}
                        onChange={(e) => setWaMessage(e.target.value)}
                        className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-none"
                      />
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              /* Preview of how players see Customer Support in User Panel */
              <div className="bg-[#050507] border border-[#241D35] rounded-2xl p-5 space-y-4">
                <div className="space-y-1.5">
                  <h4 className="font-display italic font-bold text-2xl text-white">
                    {csTitle || 'Customer Support'}
                  </h4>
                  <p className="text-sm text-[#9C94B8]">{csDesc}</p>
                </div>

                {csWelcome ? (
                  <div className="p-3.5 rounded-xl bg-[#141022] border border-[#2F2449] text-xs text-[#E9D5FF] leading-relaxed">
                    {csWelcome}
                  </div>
                ) : null}

                {csHours ? (
                  <div className="inline-flex items-center gap-2 text-xs text-[#D8B4FE]">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{csHours}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                  {tgEnabled ? (
                    <div className="p-4 rounded-xl bg-[#0B0B10] border border-[#241D35] flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">{tgButton}</p>
                        <p className="text-xs text-[#9C94B8] mt-1">{tgMessage}</p>
                      </div>
                      <span className="text-[11px] font-mono text-[#38BDF8] truncate">
                        {resolveTelegramUrl(tgInput) || 'Invalid Telegram link'}
                      </span>
                    </div>
                  ) : null}

                  {gmEnabled ? (
                    <div className="p-4 rounded-xl bg-[#0B0B10] border border-[#241D35] flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">{gmButton}</p>
                        <p className="text-xs text-[#9C94B8] mt-1">{gmMessage}</p>
                      </div>
                      <span className="text-[11px] font-mono text-[#FDA4AF] truncate">
                        {gmEmail}
                      </span>
                    </div>
                  ) : null}

                  {waEnabled ? (
                    <div className="p-4 rounded-xl bg-[#0B0B10] border border-[#241D35] flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">{waButton}</p>
                        <p className="text-xs text-[#9C94B8] mt-1">{waMessage}</p>
                      </div>
                      <span className="text-[11px] font-mono text-[#34D399] truncate">
                        {resolveWhatsAppUrl(waInput, waMessage) || 'Invalid WhatsApp link'}
                      </span>
                    </div>
                  ) : null}
                </div>

                {!tgEnabled && !gmEnabled && !waEnabled ? (
                  <p className="text-xs text-[#F59E0B]">
                    All contact channels are currently disabled. Enable at least one channel so players can reach you.
                  </p>
                ) : null}

                {csContactInfo ? (
                  <p className="text-xs text-[#9C94B8] pt-2 border-t border-[#241D35]">
                    {csContactInfo}
                  </p>
                ) : null}
              </div>
            )}

            {csError ? (
              <p role="alert" className="text-xs text-[#FB7185]">
                {csError}
              </p>
            ) : null}

            <div className="pt-3 border-t border-[#241D35] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#9C94B8]">
                Last published {formatDateTimeShort(settings.customerSupport.publishedAt)}
              </span>
              <button
                type="submit"
                disabled={savingSection === 'support'}
                className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>
                  {savingSection === 'support' ? 'Publishing...' : 'Save & Publish Support'}
                </span>
              </button>
            </div>
          </form>
        ) : null}

        {/* ================================================================ */}
        {/* 3. ABOUT GAMER ADDA                                              */}
        {/* ================================================================ */}
        {activeSection === 'about' ? (
          <form onSubmit={handleAboutSubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#241D35]">
              <div>
                <h3 className="text-base font-bold text-white">About Gamer Adda</h3>
                <p className="text-xs text-[#9C94B8] mt-0.5">
                  Edit the complete About page shown to players in your existing User Panel.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-lg">
                <button
                  type="button"
                  onClick={() => setAboutMode('edit')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    aboutMode === 'edit' ? 'bg-[#171225] text-white' : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setAboutMode('preview')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    aboutMode === 'preview' ? 'bg-[#171225] text-white' : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  Preview
                </button>
              </div>
            </div>

            {aboutMode === 'edit' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Page Title
                    </span>
                    <input
                      type="text"
                      maxLength={100}
                      value={aboutTitle}
                      onChange={(e) => setAboutTitle(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Subtitle / Tagline
                    </span>
                    <input
                      type="text"
                      maxLength={160}
                      value={aboutSubtitle}
                      onChange={(e) => setAboutSubtitle(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>
                </div>

                <label className="block">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[#9C94B8]">Complete Page Content</span>
                    <span className="text-[11px] font-mono tabular-nums text-[#5A5273]">
                      {aboutContent.length} chars
                    </span>
                  </div>
                  <textarea
                    rows={10}
                    maxLength={15000}
                    value={aboutContent}
                    onChange={(e) => setAboutContent(e.target.value)}
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-3 text-sm text-white leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                  />
                </label>
              </div>
            ) : (
              <div className="bg-[#050507] border border-[#241D35] rounded-2xl p-5 space-y-3">
                <h4 className="font-display italic font-bold text-2xl text-white">
                  {aboutTitle || 'About Gamer Adda'}
                </h4>
                {aboutSubtitle ? <p className="text-xs font-semibold text-[#C084FC]">{aboutSubtitle}</p> : null}
                <div className="text-sm text-[#D1CCE3] whitespace-pre-wrap leading-relaxed pt-2 border-t border-[#241D35]">
                  {aboutContent}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#241D35] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#9C94B8]">
                Last published {formatDateTimeShort(settings.aboutPage.publishedAt)}
              </span>
              <button
                type="submit"
                disabled={savingSection === 'about'}
                className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{savingSection === 'about' ? 'Publishing...' : 'Save & Publish About'}</span>
              </button>
            </div>
          </form>
        ) : null}

        {/* ================================================================ */}
        {/* 4. TERMS & CONDITIONS                                            */}
        {/* ================================================================ */}
        {activeSection === 'terms' ? (
          <form onSubmit={handleTermsSubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#241D35]">
              <div>
                <h3 className="text-base font-bold text-white">Terms &amp; Conditions</h3>
                <p className="text-xs text-[#9C94B8] mt-0.5">
                  Edit and publish the complete Terms &amp; Conditions synced to your User Panel.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-lg">
                <button
                  type="button"
                  onClick={() => setTermsMode('edit')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    termsMode === 'edit' ? 'bg-[#171225] text-white' : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setTermsMode('preview')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    termsMode === 'preview' ? 'bg-[#171225] text-white' : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  Preview
                </button>
              </div>
            </div>

            {termsMode === 'edit' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Document Title
                    </span>
                    <input
                      type="text"
                      maxLength={100}
                      value={termsTitle}
                      onChange={(e) => setTermsTitle(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Effective Date
                    </span>
                    <input
                      type="date"
                      value={termsDate}
                      onChange={(e) => setTermsDate(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>
                </div>

                <label className="block">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[#9C94B8]">Complete Terms Content</span>
                    <span className="text-[11px] font-mono tabular-nums text-[#5A5273]">
                      {termsContent.length} chars
                    </span>
                  </div>
                  <textarea
                    rows={11}
                    maxLength={20000}
                    value={termsContent}
                    onChange={(e) => setTermsContent(e.target.value)}
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-3 text-sm text-white leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                  />
                </label>
              </div>
            ) : (
              <div className="bg-[#050507] border border-[#241D35] rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display italic font-bold text-2xl text-white">
                    {termsTitle || 'Terms & Conditions'}
                  </h4>
                  {termsDate ? (
                    <span className="text-xs font-mono text-[#9C94B8]">
                      Effective: {termsDate}
                    </span>
                  ) : null}
                </div>
                <div className="text-sm text-[#D1CCE3] whitespace-pre-wrap leading-relaxed pt-2 border-t border-[#241D35]">
                  {termsContent}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#241D35] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#9C94B8]">
                Last published {formatDateTimeShort(settings.termsPage.publishedAt)}
              </span>
              <button
                type="submit"
                disabled={savingSection === 'terms'}
                className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{savingSection === 'terms' ? 'Publishing...' : 'Save & Publish Terms'}</span>
              </button>
            </div>
          </form>
        ) : null}

        {/* ================================================================ */}
        {/* 5. PRIVACY POLICY                                                */}
        {/* ================================================================ */}
        {activeSection === 'privacy' ? (
          <form onSubmit={handlePrivacySubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#241D35]">
              <div>
                <h3 className="text-base font-bold text-white">Privacy Policy</h3>
                <p className="text-xs text-[#9C94B8] mt-0.5">
                  Edit and publish the complete Privacy Policy synced to your User Panel.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-lg">
                <button
                  type="button"
                  onClick={() => setPrivacyMode('edit')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    privacyMode === 'edit' ? 'bg-[#171225] text-white' : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setPrivacyMode('preview')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    privacyMode === 'preview' ? 'bg-[#171225] text-white' : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  Preview
                </button>
              </div>
            </div>

            {privacyMode === 'edit' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Document Title
                    </span>
                    <input
                      type="text"
                      maxLength={100}
                      value={privacyTitle}
                      onChange={(e) => setPrivacyTitle(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Effective Date
                    </span>
                    <input
                      type="date"
                      value={privacyDate}
                      onChange={(e) => setPrivacyDate(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>
                </div>

                <label className="block">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[#9C94B8]">
                      Complete Privacy Policy Content
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#5A5273]">
                      {privacyContent.length} chars
                    </span>
                  </div>
                  <textarea
                    rows={11}
                    maxLength={20000}
                    value={privacyContent}
                    onChange={(e) => setPrivacyContent(e.target.value)}
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-3 text-sm text-white leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                  />
                </label>
              </div>
            ) : (
              <div className="bg-[#050507] border border-[#241D35] rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display italic font-bold text-2xl text-white">
                    {privacyTitle || 'Privacy Policy'}
                  </h4>
                  {privacyDate ? (
                    <span className="text-xs font-mono text-[#9C94B8]">
                      Effective: {privacyDate}
                    </span>
                  ) : null}
                </div>
                <div className="text-sm text-[#D1CCE3] whitespace-pre-wrap leading-relaxed pt-2 border-t border-[#241D35]">
                  {privacyContent}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#241D35] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#9C94B8]">
                Last published {formatDateTimeShort(settings.privacyPage.publishedAt)}
              </span>
              <button
                type="submit"
                disabled={savingSection === 'privacy'}
                className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>
                  {savingSection === 'privacy' ? 'Publishing...' : 'Save & Publish Privacy Policy'}
                </span>
              </button>
            </div>
          </form>
        ) : null}

        {/* ================================================================ */}
        {/* 6. REPORT BUGS (SUBMITTED REPORTS INBOX + FORM SETTINGS)         */}
        {/* ================================================================ */}
        {activeSection === 'bugs' ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#241D35]">
              <div>
                <h3 className="text-base font-bold text-white">Report Bugs Management</h3>
                <p className="text-xs text-[#9C94B8] mt-0.5">
                  Review live bug reports submitted from your User Panel and customize form instructions, categories, and requirements.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#050507] border border-[#241D35] rounded-lg">
                <button
                  type="button"
                  onClick={() => setBugsSubTab('reports')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    bugsSubTab === 'reports'
                      ? 'bg-[#171225] text-white'
                      : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  <span>Submitted Reports ({bugReports.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBugsSubTab('config')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    bugsSubTab === 'config'
                      ? 'bg-[#171225] text-white'
                      : 'text-[#9C94B8] hover:text-white'
                  }`}
                >
                  <span>Form Settings</span>
                </button>
              </div>
            </div>

            {bugsSubTab === 'reports' ? (
              <div className="space-y-4">
                {/* Filter & Search Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['All', ...BUG_STATUS_OPTIONS] as const).map((statusOption) => (
                      <button
                        key={statusOption}
                        type="button"
                        onClick={() => setBugStatusFilter(statusOption)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                          bugStatusFilter === statusOption
                            ? 'bg-[#171225] text-white border-[#A855F7]/70'
                            : 'bg-[#050507] text-[#9C94B8] border-[#241D35] hover:text-white'
                        }`}
                      >
                        {statusOption}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search
                      className="w-3.5 h-3.5 text-[#9C94B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={bugSearch}
                      onChange={(e) => setBugSearch(e.target.value)}
                      placeholder="Search reports, IGN, ID..."
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg pl-8.5 pr-3 py-2 text-xs text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </div>
                </div>

                {/* Reports List */}
                {filteredBugReports.length === 0 ? (
                  <div className="bg-[#050507] border border-[#241D35] rounded-xl py-10 text-center">
                    <Bug className="w-7 h-7 text-[#5A5273] mx-auto mb-2" aria-hidden="true" />
                    <p className="text-sm font-semibold text-white">No bug reports match this view</p>
                    <p className="text-xs text-[#9C94B8] mt-1">
                      Player submissions sent to <span className="font-mono text-[#D8B4FE]">POST /api/public/bug-reports</span> appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredBugReports.map((report) => {
                      const statusValue = draftStatuses[report.id] ?? report.status;
                      const noteValue = draftNotes[report.id] ?? report.adminNote;
                      const hasRowChanges =
                        statusValue !== report.status || noteValue !== report.adminNote;

                      return (
                        <article
                          key={report.id}
                          className="bg-[#050507] border border-[#241D35] rounded-xl p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-[#C084FC]">
                                  {report.id}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${getBugStatusStyle(
                                    report.status
                                  )}`}
                                >
                                  {report.status}
                                </span>
                                <span className="text-[11px] text-[#9C94B8] px-2 py-0.5 rounded-md bg-[#0B0B10] border border-[#241D35]">
                                  {report.category}
                                </span>
                                {report.matchCode ? (
                                  <span className="text-[11px] font-mono text-[#D8B4FE]">
                                    Match {report.matchCode}
                                  </span>
                                ) : null}
                              </div>
                              <h4 className="text-sm font-bold text-white">{report.title}</h4>
                              <p className="text-xs text-[#D1CCE3] leading-relaxed whitespace-pre-wrap">
                                {report.description}
                              </p>
                            </div>

                            <div className="text-right text-[11px] text-[#9C94B8] shrink-0 space-y-0.5">
                              <p className="font-mono">{formatDateTimeShort(report.createdAt)}</p>
                              <p className="text-white font-semibold">{report.playerIgn}</p>
                              {report.playerUid ? (
                                <p className="font-mono">UID: {report.playerUid}</p>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#9C94B8] pt-2 border-t border-[#241D35]/70">
                            {report.contact ? <span>Contact: {report.contact}</span> : null}
                            {report.deviceInfo ? <span>Device: {report.deviceInfo}</span> : null}
                            {report.screenshotUrl ? (
                              <a
                                href={report.screenshotUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#C084FC] hover:text-white"
                              >
                                <span>View Screenshot</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            ) : null}
                          </div>

                          {/* Admin Triage Controls */}
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-[#241D35]/70 items-center">
                            <div className="md:col-span-3">
                              <select
                                aria-label={`Status for ${report.id}`}
                                value={statusValue}
                                onChange={(e) =>
                                  setDraftStatuses((prev) => ({
                                    ...prev,
                                    [report.id]: e.target.value as BugReportStatus,
                                  }))
                                }
                                className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                              >
                                {BUG_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="md:col-span-6">
                              <input
                                type="text"
                                value={noteValue}
                                onChange={(e) =>
                                  setDraftNotes((prev) => ({
                                    ...prev,
                                    [report.id]: e.target.value,
                                  }))
                                }
                                placeholder="Add admin resolution note..."
                                className="w-full bg-[#0B0B10] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                              />
                            </div>

                            <div className="md:col-span-3 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={!hasRowChanges || savingReportId === report.id}
                                onClick={async () => {
                                  setSavingReportId(report.id);
                                  const ok = await onUpdateBugReport(report.id, {
                                    status: statusValue,
                                    adminNote: noteValue,
                                  });
                                  setSavingReportId(null);
                                  if (ok) {
                                    setDraftStatuses((prev) => {
                                      const next = { ...prev };
                                      delete next[report.id];
                                      return next;
                                    });
                                    setDraftNotes((prev) => {
                                      const next = { ...prev };
                                      delete next[report.id];
                                      return next;
                                    });
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{savingReportId === report.id ? 'Saving...' : 'Update'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteReportTarget(report)}
                                aria-label={`Delete bug report ${report.id}`}
                                className="p-2 rounded-lg border border-[#241D35] text-[#9C94B8] hover:text-[#FB7185] hover:border-[#FB7185]/50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* Bug Report Form Settings */
              <form onSubmit={handleBugConfigSubmit} className="space-y-5">
                <div className="flex items-center justify-between gap-3 bg-[#050507] border border-[#241D35] rounded-xl p-4">
                  <div>
                    <p className="text-sm font-semibold text-white">Enable Bug Report Form</p>
                    <p className="text-xs text-[#9C94B8] mt-0.5">
                      When disabled, players cannot submit new bug reports in the User Panel.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={bugEnabled}
                    onChange={setBugEnabled}
                    label="Enable Bug Report Form"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Form Title
                    </span>
                    <input
                      type="text"
                      maxLength={100}
                      value={bugTitle}
                      onChange={(e) => setBugTitle(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                      Submit Button Name
                    </span>
                    <input
                      type="text"
                      maxLength={50}
                      value={bugSubmitLabel}
                      onChange={(e) => setBugSubmitLabel(e.target.value)}
                      className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    Instructions for Players
                  </span>
                  <textarea
                    rows={3}
                    maxLength={1200}
                    value={bugInstructions}
                    onChange={(e) => setBugInstructions(e.target.value)}
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] resize-y"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#9C94B8] mb-1.5">
                    Success Acknowledgement Message
                  </span>
                  <input
                    type="text"
                    maxLength={300}
                    value={bugSuccessMessage}
                    onChange={(e) => setBugSuccessMessage(e.target.value)}
                    className="w-full bg-[#050507] border border-[#241D35] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  />
                </label>

                {/* Bug Categories */}
                <div className="space-y-2.5">
                  <span className="block text-xs font-medium text-[#9C94B8]">
                    Bug Categories ({bugCategories.length})
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {bugCategories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050507] border border-[#241D35] text-xs text-white"
                      >
                        <span>{cat}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setBugCategories((prev) =>
                              prev.length > 1 ? prev.filter((c) => c !== cat) : prev
                            )
                          }
                          aria-label={`Remove category ${cat}`}
                          className="text-[#9C94B8] hover:text-[#FB7185] cursor-pointer"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 max-w-md">
                    <input
                      type="text"
                      maxLength={48}
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCategory();
                        }
                      }}
                      placeholder="Add category (e.g. Login Issue)..."
                      className="flex-1 bg-[#050507] border border-[#241D35] rounded-lg px-3 py-2 text-xs text-white placeholder:text-[#5A5273] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                    />
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171225] border border-[#2F2449] text-xs font-semibold text-white hover:bg-[#221A36] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>

                {/* Form Rules Toggles */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#241D35]">
                  <div className="flex items-center justify-between gap-2 bg-[#050507] border border-[#241D35] rounded-xl px-3.5 py-3">
                    <span className="text-xs font-medium text-white">Require Screenshot URL</span>
                    <ToggleSwitch
                      checked={bugRequireScreenshot}
                      onChange={setBugRequireScreenshot}
                      label="Require Screenshot URL"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-[#050507] border border-[#241D35] rounded-xl px-3.5 py-3">
                    <span className="text-xs font-medium text-white">Require Match Code</span>
                    <ToggleSwitch
                      checked={bugRequireMatchCode}
                      onChange={setBugRequireMatchCode}
                      label="Require Match Code"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-[#050507] border border-[#241D35] rounded-xl px-3.5 py-3">
                    <span className="text-xs font-medium text-white">Allow Anonymous</span>
                    <ToggleSwitch
                      checked={bugAllowAnonymous}
                      onChange={setBugAllowAnonymous}
                      label="Allow Anonymous Bug Reports"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-[#241D35] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#9C94B8]">
                    Last published {formatDateTimeShort(settings.bugReportConfig.publishedAt)}
                  </span>
                  <button
                    type="submit"
                    disabled={savingSection === 'bugs'}
                    className="inline-flex items-center gap-2 bg-[#A855F7] hover:bg-[#9333EA] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_20px_-6px_rgba(168,85,247,0.75)]"
                  >
                    <Save className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {savingSection === 'bugs' ? 'Publishing...' : 'Save & Publish Bug Form'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(deleteReportTarget)}
        title="Delete Bug Report?"
        message={
          deleteReportTarget
            ? `Permanently delete bug report ${deleteReportTarget.id} ("${deleteReportTarget.title}") from the database?`
            : ''
        }
        confirmLabel="Delete Report"
        tone="danger"
        onCancel={() => setDeleteReportTarget(null)}
        onConfirm={async () => {
          if (!deleteReportTarget) return;
          const targetId = deleteReportTarget.id;
          setDeleteReportTarget(null);
          await onDeleteBugReport(targetId);
        }}
      />
    </section>
  );
}
