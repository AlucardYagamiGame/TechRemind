import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n/I18nProvider.tsx';
import { AppHeader } from './AppHeader.tsx';

describe('AppHeader', () => {
  it('leads to the home page from the logo', () => {
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/profile']}>
          <Routes>
            <Route path="/" element={<p>home page</p>} />
            <Route path="/profile" element={<AppHeader />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole('link', { name: 'TechRemind' }));

    expect(screen.getByText('home page')).toBeInTheDocument();
  });
});
