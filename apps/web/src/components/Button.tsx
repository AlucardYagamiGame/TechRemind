import type { ComponentProps } from 'react';

// primary: the main action of a screen. secondary: a quiet action. danger: an action inside an error message.
const variants = {
  primary: 'min-h-12 rounded-xl border-transparent bg-accent-strong text-base font-semibold text-white',
  secondary: 'min-h-12 rounded-xl border-line bg-field text-[15px] font-medium text-ink',
  danger: 'min-h-11 rounded-[10px] border-danger-line bg-field text-[15px] font-medium text-ink',
};

type ButtonProps = ComponentProps<'button'> & { variant?: keyof typeof variants };

export function Button({ variant = 'primary', type = 'button', className = '', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`cursor-pointer border px-4 disabled:cursor-not-allowed disabled:border-line disabled:bg-field disabled:text-muted ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
