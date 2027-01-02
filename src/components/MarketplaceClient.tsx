'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  Store,
  Clock,
  MapPin,
  ShoppingBag,
  ClipboardList,
  User,
  Home,
  Bike,
  ArrowRight,
  Sparkles,
  MessageCircle,
  Globe,
  X,
} from 'lucide-react';
import { HiperFomeLogo } from './HiperFomeLogo';
import { PwaInstallButton } from './PwaInstallButton';
import { formatCentsBRL } from '@/lib/validators';
import {
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  COMPANY_NAME,
  COMPANY_WEBSITE_URL,
  COMPANY_WEBSITE_LABEL,
} from '@/lib/support';

export interface MarketplaceStoreItem {
  id: string;
  slug: string;
  name: string;
  segment: string;
  description: string | null;
  city: string | null;
  state: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  deliveryTimeMin: number;
  deliveryTimeMax: number;
  pickupTimeMin: number;
  minOrderCents: number;
  minDeliveryFeeCents: number | null;
  acceptsDelivery: boolean;
  acceptsPickup: boolean;
  isOpen: boolean;
  statusLabel: string;
  statusDetail: string;
}

const SEGMENTS = [
  'Todas',
  'Lanches',
  'Pizzas',
  'Açaí',
  'Japonesa',
  'Marmitas',
  'Doces',
  'Bebidas',
];

function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function MarketplaceClient({
  initialStores,
}: {
  initialStores: MarketplaceStoreItem[];
}) {
  const [stores] = useState(initialStores);
  const [query, setQuery] = useState('');
  const [activeSegment, setActiveSegment] = useState('Todas');
  const [selectedState, setSelectedState] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [recentCount, setRecentCount] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('hiperfome_recent_orders');
      if (raw) {
        const parsed = JSON.parse(raw) as unknown[];
        setRecentCount(Array.isArray(parsed) ? parsed.length : 0);
      }
    } catch {
      // ignore
    }
  }, []);

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    for (const s of stores) {
      const st = s.state?.trim().toUpperCase();
      if (st) set.add(st);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [stores]);

  const availableCities = useMemo(() => {
    const map = new Map<string, { city: string; state: string; key: string }>();
    for (const s of stores) {
      const city = s.city?.trim();
      const state = s.state?.trim().toUpperCase() ?? '';
      if (!city) continue;
      if (selectedState && state !== selectedState) continue;
      const key = `${normalizeSearch(city)}|${state}`;
      if (!map.has(key)) {
        map.set(key, { city, state, key });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.city.localeCompare(b.city, 'pt-BR') || a.state.localeCompare(b.state, 'pt-BR')
    );
  }, [stores, selectedState]);

  function handleStateChange(nextState: string) {
    setSelectedState(nextState);
    if (selectedCity && nextState) {
      const belongs = stores.some(
        (s) =>
          (s.state?.trim().toUpperCase() ?? '') === nextState &&
          normalizeSearch(s.city ?? '') === normalizeSearch(selectedCity)
      );
      if (!belongs) setSelectedCity('');
    }
  }

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    const segNorm = normalizeSearch(activeSegment);
    const cityNorm = normalizeSearch(selectedCity);
    return stores.filter((s) => {
      if (selectedState && (s.state?.trim().toUpperCase() ?? '') !== selectedState) {
        return false;
      }
      if (cityNorm && normalizeSearch(s.city ?? '') !== cityNorm) {
        return false;
      }
      if (
        activeSegment !== 'Todas' &&
        !normalizeSearch(s.segment).includes(segNorm)
      ) {
        return false;
      }
      if (q) {
        const hay = normalizeSearch(
          `${s.name} ${s.segment} ${s.city ?? ''} ${s.state ?? ''} ${s.description ?? ''}`
        );
        return hay.includes(q);
      }
      return true;
    });
  }, [stores, query, activeSegment, selectedState, selectedCity]);

  const activeLocationLabel = selectedCity
    ? `${selectedCity}${selectedState ? ` - ${selectedState}` : ''}`
    : selectedState || '';

  return (
    <div className="min-h-dvh flex flex-col bg-[#F4F4F4] pb-20 md:pb-8">
      {/* Cabeçalho amarelo fiel ao folheto */}
      <header className="bg-[#EAB32B] border-b border-[#D49D1A] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="shrink-0">
            <HiperFomeLogo variant="compact" />
          </Link>

          <nav className="hidden md:flex items-center gap-4 text-sm font-bold text-[#1A1A1A]">
            <Link href="/" className="hover:text-[#D93829]">
              Restaurantes
            </Link>
            <Link href="/meus-pedidos" className="hover:text-[#D93829]">
              Meus Pedidos
            </Link>
            <Link href="/planos" className="hover:text-[#D93829]">
              Para Lojistas
            </Link>
            <a
              href={COMPANY_WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#D93829]"
            >
              <Globe className="w-3.5 h-3.5" />
              {COMPANY_NAME}
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PwaInstallButton appName="Hiper Fome" />
            <Link
              href="/entrar"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-[#D93829] text-white text-xs sm:text-sm font-extrabold hover:bg-[#B92B1E] whitespace-nowrap shadow-sm"
            >
              <User className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Lojista</span>
              <span className="hidden sm:inline">Área do Lojista</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero compacto amarelo + busca */}
      <section className="bg-[#EAB32B] pb-8 pt-4 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-2xl sm:text-4xl font-black text-[#1A1A1A] tracking-tight leading-tight">
            SUA MELHOR OPÇÃO DE PEDIR COMIDA ONLINE!
          </h1>
          <p className="text-sm sm:text-base font-semibold text-[#2E2510] mt-2">
            Escolha um restaurante abaixo, monte seu pedido pelo celular ou computador e acompanhe em tempo real.
          </p>

          <div className="mt-5 max-w-xl mx-auto relative">
            <Search className="w-5 h-5 text-[#777] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar restaurante, lanche, pizza, cidade..."
              className="w-full h-12 pl-11 pr-4 rounded-xl bg-white border-2 border-transparent focus:border-[#D93829] outline-none text-sm sm:text-base font-medium shadow-md"
            />
          </div>

          <div className="mt-2.5 max-w-xl mx-auto flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white/95 rounded-xl px-3 h-10 shadow-sm border border-[#D49D1A]/30 shrink-0 w-[132px] sm:w-[138px]">
              <MapPin className="w-4 h-4 text-[#D93829] shrink-0" />
              <select
                aria-label="Filtrar por estado (UF)"
                value={selectedState}
                onChange={(e) => handleStateChange(e.target.value)}
                className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#1A1A1A] outline-none cursor-pointer"
              >
                <option value="">Todas UFs</option>
                {availableStates.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center bg-white/95 rounded-xl px-3 h-10 shadow-sm border border-[#D49D1A]/30 flex-1 min-w-[160px]">
              <select
                aria-label="Filtrar por cidade"
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#1A1A1A] outline-none cursor-pointer"
              >
                <option value="">Todas as cidades</option>
                {availableCities.map((c) => (
                  <option key={c.key} value={c.city}>
                    {selectedState || !c.state ? c.city : `${c.city} - ${c.state}`}
                  </option>
                ))}
              </select>
            </div>

            {(selectedState || selectedCity) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedState('');
                  setSelectedCity('');
                }}
                className="inline-flex items-center gap-1 h-10 px-3 rounded-xl bg-[#1A1A1A] text-white text-xs font-bold hover:bg-[#333] cursor-pointer shrink-0 shadow-sm"
              >
                <X className="w-3.5 h-3.5" />
                Limpar
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 md:hidden">
            <Link
              href="/entrar"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1A1A1A] text-white text-xs font-extrabold shadow-sm"
            >
              <Store className="w-3.5 h-3.5 text-[#EAB32B]" />
              Sou lojista — Acessar Painel
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <main className="max-w-6xl w-full mx-auto px-4 -mt-4 flex-1 space-y-8">
        {/* Filtros de categoria */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 pt-2">
          {SEGMENTS.map((seg) => (
            <button
              key={seg}
              type="button"
              onClick={() => setActiveSegment(seg)}
              className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer border transition ${
                activeSegment === seg
                  ? 'bg-[#D93829] text-white border-[#D93829] shadow-sm'
                  : 'bg-white text-[#1A1A1A] border-[#E0E0E0] hover:border-[#EAB32B]'
              }`}
            >
              {seg}
            </button>
          ))}
        </div>

        {/* Lista de lojas */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-lg sm:text-xl font-black text-[#1A1A1A] flex flex-wrap items-center gap-2">
              <Store className="w-5 h-5 text-[#D93829]" />
              <span>Lojas disponíveis ({filtered.length})</span>
              {activeLocationLabel && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF6DC] border border-[#EAB32B] text-xs font-bold text-[#1A1A1A]">
                  <MapPin className="w-3 h-3 text-[#D93829]" />
                  {activeLocationLabel}
                </span>
              )}
            </h2>
          </div>

          {filtered.length === 0 ? (
            <div className="hf-card p-10 text-center space-y-2">
              <ShoppingBag className="w-10 h-10 text-[#BBB] mx-auto" />
              <p className="font-bold text-[#333]">Nenhuma loja encontrada para essa busca.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveSegment('Todas');
                  setSelectedState('');
                  setSelectedCity('');
                }}
                className="btn-hf-secondary mt-2 text-sm"
              >
                Ver todas as lojas
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((store) => (
                <Link
                  key={store.id}
                  href={`/loja/${store.slug}`}
                  className="hf-card overflow-hidden hover:border-[#EAB32B] hover:shadow-md transition group flex flex-col border-l-4 border-l-[#D93829]"
                >
                  <div className="h-28 bg-[#EAB32B]/25 relative overflow-hidden">
                    {store.bannerUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={store.bannerUrl}
                        alt={store.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-r from-[#D93829] to-[#EAB32B]" />
                    )}
                    <span
                      className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold shadow ${
                        store.isOpen
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#1A1A1A]/85 text-white'
                      }`}
                    >
                      {store.statusLabel}
                    </span>
                  </div>

                  <div className="p-4 flex gap-3 items-start flex-1">
                    <div className="w-14 h-14 rounded-xl overflow-hidden border-2 border-white shadow bg-[#FFF] shrink-0 -mt-9 relative z-10">
                      {store.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={store.logoUrl}
                          alt={store.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#EAB32B] flex items-center justify-center font-black text-lg text-[#1A1A1A]">
                          {store.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-extrabold text-[#1A1A1A] text-base leading-snug truncate">
                        {store.name}
                      </h3>
                      <p className="text-xs font-semibold text-[#D93829] mt-0.5">
                        {store.segment}
                      </p>
                      {store.description && (
                        <p className="text-xs text-[#666] line-clamp-2 mt-1">
                          {store.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-2.5 bg-[#FAFAFA] border-t border-[#EFEFEF] flex flex-wrap items-center justify-between gap-2 text-xs text-[#555] font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#D93829]" />
                      {store.deliveryTimeMin}-{store.deliveryTimeMax} min
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Bike className="w-3.5 h-3.5 text-[#D93829]" />
                      {store.minDeliveryFeeCents !== null
                        ? store.minDeliveryFeeCents === 0
                          ? 'Entrega grátis'
                          : `A partir de ${formatCentsBRL(store.minDeliveryFeeCents)}`
                        : 'Retirada'}
                    </span>
                    {store.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#888]" />
                        {store.city}
                        {store.state ? ` - ${store.state}` : ''}
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* CTA para donos de restaurantes */}
        <section className="rounded-2xl bg-[#1A1A1A] text-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#EAB32B] text-[#1A1A1A]">
              <Sparkles className="w-3.5 h-3.5" />
              Para restaurantes e lanchonetes
            </span>
            <h2 className="text-xl sm:text-2xl font-black leading-tight">
              Tenha seu próprio app de delivery por R$ 49,90/mês — sem comissão!
            </h2>
            <p className="text-sm text-[#D4D4D4]">
              Teste por <strong>7 dias grátis</strong> sem cartão. Você recebe seu link exclusivo para divulgar no WhatsApp e Instagram, além de aparecer grátis aqui no Hiper Fome.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
            <Link href="/cadastro" className="btn-hf-primary px-6 whitespace-nowrap">
              Cadastrar minha loja
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/planos" className="btn-hf-yellow px-5 whitespace-nowrap">
              Ver plano
            </Link>
          </div>
        </section>

        <footer className="text-center text-xs text-[#777] py-4 space-y-2">
          <p className="font-bold text-[#444]">
            HIPER FOME — Pra hora que a fome te ataca
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#25D366]/15 text-[#128C7E] font-bold hover:bg-[#25D366]/25"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Suporte Hiper Fome: {SUPPORT_WHATSAPP_DISPLAY}
            </a>
            <a
              href={COMPANY_WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1A1A1A]/10 text-[#1A1A1A] font-bold hover:bg-[#1A1A1A]/20"
            >
              <Globe className="w-3.5 h-3.5 text-[#D93829]" />
              Site {COMPANY_NAME} ({COMPANY_WEBSITE_LABEL})
            </a>
          </div>
          <p>
            © {new Date().getFullYear()}{' '}
            <a
              href={COMPANY_WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold hover:text-[#1A1A1A]"
            >
              {COMPANY_NAME}
            </a>{' '}
            •{' '}
            <a href="mailto:contato@fmssistemas.com.br" className="underline">
              contato@fmssistemas.com.br
            </a>
          </p>
        </footer>
      </main>

      {/* Barra inferior amarela fixa (mobile) fiel ao folheto */}
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-[#EAB32B] border-t border-[#D49D1A] z-40"
      >
        <div className="grid grid-cols-4 h-16">
          <Link
            href="/"
            className="flex flex-col items-center justify-center gap-0.5 text-white font-bold text-[11px]"
          >
            <Home className="w-5 h-5" />
            <span>Início</span>
          </Link>
          <Link
            href="/meus-pedidos"
            className="flex flex-col items-center justify-center gap-0.5 text-white font-bold text-[11px] relative"
          >
            <ClipboardList className="w-5 h-5" />
            <span>Pedidos</span>
            {recentCount > 0 && (
              <span className="absolute top-2 right-5 w-4 h-4 rounded-full bg-[#D93829] text-white text-[10px] font-black flex items-center justify-center">
                {recentCount > 9 ? '9+' : recentCount}
              </span>
            )}
          </Link>
          <Link
            href="/planos"
            className="flex flex-col items-center justify-center gap-0.5 text-white font-bold text-[11px]"
          >
            <Store className="w-5 h-5" />
            <span>Anunciar</span>
          </Link>
          <Link
            href="/entrar"
            className="flex flex-col items-center justify-center gap-0.5 text-[#1A1A1A] font-black text-[11px] bg-white/30"
          >
            <User className="w-5 h-5" />
            <span>Área Lojista</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
