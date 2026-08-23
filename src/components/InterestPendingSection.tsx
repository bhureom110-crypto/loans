import React, { useState, useMemo } from 'react';
import { CustomerWithLoans, Loan } from '../types';
import { formatCurrency, formatDate, getLiveInterest } from '../lib/loanUtils';
import { addMonths } from 'date-fns';
import { 
  TrendingUp, 
  IndianRupee, 
  Search, 
  Phone, 
  ArrowRight, 
  Calendar, 
  Clock, 
  SortAsc, 
  CheckCircle2, 
  Send,
  UserCheck,
  ChevronDown
} from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface InterestPendingSectionProps {
  customers: CustomerWithLoans[];
  onSelectCustomer: (id: string) => void;
  onQuickReceiveInterest?: (customerId: string, loanId: string) => void;
  onQuickReceivePrincipal?: (customerId: string, loanId: string) => void;
  showWhatsAppSummary?: boolean;
}

type SortOption = 'highest_interest' | 'lowest_interest' | 'highest_loan' | 'longest_pending' | 'name_asc';

export function InterestPendingSection({
  customers,
  onSelectCustomer,
  onQuickReceiveInterest,
  onQuickReceivePrincipal,
}: InterestPendingSectionProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('highest_interest');

  const today = new Date();
  const currentDayOfMonth = today.getDate();

  // 1. Process all active loans with pending interest
  const pendingItems = useMemo(() => {
    const items: Array<{
      customer: CustomerWithLoans;
      loan: Loan;
      interestDue: number;
      principalAmount: number;
      unpaidMonths: number;
      periodFrom: Date;
      periodTo: Date;
      isAnniversaryToday: boolean;
      startDate: Date;
    }> = [];

    customers.forEach(customer => {
      (customer.loans || []).filter(l => l.status === 'active').forEach(loan => {
        const liveInt = getLiveInterest(loan);
        if (liveInt <= 0) return;

        const start = loan.startDate?.toDate() || new Date();
        const startDay = start.getDate();
        const monthlyInterest = (loan.currentPrincipal * loan.interestRate) / 100;
        const unpaidMonths = monthlyInterest > 0 ? Math.max(1, Math.round(liveInt / monthlyInterest)) : 1;
        const isAnniversaryToday = startDay === currentDayOfMonth;

        // Calculate period
        let totalMonthsAccrued = 0;
        while (true) {
          const nextAnniv = addMonths(start, totalMonthsAccrued + 1);
          if (nextAnniv > today) break;
          totalMonthsAccrued++;
        }

        let periodFrom = start;
        let periodTo = today;

        if (unpaidMonths > 0) {
          periodTo = addMonths(start, totalMonthsAccrued);
          periodFrom = addMonths(start, Math.max(0, totalMonthsAccrued - unpaidMonths));
        } else {
          periodFrom = addMonths(start, Math.max(0, totalMonthsAccrued - 1));
          periodTo = addMonths(start, totalMonthsAccrued);
        }

        items.push({
          customer,
          loan,
          interestDue: liveInt,
          principalAmount: loan.currentPrincipal,
          unpaidMonths,
          periodFrom,
          periodTo,
          isAnniversaryToday,
          startDate: start
        });
      });
    });

    return items;
  }, [customers, today]);

  // 2. Filter by search
  const filteredAndSorted = useMemo(() => {
    let result = pendingItems.filter(item => {
      const term = searchTerm.toLowerCase().trim();
      if (!term) return true;
      return (
        item.customer.name.toLowerCase().includes(term) ||
        (item.customer.phone || '').toLowerCase().includes(term)
      );
    });

    // Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case 'highest_interest':
          return b.interestDue - a.interestDue;
        case 'lowest_interest':
          return a.interestDue - b.interestDue;
        case 'highest_loan':
          return b.principalAmount - a.principalAmount;
        case 'longest_pending':
          return b.unpaidMonths - a.unpaidMonths;
        case 'name_asc':
          return a.customer.name.localeCompare(b.customer.name);
        default:
          return b.interestDue - a.interestDue;
      }
    });

    return result;
  }, [pendingItems, searchTerm, sortBy]);

  const totalPendingAmount = useMemo(() => {
    return filteredAndSorted.reduce((sum, item) => sum + item.interestDue, 0);
  }, [filteredAndSorted]);

  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 sm:p-6 rounded-3xl border-2 border-stone-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-amber-800 font-black">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-2xl sm:text-3xl font-black text-stone-900 leading-tight">
                Interest Pending
              </h3>
              <p className="text-xs sm:text-sm text-stone-500 font-bold">
                {pendingItems.length} {pendingItems.length === 1 ? 'borrower' : 'borrowers'} with interest due
              </p>
            </div>
          </div>
        </div>

        <div className="text-left sm:text-right bg-emerald-50 px-4 py-3 rounded-2xl border border-emerald-200">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
            Total Collectable Interest
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-700">
            {formatCurrency(totalPendingAmount)}
          </div>
        </div>
      </div>

      {/* Simple Search & Sort Controls */}
      <div className="flex flex-col md:flex-row gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
          <Input
            placeholder="Search pending borrower by name or phone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-12 h-13 sm:h-14 rounded-2xl border-2 border-stone-300 bg-white text-sm sm:text-base font-bold shadow-sm"
          />
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          <span className="text-xs font-black uppercase text-stone-400 shrink-0">Sort:</span>
          
          <button
            type="button"
            onClick={() => setSortBy('highest_interest')}
            className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap transition-all ${
              sortBy === 'highest_interest'
                ? 'bg-stone-900 text-white shadow-md'
                : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Highest Interest
          </button>

          <button
            type="button"
            onClick={() => setSortBy('longest_pending')}
            className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap transition-all ${
              sortBy === 'longest_pending'
                ? 'bg-stone-900 text-white shadow-md'
                : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Longest Pending
          </button>

          <button
            type="button"
            onClick={() => setSortBy('highest_loan')}
            className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap transition-all ${
              sortBy === 'highest_loan'
                ? 'bg-stone-900 text-white shadow-md'
                : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Highest Loan
          </button>

          <button
            type="button"
            onClick={() => setSortBy('name_asc')}
            className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap transition-all ${
              sortBy === 'name_asc'
                ? 'bg-stone-900 text-white shadow-md'
                : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Name A–Z
          </button>
        </div>
      </div>

      {/* Cards List: Prioritizing 1. Name 2. Interest Due 3. Months Pending 4. Period 5. Loan Amount */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredAndSorted.map(({ customer, loan, interestDue, principalAmount, unpaidMonths, periodFrom, periodTo, isAnniversaryToday }) => {
          return (
            <div
              key={`${customer.id}-${loan.id}`}
              onClick={() => onSelectCustomer(customer.id)}
              className="p-5 sm:p-6 rounded-3xl bg-white border-2 border-stone-200 hover:border-stone-900 shadow-sm hover:shadow-md transition-all cursor-pointer active:scale-[0.99] flex flex-col justify-between"
            >
              <div>
                {/* 1. Borrower Name */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-stone-900 text-white flex items-center justify-center font-black text-xl shrink-0">
                      {customer.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xl sm:text-2xl font-black text-stone-900 truncate">
                        {customer.name}
                      </h4>
                      <p className="text-xs text-stone-500 font-bold flex items-center gap-1.5 mt-0.5">
                        <Phone className="w-3.5 h-3.5" />
                        {customer.phone || 'No phone'}
                      </p>
                    </div>
                  </div>

                  {isAnniversaryToday && (
                    <Badge className="bg-emerald-600 text-white font-black text-[10px] px-2.5 py-1 uppercase tracking-wider animate-pulse">
                      Due Today
                    </Badge>
                  )}
                </div>

                {/* 2. Interest Due (Most prominent value) */}
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 mb-3">
                  <div className="text-xs font-black uppercase tracking-wider text-emerald-800 mb-0.5">
                    Interest Due
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-emerald-700">
                    {formatCurrency(interestDue)}
                  </div>
                </div>

                {/* 3. Months Pending & 4. Pending Date Range */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm font-bold text-stone-700 bg-stone-50 p-3 rounded-2xl border border-stone-200 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-stone-400 font-black">⏳ Pending:</span>
                    <span className="text-amber-800 font-black">
                      {unpaidMonths} {unpaidMonths === 1 ? 'month' : 'months'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-stone-400 font-black">🗓️ Period:</span>
                    <span className="text-stone-800 text-xs font-bold truncate">
                      {formatDate(periodFrom)} → {formatDate(periodTo)}
                    </span>
                  </div>
                </div>

                {/* 5. Loan Amount */}
                <div className="flex justify-between items-center text-xs sm:text-sm px-1 text-stone-500 font-bold mb-4">
                  <span>Loan Principal:</span>
                  <span className="text-stone-900 font-black text-sm sm:text-base">
                    {formatCurrency(principalAmount)} ({loan.interestRate}% PM)
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-100" onClick={(e) => e.stopPropagation()}>
                <Button
                  onClick={() => {
                    if (onQuickReceiveInterest) {
                      onQuickReceiveInterest(customer.id, loan.id);
                    } else {
                      onSelectCustomer(customer.id);
                    }
                  }}
                  className="min-h-12 h-auto py-2 px-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 active:bg-emerald-950 text-white font-black text-xs sm:text-sm shadow-sm whitespace-normal break-words leading-tight text-center"
                >
                  Receive Interest
                </Button>

                <Button
                  variant="outline"
                  onClick={() => onSelectCustomer(customer.id)}
                  className="h-12 rounded-xl border-2 border-stone-300 hover:bg-stone-100 text-stone-800 font-black text-xs sm:text-sm"
                >
                  View Profile
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredAndSorted.length === 0 && (
        <div className="p-12 text-center bg-white rounded-3xl border-2 border-dashed border-stone-200">
          <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto mb-3" />
          <h4 className="text-2xl font-black text-stone-900">No Pending Interest!</h4>
          <p className="text-stone-500 font-bold text-sm mt-1 max-w-sm mx-auto">
            {searchTerm 
              ? 'No borrowers matching your search have pending interest.'
              : 'All borrowers are completely up-to-date with their interest payments.'}
          </p>
        </div>
      )}
    </div>
  );
}
