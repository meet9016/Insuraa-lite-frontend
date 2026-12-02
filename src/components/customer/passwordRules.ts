/**
 * The customer password rules, checked before sending (the backend checks them again:
 * customerAuth.validation.ts passwordSchema).
 */
const COMMON = new Set(['password1', 'password123', 'passw0rd', '12345678a', 'qwerty123', 'abc12345', 'insuraa123', 'welcome1', 'india123', 'admin123']);

export const passwordProblem = (p: string): string | null => {
  if (p.length < 8) return 'Use at least 8 characters.';
  if (p.length > 72) return 'Use at most 72 characters.';
  if (!/[A-Za-z]/.test(p)) return 'Use at least one letter.';
  if (!/\d/.test(p)) return 'Use at least one number.';
  if (COMMON.has(p.toLowerCase())) return 'This password is too common.';
  return null;
};
