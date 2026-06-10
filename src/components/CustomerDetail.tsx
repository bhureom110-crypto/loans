import React, { useState, useEffect } from 'react';
import { CustomerWithLoans, Loan, Transaction } from '../types';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { formatCurrency, calculateAccruedInterest, formatDate, calculateTotalDue, getLiveInterest } from '../lib/loanUtils';
import { Phone, MapPin, Plus, History, IndianRupee, TrendingUp, ArrowRight, Edit, CheckCircle2, Trash2, ArrowLeft } from 'lucide-react';
import { addMonths, differenceInDays } from 'date-fns';
import { AddLoanDialog } from './AddLoanDialog';
import { AddTransactionDialog } from './AddTransactionDialog';
import { EditLoanDialog } from './EditLoanDialog';
import { EditCustomerDialog } from './EditCustomerDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { collection, query, where, onSnapshot, orderBy, doc, updateDoc, serverTimestamp, addDoc, deleteDoc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ScrollArea } from './ui/scroll-area';

interface CustomerDetailProps {
  customer: CustomerWithLoans;
  onClose: () => void;
}

export function CustomerDetail({ customer, onClose }: CustomerDetailProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activeTab, setActiveTab] = useState('loans');
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [settlingLoan, setSettlingLoan] = useState<Loan | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState(false);
  const [deletingLoan, setDeletingLoan] = useState<Loan | null>(null);

  useEffect(() => {
    const loanIds = customer.loans.map(l => l.id);
    if (loanIds.length === 0) {
      setTransactions([]);
      return;
    }

    const q = query(
      collection(db, 'transactions'),
      where('loanId', 'in', loanIds),
      orderBy('date', 'desc')
    );

    const unsub = onSnapshot(q, (snapshot) => {
      setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction)));
    });

    return unsub;
  }, [customer.loans]);

  const handleFinalSettlement = async (loan: Loan) => {
    const totalInterest = getLiveInterest(loan, true);
    const totalDue = loan.currentPrincipal + totalInterest;

    try {
      console.log('Starting final settlement for loan:', loan.id);
      // 1. Record final transaction
      await addDoc(collection(db, 'transactions'), {
        loanId: loan.id,
        amount: totalDue,
        type: 'final',
        date: serverTimestamp(),
        notes: 'Final Settlement',
      });

      // 2. Close the loan
      const loanRef = doc(db, 'loans', loan.id);
      await updateDoc(loanRef, {
        status: 'closed',
        currentPrincipal: 0,
        accruedInterest: 0,
        closedAt: serverTimestamp(),
      });
      console.log('Final settlement complete');
      setSettlingLoan(null);
    } catch (error) {
      console.error('Error in final settlement:', error);
      alert('Failed to finalize settlement. Please try again.');
    }
  };

  const handleDeleteCustomer = async () => {
    try {
      const batch = writeBatch(db);
      
      // 1. Delete all transactions for this customer's loans
      const loanIds = customer.loans.map(l => l.id);
      if (loanIds.length > 0) {
        const q = query(collection(db, 'transactions'), where('loanId', 'in', loanIds));
        const txSnap = await getDocs(q);
        txSnap.forEach(d => batch.delete(d.ref));
        
        // 2. Delete all loans
        customer.loans.forEach(l => batch.delete(doc(db, 'loans', l.id)));
      }
      
      // 3. Delete customer
      batch.delete(doc(db, 'customers', customer.id));
      
      await batch.commit();
      onClose();
    } catch (error) {
      console.error('Error deleting customer:', error);
    }
  };

  const handleDeleteLoan = async (loan: Loan) => {
    try {
      const batch = writeBatch(db);
      
      // 1. Delete transactions
      const q = query(collection(db, 'transactions'), where('loanId', '==', loan.id));
      const txSnap = await getDocs(q);
      txSnap.forEach(d => batch.delete(d.ref));
      
      // 2. Delete loan
      batch.delete(doc(db, 'loans', loan.id));
      
      await batch.commit();
      setDeletingLoan(null);
    } catch (error) {
      console.error('Error deleting loan:', error);
    }
  };

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full sm:h-auto sm:max-h-[95vh] sm:max-w-[800px] max-w-full max-h-screen flex flex-col p-0 overflow-hidden rounded-none sm:rounded-[2.5rem] border-none shadow-2xl z-50 ring-0">
        <div className="bg-stone-900 p-5 sm:p-10 text-white relative">
          {/* Elegant Back Button for Mobile View */}
          <div className="flex items-center gap-3 sm:hidden mb-4 border-b border-stone-800 pb-3">
            <Button
              variant="ghost"
              onClick={onClose}
              className="text-stone-400 hover:text-white p-0 h-9 w-9 rounded-lg hover:bg-stone-850"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <span className="font-black text-xs uppercase tracking-widest text-stone-400">Customer Details</span>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 sm:gap-4 mb-2">
                <h2 className="text-2xl xs:text-3xl sm:text-4xl font-black truncate">{customer.name}</h2>
                <div className="flex gap-1.5 sm:gap-2 shrink-0">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setEditingCustomer(true)}
                    className="text-stone-400 hover:text-white hover:bg-stone-805 h-8 w-8 sm:h-10 sm:w-10 p-0 rounded-lg sm:rounded-xl"
                  >
                    <Edit className="w-4 h-4 sm:w-5 sm:h-5" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setDeletingCustomer(true)}
                    className="text-stone-400 hover:text-red-500 hover:bg-red-500/10 h-8 w-8 sm:h-10 sm:w-10 p-0 rounded-lg sm:rounded-xl"
                  >
                    <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs sm:text-base text-stone-400 font-medium">
                <span className="flex items-center gap-1.5"><Phone className="w-4 h-4 sm:w-5 sm:h-5" /> {customer.phone}</span>
                {customer.address && <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4 sm:w-5 sm:h-5" /> {customer.address}</span>}
              </div>
            </div>
            
            <div className="flex sm:flex-col justify-between sm:justify-start items-center sm:items-end w-full sm:w-auto pt-3 sm:pt-0 border-t border-stone-800 sm:border-none">
              <div className="text-[10px] sm:text-sm text-stone-400 uppercase font-bold tracking-[0.2em] sm:order-2 sm:mt-1">Active Principal</div>
              <div className="text-xl xs:text-2xl sm:text-3xl font-black text-white sm:order-1">{formatCurrency(customer.loans.reduce((sum, l) => sum + l.currentPrincipal, 0))}</div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col bg-stone-50">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
            <div className="px-5 sm:px-10 pt-4 bg-white border-b border-stone-200">
              <TabsList className="bg-transparent gap-6 sm:gap-10 h-12 sm:h-14 p-0">
                <TabsTrigger value="loans" className="rounded-none border-b-4 border-transparent data-[state=active]:border-stone-900 data-[state=active]:bg-transparent px-0 text-stone-400 data-[state=active]:text-stone-900 font-black text-sm sm:text-lg">
                  Active Loans
                </TabsTrigger>
                <TabsTrigger value="history" className="rounded-none border-b-4 border-transparent data-[state=active]:border-stone-900 data-[state=active]:bg-transparent px-0 text-stone-400 data-[state=active]:text-stone-900 font-black text-sm sm:text-lg">
                  History
                </TabsTrigger>
              </TabsList>
            </div>

            <ScrollArea className="flex-1 p-4 sm:p-10">
              <TabsContent value="loans" className="m-0 space-y-6 sm:space-y-8">
                <div className="flex justify-between items-center">
                  <h3 className="font-black text-lg sm:text-2xl text-stone-900">Active Loans</h3>
                  <AddLoanDialog customerId={customer.id}>
                    <Button className="rounded-xl sm:rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-bold px-4 sm:px-6 h-10 sm:h-12 gap-2 text-sm sm:text-base">
                      <Plus className="w-4 h-4 sm:w-5 sm:h-5" /> New Loan
                    </Button>
                  </AddLoanDialog>
                </div>

                {customer.loans.filter(l => l.status === 'active').map(loan => (
                  <div key={loan.id}>
                    <LoanCard 
                      loan={loan} 
                      onEdit={() => setEditingLoan(loan)}
                      onFinal={() => setSettlingLoan(loan)}
                      onDelete={() => setDeletingLoan(loan)}
                    />
                  </div>
                ))}

                {customer.loans.filter(l => l.status === 'active').length === 0 && (
                  <div className="text-center py-16 sm:py-20 bg-white rounded-[1.5rem] sm:rounded-[2rem] border-2 border-dashed border-stone-200">
                    <p className="text-stone-400 font-bold text-base sm:text-lg">No active loans for this customer.</p>
                  </div>
                )}

                {customer.loans.filter(l => l.status === 'closed').length > 0 && (
                  <div className="pt-8 sm:pt-10 border-t border-stone-200">
                    <h3 className="font-black text-lg sm:text-xl text-stone-400 mb-4 sm:mb-6 uppercase tracking-widest">Closed Loans</h3>
                    <div className="space-y-4 opacity-60">
                      {customer.loans.filter(l => l.status === 'closed').map(loan => (
                        <div key={loan.id} className="bg-white p-4 sm:p-6 rounded-[1.25rem] sm:rounded-3xl border border-stone-100 flex items-center justify-between">
                          <div>
                            <div className="font-black text-sm sm:text-base text-stone-900">Settled Loan</div>
                            <div className="text-xs sm:text-sm text-stone-400 font-bold">Closed on {formatDate(loan.closedAt?.toDate())}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm sm:text-xl font-black text-stone-900">{formatCurrency(loan.principalAmount)}</div>
                            <div className="text-[8px] sm:text-[10px] text-stone-400 uppercase font-bold tracking-widest">Original Principal</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="history" className="m-0 space-y-3 sm:space-y-4">
                <h3 className="font-black text-lg sm:text-2xl text-stone-900 mb-4 sm:mb-6">Recent Transactions</h3>
                {transactions.map(tx => (
                  <div key={tx.id} className="bg-white p-4 sm:p-6 rounded-[1.5rem] sm:rounded-3xl border border-stone-100 flex items-center justify-between shadow-sm">
                    <div className="flex items-center gap-3 sm:gap-5">
                      <div className={`w-10 h-10 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${
                        tx.type === 'principal' ? 'bg-blue-50 text-blue-600' : 
                        tx.type === 'final' ? 'bg-stone-900 text-white' : 'bg-green-50 text-green-600'
                      }`}>
                        {tx.type === 'principal' ? <IndianRupee className="w-5 h-5 sm:w-7 sm:h-7" /> : 
                         tx.type === 'final' ? <CheckCircle2 className="w-5 h-5 sm:w-7 sm:h-7" /> : <TrendingUp className="w-5 h-5 sm:w-7 sm:h-7" />}
                      </div>
                      <div>
                        <div className="font-black text-sm sm:text-xl text-stone-900">
                          {tx.type === 'principal' ? 'Principal Payment' : 
                           tx.type === 'final' ? 'Final Settlement' : 'Interest Payment'}
                        </div>
                        <div className="text-[10px] sm:text-sm text-stone-400 font-bold mt-0.5 sm:mt-1">{formatDate(tx.date?.toDate())}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`text-base sm:text-2xl font-black ${
                        tx.type === 'principal' ? 'text-blue-600' : 
                        tx.type === 'final' ? 'text-stone-900' : 'text-green-600'
                      }`}>
                        {formatCurrency(tx.amount)}
                      </div>
                      {tx.notes && <div className="text-[10px] sm:text-sm text-stone-400 font-medium mt-0.5 sm:mt-1">{tx.notes}</div>}
                    </div>
                  </div>
                ))}
                {transactions.length === 0 && (
                  <div className="text-center py-16 sm:py-20 bg-white rounded-[1.5rem] sm:rounded-[2rem] border-2 border-dashed border-stone-200">
                    <p className="text-stone-400 font-bold text-base sm:text-lg">No transactions recorded yet.</p>
                  </div>
                )}
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </div>

        {editingLoan && (
          <EditLoanDialog 
            loan={editingLoan} 
            open={!!editingLoan} 
            onOpenChange={(open) => !open && setEditingLoan(null)} 
          />
        )}

        {editingCustomer && (
          <EditCustomerDialog
            customer={customer}
            open={editingCustomer}
            onOpenChange={setEditingCustomer}
          />
        )}

        {settlingLoan && (
          <ConfirmDialog
            open={!!settlingLoan}
            onOpenChange={(open) => !open && setSettlingLoan(null)}
            title="Final Settlement"
            description="Are you sure you want to close this loan? This will mark it as fully paid."
            confirmText="Finalize & Close"
            onConfirm={() => handleFinalSettlement(settlingLoan)}
          >
            <div className="space-y-3 bg-stone-50 p-6 rounded-2xl border border-stone-100">
              <div className="flex justify-between items-center">
                <span className="text-stone-500 font-bold">Current Principal</span>
                <span className="font-black text-stone-900">{formatCurrency(settlingLoan.currentPrincipal)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-stone-500 font-bold">Total Interest</span>
                <span className="font-black text-green-600">{formatCurrency(getLiveInterest(settlingLoan, true))}</span>
              </div>
              <div className="pt-3 border-t border-stone-200 flex justify-between items-center">
                <span className="text-stone-900 font-black">Total Due</span>
                <span className="font-black text-2xl text-stone-900">{formatCurrency(calculateTotalDue(settlingLoan))}</span>
              </div>
            </div>
          </ConfirmDialog>
        )}

        {deletingCustomer && (
          <ConfirmDialog
            open={deletingCustomer}
            onOpenChange={setDeletingCustomer}
            title="Delete Customer"
            description={`Are you sure you want to delete ${customer.name}? This will permanently remove all their loans and transaction history. This cannot be undone.`}
            confirmText="Delete Everything"
            variant="destructive"
            onConfirm={handleDeleteCustomer}
          />
        )}

        {deletingLoan && (
          <ConfirmDialog
            open={!!deletingLoan}
            onOpenChange={(open) => !open && setDeletingLoan(null)}
            title="Delete Loan"
            description="Are you sure you want to delete this loan and all its transactions? This cannot be undone."
            confirmText="Delete Loan"
            variant="destructive"
            onConfirm={() => handleDeleteLoan(deletingLoan)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function LoanCard({ loan, onEdit, onFinal, onDelete }: { loan: Loan, onEdit: () => void, onFinal: () => void, onDelete: () => void }) {
  return (
    <div className="bg-white rounded-[1.5rem] sm:rounded-[2rem] border border-stone-200 overflow-hidden shadow-sm">
      <div className="p-4 sm:p-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 sm:mb-8">
          <div>
            <div className="text-[10px] sm:text-xs text-stone-400 uppercase font-black tracking-widest mb-1 sm:mb-2">Current Balance</div>
            <div className="text-2xl sm:text-4xl font-black text-stone-900">{formatCurrency(loan.currentPrincipal)}</div>
          </div>
          <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start w-full sm:w-auto gap-2 border-t sm:border-none pt-3 sm:pt-0 border-stone-100">
            <Badge className="bg-stone-100 text-stone-600 hover:bg-stone-100 rounded-lg sm:rounded-xl px-2.5 sm:px-4 py-1 sm:py-2 font-black text-xs sm:text-sm">
              {loan.interestRate}% Monthly
            </Badge>
            <div className="flex gap-1 sm:gap-2">
              <Button variant="ghost" size="sm" onClick={onEdit} className="text-stone-400 hover:text-stone-900 h-8 gap-1 font-bold text-xs sm:text-sm">
                <Edit className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Edit
              </Button>
              <Button variant="ghost" size="sm" onClick={onDelete} className="text-stone-400 hover:text-red-500 h-8 gap-1 font-bold text-xs sm:text-sm">
                <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Delete
              </Button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-6 mb-6 sm:mb-8">
          <div className="bg-stone-50 p-3 sm:p-6 rounded-xl sm:rounded-2xl border border-stone-100">
            <div className="text-[10px] sm:text-xs text-stone-400 font-black uppercase tracking-wider mb-1">Accrued Interest</div>
            <div className="text-base sm:text-3xl font-black text-green-600 truncate">{formatCurrency(getLiveInterest(loan))}</div>
          </div>
          <div className="bg-stone-50 p-3 sm:p-6 rounded-xl sm:rounded-2xl border border-stone-100">
            <div className="text-[10px] sm:text-xs text-stone-400 font-black uppercase tracking-wider mb-1">Start Date</div>
            <div className="text-xs sm:text-xl font-black text-stone-900 truncate">{formatDate(loan.startDate?.toDate())}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <AddTransactionDialog loan={loan} type="interest">
              <Button className="w-full bg-green-600 hover:bg-green-700 text-white rounded-xl sm:rounded-2xl h-11 sm:h-16 font-black text-xs xs:text-sm sm:text-xl shadow-md sm:shadow-lg shadow-green-100">
                Collect Interest
              </Button>
            </AddTransactionDialog>
            <AddTransactionDialog loan={loan} type="principal">
              <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-xl sm:rounded-2xl h-11 sm:h-16 font-black text-xs xs:text-sm sm:text-xl shadow-md sm:shadow-lg shadow-blue-100">
                Pay Principal
              </Button>
            </AddTransactionDialog>
          </div>
          <Button 
            onClick={onFinal}
            className="w-full bg-stone-900 hover:bg-stone-800 text-white rounded-xl sm:rounded-2xl h-11 sm:h-16 font-black text-xs xs:text-sm sm:text-xl mt-1"
          >
            Final Settlement
          </Button>
        </div>
      </div>
      <div className="bg-stone-50 px-4 sm:px-8 py-3 sm:py-4 border-t border-stone-100 flex flex-col sm:flex-row justify-between gap-1.5 sm:gap-0 sm:items-center">
        <span className="text-[10px] sm:text-sm text-stone-400 font-bold">Calculated on Monthly Anniversary</span>
        <div className="text-[10px] sm:text-xs text-stone-400 font-bold">Next due: {formatDate(addMonths(loan.startDate.toDate(), Math.floor(differenceInDays(new Date(), loan.startDate.toDate()) / 30) + 1))}</div>
      </div>
    </div>
  );
}
