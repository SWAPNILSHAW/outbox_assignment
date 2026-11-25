import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { prisma } from '../../config/prisma';
import { AppError } from '../../middlewares/errorHandler';

interface SlackOAuthAccessResponse {
  ok: boolean;
  error?: string;
  app_id?: string;
  team?: {
    id: string;
    name: string;
  };
  incoming_webhook?: {
    channel: string;
    channel_id: string;
    configuration_url: string;
    url: string;
  };
}

export interface SlackStatusResponse {
  connected: boolean;
  teamName?: string;
  channelName?: string;
}

export class SlackAuthService {
  getConnectUrl(userId: string): string {
    if (!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET) {
      throw new AppError(
        500,
        'SLACK_CLIENT_ID and SLACK_CLIENT_SECRET must be configured in backend/.env'
      );
    }

    const state = jwt.sign({ userId, purpose: 'slack_oauth' }, env.JWT_SECRET, {
      expiresIn: '15m',
    });

    const params = new URLSearchParams({
      client_id: env.SLACK_CLIENT_ID,
      scope: 'incoming-webhook',
      redirect_uri: env.SLACK_REDIRECT_URI,
      state,
    });

    return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
  }

  async handleCallback(code: string, state: string): Promise<void> {
    let userId: string;
    try {
      const decoded = jwt.verify(state, env.JWT_SECRET) as {
        userId: string;
        purpose: string;
      };
      if (decoded.purpose !== 'slack_oauth') {
        throw new AppError(400, 'Invalid OAuth state token');
      }
      userId = decoded.userId;
    } catch (err) {
      throw new AppError(400, 'Expired or invalid OAuth state parameter');
    }

    const tokenParams = new URLSearchParams({
      client_id: env.SLACK_CLIENT_ID,
      client_secret: env.SLACK_CLIENT_SECRET,
      code,
      redirect_uri: env.SLACK_REDIRECT_URI,
    });

    const response = await fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams.toString(),
    });

    const data = (await response.json()) as SlackOAuthAccessResponse;

    if (!data.ok || !data.incoming_webhook) {
      logger.error({ error: data.error }, 'Slack OAuth access token exchange failed');
      throw new AppError(400, `Slack OAuth failed: ${data.error || 'No webhook returned'}`);
    }

    await prisma.slackIntegration.upsert({
      where: { userId },
      update: {
        teamName: data.team?.name || 'Slack Workspace',
        channelName: data.incoming_webhook.channel || 'General',
        webhookUrl: data.incoming_webhook.url,
      },
      create: {
        userId,
        teamName: data.team?.name || 'Slack Workspace',
        channelName: data.incoming_webhook.channel || 'General',
        webhookUrl: data.incoming_webhook.url,
      },
    });

    logger.info({ userId, team: data.team?.name, channel: data.incoming_webhook.channel }, 'Connected Slack integration');
  }

  async getStatus(userId: string): Promise<SlackStatusResponse> {
    const integration = await prisma.slackIntegration.findUnique({
      where: { userId },
      select: {
        teamName: true,
        channelName: true,
      },
    });

    if (!integration) {
      return { connected: false };
    }

    return {
      connected: true,
      teamName: integration.teamName,
      channelName: integration.channelName,
    };
  }

  async disconnect(userId: string): Promise<void> {
    await prisma.slackIntegration.deleteMany({
      where: { userId },
    });
    logger.info({ userId }, 'Disconnected Slack integration');
  }
}

export const slackAuthService = new SlackAuthService();
