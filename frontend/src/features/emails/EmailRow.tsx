import React, { useState } from 'react';
import { Clock, ExternalLink, Star } from 'lucide-react';
import { EmailJob } from '../../types';

interface EmailRowProps {
  email: EmailJob;
  type: 'scheduled' | 'sent';
  onClick: () => void;
}

export const EmailRow: React.FC<EmailRowProps> = ({ email, type, onClick }) => {
  const [starred, setStarred] = useState(false);

  // Format timestamp for scheduled pill (e.g., "Tue 9:15:12 AM")
  const formatScheduledTime = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      const day = d.toLocaleDateString('en-US', { weekday: 'short' });
      const time = d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
      return `${day} ${time}`;
    } catch {
      return dateStr;
    }
  };

  // Strip HTML tags for clean row body snippet
  const bodySnippet = email.body
    ? email.body.replace(/<[^>]*>?/gm, '').trim()
    : '';

  return (
    <div
      onClick={onClick}
      className="flex items-center justify-between px-6 py-3.5 border-b border-gray-100 hover:bg-[#F5F6F8]/60 cursor-pointer transition-colors group select-none"
    >
      <div className="flex items-center gap-4 flex-1 min-w-0 pr-4">
        {/* Recipient Email Column */}
        <div className="w-52 flex-shrink-0">
          <span className="text-xs font-semibold text-gray-900 truncate block">
            To: {email.recipientEmail}
          </span>
        </div>

        {/* Status Pill Badge */}
        <div className="flex-shrink-0">
          {type === 'scheduled' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF3E0] text-[#F59E0B] text-xs font-medium">
              <Clock className="w-3.5 h-3.5" />
              <span>{formatScheduledTime(email.scheduledAt)}</span>
            </span>
          ) : (
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                email.status === 'SENT'
                  ? 'bg-[#F5F6F8] text-gray-700'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {email.status === 'SENT' ? 'Sent' : 'Failed'}
            </span>
          )}
        </div>

        {/* Subject & Body Snippet */}
        <div className="flex-1 min-w-0 flex items-center gap-1.5 text-xs truncate">
          <span className="font-bold text-gray-900 truncate">
            {email.subject || '(No Subject)'}
          </span>
          <span className="text-gray-400 flex-shrink-0">-</span>
          <span className="text-gray-400 truncate">
            {bodySnippet || 'No content preview'}
          </span>
        </div>
      </div>

      {/* Row Right Actions */}
      <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
        {type === 'sent' && email.etherealPreviewUrl && (
          <a
            href={email.etherealPreviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 text-gray-400 hover:text-brand-green hover:bg-brand-softMint rounded-full transition-colors"
            title="Open Ethereal Preview"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        )}

        <button
          type="button"
          onClick={() => setStarred(!starred)}
          className={`p-1.5 rounded-full transition-colors ${
            starred
              ? 'text-yellow-400'
              : 'text-gray-300 hover:text-gray-500'
          }`}
          title="Star email"
        >
          <Star className={`w-4 h-4 ${starred ? 'fill-yellow-400' : ''}`} />
        </button>
      </div>
    </div>
  );
};
