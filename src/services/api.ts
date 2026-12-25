import type {
  AuthStatusResponse,
  BattleZoneData,
  BugReportRecord,
  BugReportStatus,
  CustomerSupportSettings,
  UserPanelSettings,
} from '../types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return payload as T;
}

export function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return requestJson<AuthStatusResponse>('/api/auth/status');
}

export function setupInitialAdminPasscode(
  username: string,
  passcode: string
): Promise<{ token: string; data: BattleZoneData }> {
  return requestJson<{ token: string; data: BattleZoneData }>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ username, passcode }),
  });
}

export function loginAdmin(
  username: string,
  passcode: string
): Promise<{ token: string; data: BattleZoneData }> {
  return requestJson<{ token: string; data: BattleZoneData }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, passcode }),
  });
}

export function logoutAdmin(token: string | null): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token);
}

export function changeAdminPasscodeApi(
  token: string,
  currentPasscode: string,
  nextPasscode: string
): Promise<{ passcodeUpdatedAt: string }> {
  return requestJson<{ passcodeUpdatedAt: string }>(
    '/api/auth/passcode',
    {
      method: 'POST',
      body: JSON.stringify({ currentPasscode, nextPasscode }),
    },
    token
  );
}

export function saveAdminStateApi(
  token: string,
  data: BattleZoneData
): Promise<BattleZoneData> {
  return requestJson<BattleZoneData>(
    '/api/admin/state',
    {
      method: 'PUT',
      body: JSON.stringify(data),
    },
    token
  );
}

export function resetAdminStateApi(token: string): Promise<BattleZoneData> {
  return requestJson<BattleZoneData>('/api/admin/reset', { method: 'POST' }, token);
}

export function saveQrPaymentSettingsApi(
  token: string,
  payload: {
    enabled: boolean;
    upiId: string;
    payeeName: string;
    paymentNote: string;
    publish: boolean;
  }
): Promise<UserPanelSettings> {
  return requestJson<UserPanelSettings>(
    '/api/admin/user-panel-settings/qr-payment',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function saveCustomerSupportSettingsApi(
  token: string,
  payload: Omit<CustomerSupportSettings, 'published' | 'publishedAt' | 'updatedAt'> & {
    publish: boolean;
  }
): Promise<UserPanelSettings> {
  return requestJson<UserPanelSettings>(
    '/api/admin/user-panel-settings/customer-support',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function saveAboutPageSettingsApi(
  token: string,
  payload: {
    title: string;
    subtitle: string;
    content: string;
    publish: boolean;
  }
): Promise<UserPanelSettings> {
  return requestJson<UserPanelSettings>(
    '/api/admin/user-panel-settings/about',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function saveTermsPageSettingsApi(
  token: string,
  payload: {
    title: string;
    effectiveDate: string;
    content: string;
    publish: boolean;
  }
): Promise<UserPanelSettings> {
  return requestJson<UserPanelSettings>(
    '/api/admin/user-panel-settings/terms',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function savePrivacyPageSettingsApi(
  token: string,
  payload: {
    title: string;
    effectiveDate: string;
    content: string;
    publish: boolean;
  }
): Promise<UserPanelSettings> {
  return requestJson<UserPanelSettings>(
    '/api/admin/user-panel-settings/privacy',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function saveBugConfigSettingsApi(
  token: string,
  payload: {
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
  }
): Promise<UserPanelSettings> {
  return requestJson<UserPanelSettings>(
    '/api/admin/user-panel-settings/bug-config',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function updateBugReportApi(
  token: string,
  id: string,
  payload: { status?: BugReportStatus; adminNote?: string }
): Promise<BugReportRecord> {
  return requestJson<BugReportRecord>(
    `/api/admin/bug-reports/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function deleteBugReportApi(
  token: string,
  id: string
): Promise<{ ok: boolean; id: string }> {
  return requestJson<{ ok: boolean; id: string }>(
    `/api/admin/bug-reports/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    token
  );
}

export function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
