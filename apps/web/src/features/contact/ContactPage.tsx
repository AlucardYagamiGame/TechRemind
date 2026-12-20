import { useId, useState, type FormEvent } from 'react';
import { ApiError, sendContactMessage } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import { ArrowRightIcon, InfoIcon, MailIcon } from '../../components/icons.tsx';
import { PillChoice } from '../../components/PillChoice.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { classes } from '../../lib/classes.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';

const topics = ['support', 'feedback'] as const;
const minLength = 10;
const maxLength = 450;
const email = 'tech-remind@ukr.net';
const minuteSeconds = 60;
const hourSeconds = 3600;
const sentStorageKey = 'contactSent';

function wasSent(): boolean {
  try {
    return window.sessionStorage.getItem(sentStorageKey) === '1';
  } catch {
    return false;
  }
}

function rememberSent(sent: boolean) {
  try {
    if (sent) window.sessionStorage.setItem(sentStorageKey, '1');
    else window.sessionStorage.removeItem(sentStorageKey);
  } catch {
    return;
  }
}

export function ContactPage() {
  const { t } = useI18n();
  const [topic, setTopic] = useState<(typeof topics)[number]>('support');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<'sent' | ClientErrorCode | null>(
    wasSent() ? 'sent' : null,
  );
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number>();
  const messageId = useId();
  const hintId = useId();
  const infoId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setResult(null);
    setRetryAfterSeconds(undefined);
    try {
      await sendContactMessage({ topic, message: message.trim() });
      setMessage('');
      rememberSent(true);
      setResult('sent');
    } catch (error) {
      setResult(error instanceof ApiError ? error.code : 'unknown');
      if (error instanceof ApiError)
        setRetryAfterSeconds(error.retryAfterSeconds);
    } finally {
      setPending(false);
    }
  }

  const waitSeconds = retryAfterSeconds ?? hourSeconds;
  const waitTime =
    waitSeconds < minuteSeconds
      ? t('time.seconds', { seconds: waitSeconds })
      : waitSeconds < hourSeconds
        ? t('time.minutes', { minutes: Math.ceil(waitSeconds / minuteSeconds) })
        : t('time.hours', { hours: Math.ceil(waitSeconds / hourSeconds) });
  const ready = message.trim().length >= minLength;

  return (
    <>
      <main
        className={classes(
          `
            w-full flex-1 px-4 pt-5 pb-8
            min-[600px]:px-6 min-[600px]:pt-7
            min-[1024px]:px-8
            fit-screen:flex fit-screen:min-h-0 fit-screen:flex-col
            fit-screen:overflow-y-auto
            fit-screen:[scrollbar-color:var(--color-line)_transparent]
            fit-screen:[scrollbar-width:thin]
          `,
          pageColumnClass,
        )}
      >
        <div
          className="
            flex flex-col gap-7
            fit-screen:min-h-0 fit-screen:flex-1 fit-screen:gap-5
          "
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex max-w-120 flex-col gap-2">
              <h1
                className="
                  text-[34px] leading-[1.02] font-semibold tracking-[-0.045em]
                  min-[600px]:text-[44px]
                "
              >
                {t('account.contact')}
              </h1>
              <p className="text-[15px] leading-5.5 text-muted">
                {t('contact.intro')}
              </p>
            </div>
            <a
              href={`mailto:${email}`}
              className="
                inline-flex min-h-10 items-center gap-2 rounded-full border
                border-line bg-surface px-4 text-sm font-medium backdrop-blur-md
                transition-colors duration-300 ease-out
                hover:border-accent/60 hover:text-accent
              "
            >
              <MailIcon className="size-4.5 flex-none text-accent" />
              {email}
            </a>
          </div>

          {result === 'sent' ? (
            <div
              role="status"
              className="
                flex flex-col items-center gap-4 rounded-2xl border border-line
                bg-surface px-6 py-12 text-center backdrop-blur-xl
              "
            >
              <span
                className="
                  flex size-20 items-center justify-center rounded-full border
                  border-accent/30 bg-accent-tint
                  shadow-[0_0_32px_-12px_var(--color-accent)]
                "
              >
                <MailIcon className="size-9 text-accent" />
              </span>
              <h2 className="text-2xl font-semibold tracking-[-0.03em]">
                {t('contact.sentTitle')}
              </h2>
              <p className="max-w-90 text-[15px] text-muted">
                {t('contact.sent')}
              </p>
              <Button
                type="button"
                className="mt-2 px-7"
                onClick={() => {
                  rememberSent(false);
                  setResult(null);
                }}
              >
                {t('contact.sendAnother')}
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(event) => void submit(event)}
              className="
                flex flex-col gap-4 rounded-2xl border border-line bg-surface
                p-5 backdrop-blur-xl
                min-[600px]:p-6
                fit-screen:min-h-0 fit-screen:flex-1
              "
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label htmlFor={messageId} className="text-base font-semibold">
                  {t('contact.message')}
                </label>
                <fieldset>
                  <legend className="sr-only">{t('contact.topic')}</legend>
                  <PillChoice
                    name="topic"
                    value={topic}
                    options={topics.map((option) => ({
                      value: option,
                      label: t(`contact.topic.${option}`),
                    }))}
                    onChange={setTopic}
                  />
                </fieldset>
              </div>

              <textarea
                id={messageId}
                required
                rows={6}
                maxLength={maxLength}
                aria-describedby={hintId}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                className="
                  w-full resize-y rounded-2xl border border-line bg-field px-4
                  py-3.5 text-[15px] leading-6 text-ink
                  transition-[border-color,box-shadow] duration-300 ease-out
                  focus:border-accent/60
                  focus:shadow-[0_0_0_4px_rgb(63_216_255/0.08)]
                  focus:outline-hidden
                  fit-screen:min-h-24 fit-screen:flex-1 fit-screen:resize-none
                "
              />

              {result && (
                <Alert tone="error">
                  {result === 'too_many_requests'
                    ? t('contact.retryIn', { time: waitTime })
                    : t(errorKey(result))}
                </Alert>
              )}

              <div className="flex items-center justify-between gap-3">
                <p className="flex flex-wrap gap-x-3 text-[13px] text-muted">
                  <span id={hintId}>
                    {t('contact.minHint', { min: minLength })}
                  </span>
                  <span
                    aria-hidden="true"
                    className={classes(
                      'font-medium tabular-nums',
                      message.length === maxLength && 'text-warning',
                    )}
                  >
                    {message.length} / {maxLength}
                  </span>
                </p>
                <Button
                  type="submit"
                  disabled={pending || !ready}
                  className="group/send px-6"
                >
                  <span className="flex items-center gap-2.5 leading-none">
                    {t(pending ? 'contact.sending' : 'contact.send')}
                    <ArrowRightIcon
                      className="
                        size-4.5 flex-none transition-transform duration-300
                        ease-out
                        group-enabled/send:group-hover/send:translate-x-1
                      "
                    />
                  </span>
                </Button>
              </div>
            </form>
          )}

          <section
            aria-labelledby={infoId}
            className="
              flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5
              backdrop-blur-xl
              min-[600px]:p-6
            "
          >
            <h2
              id={infoId}
              className="flex items-center gap-2.5 text-[15px] font-semibold"
            >
              <InfoIcon className="size-5 flex-none text-accent" />
              {t('contact.info.title')}
            </h2>
            <p className="text-sm leading-5.5 text-muted">
              {t('contact.info.text')}
            </p>
          </section>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
