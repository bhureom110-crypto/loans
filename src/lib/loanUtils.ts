import { differenceInDays, format, addMonths, isBefore, startOfDay } from 'date-fns';
import { Loan } from '../types';
import { Timestamp } from 'firebase/firestore';

export const formatDate = (date: Date | null | undefined): string => {
  if (!date) return 'N/A';
  return format(date, 'dd-MM-yyyy');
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
      // Treat every month as 30 days for pro-rata calculation as requested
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
export const calculateTotalDue = (loan: Loan): number => {
  // Total due is always calculated as a final settlement
  return loan.currentPrincipal + getLiveInterest(loan, true);
};

export const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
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
