import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/dialog';
import { Button } from './ui/button';
import { AlertCircle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => void;
  confirmText?: string;
  variant?: 'default' | 'destructive';
  children?: React.ReactNode;
}

export function ConfirmDialog({ open, onOpenChange, title, description, onConfirm, confirmText = 'Confirm', variant = 'default', children }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px] rounded-[2rem] p-8 border-none shadow-2xl">
        <DialogHeader className="flex flex-col items-center text-center">
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${variant === 'destructive' ? 'bg-red-50 text-red-600' : 'bg-stone-100 text-stone-900'}`}>
            <AlertCircle className="w-8 h-8" />
          </div>
          <DialogTitle className="text-2xl font-black">{title}</DialogTitle>
          <DialogDescription className="text-stone-500 font-medium mt-2">
            {description}
          </DialogDescription>
        </DialogHeader>
        
        {children && (
          <div className="mt-6">
            {children}
          </div>
        )}

        <DialogFooter className="flex flex-col sm:flex-row gap-3 mt-6">
          <Button 
            variant="outline" 
            className="flex-1 h-14 rounded-xl font-bold border-stone-200"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button 
            className={`flex-1 h-14 rounded-xl font-black text-lg ${variant === 'destructive' ? 'bg-red-600 hover:bg-red-700' : 'bg-stone-900 hover:bg-stone-800'}`}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
