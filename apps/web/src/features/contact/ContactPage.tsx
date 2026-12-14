import { useState, type FormEvent } from 'react';
import { ApiError, sendContactMessage } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import { MailIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { classes } from '../../lib/classes.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';

const topics = ['support', 'feedback'] as const;
const maxLength = 450;
const email = 'tech-remind@ukr.net';

export function ContactPage() {
  const { t } = useI18n();
  const [topic, setTopic] = useState<(typeof topics)[number]>('support');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<'sent' | ClientErrorCode | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setResult(null);
    try {
      await sendContactMessage({ topic, message: message.trim() });
      setMessage('');
      setResult('sent');
    } catch (error) {
      setResult(error instanceof ApiError ? error.code : 'unknown');
    } finally {
      setPending(false);
    }
  }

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

          <form
            onSubmit={(event) => void submit(event)}
            className="
              flex flex-col gap-5 rounded-2xl border border-line bg-surface p-6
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
                      rounded-xl border border-line bg-field px-4.5 text-[15px]
                      font-medium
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
                  inline-flex min-h-12 items-center gap-2.5 self-end rounded-xl
                  border border-line bg-field px-4.5 text-[15px] font-medium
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
                  w-full resize-y rounded-xl border border-line bg-field px-3.5
                  py-3 text-[15px] text-ink
                  focus:border-accent focus:ring-3 focus:ring-accent/25
                  focus:outline-hidden
                "
              />
            </label>

            {result === 'sent' && (
              <Alert tone="info">{t('contact.sent')}</Alert>
            )}
            {result && result !== 'sent' && (
              <Alert tone="error">{t(errorKey(result))}</Alert>
            )}

            <div className="flex items-center justify-between gap-3">
              <span
                aria-hidden="true"
                className={classes(
                  `
                    ml-3 rounded-full border border-line bg-field px-3.5 py-1.5
                    text-[13px] font-medium tabular-nums
                  `,
                  message.length === maxLength ? 'text-warning' : 'text-muted',
                )}
              >
                {message.length} / {maxLength}
              </span>
              <Button
                type="submit"
                disabled={pending || message.trim() === ''}
                className="px-8"
              >
                {t(pending ? 'contact.sending' : 'contact.send')}
              </Button>
            </div>
          </form>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
