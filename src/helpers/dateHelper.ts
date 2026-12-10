// These helpers build YYYY-MM-DD dates relative to "today" so that tests never depend on a fixed calendar date and do not expire.
// "Today" uses the Asia/Tokyo time zone, the same one the room search uses to decide whether a checkInDate is in the past.

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Offset (in days) used by futureDate so that its dates stay far away from real or seeded data.
const FAR_FUTURE_OFFSET_DAYS = 3650;

export function daysFromToday(days: number): string {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
  const date = new Date(today); // Parsed as UTC midnight, so UTC arithmetic avoids daylight-saving surprises.
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().split('T')[0];
}

// Returns a date in the far future for a given month and day, e.g. futureDate(7, 1) for "July 1st".
// The gaps between different month/day pairs are the same as in a real calendar year, so tests can keep their
// "no overlap" / "overlap" / "checkOut before checkIn" relationships without hard-coding a year.
export function futureDate(month: number, day: number): string {
  const leapYear = 2040; // Only used to count the days between two month/day pairs.
  const dayOfYear = (Date.UTC(leapYear, month - 1, day) - Date.UTC(leapYear, 0, 1)) / MS_PER_DAY;
  return daysFromToday(FAR_FUTURE_OFFSET_DAYS + dayOfYear);
}
