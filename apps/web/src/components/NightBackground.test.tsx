import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { NightBackground } from './NightBackground.tsx';

describe('NightBackground', () => {
  it('renders a canvas hidden from assistive technology', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const { container } = render(
      <MemoryRouter>
        <NightBackground />
      </MemoryRouter>,
    );

    const canvas = container.querySelector('canvas');
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws nothing when the browser has no 2D context', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const frame = vi.spyOn(window, 'requestAnimationFrame');

    render(
      <MemoryRouter>
        <NightBackground />
      </MemoryRouter>,
    );

    expect(frame).not.toHaveBeenCalled();
  });
});
