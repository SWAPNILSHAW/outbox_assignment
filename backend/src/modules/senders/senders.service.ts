import nodemailer from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { prisma } from '../../config/prisma';

export interface SafeSender {
  id: string;
  email: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  hourlyLimit: number;
  createdAt: Date;
}

export class SendersService {
  async getSenders(userId: string): Promise<SafeSender[]> {
    return prisma.sender.findMany({
      where: { userId },
      select: {
        id: true,
        email: true,
        smtpHost: true,
        smtpPort: true,
        smtpUser: true,
        hourlyLimit: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createEtherealSender(userId: string, hourlyLimit?: number): Promise<SafeSender> {
    const testAccount = await nodemailer.createTestAccount();
    logger.info({ userId, etherealUser: testAccount.user }, 'Generated new Ethereal test account');

    return prisma.sender.create({
      data: {
        userId,
        email: testAccount.user,
        smtpHost: testAccount.smtp.host,
        smtpPort: testAccount.smtp.port,
        smtpUser: testAccount.user,
        smtpPass: testAccount.pass,
        hourlyLimit: hourlyLimit ?? env.MAX_EMAILS_PER_HOUR_PER_SENDER,
      },
      select: {
        id: true,
        email: true,
        smtpHost: true,
        smtpPort: true,
        smtpUser: true,
        hourlyLimit: true,
        createdAt: true,
      },
    });
  }
}

export const sendersService = new SendersService();
