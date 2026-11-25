import crypto from 'crypto';
import { EmailStatus } from '@prisma/client';
import { logger } from '../../config/logger';
import { prisma } from '../../config/prisma';
import { AppError } from '../../middlewares/errorHandler';
import { emailQueue } from '../../queues/email.queue';
import { EmailDocument, searchService } from '../../services/search.service';
import { ListEmailsQuery, ScheduleEmailInput, SearchEmailsQuery } from './emails.validation';

export class EmailsService {
  async scheduleEmails(userId: string, input: ScheduleEmailInput) {
    const sender = await prisma.sender.findFirst({
      where: { id: input.senderId, userId },
    });

    if (!sender) {
      throw new AppError(404, 'Sender not found or does not belong to you');
    }

    // Deduplicate recipient emails
    const uniqueRecipients = Array.from(
      new Set(input.recipients.map((r) => r.trim().toLowerCase()))
    );

    const baseStartTs = input.startTime
      ? Math.max(Date.now(), new Date(input.startTime).getTime())
      : Date.now();

    const jobsToCreate = uniqueRecipients.map((recipientEmail, index) => {
      const scheduledAt = new Date(baseStartTs + index * input.delaySeconds * 1000);
      const uniqueSuffix = crypto.randomBytes(4).toString('hex');
      const idempotencyKey = `${userId}-${input.senderId}-${recipientEmail}-${scheduledAt.getTime()}-${uniqueSuffix}`;

      return {
        userId,
        senderId: input.senderId,
        recipientEmail,
        subject: input.subject,
        body: input.body,
        status: EmailStatus.SCHEDULED,
        scheduledAt,
        delayMs: input.delaySeconds * 1000,
        hourlyLimit: input.hourlyLimit,
        idempotencyKey,
      };
    });

    // 1. Bulk persist EmailJobs in PostgreSQL atomically before enqueuing
    const createdJobs = await prisma.emailJob.createManyAndReturn({
      data: jobsToCreate,
      select: {
        id: true,
        userId: true,
        senderId: true,
        recipientEmail: true,
        subject: true,
        body: true,
        status: true,
        scheduledAt: true,
        delayMs: true,
        hourlyLimit: true,
        createdAt: true,
      },
    });

    // 2. Bulk enqueue into BullMQ using PostgreSQL EmailJob.id as BullMQ jobId
    const bullJobs = createdJobs.map((job, index) => ({
      name: 'send-email',
      data: {
        emailJobId: job.id,
        senderId: job.senderId,
        hourlyLimit: job.hourlyLimit,
        jobIndex: index,
      },
      opts: {
        jobId: job.id,
        delay: Math.max(0, job.scheduledAt.getTime() - Date.now()),
      },
    }));

    await emailQueue.addBulk(bullJobs);
    logger.info({ count: bullJobs.length }, 'Enqueued email jobs into BullMQ');

    // 3. Bulk index into Elasticsearch (non-blocking)
    const esDocs: EmailDocument[] = createdJobs.map((job) => ({
      id: job.id,
      userId: job.userId,
      senderId: job.senderId,
      senderEmail: sender.email,
      recipientEmail: job.recipientEmail,
      subject: job.subject,
      body: job.body,
      status: job.status,
      scheduledAt: job.scheduledAt,
      sentAt: null,
      etherealPreviewUrl: null,
    }));

    searchService.bulkIndexEmailJobs(esDocs).catch((err) =>
      logger.error(err, 'Failed to index new jobs in Elasticsearch')
    );

    return {
      count: createdJobs.length,
      jobs: createdJobs,
    };
  }

  async listEmails(userId: string, query: ListEmailsQuery) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const normalizedStatus = query.status?.toUpperCase();

    let statusFilter: EmailStatus[] | undefined;
    let orderBy: Record<string, 'asc' | 'desc'> = { scheduledAt: 'asc' };

    if (normalizedStatus === 'SCHEDULED') {
      statusFilter = [EmailStatus.SCHEDULED, EmailStatus.PROCESSING];
      orderBy = { scheduledAt: 'asc' };
    } else if (normalizedStatus === 'SENT') {
      statusFilter = [EmailStatus.SENT, EmailStatus.FAILED];
      orderBy = { sentAt: 'desc' };
    }

    const where = {
      userId,
      ...(statusFilter ? { status: { in: statusFilter } } : {}),
    };

    const [total, emails] = await Promise.all([
      prisma.emailJob.count({ where }),
      prisma.emailJob.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          sender: {
            select: {
              id: true,
              email: true,
            },
          },
        },
      }),
    ]);

    return {
      total,
      emails,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getEmailById(userId: string, id: string) {
    const email = await prisma.emailJob.findFirst({
      where: { id, userId },
      include: {
        sender: {
          select: {
            id: true,
            email: true,
            smtpHost: true,
          },
        },
      },
    });

    if (!email) {
      throw new AppError(404, 'Email not found');
    }

    return email;
  }

  async searchEmails(userId: string, query: SearchEmailsQuery) {
    return searchService.searchEmails({
      userId,
      query: query.q,
      status: query.status,
      page: query.page,
      limit: query.limit,
    });
  }
}

export const emailsService = new EmailsService();
