# ReachInbox Full-Stack Email Job Scheduler

A production-grade full-stack email scheduling platform built with **Node.js, Express, TypeScript, Prisma (PostgreSQL), BullMQ (Redis), Elasticsearch, Nodemailer (Ethereal SMTP), React, Vite, and Tailwind CSS**.

Designed to schedule and deliver 1,000+ email bursts reliably without cron jobs, enforce atomic per-sender hourly rate limits without dropping overflow jobs, survive restarts cleanly, and provide live queue observability and full-text email search.

---

## Live Deployment (Render)

| Service | Live URL |
| :--- | :--- |
| **Frontend App (React + Vite)** | https://reachinbox-frontend-4a6n.onrender.com/ |
| **Backend API (Express + BullMQ)** | https://reachinbox-backend-rbuy.onrender.com |
| **Bull Board Queue Monitor** | https://reachinbox-backend-rbuy.onrender.com/admin/queues |
| **Backend Health Check** | https://reachinbox-backend-rbuy.onrender.com/health |

> **Note on Render Free Tier:** The backend instance sleeps after 15 minutes of inactivity and may take ~30–50 seconds to wake up on the first request. Also make sure `FRONTEND_URL=https://reachinbox-frontend-4a6n.onrender.com`, `VITE_API_URL=https://reachinbox-backend-rbuy.onrender.com`, and Google/Slack OAuth origins/redirects match these exact URLs.

---

## Architecture Overview

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                      Frontend: React 18 + Vite + Tailwind                  │
│   Login (Google OAuth / Email) • Dashboard • Compose + CSV • Detail View   │
└─────────────────────────────────────┬──────────────────────────────────────┘
                                      │ HTTP (Credentials / httpOnly JWT)
                                      ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                   Backend: Node.js + Express (TypeScript)                  │
│                                                                            │
│  • /api/auth     (Google OAuth 2.0, Email Login, JWT Cookie Session)       │
│  • /api/senders  (Multi-Sender Management + Dynamic Ethereal Provisioning) │
│  • /api/emails   (Transactional Scheduling, Paginated Lists, ES Search)    │
│  • /api/slack    (Slack OAuth v2 Connect/Disconnect & Status)              │
│  • /admin/queues (Live Bull Board Queue Monitor UI)                        │
│  • Embedded BullMQ Worker ('email-send' queue)                             │
└───────────┬──────────────────────────┬─────────────────────────┬───────────┘
            │                          │                         │
            ▼                          ▼                         ▼
┌───────────────────────┐  ┌────────────────────────┐  ┌─────────────────────┐
│     PostgreSQL 16     │  │   Redis 7 (AOF Mode)   │  │ Elasticsearch 8.15  │
│      (Prisma ORM)     │  │                        │  │                     │
│                       │  │ • BullMQ Delayed Jobs  │  │ • 'emails' Index    │
│ • User / Sender       │  │ • Atomic Lua Limiter   │  │ • Multi-match Fuzzy │
│ • EmailJob (ID/State) │  │ • Slack Alert Lock     │  │   Search            │
│ • SlackIntegration    │  └───────────┬────────────┘  └─────────────────────┘
└───────────────────────┘              │
                                       ▼
                        ┌─────────────────────────────┐
                        │  Ethereal SMTP (Nodemailer) │
                        │  • Live Preview URLs Saved  │
                        └─────────────────────────────┘
```

### 1. How Scheduling Works (Zero Cron Jobs)
1. **No Polling / No Cron:** There is zero usage of OS `crontab`, `node-cron`, `agenda`, or `setInterval`. All scheduled and delayed execution uses **BullMQ delayed jobs** backed by Redis.
2. **Batch Creation (`POST /api/emails/schedule`):**
   - `EmailsService.scheduleEmails` validates ownership of the selected `Sender`, trims and deduplicates recipient emails, and computes staggered timestamps:
     `scheduledAt = max(now, startTime) + index * delaySeconds * 1000`.
   - **Database First:** Every job is persisted inside a single `prisma.$transaction(...)` with status `SCHEDULED` and a unique `idempotencyKey`.
   - **Bulk Enqueue:** `emailQueue.addBulk(...)` enqueues each job into BullMQ queue `email-send` using the PostgreSQL `EmailJob.id` as the BullMQ `jobId` and `delay: Math.max(0, scheduledAt - now)`.
   - **Search Indexing:** Jobs are asynchronously bulk-indexed into Elasticsearch (`emails` index) so they are immediately searchable.

### 2. How Persistence on Restart Is Handled
- **Redis AOF Persistence:** `docker-compose.yml` launches Redis 7 with `redis-server --appendonly yes` and a named Docker volume (`redis_data`), so delayed and waiting BullMQ jobs survive container/host restarts.
- **PostgreSQL Source of Truth:** Every `EmailJob` exists in PostgreSQL (`postgres_data` volume) *before* entering Redis, with a 1:1 `jobId = emailJob.id` mapping.
- **Worker Idempotency Guard:** When a job runs in `email.worker.ts`, it queries PostgreSQL first. If `emailJob.status === 'SENT'`, the worker exits immediately—guaranteeing server crashes, container restarts, or BullMQ retries (`attempts: 3`, exponential `5000ms` backoff, `removeOnFail: false`) never send duplicate emails.
- **Graceful Shutdown:** `server.ts` handles `SIGINT` and `SIGTERM` by closing the HTTP server, draining `emailWorker.close()`, closing `emailQueue.close()`, disconnecting Prisma, and quitting Redis cleanly.

### 3. How Rate Limiting & Concurrency Are Implemented
- **Worker Concurrency & Inter-Email Delay:**
  - `emailWorker` runs with `concurrency: env.WORKER_CONCURRENCY` (default `5`) and BullMQ's built-in queue limiter (`max: 1` job per `env.MIN_DELAY_BETWEEN_EMAILS_MS`, default `2000ms`).
- **Atomic Per-Sender Hourly Rate Limit (Redis Lua):**
  - Before sending, `rateLimiter.ts` calculates `effectiveLimit = Math.min(job.data.hourlyLimit, sender.hourlyLimit)` and runs an atomic Redis Lua script on key `ratelimit:{senderId}:{YYYY-MM-DD-HH}` (UTC, `EXPIRE 7200` seconds).
  - If incrementing exceeds the quota, the Lua script atomically runs `DECR` and returns `0` without consuming quota.
- **Non-Dropping Overflow Rescheduling:**
  - Rate-limited jobs are **never dropped or failed**. `getNextHourWindowTimestamp(jobIndex, minDelayMs)` computes the start of the next UTC hour plus a deterministic stagger (`(offsetIndex % 500) * minDelayMs`) to preserve FIFO order across large bursts.
  - The worker updates `scheduledAt` in PostgreSQL and Elasticsearch, triggers a deduplicated Slack alert (`SET slack:alert:{senderId}:{hourKey} 1 NX EX 3600`), calls `await job.moveToDelayed(nextWindowTs, token)`, and throws BullMQ's `DelayedError()`.

---

## Features Implemented

### Backend (`backend/`)
- **Scheduler & Delivery:**
  - Batch email scheduling (`POST /api/emails/schedule`) with configurable `startTime`, per-email `delaySeconds`, and `hourlyLimit`.
  - Live queue monitoring UI via `@bull-board/express` mounted at `/admin/queues`.
  - Real SMTP sending via cached Nodemailer transports (`MailerService`) storing `etherealPreviewUrl` and `sentAt` on completion.
  - Paginated email listing (`GET /api/emails?status=scheduled|sent`) and Elasticsearch fuzzy search (`GET /api/emails/search`).
- **Persistence & Reliability:**
  - PostgreSQL 16 + Prisma ORM schema (`User`, `Sender`, `EmailJob`, `SlackIntegration`) with versioned SQL migrations.
  - Transactional batch writes before queue insertion, unique `idempotencyKey`, and worker `SENT` status guard.
  - Redis 7 AOF persistence (`--appendonly yes`) and graceful `SIGINT`/`SIGTERM` shutdown.
- **Rate Limiting & Notifications:**
  - Atomic Redis Lua hourly counter per sender per UTC hour (`ratelimit:{senderId}:{YYYY-MM-DD-HH}`).
  - Automatic overflow rescheduling to the next UTC hour window via `job.moveToDelayed()` + `DelayedError`.
  - Slack OAuth v2 integration (`/api/slack/connect`, `/callback`, `/status`, `/disconnect`) sending deduplicated Block Kit rate-limit alerts (`NX EX 3600`).
- **Concurrency & Auth:**
  - Concurrent BullMQ worker (`WORKER_CONCURRENCY`) with inter-job throttling (`MIN_DELAY_BETWEEN_EMAILS_MS`).
  - Google OAuth 2.0 (`/api/auth/google`, `/callback`), direct email login (`/api/auth/login`), `/api/auth/me`, and `/api/auth/logout` with `httpOnly` JWT cookies and Zod validation.

### Frontend (`frontend/`)
- **Login (`LoginView` & `AuthContext`):**
  - Google OAuth 2.0 sign-in button plus email/password login form with empty-field validation and red error highlights.
- **Dashboard (`DashboardLayout`):**
  - `ONB` sidebar (fixed on desktop, slide-out drawer on mobile) with user profile card, Google avatar (`referrerPolicy="no-referrer"` + monogram fallback), Slack connect/disconnect menu, Bull Board link, and Logout.
  - Live `Scheduled` and `Sent` count badges, `300ms` debounced Elasticsearch search bar, quick-filter popover, and animated refresh action.
- **Compose (`ComposeView` & `SendLaterPopover`):**
  - Multi-sender selector dropdown with one-click **"+ Add Ethereal Sender"** provisioning.
  - Recipient chip input with automatic deduplication, collapsible `+N` overflow badge (>3 recipients), and **Upload List** CSV/TXT parser (`sample-recipients.csv` supported).
  - File attachment selector with counter badge, rich-text HTML formatting toolbar, `Delay between 2 emails` and `Hourly Limit` controls, **Send Later** datetime & preset popover, and per-field empty validation banners + highlights.
- **Tables & Detail Views (`EmailListView`, `EmailRow`, `EmailDetailView`):**
  - Scheduled & Sent email list tables with loading skeletons, contextual empty states, amber/gray status pills, subject/snippet previews, and Ethereal Inbox preview links.
  - Email detail view displaying sender monogram, timestamps, rendered HTML body, and **"Open in Ethereal Inbox"** button.

---

## How to Run Backend (Express, PostgreSQL, Redis, Elasticsearch & BullMQ Worker)

The backend process (`src/server.ts`) boots the Express API server, ensures the Elasticsearch `emails` index, connects to PostgreSQL and Redis, mounts Bull Board at `/admin/queues`, and runs the BullMQ `emailWorker` in the same Node process.

### 1. Start PostgreSQL, Redis & Elasticsearch (Docker)
From the repository root:
```bash
docker compose up -d

# Wait ~15-20s and confirm postgres, redis, and elasticsearch are healthy
docker compose ps
```

### 2. Install Dependencies, Migrate DB & Start Backend
```bash
cd backend

# Install packages
npm install

# Generate Prisma Client and apply SQL migrations to PostgreSQL
npx prisma generate
npx prisma migrate dev --name init

# Start Express + BullMQ Worker in watch mode (port 4000)
npm run dev
```

For production build/start:
```bash
npm run build
npm start
```

Verify backend endpoints:
- Health check: `http://localhost:4000/health`
- Bull Board Queue Dashboard: `http://localhost:4000/admin/queues`

---

## How to Run Frontend

In a separate terminal:
```bash
cd frontend

# Install packages
npm install

# Start Vite dev server (port 3000)
npm run dev
```

For a strict TypeScript check and production bundle:
```bash
npm run build
```

Open **`http://localhost:3000`** in your browser.

---

## Setting Up Ethereal Email & Environment Variables

### How Ethereal Email Works Here
No manual SMTP signup or Ethereal credentials are required in `.env`:
1. Log in to the app and click **Compose**.
2. Open the **From** dropdown and click **"+ Add Ethereal Sender"** (`POST /api/senders/ethereal`).
3. The backend (`SendersService.createEtherealSender`) calls `nodemailer.createTestAccount()`, dynamically generates real Ethereal SMTP credentials (`smtp.ethereal.email:587`), and saves them on the `Sender` record in PostgreSQL.
4. When the BullMQ worker delivers an email through `MailerService`, Nodemailer returns a real `etherealPreviewUrl`, which is persisted in PostgreSQL & Elasticsearch and surfaced under **Sent** → **Open in Ethereal Inbox**.

### Environment Variables
Environment loading and Zod validation live in `backend/src/config/env.ts` (and `frontend/src/lib/api.ts` for Vite).

- **Download Pre-Configured `.env`:** [Download `backend/.env`](https://drive.google.com/file/d/1EGhHzzp9PKbY_zbTsMecw0B_I3oeDed2/view?usp=sharing) *(place inside `backend/.env`)*
- **Repository Templates:** [`backend/.env.example`](./backend/.env.example) | [`frontend/.env.example`](./frontend/.env.example) *(copy to `.env` if setting up manually)*


## Repository Structure

```text
outbox_assignment/
├── docker-compose.yml              # PostgreSQL 16, Redis 7 (AOF), Elasticsearch 8.15.0
├── .gitignore                      # Ignores node_modules, dist, logs, and .env secrets
├── README.md                       # Architecture, setup, and feature documentation
├── sample-recipients.csv           # Sample CSV list for Compose "Upload List" testing
│
├── backend/                        # Node.js + Express + Prisma + BullMQ Worker
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   ├── tsconfig.json               # Strict TypeScript ("strict": true)
│   ├── prisma/
│   │   ├── schema.prisma           # User, Sender, EmailJob, SlackIntegration models
│   │   └── migrations/
│   └── src/
│       ├── config/                 # env.ts, prisma.ts, redis.ts, elasticsearch.ts, logger.ts
│       ├── middlewares/            # requireAuth.ts, validate.ts, errorHandler.ts
│       ├── modules/                # auth/, senders/, emails/, slack/
│       ├── queues/                 # email.queue.ts, rateLimiter.ts, email.worker.ts
│       ├── services/               # mailer.service.ts, search.service.ts, slack.service.ts
│       ├── app.ts                  # Express app, CORS, cookies, routes, /admin/queues
│       └── server.ts               # Startup & graceful worker/DB/Redis shutdown
│
└── frontend/                       # React 18 + Vite + Tailwind CSS
    ├── .env.example
    ├── .gitignore
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── features/
        │   ├── auth/               # AuthContext.tsx, LoginView.tsx
        │   ├── dashboard/          # DashboardLayout.tsx
        │   ├── compose/            # ComposeView.tsx, SendLaterPopover.tsx
        │   └── emails/             # EmailListView.tsx, EmailRow.tsx, EmailDetailView.tsx
        ├── lib/                    # api.ts, csvParser.ts
        └── types/                  # index.ts
```
#
