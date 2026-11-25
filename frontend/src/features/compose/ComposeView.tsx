import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Paperclip,
  Clock,
  Upload,
  ChevronDown,
  Plus,
  X,
  AlertCircle,
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  ListOrdered,
  Indent,
  Outdent,
  Quote,
  Link2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { parseEmailFile, parseEmailsFromText } from '../../lib/csvParser';
import { Sender } from '../../types';
import { SendLaterPopover } from './SendLaterPopover';

interface ComposeViewProps {
  onBack: () => void;
  onSuccess: () => void;
}

export const ComposeView: React.FC<ComposeViewProps> = ({ onBack, onSuccess }) => {
  const [senders, setSenders] = useState<Sender[]>([]);
  const [selectedSenderId, setSelectedSenderId] = useState<string>('');
  const [senderDropdownOpen, setSenderDropdownOpen] = useState(false);
  const [creatingSender, setCreatingSender] = useState(false);

  const [recipients, setRecipients] = useState<string[]>([]);
  const [recipientInput, setRecipientInput] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [delaySeconds, setDelaySeconds] = useState(2);
  const [hourlyLimit, setHourlyLimit] = useState(50);

  const [scheduledTime, setScheduledTime] = useState<string | null>(null);
  const [sendLaterOpen, setSendLaterOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [attachments, setAttachments] = useState<Array<{ name: string; size: number }>>([]);
  const [expandRecipients, setExpandRecipients] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const senderDropdownRef = useRef<HTMLDivElement>(null);
  const formContainerRef = useRef<HTMLDivElement>(null);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setErrorMessage(null);
  };

  // Attachment upload handler
  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newFiles = Array.from(files).map((f) => ({
      name: f.name,
      size: f.size,
    }));

    setAttachments((prev) => [...prev, ...newFiles]);
    if (attachmentInputRef.current) attachmentInputRef.current.value = '';
  };

  const removeAttachment = (indexToRemove: number) => {
    setAttachments((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Load available senders
  const loadSenders = async () => {
    try {
      const data = await apiFetch<{ senders: Sender[] }>('/api/senders');
      setSenders(data.senders);
      if (data.senders.length > 0 && !selectedSenderId) {
        setSelectedSenderId(data.senders[0].id);
      }
    } catch (err) {
      console.error('Failed to load senders', err);
    }
  };

  useEffect(() => {
    loadSenders();
  }, []);

  // Close sender dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        senderDropdownRef.current &&
        !senderDropdownRef.current.contains(e.target as Node)
      ) {
        setSenderDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Add a new Ethereal test account on the fly
  const handleAddEtherealSender = async () => {
    setCreatingSender(true);
    try {
      const data = await apiFetch<{ sender: Sender }>('/api/senders/ethereal', {
        method: 'POST',
        body: JSON.stringify({ hourlyLimit: 50 }),
      });
      setSenders((prev) => [data.sender, ...prev]);
      setSelectedSenderId(data.sender.id);
      setSenderDropdownOpen(false);
    } catch (err) {
      alert('Failed to generate Ethereal test account');
    } finally {
      setCreatingSender(false);
    }
  };

  // CSV/TXT File upload handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { emails } = await parseEmailFile(file);
      if (emails.length > 0) {
        setRecipients((prev) => Array.from(new Set([...prev, ...emails])));
      }
    } catch (err) {
      alert('Failed to parse email file');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Handle typing recipient emails manually
  const handleRecipientKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['Enter', ',', ';', ' '].includes(e.key)) {
      e.preventDefault();
      addTypedRecipient();
    }
  };

  const addTypedRecipient = () => {
    if (!recipientInput.trim()) return;
    const { emails } = parseEmailsFromText(recipientInput);
    if (emails.length > 0) {
      setRecipients((prev) => Array.from(new Set([...prev, ...emails])));
      setRecipientInput('');
    }
  };

  const removeRecipient = (emailToRemove: string) => {
    setRecipients((prev) => prev.filter((r) => r !== emailToRemove));
  };

  // Rich Text Editor formatting commands
  const executeFormat = (command: string, value: string | undefined = undefined) => {
    document.execCommand(command, false, value);
    if (editorRef.current) {
      setBodyHtml(editorRef.current.innerHTML);
    }
  };

  // Submit and schedule batch
  const handleSubmit = async () => {
    setErrorMessage(null);
    const errors: Record<string, string> = {};

    // 1. Validate From (Sender)
    if (!selectedSenderId) {
      errors.sender = 'Please select a sender email address (From)';
    }

    // 2. Validate To (Recipients)
    let currentRecipients = [...recipients];
    const pendingInput = recipientInput.trim();
    if (pendingInput) {
      if (pendingInput.includes('@') && pendingInput.includes('.')) {
        currentRecipients = Array.from(new Set([...currentRecipients, pendingInput]));
        setRecipients(currentRecipients);
        setRecipientInput('');
      } else {
        errors.recipients = `"${pendingInput}" is not a valid email address`;
      }
    }
    if (currentRecipients.length === 0 && !errors.recipients) {
      errors.recipients = 'Please enter at least one recipient email address (To)';
    }

    // 3. Validate Subject
    if (!subject.trim()) {
      errors.subject = 'Please enter an email Subject';
    }

    // 4. Validate Delay between emails
    if (
      delaySeconds === null ||
      delaySeconds === undefined ||
      isNaN(Number(delaySeconds)) ||
      String(delaySeconds).trim() === ''
    ) {
      errors.delay = 'Delay between emails cannot be empty';
    } else if (Number(delaySeconds) < 0) {
      errors.delay = 'Delay between emails must be 0 or more seconds';
    }

    // 5. Validate Hourly Limit
    if (
      hourlyLimit === null ||
      hourlyLimit === undefined ||
      isNaN(Number(hourlyLimit)) ||
      String(hourlyLimit).trim() === ''
    ) {
      errors.limit = 'Hourly limit cannot be empty';
    } else if (Number(hourlyLimit) < 1) {
      errors.limit = 'Hourly limit must be at least 1 email/hour';
    }

    // 6. Validate Body
    const activeEditorHtml = editorRef.current?.innerHTML || bodyHtml;
    const rawText = editorRef.current?.innerText?.replace(/\u200B/g, '').trim() || '';
    const strippedHtml = activeEditorHtml.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    if (!rawText && !strippedHtml) {
      errors.body = 'Email body message cannot be empty';
    }

    setFieldErrors(errors);

    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const firstMessage = errors[errorKeys[0]];
      setErrorMessage(firstMessage || 'Please fill in all required fields');
      formContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/emails/schedule', {
        method: 'POST',
        body: JSON.stringify({
          senderId: selectedSenderId,
          subject: subject.trim(),
          body: activeEditorHtml,
          recipients: currentRecipients,
          startTime: scheduledTime || undefined,
          delaySeconds: Number(delaySeconds) || 2,
          hourlyLimit: Number(hourlyLimit) || 50,
        }),
      });

      onSuccess();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to schedule emails');
      formContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedSender = senders.find((s) => s.id === selectedSenderId);

  return (
    <div className="flex flex-col h-full bg-white text-gray-900">
      {/* Top Header Bar */}
      <div className="h-16 border-b border-[#E5E7EB] px-8 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 -ml-2 text-gray-600 hover:text-gray-900 hover:bg-[#F5F6F8] rounded-full transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold text-gray-900">Compose New Email</h1>
        </div>

        <div className="flex items-center gap-3 relative">
          {/* Hidden File Attachment Input */}
          <input
            type="file"
            ref={attachmentInputRef}
            onChange={handleAttachmentUpload}
            multiple
            className="hidden"
          />

          {/* Attachment button matching Figma Frame 5/6 */}
          <button
            type="button"
            onClick={() => attachmentInputRef.current?.click()}
            className="p-2 text-gray-500 hover:text-gray-800 hover:bg-[#F5F6F8] rounded-full transition-colors relative flex items-center"
            title="Attach file"
          >
            <Paperclip className={`w-4 h-4 ${attachments.length > 0 ? 'text-brand-green' : 'text-gray-500'}`} />
            {attachments.length > 0 && (
              <span className="text-[10px] text-brand-green font-bold ml-0.5">
                {attachments.length}
              </span>
            )}
          </button>

          {/* Clock icon toggles Send Later */}
          <button
            type="button"
            onClick={() => setSendLaterOpen(!sendLaterOpen)}
            className={`p-2 rounded-full transition-colors ${
              scheduledTime
                ? 'text-brand-green bg-brand-softMint'
                : 'text-gray-500 hover:text-gray-800 hover:bg-[#F5F6F8]'
            }`}
            title="Send Later"
          >
            <Clock className="w-4 h-4" />
          </button>

          {/* Send / Send Later action button */}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="px-5 py-1.5 border border-brand-green text-brand-green hover:bg-brand-softMint font-medium text-xs rounded-full transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            {submitting ? 'Scheduling...' : scheduledTime ? 'Send Later' : 'Send'}
          </button>

          {/* Send Later Popover Anchor */}
          <SendLaterPopover
            isOpen={sendLaterOpen}
            onClose={() => setSendLaterOpen(false)}
            selectedTime={scheduledTime}
            onConfirm={(time) => setScheduledTime(time)}
          />
        </div>
      </div>

      {/* Main Compose Form */}
      <div ref={formContainerRef} className="flex-1 overflow-y-auto px-8 py-5 max-w-5xl w-full mx-auto space-y-4">
        {errorMessage && (
          <div className="flex items-center justify-between p-3.5 text-xs bg-red-50 border border-red-200 text-red-700 rounded-xl shadow-xs transition-all animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
              <span className="font-semibold">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="p-1 text-red-400 hover:text-red-700 hover:bg-red-100 rounded-md transition-colors"
              title="Dismiss error message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* FROM Row */}
        <div className="py-2 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-4">
            <span className="w-16 text-xs text-gray-400 font-medium">From</span>
            <div className="relative" ref={senderDropdownRef}>
              <button
                type="button"
                onClick={() => setSenderDropdownOpen(!senderDropdownOpen)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  fieldErrors.sender
                    ? 'bg-red-50 border border-red-300 text-red-700'
                    : 'bg-[#F5F6F8] hover:bg-gray-100 text-gray-800'
                }`}
              >
                <span>{selectedSender?.email || 'Select Sender'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
              </button>

              {senderDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-64 bg-white border border-[#E5E7EB] rounded-xl shadow-lg p-1.5 z-40 text-xs space-y-1">
                  {senders.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedSenderId(s.id);
                        setSenderDropdownOpen(false);
                        clearFieldError('sender');
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg transition-colors truncate ${
                        selectedSenderId === s.id
                          ? 'bg-brand-softMint text-brand-green font-semibold'
                          : 'hover:bg-[#F5F6F8] text-gray-800'
                      }`}
                    >
                      {s.email}
                    </button>
                  ))}

                  <div className="border-t border-gray-100 pt-1">
                    <button
                      type="button"
                      onClick={handleAddEtherealSender}
                      disabled={creatingSender}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-brand-green hover:bg-brand-softMint font-medium text-left"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{creatingSender ? 'Generating...' : '+ Add Ethereal Sender'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          {fieldErrors.sender && (
            <p className="text-[11px] text-red-500 font-medium mt-1 ml-20 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 flex-shrink-0" />
              <span>{fieldErrors.sender}</span>
            </p>
          )}
        </div>

        {/* TO Row */}
        <div className="py-2 border-b border-[#E5E7EB]">
          <div className="flex items-start gap-4">
            <span className="w-16 pt-2 text-xs text-gray-400 font-medium">To</span>
            <div className="flex-1 flex flex-wrap items-center gap-2">
              {(expandRecipients ? recipients : recipients.slice(0, 3)).map((email) => (
                <span
                  key={email}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8F5EE] text-brand-green text-xs font-medium"
                >
                  <span>{email}</span>
                  <button
                    type="button"
                    onClick={() => removeRecipient(email)}
                    className="hover:text-red-600 rounded-full"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}

              {!expandRecipients && recipients.length > 3 && (
                <button
                  type="button"
                  onClick={() => setExpandRecipients(true)}
                  className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#E8F5EE] hover:bg-[#d8eee1] text-brand-green text-xs font-bold transition-colors"
                  title="Click to view all recipients"
                >
                  +{recipients.length - 3}
                </button>
              )}

              {expandRecipients && recipients.length > 3 && (
                <button
                  type="button"
                  onClick={() => setExpandRecipients(false)}
                  className="text-[11px] text-gray-400 hover:text-gray-600 underline ml-1"
                >
                  Show less
                </button>
              )}

              <input
                type="text"
                value={recipientInput}
                onChange={(e) => {
                  setRecipientInput(e.target.value);
                  clearFieldError('recipients');
                }}
                onKeyDown={handleRecipientKeyDown}
                onBlur={addTypedRecipient}
                placeholder={recipients.length === 0 ? 'recipient@example.com' : 'Add more...'}
                className={`text-xs text-gray-800 focus:outline-none min-w-[200px] flex-1 py-1 rounded px-2 transition-colors ${
                  fieldErrors.recipients ? 'bg-red-50 border border-red-300' : ''
                }`}
              />
            </div>

            {/* Upload List Button */}
            <div className="flex items-center gap-2">
              {recipients.length > 0 && (
                <span className="text-[11px] text-gray-400">
                  {recipients.length} email addresses detected
                </span>
              )}
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => {
                  handleFileUpload(e);
                  clearFieldError('recipients');
                }}
                accept=".csv,.txt"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 text-xs font-semibold text-brand-green hover:text-brand-greenHover transition-colors px-2 py-1"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload List</span>
              </button>
            </div>
          </div>
          {fieldErrors.recipients && (
            <p className="text-[11px] text-red-500 font-medium mt-1 ml-20 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 flex-shrink-0" />
              <span>{fieldErrors.recipients}</span>
            </p>
          )}
        </div>

        {/* SUBJECT Row */}
        <div className="py-2 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-4">
            <span className="w-16 text-xs text-gray-400 font-medium">Subject</span>
            <input
              type="text"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                clearFieldError('subject');
              }}
              placeholder="Subject"
              className={`flex-1 text-xs text-gray-800 placeholder-gray-300 focus:outline-none py-1 px-2 rounded transition-colors ${
                fieldErrors.subject ? 'bg-red-50 border border-red-300' : ''
              }`}
            />
          </div>
          {fieldErrors.subject && (
            <p className="text-[11px] text-red-500 font-medium mt-1 ml-20 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 flex-shrink-0" />
              <span>{fieldErrors.subject}</span>
            </p>
          )}
        </div>

        {/* RATE CONTROLS Row */}
        <div className="py-2">
          <div className="flex items-center gap-6 flex-wrap">
            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-800 font-medium">
                Delay between 2 emails
              </span>
              <input
                type="number"
                min="0"
                max="3600"
                value={delaySeconds}
                onChange={(e) => {
                  setDelaySeconds(Number(e.target.value));
                  clearFieldError('delay');
                }}
                placeholder="00"
                className={`w-16 h-8 text-center text-xs rounded-lg border focus:outline-none transition-colors ${
                  fieldErrors.delay
                    ? 'bg-red-50 border-red-300'
                    : 'bg-[#F5F6F8] border-transparent focus:border-brand-green'
                }`}
              />
              <span className="text-xs text-gray-400">sec</span>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-800 font-medium">Hourly Limit</span>
              <input
                type="number"
                min="1"
                max="5000"
                value={hourlyLimit}
                onChange={(e) => {
                  setHourlyLimit(Number(e.target.value));
                  clearFieldError('limit');
                }}
                placeholder="00"
                className={`w-16 h-8 text-center text-xs rounded-lg border focus:outline-none transition-colors ${
                  fieldErrors.limit
                    ? 'bg-red-50 border-red-300'
                    : 'bg-[#F5F6F8] border-transparent focus:border-brand-green'
                }`}
              />
            </div>
          </div>
          {(fieldErrors.delay || fieldErrors.limit) && (
            <p className="text-[11px] text-red-500 font-medium mt-1.5 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 flex-shrink-0" />
              <span>{fieldErrors.delay || fieldErrors.limit}</span>
            </p>
          )}
        </div>

        {/* ATTACHMENTS LIST */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 py-1.5 px-3 bg-[#F5F6F8] rounded-xl border border-gray-200">
            <span className="text-xs text-gray-400 font-medium">Attached ({attachments.length}):</span>
            {attachments.map((file, idx) => (
              <span
                key={`${file.name}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-gray-200 text-xs text-gray-700 shadow-2xs"
              >
                <Paperclip className="w-3 h-3 text-brand-green" />
                <span className="font-medium truncate max-w-[180px]">{file.name}</span>
                <span className="text-[10px] text-gray-400">({formatFileSize(file.size)})</span>
                <button
                  type="button"
                  onClick={() => removeAttachment(idx)}
                  className="hover:text-red-500 rounded-full ml-0.5"
                  title="Remove attachment"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* RICH TEXT EDITOR matching Figma Frame 4/5/6 */}
        <div>
          <div
            className={`rounded-2xl p-5 min-h-[380px] flex flex-col justify-between transition-all ${
              fieldErrors.body
                ? 'bg-red-50/20 border-2 border-red-300 ring-2 ring-red-100'
                : 'bg-[#F5F6F8] border border-transparent focus-within:ring-1 focus-within:ring-brand-green/30'
            }`}
          >
            {/* Editable Canvas */}
            <div
              ref={editorRef}
              contentEditable
              onInput={() => {
                if (editorRef.current) setBodyHtml(editorRef.current.innerHTML);
                clearFieldError('body');
              }}
              data-placeholder="Type Your Reply..."
              className="flex-1 text-sm text-gray-800 focus:outline-none min-h-[260px] empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400 empty:before:pointer-events-none leading-relaxed"
            />

            {/* Floating Pill Toolbar at bottom matching Figma Frame 4 */}
            <div className="mt-4 bg-white rounded-xl border border-gray-200/80 shadow-2xs px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto text-gray-600 w-fit select-none">
            <button
              type="button"
              onClick={() => executeFormat('undo')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('redo')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <div className="h-3.5 w-px bg-gray-200 mx-1"></div>

            {/* Typography / Heading */}
            <button
              type="button"
              onClick={() => executeFormat('formatBlock', '<h3>')}
              className="px-1.5 py-1 text-xs font-semibold hover:text-gray-900 hover:bg-gray-100 rounded transition-colors flex items-center gap-0.5"
              title="Font Style"
            >
              <span>Tt</span>
              <span className="text-[9px] text-gray-400">↕</span>
            </button>
            <div className="h-3.5 w-px bg-gray-200 mx-1"></div>

            <button
              type="button"
              onClick={() => executeFormat('bold')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors font-bold"
              title="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('italic')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors italic"
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('underline')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors underline"
              title="Underline"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <div className="h-3.5 w-px bg-gray-200 mx-1"></div>

            <button
              type="button"
              onClick={() => executeFormat('justifyLeft')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Align Left"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('justifyCenter')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Align Center"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('justifyRight')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Align Right"
            >
              <AlignRight className="w-3.5 h-3.5" />
            </button>
            <div className="h-3.5 w-px bg-gray-200 mx-1"></div>

            <button
              type="button"
              onClick={() => executeFormat('insertOrderedList')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Numbered List"
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('insertUnorderedList')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Bullet List"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('outdent')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Outdent"
            >
              <Outdent className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('indent')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Indent"
            >
              <Indent className="w-3.5 h-3.5" />
            </button>
            <div className="h-3.5 w-px bg-gray-200 mx-1"></div>

            <button
              type="button"
              onClick={() => executeFormat('formatBlock', 'blockquote')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Quote"
            >
              <Quote className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const url = prompt('Enter URL:');
                if (url) executeFormat('createLink', url);
              }}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
              title="Insert Link"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeFormat('strikeThrough')}
              className="p-1.5 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors line-through"
              title="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {fieldErrors.body && (
          <p className="text-[11px] text-red-500 font-medium mt-1.5 flex items-center gap-1">
            <AlertCircle className="w-3 h-3 flex-shrink-0" />
            <span>{fieldErrors.body}</span>
          </p>
        )}
      </div>
      </div>
    </div>
  );
};
