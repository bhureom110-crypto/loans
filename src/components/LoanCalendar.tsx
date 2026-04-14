import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { CustomerWithLoans, Loan } from '../types';
import { formatCurrency, formatDate, getLiveInterest } from '../lib/loanUtils';
import { Calendar as CalendarIcon, Phone, User, ArrowRight } from 'lucide-react';
import { Calendar } from './ui/calendar';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { format, isSameDay, addMonths, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';

interface LoanCalendarProps {
  customers: CustomerWithLoans[];
  onSelectCustomer: (id: string) => void;
}

export function LoanCalendar({ customers, onSelectCustomer }: LoanCalendarProps) {
  const [date, setDate] = React.useState<Date | undefined>(new Date());

  const activeLoans = customers.flatMap(c => 
    c.loans.filter(l => l.status === 'active').map(l => ({ ...l, customerName: c.name, customerPhone: c.phone, customerId: c.id }))
  );

  const getDueLoansOnDate = (d: Date) => {
    return activeLoans.filter(loan => {
      const start = loan.startDate.toDate();
      // Due if the day of month matches
      return start.getDate() === d.getDate();
    });
  };

  const selectedDateLoans = date ? getDueLoansOnDate(date) : [];

  // Custom day renderer to show red dots for due dates
  const modifiers = {
    due: (d: Date) => getDueLoansOnDate(d).length > 0
  };

  const modifiersStyles = {
    due: {
      color: 'white',
      backgroundColor: '#ef4444', // red-500
      borderRadius: '50%'
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-4xl font-black text-stone-900 mb-1">Collection Calendar</h2>
        <p className="text-stone-500 font-medium">Red marks indicate payment due dates.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card className="border-stone-200 rounded-[2.5rem] overflow-hidden shadow-xl border-none">
          <CardContent className="p-8 flex justify-center">
            <Calendar
              mode="single"
              selected={date}
              onSelect={setDate}
              className="rounded-md border-none"
              modifiers={modifiers}
              modifiersStyles={modifiersStyles}
            />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-2xl font-black text-stone-900">
              {date ? format(date, 'MMMM do, yyyy') : 'Select a date'}
            </h3>
            <Badge className="bg-stone-900 text-white px-3 py-1 rounded-xl font-bold">
              {selectedDateLoans.length} Due
            </Badge>
          </div>

          <div className="space-y-4">
            {selectedDateLoans.map(loan => (
              <Card 
                key={loan.id} 
                className="border-stone-200 hover:shadow-lg transition-all cursor-pointer rounded-3xl overflow-hidden"
                onClick={() => onSelectCustomer(loan.customerId)}
              >
                <CardContent className="p-6">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-stone-50 rounded-2xl flex items-center justify-center text-stone-400">
                        <User className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="font-black text-xl text-stone-900">{loan.customerName}</h4>
                        <p className="text-sm text-stone-500 font-bold flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {loan.customerPhone}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-stone-400 font-black uppercase tracking-widest mb-1">Total Due</div>
                      <div className="text-xl font-black text-green-600">
                        {formatCurrency(getLiveInterest(loan))}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-stone-50 flex justify-between items-center">
                    <div className="text-sm font-bold text-stone-400">
                      Principal: {formatCurrency(loan.currentPrincipal)}
                    </div>
                    <Button variant="ghost" size="sm" className="font-black text-stone-900 gap-1">
                      View Profile <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
            {selectedDateLoans.length === 0 && (
              <div className="bg-white border-2 border-dashed border-stone-200 rounded-[2rem] p-12 text-center">
                <p className="text-stone-400 font-bold">No collections scheduled for this date.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
