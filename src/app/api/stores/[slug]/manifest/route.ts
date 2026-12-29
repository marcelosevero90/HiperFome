import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { stores } from '@/db/schema';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const db = await getDb();
  const [store] = await db
    .select({ name: stores.name, slug: stores.slug, logoUrl: stores.logoUrl })
    .from(stores)
    .where(eq(stores.slug, slug.toLowerCase()))
    .limit(1);

  if (!store) {
    return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 });
  }

  const manifest = {
    id: `/loja/${store.slug}`,
    name: `${store.name} — Delivery`,
    short_name: store.name.slice(0, 14),
    description: `Peça direto em ${store.name} pelo celular ou computador.`,
    start_url: `/loja/${store.slug}`,
    scope: `/loja/${store.slug}`,
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#EAB32B',
    theme_color: '#EAB32B',
    lang: 'pt-BR',
    icons: [
      {
        src: '/icons/icon-192.svg',
        sizes: '192x192',
        type: 'image/svg+xml',
        purpose: 'any maskable',
      },
      {
        src: '/icons/icon-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'any maskable',
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: { 'Content-Type': 'application/manifest+json' },
  });
}
