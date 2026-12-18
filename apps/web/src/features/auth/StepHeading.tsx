import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { MailIcon } from '../../components/icons.tsx';

export function StepHeading({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <>
      <div
        className="
          flex size-12 items-center justify-center rounded-[14px] bg-accent-tint
          text-accent
        "
      >
        <MailIcon className="size-6" />
      </div>
      <div className="flex flex-col gap-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className="
            text-[34px] leading-9 font-semibold tracking-[-0.04em]
            outline-hidden
          "
        >
          {title}
        </h1>
        {children}
      </div>
    </>
  );
}
