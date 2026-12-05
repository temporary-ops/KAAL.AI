/**
 * AI settings: set up and switch KAAL's on-device model.
 */

import { useEffect } from 'react';
import { Brain, X } from 'lucide-react';
import { ModelSetupCard } from './ModelSetupCard';

interface AISettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AISettingsModal({ isOpen, onClose }: AISettingsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#F8F9FA] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 px-7 py-5 flex items-center justify-between bg-[#F8F9FA]/95 backdrop-blur border-b border-[#E5E7EB]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#111827] text-white flex items-center justify-center">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2 id="ai-settings-title" className="text-lg font-semibold text-[#111827]">
                Local AI
              </h2>
              <p className="text-sm text-[#6B7280]">Runs on this computer. Nothing leaves it.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full hover:bg-[#E5E7EB] flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5 text-[#374151]" />
          </button>
        </div>
        <div className="p-7">
          <ModelSetupCard />
        </div>
      </div>
    </div>
  );
}
