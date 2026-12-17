import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { API_ORIGIN, server } from '@/test/server';
import { renderWithQuery } from '@/test/render';
import { runAxe } from '@/test/axe';
import { SystemStatusPage } from './system-status-page';

const live = () => http.get(`${API_ORIGIN}/health/live`, () => HttpResponse.json({ status: 'ok' }));
const ready = () =>
  http.get(`${API_ORIGIN}/health/ready`, () =>
    HttpResponse.json({ status: 'ok', info: { database: { status: 'up' } } }),
  );
const problem503 = () =>
  http.get(`${API_ORIGIN}/health/ready`, () =>
    HttpResponse.json(
      { title: 'Service Unavailable', status: 503, detail: 'x', requestId: 'req-503' },
      { status: 503, headers: { 'content-type': 'application/problem+json' } },
    ),
  );

const summary = () => screen.getByRole('status');

describe('SystemStatusPage', () => {
  it('reports an operational system and passes automated accessibility rules', async () => {
    server.use(live(), ready());
    const { container } = renderWithQuery(<SystemStatusPage />);

    expect(summary()).toHaveTextContent('Checking system status');
    expect(await screen.findByText('All systems operational.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'System status' })).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('reports a degraded system when the database is not ready (503)', async () => {
    server.use(live(), problem503());
    renderWithQuery(<SystemStatusPage />);

    expect(await screen.findByText(/database is unavailable/)).toBeInTheDocument();
    expect(screen.getByText('Not ready')).toBeInTheDocument();
    expect(screen.getByText('req-503')).toBeInTheDocument();
  });

  it('reports an unreachable API when liveness fails', async () => {
    server.use(
      http.get(`${API_ORIGIN}/health/live`, () => HttpResponse.error()),
      http.get(`${API_ORIGIN}/health/ready`, () => HttpResponse.error()),
    );
    renderWithQuery(<SystemStatusPage />);

    expect(await screen.findByText('The API cannot be reached.')).toBeInTheDocument();
    expect(screen.getByText('Not responding')).toBeInTheDocument();
  });

  it('does not retry probes: a 503 is shown after exactly one request', async () => {
    let readinessCalls = 0;
    server.use(
      live(),
      http.get(`${API_ORIGIN}/health/ready`, () => {
        readinessCalls += 1;
        return HttpResponse.json(
          { title: 'Service Unavailable', status: 503, detail: 'x' },
          { status: 503 },
        );
      }),
    );
    renderWithQuery(<SystemStatusPage />);
    await screen.findByText(/database is unavailable/);
    expect(readinessCalls).toBe(1);
  });

  it('re-checks on demand and reflects recovery', async () => {
    let healthy = false;
    server.use(
      live(),
      http.get(`${API_ORIGIN}/health/ready`, () =>
        healthy
          ? HttpResponse.json({ status: 'ok', info: { database: { status: 'up' } } })
          : HttpResponse.json(
              { title: 'Service Unavailable', status: 503, detail: 'x' },
              { status: 503 },
            ),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<SystemStatusPage />);
    await screen.findByText(/database is unavailable/);

    healthy = true;
    await user.click(screen.getByRole('button', { name: 'Check again' }));

    expect(await screen.findByText('All systems operational.')).toBeInTheDocument();
    const database = screen
      .getByRole('heading', { name: 'Database' })
      .closest('[data-slot="card"]');
    expect(within(database as HTMLElement).getByText('Ready')).toBeInTheDocument();
  });
});
