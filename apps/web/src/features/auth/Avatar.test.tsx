import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar } from './Avatar.tsx';

const url = 'https://res.cloudinary.com/demo/image/upload/v1/avatars/u1';

describe('Avatar', () => {
  it('shows the first letter of the email without a photo', () => {
    render(<Avatar email="olha@example.com" avatarUrl={null} />);

    expect(screen.getByText('O')).toBeInTheDocument();
  });

  it('shows the photo when there is one', () => {
    const { container } = render(
      <Avatar email="olha@example.com" avatarUrl={url} />,
    );

    expect(container.querySelector('img')).toHaveAttribute('src', url);
    expect(screen.queryByText('O')).not.toBeInTheDocument();
  });

  it('falls back to the letter when the photo does not load', () => {
    const { container } = render(
      <Avatar email="olha@example.com" avatarUrl={url} />,
    );

    fireEvent.error(container.querySelector('img') as HTMLImageElement);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('O')).toBeInTheDocument();
  });
});
