import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../../i18n/I18nProvider.tsx';
import { SessionHeader } from './SessionHeader.tsx';

describe('SessionHeader', () => {
  it('leads to the home page from the logo', () => {
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/session']}>
          <Routes>
            <Route path="/" element={<p>home page</p>} />
            <Route
              path="/session"
              element={
                <SessionHeader
                  mode="quiz"
                  number={1}
                  total={2}
                  showProgress={false}
                />
              }
            />
          </Routes>
        </MemoryRouter>
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole('link', { name: 'TechRemind' }));

    expect(screen.getByText('home page')).toBeInTheDocument();
  });
});
