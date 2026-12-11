'use client';

/**
 * The statistics screen, waiting for its one batch.
 *
 * Mirrors whichever tab (`?tab=wifi` vs default Pago Móvil) is loading so the
 * tiles, headings, and tables land at their final heights without jumping.
 */
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Card } from '@/components/ui/card.tsx';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs.tsx';
import { ContentLayout } from '../../_components/content-layout.tsx';
import { SkeletonTable } from '../../_components/skeleton.tsx';
import { StatCard } from '../../_components/stat-card.tsx';
import { WifiTabSkeleton } from './wifi-skeleton.tsx';

function PaymentsSkeleton() {
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <StatCard skeleton kicker="Cobrado" />
        <StatCard skeleton kicker="Ticket promedio" />
        <StatCard skeleton kicker="Promedio por día" />
        <StatCard skeleton kicker="Mejor día" />
      </div>

      <Card className="h-[214px] sk-mask">
        <span data-sk="line" className="block h-full [--sk-h:100%] [--sk-w:100%]" />
      </Card>
      <Card className="h-[214px] sk-mask">
        <span data-sk="line" className="block h-full [--sk-h:100%] [--sk-w:100%]" />
      </Card>

      <Card className="overflow-hidden p-0">
        <SkeletonTable columns={['1.4fr', '0.5fr', '0.8fr', '1.2fr']} rows={4} />
      </Card>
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
    <ContentLayout title="Estadísticas">
      <Suspense fallback={<PaymentsSkeleton />}>
        <TabAwareSkeleton />
      </Suspense>
    </ContentLayout>
  );
}
