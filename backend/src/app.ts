import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Application } from 'express';
import { env } from './config/env';
import { errorHandler } from './middlewares/errorHandler';
import { authRoutes } from './modules/auth/auth.routes';
import { emailRoutes } from './modules/emails/emails.routes';
import { sendersRoutes } from './modules/senders/senders.routes';
import { slackRoutes } from './modules/slack/slack.routes';
import { serverAdapter } from './queues/email.queue';

const app: Application = express();
const normalizedFrontendUrl = env.FRONTEND_URL.replace(/\/+$/, '');

// Trust Render's reverse proxy so req.protocol resolves to https
app.set('trust proxy', 1);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or Postman)
      if (!origin) return callback(null, true);
      if (
        origin === normalizedFrontendUrl ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:') ||
        /^https:\/\/reachinbox-[a-z0-9-]+\.onrender\.com$/.test(origin) ||
        /^http:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Root status endpoint
app.get('/', (_req, res) => {
  res.json({
    service: 'ReachInbox Email Job Scheduler API',
    status: 'ok',
    health: '/health',
    queues: '/admin/queues',
  });
});

// Bull Board UI for queue monitoring
app.use('/admin/queues', serverAdapter.getRouter());

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/senders', sendersRoutes);
app.use('/api/slack', slackRoutes);
app.use('/api/emails', emailRoutes);

// Central error handler
app.use(errorHandler);

export { app };
