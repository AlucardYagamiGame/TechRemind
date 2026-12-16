import type { Ref } from 'react';
import { classes } from '../../lib/classes.ts';

interface MenuToggleProps {
  buttonRef: Ref<HTMLButtonElement>;
  open: boolean;
  label: string;
  controls: string;
  hideClass: string;
  onClick: () => void;
}

const bar = `
  absolute left-0 h-[3px] rounded-full bg-current
  transition-[transform,opacity,width] duration-200 ease-out
  motion-reduce:transition-none
`;

export function MenuToggle({
  buttonRef,
  open,
  label,
  controls,
  hideClass,
  onClick,
}: MenuToggleProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onClick}
      className={classes(
        `
          -mr-4 flex h-16 w-24 flex-none cursor-pointer items-center justify-end
          pr-4
          min-[600px]:mr-0 min-[600px]:size-11 min-[600px]:justify-center
          min-[600px]:pr-0
        `,
        hideClass,
      )}
    >
      <span
        aria-hidden="true"
        className={classes(
          'relative block size-6',
          open ? 'text-accent' : 'text-muted',
        )}
      >
        <span
          className={classes(
            bar,
            'top-1 w-6',
            open && 'translate-y-[6.5px] rotate-45',
          )}
        />
        <span
          className={classes(
            bar,
            'top-[10.5px] w-6',
            open && 'scale-x-0 opacity-0',
          )}
        />
        <span
          className={classes(
            bar,
            'top-[17px] w-6',
            open && '-translate-y-[6.5px] -rotate-45',
          )}
        />
      </span>
    </button>
  );
}
