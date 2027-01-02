'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  ArrowLeft,
  CreditCard,
  QrCode,
  Sparkles,
  Copy,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Info,
  MessageCircle,
  Globe,
} from 'lucide-react';
import { HiperFomeLogo } from '@/components/HiperFomeLogo';
import { NativeDialog } from '@/components/NativeDialog';
import { formatCentsBRL, formatDateBR } from '@/lib/validators';
import {
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  COMPANY_NAME,
  COMPANY_WEBSITE_URL,
  COMPANY_WEBSITE_LABEL,
} from '@/lib/support';

interface PlanItem {
  id: string;
  name: string;
  tagline: string;
  priceCents: number;
  recommended: boolean;
  isTestOnly?: boolean;
  features: string[];
}

interface CurrentSub {
  planId: string;
  planName: string;
  status: string;
  priceCents: number;
  currentPeriodEnd: string;
  isExpired: boolean;
  trialDaysRemaining: number | null;
}

export default function PlanosPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [mpConfigured, setMpConfigured] = useState(false);
  const [hasUsedTrial, setHasUsedTrial] = useState(false);
  const [currentSub, setCurrentSub] = useState<CurrentSub | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [billingMode, setBillingMode] = useState<'pix' | 'checkout_pro' | 'recurring'>('pix');
  const [error, setError] = useState('');
  const [pixModal, setPixModal] = useState<{
    subscriptionId: string;
    planName: string;
    amountCents: number;
    qrCode: string;
    qrCodeBase64: string | null;
    paid: boolean;
    expired?: boolean;
  } | null>(null);
  const [pixCopied, setPixCopied] = useState(false);
  const [checkingPix, setCheckingPix] = useState(false);

  useEffect(() => {
    fetch('/api/billing/plans')
      .then((r) => r.json())
      .then((d) => {
        setPlans(d.plans ?? []);
        setMpConfigured(Boolean(d.mercadopagoConfigured));
        setHasUsedTrial(Boolean(d.hasUsedTrial));
        setCurrentSub(d.currentSubscription ?? null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!pixModal || pixModal.paid || pixModal.expired) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/billing/pix-status?subscriptionId=${encodeURIComponent(
            pixModal.subscriptionId
          )}`
        );
        if (!res.ok) return;
        const d = await res.json();
        if (d.paid) {
          setPixModal((p) => (p ? { ...p, paid: true } : null));
          window.setTimeout(() => {
            router.push('/painel?assinatura=ativada');
            router.refresh();
          }, 1200);
        } else if (d.expired) {
          setPixModal((p) => (p ? { ...p, expired: true } : null));
        }
      } catch {
        // ignore
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [pixModal, router]);

  async function handleStartTrial() {
    setError('');
    setSubmitting('trial');
    try {
      const res = await fetch('/api/billing/trial', { method: 'POST' });
      const data = await res.json();
      if (res.status === 401) {
        router.push('/cadastro');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Erro ao ativar teste.');
        return;
      }
      router.push('/painel');
      router.refresh();
    } finally {
      setSubmitting(null);
    }
  }

  async function handleSubscribe(planId: string) {
    setError('');
    setSubmitting(planId);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId, billingMode }),
      });
      const data = await res.json();
      if (res.status === 401) {
        router.push('/cadastro');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Erro ao iniciar pagamento.');
        return;
      }
      if (data.provider === 'mercadopago_pix' && data.qrCode) {
        setPixCopied(false);
        setPixModal({
          subscriptionId: data.subscriptionId,
          planName: data.planName,
          amountCents: data.amountCents,
          qrCode: data.qrCode,
          qrCodeBase64: data.qrCodeBase64 ?? null,
          paid: false,
        });
      } else if (data.provider === 'mercadopago' && data.redirectUrl) {
        window.location.href = data.redirectUrl;
      } else {
        router.push('/painel?assinatura=ativada');
        router.refresh();
      }
    } finally {
      setSubmitting(null);
    }
  }

  async function handleCheckPixNow() {
    if (!pixModal) return;
    setCheckingPix(true);
    try {
      const res = await fetch(
        `/api/billing/pix-status?subscriptionId=${encodeURIComponent(
          pixModal.subscriptionId
        )}`
      );
      if (res.ok) {
        const d = await res.json();
        if (d.paid) {
          setPixModal((p) => (p ? { ...p, paid: true } : null));
          window.setTimeout(() => {
            router.push('/painel?assinatura=ativada');
            router.refresh();
          }, 1200);
        }
      }
    } finally {
      setCheckingPix(false);
    }
  }

  const hasActivePaid = currentSub?.status === 'active' && !currentSub.isExpired;

  return (
    <div className="min-h-dvh bg-[#F4F4F4]">
      <header className="bg-[#EAB32B] border-b border-[#D49D1A]">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/">
            <HiperFomeLogo variant="compact" />
          </Link>
          <Link
            href="/painel"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1A1A1A]"
          >
            <ArrowLeft className="w-4 h-4" />
            Painel da loja
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-black text-[#1A1A1A]">
            Plano único, sem comissão!
          </h1>
          <p className="text-sm sm:text-base text-[#555]">
            Receba pedidos ilimitados pelo link exclusivo da sua loja e pelo marketplace Hiper Fome.
          </p>
        </div>

        {!loading && hasActivePaid && currentSub && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-black text-emerald-800">
                Assinatura {currentSub.planName} ativa
              </p>
              <p className="text-xs text-emerald-700">
                Válida até {formatDateBR(currentSub.currentPeriodEnd)}.
              </p>
            </div>
            <Link href="/painel" className="btn-hf-primary text-xs min-h-[38px]">
              Ir para o painel
            </Link>
          </div>
        )}

        {!loading && !hasUsedTrial && (
          <div className="p-5 rounded-xl bg-[#FFF6DC] border border-[#EAB32B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase text-[#9A5B00]">
                <Sparkles className="w-3.5 h-3.5" /> Recomendado para começar
              </span>
              <h2 className="text-lg font-black text-[#1A1A1A]">7 dias grátis — R$ 0,00</h2>
              <p className="text-xs text-[#555]">
                Teste todas as funcionalidades sem cadastrar cartão.
              </p>
            </div>
            <button
              type="button"
              disabled={submitting !== null}
              onClick={handleStartTrial}
              className="btn-hf-primary shrink-0"
            >
              {submitting === 'trial' ? 'Ativando...' : 'Ativar 7 dias grátis'}
            </button>
          </div>
        )}

        {!mpConfigured && !loading && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Modo Sandbox ativo:</strong> ao clicar em assinar, o plano será liberado em ambiente de teste.
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-bold text-[#D93829]">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {[
            { id: 'pix', label: 'Pix (QR Code na hora)', icon: QrCode },
            { id: 'checkout_pro', label: 'Cartão / Boleto', icon: CreditCard },
            { id: 'recurring', label: 'Cartão recorrente', icon: RefreshCw },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setBillingMode(m.id as typeof billingMode)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                  billingMode === m.id
                    ? 'bg-[#D93829] text-white border-[#D93829]'
                    : 'bg-white text-[#444] border-[#DDD]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-4">
          {plans.map((p) => (
            <div
              key={p.id}
              className={`hf-card p-6 sm:p-8 space-y-5 ${
                p.isTestOnly
                  ? 'border-amber-400 bg-amber-50'
                  : 'border-2 border-[#D93829] shadow-md'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  {p.isTestOnly ? (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white border border-amber-400 text-amber-900 mb-2">
                      Exclusivo para testes Mercado Pago
                    </span>
                  ) : (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#EAB32B] text-[#1A1A1A] mb-2">
                      Plano Único
                    </span>
                  )}
                  <h2 className="text-2xl font-black text-[#1A1A1A]">{p.name}</h2>
                  <p className="text-sm text-[#555] mt-1">{p.tagline}</p>
                </div>
                <div className="text-right">
                  <span className="text-4xl font-black text-[#D93829] tabular">
                    {formatCentsBRL(p.priceCents)}
                  </span>
                  <span className="block text-xs font-bold text-[#666]">por mês</span>
                </div>
              </div>

              <ul className="grid sm:grid-cols-2 gap-2.5 text-sm text-[#333]">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => handleSubscribe(p.id)}
                className="btn-hf-primary w-full min-h-[48px] text-base"
              >
                <CreditCard className="w-5 h-5" />
                {submitting === p.id
                  ? 'Processando...'
                  : p.isTestOnly
                  ? 'Testar pagamento de R$ 1,00'
                  : 'Assinar por R$ 49,90/mês'}
              </button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs pt-2">
          <a
            href={SUPPORT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-[#128C7E] hover:underline"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Precisa de ajuda? WhatsApp {SUPPORT_WHATSAPP_DISPLAY}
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
      </main>

      <NativeDialog
        open={Boolean(pixModal)}
        onClose={() => setPixModal(null)}
        title={
          pixModal?.paid
            ? 'Pagamento aprovado!'
            : `Pague com Pix — ${pixModal?.planName ?? ''}`
        }
        maxWidth="440px"
      >
        {pixModal &&
          (pixModal.paid ? (
            <div className="py-6 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <p className="font-black text-emerald-800">
                Assinatura ativada automaticamente!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-2xl font-black text-[#D93829] tabular">
                  {formatCentsBRL(pixModal.amountCents)}
                </p>
                <p className="text-xs text-[#666]">
                  Escaneie o QR Code ou use o Pix Copia e Cola.
                </p>
              </div>
              {pixModal.qrCodeBase64 && (
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:image/png;base64,${pixModal.qrCodeBase64}`}
                    alt="QR Code Pix"
                    className="w-52 h-52 border rounded-xl p-2 bg-white"
                  />
                </div>
              )}
              <div className="p-3 rounded-lg bg-[#F5F5F5] text-[11px] font-mono break-all max-h-20 overflow-y-auto">
                {pixModal.qrCode}
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(pixModal.qrCode);
                    setPixCopied(true);
                    window.setTimeout(() => setPixCopied(false), 2500);
                  } catch {
                    // ignore
                  }
                }}
                className="btn-hf-primary w-full"
              >
                {pixCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {pixCopied ? 'Código copiado!' : 'Copiar código Pix'}
              </button>
              <div className="flex items-center justify-between text-xs text-[#555]">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D93829]" />
                  Aguardando confirmação...
                </span>
                <button
                  type="button"
                  disabled={checkingPix}
                  onClick={handleCheckPixNow}
                  className="font-bold text-[#D93829] underline cursor-pointer"
                >
                  Já paguei
                </button>
              </div>
            </div>
          ))}
      </NativeDialog>
    </div>
  );
}
