import React, { useState } from 'react';
import { CustomerWithLoans, Loan, Transaction } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Clock, Phone, TrendingUp, IndianRupee, Send, Copy, Calendar, AlertCircle, ShieldAlert, Sparkles, User, ExternalLink } from 'lucide-react';
import { formatCurrency, formatDate, getLiveInterest } from '../lib/loanUtils';
import { addMonths, startOfDay, differenceInDays } from 'date-fns';
import { AddTransactionDialog } from './AddTransactionDialog';

interface InterestRemindersProps {
  customers: CustomerWithLoans[];
  onSelectCustomer: (id: string) => void;
}

export function InterestReminders({ customers, onSelectCustomer }: InterestRemindersProps) {
  const [copied, setCopied] = useState(false);

  const homePhone = '861818198659';
  const dadPhone = '9449625791';
  const dadName = 'Mr. Vishwanath';

  // 1. Core calculation & classification
  const activeLoansWithCustomers = customers.flatMap(customer => 
    (customer.loans || [])
      .filter(l => l.status === 'active')
      .map(loan => ({
        loan,
        customer
      }))
  );

  const today = new Date();
  const currentDayOfMonth = today.getDate();

  const processedLoans = activeLoansWithCustomers.map(({ loan, customer }) => {
    const start = loan.startDate.toDate();
    const startDay = start.getDate();
    const liveInt = getLiveInterest(loan);
    const monthlyInterest = (loan.currentPrincipal * loan.interestRate) / 100;
    
    // Calculate precise months outstanding
    const unpaidMonths = monthlyInterest > 0 ? Math.max(0, Math.round(liveInt / monthlyInterest)) : 0;
    
    // Check if anniversary is today
    const isAnniversaryToday = startDay === currentDayOfMonth;

    // Period from and to dates
    let periodFrom = start;
    let periodTo = today;
    
    let totalMonthsAccrued = 0;
    while (true) {
      const nextAnniv = addMonths(start, totalMonthsAccrued + 1);
      if (nextAnniv > today) break;
      totalMonthsAccrued++;
    }

    if (unpaidMonths > 0) {
      periodTo = addMonths(start, totalMonthsAccrued);
      periodFrom = addMonths(start, Math.max(0, totalMonthsAccrued - unpaidMonths));
    } else {
      periodFrom = addMonths(start, Math.max(0, totalMonthsAccrued - 1));
      periodTo = addMonths(start, totalMonthsAccrued);
    }

    // Prioritization / Classification logic:
    // 1: Fresh Due Today (unpaidMonths matches, anniversary is literally today!)
    // 2: Routine Ongoing Due (unpaidMonths === 1 or near overdue, anniversary passed recently)
    // 3: Overdue / Not Paying "Again & again" (unpaidMonths >= 2 - listed towards the bottom)
    // 4: Up to Date
    let priority = 4;
    let statusLabel = 'Up to Date';
    let themeColor = 'bg-stone-100 text-stone-600';

    if (unpaidMonths > 1) {
      priority = 3; // "not paying again and again" -> bottom of dues list
      statusLabel = `${unpaidMonths} Months Overdue (Focus Later)`;
      themeColor = 'bg-stone-100 text-stone-500 border border-stone-200';
    } else if (unpaidMonths === 1) {
      if (isAnniversaryToday) {
        priority = 1; // FRESH TODAY'S DUE -> Top Priority!
        statusLabel = 'Fresh Due Today';
        themeColor = 'bg-emerald-500 text-white font-black animate-pulse';
      } else {
        priority = 2; // Ongoing routine due
        statusLabel = 'Routine Due (1 Month)';
        themeColor = 'bg-amber-100 text-amber-800 font-bold border border-amber-200';
      }
    } else if (unpaidMonths === 0 && isAnniversaryToday) {
      // Just paid or fully caught up for today
      priority = 4;
      statusLabel = 'Caught Up / Paid For Month';
      themeColor = 'bg-green-100 text-green-800 font-bold';
    }

    return {
      loan,
      customer,
      unpaidMonths,
      isAnniversaryToday,
      periodFrom,
      periodTo,
      priority,
      statusLabel,
      themeColor,
      monthlyInterest,
      liveInt
    };
  }).filter(pl => pl.liveInt > 0); // Only keep items that have unpaid interest due

  // Sort processed list:
  // 1. Priority tier first (Fresh Due Today, then Routine Due, then Chronic)
  // 2. Unpaid months from low to high (so smaller overdue months are at the top, higher ones are pushed to the bottom)
  // 3. Larger live interest amount inside matching tiers
  const sortedReminders = [...processedLoans].sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    if (a.unpaidMonths !== b.unpaidMonths) {
      return a.unpaidMonths - b.unpaidMonths; // Low to high
    }
    return b.liveInt - a.liveInt;
  });

  // Calculate global dues statistics
  const freshDuesCount = sortedReminders.filter(pl => pl.priority === 1).length;
  const ongoingDuesCount = sortedReminders.filter(pl => pl.priority === 2).length;
  const chronicOverdueCount = sortedReminders.filter(pl => pl.priority === 3).length;
  const totalDueAmount = sortedReminders.reduce((sum, pl) => sum + pl.liveInt, 0);

  // Helper to format a single customer due card with premium high-contrast box layout for WhatsApp
  // Designed specifically to be minimal, clean, and highly readable for Mr. Vishwanath (68 years old)
  const formatCompactDueBoxForWhatsApp = (pl: typeof sortedReminders[0], index?: number) => {
    const formattedInt = formatCurrency(pl.liveInt).toUpperCase();
    const formattedPrincipal = formatCurrency(pl.loan.currentPrincipal).toUpperCase();
    const periodStr = `${formatDate(pl.periodFrom)} to ${formatDate(pl.periodTo)}`;
    const numPrefix = index !== undefined ? `${index}. ` : "";
    
    return `----------------------------
👤 *${numPrefix}NAME:* ${pl.customer.name.toUpperCase()}
💰 *INTEREST DUE:* *${formattedInt}*
🗓️ *PERIOD:* ${periodStr}
💵 *PRINCIPAL:* ${formattedPrincipal}
⚠️ *OVERDUE:* *${pl.unpaidMonths} MONTH(S)*
----------------------------`;
  };

  // Generate Report Message for WhatsApp Summary
  const generateSummaryReportText = () => {
    const dateStr = formatDate(today);
    let text = `*📋 DAILY INTEREST COLLECTION REPORT*
*DATE:* ${dateStr}
*TOTAL COLLECTABLE:* *${formatCurrency(totalDueAmount)}*
=========================

`;

    let globalIndex = 1;

    const freshList = sortedReminders.filter(pl => pl.priority === 1);
    if (freshList.length > 0) {
      text += `*🔥 [TIER 1] FRESH DUES TODAY (URGENT):*\n`;
      freshList.forEach(pl => {
        text += formatCompactDueBoxForWhatsApp(pl, globalIndex++) + `\n`;
      });
      text += `\n`;
    }

    const ongoingList = sortedReminders.filter(pl => pl.priority === 2);
    if (ongoingList.length > 0) {
      text += `*⚡ [TIER 2] ONGOING ROUTINE COLLECTS:*\n`;
      ongoingList.forEach(pl => {
        text += formatCompactDueBoxForWhatsApp(pl, globalIndex++) + `\n`;
      });
      text += `\n`;
    }

    const chronicList = sortedReminders.filter(pl => pl.priority === 3);
    if (chronicList.length > 0) {
      text += `*⚠️ [TIER 3] DELAYED OVERDUES (LATER FOCUS):*\n`;
      chronicList.forEach(pl => {
        text += formatCompactDueBoxForWhatsApp(pl, globalIndex++) + `\n`;
      });
    }

    if (sortedReminders.length === 0) {
      text += `All clients are fully caught up with no dues! ✅\n\n`;
    }

    text += `_Report generated dynamically. Tap client names in the app to record transactions._`;
    return text;
  };

  const reportText = generateSummaryReportText();

  const sendWhatsAppReport = (phone: string) => {
    const url = `https://wa.me/91${phone}?text=${encodeURIComponent(reportText)}`;
    window.open(url, '_blank');
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const sendPersonalReminder = (pl: typeof sortedReminders[0]) => {
    const formattedInt = formatCurrency(pl.liveInt).toUpperCase();
    const formattedPrincipal = formatCurrency(pl.loan.currentPrincipal).toUpperCase();
    const periodStr = `${formatDate(pl.periodFrom)} to ${formatDate(pl.periodTo)}`;

    const text = `*📢 INTEREST DUE REMINDER*
----------------------------
👤 *NAME:* ${pl.customer.name.toUpperCase()}
💰 *INTEREST AMOUNT:* *${formattedInt}*
🗓️ *PERIOD:* ${periodStr}
💵 *PRINCIPAL:* ${formattedPrincipal}
⚠️ *OVERDUE:* *${pl.unpaidMonths} MONTH(S)*
----------------------------

Kindly clear the outstanding interest payment. Please ignore this reminder if paid already. Thank you!

_Sent on behalf of Mr. Vishwanath_`;
    
    // Strip special characters and check starting digits (ensure proper routing prefix)
    let cleanedPhone = pl.customer.phone.replace(/[^0-9]/g, '');
    if (cleanedPhone.length === 10) {
      cleanedPhone = '91' + cleanedPhone;
    }
    const url = `https://wa.me/${cleanedPhone}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-6">
      {/* 2-Tier Visual Overview Widget */}
      <Card className="border border-stone-200/80 shadow-lg shadow-stone-100 rounded-[2rem] overflow-hidden bg-white">
        <div className="bg-stone-900 px-6 py-5 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-red-500/15 p-2 rounded-xl border border-red-500/20 text-red-400">
              <Clock className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h3 className="text-lg md:text-xl font-black">Today's Interest Reminders</h3>
              <p className="text-xs text-stone-400 font-medium">Auto-sorted: fresh today dues first, persistent non-payers at bottom</p>
            </div>
          </div>
          <div className="flex gap-2.5 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={copyToClipboard}
              className="rounded-xl font-bold text-xs h-9 text-slate-200 hover:text-white border-stone-700 bg-stone-800 hover:bg-stone-700 select-none gap-1.5"
            >
              {copied ? <Clock className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy All Text'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => sendWhatsAppReport(homePhone)}
              className="rounded-xl font-bold text-xs h-9 border-stone-700 bg-green-900/40 text-emerald-300 hover:bg-green-900/60 gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Report to Home
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => sendWhatsAppReport(dadPhone)}
              className="rounded-xl font-bold text-xs h-9 border-stone-700 bg-amber-950/40 text-amber-300 hover:bg-amber-950/60 gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Report to Dad
            </Button>
          </div>
        </div>

        <CardContent className="p-0">
          {/* Diagnostic Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-stone-100 bg-stone-50/50">
            <div className="p-4 text-center border-r border-stone-100">
              <span className="block text-[10px] text-stone-400 uppercase font-black tracking-widest">Total Interest Due</span>
              <span className="text-lg sm:text-xl font-extrabold text-stone-900">{formatCurrency(totalDueAmount)}</span>
            </div>
            <div className="p-4 text-center border-r border-stone-100 bg-emerald-50/30">
              <span className="block text-[10px] text-emerald-600 uppercase font-black tracking-widest">Fresh Due Today</span>
              <span className="text-lg sm:text-xl font-extrabold text-emerald-600">{freshDuesCount} People</span>
            </div>
            <div className="p-4 text-center border-r border-stone-100">
              <span className="block text-[10px] text-amber-600 uppercase font-black tracking-widest">Ongoing Routine</span>
              <span className="text-lg sm:text-xl font-extrabold text-amber-600">{ongoingDuesCount} People</span>
            </div>
            <div className="p-4 text-center">
              <span className="block text-[10px] text-stone-500 uppercase font-black tracking-widest">Chronic / Focus Later</span>
              <span className="text-lg sm:text-xl font-extrabold text-stone-500">{chronicOverdueCount} People</span>
            </div>
          </div>

          {sortedReminders.length > 0 ? (
            <div className="overflow-x-auto">
              {/* Desktop Table View */}
              <table className="hidden md:table w-full text-left border-collapse">
                <thead>
                  <tr className="bg-stone-50/70 text-[10px] uppercase font-black text-stone-400 tracking-wider border-b border-stone-100">
                    <th className="py-3 px-5">Customer Name & Phone</th>
                    <th className="py-3 px-4">Borrow Details (Principal & Rate)</th>
                    <th className="py-3 px-4">Accrual Period</th>
                    <th className="py-3 px-4 text-right">Months Unpaid & Status</th>
                    <th className="py-3 px-4 text-right">Outstanding Interest</th>
                    <th className="py-3 px-5 text-right">Workflow Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm font-medium">
                  {sortedReminders.map((pl, idx) => {
                    const activeLoans = pl.customer.loans.filter(l => l.id === pl.loan.id);
                    return (
                      <tr 
                        key={`${pl.customer.id}-${pl.loan.id}-${idx}`} 
                        className={`hover:bg-stone-50/40 transition-colors ${pl.priority === 1 ? 'bg-emerald-50/15' : ''}`}
                      >
                        {/* Column 1: Customer Details */}
                        <td className="py-4 px-5">
                          <div 
                            className="font-bold text-stone-900 cursor-pointer hover:underline flex items-center gap-1.5"
                            onClick={() => onSelectCustomer(pl.customer.id)}
                          >
                            <User className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                            {pl.customer.name}
                          </div>
                          <div className="text-xs text-stone-400 font-medium flex items-center gap-1 mt-0.5">
                            <span className="font-mono">{pl.customer.phone}</span>
                          </div>
                        </td>

                        {/* Column 2: Principal & Rate */}
                        <td className="py-4 px-4">
                          <div className="text-stone-900 font-bold font-mono">
                            {formatCurrency(pl.loan.currentPrincipal)}
                          </div>
                          <div className="text-xs text-stone-400 font-semibold uppercase tracking-widest mt-0.5">
                            Rate: {pl.loan.interestRate}% PM
                          </div>
                        </td>

                        {/* Column 3: Billing period */}
                        <td className="py-4 px-4">
                          <div className="text-stone-700 text-xs flex items-center gap-1 font-semibold">
                            <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                            {formatDate(pl.periodFrom)} <span className="text-stone-300">to</span> {formatDate(pl.periodTo)}
                          </div>
                        </td>

                        {/* Column 4: Months Unpaid & Status */}
                        <td className="py-4 px-4 text-right">
                          <Badge className={`${pl.themeColor} rounded-full text-[10px] px-2.5 py-1 uppercase tracking-wider`}>
                            {pl.statusLabel}
                          </Badge>
                          <div className="text-[10px] text-stone-400 mt-1 font-bold">
                            {pl.priority === 1 ? '🔥 URGENT IN-GRID' : pl.priority === 3 ? '💤 PERSISTENT DELAY' : '✅ STEADY CYCLE'}
                          </div>
                        </td>

                        {/* Column 5: Interest Amount & Total */}
                        <td className="py-4 px-4 text-right">
                          <div className="text-base font-black text-rose-600 font-mono">
                            {formatCurrency(pl.liveInt)}
                          </div>
                          <div className="text-[10px] text-stone-400 mt-0.5 font-bold uppercase">
                            Total Due: {formatCurrency(pl.loan.currentPrincipal + pl.liveInt)}
                          </div>
                        </td>

                        {/* Column 6: Actions */}
                        <td className="py-4 px-5">
                          <div className="flex gap-2 justify-end">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => sendPersonalReminder(pl)}
                              className="rounded-xl font-bold text-xs h-9 px-3 border-stone-200 text-green-600 hover:bg-green-50 hover:border-green-300 gap-1"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Ping WA
                            </Button>
                            
                            <AddTransactionDialog loan={pl.loan} type="interest">
                              <Button className="bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs h-9 px-3 rounded-xl shadow-sm">
                                Collect
                              </Button>
                            </AddTransactionDialog>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Mobile Card Stack View */}
              <div className="md:hidden divide-y divide-stone-100">
                {sortedReminders.map((pl, idx) => (
                  <div 
                    key={`${pl.customer.id}-${pl.loan.id}-${idx}-mobile`} 
                    className={`p-5 space-y-4 ${pl.priority === 1 ? 'bg-emerald-50/15' : 'bg-white'}`}
                  >
                    {/* Header: Customer & Amount */}
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 
                          className="font-black text-base text-stone-900 flex items-center gap-1"
                          onClick={() => onSelectCustomer(pl.customer.id)}
                        >
                          {pl.customer.name}
                        </h4>
                        <p className="text-xs text-stone-400 font-semibold font-mono mt-0.5">{pl.customer.phone}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-black text-rose-600 font-mono block">
                          {formatCurrency(pl.liveInt)}
                        </span>
                        <Badge className={`${pl.themeColor} text-[9px] px-2 py-0.5 uppercase tracking-wide mt-1 inline-block`}>
                          {pl.statusLabel}
                        </Badge>
                      </div>
                    </div>

                    {/* Breakdown specifics columns as custom panel */}
                    <div className="grid grid-cols-2 gap-3 bg-stone-50 p-3 rounded-2xl text-xs">
                      <div>
                        <span className="text-stone-400 uppercase font-black tracking-widest text-[9px] block">Principal</span>
                        <span className="text-stone-900 font-extrabold font-mono">{formatCurrency(pl.loan.currentPrincipal)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-stone-400 uppercase font-black tracking-widest text-[9px] block">Monthly Rate</span>
                        <span className="text-stone-900 font-extrabold font-mono">{pl.loan.interestRate}% PM</span>
                      </div>
                      <div className="col-span-2 border-t border-stone-200/50 pt-2 mt-1">
                        <span className="text-stone-400 uppercase font-black tracking-widest text-[9px] block">Accrual Period</span>
                        <span className="text-stone-700 font-semibold mt-0.5 flex items-center gap-1 text-[11px]">
                          <Calendar className="w-3 h-3 text-stone-400 shrink-0" />
                          {formatDate(pl.periodFrom)} to {formatDate(pl.periodTo)}
                        </span>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex gap-2.5">
                      <Button
                        variant="outline"
                        className="flex-1 rounded-xl h-11 border-stone-200 text-green-600 hover:bg-green-50 font-black text-xs gap-1.5"
                        onClick={() => sendPersonalReminder(pl)}
                      >
                        <Send className="w-4 h-4" />
                        Ping WhatsApp
                      </Button>
                      <AddTransactionDialog loan={pl.loan} type="interest">
                        <Button className="flex-1 bg-stone-900 hover:bg-stone-800 text-white font-black text-xs h-11 rounded-xl shadow-sm">
                          Collect Interest
                        </Button>
                      </AddTransactionDialog>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-10 text-center bg-stone-50/20 text-stone-400">
              <Clock className="w-10 h-10 text-stone-300 mx-auto mb-3" />
              <p className="font-bold text-sm">No Outstanding Dues Found!</p>
              <p className="text-xs mt-1 text-stone-400">All current clients are up to date with their interest payments.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
