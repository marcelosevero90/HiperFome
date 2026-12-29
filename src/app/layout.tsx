import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hiper Fome — Pra hora que a fome te ataca',
  description:
    'Peça comida online pelo celular ou computador nos melhores restaurantes da sua cidade. Sem comissão para lojistas.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'Hiper Fome',
    statusBarStyle: 'default',
  },
  icons: {
    icon: '/icons/icon-192.svg',
    apple: '/icons/icon-192.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#EAB32B',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
