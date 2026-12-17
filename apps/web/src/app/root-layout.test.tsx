import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderRoutes } from '@/test/render';
import { runAxe } from '@/test/axe';
import { RootLayout } from './root-layout';
import type { RouteHandle } from './route-handle';

const routes = [
  {
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: <h1>Home heading</h1>,
        handle: { title: 'Home' } satisfies RouteHandle,
      },
      {
        path: 'system-status',
        element: <h1>Status heading</h1>,
        handle: { title: 'System status' } satisfies RouteHandle,
      },
    ],
  },
];

describe('RootLayout', () => {
  it('exposes landmarks, marks the current page and passes automated rules', async () => {
    const { container } = renderRoutes(routes);

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(await runAxe(container)).toEqual([]);
  });

  it('makes the skip link the first tab stop and it targets the main landmark', async () => {
    const user = userEvent.setup();
    renderRoutes(routes);

    await user.tab();
    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skip).toHaveFocus();
    expect(skip).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('sets the document title and moves focus to main after navigation, not on first load', async () => {
    const user = userEvent.setup();
    renderRoutes(routes);

    expect(document.title).toBe('Home · Assessment App');
    expect(screen.getByRole('main')).not.toHaveFocus();

    await user.click(screen.getByRole('link', { name: 'System status' }));

    expect(await screen.findByRole('heading', { name: 'Status heading' })).toBeInTheDocument();
    expect(document.title).toBe('System status · Assessment App');
    expect(screen.getByRole('main')).toHaveFocus();
    expect(screen.getByRole('link', { name: 'System status' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });
});
