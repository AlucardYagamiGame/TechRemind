export function InlineText({ text }: { text: string }) {
  return text.split(/`([^`]+)`/).map((part, index) =>
    index % 2 === 1 ? (
      <code
        key={index}
        className="rounded-[5px] bg-raised px-1.5 py-px font-mono text-[0.92em]"
      >
        {part}
      </code>
    ) : (
      part
    ),
  );
}
