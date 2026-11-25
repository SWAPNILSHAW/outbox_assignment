import { EmailStatus, Prisma } from '@prisma/client';
import { elasticsearch } from '../config/elasticsearch';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { prisma } from '../config/prisma';

export const EMAIL_INDEX = 'emails';

export interface EmailDocument {
  id: string;
  userId: string;
  senderId: string;
  senderEmail: string;
  recipientEmail: string;
  subject: string;
  body: string;
  status: string;
  scheduledAt: string | Date;
  sentAt?: string | Date | null;
  etherealPreviewUrl?: string | null;
}

export interface SearchEmailsParams {
  userId: string;
  query?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface SearchResult {
  total: number;
  emails: EmailDocument[];
  page: number;
  limit: number;
  totalPages: number;
}

export class SearchService {
  private get isConfigured(): boolean {
    return !(env.NODE_ENV === 'production' && env.ELASTICSEARCH_URL === 'http://localhost:9200');
  }

  async ensureEmailIndex(): Promise<void> {
    if (!this.isConfigured) {
      logger.warn('Elasticsearch URL is localhost in production; using PostgreSQL search fallback');
      return;
    }

    try {
      const exists = await elasticsearch.indices.exists({ index: EMAIL_INDEX });
      if (!exists) {
        await elasticsearch.indices.create({
          index: EMAIL_INDEX,
          mappings: {
            properties: {
              id: { type: 'keyword' },
              userId: { type: 'keyword' },
              senderId: { type: 'keyword' },
              senderEmail: {
                type: 'text',
                fields: { keyword: { type: 'keyword' } },
              },
              recipientEmail: {
                type: 'text',
                fields: { keyword: { type: 'keyword' } },
              },
              subject: { type: 'text' },
              body: { type: 'text' },
              status: { type: 'keyword' },
              scheduledAt: { type: 'date' },
              sentAt: { type: 'date' },
              etherealPreviewUrl: { type: 'keyword' },
            },
          },
        });
        logger.info(`Elasticsearch index '${EMAIL_INDEX}' created successfully with mappings`);
      } else {
        logger.info(`Elasticsearch index '${EMAIL_INDEX}' already exists`);
      }
    } catch (error) {
      logger.error(error, `Failed to ensure Elasticsearch index '${EMAIL_INDEX}' exists`);
    }
  }

  async bulkIndexEmailJobs(jobs: EmailDocument[]): Promise<void> {
    if (jobs.length === 0 || !this.isConfigured) return;

    try {
      const operations = jobs.flatMap((job) => [
        { index: { _index: EMAIL_INDEX, _id: job.id } },
        {
          ...job,
          scheduledAt: new Date(job.scheduledAt).toISOString(),
          sentAt: job.sentAt ? new Date(job.sentAt).toISOString() : null,
        },
      ]);

      const response = await elasticsearch.bulk({ refresh: true, operations });

      if (response.errors) {
        logger.error({ errors: response.items }, 'Some documents failed to index in Elasticsearch bulk');
      } else {
        logger.info({ count: jobs.length }, 'Successfully bulk-indexed email documents in Elasticsearch');
      }
    } catch (error) {
      // Non-blocking try/catch ensures Elasticsearch downtime never crashes email scheduling
      logger.error(error, 'Elasticsearch bulk index failed');
    }
  }

  async updateEmailJobInIndex(id: string, partialFields: Partial<EmailDocument>): Promise<void> {
    if (!this.isConfigured) return;

    try {
      const doc: Record<string, unknown> = { ...partialFields };
      if (partialFields.scheduledAt) {
        doc.scheduledAt = new Date(partialFields.scheduledAt).toISOString();
      }
      if (partialFields.sentAt) {
        doc.sentAt = new Date(partialFields.sentAt).toISOString();
      }

      await elasticsearch.update({
        index: EMAIL_INDEX,
        id,
        doc,
        doc_as_upsert: true,
      });
    } catch (error) {
      // Non-blocking try/catch ensures search updates never fail worker jobs
      logger.error(error, `Failed to update document ${id} in Elasticsearch`);
    }
  }

  async searchEmails(params: SearchEmailsParams): Promise<SearchResult> {
    const { userId, query, status, page = 1, limit = 20 } = params;

    if (!this.isConfigured) {
      return this.searchPostgresFallback(params);
    }

    const from = (page - 1) * limit;

    const mustFilters: Array<Record<string, unknown>> = [{ term: { userId } }];

    if (status) {
      mustFilters.push({ term: { status: status.toUpperCase() } });
    }

    const searchQuery: Record<string, unknown> = {
      bool: {
        filter: mustFilters,
        must: query && query.trim().length > 0
          ? [
              {
                multi_match: {
                  query: query.trim(),
                  fields: ['recipientEmail^2', 'subject^3', 'body'],
                  fuzziness: 'AUTO',
                },
              },
            ]
          : [{ match_all: {} }],
      },
    };

    try {
      const response = await elasticsearch.search<EmailDocument>({
        index: EMAIL_INDEX,
        from,
        size: limit,
        query: searchQuery,
        sort: [{ scheduledAt: { order: 'desc' } }],
      });

      const totalHits =
        typeof response.hits.total === 'number'
          ? response.hits.total
          : response.hits.total?.value ?? 0;

      const emails = response.hits.hits
        .map((hit) => hit._source)
        .filter((doc): doc is EmailDocument => doc !== undefined);

      return {
        total: totalHits,
        emails,
        page,
        limit,
        totalPages: Math.ceil(totalHits / limit),
      };
    } catch (error) {
      logger.error(error, 'Elasticsearch search failed; falling back to PostgreSQL');
      return this.searchPostgresFallback(params);
    }
  }

  private async searchPostgresFallback(params: SearchEmailsParams): Promise<SearchResult> {
    const { userId, query, status, page = 1, limit = 20 } = params;
    const skip = (page - 1) * limit;
    const trimmed = query?.trim();

    const normalized = status?.toUpperCase();
    let statusFilter: EmailStatus[] | undefined;
    if (normalized === 'SCHEDULED') {
      statusFilter = [EmailStatus.SCHEDULED, EmailStatus.PROCESSING];
    } else if (normalized === 'SENT') {
      statusFilter = [EmailStatus.SENT, EmailStatus.FAILED];
    }

    const where: Prisma.EmailJobWhereInput = {
      userId,
      ...(statusFilter ? { status: { in: statusFilter } } : {}),
      ...(trimmed
        ? {
            OR: [
              { recipientEmail: { contains: trimmed, mode: 'insensitive' } },
              { subject: { contains: trimmed, mode: 'insensitive' } },
              { body: { contains: trimmed, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.emailJob.count({ where }),
      prisma.emailJob.findMany({
        where,
        skip,
        take: limit,
        orderBy: { scheduledAt: 'desc' },
        include: { sender: { select: { email: true } } },
      }),
    ]);

    const emails: EmailDocument[] = rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      senderId: r.senderId,
      senderEmail: r.sender.email,
      recipientEmail: r.recipientEmail,
      subject: r.subject,
      body: r.body,
      status: r.status,
      scheduledAt: r.scheduledAt,
      sentAt: r.sentAt,
      etherealPreviewUrl: r.etherealPreviewUrl,
    }));

    return {
      total,
      emails,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}

export const searchService = new SearchService();
