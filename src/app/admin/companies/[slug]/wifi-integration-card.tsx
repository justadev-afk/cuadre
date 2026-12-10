'use client';

/**
 * Admin toggle card for Doña Aurora's ad-hoc Wi-Fi code integration.
 * Rendered exclusively on `/admin/companies/donaaurora`.
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge.tsx';
import { Button } from '@/components/ui/button.tsx';
import { Card } from '@/components/ui/card.tsx';
import { Icon } from '../../../_components/icon.tsx';
import { ButtonSpinner } from '../../../_components/skeleton.tsx';
import { API } from '../../../_lib/endpoints.ts';

export function WifiIntegrationCard({
  companyId,
  configured,
  initialEnabled,
}: {
  companyId: string;
  configured: boolean;
  initialEnabled: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(): Promise<void> {
    setBusy(true);
    setError(null);
    const next = !enabled;
    try {
      const response = await fetch(API.companiesWifiToggle, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ companyId, enabled: next }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        enabled?: boolean;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? 'No se pudo actualizar la configuración de Wi-Fi.');
        return;
      }
      setEnabled(Boolean(data.enabled));
      router.refresh();
    } catch {
      setError('Error de red al guardar el cambio.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-sidebar text-primary">
            <Icon name="broadcast" />
          </span>
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-heading text-[15px]">Códigos Wi-Fi en caja</span>
              <Badge variant={enabled ? 'accent' : 'neutral'}>
                {enabled ? 'Activado' : 'Desactivado'}
              </Badge>
            </div>
            <span className="text-xs text-muted-foreground">
              Pago móvil confirmado: genera código de 2h (1h para activar) sin bloquear la
              validación. Botón en caja: 30m (10m para activar).
            </span>
            {!configured && (
              <span className="text-xs text-destructive">
                Falta configurar el secreto DONA_AURORA_WIFI_API_KEY en el Worker.
              </span>
            )}
            {error && <span className="text-xs text-destructive">{error}</span>}
          </div>
        </div>

        <Button
          type="button"
          variant={enabled ? 'secondary' : 'default'}
          size="sm"
          disabled={busy || (!enabled && !configured)}
          onClick={() => void toggle()}
        >
          {busy ? <ButtonSpinner /> : <Icon name="power" />}
          {enabled ? 'Desactivar' : 'Activar'}
        </Button>
      </div>
    </Card>
  );
}
