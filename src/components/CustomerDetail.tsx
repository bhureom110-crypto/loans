import React, { useState, useEffect, useMemo } from "react";
import { CustomerWithLoans, Loan, Transaction } from "../types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import {
  formatCurrency,
  calculateAccruedInterest,
  formatDate,
  calculateTotalDue,
  getLiveInterest,
  getLoanInterestStatus,
  calculateInterestTimeline,
  calculateFinalSettlement,
  generateStandardReminderWhatsAppText,
  generateWhatsAppReminderText,
  getWhatsAppReminderUrl,
} from "../lib/loanUtils";
import {
  Phone,
  MapPin,
  Plus,
  History,
  IndianRupee,
  TrendingUp,
  ArrowRight,
  Edit,
  CheckCircle2,
  Trash2,
  ArrowLeft,
  Calendar,
  AlertCircle,
  Clock,
  UserCheck,
  CheckCircle,
  Info,
  Share2,
  MoreVertical,
  MessageCircle,
  ExternalLink,
} from "lucide-react";
import { addMonths, differenceInDays, format } from "date-fns";
import { AddLoanDialog } from "./AddLoanDialog";
import { AddTransactionDialog } from "./AddTransactionDialog";
import { EditLoanDialog } from "./EditLoanDialog";
import { EditCustomerDialog } from "./EditCustomerDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { ReceivePaymentWorkflow } from "./ReceivePaymentWorkflow";
import { EditTransactionDialog } from "./EditTransactionDialog";
import { FinalSettlementDialog } from "./FinalSettlementDialog";
import { WhatsAppPreviewDialog } from "./WhatsAppPreviewDialog";
import {
  collection,
  query,
  where,
  onSnapshot,
  orderBy,
  doc,
  updateDoc,
  serverTimestamp,
  addDoc,
  deleteDoc,
  getDocs,
  writeBatch,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { ScrollArea } from "./ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

interface CustomerDetailProps {
  customer: CustomerWithLoans;
  onClose: () => void;
}

export function CustomerDetail({ customer, onClose }: CustomerDetailProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [settlingLoan, setSettlingLoan] = useState<Loan | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState(false);
  const [deletingLoan, setDeletingLoan] = useState<Loan | null>(null);
  const [editingTransaction, setEditingTransaction] =
    useState<Transaction | null>(null);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);

  // Workflow Dialog State for direct payments
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [workflowType, setWorkflowType] = useState<"interest" | "principal">(
    "interest",
  );
  const [workflowLoanId, setWorkflowLoanId] = useState<string | null>(null);

  const [whatsappPreviewOpen, setWhatsappPreviewOpen] = useState(false);
  const [whatsappPreviewMessage, setWhatsappPreviewMessage] = useState("");
  const [whatsappPreviewTitle, setWhatsappPreviewTitle] = useState("");

  const activeLoans = (customer.loans || []).filter(
    (l) => l.status === "active",
  );
  const closedLoans = (customer.loans || []).filter(
    (l) => l.status === "closed",
  );

  const totalPrincipal = activeLoans.reduce(
    (sum, l) => sum + l.currentPrincipal,
    0,
  );
  const totalInterestDue = activeLoans.reduce(
    (sum, l) => sum + getLiveInterest(l),
    0,
  );
  const totalOutstanding = totalPrincipal + totalInterestDue;

  // Dynamically construct strict WhatsApp reminder message using the official template
  const standardReminderMessage = useMemo(() => {
    const primaryLoan = activeLoans[0];
    const principal = primaryLoan
      ? primaryLoan.currentPrincipal
      : customer.totalPrincipal || 0;
    const rate = primaryLoan ? primaryLoan.interestRate : 2;
    let startDate = format(new Date(), "dd-MM-yyyy");
    let endDate = format(new Date(), "dd-MM-yyyy");
    let totalMonthsAndDays = "1 month(s)";
    let interestAmount = totalInterestDue;

    if (primaryLoan) {
      const loanTxs = transactions.filter((t) => t.loanId === primaryLoan.id);
      const status = getLoanInterestStatus(primaryLoan, loanTxs);
      startDate = status.formattedPeriodFrom;
      endDate = status.formattedPeriodTo;
      totalMonthsAndDays = status.formattedTotalTime;
      interestAmount =
        status.interestDue > 0
          ? status.interestDue
          : (primaryLoan.currentPrincipal * primaryLoan.interestRate) / 100;
    }

    return generateStandardReminderWhatsAppText({
      principal,
      rate,
      startDate,
      endDate,
      totalMonthsAndDays,
      interestAmount,
    });
  }, [customer, transactions, activeLoans, totalInterestDue]);

  const standardReminderWhatsAppUrl = useMemo(() => {
    return getWhatsAppReminderUrl(customer.phone, standardReminderMessage);
  }, [customer.phone, standardReminderMessage]);

  const handleOpenStandardReminderPreview = () => {
    setWhatsappPreviewTitle("Interest Payment Reminder Preview");
    setWhatsappPreviewMessage(standardReminderMessage);
    setWhatsappPreviewOpen(true);
  };

  const handleOpenLoanWhatsAppPreview = (msg: string) => {
    setWhatsappPreviewTitle("Loan Interest Reminder Preview");
    setWhatsappPreviewMessage(msg);
    setWhatsappPreviewOpen(true);
  };

  useEffect(() => {
    const loanIds = customer.loans.map((l) => l.id);
    if (loanIds.length === 0) {
      setTransactions([]);
      return;
    }

    const q = query(
      collection(db, "transactions"),
      where("loanId", "in", loanIds),
      orderBy("date", "desc"),
    );

    const unsub = onSnapshot(q, (snapshot) => {
      setTransactions(
        snapshot.docs.map(
          (doc) => ({ id: doc.id, ...doc.data() }) as Transaction,
        ),
      );
    });

    return unsub;
  }, [customer.loans]);

  const handleOpenPayment = (
    type: "interest" | "principal",
    loanId?: string,
  ) => {
    setWorkflowType(type);
    setWorkflowLoanId(
      loanId || (activeLoans.length === 1 ? activeLoans[0].id : null),
    );
    setWorkflowOpen(true);
  };

  const handleDeleteCustomer = async () => {
    try {
      const batch = writeBatch(db);

      const loanIds = customer.loans.map((l) => l.id);
      if (loanIds.length > 0) {
        const q = query(
          collection(db, "transactions"),
          where("loanId", "in", loanIds),
        );
        const txSnap = await getDocs(q);
        txSnap.forEach((d) => batch.delete(d.ref));

        customer.loans.forEach((l) => batch.delete(doc(db, "loans", l.id)));
      }

      batch.delete(doc(db, "customers", customer.id));
      await batch.commit();
      onClose();
    } catch (error) {
      console.error("Error deleting customer:", error);
    }
  };

  const handleDeleteLoan = async (loan: Loan) => {
    try {
      const batch = writeBatch(db);
      const q = query(
        collection(db, "transactions"),
        where("loanId", "==", loan.id),
      );
      const txSnap = await getDocs(q);
      txSnap.forEach((d) => batch.delete(d.ref));

      batch.delete(doc(db, "loans", loan.id));
      await batch.commit();
      setDeletingLoan(null);
    } catch (error) {
      console.error("Error deleting loan:", error);
    }
  };

  const editingLoanObject = editingTransaction
    ? customer.loans.find((l) => l.id === editingTransaction.loanId)
    : null;

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full sm:w-[95vw] sm:max-w-[900px] h-[100dvh] sm:h-auto sm:max-h-[92vh] flex flex-col p-0 overflow-y-auto overscroll-contain rounded-none sm:rounded-[2.5rem] border-4 border-black shadow-2xl z-50 ring-0 bg-white text-black">
        {/* Top Header Card - Strictly Pure White & Pure Black with High Contrast */}
        <div className="bg-black p-5 sm:p-7 text-white relative shrink-0">
          {/* Mobile Back Button */}
          <div className="flex items-center justify-between sm:hidden mb-3 border-b border-stone-800 pb-2">
            <Button
              variant="ghost"
              onClick={onClose}
              className="text-white hover:text-white p-0 h-9 w-9 rounded-xl hover:bg-stone-800"
            >
              <ArrowLeft className="w-6 h-6" />
            </Button>
            <span className="font-black text-xs uppercase tracking-widest text-white">
              Borrower Profile
            </span>
            <div className="w-9" />
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white text-black flex items-center justify-center font-black text-2xl sm:text-3xl shrink-0 shadow-sm">
                  {customer.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest text-stone-300 block">
                    Borrower Record
                  </span>
                  <h2 className="text-2xl sm:text-4xl font-black text-white whitespace-normal break-words leading-tight">
                    {customer.name}
                  </h2>
                </div>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs sm:text-base text-stone-200 font-bold mt-2.5">
                <span className="flex items-center gap-1.5 text-white">
                  <Phone className="w-4 h-4 text-emerald-400" />{" "}
                  {customer.phone || "No phone"}
                </span>
                {customer.address && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-stone-300" />{" "}
                    {customer.address}
                  </span>
                )}
              </div>
            </div>

            {/* Top Right Action Buttons including WhatsApp & More */}
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              {/* WHATSAPP ACTION BUTTON - Mandatory Verification Preview */}
              <Button
                type="button"
                onClick={handleOpenStandardReminderPreview}
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-md transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                title="Preview & Send Pending Interest Reminder to WhatsApp"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send to WhatsApp</span>
              </Button>

              {/* MORE DROPDOWN / POPOVER */}
              <Popover open={moreOptionsOpen} onOpenChange={setMoreOptionsOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      variant="outline"
                      className="h-10 px-3 rounded-xl border-2 border-stone-600 bg-stone-900 text-white hover:bg-stone-800 font-black text-xs gap-1.5 cursor-pointer"
                    >
                      <MoreVertical className="w-4 h-4" />
                      <span>More</span>
                    </Button>
                  }
                />
                <PopoverContent
                  className="w-56 p-2 bg-white rounded-2xl shadow-2xl border-2 border-black z-[9999]"
                  align="end"
                >
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOptionsOpen(false);
                        setEditingCustomer(true);
                      }}
                      className="w-full p-2.5 text-left font-black text-xs text-black hover:bg-stone-100 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Edit className="w-4 h-4 text-black" /> Edit Profile
                      Details
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMoreOptionsOpen(false);
                        handleOpenStandardReminderPreview();
                      }}
                      className="w-full p-2.5 text-left font-black text-xs text-emerald-800 hover:bg-emerald-50 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 text-emerald-700" />{" "}
                      Preview WhatsApp Reminder
                    </button>

                    <div className="border-t border-stone-200 my-1" />

                    <button
                      type="button"
                      onClick={() => {
                        setMoreOptionsOpen(false);
                        setDeletingCustomer(true);
                      }}
                      className="w-full p-2.5 text-left font-black text-xs text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 text-red-600" /> Delete
                      Borrower
                    </button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>

            {/* Quick Stats & Borrower Master Data Card inside Profile (High Contrast) */}
            <div className="bg-stone-900 rounded-3xl p-4 sm:p-6 border border-stone-700 text-white mt-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-stone-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center font-black shrink-0">
                    <IndianRupee className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 block">
                      Master Loan Record
                    </span>
                    <h3 className="text-sm sm:text-base font-black text-white">
                      Borrower Master Data
                    </h3>
                  </div>
                </div>

                {activeLoans.length > 0 && (
                  <Button
                    type="button"
                    onClick={() => setEditingLoan(activeLoans[0])}
                    className="self-start sm:self-auto inline-flex items-center gap-2 bg-white hover:bg-stone-200 active:bg-stone-300 text-black font-black text-xs sm:text-sm px-4 py-2 rounded-xl shadow-sm transition-transform active:scale-95 cursor-pointer"
                  >
                    <Edit className="w-4 h-4 text-black" />
                    <span>Edit Loan Details</span>
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                {/* 1. Principal Amount (Editable) */}
                <div className="bg-black/60 p-3 sm:p-4 rounded-2xl border border-stone-800">
                  <div className="flex items-center justify-between text-[10px] text-stone-400 font-black uppercase tracking-wider mb-1">
                    <span>Principal Amount</span>
                    <span className="text-[9px] text-blue-400 font-bold">Editable</span>
                  </div>
                  <div className="text-lg sm:text-2xl font-black text-white whitespace-normal break-words">
                    {formatCurrency(totalPrincipal)}
                  </div>
                </div>

                {/* 2. Rate of Interest (Editable) */}
                <div className="bg-black/60 p-3 sm:p-4 rounded-2xl border border-stone-800">
                  <div className="flex items-center justify-between text-[10px] text-stone-400 font-black uppercase tracking-wider mb-1">
                    <span>Rate of Interest</span>
                    <span className="text-[9px] text-amber-400 font-bold">Editable</span>
                  </div>
                  <div className="text-lg sm:text-2xl font-black text-amber-400 whitespace-normal break-words">
                    {activeLoans.length > 0
                      ? `${activeLoans.length === 1 ? activeLoans[0].interestRate : activeLoans.map((l) => l.interestRate).join(', ')}% per month`
                      : 'None Active'}
                  </div>
                </div>

                {/* 3. Calculated Interest (Automatic / Read-only) */}
                <div className="bg-black/60 p-3 sm:p-4 rounded-2xl border border-stone-800">
                  <div className="flex items-center justify-between text-[10px] text-stone-400 font-black uppercase tracking-wider mb-1">
                    <span>Calculated Interest</span>
                    <span className="text-[9px] text-emerald-400 font-bold">Automatic</span>
                  </div>
                  <div className="text-lg sm:text-2xl font-black text-emerald-400 whitespace-normal break-words">
                    {formatCurrency(totalInterestDue)}
                  </div>
                </div>

                {/* 4. Total Outstanding */}
                <div className="col-span-2 lg:col-span-1 bg-black/60 p-3 sm:p-4 rounded-2xl border border-stone-800">
                  <div className="flex items-center justify-between text-[10px] text-stone-400 font-black uppercase tracking-wider mb-1">
                    <span>Outstanding Amount</span>
                    <span className="text-[9px] text-stone-300 font-bold">Total</span>
                  </div>
                  <div className="text-lg sm:text-2xl font-black text-white whitespace-normal break-words">
                    {formatCurrency(totalOutstanding)}
                  </div>
                </div>
              </div>
            </div>
          </div>

        {/* Action Bar: 2 Primary Everyday Actions (Receive Interest & Receive Principal) */}
        <div className="bg-white p-4 sm:p-6 border-b-2 border-stone-300 shadow-sm shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black uppercase tracking-wider text-black">
              Quick Actions For {customer.name}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Primary Action 1: Receive Interest - NEVER CROPPED, HIGH CONTRAST */}
            <Button
              onClick={() => handleOpenPayment("interest")}
              disabled={activeLoans.length === 0}
              className="min-h-14 sm:min-h-16 h-auto py-3 px-4 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:bg-emerald-950 text-white font-black text-base sm:text-xl gap-3 shadow-md whitespace-normal break-words leading-tight cursor-pointer"
            >
              <TrendingUp className="w-6 h-6 shrink-0" />
              RECEIVE INTEREST
            </Button>

            {/* Primary Action 2: Receive Principal - NEVER CROPPED, HIGH CONTRAST */}
            <Button
              onClick={() => handleOpenPayment("principal")}
              disabled={activeLoans.length === 0}
              className="min-h-14 sm:min-h-16 h-auto py-3 px-4 rounded-2xl bg-blue-800 hover:bg-blue-900 active:bg-blue-950 text-white font-black text-base sm:text-xl gap-3 shadow-md whitespace-normal break-words leading-tight cursor-pointer"
            >
              <IndianRupee className="w-6 h-6 shrink-0" />
              RECEIVE PRINCIPAL
            </Button>
          </div>
        </div>

        {/* Content Tabs */}
        <div className="w-full bg-white flex flex-col pb-28 sm:pb-8">
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="w-full flex flex-col"
          >
            <div className="px-5 sm:px-8 bg-white border-b-2 border-stone-200 shrink-0 sticky top-0 z-10">
              <TabsList className="bg-transparent gap-8 h-13 p-0">
                <TabsTrigger
                  value="overview"
                  className="rounded-none border-b-4 border-transparent data-[state=active]:border-black data-[state=active]:bg-transparent px-1 text-stone-500 data-[state=active]:text-black font-black text-base sm:text-lg cursor-pointer"
                >
                  Active Loans ({activeLoans.length})
                </TabsTrigger>
                <TabsTrigger
                  value="history"
                  className="rounded-none border-b-4 border-transparent data-[state=active]:border-black data-[state=active]:bg-transparent px-1 text-stone-500 data-[state=active]:text-black font-black text-base sm:text-lg cursor-pointer"
                >
                  Payment History ({transactions.length})
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="p-4 sm:p-8 bg-white">
              {/* TAB 1: ACTIVE LOANS */}
              <TabsContent value="overview" className="m-0 space-y-6">
                <div className="flex justify-between items-center">
                  <h3 className="font-black text-xl sm:text-2xl text-black">
                    Loan Details & Interest Periods
                  </h3>
                  <AddLoanDialog customerId={customer.id}>
                    <Button className="rounded-2xl bg-black hover:bg-stone-900 text-white font-black px-4 sm:px-6 h-11 sm:h-12 gap-2 text-sm sm:text-base shadow-sm cursor-pointer">
                      <Plus className="w-5 h-5" /> New Loan
                    </Button>
                  </AddLoanDialog>
                </div>

                {activeLoans.map((loan, idx) => {
                  const loanTransactions = transactions.filter(
                    (t) => t.loanId === loan.id,
                  );
                  return (
                    <SeniorLoanCard
                      key={loan.id}
                      loan={loan}
                      customer={customer}
                      index={idx + 1}
                      transactions={loanTransactions}
                      onReceiveInterest={() =>
                        handleOpenPayment("interest", loan.id)
                      }
                      onReceivePrincipal={() =>
                        handleOpenPayment("principal", loan.id)
                      }
                      onOpenWhatsAppReminder={(msg) =>
                        handleOpenLoanWhatsAppPreview(msg)
                      }
                      onEdit={() => setEditingLoan(loan)}
                      onFinal={() => setSettlingLoan(loan)}
                      onDelete={() => setDeletingLoan(loan)}
                    />
                  );
                })}

                {activeLoans.length === 0 && (
                  <div className="text-center py-16 bg-white rounded-3xl border-2 border-dashed border-stone-300">
                    <UserCheck className="w-14 h-14 text-stone-400 mx-auto mb-3" />
                    <h4 className="text-xl font-black text-black">
                      No Active Loans
                    </h4>
                    <p className="text-stone-600 font-bold text-sm mt-1">
                      This borrower currently has no outstanding active loans.
                    </p>
                  </div>
                )}

                {/* Closed Loans Section */}
                {closedLoans.length > 0 && (
                  <div className="pt-6 border-t-2 border-stone-200">
                    <h4 className="font-black text-sm text-stone-600 uppercase tracking-widest mb-3">
                      Previous Settled Loans ({closedLoans.length})
                    </h4>
                    <div className="space-y-3">
                      {closedLoans.map((loan) => (
                        <div
                          key={loan.id}
                          className="bg-white p-4 sm:p-5 rounded-2xl border-2 border-stone-300 flex items-center justify-between shadow-sm"
                        >
                          <div>
                            <div className="font-black text-base text-black">
                              Settled Loan
                            </div>
                            <div className="text-xs text-stone-600 font-bold">
                              Closed on {formatDate(loan.closedAt?.toDate())}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-base sm:text-xl font-black text-black">
                              {formatCurrency(loan.principalAmount)}
                            </div>
                            <div className="text-[10px] text-stone-500 uppercase font-black">
                              Original Principal
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* TAB 2: TRANSACTION HISTORY */}
              <TabsContent value="history" className="m-0 space-y-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-black text-xl sm:text-2xl text-black">
                    Payment History for {customer.name}
                  </h3>
                  <span className="text-xs font-bold text-stone-600">
                    {transactions.length} recorded payments
                  </span>
                </div>

                {transactions.map((tx) => {
                  const isInterest = tx.type === "interest";
                  const isPrincipal = tx.type === "principal";
                  const isFinal = tx.type === "final";
                  const receivedDate =
                    tx.receivedDate?.toDate() ||
                    tx.date?.toDate() ||
                    new Date();
                  const hasPeriod = !!(
                    tx.interestPeriodStart && tx.interestPeriodEnd
                  );
                  const periodStart = tx.interestPeriodStart?.toDate();
                  const periodEnd = tx.interestPeriodEnd?.toDate();

                  return (
                    <div
                      key={tx.id}
                      className="bg-white p-5 sm:p-6 rounded-3xl border-2 border-stone-300 hover:border-black transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                    >
                      <div className="flex items-start gap-4 min-w-0 flex-1">
                        <div
                          className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                            isPrincipal
                              ? "bg-blue-100 text-blue-800"
                              : isFinal
                                ? "bg-black text-white"
                                : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {isPrincipal ? (
                            <IndianRupee className="w-6 h-6" />
                          ) : isFinal ? (
                            <CheckCircle2 className="w-6 h-6" />
                          ) : (
                            <TrendingUp className="w-6 h-6" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-base sm:text-lg text-black">
                              {isPrincipal
                                ? "Principal Repayment"
                                : isFinal
                                  ? "Final Settlement"
                                  : "Interest Payment"}
                            </span>
                            <Badge
                              className={`text-[10px] font-black uppercase px-2 py-0.5 ${
                                isInterest
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                  : isPrincipal
                                    ? "bg-blue-100 text-blue-800 border border-blue-300"
                                    : "bg-stone-200 text-black border border-black"
                              }`}
                            >
                              {isInterest
                                ? "Interest"
                                : isPrincipal
                                  ? "Principal"
                                  : "Closed Loan"}
                            </Badge>
                          </div>

                          {/* Distinct Received Date vs Covered Period */}
                          <div className="mt-2 space-y-1 text-xs sm:text-sm font-semibold">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-stone-800">
                              <span className="font-black text-black">
                                🗓️ Received Date: {formatDate(receivedDate)}
                              </span>
                              {tx.notes && (
                                <span className="text-stone-700 font-medium">
                                  📝 {tx.notes}
                                </span>
                              )}
                            </div>

                            {isInterest && (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold mt-1">
                                <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                {hasPeriod && periodStart && periodEnd ? (
                                  <span>
                                    Interest Period:{" "}
                                    <strong className="font-black text-black">
                                      {formatDate(periodStart)}
                                    </strong>{" "}
                                    to{" "}
                                    <strong className="font-black text-black">
                                      {formatDate(periodEnd)}
                                    </strong>
                                  </span>
                                ) : (
                                  <span className="text-stone-700">
                                    Interest Period: Monthly Cycle
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-200">
                        <div className="text-left sm:text-right">
                          <div
                            className={`text-xl sm:text-2xl font-black ${
                              isPrincipal
                                ? "text-blue-800"
                                : isFinal
                                  ? "text-black"
                                  : "text-emerald-800"
                            }`}
                          >
                            +{formatCurrency(tx.amount)}
                          </div>
                          <div className="text-[10px] text-stone-500 uppercase font-black tracking-wider">
                            Recorded
                          </div>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingTransaction(tx)}
                          className="h-9 px-3 rounded-xl border-2 border-stone-300 hover:border-black font-black text-xs text-black gap-1.5 shadow-sm cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          Edit
                        </Button>
                      </div>
                    </div>
                  );
                })}

                {transactions.length === 0 && (
                  <div className="text-center py-16 bg-white rounded-3xl border-2 border-dashed border-stone-300">
                    <History className="w-14 h-14 text-stone-400 mx-auto mb-3" />
                    <h4 className="text-xl font-black text-black">
                      No Transactions Yet
                    </h4>
                    <p className="text-stone-600 font-bold text-sm mt-1">
                      Payments recorded for this customer will appear here.
                    </p>
                  </div>
                )}
              </TabsContent>
            </div>
          </Tabs>
        </div>

        {/* Modal Overlays for Loan Editing & Deletion */}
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

        {/* Edit Transaction Dialog */}
        {editingTransaction && (
          <EditTransactionDialog
            transaction={editingTransaction}
            customer={customer}
            loan={editingLoanObject}
            open={!!editingTransaction}
            onOpenChange={(open) => !open && setEditingTransaction(null)}
          />
        )}

        {/* DISTINCT FINAL SETTLEMENT DIALOG - LIVE PRORATED ENGINE & CONFIRMATION SCREEN */}
        {settlingLoan && (
          <FinalSettlementDialog
            loan={settlingLoan}
            customer={customer}
            transactions={transactions}
            open={!!settlingLoan}
            onOpenChange={(open) => !open && setSettlingLoan(null)}
            onSuccess={() => setSettlingLoan(null)}
          />
        )}

        {deletingCustomer && (
          <ConfirmDialog
            open={deletingCustomer}
            onOpenChange={setDeletingCustomer}
            title="Delete Borrower Record"
            description={`Are you sure you want to delete ${customer.name}? This will permanently remove all their loans and transaction history.`}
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
            description="Are you sure you want to delete this loan and its recorded transactions? This cannot be undone."
            confirmText="Delete Loan"
            variant="destructive"
            onConfirm={() => handleDeleteLoan(deletingLoan)}
          />
        )}

        {/* Receive Payment Workflow from inside profile */}
        <ReceivePaymentWorkflow
          open={workflowOpen}
          onOpenChange={setWorkflowOpen}
          initialType={workflowType}
          customers={[customer]}
          loans={customer.loans}
          transactions={transactions}
          preselectedCustomerId={customer.id}
          preselectedLoanId={workflowLoanId}
        />

        {/* Verification Preview Modal for WhatsApp */}
        <WhatsAppPreviewDialog
          open={whatsappPreviewOpen}
          onOpenChange={setWhatsappPreviewOpen}
          customerName={customer.name}
          customerPhone={customer.phone || ""}
          title={whatsappPreviewTitle || "Interest Payment Reminder Preview"}
          templateType="interest_reminder"
          messageText={whatsappPreviewMessage}
        />
      </DialogContent>
    </Dialog>
  );
}

interface SeniorLoanCardProps {
  key?: React.Key;
  loan: Loan;
  customer: CustomerWithLoans;
  index: number;
  transactions?: Transaction[];
  onReceiveInterest: () => void;
  onReceivePrincipal: () => void;
  onOpenWhatsAppReminder: (messageText: string) => void;
  onEdit: () => void;
  onFinal: () => void;
  onDelete: () => void;
}

function SeniorLoanCard({
  loan,
  customer,
  index,
  transactions = [],
  onReceiveInterest,
  onReceivePrincipal,
  onOpenWhatsAppReminder,
  onEdit,
  onFinal,
  onDelete,
}: SeniorLoanCardProps) {
  const [showTimeline, setShowTimeline] = useState(false);
  const liveInt = getLiveInterest(loan);
  const monthlyInt = (loan.currentPrincipal * loan.interestRate) / 100;
  const startDate = loan.startDate?.toDate() || new Date();

  // Compute rich interest status and visual timeline
  const status = useMemo(() => {
    return getLoanInterestStatus(loan, transactions);
  }, [loan, transactions]);

  const timeline = useMemo(() => {
    return calculateInterestTimeline(loan, transactions);
  }, [loan, transactions]);

  // Per-loan WhatsApp message using exact status calculation dates (never stale years)
  const loanWhatsAppMessage = useMemo(() => {
    const startDate = status.formattedPeriodFrom;
    const endDate = status.formattedPeriodTo;
    const totalMonthsAndDays = status.formattedTotalTime;
    const interestAmount =
      status.interestDue > 0 ? status.interestDue : monthlyInt;

    return generateStandardReminderWhatsAppText({
      principal: loan.currentPrincipal,
      rate: loan.interestRate,
      startDate,
      endDate,
      totalMonthsAndDays,
      interestAmount,
    });
  }, [loan, status, monthlyInt]);

  const loanWhatsAppUrl = useMemo(() => {
    return getWhatsAppReminderUrl(customer.phone, loanWhatsAppMessage);
  }, [customer.phone, loanWhatsAppMessage]);

  return (
    <div className="bg-white rounded-3xl border-3 border-stone-300 overflow-hidden shadow-sm hover:shadow-md transition-all text-black">
      <div className="p-5 sm:p-7">
        {/* Header of loan card */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
          <div>
            <div className="text-[10px] font-black text-stone-500 uppercase tracking-widest">
              Loan #{index}
            </div>
            <div className="text-2xl sm:text-4xl font-black text-black mt-0.5 whitespace-normal break-words">
              {formatCurrency(loan.currentPrincipal)}
            </div>
            <span className="text-xs text-stone-700 font-bold">
              Principal Balance
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onEdit}
              className="h-10 px-3.5 rounded-xl border-2 border-black bg-white hover:bg-stone-100 font-black text-xs text-black gap-1.5 shadow-xs cursor-pointer"
            >
              <Edit className="w-4 h-4 text-black" />
              <span>Edit Loan Details</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onDelete}
              className="h-10 w-10 p-0 rounded-xl text-stone-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
              title="Delete Loan"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* 3 Core Term Cards: Principal, Rate of Interest, Calculated Interest */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div className="bg-blue-50/70 p-4 rounded-2xl border-2 border-blue-200">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-blue-900 tracking-wider">
              <span>Principal Amount</span>
              <span className="text-[9px] bg-blue-200 text-blue-900 px-1.5 py-0.5 rounded-md font-bold">Editable</span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-blue-950 mt-1 whitespace-normal break-words">
              {formatCurrency(loan.currentPrincipal)}
            </div>
          </div>

          <div className="bg-amber-50/70 p-4 rounded-2xl border-2 border-amber-200">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-amber-900 tracking-wider">
              <span>Rate of Interest</span>
              <span className="text-[9px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded-md font-bold">Editable</span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-amber-950 mt-1 whitespace-normal break-words">
              {loan.interestRate}% per month
            </div>
            <div className="text-[10px] text-amber-800 font-bold mt-0.5">
              ({formatCurrency(monthlyInt)}/month)
            </div>
          </div>

          <div className="bg-emerald-50/70 p-4 rounded-2xl border-2 border-emerald-200">
            <div className="flex items-center justify-between text-[10px] font-black uppercase text-emerald-900 tracking-wider">
              <span>Calculated Interest</span>
              <span className="text-[9px] bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded-md font-bold">Automatic</span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-emerald-900 mt-1 whitespace-normal break-words">
              {formatCurrency(liveInt)}
            </div>
            <div className="text-[10px] text-emerald-700 font-bold mt-0.5">
              Accrued since start
            </div>
          </div>
        </div>

        {/* CRITICAL: Interest Period Status Banner */}
        <div className="bg-white p-5 rounded-3xl border-2 border-stone-300 mb-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-black flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-emerald-700" />
              Interest Payment Status
            </span>
            <span
              className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full font-bold border ${
                status.unpaidMonths === 0
                  ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                  : status.unpaidMonths === 1
                    ? "bg-amber-100 text-amber-900 border-amber-300"
                    : "bg-red-100 text-red-900 border-red-300"
              }`}
            >
              {status.unpaidMonths === 0
                ? "Fully Paid Up"
                : `${status.unpaidMonths} Month(s) Pending`}
            </span>
          </div>

          {/* Prominent Interest Paid Till Card */}
          <div className="bg-white p-5 rounded-2xl border-2 border-black shadow-sm text-center">
            <span className="text-[11px] font-black uppercase tracking-widest text-stone-600 block mb-1">
              INTEREST PAID TILL
            </span>
            <div className="text-2xl sm:text-3xl font-black text-black whitespace-normal break-words">
              {status.hasPaidInterest
                ? formatDate(status.interestPaidTill)
                : `Not Paid Yet (Loan start: ${formatDate(startDate)})`}
            </div>

            {status.hasPaidInterest &&
              status.lastPaidPeriodStart &&
              status.lastPaidPeriodEnd && (
                <div className="mt-3 pt-3 border-t border-stone-200 text-xs sm:text-sm">
                  <span className="text-stone-600 font-bold block mb-0.5 uppercase tracking-wider text-[10px]">
                    Last Interest Period Paid
                  </span>
                  <span className="font-black text-emerald-800 text-sm sm:text-base">
                    {formatDate(status.lastPaidPeriodStart)} →{" "}
                    {formatDate(status.lastPaidPeriodEnd)}
                  </span>
                  {status.lastPaymentReceivedDate && (
                    <span className="text-stone-600 font-semibold block text-xs mt-0.5">
                      (Received On: {formatDate(status.lastPaymentReceivedDate)}
                      )
                    </span>
                  )}
                </div>
              )}
          </div>

          <div className="flex items-center justify-between pt-1 text-xs font-bold text-stone-700 px-1">
            <span>
              Total Paid Cycles:{" "}
              <strong className="text-black">
                {status.paidMonthsCount} month(s)
              </strong>{" "}
              ({formatCurrency(status.totalInterestPaid)})
            </span>
            <button
              type="button"
              onClick={() => setShowTimeline(!showTimeline)}
              className="text-black hover:text-emerald-800 underline text-xs font-black cursor-pointer"
            >
              {showTimeline ? "Hide Breakdown ▲" : "View Breakdown ▼"}
            </button>
          </div>

          {/* Visual Step-by-Step Interest Timeline */}
          {showTimeline && (
            <div className="pt-3 border-t border-stone-200 space-y-2">
              <span className="text-[10px] font-black uppercase text-stone-500 tracking-wider block">
                Interest Payment History by Period
              </span>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {timeline.map((period, pIdx) => {
                  const isPaid =
                    period.status === "paid_on_time" ||
                    period.status === "paid_late" ||
                    period.status === "paid_early";
                  const isPending = period.status === "pending";

                  return (
                    <div
                      key={`timeline-${pIdx}`}
                      className={`p-3 rounded-xl border-2 flex items-center justify-between gap-3 text-xs ${
                        isPaid
                          ? "bg-white border-emerald-300"
                          : isPending
                            ? "bg-white border-amber-400"
                            : "bg-white border-stone-300"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-bold ${
                            isPaid
                              ? "bg-emerald-600 text-white"
                              : isPending
                                ? "bg-amber-500 text-white"
                                : "bg-stone-300 text-black"
                          }`}
                        >
                          {isPaid ? "✓" : isPending ? "!" : pIdx + 1}
                        </div>
                        <div className="min-w-0">
                          <div className="font-black text-black text-xs sm:text-sm">
                            {formatDate(period.periodStart)} →{" "}
                            {formatDate(period.periodEnd)}
                          </div>
                          <div className="text-[11px] text-stone-600 font-medium">
                            {isPaid && period.receivedDate
                              ? `Received on ${formatDate(period.receivedDate)}`
                              : isPending
                                ? "Unpaid interest period"
                                : "Upcoming cycle"}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-black text-xs sm:text-sm ${
                            isPaid
                              ? "text-emerald-800"
                              : isPending
                                ? "text-amber-800"
                                : "text-stone-700"
                          }`}
                        >
                          {formatCurrency(monthlyInt)}
                        </div>
                        <Badge
                          className={`text-[9px] font-black uppercase px-2 py-0.2 ${
                            isPaid
                              ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                              : isPending
                                ? "bg-amber-100 text-amber-900 border border-amber-300"
                                : "bg-stone-100 text-black border border-stone-300"
                          }`}
                        >
                          {period.statusLabel}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons for this specific loan */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              onClick={onReceiveInterest}
              className="min-h-13 sm:min-h-14 h-auto py-2.5 px-3 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:bg-emerald-950 text-white font-black text-xs sm:text-base shadow-sm whitespace-normal break-words leading-tight text-center cursor-pointer"
            >
              Receive Interest
            </Button>
            <Button
              onClick={onReceivePrincipal}
              className="min-h-13 sm:min-h-14 h-auto py-2.5 px-3 rounded-2xl bg-blue-800 hover:bg-blue-900 active:bg-blue-950 text-white font-black text-xs sm:text-base shadow-sm whitespace-normal break-words leading-tight text-center cursor-pointer"
            >
              Receive Principal
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* WhatsApp Reminder for this specific loan - Verification Preview */}
            <Button
              type="button"
              onClick={() => onOpenWhatsAppReminder(loanWhatsAppMessage)}
              className="inline-flex items-center justify-center gap-2 min-h-12 h-auto py-2.5 px-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-black text-xs sm:text-sm shadow-sm transition-colors whitespace-normal text-center cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>Preview & Send WhatsApp</span>
            </Button>

            {/* Section 6: Final Settlement clearly distinguished */}
            <Button
              variant="outline"
              onClick={onFinal}
              className="min-h-12 h-auto py-2.5 px-3 rounded-2xl border-2 border-black bg-white hover:bg-black hover:text-white font-black text-xs sm:text-sm text-black transition-colors whitespace-normal text-center cursor-pointer"
            >
              🏁 Final Settlement (Close Loan)
            </Button>
          </div>
        </div>
      </div>

      <div className="bg-white px-5 sm:px-7 py-3 border-t-2 border-stone-200 text-xs text-stone-700 font-bold flex justify-between items-center">
        <span>Monthly Anniversary Schedule</span>
        <span>Rate: {loan.interestRate}% PM</span>
      </div>
    </div>
  );
}
