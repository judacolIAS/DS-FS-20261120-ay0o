import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/api-error';
import { createTestQueryClient } from '@/test/render';
import type { IntencionEnvio } from './api';
import { PedidoCampanaPage } from './pedido-campana-page';
import { RETRASOS_REINTENTO_MS } from './use-envio-pedido';

const api = vi.hoisted(() => ({ consultarResumen: vi.fn(), registrarPedido: vi.fn() }));
vi.mock('./api', async (original) => ({
  ...(await original<typeof import('./api')>()),
  consultarResumen: api.consultarResumen,
  registrarPedido: api.registrarPedido,
}));

const resumen = {
  codigo: 'A-10233',
  nombre: 'Asesora Prueba',
  zona: 'Z-112',
  cedula: 'XXXX1245',
  cuentaPago: 'XXXX7710',
  pedidos: 1,
  valorEscala: 270000,
  porcentajeGanancia: 20,
  gananciaEstimada: 54000,
  cupoDisponible: 630000,
};
const caidaDeRed = () => new ApiError({ kind: 'network', title: 'red', detail: 'sin red' });
const pedidoOk = (n: number) => ({
  numeroPedido: `C14-00${String(414 + n)}`,
  valorCatalogo: 89900,
  valorAyudasVenta: 0,
  estado: 'REGISTRADO',
});

function ponerEnLinea(valor: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: valor, configurable: true });
}

async function iniciar(usuario: ReturnType<typeof userEvent.setup>) {
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <PedidoCampanaPage />
    </QueryClientProvider>,
  );
  await usuario.type(screen.getByLabelText(/token de prueba/i), 'aaa.bbb.ccc');
  await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
  await usuario.type(screen.getByLabelText(/^Código de asesora/), 'A-10233');
  await usuario.click(screen.getByRole('button', { name: 'Buscar' }));
  await screen.findByRole('heading', { name: /Resumen de Asesora Prueba/ });
  await usuario.type(screen.getByLabelText('Código de producto'), 'P-3301');
}

describe('Resiliencia del pedido (temporizadores simulados)', () => {
  let usuario: ReturnType<typeof userEvent.setup>;
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    api.consultarResumen.mockReset().mockResolvedValue(resumen);
    api.registrarPedido.mockReset();
    ponerEnLinea(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    ponerEnLinea(true);
    window.dispatchEvent(new Event('online')); // TanStack Query escucha estos eventos globalmente
  });

  it('una caída de 2 minutos conserva el borrador, sin sondeo y con reintentos acotados y espaciados', async () => {
    api.registrarPedido.mockRejectedValue(caidaDeRed());
    await iniciar(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await screen.findByText(/No sabemos si el pedido se registró/);

    ponerEnLinea(false);
    window.dispatchEvent(new Event('offline'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });

    expect(screen.getByLabelText('Código de producto')).toHaveValue('P-3301');
    // 1 intento inicial + a lo sumo los reintentos automáticos acotados (ninguno sin conexión).
    expect(api.registrarPedido.mock.calls.length).toBeLessThanOrEqual(
      1 + RETRASOS_REINTENTO_MS.length,
    );
    expect(api.consultarResumen).toHaveBeenCalledTimes(1); // sin sondeo del resumen
    const claves = api.registrarPedido.mock.calls.map((c) => (c[1] as IntencionEnvio).clave);
    expect(new Set(claves).size).toBe(1);
  });

  it('con conexión, los reintentos automáticos siguen la espera creciente y se detienen al agotarse', async () => {
    api.registrarPedido.mockRejectedValue(caidaDeRed());
    await iniciar(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await screen.findByText(/No sabemos si el pedido se registró/);
    expect(api.registrarPedido).toHaveBeenCalledTimes(1);

    // Antes de cumplir la primera espera no hay otro intento: no hay reintentos inmediatos.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RETRASOS_REINTENTO_MS[0] - 100);
    });
    expect(api.registrarPedido).toHaveBeenCalledTimes(1);

    // Cada paso en su propio act: React debe confirmar el estado antes de programar la siguiente espera.
    for (let segundo = 0; segundo < 600; segundo++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_000);
      });
    }
    expect(api.registrarPedido).toHaveBeenCalledTimes(1 + RETRASOS_REINTENTO_MS.length);
    const claves = api.registrarPedido.mock.calls.map((c) => (c[1] as IntencionEnvio).clave);
    expect(new Set(claves).size).toBe(1);
  });

  it('al volver la conexión se reintenta con la misma clave y se registra una sola vez', async () => {
    api.registrarPedido.mockRejectedValueOnce(caidaDeRed()).mockResolvedValue(pedidoOk(1));
    await iniciar(usuario);
    ponerEnLinea(false);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await screen.findByText(/No sabemos si el pedido se registró/);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(api.registrarPedido).toHaveBeenCalledTimes(1); // sin conexión no hay reintentos

    ponerEnLinea(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(await screen.findByText(/Pedido C14-00415 registrado/)).toBeInTheDocument();
    const [primera, segunda] = api.registrarPedido.mock.calls.map((c) => c[1] as IntencionEnvio);
    expect(segunda?.clave).toBe(primera?.clave);
    expect(segunda?.solicitud).toEqual(primera?.solicitud);
  });

  it('mientras el envío está pendiente no se puede editar el borrador, buscar ni reenviar', async () => {
    api.registrarPedido.mockRejectedValue(caidaDeRed());
    await iniciar(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await screen.findByText(/No sabemos si el pedido se registró/);

    expect(screen.getByLabelText('Código de producto')).toBeDisabled();
    expect(screen.getByLabelText('Cantidad')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Agregar línea' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Registrar pedido' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeDisabled();
  });

  it('dos pedidos intencionales idénticos usan claves distintas', async () => {
    api.registrarPedido.mockResolvedValueOnce(pedidoOk(1)).mockResolvedValueOnce(pedidoOk(2));
    await iniciar(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await screen.findByText(/Pedido C14-00415 registrado/);
    await usuario.type(screen.getByLabelText('Código de producto'), 'P-3301');
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await screen.findByText(/Pedido C14-00416 registrado/);
    const [a, b] = api.registrarPedido.mock.calls.map((c) => c[1] as IntencionEnvio);
    expect(a?.clave).not.toBe(b?.clave);
    expect(a?.solicitud).toEqual(b?.solicitud);
  });

  it('cerrar sesión con un registro en vuelo aborta la señal y no restaura el aviso', async () => {
    let senalRecibida: AbortSignal | undefined;
    let resolver: (v: unknown) => void = () => undefined;
    api.registrarPedido.mockImplementation((_t: string, _i: IntencionEnvio, senal: AbortSignal) => {
      senalRecibida = senal;
      return new Promise((r) => (resolver = r));
    });
    await iniciar(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(senalRecibida?.aborted).toBe(true);
    await act(async () => {
      resolver(pedidoOk(1));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.queryByText(/registrado/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Asesora Prueba/)).not.toBeInTheDocument();
  });

  it('otra líder que inicia sesión después no ve datos, borrador ni avisos de la anterior', async () => {
    api.registrarPedido.mockResolvedValue(pedidoOk(1));
    await iniciar(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await screen.findByText(/Pedido C14-00415 registrado/);
    await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    await usuario.type(screen.getByLabelText(/token de prueba/i), 'ddd.eee.fff');
    await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(screen.queryByText(/Asesora Prueba/)).not.toBeInTheDocument();
    expect(screen.queryByText(/registrado/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Código de asesora/)).toHaveValue('');
    expect(screen.queryByLabelText('Código de producto')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/XXXX1245|Asesora Prueba|630\.000/);
  });
});
