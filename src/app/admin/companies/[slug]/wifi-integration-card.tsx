'use client';

/**
 * Toggle + expandable configuration card for Doña Aurora's ad-hoc Wi-Fi code
 * integration. Rendered exclusively for `donaaurora` on `/profile` and
 * `/admin/companies/donaaurora`.
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge.tsx';
import { Button } from '@/components/ui/button.tsx';
import { Card } from '@/components/ui/card.tsx';
import { Label } from '@/components/ui/label.tsx';
import { Icon } from '../../../_components/icon.tsx';
import { ButtonSpinner } from '../../../_components/skeleton.tsx';
import type { WifiCodeState, WifiDuration, WifiExpiry } from '../../../_lib/dona-aurora-wifi.ts';
import { API } from '../../../_lib/endpoints.ts';

const DURATION_CHOICES: readonly { value: WifiDuration; label: string }[] = [
  { value: '30m', label: '30 minutos' },
  { value: '1h', label: '1 hora' },
  { value: '2h', label: '2 horas' },
  { value: '4h', label: '4 horas' },
  { value: '1d', label: '24 horas' },
];

const EXPIRY_CHOICES: readonly { value: WifiExpiry; label: string }[] = [
  { value: '10m', label: '10 minutos' },
  { value: '15m', label: '15 minutos' },
  { value: '30m', label: '30 minutos' },
  { value: '1h', label: '1 hora' },
  { value: '24h', label: '24 horas' },
  { value: 'never', label: 'Sin vencimiento' },
];

const SELECT_CLASS =
  'h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm text-foreground outline-none transition-colors focus:border-primary';

export function WifiIntegrationCard({
  companyId,
  initialState,
}: {
  companyId: string;
  initialState: WifiCodeState;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialState.enabled);
  const [purchaseDuration, setPurchaseDuration] = useState<WifiDuration>(
    initialState.purchaseDuration,
  );
  const [purchaseExpiresIn, setPurchaseExpiresIn] = useState<WifiExpiry>(
    initialState.purchaseExpiresIn,
  );
  const [manualDuration, setManualDuration] = useState<WifiDuration>(initialState.manualDuration);
  const [manualExpiresIn, setManualExpiresIn] = useState<WifiExpiry>(initialState.manualExpiresIn);
  const [manualDailyLimit, setManualDailyLimit] = useState<number>(initialState.manualDailyLimit);
  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function persist(patch: {
    enabled?: boolean;
    purchaseDuration?: WifiDuration;
    purchaseExpiresIn?: WifiExpiry;
    manualDuration?: WifiDuration;
    manualExpiresIn?: WifiExpiry;
    manualDailyLimit?: number;
  }): Promise<boolean> {
    setBusy(true);
    setError(null);
    setSavedMsg(null);
    try {
      const response = await fetch(API.companiesWifiToggle, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ companyId, ...patch }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        settings?: WifiCodeState;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.settings) {
        setError(data?.error ?? 'No se pudo actualizar la configuración de Wi-Fi.');
        return false;
      }
      setEnabled(data.settings.enabled);
      setPurchaseDuration(data.settings.purchaseDuration);
      setPurchaseExpiresIn(data.settings.purchaseExpiresIn);
      setManualDuration(data.settings.manualDuration);
      setManualExpiresIn(data.settings.manualExpiresIn);
      setManualDailyLimit(data.settings.manualDailyLimit);
      router.refresh();
      return true;
    } catch {
      setError('Error de red al guardar el cambio.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(): Promise<void> {
    const next = !enabled;
    const ok = await persist({ enabled: next });
    if (ok) {
      setSavedMsg(next ? 'Códigos Wi-Fi activados.' : 'Códigos Wi-Fi desactivados.');
    }
  }

  async function handleSaveOptions(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    const ok = await persist({
      enabled,
      purchaseDuration,
      purchaseExpiresIn,
      manualDuration,
      manualExpiresIn,
      manualDailyLimit,
    });
    if (ok) {
      setSavedMsg('Duraciones guardadas.');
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
              Genera códigos Wi-Fi de 6 caracteres sin bloquear validaciones. Si el router no
              responde, desaparece al instante.
            </span>
            {!initialState.configured && (
              <span className="text-xs text-destructive">
                Falta configurar el secreto DONA_AURORA_WIFI_API_KEY en el Worker.
              </span>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant={enabled ? 'secondary' : 'default'}
          size="sm"
          disabled={busy || (!enabled && !initialState.configured)}
          onClick={() => void handleToggle()}
        >
          {busy ? <ButtonSpinner /> : <Icon name="power" />}
          {enabled ? 'Desactivar' : 'Activar'}
        </Button>
      </div>

      {enabled && (
        <form
          onSubmit={(e) => void handleSaveOptions(e)}
          className="mt-4 flex flex-col gap-4 border-t border-border pt-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-sidebar/60 p-3.5">
              <div>
                <div className="font-heading text-[13px]">Código por compra (Pago móvil)</div>
                <span className="text-[11px] text-muted-foreground">
                  Se genera automáticamente al confirmar un pago móvil.
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="wifi-purchase-dur" className="text-xs">
                    Duración
                  </Label>
                  <select
                    id="wifi-purchase-dur"
                    className={SELECT_CLASS}
                    value={purchaseDuration}
                    onChange={(e) => setPurchaseDuration(e.target.value as WifiDuration)}
                  >
                    {DURATION_CHOICES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="wifi-purchase-exp" className="text-xs">
                    Tiempo para usar
                  </Label>
                  <select
                    id="wifi-purchase-exp"
                    className={SELECT_CLASS}
                    value={purchaseExpiresIn}
                    onChange={(e) => setPurchaseExpiresIn(e.target.value as WifiExpiry)}
                  >
                    {EXPIRY_CHOICES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-sidebar/60 p-3.5">
              <div>
                <div className="font-heading text-[13px]">Código manual en caja</div>
                <span className="text-[11px] text-muted-foreground">
                  Al pulsar el botón «Código Wi-Fi» en el checkout.
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="wifi-manual-dur" className="text-xs">
                    Duración
                  </Label>
                  <select
                    id="wifi-manual-dur"
                    className={SELECT_CLASS}
                    value={manualDuration}
                    onChange={(e) => setManualDuration(e.target.value as WifiDuration)}
                  >
                    {DURATION_CHOICES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="wifi-manual-exp" className="text-xs">
                    Tiempo para usar
                  </Label>
                  <select
                    id="wifi-manual-exp"
                    className={SELECT_CLASS}
                    value={manualExpiresIn}
                    onChange={(e) => setManualExpiresIn(e.target.value as WifiExpiry)}
                  >
                    {EXPIRY_CHOICES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <Label htmlFor="wifi-manual-limit" className="text-xs text-muted-foreground">
                  Máx. códigos manuales diarios por caja
                </Label>
                <input
                  id="wifi-manual-limit"
                  type="number"
                  min={1}
                  max={50}
                  value={manualDailyLimit}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(n)) setManualDailyLimit(Math.max(1, Math.min(50, n)));
                  }}
                  className="h-8 w-20 rounded-md border border-input bg-background px-2 text-center text-sm tabular-nums text-foreground outline-none focus:border-primary"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              {error && <span className="text-destructive">{error}</span>}
              {!error && savedMsg && <span className="text-primary">{savedMsg}</span>}
            </div>
            <Button type="submit" size="sm" disabled={busy}>
              {busy && <ButtonSpinner />}
              Guardar opciones
            </Button>
          </div>
        </form>
      )}

      {!enabled && (error || savedMsg) && (
        <div className="mt-2 text-xs">
          {error && <span className="text-destructive">{error}</span>}
          {!error && savedMsg && <span className="text-muted-foreground">{savedMsg}</span>}
        </div>
      )}
    </Card>
  );
}
