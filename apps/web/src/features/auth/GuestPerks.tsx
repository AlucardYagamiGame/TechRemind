import type { ComponentType, SVGProps } from 'react';
import {
  FolderPlusIcon,
  HistoryIcon,
  RepeatIcon,
  SaveIcon,
} from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { MessageKey } from '../../i18n/en.ts';
import { Cartoon, type CartoonKind } from './Cartoon.tsx';
import { useSpringDrag } from './useSpringDrag.ts';

interface Perk {
  kind: CartoonKind;
  label: MessageKey;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const left: Perk[] = [
  { kind: 'save', label: 'auth.perks.save', Icon: SaveIcon },
  { kind: 'review', label: 'auth.perks.review', Icon: RepeatIcon },
];

const right: Perk[] = [
  { kind: 'topics', label: 'auth.perks.topics', Icon: FolderPlusIcon },
  { kind: 'history', label: 'auth.perks.history', Icon: HistoryIcon },
];

const phoneOrder = [left[0]!, right[0]!, left[1]!, right[1]!];

function PerkLine({ label, Icon }: Perk) {
  const { t } = useI18n();
  const ref = useSpringDrag<HTMLLIElement>();

  return (
    <li
      ref={ref}
      className="
        flex cursor-grab touch-none items-center gap-3 text-[17px] font-medium
        whitespace-nowrap select-none
        active:cursor-grabbing
      "
    >
      <span
        className="
          flex size-10 flex-none items-center justify-center rounded-full
          bg-accent-tint text-accent shadow-[0_0_14px_-6px_var(--color-accent)]
        "
      >
        <Icon className="size-5" />
      </span>
      {t(label)}
    </li>
  );
}

function PerkColumn({ perks, side }: { perks: Perk[]; side: string }) {
  const [top, bottom] = perks;

  return (
    <div
      className={`
        absolute top-1/2 flex -translate-y-1/2 flex-col items-center gap-12
        ${side}
      `}
    >
      <Cartoon kind={top!.kind} />
      <ul className="flex flex-col gap-5">
        {perks.map((perk) => (
          <PerkLine key={perk.kind} {...perk} />
        ))}
      </ul>
      <Cartoon kind={bottom!.kind} />
    </div>
  );
}

export function GuestPerks() {
  const { t } = useI18n();

  return (
    <aside aria-label={t('auth.perks.label')}>
      <div className="max-[1279.98px]:hidden">
        <PerkColumn perks={left} side="right-full mr-20" />
        <PerkColumn perks={right} side="left-full ml-20" />
      </div>
      <div
        className="
          grid grid-cols-2 gap-x-4 gap-y-8 px-4 pt-4
          min-[1280px]:hidden
        "
      >
        {phoneOrder.map(({ kind, label }) => (
          <figure key={kind} className="m-0 flex flex-col items-center gap-2">
            <Cartoon kind={kind} size="size-20" />
            <figcaption className="text-center text-sm font-medium text-muted">
              {t(label)}
            </figcaption>
          </figure>
        ))}
      </div>
    </aside>
  );
}
