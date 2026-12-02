// A countdown in whole seconds. It counts to an end time, so a slowed down background tab stays correct.
import { useCallback, useEffect, useState } from 'react';

export function useCountdown(defaultSeconds: number) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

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
