import path from 'node:path';
import fs from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';
import { getAuthContext } from '@/lib/auth';
import { newId } from '@/lib/crypto';

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export async function POST(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Arquivo não enviado.' }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'Formato inválido. Use JPG, PNG, WEBP ou GIF.' },
        { status: 400 }
      );
    }
    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Imagem muito grande. Tamanho máximo: 4 MB.' },
        { status: 400 }
      );
    }

    const ext = EXT_MAP[file.type] ?? 'jpg';
    const fileName = `hiperfome/${ctx.activeStore?.id ?? ctx.user.id}/${newId('img')}.${ext}`;

    if (process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
      const blob = await put(fileName, file, {
        access: 'public',
        addRandomSuffix: true,
        contentType: file.type,
      });
      return NextResponse.json({ ok: true, url: blob.url, storage: 'vercel_blob' });
    }

    if (process.env.VERCEL === '1') {
      return NextResponse.json(
        {
          error:
            'Vercel Blob ainda não configurado (BLOB_READ_WRITE_TOKEN). Cole uma URL externa de imagem enquanto isso.',
        },
        { status: 503 }
      );
    }

    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    await fs.mkdir(uploadsDir, { recursive: true });
    const localName = `${newId('img')}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(uploadsDir, localName), buffer);
    return NextResponse.json({
      ok: true,
      url: `/uploads/${localName}`,
      storage: 'local',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro no upload.' },
      { status: 500 }
    );
  }
}
