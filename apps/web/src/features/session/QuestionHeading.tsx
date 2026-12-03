import { useEffect, useRef } from 'react';
import { InlineText } from './InlineText.tsx';
import { classes } from '../../lib/classes.ts';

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
        className={classes(
          'self-start rounded-full bg-accent-tint px-2.5 py-0.5 text-xs',
          'font-semibold text-accent',
        )}
      >
        {topicName}
      </span>
      <h1
        ref={heading}
        tabIndex={-1}
        className={classes(
          'text-xl leading-7 font-semibold tracking-[-0.01em]',
          'focus:outline-none min-[600px]:text-2xl min-[600px]:leading-8',
        )}
      >
        <InlineText text={prompt} />
      </h1>
    </div>
  );
}
