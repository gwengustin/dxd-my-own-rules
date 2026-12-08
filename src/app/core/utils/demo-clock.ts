/**
 * The day of the demo, to rehearse it before the presentation: `?date=2026-12-11` in the address
 * makes the whole app believe it is that day, at the real time of day (the data is dated for the
 * presentation). Kept for the tab (sessionStorage), the pages opened after it having no parameter;
 * `?date=` without a day goes back to the real date. Imported first in main.ts, before any date is
 * read. Also moved by the scripted demo (skipMinutes).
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
const RealDate = Date;
/** Milliseconds added to the real time: whole days (`?date=`), then the minutes of the demo */
let offset = 0;
if (day) {
  const [year, month, date] = day.split('-').map(Number);
  const real = new RealDate();
  // Whole days between today and the day of the demo: the time of day stays the real one
  offset =
    new RealDate(year, month - 1, date).getTime() -
    new RealDate(real.getFullYear(), real.getMonth(), real.getDate()).getTime();
}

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

/**
 * The clock of the app moved by `minutes` (negative: back), for the hours of the scripted demo
 * (DemoScriptService): back at its first step, forward before the steps said later, so that it is
 * the real time again after them
 */
export function skipMinutes(minutes: number): void {
  offset += minutes * 60_000;
}
