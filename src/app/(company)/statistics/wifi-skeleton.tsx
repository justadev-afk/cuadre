import { Card } from '@/components/ui/card.tsx';
import { SkeletonLine, SkeletonTable } from '../../_components/skeleton.tsx';
import { StatCard } from '../../_components/stat-card.tsx';

/**
 * Exact skeleton mirror of `WifiCodesStatsSection` — used both in `loading.tsx`
 * (cold load on `?tab=wifi`) and as the `<Suspense>` fallback when streaming
 * live router stats after switching to the Wi-Fi tab.
 */
export function WifiTabSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h6 className="m-0 text-primary">Router Wi-Fi en vivo</h6>
          <SkeletonLine width="160px" height={12} />
        </div>
        <div className="flex flex-wrap gap-3">
          <StatCard skeleton kicker="En la panadería ahora" />
          <StatCard skeleton kicker="Visitantes Wi-Fi hoy" />
          <StatCard skeleton kicker="Estadía promedio" />
          <StatCard skeleton kicker="Canje de códigos" />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h6 className="m-0 text-primary">Códigos Wi-Fi generados en caja</h6>
          <SkeletonLine width="190px" height={12} />
        </div>
        <div className="flex flex-wrap gap-3">
          <StatCard skeleton kicker="Total acumulado" />
          <StatCard skeleton kicker="Por Pago Móvil" />
          <StatCard skeleton kicker="Manuales en caja" />
        </div>

        <Card className="overflow-hidden p-0">
          <SkeletonTable columns={['1.5fr', '0.6fr', '0.6fr', '0.6fr', '0.9fr']} rows={3} />
        </Card>

        <Card className="overflow-hidden p-0">
          <SkeletonTable columns={['0.7fr', '1fr', '0.9fr', '1fr', '0.9fr']} rows={5} />
        </Card>
      </section>
    </div>
  );
}
