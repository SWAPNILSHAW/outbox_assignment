import nodemailer, { Transporter } from 'nodemailer';
import { logger } from '../config/logger';

export interface SmtpSenderInfo {
  id: string;
  email: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
}

export interface SendMailParams {
  sender: SmtpSenderInfo;
  recipientEmail: string;
  subject: string;
  body: string;
}

export interface SendMailResult {
  messageId: string;
  previewUrl: string | null;
}

export class MailerService {
  private transports = new Map<string, Transporter>();

  private getTransport(sender: SmtpSenderInfo): Transporter {
    let transport = this.transports.get(sender.id);
    if (!transport) {
      transport = nodemailer.createTransport({
        host: sender.smtpHost,
        port: sender.smtpPort,
        secure: sender.smtpPort === 465,
        auth: {
          user: sender.smtpUser,
          pass: sender.smtpPass,
        },
      });
      this.transports.set(sender.id, transport);
    }
    return transport;
  }

  async sendMail(params: SendMailParams): Promise<SendMailResult> {
    const { sender, recipientEmail, subject, body } = params;
    const transport = this.getTransport(sender);

    const info = await transport.sendMail({
      from: `"${sender.email}" <${sender.email}>`,
      to: recipientEmail,
      subject,
      html: body,
      text: body.replace(/<[^>]*>?/gm, ''), // Stripped plain-text fallback
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    logger.info({ messageId: info.messageId, recipientEmail, previewUrl }, 'Email sent successfully via SMTP');

    return {
      messageId: info.messageId,
      previewUrl: previewUrl || null,
    };
  }
}

export const mailerService = new MailerService();
