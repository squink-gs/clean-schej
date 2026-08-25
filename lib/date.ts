const DAY_MS = 24 * 60 * 60 * 1000;

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function startOfWeekMonday(date: Date): Date {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = local.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  local.setDate(local.getDate() + offset);
  return local;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function addWeeks(date: Date, weeks: number): Date {
  return addDays(date, weeks * 7);
}

export function weekId(date: Date): string {
  return toDateKey(startOfWeekMonday(date));
}

export function weeksBetween(startMonday: string, requestedMonday: string): number {
  const start = fromDateKey(startMonday);
  const requested = fromDateKey(requestedMonday);
  return Math.round((requested.getTime() - start.getTime()) / (7 * DAY_MS));
}

export function formatRange(weekStart: string): string {
  const start = fromDateKey(weekStart);
  const end = addDays(start, 6);
  const fmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
  return `${fmt.format(start)} - ${fmt.format(end)}`;
}
