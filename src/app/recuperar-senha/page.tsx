'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { HiperFomeLogo } from '@/components/HiperFomeLogo';

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [devUrl, setDevUrl] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const d = await res.json();
      setMsg(d.message || d.error || 'Solicitação enviada.');
      if (d.devResetUrl) setDevUrl(d.devResetUrl);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F4F4F4] flex flex-col">
      <header className="bg-[#EAB32B] px-4 py-3 border-b border-[#D49D1A]">
        <Link href="/entrar" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1A1A1A]">
          <ArrowLeft className="w-4 h-4" />
          Voltar ao login
        </Link>
      </header>
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-sm hf-card p-6 space-y-5 shadow-md">
          <div className="text-center">
            <HiperFomeLogo variant="full" />
            <h1 className="text-lg font-black mt-3">Recuperar senha</h1>
          </div>
          {msg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 space-y-2">
              <p>{msg}</p>
              {devUrl && (
                <a href={devUrl} className="underline break-all block">
                  Abrir link de redefinição (dev)
                </a>
              )}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="hf-label">E-mail cadastrado</label>
              <input
                type="email"
                className="hf-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <button type="submit" disabled={loading} className="btn-hf-primary w-full">
              {loading ? 'Enviando...' : 'Enviar link de recuperação'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
