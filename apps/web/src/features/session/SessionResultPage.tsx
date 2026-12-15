import { useLayoutEffect, useRef } from 'react';
import { Link, Navigate } from 'react-router';
import { AppFooter } from '../../components/AppFooter.tsx';
import { AppHeader } from '../../components/AppHeader.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { sessionScorePercent } from '../../lib/percent.ts';
import { primaryHoverClass } from '../../lib/primaryHoverClass.ts';
import { useSession } from './SessionContext.ts';
import type { Session } from './sessionReducer.ts';
import { ResultCounts } from './ResultCounts.tsx';
import { ScoreRing } from './ScoreRing.tsx';

export function SessionResultPage() {
  const { session } = useSession();
  if (!session) return <Navigate to="/" replace />;
  if (!session.finished) return <Navigate to="/session" replace />;

  return <SessionResult session={session} />;
}

function SessionResult({ session }: { session: Session }) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  const count = (outcome: Session['outcomes'][number]) =>
    session.outcomes.filter((item) => item === outcome).length;
  const counts = {
    known: count('known'),
    unknown: count('unknown'),
    forReview: count('for_review'),
    skipped: count('skipped'),
  };
  const total = session.outcomes.length;
  const percent = sessionScorePercent({
    known: counts.known,
    total,
    skipped: counts.skipped,
  });
  const mode = t(
    session.mode === 'quiz'
      ? 'dashboard.mode.quiz'
      : 'dashboard.mode.selfCheck',
  );

  useLayoutEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <main
        className="
          mx-auto w-full max-w-180 flex-1 px-4 pt-6 pb-8
          min-[600px]:px-6
        "
      >
        <section
          className="
            flex flex-col items-center gap-6 px-4 py-6
            min-[600px]:rounded-card min-[600px]:border min-[600px]:border-line
            min-[600px]:bg-surface min-[600px]:p-8
          "
        >
          <div className="flex flex-col items-center gap-1.5 text-center">
            <h1
              ref={heading}
              tabIndex={-1}
              className="
                text-[28px] leading-8.5 font-bold tracking-[-0.015em]
                outline-hidden
              "
            >
              {t('session.result.title')}
            </h1>
            <p className="text-[15px] leading-5.5 text-muted">
              {t(
                total === 1
                  ? 'session.result.summaryOne'
                  : 'session.result.summary',
                { mode, total },
              )}
            </p>
          </div>

          <div
            className="
              flex w-full flex-col items-center gap-6
              min-[600px]:flex-row min-[600px]:gap-8
            "
          >
            <div className="flex flex-none flex-col items-center gap-3">
              <ScoreRing percent={percent} />
              <span className="text-center text-sm text-muted">
                {percent === null
                  ? t('session.result.noAnswers')
                  : t('session.result.caption', {
                      known: counts.known,
                      answered: total - counts.skipped,
                    })}
              </span>
            </div>
            <ResultCounts {...counts} />
          </div>

          <p className="text-center text-[13px] leading-5 text-muted">
            {t('session.result.note')}
          </p>
          <Link
            to="/"
            className={`
              flex min-h-12 w-full max-w-90 items-center justify-center
              rounded-xl bg-accent-strong px-4 text-base font-semibold
              text-white
              ${primaryHoverClass}
            `}
          >
            {t('session.result.back')}
          </Link>
        </section>
      </main>
      <AppFooter />
    </div>
  );
}
