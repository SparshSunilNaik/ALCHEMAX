// Wishes and limits that people say in passing: no soldering, no batteries, keep it small. Read here, and never called fulfilled without a record that shows it.
export interface Wishes { solder?: boolean; battery?: boolean; beginner?: boolean; compact?: boolean }
export function wishesIn(texts: string[]): Wishes {
  const t = texts.join(' . ').toLowerCase(); const no = (w: string) => new RegExp(`\\b(?:no|avoid|without|not|don't|do not|never|hate|dislike|skip)\\b[^.;]{0,30}\\b${w}`).test(t);
  return { ...(no('solder\\w*') ? { solder: true } : {}), ...(no('batter(?:y|ies)') ? { battery: true } : {}), ...(/\b(?:beginner|never built|first (?:project|time)|new to (?:this|electronics)|easy|simple)\b/.test(t) ? { beginner: true } : {}), ...(/\b(?:compact|small|tiny|pocket)\b/.test(t) ? { compact: true } : {}) };
}
