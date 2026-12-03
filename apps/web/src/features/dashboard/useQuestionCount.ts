import { useState } from 'react';

const startingCount = 20;

export function useQuestionCount(available: number) {
  const [stored, setStored] = useState(0);
  const count =
    available === 0 ? 0 : Math.min(stored || startingCount, available);

  if (count !== stored) setStored(count);

  return { count, setCount: setStored };
}
