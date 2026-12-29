import { formatCentsBRL, buildWhatsappUrl } from './validators';

export interface OrderItemOption {
  groupName: string;
  itemName: string;
  priceCents: number;
  qty: number;
}

export interface OrderItemSnapshot {
  productId: string;
  name: string;
  unitPriceCents: number;
  qty: number;
  options: OrderItemOption[];
  notes?: string | null;
  lineTotalCents: number;
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; shortLabel: string; colorClass: string; step: number }
> = {
  pending: {
    label: 'Aguardando confirmação',
    shortLabel: 'Novo',
    colorClass: 'bg-amber-100 text-amber-800 border-amber-300',
    step: 0,
  },
  accepted: {
    label: 'Pedido confirmado',
    shortLabel: 'Confirmado',
    colorClass: 'bg-blue-100 text-blue-800 border-blue-300',
    step: 1,
  },
  preparing: {
    label: 'Em preparo',
    shortLabel: 'Preparando',
    colorClass: 'bg-orange-100 text-orange-800 border-orange-300',
    step: 2,
  },
  out_for_delivery: {
    label: 'Saiu para entrega / Pronto',
    shortLabel: 'Em rota / Pronto',
    colorClass: 'bg-purple-100 text-purple-800 border-purple-300',
    step: 3,
  },
  delivered: {
    label: 'Entregue / Concluído',
    shortLabel: 'Concluído',
    colorClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    step: 4,
  },
  cancelled: {
    label: 'Cancelado',
    shortLabel: 'Cancelado',
    colorClass: 'bg-red-100 text-red-800 border-red-300',
    step: -1,
  },
};

export function buildNewOrderWhatsappMessage(input: {
  storeName: string;
  orderNumber: number;
  deliveryType: string;
  scheduledFor?: string | null;
  customerName: string;
  customerWhatsapp: string;
  customerDocument?: string | null;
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
  trackingUrl: string;
}): string {
  const lines: string[] = [];
  lines.push(`*NOVO PEDIDO #${input.orderNumber} — ${input.storeName}*`);
  lines.push('');
  lines.push(`*Cliente:* ${input.customerName}`);
  lines.push(`*WhatsApp:* ${input.customerWhatsapp}`);
  if (input.customerDocument) {
    lines.push(`*CPF/CNPJ:* ${input.customerDocument}`);
  }
  lines.push('');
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
    if (input.addressReference) {
      lines.push(`*Referência:* ${input.addressReference}`);
    }
  }
  lines.push('');
  lines.push('*ITENS:*');
  for (const item of input.items) {
    lines.push(`• ${item.qty}x ${item.name} — ${formatCentsBRL(item.lineTotalCents)}`);
    for (const opt of item.options) {
      const priceTxt = opt.priceCents > 0 ? ` (+${formatCentsBRL(opt.priceCents * opt.qty)})` : '';
      lines.push(`   + ${opt.qty > 1 ? `${opt.qty}x ` : ''}${opt.itemName}${priceTxt}`);
    }
    if (item.notes) {
      lines.push(`   _Obs: ${item.notes}_`);
    }
  }
  if (input.notes) {
    lines.push('');
    lines.push(`*Observação geral:* ${input.notes}`);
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
    lines.push(`*Taxa de entrega:* ${formatCentsBRL(input.deliveryFeeCents)}`);
  }
  lines.push(`*TOTAL: ${formatCentsBRL(input.totalCents)}*`);
  lines.push('');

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
  lines.push(`Acompanhar status: ${input.trackingUrl}`);
  return lines.join('\n');
}

export function buildOrderStatusWhatsappUrl(input: {
  customerWhatsapp: string;
  customerName: string;
  storeName: string;
  orderNumber: number;
  status: string;
  deliveryType: string;
  cancelReason?: string | null;
  trackingUrl: string;
}): string {
  const firstName = input.customerName.trim().split(/\s+/)[0] || 'Cliente';
  const isPickup = input.deliveryType === 'pickup';
  let body = '';

  switch (input.status) {
    case 'accepted':
      body = `Olá, ${firstName}! Seu pedido *#${input.orderNumber}* na *${input.storeName}* foi *CONFIRMADO*!`;
      break;
    case 'preparing':
      body = `Olá, ${firstName}! Seu pedido *#${input.orderNumber}* na *${input.storeName}* já está *EM PREPARO*. Em breve avisamos!`;
      break;
    case 'out_for_delivery':
      body = isPickup
        ? `Olá, ${firstName}! Seu pedido *#${input.orderNumber}* na *${input.storeName}* está *PRONTO PARA RETIRADA*!`
        : `Olá, ${firstName}! Seu pedido *#${input.orderNumber}* da *${input.storeName}* *SAIU PARA ENTREGA*!`;
      break;
    case 'delivered':
      body = `Olá, ${firstName}! Seu pedido *#${input.orderNumber}* foi *CONCLUÍDO*. Obrigado por pedir na *${input.storeName}*!`;
      break;
    case 'cancelled':
      body = `Olá, ${firstName}. Infelizmente seu pedido *#${input.orderNumber}* na *${input.storeName}* foi *CANCELADO*.${
        input.cancelReason ? `\nMotivo: ${input.cancelReason}` : ''
      }`;
      break;
    default:
      body = `Olá, ${firstName}! Atualização do seu pedido *#${input.orderNumber}* na *${input.storeName}*.`;
  }

  const msg = `${body}\n\nAcompanhe aqui: ${input.trackingUrl}`;
  return buildWhatsappUrl(input.customerWhatsapp, msg);
}
