import { Timestamp } from 'firebase/firestore';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address?: string;
  createdAt: Timestamp;
}

export interface Loan {
  id: string;
  customerId: string;
  principalAmount: number;
  currentPrincipal: number;
  interestRate: number;
  startDate: Timestamp;
  status: 'active' | 'closed';
  lastInterestCalculationDate?: Timestamp;
  accruedInterest: number;
  closedAt?: Timestamp;
}

export interface Transaction {
  id: string;
  loanId: string;
  amount: number;
  type: 'interest' | 'principal' | 'final';
  date: Timestamp; // Actual Payment Received Date
  receivedDate?: Timestamp; // Explicit payment received date
  interestPeriodStart?: Timestamp; // Start of period covered (e.g. 23-08-2026)
  interestPeriodEnd?: Timestamp; // End of period covered (e.g. 23-09-2026)
  createdAt?: Timestamp; // Record entry timestamp
  notes?: string;
}

export interface CustomerWithLoans extends Customer {
  loans: Loan[];
  totalPrincipal: number;
  totalAccruedInterest: number;
}
