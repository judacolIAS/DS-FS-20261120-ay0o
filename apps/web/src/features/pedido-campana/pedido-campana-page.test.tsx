import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server, API_ORIGIN } from '@/test/server';
import { createTestQueryClient } from '@/test/render';
import { runAxe } from '@/test/axe';
import { PedidoCampanaPage } from './pedido-campana-page';

const BASE = `${API_ORIGIN}/v1/campanas/C14-2026`;
const TOKEN = 'aaa.bbb.ccc';

const resumen = (pedidos: number) => ({
  codigo: 'A-10233',
  nombre: 'Asesora Prueba',
  zona: 'Z-112',
  cedula: 'XXXX4567',
  cuentaPago: 'XXXX1234',
  pedidos,
  valorEscala: 270000,
  porcentajeGanancia: 25,
  gananciaEstimada: 67500,
  cupoDisponible: 630000,
});

/** Servidor falso con idempotencia por clave, como el real. */
function servidorFalso() {
  const estado = {
    pedidos: 1,
    postsRecibidos: 0,
    getsResumen: 0,
    claves: new Map<string, string>(),
    perderRespuestas: 0,
  };
  server.use(
    http.get(`${BASE}/asesoras/A-10233/resumen`, () => {
      estado.getsResumen += 1;
      return HttpResponse.json(resumen(estado.pedidos));
    }),
    http.post(`${BASE}/pedidos`, ({ request }) => {
      estado.postsRecibidos += 1;
      const clave = request.headers.get('Idempotency-Key') ?? '';
      let numero = estado.claves.get(clave);
      if (numero === undefined) {
        estado.pedidos += 1;
        numero = `C14-${String(413 + estado.pedidos)}`;
        estado.claves.set(clave, numero);
      }
      if (estado.perderRespuestas > 0) {
        estado.perderRespuestas -= 1;
        return HttpResponse.error();
      }
      return HttpResponse.json(
        { numeroPedido: numero, valorCatalogo: 89900, valorAyudasVenta: 0, estado: 'REGISTRADO' },
        { status: 201 },
      );
    }),
  );
  return estado;
}

function montar() {
  const queryClient = createTestQueryClient();
  const vista = render(
    <QueryClientProvider client={queryClient}>
      <PedidoCampanaPage />
    </QueryClientProvider>,
  );
  return { queryClient, ...vista };
}

async function ingresarYBuscar(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.type(screen.getByLabelText(/token de prueba/i), TOKEN);
  await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
  await usuario.type(screen.getByLabelText(/^Código de asesora/), 'a-10233');
  await usuario.click(screen.getByRole('button', { name: 'Buscar' }));
  await screen.findByRole('heading', { name: /Resumen de Asesora Prueba/ });
}

async function llenarLinea(usuario: ReturnType<typeof userEvent.setup>, codigo = 'P-3301') {
  await usuario.type(screen.getByLabelText('Código de producto'), codigo);
}

describe('Pedido de campaña', () => {
  it('muestra el resumen con formato COP y sin sondeo', async () => {
    const estado = servidorFalso();
    const usuario = userEvent.setup();
    const { container } = montar();
    await ingresarYBuscar(usuario);
    expect(screen.getByText(/630\.000/)).toBeInTheDocument();
    expect(screen.getByText(/XXXX4567/)).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
    expect(estado.getsResumen).toBe(1);
  });

  it('registra el pedido, muestra el número y refresca el resumen exactamente una vez', async () => {
    const estado = servidorFalso();
    const usuario = userEvent.setup();
    montar();
    await ingresarYBuscar(usuario);
    await llenarLinea(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    expect(await screen.findByText(/Pedido C14-415 registrado/)).toBeInTheDocument();
    await waitFor(() => expect(estado.getsResumen).toBe(2));
    expect(estado.postsRecibidos).toBe(1);
  });

  it('el doble clic envía una sola solicitud', async () => {
    const estado = servidorFalso();
    const usuario = userEvent.setup();
    montar();
    await ingresarYBuscar(usuario);
    await llenarLinea(usuario);
    await usuario.dblClick(screen.getByRole('button', { name: 'Registrar pedido' }));
    await screen.findByText(/Pedido C14-415 registrado/);
    expect(estado.postsRecibidos).toBe(1);
  });

  it('valida en el cliente con errores asociados al campo', async () => {
    servidorFalso();
    const usuario = userEvent.setup();
    montar();
    await ingresarYBuscar(usuario);
    await llenarLinea(usuario, 'XX');
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    const campo = await screen.findByLabelText('Código de producto');
    await waitFor(() => expect(campo).toHaveAttribute('aria-invalid', 'true'));
    expect(campo).toHaveAccessibleDescription(/.+/);
  });

  it('un fallo de red deja el envío incierto, conserva el borrador y reintenta con la misma clave', async () => {
    const estado = servidorFalso();
    estado.perderRespuestas = 1;
    const claves: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST') {
        claves.push(request.headers.get('Idempotency-Key') ?? '');
      }
    });
    const usuario = userEvent.setup();
    montar();
    await ingresarYBuscar(usuario);
    await llenarLinea(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    expect(await screen.findByText(/No sabemos si el pedido se registró/)).toBeInTheDocument();
    expect(screen.getByLabelText('Código de producto')).toHaveValue('P-3301');

    await usuario.click(screen.getByRole('button', { name: 'Reintentar ahora' }));
    expect(await screen.findByText(/Pedido C14-415 registrado/)).toBeInTheDocument();
    expect(claves).toHaveLength(2);
    expect(claves[0]).toBe(claves[1]);
    expect(estado.pedidos).toBe(2); // un solo pedido nuevo: no se duplicó
    server.events.removeAllListeners();
  });

  it('un rechazo 422 muestra el mensaje y un nuevo intento usa clave nueva', async () => {
    const claves: string[] = [];
    server.use(
      http.get(`${BASE}/asesoras/A-10233/resumen`, () => HttpResponse.json(resumen(1))),
      http.post(`${BASE}/pedidos`, ({ request }) => {
        claves.push(request.headers.get('Idempotency-Key') ?? '');
        return HttpResponse.json(
          { codigo: 'PEDIDO_MINIMO_NO_ALCANZADO', mensaje: 'Mínimo no alcanzado', campos: [] },
          { status: 422 },
        );
      }),
    );
    const usuario = userEvent.setup();
    montar();
    await ingresarYBuscar(usuario);
    await llenarLinea(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    expect(await screen.findByText('No se registró el pedido')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await waitFor(() => expect(claves).toHaveLength(2));
    expect(claves[0]).not.toBe(claves[1]);
  });

  it('un 401 cierra la sesión y limpia el estado personalizado', async () => {
    server.use(
      http.get(`${BASE}/asesoras/A-10233/resumen`, () =>
        HttpResponse.json({ codigo: 'NO_AUTENTICADO', mensaje: 'x', campos: [] }, { status: 401 }),
      ),
    );
    const usuario = userEvent.setup();
    montar();
    await usuario.type(screen.getByLabelText(/token de prueba/i), TOKEN);
    await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    await usuario.type(screen.getByLabelText(/^Código de asesora/), 'A-10233');
    await usuario.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText(/La sesión expiró/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Código de asesora')).not.toBeInTheDocument();
  });

  it('cerrar sesión descarta token, caché, borrador y datos personales', async () => {
    servidorFalso();
    const usuario = userEvent.setup();
    const { queryClient } = montar();
    await ingresarYBuscar(usuario);
    await llenarLinea(usuario);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(1);

    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(screen.queryByText(/Asesora Prueba/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Código de producto')).not.toBeInTheDocument();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    // Al volver a entrar no reaparece el borrador
    await usuario.type(screen.getByLabelText(/token de prueba/i), TOKEN);
    await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(screen.queryByText(/Asesora Prueba/)).not.toBeInTheDocument();
  });

  it('cerrar sesión con una consulta en vuelo no restaura datos', async () => {
    let liberar: () => void = () => undefined;
    const espera = new Promise<void>((r) => (liberar = r));
    server.use(
      http.get(`${BASE}/asesoras/A-10233/resumen`, async () => {
        await espera;
        return HttpResponse.json(resumen(1));
      }),
    );
    const usuario = userEvent.setup();
    const { queryClient } = montar();
    await usuario.type(screen.getByLabelText(/token de prueba/i), TOKEN);
    await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    await usuario.type(screen.getByLabelText(/^Código de asesora/), 'A-10233');
    await usuario.click(screen.getByRole('button', { name: 'Buscar' }));
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await act(async () => {
      liberar();
      await Promise.resolve();
    });
    expect(screen.queryByText(/Asesora Prueba/)).not.toBeInTheDocument();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    within(document.body);
  });
});
