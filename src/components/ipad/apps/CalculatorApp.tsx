import { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';

export function CalculatorApp() {
  const [display, setDisplay] = useState('0');
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [operator, setOperator] = useState<string | null>(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [expression, setExpression] = useState('');

  const inputDigit = (digit: string) => {
    if (waitingForOperand) {
      setDisplay(digit);
      setWaitingForOperand(false);
    } else {
      setDisplay((prev) => (prev === '0' ? digit : prev.length < 12 ? prev + digit : prev));
    }
  };

  const inputDecimal = () => {
    if (waitingForOperand) {
      setDisplay('0.');
      setWaitingForOperand(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay((prev) => prev + '.');
    }
  };

  const clearAll = () => {
    setDisplay('0');
    setPrevValue(null);
    setOperator(null);
    setWaitingForOperand(false);
    setExpression('');
  };

  const backspace = () => {
    if (waitingForOperand) return;
    setDisplay((prev) => (prev.length > 1 ? prev.slice(0, -1) : '0'));
  };

  const toggleSign = () => {
    const val = parseFloat(display);
    if (val === 0) return;
    setDisplay(String(val * -1));
  };

  const inputPercent = () => {
    const val = parseFloat(display);
    setDisplay(String(Number((val / 100).toPrecision(10))));
  };

  const compute = (left: number, right: number, op: string): number => {
    switch (op) {
      case '+':
        return left + right;
      case '-':
        return left - right;
      case '×':
        return left * right;
      case '÷':
        return right === 0 ? 0 : left / right;
      default:
        return right;
    }
  };

  const performOperation = (nextOp: string) => {
    const inputValue = parseFloat(display);
    if (prevValue === null) {
      setPrevValue(inputValue);
      setExpression(`${inputValue} ${nextOp}`);
    } else if (operator && !waitingForOperand) {
      const result = Number(compute(prevValue, inputValue, operator).toPrecision(10));
      setPrevValue(result);
      setDisplay(String(result));
      setExpression(`${result} ${nextOp}`);
    } else {
      setExpression(`${prevValue} ${nextOp}`);
    }
    setWaitingForOperand(true);
    setOperator(nextOp);
  };

  const handleEquals = () => {
    if (operator === null || prevValue === null) return;
    const inputValue = parseFloat(display);
    if (operator === '÷' && inputValue === 0) {
      setDisplay('خطأ');
      setPrevValue(null);
      setOperator(null);
      setExpression('');
      setWaitingForOperand(true);
      return;
    }
    const result = Number(compute(prevValue, inputValue, operator).toPrecision(10));
    setExpression(`${prevValue} ${operator} ${inputValue} =`);
    setDisplay(String(result));
    setPrevValue(null);
    setOperator(null);
    setWaitingForOperand(true);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') inputDigit(e.key);
      else if (e.key === '.') inputDecimal();
      else if (e.key === '+') performOperation('+');
      else if (e.key === '-') performOperation('-');
      else if (e.key === '*') performOperation('×');
      else if (e.key === '/') performOperation('÷');
      else if (e.key === 'Enter' || e.key === '=') handleEquals();
      else if (e.key === 'Escape') clearAll();
      else if (e.key === 'Backspace') backspace();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const btnBase =
    'h-14 sm:h-16 rounded-2xl font-mono text-xl font-semibold transition-transform active:scale-95 flex items-center justify-center select-none';

  return (
    <div className="min-h-full w-full bg-[#050505] flex items-center justify-center p-5 animate-fade-in">
      <div className="w-full max-w-[360px] rounded-3xl bg-[#0D0D10] border border-[#26262B] p-5 shadow-2xl">
        <div className="px-2 pt-4 pb-5 text-left" dir="ltr">
          <p className="h-5 text-xs text-[#A1A1AA] font-mono tabular-nums truncate">{expression}</p>
          <p className="text-5xl font-mono font-semibold text-white tabular-nums tracking-tight truncate mt-1">
            {display}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-3" dir="ltr">
          <button type="button" onClick={clearAll} className={`${btnBase} bg-[#27272A] hover:bg-[#3F3F46] text-white text-lg`}>
            AC
          </button>
          <button type="button" onClick={toggleSign} className={`${btnBase} bg-[#27272A] hover:bg-[#3F3F46] text-white text-lg`}>
            ±
          </button>
          <button type="button" onClick={inputPercent} className={`${btnBase} bg-[#27272A] hover:bg-[#3F3F46] text-white text-lg`}>
            %
          </button>
          <button
            type="button"
            onClick={() => performOperation('÷')}
            className={`${btnBase} ${
              operator === '÷' && waitingForOperand ? 'bg-white text-[#DC2626]' : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
            } text-2xl`}
          >
            ÷
          </button>

          {['7', '8', '9'].map((d) => (
            <button key={d} type="button" onClick={() => inputDigit(d)} className={`${btnBase} bg-[#18181B] hover:bg-[#27272A] text-white`}>
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => performOperation('×')}
            className={`${btnBase} ${
              operator === '×' && waitingForOperand ? 'bg-white text-[#DC2626]' : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
            } text-2xl`}
          >
            ×
          </button>

          {['4', '5', '6'].map((d) => (
            <button key={d} type="button" onClick={() => inputDigit(d)} className={`${btnBase} bg-[#18181B] hover:bg-[#27272A] text-white`}>
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => performOperation('-')}
            className={`${btnBase} ${
              operator === '-' && waitingForOperand ? 'bg-white text-[#DC2626]' : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
            } text-2xl`}
          >
            −
          </button>

          {['1', '2', '3'].map((d) => (
            <button key={d} type="button" onClick={() => inputDigit(d)} className={`${btnBase} bg-[#18181B] hover:bg-[#27272A] text-white`}>
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => performOperation('+')}
            className={`${btnBase} ${
              operator === '+' && waitingForOperand ? 'bg-white text-[#DC2626]' : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
            } text-2xl`}
          >
            +
          </button>

          <button type="button" onClick={backspace} className={`${btnBase} bg-[#18181B] hover:bg-[#27272A] text-[#A1A1AA] hover:text-white`} aria-label="مسح">
            <Delete className="w-5 h-5" />
          </button>
          <button type="button" onClick={() => inputDigit('0')} className={`${btnBase} bg-[#18181B] hover:bg-[#27272A] text-white`}>
            0
          </button>
          <button type="button" onClick={inputDecimal} className={`${btnBase} bg-[#18181B] hover:bg-[#27272A] text-white`}>
            .
          </button>
          <button type="button" onClick={handleEquals} className={`${btnBase} bg-[#DC2626] hover:bg-[#B91C1C] text-white text-2xl`}>
            =
          </button>
        </div>
      </div>
    </div>
  );
}
