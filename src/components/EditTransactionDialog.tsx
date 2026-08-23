import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Badge } from './ui/badge';
import { Transaction, Loan, CustomerWithLoans } from '../types';
import { db } from '../lib/firebase';
import { doc, updateDoc, increment, Timestamp } from 'firebase/firestore';
import { formatCurrency, formatDate } from '../lib/loanUtils';
import { 
  Edit, 
  Calendar as CalendarIcon, 
  AlertCircle, 
  CheckCircle2, 
  TrendingUp, 
  IndianRupee, 
  ArrowRight, 
  ArrowLeft,
  X 
} from 'lucide-react';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { format, subDays, startOfDay } from 'date-fns';
import { CalculatorInput } from './CalculatorInput';

interface EditTransactionDialogProps {
  transaction: Transaction | null;
  customer?: CustomerWithLoans | null;
  loan?: Loan | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function EditTransactionDialog({
  transaction,
  customer,
  loan,
  open,
  onOpenChange,
  onSuccess,
}: EditTransactionDialogProps) {
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [amount, setAmount] = useState('');
  const [receivedDate, setReceivedDate] = useState<Date>(new Date());
  const [periodStart, setPeriodStart] = useState<Date>(new Date());
  const [periodEnd, setPeriodEnd] = useState<Date>(new Date());
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [validationWarning, setValidationWarning] = useState<string | null>(null);

  useEffect(() => {
    if (open && transaction) {
      setStep('form');
      setAmount(transaction.amount.toString());
      
      const rec = transaction.date ? transaction.date.toDate() : (transaction.receivedDate ? transaction.receivedDate.toDate() : new Date());
      setReceivedDate(rec);

      if (transaction.interestPeriodStart) {
        setPeriodStart(transaction.interestPeriodStart.toDate());
      } else if (loan?.startDate) {
        setPeriodStart(loan.startDate.toDate());
      } else {
        setPeriodStart(rec);
      }

      if (transaction.interestPeriodEnd) {
        setPeriodEnd(transaction.interestPeriodEnd.toDate());
      } else {
        setPeriodEnd(rec);
      }

      setNotes(transaction.notes || '');
      setValidationWarning(null);
    }
  }, [open, transaction, loan]);

  if (!transaction) return null;

  const isInterest = transaction.type === 'interest';
  const isPrincipal = transaction.type === 'principal';
  const isFinal = transaction.type === 'final';

  const handleProceedToConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      alert('Please enter a valid payment amount.');
      return;
    }

    // Check for unusual date combinations and set warning
    if (isInterest) {
      if (startOfDay(periodStart) >= startOfDay(periodEnd)) {
        alert('Interest period start date must be before the end date.');
        return;
      }

      if (startOfDay(receivedDate) < subDays(startOfDay(periodStart), 30)) {
        setValidationWarning('Note: Payment received date is earlier than the interest period start.');
      } else {
        setValidationWarning(null);
      }
    }

    setStep('confirm');
  };

  const handleSaveChanges = async () => {
    if (!transaction) return;
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) return;

    setLoading(true);
    try {
      const txRef = doc(db, 'transactions', transaction.id);
      const updateData: any = {
        amount: numAmount,
        date: Timestamp.fromDate(receivedDate),
        receivedDate: Timestamp.fromDate(receivedDate),
        notes: notes.trim(),
      };

      if (isInterest) {
        updateData.interestPeriodStart = Timestamp.fromDate(periodStart);
        updateData.interestPeriodEnd = Timestamp.fromDate(periodEnd);
      }

      await updateDoc(txRef, updateData);

      // If amount changed, update corresponding loan balance
      const amountDiff = numAmount - transaction.amount;
      if (amountDiff !== 0 && transaction.loanId) {
        const loanRef = doc(db, 'loans', transaction.loanId);
        if (isInterest) {
          await updateDoc(loanRef, {
            accruedInterest: increment(-amountDiff),
          });
        } else if (isPrincipal) {
          await updateDoc(loanRef, {
            currentPrincipal: increment(-amountDiff),
          });
        }
      }

      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error('Error updating transaction:', error);
      alert('Failed to save changes. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-1rem)] sm:w-full max-w-full sm:max-w-[540px] max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-[2rem] sm:rounded-[2.5rem] border-none shadow-2xl z-60 bg-white ring-0">
        
        {/* Header */}
        <div className="p-5 sm:p-7 bg-stone-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-white">
              <Edit className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-black uppercase tracking-widest text-stone-400">
                Edit Payment Record
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-white">
                {isInterest ? 'Interest Payment' : isPrincipal ? 'Principal Repayment' : 'Final Settlement'}
              </h3>
            </div>
          </div>

          <button 
            onClick={() => onOpenChange(false)}
            className="w-10 h-10 rounded-full bg-stone-800 hover:bg-stone-700 flex items-center justify-center text-stone-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 bg-stone-50 space-y-4">
          
          {customer && (
            <div className="p-3.5 bg-white rounded-2xl border-2 border-stone-200 flex items-center justify-between text-sm">
              <span className="text-stone-500 font-bold">Borrower:</span>
              <span className="font-black text-stone-900 text-base">{customer.name}</span>
            </div>
          )}

          {step === 'form' && (
            <form onSubmit={handleProceedToConfirm} className="space-y-4">
              
              {/* Payment Amount */}
              <div className="bg-white p-4 rounded-2xl border-2 border-stone-200 space-y-2">
                <Label htmlFor="edit-amount" className="text-stone-800 font-black text-sm">
                  Payment Amount (₹)
                </Label>
                <CalculatorInput
                  id="edit-amount"
                  label=""
                  placeholder="Enter amount"
                  value={amount}
                  onChange={setAmount}
                  className="h-14 text-2xl font-black rounded-xl border-2 border-stone-300"
                />
              </div>

              {/* Payment Received Date */}
              <div className="bg-white p-4 rounded-2xl border-2 border-stone-200 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-stone-800 font-black text-xs sm:text-sm">
                    Payment Received Date
                  </Label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setReceivedDate(new Date())}
                      className="px-2.5 py-1 text-[11px] font-black rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceivedDate(subDays(new Date(), 1))}
                      className="px-2.5 py-1 text-[11px] font-black rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700"
                    >
                      Yesterday
                    </button>
                  </div>
                </div>

                <Popover>
                  <PopoverTrigger render={
                    <Button
                      variant="outline"
                      type="button"
                      className="w-full h-12 rounded-xl border-stone-300 justify-start text-left font-bold text-sm sm:text-base"
                    >
                      <CalendarIcon className="mr-2 h-5 w-5 text-stone-500" />
                      {format(receivedDate, "dd MMMM yyyy (dd-MM-yyyy)")}
                    </Button>
                  } />
                  <PopoverContent className="w-auto p-0 z-70" align="start">
                    <Calendar
                      mode="single"
                      selected={receivedDate}
                      onSelect={(d) => d && setReceivedDate(d)}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                <p className="text-xs text-stone-400 font-semibold">
                  The actual date the borrower handed over the money.
                </p>
              </div>

              {/* If Interest: Period Start & End Dates */}
              {isInterest && (
                <div className="bg-white p-4 rounded-2xl border-2 border-stone-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-stone-800 font-black text-xs sm:text-sm">
                      Interest Period Covered
                    </Label>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                      Interest Cycle
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Period Start */}
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-stone-500">Period From (Start):</span>
                      <Popover>
                        <PopoverTrigger render={
                          <Button
                            variant="outline"
                            type="button"
                            className="w-full h-11 rounded-xl border-stone-300 justify-start text-left font-bold text-xs sm:text-sm"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4 text-stone-500" />
                            {format(periodStart, "dd-MM-yyyy")}
                          </Button>
                        } />
                        <PopoverContent className="w-auto p-0 z-70" align="start">
                          <Calendar
                            mode="single"
                            selected={periodStart}
                            onSelect={(d) => d && setPeriodStart(d)}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>

                    {/* Period End */}
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-stone-500">Period To (Paid Till):</span>
                      <Popover>
                        <PopoverTrigger render={
                          <Button
                            variant="outline"
                            type="button"
                            className="w-full h-11 rounded-xl border-stone-300 justify-start text-left font-bold text-xs sm:text-sm"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4 text-stone-500" />
                            {format(periodEnd, "dd-MM-yyyy")}
                          </Button>
                        } />
                        <PopoverContent className="w-auto p-0 z-70" align="start">
                          <Calendar
                            mode="single"
                            selected={periodEnd}
                            onSelect={(d) => d && setPeriodEnd(d)}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-bold text-stone-600">
                    🗓️ Cycle: <span className="font-black text-stone-900">{format(periodStart, "dd MMM yyyy")}</span> → <span className="font-black text-stone-900">{format(periodEnd, "dd MMM yyyy")}</span>
                  </div>
                </div>
              )}

              {/* Notes */}
              <div className="bg-white p-4 rounded-2xl border-2 border-stone-200 space-y-1.5">
                <Label htmlFor="edit-notes" className="text-stone-800 font-bold text-xs">
                  Notes / Mode
                </Label>
                <Input
                  id="edit-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Cash, GPay, Bank transfer"
                  className="h-11 rounded-xl border-stone-300 text-sm font-medium"
                />
              </div>

              {/* Actions */}
              <div className="pt-2 flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="h-14 px-5 rounded-2xl border-2 border-stone-300 font-bold"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  className="flex-1 h-14 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-black text-base shadow-lg"
                >
                  Review Changes
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </div>
            </form>
          )}

          {/* STEP 2: SAFE CONFIRMATION SCREEN */}
          {step === 'confirm' && (
            <div className="space-y-4">
              <div className="p-6 rounded-3xl bg-white border-2 border-stone-300 shadow-md space-y-4">
                <div className="text-center pb-3 border-b border-stone-200">
                  <span className="text-xs font-black uppercase tracking-widest text-stone-400">
                    Safe Confirmation
                  </span>
                  <h4 className="text-2xl font-black text-stone-900 mt-0.5">
                    Update Payment Record?
                  </h4>
                  <div className="text-3xl font-black text-stone-900 mt-2">
                    {formatCurrency(Number(amount))}
                  </div>
                </div>

                <div className="space-y-2 text-sm">
                  {customer && (
                    <div className="flex justify-between py-1.5 border-b border-stone-100">
                      <span className="text-stone-500 font-bold">Borrower:</span>
                      <span className="font-black text-stone-900">{customer.name}</span>
                    </div>
                  )}

                  <div className="flex justify-between py-1.5 border-b border-stone-100">
                    <span className="text-stone-500 font-bold">Payment Received Date:</span>
                    <span className="font-black text-stone-900">{format(receivedDate, "dd-MM-yyyy")}</span>
                  </div>

                  {isInterest && (
                    <div className="flex justify-between py-1.5 border-b border-stone-100">
                      <span className="text-stone-500 font-bold">Interest Period Covered:</span>
                      <span className="font-black text-emerald-800">
                        {format(periodStart, "dd-MM-yyyy")} → {format(periodEnd, "dd-MM-yyyy")}
                      </span>
                    </div>
                  )}

                  {notes && (
                    <div className="flex justify-between py-1.5 border-b border-stone-100">
                      <span className="text-stone-500 font-bold">Notes:</span>
                      <span className="font-medium text-stone-800">{notes}</span>
                    </div>
                  )}
                </div>

                {validationWarning && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{validationWarning}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2">
                <Button
                  onClick={handleSaveChanges}
                  disabled={loading}
                  className="w-full h-16 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-black text-lg shadow-xl"
                >
                  {loading ? 'Updating Database...' : '✓ CONFIRM & SAVE CHANGES'}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep('form')}
                  disabled={loading}
                  className="w-full h-12 rounded-2xl border-2 border-stone-300 font-bold text-stone-600"
                >
                  ← Go Back / Make Changes
                </Button>
              </div>
            </div>
          )}

        </div>
      </DialogContent>
    </Dialog>
  );
}
