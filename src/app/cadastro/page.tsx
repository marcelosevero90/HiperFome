'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Sparkles, MessageCircle } from 'lucide-react';
import { HiperFomeLogo } from '@/components/HiperFomeLogo';
import { SUPPORT_WHATSAPP_DISPLAY, SUPPORT_WHATSAPP_URL } from '@/lib/support';

export default function CadastroPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    storeName: '',
    whatsapp: '',
    city: '',
    state: '',
    cnpjCpf: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao criar conta.');
        return;
      }
      router.push(data.redirectUrl || '/painel');
      router.refresh();
    } catch {
      setError('Falha de comunicação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F4F4F4] flex flex-col">
      <header className="bg-[#EAB32B] px-4 py-3 flex items-center justify-between border-b border-[#D49D1A]">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1A1A1A]">
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Link>
        <span className="text-xs font-extrabold uppercase tracking-wider text-[#1A1A1A]">
          Cadastrar Loja
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-8">
        <div className="w-full max-w-md hf-card p-6 sm:p-8 space-y-5 shadow-md">
          <div className="text-center space-y-2">
            <HiperFomeLogo variant="full" />
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              7 dias grátis • Depois R$ 49,90/mês
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-[#D93829]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="hf-label">Nome da loja / restaurante *</label>
              <input
                className="hf-input"
                placeholder="Ex: Lanchonete do João"
                value={form.storeName}
                onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="hf-label">WhatsApp da loja (receberá os pedidos) *</label>
              <input
                type="tel"
                className="hf-input"
                placeholder="(49) 99999-9999"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="hf-label">Cidade</label>
                <input
                  className="hf-input"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div>
                <label className="hf-label">UF</label>
                <input
                  className="hf-input uppercase"
                  maxLength={2}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
            </div>
            <hr className="border-[#EFEFEF]" />
            <div>
              <label className="hf-label">Seu nome *</label>
              <input
                className="hf-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="hf-label">E-mail de acesso *</label>
              <input
                type="email"
                className="hf-input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="hf-label">Senha (mínimo 6 caracteres) *</label>
              <input
                type="password"
                className="hf-input"
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="hf-label">CPF ou CNPJ (opcional)</label>
              <input
                className="hf-input"
                value={form.cnpjCpf}
                onChange={(e) => setForm({ ...form, cnpjCpf: e.target.value })}
              />
            </div>

            <button type="submit" disabled={loading} className="btn-hf-primary w-full mt-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Criar loja e testar 7 dias grátis
            </button>

            <p className="text-center text-xs text-[#666]">
              Já tem conta?{' '}
              <Link href="/entrar" className="text-[#D93829] font-bold hover:underline">
                Entrar
              </Link>
            </p>

            <p className="text-center text-xs">
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-bold text-[#128C7E] hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Suporte: {SUPPORT_WHATSAPP_DISPLAY}
              </a>
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}
