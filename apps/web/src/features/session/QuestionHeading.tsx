import { useEffect, useRef } from 'react';
import { InlineText } from './InlineText.tsx';

export function QuestionHeading({
  topicName,
  prompt,
}: {
  topicName: string;
  prompt: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <span
        className="
          self-start rounded-full border border-accent/30 bg-accent-tint px-2.5
          py-0.5 text-xs font-semibold text-accent
        "
      >
        {topicName}
      </span>
      <h1
        ref={heading}
        tabIndex={-1}
        className="
          text-2xl leading-8 font-semibold tracking-[-0.03em]
          focus:outline-none
          min-[600px]:text-[30px] min-[600px]:leading-9
        "
      >
        <InlineText text={prompt} />
      </h1>
    </div>
  );
}
