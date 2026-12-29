import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { decryptSecret, encryptSecret } from '@/lib/crypto';
import { formatCentsBRL, normalizeBrWhatsapp } from '@/lib/validators';
import type { OrderItemSnapshot } from '@/lib/whatsapp-messages';

export async function getOrCreateWhatsappQueueToken(): Promise<string> {
  const envSecret =
    process.env.WHATSAPP_QUEUE_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim();
  if (envSecret) return envSecret;

  const db = await getDb();
  const [row] = await db
    .select({ enc: platformSettings.whatsappQueueTokenEnc })
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  if (row?.enc) {
    try {
      const dec = decryptSecret(row.enc).trim();
      if (dec) return dec;
    } catch {
      // gera novo se ENCRYPTION_KEY tiver mudado
    }
  }

  return rotateWhatsappQueueToken();
}

export async function rotateWhatsappQueueToken(): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  const db = await getDb();
  const now = new Date();
  await db
    .insert(platformSettings)
    .values({
      id: 'default',
      whatsappQueueTokenEnc: encryptSecret(token),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.id,
      set: {
        whatsappQueueTokenEnc: encryptSecret(token),
        updatedAt: now,
      },
    });
  return token;
}

export async function verifyQueueBearerToken(
  authHeader: string | null
): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice('Bearer '.length).trim();
  if (!provided) return false;
  const expected = await getOrCreateWhatsappQueueToken();
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getBrDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function buildStoreNewOrderRobotMessage(input: {
  storeName: string;
  orderNumber: number;
  deliveryType: string;
  scheduledFor?: string | null;
  customerName: string;
  customerWhatsapp: string;
  addressStreet?: string | null;
  addressNumber?: string | null;
  addressComplement?: string | null;
  addressNeighborhood?: string | null;
  addressReference?: string | null;
  paymentMethod: string;
  paymentDetail?: string | null;
  changeForCents?: number | null;
  items: OrderItemSnapshot[];
  notes?: string | null;
  couponCode?: string | null;
  subtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  panelUrl: string;
  trackingUrl: string;
}): string {
  const lines: string[] = [];
  lines.push(`🔔 *NOVO PEDIDO #${input.orderNumber} — ${input.storeName}*`);
  lines.push('');
  lines.push(`*Cliente:* ${input.customerName}`);
  lines.push(`*WhatsApp:* ${input.customerWhatsapp}`);
  lines.push(
    input.deliveryType === 'pickup'
      ? '*Tipo:* Retirada no local'
      : '*Tipo:* Entrega'
  );
  if (input.scheduledFor) {
    lines.push(`*Agendado para:* ${input.scheduledFor}`);
  }
  if (input.deliveryType !== 'pickup') {
    const addr = [
      input.addressStreet && input.addressNumber
        ? `${input.addressStreet}, ${input.addressNumber}`
        : input.addressStreet || '',
      input.addressComplement || '',
      input.addressNeighborhood ? `- ${input.addressNeighborhood}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    if (addr) lines.push(`*Endereço:* ${addr}`);
    if (input.addressReference) lines.push(`*Ref.:* ${input.addressReference}`);
  }
  lines.push('');
  lines.push('*ITENS:*');
  for (const item of input.items) {
    lines.push(`• ${item.qty}x ${item.name} — ${formatCentsBRL(item.lineTotalCents)}`);
    for (const opt of item.options ?? []) {
      lines.push(`   + ${opt.qty > 1 ? `${opt.qty}x ` : ''}${opt.itemName}`);
    }
    if (item.notes) lines.push(`   _Obs: ${item.notes}_`);
  }
  if (input.notes) {
    lines.push('');
    lines.push(`*Obs. geral:* ${input.notes}`);
  }
  lines.push('');
  lines.push(`*Subtotal:* ${formatCentsBRL(input.subtotalCents)}`);
  if (input.discountCents > 0) {
    lines.push(
      `*Desconto${input.couponCode ? ` (${input.couponCode})` : ''}:* -${formatCentsBRL(
        input.discountCents
      )}`
    );
  }
  if (input.deliveryType !== 'pickup') {
    lines.push(`*Taxa entrega:* ${formatCentsBRL(input.deliveryFeeCents)}`);
  }
  lines.push(`*TOTAL: ${formatCentsBRL(input.totalCents)}*`);
  const payLabel =
    input.paymentMethod === 'cash'
      ? 'Dinheiro'
      : input.paymentMethod === 'pix'
      ? 'Pix'
      : 'Cartão';
  lines.push(
    `*Pagamento:* ${payLabel}${input.paymentDetail ? ` (${input.paymentDetail})` : ''}`
  );
  if (input.paymentMethod === 'cash' && input.changeForCents) {
    lines.push(`*Troco para:* ${formatCentsBRL(input.changeForCents)}`);
  }
  lines.push('');
  lines.push(`Gerenciar no painel: ${input.panelUrl}`);
  lines.push(`Link do pedido: ${input.trackingUrl}`);
  return lines.join('\n');
}

export function buildHiperFomeOrderStatusRobotMessage(input: {
  storeName: string;
  storeWhatsapp?: string | null;
  orderNumber: number;
  status: string;
  deliveryType: string;
  scheduledFor?: string | null;
  customerName: string;
  addressStreet?: string | null;
  addressNumber?: string | null;
  addressComplement?: string | null;
  addressNeighborhood?: string | null;
  addressReference?: string | null;
  paymentMethod: string;
  paymentDetail?: string | null;
  changeForCents?: number | null;
  items: OrderItemSnapshot[];
  notes?: string | null;
  couponCode?: string | null;
  subtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  cancelReason?: string | null;
  trackingUrl: string;
}): string {
  const firstName = input.customerName.trim().split(/\s+/)[0] || 'Cliente';
  const isPickup = input.deliveryType === 'pickup';

  let statusTitle = 'ATUALIZAÇÃO DO PEDIDO';
  let statusIntro = `O status do seu pedido *#${input.orderNumber}* na loja *${input.storeName}* foi atualizado.`;

  switch (input.status) {
    case 'accepted':
      statusTitle = '✅ PEDIDO CONFIRMADO';
      statusIntro = `Olá, *${firstName}*! Seu pedido *#${input.orderNumber}* na loja *${input.storeName}* foi *CONFIRMADO*!`;
      break;
    case 'preparing':
      statusTitle = '👨‍🍳 EM PREPARO';
      statusIntro = `Olá, *${firstName}*! Seu pedido *#${input.orderNumber}* na loja *${input.storeName}* já está *EM PREPARO*!`;
      break;
    case 'out_for_delivery':
      if (isPickup) {
        statusTitle = '🛍️ PRONTO PARA RETIRADA';
        statusIntro = `Olá, *${firstName}*! Seu pedido *#${input.orderNumber}* na loja *${input.storeName}* está *PRONTO PARA RETIRADA* no local!`;
      } else {
        statusTitle = '🛵 SAIU PARA ENTREGA';
        statusIntro = `Olá, *${firstName}*! Seu pedido *#${input.orderNumber}* da loja *${input.storeName}* *SAIU PARA ENTREGA*!`;
      }
      break;
    case 'delivered':
      statusTitle = '🎉 PEDIDO CONCLUÍDO';
      statusIntro = `Olá, *${firstName}*! Seu pedido *#${input.orderNumber}* na loja *${input.storeName}* foi *CONCLUÍDO*. Obrigado pela preferência!`;
      break;
    case 'cancelled':
      statusTitle = '❌ PEDIDO CANCELADO';
      statusIntro = `Olá, *${firstName}*. Infelizmente seu pedido *#${input.orderNumber}* na loja *${input.storeName}* foi *CANCELADO*.`;
      break;
  }

  const lines: string[] = [];
  lines.push(`*${statusTitle} — Hiper Fome*`);
  lines.push(`🏪 *Loja:* ${input.storeName}`);
  lines.push(`🧾 *Pedido:* #${input.orderNumber}`);
  lines.push('');
  lines.push(statusIntro);
  if (input.status === 'cancelled' && input.cancelReason) {
    lines.push(`*Motivo:* ${input.cancelReason}`);
  }
  lines.push('');
  lines.push(`*Tipo:* ${isPickup ? 'Retirada no local' : 'Entrega'}`);
  if (input.scheduledFor) {
    lines.push(`*Agendado para:* ${input.scheduledFor}`);
  }
  if (!isPickup) {
    const addr = [
      input.addressStreet && input.addressNumber
        ? `${input.addressStreet}, ${input.addressNumber}`
        : input.addressStreet || '',
      input.addressComplement || '',
      input.addressNeighborhood ? `- ${input.addressNeighborhood}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    if (addr) lines.push(`*Endereço:* ${addr}`);
    if (input.addressReference) lines.push(`*Ref.:* ${input.addressReference}`);
  }

  if (input.items.length > 0) {
    lines.push('');
    lines.push('*RESUMO DO PEDIDO:*');
    for (const item of input.items) {
      lines.push(`• ${item.qty}x ${item.name} — ${formatCentsBRL(item.lineTotalCents)}`);
      for (const opt of item.options ?? []) {
        lines.push(`   + ${opt.qty > 1 ? `${opt.qty}x ` : ''}${opt.itemName}`);
      }
      if (item.notes) lines.push(`   _Obs: ${item.notes}_`);
    }
  }

  if (input.notes) {
    lines.push('');
    lines.push(`*Obs. geral:* ${input.notes}`);
  }

  lines.push('');
  if (input.discountCents > 0) {
    lines.push(`*Subtotal:* ${formatCentsBRL(input.subtotalCents)}`);
    lines.push(
      `*Desconto${input.couponCode ? ` (${input.couponCode})` : ''}:* -${formatCentsBRL(
        input.discountCents
      )}`
    );
  }
  if (!isPickup && input.deliveryFeeCents > 0) {
    lines.push(`*Taxa entrega:* ${formatCentsBRL(input.deliveryFeeCents)}`);
  }
  lines.push(`*TOTAL: ${formatCentsBRL(input.totalCents)}*`);

  const payLabel =
    input.paymentMethod === 'cash'
      ? 'Dinheiro'
      : input.paymentMethod === 'pix'
      ? 'Pix'
      : 'Cartão';
  lines.push(
    `*Pagamento:* ${payLabel}${input.paymentDetail ? ` (${input.paymentDetail})` : ''}`
  );
  if (input.paymentMethod === 'cash' && input.changeForCents) {
    lines.push(`*Troco para:* ${formatCentsBRL(input.changeForCents)}`);
  }

  lines.push('');
  lines.push(`📍 Acompanhe seu pedido: ${input.trackingUrl}`);

  const storeDigits = input.storeWhatsapp ? normalizeBrWhatsapp(input.storeWhatsapp) : '';
  if (storeDigits && storeDigits.length >= 12) {
    lines.push(`💬 Falar com ${input.storeName}: https://wa.me/${storeDigits}`);
  }
  lines.push('');
  lines.push('_Aviso automático enviado pelo Hiper Fome._');

  return lines.join('\n');
}
