'use client';

import { useEffect, useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { NativeDialog } from './NativeDialog';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaInstallButton({
  appName = 'Hiper Fome',
  variant = 'pill',
}: {
  appName?: string;
  variant?: 'pill' | 'icon' | 'banner';
}) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    if ('serviceWorker' in window.navigator) {
      window.navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isStandalone) return null;

  async function handleClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') setDeferredPrompt(null);
      return;
    }
    setHelpOpen(true);
  }

  return (
    <>
      {variant === 'icon' ? (
        <button
          type="button"
          onClick={handleClick}
          title={`Instalar ${appName}`}
          aria-label={`Instalar ${appName}`}
          className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 text-[#1A1A1A] hover:bg-white shadow-sm cursor-pointer"
        >
          <Download className="w-4 h-4" />
        </button>
      ) : variant === 'banner' ? (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1A1A1A] text-white text-xs font-bold hover:bg-[#333] cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" />
          Instalar App {appName}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          title={`Instalar ${appName}`}
          aria-label={`Instalar ${appName}`}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-3 rounded-full bg-[#1A1A1A] text-white text-[11px] sm:text-xs font-bold hover:bg-[#333] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">App</span>
          <span className="hidden sm:inline">Instalar App</span>
        </button>
      )}

      <NativeDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={`Instalar ${appName}`}
        maxWidth="420px"
      >
        {isIos ? (
          <ol className="space-y-2.5 text-sm text-[#333] list-decimal pl-5">
            <li>
              No Safari, toque no botão <strong>Compartilhar</strong> (ícone de quadrado com seta para cima).
            </li>
            <li>
              Role e toque em <strong>&ldquo;Adicionar à Tela de Início&rdquo;</strong>.
            </li>
            <li>
              Confirme em <strong>Adicionar</strong>. O ícone ficará salvo como aplicativo!
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-sm text-[#333] list-decimal pl-5">
            <li>
              Abra o menu do navegador (três pontos no canto superior).
            </li>
            <li>
              Toque em <strong>&ldquo;Instalar aplicativo&rdquo;</strong> ou{' '}
              <strong>&ldquo;Adicionar à tela inicial&rdquo;</strong>.
            </li>
            <li>
              No computador (Chrome/Edge), clique no ícone de instalação no lado direito da barra de endereço.
            </li>
          </ol>
        )}
      </NativeDialog>
    </>
  );
}
