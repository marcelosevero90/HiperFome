import nodemailer from 'nodemailer';

export interface SendEmailResult {
  sent: boolean;
  provider: 'resend' | 'smtp' | 'dev_log';
  devPreview?: string;
}

export function getEmailProvider(): 'resend' | 'smtp' | 'dev_log' {
  if (process.env.RESEND_API_KEY?.trim()) return 'resend';
  if (
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  ) {
    return 'smtp';
  }
  return 'dev_log';
}

function getFromAddress(provider: 'resend' | 'smtp' | 'dev_log'): string {
  const configured = process.env.EMAIL_FROM?.trim();
  const smtpHost = (process.env.SMTP_HOST ?? '').toLowerCase();
  const smtpUser = process.env.SMTP_USER?.trim();

  if (configured) {
    if (provider === 'smtp' && smtpHost.includes('gmail.com') && smtpUser) {
      const configuredEmail = configured.match(/<([^>]+)>/)?.[1] ?? configured;
      if (configuredEmail.toLowerCase() !== smtpUser.toLowerCase()) {
        return `Hiper Fome <${smtpUser}>`;
      }
    }
    return configured;
  }
  if (provider === 'smtp' && smtpUser) return `Hiper Fome <${smtpUser}>`;
  return 'Hiper Fome <nao-responda@fmssistemas.com.br>';
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  devHint?: string;
}): Promise<SendEmailResult> {
  const provider = getEmailProvider();
  const from = getFromAddress(provider);

  if (provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      throw new Error(`Erro ao enviar e-mail via Resend: ${await res.text()}`);
    }
    return { sent: true, provider: 'resend' };
  }

  if (provider === 'smtp') {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });
    await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    return { sent: true, provider: 'smtp' };
  }

  console.info(
    `[EMAIL DEV] Para: ${input.to} | Assunto: ${input.subject} | Hint: ${input.devHint ?? 'ok'}`
  );
  return { sent: false, provider: 'dev_log', devPreview: input.devHint };
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#F5F5F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1A1A1A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E5E5;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;background:#EAB32B;color:#1A1A1A;">
        <span style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">HIPER FOME</span>
        <span style="display:block;font-size:11px;font-weight:700;letter-spacing:0.06em;margin-top:2px;color:#FFFFFF;background:#D93829;padding:2px 8px;border-radius:4px;width:fit-content;">PRA HORA QUE A FOME TE ATACA</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#1A1A1A;">${title}</h1>
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#FAFAFA;border-top:1px solid #EEEEEE;font-size:12px;color:#666666;">
        Enviado automaticamente pelo Hiper Fome — FMS Sistemas.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildWelcomeEmailHtml(
  name: string,
  storeName: string,
  storeUrl: string,
  panelUrl: string
): string {
  return wrapEmailLayout(
    'Sua loja está no ar!',
    `<p style="font-size:15px;line-height:1.6;color:#333333;margin:0 0 14px;">Olá, <strong>${name}</strong>! A loja <strong>${storeName}</strong> foi criada com sucesso no Hiper Fome com <strong>7 dias grátis</strong> para você testar tudo.</p>
     <p style="font-size:14px;line-height:1.6;color:#444444;margin:0 0 20px;">Seu link exclusivo para enviar aos clientes:<br/><a href="${storeUrl}" style="color:#D93829;font-weight:700;">${storeUrl}</a></p>
     <a href="${panelUrl}" style="display:inline-block;background:#D93829;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:8px;">Acessar Painel da Loja</a>`
  );
}

export function buildResetPasswordEmailHtml(name: string, resetUrl: string): string {
  return wrapEmailLayout(
    'Redefinir senha',
    `<p style="font-size:15px;line-height:1.6;color:#333333;margin:0 0 16px;">Olá, ${name}. Recebemos um pedido para criar uma nova senha na sua conta Hiper Fome.</p>
     <a href="${resetUrl}" style="display:inline-block;background:#D93829;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:8px;margin:0 0 16px;">Criar nova senha</a>
     <p style="font-size:13px;line-height:1.5;color:#666666;margin:16px 0 0;">Este link expira em 1 hora. Se você não solicitou, basta ignorar este e-mail.</p>`
  );
}
