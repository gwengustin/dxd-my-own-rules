/**
 * The day of the demo, to rehearse it before the presentation: `?date=2026-12-11` in the address
 * makes the whole app believe it is that day, at the real time of day (the data is dated for the
 * presentation). Kept for the tab (sessionStorage), the pages opened after it having no parameter;
 * `?date=` without a day goes back to the real date. Imported first in main.ts, before any date is
 * read.
 */
const KEY = 'demo-date';

function demoDay(): string | null {
  try {
    const param = new URLSearchParams(location.search).get('date');
    if (param !== null) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(param)) sessionStorage.setItem(KEY, param);
      else sessionStorage.removeItem(KEY);
    }
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const day = demoDay();
if (day) {
  const RealDate = Date;
  const [year, month, date] = day.split('-').map(Number);
  const real = new RealDate();
  // Whole days between today and the day of the demo: the time of day stays the real one
  const offset =
    new RealDate(year, month - 1, date).getTime() -
    new RealDate(real.getFullYear(), real.getMonth(), real.getDate()).getTime();

  class DemoDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(RealDate.now() + offset);
      else super(...(args as [string | number | Date]));
    }
    static override now(): number {
      return RealDate.now() + offset;
    }
  }
  globalThis.Date = DemoDate as DateConstructor;
}
