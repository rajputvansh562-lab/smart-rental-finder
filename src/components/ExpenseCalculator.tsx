import React, { useEffect, useState } from 'react';
import { ArrowRight, Calculator, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { ExpenseBreakdown } from '../types/rental';
import { formatINR } from '../utils/distance';

interface ExpenseCalculatorProps {
  initialRent?: number;
  foodIncluded?: boolean;
  compact?: boolean;
  values?: ExpenseBreakdown;
  onChange?: (next: ExpenseBreakdown) => void;
  onReset?: () => void;
  showFullPageLink?: boolean;
}

export const DEFAULT_EXPENSE_VALUES: ExpenseBreakdown = {
  rent: 5000,
  food: 2000,
  electricity: 500,
  wifi: 300,
  laundry: 300,
  transport: 500,
  maintenance: 0,
  other: 400,
};

export const EXPENSE_CATEGORIES: Array<{
  key: keyof ExpenseBreakdown;
  colorClass: string;
  hex: string;
  max: number;
}> = [
  { key: 'rent', colorClass: 'bg-[#0F1E36]', hex: '#0F1E36', max: 25000 },
  { key: 'food', colorClass: 'bg-sky-600', hex: '#0284C7', max: 10000 },
  { key: 'electricity', colorClass: 'bg-sky-400', hex: '#38BDF8', max: 4000 },
  { key: 'wifi', colorClass: 'bg-emerald-600', hex: '#059669', max: 2500 },
  { key: 'laundry', colorClass: 'bg-amber-500', hex: '#F59E0B', max: 2500 },
  { key: 'transport', colorClass: 'bg-indigo-600', hex: '#4F46E5', max: 5000 },
  { key: 'maintenance', colorClass: 'bg-teal-600', hex: '#0D9488', max: 3000 },
  { key: 'other', colorClass: 'bg-slate-400', hex: '#94A3B8', max: 5000 },
];

export const ExpenseCalculator: React.FC<ExpenseCalculatorProps> = ({
  initialRent,
  foodIncluded = false,
  compact = false,
  values,
  onChange,
  onReset,
  showFullPageLink = false,
}) => {
  const { language, navigate } = useApp();
  const t = getT(language);

  const [localValues, setLocalValues] = useState<ExpenseBreakdown>(() => ({
    ...DEFAULT_EXPENSE_VALUES,
    rent: typeof initialRent === 'number' ? initialRent : 8500,
    food: foodIncluded ? 0 : 2500,
  }));

  useEffect(() => {
    if (values) return;
    if (typeof initialRent === 'number') {
      setLocalValues((prev) => ({
        ...prev,
        rent: initialRent,
        food: foodIncluded ? 0 : prev.food === 0 ? 2500 : prev.food,
      }));
    }
  }, [initialRent, foodIncluded, values]);

  const current = values || localValues;

  const updateField = (key: keyof ExpenseBreakdown, val: number) => {
    const clamped = Math.max(0, Number.isFinite(val) ? val : 0);
    const next = { ...current, [key]: clamped };
    if (onChange) onChange(next);
    else setLocalValues(next);
  };

  const handleReset = () => {
    if (onReset) {
      onReset();
      return;
    }
    const resetVal: ExpenseBreakdown = {
      ...DEFAULT_EXPENSE_VALUES,
      rent: typeof initialRent === 'number' ? initialRent : DEFAULT_EXPENSE_VALUES.rent,
      food: foodIncluded ? 0 : DEFAULT_EXPENSE_VALUES.food,
    };
    if (onChange) onChange(resetVal);
    else setLocalValues(resetVal);
  };

  const labels: Record<keyof ExpenseBreakdown, string> = {
    rent: t.calculator.rent,
    food: t.calculator.food,
    electricity: t.calculator.electricity,
    wifi: t.calculator.wifi,
    laundry: t.calculator.laundry,
    transport: t.calculator.transport,
    maintenance: t.calculator.maintenance,
    other: t.calculator.other,
  };

  const totalMonthly =
    current.rent +
    current.food +
    current.electricity +
    current.wifi +
    current.laundry +
    current.transport +
    current.maintenance +
    current.other;
  const annualCost = totalMonthly * 12;
  const dailyCost = Math.round(totalMonthly / 30);

  return (
    <div className={`bg-white border border-slate-200 rounded-2xl ${compact ? 'p-5' : 'p-6 sm:p-8'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-lg font-bold text-[#0F1E36] flex items-center gap-2">
            <Calculator className="w-5 h-5 text-sky-700" />
            <span>{t.calculator.title}</span>
          </h3>
          <p className="mt-1 text-xs text-slate-600">{t.calculator.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {foodIncluded && (
            <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
              Mess / Food Included
            </span>
          )}
          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.calculator.reset}</span>
          </button>
        </div>
      </div>

      {/* Total Summary Strip */}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200/80 rounded-xl p-4">
        <div>
          <p className="text-xs text-slate-500">{t.calculator.totalMonthly}</p>
          <p className="mt-0.5 text-2xl font-extrabold text-[#0F1E36] tabular-nums">
            {formatINR(totalMonthly)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{t.calculator.annualEstimate}</p>
          <p className="mt-0.5 text-lg font-bold text-slate-800 tabular-nums">
            {formatINR(annualCost)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{t.calculator.dailyAvg}</p>
          <p className="mt-0.5 text-lg font-bold text-sky-700 tabular-nums">
            {formatINR(dailyCost)}/day
          </p>
        </div>
      </div>

      {/* Proportion Bar */}
      <div className="mt-4">
        <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100">
          {EXPENSE_CATEGORIES.map((cat) => {
            const val = current[cat.key];
            const pct = totalMonthly > 0 ? (val / totalMonthly) * 100 : 0;
            if (pct <= 0) return null;
            return (
              <div
                key={cat.key}
                style={{ width: `${pct}%` }}
                className={`${cat.colorClass} h-full transition-all duration-200`}
                title={`${labels[cat.key]}: ${formatINR(val)}`}
              />
            );
          })}
        </div>
      </div>

      {/* 8 Expense Inputs */}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {EXPENSE_CATEGORIES.map((cat) => {
          const value = current[cat.key];
          const share = totalMonthly > 0 ? Math.round((value / totalMonthly) * 100) : 0;
          return (
            <div key={cat.key} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-sm ${cat.colorClass}`} />
                  <span>{labels[cat.key]}</span>
                </label>
                <span className="font-mono font-bold text-[#0F1E36] tabular-nums">
                  {formatINR(value)} ({share}%)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={cat.max}
                  step={100}
                  value={Math.min(cat.max, value)}
                  onChange={(e) => updateField(cat.key, Number(e.target.value))}
                  className="flex-1 accent-[#0F1E36] cursor-pointer"
                />
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={value}
                  onChange={(e) => updateField(cat.key, Number(e.target.value))}
                  className="w-24 px-2 py-1 text-xs border border-slate-300 rounded-md tabular-nums text-right"
                />
              </div>
            </div>
          );
        })}
      </div>

      {showFullPageLink && (
        <div className="mt-5 pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={() => navigate('calculator')}
            className="text-xs font-semibold text-sky-700 hover:text-[#0F1E36] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Open Interactive Pie Chart & 3-Property Cost Comparison</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
