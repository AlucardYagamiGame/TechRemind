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
