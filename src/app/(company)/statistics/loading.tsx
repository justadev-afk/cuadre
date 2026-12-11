'use client';

/**
 * The statistics screen, waiting for its one batch.
 *
 * Mirrors whichever tab (`?tab=wifi` vs default Pago Móvil) is loading — including
 * the subtitle line under the title, the range filter controls on the right, the
 * full-width tab strip, section headings, cards, and tables — so nothing jumps
 * when the real data lands.
 */
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Card } from '@/components/ui/card.tsx';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs.tsx';
import { ContentLayout } from '../../_components/content-layout.tsx';
import { SkeletonTable } from '../../_components/skeleton.tsx';
import { StatCard } from '../../_components/stat-card.tsx';
import { WifiTabSkeleton } from './wifi-skeleton.tsx';

const SK = 'animate-[sk_0.85s_ease-in-out_infinite] bg-[var(--color-neutral-800)]';

function SubtitleSkeleton() {
  return <span className={`inline-block h-[13px] w-64 max-w-full rounded-sm align-middle ${SK}`} />;
}

function RangeActionsSkeleton() {
  return (
    <div className="flex items-center gap-2">
      <div className={`h-9 w-[190px] rounded-md ${SK}`} />
      <div className={`size-9 rounded-md ${SK}`} />
    </div>
  );
}

function PaymentsSkeleton() {
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <StatCard skeleton kicker="Cobrado" />
        <StatCard skeleton kicker="Ticket promedio" />
        <StatCard skeleton kicker="Promedio por día" />
        <StatCard skeleton kicker="Mejor día" />
      </div>

      <section className="flex flex-col gap-2">
        <h6 className="m-0 text-primary">Cobrado por día</h6>
        <Card className="h-[214px] sk-mask">
          <span data-sk="line" className="block h-full [--sk-h:100%] [--sk-w:100%]" />
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h6 className="m-0 text-primary">A qué hora cobras</h6>
          <span className="text-xs text-muted-foreground">
            Hora de Caracas, sumando todos los días del período
          </span>
        </div>
        <Card className="h-[214px] sk-mask">
          <span data-sk="line" className="block h-full [--sk-h:100%] [--sk-w:100%]" />
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h6 className="m-0 text-primary">Quién cobra</h6>
        <Card className="overflow-hidden p-0">
          <SkeletonTable columns={['1.4fr', '0.5fr', '0.8fr', '1.2fr']} rows={4} />
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h6 className="m-0 text-primary">De qué banco pagan</h6>
        <Card className="overflow-hidden p-0">
          <SkeletonTable columns={['1.4fr', '0.5fr', '0.8fr', '1.2fr']} rows={4} />
        </Card>
      </section>
    </>
  );
}

function WifiFullSkeleton() {
  return (
    <>
      <Tabs value="wifi" className="w-full">
        <TabsList>
          <TabsTrigger value="payments" disabled>
            Pago Móvil
          </TabsTrigger>
          <TabsTrigger value="wifi" disabled>
            Wi-Fi y Router
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <WifiTabSkeleton />
    </>
  );
}

function TabAwareSkeleton() {
  const searchParams = useSearchParams();
  return searchParams.get('tab') === 'wifi' ? <WifiFullSkeleton /> : <PaymentsSkeleton />;
}

export default function Loading() {
  return (
    <ContentLayout
      title="Estadísticas"
      subtitle={<SubtitleSkeleton />}
      actions={<RangeActionsSkeleton />}
    >
      <Suspense fallback={<PaymentsSkeleton />}>
        <TabAwareSkeleton />
      </Suspense>
    </ContentLayout>
  );
}
