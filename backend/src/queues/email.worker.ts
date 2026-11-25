import { DelayedError, Job, Worker } from 'bullmq';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { prisma } from '../config/prisma';
import { redis } from '../config/redis';
import { mailerService } from '../services/mailer.service';
import { searchService } from '../services/search.service';
import { slackService } from '../services/slack.service';
import { EMAIL_QUEUE_NAME, EmailJobData } from './email.queue';
import { checkHourlyRateLimit, getNextHourWindowTimestamp } from './rateLimiter';

export const emailWorker = new Worker<EmailJobData>(
  EMAIL_QUEUE_NAME,
  async (job: Job<EmailJobData>, token?: string) => {
    const emailJobId = job.data.emailJobId || job.id;

    if (!emailJobId) {
      logger.error('BullMQ job received without emailJobId, skipping');
      return;
    }

    // 1. Idempotency guard: check status in database before sending
    const emailJob = await prisma.emailJob.findUnique({
      where: { id: emailJobId },
      include: { sender: true },
    });

    if (!emailJob) {
      logger.warn({ emailJobId }, 'EmailJob not found in database, discarding');
      return;
    }

    if (emailJob.status === 'SENT') {
      // Prevents duplicate sends on worker retries, crash recovery, or container restarts
      logger.info({ emailJobId }, 'EmailJob already marked as SENT, skipping');
      return;
    }

    // 2. Compute effective hourly limit for sender
    const effectiveLimit = Math.min(
      job.data.hourlyLimit || env.MAX_EMAILS_PER_HOUR_PER_SENDER,
      emailJob.sender.hourlyLimit
    );

    // 3. Check atomic Redis Lua rate limiter
    const rateCheck = await checkHourlyRateLimit(emailJob.senderId, effectiveLimit);

    if (!rateCheck.allowed) {
      // 4. Rate limit reached: do not drop or fail the job; reschedule into next UTC hour window
      const nextWindowTs = getNextHourWindowTimestamp(
        job.data.jobIndex ?? 0,
        env.MIN_DELAY_BETWEEN_EMAILS_MS
      );
      const nextWindowDate = new Date(nextWindowTs);

      logger.warn(
        { emailJobId, senderEmail: emailJob.sender.email, nextWindowDate: nextWindowDate.toISOString() },
        'Hourly rate limit reached; rescheduling job into next hour window'
      );

      // Fire-and-forget deduplicated Slack notification
      slackService
        .notifyRateLimitHit({
          userId: emailJob.userId,
          senderId: emailJob.senderId,
          senderEmail: emailJob.sender.email,
          hourlyLimit: effectiveLimit,
          nextWindowAt: nextWindowDate,
        })
        .catch((err) => logger.error(err, 'Failed to fire Slack rate-limit alert'));

      // Update scheduledAt in PostgreSQL and Elasticsearch
      await prisma.emailJob.update({
        where: { id: emailJobId },
        data: { scheduledAt: nextWindowDate },
      });

      await searchService.updateEmailJobInIndex(emailJobId, {
        scheduledAt: nextWindowDate,
      });

      // Move job to delayed in BullMQ using the worker token
      if (token) {
        await job.moveToDelayed(nextWindowTs, token);
        throw new DelayedError();
      } else {
        await job.moveToDelayed(nextWindowTs);
        throw new DelayedError();
      }
    }

    // 5. Rate limit passed: mark PROCESSING and send email
    await prisma.emailJob.update({
      where: { id: emailJobId },
      data: { status: 'PROCESSING' },
    });

    await searchService.updateEmailJobInIndex(emailJobId, {
      status: 'PROCESSING',
    });

    try {
      const sendResult = await mailerService.sendMail({
        sender: emailJob.sender,
        recipientEmail: emailJob.recipientEmail,
        subject: emailJob.subject,
        body: emailJob.body,
      });

      const sentAt = new Date();

      // 6. Mark SENT with preview URL and timestamp
      await prisma.emailJob.update({
        where: { id: emailJobId },
        data: {
          status: 'SENT',
          sentAt,
          etherealPreviewUrl: sendResult.previewUrl,
          errorMessage: null,
        },
      });

      await searchService.updateEmailJobInIndex(emailJobId, {
        status: 'SENT',
        sentAt,
        etherealPreviewUrl: sendResult.previewUrl,
      });

      logger.info({ emailJobId, previewUrl: sendResult.previewUrl }, 'Email sent and updated successfully');
    } catch (sendError) {
      const errorMsg = sendError instanceof Error ? sendError.message : 'Unknown mailer error';
      logger.error({ emailJobId, error: errorMsg }, 'Failed to send email via SMTP');

      await prisma.emailJob.update({
        where: { id: emailJobId },
        data: {
          status: 'FAILED',
          errorMessage: errorMsg,
        },
      });

      await searchService.updateEmailJobInIndex(emailJobId, {
        status: 'FAILED',
      });

      throw sendError;
    }
  },
  {
    connection: redis,
    concurrency: env.WORKER_CONCURRENCY,
    limiter: {
      max: 1,
      duration: env.MIN_DELAY_BETWEEN_EMAILS_MS,
    },
  }
);

emailWorker.on('failed', (job, err) => {
  if (err instanceof DelayedError) {
    // Expected token flow when job is delayed due to rate limiting
    return;
  }
  logger.error({ jobId: job?.id, error: err.message }, 'BullMQ email job failed permanently');
});

emailWorker.on('error', (err) => {
  logger.error(err, 'BullMQ worker encountered an internal error');
});
