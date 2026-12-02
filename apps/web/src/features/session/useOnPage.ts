import { useEffect, useRef } from 'react';

export function useOnPage() {
  const onPage = useRef(true);

  useEffect(() => {
    onPage.current = true;
    return () => {
      onPage.current = false;
    };
  }, []);

  return onPage;
}
