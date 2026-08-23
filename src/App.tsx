import React, { useState, useEffect } from 'react';
import { auth, db } from './lib/firebase';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut, User } from 'firebase/auth';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { Customer, Loan, Transaction, CustomerWithLoans } from './types';
import { isFirebaseConfigValid } from './lib/firebase';
import { Dashboard } from './components/Dashboard';
import { CustomerList } from './components/CustomerList';
import { CustomerDetail } from './components/CustomerDetail';
import { InterestPendingSection } from './components/InterestPendingSection';
import { InterestReminders } from './components/InterestReminders';
import { TransactionHistory } from './components/TransactionHistory';
import { Button } from './components/ui/button';
import { 
  LogIn, 
  LogOut, 
  Home, 
  Users, 
  Clock, 
  History as HistoryIcon, 
  PlusCircle, 
  Calendar as CalendarIcon, 
  Calculator,
  Send
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AddCustomerDialog } from './components/AddCustomerDialog';
import { LoanCalendar } from './components/LoanCalendar';
import { LoanCalculator } from './components/LoanCalculator';
import { AIAssistant } from './components/AIAssistant';
import { ReceivePaymentWorkflow } from './components/ReceivePaymentWorkflow';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'home' | 'customers' | 'pending' | 'history' | 'calendar'>('home');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [showCalculator, setShowCalculator] = useState(false);

  // Workflow Dialog State accessible globally
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [workflowType, setWorkflowType] = useState<'interest' | 'principal'>('interest');
  const [workflowCustomerId, setWorkflowCustomerId] = useState<string | null>(null);
  const [workflowLoanId, setWorkflowLoanId] = useState<string | null>(null);

  const openPaymentWorkflow = (type: 'interest' | 'principal', customerId?: string, loanId?: string) => {
    setWorkflowType(type);
    setWorkflowCustomerId(customerId || null);
    setWorkflowLoanId(loanId || null);
    setWorkflowOpen(true);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Protect and preserve existing database subscriptions without any mutation
  useEffect(() => {
    if (!user) return;

    const qCustomers = query(collection(db, 'customers'), orderBy('name'));
    const unsubCustomers = onSnapshot(qCustomers, (snapshot) => {
      setCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer)));
    });

    const unsubLoans = onSnapshot(collection(db, 'loans'), (snapshot) => {
      setLoans(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Loan)));
    });

    const qTransactions = query(collection(db, 'transactions'), orderBy('date', 'desc'));
    const unsubTransactions = onSnapshot(qTransactions, (snapshot) => {
      setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction)));
    });

    return () => {
      unsubCustomers();
      unsubLoans();
      unsubTransactions();
    };
  }, [user]);

  const login = () => signInWithPopup(auth, new GoogleAuthProvider());
  const logout = () => signOut(auth);

  if (!isFirebaseConfigValid) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-stone-50 p-6 text-center">
        <div className="max-w-md w-full bg-white p-10 rounded-[3rem] shadow-2xl shadow-stone-200 border border-stone-100">
          <div className="w-20 h-20 bg-amber-100 rounded-3xl flex items-center justify-center mx-auto mb-8">
            <PlusCircle className="text-amber-600 w-10 h-10 rotate-45" />
          </div>
          <h1 className="text-3xl font-black text-stone-900 mb-4">Configuration Required</h1>
          <p className="text-stone-500 mb-8 leading-relaxed">
            Please add your <b>Firebase Environment Variables</b> to connect to your live database.
          </p>
          <Button 
            onClick={() => window.location.reload()} 
            className="w-full h-14 rounded-2xl bg-stone-900 text-white font-bold text-lg"
          >
            Refresh App
          </Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-stone-50">
        <div className="animate-pulse text-stone-600 font-black text-xl">Loading Loan Ledger...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-stone-50 p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white p-8 sm:p-10 rounded-3xl shadow-xl border-2 border-stone-200 text-center space-y-6"
        >
          <div className="w-20 h-20 bg-stone-900 text-white rounded-3xl flex items-center justify-center mx-auto">
            <PlusCircle className="w-10 h-10" />
          </div>
          <div>
            <h1 className="text-3xl font-black text-stone-900">Loan Ledger</h1>
            <p className="text-stone-500 font-bold mt-1 text-sm sm:text-base">
              Simple, senior-friendly loan and interest management
            </p>
          </div>
          
          <Button onClick={login} className="w-full h-16 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-black text-xl shadow-lg gap-3">
            <LogIn className="w-6 h-6" />
            Sign in with Google
          </Button>
          
          <p className="text-xs text-stone-400 font-semibold">
            All your borrower data, loans, and payments remain safe and encrypted.
          </p>
        </motion.div>
      </div>
    );
  }

  const customersWithLoans: CustomerWithLoans[] = customers.map(customer => {
    const customerLoans = loans.filter(l => l.customerId === customer.id);
    return {
      ...customer,
      loans: customerLoans,
      totalPrincipal: customerLoans.reduce((sum, l) => sum + l.currentPrincipal, 0),
      totalAccruedInterest: customerLoans.reduce((sum, l) => sum + (l.accruedInterest || 0), 0),
    };
  });

  const selectedCustomer = customersWithLoans.find(c => c.id === selectedCustomerId);

  return (
    <div className="min-h-screen bg-stone-50 pb-28 md:pb-8 md:pl-72">
      
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex flex-col fixed left-0 top-0 bottom-0 w-72 bg-white border-r-2 border-stone-200 p-6 z-40">
        <div className="flex items-center gap-3 mb-8 px-2">
          <div className="w-11 h-11 bg-stone-900 rounded-2xl flex items-center justify-center text-white shadow-md">
            <PlusCircle className="w-6 h-6" />
          </div>
          <div>
            <span className="font-black text-2xl text-stone-900 leading-none block">Loan Ledger</span>
            <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mt-1 block">Live Connected</span>
          </div>
        </div>

        {/* 2 Quick Action Buttons inside Sidebar for high accessibility */}
        <div className="space-y-2 mb-6">
          <button
            type="button"
            onClick={() => openPaymentWorkflow('principal')}
            className="w-full py-3.5 px-4 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white font-black text-sm flex items-center justify-between shadow-md transition-all active:scale-[0.98]"
          >
            <span>RECEIVE PRINCIPAL</span>
            <span className="text-xs bg-white/20 px-2 py-0.5 rounded-lg">Pay</span>
          </button>
          
          <button
            type="button"
            onClick={() => openPaymentWorkflow('interest')}
            className="w-full py-3.5 px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm flex items-center justify-between shadow-md transition-all active:scale-[0.98]"
          >
            <span>RECEIVE INTEREST</span>
            <span className="text-xs bg-white/20 px-2 py-0.5 rounded-lg">Collect</span>
          </button>
        </div>

        {/* Clean Navigation Tabs */}
        <nav className="flex-1 space-y-2">
          <NavButton 
            active={view === 'home'} 
            onClick={() => { setView('home'); setSelectedCustomerId(null); }}
            icon={<Home className="w-6 h-6" />}
            label="Home Control"
          />
          <NavButton 
            active={view === 'customers'} 
            onClick={() => { setView('customers'); setSelectedCustomerId(null); }}
            icon={<Users className="w-6 h-6" />}
            label="Borrowers"
          />
          <NavButton 
            active={view === 'pending'} 
            onClick={() => { setView('pending'); setSelectedCustomerId(null); }}
            icon={<Clock className="w-6 h-6" />}
            label="Pending Interest"
          />
          <NavButton 
            active={view === 'history'} 
            onClick={() => { setView('history'); setSelectedCustomerId(null); }}
            icon={<HistoryIcon className="w-6 h-6" />}
            label="Payment History"
          />
          <NavButton 
            active={view === 'calendar'} 
            onClick={() => { setView('calendar'); setSelectedCustomerId(null); }}
            icon={<CalendarIcon className="w-6 h-6" />}
            label="Anniversaries"
          />
          <button 
            onClick={() => setShowCalculator(true)}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-stone-600 hover:bg-stone-100 font-bold transition-all"
          >
            <Calculator className="w-6 h-6 text-stone-500" />
            <span className="text-base font-bold">Loan Calculator</span>
          </button>
        </nav>

        {/* User profile & logout */}
        <div className="pt-4 border-t-2 border-stone-100">
          <div className="flex items-center gap-3 mb-3 px-2">
            <img src={user.photoURL || ''} className="w-9 h-9 rounded-full border-2 border-stone-300" referrerPolicy="no-referrer" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black text-stone-900 truncate">{user.displayName || 'Administrator'}</p>
              <p className="text-xs text-stone-400 truncate">{user.email}</p>
            </div>
          </div>
          <Button variant="ghost" onClick={logout} className="w-full justify-start text-stone-500 hover:text-red-600 hover:bg-red-50 gap-2 font-bold rounded-xl">
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 bg-white/95 backdrop-blur-md border-b-2 border-stone-200 z-40 px-5 h-18 flex items-center justify-between shadow-sm">
        <div>
          <div className="font-black text-2xl text-stone-900 leading-none">Loan Ledger</div>
          <div className="flex items-center gap-1.5 mt-1">
            <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            <span className="text-[10px] font-black text-stone-500 uppercase tracking-widest">Live Sync</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button 
            onClick={() => setShowCalculator(true)}
            className="p-2.5 rounded-xl bg-stone-100 text-stone-700 font-bold"
            title="Calculator"
          >
            <Calculator className="w-5 h-5" />
          </button>
          <img src={user.photoURL || ''} className="w-8 h-8 rounded-full border border-stone-300" referrerPolicy="no-referrer" />
        </div>
      </header>

      {/* Bottom Nav - Mobile (Large & Senior Friendly) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xl border-t-2 border-stone-200 flex justify-around items-center h-22 px-2 z-50 shadow-2xl">
        <MobileNavButton 
          active={view === 'home'} 
          onClick={() => { setView('home'); setSelectedCustomerId(null); }}
          icon={<Home className="w-7 h-7" />}
          label="Home"
        />
        <MobileNavButton 
          active={view === 'customers'} 
          onClick={() => { setView('customers'); setSelectedCustomerId(null); }}
          icon={<Users className="w-7 h-7" />}
          label="Borrowers"
        />
        
        {/* Center Quick Receive Button */}
        <div className="relative -top-4">
          <button 
            onClick={() => openPaymentWorkflow('interest')}
            className="w-16 h-16 bg-emerald-700 text-white rounded-3xl shadow-xl shadow-emerald-700/30 flex flex-col items-center justify-center transition-transform active:scale-90 border-4 border-white"
            title="Receive Payment"
          >
            <PlusCircle className="w-8 h-8" />
            <span className="text-[9px] font-black uppercase">Pay</span>
          </button>
        </div>

        <MobileNavButton 
          active={view === 'pending'} 
          onClick={() => { setView('pending'); setSelectedCustomerId(null); }}
          icon={<Clock className="w-7 h-7" />}
          label="Pending"
        />
        <MobileNavButton 
          active={view === 'history'} 
          onClick={() => { setView('history'); setSelectedCustomerId(null); }}
          icon={<HistoryIcon className="w-7 h-7" />}
          label="History"
        />
      </nav>

      {/* Main Content Area */}
      <main className="p-4 sm:p-6 md:p-8 pb-36 sm:pb-36 md:pb-12 max-w-6xl mx-auto">
        <AnimatePresence mode="wait">
          
          {/* 1. HOME VIEW */}
          {view === 'home' && (
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <Dashboard 
                customers={customersWithLoans} 
                loans={loans} 
                transactions={transactions} 
                onSelectCustomer={setSelectedCustomerId}
              />
            </motion.div>
          )}

          {/* 2. BORROWERS DIRECTORY VIEW */}
          {view === 'customers' && (
            <motion.div
              key="customers"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <CustomerList 
                customers={customersWithLoans} 
                onSelectCustomer={setSelectedCustomerId}
              />
            </motion.div>
          )}

          {/* 3. DEDICATED PENDING INTEREST VIEW */}
          {view === 'pending' && (
            <motion.div
              key="pending"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-6 rounded-3xl border-2 border-stone-200 shadow-sm">
                <div>
                  <h2 className="text-2xl sm:text-4xl font-black text-stone-900">
                    Interest Pending Overview
                  </h2>
                  <p className="text-stone-500 font-bold text-sm sm:text-base mt-0.5">
                    Real-time list of borrowers with unpaid interest
                  </p>
                </div>
              </div>

              {/* WhatsApp Summary Generator for Mr. Vishwanath */}
              <div className="border-2 border-emerald-300 rounded-3xl overflow-hidden shadow-sm">
                <InterestReminders
                  customers={customersWithLoans}
                  onSelectCustomer={setSelectedCustomerId}
                />
              </div>

              {/* Cards List */}
              <InterestPendingSection 
                customers={customersWithLoans}
                onSelectCustomer={setSelectedCustomerId}
                onQuickReceiveInterest={(cId, lId) => openPaymentWorkflow('interest', cId, lId)}
                onQuickReceivePrincipal={(cId, lId) => openPaymentWorkflow('principal', cId, lId)}
              />
            </motion.div>
          )}

          {/* 4. DEDICATED HISTORY VIEW */}
          {view === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <TransactionHistory 
                transactions={transactions}
                customers={customersWithLoans}
                onSelectCustomer={setSelectedCustomerId}
              />
            </motion.div>
          )}

          {/* 5. LOAN CALENDAR VIEW */}
          {view === 'calendar' && (
            <motion.div
              key="calendar"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <LoanCalendar 
                customers={customersWithLoans} 
                onSelectCustomer={setSelectedCustomerId}
              />
            </motion.div>
          )}

        </AnimatePresence>

        {/* Selected Borrower Profile Dialog */}
        {selectedCustomer && (
          <CustomerDetail 
            customer={selectedCustomer} 
            onClose={() => setSelectedCustomerId(null)} 
          />
        )}

        {/* Global Loan Calculator */}
        <LoanCalculator 
          open={showCalculator} 
          onOpenChange={setShowCalculator} 
        />

        {/* Global Receive Payment Workflow */}
        <ReceivePaymentWorkflow
          open={workflowOpen}
          onOpenChange={setWorkflowOpen}
          initialType={workflowType}
          customers={customersWithLoans}
          loans={loans}
          transactions={transactions}
          preselectedCustomerId={workflowCustomerId}
          preselectedLoanId={workflowLoanId}
          onPaymentSuccess={() => {
            // Live Firestore subscription automatically updates everything
          }}
        />

      </main>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl font-black text-base transition-all ${
        active 
          ? 'bg-stone-900 text-white shadow-lg shadow-stone-900/10' 
          : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function MobileNavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 flex-1 h-full transition-all ${
        active ? 'text-stone-900 font-black' : 'text-stone-400 font-bold'
      }`}
    >
      <div className={`p-2 rounded-2xl transition-all ${active ? 'bg-stone-100 text-stone-900' : ''}`}>
        {icon}
      </div>
      <span className="text-[11px] uppercase tracking-wider">{label}</span>
    </button>
  );
}
