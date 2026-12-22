const DAY = 86_400_000;

/** Same limit as the database: one reminder a week per client. */
const REMINDER_INTERVAL_DAYS = 7;

export function daysSince(date: Date, now: Date): number {
  return Math.floor((now.getTime() - date.getTime()) / DAY);
}

export function canRemind(lastReminderAt: Date | null, now: Date): boolean {
  return lastReminderAt === null || now.getTime() - lastReminderAt.getTime() >= REMINDER_INTERVAL_DAYS * DAY;
}
