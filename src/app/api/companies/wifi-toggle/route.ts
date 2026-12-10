/**
 * `POST /api/companies/wifi-toggle` — toggle and settings for Doña Aurora's
 * ad-hoc Wi-Fi code integration (disabled by default). Accessible to platform
 * admins and Doña Aurora's own `company` owner (never cashiers or other merchants).
 */
import { z } from 'zod';

import { forbidden, jsonResponse, refusal, unauthorised } from '../../../_lib/api-guard.ts';
import { currentSession } from '../../../_lib/current-session.ts';
import {
  getDonaAuroraWifiState,
  isDonaAuroraCompany,
  saveDonaAuroraWifiSettings,
  WIFI_DURATION_OPTIONS,
  WIFI_EXPIRY_OPTIONS,
} from '../../../_lib/dona-aurora-wifi.ts';
import { isLiveSession } from '../../../_lib/session-exit.ts';

const Body = z.object({
  companyId: z.string().min(1),
  enabled: z.boolean().optional(),
  purchaseDuration: z.enum(WIFI_DURATION_OPTIONS).optional(),
  purchaseExpiresIn: z.enum(WIFI_EXPIRY_OPTIONS).optional(),
  manualDuration: z.enum(WIFI_DURATION_OPTIONS).optional(),
  manualExpiresIn: z.enum(WIFI_EXPIRY_OPTIONS).optional(),
  manualDailyLimit: z.number().int().min(1).max(50).optional(),
});

export async function POST(request: Request): Promise<Response> {
  const resolution = await currentSession();
  if (!isLiveSession(resolution)) return unauthorised();

  const { session } = resolution.active;
  const isAllowed =
    session.role === 'admin' ||
    (session.role === 'company' && isDonaAuroraCompany(session.companyId));
  if (!isAllowed) return forbidden();

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isDonaAuroraCompany(parsed.data.companyId)) {
    return jsonResponse({ ok: false, error: 'Integración no disponible para esta empresa.' }, 404);
  }

  const current = await getDonaAuroraWifiState();
  const nextEnabled = parsed.data.enabled ?? current.enabled;
  if (nextEnabled && !current.configured) {
    return refusal(
      'Falta configurar DONA_AURORA_WIFI_API_URL y el secreto DONA_AURORA_WIFI_API_KEY en el Worker.',
    );
  }

  const saved = await saveDonaAuroraWifiSettings({
    enabled: parsed.data.enabled,
    purchaseDuration: parsed.data.purchaseDuration,
    purchaseExpiresIn: parsed.data.purchaseExpiresIn,
    manualDuration: parsed.data.manualDuration,
    manualExpiresIn: parsed.data.manualExpiresIn,
    manualDailyLimit: parsed.data.manualDailyLimit,
  });

  return jsonResponse({ ok: true, settings: saved });
}
