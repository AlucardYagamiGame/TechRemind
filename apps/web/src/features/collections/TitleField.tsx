import { useId, useLayoutEffect, useRef, type KeyboardEvent } from 'react';

export const titleMaxLength = 100;

interface TitleFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
}

export function TitleField({
  label,
  value,
  onChange,
  autoFocus,
  onKeyDown,
}: TitleFieldProps) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 2}px`;
  }, [value]);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={id}
          className="min-w-0 text-sm font-medium wrap-anywhere"
        >
          {label}
        </label>
        <span className="flex-none text-[13px] text-muted tabular-nums">
          {value.length}/{titleMaxLength}
        </span>
      </div>
      <textarea
        ref={ref}
        id={id}
        rows={1}
        value={value}
        maxLength={titleMaxLength}
        autoFocus={autoFocus}
        onChange={(event) =>
          onChange(event.target.value.replace(/[\r\n]+/g, ' '))
        }
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key === 'Enter' && !event.defaultPrevented) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        className="
          min-h-12 w-full resize-none overflow-hidden rounded-xl border
          border-line bg-field px-3.5 py-3 text-[15px] text-ink wrap-anywhere
          focus:border-accent focus:ring-3 focus:ring-accent/25
          focus:outline-hidden
        "
      />
    </div>
  );
}
