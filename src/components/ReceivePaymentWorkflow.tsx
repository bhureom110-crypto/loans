import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CustomerWithLoans, Loan, Transaction } from '../types';
import { Dialog, DialogContent } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { db } from '../lib/firebase';
import { collection, addDoc, doc, updateDoc, increment, Timestamp, serverTimestamp } from 'firebase/firestore';
import { 
  formatCurrency, 
  formatDate, 
  getLiveInterest, 
  getLoanInterestStatus, 
  getSuggestedNextInterestPeriod 
} from '../lib/loanUtils';
import { 
  TrendingUp, 
  IndianRupee, 
  Search, 
  User, 
  Calendar as CalendarIcon, 
  CheckCircle2, 
  ArrowLeft, 
  X, 
  AlertCircle,
  CalendarCheck
} from 'lucide-react';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { format, addMonths, startOfDay } from 'date-fns';

interface ReceivePaymentWorkflowProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialType: 'interest' | 'principal';
  customers: CustomerWithLoans[];
  loans: Loan[];
  transactions?: Transaction[];
  preselectedCustomerId?: string | null;
  preselectedLoanId?: string | null;
  onPaymentSuccess?: (customerId: string) => void;
}

export function ReceivePaymentWorkflow({
  open,
  onOpenChange,
  initialType,
  customers,
  loans,
  transactions = [],
  preselectedCustomerId,
  preselectedLoanId,
  onPaymentSuccess,
}: ReceivePaymentWorkflowProps) {
  const [paymentType, setPaymentType] = useState<'interest' | 'principal'>(initialType);
  const [step, setStep] = useState<'search' | 'form' | 'success'>('search');
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(preselectedCustomerId || null);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(preselectedLoanId || null);
  
  const [amount, setAmount] = useState('');
  const [receivedDate, setReceivedDate] = useState<Date>(new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lastSavedDetails, setLastSavedDetails] = useState<{ 
    name: string; 
    amount: number; 
    date: Date; 
    type: string;
    periodStart?: Date;
    periodEnd?: Date;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sync state on open
  useEffect(() => {
    if (open) {
      setPaymentType(initialType);
      setReceivedDate(new Date());
      setCalendarOpen(false);
      
      if (preselectedCustomerId) {
        setSelectedCustomerId(preselectedCustomerId);
        const cust = customers.find(c => c.id === preselectedCustomerId);
        const activeLoans = cust ? cust.loans.filter(l => l.status === 'active') : [];
        
        const targetLoan = preselectedLoanId 
          ? activeLoans.find(l => l.id === preselectedLoanId) 
          : (activeLoans.length === 1 ? activeLoans[0] : null);

        if (targetLoan) {
          setSelectedLoanId(targetLoan.id);
          setupDefaultsForLoan(targetLoan, initialType);
        } else {
          setSelectedLoanId(null);
          setAmount('');
        }
        setStep('form');
      } else {
        setSelectedCustomerId(null);
        setSelectedLoanId(null);
        setSearchTerm('');
        setAmount('');
        setStep('search');
      }
    }
  }, [open, initialType, preselectedCustomerId, preselectedLoanId, customers]);

  // Focus search input on open
  useEffect(() => {
    if (open && step === 'search') {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 120);
    }
  }, [open, step]);

  const selectedCustomer = useMemo(() => {
    return customers.find(c => c.id === selectedCustomerId) || null;
  }, [customers, selectedCustomerId]);

  const activeLoans = useMemo(() => {
    if (!selectedCustomer) return [];
    return selectedCustomer.loans.filter(l => l.status === 'active');
  }, [selectedCustomer]);

  const selectedLoan = useMemo(() => {
    if (!selectedLoanId) {
      return activeLoans.length === 1 ? activeLoans[0] : null;
    }
    return activeLoans.find(l => l.id === selectedLoanId) || (activeLoans.length === 1 ? activeLoans[0] : null);
  }, [activeLoans, selectedLoanId]);

  // Determine maximum allowable amounts for safety
  const loanStatus = useMemo(() => {
    if (!selectedLoan) return null;
    return getLoanInterestStatus(selectedLoan, transactions.filter(t => t.loanId === selectedLoan.id));
  }, [selectedLoan, transactions]);

  const suggestedPeriod = useMemo(() => {
    if (!selectedLoan) return null;
    const loanTxs = transactions.filter(t => t.loanId === selectedLoan.id);
    return getSuggestedNextInterestPeriod(selectedLoan, loanTxs, 1);
  }, [selectedLoan, transactions]);

  const maxPayableInterest = useMemo(() => {
    if (!selectedLoan) return 0;
    const monthlyInt = (selectedLoan.currentPrincipal * selectedLoan.interestRate) / 100;
    if (loanStatus && loanStatus.interestDue > 0) {
      return loanStatus.interestDue;
    }
    // If 0 is due, allow at most 1 month cycle
    return monthlyInt > 0 ? monthlyInt : 0;
  }, [selectedLoan, loanStatus]);

  const maxPayablePrincipal = useMemo(() => {
    if (!selectedLoan) return 0;
    return Math.max(0, selectedLoan.currentPrincipal);
  }, [selectedLoan]);

  const setupDefaultsForLoan = (loan: Loan, pType: 'interest' | 'principal') => {
    const loanTxs = transactions.filter(t => t.loanId === loan.id);
    const status = getLoanInterestStatus(loan, loanTxs);
    const monthlyInt = (loan.currentPrincipal * loan.interestRate) / 100;

    if (pType === 'interest') {
      if (status.interestDue > 0) {
        setAmount(status.interestDue.toString());
      } else if (monthlyInt > 0) {
        setAmount(monthlyInt.toString());
      } else {
        setAmount('');
      }
    } else {
      setAmount('');
    }
  };

  // Real-time Validation
  const validation = useMemo(() => {
    if (!amount.trim()) {
      return { isValid: false, errorMessage: null };
    }

    const num = Number(amount);
    if (isNaN(num)) {
      return { isValid: false, errorMessage: 'Please enter numbers only.' };
    }

    if (num <= 0) {
      return { isValid: false, errorMessage: 'Payment amount must be greater than ₹0.' };
    }

    if (paymentType === 'interest') {
      if (maxPayableInterest > 0 && num > maxPayableInterest) {
        return {
          isValid: false,
          errorMessage: `Payment cannot exceed the outstanding interest of ₹${maxPayableInterest.toLocaleString('en-IN')}`
        };
      }
    } else {
      if (maxPayablePrincipal > 0 && num > maxPayablePrincipal) {
        return {
          isValid: false,
          errorMessage: `Payment cannot exceed the outstanding principal of ₹${maxPayablePrincipal.toLocaleString('en-IN')}`
        };
      }
    }

    return { isValid: true, errorMessage: null };
  }, [amount, paymentType, maxPayableInterest, maxPayablePrincipal]);

  // Smart Search: Instant matching from first letter
  const searchResults = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    
    let list = customers.map(c => {
      const activeL = c.loans.filter(l => l.status === 'active');
      const totalLiveInt = activeL.reduce((sum, l) => {
        const status = getLoanInterestStatus(l, transactions.filter(t => t.loanId === l.id));
        return sum + status.interestDue;
      }, 0);
      const totalActivePrincipal = activeL.reduce((sum, l) => sum + l.currentPrincipal, 0);

      return {
        customer: c,
        activeLoans: activeL,
        totalLiveInt,
        totalActivePrincipal,
      };
    });

    if (!term) {
      return list.sort((a, b) => {
        if (paymentType === 'interest') {
          return b.totalLiveInt - a.totalLiveInt;
        }
        return b.totalActivePrincipal - a.totalActivePrincipal;
      });
    }

    return list.filter(({ customer }) => {
      const name = customer.name.toLowerCase();
      const phone = (customer.phone || '').toLowerCase();
      return name.includes(term) || phone.includes(term);
    }).sort((a, b) => {
      const aName = a.customer.name.toLowerCase();
      const bName = b.customer.name.toLowerCase();
      const aStarts = aName.startsWith(term);
      const bStarts = bName.startsWith(term);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return 0;
    });
  }, [customers, transactions, searchTerm, paymentType]);

  const handleSelectCustomer = (cust: CustomerWithLoans) => {
    setSelectedCustomerId(cust.id);
    const activeL = cust.loans.filter(l => l.status === 'active');
    if (activeL.length === 1) {
      setSelectedLoanId(activeL[0].id);
      setupDefaultsForLoan(activeL[0], paymentType);
    } else {
      setSelectedLoanId(null);
      setAmount('');
    }
    setStep('form');
  };

  const handleFinalSave = async () => {
    if (!selectedLoan || !selectedCustomer || !validation.isValid) return;
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) return;

    setLoading(true);

    try {
      // 1. Calculate underlying interest period for data consistency
      const loanTxs = transactions.filter(t => t.loanId === selectedLoan.id);
      const suggestedPeriod = getSuggestedNextInterestPeriod(selectedLoan, loanTxs, 1);

      // 2. Record transaction in Firestore
      const txData: any = {
        loanId: selectedLoan.id,
        amount: numAmount,
        type: paymentType,
        date: Timestamp.fromDate(receivedDate), // Payment Received Date from Calendar
        receivedDate: Timestamp.fromDate(receivedDate),
        createdAt: serverTimestamp(),
        notes: paymentType === 'interest' ? 'Interest Payment' : 'Principal Payment',
      };

      if (paymentType === 'interest') {
        txData.interestPeriodStart = Timestamp.fromDate(suggestedPeriod.start);
        txData.interestPeriodEnd = Timestamp.fromDate(suggestedPeriod.end);
      }

      await addDoc(collection(db, 'transactions'), txData);

      // 3. Update loan balance with guaranteed non-negative clamping
      const loanRef = doc(db, 'loans', selectedLoan.id);
      if (paymentType === 'interest') {
        const newAccrued = Math.max(0, (selectedLoan.accruedInterest || 0) - numAmount);
        await updateDoc(loanRef, {
          accruedInterest: newAccrued
        });
      } else {
        const newPrincipal = Math.max(0, selectedLoan.currentPrincipal - numAmount);
        await updateDoc(loanRef, {
          currentPrincipal: newPrincipal,
          status: newPrincipal === 0 ? 'closed' : selectedLoan.status
        });
      }

      setLastSavedDetails({
        name: selectedCustomer.name,
        amount: numAmount,
        date: receivedDate,
        type: paymentType,
        periodStart: paymentType === 'interest' ? suggestedPeriod.start : undefined,
        periodEnd: paymentType === 'interest' ? suggestedPeriod.end : undefined,
      });

      setStep('success');
      if (onPaymentSuccess && selectedCustomer) {
        onPaymentSuccess(selectedCustomer.id);
      }
    } catch (error: any) {
      console.error('Error saving payment:', error);
      alert('Failed to save payment: ' + (error?.message || 'Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResetForAnother = () => {
    setSelectedCustomerId(null);
    setSelectedLoanId(null);
    setAmount('');
    setSearchTerm('');
    setReceivedDate(new Date());
    setStep('search');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-1rem)] sm:w-full max-w-full sm:max-w-[540px] max-h-[92vh] flex flex-col p-0 overflow-y-auto overscroll-contain rounded-[2.5rem] border-none shadow-2xl z-55 bg-white ring-0">
        
        {/* Simple High-Contrast Header */}
        <div className={`p-6 text-white transition-colors flex items-center justify-between ${
          paymentType === 'interest' ? 'bg-emerald-800' : 'bg-blue-800'
        }`}>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center text-white shrink-0">
              {paymentType === 'interest' ? (
                <TrendingUp className="w-7 h-7" />
              ) : (
                <IndianRupee className="w-7 h-7" />
              )}
            </div>
            <div>
              <span className="text-[11px] font-black uppercase tracking-widest text-white/80 block">
                {paymentType === 'interest' ? 'Monthly Interest' : 'Principal Return'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                {paymentType === 'interest' ? 'Receive Interest' : 'Receive Principal'}
              </h2>
            </div>
          </div>
          
          <button 
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-11 h-11 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 bg-stone-50">

          {/* STEP 1: SEARCH BORROWER */}
          {step === 'search' && (
            <div className="space-y-4">
              <div>
                <Label className="block text-xs font-black uppercase tracking-wider text-stone-500 mb-2">
                  Select Borrower
                </Label>
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 text-stone-400" />
                  <Input
                    ref={searchInputRef}
                    placeholder="Type borrower name..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-13 h-16 rounded-2xl border-2 border-stone-300 focus:border-stone-900 bg-white text-xl font-bold shadow-sm"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-500 hover:bg-stone-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Borrowers List */}
              <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1 pt-1">
                {searchResults.map(({ customer, totalLiveInt, totalActivePrincipal }) => (
                  <button
                    type="button"
                    key={customer.id}
                    onClick={() => handleSelectCustomer(customer)}
                    className="w-full p-4 rounded-2xl border-2 border-stone-200 bg-white hover:border-stone-900 hover:bg-stone-100 text-left transition-all active:scale-[0.98] flex items-center justify-between gap-3 shadow-sm"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-stone-900 text-white flex items-center justify-center font-black text-xl shrink-0">
                        {customer.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-lg sm:text-xl text-stone-900 truncate">
                          {customer.name}
                        </h4>
                        <p className="text-xs text-stone-400 font-bold">
                          {customer.phone || 'No phone'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-black uppercase text-stone-400 block">
                        {paymentType === 'interest' ? 'Interest Due' : 'Principal'}
                      </span>
                      <span className={`text-lg sm:text-xl font-black ${
                        paymentType === 'interest' ? 'text-emerald-700' : 'text-blue-700'
                      }`}>
                        {formatCurrency(paymentType === 'interest' ? totalLiveInt : totalActivePrincipal)}
                      </span>
                    </div>
                  </button>
                ))}

                {searchResults.length === 0 && (
                  <div className="p-8 text-center bg-white rounded-2xl border-2 border-dashed border-stone-200">
                    <User className="w-12 h-12 text-stone-300 mx-auto mb-2" />
                    <p className="font-black text-lg text-stone-700">No matching borrower</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: ULTRA-SIMPLE RECEIVING SCREEN (FOR 80-YEAR-OLD DAD) */}
          {step === 'form' && selectedCustomer && (
            <div className="space-y-5">
              
              {/* Borrower Name Display (Big & Bold) */}
              <div className="bg-white p-5 rounded-3xl border-2 border-stone-200 text-center relative shadow-sm">
                <span className="text-[11px] font-black uppercase tracking-widest text-stone-400 block">
                  Borrower
                </span>
                <h3 className="text-2xl sm:text-3xl font-black text-stone-900 mt-0.5">
                  {selectedCustomer.name}
                </h3>
                
                {/* Change borrower button */}
                <button
                  type="button"
                  onClick={() => setStep('search')}
                  className="mt-2 text-xs font-black text-stone-500 hover:text-stone-900 underline"
                >
                  ← Select Different Borrower
                </button>
              </div>

              {/* Multiple active loans selector (if borrower has > 1 loan) */}
              {activeLoans.length > 1 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-black uppercase text-stone-500 block">
                    Choose Loan Account
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {activeLoans.map((loan, idx) => {
                      const isChosen = selectedLoan?.id === loan.id;
                      return (
                        <button
                          key={loan.id}
                          type="button"
                          onClick={() => {
                            setSelectedLoanId(loan.id);
                            setupDefaultsForLoan(loan, paymentType);
                          }}
                          className={`p-3 rounded-2xl border-2 text-left font-black text-xs transition-all ${
                            isChosen 
                              ? 'border-stone-900 bg-stone-900 text-white shadow-md' 
                              : 'border-stone-200 bg-white text-stone-800'
                          }`}
                        >
                          <div>Loan #{idx + 1}</div>
                          <div className={isChosen ? 'text-stone-300' : 'text-stone-500'}>
                            {formatCurrency(loan.currentPrincipal)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Outstanding / Due Display Card (Very Large Numbers) */}
              <div className={`p-6 rounded-3xl border-2 text-center shadow-sm ${
                paymentType === 'interest' 
                  ? 'bg-emerald-50 border-emerald-200' 
                  : 'bg-blue-50 border-blue-200'
              }`}>
                <span className={`text-xs sm:text-sm font-black uppercase tracking-wider block ${
                  paymentType === 'interest' ? 'text-emerald-800' : 'text-blue-800'
                }`}>
                  {paymentType === 'interest' ? 'Interest Due' : 'Principal Left'}
                </span>
                <div className={`text-3xl sm:text-5xl font-black mt-1 ${
                  paymentType === 'interest' ? 'text-emerald-700' : 'text-blue-700'
                }`}>
                  {formatCurrency(paymentType === 'interest' ? maxPayableInterest : maxPayablePrincipal)}
                </div>
              </div>

              {/* Amount Received Input (Large, Clear) */}
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Label htmlFor="payment-amount" className="text-black font-black text-base sm:text-lg">
                      Amount Received (₹)
                    </Label>
                    <span className="text-xs font-black text-black bg-stone-100 px-2 py-0.5 rounded-md border border-stone-300">
                      (Maximum allowable: ₹{(paymentType === 'interest' ? maxPayableInterest : maxPayablePrincipal).toLocaleString('en-IN')})
                    </span>
                  </div>
                  {/* Quick Full Amount Fill */}
                  <button
                    type="button"
                    onClick={() => {
                      if (paymentType === 'interest' && maxPayableInterest > 0) {
                        setAmount(maxPayableInterest.toString());
                      } else if (paymentType === 'principal' && maxPayablePrincipal > 0) {
                        setAmount(maxPayablePrincipal.toString());
                      }
                    }}
                    className="text-xs font-black text-black underline hover:text-emerald-700 cursor-pointer self-start sm:self-auto"
                  >
                    ⚡ Fill Full Due
                  </button>
                </div>

                <div className="relative">
                  <Input
                    id="payment-amount"
                    type="number"
                    value={amount}
                    max={paymentType === 'interest' ? maxPayableInterest : maxPayablePrincipal}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter amount"
                    className={`h-20 text-3xl sm:text-4xl font-black text-center rounded-3xl border-3 bg-white shadow-inner transition-colors ${
                      validation.errorMessage 
                        ? 'border-red-500 text-red-700 bg-red-50/20' 
                        : 'border-stone-300 focus:border-stone-900 text-stone-900'
                    }`}
                  />
                </div>

                {/* Real-Time Limit Warning Message */}
                {validation.errorMessage && (
                  <div className="p-3.5 rounded-2xl bg-red-100 border-2 border-red-300 text-red-900 font-black text-sm sm:text-base flex items-center justify-center gap-2 animate-in fade-in">
                    <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
                    <span>{validation.errorMessage}</span>
                  </div>
                )}
              </div>

              {/* Payment Date - COMPACT CALENDAR PICKER (Matching Add Loan component) */}
              <div className="space-y-2">
                <Label className="text-stone-900 font-black text-base sm:text-lg block">
                  Payment Date
                </Label>
                
                <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                  <PopoverTrigger render={
                    <button
                      type="button"
                      className="w-full min-h-16 px-4 sm:px-5 py-3 rounded-2xl sm:rounded-3xl border-3 border-stone-300 hover:border-stone-900 bg-white flex items-center justify-between font-black text-lg sm:text-2xl text-stone-900 shadow-sm transition-all text-left active:scale-[0.99] gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CalendarIcon className={`w-6 h-6 sm:w-7 sm:h-7 shrink-0 ${
                          paymentType === 'interest' ? 'text-emerald-700' : 'text-blue-700'
                        }`} />
                        <span className="break-words font-black">
                          {format(receivedDate, "dd-MM-yyyy")}
                        </span>
                      </div>
                      <span className="text-xs uppercase bg-stone-100 text-stone-800 px-3.5 py-2 rounded-xl font-black shrink-0 border border-stone-200">
                        📅 Pick Date
                      </span>
                    </button>
                  } />
                  
                  <PopoverContent className="w-auto p-0 bg-white rounded-2xl shadow-2xl border-2 border-stone-200 z-[9999]" align="center">
                    <div className="text-center font-black text-xs sm:text-sm text-stone-900 py-2.5 px-3 border-b border-stone-100 bg-stone-50 rounded-t-2xl">
                      Select Payment Received Date
                    </div>
                    <div className="p-2">
                      <Calendar
                        mode="single"
                        selected={receivedDate}
                        onSelect={(d) => {
                          if (d) {
                            setReceivedDate(d);
                            setCalendarOpen(false);
                          }
                        }}
                        initialFocus
                      />
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Covered Interest Period Display */}
              {paymentType === 'interest' && suggestedPeriod && (
                <div className="bg-white p-4 rounded-2xl border-2 border-emerald-200 shadow-sm text-center">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 block mb-1">
                    Interest Period Covered
                  </span>
                  <div className="text-base sm:text-lg font-black text-stone-900 flex items-center justify-center gap-2">
                    <CalendarIcon className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="break-words">{format(suggestedPeriod.start, 'dd MMM yyyy')} → {format(suggestedPeriod.end, 'dd MMM yyyy')}</span>
                  </div>
                </div>
              )}

              {/* ONE VERY LARGE MAIN ACTION BUTTON - NEVER CROPPED, HIGH CONTRAST */}
              <div className="pt-3">
                <Button
                  type="button"
                  onClick={handleFinalSave}
                  disabled={!validation.isValid || loading || !selectedLoan}
                  className={`w-full min-h-20 sm:min-h-22 h-auto py-5 px-6 rounded-3xl font-black text-xl sm:text-2xl text-white shadow-xl transition-all active:scale-[0.98] whitespace-normal break-words leading-tight ${
                    paymentType === 'interest'
                      ? 'bg-emerald-800 hover:bg-emerald-900 active:bg-emerald-950 disabled:bg-stone-300'
                      : 'bg-blue-800 hover:bg-blue-900 active:bg-blue-950 disabled:bg-stone-300'
                  }`}
                >
                  {loading ? (
                    'RECORDING PAYMENT...'
                  ) : paymentType === 'interest' ? (
                    'RECEIVE INTEREST'
                  ) : (
                    'RECEIVE PRINCIPAL'
                  )}
                </Button>
              </div>

            </div>
          )}

          {/* STEP 3: SUCCESS NOTIFICATION */}
          {step === 'success' && lastSavedDetails && (
            <div className="text-center py-6 sm:py-8 space-y-6">
              <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-12 h-12" />
              </div>

              <div>
                <h3 className="text-2xl sm:text-3xl font-black text-stone-900">
                  {lastSavedDetails.type === 'interest' ? 'Interest Received' : 'Principal Received'}!
                </h3>
                <p className="text-stone-500 font-bold mt-1 text-base">
                  Payment successfully recorded in ledger.
                </p>
              </div>

              {/* Payment Summary Box */}
              <div className="bg-white p-5 rounded-3xl border-2 border-stone-200 text-left space-y-3 shadow-sm max-w-sm mx-auto">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-stone-500 font-bold">Borrower:</span>
                  <span className="font-black text-stone-900 text-base">{lastSavedDetails.name}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-stone-500 font-bold">Amount:</span>
                  <span className="font-black text-emerald-700 text-xl">+{formatCurrency(lastSavedDetails.amount)}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-stone-500 font-bold">Payment Date:</span>
                  <span className="font-black text-stone-900">{format(lastSavedDetails.date, "dd MMMM yyyy")}</span>
                </div>
                {lastSavedDetails.periodStart && lastSavedDetails.periodEnd && (
                  <div className="flex justify-between items-center text-sm pt-2 border-t border-stone-100">
                    <span className="text-stone-500 font-bold">Interest Period:</span>
                    <span className="font-black text-emerald-800 text-xs sm:text-sm">
                      {format(lastSavedDetails.periodStart, "dd MMM yyyy")} → {format(lastSavedDetails.periodEnd, "dd MMM yyyy")}
                    </span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                <Button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="w-full h-16 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-black text-xl shadow-lg"
                >
                  Done
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetForAnother}
                  className="w-full h-14 rounded-2xl border-2 border-stone-300 hover:bg-stone-100 font-black text-stone-800 text-base"
                >
                  Receive Another Payment
                </Button>
              </div>
            </div>
          )}

        </div>
      </DialogContent>
    </Dialog>
  );
}
