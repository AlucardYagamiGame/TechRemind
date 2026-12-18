import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PillChoice } from './PillChoice.tsx';

const options = [
  { value: 'uk', label: 'Українська' },
  { value: 'en', label: 'English' },
] as const;

describe('PillChoice', () => {
  it('shows every option as a radio and checks the current one', () => {
    render(
      <PillChoice
        name="language"
        value="en"
        options={options}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Українська' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
  });

  it('reports the chosen option', () => {
    const onChange = vi.fn();
    render(
      <PillChoice
        name="language"
        value="en"
        options={options}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Українська' }));

    expect(onChange).toHaveBeenCalledWith('uk');
  });
});
