import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { db } from '../lib/firebase';
import { collection, addDoc, doc, updateDoc, increment, Timestamp } from 'firebase/firestore';
import { Loan } from '../types';
import { IndianRupee, TrendingUp, Calendar as CalendarIcon } from 'lucide-react';
import { formatCurrency, getLiveInterest } from '../lib/loanUtils';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { format } from 'date-fns';
import { CalculatorInput } from './CalculatorInput';

interface AddTransactionDialogProps {
  loan: Loan;
  type: 'interest' | 'principal';
  children: React.ReactNode;
}

export function AddTransactionDialog({ loan, type, children }: AddTransactionDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState<Date>(new Date());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount) return;

    setLoading(true);
    try {
      const numAmount = Number(amount);
      
      // 1. Record the transaction
      await addDoc(collection(db, 'transactions'), {
        loanId: loan.id,
        amount: numAmount,
        type,
        date: Timestamp.fromDate(date),
        notes,
      });

      // 2. Update the loan balance
      const loanRef = doc(db, 'loans', loan.id);
      if (type === 'interest') {
        await updateDoc(loanRef, {
          accruedInterest: increment(-numAmount)
        });
      } else {
        await updateDoc(loanRef, {
          currentPrincipal: increment(-numAmount)
        });
      }

      setOpen(false);
      setAmount('');
      setNotes('');
      setDate(new Date());
    } catch (error) {
      console.error('Error recording transaction:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={children} />
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-1.5rem)] sm:w-full max-w-full sm:max-w-[420px] h-auto max-h-[95vh] flex flex-col p-5 sm:p-6 overflow-y-auto rounded-[2rem] border-none shadow-2xl z-55 bg-white ring-0">
        <DialogHeader>
          <DialogTitle className="text-xl sm:text-2xl font-black flex items-center gap-3">
            {type === 'interest' ? <TrendingUp className="w-5 h-5 sm:w-7 sm:h-7 text-green-600" /> : <IndianRupee className="w-5 h-5 sm:w-7 sm:h-7 text-blue-600" />}
            {type === 'interest' ? 'Collect Interest' : 'Pay Principal'}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6 pt-2 sm:pt-4">
          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="tx-date" className="text-stone-600 font-bold text-xs sm:text-sm">Payment Date</Label>
            <Popover>
              <PopoverTrigger render={
                <Button
                  variant="outline"
                  className="w-full h-10 sm:h-12 rounded-xl border-stone-200 justify-start text-left font-normal text-xs sm:text-sm"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, "dd-MM-yyyy") : <span>Pick a date</span>}
                </Button>
              } />
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={(d) => d && setDate(d)}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <CalculatorInput 
              id="amount" 
              label="Payment Amount"
              placeholder="Enter amount" 
              value={amount}
              onChange={setAmount}
            />
            <p className="text-xs sm:text-sm text-stone-400 font-bold mt-1.5 sm:mt-2">
              {type === 'interest' 
                ? `Currently due: ${formatCurrency(getLiveInterest(loan))}` 
                : `Remaining principal: ${formatCurrency(loan.currentPrincipal)}`}
            </p>
          </div>
          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="notes" className="text-stone-600 font-bold text-xs sm:text-sm">Notes (Optional)</Label>
            <Input 
              id="notes" 
              placeholder="e.g. Paid by cash" 
              className="h-10 sm:h-12 rounded-xl border-stone-200 text-xs sm:text-sm"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <Button 
            type="submit" 
            className={`w-full h-12 sm:h-16 rounded-xl sm:rounded-2xl font-black text-sm sm:text-xl text-white shadow-md sm:shadow-lg ${
              type === 'interest' ? 'bg-green-600 hover:bg-green-700 shadow-green-100' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-100'
            }`}
            disabled={loading}
          >
            {loading ? 'Recording...' : 'Record Payment'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
