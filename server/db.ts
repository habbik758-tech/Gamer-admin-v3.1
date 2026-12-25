import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import type { BattleZoneData, UserPanelSettings } from '../src/types.ts';
import {
  buildUpiPaymentUri,
  createSeedData,
  hydrateBattleZoneData,
} from '../src/data/seed.ts';
import type { StoredPasscodeHash } from './auth.ts';

export interface PersistedDatabase {
  data: BattleZoneData;
  adminUsername: string | null;
  adminPasscodeHash: StoredPasscodeHash | null;
}

const DEFAULT_DB_DIR = path.resolve(process.cwd(), '.runtime-data');
const DEFAULT_DB_PATH = path.resolve(DEFAULT_DB_DIR, 'battlezone-db.json');

function resolveDatabasePath(): string {
  const custom = (process.env.DB_FILE_PATH ?? '').trim();
  if (!custom) return DEFAULT_DB_PATH;
  const resolved = path.resolve(process.cwd(), custom);
  if (!resolved.startsWith(process.cwd() + path.sep)) {
    return DEFAULT_DB_PATH;
  }
  return resolved;
}

export async function generateUpiQrDataUrl(upiUri: string): Promise<string> {
  if (!upiUri.trim()) return '';
  return QRCode.toDataURL(upiUri, {
    type: 'image/png',
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 360,
    color: {
      dark: '#09090F',
      light: '#FFFFFF',
    },
  });
}

export async function generateUpiQrPngBuffer(upiUri: string): Promise<Buffer> {
  return QRCode.toBuffer(upiUri, {
    type: 'png',
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 360,
    color: {
      dark: '#09090F',
      light: '#FFFFFF',
    },
  });
}

export class JsonDatabaseStore {
  private readonly dbPath: string;
  private state: PersistedDatabase;

  constructor() {
    this.dbPath = resolveDatabasePath();
    this.state = {
      data: createSeedData(),
      adminUsername: null,
      adminPasscodeHash: null,
    };
  }

  async init(): Promise<void> {
    const dir = path.dirname(this.dbPath);
    fs.mkdirSync(dir, { recursive: true });

    if (fs.existsSync(this.dbPath)) {
      try {
        const raw = fs.readFileSync(this.dbPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
        const hydratedData = hydrateBattleZoneData(parsed.data ?? {});
        const storedHash =
          parsed.adminPasscodeHash &&
          typeof parsed.adminPasscodeHash.salt === 'string' &&
          typeof parsed.adminPasscodeHash.hash === 'string'
            ? parsed.adminPasscodeHash
            : null;
        const storedUsername =
          typeof parsed.adminUsername === 'string' && parsed.adminUsername.trim()
            ? parsed.adminUsername.trim()
            : null;
        this.state = {
          data: hydratedData,
          adminUsername: storedUsername,
          adminPasscodeHash: storedHash,
        };
      } catch {
        this.state = {
          data: createSeedData(),
          adminUsername: null,
          adminPasscodeHash: null,
        };
      }
    }

    await this.ensureQrCodeGenerated();
    this.persistSync();
  }

  private async ensureQrCodeGenerated(): Promise<void> {
    const qr = this.state.data.userPanelSettings.qrPayment;
    const uri = buildUpiPaymentUri(qr.upiId, qr.payeeName);
    qr.upiUri = uri;
    if (uri && !qr.qrCodeDataUrl.startsWith('data:image/png;base64,')) {
      qr.qrCodeDataUrl = await generateUpiQrDataUrl(uri);
    }
  }

  private persistSync(): void {
    const dir = path.dirname(this.dbPath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.dbPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.dbPath);
  }

  getData(): BattleZoneData {
    return this.state.data;
  }

  getAdminUsername(): string | null {
    return this.state.adminUsername;
  }

  getPasscodeHash(): StoredPasscodeHash | null {
    return this.state.adminPasscodeHash;
  }

  setAdminCredentials(username: string, hash: StoredPasscodeHash, updatedAt: string): void {
    const cleanUser = username.trim().replace(/^@+/, '');
    this.state.adminUsername = cleanUser;
    this.state.adminPasscodeHash = hash;
    this.state.data.adminProfile = {
      ...this.state.data.adminProfile,
      handle: cleanUser ? `@${cleanUser}` : this.state.data.adminProfile.handle,
      passcodeUpdatedAt: updatedAt,
    };
    this.persistSync();
  }

  setPasscodeHash(hash: StoredPasscodeHash, updatedAt: string): void {
    this.state.adminPasscodeHash = hash;
    this.state.data.adminProfile = {
      ...this.state.data.adminProfile,
      passcodeUpdatedAt: updatedAt,
    };
    this.persistSync();
  }

  async replaceData(next: BattleZoneData): Promise<BattleZoneData> {
    const hydrated = hydrateBattleZoneData(next);
    this.state.data = hydrated;
    await this.ensureQrCodeGenerated();
    this.persistSync();
    return this.state.data;
  }

  async updateUserPanelSettings(
    updater: (prev: UserPanelSettings) => Promise<UserPanelSettings> | UserPanelSettings
  ): Promise<UserPanelSettings> {
    const nextSettings = await updater(this.state.data.userPanelSettings);
    this.state.data = {
      ...this.state.data,
      userPanelSettings: nextSettings,
    };
    await this.ensureQrCodeGenerated();
    this.persistSync();
    return this.state.data.userPanelSettings;
  }

  async resetBaselineData(): Promise<BattleZoneData> {
    const fresh = createSeedData();
    this.state.data = fresh;
    await this.ensureQrCodeGenerated();
    this.persistSync();
    return this.state.data;
  }

  buildPublicUserPanelConfig() {
    const { userPanelSettings, rules, wa } = this.state.data;
    return {
      version: userPanelSettings.version,
      updatedAt: userPanelSettings.updatedAt,
      qrPayment: userPanelSettings.qrPayment.published
        ? {
            enabled: userPanelSettings.qrPayment.enabled,
            upiId: userPanelSettings.qrPayment.upiId,
            payeeName: userPanelSettings.qrPayment.payeeName,
            paymentNote: userPanelSettings.qrPayment.paymentNote,
            upiUri: userPanelSettings.qrPayment.upiUri,
            qrCodeDataUrl: userPanelSettings.qrPayment.qrCodeDataUrl,
            qrImageEndpoint: '/api/public/qr-payment/image',
            publishedAt: userPanelSettings.qrPayment.publishedAt,
          }
        : null,
      customerSupport: userPanelSettings.customerSupport.published
        ? {
            title: userPanelSettings.customerSupport.title,
            description: userPanelSettings.customerSupport.description,
            welcomeMessage: userPanelSettings.customerSupport.welcomeMessage,
            workingHours: userPanelSettings.customerSupport.workingHours,
            contactInfo: userPanelSettings.customerSupport.contactInfo,
            channels: {
              telegram: userPanelSettings.customerSupport.channels.telegram,
              gmail: userPanelSettings.customerSupport.channels.gmail,
              whatsapp: userPanelSettings.customerSupport.channels.whatsapp,
            },
            publishedAt: userPanelSettings.customerSupport.publishedAt,
          }
        : null,
      aboutPage: userPanelSettings.aboutPage.published
        ? {
            title: userPanelSettings.aboutPage.title,
            subtitle: userPanelSettings.aboutPage.subtitle,
            content: userPanelSettings.aboutPage.content,
            publishedAt: userPanelSettings.aboutPage.publishedAt,
          }
        : null,
      termsPage: userPanelSettings.termsPage.published
        ? {
            title: userPanelSettings.termsPage.title,
            effectiveDate: userPanelSettings.termsPage.effectiveDate,
            content: userPanelSettings.termsPage.content,
            publishedAt: userPanelSettings.termsPage.publishedAt,
          }
        : null,
      privacyPage: userPanelSettings.privacyPage.published
        ? {
            title: userPanelSettings.privacyPage.title,
            effectiveDate: userPanelSettings.privacyPage.effectiveDate,
            content: userPanelSettings.privacyPage.content,
            publishedAt: userPanelSettings.privacyPage.publishedAt,
          }
        : null,
      bugReportConfig: userPanelSettings.bugReportConfig.published
        ? {
            enabled: userPanelSettings.bugReportConfig.enabled,
            title: userPanelSettings.bugReportConfig.title,
            instructions: userPanelSettings.bugReportConfig.instructions,
            categories: userPanelSettings.bugReportConfig.categories,
            requireScreenshotUrl: userPanelSettings.bugReportConfig.requireScreenshotUrl,
            requireMatchCode: userPanelSettings.bugReportConfig.requireMatchCode,
            allowAnonymous: userPanelSettings.bugReportConfig.allowAnonymous,
            submitButtonLabel: userPanelSettings.bugReportConfig.submitButtonLabel,
            successMessage: userPanelSettings.bugReportConfig.successMessage,
            publishedAt: userPanelSettings.bugReportConfig.publishedAt,
          }
        : null,
      tournamentRules: rules,
      supportWhatsapp: wa,
    };
  }
}
