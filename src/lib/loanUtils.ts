import { differenceInDays, format, addMonths, isBefore, startOfDay, isEqual } from 'date-fns';
import { Loan, Transaction } from '../types';
import { Timestamp } from 'firebase/firestore';

export const formatDate = (date: Date | null | undefined): string => {
  if (!date) return 'N/A';
  return format(date, 'dd-MM-yyyy');
};

export const formatDisplayDate = (date: Date | null | undefined): string => {
  if (!date) return 'N/A';
  return format(date, 'dd MMM yyyy');
};

/**
 * Returns detailed status of a loan's interest payment cycles.
 * Distinguishes the "Interest Paid Till" date from actual payment transaction dates.
 */
export interface LoanInterestStatus {
  interestPaidTill: Date;
  hasPaidInterest: boolean;
  lastPaidPeriodStart: Date | null;
  lastPaidPeriodEnd: Date | null;
  lastPaymentReceivedDate: Date | null;
  interestDueFrom: Date;
  nextDueDate: Date;
  calculationEndDate: Date;
  formattedPeriodFrom: string;
  formattedPeriodTo: string;
  formattedTotalTime: string;
  unpaidMonths: number;
  extraDays: number;
  monthlyInterest: number;
  interestDue: number;
  paidMonthsCount: number;
  totalInterestPaid: number;
  isAnniversaryToday: boolean;
  isDueToday: boolean;
}

export const getLoanInterestStatus = (
  loan: Loan,
  transactions?: Transaction[],
  targetDate: Date = new Date()
): LoanInterestStatus => {
  const start = loan.startDate ? startOfDay(loan.startDate.toDate()) : startOfDay(new Date());
  const today = startOfDay(targetDate);
  const monthlyInterest = (loan.currentPrincipal * loan.interestRate) / 100;

  if (loan.status === 'closed') {
    const closedDate = loan.closedAt ? loan.closedAt.toDate() : today;
    return {
      interestPaidTill: closedDate,
      hasPaidInterest: true,
      lastPaidPeriodStart: null,
      lastPaidPeriodEnd: null,
      lastPaymentReceivedDate: null,
      interestDueFrom: today,
      nextDueDate: today,
      calculationEndDate: closedDate,
      formattedPeriodFrom: format(start, 'dd-MM-yyyy'),
      formattedPeriodTo: format(closedDate, 'dd-MM-yyyy'),
      formattedTotalTime: 'Closed',
      unpaidMonths: 0,
      extraDays: 0,
      monthlyInterest,
      interestDue: 0,
      paidMonthsCount: 0,
      totalInterestPaid: 0,
      isAnniversaryToday: false,
      isDueToday: false,
    };
  }

  // Filter interest transactions for this loan
  const loanTx = (transactions || []).filter(
    tx => tx.loanId === loan.id && tx.type === 'interest'
  );

  let latestPaidTill: Date | null = null;
  let lastTx: Transaction | null = null;

  // 1. Check for explicit interestPeriodEnd fields
  const explicitTxs = loanTx.filter(tx => tx.interestPeriodEnd);
  if (explicitTxs.length > 0) {
    explicitTxs.forEach(tx => {
      const pEnd = startOfDay(tx.interestPeriodEnd!.toDate());
      if (!latestPaidTill || pEnd > latestPaidTill) {
        latestPaidTill = pEnd;
        lastTx = tx;
      }
    });
  }

  // 2. Backward-compatibility for legacy transactions without interestPeriodEnd
  const legacyTxs = loanTx.filter(tx => !tx.interestPeriodEnd);
  if (legacyTxs.length > 0 && monthlyInterest > 0) {
    const totalLegacyAmount = legacyTxs.reduce((sum, tx) => sum + tx.amount, 0);
    const legacyMonths = Math.floor(totalLegacyAmount / monthlyInterest);
    if (legacyMonths > 0) {
      const derivedEnd = addMonths(start, legacyMonths);
      if (!latestPaidTill || derivedEnd > latestPaidTill) {
        latestPaidTill = derivedEnd;
        lastTx = legacyTxs[legacyTxs.length - 1];
      }
    }
  }

  const hasPaidInterest = latestPaidTill !== null;
  const interestPaidTill = latestPaidTill || start;
  const interestDueFrom = interestPaidTill;
  const nextDueDate = addMonths(interestDueFrom, 1);

  // Determine last paid period details
  let lastPaidPeriodStart: Date | null = null;
  let lastPaidPeriodEnd: Date | null = null;
  let lastPaymentReceivedDate: Date | null = null;

  if (hasPaidInterest && latestPaidTill) {
    lastPaidPeriodEnd = latestPaidTill;
    if (lastTx?.interestPeriodStart) {
      lastPaidPeriodStart = startOfDay(lastTx.interestPeriodStart.toDate());
    } else {
      lastPaidPeriodStart = addMonths(latestPaidTill, -1);
    }

    if (lastTx) {
      lastPaymentReceivedDate = lastTx.receivedDate
        ? lastTx.receivedDate.toDate()
        : (lastTx.date ? lastTx.date.toDate() : null);
    }
  }

  // Count paid months from start to interestPaidTill
  let paidMonthsCount = 0;
  if (hasPaidInterest && latestPaidTill) {
    let pCursor = start;
    while (true) {
      const nextM = addMonths(pCursor, 1);
      if (nextM > latestPaidTill) break;
      paidMonthsCount++;
      pCursor = nextM;
    }
  }

  const totalInterestPaid = loanTx.reduce((sum, tx) => sum + tx.amount, 0);

  // Calculate unpaid full months from interestDueFrom to target date
  let unpaidMonths = 0;
  let cursor = interestDueFrom;
  while (true) {
    const nextAnniversary = addMonths(cursor, 1);
    if (nextAnniversary > today) break;
    unpaidMonths++;
    cursor = nextAnniversary;
  }

  const extraDays = today > cursor ? differenceInDays(today, cursor) : 0;

  // If live interest from loan's accruedInterest field is also tracked, ensure sync
  const savedLive = getLiveInterest(loan);
  let interestDue = unpaidMonths * monthlyInterest;
  if (savedLive > 0 && interestDue === 0 && savedLive >= monthlyInterest) {
    interestDue = savedLive;
    unpaidMonths = Math.max(1, Math.round(savedLive / monthlyInterest));
  } else if (savedLive > 0 && interestDue > 0) {
    interestDue = Math.max(interestDue, savedLive);
  }

  const isAnniversaryToday = start.getDate() === today.getDate();
  const isDueToday = nextDueDate.getDate() === today.getDate() && today >= nextDueDate;

  // Calculate exact period end date and time string
  // If extra days have elapsed, the interest is calculated up to today.
  // If full unpaid months with 0 extra days, it is the exact anniversary cutoff date in the current year.
  // If 0 unpaid months and 0 extra days, it is the next upcoming due date in the current year.
  let calculationEndDate = today;
  if (unpaidMonths > 0 && extraDays === 0) {
    calculationEndDate = cursor;
  } else if (unpaidMonths === 0 && extraDays === 0) {
    calculationEndDate = nextDueDate;
  } else {
    calculationEndDate = today;
  }

  let formattedTotalTime = '1 month(s)';
  if (unpaidMonths > 0 && extraDays > 0) {
    formattedTotalTime = `${unpaidMonths} month(s), ${extraDays} day(s)`;
  } else if (unpaidMonths > 0) {
    formattedTotalTime = `${unpaidMonths} month(s)`;
  } else if (extraDays > 0) {
    formattedTotalTime = `${extraDays} day(s)`;
  }

  const formattedPeriodFrom = format(interestDueFrom, 'dd-MM-yyyy');
  const formattedPeriodTo = format(calculationEndDate, 'dd-MM-yyyy');

  return {
    interestPaidTill,
    hasPaidInterest,
    lastPaidPeriodStart,
    lastPaidPeriodEnd,
    lastPaymentReceivedDate,
    interestDueFrom,
    nextDueDate,
    calculationEndDate,
    formattedPeriodFrom,
    formattedPeriodTo,
    formattedTotalTime,
    unpaidMonths,
    extraDays,
    monthlyInterest,
    interestDue: Math.round(interestDue),
    paidMonthsCount,
    totalInterestPaid,
    isAnniversaryToday,
    isDueToday,
  };
};

/**
 * Pre-fills the most logical next interest period based on loan start date and existing payments.
 */
export const getSuggestedNextInterestPeriod = (
  loan: Loan,
  transactions?: Transaction[],
  numMonths: number = 1
): { start: Date; end: Date } => {
  const status = getLoanInterestStatus(loan, transactions);
  const start = status.interestDueFrom;
  const end = addMonths(start, Math.max(1, numMonths));
  return { start, end };
};

export interface InterestTimelineItem {
  periodStart: Date;
  periodEnd: Date;
  status: 'paid_on_time' | 'paid_late' | 'paid_early' | 'pending' | 'upcoming' | 'needs_verification';
  statusLabel: string;
  receivedDate?: Date;
  paymentAmount?: number;
  notes?: string;
  transaction?: Transaction;
  isCurrent: boolean;
}

/**
 * Builds a clear, senior-friendly timeline of interest periods and their payment status.
 */
export const calculateInterestTimeline = (
  loan: Loan,
  transactions?: Transaction[],
  targetDate: Date = new Date()
): InterestTimelineItem[] => {
  const start = loan.startDate ? startOfDay(loan.startDate.toDate()) : startOfDay(new Date());
  const today = startOfDay(targetDate);
  const monthlyInterest = (loan.currentPrincipal * loan.interestRate) / 100;

  const loanInterestTxs = (transactions || [])
    .filter(tx => tx.loanId === loan.id && tx.type === 'interest')
    .sort((a, b) => (a.date?.toDate().getTime() || 0) - (b.date?.toDate().getTime() || 0));

  // Determine total periods to display (from loan start up to today's cycle + next upcoming cycle)
  let totalMonthsToDisplay = 0;
  while (true) {
    const cycleEnd = addMonths(start, totalMonthsToDisplay + 1);
    totalMonthsToDisplay++;
    if (cycleEnd > today) break;
  }
  // Include at least 1 upcoming period
  totalMonthsToDisplay = Math.max(totalMonthsToDisplay, 1);

  // Build timeline items for each period
  const items: InterestTimelineItem[] = [];

  // Track matched transactions to avoid duplicate linking
  const matchedTxIds = new Set<string>();

  for (let i = 0; i < totalMonthsToDisplay; i++) {
    const pStart = addMonths(start, i);
    const pEnd = addMonths(start, i + 1);

    // 1. Check for explicit transaction matching this period
    let matchedTx = loanInterestTxs.find(tx => {
      if (matchedTxIds.has(tx.id)) return false;
      if (tx.interestPeriodStart && tx.interestPeriodEnd) {
        const txStart = startOfDay(tx.interestPeriodStart.toDate());
        const txEnd = startOfDay(tx.interestPeriodEnd.toDate());
        return isEqual(txStart, pStart) || (txStart <= pStart && txEnd >= pEnd);
      }
      return false;
    });

    // 2. If no explicit match, check legacy sequential match
    if (!matchedTx) {
      const unmatchedLegacyTxs = loanInterestTxs.filter(
        tx => !matchedTxIds.has(tx.id) && !tx.interestPeriodEnd
      );
      if (unmatchedLegacyTxs.length > 0) {
        matchedTx = unmatchedLegacyTxs[0];
      }
    }

    if (matchedTx) {
      matchedTxIds.add(matchedTx.id);
      const recDate = matchedTx.date ? matchedTx.date.toDate() : (matchedTx.receivedDate ? matchedTx.receivedDate.toDate() : pEnd);
      
      let status: InterestTimelineItem['status'] = 'paid_on_time';
      let statusLabel = 'Paid';

      if (!matchedTx.interestPeriodEnd) {
        status = 'needs_verification';
        statusLabel = 'Needs verification';
      } else {
        const diffDays = differenceInDays(startOfDay(recDate), startOfDay(pEnd));
        if (diffDays > 3) {
          status = 'paid_late';
          statusLabel = 'Paid Late';
        } else if (diffDays < -3) {
          status = 'paid_early';
          statusLabel = 'Paid Early';
        } else {
          status = 'paid_on_time';
          statusLabel = 'Paid On-Time';
        }
      }

      items.push({
        periodStart: pStart,
        periodEnd: pEnd,
        status,
        statusLabel,
        receivedDate: recDate,
        paymentAmount: matchedTx.amount,
        notes: matchedTx.notes,
        transaction: matchedTx,
        isCurrent: false,
      });
    } else {
      // Period is unpaid
      const isPastOrCurrent = pEnd <= today || (pStart <= today && pEnd > today);
      const isOverdue = pEnd <= today;

      items.push({
        periodStart: pStart,
        periodEnd: pEnd,
        status: isOverdue ? 'pending' : 'upcoming',
        statusLabel: isOverdue ? 'Pending' : 'Upcoming',
        paymentAmount: monthlyInterest,
        isCurrent: pStart <= today && pEnd > today,
      });
    }
  }

  return items;
};

/**
 * Returns payment timing badge information for a transaction.
 */
export const getPaymentTimingStatus = (tx: Transaction) => {
  if (tx.type !== 'interest') return null;

  if (!tx.interestPeriodEnd) {
    return {
      status: 'legacy',
      label: 'Needs verification',
      colorClass: 'bg-amber-100 text-amber-800 border-amber-200',
    };
  }

  const recDate = tx.date ? tx.date.toDate() : (tx.receivedDate ? tx.receivedDate.toDate() : new Date());
  const periodEnd = tx.interestPeriodEnd.toDate();
  const diffDays = differenceInDays(startOfDay(recDate), startOfDay(periodEnd));

  if (diffDays > 3) {
    return {
      status: 'late',
      label: 'Paid Late',
      colorClass: 'bg-amber-100 text-amber-900 border-amber-300 font-bold',
    };
  } else if (diffDays < -3) {
    return {
      status: 'early',
      label: 'Paid Early',
      colorClass: 'bg-blue-100 text-blue-900 border-blue-300 font-bold',
    };
  }
  return {
    status: 'on_time',
    label: 'Paid On-Time',
    colorClass: 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold',
  };
};

/**
 * Calculates interest based on monthly anniversaries.
 * If isFinal is true, it adds pro-rata interest for remaining days (30 days = 1 month).
 */
export const calculateAccruedInterest = (
  loan: Loan | { startDate: Timestamp, currentPrincipal: number, interestRate: number, status: string }, 
  targetDate: Date = new Date(), 
  isFinal: boolean = false
): number => {
  if (!loan.startDate || loan.status === 'closed') return 0;
  
  const start = startOfDay(loan.startDate.toDate());
  const target = startOfDay(targetDate);
  
  if (isBefore(target, start)) return 0;

  // Calculate full months using anniversary logic
  let months = 0;
  let currentAnniversary = start;
  
  while (true) {
    const nextAnniversary = addMonths(start, months + 1);
    const nextAnniversaryDay = startOfDay(nextAnniversary);
    
    // If the next anniversary is after our target date, we stop counting full months
    if (nextAnniversaryDay > target) break;
    
    months++;
    currentAnniversary = nextAnniversaryDay;
  }

  const monthlyInterest = (loan.currentPrincipal * loan.interestRate) / 100;
  let totalInterest = months * monthlyInterest;

  // Pro-rata calculation for Final Settlement only
  if (isFinal) {
    const remainingDays = differenceInDays(target, currentAnniversary);
    if (remainingDays > 0) {
      // Treat every month as 30 days for pro-rata calculation
      const dailyRate = monthlyInterest / 30;
      totalInterest += remainingDays * dailyRate;
    }
  }

  return Math.round(totalInterest);
};

/**
 * Returns the total interest currently owed.
 * By default, it only shows interest for COMPLETED months.
 * For final settlement, it shows pro-rata interest up to the current day.
 */
export const getLiveInterest = (loan: Loan, isFinal: boolean = false): number => {
  const savedAccrued = loan.accruedInterest || 0;
  const livePending = calculateAccruedInterest(loan, new Date(), isFinal);
  return savedAccrued + livePending;
};

/**
 * Returns the total amount due (Principal + Interest)
 */
export const calculateTotalDue = (loan: Loan, transactions?: Transaction[], targetDate: Date = new Date()): number => {
  if (transactions && transactions.length > 0) {
    const settlement = calculateFinalSettlement(loan, transactions, targetDate);
    return settlement.totalSettlement;
  }
  return loan.currentPrincipal + getLiveInterest(loan, true);
};

export interface FinalSettlementDetails {
  principalLeft: number;
  interestPaidTill: Date;
  lastCycleDate: Date;
  settlementDate: Date;
  monthlyInterest: number;
  annualRatePercent: number;
  dailyInterest: number;
  completedMonths: number;
  remainingDays: number;
  fullMonthsInterest: number;
  proRataInterest: number;
  interestTillToday: number;
  totalSettlement: number;
}

/**
 * Calculates date-aware Final Settlement as of the given settlement date.
 * Strictly calculates Interest accrued from the "Interest Paid Till" date up to the settlement date:
 * - Full completed months from last cycle
 * - Daily Prorated Interest for extra days: Daily Interest = (Principal * Annual Rate) / 365
 */
export const calculateFinalSettlement = (
  loan: Loan,
  transactions?: Transaction[],
  settlementDate: Date = new Date()
): FinalSettlementDetails => {
  const principalLeft = Math.max(0, loan.currentPrincipal);
  const monthlyInterest = (principalLeft * loan.interestRate) / 100;
  const annualRatePercent = loan.interestRate * 12;
  const dailyInterest = principalLeft > 0 ? (principalLeft * (annualRatePercent / 100)) / 365 : 0;
  const target = startOfDay(settlementDate);

  if (loan.status === 'closed' || principalLeft <= 0) {
    return {
      principalLeft: 0,
      interestPaidTill: target,
      lastCycleDate: target,
      settlementDate: target,
      monthlyInterest,
      annualRatePercent,
      dailyInterest: 0,
      completedMonths: 0,
      remainingDays: 0,
      fullMonthsInterest: 0,
      proRataInterest: 0,
      interestTillToday: 0,
      totalSettlement: 0,
    };
  }

  // Determine the date up to which interest was paid
  const status = getLoanInterestStatus(loan, transactions, target);
  const paidTill = startOfDay(status.interestPaidTill);

  if (isBefore(target, paidTill) || isEqual(target, paidTill)) {
    // Already paid up to or beyond target settlement date
    return {
      principalLeft,
      interestPaidTill: paidTill,
      lastCycleDate: paidTill,
      settlementDate: target,
      monthlyInterest,
      annualRatePercent,
      dailyInterest,
      completedMonths: 0,
      remainingDays: 0,
      fullMonthsInterest: 0,
      proRataInterest: 0,
      interestTillToday: 0,
      totalSettlement: principalLeft,
    };
  }

  // Count full completed months from paidTill to settlement date
  let completedMonths = 0;
  let cursor = paidTill;
  while (true) {
    const nextAnniversary = addMonths(paidTill, completedMonths + 1);
    if (startOfDay(nextAnniversary) > target) break;
    completedMonths++;
    cursor = startOfDay(nextAnniversary);
  }

  const lastCycleDate = cursor;
  const remainingDays = differenceInDays(target, lastCycleDate);
  const fullMonthsInterest = completedMonths * monthlyInterest;
  // Prorated daily interest: (Principal * Annual Rate / 100) / 365 * extra days
  const proRataInterest = remainingDays > 0 ? Math.round(dailyInterest * remainingDays) : 0;
  const interestTillToday = Math.round(fullMonthsInterest + proRataInterest);

  return {
    principalLeft,
    interestPaidTill: paidTill,
    lastCycleDate,
    settlementDate: target,
    monthlyInterest,
    annualRatePercent,
    dailyInterest,
    completedMonths,
    remainingDays,
    fullMonthsInterest,
    proRataInterest,
    interestTillToday,
    totalSettlement: principalLeft + interestTillToday,
  };
};

export const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
};

/**
 * Builds Template A: Standard Interest Reminder (Focus on Date-to-Date Calculation)
 * Matching exact user specifications (private, no business name).
 */
export const generateStandardReminderWhatsAppText = ({
  principal,
  rate,
  startDate,
  endDate,
  totalMonthsAndDays,
  interestAmount,
}: {
  principal: number;
  rate: number;
  startDate: string;
  endDate: string;
  totalMonthsAndDays: string;
  interestAmount: number;
}): string => {
  return `🙏 Dear Valued Customer,

This is a gentle reminder regarding your pending interest payment.

━━━━━━━━━━━━━━━━━━━
📋 *Interest Calculation Breakdown*
• Principal Amount : ₹ ${principal.toLocaleString('en-IN')}
• Interest Rate      : ${rate}% per month
• Period From       : ${startDate} 
• Period To           : ${endDate}
• Total Time         : ${totalMonthsAndDays}
━━━━━━━━━━━━━━━━━━━
💰 *Total Interest Due : ₹ ${interestAmount.toLocaleString('en-IN')}*
━━━━━━━━━━━━━━━━━━━

⚠️ _Note: Only the interest amount is requested. Principal repayment is entirely at your convenience._

📅 Please clear the interest as soon as possible. If you have any questions about this calculation, feel free to contact us.

Thank you for being with us — we truly value your trust. 🙏

✅ If you have already paid, kindly ignore this message.
✅ ನೀವು ಈಗಾಗಲೇ ಪಾವತಿಸಿದ್ದರೆ, ದಯವಿಟ್ಟು ಈ ಸಂದೇಶವನ್ನು ನಿರ್ಲಕ್ಷಿಸಿ.`;
};

/**
 * Builds Template B: Final Settlement (Focus on closing the loan)
 * Matching exact user specifications (private, no business name).
 */
export const generateFinalSettlementWhatsAppText = ({
  currentDate,
  principal,
  interestTillToday,
  startDate,
  totalSettlement,
}: {
  currentDate: string;
  principal: number;
  interestTillToday: number;
  startDate: string;
  totalSettlement: number;
}): string => {
  return `🙏 Dear Valued Customer,

Here is the Final Settlement calculation for your loan account as of today (${currentDate}).

━━━━━━━━━━━━━━━━━━━
📋 *Settlement Breakdown*
• Remaining Principal : ₹ ${principal.toLocaleString('en-IN')}
• Pending Interest      : ₹ ${interestTillToday.toLocaleString('en-IN')} (Calculated from ${startDate} to ${currentDate})
━━━━━━━━━━━━━━━━━━━
💰 *Final Amount to Pay : ₹ ${totalSettlement.toLocaleString('en-IN')}*
━━━━━━━━━━━━━━━━━━━

📅 Please pay this amount as soon as possible to formally close your loan account. 

Thank you for being with us — we truly value your trust. 🙏`;
};

/**
 * Builds the default WhatsApp reminder text using Template A.
 */
export const generateWhatsAppReminderText = ({
  principal,
  rate,
  monthsOverdue,
  dueDate,
  interestDue,
}: {
  principal: number;
  rate: number;
  monthsOverdue: number;
  dueDate: string;
  interestDue: number;
}): string => {
  return `🙏 Dear Valued Customer,

This is a gentle reminder regarding your pending interest payment.

━━━━━━━━━━━━━━━━━━━
📋 *Interest Calculation Breakdown*
• Principal Amount : ₹ ${principal.toLocaleString('en-IN')}
• Interest Rate      : ${rate}% per month
• Period To           : ${dueDate}
• Total Time         : ${monthsOverdue} month(s)
━━━━━━━━━━━━━━━━━━━
💰 *Total Interest Due : ₹ ${interestDue.toLocaleString('en-IN')}*
━━━━━━━━━━━━━━━━━━━

⚠️ _Note: Only the interest amount is requested. Principal repayment is entirely at your convenience._

📅 Please clear the interest as soon as possible. If you have any questions about this calculation, feel free to contact us.

Thank you for being with us — we truly value your trust. 🙏

✅ If you have already paid, kindly ignore this message.
✅ ನೀವು ಈಗಾಗಲೇ ಪಾವತಿಸಿದ್ದರೆ, ದಯವಿಟ್ಟು ಈ ಸಂದೇಶವನ್ನು ನಿರ್ಲಕ್ಷಿಸಿ.`;
};

export const formatWhatsAppPhone = (phone: string | undefined): string => {
  if (!phone) return '';
  let clean = phone.replace(/[^0-9]/g, '');
  if (clean.length === 10) {
    clean = `91${clean}`;
  } else if (clean.length === 11 && clean.startsWith('0')) {
    clean = `91${clean.slice(1)}`;
  } else if (clean.length === 12 && clean.startsWith('91')) {
    clean = clean;
  }
  return clean;
};

/**
 * Constructs a wa.me deep link URL with encoded payload and sanitized Indian phone number.
 */
export const getWhatsAppReminderUrl = (
  phone: string | undefined,
  message: string
): string => {
  const formattedPhone = formatWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  return formattedPhone 
    ? `https://wa.me/${formattedPhone}?text=${encoded}` 
    : `https://wa.me/?text=${encoded}`;
};

/**
 * Recalculates the entire interest from a specific start date to now.
 * Uses the monthly anniversary logic.
 */
export const recalculateTotalInterestFromDate = (
  startDate: Date,
  principal: number,
  rate: number,
  toDate: Date = new Date(),
  isFinal: boolean = true
): number => {
  const mockLoan = {
    startDate: Timestamp.fromDate(startDate),
    currentPrincipal: principal,
    interestRate: rate,
    status: 'active'
  };
  return calculateAccruedInterest(mockLoan, toDate, isFinal);
};
