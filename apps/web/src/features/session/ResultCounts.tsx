import {
  ForReviewIcon,
  KnownIcon,
  SkippedIcon,
  UnknownIcon,
} from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';

const tiles = [
  {
    key: 'known',
    label: 'session.rating.known',
    TileIcon: KnownIcon,
    tone: 'text-success',
  },
  {
    key: 'unknown',
    label: 'session.rating.unknown',
    TileIcon: UnknownIcon,
    tone: 'text-danger',
  },
  {
    key: 'forReview',
    label: 'session.rating.forReview',
    TileIcon: ForReviewIcon,
    tone: 'text-warning',
  },
  {
    key: 'skipped',
    label: 'session.result.skipped',
    TileIcon: SkippedIcon,
    tone: 'text-muted',
  },
] as const;

export function ResultCounts(
  counts: Record<(typeof tiles)[number]['key'], number>,
) {
  const { t } = useI18n();

  return (
    <dl
      className="
        grid w-full grid-cols-2 gap-2
        min-[600px]:flex-1
      "
    >
      {tiles.map(({ key, label, TileIcon, tone }) => (
        <div
          key={key}
          className="
            flex items-center justify-between gap-2 rounded-2xl border
            border-line bg-surface px-3.5 py-4 backdrop-blur-xl
          "
        >
          <dt className="flex items-center gap-2 text-sm text-muted">
            <TileIcon
              className={`
                size-5
                ${tone}
              `}
            />
            {t(label)}
          </dt>
          <dd className="text-[28px] leading-8 font-bold">{counts[key]}</dd>
        </div>
      ))}
    </dl>
  );
}
