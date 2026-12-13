import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  PieChart as PieChartIcon,
  RotateCcw,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import {
  DEFAULT_EXPENSE_VALUES,
  EXPENSE_CATEGORIES,
  ExpenseCalculator,
} from '../components/ExpenseCalculator';
import { PropertyImage } from '../components/PropertyImage';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { ExpenseBreakdown, Property } from '../types/rental';
import { formatINR } from '../utils/distance';

const EXPENSE_PREFS_KEY = 'srf_expense_prefs_v1';

interface PieSlice {
  key: keyof ExpenseBreakdown;
  label: string;
  value: number;
  percentage: number;
  hex: string;
  colorClass: string;
  startAngle: number;
  endAngle: number;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startAngle: number,
  endAngle: number
) {
  const sweep = endAngle - startAngle;
  if (sweep >= 359.9) {
    // Full circle donut fallback
    const p1 = polarToCartesian(cx, cy, rOuter, 0);
    const p2 = polarToCartesian(cx, cy, rOuter, 180);
    const i1 = polarToCartesian(cx, cy, rInner, 0);
    const i2 = polarToCartesian(cx, cy, rInner, 180);
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${rOuter} ${rOuter} 0 1 1 ${p2.x} ${p2.y}`,
      `A ${rOuter} ${rOuter} 0 1 1 ${p1.x} ${p1.y}`,
      `M ${i1.x} ${i1.y}`,
      `A ${rInner} ${rInner} 0 1 0 ${i2.x} ${i2.y}`,
      `A ${rInner} ${rInner} 0 1 0 ${i1.x} ${i1.y}`,
      'Z',
    ].join(' ');
  }

  const outerStart = polarToCartesian(cx, cy, rOuter, endAngle);
  const outerEnd = polarToCartesian(cx, cy, rOuter, startAngle);
  const innerStart = polarToCartesian(cx, cy, rInner, endAngle);
  const innerEnd = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArc = sweep <= 180 ? '0' : '1';

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 0 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 1 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ');
}

export const LivingCostCalculatorPage: React.FC = () => {
  const { properties, navigate, language, showToast } = useApp();
  const t = getT(language);

  const [expenses, setExpenses] = useState<ExpenseBreakdown>(() => {
    try {
      const raw = localStorage.getItem(EXPENSE_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ExpenseBreakdown>;
        return { ...DEFAULT_EXPENSE_VALUES, ...parsed };
      }
    } catch {
      // ignore
    }
    return DEFAULT_EXPENSE_VALUES;
  });

  const [hoveredKey, setHoveredKey] = useState<keyof ExpenseBreakdown | null>(null);

  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>(() => {
    const defaults = ['prop-bpl-07', 'prop-bpl-01', 'prop-bpl-04'];
    return defaults.filter((id) => properties.some((p) => p.id === id));
  });

  useEffect(() => {
    try {
      localStorage.setItem(EXPENSE_PREFS_KEY, JSON.stringify(expenses));
    } catch {
      // ignore
    }
  }, [expenses]);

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
    expenses.rent +
    expenses.food +
    expenses.electricity +
    expenses.wifi +
    expenses.laundry +
    expenses.transport +
    expenses.maintenance +
    expenses.other;
  const totalYearly = totalMonthly * 12;

  const pieSlices: PieSlice[] = useMemo(() => {
    if (totalMonthly <= 0) return [];
    let currentAngle = 0;
    return EXPENSE_CATEGORIES.map((cat) => {
      const val = expenses[cat.key];
      const pct = (val / totalMonthly) * 100;
      const sweep = (val / totalMonthly) * 360;
      const slice: PieSlice = {
        key: cat.key,
        label: labels[cat.key],
        value: val,
        percentage: Math.round(pct * 10) / 10,
        hex: cat.hex,
        colorClass: cat.colorClass,
        startAngle: currentAngle,
        endAngle: currentAngle + sweep,
      };
      currentAngle += sweep;
      return slice;
    }).filter((s) => s.value > 0);
  }, [expenses, totalMonthly, language]);

  const activeSlice =
    pieSlices.find((s) => s.key === hoveredKey) || pieSlices[0] || null;

  const handleReset = () => {
    setExpenses(DEFAULT_EXPENSE_VALUES);
    showToast('Living Cost Calculator reset to default student budget (₹9,000/month).', 'info');
  };

  const togglePropertyComparison = (propId: string) => {
    setSelectedPropertyIds((prev) => {
      if (prev.includes(propId)) {
        return prev.filter((id) => id !== propId);
      }
      if (prev.length >= 3) {
        showToast('You can compare up to 3 properties at once. Unselect one first.', 'error');
        return prev;
      }
      return [...prev, propId];
    });
  };

  const comparedProperties = useMemo(() => {
    const selected = selectedPropertyIds
      .map((id) => properties.find((p) => p.id === id))
      .filter((p): p is Property => Boolean(p));

    return selected.map((prop) => {
      const hasFood = prop.foodIncluded || prop.facilities.includes('Food Included');
      const hasWifi = prop.facilities.includes('Wi-Fi');
      const hasLaundry = prop.facilities.includes('Laundry');

      const rentCost = prop.monthlyRent;
      const foodCost = hasFood ? 0 : expenses.food;
      const wifiCost = hasWifi ? 0 : expenses.wifi;
      const laundryCost = hasLaundry ? 0 : expenses.laundry;
      const utilitiesCost = expenses.electricity + expenses.maintenance;
      const transportOtherCost = expenses.transport + expenses.other;

      const trueMonthlyTotal =
        rentCost + foodCost + wifiCost + laundryCost + utilitiesCost + transportOtherCost;
      const trueYearlyTotal = trueMonthlyTotal * 12;

      return {
        property: prop,
        hasFood,
        hasWifi,
        hasLaundry,
        rentCost,
        foodCost,
        wifiCost,
        laundryCost,
        utilitiesCost,
        transportOtherCost,
        trueMonthlyTotal,
        trueYearlyTotal,
      };
    });
  }, [selectedPropertyIds, properties, expenses]);

  const cheapestPropertyId = useMemo(() => {
    if (comparedProperties.length === 0) return null;
    return comparedProperties.reduce((min, cur) =>
      cur.trueMonthlyTotal < min.trueMonthlyTotal ? cur : min
    ).property.id;
  }, [comparedProperties]);

  const maxComparedTotal = useMemo(() => {
    if (comparedProperties.length === 0) return 0;
    return Math.max(...comparedProperties.map((c) => c.trueMonthlyTotal));
  }, [comparedProperties]);

  const cheapestSavingsMonthly = useMemo(() => {
    if (comparedProperties.length < 2) return 0;
    const min = Math.min(...comparedProperties.map((c) => c.trueMonthlyTotal));
    return maxComparedTotal - min;
  }, [comparedProperties, maxComparedTotal]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-sky-700">
            {language === 'hi'
              ? 'स्मार्ट मासिक और वार्षिक बजट प्लानर'
              : 'Smart Student & Working Professional Budget Planner'}
          </p>
          <h1 className="mt-1 text-3xl font-bold text-[#0F1E36] tracking-tight">
            {t.calculator.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Estimate your true monthly and yearly living costs across 8 expense categories, inspect
            your interactive expense chart, and compare up to 3 stays to find the cheapest total
            option.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-[#0F1E36] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.calculator.reset}</span>
          </button>
        </div>
      </div>

      {/* Top Grid: 8-Field Calculator + Interactive Donut/Pie Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <ExpenseCalculator
            values={expenses}
            onChange={setExpenses}
            onReset={handleReset}
          />
        </div>

        {/* Interactive Pie Chart & Category Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-[#0F1E36] flex items-center gap-2">
                <PieChartIcon className="w-4 h-4 text-sky-700" />
                <span>Expense Breakdown Chart</span>
              </h2>
              <p className="text-xs text-slate-500">
                Hover or tap any slice to inspect its monthly & yearly share.
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-[#0F1E36] tabular-nums">
              {formatINR(totalMonthly)}/mo
            </span>
          </div>

          {totalMonthly <= 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Enter expenses above to visualize your living cost breakdown.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-6">
              {/* Interactive SVG Pie/Donut */}
              <div className="relative w-52 h-52 shrink-0">
                <svg viewBox="0 0 200 200" className="w-full h-full">
                  {pieSlices.map((slice) => {
                    const isActive = activeSlice?.key === slice.key;
                    return (
                      <path
                        key={slice.key}
                        d={describeArc(
                          100,
                          100,
                          isActive ? 94 : 88,
                          54,
                          slice.startAngle,
                          slice.endAngle
                        )}
                        fill={slice.hex}
                        className="transition-all duration-150 cursor-pointer stroke-white stroke-[1.5]"
                        onMouseEnter={() => setHoveredKey(slice.key)}
                        onClick={() => setHoveredKey(slice.key)}
                      />
                    );
                  })}
                </svg>
                {activeSlice && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-8 text-center">
                    <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide truncate max-w-full">
                      {activeSlice.label}
                    </span>
                    <span className="text-base font-extrabold text-[#0F1E36] tabular-nums mt-0.5">
                      {formatINR(activeSlice.value)}
                    </span>
                    <span className="text-[11px] font-bold text-sky-700 tabular-nums">
                      {activeSlice.percentage}%
                    </span>
                  </div>
                )}
              </div>

              {/* Interactive Category Table */}
              <div className="flex-1 w-full space-y-2">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const val = expenses[cat.key];
                  const pct = totalMonthly > 0 ? Math.round((val / totalMonthly) * 100) : 0;
                  const isActive = activeSlice?.key === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onMouseEnter={() => setHoveredKey(cat.key)}
                      onClick={() => setHoveredKey(cat.key)}
                      className={`w-full flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                        isActive ? 'bg-sky-50 ring-1 ring-sky-200' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 text-slate-700 font-medium truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: cat.hex }}
                        />
                        <span className="truncate">{labels[cat.key]}</span>
                      </span>
                      <span className="font-mono font-bold text-[#0F1E36] tabular-nums shrink-0 ml-2">
                        {formatINR(val)} ({pct}%)
                      </span>
                    </button>
                  );
                })}
                <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between text-xs font-bold text-[#0F1E36]">
                  <span>Estimated Yearly Total</span>
                  <span className="font-mono tabular-nums">{formatINR(totalYearly)}/yr</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compare Total Monthly & Yearly Cost of Up to 3 Properties */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F1E36]">{t.calculator.compareTitle}</h2>
            <p className="mt-1 text-xs text-slate-600">
              Select up to 3 properties below. Food, Wi-Fi, and Laundry costs automatically adjust
              to ₹0 when included in a property&apos;s rent!
            </p>
          </div>
          {cheapestSavingsMonthly > 0 && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 whitespace-nowrap">
              <TrendingDown className="w-4 h-4 text-emerald-700" />
              <span>
                Cheapest option saves {formatINR(cheapestSavingsMonthly)}/mo (
                {formatINR(cheapestSavingsMonthly * 12)}/yr)
              </span>
            </div>
          )}
        </div>

        {/* Property Multi-Selector (Max 3) */}
        <div>
          <p className="text-xs font-semibold text-slate-700 mb-2.5">
            Choose Properties to Compare ({selectedPropertyIds.length}/3 selected):
          </p>
          <div className="flex flex-wrap gap-2">
            {properties.slice(0, 12).map((p) => {
              const selected = selectedPropertyIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePropertyComparison(p.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    selected
                      ? 'bg-[#0F1E36] text-white border-[#0F1E36]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50 hover:border-sky-300'
                  }`}
                >
                  {selected && <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />}
                  <span>{p.name}</span>
                  <span className="opacity-75 tabular-nums">({formatINR(p.monthlyRent)})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3-Property Total Living Cost Comparison Cards */}
        {comparedProperties.length === 0 ? (
          <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center text-sm text-slate-600">
            Select 1 to 3 properties above to compare their true monthly and yearly living cost.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {comparedProperties.map((item) => {
              const isCheapest =
                comparedProperties.length > 1 && item.property.id === cheapestPropertyId;
              return (
                <div
                  key={item.property.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between transition-all ${
                    isCheapest
                      ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      {isCheapest ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-md">
                          <Award className="w-3.5 h-3.5" />
                          <span>Cheapest Total Living Cost</span>
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-500">
                          {item.property.propertyType} · {item.property.city}
                        </span>
                      )}
                      {item.property.verificationStatus === 'verified' && (
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                        <PropertyImage
                          src={item.property.images[0]}
                          alt={item.property.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#0F1E36] truncate">
                          {item.property.name}
                        </h3>
                        <p className="text-xs text-slate-600 truncate">
                          {item.property.locality}, {item.property.city}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Monthly Rent</span>
                        <span className="font-mono font-bold text-[#0F1E36] tabular-nums">
                          {formatINR(item.rentCost)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">
                          Food {item.hasFood ? '(Included ✓)' : '(Est.)'}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            item.hasFood ? 'text-emerald-700' : 'text-slate-800'
                          }`}
                        >
                          {item.hasFood ? '₹0' : formatINR(item.foodCost)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">
                          Wi-Fi {item.hasWifi ? '(Included ✓)' : '(Est.)'}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            item.hasWifi ? 'text-emerald-700' : 'text-slate-800'
                          }`}
                        >
                          {item.hasWifi ? '₹0' : formatINR(item.wifiCost)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">
                          Laundry {item.hasLaundry ? '(Included ✓)' : '(Est.)'}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            item.hasLaundry ? 'text-emerald-700' : 'text-slate-800'
                          }`}
                        >
                          {item.hasLaundry ? '₹0' : formatINR(item.laundryCost)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Electricity & Maint.</span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {formatINR(item.utilitiesCost)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Transport & Other</span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {formatINR(item.transportOtherCost)}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
                        <span className="font-bold text-[#0F1E36]">Total Monthly Cost</span>
                        <span className="font-mono text-base font-extrabold text-[#0F1E36] tabular-nums">
                          {formatINR(item.trueMonthlyTotal)}/mo
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>Estimated Yearly Total</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatINR(item.trueYearlyTotal)}/yr
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('property', item.property.id)}
                    className="mt-4 w-full py-2.5 text-xs font-semibold bg-[#0F1E36] hover:bg-[#162b4d] text-white rounded-xl cursor-pointer"
                  >
                    View Property Details
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
