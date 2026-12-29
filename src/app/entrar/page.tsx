'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, MessageCircle } from 'lucide-react';
import { HiperFomeLogo } from '@/components/HiperFomeLogo';
import { SUPPORT_WHATSAPP_DISPLAY, SUPPORT_WHATSAPP_URL } from '@/lib/support';

export default function EntrarPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao entrar.');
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
          Área do Lojista
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-sm hf-card p-6 sm:p-8 space-y-6 shadow-md">
          <div className="text-center">
            <HiperFomeLogo variant="full" />
            <h1 className="text-lg font-black mt-4 text-[#1A1A1A]">LOGIN</h1>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-[#D93829]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="hf-label">E-mail</label>
              <input
                type="email"
                className="hf-input"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="hf-label">Senha</label>
              <input
                type="password"
                className="hf-input"
                placeholder="Sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div className="text-center space-y-1 text-xs">
              <p>
                <Link href="/recuperar-senha" className="text-[#555] hover:underline font-semibold">
                  Esqueceu a senha? Clique aqui
                </Link>
              </p>
              <p>
                <Link href="/cadastro" className="text-[#D93829] hover:underline font-bold">
                  Não tem conta? Cadastre sua loja (7 dias grátis)
                </Link>
              </p>
            </div>

            <button type="submit" disabled={loading} className="btn-hf-primary w-full">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Entrar
            </button>

            <p className="text-center text-xs pt-1">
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
