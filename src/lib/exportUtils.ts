import { CustomerWithLoans, Loan, Transaction } from '../types';
import { format } from 'date-fns';
import { getLiveInterest } from './loanUtils';

export const exportToCSV = (customers: CustomerWithLoans[], loans: Loan[], transactions: Transaction[]) => {
  const rows: string[][] = [];

  // --- CUSTOMERS & LOANS SECTION ---
  rows.push(['--- CUSTOMERS AND ACTIVE LOANS ---']);
  rows.push(['Customer Name', 'Phone', 'Address', 'Loan ID', 'Status', 'Principal Amount', 'Current Principal', 'Interest Rate (%)', 'Accrued Interest', 'Total Due', 'Start Date', 'Closed Date']);

  customers.forEach(customer => {
    const customerLoans = loans.filter(l => l.customerId === customer.id);
    
    if (customerLoans.length === 0) {
      rows.push([customer.name, customer.phone, customer.address || '', 'N/A', 'No Loans', '0', '0', '0', '0', '0', 'N/A', 'N/A']);
    } else {
      customerLoans.forEach(loan => {
        const liveInterest = getLiveInterest(loan);
        const totalDue = loan.currentPrincipal + liveInterest;
        
        rows.push([
          customer.name,
          customer.phone,
          customer.address || '',
          loan.id,
          loan.status.toUpperCase(),
          loan.principalAmount.toString(),
          loan.currentPrincipal.toString(),
          loan.interestRate.toString(),
          liveInterest.toString(),
          totalDue.toString(),
          loan.startDate ? format(loan.startDate.toDate(), 'dd-MM-yyyy') : 'N/A',
          loan.closedAt ? format(loan.closedAt.toDate(), 'dd-MM-yyyy') : 'N/A'
        ]);
      });
    }
  });

  rows.push([]);
  rows.push([]);

  // --- TRANSACTIONS SECTION ---
  rows.push(['--- TRANSACTION HISTORY ---']);
  rows.push(['Date', 'Time', 'Customer Name', 'Loan ID', 'Type', 'Amount (INR)', 'Notes']);

  // Sort transactions by date descending
  const sortedTx = [...transactions].sort((a, b) => b.date.toMillis() - a.date.toMillis());

  sortedTx.forEach(tx => {
    const loan = loans.find(l => l.id === tx.loanId);
    const customer = customers.find(c => c.id === loan?.customerId);
    
    rows.push([
      tx.date ? format(tx.date.toDate(), 'dd-MM-yyyy') : 'N/A',
      tx.date ? format(tx.date.toDate(), 'HH:mm:ss') : 'N/A',
      customer?.name || 'Unknown',
      tx.loanId,
      tx.type.toUpperCase(),
      tx.amount.toString(),
      tx.notes || ''
    ]);
  });

  rows.push([]);
  rows.push(['--- END OF REPORT ---']);
  rows.push([`Generated on: ${format(new Date(), 'dd-MM-yyyy HH:mm:ss')}`]);

  const csvContent = rows.map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `loan_ledger_export_${format(new Date(), 'ddMMyyyy_HHmm')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
