'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Search, ClipboardList, ExternalLink, MessageCircle } from 'lucide-react';
import { HiperFomeLogo } from '@/components/HiperFomeLogo';
import { OrderStatusBadge } from '@/components/StatusBadge';
import { formatCentsBRL, formatDateTimeBR } from '@/lib/validators';
import { SUPPORT_WHATSAPP_DISPLAY, SUPPORT_WHATSAPP_URL } from '@/lib/support';

interface OrderSummary {
  id?: string;
  orderNumber: number;
  publicToken: string;
  status: string;
  totalCents: number;
  createdAt: string;
  storeName: string;
  storeSlug: string;
}

export default function MeusPedidosPage() {
  const [phone, setPhone] = useState('');
  const [localOrders, setLocalOrders] = useState<OrderSummary[]>([]);
  const [searchedOrders, setSearchedOrders] = useState<OrderSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem('hiperfome_recent_orders');
      if (raw) {
        const list = JSON.parse(raw) as OrderSummary[];
        if (Array.isArray(list)) setLocalOrders(list);
      }
    } catch {
      // ignore
    }
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(
        `/api/public/orders/lookup?phone=${encodeURIComponent(phone)}`
      );
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao buscar pedidos.');
        return;
      }
      setSearchedOrders(d.orders ?? []);
    } catch {
      setError('Falha ao buscar pedidos.');
    } finally {
      setLoading(false);
    }
  }

  const list = searchedOrders ?? localOrders;

  return (
    <div className="min-h-dvh bg-[#F4F4F4]">
      <header className="bg-[#EAB32B] border-b border-[#D49D1A] sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-bold">
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </Link>
          <HiperFomeLogo variant="compact" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        <div className="hf-card p-5 space-y-3">
          <h1 className="text-xl font-black text-[#1A1A1A]">Meus Pedidos</h1>
          <p className="text-xs text-[#666]">
            Consulte seus pedidos recentes deste navegador ou digite seu WhatsApp com DDD.
          </p>
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="tel"
              className="hf-input"
              placeholder="(49) 99999-9999"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <button type="submit" disabled={loading} className="btn-hf-primary shrink-0 px-4">
              <Search className="w-4 h-4" />
              Buscar
            </button>
          </form>
          {error && <p className="text-xs text-[#D93829]">{error}</p>}
        </div>

        {list.length === 0 ? (
          <div className="hf-card p-8 text-center space-y-2">
            <ClipboardList className="w-10 h-10 text-[#CCC] mx-auto" />
            <p className="text-sm font-bold text-[#555]">Nenhum pedido encontrado.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {list.map((o) => (
              <Link
                key={o.publicToken}
                href={`/pedido/${o.publicToken}`}
                className="hf-card p-4 flex items-center justify-between gap-3 hover:border-[#EAB32B] transition"
              >
                <div>
                  <p className="text-xs font-bold text-[#D93829]">{o.storeName}</p>
                  <p className="font-black text-[#1A1A1A]">Pedido #{o.orderNumber}</p>
                  <p className="text-xs text-[#666]">{formatDateTimeBR(o.createdAt)}</p>
                </div>
                <div className="text-right space-y-1">
                  <OrderStatusBadge status={o.status} />
                  <p className="font-extrabold text-sm tabular">
                    {formatCentsBRL(o.totalCents)}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#666]">
                    Acompanhar <ExternalLink className="w-3 h-3" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
        <p className="text-center text-xs pt-2">
          <a
            href={SUPPORT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-[#128C7E] hover:underline"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Suporte Hiper Fome: {SUPPORT_WHATSAPP_DISPLAY}
          </a>
        </p>
      </main>
    </div>
  );
}
