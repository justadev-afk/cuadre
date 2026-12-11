/**
 * Ad-hoc Wi-Fi code integration exclusively for Doña Aurora (`companyId === 'donaaurora'`).
 *
 * Kept strictly isolated here so other merchants never render any Wi-Fi UI or
 * call the bakery's MikroTik API. Disabled by default via KV until explicitly
 * enabled on `/profile` (owner) or `/admin/companies/donaaurora` (platform admin).
 */
import { env } from 'cloudflare:workers';
import type { Bindings } from '../../env.ts';

export const DONA_AURORA_COMPANY_ID = 'donaaurora';

const WIFI_ENABLED_KV_KEY = `wifi-codes:enabled:${DONA_AURORA_COMPANY_ID}`;
const WIFI_CONFIG_KV_KEY = `wifi-codes:config:${DONA_AURORA_COMPANY_ID}`;
const WIFI_STATS_KV_KEY = `wifi-codes:stats:${DONA_AURORA_COMPANY_ID}`;
const WIFI_API_TIMEOUT_MS = 4000;
const MAX_RECENT_WIFI_CODES = 50;

export const WIFI_DURATION_OPTIONS = ['30m', '1h', '2h', '4h', '1d'] as const;
export type WifiDuration = (typeof WIFI_DURATION_OPTIONS)[number];

export const WIFI_EXPIRY_OPTIONS = ['10m', '15m', '30m', '1h', '24h', 'never'] as const;
export type WifiExpiry = (typeof WIFI_EXPIRY_OPTIONS)[number];

export type WifiCodePurpose = 'pago_movil' | 'manual';

export type WifiCodeSettings = {
  readonly enabled: boolean;
  readonly purchaseDuration: WifiDuration;
  readonly purchaseExpiresIn: WifiExpiry;
  readonly manualDuration: WifiDuration;
  readonly manualExpiresIn: WifiExpiry;
  readonly manualDailyLimit: number;
};

export const DEFAULT_WIFI_SETTINGS: WifiCodeSettings = {
  enabled: false,
  purchaseDuration: '2h',
  purchaseExpiresIn: '1h',
  manualDuration: '30m',
  manualExpiresIn: '10m',
  manualDailyLimit: 3,
};

export type WifiCodeState = WifiCodeSettings & {
  readonly configured: boolean;
};

export type WifiCodeMintResult =
  | {
      readonly ok: true;
      readonly code: string;
      readonly duration: string;
      readonly expiresIn: string;
      readonly expiresAt: string | null;
    }
  | { readonly ok: false };

export function isDonaAuroraCompany(companyId: string | null | undefined): boolean {
  return companyId === DONA_AURORA_COMPANY_ID;
}

function isDuration(v: unknown): v is WifiDuration {
  return typeof v === 'string' && (WIFI_DURATION_OPTIONS as readonly string[]).includes(v);
}

function isExpiry(v: unknown): v is WifiExpiry {
  return typeof v === 'string' && (WIFI_EXPIRY_OPTIONS as readonly string[]).includes(v);
}

function isDailyLimit(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 50;
}

function todayCaracasIso(): string {
  // Venezuela is fixed UTC-4 with no DST.
  const vet = new Date(Date.now() - 4 * 3600 * 1000);
  return vet.toISOString().slice(0, 10);
}

function manualUsageKey(userId: string): string {
  return `wifi-manual-count:${DONA_AURORA_COMPANY_ID}:${userId}:${todayCaracasIso()}`;
}

export async function getManualWifiUsageToday(userId: string): Promise<number> {
  const raw = await workerBindings().SESSIONS.get(manualUsageKey(userId));
  const parsed = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export async function incrementManualWifiUsageToday(userId: string): Promise<number> {
  const current = await getManualWifiUsageToday(userId);
  const next = current + 1;
  await workerBindings().SESSIONS.put(manualUsageKey(userId), String(next), {
    expirationTtl: 172_800,
  });
  return next;
}

export type WifiCodeLogEntry = {
  readonly code: string;
  readonly purpose: WifiCodePurpose;
  readonly duration: string;
  readonly expiresIn: string;
  readonly userId: string;
  readonly actor: string;
  readonly actorName: string;
  readonly reference: string | null;
  readonly createdAt: number;
  readonly day: string;
};

export type WifiCashierStat = {
  readonly userId: string;
  readonly actor: string;
  readonly actorName: string;
  readonly total: number;
  readonly purchase: number;
  readonly manual: number;
  readonly lastAt: number;
};

export type WifiStatsRecord = {
  readonly total: number;
  readonly purchase: number;
  readonly manual: number;
  readonly byDay: Record<string, { purchase: number; manual: number }>;
  readonly byCashier: Record<string, WifiCashierStat>;
  readonly recent: readonly WifiCodeLogEntry[];
};

const EMPTY_WIFI_STATS: WifiStatsRecord = {
  total: 0,
  purchase: 0,
  manual: 0,
  byDay: {},
  byCashier: {},
  recent: [],
};

export async function getDonaAuroraWifiStats(): Promise<WifiStatsRecord> {
  const raw = await workerBindings().SESSIONS.get(WIFI_STATS_KV_KEY);
  if (!raw) return EMPTY_WIFI_STATS;
  try {
    const parsed = JSON.parse(raw) as Partial<WifiStatsRecord>;
    return {
      total: typeof parsed.total === 'number' ? parsed.total : 0,
      purchase: typeof parsed.purchase === 'number' ? parsed.purchase : 0,
      manual: typeof parsed.manual === 'number' ? parsed.manual : 0,
      byDay: parsed.byDay && typeof parsed.byDay === 'object' ? parsed.byDay : {},
      byCashier: parsed.byCashier && typeof parsed.byCashier === 'object' ? parsed.byCashier : {},
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
    };
  } catch {
    return EMPTY_WIFI_STATS;
  }
}

export async function recordDonaAuroraWifiCode(entry: {
  code: string;
  purpose: WifiCodePurpose;
  duration: string;
  expiresIn: string;
  userId: string;
  actor: string;
  actorName: string;
  reference?: string;
}): Promise<void> {
  const cur = await getDonaAuroraWifiStats();
  const day = todayCaracasIso();
  const nowSec = Math.floor(Date.now() / 1000);
  const isPurchase = entry.purpose === 'pago_movil';

  const prevDay = cur.byDay[day] ?? { purchase: 0, manual: 0 };
  const byDay: Record<string, { purchase: number; manual: number }> = {
    ...cur.byDay,
    [day]: {
      purchase: prevDay.purchase + (isPurchase ? 1 : 0),
      manual: prevDay.manual + (isPurchase ? 0 : 1),
    },
  };
  // Keep latest 90 days so the KV record stays compact.
  const sortedDays = Object.keys(byDay).sort();
  while (sortedDays.length > 90) {
    const oldest = sortedDays.shift();
    if (oldest) delete byDay[oldest];
  }

  const prevCashier = cur.byCashier[entry.userId];
  const byCashier: Record<string, WifiCashierStat> = {
    ...cur.byCashier,
    [entry.userId]: {
      userId: entry.userId,
      actor: entry.actor,
      actorName: entry.actorName,
      total: (prevCashier?.total ?? 0) + 1,
      purchase: (prevCashier?.purchase ?? 0) + (isPurchase ? 1 : 0),
      manual: (prevCashier?.manual ?? 0) + (isPurchase ? 0 : 1),
      lastAt: nowSec,
    },
  };

  const logEntry: WifiCodeLogEntry = {
    code: entry.code,
    purpose: entry.purpose,
    duration: entry.duration,
    expiresIn: entry.expiresIn,
    userId: entry.userId,
    actor: entry.actor,
    actorName: entry.actorName,
    reference: entry.reference?.trim() || null,
    createdAt: nowSec,
    day,
  };

  const next: WifiStatsRecord = {
    total: cur.total + 1,
    purchase: cur.purchase + (isPurchase ? 1 : 0),
    manual: cur.manual + (isPurchase ? 0 : 1),
    byDay,
    byCashier,
    recent: [logEntry, ...cur.recent].slice(0, MAX_RECENT_WIFI_CODES),
  };

  await workerBindings().SESSIONS.put(WIFI_STATS_KV_KEY, JSON.stringify(next));
}

function workerBindings(): Bindings {
  return env as unknown as Bindings;
}

export async function getDonaAuroraWifiState(): Promise<WifiCodeState> {
  const bindings = workerBindings();
  const configured = Boolean(
    bindings.DONA_AURORA_WIFI_API_URL && bindings.DONA_AURORA_WIFI_API_KEY,
  );
  if (!configured) {
    return { ...DEFAULT_WIFI_SETTINGS, configured: false, enabled: false };
  }

  const rawConfig = await bindings.SESSIONS.get(WIFI_CONFIG_KV_KEY);
  if (rawConfig) {
    try {
      const parsed = JSON.parse(rawConfig) as Partial<WifiCodeSettings>;
      return {
        configured: true,
        enabled: parsed.enabled === true,
        purchaseDuration: isDuration(parsed.purchaseDuration)
          ? parsed.purchaseDuration
          : DEFAULT_WIFI_SETTINGS.purchaseDuration,
        purchaseExpiresIn: isExpiry(parsed.purchaseExpiresIn)
          ? parsed.purchaseExpiresIn
          : DEFAULT_WIFI_SETTINGS.purchaseExpiresIn,
        manualDuration: isDuration(parsed.manualDuration)
          ? parsed.manualDuration
          : DEFAULT_WIFI_SETTINGS.manualDuration,
        manualExpiresIn: isExpiry(parsed.manualExpiresIn)
          ? parsed.manualExpiresIn
          : DEFAULT_WIFI_SETTINGS.manualExpiresIn,
        manualDailyLimit: isDailyLimit(parsed.manualDailyLimit)
          ? parsed.manualDailyLimit
          : DEFAULT_WIFI_SETTINGS.manualDailyLimit,
      };
    } catch {
      // fall through to legacy boolean flag
    }
  }

  const legacyFlag = await bindings.SESSIONS.get(WIFI_ENABLED_KV_KEY);
  return {
    ...DEFAULT_WIFI_SETTINGS,
    configured: true,
    enabled: legacyFlag === 'true',
  };
}

export async function saveDonaAuroraWifiSettings(
  patch: Partial<WifiCodeSettings>,
): Promise<WifiCodeSettings> {
  const bindings = workerBindings();
  const current = await getDonaAuroraWifiState();
  const next: WifiCodeSettings = {
    enabled: patch.enabled ?? current.enabled,
    purchaseDuration: isDuration(patch.purchaseDuration)
      ? patch.purchaseDuration
      : current.purchaseDuration,
    purchaseExpiresIn: isExpiry(patch.purchaseExpiresIn)
      ? patch.purchaseExpiresIn
      : current.purchaseExpiresIn,
    manualDuration: isDuration(patch.manualDuration)
      ? patch.manualDuration
      : current.manualDuration,
    manualExpiresIn: isExpiry(patch.manualExpiresIn)
      ? patch.manualExpiresIn
      : current.manualExpiresIn,
    manualDailyLimit: isDailyLimit(patch.manualDailyLimit)
      ? patch.manualDailyLimit
      : current.manualDailyLimit,
  };
  await bindings.SESSIONS.put(WIFI_CONFIG_KV_KEY, JSON.stringify(next));
  await bindings.SESSIONS.put(WIFI_ENABLED_KV_KEY, next.enabled ? 'true' : 'false');
  return next;
}

export async function requestDonaAuroraWifiCode(input: {
  purpose: WifiCodePurpose;
  actor: string;
  reference?: string;
  settings: WifiCodeSettings;
}): Promise<WifiCodeMintResult> {
  const bindings = workerBindings();
  const apiUrl = bindings.DONA_AURORA_WIFI_API_URL;
  const apiKey = bindings.DONA_AURORA_WIFI_API_KEY;
  if (!apiUrl || !apiKey) return { ok: false };

  const spec =
    input.purpose === 'pago_movil'
      ? {
          duration: input.settings.purchaseDuration,
          expiresIn: input.settings.purchaseExpiresIn,
          note: input.reference ? `Pago móvil ${input.reference}` : 'Pago móvil',
        }
      : {
          duration: input.settings.manualDuration,
          expiresIn: input.settings.manualExpiresIn,
          note: 'Caja',
        };

  const cleanActor = input.actor.trim().slice(0, 40) || 'caja';

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        duration: spec.duration,
        expiresIn: spec.expiresIn,
        createdBy: `cuadre:${cleanActor}`,
        note: spec.note,
      }),
      signal: AbortSignal.timeout(WIFI_API_TIMEOUT_MS),
    });
    if (!response.ok) return { ok: false };

    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      code?: string;
      duration?: string;
      expiresIn?: string;
      expiresAt?: string;
    } | null;

    if (!data?.ok || typeof data.code !== 'string' || data.code.trim() === '') {
      return { ok: false };
    }

    return {
      ok: true,
      code: data.code.trim(),
      duration: data.duration ?? spec.duration,
      expiresIn: data.expiresIn ?? spec.expiresIn,
      expiresAt: data.expiresAt && data.expiresAt.length > 0 ? data.expiresAt : null,
    };
  } catch {
    return { ok: false };
  }
}

export type RouterLiveStats = {
  readonly live: {
    readonly customersInStore: number;
    readonly connectedActive: number;
    readonly waitingNoCode: number;
    readonly wifiClients: number;
    readonly internetOnline: boolean;
    readonly latencyMs: number;
    readonly routerUptime: string;
  };
  readonly today: {
    readonly uniqueVisitors: number;
    readonly newVisitors: number;
    readonly returningVisitors: number;
    readonly peakConcurrent: number;
    readonly peakHourLabel: string;
    readonly avgStayMin: number;
    readonly trialsUsed: number;
  };
  readonly codes: {
    readonly totalCreated: number;
    readonly totalRedeemed: number;
    readonly totalExpiredUnused: number;
    readonly redemptionRatePct: number;
  };
};

/**
 * Fetches live footfall & code redemption stats from Doña Aurora's MikroTik
 * external `/stats` endpoint. Fail-silent with a short timeout so `/statistics`
 * never stalls if the bakery router is offline.
 */
export async function getDonaAuroraRouterLiveStats(): Promise<RouterLiveStats | null> {
  const bindings = workerBindings();
  const apiUrl = bindings.DONA_AURORA_WIFI_API_URL;
  const apiKey = bindings.DONA_AURORA_WIFI_API_KEY;
  if (!apiUrl || !apiKey) return null;

  const statsUrl = `${apiUrl.replace(/\/codes\/?$/, '/stats')}?days=7`;
  try {
    const response = await fetch(statsUrl, {
      method: 'GET',
      headers: { authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const data = (await response.json().catch(() => null)) as RouterLiveStats | null;
    if (!data?.live || !data?.today || !data?.codes) return null;
    return data;
  } catch {
    return null;
  }
}
