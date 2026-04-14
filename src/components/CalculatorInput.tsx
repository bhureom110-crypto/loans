import React, { useState } from 'react';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Calculator, Delete, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

interface CalculatorInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  className?: string;
  label?: string;
}

export function CalculatorInput({ value, onChange, placeholder, id, className, label }: CalculatorInputProps) {
  const [display, setDisplay] = useState(value || '0');
  const [equation, setEquation] = useState('');

  const handleCalc = (btn: string) => {
    if (btn === 'C') {
      setDisplay('0');
      setEquation('');
    } else if (btn === '=') {
      try {
        // Simple eval-like logic for basic math
        const result = Function(`'use strict'; return (${equation || display})`)();
        setDisplay(result.toString());
        setEquation(result.toString());
        onChange(result.toString());
      } catch (e) {
        setDisplay('Error');
      }
    } else if (btn === 'del') {
      const next = display.length > 1 ? display.slice(0, -1) : '0';
      setDisplay(next);
      setEquation(next);
    } else {
      const next = display === '0' ? btn : display + btn;
      setDisplay(next);
      setEquation(next);
    }
  };

  return (
    <div className="space-y-2">
      {label && <label className="text-sm font-medium text-stone-600">{label}</label>}
      <div className="relative">
        <Input
          id={id}
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`pr-12 h-14 rounded-2xl border-stone-200 text-xl font-bold ${className}`}
        />
        <Popover>
          <PopoverTrigger render={
            <Button 
              variant="ghost" 
              size="icon" 
              className="absolute right-2 top-1/2 -translate-y-1/2 h-10 w-10 text-stone-400 hover:text-stone-900"
            >
              <Calculator className="w-6 h-6" />
            </Button>
          } />
          <PopoverContent className="w-64 p-4 rounded-[2rem] shadow-2xl border-none bg-stone-900 text-white" align="end">
            <div className="space-y-4">
              <div className="text-right p-4 bg-stone-800 rounded-2xl">
                <div className="text-xs text-stone-400 h-4 overflow-hidden">{equation}</div>
                <div className="text-2xl font-black truncate">{display}</div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {['7', '8', '9', '/'].map(b => <CalcBtn key={b} label={b} onClick={() => handleCalc(b)} />)}
                {['4', '5', '6', '*'].map(b => <CalcBtn key={b} label={b} onClick={() => handleCalc(b)} />)}
                {['1', '2', '3', '-'].map(b => <CalcBtn key={b} label={b} onClick={() => handleCalc(b)} />)}
                {['0', '.', '=', '+'].map(b => <CalcBtn key={b} label={b} onClick={() => handleCalc(b)} variant={b === '=' ? 'primary' : 'secondary'} />)}
                <CalcBtn label="C" onClick={() => handleCalc('C')} variant="destructive" className="col-span-2" />
                <CalcBtn label="DEL" onClick={() => handleCalc('del')} variant="secondary" className="col-span-2" />
              </div>
              <Button 
                className="w-full bg-white text-stone-900 hover:bg-stone-100 font-black rounded-xl"
                onClick={() => {
                  onChange(display);
                }}
              >
                Use Value
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

function CalcBtn({ label, onClick, variant = 'secondary', className }: { label: string, onClick: () => void, variant?: 'primary' | 'secondary' | 'destructive', className?: string, key?: string }) {
  const base = "h-12 rounded-xl font-black text-lg transition-all active:scale-95";
  const variants = {
    primary: "bg-green-600 text-white hover:bg-green-700",
    secondary: "bg-stone-800 text-white hover:bg-stone-700",
    destructive: "bg-red-600 text-white hover:bg-red-700"
  };
  
  return (
    <Button className={`${base} ${variants[variant]} ${className}`} onClick={onClick}>
      {label}
    </Button>
  );
}
