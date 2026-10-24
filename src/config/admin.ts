/**
 * Single source of truth for the Super Admin identity.
 *
 * IMPORTANT: this only controls what the UI shows. The *real* protection is in
 * `database.rules.json` (same email + `email_verified`), so even if someone edits the
 * JavaScript in their browser they still cannot read or write admin data.
 */
export const ADMIN_EMAIL = 'sahenshaesports05@gmail.com';

export const isAdminEmail = (email?: string | null): boolean =>
  !!email && email.trim().toLowerCase() === ADMIN_EMAIL;

/**
 * Where players send deposit payments. CHANGE THIS to your real UPI ID (and name) before going live.
 * Players pay here, then submit the UTR in the app; you approve it in Admin Panel → Money.
 */
export const PAYMENT_UPI_ID = 'yourupi@bank';
export const PAYMENT_PAYEE_NAME = 'Sahensha e-Sport';
