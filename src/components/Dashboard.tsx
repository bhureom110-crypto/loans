import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { CustomerWithLoans, Loan, Transaction } from '../types';
import { formatCurrency, formatDate } from '../lib/loanUtils';
import { IndianRupee, Users, TrendingUp, Clock, Phone, Search, ArrowRight, X, ArrowLeft } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { ScrollArea } from './ui/scroll-area';
import { InterestReminders } from './InterestReminders';

import { doc, updateDoc, increment, Timestamp, writeBatch, getDocs, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { calculateAccruedInterest, getLiveInterest } from '../lib/loanUtils';
import { exportToCSV } from '../lib/exportUtils';
import { Download, Trash2 } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { AddTransactionDialog } from './AddTransactionDialog';

interface DashboardProps {
  customers: CustomerWithLoans[];
  loans: Loan[];
  transactions: Transaction[];
  onSelectCustomer: (id: string) => void;
}

export function Dashboard({ customers, loans, transactions, onSelectCustomer }: DashboardProps) {
  const [drillDown, setDrillDown] = useState<'principal' | 'interest' | 'customers' | null>(null);
  const [quickSearch, setQuickSearch] = useState('');
  const [clearingData, setClearingData] = useState(false);

  const handleClearAllData = async () => {
    try {
      const batch = writeBatch(db);
      
      // 1. Get all transactions
      const txSnap = await getDocs(collection(db, 'transactions'));
      txSnap.forEach(d => batch.delete(d.ref));
      
      // 2. Get all loans
      const loanSnap = await getDocs(collection(db, 'loans'));
      loanSnap.forEach(d => batch.delete(d.ref));
      
      // 3. Get all customers
      const custSnap = await getDocs(collection(db, 'customers'));
      custSnap.forEach(d => batch.delete(d.ref));
      
      await batch.commit();
      setClearingData(false);
      alert('All data has been cleared successfully.');
    } catch (error) {
      console.error('Error clearing data:', error);
      alert('Failed to clear data.');
    }
  };

  const totalPrincipal = loans.reduce((sum, l) => sum + l.currentPrincipal, 0);
  const totalAccruedInterest = loans.reduce((sum, l) => sum + getLiveInterest(l), 0);
  
  // Customers with active loans and accrued interest
  const collectionsDue = customers.filter(c => 
    c.loans.some(l => l.status === 'active' && getLiveInterest(l) > 0)
  ).sort((a, b) => {
    const aInt = a.loans.reduce((sum, l) => sum + getLiveInterest(l), 0);
    const bInt = b.loans.reduce((sum, l) => sum + getLiveInterest(l), 0);
    return bInt - aInt;
  });

  const quickCollectList = customers
    .filter(c => c.name.toLowerCase().includes(quickSearch.toLowerCase()))
    .slice(0, 5);

  const getDrillDownData = () => {
    if (drillDown === 'principal') {
      return customers.filter(c => c.totalPrincipal > 0).sort((a, b) => b.totalPrincipal - a.totalPrincipal);
    }
    if (drillDown === 'interest') {
      return customers
        .map(c => ({ ...c, liveInterest: c.loans.reduce((sum, l) => sum + getLiveInterest(l), 0) }))
        .filter(c => c.liveInterest > 0)
        .sort((a, b) => b.liveInterest - a.liveInterest);
    }
    if (drillDown === 'customers') {
      return customers.filter(c => c.loans.some(l => l.status === 'active'));
    }
    return [];
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5 w-full sm:w-auto">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <h2 className="text-2xl xs:text-3xl sm:text-4xl font-black text-stone-900">
              Loan Ledger
            </h2>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                className="rounded-xl font-bold text-xs h-8 gap-1 border-stone-200 bg-stone-900 text-white border-stone-900 hover:bg-stone-800"
                onClick={() => exportToCSV(customers, loans, transactions)}
              >
                <Download className="w-3 h-3" />
                Export CSV
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="rounded-xl font-bold text-xs h-8 gap-1 border-stone-200 text-red-500 hover:bg-red-50"
                onClick={() => setClearingData(true)}
              >
                <Trash2 className="w-3 h-3" />
                Clean All
              </Button>
            </div>
          </div>
          <p className="text-stone-500 font-medium text-xs sm:text-base">Today is {formatDate(new Date())}</p>
        </div>
        
        {/* Quick Access Search */}
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-stone-400" />
          <Input 
            placeholder="Quick search customer..." 
            className="pl-12 h-11 sm:h-14 rounded-xl sm:rounded-2xl border-stone-200 bg-white shadow-sm text-sm sm:text-lg"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
          />
          {quickSearch && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-stone-100 z-50 overflow-hidden">
              {quickCollectList.map(c => (
                <button 
                  key={c.id}
                  onClick={() => {
                    onSelectCustomer(c.id);
                    setQuickSearch('');
                  }}
                  className="w-full p-4 text-left hover:bg-stone-50 flex items-center justify-between border-b border-stone-50 last:border-0"
                >
                  <div>
                    <div className="font-bold text-stone-900 text-sm sm:text-base">{c.name}</div>
                    <div className="text-xs text-stone-400">{c.phone}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-stone-300" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Priority Interest Reminders & WhatsApp Actions */}
      <InterestReminders 
        customers={customers} 
        onSelectCustomer={onSelectCustomer} 
      />

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard 
          title="Total Principal" 
          value={formatCurrency(totalPrincipal)} 
          icon={<IndianRupee className="w-6 h-6 text-stone-600" />}
          description="Total money lent out"
          onClick={() => setDrillDown('principal')}
          active={drillDown === 'principal'}
        />
        <StatCard 
          title="Accrued Interest" 
          value={formatCurrency(totalAccruedInterest)} 
          icon={<TrendingUp className="w-6 h-6 text-green-600" />}
          description="Interest to be collected"
          onClick={() => setDrillDown('interest')}
          active={drillDown === 'interest'}
        />
        <StatCard 
          title="Active Customers" 
          value={customers.filter(c => c.loans.some(l => l.status === 'active')).length.toString()} 
          icon={<Users className="w-6 h-6 text-blue-600" />}
          description="People with active loans"
          onClick={() => setDrillDown('customers')}
          active={drillDown === 'customers'}
        />
      </div>

      {/* Drill Down Modal */}
      <Dialog open={!!drillDown} onOpenChange={(open) => !open && setDrillDown(null)}>
        <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full sm:h-auto sm:max-h-[85vh] sm:max-w-[600px] max-w-full max-h-screen flex flex-col p-0 overflow-hidden rounded-none sm:rounded-[2.5rem] border-none shadow-2xl z-50 ring-0">
          <div className="bg-stone-900 p-5 sm:p-8 text-white flex flex-col gap-3">
            {/* Elegant Back/Close Button for Mobile View */}
            <div className="flex items-center gap-3 sm:hidden border-b border-stone-800 pb-2">
              <Button
                variant="ghost"
                onClick={() => setDrillDown(null)}
                className="text-stone-400 hover:text-white p-0 h-8 w-8 rounded-lg hover:bg-stone-850"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <span className="font-black text-xs uppercase tracking-widest text-stone-400">Back</span>
            </div>
            <DialogHeader>
              <DialogTitle className="text-xl sm:text-2xl font-black">
                {drillDown === 'principal' ? 'Principal Breakdown' : 
                 drillDown === 'interest' ? 'Interest Breakdown' : 'Active Customers'}
              </DialogTitle>
            </DialogHeader>
          </div>
          <ScrollArea className="flex-1 p-4 sm:p-6 bg-stone-50">
            <div className="space-y-3 sm:space-y-4">
              {getDrillDownData().map(c => (
                <div 
                  key={c.id} 
                  className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-100 flex items-center justify-between cursor-pointer hover:shadow-md transition-all"
                  onClick={() => {
                    onSelectCustomer(c.id);
                    setDrillDown(null);
                  }}
                >
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 bg-stone-100 rounded-lg sm:rounded-xl flex items-center justify-center font-bold text-stone-600 text-sm sm:text-base">
                      {c.name.charAt(0)}
                    </div>
                    <div>
                      <div className="font-bold text-stone-900 text-sm sm:text-base">{c.name}</div>
                      <div className="text-xs text-stone-400">{c.phone}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-stone-900 text-sm sm:text-base">
                      {drillDown === 'principal' ? formatCurrency(c.totalPrincipal) : 
                       drillDown === 'interest' ? formatCurrency(c.loans.reduce((sum, l) => sum + getLiveInterest(l), 0)) : 
                       `${c.loans.length} Loans`}
                    </div>
                    <div className="text-[9px] sm:text-[10px] text-stone-400 uppercase font-bold tracking-widest">
                      {drillDown === 'principal' ? 'Principal' : drillDown === 'interest' ? 'Interest' : 'Active'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {clearingData && (
        <ConfirmDialog
          open={clearingData}
          onOpenChange={setClearingData}
          title="CLEAN ALL DATA?"
          description="This will permanently delete EVERY customer, loan, and transaction in the system. This action is IRREVERSIBLE. Are you absolutely sure?"
          confirmText="YES, DELETE EVERYTHING"
          variant="destructive"
          onConfirm={handleClearAllData}
        />
      )}

      {/* Collections Due */}
...
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-2xl font-black text-stone-900 flex items-center gap-3">
            <Clock className="w-6 h-6 text-stone-400" />
            Collect Money
          </h3>
          <Badge variant="secondary" className="bg-stone-200 text-stone-700 px-3 py-1 text-sm font-bold">
            {collectionsDue.length} Pending
          </Badge>
        </div>

        {collectionsDue.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            {collectionsDue.map(customer => {
              const activeLoans = customer.loans.filter(l => l.status === 'active');
              const customerInterest = activeLoans.reduce((sum, l) => sum + getLiveInterest(l), 0);
              return (
                <Card 
                  key={customer.id} 
                  className="border-stone-200 hover:shadow-xl transition-all cursor-pointer group rounded-3xl overflow-hidden active:scale-[0.98]"
                  onClick={() => onSelectCustomer(customer.id)}
                >
                  <CardContent className="p-5 md:p-6">
                    <div className="flex justify-between items-start mb-4 md:mb-6">
                      <div className="min-w-0 flex-1 pr-2">
                        <h4 className="font-black text-xl md:text-2xl text-stone-900 group-hover:text-stone-700 transition-colors truncate">{customer.name}</h4>
                        <p className="text-stone-500 flex items-center gap-1 font-medium mt-1 text-sm">
                          <Phone className="w-3 h-3 md:w-4 h-4" />
                          {customer.phone}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-stone-400 font-bold uppercase tracking-wider mb-1">Interest Due</div>
                        <Badge className="bg-green-100 text-green-700 hover:bg-green-100 text-base md:text-lg px-2 md:px-3 py-1 font-black">
                          {formatCurrency(customerInterest)}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex gap-2 md:gap-3" onClick={(e) => e.stopPropagation()}>
                      {activeLoans.length === 1 ? (
                        <>
                          <AddTransactionDialog loan={activeLoans[0]} type="interest">
                            <Button className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold h-12 md:h-14 rounded-2xl text-xs md:text-sm">
                              Interest
                            </Button>
                          </AddTransactionDialog>
                          <AddTransactionDialog loan={activeLoans[0]} type="principal">
                            <Button className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 md:h-14 rounded-2xl text-xs md:text-sm">
                              Principal
                            </Button>
                          </AddTransactionDialog>
                        </>
                      ) : (
                        <Button 
                          onClick={() => onSelectCustomer(customer.id)}
                          className="flex-1 bg-stone-900 hover:bg-stone-800 text-white font-bold h-12 md:h-14 rounded-2xl text-base md:text-lg"
                        >
                          Select Loan ({activeLoans.length})
                        </Button>
                      )}
                      <Button 
                        variant="outline" 
                        className="h-12 w-12 md:h-14 md:w-14 p-0 rounded-2xl border-stone-200 hover:bg-stone-50"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.open(`tel:${customer.phone}`);
                        }}
                      >
                        <Phone className="w-5 h-5 md:w-6 h-6 text-stone-600" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border-2 border-dashed border-stone-200 rounded-[2.5rem] p-16 text-center">
            <div className="w-20 h-20 bg-stone-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Clock className="w-10 h-10 text-stone-300" />
            </div>
            <h4 className="text-xl font-bold text-stone-900 mb-2">All caught up!</h4>
            <p className="text-stone-400 font-medium max-w-xs mx-auto">No collections are pending for today. Everything is up to date.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, description, onClick, active }: { title: string, value: string, icon: React.ReactNode, description: string, onClick: () => void, active: boolean }) {
  return (
    <Card 
      className={`border-stone-200 shadow-sm cursor-pointer transition-all hover:shadow-md rounded-3xl overflow-hidden active:scale-95 ${active ? 'ring-2 ring-stone-900 bg-stone-50' : 'bg-white'}`}
      onClick={onClick}
    >
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 p-4 md:p-6">
        <CardTitle className="text-[10px] md:text-sm font-black text-stone-400 uppercase tracking-widest">{title}</CardTitle>
        <div className={`p-2 md:p-3 rounded-xl ${active ? 'bg-white shadow-sm' : 'bg-stone-50'}`}>
          {React.cloneElement(icon as React.ReactElement, { className: 'w-4 h-4 md:w-6 h-6' })}
        </div>
      </CardHeader>
      <CardContent className="p-4 md:p-6 pt-0">
        <div className="text-xl md:text-3xl font-black text-stone-900">{value}</div>
        <p className="text-[10px] md:text-sm text-stone-400 mt-1 md:mt-2 font-medium truncate">{description}</p>
      </CardContent>
    </Card>
  );
}
