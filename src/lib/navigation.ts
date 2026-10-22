/**
 * Remembers in-app navigation so a Back button can use browser history when
 * the person arrived from inside BorrowHere, and a sensible parent otherwise
 * (e.g. when a listing link was opened straight from WhatsApp).
 */
const trail: string[] = [];

export function recordPath(path: string) {
  if (trail[trail.length - 1] === path) return;
  if (trail[trail.length - 2] === path) trail.pop();
  else trail.push(path);
}

export function canGoBack(): boolean {
  return trail.length > 1;
}
