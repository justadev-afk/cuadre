/**
 * Ad-hoc Wi-Fi code integration exclusively for Doña Aurora (`companyId === 'donaaurora'`).
 *
 * Kept strictly isolated here so other merchants never render any Wi-Fi UI or
 * call the bakery's MikroTik API. Disabled by default via KV until explicitly
 * enabled by a platform admin on `/admin/companies/donaaurora`.
 */
import { env } from 'cloudflare:workers';
import type { Bindings } from '../../env.ts';

export const DONA_AURORA_COMPANY_ID = 'donaaurora';

const WIFI_ENABLED_KV_KEY = `wifi-codes:enabled:${DONA_AURORA_COMPANY_ID}`;
const WIFI_API_TIMEOUT_MS = 4000;

export type WifiCodePurpose = 'pago_movil' | 'manual';

export type WifiCodeState = {
  readonly configured: boolean;
  readonly enabled: boolean;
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

function workerBindings(): Bindings {
  return env as unknown as Bindings;
}

export async function getDonaAuroraWifiState(): Promise<WifiCodeState> {
  const bindings = workerBindings();
  const configured = Boolean(
    bindings.DONA_AURORA_WIFI_API_URL && bindings.DONA_AURORA_WIFI_API_KEY,
  );
  if (!configured) {
    return { configured: false, enabled: false };
  }
  const flag = await bindings.SESSIONS.get(WIFI_ENABLED_KV_KEY);
  return {
    configured: true,
    enabled: flag === 'true',
  };
}

export async function setDonaAuroraWifiEnabled(enabled: boolean): Promise<void> {
  const bindings = workerBindings();
  await bindings.SESSIONS.put(WIFI_ENABLED_KV_KEY, enabled ? 'true' : 'false');
}

export async function requestDonaAuroraWifiCode(input: {
  purpose: WifiCodePurpose;
  actor: string;
  reference?: string;
}): Promise<WifiCodeMintResult> {
  const bindings = workerBindings();
  const apiUrl = bindings.DONA_AURORA_WIFI_API_URL;
  const apiKey = bindings.DONA_AURORA_WIFI_API_KEY;
  if (!apiUrl || !apiKey) return { ok: false };

  const spec =
    input.purpose === 'pago_movil'
      ? {
          duration: '2h',
          expiresIn: '1h',
          note: input.reference ? `Pago móvil ${input.reference}` : 'Pago móvil',
        }
      : {
          duration: '30m',
          expiresIn: '10m',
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
