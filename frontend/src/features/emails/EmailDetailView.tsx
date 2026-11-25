import React, { useState } from 'react';
import {
  ArrowLeft,
  Star,
  Trash2,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import { EmailJob, User } from '../../types';

interface EmailDetailViewProps {
  email: EmailJob;
  user: User;
  onBack: () => void;
}

export const EmailDetailView: React.FC<EmailDetailViewProps> = ({
  email,
  user,
  onBack,
}) => {
  const [starred, setStarred] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  const senderEmail = email.sender?.email || 'sender@reachinbox.ai';
  const initialLetter = (senderEmail.charAt(0) || 'S').toUpperCase();

  return (
    <div className="flex flex-col h-full bg-white text-gray-900">
      {/* Top Header Bar matching Figma Frame 4 */}
      <div className="h-16 border-b border-[#E5E7EB] px-8 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4 flex-1 min-w-0 pr-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            title="Back"
            className="p-1.5 -ml-2 text-gray-600 hover:text-gray-900 hover:bg-[#F5F6F8] rounded-full transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold text-gray-900 truncate">
            {email.subject}
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          <button
            type="button"
            onClick={() => setStarred(!starred)}
            className={`p-1.5 rounded-full transition-colors ${
              starred ? 'text-yellow-400' : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            <Star className={`w-4 h-4 ${starred ? 'fill-yellow-400' : ''}`} />
          </button>

          <button
            type="button"
            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
            title="Delete"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <div className="w-7 h-7 rounded-full bg-brand-green/20 overflow-hidden ml-1 flex-shrink-0 flex items-center justify-center">
            {user.avatarUrl && !avatarError ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-brand-green">
                {user.name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Email Content Pane */}
      <div className="flex-1 overflow-y-auto px-10 py-8 max-w-4xl w-full mx-auto space-y-6">
        {/* Sender & Recipient Monogram Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            {/* Green Monogram Avatar matching Figma */}
            <div className="w-10 h-10 rounded-full bg-brand-green text-white font-bold text-sm flex items-center justify-center flex-shrink-0">
              {initialLetter}
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-gray-900">
                  {senderEmail.split('@')[0]}
                </span>
                <span className="text-xs text-gray-400 font-normal">
                  &lt;{senderEmail}&gt;
                </span>
              </div>
              <div className="flex items-center gap-1 text-xs text-gray-400 mt-0.5">
                <span>to me ({email.recipientEmail})</span>
                <ChevronDown className="w-3 h-3" />
              </div>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs text-gray-400 font-medium">
              {formatDate(email.sentAt || email.scheduledAt)}
            </span>
          </div>
        </div>

        {/* Ethereal Inbox Link Banner */}
        {email.etherealPreviewUrl && (
          <div className="p-4 rounded-xl bg-brand-softMint/70 border border-brand-green/20 flex items-center justify-between">
            <div className="text-xs text-brand-green font-medium">
              Email sent via real Ethereal SMTP test account.
            </div>
            <a
              href={email.etherealPreviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-brand-green text-white text-xs font-medium rounded-full hover:bg-brand-greenHover transition-colors shadow-sm"
            >
              <span>Open in Ethereal Inbox</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Full Email Body */}
        <div
          className="prose prose-sm max-w-none text-gray-800 leading-relaxed pt-2 border-t border-gray-100"
          dangerouslySetInnerHTML={{ __html: email.body }}
        />
      </div>
    </div>
  );
};
