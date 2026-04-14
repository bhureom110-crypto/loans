import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { db } from '../lib/firebase';
import { doc, updateDoc, Timestamp, serverTimestamp } from 'firebase/firestore';
import { Edit, Calendar as CalendarIcon, Calculator, TrendingUp } from 'lucide-react';
import { Loan } from '../types';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { format } from 'date-fns';
import { CalculatorInput } from './CalculatorInput';
import { recalculateTotalInterestFromDate, formatCurrency } from '../lib/loanUtils';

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

  const liveRecalculatedInterest = recalculateTotalInterestFromDate(
    startDate,
    Number(currentPrincipal) || 0,
    Number(rate) || 0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const loanRef = doc(db, 'loans', loan.id);
      
      await updateDoc(loanRef, {
        principalAmount: Number(amount),
        currentPrincipal: Number(currentPrincipal),
        interestRate: Number(rate),
        startDate: Timestamp.fromDate(startDate),
      });
      onOpenChange(false);
    } catch (error) {
      console.error('Error updating loan:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px] rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold flex items-center gap-2">
            <Edit className="w-6 h-6" />
            Edit Loan
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6 pt-4">
          <div className="bg-stone-50 p-4 rounded-2xl border border-stone-100 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <div className="text-[10px] text-stone-400 font-black uppercase tracking-widest">Recalculated Interest</div>
                <div className="text-lg font-black text-stone-900">{formatCurrency(liveRecalculatedInterest)}</div>
              </div>
            </div>
            <Calculator className="w-5 h-5 text-stone-300" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-startDate" className="text-stone-600">Start Date</Label>
            <Popover>
              <PopoverTrigger render={
                <Button
                  variant="outline"
                  className="w-full h-12 rounded-xl border-stone-200 justify-start text-left font-normal"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {startDate ? format(startDate, "dd-MM-yyyy") : <span>Pick a date</span>}
                </Button>
              } />
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={startDate}
                  onSelect={(date) => date && setStartDate(date)}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <CalculatorInput 
              id="edit-amount" 
              label="Original Principal"
              value={amount}
              onChange={setAmount}
            />
          </div>

          <div className="space-y-2">
            <CalculatorInput 
              id="edit-current" 
              label="Current Principal"
              value={currentPrincipal}
              onChange={setCurrentPrincipal}
            />
          </div>

          <div className="space-y-2">
            <CalculatorInput 
              id="edit-rate" 
              label="Monthly Interest Rate (%)"
              value={rate}
              onChange={setRate}
            />
          </div>

          <Button 
            type="submit" 
            className="w-full h-12 bg-stone-900 hover:bg-stone-800 text-white rounded-xl font-bold text-lg"
            disabled={loading}
          >
            {loading ? 'Saving...' : 'Save Changes'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
