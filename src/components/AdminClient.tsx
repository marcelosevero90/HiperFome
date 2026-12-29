'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Store,
  Users,
  DollarSign,
  ShoppingBag,
  RefreshCw,
  ExternalLink,
  Ban,
  CheckCircle2,
  CalendarPlus,
  Database,
  Sparkles,
  Loader2,
  Trash2,
  MessageCircle,
  Copy,
  Check,
  Eye,
  EyeOff,
} from 'lucide-react';
import { HiperFomeLogo } from './HiperFomeLogo';
import { SubscriptionStatusBadge } from './StatusBadge';
import { formatCentsBRL, formatDateBR, formatDateTimeBR } from '@/lib/validators';

interface OverviewData {
  infra: {
    dbMode: string;
    blobConfigured: boolean;
    mercadopagoConfigured: boolean;
    emailProvider: string;
    aiConfigured?: boolean;
    aiModel?: string;
  };
  kpis: {
    storesTotal: number;
    storesActive: number;
    usersTotal: number;
    ordersTotal: number;
    paidRevenueCents: number;
  };
  stores: Array<{
    id: string;
    name: string;
    slug: string;
    whatsapp: string;
    city: string | null;
    state: string | null;
    publishedInMarketplace: boolean;
    blockedAt: string | null;
    ownerName: string;
    ownerEmail: string;
    ordersCount: number;
    ordersVolumeCents: number;
    subscription: {
      status: string;
      planName: string;
      provider: string;
      currentPeriodEnd: string;
      expired: boolean;
    } | null;
  }>;
  users: Array<{
    id: string;
    name: string;
    email: string;
    isSuperAdmin: boolean;
    blockedAt: string | null;
    storesCount: number;
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    storeName: string;
    planName: string;
    amountCents: number;
    status: string;
    provider: string;
    paidAt: string | null;
    createdAt: string;
    notes: string | null;
  }>;
}

export default function AdminClient() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [tab, setTab] = useState<'stores' | 'users' | 'payments' | 'ai' | 'whatsapp'>('stores');
  const [error, setError] = useState('');

  // Parâmetros de IA DeepSeek
  const [aiEnabled, setAiEnabled] = useState(true);
  const [aiModel, setAiModel] = useState<'deepseek-chat' | 'deepseek-reasoner'>('deepseek-chat');
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiHasKey, setAiHasKey] = useState(false);
  const [aiMaskedKey, setAiMaskedKey] = useState('');
  const [aiKeySource, setAiKeySource] = useState<'db' | 'env' | 'none'>('none');
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiMsg, setAiMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Robô WhatsApp (fila)
  const [waRobot, setWaRobot] = useState<{
    connected: boolean;
    connectedAt: string | null;
    phoneNumber: string | null;
    queueToken: string;
    queueUrl: string;
    dispatchedCount: number;
  } | null>(null);
  const [showQueueToken, setShowQueueToken] = useState(false);
  const [copiedField, setCopiedField] = useState<'url' | 'token' | null>(null);
  const [waQueuePreview, setWaQueuePreview] = useState<string>('');
  const [rotatingToken, setRotatingToken] = useState(false);

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings', { cache: 'no-store' });
    if (!res.ok) return;
    const json = await res.json();
    const s = json.settings;
    if (s) {
      setAiEnabled(Boolean(s.aiHelpEnabled));
      setAiModel(s.deepseekModel === 'deepseek-reasoner' ? 'deepseek-reasoner' : 'deepseek-chat');
      setAiHasKey(Boolean(s.hasDeepseekApiKey));
      setAiMaskedKey(s.maskedKey ?? '');
      setAiKeySource(s.keySource ?? 'none');
      if (s.whatsappRobot) setWaRobot(s.whatsappRobot);
    }
  }, []);

  async function copyText(field: 'url' | 'token', text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2500);
    } catch {
      window.prompt('Copie o valor:', text);
    }
  }

  async function rotateRobotToken() {
    if (!window.confirm('Gerar novo token? O robô Windows 10 precisará atualizar o API_TOKEN no .env dele.')) return;
    setRotatingToken(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotateQueueToken: true }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.settings?.whatsappRobot) setWaRobot(json.settings.whatsappRobot);
        setShowQueueToken(true);
        setWaQueuePreview('Novo token gerado! Atualize o .env do robô no Windows 10.');
      }
    } finally {
      setRotatingToken(false);
    }
  }

  async function checkWaQueueNow() {
    setWaQueuePreview('Consultando fila...');
    const res = await fetch('/api/admin/whatsapp-queue', { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setWaQueuePreview(`Erro HTTP ${res.status}: ${json.error || 'falha'}`);
      return;
    }
    setWaQueuePreview(`HTTP 200 OK — ${json.count} pedido(s) pendente(s) na fila agora.`);
  }

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/overview', { cache: 'no-store' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Erro ao carregar admin.');
      return;
    }
    setData(json);
    setError('');
  }, []);

  useEffect(() => {
    load();
    loadSettings();
  }, [load, loadSettings]);

  async function saveAiSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingAi(true);
    setAiMsg(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aiHelpEnabled: aiEnabled,
          deepseekModel: aiModel,
          ...(aiKeyInput.trim() ? { deepseekApiKey: aiKeyInput.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAiMsg({ ok: false, text: json.error || 'Erro ao salvar parâmetros.' });
        return;
      }
      setAiKeyInput('');
      setAiMsg({ ok: true, text: 'Parâmetros de IA salvos com segurança (criptografado AES-256)!' });
      loadSettings();
      load();
    } finally {
      setSavingAi(false);
    }
  }

  async function clearAiKey() {
    if (!window.confirm('Remover a chave DeepSeek salva no banco?')) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearDeepseekApiKey: true }),
    });
    if (res.ok) {
      setAiMsg({ ok: true, text: 'Chave removida do banco.' });
      loadSettings();
      load();
    }
  }

  async function testAiConnection() {
    setTestingAi(true);
    setAiMsg(null);
    try {
      const res = await fetch('/api/admin/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: aiModel,
          ...(aiKeyInput.trim() ? { apiKey: aiKeyInput.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setAiMsg({ ok: false, text: json.error || 'Falha ao testar DeepSeek.' });
        return;
      }
      setAiMsg({
        ok: true,
        text: `Conexão OK com ${json.model}! Tempo de resposta: ${json.latencyMs} ms.`,
      });
    } finally {
      setTestingAi(false);
    }
  }

  async function storeAction(id: string, action: string, days?: number) {
    await fetch(`/api/admin/stores/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, days }),
    });
    load();
  }

  async function userAction(id: string, action: string) {
    await fetch(`/api/admin/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    load();
  }

  return (
    <div className="min-h-dvh bg-[#F4F4F4] pb-12">
      <header className="bg-[#1A1A1A] text-white border-b border-[#333] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/painel" className="text-sm font-bold inline-flex items-center gap-1.5 text-[#EAB32B]">
              <ArrowLeft className="w-4 h-4" />
              Painel
            </Link>
            <span className="font-black text-base">Admin — Hiper Fome</span>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Atualizar
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm font-bold text-[#D93829]">
            {error}
          </div>
        )}

        {!data ? (
          <div className="py-20 text-center space-y-3">
            <HiperFomeLogo variant="full" />
            <p className="text-sm text-[#666]">Carregando painel administrador...</p>
          </div>
        ) : (
          <>
            {data.infra.dbMode !== 'postgres' && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2.5">
                <Database className="w-5 h-5 shrink-0" />
                <div>
                  <strong>Aviso de banco de dados ({data.infra.dbMode}):</strong> configure a variável <code>DATABASE_URL</code> com um banco <strong>Neon PostgreSQL separado</strong> para persistência definitiva em produção.
                </div>
              </div>
            )}

            {/* Status dos serviços */}
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className={`px-3 py-1 rounded-full border ${data.infra.dbMode === 'postgres' ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
                Banco: {data.infra.dbMode}
              </span>
              <span className={`px-3 py-1 rounded-full border ${data.infra.blobConfigured ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
                Vercel Blob: {data.infra.blobConfigured ? 'Ativo' : 'Local / Pendente'}
              </span>
              <span className={`px-3 py-1 rounded-full border ${data.infra.mercadopagoConfigured ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
                Mercado Pago: {data.infra.mercadopagoConfigured ? 'Configurado' : 'Sandbox'}
              </span>
              <span className="px-3 py-1 rounded-full border bg-white border-[#DDD] text-[#444]">
                E-mail: {data.infra.emailProvider}
              </span>
              <span className={`px-3 py-1 rounded-full border ${data.infra.aiConfigured ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
                IA DeepSeek: {data.infra.aiConfigured ? `Ativa (${data.infra.aiModel})` : 'Não configurada'}
              </span>
              <span className={`px-3 py-1 rounded-full border ${waRobot?.connected ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-white border-[#DDD] text-[#555]'}`}>
                Robô WhatsApp: {waRobot?.connected ? 'Conectado' : 'Aguardando'}
              </span>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Lojas (ativas/total)', val: `${data.kpis.storesActive}/${data.kpis.storesTotal}`, icon: Store },
                { label: 'Usuários', val: data.kpis.usersTotal, icon: Users },
                { label: 'Pedidos totais', val: data.kpis.ordersTotal, icon: ShoppingBag },
                { label: 'Receita paga', val: formatCentsBRL(data.kpis.paidRevenueCents), icon: DollarSign },
              ].map((k) => {
                const Icon = k.icon;
                return (
                  <div key={k.label} className="hf-card p-4">
                    <div className="flex items-center justify-between text-xs font-bold text-[#666]">
                      <span>{k.label}</span>
                      <Icon className="w-4 h-4 text-[#D93829]" />
                    </div>
                    <p className="text-2xl font-black mt-1 tabular">{k.val}</p>
                  </div>
                );
              })}
            </div>

            {/* Abas */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'stores', label: `Lojas (${data.stores.length})` },
                { id: 'users', label: `Usuários (${data.users.length})` },
                { id: 'payments', label: `Pagamentos (${data.payments.length})` },
                { id: 'whatsapp', label: 'Robô WhatsApp' },
                { id: 'ai', label: 'IA / Parâmetros' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer border ${
                    tab === t.id
                      ? 'bg-[#D93829] text-white border-[#D93829]'
                      : 'bg-white text-[#333] border-[#DDD]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'stores' && (
              <div className="space-y-3">
                {data.stores.map((s) => (
                  <div key={s.id} className="hf-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-base">{s.name}</h3>
                        <SubscriptionStatusBadge
                          status={s.subscription?.status}
                          expired={s.subscription?.expired}
                        />
                        {s.blockedAt && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">
                            Bloqueada
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#666]">
                        {s.ownerName} ({s.ownerEmail}) • {s.ordersCount} pedidos ({formatCentsBRL(s.ordersVolumeCents)})
                      </p>
                      <p className="text-xs text-[#777]">
                        Link: <code>/loja/{s.slug}</code> • Vencimento:{' '}
                        {s.subscription ? formatDateBR(s.subscription.currentPeriodEnd) : '—'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <a
                        href={`/loja/${s.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-hf-secondary min-h-[34px] px-2.5 text-xs"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Abrir
                      </a>
                      <button
                        type="button"
                        onClick={() => storeAction(s.id, 'extend_days', 30)}
                        className="btn-hf-yellow min-h-[34px] px-2.5 text-xs"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" /> +30 dias
                      </button>
                      <button
                        type="button"
                        onClick={() => storeAction(s.id, 'toggle_marketplace')}
                        className="btn-hf-secondary min-h-[34px] px-2.5 text-xs"
                      >
                        {s.publishedInMarketplace ? 'Ocultar vitrine' : 'Exibir vitrine'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          storeAction(s.id, s.blockedAt ? 'unblock' : 'block')
                        }
                        className="px-2.5 min-h-[34px] rounded-lg border border-red-200 text-[#D93829] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {s.blockedAt ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Desbloquear
                          </>
                        ) : (
                          <>
                            <Ban className="w-3.5 h-3.5" /> Bloquear
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'users' && (
              <div className="hf-card overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#FAFAFA] border-b border-[#E6E6E6] text-xs uppercase text-[#666]">
                    <tr>
                      <th className="p-3">Nome</th>
                      <th className="p-3">E-mail</th>
                      <th className="p-3">Lojas</th>
                      <th className="p-3">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    {data.users.map((u) => (
                      <tr key={u.id}>
                        <td className="p-3 font-bold">
                          {u.name} {u.isSuperAdmin && <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#EAB32B] ml-1">ADMIN</span>}
                        </td>
                        <td className="p-3 text-xs">{u.email}</td>
                        <td className="p-3">{u.storesCount}</td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => userAction(u.id, u.blockedAt ? 'unblock' : 'block')}
                            className="text-xs font-bold text-[#D93829] underline cursor-pointer"
                          >
                            {u.blockedAt ? 'Desbloquear' : 'Bloquear'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'payments' && (
              <div className="hf-card overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#FAFAFA] border-b border-[#E6E6E6] text-xs uppercase text-[#666]">
                    <tr>
                      <th className="p-3">Loja</th>
                      <th className="p-3">Valor</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Provedor</th>
                      <th className="p-3">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    {data.payments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-xs text-[#777]">
                          Nenhum pagamento registrado ainda.
                        </td>
                      </tr>
                    ) : (
                      data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="p-3 font-bold">{p.storeName}</td>
                          <td className="p-3 tabular">{formatCentsBRL(p.amountCents)}</td>
                          <td className="p-3">{p.status}</td>
                          <td className="p-3 text-xs">{p.provider}</td>
                          <td className="p-3 text-xs">{formatDateTimeBR(p.createdAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'whatsapp' && (
              <div className="hf-card p-6 space-y-5 max-w-2xl">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#25D366] text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="text-lg font-black text-[#1A1A1A]">
                      Robô WhatsApp — Fila de Novos Pedidos
                    </h2>
                    <p className="text-xs text-[#666]">
                      Use estes dados no arquivo <code>.env</code> do robô local Windows 10 (<code>C:\HiperFome-WhatsApp</code>, porta <code>4546</code>) para notificar cada loja automaticamente ao receber um pedido novo.
                    </p>
                  </div>
                </div>

                <div className={`p-3.5 rounded-xl border text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
                  waRobot?.connected
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}>
                  <span>
                    Status: {waRobot?.connected ? 'CONECTADO' : 'Desconectado / Aguardando heartbeat'}
                    {waRobot?.phoneNumber ? ` • ${waRobot.phoneNumber}` : ''}
                    {waRobot?.connectedAt ? ` • Atualizado em ${formatDateTimeBR(waRobot.connectedAt)}` : ''}
                  </span>
                  <span>{waRobot?.dispatchedCount ?? 0} aviso(s) enviado(s)</span>
                </div>

                {waRobot && (
                  <div className="space-y-4">
                    <div>
                      <label className="hf-label">API_URL (endpoint da fila)</label>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          className="hf-input font-mono text-xs bg-[#FAFAFA]"
                          value={waRobot.queueUrl}
                        />
                        <button
                          type="button"
                          onClick={() => copyText('url', waRobot.queueUrl)}
                          className="btn-hf-secondary shrink-0 px-3 text-xs"
                        >
                          {copiedField === 'url' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          {copiedField === 'url' ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="hf-label">API_TOKEN (token secreto Bearer de 64 chars hex)</label>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          type={showQueueToken ? 'text' : 'password'}
                          className="hf-input font-mono text-xs bg-[#FAFAFA]"
                          value={waRobot.queueToken}
                        />
                        <button
                          type="button"
                          onClick={() => setShowQueueToken((v) => !v)}
                          className="btn-hf-secondary shrink-0 px-3 text-xs"
                          title="Mostrar/Ocultar"
                        >
                          {showQueueToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText('token', waRobot.queueToken)}
                          className="btn-hf-secondary shrink-0 px-3 text-xs"
                        >
                          {copiedField === 'token' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          {copiedField === 'token' ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={checkWaQueueNow}
                        className="btn-hf-primary text-xs min-h-[40px]"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Consultar fila pendente agora
                      </button>
                      <button
                        type="button"
                        disabled={rotatingToken}
                        onClick={rotateRobotToken}
                        className="btn-hf-secondary text-xs min-h-[40px]"
                      >
                        {rotatingToken ? 'Gerando...' : 'Gerar novo token'}
                      </button>
                    </div>

                    {waQueuePreview && (
                      <p className="text-xs font-bold text-[#333] bg-[#F5F5F5] border border-[#E0E0E0] rounded-lg px-3 py-2">
                        {waQueuePreview}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'ai' && (
              <form onSubmit={saveAiSettings} className="hf-card p-6 space-y-5 max-w-2xl">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#EAB32B] text-[#1A1A1A] flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="text-lg font-black text-[#1A1A1A]">
                      Assistente IA — DeepSeek
                    </h2>
                    <p className="text-xs text-[#666]">
                      A chave API é salva criptografada (AES-256-GCM) no banco de dados e usada no chat de ajuda e criação automática de produtos dentro do painel dos lojistas.
                    </p>
                  </div>
                </div>

                {aiMsg && (
                  <div
                    className={`p-3 rounded-xl text-xs font-bold border ${
                      aiMsg.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-[#D93829]'
                    }`}
                  >
                    {aiMsg.text}
                  </div>
                )}

                <label className="inline-flex items-center gap-2.5 text-sm font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiEnabled}
                    onChange={(e) => setAiEnabled(e.target.checked)}
                  />
                  Ativar Assistente IA no painel dos lojistas
                </label>

                <div>
                  <label className="hf-label">Modelo DeepSeek</label>
                  <select
                    className="hf-input"
                    value={aiModel}
                    onChange={(e) =>
                      setAiModel(
                        e.target.value === 'deepseek-reasoner'
                          ? 'deepseek-reasoner'
                          : 'deepseek-chat'
                      )
                    }
                  >
                    <option value="deepseek-chat">deepseek-chat (rápido e econômico)</option>
                    <option value="deepseek-reasoner">deepseek-reasoner (raciocínio avançado)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="hf-label">Chave API DeepSeek</label>
                  {aiHasKey && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                      <span>
                        Chave configurada ({aiKeySource === 'db' ? 'Banco' : 'Variável de ambiente'}):{' '}
                        <code className="font-mono font-bold">{aiMaskedKey}</code>
                      </span>
                      {aiKeySource === 'db' && (
                        <button
                          type="button"
                          onClick={clearAiKey}
                          className="inline-flex items-center gap-1 text-[#D93829] font-bold hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remover
                        </button>
                      )}
                    </div>
                  )}
                  <input
                    type="password"
                    className="hf-input font-mono text-sm"
                    placeholder={
                      aiHasKey
                        ? 'Cole uma nova chave apenas se desejar substituir...'
                        : 'sk-...'
                    }
                    value={aiKeyInput}
                    onChange={(e) => setAiKeyInput(e.target.value)}
                    autoComplete="new-password"
                  />
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button type="submit" disabled={savingAi} className="btn-hf-primary">
                    {savingAi && <Loader2 className="w-4 h-4 animate-spin" />}
                    Salvar parâmetros
                  </button>
                  <button
                    type="button"
                    disabled={testingAi || (!aiHasKey && !aiKeyInput.trim())}
                    onClick={testAiConnection}
                    className="btn-hf-secondary"
                  >
                    {testingAi ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-[#D93829]" />
                    )}
                    Testar conexão DeepSeek
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}
