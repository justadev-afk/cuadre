/**
 * `POST /api/companies/wifi-toggle` — toggle for Doña Aurora's ad-hoc Wi-Fi
 * code integration (disabled by default). Accessible to platform admins and
 * Doña Aurora's own `company` owner (never cashiers or other merchants).
 */
import { z } from 'zod';

import { forbidden, jsonResponse, refusal, unauthorised } from '../../../_lib/api-guard.ts';
import { currentSession } from '../../../_lib/current-session.ts';
import {
  getDonaAuroraWifiState,
  isDonaAuroraCompany,
  setDonaAuroraWifiEnabled,
} from '../../../_lib/dona-aurora-wifi.ts';
import { isLiveSession } from '../../../_lib/session-exit.ts';

const Body = z.object({
  companyId: z.string().min(1),
  enabled: z.boolean(),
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

  const state = await getDonaAuroraWifiState();
  if (parsed.data.enabled && !state.configured) {
    return refusal(
      'Falta configurar DONA_AURORA_WIFI_API_URL y el secreto DONA_AURORA_WIFI_API_KEY en el Worker.',
    );
  }

  await setDonaAuroraWifiEnabled(parsed.data.enabled);
  return jsonResponse({ ok: true, enabled: parsed.data.enabled });
}
