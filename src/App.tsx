import React, { useState, useEffect } from 'react';
import { auth, db } from './lib/firebase';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut, User } from 'firebase/auth';
import { collection, onSnapshot, query, orderBy, doc, updateDoc, increment, Timestamp } from 'firebase/firestore';
import { Customer, Loan, Transaction, CustomerWithLoans } from './types';
import { calculateAccruedInterest } from './lib/loanUtils';
import { isFirebaseConfigValid } from './lib/firebase';
import { Dashboard } from './components/Dashboard';
import { CustomerList } from './components/CustomerList';
import { CustomerDetail } from './components/CustomerDetail';
import { Button } from './components/ui/button';
import { LogIn, LogOut, LayoutDashboard, Users, PlusCircle, Calendar as CalendarIcon, IndianRupee } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AddCustomerDialog } from './components/AddCustomerDialog';
import { LoanCalendar } from './components/LoanCalendar';
import { LoanCalculator } from './components/LoanCalculator';
import { AIAssistant } from './components/AIAssistant';
import { Calculator } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'dashboard' | 'customers' | 'calendar'>('dashboard');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [showCalculator, setShowCalculator] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    const qCustomers = query(collection(db, 'customers'), orderBy('name'));
    const unsubCustomers = onSnapshot(qCustomers, (snapshot) => {
      setCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer)));
    });

    const unsubLoans = onSnapshot(collection(db, 'loans'), (snapshot) => {
      setLoans(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Loan)));
    });

    const unsubTransactions = onSnapshot(collection(db, 'transactions'), (snapshot) => {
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
            Your application is live, but it's not connected to your database yet. 
            Please add your <b>Firebase Environment Variables</b> in the Vercel dashboard.
          </p>
          <div className="bg-stone-50 p-4 rounded-2xl text-left text-xs font-mono text-stone-600 mb-8 overflow-auto">
            VITE_FIREBASE_API_KEY<br/>
            VITE_FIREBASE_PROJECT_ID<br/>
            ... and others
          </div>
          <Button 
            onClick={() => window.location.reload()} 
            className="w-full h-14 rounded-2xl bg-stone-900 text-white font-bold"
          >
            I've added them, Refresh
          </Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-stone-50">
        <div className="animate-pulse text-stone-400 font-medium text-lg">Loading Loan Ledger...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-stone-50 p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white p-8 rounded-3xl shadow-xl shadow-stone-200/50 border border-stone-100 text-center"
        >
          <div className="w-16 h-16 bg-stone-900 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <PlusCircle className="text-white w-8 h-8" />
          </div>
          <h1 className="text-3xl font-bold text-stone-900 mb-2">Loan Ledger</h1>
          <p className="text-stone-500 mb-8">Securely manage your loans and interest collections with ease.</p>
          <Button onClick={login} className="w-full h-12 rounded-xl bg-stone-900 hover:bg-stone-800 text-white gap-2 text-lg">
            <LogIn className="w-5 h-5" />
            Sign in with Google
          </Button>
          <p className="mt-6 text-xs text-stone-400">
            Only authorized administrators can manage data.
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
      totalAccruedInterest: customerLoans.reduce((sum, l) => sum + l.accruedInterest, 0),
    };
  });

  const selectedCustomer = customersWithLoans.find(c => c.id === selectedCustomerId);

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-0 md:pl-64">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex flex-col fixed left-0 top-0 bottom-0 w-64 bg-white border-r border-stone-200 p-6">
        <div className="flex items-center gap-3 mb-10 px-2">
          <div className="w-8 h-8 bg-stone-900 rounded-lg flex items-center justify-center">
            <PlusCircle className="text-white w-5 h-5" />
          </div>
          <span className="font-bold text-xl text-stone-900">Loan Ledger</span>
        </div>

        <nav className="flex-1 space-y-2">
          <NavButton 
            active={view === 'dashboard'} 
            onClick={() => setView('dashboard')}
            icon={<LayoutDashboard className="w-5 h-5" />}
            label="Dashboard"
          />
          <NavButton 
            active={view === 'customers'} 
            onClick={() => setView('customers')}
            icon={<Users className="w-5 h-5" />}
            label="Customers"
          />
          <NavButton 
            active={view === 'calendar'} 
            onClick={() => setView('calendar')}
            icon={<CalendarIcon className="w-5 h-5" />}
            label="Calendar"
          />
          <NavButton 
            active={false} 
            onClick={() => setShowCalculator(true)}
            icon={<Calculator className="w-5 h-5" />}
            label="Calculator"
          />
        </nav>

        <div className="pt-6 border-t border-stone-100">
          <div className="flex items-center gap-3 mb-4 px-2">
            <img src={user.photoURL || ''} className="w-8 h-8 rounded-full border border-stone-200" referrerPolicy="no-referrer" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-stone-900 truncate">{user.displayName}</p>
              <p className="text-xs text-stone-500 truncate">{user.email}</p>
            </div>
          </div>
          <Button variant="ghost" onClick={logout} className="w-full justify-start text-stone-500 hover:text-red-600 hover:bg-red-50 gap-2">
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Bottom Nav - Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-xl border-t border-stone-100 flex justify-around items-center h-20 px-4 z-50 pb-safe">
        <MobileNavButton 
          active={view === 'dashboard'} 
          onClick={() => { setView('dashboard'); setSelectedCustomerId(null); }}
          icon={<LayoutDashboard className="w-6 h-6" />}
          label="Home"
        />
        <MobileNavButton 
          active={view === 'customers'} 
          onClick={() => { setView('customers'); setSelectedCustomerId(null); }}
          icon={<Users className="w-6 h-6" />}
          label="Ledger"
        />
        
        <div className="relative -top-6">
          <AddCustomerDialog>
            <button className="w-14 h-14 bg-stone-900 text-white rounded-2xl shadow-2xl shadow-stone-400 flex items-center justify-center transition-transform active:scale-90">
              <PlusCircle className="w-8 h-8" />
            </button>
          </AddCustomerDialog>
        </div>

        <MobileNavButton 
          active={view === 'calendar'} 
          onClick={() => { setView('calendar'); setSelectedCustomerId(null); }}
          icon={<CalendarIcon className="w-6 h-6" />}
          label="Dates"
        />
        <button 
          onClick={() => setShowCalculator(true)}
          className="flex flex-col items-center justify-center gap-1 text-stone-400"
        >
          <div className={`p-2 rounded-xl ${showCalculator ? 'bg-stone-100 text-stone-900' : ''}`}>
            <Calculator className="w-6 h-6" />
          </div>
          <span className="text-[10px] font-black uppercase tracking-widest">Calc</span>
        </button>
      </nav>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 bg-white/80 backdrop-blur-md border-b border-stone-100 z-40 px-6 h-16 flex items-center justify-between">
        <div className="flex flex-col">
          <div className="font-black text-xl text-stone-900 leading-none">Loan Ledger</div>
          <div className="flex items-center gap-1 mt-1">
            <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
            <span className="text-[10px] font-black text-stone-400 uppercase tracking-widest">Live Sync</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <img src={user.photoURL || ''} className="w-8 h-8 rounded-full border border-stone-200" referrerPolicy="no-referrer" />
        </div>
      </header>

      {/* Main Content */}
      <main className="p-4 md:p-8 max-w-6xl mx-auto">
        <AnimatePresence mode="wait">
          {view === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-6"
            >
              <Dashboard 
                customers={customersWithLoans} 
                loans={loans} 
                transactions={transactions} 
                onSelectCustomer={setSelectedCustomerId}
              />
              <div className="mt-8 border-t border-stone-200/60 pt-8" id="ai-insights-section">
                <AIAssistant 
                  customers={customersWithLoans} 
                  loans={loans} 
                  transactions={transactions} 
                />
              </div>
            </motion.div>
          )}
          {view === 'customers' && (
            <motion.div
              key="customers"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
            >
              <CustomerList 
                customers={customersWithLoans} 
                onSelectCustomer={setSelectedCustomerId}
              />
            </motion.div>
          )}
          {view === 'calendar' && (
            <motion.div
              key="calendar"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
            >
              <LoanCalendar 
                customers={customersWithLoans} 
                onSelectCustomer={setSelectedCustomerId}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {selectedCustomer && (
          <CustomerDetail 
            customer={selectedCustomer} 
            onClose={() => setSelectedCustomerId(null)} 
          />
        )}

        <LoanCalculator 
          open={showCalculator} 
          onOpenChange={setShowCalculator} 
        />
      </main>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
        active 
          ? 'bg-stone-900 text-white shadow-lg shadow-stone-200' 
          : 'text-stone-500 hover:bg-stone-100 hover:text-stone-900'
      }`}
    >
      {icon}
      <span className="font-medium">{label}</span>
    </button>
  );
}

function MobileNavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 flex-1 h-full transition-all ${
        active ? 'text-stone-900' : 'text-stone-400'
      }`}
    >
      <div className={`p-2 rounded-xl transition-all ${active ? 'bg-stone-100' : ''}`}>
        {icon}
      </div>
      <span className="text-[10px] font-black uppercase tracking-widest">{label}</span>
    </button>
  );
}
