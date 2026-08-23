import React, { useState } from 'react';
import { CustomerWithLoans } from '../types';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Search, UserPlus, Phone, ArrowRight, X, TrendingUp, IndianRupee, Users } from 'lucide-react';
import { formatCurrency, getLiveInterest } from '../lib/loanUtils';
import { Badge } from './ui/badge';
import { AddCustomerDialog } from './AddCustomerDialog';

interface CustomerListProps {
  customers: CustomerWithLoans[];
  onSelectCustomer: (id: string) => void;
}

type SortKey = 'name' | 'interest' | 'principal';
type SortOrder = 'asc' | 'desc';

export function CustomerList({ customers, onSelectCustomer }: CustomerListProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('interest');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const filteredCustomers = customers
    .filter(c => {
      const term = search.toLowerCase().trim();
      if (!term) return true;
      return c.name.toLowerCase().includes(term) || (c.phone || '').includes(term);
    })
    .sort((a, b) => {
      if (sortKey === 'name') {
        return sortOrder === 'asc' 
          ? a.name.localeCompare(b.name) 
          : b.name.localeCompare(a.name);
      }
      if (sortKey === 'interest') {
        const aInt = a.loans.reduce((sum, l) => sum + getLiveInterest(l), 0);
        const bInt = b.loans.reduce((sum, l) => sum + getLiveInterest(l), 0);
        return sortOrder === 'asc' ? aInt - bInt : bInt - aInt;
      }
      return sortOrder === 'asc' 
        ? a.totalPrincipal - b.totalPrincipal 
        : b.totalPrincipal - a.totalPrincipal;
    });

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 sm:p-8 rounded-3xl border-2 border-stone-200 shadow-sm">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-12 h-12 rounded-2xl bg-stone-900 text-white flex items-center justify-center font-black">
              <Users className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-2xl sm:text-4xl font-black text-stone-900">Borrowers Directory</h2>
              <p className="text-sm sm:text-base text-stone-500 font-bold">
                {customers.length} total borrowers in ledger
              </p>
            </div>
          </div>
        </div>

        <AddCustomerDialog>
          <Button className="bg-stone-900 hover:bg-stone-800 text-white rounded-2xl h-14 sm:h-16 px-6 sm:px-8 gap-3 font-black text-base sm:text-xl shadow-lg">
            <UserPlus className="w-6 h-6" />
            Add New Borrower
          </Button>
        </AddCustomerDialog>
      </div>

      {/* Smart Search & Quick Sort */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 text-stone-400" />
          <Input 
            placeholder="Type borrower name or phone number..." 
            className="pl-13 h-14 sm:h-16 rounded-2xl border-2 border-stone-300 bg-white text-base sm:text-xl font-bold shadow-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-500 hover:bg-stone-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => {
              setSortKey('interest');
              setSortOrder(sortKey === 'interest' && sortOrder === 'desc' ? 'asc' : 'desc');
            }}
            className={`px-4 py-3 rounded-2xl font-black text-xs sm:text-sm whitespace-nowrap transition-all ${
              sortKey === 'interest' ? 'bg-emerald-700 text-white shadow-md' : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Interest Dues {sortKey === 'interest' && (sortOrder === 'desc' ? '↓' : '↑')}
          </button>

          <button
            type="button"
            onClick={() => {
              setSortKey('principal');
              setSortOrder(sortKey === 'principal' && sortOrder === 'desc' ? 'asc' : 'desc');
            }}
            className={`px-4 py-3 rounded-2xl font-black text-xs sm:text-sm whitespace-nowrap transition-all ${
              sortKey === 'principal' ? 'bg-blue-700 text-white shadow-md' : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Principal {sortKey === 'principal' && (sortOrder === 'desc' ? '↓' : '↑')}
          </button>

          <button
            type="button"
            onClick={() => {
              setSortKey('name');
              setSortOrder(sortKey === 'name' && sortOrder === 'asc' ? 'desc' : 'asc');
            }}
            className={`px-4 py-3 rounded-2xl font-black text-xs sm:text-sm whitespace-nowrap transition-all ${
              sortKey === 'name' ? 'bg-stone-900 text-white shadow-md' : 'bg-white border-2 border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            Name A-Z
          </button>
        </div>
      </div>

      {/* Borrowers List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCustomers.map(customer => {
          const activeLoans = (customer.loans || []).filter(l => l.status === 'active');
          const interestDue = activeLoans.reduce((sum, l) => sum + getLiveInterest(l), 0);
          const totalPrincipal = activeLoans.reduce((sum, l) => sum + l.currentPrincipal, 0);
          
          return (
            <div 
              key={customer.id}
              onClick={() => onSelectCustomer(customer.id)}
              className="bg-white border-2 border-stone-200 hover:border-stone-900 p-5 sm:p-6 rounded-3xl flex flex-col justify-between cursor-pointer transition-all shadow-sm hover:shadow-md active:scale-[0.99] gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-13 h-13 bg-stone-900 text-white rounded-2xl flex items-center justify-center font-black text-2xl shrink-0">
                      {customer.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-black text-xl sm:text-2xl text-stone-900 truncate">
                        {customer.name}
                      </h4>
                      <p className="text-xs sm:text-sm text-stone-500 font-bold flex items-center gap-1.5 mt-0.5">
                        <Phone className="w-3.5 h-3.5" />
                        {customer.phone || 'No phone'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Badge className="bg-stone-100 text-stone-800 font-black text-xs px-2.5 py-1">
                      {activeLoans.length} {activeLoans.length === 1 ? 'Loan' : 'Loans'}
                    </Badge>
                    {activeLoans.length > 0 && (
                      <span className="text-[11px] font-black text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg whitespace-nowrap">
                        {activeLoans.length === 1 ? `${activeLoans[0].interestRate}%/mo` : `${activeLoans[0].interestRate}%+ /mo`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200">
                    <div className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                      Calculated Interest
                    </div>
                    <div className="text-lg sm:text-2xl font-black text-emerald-700 mt-0.5">
                      {formatCurrency(interestDue)}
                    </div>
                  </div>

                  <div className="bg-stone-50 p-3.5 rounded-2xl border border-stone-200">
                    <div className="text-[10px] font-black uppercase tracking-wider text-stone-500">
                      Principal Amount
                    </div>
                    <div className="text-lg sm:text-2xl font-black text-stone-900 mt-0.5">
                      {formatCurrency(totalPrincipal)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-stone-100 text-xs sm:text-sm font-black text-stone-700">
                <span>View Complete Profile & Pay</span>
                <div className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-900 group-hover:bg-stone-900 group-hover:text-white">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>
            </div>
          );
        })}

        {filteredCustomers.length === 0 && (
          <div className="col-span-full text-center py-20 bg-white rounded-3xl border-2 border-dashed border-stone-200">
            <Search className="w-14 h-14 text-stone-300 mx-auto mb-3" />
            <h4 className="text-2xl font-black text-stone-900">No borrowers found</h4>
            <p className="text-stone-400 font-bold text-base mt-1">
              Try searching with another spelling or add a new borrower.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
