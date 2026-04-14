import { GoogleGenAI } from "@google/genai";
import { CustomerWithLoans, Loan, Transaction } from "../types";
import { formatCurrency } from "../lib/loanUtils";

// Support both process.env (AI Studio) and import.meta.env (Vercel/Vite)
const apiKey = import.meta.env.VITE_GEMINI_API_KEY || (typeof process !== 'undefined' ? process.env.GEMINI_API_KEY : null);

export async function getLedgerInsights(customers: CustomerWithLoans[], loans: Loan[], transactions: Transaction[]) {
  if (!apiKey || apiKey.includes('TODO')) {
    return "AI Insights are currently disabled. Please configure your Gemini API Key. 🔑";
  }

  const ai = new GoogleGenAI({ apiKey });
  const activeLoans = loans.filter(l => l.status === 'active');
  const totalPrincipal = activeLoans.reduce((sum, l) => sum + l.currentPrincipal, 0);
  
  // Prepare a condensed version of the data for the prompt
  const ledgerSummary = {
    totalActiveLoans: activeLoans.length,
    totalPrincipal: formatCurrency(totalPrincipal),
    customers: customers.map(c => ({
      name: c.name,
      activeLoans: c.loans.filter(l => l.status === 'active').length,
      lastTransaction: transactions
        .filter(t => c.loans.some(l => l.id === t.loanId))
        .sort((a, b) => b.date.toMillis() - a.date.toMillis())[0]?.date.toDate().toLocaleDateString() || 'None'
    }))
  };

  const prompt = `
    You are a helpful Financial Assistant for a private money lender. 
    The user's father also uses this app on his Google Pixel, so keep insights simple, clear, and actionable.
    
    Current Ledger State:
    ${JSON.stringify(ledgerSummary, null, 2)}
    
    Provide 3-4 concise bullet points summarizing the ledger's health and any urgent actions.
    Focus on:
    1. Overall health (Total money out).
    2. Any customers who might need a follow-up (based on last transaction).
    3. A positive, encouraging closing note.
    
    Keep it very brief, under 100 words total. Use emojis.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text;
  } catch (error) {
    console.error("Gemini Insight Error:", error);
    return "Could not load AI insights at this time. Keep up the great work! 📈";
  }
}
