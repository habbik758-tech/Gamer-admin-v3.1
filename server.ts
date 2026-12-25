import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  BattleZoneData,
  BugReportRecord,
  BugReportStatus,
  CustomerSupportSettings,
} from './src/types.ts';
import {
  buildUpiPaymentUri,
  isSafeHttpUrl,
  isValidEmailAddress,
  isValidUpiId,
  resolveTelegramUrl,
  resolveWhatsAppUrl,
} from './src/data/seed.ts';
import {
  createAdminSession,
  extractBearerToken,
  getEnvAdminPasscode,
  hashPasscode,
  revokeAdminSession,
  verifyAdminPasscode,
  verifyAdminSessionToken,
} from './server/auth.ts';
import {
  JsonDatabaseStore,
  generateUpiQrDataUrl,
  generateUpiQrPngBuffer,
} from './server/db.ts';

interface ClientSocket extends WebSocket {
  isAdmin?: boolean;
  isAlive?: boolean;
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const store = new JsonDatabaseStore();

// Simple in-memory rate limiter for public bug submissions & login attempts
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function parseAllowedUserPanelOrigins(): Set<string> {
  const raw = (process.env.USER_PANEL_ORIGINS ?? '').trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

function applyPublicCors(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  const allowed = parseAllowedUserPanelOrigins();
  if (origin && allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req.headers.authorization);
  if (!verifyAdminSessionToken(token)) {
    res.status(401).json({ error: 'Unauthorized. Admin sign-in required.' });
    return;
  }
  next();
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanMultiline(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

async function startServer() {
  await store.init();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  const broadcastPublicConfig = () => {
    const payload = store.buildPublicUserPanelConfig();
    const message = JSON.stringify({
      type: 'user_panel_config:updated',
      payload,
    });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  };

  const broadcastToAdmins = (type: string, payload: unknown) => {
    const message = JSON.stringify({ type, payload });
    for (const rawClient of wss.clients) {
      const client = rawClient as ClientSocket;
      if (client.readyState === WebSocket.OPEN && client.isAdmin) {
        client.send(message);
      }
    }
  };

  wss.on('connection', (rawSocket: WebSocket) => {
    const socket = rawSocket as ClientSocket;
    socket.isAdmin = false;
    socket.isAlive = true;

    // Immediately push latest published User Panel config on connect
    socket.send(
      JSON.stringify({
        type: 'user_panel_config:init',
        payload: store.buildPublicUserPanelConfig(),
      })
    );

    socket.on('pong', () => {
      socket.isAlive = true;
    });

    socket.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as { type?: string; token?: string };
        if (parsed.type === 'auth' && typeof parsed.token === 'string') {
          if (verifyAdminSessionToken(parsed.token)) {
            socket.isAdmin = true;
            socket.send(JSON.stringify({ type: 'auth:ok' }));
          } else {
            socket.isAdmin = false;
            socket.send(JSON.stringify({ type: 'auth:failed' }));
          }
        } else if (parsed.type === 'ping') {
          socket.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed messages
      }
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const rawClient of wss.clients) {
      const client = rawClient as ClientSocket;
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, 30_000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================

  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const envManaged = Boolean(getEnvAdminPasscode());
    const setupRequired = !envManaged && !store.getPasscodeHash();
    res.json({
      setupRequired,
      envManaged,
      adminProfile: store.getData().adminProfile,
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    const envManaged = Boolean(getEnvAdminPasscode());
    if (envManaged || store.getPasscodeHash()) {
      res.status(409).json({
        error: 'Admin access is already configured. Please sign in instead.',
      });
      return;
    }

    const body = req.body as { username?: unknown; passcode?: unknown };
    const username = cleanString(body?.username, 32).replace(/^@+/, '');
    const passcode = cleanString(body?.passcode, 32);

    if (username.length < 2) {
      res.status(400).json({
        error: 'Please enter a valid Username.',
      });
      return;
    }
    if (passcode.length < 4 || passcode.length > 32) {
      res.status(400).json({
        error: 'Please enter a valid Passcode (at least 4 characters).',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const hashed = hashPasscode(passcode);
    store.setAdminCredentials(username, hashed, nowIso);
    const token = createAdminSession();

    res.status(201).json({
      token,
      data: store.getData(),
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`login:${ip}`, 20, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes.' });
      return;
    }

    const envManaged = Boolean(getEnvAdminPasscode());
    if (!envManaged && !store.getPasscodeHash()) {
      res.status(409).json({
        error: 'Admin access is not configured yet. Complete initial setup first.',
      });
      return;
    }

    const body = req.body as { username?: unknown; passcode?: unknown };
    const username = cleanString(body?.username, 32).replace(/^@+/, '');
    const passcode = cleanString(body?.passcode, 64);

    const storedUsername = store.getAdminUsername();
    const usernameMatches =
      !storedUsername ||
      envManaged ||
      username.toLowerCase() === storedUsername.toLowerCase();

    if (
      !username ||
      !passcode ||
      !usernameMatches ||
      !verifyAdminPasscode(passcode, store.getPasscodeHash())
    ) {
      res.status(401).json({ error: 'Invalid Username or Passcode.' });
      return;
    }

    const token = createAdminSession();
    res.json({
      token,
      data: store.getData(),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req.headers.authorization);
    revokeAdminSession(token);
    res.json({ ok: true });
  });

  app.post('/api/auth/passcode', requireAdminAuth, (req: Request, res: Response) => {
    if (getEnvAdminPasscode()) {
      res.status(403).json({
        error:
          'Admin passcode is managed via ADMIN_PASSCODE environment variable. Update it in Secrets.',
      });
      return;
    }

    const body = req.body as { currentPasscode?: unknown; nextPasscode?: unknown };
    const currentPasscode = cleanString(body?.currentPasscode, 64);
    const nextPasscode = cleanString(body?.nextPasscode, 64);

    if (!verifyAdminPasscode(currentPasscode, store.getPasscodeHash())) {
      res.status(400).json({ error: 'Current passcode is incorrect.' });
      return;
    }
    if (nextPasscode.length < 4 || nextPasscode.length > 32) {
      res.status(400).json({ error: 'New passcode must be 4 to 32 characters.' });
      return;
    }
    if (nextPasscode === currentPasscode) {
      res.status(400).json({ error: 'New passcode must differ from current passcode.' });
      return;
    }

    const nowIso = new Date().toISOString();
    store.setPasscodeHash(hashPasscode(nextPasscode), nowIso);
    res.json({ passcodeUpdatedAt: nowIso });
  });

  // =========================================================================
  // PROTECTED ADMIN ROUTES
  // =========================================================================

  app.get('/api/admin/state', requireAdminAuth, (_req: Request, res: Response) => {
    res.json(store.getData());
  });

  app.put('/api/admin/state', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const incoming = req.body as Partial<BattleZoneData>;
      if (!incoming || typeof incoming !== 'object') {
        res.status(400).json({ error: 'Invalid payload.' });
        return;
      }
      const current = store.getData();
      const merged: BattleZoneData = {
        ...current,
        matches: Array.isArray(incoming.matches) ? incoming.matches : current.matches,
        players: Array.isArray(incoming.players) ? incoming.players : current.players,
        pay: Array.isArray(incoming.pay) ? incoming.pay : current.pay,
        deposits: Array.isArray(incoming.deposits) ? incoming.deposits : current.deposits,
        transactions: Array.isArray(incoming.transactions)
          ? incoming.transactions
          : current.transactions,
        wa: typeof incoming.wa === 'string' ? incoming.wa : current.wa,
        rules: typeof incoming.rules === 'string' ? incoming.rules : current.rules,
        adminProfile:
          incoming.adminProfile && typeof incoming.adminProfile === 'object'
            ? {
                ...current.adminProfile,
                ...incoming.adminProfile,
                passcodeUpdatedAt: current.adminProfile.passcodeUpdatedAt,
              }
            : current.adminProfile,
        // Keep server-authoritative userPanelSettings & bugReports untouched by generic state saves
        userPanelSettings: current.userPanelSettings,
        bugReports: current.bugReports,
      };

      const saved = await store.replaceData(merged);
      broadcastPublicConfig();
      broadcastToAdmins('admin_state:updated', saved);
      res.json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to persist admin data.' });
    }
  });

  app.post('/api/admin/reset', requireAdminAuth, async (_req: Request, res: Response) => {
    try {
      const fresh = await store.resetBaselineData();
      broadcastPublicConfig();
      broadcastToAdmins('admin_state:updated', fresh);
      res.json(fresh);
    } catch {
      res.status(500).json({ error: 'Failed to reset baseline data.' });
    }
  });

  // -------------------------------------------------------------------------
  // USER PANEL MANAGEMENT ENDPOINTS (ADMIN-ONLY)
  // -------------------------------------------------------------------------

  app.get('/api/admin/user-panel-settings', requireAdminAuth, (_req: Request, res: Response) => {
    res.json(store.getData().userPanelSettings);
  });

  // 1. QR Payment Settings
  app.put(
    '/api/admin/user-panel-settings/qr-payment',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          enabled?: unknown;
          upiId?: unknown;
          payeeName?: unknown;
          paymentNote?: unknown;
          publish?: unknown;
        };

        const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;
        const upiId = cleanString(body.upiId, 120);
        const payeeName = cleanString(body.payeeName, 80);
        const paymentNote = cleanMultiline(body.paymentNote, 600);
        const publish = typeof body.publish === 'boolean' ? body.publish : true;

        if (!isValidUpiId(upiId)) {
          res.status(400).json({
            error: 'Enter a valid UPI ID (for example: gameradda@okaxis or battlezone@upi).',
          });
          return;
        }
        if (payeeName.length < 2) {
          res.status(400).json({ error: 'Enter a valid Payee Name (at least 2 characters).' });
          return;
        }

        const upiUri = buildUpiPaymentUri(upiId, payeeName);
        const qrCodeDataUrl = await generateUpiQrDataUrl(upiUri);
        const nowIso = new Date().toISOString();

        const updated = await store.updateUserPanelSettings((prev) => ({
          ...prev,
          version: prev.version + 1,
          updatedAt: nowIso,
          qrPayment: {
            enabled,
            upiId,
            payeeName,
            paymentNote,
            upiUri,
            qrCodeDataUrl,
            published: publish,
            publishedAt: publish ? nowIso : prev.qrPayment.publishedAt,
            updatedAt: nowIso,
          },
        }));

        broadcastPublicConfig();
        broadcastToAdmins('user_panel_settings:updated', updated);
        res.json(updated);
      } catch {
        res.status(500).json({ error: 'Failed to generate and save QR Payment settings.' });
      }
    }
  );

  // 2 & 7. Customer Support Settings (Page details + Telegram, Gmail, WhatsApp channels)
  app.put(
    '/api/admin/user-panel-settings/customer-support',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as Partial<CustomerSupportSettings> & { publish?: boolean };
        const title = cleanString(body.title, 80);
        const description = cleanMultiline(body.description, 400);
        const welcomeMessage = cleanMultiline(body.welcomeMessage, 400);
        const workingHours = cleanString(body.workingHours, 120);
        const contactInfo = cleanMultiline(body.contactInfo, 400);
        const publish = typeof body.publish === 'boolean' ? body.publish : true;

        if (!title) {
          res.status(400).json({ error: 'Customer Support title is required.' });
          return;
        }

        const tg = body.channels?.telegram;
        const gm = body.channels?.gmail;
        const wa = body.channels?.whatsapp;

        const tgEnabled = Boolean(tg?.enabled);
        const tgUsernameOrLink = cleanString(tg?.usernameOrLink, 140);
        const tgResolvedUrl = resolveTelegramUrl(tgUsernameOrLink);
        if (tgEnabled && !tgResolvedUrl) {
          res.status(400).json({
            error:
              'Enter a valid Telegram username (@handle) or https://t.me/... link when Telegram is enabled.',
          });
          return;
        }

        const gmEnabled = Boolean(gm?.enabled);
        const gmEmail = cleanString(gm?.email, 120);
        if (gmEnabled && !isValidEmailAddress(gmEmail)) {
          res.status(400).json({
            error: 'Enter a valid Gmail / Email address when Email support is enabled.',
          });
          return;
        }

        const waEnabled = Boolean(wa?.enabled);
        const waNumberOrLink = cleanString(wa?.numberOrLink, 160);
        const waMessage = cleanMultiline(wa?.message, 300);
        const waResolvedUrl = resolveWhatsAppUrl(waNumberOrLink, waMessage);
        if (waEnabled && !waResolvedUrl) {
          res.status(400).json({
            error:
              'Enter a valid WhatsApp number (e.g. 919876543210) or https://wa.me/... link when WhatsApp is enabled.',
          });
          return;
        }

        const nowIso = new Date().toISOString();
        const updated = await store.updateUserPanelSettings((prev) => ({
          ...prev,
          version: prev.version + 1,
          updatedAt: nowIso,
          customerSupport: {
            title,
            description,
            welcomeMessage,
            workingHours,
            contactInfo,
            channels: {
              telegram: {
                enabled: tgEnabled,
                usernameOrLink: tgUsernameOrLink,
                resolvedUrl: tgResolvedUrl,
                buttonName: cleanString(tg?.buttonName, 48) || 'Join Telegram Support',
                message: cleanMultiline(tg?.message, 300),
              },
              gmail: {
                enabled: gmEnabled,
                email: gmEmail,
                buttonName: cleanString(gm?.buttonName, 48) || 'Email Support',
                subject: cleanString(gm?.subject, 120) || 'Gamer Adda Support Request',
                message: cleanMultiline(gm?.message, 300),
              },
              whatsapp: {
                enabled: waEnabled,
                numberOrLink: waNumberOrLink,
                resolvedUrl: waResolvedUrl,
                buttonName: cleanString(wa?.buttonName, 48) || 'Chat on WhatsApp',
                message: waMessage,
              },
            },
            published: publish,
            publishedAt: publish ? nowIso : prev.customerSupport.publishedAt,
            updatedAt: nowIso,
          },
        }));

        broadcastPublicConfig();
        broadcastToAdmins('user_panel_settings:updated', updated);
        res.json(updated);
      } catch {
        res.status(500).json({ error: 'Failed to save Customer Support settings.' });
      }
    }
  );

  // 3. About Gamer Adda
  app.put(
    '/api/admin/user-panel-settings/about',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          title?: unknown;
          subtitle?: unknown;
          content?: unknown;
          publish?: unknown;
        };
        const title = cleanString(body.title, 100);
        const subtitle = cleanString(body.subtitle, 160);
        const content = cleanMultiline(body.content, 15000);
        const publish = typeof body.publish === 'boolean' ? body.publish : true;

        if (!title || !content) {
          res.status(400).json({ error: 'Both title and About page content are required.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const updated = await store.updateUserPanelSettings((prev) => ({
          ...prev,
          version: prev.version + 1,
          updatedAt: nowIso,
          aboutPage: {
            title,
            subtitle,
            content,
            published: publish,
            publishedAt: publish ? nowIso : prev.aboutPage.publishedAt,
            updatedAt: nowIso,
          },
        }));

        broadcastPublicConfig();
        broadcastToAdmins('user_panel_settings:updated', updated);
        res.json(updated);
      } catch {
        res.status(500).json({ error: 'Failed to save About Gamer Adda page.' });
      }
    }
  );

  // 4. Terms & Conditions
  app.put(
    '/api/admin/user-panel-settings/terms',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          title?: unknown;
          effectiveDate?: unknown;
          content?: unknown;
          publish?: unknown;
        };
        const title = cleanString(body.title, 100);
        const effectiveDate = cleanString(body.effectiveDate, 40);
        const content = cleanMultiline(body.content, 20000);
        const publish = typeof body.publish === 'boolean' ? body.publish : true;

        if (!title || !content) {
          res.status(400).json({ error: 'Title and Terms & Conditions content are required.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const updated = await store.updateUserPanelSettings((prev) => ({
          ...prev,
          version: prev.version + 1,
          updatedAt: nowIso,
          termsPage: {
            title,
            effectiveDate,
            content,
            published: publish,
            publishedAt: publish ? nowIso : prev.termsPage.publishedAt,
            updatedAt: nowIso,
          },
        }));

        broadcastPublicConfig();
        broadcastToAdmins('user_panel_settings:updated', updated);
        res.json(updated);
      } catch {
        res.status(500).json({ error: 'Failed to save Terms & Conditions.' });
      }
    }
  );

  // 5. Privacy Policy
  app.put(
    '/api/admin/user-panel-settings/privacy',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          title?: unknown;
          effectiveDate?: unknown;
          content?: unknown;
          publish?: unknown;
        };
        const title = cleanString(body.title, 100);
        const effectiveDate = cleanString(body.effectiveDate, 40);
        const content = cleanMultiline(body.content, 20000);
        const publish = typeof body.publish === 'boolean' ? body.publish : true;

        if (!title || !content) {
          res.status(400).json({ error: 'Title and Privacy Policy content are required.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const updated = await store.updateUserPanelSettings((prev) => ({
          ...prev,
          version: prev.version + 1,
          updatedAt: nowIso,
          privacyPage: {
            title,
            effectiveDate,
            content,
            published: publish,
            publishedAt: publish ? nowIso : prev.privacyPage.publishedAt,
            updatedAt: nowIso,
          },
        }));

        broadcastPublicConfig();
        broadcastToAdmins('user_panel_settings:updated', updated);
        res.json(updated);
      } catch {
        res.status(500).json({ error: 'Failed to save Privacy Policy.' });
      }
    }
  );

  // 6a. Report Bugs Form Settings
  app.put(
    '/api/admin/user-panel-settings/bug-config',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          enabled?: unknown;
          title?: unknown;
          instructions?: unknown;
          categories?: unknown;
          requireScreenshotUrl?: unknown;
          requireMatchCode?: unknown;
          allowAnonymous?: unknown;
          submitButtonLabel?: unknown;
          successMessage?: unknown;
          publish?: unknown;
        };

        const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;
        const title = cleanString(body.title, 100);
        const instructions = cleanMultiline(body.instructions, 1200);
        const submitButtonLabel = cleanString(body.submitButtonLabel, 50) || 'Submit Bug Report';
        const successMessage =
          cleanMultiline(body.successMessage, 300) ||
          'Thank you! Your bug report has been submitted.';
        const publish = typeof body.publish === 'boolean' ? body.publish : true;

        const rawCategories = Array.isArray(body.categories) ? body.categories : [];
        const categories = Array.from(
          new Set(
            rawCategories
              .map((c) => cleanString(c, 48))
              .filter(Boolean)
          )
        ).slice(0, 16);

        if (!title) {
          res.status(400).json({ error: 'Bug report form title is required.' });
          return;
        }
        if (categories.length === 0) {
          res.status(400).json({ error: 'Add at least one bug category.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const updated = await store.updateUserPanelSettings((prev) => ({
          ...prev,
          version: prev.version + 1,
          updatedAt: nowIso,
          bugReportConfig: {
            enabled,
            title,
            instructions,
            categories,
            requireScreenshotUrl: Boolean(body.requireScreenshotUrl),
            requireMatchCode: Boolean(body.requireMatchCode),
            allowAnonymous: Boolean(body.allowAnonymous),
            submitButtonLabel,
            successMessage,
            published: publish,
            publishedAt: publish ? nowIso : prev.bugReportConfig.publishedAt,
            updatedAt: nowIso,
          },
        }));

        broadcastPublicConfig();
        broadcastToAdmins('user_panel_settings:updated', updated);
        res.json(updated);
      } catch {
        res.status(500).json({ error: 'Failed to save Report Bugs settings.' });
      }
    }
  );

  // 6b. Submitted Bug Reports Inbox (Admin-only)
  app.get('/api/admin/bug-reports', requireAdminAuth, (_req: Request, res: Response) => {
    res.json(store.getData().bugReports);
  });

  app.patch('/api/admin/bug-reports/:id', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const id = cleanString(req.params.id, 48);
      const body = req.body as { status?: unknown; adminNote?: unknown };
      const validStatuses: BugReportStatus[] = ['Open', 'In Review', 'Resolved', 'Dismissed'];
      const nextStatus = validStatuses.includes(body.status as BugReportStatus)
        ? (body.status as BugReportStatus)
        : null;
      const nextAdminNote =
        typeof body.adminNote === 'string' ? cleanMultiline(body.adminNote, 1000) : undefined;

      const current = store.getData();
      const target = current.bugReports.find((r) => r.id === id);
      if (!target) {
        res.status(404).json({ error: 'Bug report not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const updatedReport: BugReportRecord = {
        ...target,
        status: nextStatus ?? target.status,
        adminNote: nextAdminNote !== undefined ? nextAdminNote : target.adminNote,
        updatedAt: nowIso,
      };

      await store.replaceData({
        ...current,
        bugReports: current.bugReports.map((r) => (r.id === id ? updatedReport : r)),
      });

      broadcastToAdmins('bug_report:updated', updatedReport);
      res.json(updatedReport);
    } catch {
      res.status(500).json({ error: 'Failed to update bug report.' });
    }
  });

  app.delete('/api/admin/bug-reports/:id', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const id = cleanString(req.params.id, 48);
      const current = store.getData();
      const exists = current.bugReports.some((r) => r.id === id);
      if (!exists) {
        res.status(404).json({ error: 'Bug report not found.' });
        return;
      }

      await store.replaceData({
        ...current,
        bugReports: current.bugReports.filter((r) => r.id !== id),
      });

      broadcastToAdmins('bug_report:deleted', { id });
      res.json({ ok: true, id });
    } catch {
      res.status(500).json({ error: 'Failed to delete bug report.' });
    }
  });

  // =========================================================================
  // PUBLIC USER PANEL API ROUTES (Consumed by Existing User Panel)
  // =========================================================================

  app.use('/api/public', applyPublicCors);

  app.get('/api/public/user-panel-config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(store.buildPublicUserPanelConfig());
  });

  app.get('/api/public/qr-payment', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const config = store.buildPublicUserPanelConfig();
    if (!config.qrPayment || !config.qrPayment.enabled) {
      res.json({ enabled: false, qrPayment: null });
      return;
    }
    res.json({ enabled: true, qrPayment: config.qrPayment });
  });

  app.get('/api/public/qr-payment/image', async (_req: Request, res: Response) => {
    try {
      const qr = store.getData().userPanelSettings.qrPayment;
      if (!qr.published || !qr.enabled || !qr.upiUri) {
        res.status(404).json({ error: 'QR Payment is currently unavailable.' });
        return;
      }
      const pngBuffer = await generateUpiQrPngBuffer(qr.upiUri);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'no-store');
      res.send(pngBuffer);
    } catch {
      res.status(500).json({ error: 'Unable to render QR image.' });
    }
  });

  app.get('/api/public/matches', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const nowMs = Date.now();
    const revealLeadMs = 10 * 60 * 1000;
    const publicMatches = store.getData().matches.map((m) => {
      const targetMs = new Date(m.time).getTime();
      const canRevealRoom = !Number.isNaN(targetMs) && nowMs >= targetMs - revealLeadMs;
      return {
        id: m.id,
        code: m.code,
        title: m.title,
        mode: m.mode,
        map: m.map,
        prize: m.prize,
        perKill: m.perKill,
        fee: m.fee,
        time: m.time,
        slots: m.slots,
        joined: m.joined,
        status: m.status,
        done: m.done,
        winner: m.winner,
        room: canRevealRoom ? m.room : '',
        pass: canRevealRoom ? m.pass : '',
      };
    });
    res.json(publicMatches);
  });

  app.post('/api/public/bug-reports', async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkRateLimit(`bug:${ip}`, 10, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Too many bug reports submitted recently. Please try again later.',
        });
        return;
      }

      const current = store.getData();
      const config = current.userPanelSettings.bugReportConfig;
      if (!config.published || !config.enabled) {
        res.status(403).json({ error: 'Bug reporting is currently disabled by Admin.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const playerIgn = cleanString(body.playerIgn, 40) || (config.allowAnonymous ? 'Anonymous' : '');
      const playerUid = cleanString(body.playerUid, 20);
      const contact = cleanString(body.contact, 80);
      const category = cleanString(body.category, 60) || config.categories[0] || 'Other';
      const title = cleanString(body.title, 120);
      const description = cleanMultiline(body.description, 2500);
      const matchCode = cleanString(body.matchCode, 16);
      const deviceInfo = cleanString(body.deviceInfo, 100);
      const screenshotUrl = cleanString(body.screenshotUrl, 400);

      if (!config.allowAnonymous && !playerIgn) {
        res.status(400).json({ error: 'Player IGN is required.' });
        return;
      }
      if (!title || description.length < 10) {
        res.status(400).json({
          error: 'Provide a clear bug title and description (at least 10 characters).',
        });
        return;
      }
      if (config.requireMatchCode && !matchCode) {
        res.status(400).json({ error: 'Match code is required for bug reports.' });
        return;
      }
      if (config.requireScreenshotUrl && !screenshotUrl) {
        res.status(400).json({ error: 'Screenshot URL is required for bug reports.' });
        return;
      }
      if (screenshotUrl && !isSafeHttpUrl(screenshotUrl)) {
        res.status(400).json({ error: 'Screenshot URL must be a valid http(s) link.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const report: BugReportRecord = {
        id: `BUG-${crypto.randomInt(1000, 9999)}`,
        playerIgn: playerIgn || 'Anonymous',
        playerUid,
        contact,
        category: config.categories.includes(category) ? category : config.categories[0] || 'Other',
        title,
        description,
        matchCode,
        deviceInfo,
        screenshotUrl,
        status: 'Open',
        adminNote: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await store.replaceData({
        ...current,
        bugReports: [report, ...current.bugReports].slice(0, 250),
      });

      broadcastToAdmins('bug_report:created', report);

      res.status(201).json({
        ok: true,
        id: report.id,
        message: config.successMessage,
        report: {
          id: report.id,
          status: report.status,
          createdAt: report.createdAt,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to submit bug report.' });
    }
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC ASSETS
  // =========================================================================

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BattleZone Admin Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BattleZone server:', err);
  process.exit(1);
});
