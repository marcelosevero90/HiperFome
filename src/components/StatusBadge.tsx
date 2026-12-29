'use client';

import { ORDER_STATUS_META } from '@/lib/whatsapp-messages';

export function OrderStatusBadge({ status }: { status: string }) {
  const meta = ORDER_STATUS_META[status] ?? {
    label: status,
    shortLabel: status,
    colorClass: 'bg-gray-100 text-gray-800 border-gray-300',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap ${meta.colorClass}`}
    >
      {meta.shortLabel}
    </span>
  );
}

export function SubscriptionStatusBadge({
  status,
  expired,
}: {
  status: string | null | undefined;
  expired?: boolean;
}) {
  if (!status || expired) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-300">
        Inativa
      </span>
    );
  }
  if (status === 'trial') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
        Teste grátis
      </span>
    );
  }
  if (status === 'active') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
        Ativa
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-700 border border-gray-300">
      {status}
    </span>
  );
}
