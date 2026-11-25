import { app } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { redis } from './config/redis';
import { emailQueue } from './queues/email.queue';
import { emailWorker } from './queues/email.worker';
import { searchService } from './services/search.service';

let server: ReturnType<typeof app.listen>;

async function startServer() {
  await searchService.ensureEmailIndex();

  server = app.listen(env.PORT, () => {
    logger.info(`Server listening on port ${env.PORT} in ${env.NODE_ENV} mode`);
    logger.info(`Bull Board UI: http://localhost:${env.PORT}/admin/queues`);
    logger.info(`Health check: http://localhost:${env.PORT}/health`);
  });
}

startServer().catch((err) => {
  logger.error(err, 'Failed to start server');
  process.exit(1);
});

const gracefulShutdown = async (signal: string) => {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      try {
        await emailWorker.close();
        await emailQueue.close();
        await prisma.$disconnect();
        await redis.quit();
        logger.info('Cleaned up Worker, Queue, Prisma, and Redis connections. Process exiting.');
        process.exit(0);
      } catch (err) {
        logger.error(err, 'Error during graceful shutdown');
        process.exit(1);
      }
    });
  } else {
    process.exit(0);
  }
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
