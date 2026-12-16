import { useEffect, useState } from 'react';
import type { Shortcuts } from '../../../../api/src/sessions/service.ts';
import type { ShortcutSessionInput } from '../../../../api/src/sessions/schemas.ts';
import { fetchShortcuts } from '../../api.ts';

export type ShortcutKind = ShortcutSessionInput['kind'];

export type ShortcutsState =
  | { status: 'loading' }
  | { status: 'ready'; shortcuts: Shortcuts }
  | { status: 'error' };

const guestShortcuts: Shortcuts = {
  unknownCount: 0,
  forReviewCount: 0,
  hasProgress: false,
};

function isShortcuts(value: unknown): value is Shortcuts {
  const item = value as Partial<Shortcuts> | null;
  return (
    typeof item?.unknownCount === 'number' &&
    typeof item.forReviewCount === 'number' &&
    typeof item.hasProgress === 'boolean'
  );
}

export function useShortcuts(isGuest: boolean): ShortcutsState {
  const [state, setState] = useState<ShortcutsState>({ status: 'loading' });

  useEffect(() => {
    if (isGuest) return;
    const controller = new AbortController();

    fetchShortcuts(controller.signal)
      .then((shortcuts) => {
        if (controller.signal.aborted) return;
        setState(
          isShortcuts(shortcuts)
            ? { status: 'ready', shortcuts }
            : { status: 'error' },
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });

    return () => controller.abort();
  }, [isGuest]);

  return isGuest ? { status: 'ready', shortcuts: guestShortcuts } : state;
}
