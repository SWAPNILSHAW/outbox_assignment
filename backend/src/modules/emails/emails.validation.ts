import { z } from 'zod';

export const scheduleEmailSchema = z.object({
  senderId: z.string().min(1, 'Sender ID is required'),
  subject: z.string().min(1, 'Subject is required'),
  body: z.string().min(1, 'Body is required'),
  recipients: z
    .array(z.string().email('Invalid email address format'))
    .min(1, 'At least one recipient is required'),
  startTime: z.string().datetime().optional(),
  delaySeconds: z.coerce.number().min(0).default(2),
  hourlyLimit: z.coerce.number().int().min(1).default(50),
});

export type ScheduleEmailInput = z.infer<typeof scheduleEmailSchema>;

export const listEmailsQuerySchema = z.object({
  status: z.enum(['scheduled', 'sent', 'SCHEDULED', 'SENT', 'FAILED', 'PROCESSING']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListEmailsQuery = z.infer<typeof listEmailsQuerySchema>;

export const searchEmailsQuerySchema = z.object({
  q: z.string().optional().default(''),
  status: z.enum(['scheduled', 'sent', 'SCHEDULED', 'SENT']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type SearchEmailsQuery = z.infer<typeof searchEmailsQuerySchema>;
