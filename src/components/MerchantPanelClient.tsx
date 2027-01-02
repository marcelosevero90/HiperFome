'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ClipboardList,
  UtensilsCrossed,
  MapPin,
  Settings,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  MessageCircle,
  Plus,
  Trash2,
  Printer,
  RefreshCw,
  Shield,
  CreditCard,
  Edit3,
  Bot,
  Globe,
} from 'lucide-react';
import { HiperFomeLogo } from './HiperFomeLogo';
import { OrderStatusBadge, SubscriptionStatusBadge } from './StatusBadge';
import { NativeDialog } from './NativeDialog';
import { ImageUploader } from './ImageUploader';
import { AiAssistantWidget } from './AiAssistantWidget';
import { formatCentsBRL, formatDateTimeBR, formatDateBR } from '@/lib/validators';
import { parseHours, parsePaymentMethods, type DayHour } from '@/lib/store-hours';
import { ORDER_STATUS_META, type OrderItemSnapshot } from '@/lib/whatsapp-messages';
import {
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  COMPANY_NAME,
  COMPANY_WEBSITE_URL,
  COMPANY_WEBSITE_LABEL,
} from '@/lib/support';

interface OrderRow {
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
  createdAt: string;
}

interface CategoryRow {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
}

interface OptionGroupDraft {
  name: string;
  minSelect: number;
  maxSelect: number;
  required: boolean;
  items: Array<{ name: string; priceCents: number; available: boolean }>;
}

interface ProductRow {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  priceCents: number;
  promoPriceCents: number | null;
  imageUrl: string | null;
  badge: string | null;
  available: boolean;
  optionGroups: OptionGroupDraft[];
}

interface ZoneRow {
  id: string;
  neighborhood: string;
  feeCents: number;
  etaMin: number | null;
}

interface CouponRow {
  id: string;
  code: string;
  discountType: string;
  discountValue: number;
  minOrderCents: number;
  usedCount: number;
  active: boolean;
}

interface StoreRow {
  id: string;
  slug: string;
  name: string;
  segment: string;
  description: string | null;
  cnpjCpf: string | null;
  whatsapp: string;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  isOpenOverride: string;
  deliveryTimeMin: number;
  deliveryTimeMax: number;
  pickupTimeMin: number;
  minOrderCents: number;
  acceptsDelivery: boolean;
  acceptsPickup: boolean;
  acceptsScheduling: boolean;
  hoursJson: string;
  paymentMethodsJson: string;
  pixKeyType: string | null;
  pixKey: string | null;
  pixHolder: string | null;
  publishedInMarketplace: boolean;
  statusNotifyMode: string;
}

export function MerchantPanelClient({
  initialStore,
  initialSubscription,
  isSubscriptionExpired,
  isSuperAdmin,
  userName,
}: {
  initialStore: StoreRow;
  initialSubscription: {
    status: string;
    planName: string;
    currentPeriodEnd: string;
  } | null;
  isSubscriptionExpired: boolean;
  isSuperAdmin: boolean;
  userName: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'orders' | 'menu' | 'delivery' | 'store'>('orders');
  const [store, setStore] = useState<StoreRow>(initialStore);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [orderFilter, setOrderFilter] = useState('all');
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string | null>(null);
  const [whatsappPrompt, setWhatsappPrompt] = useState<{
    orderNumber: number;
    customerName: string;
    statusLabel: string;
    url: string;
  } | null>(null);
  const [printOrder, setPrintOrder] = useState<OrderRow | null>(null);

  // Form nova categoria
  const [newCatName, setNewCatName] = useState('');
  // Form produto modal
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodForm, setProdForm] = useState({
    categoryId: '',
    name: '',
    description: '',
    priceReais: '',
    promoReais: '',
    imageUrl: '',
    badge: '',
    available: true,
    optionGroups: [] as OptionGroupDraft[],
  });

  // Form zona e cupom
  const [newZone, setNewZone] = useState({ neighborhood: '', feeReais: '5,00' });
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    discountType: 'percent',
    discountValue: '10',
    minOrderReais: '0',
  });

  // Form loja
  const [hours, setHours] = useState<DayHour[]>(() => parseHours(initialStore.hoursJson));
  const [payCfg, setPayCfg] = useState(() => parsePaymentMethods(initialStore.paymentMethodsJson));
  const [savingStore, setSavingStore] = useState(false);

  const loadOrders = useCallback(async () => {
    const res = await fetch(
      `/api/merchant/orders?status=${encodeURIComponent(orderFilter)}`,
      { cache: 'no-store' }
    );
    if (res.ok) {
      const d = await res.json();
      setOrders(d.orders ?? []);
    }
  }, [orderFilter]);

  const loadCatalog = useCallback(async () => {
    const [cRes, pRes, zRes, cpRes] = await Promise.all([
      fetch('/api/merchant/categories', { cache: 'no-store' }),
      fetch('/api/merchant/products', { cache: 'no-store' }),
      fetch('/api/merchant/delivery-zones', { cache: 'no-store' }),
      fetch('/api/merchant/coupons', { cache: 'no-store' }),
    ]);
    if (cRes.ok) setCategories((await cRes.json()).categories ?? []);
    if (pRes.ok) setProducts((await pRes.json()).products ?? []);
    if (zRes.ok) setZones((await zRes.json()).zones ?? []);
    if (cpRes.ok) setCoupons((await cpRes.json()).coupons ?? []);
  }, []);

  useEffect(() => {
    loadOrders();
    loadCatalog();
  }, [loadOrders, loadCatalog]);

  useEffect(() => {
    const timer = window.setInterval(loadOrders, 15000);
    return () => window.clearInterval(timer);
  }, [loadOrders]);

  const storePublicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/loja/${store.slug}`
      : `/loja/${store.slug}`;

  function flashNotice(msg: string) {
    setNotice(msg);
    setError('');
    window.setTimeout(() => setNotice(''), 4000);
  }

  async function updateOrderStatus(orderId: string, status: string) {
    setError('');
    setLastWhatsappUrl(null);
    let cancelReason: string | undefined;
    if (status === 'cancelled') {
      const r = window.prompt('Motivo do cancelamento (opcional):');
      if (r === null) return;
      cancelReason = r;
    }

    const res = await fetch(`/api/merchant/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, cancelReason }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Erro ao atualizar status.');
      return;
    }
    if (d.queuedForRobot) {
      flashNotice(
        'Status atualizado! Aviso enfileirado para envio automático pelo WhatsApp do Hiper Fome.'
      );
      if (d.whatsappCustomerUrl) {
        setLastWhatsappUrl(d.whatsappCustomerUrl);
      }
      loadOrders();
      return;
    }

    flashNotice('Status do pedido atualizado!');
    loadOrders();
    if (d.whatsappCustomerUrl) {
      setLastWhatsappUrl(d.whatsappCustomerUrl);
      const statusLabel = ORDER_STATUS_META[status]?.label ?? status;
      setWhatsappPrompt({
        orderNumber: d.order?.orderNumber ?? 0,
        customerName: d.order?.customerName ?? 'cliente',
        statusLabel,
        url: d.whatsappCustomerUrl,
      });
    }
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch('/api/merchant/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCatName.trim() }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Erro ao criar categoria.');
      return;
    }
    setNewCatName('');
    flashNotice('Categoria criada!');
    loadCatalog();
  }

  async function deleteCategory(id: string) {
    if (!window.confirm('Excluir esta categoria e seus produtos?')) return;
    await fetch(`/api/merchant/categories/${id}`, { method: 'DELETE' });
    loadCatalog();
  }

  function openNewProduct() {
    setEditingProdId(null);
    setProdForm({
      categoryId: categories[0]?.id ?? '',
      name: '',
      description: '',
      priceReais: '',
      promoReais: '',
      imageUrl: '',
      badge: '',
      available: true,
      optionGroups: [],
    });
    setProdModalOpen(true);
  }

  function openEditProduct(p: ProductRow) {
    setEditingProdId(p.id);
    setProdForm({
      categoryId: p.categoryId,
      name: p.name,
      description: p.description ?? '',
      priceReais: (p.priceCents / 100).toFixed(2).replace('.', ','),
      promoReais: p.promoPriceCents
        ? (p.promoPriceCents / 100).toFixed(2).replace('.', ',')
        : '',
      imageUrl: p.imageUrl ?? '',
      badge: p.badge ?? '',
      available: p.available,
      optionGroups: p.optionGroups.map((g) => ({
        name: g.name,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        required: g.required,
        items: g.items.map((it) => ({
          name: it.name,
          priceCents: it.priceCents,
          available: it.available,
        })),
      })),
    });
    setProdModalOpen(true);
  }

  function parseReaisToCents(val: string): number {
    const clean = val.replace(/\./g, '').replace(',', '.').replace(/[^0-9.]/g, '');
    return Math.round((Number(clean) || 0) * 100);
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      categoryId: prodForm.categoryId,
      name: prodForm.name.trim(),
      description: prodForm.description.trim() || null,
      priceCents: parseReaisToCents(prodForm.priceReais),
      promoPriceCents: prodForm.promoReais.trim()
        ? parseReaisToCents(prodForm.promoReais)
        : null,
      imageUrl: prodForm.imageUrl.trim() || null,
      badge: prodForm.badge.trim() || null,
      available: prodForm.available,
      optionGroups: prodForm.optionGroups.filter(
        (g) => g.name.trim() && g.items.some((i) => i.name.trim())
      ),
    };

    const url = editingProdId
      ? `/api/merchant/products/${editingProdId}`
      : '/api/merchant/products';
    const method = editingProdId ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Erro ao salvar produto.');
      return;
    }
    setProdModalOpen(false);
    flashNotice('Produto salvo com sucesso!');
    loadCatalog();
  }

  async function toggleProductStatus(p: ProductRow) {
    setError('');
    const nextAvailable = !p.available;
    const res = await fetch(`/api/merchant/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ available: nextAvailable }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(d.error || 'Erro ao alterar status do produto.');
      return;
    }
    flashNotice(
      nextAvailable
        ? `"${p.name}" ativado e visível no cardápio!`
        : `"${p.name}" inativado e removido do catálogo público.`
    );
    loadCatalog();
  }

  async function deleteProduct(id: string) {
    if (!window.confirm('Excluir este produto?')) return;
    await fetch(`/api/merchant/products/${id}`, { method: 'DELETE' });
    loadCatalog();
  }

  async function addZone(e: React.FormEvent) {
    e.preventDefault();
    if (!newZone.neighborhood.trim()) return;
    const res = await fetch('/api/merchant/delivery-zones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        neighborhood: newZone.neighborhood.trim(),
        feeCents: parseReaisToCents(newZone.feeReais),
      }),
    });
    if (res.ok) {
      setNewZone({ neighborhood: '', feeReais: '5,00' });
      flashNotice('Bairro adicionado!');
      loadCatalog();
    }
  }

  async function addCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!newCoupon.code.trim()) return;
    const res = await fetch('/api/merchant/coupons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: newCoupon.code.trim().toUpperCase(),
        discountType: newCoupon.discountType,
        discountValue: Number(newCoupon.discountValue.replace(',', '.')) || 10,
        minOrderCents: parseReaisToCents(newCoupon.minOrderReais),
      }),
    });
    if (res.ok) {
      setNewCoupon({
        code: '',
        discountType: 'percent',
        discountValue: '10',
        minOrderReais: '0',
      });
      flashNotice('Cupom criado!');
      loadCatalog();
    }
  }

  async function saveStore(e: React.FormEvent) {
    e.preventDefault();
    setSavingStore(true);
    setError('');
    try {
      const res = await fetch('/api/merchant/store', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...store,
          hoursJson: JSON.stringify(hours),
          paymentMethodsJson: JSON.stringify(payCfg),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao salvar loja.');
        return;
      }
      setStore(d.store);
      flashNotice('Dados da loja atualizados!');
    } finally {
      setSavingStore(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/entrar');
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-[#F4F4F4] pb-12">
      {/* Header amarelo */}
      <header className="bg-[#EAB32B] border-b border-[#D49D1A] sticky top-0 z-30 no-print">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="shrink-0">
              <HiperFomeLogo variant="compact" />
            </Link>
            <span className="hidden sm:inline text-xs font-extrabold px-2.5 py-1 rounded-full bg-white/80 text-[#1A1A1A] truncate">
              {store.name}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/planos"
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white text-xs font-extrabold text-[#1A1A1A] shadow-sm whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5 text-[#D93829] shrink-0" />
              <span className="sm:hidden">Assinar</span>
              <span className="hidden sm:inline">Assinatura</span>
            </Link>
            {isSuperAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1A1A] text-white text-xs font-bold"
              >
                <Shield className="w-3.5 h-3.5 text-[#EAB32B]" />
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              title="Sair"
              className="p-2 rounded-lg bg-white/80 hover:bg-white cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#1A1A1A]" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-5 space-y-4 no-print">
        {/* Card resumo da loja + link exclusivo */}
        <div className="hf-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-black text-[#1A1A1A]">
                Olá, {userName}
              </span>
              <SubscriptionStatusBadge
                status={initialSubscription?.status}
                expired={isSubscriptionExpired}
              />
              {initialSubscription && (
                <span className="text-xs text-[#666]">
                  Válido até {formatDateBR(initialSubscription.currentPeriodEnd)}
                </span>
              )}
            </div>
            <p className="text-xs text-[#555] truncate">
              Link exclusivo da loja:{' '}
              <strong className="text-[#D93829]">{storePublicUrl}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              href="/planos"
              className="btn-hf-yellow text-xs min-h-[38px] px-3"
            >
              <CreditCard className="w-3.5 h-3.5" />
              Assinar / Plano
            </Link>
            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-hf-secondary text-xs min-h-[38px] px-3 text-[#128C7E] border-emerald-300"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Suporte {SUPPORT_WHATSAPP_DISPLAY}
            </a>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(storePublicUrl);
                  setCopiedLink(true);
                  window.setTimeout(() => setCopiedLink(false), 2500);
                } catch {
                  // ignore
                }
              }}
              className="btn-hf-secondary text-xs min-h-[38px] px-3"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Link copiado!' : 'Copiar link'}
            </button>
            <a
              href={`/loja/${store.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-hf-primary text-xs min-h-[38px] px-3"
            >
              Ver minha loja <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {isSubscriptionExpired && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold text-[#D93829]">
              Sua assinatura está inativa. Ative o Plano Completo (R$ 49,90/mês) para editar cardápio e aparecer no marketplace.
            </p>
            <Link href="/planos" className="btn-hf-primary text-xs min-h-[38px]">
              Ativar plano agora
            </Link>
          </div>
        )}

        {!isSubscriptionExpired && initialSubscription?.status === 'trial' && (
          <div className="p-4 rounded-xl bg-[#FFF6DC] border border-[#EAB32B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-black text-[#1A1A1A]">
                Você está no período de teste grátis (7 dias)
              </p>
              <p className="text-xs text-[#5A4300]">
                Válido até <strong>{formatDateBR(initialSubscription.currentPeriodEnd)}</strong>. Você já pode assinar o Plano Completo (R$ 49,90/mês) quando quiser!
              </p>
            </div>
            <Link
              href="/planos"
              className="btn-hf-primary text-xs min-h-[40px] px-4 shrink-0"
            >
              <CreditCard className="w-4 h-4" />
              Assinar plano agora
            </Link>
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-800 flex flex-wrap items-center justify-between gap-2">
            <span>{notice}</span>
            {lastWhatsappUrl && (
              <a
                href={lastWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#25D366] text-white text-xs font-extrabold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Reabrir WhatsApp do cliente
              </a>
            )}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-bold text-[#D93829]">
            {error}
          </div>
        )}

        {/* Abas */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'orders', label: 'Pedidos', icon: ClipboardList },
            { id: 'menu', label: 'Cardápio', icon: UtensilsCrossed },
            { id: 'delivery', label: 'Entrega & Cupons', icon: MapPin },
            { id: 'store', label: 'Minha Loja', icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-extrabold whitespace-nowrap cursor-pointer border transition ${
                  tab === t.id
                    ? 'bg-[#D93829] text-white border-[#D93829]'
                    : 'bg-white text-[#333] border-[#E0E0E0]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* ABA: PEDIDOS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { k: 'all', l: 'Todos' },
                  { k: 'pending', l: 'Novos' },
                  { k: 'accepted', l: 'Confirmados' },
                  { k: 'preparing', l: 'Em preparo' },
                  { k: 'out_for_delivery', l: 'Saiu / Pronto' },
                  { k: 'delivered', l: 'Concluídos' },
                ].map((f) => (
                  <button
                    key={f.k}
                    type="button"
                    onClick={() => setOrderFilter(f.k)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border ${
                      orderFilter === f.k
                        ? 'bg-[#1A1A1A] text-white border-[#1A1A1A]'
                        : 'bg-white text-[#444] border-[#DDD]'
                    }`}
                  >
                    {f.l}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('store')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border cursor-pointer transition ${
                    store.statusNotifyMode === 'hiperfome_auto'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-white text-[#555] border-[#DDD] hover:bg-[#F5F5F5]'
                  }`}
                  title="Clique para alterar em Minha Loja"
                >
                  {store.statusNotifyMode === 'hiperfome_auto' ? (
                    <>
                      <Bot className="w-3.5 h-3.5" />
                      Status: Automático pelo Hiper Fome
                    </>
                  ) : (
                    <>
                      <MessageCircle className="w-3.5 h-3.5 text-[#128C7E]" />
                      Status: Pelo meu WhatsApp
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={loadOrders}
                  className="btn-hf-secondary min-h-[36px] text-xs px-3"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Atualizar
                </button>
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="hf-card p-10 text-center text-sm text-[#666]">
                Nenhum pedido por aqui ainda. Divulgue o link{' '}
                <strong>/loja/{store.slug}</strong> no seu WhatsApp e Instagram!
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="hf-card p-4 space-y-3 border-l-4 border-l-[#D93829]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-black text-base text-[#1A1A1A]">
                          #{o.orderNumber} — {o.customerName}
                        </p>
                        <p className="text-xs text-[#666]">
                          {formatDateTimeBR(o.createdAt)} •{' '}
                          {o.deliveryType === 'pickup' ? 'Retirada' : 'Entrega'}
                        </p>
                      </div>
                      <OrderStatusBadge status={o.status} />
                    </div>

                    <ul className="text-xs space-y-1 bg-[#FAFAFA] p-3 rounded-lg border border-[#EFEFEF]">
                      {o.items.map((it, idx) => (
                        <li key={idx}>
                          <strong>
                            {it.qty}x {it.name}
                          </strong>{' '}
                          — {formatCentsBRL(it.lineTotalCents)}
                          {it.options?.map((op, oi) => (
                            <span key={oi} className="block text-[#666] pl-3">
                              + {op.qty > 1 ? `${op.qty}x ` : ''}
                              {op.itemName}
                            </span>
                          ))}
                          {it.notes && (
                            <span className="block text-[#D93829] italic pl-3">
                              Obs: {it.notes}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>

                    {o.deliveryType === 'delivery' && (
                      <p className="text-xs text-[#555]">
                        <strong>Endereço:</strong> {o.addressStreet}, {o.addressNumber}{' '}
                        {o.addressComplement ? `(${o.addressComplement})` : ''} -{' '}
                        {o.addressNeighborhood}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-sm font-black">
                      <span>
                        {o.paymentMethod === 'cash'
                          ? `Dinheiro${o.changeForCents ? ` (troco p/ ${formatCentsBRL(o.changeForCents)})` : ''}`
                          : o.paymentMethod === 'pix'
                          ? 'Pix'
                          : `Cartão (${o.paymentDetail || ''})`}
                      </span>
                      <span className="text-[#D93829] tabular">
                        {formatCentsBRL(o.totalCents)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#EFEFEF]">
                      {o.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.id, 'accepted')}
                          className="btn-hf-primary min-h-[36px] px-3 text-xs flex-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> Confirmar
                        </button>
                      )}
                      {(o.status === 'pending' || o.status === 'accepted') && (
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.id, 'preparing')}
                          className="btn-hf-yellow min-h-[36px] px-3 text-xs flex-1"
                        >
                          Em preparo
                        </button>
                      )}
                      {o.status === 'preparing' && (
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.id, 'out_for_delivery')}
                          className="btn-hf-primary min-h-[36px] px-3 text-xs flex-1"
                        >
                          {o.deliveryType === 'pickup' ? 'Pronto' : 'Saiu p/ entrega'}
                        </button>
                      )}
                      {o.status === 'out_for_delivery' && (
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.id, 'delivered')}
                          className="inline-flex items-center justify-center gap-1 min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold flex-1 cursor-pointer"
                        >
                          Concluir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPrintOrder(o);
                          window.setTimeout(() => window.print(), 150);
                        }}
                        className="btn-hf-secondary min-h-[36px] px-2.5 text-xs"
                        title="Imprimir comanda"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      {o.status !== 'cancelled' && o.status !== 'delivered' && (
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.id, 'cancelled')}
                          className="px-2.5 min-h-[36px] rounded-lg border border-red-200 text-[#D93829] text-xs font-bold hover:bg-red-50 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ABA: CARDÁPIO */}
        {tab === 'menu' && (
          <div className="space-y-4">
            <div className="hf-card p-4 space-y-3">
              <h2 className="font-black text-base">Categorias</h2>
              <form onSubmit={addCategory} className="flex gap-2">
                <input
                  className="hf-input"
                  placeholder="Nova categoria (ex: Lanches, Pizzas, Bebidas)"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <button type="submit" className="btn-hf-primary shrink-0 px-4 text-sm">
                  <Plus className="w-4 h-4" /> Adicionar
                </button>
              </form>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F5F5F5] border border-[#E0E0E0] text-xs font-bold"
                  >
                    {c.name}
                    <button
                      type="button"
                      onClick={() => deleteCategory(c.id)}
                      className="text-[#999] hover:text-[#D93829] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="hf-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-black text-base">Produtos ({products.length})</h2>
                <button
                  type="button"
                  onClick={openNewProduct}
                  disabled={categories.length === 0}
                  className="btn-hf-primary min-h-[38px] text-xs px-3"
                >
                  <Plus className="w-4 h-4" /> Novo produto
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className={`p-3 rounded-xl border flex gap-3 items-center transition ${
                      p.available
                        ? 'border-[#E6E6E6] bg-white'
                        : 'border-red-200 bg-[#FAFAFA] opacity-80'
                    }`}
                  >
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className={`w-16 h-16 rounded-lg object-cover shrink-0 bg-[#FAFAFA] ${
                          p.available ? '' : 'grayscale'
                        }`}
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-[#FFF6DC] shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-extrabold text-sm truncate">{p.name}</p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            p.available
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-red-50 text-[#D93829] border-red-200'
                          }`}
                        >
                          {p.available ? 'Ativo' : 'Inativo'}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#D93829] tabular">
                        {formatCentsBRL(p.promoPriceCents || p.priceCents)}
                        {p.promoPriceCents ? (
                          <span className="text-[#999] line-through ml-1.5">
                            {formatCentsBRL(p.priceCents)}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-[#777]">
                        {categories.find((c) => c.id === p.categoryId)?.name ?? ''} •{' '}
                        {p.optionGroups.length} grupo(s) adicional
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleProductStatus(p)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold cursor-pointer ${
                          p.available
                            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {p.available ? 'Inativar' : 'Ativar'}
                      </button>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          title="Editar"
                          className="p-2 rounded-lg border border-[#DDD] hover:bg-[#F5F5F5] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteProduct(p.id)}
                          title="Excluir"
                          className="p-2 rounded-lg border border-red-200 text-[#D93829] hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ABA: ENTREGA & CUPONS */}
        {tab === 'delivery' && (
          <div className="grid md:grid-cols-2 gap-4">
            <div className="hf-card p-5 space-y-3">
              <h2 className="font-black text-base">Bairros e taxas de entrega</h2>
              <form onSubmit={addZone} className="grid grid-cols-3 gap-2">
                <input
                  className="hf-input col-span-2"
                  placeholder="Nome do bairro"
                  value={newZone.neighborhood}
                  onChange={(e) =>
                    setNewZone({ ...newZone, neighborhood: e.target.value })
                  }
                />
                <input
                  className="hf-input"
                  placeholder="Taxa (R$)"
                  value={newZone.feeReais}
                  onChange={(e) => setNewZone({ ...newZone, feeReais: e.target.value })}
                />
                <button type="submit" className="btn-hf-primary col-span-3 text-sm">
                  <Plus className="w-4 h-4" /> Adicionar bairro
                </button>
              </form>
              <ul className="divide-y divide-[#EFEFEF] text-sm">
                {zones.map((z) => (
                  <li key={z.id} className="py-2 flex items-center justify-between">
                    <span>
                      <strong>{z.neighborhood}</strong> —{' '}
                      {z.feeCents === 0 ? 'Grátis' : formatCentsBRL(z.feeCents)}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/merchant/delivery-zones/${z.id}`, {
                          method: 'DELETE',
                        });
                        loadCatalog();
                      }}
                      className="text-[#999] hover:text-[#D93829] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="hf-card p-5 space-y-3">
              <h2 className="font-black text-base">Cupons de desconto</h2>
              <form onSubmit={addCoupon} className="grid grid-cols-2 gap-2">
                <input
                  className="hf-input uppercase"
                  placeholder="CÓDIGO (ex: PROMO10)"
                  value={newCoupon.code}
                  onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
                />
                <select
                  className="hf-input"
                  value={newCoupon.discountType}
                  onChange={(e) =>
                    setNewCoupon({ ...newCoupon, discountType: e.target.value })
                  }
                >
                  <option value="percent">% Percentual</option>
                  <option value="fixed">R$ Valor fixo</option>
                </select>
                <input
                  className="hf-input"
                  placeholder="Valor (ex: 10)"
                  value={newCoupon.discountValue}
                  onChange={(e) =>
                    setNewCoupon({ ...newCoupon, discountValue: e.target.value })
                  }
                />
                <input
                  className="hf-input"
                  placeholder="Mínimo R$ (ex: 20)"
                  value={newCoupon.minOrderReais}
                  onChange={(e) =>
                    setNewCoupon({ ...newCoupon, minOrderReais: e.target.value })
                  }
                />
                <button type="submit" className="btn-hf-primary col-span-2 text-sm">
                  <Plus className="w-4 h-4" /> Criar cupom
                </button>
              </form>
              <ul className="divide-y divide-[#EFEFEF] text-sm">
                {coupons.map((c) => (
                  <li key={c.id} className="py-2 flex items-center justify-between">
                    <span>
                      <strong className="text-[#D93829]">{c.code}</strong> —{' '}
                      {c.discountType === 'percent'
                        ? `${c.discountValue}%`
                        : formatCentsBRL(Math.round(c.discountValue * 100))}{' '}
                      <span className="text-xs text-[#777]">({c.usedCount} usos)</span>
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/merchant/coupons/${c.id}`, {
                          method: 'DELETE',
                        });
                        loadCatalog();
                      }}
                      className="text-[#999] hover:text-[#D93829] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* ABA: MINHA LOJA */}
        {tab === 'store' && (
          <form onSubmit={saveStore} className="hf-card p-5 space-y-5">
            <h2 className="font-black text-lg">Dados da empresa</h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="hf-label">Nome da loja</label>
                <input
                  className="hf-input"
                  value={store.name}
                  onChange={(e) => setStore({ ...store, name: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">Link exclusivo (/loja/...)</label>
                <input
                  className="hf-input"
                  value={store.slug}
                  onChange={(e) => setStore({ ...store, slug: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">WhatsApp próprio da loja (recebe pedidos)</label>
                <input
                  className="hf-input"
                  value={store.whatsapp}
                  onChange={(e) => setStore({ ...store, whatsapp: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">Segmento</label>
                <input
                  className="hf-input"
                  value={store.segment}
                  onChange={(e) => setStore({ ...store, segment: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">Status de funcionamento</label>
                <select
                  className="hf-input"
                  value={store.isOpenOverride}
                  onChange={(e) => setStore({ ...store, isOpenOverride: e.target.value })}
                >
                  <option value="auto">Automático (pelo horário)</option>
                  <option value="open">Forçar ABERTO agora</option>
                  <option value="closed">Forçar FECHADO agora</option>
                </select>
              </div>
              <div>
                <label className="hf-label">Instagram</label>
                <input
                  className="hf-input"
                  placeholder="@sualoja"
                  value={store.instagram ?? ''}
                  onChange={(e) => setStore({ ...store, instagram: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="hf-label">Descrição curta</label>
              <textarea
                className="hf-input"
                value={store.description ?? ''}
                onChange={(e) => setStore({ ...store, description: e.target.value })}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <ImageUploader
                label="Logo da loja"
                value={store.logoUrl ?? ''}
                onChange={(url) => setStore({ ...store, logoUrl: url })}
              />
              <ImageUploader
                label="Banner de capa"
                value={store.bannerUrl ?? ''}
                onChange={(url) => setStore({ ...store, bannerUrl: url })}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="hf-label">Entrega mín (min)</label>
                <input
                  type="number"
                  className="hf-input"
                  value={store.deliveryTimeMin}
                  onChange={(e) =>
                    setStore({ ...store, deliveryTimeMin: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="hf-label">Entrega máx (min)</label>
                <input
                  type="number"
                  className="hf-input"
                  value={store.deliveryTimeMax}
                  onChange={(e) =>
                    setStore({ ...store, deliveryTimeMax: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="hf-label">Retirada (min)</label>
                <input
                  type="number"
                  className="hf-input"
                  value={store.pickupTimeMin}
                  onChange={(e) =>
                    setStore({ ...store, pickupTimeMin: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="hf-label">Chave Pix</label>
                <input
                  className="hf-input"
                  value={store.pixKey ?? ''}
                  onChange={(e) => setStore({ ...store, pixKey: e.target.value })}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="hf-label">Endereço (Rua / Av.)</label>
                <input
                  className="hf-input"
                  value={store.street ?? ''}
                  onChange={(e) => setStore({ ...store, street: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">Número</label>
                <input
                  className="hf-input"
                  value={store.number ?? ''}
                  onChange={(e) => setStore({ ...store, number: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">Bairro</label>
                <input
                  className="hf-input"
                  value={store.neighborhood ?? ''}
                  onChange={(e) => setStore({ ...store, neighborhood: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">Cidade</label>
                <input
                  className="hf-input"
                  value={store.city ?? ''}
                  onChange={(e) => setStore({ ...store, city: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">UF</label>
                <input
                  className="hf-input uppercase"
                  maxLength={2}
                  value={store.state ?? ''}
                  onChange={(e) => setStore({ ...store, state: e.target.value })}
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#FFFDF5] border border-[#EAB32B]/70 space-y-3">
              <div className="space-y-0.5">
                <h3 className="font-black text-sm text-[#1A1A1A] flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#D93829]" />
                  Envio de aviso ao mudar status do pedido
                </h3>
                <p className="text-xs text-[#666]">
                  Escolha como o cliente será avisado no WhatsApp quando você alterar o status do pedido (Confirmado, Em preparo, Saiu para entrega/Pronto, Concluído ou Cancelado).
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <label
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex gap-3 items-start ${
                    (store.statusNotifyMode || 'merchant_manual') !== 'hiperfome_auto'
                      ? 'border-[#D93829] bg-red-50/40'
                      : 'border-[#E6E6E6] bg-white hover:border-[#CCC]'
                  }`}
                >
                  <input
                    type="radio"
                    name="statusNotifyMode"
                    value="merchant_manual"
                    checked={(store.statusNotifyMode || 'merchant_manual') !== 'hiperfome_auto'}
                    onChange={() =>
                      setStore({ ...store, statusNotifyMode: 'merchant_manual' })
                    }
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <span className="text-sm font-extrabold text-[#1A1A1A] flex items-center gap-1.5">
                      <MessageCircle className="w-4 h-4 text-[#128C7E]" />
                      Pelo meu próprio WhatsApp (manual)
                    </span>
                    <span className="block text-xs text-[#666]">
                      Ao mudar o status, o sistema pergunta se você deseja abrir seu WhatsApp para enviar a mensagem ao cliente.
                    </span>
                  </div>
                </label>
                <label
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex gap-3 items-start ${
                    store.statusNotifyMode === 'hiperfome_auto'
                      ? 'border-emerald-600 bg-emerald-50/50'
                      : 'border-[#E6E6E6] bg-white hover:border-[#CCC]'
                  }`}
                >
                  <input
                    type="radio"
                    name="statusNotifyMode"
                    value="hiperfome_auto"
                    checked={store.statusNotifyMode === 'hiperfome_auto'}
                    onChange={() =>
                      setStore({ ...store, statusNotifyMode: 'hiperfome_auto' })
                    }
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <span className="text-sm font-extrabold text-[#1A1A1A] flex items-center gap-1.5">
                      <Bot className="w-4 h-4 text-emerald-700" />
                      Pelo WhatsApp do Hiper Fome (automático)
                    </span>
                    <span className="block text-xs text-[#666]">
                      O robô do Hiper Fome envia automaticamente uma mensagem destacando sua loja, número do pedido e todos os dados.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-sm font-semibold">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={store.publishedInMarketplace}
                  onChange={(e) =>
                    setStore({ ...store, publishedInMarketplace: e.target.checked })
                  }
                />
                Listar no Marketplace Hiper Fome
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payCfg.pix}
                  onChange={(e) => setPayCfg({ ...payCfg, pix: e.target.checked })}
                />
                Aceita Pix
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payCfg.cash}
                  onChange={(e) => setPayCfg({ ...payCfg, cash: e.target.checked })}
                />
                Aceita Dinheiro
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payCfg.cardCredit}
                  onChange={(e) =>
                    setPayCfg({ ...payCfg, cardCredit: e.target.checked })
                  }
                />
                Aceita Crédito
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payCfg.cardDebit}
                  onChange={(e) =>
                    setPayCfg({ ...payCfg, cardDebit: e.target.checked })
                  }
                />
                Aceita Débito
              </label>
            </div>

            <div className="space-y-2">
              <h3 className="font-black text-sm">Horários de funcionamento</h3>
              <div className="grid sm:grid-cols-2 gap-2">
                {hours.map((h, idx) => (
                  <div
                    key={h.day}
                    className="flex items-center gap-2 p-2 rounded-lg bg-[#FAFAFA] border border-[#EFEFEF] text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={h.open}
                      onChange={(e) => {
                        const next = [...hours];
                        next[idx] = { ...h, open: e.target.checked };
                        setHours(next);
                      }}
                    />
                    <span className="font-bold w-16">{h.label}</span>
                    <input
                      type="time"
                      className="border border-[#DDD] rounded px-1.5 py-1 bg-white"
                      value={h.start}
                      onChange={(e) => {
                        const next = [...hours];
                        next[idx] = { ...h, start: e.target.value };
                        setHours(next);
                      }}
                    />
                    <span>até</span>
                    <input
                      type="time"
                      className="border border-[#DDD] rounded px-1.5 py-1 bg-white"
                      value={h.end}
                      onChange={(e) => {
                        const next = [...hours];
                        next[idx] = { ...h, end: e.target.value };
                        setHours(next);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <button type="submit" disabled={savingStore} className="btn-hf-primary">
              {savingStore ? 'Salvando...' : 'Salvar alterações da loja'}
            </button>
          </form>
        )}
      </main>

      {/* Modal Criar/Editar Produto */}
      <NativeDialog
        open={prodModalOpen}
        onClose={() => setProdModalOpen(false)}
        title={editingProdId ? 'Editar produto' : 'Novo produto'}
        maxWidth="560px"
      >
        <form onSubmit={saveProduct} className="space-y-3.5">
          <div>
            <label className="hf-label">Categoria</label>
            <select
              className="hf-input"
              value={prodForm.categoryId}
              onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })}
              required
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="hf-label">Nome do produto *</label>
            <input
              className="hf-input"
              value={prodForm.name}
              onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="hf-label">Descrição</label>
            <textarea
              className="hf-input"
              value={prodForm.description}
              onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="hf-label">Preço (R$) *</label>
              <input
                className="hf-input"
                placeholder="29,90"
                value={prodForm.priceReais}
                onChange={(e) => setProdForm({ ...prodForm, priceReais: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="hf-label">Promoção (R$)</label>
              <input
                className="hf-input"
                placeholder="Opcional"
                value={prodForm.promoReais}
                onChange={(e) => setProdForm({ ...prodForm, promoReais: e.target.value })}
              />
            </div>
            <div>
              <label className="hf-label">Etiqueta</label>
              <input
                className="hf-input"
                placeholder="Ex: Novo"
                value={prodForm.badge}
                onChange={(e) => setProdForm({ ...prodForm, badge: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="hf-label">Status no catálogo</label>
            <select
              className="hf-input"
              value={prodForm.available ? 'active' : 'inactive'}
              onChange={(e) =>
                setProdForm({ ...prodForm, available: e.target.value === 'active' })
              }
            >
              <option value="active">Ativo — visível no cardápio e liberado para pedidos</option>
              <option value="inactive">Inativo — oculto do catálogo e bloqueado no carrinho</option>
            </select>
          </div>

          <ImageUploader
            label="Foto do produto"
            value={prodForm.imageUrl}
            onChange={(url) => setProdForm({ ...prodForm, imageUrl: url })}
          />

          <div className="border-t border-[#EFEFEF] pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-[#555]">
                Adicionais / Complementos
              </span>
              <button
                type="button"
                onClick={() =>
                  setProdForm({
                    ...prodForm,
                    optionGroups: [
                      ...prodForm.optionGroups,
                      {
                        name: 'Adicionais',
                        minSelect: 0,
                        maxSelect: 5,
                        required: false,
                        items: [{ name: '', priceCents: 0, available: true }],
                      },
                    ],
                  })
                }
                className="text-xs font-bold text-[#D93829] cursor-pointer"
              >
                + Grupo de adicionais
              </button>
            </div>
            {prodForm.optionGroups.map((grp, gi) => (
              <div key={gi} className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E6E6E6] space-y-2">
                <div className="flex gap-2">
                  <input
                    className="hf-input text-xs min-h-[36px]"
                    placeholder="Nome do grupo (ex: Turbine seu lanche)"
                    value={grp.name}
                    onChange={(e) => {
                      const next = [...prodForm.optionGroups];
                      next[gi] = { ...grp, name: e.target.value };
                      setProdForm({ ...prodForm, optionGroups: next });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setProdForm({
                        ...prodForm,
                        optionGroups: prodForm.optionGroups.filter((_, i) => i !== gi),
                      })
                    }
                    className="text-[#D93829] px-2 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {grp.items.map((it, oi) => (
                  <div key={oi} className="flex gap-2">
                    <input
                      className="hf-input text-xs min-h-[34px] flex-1"
                      placeholder="Nome do item (ex: Bacon extra)"
                      value={it.name}
                      onChange={(e) => {
                        const next = [...prodForm.optionGroups];
                        const items = [...grp.items];
                        items[oi] = { ...it, name: e.target.value };
                        next[gi] = { ...grp, items };
                        setProdForm({ ...prodForm, optionGroups: next });
                      }}
                    />
                    <input
                      className="hf-input text-xs min-h-[34px] w-24"
                      placeholder="R$ 5,00"
                      defaultValue={(it.priceCents / 100).toFixed(2).replace('.', ',')}
                      onBlur={(e) => {
                        const next = [...prodForm.optionGroups];
                        const items = [...grp.items];
                        items[oi] = {
                          ...it,
                          priceCents: parseReaisToCents(e.target.value),
                        };
                        next[gi] = { ...grp, items };
                        setProdForm({ ...prodForm, optionGroups: next });
                      }}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const next = [...prodForm.optionGroups];
                    next[gi] = {
                      ...grp,
                      items: [...grp.items, { name: '', priceCents: 0, available: true }],
                    };
                    setProdForm({ ...prodForm, optionGroups: next });
                  }}
                  className="text-[11px] font-bold text-[#555] underline cursor-pointer"
                >
                  + Adicionar opção
                </button>
              </div>
            ))}
          </div>

          <button type="submit" className="btn-hf-primary w-full">
            Salvar produto
          </button>
        </form>
      </NativeDialog>

      {/* Comanda para impressão */}
      {printOrder && (
        <div className="hidden print-only p-4 font-mono text-xs max-w-[300px]">
          <h2 className="font-bold text-sm">{store.name}</h2>
          <p>Pedido #{printOrder.orderNumber}</p>
          <p>{formatDateTimeBR(printOrder.createdAt)}</p>
          <hr className="my-2 border-black" />
          <p>Cliente: {printOrder.customerName}</p>
          <p>WhatsApp: {printOrder.customerWhatsapp}</p>
          {printOrder.deliveryType === 'delivery' ? (
            <p>
              End: {printOrder.addressStreet}, {printOrder.addressNumber} -{' '}
              {printOrder.addressNeighborhood}
            </p>
          ) : (
            <p>RETIRADA NO LOCAL</p>
          )}
          <hr className="my-2 border-black" />
          {printOrder.items.map((it, i) => (
            <div key={i} className="mb-1">
              <p>
                {it.qty}x {it.name} ({formatCentsBRL(it.lineTotalCents)})
              </p>
              {it.options?.map((op, oi) => (
                <p key={oi}> + {op.itemName}</p>
              ))}
              {it.notes && <p> Obs: {it.notes}</p>}
            </div>
          ))}
          <hr className="my-2 border-black" />
          <p className="font-bold">TOTAL: {formatCentsBRL(printOrder.totalCents)}</p>
        </div>
      )}

      <footer className="max-w-6xl mx-auto px-4 pt-2 pb-6 text-center text-xs text-[#777] no-print">
        <div className="flex flex-wrap items-center justify-center gap-4">
          <a
            href={SUPPORT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-[#128C7E] hover:underline"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Precisa de ajuda? Suporte Hiper Fome: {SUPPORT_WHATSAPP_DISPLAY}
          </a>
          <a
            href={COMPANY_WEBSITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-[#444] hover:text-[#D93829] hover:underline"
          >
            <Globe className="w-3.5 h-3.5" />
            {COMPANY_NAME} ({COMPANY_WEBSITE_LABEL})
          </a>
        </div>
      </footer>

      {/* Confirmação antes de abrir WhatsApp do cliente */}
      <NativeDialog
        open={Boolean(whatsappPrompt)}
        onClose={() => setWhatsappPrompt(null)}
        title="Enviar aviso no WhatsApp?"
        maxWidth="420px"
      >
        {whatsappPrompt && (
          <div className="space-y-4">
            <p className="text-sm text-[#333] leading-relaxed">
              O pedido <strong>#{whatsappPrompt.orderNumber}</strong> foi atualizado para{' '}
              <strong>{whatsappPrompt.statusLabel}</strong>. Deseja enviar uma mensagem para{' '}
              <strong>{whatsappPrompt.customerName}</strong> no WhatsApp agora?
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setWhatsappPrompt(null)}
                className="btn-hf-secondary flex-1"
              >
                Não enviar
              </button>
              <button
                type="button"
                onClick={() => {
                  const url = whatsappPrompt.url;
                  setWhatsappPrompt(null);
                  window.open(url, '_blank', 'noopener,noreferrer');
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold text-sm cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                Sim, abrir WhatsApp
              </button>
            </div>
          </div>
        )}
      </NativeDialog>

      <AiAssistantWidget
        onProductCreated={() => {
          loadCatalog();
          flashNotice('Produto criado pela IA e adicionado ao seu cardápio!');
        }}
      />
    </div>
  );
}
