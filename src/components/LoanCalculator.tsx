import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Calculator, Calendar as CalendarIcon, TrendingUp, IndianRupee, Clock } from 'lucide-react';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { format, differenceInDays } from 'date-fns';
import { CalculatorInput } from './CalculatorInput';
import { formatCurrency, recalculateTotalInterestFromDate } from '../lib/loanUtils';

interface LoanCalculatorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LoanCalculator({ open, onOpenChange }: LoanCalculatorProps) {
  const [principal, setPrincipal] = useState('100000');
  const [rate, setRate] = useState('2');
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [endDate, setEndDate] = useState<Date>(new Date());

  const interest = recalculateTotalInterestFromDate(
    startDate,
    Number(principal) || 0,
    Number(rate) || 0,
    endDate,
    true // Always pro-rata for manual calculator
  );
  const total = (Number(principal) || 0) + interest;
  const days = differenceInDays(endDate, startDate);
  const dailyRate = (Number(rate) || 0) / 30 / 100;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px] rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
        <div className="bg-stone-900 p-8 text-white">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black flex items-center gap-3">
              <Calculator className="w-7 h-7" />
              Loan Calculator
            </DialogTitle>
          </DialogHeader>
          
          <div className="mt-8 grid grid-cols-2 gap-4">
            <div className="bg-white/10 p-4 rounded-2xl border border-white/10">
              <div className="text-[10px] text-stone-400 font-black uppercase tracking-widest mb-1">Total Interest</div>
              <div className="text-2xl font-black text-green-400">{formatCurrency(interest)}</div>
            </div>
            <div className="bg-white/10 p-4 rounded-2xl border border-white/10">
              <div className="text-[10px] text-stone-400 font-black uppercase tracking-widest mb-1">Total Amount</div>
              <div className="text-2xl font-black text-white">{formatCurrency(total)}</div>
            </div>
          </div>
        </div>

        <div className="p-8 space-y-6 bg-stone-50">
          <div className="space-y-4">
            <CalculatorInput 
              id="calc-principal" 
              label="Principal Amount"
              value={principal}
              onChange={setPrincipal}
            />
            
            <CalculatorInput 
              id="calc-rate" 
              label="Monthly Interest Rate (%)"
              value={rate}
              onChange={setRate}
            />

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-stone-600 font-bold text-xs uppercase tracking-wider">From Date</Label>
                <Popover>
                  <PopoverTrigger render={
                    <Button variant="outline" className="w-full h-12 rounded-xl border-stone-200 justify-start text-left font-medium">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {format(startDate, "dd-MM-yyyy")}
                    </Button>
                  } />
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={startDate} onSelect={(d) => d && setStartDate(d)} initialFocus />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label className="text-stone-600 font-bold text-xs uppercase tracking-wider">To Date</Label>
                <Popover>
                  <PopoverTrigger render={
                    <Button variant="outline" className="w-full h-12 rounded-xl border-stone-200 justify-start text-left font-medium">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {format(endDate, "dd-MM-yyyy")}
                    </Button>
                  } />
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={endDate} onSelect={(d) => d && setEndDate(d)} initialFocus />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-stone-200 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-stone-500 font-bold flex items-center gap-2"><Clock className="w-4 h-4" /> Duration</span>
              <span className="font-black text-stone-900">{days} Days</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-stone-500 font-bold flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Daily Rate</span>
              <span className="font-black text-stone-900">{(dailyRate * 100).toFixed(4)}%</span>
            </div>
          </div>

          <Button 
            onClick={() => onOpenChange(false)}
            className="w-full h-14 bg-stone-900 hover:bg-stone-800 text-white rounded-2xl font-black text-lg"
          >
            Close Calculator
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
