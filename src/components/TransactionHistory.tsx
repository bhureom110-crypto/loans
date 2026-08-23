import React, { useState, useMemo } from 'react';
import { CustomerWithLoans, Transaction, Loan } from '../types';
import { formatCurrency, formatDate } from '../lib/loanUtils';
import { 
  History, 
  Search, 
  TrendingUp, 
  IndianRupee, 
  CheckCircle2, 
  Calendar, 
  Filter, 
  User,
  ArrowUpDown,
  Edit,
  Clock,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { EditTransactionDialog } from './EditTransactionDialog';

interface TransactionHistoryProps {
  transactions: Transaction[];
  customers: CustomerWithLoans[];
  onSelectCustomer: (id: string) => void;
}

type FilterType = 'all' | 'interest' | 'principal' | 'final';

export function TransactionHistory({
  transactions,
  customers,
  onSelectCustomer,
}: TransactionHistoryProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<FilterType>('all');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Map loanId to customer & loan
  const loanToDataMap = useMemo(() => {
    const custMap = new Map<string, CustomerWithLoans>();
    const loanMap = new Map<string, Loan>();
    customers.forEach(customer => {
      (customer.loans || []).forEach(loan => {
        custMap.set(loan.id, customer);
        loanMap.set(loan.id, loan);
      });
    });
    return { custMap, loanMap };
  }, [customers]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      // Type filter
      if (typeFilter !== 'all' && tx.type !== typeFilter) {
        return false;
      }

      // Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase().trim();
        const cust = loanToDataMap.custMap.get(tx.loanId);
        const nameMatches = cust ? cust.name.toLowerCase().includes(term) : false;
        const phoneMatches = cust ? (cust.phone || '').includes(term) : false;
        const notesMatches = (tx.notes || '').toLowerCase().includes(term);
        const amountMatches = tx.amount.toString().includes(term);

        return nameMatches || phoneMatches || notesMatches || amountMatches;
      }

      return true;
    });
  }, [transactions, typeFilter, searchTerm, loanToDataMap]);

  const totals = useMemo(() => {
    let interestSum = 0;
    let principalSum = 0;
    let finalSum = 0;

    transactions.forEach(tx => {
      if (tx.type === 'interest') interestSum += tx.amount;
      if (tx.type === 'principal') principalSum += tx.amount;
      if (tx.type === 'final') finalSum += tx.amount;
    });

    return { interestSum, principalSum, finalSum, totalCount: transactions.length };
  }, [transactions]);

  const selectedTxCustomer = editingTx ? loanToDataMap.custMap.get(editingTx.loanId) : null;
  const selectedTxLoan = editingTx ? loanToDataMap.loanMap.get(editingTx.loanId) : null;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 sm:p-8 rounded-3xl border-2 border-stone-200 shadow-sm">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-12 h-12 rounded-2xl bg-stone-900 text-white flex items-center justify-center">
              <History className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-2xl sm:text-4xl font-black text-stone-900">
                Payment History
              </h2>
              <p className="text-sm sm:text-base text-stone-500 font-bold">
                Complete record of all received payments, interest periods, and settlements
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-right">
          <div className="bg-emerald-50 px-4 py-2.5 rounded-2xl border border-emerald-200">
            <div className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">Total Interest Collected</div>
            <div className="text-lg sm:text-xl font-black text-emerald-700">{formatCurrency(totals.interestSum)}</div>
          </div>
          <div className="bg-blue-50 px-4 py-2.5 rounded-2xl border border-blue-200">
            <div className="text-[10px] font-black uppercase text-blue-800 tracking-wider">Total Principal Received</div>
            <div className="text-lg sm:text-xl font-black text-blue-700">{formatCurrency(totals.principalSum)}</div>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
          <Input
            placeholder="Search transactions by borrower, amount, or notes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-12 h-13 sm:h-15 rounded-2xl border-2 border-stone-300 bg-white text-base font-bold shadow-sm"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all ${
              typeFilter === 'all'
                ? 'bg-stone-900 text-white shadow-md'
                : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            All ({transactions.length})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('interest')}
            className={`px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all ${
              typeFilter === 'interest'
                ? 'bg-emerald-700 text-white shadow-md'
                : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Interest Only
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('principal')}
            className={`px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all ${
              typeFilter === 'principal'
                ? 'bg-blue-700 text-white shadow-md'
                : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Principal Only
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('final')}
            className={`px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all ${
              typeFilter === 'final'
                ? 'bg-stone-800 text-white shadow-md'
                : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Settlements
          </button>
        </div>
      </div>

      {/* Transactions List */}
      <div className="space-y-3">
        {filteredTransactions.map(tx => {
          const cust = loanToDataMap.custMap.get(tx.loanId);
          const loan = loanToDataMap.loanMap.get(tx.loanId);
          const isInterest = tx.type === 'interest';
          const isPrincipal = tx.type === 'principal';
          const isFinal = tx.type === 'final';

          const receivedDate = tx.receivedDate?.toDate() || tx.date?.toDate() || new Date();
          const hasPeriod = !!(tx.interestPeriodStart && tx.interestPeriodEnd);
          const periodStart = tx.interestPeriodStart?.toDate();
          const periodEnd = tx.interestPeriodEnd?.toDate();

          return (
            <div
              key={tx.id}
              className="p-5 sm:p-6 rounded-3xl bg-white border-2 border-stone-200 hover:border-stone-400 shadow-sm transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4 min-w-0 flex-1">
                <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                  isInterest ? 'bg-emerald-100 text-emerald-700' :
                  isPrincipal ? 'bg-blue-100 text-blue-700' :
                  'bg-stone-900 text-white'
                }`}>
                  {isInterest ? <TrendingUp className="w-6 h-6 sm:w-7 sm:h-7" /> :
                   isPrincipal ? <IndianRupee className="w-6 h-6 sm:w-7 sm:h-7" /> :
                   <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7" />}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 
                      onClick={() => cust && onSelectCustomer(cust.id)}
                      className="font-black text-lg sm:text-xl text-stone-900 hover:underline cursor-pointer truncate"
                    >
                      {cust ? cust.name : 'Unknown Borrower'}
                    </h4>
                    <Badge className={`text-[10px] font-black uppercase px-2 py-0.5 ${
                      isInterest ? 'bg-emerald-100 text-emerald-800' :
                      isPrincipal ? 'bg-blue-100 text-blue-800' :
                      'bg-stone-100 text-stone-800'
                    }`}>
                      {isInterest ? 'Interest' : isPrincipal ? 'Principal' : 'Final Settlement'}
                    </Badge>
                  </div>

                  {/* Date & Period Distinction */}
                  <div className="mt-2 space-y-1 text-xs sm:text-sm font-semibold">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-stone-600">
                      <span className="flex items-center gap-1 text-stone-900 font-bold">
                        🗓️ Received: {formatDate(receivedDate)}
                      </span>
                      {tx.notes && (
                        <span className="text-stone-500 font-medium">
                          📝 {tx.notes}
                        </span>
                      )}
                    </div>

                    {/* Clear Interest Period Highlight */}
                    {isInterest && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold mt-1">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        {hasPeriod && periodStart && periodEnd ? (
                          <span>
                            Interest Period: <strong className="font-black">{formatDate(periodStart)}</strong> to <strong className="font-black">{formatDate(periodEnd)}</strong>
                          </span>
                        ) : (
                          <span className="text-stone-600">
                            Interest Period: Monthly Cycle
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Amount & Actions */}
              <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                <div className="text-left sm:text-right">
                  <div className={`text-xl sm:text-3xl font-black ${
                    isInterest ? 'text-emerald-700' :
                    isPrincipal ? 'text-blue-700' :
                    'text-stone-900'
                  }`}>
                    +{formatCurrency(tx.amount)}
                  </div>
                  <div className="text-[10px] text-stone-400 uppercase font-black tracking-wider">
                    Recorded
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingTx(tx)}
                    className="h-9 px-3 rounded-xl border-2 border-stone-300 hover:border-stone-900 font-black text-xs text-stone-800 gap-1.5 shadow-sm"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredTransactions.length === 0 && (
          <div className="p-16 text-center bg-white rounded-3xl border-2 border-dashed border-stone-200">
            <History className="w-14 h-14 text-stone-300 mx-auto mb-3" />
            <h4 className="text-2xl font-black text-stone-900">No Transactions Found</h4>
            <p className="text-stone-500 font-bold text-sm mt-1">
              {searchTerm ? 'Try adjusting your search criteria.' : 'No transactions have been recorded yet.'}
            </p>
          </div>
        )}
      </div>

      {/* Edit Transaction Dialog */}
      {editingTx && (
        <EditTransactionDialog
          transaction={editingTx}
          customer={selectedTxCustomer}
          loan={selectedTxLoan}
          open={!!editingTx}
          onOpenChange={(open) => !open && setEditingTx(null)}
        />
      )}
    </div>
  );
}

