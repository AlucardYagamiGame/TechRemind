// English UI texts, taken from the design. The keys of this object are the list of all keys:
// uk.ts must have exactly the same ones. `{name}` is a placeholder filled in by t().
export const en = {
  'app.name': 'TechRemind',
  'app.footerYear': '© {year}',

  'language.label': 'Interface language',
  'language.uk': 'UK',
  'language.en': 'EN',

  'time.seconds': '{seconds} s',

  'auth.field.email': 'Email',
  'auth.field.emailPlaceholder': 'name@example.com',
  'auth.field.password': 'Password',
  'auth.field.showPassword': 'Show password',
  'auth.field.hidePassword': 'Hide password',
  'auth.field.passwordHint': '8 to 128 characters.',
  'auth.field.invalidEmail': 'Enter a valid email address.',
  'auth.field.passwordTooShort': 'Password is too short: use 8 to 128 characters.',
  'auth.field.passwordTooLong': 'Password is too long: use 8 to 128 characters.',

  'auth.link.login': 'Log in',
  'auth.link.createAccount': 'Create account',
  'auth.link.practice': 'Just want to practice?',
  'auth.link.continueAsGuest': 'Continue without an account',

  'auth.register.title': 'Create account',
  'auth.register.subtitle': 'Save your progress and see readiness for each topic.',
  'auth.register.submit': 'Create account',
  'auth.register.haveAccount': 'Already have an account?',
  'auth.register.emailTaken': 'This email is already registered. {link}.',
  'auth.register.emailTakenLink': 'Log in instead',

  'auth.checkEmail.title': 'Check your email',
  'auth.checkEmail.text':
    'We sent an email to {email}. Click the link in it to confirm your email. The link works for 24 hours.',
  'auth.checkEmail.spamHint': 'Can’t find it? Check the Spam folder.',
  'auth.checkEmail.backToLogin': 'Back to log in',

  'auth.resend.button': 'Resend email',
  'auth.resend.countdown': 'Resend email in {time}',
  'auth.resend.confirmation': 'If this email is waiting for confirmation, we sent a new email.',

  'auth.login.title': 'Log in',
  'auth.login.subtitle': 'Continue where you left off.',
  'auth.login.submit': 'Log in',
  'auth.login.noAccount': 'No account yet?',
  'auth.login.emailNotVerified': 'Your email is not verified yet. Open the link in the email we sent you.',
  'auth.login.logout': 'Log out',

  'auth.verify.loading': 'Confirming your email…',
  'auth.verify.loadingHint': 'This takes a moment.',
  'auth.verify.success': 'Your email is verified, you are logged in.',
  'auth.verify.dismiss': 'Dismiss',
  'auth.verify.errorTitle': 'This link no longer works',
  'auth.verify.errorText': 'It may have expired, been used already, or been replaced by a newer email.',
  'auth.verify.emailLabel': 'Email',
  'auth.verify.toDashboard': 'Go to the Dashboard',

  'errors.validation_error': 'Check the fields and try again.',
  'errors.invalid_credentials': 'Email or password is incorrect.',
  'errors.email_not_verified': 'Your email is not verified yet. Open the link in the email we sent you.',
  'errors.email_taken': 'This email is already registered.',
  'errors.invalid_or_expired_link': 'This link no longer works',
  'errors.too_many_attempts': 'Too many attempts. Please try again later.',
  'errors.too_many_requests': 'Too many requests, please wait a moment.',
  'errors.email_send_failed': 'We could not send the email, try again with Resend.',
  'errors.email_daily_limit_reached': 'We cannot send emails right now, please try again later.',
  'errors.network_error': 'Cannot reach the server. Check your connection and try again.',
  'errors.unknown': 'Something went wrong. Please try again.',
} as const;

export type MessageKey = keyof typeof en;
