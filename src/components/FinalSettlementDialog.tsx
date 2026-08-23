import React, { useState, useMemo } from 'react';
import { CustomerWithLoans, Loan, Transaction } from '../types';
import { Dialog, DialogContent } from './ui/dialog';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { 
  formatCurrency, 
  calculateFinalSettlement, 
  formatDate,
  generateFinalSettlementWhatsAppText,
  getWhatsAppReminderUrl,
} from '../lib/loanUtils';
import { 
  CheckCircle, 
  Clock, 
  MessageCircle,
  ExternalLink,
  X
} from 'lucide-react';
import { format } from 'date-fns';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { WhatsAppPreviewDialog } from './WhatsAppPreviewDialog';

interface FinalSettlementDialogProps {
  loan: Loan | null;
  customer: CustomerWithLoans;
  transactions?: Transaction[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function FinalSettlementDialog({
  loan,
  customer,
  transactions = [],
  open,
  onOpenChange,
  onSuccess
}: FinalSettlementDialogProps) {
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [settledAmount, setSettledAmount] = useState(0);
  const [whatsappPreviewOpen, setWhatsappPreviewOpen] = useState(false);

  const settlement = useMemo(() => {
    if (!loan) return null;
    return calculateFinalSettlement(loan, transactions, new Date());
  }, [loan, transactions]);

  // Construct Template B WhatsApp message
  const finalSettlementMessage = useMemo(() => {
    if (!loan || !settlement) return '';
    return generateFinalSettlementWhatsAppText({
      currentDate: format(new Date(), 'dd-MM-yyyy'),
      principal: settlement.principalLeft,
      interestTillToday: settlement.interestTillToday,
      startDate: format(settlement.interestPaidTill, 'dd-MM-yyyy'),
      totalSettlement: settlement.totalSettlement,
    });
  }, [loan, settlement]);

  const finalSettlementWhatsAppUrl = useMemo(() => {
    return getWhatsAppReminderUrl(customer.phone, finalSettlementMessage);
  }, [customer.phone, finalSettlementMessage]);

  if (!loan || !settlement) return null;

  const handlePaySettlement = async () => {
    setLoading(true);
    const totalDue = settlement.totalSettlement;

    try {
      // 1. Record final settlement transaction
      await addDoc(collection(db, 'transactions'), {
        loanId: loan.id,
        amount: totalDue,
        type: 'final',
        date: serverTimestamp(),
        receivedDate: serverTimestamp(),
        interestPeriodStart: loan.startDate,
        interestPeriodEnd: serverTimestamp(),
        notes: `Final Settlement: Closed Loan (${format(new Date(), 'dd-MM-yyyy')}) - Principal ${formatCurrency(settlement.principalLeft)} + Prorated Interest ${formatCurrency(settlement.interestTillToday)}`,
      });

      // 2. Set loan status to Closed
      const loanRef = doc(db, 'loans', loan.id);
      await updateDoc(loanRef, {
        status: 'closed',
        currentPrincipal: 0,
        accruedInterest: 0,
        closedAt: serverTimestamp(),
      });

      setSettledAmount(totalDue);
      setIsSuccess(true);
      if (onSuccess) onSuccess();
    } catch (err) {
      console.error('Error executing final settlement:', err);
      alert('Failed to execute final settlement. Please check connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setIsSuccess(false);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(val) => {
        if (!val) handleClose();
      }}>
        <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full sm:max-w-[620px] max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-[2rem] border-4 border-black bg-white shadow-2xl z-[9999] text-black">
          
          {/* Settlement Successful View */}
          {isSuccess ? (
            <div className="p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-6 bg-white">
              <div className="w-24 h-24 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xl animate-in zoom-in">
                <CheckCircle className="w-14 h-14" />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-black uppercase tracking-widest text-emerald-800 bg-emerald-100 px-3.5 py-1.5 rounded-full border border-emerald-300">
                  Loan Fully Closed
                </span>
                <h2 className="text-3xl sm:text-4xl font-black text-black">
                  Settlement Successful!
                </h2>
                <p className="text-base sm:text-lg font-bold text-stone-800">
                  {customer.name}'s loan has been marked as <span className="font-black text-black">CLOSED</span> with zero outstanding balance.
                </p>
              </div>

              {/* Total Paid Receipt Card */}
              <div className="w-full bg-white p-6 rounded-3xl border-3 border-black shadow-md space-y-3">
                <div className="flex justify-between items-center text-stone-800 font-bold text-sm sm:text-base">
                  <span>Total Amount Paid:</span>
                  <span className="font-black text-2xl sm:text-3xl text-emerald-700">{formatCurrency(settledAmount)}</span>
                </div>
                <div className="flex justify-between items-center text-stone-800 font-bold text-sm sm:text-base">
                  <span>Closed Date & Time:</span>
                  <span className="font-black text-black">{format(new Date(), 'dd-MM-yyyy, hh:mm a')}</span>
                </div>
                <div className="flex justify-between items-center text-stone-800 font-bold text-sm sm:text-base">
                  <span>Remaining Principal:</span>
                  <span className="font-black text-emerald-700">₹0 (Cleared)</span>
                </div>
              </div>

              <div className="w-full space-y-3">
                <Button
                  type="button"
                  onClick={() => setWhatsappPreviewOpen(true)}
                  className="w-full min-h-14 py-3 px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-base flex items-center justify-center gap-2 shadow-md cursor-pointer text-center"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>Send Settlement Receipt to WhatsApp</span>
                </Button>

                <Button
                  onClick={handleClose}
                  className="w-full h-16 rounded-2xl bg-black hover:bg-stone-900 text-white font-black text-xl shadow-lg cursor-pointer"
                >
                  Done / Close
                </Button>
              </div>
            </div>
          ) : (
            /* Final Settlement Calculation & Payment View */
            <div className="flex flex-col h-full bg-white">
              
              {/* Header */}
              <div className="bg-black p-6 text-white flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-amber-400 text-black font-black text-xs px-2.5 py-0.5">
                      Final Closeout
                    </Badge>
                    <span className="text-xs font-bold text-stone-300">Live Prorated Engine</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black mt-1">
                    Final Loan Settlement
                  </h2>
                  <p className="text-xs sm:text-sm font-bold text-stone-300">
                    Borrower: <strong className="text-white">{customer.name}</strong> ({customer.phone || 'No phone'})
                  </p>
                </div>

                <button
                  onClick={handleClose}
                  className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 sm:p-8 space-y-6 overflow-y-auto max-h-[calc(90vh-180px)] bg-white text-black">
                
                {/* Grand Final Settlement Header Display */}
                <div className="bg-white p-6 rounded-3xl border-4 border-black shadow-md text-center space-y-2">
                  <span className="text-xs font-black uppercase tracking-widest text-black block">
                    TOTAL FINAL SETTLEMENT AMOUNT AS OF TODAY
                  </span>
                  <div className="text-4xl sm:text-5xl font-black text-black tracking-tight">
                    {formatCurrency(settlement.totalSettlement)}
                  </div>
                  <span className="text-xs font-black text-black bg-stone-100 px-3.5 py-1 rounded-full border-2 border-black inline-block mt-1">
                    🗓️ Calculated till Today ({format(settlement.settlementDate, 'dd MMMM yyyy')})
                  </span>
                </div>

                {/* Exact "2+2=4" Step-by-Step Rule Display */}
                <div className="bg-white p-5 rounded-3xl border-3 border-black shadow-sm space-y-4">
                  <div className="text-xs font-black uppercase tracking-wider text-black border-b-2 border-black pb-2 flex items-center justify-between">
                    <span>📐 STEP-BY-STEP CALCULATION BREAKDOWN</span>
                    <span className="text-[11px] font-bold text-stone-700">Strict 2+2=4 Rule</span>
                  </div>

                  <div className="space-y-4">
                    {/* Step 1: [Pending Interest] + [Prorated Interest till Today] = [Total Interest Due] */}
                    <div className="bg-white p-4 rounded-2xl border-2 border-black space-y-2">
                      <div className="text-xs font-black text-black uppercase tracking-wide">
                        Step 1: [Pending Interest] + [Prorated Interest till Today] = [Total Interest Due]
                      </div>
                      <div className="text-base sm:text-lg font-black text-black flex flex-wrap items-center gap-2 pt-1">
                        <span className="bg-stone-100 px-2.5 py-1 rounded-xl border border-stone-400">
                          ₹ {settlement.fullMonthsInterest.toLocaleString('en-IN')}
                          <span className="text-xs font-bold text-stone-700 block sm:inline sm:ml-1">({settlement.completedMonths} mo.)</span>
                        </span>
                        <span className="text-xl font-black">+</span>
                        <span className="bg-stone-100 px-2.5 py-1 rounded-xl border border-stone-400">
                          ₹ {settlement.proRataInterest.toLocaleString('en-IN')}
                          <span className="text-xs font-bold text-stone-700 block sm:inline sm:ml-1">({settlement.remainingDays} days prorated)</span>
                        </span>
                        <span className="text-xl font-black">=</span>
                        <span className="bg-black text-white px-3 py-1 rounded-xl font-black text-lg">
                          ₹ {settlement.interestTillToday.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {/* Step 2: [Principal Amount] + [Total Interest Due] = [FINAL SETTLEMENT] */}
                    <div className="bg-white p-4 rounded-2xl border-2 border-black space-y-2">
                      <div className="text-xs font-black text-black uppercase tracking-wide">
                        Step 2: [Principal Amount] + [Total Interest Due] = [FINAL SETTLEMENT]
                      </div>
                      <div className="text-base sm:text-lg font-black text-black flex flex-wrap items-center gap-2 pt-1">
                        <span className="bg-stone-100 px-2.5 py-1 rounded-xl border border-stone-400">
                          ₹ {settlement.principalLeft.toLocaleString('en-IN')}
                          <span className="text-xs font-bold text-stone-700 block sm:inline sm:ml-1">(Principal)</span>
                        </span>
                        <span className="text-xl font-black">+</span>
                        <span className="bg-stone-100 px-2.5 py-1 rounded-xl border border-stone-400">
                          ₹ {settlement.interestTillToday.toLocaleString('en-IN')}
                          <span className="text-xs font-bold text-stone-700 block sm:inline sm:ml-1">(Total Interest)</span>
                        </span>
                        <span className="text-xl font-black">=</span>
                        <span className="bg-black text-white px-3.5 py-1.5 rounded-xl font-black text-xl sm:text-2xl shadow-sm">
                          ₹ {settlement.totalSettlement.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mathematical Formula Details */}
                <div className="bg-white p-5 rounded-2xl border-2 border-black space-y-2 text-xs sm:text-sm">
                  <h4 className="font-black uppercase tracking-wider text-black text-xs flex items-center gap-2">
                    <Clock className="w-4 h-4 text-black" />
                    Formula & Timeline Details
                  </h4>

                  <div className="space-y-2 text-black font-semibold divide-y divide-stone-200">
                    <div className="flex justify-between pt-1">
                      <span>Monthly & Annual Rate:</span>
                      <strong className="text-black font-black">{loan.interestRate}% PM ({settlement.annualRatePercent}% p.a.)</strong>
                    </div>

                    <div className="flex justify-between pt-1">
                      <span>Interest Paid Till / Cycle Date:</span>
                      <strong className="text-black font-black">{formatDate(settlement.interestPaidTill)}</strong>
                    </div>

                    <div className="flex justify-between pt-1">
                      <span>Daily Interest Formula:</span>
                      <span className="text-black font-mono text-[11px] sm:text-xs">
                        (₹{settlement.principalLeft.toLocaleString('en-IN')} × {settlement.annualRatePercent}%) ÷ 365 = <strong className="text-black font-black">₹{settlement.dailyInterest.toFixed(2)}/day</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action Buttons: WhatsApp Quote & Pay Settlement */}
                <div className="space-y-3 pt-2">
                  <Button
                    type="button"
                    onClick={() => setWhatsappPreviewOpen(true)}
                    className="w-full min-h-14 py-3.5 px-4 rounded-2xl bg-black hover:bg-stone-900 active:bg-stone-950 text-white font-black text-base flex items-center justify-center gap-2.5 shadow-md cursor-pointer text-center"
                  >
                    <MessageCircle className="w-5 h-5 shrink-0" />
                    <span>Preview & Send Settlement Quote (Template B)</span>
                  </Button>

                  <Button
                    onClick={handlePaySettlement}
                    disabled={loading}
                    className="w-full min-h-20 h-auto py-5 px-6 rounded-3xl bg-black hover:bg-stone-900 active:bg-stone-950 text-white font-black text-xl sm:text-2xl shadow-xl transition-all active:scale-[0.98] whitespace-normal break-words leading-tight cursor-pointer border-3 border-black"
                  >
                    {loading ? 'Closing Loan...' : `Pay Final Settlement (₹ ${settlement.totalSettlement.toLocaleString('en-IN')})`}
                  </Button>
                </div>

              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* WhatsApp Message Preview Verification Modal */}
      <WhatsAppPreviewDialog
        open={whatsappPreviewOpen}
        onOpenChange={setWhatsappPreviewOpen}
        customerName={customer.name}
        customerPhone={customer.phone || ''}
        title="Final Settlement Quote Preview"
        templateType="final_settlement"
        messageText={finalSettlementMessage}
      />
    </>
  );
}
