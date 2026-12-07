/**
 * The scripted demo of the vocal notes (DemoScriptService), for the presentation only: `?demo` in
 * the address plays the steps of `demo-script.json` with the button to speak and the presentation
 * remote; without it, what is said is listened to (LiveVoiceService), so that people trying the
 * app are not given the sentences of the demo. Kept for the tab (sessionStorage), the pages opened
 * after it having no parameter; it ends after the last step, or with `?demo=off`. Read when the app
 * is loaded, before the first navigation (which may drop the parameter).
 */
const KEY = 'demo-mode';

function readDemoMode(): boolean {
  try {
    const param = new URLSearchParams(location.search).get('demo');
    if (param !== null) {
      if (param === 'off' || param === '0' || param === 'false') sessionStorage.removeItem(KEY);
      else sessionStorage.setItem(KEY, '1');
    }
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** The scripted demo is on when the app is loaded (`?demo` in the address, for the tab) */
export const DEMO_MODE = readDemoMode();

/** The demo played to its end: the next presses of the button listen for real, also after a reload */
export function endDemoMode(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing kept: the demo ends with the tab
  }
}
