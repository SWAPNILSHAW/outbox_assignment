import { logger } from '../config/logger';
import { prisma } from '../config/prisma';
import { redis } from '../config/redis';

export interface NotifyRateLimitParams {
  userId: string;
  senderId: string;
  senderEmail: string;
  hourlyLimit: number;
  nextWindowAt: Date;
}

export class SlackService {
  async notifyRateLimitHit(params: NotifyRateLimitParams): Promise<void> {
    const { userId, senderId, senderEmail, hourlyLimit, nextWindowAt } = params;

    try {
      const integration = await prisma.slackIntegration.findUnique({
        where: { userId },
      });

      if (!integration || !integration.webhookUrl) {
        return;
      }

      // UTC hour key formatted as YYYY-MM-DD-HH
      const now = new Date();
      const year = now.getUTCFullYear();
      const month = String(now.getUTCMonth() + 1).padStart(2, '0');
      const day = String(now.getUTCDate()).padStart(2, '0');
      const hour = String(now.getUTCHours()).padStart(2, '0');
      const hourKey = `${year}-${month}-${day}-${hour}`;

      // Deduplication lock: SET slack:alert:{senderId}:{hourKey} 1 NX EX 3600
      // Ensures a burst of 1,000 rate-limited jobs sends at most ONE notification per hour window
      const lockKey = `slack:alert:${senderId}:${hourKey}`;
      const acquired = await redis.set(lockKey, '1', 'EX', 3600, 'NX');

      if (!acquired) {
        logger.debug({ senderId, hourKey }, 'Slack alert already delivered for this hour window; skipping');
        return;
      }

      const payload = {
        blocks: [
          {
            type: 'header',
            text: {
              type: 'plain_text',
              text: '⚠️ Email Hourly Rate Limit Exceeded',
              emoji: true,
            },
          },
          {
            type: 'section',
            fields: [
              {
                type: 'mrkdwn',
                text: `*Sender:*\n\`${senderEmail}\``,
              },
              {
                type: 'mrkdwn',
                text: `*Hourly Limit:*\n*${hourlyLimit}* emails/hour`,
              },
            ],
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Next Execution Window:*\n\`${nextWindowAt.toUTCString()}\`\nRemaining overflow jobs have been automatically delayed and rescheduled with zero message loss.`,
            },
          },
          {
            type: 'context',
            elements: [
              {
                type: 'mrkdwn',
                text: 'ReachInbox Email Job Scheduler • BullMQ Rate-Limiter Guard',
              },
            ],
          },
        ],
      };

      const response = await fetch(integration.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        logger.error({ status: response.status }, 'Failed to deliver Slack webhook message');
      } else {
        logger.info(
          { senderEmail, channel: integration.channelName, team: integration.teamName },
          'Successfully posted rate limit alert to Slack'
        );
      }
    } catch (error) {
      // Non-blocking try/catch ensures notification failures never disrupt worker processing
      logger.error(error, 'Error in notifyRateLimitHit');
    }
  }
}

export const slackService = new SlackService();
