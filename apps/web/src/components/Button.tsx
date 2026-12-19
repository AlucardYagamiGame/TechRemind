import type { ComponentProps } from 'react';
import { classes } from '../lib/classes.ts';
import { primaryHoverClass } from '../lib/primaryHoverClass.ts';

const variants = {
  primary: `
    min-h-12 rounded-full border-transparent text-base font-semibold
    ${primaryHoverClass}
  `,
  secondary: `
    min-h-12 rounded-full border-line bg-field text-[15px] font-medium text-ink
    not-disabled:hover:border-control not-disabled:hover:bg-raised
  `,
  success: `
    min-h-12 rounded-full border-transparent bg-success-strong text-base
    font-semibold text-white
    not-disabled:hover:bg-success-strong/85
    disabled:border-transparent! disabled:bg-success-strong/45!
    disabled:text-white/70!
  `,
  successOutline: `
    min-h-12 rounded-full border-success bg-success/8 text-base font-semibold
    text-success
    not-disabled:hover:bg-success/15
  `,
  accentOutline: `
    min-h-12 rounded-full border-accent-strong bg-accent-strong/15 text-base
    font-semibold text-accent
    not-disabled:hover:bg-accent-strong/25
  `,
  destructive: `
    min-h-11 rounded-[10px] border-transparent bg-danger-strong text-[15px]
    font-semibold text-white
    not-disabled:hover:bg-danger-strong/80
  `,
  danger: `
    min-h-11 rounded-full border-danger-line bg-field text-[15px] font-medium
    text-ink
    not-disabled:hover:border-danger/50 not-disabled:hover:bg-danger/10
    not-disabled:hover:text-danger
  `,
  cancel: `
    min-h-11 rounded-full border-danger/50 bg-transparent text-[15px]
    font-medium text-danger
    not-disabled:hover:bg-danger/10
  `,
};

type ButtonProps = ComponentProps<'button'> & {
  variant?: keyof typeof variants;
};

export function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={classes(
        `
          cursor-pointer border px-4
          transition-[background-color,background-position,border-color,color,font-size,scale]
          duration-300 ease-out
          not-disabled:active:scale-[0.97]
          disabled:cursor-not-allowed disabled:border-line disabled:bg-field
          disabled:text-muted disabled:shadow-none
        `,
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
