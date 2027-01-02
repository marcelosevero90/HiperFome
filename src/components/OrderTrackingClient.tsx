'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ChefHat,
  Bike,
  PackageCheck,
  XCircle,
  MessageCircle,
  RefreshCw,
  ArrowLeft,
  Copy,
  Check,
  Globe,
} from 'lucide-react';
import { HiperFomeLogo } from './HiperFomeLogo';
import { OrderStatusBadge } from './StatusBadge';
import { formatCentsBRL, formatDateTimeBR } from '@/lib/validators';
import { ORDER_STATUS_META, type OrderItemSnapshot } from '@/lib/whatsapp-messages';
import {
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  COMPANY_NAME,
  COMPANY_WEBSITE_URL,
} from '@/lib/support';

interface TrackingData {
  order: {
    id: string;
    orderNumber: number;
    publicToken: string;
    status: string;
    deliveryType: string;
    scheduledFor: string | null;
    customerName: string;
    customerWhatsapp: string;
    addressStreet: string | null;
    addressNumber: string | null;
    addressComplement: string | null;
    addressNeighborhood: string | null;
    addressReference: string | null;
    paymentMethod: string;
    paymentDetail: string | null;
    changeForCents: number | null;
    items: OrderItemSnapshot[];
    notes: string | null;
    couponCode: string | null;
    subtotalCents: number;
    discountCents: number;
    deliveryFeeCents: number;
    totalCents: number;
    cancelReason: string | null;
    createdAt: string;
    updatedAt: string;
  };
  store: {
    slug: string;
    name: string;
    whatsapp: string;
    logoUrl: string | null;
    street: string | null;
    number: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    pixKey: string | null;
    pixHolder: string | null;
    pixKeyType: string | null;
  } | null;
  whatsappStoreUrl: string | null;
}

const STEPS = [
  { key: 'pending', label: 'Recebido', icon: Clock },
  { key: 'accepted', label: 'Confirmado', icon: CheckCircle2 },
  { key: 'preparing', label: 'Em preparo', icon: ChefHat },
  { key: 'out_for_delivery', label: 'Saiu / Pronto', icon: Bike },
  { key: 'delivered', label: 'Concluído', icon: PackageCheck },
];

export function OrderTrackingClient({ token }: { token: string }) {
  const [data, setData] = useState<TrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedPix, setCopiedPix] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/orders/${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Pedido não encontrado.');
        return;
      }
      setData(json);
      setError('');
    } catch {
      setError('Falha ao atualizar status.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadOrder();
    const timer = window.setInterval(loadOrder, 15000);
    return () => window.clearInterval(timer);
  }, [loadOrder]);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F4F4F4] p-6">
        <p className="text-sm font-semibold text-[#555]">Carregando pedido...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#F4F4F4] p-6 text-center space-y-4">
        <HiperFomeLogo variant="full" />
        <p className="text-base font-bold text-[#D93829]">{error || 'Pedido não encontrado.'}</p>
        <Link href="/" className="btn-hf-secondary">
          Ir para o início
        </Link>
      </div>
    );
  }

  const { order, store, whatsappStoreUrl } = data;
  const currentStep = ORDER_STATUS_META[order.status]?.step ?? 0;

  return (
    <div className="min-h-dvh bg-[#F4F4F4] pb-12">
      <header className="bg-[#EAB32B] border-b border-[#D49D1A] sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          {store ? (
            <Link
              href={`/loja/${store.slug}`}
              className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#1A1A1A]"
            >
              <ArrowLeft className="w-4 h-4" />
              {store.name}
            </Link>
          ) : (
            <HiperFomeLogo variant="compact" />
          )}
          <button
            type="button"
            onClick={loadOrder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/90 text-xs font-bold text-[#1A1A1A] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Atualizar
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-4">
        <div className="hf-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#777] uppercase">Acompanhamento</p>
              <h1 className="text-2xl font-black text-[#1A1A1A]">
                Pedido #{order.orderNumber}
              </h1>
              <p className="text-xs text-[#666]">{formatDateTimeBR(order.createdAt)}</p>
            </div>
            <OrderStatusBadge status={order.status} />
          </div>

          {order.status === 'cancelled' ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
              <XCircle className="w-6 h-6 text-[#D93829] shrink-0" />
              <div>
                <p className="font-bold text-[#D93829]">Pedido cancelado</p>
                {order.cancelReason && (
                  <p className="text-sm text-[#555] mt-0.5">{order.cancelReason}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-5 gap-1.5 pt-2">
              {STEPS.map((st, idx) => {
                const Icon = st.icon;
                const active = idx <= currentStep;
                return (
                  <div key={st.key} className="flex flex-col items-center text-center gap-1.5">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition ${
                        active
                          ? 'bg-[#D93829] border-[#D93829] text-white'
                          : 'bg-[#F5F5F5] border-[#DDD] text-[#AAA]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`text-[10px] sm:text-xs font-bold leading-tight ${
                        active ? 'text-[#1A1A1A]' : 'text-[#999]'
                      }`}
                    >
                      {st.key === 'out_for_delivery' && order.deliveryType === 'pickup'
                        ? 'Pronto'
                        : st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {whatsappStoreUrl && (
            <a
              href={whatsappStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold text-sm"
            >
              <MessageCircle className="w-5 h-5" />
              Falar com a loja no WhatsApp
            </a>
          )}
        </div>

        {order.paymentMethod === 'pix' && store?.pixKey && (
          <div className="hf-card p-5 space-y-2 border-l-4 border-l-emerald-600">
            <p className="text-sm font-black text-[#1A1A1A]">
              Chave Pix da loja ({store.pixKeyType || 'Pix'})
            </p>
            <p className="text-xs text-[#666]">
              Titular: <strong>{store.pixHolder || store.name}</strong> — envie o comprovante pelo WhatsApp da loja.
            </p>
            <div className="flex gap-2 items-center">
              <code className="flex-1 px-3 py-2 rounded-lg bg-[#F5F5F5] text-xs font-mono break-all">
                {store.pixKey}
              </code>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(store.pixKey!);
                    setCopiedPix(true);
                    window.setTimeout(() => setCopiedPix(false), 2500);
                  } catch {
                    // ignore
                  }
                }}
                className="btn-hf-secondary shrink-0 px-3 text-xs"
              >
                {copiedPix ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copiedPix ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>
        )}

        <div className="hf-card p-5 space-y-3">
          <h2 className="text-sm font-black uppercase text-[#555]">Itens do pedido</h2>
          <ul className="divide-y divide-[#EFEFEF]">
            {order.items.map((item, i) => (
              <li key={i} className="py-2.5 flex justify-between gap-3 text-sm">
                <div>
                  <p className="font-bold text-[#1A1A1A]">
                    {item.qty}x {item.name}
                  </p>
                  {item.options?.map((opt, oi) => (
                    <p key={oi} className="text-xs text-[#666]">
                      + {opt.qty > 1 ? `${opt.qty}x ` : ''}
                      {opt.itemName}
                    </p>
                  ))}
                  {item.notes && (
                    <p className="text-xs text-[#D93829] italic">Obs: {item.notes}</p>
                  )}
                </div>
                <span className="font-bold tabular shrink-0">
                  {formatCentsBRL(item.lineTotalCents)}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-t border-[#E6E6E6] pt-3 space-y-1 text-sm">
            <div className="flex justify-between text-[#555]">
              <span>Subtotal</span>
              <span className="tabular">{formatCentsBRL(order.subtotalCents)}</span>
            </div>
            {order.discountCents > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Desconto {order.couponCode ? `(${order.couponCode})` : ''}</span>
                <span className="tabular">-{formatCentsBRL(order.discountCents)}</span>
              </div>
            )}
            {order.deliveryType === 'delivery' && (
              <div className="flex justify-between text-[#555]">
                <span>Taxa de entrega</span>
                <span className="tabular">{formatCentsBRL(order.deliveryFeeCents)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-black text-[#D93829] pt-1">
              <span>Total</span>
              <span className="tabular">{formatCentsBRL(order.totalCents)}</span>
            </div>
          </div>

          <div className="border-t border-[#EFEFEF] pt-3 text-xs text-[#555] space-y-1">
            <p>
              <strong>Entrega:</strong>{' '}
              {order.deliveryType === 'pickup'
                ? 'Retirada no local'
                : `${order.addressStreet ?? ''}, ${order.addressNumber ?? ''} ${
                    order.addressComplement ?? ''
                  } - ${order.addressNeighborhood ?? ''}`}
            </p>
            {order.scheduledFor && (
              <p>
                <strong>Agendado:</strong> {order.scheduledFor}
              </p>
            )}
            <p>
              <strong>Pagamento:</strong>{' '}
              {order.paymentMethod === 'cash'
                ? 'Dinheiro'
                : order.paymentMethod === 'pix'
                ? 'Pix'
                : 'Cartão'}
              {order.paymentDetail ? ` (${order.paymentDetail})` : ''}
              {order.changeForCents
                ? ` — Troco para ${formatCentsBRL(order.changeForCents)}`
                : ''}
            </p>
          </div>
        </div>

        <p className="text-center text-xs text-[#777]">
          Esta página atualiza automaticamente a cada 15 segundos.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
          <a
            href={SUPPORT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-[#128C7E] hover:underline"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Suporte Hiper Fome: {SUPPORT_WHATSAPP_DISPLAY}
          </a>
          <span className="text-[#CCC]">•</span>
          <a
            href={COMPANY_WEBSITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-[#444] hover:text-[#D93829] hover:underline"
          >
            <Globe className="w-3.5 h-3.5" />
            {COMPANY_NAME}
          </a>
        </div>
      </main>
    </div>
  );
}
