// Indian financial-year aware, auto-incrementing document numbers.
//   invoice   ->  PVSOL.PV/2026-27/IN - 010
//   quotation ->  PVSOL.PV/2026-27/Q N-021
export const NUMBERING_DEFAULTS = {
  prefix: "PVSOL.PV",
  seeds: { invoice: 9, quotation: 20 }, // last issued; next = seed + 1
  autoFinancialYearRollover: true
};

export function financialYear(dateStr) {
  const s = String(dateStr || "");
  const d = new Date(s.length <= 10 ? s + "T00:00:00" : s);
  const base = isNaN(d.getTime()) ? new Date() : d;
  const y = base.getFullYear();
  const m = base.getMonth(); // 0=Jan, 3=Apr
  const startYear = m >= 3 ? y : y - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

export function formatNumber(type, fy, seq, opts = {}) {
  const prefix = opts.prefix || NUMBERING_DEFAULTS.prefix;
  const n = String(seq).padStart(3, "0");
  return type === "invoice" ? `${prefix}/${fy}/IN - ${n}` : `${prefix}/${fy}/Q N-${n}`;
}

// Pure: given counters + settings, compute the next number without mutating.
export function computeNext(counters, type, dateStr, settings = {}) {
  const numbering = { ...NUMBERING_DEFAULTS, ...(settings.numbering || {}) };
  const fy = numbering.autoFinancialYearRollover
    ? financialYear(dateStr)
    : (numbering.fixedFinancialYear || financialYear(dateStr));
  const key = `${fy}::${type}`;
  const seed = numbering.seeds?.[type] ?? 0;
  const last = counters[key] != null ? counters[key] : seed;
  const next = last + 1;
  return { fy, key, next, number: formatNumber(type, fy, next, numbering) };
}
