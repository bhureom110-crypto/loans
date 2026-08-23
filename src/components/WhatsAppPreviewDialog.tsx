import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { MessageCircle, CheckCircle2, Copy, Check, ArrowRight, ShieldCheck, X } from 'lucide-react';

interface WhatsAppPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerName: string;
  customerPhone: string;
  title?: string;
  templateType: 'interest_reminder' | 'final_settlement';
  messageText: string;
  onConfirmSend?: () => void;
}

export function WhatsAppPreviewDialog({
  open,
  onOpenChange,
  customerName,
  customerPhone,
  title = 'Verify Message Before Sending',
  templateType,
  messageText,
  onConfirmSend,
}: WhatsAppPreviewDialogProps) {
  const [copied, setCopied] = useState(false);

  const cleanedPhone = customerPhone.replace(/[^0-9]/g, '');
  const finalPhone = cleanedPhone.length === 10 ? `91${cleanedPhone}` : cleanedPhone;
  const whatsappUrl = `https://wa.me/${finalPhone}?text=${encodeURIComponent(messageText)}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleConfirmAndSend = () => {
    if (onConfirmSend) {
      onConfirmSend();
    }
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full sm:w-[95vw] sm:max-w-[620px] max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-3xl border-4 border-black shadow-2xl z-[99999] bg-white text-black">
        {/* Header */}
        <div className="bg-black p-5 sm:p-6 text-white shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center font-black shrink-0 shadow-md">
              <MessageCircle className="w-7 h-7" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest text-emerald-400 block">
                Verification Preview (Step 1 of 2)
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-white whitespace-normal break-words leading-tight">
                {title}
              </h3>
            </div>
          </div>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="text-white hover:text-white p-0 h-10 w-10 rounded-2xl hover:bg-stone-800 shrink-0"
          >
            <X className="w-6 h-6" />
          </Button>
        </div>

        {/* Verification Advisory Banner */}
        <div className="bg-emerald-50 border-b-2 border-emerald-300 p-4 shrink-0 flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-emerald-800 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm font-bold text-emerald-950">
            <span className="block font-black text-black uppercase tracking-wide text-[11px]">
              Recipient: {customerName} ({customerPhone || 'No Phone'})
            </span>
            Please verify all dates, years, and calculated amounts below before sending to avoid any mistakes.
          </div>
        </div>

        {/* Message Content Preview Screen */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 bg-stone-50 space-y-4">
          <div className="bg-white p-5 rounded-2xl border-2 border-black shadow-sm font-sans text-sm sm:text-base text-black whitespace-pre-wrap leading-relaxed select-text">
            {messageText}
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleCopy}
              className="border-2 border-black bg-white hover:bg-stone-100 text-black font-black text-xs sm:text-sm py-2 px-4 rounded-xl flex items-center gap-2 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied to Clipboard!' : 'Copy Text'}</span>
            </Button>
          </div>
        </div>

        {/* Action Buttons Footer */}
        <div className="p-4 sm:p-6 bg-white border-t-2 border-black space-y-2 shrink-0">
          <Button
            onClick={handleConfirmAndSend}
            className="w-full min-h-16 py-4 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black text-lg sm:text-xl shadow-lg transition-all active:scale-[0.99] flex items-center justify-center gap-3 cursor-pointer"
          >
            <CheckCircle2 className="w-6 h-6 shrink-0" />
            <span>Confirm & Open WhatsApp</span>
            <ArrowRight className="w-5 h-5 shrink-0" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="w-full py-2.5 text-stone-700 hover:text-black font-bold text-sm cursor-pointer"
          >
            Cancel & Go Back
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
