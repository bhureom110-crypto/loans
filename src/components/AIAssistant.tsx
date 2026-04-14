import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Sparkles, RefreshCw, ChevronRight, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getLedgerInsights } from '../services/geminiService';
import { CustomerWithLoans, Loan, Transaction } from '../types';
import { Button } from './ui/button';

interface AIAssistantProps {
  customers: CustomerWithLoans[];
  loans: Loan[];
  transactions: Transaction[];
}

export function AIAssistant({ customers, loans, transactions }: AIAssistantProps) {
  const [insights, setInsights] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const fetchInsights = async () => {
    if (customers.length === 0) return;
    setLoading(true);
    try {
      const result = await getLedgerInsights(customers, loans, transactions);
      setInsights(result || "No insights available right now. Keep tracking! 📈");
    } catch (error) {
      console.error(error);
      setInsights("Could not load AI insights. Check your connection! 🌐");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInsights();
  }, [customers.length, loans.length]);

  if (customers.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-8"
    >
      <Card className="border-none shadow-xl bg-gradient-to-br from-stone-900 to-stone-800 text-white rounded-[2.5rem] overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between p-6 pb-2">
          <CardTitle className="text-xl font-black flex items-center gap-3">
            <div className="p-2 bg-white/10 rounded-xl">
              <Sparkles className="w-5 h-5 text-yellow-400 fill-yellow-400" />
            </div>
            AI Insights
          </CardTitle>
          <div className="flex gap-2">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={fetchInsights}
              disabled={loading}
              className="text-white/40 hover:text-white hover:bg-white/10 rounded-xl h-10 w-10 p-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setExpanded(!expanded)}
              className="text-white/40 hover:text-white hover:bg-white/10 rounded-xl h-10 w-10 p-0"
            >
              {expanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
            </Button>
          </div>
        </CardHeader>
        
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <CardContent className="p-6 pt-2">
                {loading ? (
                  <div className="space-y-3 py-4">
                    <div className="h-4 bg-white/5 rounded-full w-3/4 animate-pulse" />
                    <div className="h-4 bg-white/5 rounded-full w-1/2 animate-pulse" />
                    <div className="h-4 bg-white/5 rounded-full w-2/3 animate-pulse" />
                  </div>
                ) : (
                  <div className="prose prose-invert max-w-none">
                    <div className="text-stone-300 font-medium leading-relaxed whitespace-pre-line text-lg">
                      {insights}
                    </div>
                  </div>
                )}
                <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-[10px] text-white/30 font-black uppercase tracking-widest">
                  <span>Powered by Gemini 3 Flash</span>
                  <span>Updated just now</span>
                </div>
              </CardContent>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
    </motion.div>
  );
}
