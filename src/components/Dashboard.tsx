import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { CustomerWithLoans, Loan, Transaction } from '../types';
import { formatCurrency, formatDate, getLiveInterest } from '../lib/loanUtils';
import { 
  IndianRupee, 
  Users, 
  TrendingUp, 
  Clock, 
  Phone, 
  Search, 
  ArrowRight, 
  X, 
  ArrowLeft, 
  PlusCircle, 
  Download, 
  Trash2,
  Sparkles,
  Send,
  UserCheck
} from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { ScrollArea } from './ui/scroll-area';
import { InterestPendingSection } from './InterestPendingSection';
import { InterestReminders } from './InterestReminders';
import { ReceivePaymentWorkflow } from './ReceivePaymentWorkflow';
import { exportToCSV } from '../lib/exportUtils';
import { ConfirmDialog } from './ConfirmDialog';
import { doc, updateDoc, increment, Timestamp, writeBatch, getDocs, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';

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
  const [showWhatsAppReminders, setShowWhatsAppReminders] = useState(false);

  // Workflow Dialog State
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [workflowType, setWorkflowType] = useState<'interest' | 'principal'>('interest');
  const [workflowCustomerId, setWorkflowCustomerId] = useState<string | null>(null);
  const [workflowLoanId, setWorkflowLoanId] = useState<string | null>(null);

  const handleOpenWorkflow = (type: 'interest' | 'principal', customerId?: string, loanId?: string) => {
    setWorkflowType(type);
    setWorkflowCustomerId(customerId || null);
    setWorkflowLoanId(loanId || null);
    setWorkflowOpen(true);
  };

  const handleClearAllData = async () => {
    try {
      const batch = writeBatch(db);
      
      const txSnap = await getDocs(collection(db, 'transactions'));
      txSnap.forEach(d => batch.delete(d.ref));
      
      const loanSnap = await getDocs(collection(db, 'loans'));
      loanSnap.forEach(d => batch.delete(d.ref));
      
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
  const activeCustomersCount = customers.filter(c => c.loans.some(l => l.status === 'active')).length;

  // Real-time search matches from 1st character
  const quickFilteredCustomers = quickSearch.trim()
    ? customers.filter(c => {
        const term = quickSearch.toLowerCase().trim();
        return c.name.toLowerCase().includes(term) || (c.phone || '').includes(term);
      }).slice(0, 6)
    : [];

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
      
      {/* 1. TOP POSITIONED REAL-TIME BORROWER SEARCH (Placed at very top before Live Activity Ledger) */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border-2 border-stone-300 shadow-sm space-y-2">
        <label className="block text-xs font-black uppercase tracking-wider text-stone-600">
          🔍 Search & Open Borrower Profile
        </label>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 text-stone-500" />
          <Input 
            placeholder="Type name (e.g. Om, Ramesh...) to view details or pay..." 
            className="pl-13 h-14 sm:h-16 rounded-2xl border-2 border-stone-300 focus:border-stone-900 bg-stone-50/70 text-base sm:text-xl font-bold shadow-inner text-stone-900"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
          />
          {quickSearch && (
            <button
              onClick={() => setQuickSearch('')}
              className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-stone-200 flex items-center justify-center text-stone-600 hover:bg-stone-300"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Real-time Autocomplete Dropdown */}
        {quickSearch.trim() && (
          <div className="mt-2 bg-white rounded-2xl shadow-xl border-2 border-stone-200 overflow-hidden divide-y divide-stone-100">
            {quickFilteredCustomers.map(c => {
              const activeL = c.loans.filter(l => l.status === 'active');
              const cInterest = activeL.reduce((sum, l) => sum + getLiveInterest(l), 0);
              return (
                <div 
                  key={c.id}
                  onClick={() => {
                    onSelectCustomer(c.id);
                    setQuickSearch('');
                  }}
                  className="p-4 hover:bg-stone-50 flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-stone-900 text-white flex items-center justify-center font-black shrink-0">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-black text-stone-900 text-base sm:text-lg truncate">{c.name}</div>
                      <div className="text-xs text-stone-500 font-bold">{c.phone}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-bold text-stone-400">Due Interest</div>
                      <div className="font-black text-emerald-700 text-base">{formatCurrency(cInterest)}</div>
                    </div>
                    <ArrowRight className="w-5 h-5 text-stone-400" />
                  </div>
                </div>
              );
            })}

            {quickFilteredCustomers.length === 0 && (
              <div className="p-6 text-center text-stone-400 font-bold text-sm">
                No borrowers matching "{quickSearch}"
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Top Welcome & Utility Bar (Live Active Ledger) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 sm:p-7 rounded-3xl border-2 border-stone-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-black uppercase tracking-widest text-stone-500">Live Active Ledger</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-stone-900 mt-0.5">
            Main Control Panel
          </h1>
          <p className="text-stone-500 font-bold text-xs sm:text-base mt-0.5">
            Today is {formatDate(new Date())}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => setShowWhatsAppReminders(!showWhatsAppReminders)}
            className="h-11 sm:h-12 px-4 rounded-2xl font-black text-xs sm:text-sm border-2 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 gap-2 shadow-sm"
          >
            <Send className="w-4 h-4 text-emerald-600" />
            {showWhatsAppReminders ? 'Hide WhatsApp Report' : 'WhatsApp Dues Report'}
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-11 sm:h-12 px-4 rounded-2xl font-black text-xs sm:text-sm border-2 border-stone-300 bg-white text-stone-700 hover:bg-stone-100 gap-1.5 shadow-sm"
            onClick={() => exportToCSV(customers, loans, transactions)}
          >
            <Download className="w-4 h-4" />
            Export CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-11 sm:h-12 px-3 rounded-2xl font-bold text-xs border-2 border-stone-200 text-red-500 hover:bg-red-50 hover:border-red-300"
            onClick={() => setClearingData(true)}
            title="Clean All Data (Careful)"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION: TWO HUGE PROMINENT PRIMARY ACTION BUTTONS (RECEIVE PRINCIPAL & RECEIVE INTEREST) */}
      {/* ========================================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-black uppercase tracking-widest text-stone-500">
            ⚡ Quick Payment Actions
          </span>
          <span className="text-xs font-bold text-stone-400">
            Tap to record payment immediately
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
          
          {/* 1. RECEIVE PRINCIPAL BUTTON - NEVER CROPPED, FULLY WRAPPED, HIGH CONTRAST */}
          <button
            type="button"
            onClick={() => handleOpenWorkflow('principal')}
            className="group relative overflow-hidden p-5 sm:p-7 lg:p-8 rounded-[2rem] sm:rounded-[2.5rem] bg-blue-800 hover:bg-blue-900 active:bg-blue-950 text-white shadow-xl shadow-blue-950/20 border-3 sm:border-4 border-blue-600/70 transition-all transform active:scale-[0.98] text-left flex items-center justify-between gap-3 sm:gap-4 cursor-pointer"
          >
            <div className="flex items-center gap-3.5 sm:gap-5 min-w-0 flex-1">
              <div className="w-14 h-14 sm:w-18 sm:h-18 lg:w-20 lg:h-20 rounded-2xl sm:rounded-3xl bg-white/20 flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition-transform">
                <IndianRupee className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] sm:text-xs font-black uppercase tracking-widest text-blue-200 block mb-1">
                  Principal Return
                </span>
                <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white leading-tight whitespace-normal break-words">
                  RECEIVE PRINCIPAL
                </h2>
                <p className="text-xs sm:text-sm text-blue-100 font-bold mt-1 whitespace-normal break-words">
                  Record principal return from borrower
                </p>
              </div>
            </div>

            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center text-white shrink-0 transition-colors">
              <ArrowRight className="w-5 h-5 sm:w-7 sm:h-7 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          {/* 2. RECEIVE INTEREST BUTTON - NEVER CROPPED, FULLY WRAPPED, HIGH CONTRAST */}
          <button
            type="button"
            onClick={() => handleOpenWorkflow('interest')}
            className="group relative overflow-hidden p-5 sm:p-7 lg:p-8 rounded-[2rem] sm:rounded-[2.5rem] bg-emerald-800 hover:bg-emerald-900 active:bg-emerald-950 text-white shadow-xl shadow-emerald-950/20 border-3 sm:border-4 border-emerald-600/70 transition-all transform active:scale-[0.98] text-left flex items-center justify-between gap-3 sm:gap-4 cursor-pointer"
          >
            <div className="flex items-center gap-3.5 sm:gap-5 min-w-0 flex-1">
              <div className="w-14 h-14 sm:w-18 sm:h-18 lg:w-20 lg:h-20 rounded-2xl sm:rounded-3xl bg-white/20 flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition-transform">
                <TrendingUp className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] sm:text-xs font-black uppercase tracking-widest text-emerald-200 block mb-1">
                  Monthly Interest
                </span>
                <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white leading-tight whitespace-normal break-words">
                  RECEIVE INTEREST
                </h2>
                <p className="text-xs sm:text-sm text-emerald-100 font-bold mt-1 whitespace-normal break-words">
                  Record monthly interest collection
                </p>
              </div>
            </div>

            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center text-white shrink-0 transition-colors">
              <ArrowRight className="w-5 h-5 sm:w-7 sm:h-7 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

        </div>
      </div>

      {/* Optional WhatsApp Daily Dues Panel */}
      {showWhatsAppReminders && (
        <div className="p-1 rounded-3xl border-2 border-emerald-300 bg-emerald-50/50">
          <InterestReminders 
            customers={customers} 
            onSelectCustomer={onSelectCustomer} 
          />
        </div>
      )}

      {/* High-Contrast Financial Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <StatCard 
          title="Total Principal Lent" 
          value={formatCurrency(totalPrincipal)} 
          icon={<IndianRupee className="w-7 h-7 text-blue-700" />}
          description="Total active principal lent out"
          onClick={() => setDrillDown('principal')}
          active={drillDown === 'principal'}
          accentColor="border-blue-200"
        />
        <StatCard 
          title="Accrued Interest Due" 
          value={formatCurrency(totalAccruedInterest)} 
          icon={<TrendingUp className="w-7 h-7 text-emerald-700" />}
          description="Total pending interest to collect"
          onClick={() => setDrillDown('interest')}
          active={drillDown === 'interest'}
          accentColor="border-emerald-200"
        />
        <StatCard 
          title="Active Borrowers" 
          value={activeCustomersCount.toString()} 
          icon={<Users className="w-7 h-7 text-stone-700" />}
          description="People with currently active loans"
          onClick={() => setDrillDown('customers')}
          active={drillDown === 'customers'}
          accentColor="border-stone-200"
        />
      </div>

      {/* ========================================================================= */}
      {/* SECTION 7, 8, 9, 10: REDESIGNED INTEREST PENDING SECTION */}
      {/* ========================================================================= */}
      <InterestPendingSection 
        customers={customers}
        onSelectCustomer={onSelectCustomer}
        onQuickReceiveInterest={(cId, lId) => handleOpenWorkflow('interest', cId, lId)}
        onQuickReceivePrincipal={(cId, lId) => handleOpenWorkflow('principal', cId, lId)}
      />

      {/* Drill Down Modal */}
      <Dialog open={!!drillDown} onOpenChange={(open) => !open && setDrillDown(null)}>
        <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full sm:h-auto sm:max-h-[85vh] sm:max-w-[600px] max-w-full max-h-screen flex flex-col p-0 overflow-hidden rounded-none sm:rounded-[2.5rem] border-none shadow-2xl z-50 ring-0">
          <div className="bg-stone-900 p-5 sm:p-8 text-white flex flex-col gap-3">
            <div className="flex items-center gap-3 sm:hidden border-b border-stone-800 pb-2">
              <Button
                variant="ghost"
                onClick={() => setDrillDown(null)}
                className="text-stone-400 hover:text-white p-0 h-8 w-8 rounded-lg"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <span className="font-black text-xs uppercase tracking-widest text-stone-400">Back</span>
            </div>
            <DialogHeader>
              <DialogTitle className="text-xl sm:text-2xl font-black">
                {drillDown === 'principal' ? 'Principal Breakdown' : 
                 drillDown === 'interest' ? 'Interest Breakdown' : 'Active Borrowers'}
              </DialogTitle>
            </DialogHeader>
          </div>
          <ScrollArea className="flex-1 p-4 sm:p-6 bg-stone-50">
            <div className="space-y-3 sm:space-y-4">
              {getDrillDownData().map(c => (
                <div 
                  key={c.id} 
                  className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border-2 border-stone-200 flex items-center justify-between cursor-pointer hover:border-stone-900 transition-all shadow-sm"
                  onClick={() => {
                    onSelectCustomer(c.id);
                    setDrillDown(null);
                  }}
                >
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 bg-stone-100 rounded-2xl flex items-center justify-center font-black text-stone-700 text-base sm:text-lg">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-black text-stone-900 text-base sm:text-lg">{c.name}</div>
                      <div className="text-xs text-stone-400 font-bold">{c.phone}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-stone-900 text-base sm:text-xl">
                      {drillDown === 'principal' ? formatCurrency(c.totalPrincipal) : 
                       drillDown === 'interest' ? formatCurrency(c.loans.reduce((sum, l) => sum + getLiveInterest(l), 0)) : 
                       `${c.loans.length} Loans`}
                    </div>
                    <div className="text-[10px] text-stone-400 uppercase font-black tracking-widest">
                      {drillDown === 'principal' ? 'Principal' : drillDown === 'interest' ? 'Interest' : 'Active'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Confirmation for Cleared Data */}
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

      {/* Instant Payment Workflow Modal */}
      <ReceivePaymentWorkflow
        open={workflowOpen}
        onOpenChange={setWorkflowOpen}
        initialType={workflowType}
        customers={customers}
        loans={loans}
        transactions={transactions}
        preselectedCustomerId={workflowCustomerId}
        preselectedLoanId={workflowLoanId}
        onPaymentSuccess={(cId) => {
          // Keep fresh
        }}
      />

    </div>
  );
}

function StatCard({ 
  title, 
  value, 
  icon, 
  description, 
  onClick, 
  active,
  accentColor 
}: { 
  title: string; 
  value: string; 
  icon: React.ReactNode; 
  description: string; 
  onClick: () => void; 
  active: boolean;
  accentColor?: string;
}) {
  return (
    <Card 
      className={`border-2 ${accentColor || 'border-stone-200'} shadow-sm cursor-pointer transition-all hover:shadow-md rounded-[2rem] overflow-hidden active:scale-95 ${active ? 'ring-4 ring-stone-900 bg-stone-50' : 'bg-white'}`}
      onClick={onClick}
    >
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 p-5 sm:p-6">
        <CardTitle className="text-xs sm:text-sm font-black text-stone-400 uppercase tracking-widest">{title}</CardTitle>
        <div className="p-3 rounded-2xl bg-stone-50 border border-stone-100">
          {icon}
        </div>
      </CardHeader>
      <CardContent className="p-5 sm:p-6 pt-0">
        <div className="text-2xl sm:text-4xl font-black text-stone-900">{value}</div>
        <p className="text-xs sm:text-sm text-stone-400 mt-1 font-bold truncate">{description}</p>
      </CardContent>
    </Card>
  );
}
