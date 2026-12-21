import { useEffect, useRef } from 'react';
import { useI18n } from '../../hooks/useI18n.ts';
import { cardClass } from './cardClass.ts';
import type { ActivityDay } from './activityTypes.ts';

const levelClasses = [
  'bg-field',
  'bg-accent-strong/35',
  'bg-accent-strong/70',
  'bg-accent',
];

const levelOf = (count: number) =>
  count === 0 ? 0 : count < 10 ? 1 : count < 20 ? 2 : 3;

interface ActivityGraphProps {
  days: ActivityDay[];
}

export function ActivityGraph({ days }: ActivityGraphProps) {
  const { t, language } = useI18n();
  const scroller = useRef<HTMLDivElement>(null);
  const first = days[0];
  const offset = first ? (first.date.getDay() + 6) % 7 : 0;
  const cells: (ActivityDay | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...days,
  ];
  const streak = [...days].reverse().findIndex((day) => day.count === 0);
  const streakDays = streak === -1 ? days.length : streak;
  const columns = Math.ceil(cells.length / 7);
  const month = new Intl.DateTimeFormat(language, { month: 'short' });
  const weekday = new Intl.DateTimeFormat(language, { weekday: 'short' });
  const weekdays = [0, 2, 4].map((offset) =>
    weekday.format(new Date(2024, 0, 1 + offset)),
  );
  const dayFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium' });

  const starts: { column: number; text: string }[] = [];
  let lastMonth = -1;
  for (let column = 0; column < columns; column += 1) {
    const day = cells.slice(column * 7, column * 7 + 7).find(Boolean);
    if (!day) continue;
    const current = day.date.getMonth();
    if (current !== lastMonth) {
      starts.push({ column, text: month.format(day.date) });
    }
    lastMonth = current;
  }
  const labels = starts.filter((label, index) => {
    const next = starts[index + 1];
    return !next || next.column - label.column >= 3;
  });

  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, []);

  return (
    <section
      className={`
        flex flex-col gap-3.5
        ${cardClass}
      `}
    >
      <h2 className="text-xl font-semibold">
        {t('progress.streak', { count: String(streakDays) })}
      </h2>
      <div className="flex gap-2.5">
        <div
          aria-hidden="true"
          className="
            mt-6.5 grid flex-none grid-rows-7 gap-1 text-[13px] leading-3
            text-muted
          "
        >
          {[0, 1, 2, 3, 4, 5, 6].map((row) => (
            <span key={row} className="h-3">
              {row % 2 === 0 && row < 5 ? weekdays[row / 2] : null}
            </span>
          ))}
        </div>
        <div
          ref={scroller}
          className="
            min-w-0 flex-1 overflow-x-auto overscroll-x-contain
            [&::-webkit-scrollbar]:hidden
            [scrollbar-width:none]
          "
        >
          <div className="w-max">
            <div
              className="
                mb-1.5 grid h-5 auto-cols-3 grid-flow-col gap-1 text-[13px]
                text-muted
              "
            >
              {labels.map((label) => (
                <span
                  key={label.column}
                  style={{ gridColumnStart: label.column + 1 }}
                  className="whitespace-nowrap"
                >
                  {label.text}
                </span>
              ))}
            </div>
            <div className="grid auto-cols-3 grid-flow-col grid-rows-7 gap-1">
              {cells.map((day, index) =>
                day ? (
                  <div
                    key={day.date.getTime()}
                    title={t('progress.dayTitle', {
                      count: String(day.count),
                      date: dayFormat.format(day.date),
                    })}
                    className={`
                      size-3 rounded-[3px]
                      ${levelClasses[levelOf(day.count)]}
                    `}
                  />
                ) : (
                  <div key={`empty-${index}`} className="size-3" />
                ),
              )}
            </div>
          </div>
        </div>
      </div>
      <div
        className="
          mt-2.5 flex items-center justify-end gap-1.5 text-[13px] text-muted
        "
        aria-hidden="true"
      >
        {t('progress.less')}
        {levelClasses.map((levelClass) => (
          <span
            key={levelClass}
            className={`
              size-3 rounded-[3px]
              ${levelClass}
            `}
          />
        ))}
        {t('progress.more')}
      </div>
    </section>
  );
}
