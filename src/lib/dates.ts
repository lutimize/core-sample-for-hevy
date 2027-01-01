export const DAY = 86_400_000;

export const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Monday of the week that holds `d`, in the reader's own time zone. */
export function weekStart(d: Date): Date {
  const back = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back);
}

/** Whole calendar days between two dates. Rounding absorbs daylight-saving hours. */
export const daysBetween = (a: Date, b: Date): number =>
  Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const monthName = (d: Date): string => MONTHS[d.getMonth()];
export const fmtMonth = (d: Date): string => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const fmtDay = (d: Date): string => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const fmtLong = (d: Date): string => `${DAYS[d.getDay()]} ${fmtDay(d)}`;
