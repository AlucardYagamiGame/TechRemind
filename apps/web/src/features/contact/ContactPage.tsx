import { useState, type FormEvent } from 'react';
import { ApiError, sendContactMessage } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import { ArrowRightIcon, MailIcon } from '../../components/icons.tsx';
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

  return (
    <>
      <main
        className={classes(
          `
            w-full flex-1 px-4 pt-5 pb-8
            min-[600px]:px-6 min-[600px]:pt-7
            min-[1024px]:px-8
          `,
          pageColumnClass,
        )}
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl font-bold tracking-[-0.015em]">
              {t('account.contact')}
            </h1>
            <p className="text-[15px] text-muted">{t('contact.intro')}</p>
          </div>

          {result === 'sent' ? (
            <div
              role="status"
              className="
                flex flex-col items-center gap-4 rounded-2xl border border-line
                bg-surface px-6 py-10 text-center
              "
            >
              <span
                className="
                  flex size-20 items-center justify-center rounded-full
                  bg-accent-tint
                "
              >
                <MailIcon className="size-10 text-accent" />
              </span>
              <h2 className="text-xl font-semibold">
                {t('contact.sentTitle')}
              </h2>
              <p className="text-[15px] text-muted">{t('contact.sent')}</p>
              <Button
                type="button"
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
                flex flex-col gap-5 rounded-2xl border border-line bg-surface
                p-6
              "
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <fieldset className="flex flex-wrap gap-2.5">
                  <legend className="mb-2 text-sm font-medium">
                    {t('contact.topic')}
                  </legend>
                  {topics.map((option) => (
                    <label
                      key={option}
                      className="
                        flex min-h-12 cursor-pointer items-center gap-2.5
                        rounded-xl border border-line bg-field px-4.5
                        text-[15px] font-medium
                        has-checked:border-accent has-checked:bg-accent-tint
                      "
                    >
                      <input
                        type="radio"
                        name="topic"
                        checked={option === topic}
                        onChange={() => setTopic(option)}
                        className="size-4 accent-accent"
                      />
                      {t(`contact.topic.${option}`)}
                    </label>
                  ))}
                </fieldset>
                <a
                  href={`mailto:${email}`}
                  className="
                    inline-flex min-h-12 items-center gap-2.5 self-end
                    rounded-xl border border-line bg-field px-4.5 text-[15px]
                    font-medium
                    hover:border-accent hover:text-accent
                  "
                >
                  <MailIcon className="size-5 flex-none text-accent" />
                  {email}
                </a>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">
                  {t('contact.message')}
                </span>
                <textarea
                  required
                  rows={5}
                  maxLength={maxLength}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  className="
                    w-full resize-y rounded-xl border border-line bg-field
                    px-3.5 py-3 text-[15px] text-ink
                    focus:border-accent focus:ring-3 focus:ring-accent/25
                    focus:outline-hidden
                  "
                />
                <span className="text-[13px] text-muted">
                  {t('contact.minHint', { min: minLength })}
                </span>
              </label>

              {result && (
                <Alert tone="error">
                  {result === 'too_many_requests'
                    ? t('contact.retryIn', { time: waitTime })
                    : t(errorKey(result))}
                </Alert>
              )}

              <div className="flex items-center justify-between gap-3">
                <span
                  aria-hidden="true"
                  className={classes(
                    `
                      ml-3 rounded-full border border-line bg-field px-3.5
                      py-1.5 text-[13px] font-medium tabular-nums
                    `,
                    message.length === maxLength
                      ? 'text-warning'
                      : 'text-muted',
                  )}
                >
                  {message.length} / {maxLength}
                </span>
                <Button
                  type="submit"
                  disabled={pending || message.trim().length < minLength}
                  className="
                    group/send border-2 border-accent-strong px-6
                    transition-[background-color,border-color] duration-300
                    ease-out
                    not-disabled:hover:border-brand
                    not-disabled:hover:bg-transparent
                  "
                >
                  <span className="flex items-center gap-4 leading-none">
                    <ArrowRightIcon
                      className="
                        -ml-1.5 size-5 flex-none transition-transform
                        duration-300 ease-out
                        group-enabled/send:group-hover/send:translate-x-1
                      "
                    />
                    {t(pending ? 'contact.sending' : 'contact.send')}
                  </span>
                </Button>
              </div>
            </form>
          )}
        </div>
      </main>
      <AppFooter />
    </>
  );
}
