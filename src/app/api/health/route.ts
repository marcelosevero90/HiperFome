import { NextResponse } from 'next/server';
import { getDb, getDbMode } from '@/db';
import { isMercadoPagoConfigured } from '@/lib/billing/mercadopago';
import { getEmailProvider } from '@/lib/notifications/email';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await getDb();
    return NextResponse.json({
      ok: true,
      service: 'Hiper Fome',
      dbMode: getDbMode(),
      blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
      mercadopagoConfigured: isMercadoPagoConfigured(),
      emailProvider: getEmailProvider(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erro interno' },
      { status: 500 }
    );
  }
}
