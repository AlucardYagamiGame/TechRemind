import type { ReactNode } from 'react';
import { AlertIcon, InfoIcon } from './icons.tsx';

interface AlertProps {
  // error: announced at once (role="alert"). info: announced politely (role="status").
  tone: 'error' | 'info';
  children: ReactNode;
  // Shown under the message, for example the Resend button. Not part of the announcement.
  action?: ReactNode;
}

export function Alert({ tone, children, action }: AlertProps) {
  const isError = tone === 'error';
  const MessageIcon = isError ? AlertIcon : InfoIcon;

  return (
    <div
      className={`flex flex-col gap-3 rounded-xl border px-3.5 py-3 text-sm leading-5 ${
        isError ? 'border-danger-line bg-danger-surface' : 'border-line bg-surface'
      }`}
    >
      {/* The key makes a new element when the tone changes, so the new message is announced. */}
      <div key={tone} role={isError ? 'alert' : 'status'} className="flex items-start gap-2.5">
        <MessageIcon className={`mt-px size-4.5 flex-none ${isError ? 'text-danger' : 'text-accent'}`} />
        <span>{children}</span>
      </div>
      {action}
    </div>
  );
}
