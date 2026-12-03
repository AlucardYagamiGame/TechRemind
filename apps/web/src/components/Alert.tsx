import type { ReactNode } from 'react';
import { AlertIcon, InfoIcon } from './icons.tsx';
import { classes } from '../lib/classes.ts';

interface AlertProps {
  tone: 'error' | 'info';
  children: ReactNode;
  action?: ReactNode;
}

export function Alert({ tone, children, action }: AlertProps) {
  const isError = tone === 'error';
  const MessageIcon = isError ? AlertIcon : InfoIcon;

  return (
    <div
      className={classes(
        'flex flex-col gap-3 rounded-xl border px-3.5 py-3 text-sm',
        'leading-5',
        isError
          ? 'border-danger-line bg-danger-surface'
          : 'border-line bg-surface',
      )}
    >
      <div
        key={tone}
        role={isError ? 'alert' : 'status'}
        className="flex items-start gap-2.5"
      >
        <MessageIcon
          className={classes(
            'mt-px size-4.5 flex-none',
            isError ? 'text-danger' : 'text-accent',
          )}
        />
        <span>{children}</span>
      </div>
      {action}
    </div>
  );
}
