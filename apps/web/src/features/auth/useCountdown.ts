import { useCallback, useEffect, useState } from 'react';

export function useCountdown(defaultSeconds: number, initialSeconds = 0) {
  const [endsAt, setEndsAt] = useState<number | null>(() =>
    initialSeconds ? Date.now() + initialSeconds * 1000 : null,
  );
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    if (endsAt === null) return;

    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setEndsAt(null);
    }, 250);

    return () => clearInterval(timer);
  }, [endsAt]);

  const start = useCallback(
    (seconds: number = defaultSeconds) => {
      setSecondsLeft(seconds);
      setEndsAt(Date.now() + seconds * 1000);
    },
    [defaultSeconds],
  );

  return { secondsLeft, start };
}
