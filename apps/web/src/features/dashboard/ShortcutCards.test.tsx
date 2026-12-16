import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api.ts';
import { I18nProvider } from '../../i18n/I18nProvider.tsx';
import { ShortcutCards, ShortcutSkeletons } from './ShortcutCards.tsx';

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

  it('shows a first-time User the warm-up but not the review', () => {
    renderCards();

    expect(screen.getByText('5-minute warm-up')).toBeInTheDocument();
    expect(screen.queryByText('Review')).not.toBeInTheDocument();
  });

  it('counts only Unknown Questions for the warm-up, at most 5', () => {
    renderCards({
      shortcuts: { unknownCount: 2, forReviewCount: 0, hasProgress: true },
    });

    expect(screen.getByText('Questions picked for you: 2')).toBeInTheDocument();
  });

  it('caps the warm-up at the number of Questions that exist', () => {
    renderCards({ totalQuestions: 3 });

    expect(screen.getByText('Questions picked for you: 3')).toBeInTheDocument();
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

  it('turns the review button off when nothing is due', () => {
    renderCards({
      shortcuts: { unknownCount: 1, forReviewCount: 0, hasProgress: true },
    });

    expect(screen.getByText('Questions due for review: 0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start review/ })).toBeDisabled();
  });

  it('shows nothing when there are no Questions', () => {
    renderCards({ totalQuestions: 0 });

    expect(screen.queryByText('5-minute warm-up')).not.toBeInTheDocument();
  });

  it('shows the error of a failed start and turns the buttons on again', async () => {
    const onStart = vi.fn(() =>
      Promise.reject(new ApiError('network_error', 0)),
    );
    renderCards({ onStart });

    fireEvent.click(screen.getByRole('button', { name: /Start/ }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start/ })).toBeEnabled();
  });
});

describe('ShortcutSkeletons', () => {
  it('holds the place of the cards while they load', () => {
    render(
      <I18nProvider>
        <ShortcutSkeletons count={2} />
      </I18nProvider>,
    );

    expect(
      screen.getByRole('status', { name: 'Quick start' }),
    ).toBeInTheDocument();
  });
});
