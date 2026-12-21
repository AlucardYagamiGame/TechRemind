import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/I18nProvider.tsx';
import { ShortcutCards } from './ShortcutCards.tsx';

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

const progress = { unknownCount: 0, forReviewCount: 0, hasProgress: false };

function renderCards(props: Partial<Parameters<typeof ShortcutCards>[0]> = {}) {
  const onStart = vi.fn(() => Promise.resolve());
  render(
    <I18nProvider>
      <ShortcutCards
        shortcuts={progress}
        isGuest={false}
        totalQuestions={60}
        onStart={onStart}
        {...props}
      />
    </I18nProvider>,
  );
  return onStart;
}

describe('ShortcutCards', () => {
  it('gives a Guest only the warm-up with 5 random Questions', async () => {
    const onStart = renderCards({ isGuest: true });

    expect(screen.getByText('Questions picked for you: 5')).toBeInTheDocument();
    expect(screen.queryByText('Review')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start/ }));

    await waitFor(() => expect(onStart).toHaveBeenCalledWith('warmup'));
  });

  it('shows the review with its count and starts it', async () => {
    const onStart = renderCards({
      shortcuts: { unknownCount: 7, forReviewCount: 4, hasProgress: true },
    });

    expect(screen.getByText('Questions picked for you: 5')).toBeInTheDocument();
    expect(screen.getByText('Questions due for review: 4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start review/ }));

    await waitFor(() => expect(onStart).toHaveBeenCalledWith('review'));
  });
});
