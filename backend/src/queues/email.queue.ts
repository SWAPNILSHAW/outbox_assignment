import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { Queue } from 'bullmq';
import { redis } from '../config/redis';

export interface EmailJobData {
  emailJobId: string;
  senderId: string;
  hourlyLimit: number;
  jobIndex?: number;
}

export const EMAIL_QUEUE_NAME = 'email-send';

// BullMQ Queue configured with persistent job history (no dropped jobs on restart)
export const emailQueue = new Queue<EmailJobData>(EMAIL_QUEUE_NAME, {
  connection: redis,
  defaultJobOptions: {
    removeOnComplete: 1000,
    removeOnFail: false,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
  },
});

export const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

type BullBoardAdapter = Parameters<typeof createBullBoard>[0]['queues'][number];

createBullBoard({
  queues: [new BullMQAdapter(emailQueue) as unknown as BullBoardAdapter],
  serverAdapter,
});
