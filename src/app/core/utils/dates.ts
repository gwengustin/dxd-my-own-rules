/** The local date / time as an ISO string (the dates of the app are local, like the mock data) */
const localIso = (date = new Date()): string =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString();

/** Today, local (yyyy-MM-dd): not the UTC date, a day off around midnight */
export const todayIso = (): string => localIso().slice(0, 10);

/** Now, local (yyyy-MM-ddTHH:mm:ss) */
export const nowIso = (): string => localIso().slice(0, 19);

/** The day (yyyy-MM-dd) `months` months before `day` (yyyy-MM-dd) */
export const monthsBeforeIso = (day: string, months: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  return localIso(new Date(year, month - 1 - months, date)).slice(0, 10);
};
