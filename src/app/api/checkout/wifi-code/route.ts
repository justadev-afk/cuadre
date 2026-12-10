/**
 * `POST /api/checkout/wifi-code` — ad-hoc Wi-Fi code minting for Doña Aurora only.
 *
 * Non-blocking and fail-silent by design: if the bakery's MikroTik is offline
 * or times out after 4s, returns `{ ok: false }` so the checkout UI hides the
 * Wi-Fi section immediately without interfering with payment validation.
 *
 * Manual codes are capped per cashier per Caracas day (`manualDailyLimit`,
 * default 3); confirmed Pago Móvil codes are uncapped.
 */
import { z } from 'zod';

import { jsonResponse, requireApi, unauthorised } from '../../../_lib/api-guard.ts';
import {
  getDonaAuroraWifiState,
  getManualWifiUsageToday,
  incrementManualWifiUsageToday,
  isDonaAuroraCompany,
  recordDonaAuroraWifiCode,
  requestDonaAuroraWifiCode,
} from '../../../_lib/dona-aurora-wifi.ts';

const Body = z.object({
  purpose: z.enum(['pago_movil', 'manual']),
  reference: z.string().max(40).optional(),
});

export async function POST(request: Request): Promise<Response> {
  const guard = await requireApi('counter');
  if (!guard.ok) return guard.response;

  const { session } = guard.resolved;
  if (session.companyId === null) return unauthorised();

  if (!isDonaAuroraCompany(session.companyId)) {
    return jsonResponse({ ok: false }, 404);
  }

  const wifi = await getDonaAuroraWifiState();
  if (!wifi.enabled) {
    return jsonResponse({ ok: false }, 404);
  }

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonResponse({ ok: false }, 400);
  }

  if (parsed.data.purpose === 'manual') {
    const used = await getManualWifiUsageToday(session.userId);
    if (used >= wifi.manualDailyLimit) {
      return jsonResponse({
        ok: false,
        limitReached: true,
        used,
        limit: wifi.manualDailyLimit,
      });
    }
  }

  const actor = session.username ?? session.email ?? session.name;
  const result = await requestDonaAuroraWifiCode({
    purpose: parsed.data.purpose,
    actor,
    reference: parsed.data.reference,
    settings: wifi,
  });

  if (result.ok) {
    await recordDonaAuroraWifiCode({
      code: result.code,
      purpose: parsed.data.purpose,
      duration: result.duration,
      expiresIn: result.expiresIn,
      userId: session.userId,
      actor,
      actorName: session.name,
      reference: parsed.data.reference,
    }).catch(() => {});

    if (parsed.data.purpose === 'manual') {
      const used = await incrementManualWifiUsageToday(session.userId);
      return jsonResponse({
        ...result,
        used,
        limit: wifi.manualDailyLimit,
      });
    }
  }

  return jsonResponse(result);
}
