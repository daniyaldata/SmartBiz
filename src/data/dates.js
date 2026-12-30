// Accounting dates are plain YYYY-MM-DD text in the user's own time zone.
// Never build them with toISOString(): that converts to UTC, which is still
// "yesterday" during the early morning in Pakistan.

const pad = (n) => String(n).padStart(2, '0');

export const toDateString = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const todayString = () => toDateString(new Date());

// First and last day of a report period, both inclusive. Weeks start on Monday.
export const getDateRange = (period, now = new Date()) => {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const range = (start, end) => ({
    startDate: toDateString(start),
    endDate:   toDateString(end),
  });

  switch (period) {
    case 'today':
      return range(now, now);
    case 'week': {
      const monday = d - ((now.getDay() + 6) % 7);
      return range(new Date(y, m, monday), new Date(y, m, monday + 6));
    }
    case 'lastMonth':
      return range(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'year':
      return range(new Date(y, 0, 1), new Date(y, 11, 31));
    case 'lastYear':
      return range(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31));
    default: // month
      return range(new Date(y, m, 1), new Date(y, m + 1, 0));
  }
};
