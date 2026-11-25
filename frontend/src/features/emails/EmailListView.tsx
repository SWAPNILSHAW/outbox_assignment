import React, { useCallback, useEffect, useState } from 'react';
import { Mail } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { EmailJob } from '../../types';
import { EmailRow } from './EmailRow';

interface EmailListViewProps {
  type: 'scheduled' | 'sent';
  searchQuery: string;
  refreshTrigger: number;
  onSelectEmail: (email: EmailJob) => void;
  onCountsUpdated: (counts: { scheduled: number; sent: number }) => void;
}

export const EmailListView: React.FC<EmailListViewProps> = ({
  type,
  searchQuery,
  refreshTrigger,
  onSelectEmail,
  onCountsUpdated,
}) => {
  const [emails, setEmails] = useState<EmailJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);

  // Debounce search input by 300ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Fetch emails and sidebar counts
  const loadEmails = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch current tab emails
      let fetchedEmails: EmailJob[] = [];
      if (debouncedQuery) {
        const searchRes = await apiFetch<{ emails: EmailJob[] }>(
          `/api/emails/search?q=${encodeURIComponent(debouncedQuery)}&status=${type}&limit=50`
        );
        fetchedEmails = searchRes.emails;
      } else {
        const listRes = await apiFetch<{ emails: EmailJob[] }>(
          `/api/emails?status=${type}&limit=50`
        );
        fetchedEmails = listRes.emails;
      }
      setEmails(fetchedEmails);

      // 2. Refresh total counts for both tabs
      const [scheduledData, sentData] = await Promise.all([
        apiFetch<{ total: number }>('/api/emails?status=scheduled&limit=1'),
        apiFetch<{ total: number }>('/api/emails?status=sent&limit=1'),
      ]);

      onCountsUpdated({
        scheduled: scheduledData.total,
        sent: sentData.total,
      });
    } catch (err) {
      console.error('Failed to load email jobs', err);
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, type, onCountsUpdated]);

  useEffect(() => {
    loadEmails();
  }, [loadEmails, refreshTrigger]);

  if (loading) {
    return (
      <div className="divide-y divide-gray-100">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="px-6 py-4 flex items-center gap-4 animate-pulse">
            <div className="w-48 h-3.5 bg-gray-200 rounded"></div>
            <div className="w-24 h-6 bg-gray-100 rounded-full"></div>
            <div className="flex-1 h-3.5 bg-gray-100 rounded"></div>
            <div className="w-4 h-4 bg-gray-200 rounded-full"></div>
          </div>
        ))}
      </div>
    );
  }

  if (emails.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-12 text-center text-gray-400">
        <div className="w-12 h-12 rounded-full bg-[#F5F6F8] flex items-center justify-center text-gray-400 mb-3">
          <Mail className="w-6 h-6 stroke-[1.5]" />
        </div>
        <p className="text-sm font-semibold text-gray-800">
          {debouncedQuery
            ? `No emails found matching "${debouncedQuery}"`
            : type === 'scheduled'
            ? 'No scheduled emails in your queue'
            : 'No sent emails yet'}
        </p>
        <p className="text-xs text-gray-400 mt-1 max-w-sm">
          {debouncedQuery
            ? 'Try searching with another subject keyword or recipient address.'
            : type === 'scheduled'
            ? 'Click "Compose" to schedule single emails or upload batch CSV lists with delay and hourly rate limiting.'
            : 'Emails will appear here once delivered via Ethereal SMTP test accounts.'}
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-gray-100">
      {emails.map((email) => (
        <EmailRow
          key={email.id}
          email={email}
          type={type}
          onClick={() => onSelectEmail(email)}
        />
      ))}
    </div>
  );
};
