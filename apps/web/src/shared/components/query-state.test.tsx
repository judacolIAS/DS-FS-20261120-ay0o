import { useQuery } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, delay } from 'msw';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiGet } from '@/shared/api/client';
import { API_ORIGIN, server } from '@/test/server';
import { renderWithQuery } from '@/test/render';
import { runAxe } from '@/test/axe';
import { QueryState } from './query-state';

const listSchema = z.array(z.object({ id: z.number(), name: z.string() }));

function List() {
  const query = useQuery({
    queryKey: ['test-items'],
    queryFn: ({ signal }) => apiGet('/items', listSchema, { signal }),
  });
  return (
    <QueryState
      query={query}
      loadingLabel="Loading items"
      isEmpty={(items) => items.length === 0}
      empty={<p>No items yet</p>}
    >
      {(items) => (
        <ul aria-label="Items">
          {items.map((item) => (
            <li key={item.id}>{item.name}</li>
          ))}
        </ul>
      )}
    </QueryState>
  );
}

describe('QueryState', () => {
  it('shows an announced loading state, then the data', async () => {
    server.use(
      http.get(`${API_ORIGIN}/items`, async () => {
        await delay(30);
        return HttpResponse.json([{ id: 1, name: 'Alpha' }]);
      }),
    );
    const { container } = renderWithQuery(<List />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading items');
    expect(await screen.findByRole('list', { name: 'Items' })).toHaveTextContent('Alpha');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('shows the empty state when there is no data', async () => {
    server.use(http.get(`${API_ORIGIN}/items`, () => HttpResponse.json([])));
    renderWithQuery(<List />);
    expect(await screen.findByText('No items yet')).toBeInTheDocument();
  });

  it('shows the backend detail and reference id on an API error, with an accessible alert', async () => {
    server.use(
      http.get(`${API_ORIGIN}/items`, () =>
        HttpResponse.json(
          {
            title: 'Forbidden',
            status: 403,
            detail: 'You may not list items.',
            requestId: 'req-77',
          },
          { status: 403, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    const { container } = renderWithQuery(<List />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Forbidden');
    expect(alert).toHaveTextContent('You may not list items.');
    expect(alert).toHaveTextContent('req-77');
    expect(await runAxe(container)).toEqual([]);
  });

  it('does not render details of unexpected (non-API) errors', async () => {
    server.use(http.get(`${API_ORIGIN}/items`, () => HttpResponse.json({ not: 'a list' })));
    renderWithQuery(<List />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Unexpected server response');
  });

  it('lets the user retry after a failure with the keyboard', async () => {
    let attempts = 0;
    server.use(
      http.get(`${API_ORIGIN}/items`, () => {
        attempts += 1;
        return attempts === 1
          ? HttpResponse.error()
          : HttpResponse.json([{ id: 1, name: 'Recovered' }]);
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<List />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('list', { name: 'Items' })).toHaveTextContent('Recovered');
    expect(attempts).toBe(2);
  });
});
