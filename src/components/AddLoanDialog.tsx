import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { db } from '../lib/firebase';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { IndianRupee, Calendar as CalendarIcon } from 'lucide-react';
import { formatCurrency, recalculateTotalInterestFromDate } from '../lib/loanUtils';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { format } from 'date-fns';
import { CalculatorInput } from './CalculatorInput';

export function AddLoanDialog({ customerId, children }: { customerId: string, children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('3');
  const [startDate, setStartDate] = useState<Date>(new Date());

  const monthlyInterest = (Number(amount) * Number(rate)) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !rate) return;

    setLoading(true);
    try {
      await addDoc(collection(db, 'loans'), {
        customerId,
        principalAmount: Number(amount),
        currentPrincipal: Number(amount),
        interestRate: Number(rate),
        startDate: Timestamp.fromDate(startDate),
        status: 'active',
        accruedInterest: 0,
        lastInterestCalculationDate: Timestamp.now(),
      });
      setOpen(false);
      setAmount('');
      setStartDate(new Date());
    } catch (error) {
      console.error('Error adding loan:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={children} />
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-1.5rem)] sm:w-full sm:max-w-[460px] max-h-[92vh] flex flex-col p-0 overflow-y-auto overscroll-contain rounded-3xl border-none shadow-2xl bg-white z-50">
        <div className="bg-stone-900 p-6 text-white shrink-0">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black flex items-center gap-2.5">
              <IndianRupee className="w-6 h-6 text-amber-400" />
              New Loan Record
            </DialogTitle>
          </DialogHeader>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-6 bg-white">
          <div className="space-y-2">
            <Label htmlFor="startDate" className="text-stone-600">Start Date</Label>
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
              <PopoverContent className="w-auto p-0 z-[9999] bg-white border-2 border-stone-200 shadow-2xl rounded-2xl" align="start">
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
              id="amount" 
              label="Loan Amount (Principal)"
              placeholder="e.g. 100000" 
              value={amount}
              onChange={setAmount}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rate" className="text-stone-600 font-bold">Monthly Interest Rate (%)</Label>
            <div className="flex gap-4 items-center">
              <CalculatorInput 
                id="rate" 
                className="w-32"
                placeholder="e.g. 3" 
                value={rate}
                onChange={setRate}
              />
              {amount && rate && (
                <div className="flex-1 bg-stone-50 p-3 rounded-xl border border-stone-100">
                  <div className="text-[10px] text-stone-400 uppercase font-bold">Monthly Interest</div>
                  <div className="text-lg font-bold text-stone-900">{formatCurrency(monthlyInterest)}</div>
                </div>
              )}
            </div>
          </div>
          <Button 
            type="submit" 
            className="w-full h-14 bg-stone-900 hover:bg-stone-800 text-white rounded-xl font-bold text-xl"
            disabled={loading}
          >
            {loading ? 'Creating...' : 'Create Loan'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
