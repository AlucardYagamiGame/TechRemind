import { useId, type ComponentProps, type ReactNode } from 'react';
import { AlertIcon } from './icons.tsx';
import { classes } from '../lib/classes.ts';

export type TextFieldProps = ComponentProps<'input'> & {
  label: string;
  hint?: string;
  error?: string;
  errorIcon?: boolean;
  trailing?: ReactNode;
};

export function TextField({
  label,
  hint,
  error,
  errorIcon = true,
  trailing,
  className = '',
  ...input
}: TextFieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          className={classes(
            `
              min-h-12 w-full rounded-xl border bg-field px-3.5 text-[15px]
              text-ink
              focus:ring-3 focus:ring-accent/25 focus:outline-hidden
            `,
            error
              ? 'border-danger'
              : `
                border-line
                focus:border-accent
              `,
            trailing ? 'pr-13' : '',
            className,
          )}
          {...input}
        />
        {trailing}
      </div>
      {message && (
        <span
          id={messageId}
          className={classes(
            'flex items-center gap-1.5 text-[13px]',
            error ? 'text-danger' : 'text-muted',
          )}
        >
          {error && errorIcon && <AlertIcon className="size-3.5 flex-none" />}
          {message}
        </span>
      )}
    </div>
  );
}
