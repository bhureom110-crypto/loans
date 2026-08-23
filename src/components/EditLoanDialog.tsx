import React, { useState, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { db } from '../lib/firebase';
import { doc, updateDoc, Timestamp } from 'firebase/firestore';
import { Edit, Calendar as CalendarIcon, Calculator, TrendingUp, Lock, CheckCircle2, AlertCircle, IndianRupee, Percent } from 'lucide-react';
import { Loan } from '../types';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { format } from 'date-fns';
import { recalculateTotalInterestFromDate, formatCurrency } from '../lib/loanUtils';
import { Badge } from './ui/badge';

interface EditLoanDialogProps {
  loan: Loan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditLoanDialog({ loan, open, onOpenChange }: EditLoanDialogProps) {
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState(loan.principalAmount.toString());
  const [currentPrincipal, setCurrentPrincipal] = useState(loan.currentPrincipal.toString());
  const [rate, setRate] = useState(loan.interestRate.toString());
  const [startDate, setStartDate] = useState<Date>(loan.startDate.toDate());
  const [error, setError] = useState<string | null>(null);

  // Live Auto-Calculated Interest values (READ-ONLY)
  const numCurrentPrincipal = Number(currentPrincipal) || 0;
  const numRate = Number(rate) || 0;
  const monthlyCalculatedInterest = (numCurrentPrincipal * numRate) / 100;
  
  const liveRecalculatedTotalInterest = recalculateTotalInterestFromDate(
    startDate,
    numCurrentPrincipal,
    numRate
  );

  const totalCalculatedDue = numCurrentPrincipal + liveRecalculatedTotalInterest;

  // Validation
  const isValid = useMemo(() => {
    const numOrig = Number(amount);
    const numCurr = Number(currentPrincipal);
    const numR = Number(rate);

    if (isNaN(numOrig) || numOrig <= 0) return false;
    if (isNaN(numCurr) || numCurr <= 0) return false;
    if (isNaN(numR) || numR <= 0) return false;
    return true;
  }, [amount, currentPrincipal, rate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numOrig = Number(amount);
    const numCurr = Number(currentPrincipal);
    const numR = Number(rate);

    if (isNaN(numCurr) || numCurr <= 0) {
      setError('Principal Amount must be a valid positive amount.');
      return;
    }
    if (isNaN(numOrig) || numOrig <= 0) {
      setError('Original Principal must be a valid positive amount.');
      return;
    }
    if (isNaN(numR) || numR <= 0) {
      setError('Rate of Interest must be a valid positive percentage (e.g., 3 or 2.5).');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const loanRef = doc(db, 'loans', loan.id);
      
      await updateDoc(loanRef, {
        principalAmount: numOrig,
        currentPrincipal: numCurr,
        interestRate: numR,
        startDate: Timestamp.fromDate(startDate),
      });
      onOpenChange(false);
    } catch (err) {
      console.error('Error updating loan:', err);
      setError('Failed to update loan master data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full sm:w-[95vw] sm:max-w-[500px] max-h-[92vh] flex flex-col p-0 overflow-y-auto overscroll-contain rounded-3xl border-4 border-black shadow-2xl z-50 bg-white text-black">
        {/* Header Banner */}
        <div className="bg-black p-6 text-white shrink-0">
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest text-amber-400">
                Borrower Master Data
              </span>
            </div>
            <DialogTitle className="text-2xl sm:text-3xl font-black text-white flex items-center gap-2.5">
              <Edit className="w-6 h-6 text-amber-400" />
              Edit Loan Details
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-stone-300 font-bold mt-1.5 leading-relaxed">
            Modify the <strong>Principal Amount</strong> and <strong>Rate of Interest</strong>. The calculated interest updates automatically.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-6 bg-white">
          {error && (
            <div className="p-3.5 bg-red-50 border-2 border-red-300 rounded-2xl flex items-center gap-2 text-red-800 text-xs font-black">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SECTION 1: EDITABLE LOAN FIELD 1 - PRINCIPAL AMOUNT */}
          {/* ========================================================================= */}
          <div className="p-4 sm:p-5 rounded-2xl border-2 border-blue-300 bg-blue-50/40 space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="edit-current-principal" className="text-xs sm:text-sm font-black text-blue-950 uppercase tracking-wider flex items-center gap-1.5">
                <IndianRupee className="w-4 h-4 text-blue-700" />
                Principal Amount
              </Label>
              <Badge className="bg-blue-600 text-white font-black text-[10px] uppercase px-2.5 py-0.5 border-none shadow-xs">
                Editable
              </Badge>
            </div>

            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-black text-blue-900">
                ₹
              </span>
              <Input
                id="edit-current-principal"
                type="number"
                inputMode="numeric"
                min="1"
                step="any"
                value={currentPrincipal}
                onChange={(e) => {
                  setCurrentPrincipal(e.target.value);
                  // Keep original principal synced if it matched
                  if (amount === currentPrincipal) {
                    setAmount(e.target.value);
                  }
                }}
                className="pl-10 pr-4 h-14 rounded-xl border-2 border-blue-300 bg-white text-xl sm:text-2xl font-black text-black shadow-xs focus-visible:ring-2 focus-visible:ring-blue-600"
                placeholder="e.g. 150000"
                required
              />
            </div>
            <div className="flex items-center justify-between text-xs text-blue-900 font-bold px-1">
              <span>Active Balance: <strong>{formatCurrency(numCurrentPrincipal)}</strong></span>
              <span className="text-[11px] text-stone-500">Loan principal lent</span>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* SECTION 2: EDITABLE LOAN FIELD 2 - RATE OF INTEREST */}
          {/* ========================================================================= */}
          <div className="p-4 sm:p-5 rounded-2xl border-2 border-amber-300 bg-amber-50/40 space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="edit-interest-rate" className="text-xs sm:text-sm font-black text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                <Percent className="w-4 h-4 text-amber-700" />
                Rate of Interest
              </Label>
              <Badge className="bg-amber-600 text-white font-black text-[10px] uppercase px-2.5 py-0.5 border-none shadow-xs">
                Editable
              </Badge>
            </div>

            <div className="relative">
              <Input
                id="edit-interest-rate"
                type="number"
                inputMode="decimal"
                min="0.1"
                step="0.01"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="pr-32 pl-4 h-14 rounded-xl border-2 border-amber-300 bg-white text-xl sm:text-2xl font-black text-black shadow-xs focus-visible:ring-2 focus-visible:ring-amber-600"
                placeholder="e.g. 3"
                required
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-black text-amber-900 bg-amber-100 px-2.5 py-1 rounded-lg pointer-events-none whitespace-nowrap">
                % per month
              </span>
            </div>
            
            <div className="flex items-center justify-between text-xs text-amber-900 font-bold px-1">
              <span>Effective Rate: <strong>{numRate}% per month</strong></span>
              <span className="text-[11px] text-stone-500">Monthly rate</span>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* SECTION 3: AUTOMATIC & READ-ONLY CALCULATED INTEREST */}
          {/* ========================================================================= */}
          <div className="p-4 sm:p-5 rounded-2xl border-2 border-emerald-300 bg-emerald-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-700" />
                Calculated Interest
              </span>
              <Badge className="bg-emerald-700 text-white border-none text-[10px] font-black uppercase px-2.5 py-0.5 shadow-xs">
                Automatic / Read-only
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="bg-white p-3.5 rounded-xl border-2 border-emerald-200 shadow-xs">
                <div className="text-[10px] text-stone-500 font-black uppercase tracking-wider">
                  Monthly Interest
                </div>
                <div className="text-xl font-black text-emerald-800 mt-0.5">
                  {formatCurrency(monthlyCalculatedInterest)}
                </div>
                <div className="text-[10px] text-stone-500 font-bold mt-0.5">
                  {numRate}% of {formatCurrency(numCurrentPrincipal)}/mo
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-xl border-2 border-emerald-200 shadow-xs">
                <div className="text-[10px] text-stone-500 font-black uppercase tracking-wider">
                  Accrued Interest
                </div>
                <div className="text-xl font-black text-stone-900 mt-0.5">
                  {formatCurrency(liveRecalculatedTotalInterest)}
                </div>
                <div className="text-[10px] text-stone-500 font-bold mt-0.5">
                  From {format(startDate, 'dd MMM yyyy')}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-emerald-900 font-semibold leading-normal bg-emerald-100/70 p-2.5 rounded-xl border border-emerald-200">
              💡 <strong>Automatic Calculation:</strong> Interest amount cannot be changed manually. It is calculated automatically as <em>Principal Amount × Rate of Interest × Time Period</em>.
            </p>
          </div>

          {/* Start Date Selection */}
          <div className="space-y-1.5">
            <Label htmlFor="edit-startDate" className="text-stone-700 font-black text-xs uppercase tracking-wider">
              Loan Start Date
            </Label>
            <Popover>
              <PopoverTrigger render={
                <Button
                  variant="outline"
                  className="w-full h-13 rounded-2xl border-2 border-stone-300 justify-start text-left font-bold text-sm bg-stone-50/50 hover:bg-stone-100 text-black cursor-pointer"
                >
                  <CalendarIcon className="mr-2 h-4 w-4 text-stone-600" />
                  {startDate ? format(startDate, "dd-MM-yyyy") : <span>Pick a date</span>}
                </Button>
              } />
              <PopoverContent className="w-auto p-0 z-[9999] bg-white rounded-2xl border-2 border-stone-300 shadow-2xl" align="start">
                <Calendar
                  mode="single"
                  selected={startDate}
                  onSelect={(date) => date && setStartDate(date)}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 space-y-2.5">
            <Button 
              type="submit" 
              className="w-full h-14 bg-black hover:bg-stone-900 active:bg-stone-800 text-white rounded-2xl font-black text-base shadow-lg cursor-pointer disabled:opacity-50 transition-transform active:scale-[0.99]"
              disabled={loading || !isValid}
            >
              {loading ? 'Saving Changes...' : 'Save Changes'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="w-full h-12 rounded-xl font-bold text-sm text-stone-700 border-2 border-stone-300 hover:bg-stone-100 cursor-pointer"
            >
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

