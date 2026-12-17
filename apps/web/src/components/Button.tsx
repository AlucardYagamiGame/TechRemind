import type { ComponentProps } from 'react';
import { classes } from '../lib/classes.ts';

const variants = {
  primary: `
    min-h-12 rounded-xl border-transparent bg-accent-strong text-base
    font-semibold text-white
    not-disabled:hover:brightness-115
  `,
  secondary: `
    min-h-12 rounded-xl border-line bg-field text-[15px] font-medium text-ink
    not-disabled:hover:border-control not-disabled:hover:bg-raised
  `,
  destructive: `
    min-h-11 rounded-[10px] border-transparent bg-danger-strong text-[15px]
    font-semibold text-white
    not-disabled:hover:brightness-115
  `,
  danger: `
    min-h-11 rounded-[10px] border-danger-line bg-field text-[15px] font-medium
    text-ink
    not-disabled:hover:border-danger not-disabled:hover:bg-raised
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
          transition-[background-color,background-position,border-color,color,font-size,scale,filter]
          duration-200 ease-out
          not-disabled:active:scale-[0.97]
          disabled:cursor-not-allowed disabled:border-line disabled:bg-field
          disabled:text-muted
        `,
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
