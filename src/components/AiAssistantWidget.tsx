'use client';

import { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  X,
  Send,
  RotateCcw,
  Loader2,
  CheckCircle2,
  HelpCircle,
  PlusCircle,
} from 'lucide-react';
import type { AiProductDraft } from '@/lib/ai/product-draft';
import { formatCentsBRL } from '@/lib/validators';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  productDraft?: AiProductDraft | null;
  draftCreated?: boolean;
}

const HELP_PROMPTS = [
  'Como divulgar o link da minha loja?',
  'Como funciona o WhatsApp nos pedidos?',
  'Como cadastrar taxa por bairro?',
  'Como funciona o plano e cobrança?',
];

const CREATE_PROMPTS = [
  'Criar Pizza Calabresa Grande R$ 49,90 com borda Catupiry R$ 8 e extras',
  'Criar X-Tudo Artesanal R$ 34,90 com bacon R$ 6 e cheddar R$ 5',
  'Criar Combo Açaí 500ml R$ 22,00 com frutas e complementos grátis',
];

function renderFormattedText(text: string) {
  return text.split('\n').map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <span key={i} className="block min-h-[0.35rem]">
        {parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={j} className="font-bold text-[#1A1A1A]">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={j}
                className="font-mono text-[11px] bg-[#FFF3D1] px-1 py-0.5 rounded text-[#9A5B00]"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <span key={j}>{part}</span>;
        })}
      </span>
    );
  });
}

function isConfirmationText(text: string): boolean {
  const norm = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  return [
    'sim',
    's',
    'confirmo',
    'confirmar',
    'pode criar',
    'criar',
    'ok',
    'beleza',
    'manda ver',
    'pode cadastrar',
  ].includes(norm);
}

export function AiAssistantWidget({
  onProductCreated,
}: {
  onProductCreated?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'help' | 'create_product'>('help');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  async function confirmCreateProduct(msgId: string, draft: AiProductDraft) {
    setError('');
    setCreatingId(msgId);
    try {
      const res = await fetch('/api/ai/create-product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Erro ao criar produto no cardápio.');
        return;
      }

      setMessages((prev) => [
        ...prev.map((m) => (m.id === msgId ? { ...m, draftCreated: true } : m)),
        {
          id: `ok_${Date.now()}`,
          role: 'assistant',
          content: `Pronto! O produto **${draft.name}** foi criado na categoria **${data.categoryName}**${
            data.categoryCreated ? ' (categoria criada automaticamente)' : ''
          } e já aparece no seu cardápio!`,
        },
      ]);
      onProductCreated?.();
    } catch {
      setError('Falha de rede ao criar produto.');
    } finally {
      setCreatingId(null);
    }
  }

  async function sendMessage(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || loading || creatingId) return;

    // Se há um rascunho pendente na última mensagem e o usuário digitou "sim"/"confirmo"
    const lastPending = [...messages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.productDraft && !m.draftCreated);
    if (lastPending?.productDraft && isConfirmationText(text)) {
      setInput('');
      setMessages((prev) => [
        ...prev,
        { id: `u_${Date.now()}`, role: 'user', content: text },
      ]);
      await confirmCreateProduct(lastPending.id, lastPending.productDraft);
      return;
    }

    setError('');
    setInput('');
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
    };
    const nextHistory = [...messages, userMsg].slice(-14);
    setMessages(nextHistory);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/help', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          messages: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Não foi possível obter resposta da IA.');
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: String(data.reply || '').trim(),
          productDraft: data.productDraft ?? null,
        },
      ]);
    } catch {
      setError('Falha de rede ao consultar o assistente IA.');
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  const quickPrompts = mode === 'create_product' ? CREATE_PROMPTS : HELP_PROMPTS;

  return (
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2.5 no-print">
      {open && (
        <section
          aria-label="Assistente IA Hiper Fome"
          className="w-[calc(100vw-2rem)] sm:w-[390px] h-[520px] max-h-[75dvh] rounded-2xl bg-white border border-[#E0E0E0] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Cabeçalho amarelo Hiper Fome */}
          <div className="px-4 py-3 bg-[#EAB32B] border-b border-[#D49D1A] shrink-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#1A1A1A] text-[#EAB32B] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-[#1A1A1A] leading-tight">
                    Assistente IA Hiper Fome
                  </h2>
                  <p className="text-[11px] font-semibold text-[#3B2E0D] leading-tight">
                    Dúvidas e cadastro rápido de produtos
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setError('');
                    }}
                    title="Limpar conversa"
                    className="p-1.5 rounded-lg hover:bg-black/10 text-[#1A1A1A] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="Fechar"
                  className="p-1.5 rounded-lg hover:bg-black/10 text-[#1A1A1A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Seletor de modo */}
            <div className="grid grid-cols-2 gap-1.5 bg-black/10 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('help')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                  mode === 'help'
                    ? 'bg-white text-[#1A1A1A] shadow-sm'
                    : 'text-[#2E2510] hover:bg-white/40'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Tirar Dúvidas
              </button>
              <button
                type="button"
                onClick={() => setMode('create_product')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                  mode === 'create_product'
                    ? 'bg-[#D93829] text-white shadow-sm'
                    : 'text-[#2E2510] hover:bg-white/40'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Criar Produto
              </button>
            </div>
          </div>

          {/* Lista de mensagens */}
          <div
            ref={listRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F8F8F8]"
          >
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-white border border-[#E6E6E6] text-xs text-[#444] leading-relaxed">
                  {mode === 'create_product' ? (
                    <>
                      <strong className="text-[#1A1A1A] block mb-1">
                        Cadastro rápido de produto por chat!
                      </strong>
                      Me diga a <strong>categoria</strong>, o <strong>nome</strong>, o{' '}
                      <strong>valor</strong> e os <strong>adicionais</strong> (se tiver).
                      Eu monto o resumo, peço sua confirmação e crio automaticamente no
                      seu cardápio!
                    </>
                  ) : (
                    <>
                      <strong className="text-[#1A1A1A] block mb-1">
                        Como posso ajudar hoje?
                      </strong>
                      Tire dúvidas sobre cardápio, WhatsApp, taxas por bairro, cupons,
                      planos ou mude para <strong>Criar Produto</strong> acima.
                    </>
                  )}
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase text-[#777] px-1">
                    Sugestões rápidas
                  </p>
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="w-full text-left px-3 py-2 rounded-xl bg-white border border-[#E6E6E6] hover:border-[#EAB32B] hover:bg-[#FFF9E6] text-xs font-semibold text-[#333] cursor-pointer transition"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#D93829] text-white rounded-br-sm font-medium'
                      : 'bg-white border border-[#E6E6E6] text-[#333] rounded-bl-sm'
                  }`}
                >
                  {m.role === 'user' ? m.content : renderFormattedText(m.content)}
                </div>

                {/* Card de confirmação do produto */}
                {m.productDraft && (
                  <div className="mt-2 w-[94%] rounded-xl bg-white border-2 border-[#EAB32B] p-3.5 space-y-2.5 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded bg-[#FFF3D1] text-[#9A5B00] text-[10px] font-extrabold uppercase">
                          {m.productDraft.categoryName}
                        </span>
                        <h3 className="text-sm font-black text-[#1A1A1A] mt-1">
                          {m.productDraft.name}
                        </h3>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-black text-[#D93829] tabular">
                          {formatCentsBRL(
                            m.productDraft.promoPriceCents || m.productDraft.priceCents
                          )}
                        </p>
                        {m.productDraft.promoPriceCents ? (
                          <p className="text-[10px] text-[#999] line-through tabular">
                            {formatCentsBRL(m.productDraft.priceCents)}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {m.productDraft.description && (
                      <p className="text-[11px] text-[#555]">
                        {m.productDraft.description}
                      </p>
                    )}

                    {m.productDraft.optionGroups.length > 0 && (
                      <div className="space-y-1.5 border-t border-[#EFEFEF] pt-2">
                        {m.productDraft.optionGroups.map((g, gi) => (
                          <div key={gi} className="text-[11px]">
                            <p className="font-bold text-[#1A1A1A]">
                              {g.name}{' '}
                              <span className="font-normal text-[#777]">
                                ({g.required ? 'obrigatório' : 'opcional'} • máx{' '}
                                {g.maxSelect})
                              </span>
                            </p>
                            <p className="text-[#555]">
                              {g.items
                                .map((it) =>
                                  it.priceCents > 0
                                    ? `${it.name} (+${formatCentsBRL(it.priceCents)})`
                                    : `${it.name} (grátis)`
                                )
                                .join(', ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {m.draftCreated ? (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        <CheckCircle2 className="w-4 h-4" />
                        Produto criado no cardápio!
                      </div>
                    ) : (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          disabled={creatingId === m.id}
                          onClick={() => confirmCreateProduct(m.id, m.productDraft!)}
                          className="btn-hf-primary flex-1 min-h-[36px] text-xs px-3"
                        >
                          {creatingId === m.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Confirmar e criar
                        </button>
                        <button
                          type="button"
                          onClick={() => inputRef.current?.focus()}
                          className="btn-hf-secondary min-h-[36px] text-xs px-3"
                        >
                          Ajustar
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#666] px-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#D93829]" />
                Pensando...
              </div>
            )}

            {error && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-[#D93829]">
                {error}
              </div>
            )}
          </div>

          {/* Campo de mensagem */}
          <div className="p-3 bg-white border-t border-[#E6E6E6] flex items-end gap-2 shrink-0">
            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                mode === 'create_product'
                  ? 'Ex: Pizza Portuguesa, R$ 52, borda catupiry R$ 8...'
                  : 'Digite sua dúvida sobre o Hiper Fome...'
              }
              className="flex-1 resize-none rounded-xl border border-[#D4D4D4] px-3 py-2 text-xs outline-none focus:border-[#EAB32B]"
            />
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={loading || !input.trim() || Boolean(creatingId)}
              className="w-10 h-10 rounded-xl bg-[#D93829] hover:bg-[#B92B1E] disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Enviar mensagem"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Botão flutuante */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 px-4 h-12 rounded-full bg-[#D93829] hover:bg-[#B92B1E] text-white font-extrabold text-sm shadow-xl cursor-pointer border-2 border-[#EAB32B]"
      >
        {open ? <X className="w-4 h-4" /> : <Sparkles className="w-4 h-4 text-[#EAB32B]" />}
        <span>{open ? 'Fechar IA' : 'Assistente IA'}</span>
      </button>
    </div>
  );
}
