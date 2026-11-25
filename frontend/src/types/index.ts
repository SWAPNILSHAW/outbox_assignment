export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface Sender {
  id: string;
  email: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  hourlyLimit: number;
  createdAt: string;
}

export type EmailStatus = 'SCHEDULED' | 'PROCESSING' | 'SENT' | 'FAILED';

export interface EmailJob {
  id: string;
  userId: string;
  senderId: string;
  sender?: {
    id: string;
    email: string;
  };
  recipientEmail: string;
  subject: string;
  body: string;
  status: EmailStatus;
  scheduledAt: string;
  sentAt?: string | null;
  delayMs: number;
  hourlyLimit: number;
  etherealPreviewUrl?: string | null;
  errorMessage?: string | null;
  createdAt: string;
}

export interface SlackStatus {
  connected: boolean;
  teamName?: string;
  channelName?: string;
}
