import { z } from 'zod';

export const createSenderSchema = z.object({
  hourlyLimit: z.coerce.number().int().min(1).max(10000).optional(),
});

export type CreateSenderInput = z.infer<typeof createSenderSchema>;
