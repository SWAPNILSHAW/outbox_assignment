import Redis from 'ioredis';
import { env } from './env';

export const redis = env.REDIS_URL
  ? new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null, // Required by BullMQ for blocking operations
      enableReadyCheck: false,
    })
  : new Redis({
      host: env.REDIS_HOST === 'localhost' ? '127.0.0.1' : env.REDIS_HOST,
      port: env.REDIS_PORT,
      family: 4, // Force IPv4 to prevent Windows ::1 connection drops
      maxRetriesPerRequest: null, // Required by BullMQ for blocking operations
      enableReadyCheck: false,
    });
