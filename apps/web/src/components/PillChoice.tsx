interface PillChoiceProps<T extends string> {
  name: string;
  value: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function PillChoice<T extends string>({
  name,
  value,
  options,
  onChange,
}: PillChoiceProps<T>) {
  return (
    <div
      className="
        inline-grid auto-cols-fr grid-flow-col gap-1 rounded-full border
        border-line bg-field p-1
      "
    >
      {options.map((option) => (
        <label
          key={option.value}
          className="
            flex min-h-10 cursor-pointer items-center justify-center gap-2
            rounded-full px-5 text-sm font-semibold text-muted transition-colors
            duration-200 ease-out
            hover:text-ink
            has-checked:bg-raised has-checked:text-ink
            has-focus-visible:outline-2 has-focus-visible:outline-accent
          "
        >
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="
              size-3.5 flex-none appearance-none rounded-full border-[1.5px]
              border-control
              checked:border-accent checked:bg-accent
              checked:shadow-[inset_0_0_0_2.5px_var(--color-raised)]
              focus-visible:outline-none
            "
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
