import React, { useState } from 'react';
import { Calendar } from 'lucide-react';

interface SendLaterPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  selectedTime: string | null;
  onConfirm: (isoString: string) => void;
}

export const SendLaterPopover: React.FC<SendLaterPopoverProps> = ({
  isOpen,
  onClose,
  selectedTime,
  onConfirm,
}) => {
  const [customDateTime, setCustomDateTime] = useState(
    selectedTime
      ? new Date(selectedTime).toISOString().slice(0, 16)
      : ''
  );
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  // Preset calculation helpers
  const getTomorrowPreset = (hours: number, minutes = 0): string => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(hours, minutes, 0, 0);
    return d.toISOString();
  };

  const presets = [
    { label: 'Tomorrow (8:00 AM)', time: getTomorrowPreset(8) },
    { label: 'Tomorrow, 10:00 AM', time: getTomorrowPreset(10) },
    { label: 'Tomorrow, 11:00 AM', time: getTomorrowPreset(11) },
    { label: 'Tomorrow, 3:00 PM', time: getTomorrowPreset(15) },
  ];

  const handleDone = () => {
    setError(null);
    if (customDateTime) {
      const selected = new Date(customDateTime).getTime();
      if (isNaN(selected)) {
        setError('Please select a valid date and time');
        return;
      }
      if (selected <= Date.now()) {
        setError('Scheduled time must be in the future');
        return;
      }
      onConfirm(new Date(customDateTime).toISOString());
    } else {
      // Default to tomorrow 10:00 AM if no time picked
      onConfirm(getTomorrowPreset(10));
    }
    onClose();
  };

  return (
    <div className="absolute right-0 top-12 w-80 bg-white border border-[#E5E7EB] rounded-2xl shadow-xl p-5 z-50 text-gray-900">
      <h3 className="font-bold text-sm text-gray-900 mb-3">Send Later</h3>

      {error && (
        <div className="mb-3 p-2.5 text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg">
          {error}
        </div>
      )}

      {/* Datetime picker */}
      <div className="relative mb-4">
        <input
          type="datetime-local"
          value={customDateTime}
          onChange={(e) => {
            setCustomDateTime(e.target.value);
            if (error) setError(null);
          }}
          className={`w-full text-xs rounded-lg px-3 py-2.5 text-gray-800 focus:outline-none ${
            error ? 'bg-red-50 border border-red-300' : 'bg-[#F5F6F8] border border-transparent focus:border-brand-green'
          }`}
        />
        <Calendar className="w-4 h-4 text-gray-400 absolute right-3 top-3 pointer-events-none" />
      </div>

      {/* Preset List */}
      <div className="space-y-1 mb-5">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              onConfirm(preset.time);
              onClose();
            }}
            className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-[#F5F6F8] rounded-lg transition-colors font-medium flex items-center justify-between"
          >
            <span>{preset.label}</span>
          </button>
        ))}
      </div>

      {/* Action Footer */}
      <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-medium text-gray-600 hover:text-gray-900 px-3 py-1.5 rounded-lg transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleDone}
          className="text-xs font-semibold text-brand-green border border-brand-green hover:bg-brand-softMint px-4 py-1.5 rounded-full transition-colors"
        >
          Done
        </button>
      </div>
    </div>
  );
};
