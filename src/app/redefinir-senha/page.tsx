'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { HiperFomeLogo } from '@/components/HiperFomeLogo';

function ResetForm() {
  const sp = useSearchParams();
  const router = useRouter();
  const token = sp.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao redefinir.');
        return;
      }
      setMsg('Senha atualizada com sucesso!');
      window.setTimeout(() => router.push('/entrar'), 1200);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm hf-card p-6 space-y-4 shadow-md">
      <div className="text-center">
        <HiperFomeLogo variant="full" />
        <h1 className="text-lg font-black mt-3">Criar nova senha</h1>
      </div>
      {error && <p className="text-xs font-bold text-[#D93829]">{error}</p>}
      {msg && <p className="text-xs font-bold text-emerald-700">{msg}</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="hf-label">Nova senha</label>
          <input
            type="password"
            className="hf-input"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <button type="submit" disabled={loading || !token} className="btn-hf-primary w-full">
          {loading ? 'Salvando...' : 'Salvar nova senha'}
        </button>
      </form>
      <p className="text-center text-xs">
        <Link href="/entrar" className="underline text-[#555]">
          Voltar ao login
        </Link>
      </p>
    </div>
  );
}

export default function RedefinirSenhaPage() {
  return (
    <div className="min-h-dvh bg-[#F4F4F4] flex items-center justify-center p-4">
      <Suspense fallback={<p>Carregando...</p>}>
        <ResetForm />
      </Suspense>
    </div>
  );
}
