export interface DayHour {
  day: number; // 0=Dom ... 6=Sáb
  label: string;
  open: boolean;
  start: string; // "18:00"
  end: string; // "23:30"
}

export interface PaymentMethodsConfig {
  cash: boolean;
  pix: boolean;
  cardDebit: boolean;
  cardCredit: boolean;
  cardBrands: string[];
}

export const DEFAULT_HOURS: DayHour[] = [
  { day: 0, label: 'Domingo', open: true, start: '18:00', end: '23:30' },
  { day: 1, label: 'Segunda', open: true, start: '18:00', end: '23:30' },
  { day: 2, label: 'Terça', open: true, start: '18:00', end: '23:30' },
  { day: 3, label: 'Quarta', open: true, start: '18:00', end: '23:30' },
  { day: 4, label: 'Quinta', open: true, start: '18:00', end: '23:30' },
  { day: 5, label: 'Sexta', open: true, start: '18:00', end: '01:00' },
  { day: 6, label: 'Sábado', open: true, start: '18:00', end: '01:00' },
];

export const DEFAULT_HOURS_JSON = JSON.stringify(DEFAULT_HOURS);

export const DEFAULT_PAYMENT_METHODS: PaymentMethodsConfig = {
  cash: true,
  pix: true,
  cardDebit: true,
  cardCredit: true,
  cardBrands: ['Visa', 'Mastercard', 'Elo', 'Hipercard'],
};

export const DEFAULT_PAYMENT_METHODS_JSON = JSON.stringify(DEFAULT_PAYMENT_METHODS);

export function parseHours(json: string | null | undefined): DayHour[] {
  if (!json) return DEFAULT_HOURS;
  try {
    const parsed = JSON.parse(json) as DayHour[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignore
  }
  return DEFAULT_HOURS;
}

export function parsePaymentMethods(
  json: string | null | undefined
): PaymentMethodsConfig {
  if (!json) return DEFAULT_PAYMENT_METHODS;
  try {
    const parsed = JSON.parse(json) as Partial<PaymentMethodsConfig>;
    return {
      cash: parsed.cash ?? true,
      pix: parsed.pix ?? true,
      cardDebit: parsed.cardDebit ?? true,
      cardCredit: parsed.cardCredit ?? true,
      cardBrands: Array.isArray(parsed.cardBrands)
        ? parsed.cardBrands
        : DEFAULT_PAYMENT_METHODS.cardBrands,
    };
  } catch {
    return DEFAULT_PAYMENT_METHODS;
  }
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  return h * 60 + m;
}

export function isStoreOpenNow(input: {
  isOpenOverride: string;
  hoursJson: string | null | undefined;
}): { open: boolean; label: string; detail: string } {
  if (input.isOpenOverride === 'open') {
    return { open: true, label: 'ABERTO AGORA', detail: 'Recebendo pedidos' };
  }
  if (input.isOpenOverride === 'closed') {
    return { open: false, label: 'FECHADO', detail: 'Loja fechada no momento' };
  }

  const hours = parseHours(input.hoursJson);
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const wd = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const day = weekdayMap[wd] ?? 1;
  const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const currentMin = hh * 60 + mm;

  const today = hours.find((h) => h.day === day);
  if (today && today.open) {
    const start = toMinutes(today.start);
    const end = toMinutes(today.end);
    if (end > start) {
      if (currentMin >= start && currentMin <= end) {
        return { open: true, label: 'ABERTO AGORA', detail: `Até ${today.end}` };
      }
    } else {
      // Vira a madrugada
      if (currentMin >= start || currentMin <= end) {
        return { open: true, label: 'ABERTO AGORA', detail: `Até ${today.end}` };
      }
    }
  }

  // Checa se ontem virou a madrugada
  const prevDay = (day + 6) % 7;
  const yesterday = hours.find((h) => h.day === prevDay);
  if (yesterday && yesterday.open) {
    const start = toMinutes(yesterday.start);
    const end = toMinutes(yesterday.end);
    if (end <= start && currentMin <= end) {
      return { open: true, label: 'ABERTO AGORA', detail: `Até ${yesterday.end}` };
    }
  }

  const nextInfo = today?.open ? `Abre às ${today.start}` : 'Fechado hoje';
  return { open: false, label: 'FECHADO', detail: nextInfo };
}
