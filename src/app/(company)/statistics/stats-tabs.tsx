'use client';

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs.tsx';
import { useQueryFilter } from '../../_lib/query-filter.tsx';

export type StatsTab = 'payments' | 'wifi';

/**
 * URL-backed tab switcher between Pago Móvil validations and Wi-Fi/Router stats.
 * Kept strictly lazy: switching to `wifi` triggers the router `/stats` fetch
 * only when the user actually asks for it, so Pago Móvil stats never hit the router.
 */
export function StatsTabs({ active }: { readonly active: StatsTab }) {
  const { setAll, pending } = useQueryFilter();

  return (
    <Tabs
      value={active}
      onValueChange={(next) => {
        if (next === active) return;
        setAll({ tab: next === 'payments' ? null : next });
      }}
      className="w-full max-w-xs"
    >
      <TabsList>
        <TabsTrigger value="payments" disabled={pending}>
          Pago Móvil
        </TabsTrigger>
        <TabsTrigger value="wifi" disabled={pending}>
          Wi-Fi y Router
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
