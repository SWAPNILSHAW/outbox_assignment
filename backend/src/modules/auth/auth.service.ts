import { google } from 'googleapis';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { prisma } from '../../config/prisma';
import { AppError } from '../../middlewares/errorHandler';
import { AuthUser, JWTPayload } from '../../types/auth';

export class AuthService {
  private getOAuthClient(redirectUri?: string) {
    return new google.auth.OAuth2(
      env.GOOGLE_CLIENT_ID,
      env.GOOGLE_CLIENT_SECRET,
      redirectUri || env.GOOGLE_CALLBACK_URL
    );
  }

  getGoogleAuthUrl(redirectUri?: string): string {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new AppError(
        500,
        'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured in backend/.env'
      );
    }

    const client = this.getOAuthClient(redirectUri);
    return client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: [
        'https://www.googleapis.com/auth/userinfo.profile',
        'https://www.googleapis.com/auth/userinfo.email',
      ],
    });
  }

  async handleGoogleCallback(
    code: string,
    redirectUri?: string
  ): Promise<{ token: string; user: AuthUser }> {
    const client = this.getOAuthClient(redirectUri);
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const oauth2 = google.oauth2({ auth: client, version: 'v2' });
    const { data } = await oauth2.userinfo.get();

    if (!data.id || !data.email) {
      throw new AppError(400, 'Failed to retrieve profile information from Google');
    }

    const user = await prisma.user.upsert({
      where: { googleId: data.id },
      update: {
        email: data.email,
        name: data.name || data.email.split('@')[0] || 'User',
        avatarUrl: data.picture || null,
      },
      create: {
        googleId: data.id,
        email: data.email,
        name: data.name || data.email.split('@')[0] || 'User',
        avatarUrl: data.picture || null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
      },
    });

    // Auto-create 1 default Ethereal Sender if the user has none
    await this.ensureDefaultEtherealSender(user.id);

    const payload: JWTPayload = {
      userId: user.id,
      email: user.email,
    };

    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });

    return { token, user };
  }

  async loginWithEmail(email: string, name?: string): Promise<{ token: string; user: AuthUser }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name || cleanEmail.split('@')[0] || 'User';

    const user = await prisma.user.upsert({
      where: { email: cleanEmail },
      update: {
        name: cleanName,
      },
      create: {
        googleId: `email-${cleanEmail}`,
        email: cleanEmail,
        name: cleanName,
        avatarUrl: null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
      },
    });

    await this.ensureDefaultEtherealSender(user.id);

    const payload: JWTPayload = {
      userId: user.id,
      email: user.email,
    };

    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });
    return { token, user };
  }

  private async ensureDefaultEtherealSender(userId: string): Promise<void> {
    const senderCount = await prisma.sender.count({ where: { userId } });
    if (senderCount === 0) {
      try {
        const testAccount = await nodemailer.createTestAccount();
        await prisma.sender.create({
          data: {
            userId,
            email: testAccount.user,
            smtpHost: testAccount.smtp.host,
            smtpPort: testAccount.smtp.port,
            smtpUser: testAccount.user,
            smtpPass: testAccount.pass,
            hourlyLimit: env.MAX_EMAILS_PER_HOUR_PER_SENDER,
          },
        });
        logger.info({ userId, etherealUser: testAccount.user }, 'Auto-provisioned default Ethereal sender');
      } catch (err) {
        logger.error(err, 'Failed to auto-provision initial Ethereal account');
      }
    }
  }
}

export const authService = new AuthService();
