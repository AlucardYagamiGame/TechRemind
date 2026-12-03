import { useEffect, useRef, useState } from 'react';

export function useSettingsSheet(hasSelection: boolean) {
  const [requested, setRequested] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const open = requested && hasSelection;

  if (requested && !hasSelection) setRequested(false);

  useEffect(() => {
    if (open) backRef.current?.focus();
    else if (wasOpen.current) openerRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return {
    open,
    show: () => setRequested(true),
    hide: () => setRequested(false),
    backRef,
    openerRef,
  };
}
