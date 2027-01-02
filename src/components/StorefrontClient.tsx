'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  Clock,
  CreditCard,
  Info,
  MapPin,
  Phone,
  MessageCircle,
  Instagram,
  Plus,
  Minus,
  ShoppingBasket,
  ClipboardList,
  UtensilsCrossed,
  Trash2,
  Tag,
  CheckCircle2,
  ExternalLink,
  Bike,
  Store as StoreIcon,
  CalendarClock,
  Globe,
} from 'lucide-react';
import { NativeDialog } from './NativeDialog';
import { PwaInstallButton } from './PwaInstallButton';
import { OrderStatusBadge } from './StatusBadge';
import {
  formatCentsBRL,
  formatDateTimeBR,
  buildWhatsappUrl,
} from '@/lib/validators';
import type { DayHour, PaymentMethodsConfig } from '@/lib/store-hours';
import {
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  COMPANY_NAME,
  COMPANY_WEBSITE_URL,
} from '@/lib/support';

export interface StoreOptionItem {
  id: string;
  name: string;
  priceCents: number;
  available: boolean;
}

export interface StoreOptionGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  required: boolean;
  items: StoreOptionItem[];
}

export interface StoreProduct {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  priceCents: number;
  promoPriceCents: number | null;
  imageUrl: string | null;
  featured: boolean;
  badge: string | null;
  optionGroups: StoreOptionGroup[];
}

export interface StoreCategory {
  id: string;
  name: string;
  description: string | null;
  products: StoreProduct[];
}

export interface DeliveryZone {
  id: string;
  neighborhood: string;
  feeCents: number;
  etaMin: number | null;
}

export interface StorePublicData {
  id: string;
  slug: string;
  name: string;
  segment: string;
  description: string | null;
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
  deliveryTimeMin: number;
  deliveryTimeMax: number;
  pickupTimeMin: number;
  minOrderCents: number;
  acceptsDelivery: boolean;
  acceptsPickup: boolean;
  acceptsScheduling: boolean;
  hours: DayHour[];
  paymentMethods: PaymentMethodsConfig;
  pixKeyType: string | null;
  pixKey: string | null;
  pixHolder: string | null;
  isOpen: boolean;
  statusLabel: string;
  statusDetail: string;
}

interface CartItem {
  key: string;
  product: StoreProduct;
  qty: number;
  notes: string;
  options: Array<{
    optionItemId: string;
    groupName: string;
    name: string;
    priceCents: number;
    qty: number;
  }>;
  unitPriceCents: number;
  optionsTotalCents: number;
}

interface LocalOrderRecord {
  orderNumber: number;
  publicToken: string;
  status: string;
  totalCents: number;
  createdAt: string;
  storeName: string;
  storeSlug: string;
}

export function StorefrontClient({
  store,
  categories,
  deliveryZones,
}: {
  store: StorePublicData;
  categories: StoreCategory[];
  deliveryZones: DeliveryZone[];
}) {
  const [tab, setTab] = useState<'menu' | 'orders' | 'cart' | 'info'>('menu');
  const [search, setSearch] = useState('');
  const [activeCatId, setActiveCatId] = useState<string>(categories[0]?.id ?? '');
  const [infoModal, setInfoModal] = useState<'hours' | 'payments' | 'info' | null>(null);

  // Modal produto
  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [prodQty, setProdQty] = useState(1);
  const [prodNotes, setProdNotes] = useState('');
  const [prodError, setProdError] = useState('');

  // Carrinho
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'checkout' | 'done'>('cart');

  // Checkout
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>(
    store.acceptsDelivery ? 'delivery' : 'pickup'
  );
  const [selectedZoneId, setSelectedZoneId] = useState<string>(deliveryZones[0]?.id ?? '');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState(deliveryZones[0]?.neighborhood ?? '');
  const [reference, setReference] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [customerDocument, setCustomerDocument] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');
  const [phoneLookupState, setPhoneLookupState] = useState<
    'idle' | 'loading' | 'found' | 'not_found'
  >('idle');
  const [lastLookedUpPhone, setLastLookedUpPhone] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card' | 'cash'>(
    store.paymentMethods.pix ? 'pix' : store.paymentMethods.cardCredit ? 'card' : 'cash'
  );
  const [cardType, setCardType] = useState<'Crédito' | 'Débito'>('Crédito');
  const [cardBrand, setCardBrand] = useState(
    store.paymentMethods.cardBrands[0] ?? 'Visa'
  );
  const [needChange, setNeedChange] = useState(false);
  const [changeValue, setChangeValue] = useState('');

  // Cupom
  const [couponInput, setCouponInput] = useState('');
  const [couponApplied, setCouponApplied] = useState<{
    code: string;
    discountCents: number;
  } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [serverInactiveIds, setServerInactiveIds] = useState<string[]>([]);
  const [createdOrder, setCreatedOrder] = useState<{
    orderNumber: number;
    publicToken: string;
    trackingUrl: string;
    whatsappUrl: string;
    totalCents: number;
  } | null>(null);

  // Meus pedidos desta loja
  const [storeOrders, setStoreOrders] = useState<LocalOrderRecord[]>([]);
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  useEffect(() => {
    try {
      const rawCart = localStorage.getItem(`hiperfome_cart_${store.slug}`);
      if (rawCart) setCart(JSON.parse(rawCart));
      const rawOrders = localStorage.getItem(`hiperfome_orders_${store.slug}`);
      if (rawOrders) setStoreOrders(JSON.parse(rawOrders));
      const lastPhone = localStorage.getItem('hiperfome_last_phone');
      if (lastPhone && !customerWhatsapp) {
        setCustomerWhatsapp(lastPhone);
        void lookupCustomerByPhone(lastPhone);
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.slug]);

  async function lookupCustomerByPhone(rawPhone: string, force = false) {
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      setPhoneLookupState('idle');
      return;
    }
    if (!force && digits === lastLookedUpPhone) return;

    setLastLookedUpPhone(digits);
    setPhoneLookupState('loading');
    try {
      const res = await fetch(
        `/api/public/customers/lookup?phone=${encodeURIComponent(digits)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) {
        setPhoneLookupState('idle');
        return;
      }
      const data = await res.json();
      if (data.found && data.customer) {
        const c = data.customer;
        if (c.name) setCustomerName(c.name);
        if (c.document) setCustomerDocument(c.document);
        if (c.addressStreet) setStreet(c.addressStreet);
        if (c.addressNumber) setNumber(c.addressNumber);
        if (c.addressComplement !== undefined) setComplement(c.addressComplement || '');
        if (c.addressReference !== undefined) setReference(c.addressReference || '');
        if (c.addressNeighborhood) {
          setNeighborhood(c.addressNeighborhood);
          const norm = (s: string) =>
            s
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .trim()
              .toLowerCase();
          const matchedZone = deliveryZones.find(
            (z) => norm(z.neighborhood) === norm(c.addressNeighborhood)
          );
          if (matchedZone) setSelectedZoneId(matchedZone.id);
        }
        setPhoneLookupState('found');
      } else {
        setPhoneLookupState('not_found');
      }
    } catch {
      setPhoneLookupState('idle');
    }
  }

  useEffect(() => {
    try {
      localStorage.setItem(`hiperfome_cart_${store.slug}`, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart, store.slug]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((c) => ({
        ...c,
        products: c.products.filter((p) =>
          `${p.name} ${p.description ?? ''} ${c.name}`.toLowerCase().includes(q)
        ),
      }))
      .filter((c) => c.products.length > 0);
  }, [categories, search]);

  const activeProductIds = useMemo(
    () => new Set(categories.flatMap((c) => c.products.map((p) => p.id))),
    [categories]
  );
  const isCartItemInactive = (item: CartItem) =>
    !activeProductIds.has(item.product.id) ||
    serverInactiveIds.includes(item.product.id);
  const inactiveCartItems = cart.filter(isCartItemInactive);

  function removeInactiveCartItems() {
    setCart((prev) => prev.filter((it) => !isCartItemInactive(it)));
    setServerInactiveIds([]);
    setCheckoutError('');
  }

  const totalItems = cart.reduce((acc, it) => acc + it.qty, 0);
  const subtotalCents = cart.reduce(
    (acc, it) => acc + (it.unitPriceCents + it.optionsTotalCents) * it.qty,
    0
  );
  const selectedZone = deliveryZones.find((z) => z.id === selectedZoneId);
  const deliveryFeeCents =
    deliveryType === 'delivery' ? selectedZone?.feeCents ?? 0 : 0;
  const discountCents = couponApplied?.discountCents ?? 0;
  const grandTotalCents = Math.max(0, subtotalCents - discountCents + deliveryFeeCents);

  function openProduct(p: StoreProduct) {
    setSelectedProduct(p);
    setSelectedOptions({});
    setProdQty(1);
    setProdNotes('');
    setProdError('');
  }

  function changeOption(group: StoreOptionGroup, itemId: string, delta: number) {
    setSelectedOptions((prev) => {
      const current = prev[itemId] ?? 0;
      const groupTotal = group.items.reduce((s, it) => s + (prev[it.id] ?? 0), 0);
      if (delta > 0 && groupTotal >= group.maxSelect) {
        if (group.maxSelect === 1) {
          const cleared = { ...prev };
          for (const it of group.items) delete cleared[it.id];
          cleared[itemId] = 1;
          return cleared;
        }
        return prev;
      }
      const next = Math.max(0, current + delta);
      return { ...prev, [itemId]: next };
    });
  }

  function confirmAddProduct() {
    if (!selectedProduct) return;
    for (const grp of selectedProduct.optionGroups) {
      const total = grp.items.reduce((s, it) => s + (selectedOptions[it.id] ?? 0), 0);
      const minNeeded = grp.required ? Math.max(1, grp.minSelect) : grp.minSelect;
      if (total < minNeeded) {
        setProdError(`Selecione pelo menos ${minNeeded} opção em "${grp.name}".`);
        return;
      }
    }

    const opts: CartItem['options'] = [];
    let optionsTotalCents = 0;
    for (const grp of selectedProduct.optionGroups) {
      for (const it of grp.items) {
        const q = selectedOptions[it.id] ?? 0;
        if (q > 0) {
          optionsTotalCents += it.priceCents * q;
          opts.push({
            optionItemId: it.id,
            groupName: grp.name,
            name: it.name,
            priceCents: it.priceCents,
            qty: q,
          });
        }
      }
    }

    const unitPriceCents =
      selectedProduct.promoPriceCents !== null && selectedProduct.promoPriceCents > 0
        ? selectedProduct.promoPriceCents
        : selectedProduct.priceCents;

    const item: CartItem = {
      key: `${selectedProduct.id}-${Date.now()}`,
      product: selectedProduct,
      qty: prodQty,
      notes: prodNotes.trim(),
      options: opts,
      unitPriceCents,
      optionsTotalCents,
    };

    setCart((prev) => [...prev, item]);
    setSelectedProduct(null);
    setCheckoutStep('cart');
  }

  const modalUnitTotal = useMemo(() => {
    if (!selectedProduct) return 0;
    const base =
      selectedProduct.promoPriceCents !== null && selectedProduct.promoPriceCents > 0
        ? selectedProduct.promoPriceCents
        : selectedProduct.priceCents;
    let extra = 0;
    for (const grp of selectedProduct.optionGroups) {
      for (const it of grp.items) {
        extra += (selectedOptions[it.id] ?? 0) * it.priceCents;
      }
    }
    return (base + extra) * prodQty;
  }, [selectedProduct, selectedOptions, prodQty]);

  async function applyCoupon() {
    setCouponMsg('');
    if (!couponInput.trim()) return;
    try {
      const res = await fetch(
        `/api/public/stores/${encodeURIComponent(store.slug)}/validate-coupon`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: couponInput.trim(), subtotalCents }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setCouponApplied(null);
        setCouponMsg(data.error || 'Cupom inválido.');
        return;
      }
      setCouponApplied({ code: data.code, discountCents: data.discountCents });
      setCouponMsg(
        `Cupom ${data.code} aplicado: -${formatCentsBRL(data.discountCents)}`
      );
    } catch {
      setCouponMsg('Erro ao validar cupom.');
    }
  }

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    setCheckoutError('');
    if (cart.length === 0) {
      setCheckoutError('Seu carrinho está vazio.');
      return;
    }
    if (inactiveCartItems.length > 0) {
      const names = inactiveCartItems.map((i) => `"${i.product.name}"`).join(', ');
      setCheckoutError(
        `Pedido abortado: o(s) item(ns) ${names} estão inativos no momento. Remova-os do carrinho para continuar.`
      );
      return;
    }
    if (store.minOrderCents > 0 && subtotalCents < store.minOrderCents) {
      setCheckoutError(
        `Pedido mínimo desta loja: ${formatCentsBRL(store.minOrderCents)}.`
      );
      return;
    }
    if (deliveryType === 'delivery') {
      const nb = selectedZone?.neighborhood || neighborhood;
      if (!street.trim() || !number.trim() || !nb.trim()) {
        setCheckoutError('Preencha rua, número e bairro para entrega.');
        return;
      }
    }
    if (!customerName.trim() || customerWhatsapp.replace(/\D/g, '').length < 10) {
      setCheckoutError('Informe seu nome e WhatsApp com DDD.');
      return;
    }

    setSubmitting(true);
    try {
      const changeCents =
        paymentMethod === 'cash' && needChange
          ? Math.round((Number(changeValue.replace(',', '.')) || 0) * 100)
          : null;

      const res = await fetch('/api/public/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeSlug: store.slug,
          deliveryType,
          scheduledFor: scheduledFor.trim() || null,
          customerName: customerName.trim(),
          customerWhatsapp: customerWhatsapp.trim(),
          customerDocument: customerDocument.trim() || null,
          deliveryZoneId: deliveryType === 'delivery' ? selectedZoneId || null : null,
          addressStreet: street.trim() || null,
          addressNumber: number.trim() || null,
          addressComplement: complement.trim() || null,
          addressNeighborhood: selectedZone?.neighborhood || neighborhood.trim() || null,
          addressReference: reference.trim() || null,
          paymentMethod,
          paymentDetail:
            paymentMethod === 'card' ? `${cardType} - ${cardBrand}` : null,
          changeForCents: changeCents,
          notes: generalNotes.trim() || null,
          couponCode: couponApplied?.code || null,
          items: cart.map((c) => ({
            productId: c.product.id,
            qty: c.qty,
            notes: c.notes || null,
            options: c.options.map((o) => ({
              optionItemId: o.optionItemId,
              qty: o.qty,
            })),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (
          Array.isArray(data.inactiveProductIds) &&
          data.inactiveProductIds.length > 0
        ) {
          setServerInactiveIds((prev) => [
            ...new Set([...prev, ...data.inactiveProductIds]),
          ]);
        }
        setCheckoutError(data.error || 'Erro ao finalizar pedido.');
        return;
      }

      const rec: LocalOrderRecord = {
        orderNumber: data.order.orderNumber,
        publicToken: data.order.publicToken,
        status: data.order.status,
        totalCents: data.order.totalCents,
        createdAt: data.order.createdAt,
        storeName: store.name,
        storeSlug: store.slug,
      };
      const nextLocal = [rec, ...storeOrders].slice(0, 20);
      setStoreOrders(nextLocal);
      try {
        localStorage.setItem('hiperfome_last_phone', customerWhatsapp.trim());
        localStorage.setItem(`hiperfome_orders_${store.slug}`, JSON.stringify(nextLocal));
        const globalRaw = localStorage.getItem('hiperfome_recent_orders');
        const globalList = globalRaw ? JSON.parse(globalRaw) : [];
        localStorage.setItem(
          'hiperfome_recent_orders',
          JSON.stringify([rec, ...(Array.isArray(globalList) ? globalList : [])].slice(0, 30))
        );
      } catch {
        // ignore
      }

      setCreatedOrder({
        orderNumber: data.order.orderNumber,
        publicToken: data.order.publicToken,
        trackingUrl: data.order.trackingUrl,
        whatsappUrl: data.whatsappUrl,
        totalCents: data.order.totalCents,
      });
      setCart([]);
      setCouponApplied(null);
      setCouponInput('');
      setCheckoutStep('done');

      // Abre janela do WhatsApp da loja imediatamente (conforme solicitado pelo usuário)
      if (data.whatsappUrl) {
        window.open(data.whatsappUrl, '_blank', 'noopener,noreferrer');
      }
    } catch {
      setCheckoutError('Falha de comunicação ao enviar o pedido.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookupOrders(e: React.FormEvent) {
    e.preventDefault();
    if (!lookupPhone.trim()) return;
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/public/orders/lookup?phone=${encodeURIComponent(
          lookupPhone
        )}&storeSlug=${encodeURIComponent(store.slug)}`
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.orders)) {
        setStoreOrders(data.orders);
      }
    } finally {
      setLookupLoading(false);
    }
  }

  const fullAddress = [
    store.street && store.number ? `${store.street}, ${store.number}` : store.street,
    store.neighborhood,
    store.city && store.state ? `${store.city}/${store.state}` : store.city,
  ]
    .filter(Boolean)
    .join(' - ');

  const mapsUrl = fullAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`
    : null;

  return (
    <div className="min-h-dvh bg-[#F4F4F4] pb-24">
      {/* Banner e Cabeçalho Exclusivo da Loja (SEM link para marketplace!) */}
      <div className="bg-[#EAB32B]">
        <div className="max-w-4xl mx-auto">
          <div className="relative h-32 sm:h-48 bg-[#1A1A1A] overflow-hidden">
            {store.bannerUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.bannerUrl}
                alt={store.name}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-r from-[#D93829] via-[#E05324] to-[#EAB32B]" />
            )}
            <div className="absolute top-3 right-3 flex items-center gap-2">
              <PwaInstallButton appName={store.name} variant="pill" />
            </div>
          </div>

          <div className="bg-white px-4 pb-4 pt-3 border-b border-[#E6E6E6] shadow-sm">
            <div className="flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left gap-2.5 sm:gap-4">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-4 border-white shadow-md overflow-hidden bg-white shrink-0 -mt-12 sm:-mt-14 relative z-10">
                {store.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={store.logoUrl}
                    alt={store.name}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full bg-[#EAB32B] flex items-center justify-center font-black text-2xl text-[#1A1A1A]">
                    {store.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 w-full">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-[#1A1A1A] leading-tight">
                    {store.name}
                  </h1>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                      store.isOpen
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#1A1A1A] text-white'
                    }`}
                  >
                    {store.statusLabel}
                  </span>
                </div>
                {fullAddress && (
                  <a
                    href={mapsUrl ?? '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center sm:justify-start gap-1 text-xs text-[#666] hover:text-[#D93829] mt-1 max-w-full"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{fullAddress}</span>
                  </a>
                )}
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mt-2 text-xs font-bold text-[#333]">
                  {store.acceptsDelivery && (
                    <span className="inline-flex items-center gap-1">
                      <Bike className="w-3.5 h-3.5 text-[#D93829]" />
                      Entrega {store.deliveryTimeMin}-{store.deliveryTimeMax}min
                    </span>
                  )}
                  {store.acceptsPickup && (
                    <span className="inline-flex items-center gap-1">
                      <StoreIcon className="w-3.5 h-3.5 text-[#D93829]" />
                      Retirada {store.pickupTimeMin}min
                    </span>
                  )}
                  {store.minOrderCents > 0 && (
                    <span className="text-[#666]">
                      Mínimo: {formatCentsBRL(store.minOrderCents)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-2 mt-3 pt-3 border-t border-[#F0F0F0]">
              <button
                type="button"
                onClick={() => setInfoModal('payments')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#F7F7F7] hover:bg-[#EFEFEF] text-xs font-bold text-[#333] cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5 text-[#D93829]" />
                Pagamentos
              </button>
              <button
                type="button"
                onClick={() => setInfoModal('hours')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#F7F7F7] hover:bg-[#EFEFEF] text-xs font-bold text-[#333] cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-[#D93829]" />
                Horários
              </button>
              <button
                type="button"
                onClick={() => setInfoModal('info')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#F7F7F7] hover:bg-[#EFEFEF] text-xs font-bold text-[#333] cursor-pointer"
              >
                <Info className="w-3.5 h-3.5 text-[#D93829]" />
                Sobre
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Conteúdo principal conforme aba selecionada */}
      <main className="max-w-4xl mx-auto px-4 pt-4">
        {tab === 'menu' && (
          <div className="space-y-4">
            {/* Busca */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#888] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar no cardápio..."
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#E0E0E0] focus:border-[#EAB32B] outline-none text-sm"
              />
            </div>

            {/* Categorias horizontais */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 sticky top-0 bg-[#F4F4F4] z-10 py-1.5">
              {categories.map((cat) => (
                <a
                  key={cat.id}
                  href={`#cat-${cat.id}`}
                  onClick={() => setActiveCatId(cat.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border transition ${
                    activeCatId === cat.id
                      ? 'bg-[#D93829] text-white border-[#D93829]'
                      : 'bg-white text-[#333] border-[#E0E0E0]'
                  }`}
                >
                  {cat.name}
                </a>
              ))}
            </div>

            {/* Lista de produtos */}
            {filteredCategories.map((cat) => (
              <section key={cat.id} id={`cat-${cat.id}`} className="scroll-mt-16 space-y-2.5">
                <div className="pt-2">
                  <h2 className="text-lg font-black text-[#1A1A1A]">{cat.name}</h2>
                  {cat.description && (
                    <p className="text-xs text-[#666]">{cat.description}</p>
                  )}
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  {cat.products.map((prod) => {
                    const hasPromo =
                      prod.promoPriceCents !== null &&
                      prod.promoPriceCents > 0 &&
                      prod.promoPriceCents < prod.priceCents;
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => openProduct(prod)}
                        className="hf-card p-3 flex gap-3 text-left border-l-4 border-l-[#D93829] hover:shadow-md hover:border-[#EAB32B] transition cursor-pointer"
                      >
                        {prod.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            className="w-24 h-24 rounded-xl object-cover shrink-0 bg-[#FAFAFA]"
                          />
                        ) : (
                          <div className="w-24 h-24 rounded-xl bg-[#FFF6DC] flex items-center justify-center shrink-0">
                            <UtensilsCrossed className="w-7 h-7 text-[#EAB32B]" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="font-extrabold text-sm text-[#1A1A1A] leading-snug">
                                {prod.name}
                              </h3>
                              {prod.badge && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-[#EAB32B] text-[#1A1A1A]">
                                  {prod.badge}
                                </span>
                              )}
                            </div>
                            {prod.description && (
                              <p className="text-xs text-[#666] line-clamp-2 mt-1">
                                {prod.description}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-2">
                            <div className="flex items-baseline gap-2">
                              <span className="font-black text-base text-[#D93829] tabular">
                                {formatCentsBRL(
                                  hasPromo ? prod.promoPriceCents! : prod.priceCents
                                )}
                              </span>
                              {hasPromo && (
                                <span className="text-xs text-[#999] line-through tabular">
                                  {formatCentsBRL(prod.priceCents)}
                                </span>
                              )}
                            </div>
                            <span className="w-7 h-7 rounded-full bg-[#D93829] text-white flex items-center justify-center shrink-0">
                              <Plus className="w-4 h-4" />
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* Barra flutuante do carrinho quando há itens */}
            {totalItems > 0 && (
              <div className="fixed bottom-20 left-0 right-0 px-4 z-30 pointer-events-none">
                <div className="max-w-4xl mx-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('cart');
                      setCheckoutStep('cart');
                    }}
                    className="pointer-events-auto w-full h-14 px-5 rounded-xl bg-[#D93829] hover:bg-[#B92B1E] text-white shadow-xl flex items-center justify-between font-extrabold text-sm cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center text-xs">
                        {totalItems}
                      </span>
                      Ver carrinho
                    </span>
                    <span className="tabular text-base">
                      {formatCentsBRL(subtotalCents)}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'cart' && (
          <div className="space-y-4">
            {checkoutStep === 'done' && createdOrder ? (
              <div className="hf-card p-6 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h2 className="text-2xl font-black text-[#1A1A1A]">
                  Pedido #{createdOrder.orderNumber} enviado!
                </h2>
                <p className="text-sm text-[#555]">
                  Total: <strong>{formatCentsBRL(createdOrder.totalCents)}</strong>. Caso o WhatsApp não tenha aberto automaticamente, toque no botão abaixo para confirmar na loja agora:
                </p>
                <div className="space-y-2.5 max-w-sm mx-auto">
                  <a
                    href={createdOrder.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold text-sm"
                  >
                    <MessageCircle className="w-5 h-5" />
                    Enviar pedido no WhatsApp da loja
                  </a>
                  <Link
                    href={createdOrder.trackingUrl}
                    className="btn-hf-primary w-full"
                  >
                    Acompanhar status do pedido
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutStep('cart');
                      setTab('menu');
                    }}
                    className="btn-hf-secondary w-full"
                  >
                    Voltar ao cardápio
                  </button>
                </div>
              </div>
            ) : cart.length === 0 ? (
              <div className="hf-card p-10 text-center space-y-3">
                <ShoppingBasket className="w-12 h-12 text-[#CCC] mx-auto" />
                <p className="font-bold text-[#555]">Seu carrinho está vazio.</p>
                <button
                  type="button"
                  onClick={() => setTab('menu')}
                  className="btn-hf-primary"
                >
                  Ver cardápio
                </button>
              </div>
            ) : checkoutStep === 'cart' ? (
              <div className="space-y-4">
                <div className="hf-card p-5 space-y-3">
                  <h2 className="text-lg font-black text-[#1A1A1A]">
                    Produtos escolhidos
                  </h2>
                  {inactiveCartItems.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-[#D93829] space-y-2">
                      <p className="font-extrabold">
                        Um ou mais itens do seu carrinho ficaram inativos e não podem ser comprados:
                      </p>
                      <p className="text-[#555]">
                        {inactiveCartItems.map((i) => i.product.name).join(', ')}
                      </p>
                      <button
                        type="button"
                        onClick={removeInactiveCartItems}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D93829] text-white font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remover itens inativos
                      </button>
                    </div>
                  )}
                  <ul className="divide-y divide-[#EFEFEF]">
                    {cart.map((it) => {
                      const lineTotal =
                        (it.unitPriceCents + it.optionsTotalCents) * it.qty;
                      const inactive = isCartItemInactive(it);
                      return (
                        <li
                          key={it.key}
                          className={`py-3 flex gap-3 items-start ${
                            inactive ? 'bg-red-50/60 -mx-2 px-2 rounded-lg' : ''
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-extrabold text-sm text-[#1A1A1A]">
                                {it.product.name}
                              </p>
                              {inactive && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D93829] text-white">
                                  Inativo / Indisponível
                                </span>
                              )}
                            </div>
                            {it.options.map((opt, oi) => (
                              <p key={oi} className="text-xs text-[#666]">
                                + {opt.qty > 1 ? `${opt.qty}x ` : ''}
                                {opt.name}
                                {opt.priceCents > 0
                                  ? ` (${formatCentsBRL(opt.priceCents * opt.qty)})`
                                  : ''}
                              </p>
                            ))}
                            {it.notes && (
                              <p className="text-xs text-[#D93829] italic mt-0.5">
                                Obs: {it.notes}
                              </p>
                            )}
                            <p className="text-sm font-black text-[#D93829] mt-1 tabular">
                              {formatCentsBRL(lineTotal)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  it.qty <= 1
                                    ? prev.filter((x) => x.key !== it.key)
                                    : prev.map((x) =>
                                        x.key === it.key ? { ...x, qty: x.qty - 1 } : x
                                      )
                                )
                              }
                              className="w-8 h-8 rounded-lg border border-[#DDD] flex items-center justify-center cursor-pointer"
                            >
                              {it.qty <= 1 ? (
                                <Trash2 className="w-3.5 h-3.5 text-[#D93829]" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <span className="w-6 text-center font-bold text-sm">
                              {it.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((x) =>
                                    x.key === it.key ? { ...x, qty: x.qty + 1 } : x
                                  )
                                )
                              }
                              className="w-8 h-8 rounded-lg border border-[#DDD] flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="pt-3 border-t border-[#E6E6E6] flex justify-between text-base font-black">
                    <span>Subtotal</span>
                    <span className="text-[#D93829] tabular">
                      {formatCentsBRL(subtotalCents)}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTab('menu')}
                    className="btn-hf-secondary flex-1"
                  >
                    + Pedir mais
                  </button>
                  <button
                    type="button"
                    disabled={inactiveCartItems.length > 0}
                    onClick={() => setCheckoutStep('checkout')}
                    className="btn-hf-primary flex-1"
                  >
                    Finalizar pedido
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitOrder} className="space-y-4">
                {checkoutError && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-[#D93829] font-semibold space-y-2">
                    <p>{checkoutError}</p>
                    {inactiveCartItems.length > 0 && (
                      <button
                        type="button"
                        onClick={removeInactiveCartItems}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D93829] text-white text-xs font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remover itens inativos do carrinho
                      </button>
                    )}
                  </div>
                )}

                {/* Bloco 1: Celular primeiro (busca cadastro e preenche automático) */}
                <div className="hf-card p-5 space-y-3 border-2 border-[#EAB32B]">
                  <h2 className="text-base font-black">1. Informe seu celular (WhatsApp)</h2>
                  <p className="text-xs text-[#666]">
                    Se você já pediu antes, preenchemos seu nome e endereço automaticamente!
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      className="hf-input"
                      placeholder="(49) 99999-9999"
                      value={customerWhatsapp}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomerWhatsapp(val);
                        const d = val.replace(/\D/g, '');
                        if (d.length < 10) {
                          setPhoneLookupState('idle');
                          setLastLookedUpPhone('');
                        } else if (d.length === 11) {
                          void lookupCustomerByPhone(val);
                        }
                      }}
                      onBlur={() => {
                        if (customerWhatsapp.replace(/\D/g, '').length >= 10) {
                          void lookupCustomerByPhone(customerWhatsapp);
                        }
                      }}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => void lookupCustomerByPhone(customerWhatsapp, true)}
                      disabled={phoneLookupState === 'loading'}
                      className="btn-hf-yellow shrink-0 px-4 text-xs"
                    >
                      {phoneLookupState === 'loading' ? 'Buscando...' : 'Buscar'}
                    </button>
                  </div>
                  {phoneLookupState === 'found' && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                      Cadastro encontrado! Confira seus dados abaixo e confirme o pedido.
                    </div>
                  )}
                  {phoneLookupState === 'not_found' && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                      Primeiro pedido com este número! Preencha uma vez que salvaremos para os próximos pedidos.
                    </div>
                  )}
                </div>

                <div className="hf-card p-5 space-y-4">
                  <h2 className="text-base font-black">2. Seus dados e entrega</h2>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="hf-label">Seu nome *</label>
                      <input
                        className="hf-input"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="hf-label">CPF/CNPJ na nota (opcional)</label>
                      <input
                        className="hf-input"
                        value={customerDocument}
                        onChange={(e) => setCustomerDocument(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {store.acceptsDelivery && (
                      <button
                        type="button"
                        onClick={() => setDeliveryType('delivery')}
                        className={`p-3 rounded-xl border-2 text-sm font-bold cursor-pointer flex items-center justify-center gap-2 ${
                          deliveryType === 'delivery'
                            ? 'border-[#D93829] bg-red-50 text-[#D93829]'
                            : 'border-[#E6E6E6] text-[#555]'
                        }`}
                      >
                        <Bike className="w-4 h-4" /> Entrega
                      </button>
                    )}
                    {store.acceptsPickup && (
                      <button
                        type="button"
                        onClick={() => setDeliveryType('pickup')}
                        className={`p-3 rounded-xl border-2 text-sm font-bold cursor-pointer flex items-center justify-center gap-2 ${
                          deliveryType === 'pickup'
                            ? 'border-[#D93829] bg-red-50 text-[#D93829]'
                            : 'border-[#E6E6E6] text-[#555]'
                        }`}
                      >
                        <StoreIcon className="w-4 h-4" /> Retirada
                      </button>
                    )}
                  </div>

                  {deliveryType === 'delivery' && (
                    <div className="space-y-3">
                      {deliveryZones.length > 0 && (
                        <div>
                          <label className="hf-label">Bairro (calcula taxa)</label>
                          <select
                            className="hf-input"
                            value={selectedZoneId}
                            onChange={(e) => {
                              setSelectedZoneId(e.target.value);
                              const z = deliveryZones.find(
                                (x) => x.id === e.target.value
                              );
                              if (z) setNeighborhood(z.neighborhood);
                            }}
                          >
                            {deliveryZones.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.neighborhood} —{' '}
                                {z.feeCents === 0
                                  ? 'Grátis'
                                  : formatCentsBRL(z.feeCents)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {deliveryZones.length === 0 && (
                        <div>
                          <label className="hf-label">Bairro *</label>
                          <input
                            className="hf-input"
                            value={neighborhood}
                            onChange={(e) => setNeighborhood(e.target.value)}
                            required
                          />
                        </div>
                      )}
                      <div className="grid sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="hf-label">Rua / Avenida *</label>
                          <input
                            className="hf-input"
                            value={street}
                            onChange={(e) => setStreet(e.target.value)}
                            required
                          />
                        </div>
                        <div>
                          <label className="hf-label">Número *</label>
                          <input
                            className="hf-input"
                            value={number}
                            onChange={(e) => setNumber(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="hf-label">Complemento</label>
                          <input
                            className="hf-input"
                            placeholder="Apto, bloco..."
                            value={complement}
                            onChange={(e) => setComplement(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="hf-label">Ponto de referência</label>
                          <input
                            className="hf-input"
                            value={reference}
                            onChange={(e) => setReference(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {store.acceptsScheduling && (
                    <div>
                      <label className="hf-label inline-flex items-center gap-1.5">
                        <CalendarClock className="w-4 h-4 text-[#D93829]" />
                        Agendar horário (opcional)
                      </label>
                      <input
                        className="hf-input"
                        placeholder="Ex: Hoje às 20:30"
                        value={scheduledFor}
                        onChange={(e) => setScheduledFor(e.target.value)}
                      />
                    </div>
                  )}

                  <div>
                    <label className="hf-label">Observações do pedido</label>
                    <textarea
                      className="hf-input"
                      placeholder="Ex: sem guardanapo, interfone não funciona..."
                      value={generalNotes}
                      onChange={(e) => setGeneralNotes(e.target.value)}
                    />
                  </div>
                </div>

                <div className="hf-card p-5 space-y-3">
                  <h2 className="text-base font-black">3. Cupom e pagamento</h2>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-4 h-4 text-[#888] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        className="hf-input pl-9 uppercase"
                        placeholder="Cupom de desconto"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={applyCoupon}
                      className="btn-hf-secondary shrink-0 px-4"
                    >
                      Aplicar
                    </button>
                  </div>
                  {couponMsg && (
                    <p
                      className={`text-xs font-bold ${
                        couponApplied ? 'text-emerald-700' : 'text-[#D93829]'
                      }`}
                    >
                      {couponMsg}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-2">
                    {store.paymentMethods.pix && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('pix')}
                        className={`p-2.5 rounded-xl border-2 text-xs font-extrabold cursor-pointer ${
                          paymentMethod === 'pix'
                            ? 'border-[#D93829] bg-red-50 text-[#D93829]'
                            : 'border-[#E6E6E6] text-[#555]'
                        }`}
                      >
                        Pix
                      </button>
                    )}
                    {(store.paymentMethods.cardCredit ||
                      store.paymentMethods.cardDebit) && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('card')}
                        className={`p-2.5 rounded-xl border-2 text-xs font-extrabold cursor-pointer ${
                          paymentMethod === 'card'
                            ? 'border-[#D93829] bg-red-50 text-[#D93829]'
                            : 'border-[#E6E6E6] text-[#555]'
                        }`}
                      >
                        Cartão
                      </button>
                    )}
                    {store.paymentMethods.cash && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('cash')}
                        className={`p-2.5 rounded-xl border-2 text-xs font-extrabold cursor-pointer ${
                          paymentMethod === 'cash'
                            ? 'border-[#D93829] bg-red-50 text-[#D93829]'
                            : 'border-[#E6E6E6] text-[#555]'
                        }`}
                      >
                        Dinheiro
                      </button>
                    )}
                  </div>

                  {paymentMethod === 'card' && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <select
                        className="hf-input text-sm"
                        value={cardType}
                        onChange={(e) =>
                          setCardType(e.target.value as 'Crédito' | 'Débito')
                        }
                      >
                        {store.paymentMethods.cardCredit && (
                          <option value="Crédito">Crédito</option>
                        )}
                        {store.paymentMethods.cardDebit && (
                          <option value="Débito">Débito</option>
                        )}
                      </select>
                      <select
                        className="hf-input text-sm"
                        value={cardBrand}
                        onChange={(e) => setCardBrand(e.target.value)}
                      >
                        {store.paymentMethods.cardBrands.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {paymentMethod === 'cash' && (
                    <div className="space-y-2 pt-1">
                      <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={needChange}
                          onChange={(e) => setNeedChange(e.target.checked)}
                        />
                        Preciso de troco
                      </label>
                      {needChange && (
                        <input
                          className="hf-input"
                          placeholder="Troco para quanto? Ex: 50,00"
                          value={changeValue}
                          onChange={(e) => setChangeValue(e.target.value)}
                        />
                      )}
                    </div>
                  )}

                  <div className="border-t border-[#E6E6E6] pt-3 space-y-1 text-sm">
                    <div className="flex justify-between text-[#555]">
                      <span>Subtotal</span>
                      <span className="tabular">{formatCentsBRL(subtotalCents)}</span>
                    </div>
                    {discountCents > 0 && (
                      <div className="flex justify-between text-emerald-700 font-bold">
                        <span>Desconto</span>
                        <span className="tabular">-{formatCentsBRL(discountCents)}</span>
                      </div>
                    )}
                    {deliveryType === 'delivery' && (
                      <div className="flex justify-between text-[#555]">
                        <span>Taxa de entrega</span>
                        <span className="tabular">
                          {formatCentsBRL(deliveryFeeCents)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-lg font-black text-[#D93829] pt-1">
                      <span>Total a pagar</span>
                      <span className="tabular">{formatCentsBRL(grandTotalCents)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep('cart')}
                    className="btn-hf-secondary px-5"
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-hf-primary flex-1 text-sm"
                  >
                    <MessageCircle className="w-4 h-4" />
                    {submitting
                      ? 'Enviando...'
                      : 'Confirmar e abrir WhatsApp'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="hf-card p-5 space-y-3">
              <h2 className="text-lg font-black">Seus pedidos em {store.name}</h2>
              <form onSubmit={handleLookupOrders} className="flex gap-2">
                <input
                  type="tel"
                  className="hf-input"
                  placeholder="Buscar por WhatsApp com DDD"
                  value={lookupPhone}
                  onChange={(e) => setLookupPhone(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="btn-hf-primary shrink-0 px-4 text-sm"
                >
                  Buscar
                </button>
              </form>
            </div>

            {storeOrders.length === 0 ? (
              <div className="hf-card p-8 text-center text-sm text-[#666]">
                Nenhum pedido encontrado ainda.
              </div>
            ) : (
              <div className="space-y-2.5">
                {storeOrders.map((o) => (
                  <Link
                    key={o.publicToken}
                    href={`/pedido/${o.publicToken}`}
                    className="hf-card p-4 flex items-center justify-between gap-3 hover:border-[#EAB32B]"
                  >
                    <div>
                      <p className="font-black text-[#1A1A1A]">
                        Pedido #{o.orderNumber}
                      </p>
                      <p className="text-xs text-[#666]">
                        {formatDateTimeBR(o.createdAt)}
                      </p>
                    </div>
                    <div className="text-right space-y-1">
                      <OrderStatusBadge status={o.status} />
                      <p className="font-black text-sm tabular">
                        {formatCentsBRL(o.totalCents)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'info' && (
          <div className="hf-card p-5 space-y-4">
            <h2 className="text-lg font-black">{store.name}</h2>
            {store.description && (
              <p className="text-sm text-[#555]">{store.description}</p>
            )}
            <div className="space-y-2.5 text-sm">
              {fullAddress && (
                <a
                  href={mapsUrl ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 text-[#333] hover:text-[#D93829]"
                >
                  <MapPin className="w-4 h-4 text-[#D93829]" />
                  <span>{fullAddress}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <a
                href={buildWhatsappUrl(store.whatsapp, `Olá, ${store.name}!`)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 text-emerald-700 font-bold"
              >
                <MessageCircle className="w-4 h-4" />
                Chamar no WhatsApp
              </a>
              {store.phone && (
                <a
                  href={`tel:${store.phone}`}
                  className="flex items-center gap-2.5 text-[#333]"
                >
                  <Phone className="w-4 h-4 text-[#D93829]" />
                  {store.phone}
                </a>
              )}
              {store.instagram && (
                <a
                  href={`https://instagram.com/${store.instagram.replace('@', '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 text-[#333]"
                >
                  <Instagram className="w-4 h-4 text-[#D93829]" />
                  {store.instagram}
                </a>
              )}
            </div>

            <div className="pt-3 border-t border-[#EFEFEF] flex flex-wrap items-center justify-between gap-3">
              <PwaInstallButton appName={store.name} variant="banner" />
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#128C7E] hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Suporte técnico: {SUPPORT_WHATSAPP_DISPLAY}
              </a>
            </div>
          </div>
        )}

        <footer className="pt-6 pb-2 text-center text-[11px] text-[#777]">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#666] hover:text-[#128C7E]"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
              Suporte Hiper Fome: {SUPPORT_WHATSAPP_DISPLAY}
            </a>
            <span className="text-[#CCC]">•</span>
            <a
              href={COMPANY_WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#666] hover:text-[#D93829]"
            >
              <Globe className="w-3.5 h-3.5" />
              {COMPANY_NAME}
            </a>
          </div>
        </footer>
      </main>

      {/* Barra inferior amarela fixa (4 ícones) fiel ao folheto */}
      <nav
        aria-label="Menu da loja"
        className="fixed bottom-0 left-0 right-0 bg-[#EAB32B] border-t border-[#D49D1A] z-40"
      >
        <div className="max-w-4xl mx-auto grid grid-cols-4 h-16">
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold cursor-pointer ${
              tab === 'menu' ? 'text-[#1A1A1A]' : 'text-white'
            }`}
          >
            <UtensilsCrossed className="w-5 h-5" />
            <span>Cardápio</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold cursor-pointer ${
              tab === 'orders' ? 'text-[#1A1A1A]' : 'text-white'
            }`}
          >
            <ClipboardList className="w-5 h-5" />
            <span>Pedidos</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('cart')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold cursor-pointer relative ${
              tab === 'cart' ? 'text-[#1A1A1A]' : 'text-white'
            }`}
          >
            <ShoppingBasket className="w-5 h-5" />
            <span>Carrinho</span>
            {totalItems > 0 && (
              <span className="absolute top-1.5 right-6 sm:right-14 w-5 h-5 rounded-full bg-[#D93829] text-white text-[10px] font-black flex items-center justify-center">
                {totalItems}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('info')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold cursor-pointer ${
              tab === 'info' ? 'text-[#1A1A1A]' : 'text-white'
            }`}
          >
            <Info className="w-5 h-5" />
            <span>Loja</span>
          </button>
        </div>
      </nav>

      {/* Modal de Produto e Adicionais */}
      <NativeDialog
        open={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        title={selectedProduct?.name ?? ''}
        maxWidth="520px"
      >
        {selectedProduct && (
          <div className="space-y-4">
            {selectedProduct.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selectedProduct.imageUrl}
                alt={selectedProduct.name}
                className="w-full h-44 object-cover rounded-xl bg-[#FAFAFA]"
              />
            )}
            {selectedProduct.description && (
              <p className="text-sm text-[#555]">{selectedProduct.description}</p>
            )}

            {selectedProduct.optionGroups.map((grp) => (
              <div
                key={grp.id}
                className="border border-[#E6E6E6] rounded-xl overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-[#FAFAFA] border-b border-[#E6E6E6] flex items-center justify-between">
                  <div>
                    <p className="text-sm font-black text-[#1A1A1A]">{grp.name}</p>
                    <p className="text-[11px] text-[#666]">
                      Mín: {grp.required ? Math.max(1, grp.minSelect) : grp.minSelect} |
                      Máx: {grp.maxSelect}
                    </p>
                  </div>
                  {grp.required && (
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-[#1A1A1A] text-white">
                      Obrigatório
                    </span>
                  )}
                </div>
                <ul className="divide-y divide-[#EFEFEF]">
                  {grp.items.map((it) => {
                    const q = selectedOptions[it.id] ?? 0;
                    return (
                      <li
                        key={it.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#1A1A1A]">
                            {it.name}
                          </p>
                          <p className="text-xs font-bold text-[#D93829] tabular">
                            {it.priceCents > 0
                              ? `+ ${formatCentsBRL(it.priceCents)}`
                              : 'Grátis'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {q > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => changeOption(grp, it.id, -1)}
                                className="w-7 h-7 rounded-lg border border-[#DDD] flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-4 text-center text-sm font-bold">
                                {q}
                              </span>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => changeOption(grp, it.id, 1)}
                            className="w-7 h-7 rounded-lg bg-[#D93829] text-white flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            <div>
              <label className="hf-label">Observação (opcional)</label>
              <textarea
                className="hf-input"
                placeholder="Ex: sem cebola, carne bem passada..."
                value={prodNotes}
                onChange={(e) => setProdNotes(e.target.value)}
              />
            </div>

            {prodError && (
              <p className="text-xs font-bold text-[#D93829]">{prodError}</p>
            )}

            <div className="flex items-center gap-3 pt-2">
              <div className="flex items-center gap-2 border border-[#DDD] rounded-xl px-2 h-11">
                <button
                  type="button"
                  onClick={() => setProdQty((q) => Math.max(1, q - 1))}
                  className="p-1 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-5 text-center font-black">{prodQty}</span>
                <button
                  type="button"
                  onClick={() => setProdQty((q) => q + 1)}
                  className="p-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={confirmAddProduct}
                className="btn-hf-primary flex-1 justify-between"
              >
                <span>Adicionar</span>
                <span className="tabular">{formatCentsBRL(modalUnitTotal)}</span>
              </button>
            </div>
          </div>
        )}
      </NativeDialog>

      {/* Modais de Horários / Pagamentos / Informações */}
      <NativeDialog
        open={infoModal === 'hours'}
        onClose={() => setInfoModal(null)}
        title="Horários de funcionamento"
        maxWidth="400px"
      >
        <ul className="divide-y divide-[#EFEFEF] text-sm">
          {store.hours.map((h) => (
            <li key={h.day} className="py-2 flex justify-between">
              <span className="font-bold">{h.label}</span>
              <span className={h.open ? 'text-[#333]' : 'text-[#999]'}>
                {h.open ? `${h.start} às ${h.end}` : 'Fechado'}
              </span>
            </li>
          ))}
        </ul>
      </NativeDialog>

      <NativeDialog
        open={infoModal === 'payments'}
        onClose={() => setInfoModal(null)}
        title="Formas de pagamento"
        maxWidth="400px"
      >
        <ul className="space-y-2 text-sm">
          {store.paymentMethods.pix && <li>• <strong>Pix</strong> (na entrega ou chave da loja)</li>}
          {store.paymentMethods.cash && <li>• <strong>Dinheiro</strong> (com opção de troco)</li>}
          {store.paymentMethods.cardDebit && <li>• <strong>Cartão de Débito</strong></li>}
          {store.paymentMethods.cardCredit && <li>• <strong>Cartão de Crédito</strong></li>}
          {store.paymentMethods.cardBrands.length > 0 && (
            <li className="text-xs text-[#666] pt-2">
              Bandeiras aceitas: {store.paymentMethods.cardBrands.join(', ')}
            </li>
          )}
        </ul>
      </NativeDialog>

      <NativeDialog
        open={infoModal === 'info'}
        onClose={() => setInfoModal(null)}
        title={store.name}
        maxWidth="420px"
      >
        <div className="space-y-3 text-sm">
          {store.description && <p className="text-[#555]">{store.description}</p>}
          {fullAddress && (
            <p className="text-xs text-[#666]">
              <strong>Endereço:</strong> {fullAddress}
            </p>
          )}
          <a
            href={buildWhatsappUrl(store.whatsapp, `Olá, ${store.name}!`)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#25D366] text-white font-bold text-sm"
          >
            <MessageCircle className="w-4 h-4" />
            Falar no WhatsApp
          </a>
        </div>
      </NativeDialog>
    </div>
  );
}
