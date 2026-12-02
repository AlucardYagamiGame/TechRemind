import type { MessageKey } from './en.ts';

export const uk: Record<MessageKey, string> = {
  'app.name': 'TechRemind',
  'app.footerYear': '© {year}',

  'language.label': 'Мова інтерфейсу',
  'language.uk': 'UK',
  'language.en': 'EN',

  'time.seconds': '{seconds} с',

  'auth.field.email': 'Email',
  'auth.field.emailPlaceholder': 'name@example.com',
  'auth.field.password': 'Пароль',
  'auth.field.showPassword': 'Показати пароль',
  'auth.field.hidePassword': 'Сховати пароль',
  'auth.field.passwordHint': 'Від 8 до 128 символів.',
  'auth.field.invalidEmail': 'Введіть коректну email-адресу.',
  'auth.field.passwordTooShort': 'Пароль закороткий: потрібно від 8 до 128 символів.',
  'auth.field.passwordTooLong': 'Пароль задовгий: потрібно від 8 до 128 символів.',

  'auth.link.login': 'Увійти',
  'auth.link.createAccount': 'Створити акаунт',
  'auth.link.practice': 'Хочете просто потренуватися?',
  'auth.link.continueAsGuest': 'Продовжити без акаунта',

  'auth.register.title': 'Створення акаунта',
  'auth.register.subtitle': 'Зберігайте прогрес і бачте готовність з кожної теми.',
  'auth.register.submit': 'Створити акаунт',
  'auth.register.haveAccount': 'Вже маєте акаунт?',
  'auth.register.emailTaken': 'Цей email уже зареєстрований. {link}.',
  'auth.register.emailTakenLink': 'Увійдіть',

  'auth.checkEmail.title': 'Перевірте пошту',
  'auth.checkEmail.text':
    'Ми надіслали лист на {email}. Натисніть посилання в ньому, щоб підтвердити email. Посилання діє 24 години.',
  'auth.checkEmail.spamHint': 'Не знаходите листа? Перевірте папку «Спам».',
  'auth.checkEmail.backToLogin': 'Назад до входу',

  'auth.resend.button': 'Надіслати лист повторно',
  'auth.resend.countdown': 'Повторно через {time}',
  'auth.resend.confirmation': 'Якщо цей email чекає на підтвердження, ми надіслали новий лист.',

  'auth.login.title': 'Вхід',
  'auth.login.subtitle': 'Продовжуйте з того місця, де зупинилися.',
  'auth.login.submit': 'Увійти',
  'auth.login.noAccount': 'Ще немає акаунта?',
  'auth.login.emailNotVerified': 'Ваш email ще не підтверджений. Відкрийте посилання в листі, який ми надіслали.',
  'auth.login.logout': 'Вийти',

  'auth.verify.loading': 'Підтверджуємо ваш email…',
  'auth.verify.loadingHint': 'Це займе мить.',
  'auth.verify.success': 'Ваш email підтверджено, ви увійшли.',
  'auth.verify.dismiss': 'Закрити',
  'auth.verify.errorTitle': 'Це посилання більше не працює',
  'auth.verify.errorText': 'Можливо, воно прострочене, вже використане або замінене новішим листом.',
  'auth.verify.emailLabel': 'Email',
  'auth.verify.toDashboard': 'Перейти на Dashboard',
  'auth.verify.failedTitle': 'Не вдалося підтвердити email',
  'auth.verify.retry': 'Спробувати ще раз',

  'errors.validation_error': 'Перевірте поля та спробуйте ще раз.',
  'errors.invalid_credentials': 'Неправильний email або пароль.',
  'errors.email_not_verified': 'Ваш email ще не підтверджений. Відкрийте посилання в листі, який ми надіслали.',
  'errors.email_taken': 'Цей email уже зареєстрований.',
  'errors.invalid_or_expired_link': 'Це посилання більше не працює',
  'errors.too_many_attempts': 'Забагато спроб. Спробуйте пізніше.',
  'errors.too_many_requests': 'Забагато запитів, зачекайте трохи.',
  'errors.email_send_failed': 'Не вдалося надіслати лист, спробуйте кнопку повторного надсилання.',
  'errors.email_daily_limit_reached': 'Зараз ми не можемо надсилати листи, спробуйте пізніше.',
  'errors.network_error': 'Немає зв’язку із сервером. Перевірте з’єднання та спробуйте ще раз.',
  'errors.unknown': 'Щось пішло не так. Спробуйте ще раз.',
};
