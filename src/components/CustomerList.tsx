import React, { useState } from 'react';
import { CustomerWithLoans } from '../types';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Search, SortAsc, SortDesc, UserPlus, Phone, ArrowRight } from 'lucide-react';
import { formatCurrency, getLiveInterest } from '../lib/loanUtils';
import { Badge } from './ui/badge';
import { AddCustomerDialog } from './AddCustomerDialog';

interface CustomerListProps {
  customers: CustomerWithLoans[];
  onSelectCustomer: (id: string) => void;
}

type SortKey = 'name' | 'amount';
type SortOrder = 'asc' | 'desc';

export function CustomerList({ customers, onSelectCustomer }: CustomerListProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  const filteredCustomers = customers
    .filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search))
    .sort((a, b) => {
      if (sortKey === 'name') {
        return sortOrder === 'asc' 
          ? a.name.localeCompare(b.name) 
          : b.name.localeCompare(a.name);
      } else {
        return sortOrder === 'asc' 
          ? a.totalPrincipal - b.totalPrincipal 
          : b.totalPrincipal - a.totalPrincipal;
      }
    });

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortOrder('asc');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-4xl font-black text-stone-900 mb-1">Customers</h2>
          <p className="text-stone-500 font-medium text-lg">Manage your clients and their loan history.</p>
        </div>
        <AddCustomerDialog>
          <Button className="bg-stone-900 hover:bg-stone-800 text-white rounded-2xl h-16 px-8 gap-3 font-black text-xl shadow-lg shadow-stone-100">
            <UserPlus className="w-6 h-6" />
            Add Customer
          </Button>
        </AddCustomerDialog>
      </div>

      {/* Search and Sort */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 text-stone-400" />
          <Input 
            placeholder="Search by name or phone..." 
            className="pl-14 h-16 rounded-2xl border-stone-200 bg-white shadow-sm text-xl font-medium"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-3">
          <Button 
            variant="outline" 
            className={`h-16 rounded-2xl border-stone-200 px-6 gap-3 font-black text-lg shadow-sm ${sortKey === 'name' ? 'bg-stone-900 text-white border-stone-900' : 'bg-white'}`}
            onClick={() => toggleSort('name')}
          >
            Name
            {sortKey === 'name' && (sortOrder === 'asc' ? <SortAsc className="w-5 h-5" /> : <SortDesc className="w-5 h-5" />)}
          </Button>
          <Button 
            variant="outline" 
            className={`h-16 rounded-2xl border-stone-200 px-6 gap-3 font-black text-lg shadow-sm ${sortKey === 'amount' ? 'bg-stone-900 text-white border-stone-900' : 'bg-white'}`}
            onClick={() => toggleSort('amount')}
          >
            Amount
            {sortKey === 'amount' && (sortOrder === 'asc' ? <SortAsc className="w-5 h-5" /> : <SortDesc className="w-5 h-5" />)}
          </Button>
        </div>
      </div>

      {/* List */}
      <div className="grid grid-cols-1 gap-3 md:gap-4">
        {filteredCustomers.map(customer => {
          const interestDue = customer.loans.reduce((sum, l) => sum + getLiveInterest(l), 0);
          const totalPrincipal = customer.loans.reduce((sum, l) => sum + l.currentPrincipal, 0);
          
          return (
            <div 
              key={customer.id}
              onClick={() => onSelectCustomer(customer.id)}
              className="bg-white border-2 border-stone-100 p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] flex items-center justify-between hover:border-stone-900 cursor-pointer transition-all group shadow-sm hover:shadow-xl active:scale-[0.98]"
            >
              <div className="flex items-center gap-3 md:gap-6 min-w-0 flex-1">
                <div className="w-12 h-12 md:w-16 md:h-16 bg-stone-50 rounded-xl md:rounded-2xl flex items-center justify-center text-stone-400 font-black text-xl md:text-2xl group-hover:bg-stone-900 group-hover:text-white transition-all shrink-0">
                  {customer.name.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-black text-lg md:text-2xl text-stone-900 group-hover:text-stone-700 transition-colors truncate">{customer.name}</h4>
                  <p className="text-sm md:text-lg text-stone-500 flex items-center gap-1 md:gap-2 font-medium mt-0.5 md:mt-1 truncate">
                    <Phone className="w-3 h-3 md:w-5 h-5" />
                    {customer.phone}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 md:gap-8 shrink-0">
                <div className="text-right">
                  <div className="text-[8px] md:text-xs text-stone-400 font-black uppercase tracking-widest mb-0.5 md:mb-1">Interest</div>
                  <div className="text-sm md:text-2xl font-black text-green-600">
                    {formatCurrency(interestDue)}
                  </div>
                </div>
                <div className="text-right hidden md:block">
                  <div className="text-xs text-stone-400 font-black uppercase tracking-widest mb-1">Total Principal</div>
                  <div className="text-2xl font-black text-stone-900">
                    {formatCurrency(totalPrincipal)}
                  </div>
                </div>
                <div className="w-8 h-8 md:w-12 md:h-12 rounded-full bg-stone-50 flex items-center justify-center group-hover:bg-stone-900 transition-all">
                  <ArrowRight className="w-4 h-4 md:w-6 h-6 text-stone-300 group-hover:text-white" />
                </div>
              </div>
            </div>
          );
        })}

        {filteredCustomers.length === 0 && (
          <div className="text-center py-32 bg-white rounded-[3rem] border-2 border-dashed border-stone-200">
            <div className="w-24 h-24 bg-stone-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Search className="w-12 h-12 text-stone-200" />
            </div>
            <h4 className="text-2xl font-black text-stone-900 mb-2">No customers found</h4>
            <p className="text-stone-400 font-bold text-lg max-w-xs mx-auto">Try searching for a different name or phone number.</p>
          </div>
        )}
      </div>
    </div>
  );
}
