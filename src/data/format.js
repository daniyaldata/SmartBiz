// Whole numbers, with a proper minus sign
export const formatAmount = (n) => {
  const rounded = Math.round(n || 0);
  return (rounded < 0 ? '−' : '') + Math.abs(rounded).toLocaleString();
};

// For invoices, where every paisa matters: 1,500 or 1,500.50
export const formatExact = (n) => {
  const rounded = Math.round((n || 0) * 100) / 100;
  return (rounded < 0 ? '−' : '') + Math.abs(rounded).toLocaleString(undefined, {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  });
};
