import { Injectable } from '@angular/core';

export type TokenGroup =
  'colors' | 'typography' | 'radius' | 'spacing' | 'effects' | 'sizes' | 'layers';

export interface DesignToken {
  /** CSS custom property, e.g. `--color-on-background` */
  name: string;
  group: TokenGroup;
  /** Value of _tokens.scss */
  defaultValue: string;
  /** Made from other tokens (e.g. a status background mixed from its colour) */
  derived: boolean;
}

/** Group of a token, from its name (the rest are sizes) */
const GROUP_PATTERNS: [TokenGroup, RegExp][] = [
  ['colors', /^--color-/],
  ['typography', /^--(font|line-height)-/],
  ['radius', /^--radius-/],
  ['spacing', /^--space-/],
  ['effects', /^--(stroke|opacity|shadow|overlay)-/],
  ['layers', /^--z-/],
];

/** Tokens left out of the design system page (motion and shadows: not documented there for now) */
const HIDDEN = /^--(transition|shadow)-/;

/**
 * Design tokens of the app (the custom properties of `:root`, see _tokens.scss), read for the design
 * system page. They are changed in _tokens.scss only.
 */
@Injectable({ providedIn: 'root' })
export class DesignTokensService {
  private tokenList?: DesignToken[];

  /** Every token, in the order of _tokens.scss (read from the global stylesheet) */
  get tokens(): DesignToken[] {
    if (!this.tokenList?.length) this.tokenList = readTokens();
    return this.tokenList;
  }

  value(token: DesignToken): string {
    return token.defaultValue;
  }
}

/** Custom properties of the `:root` rules of the stylesheets */
function readTokens(): DesignToken[] {
  const values = new Map<string, string>();
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // stylesheet of another origin (Google Fonts): not readable
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSStyleRule) || rule.selectorText !== ':root') continue;
      for (let i = 0; i < rule.style.length; i++) {
        const name = rule.style[i];
        if (name.startsWith('--') && !HIDDEN.test(name)) {
          values.set(name, rule.style.getPropertyValue(name).trim());
        }
      }
    }
  }
  return [...values].map(([name, defaultValue]) => ({
    name,
    defaultValue,
    group: GROUP_PATTERNS.find(([, pattern]) => pattern.test(name))?.[0] ?? 'sizes',
    derived: defaultValue.includes('var(--'),
  }));
}
