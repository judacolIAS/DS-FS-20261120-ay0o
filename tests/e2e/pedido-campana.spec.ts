import { expect, test } from '@playwright/test';
import { axeViolations } from './support/axe';
import {
  ASESORA_POR_PROYECTO,
  iniciarYBuscar,
  llenarPedido,
  pedidosRegistrados,
} from './support/pedido-campana';

test.describe('Pedido de campaña (API real) @smoke', () => {
  test.describe.configure({ mode: 'serial' });

  test('consulta el resumen enmascarado de A-10233 y pasa axe', async ({ page }) => {
    await iniciarYBuscar(page, 'Z-112', 'A-10233');
    await expect(
      page.getByText('Pedidos registrados').locator('xpath=following-sibling::dd'),
    ).toHaveText('1');
    await expect(page.getByText(/\$\s?270\.000/)).toBeVisible();
    await expect(page.getByText(/X{4}\d{4}/).first()).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test('una asesora de otra zona se rechaza con un mensaje, sin datos', async ({ page }) => {
    await iniciarYBuscar(page, 'Z-112', 'A-10233').catch(() => undefined);
    await page.getByLabel(/^Código de asesora/).fill('A-20941');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page.getByText('No se pudo cargar el resumen')).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test('la validación local asocia el error al campo y pasa axe', async ({ page }, info) => {
    const { codigo, zona } =
      ASESORA_POR_PROYECTO[info.project.name] ?? ASESORA_POR_PROYECTO.chromium!;
    await iniciarYBuscar(page, zona, codigo);
    await page.getByLabel('Código de producto').fill('XX');
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    await expect(page.getByLabel('Código de producto')).toHaveAttribute('aria-invalid', 'true');
    expect(await axeViolations(page)).toEqual([]);
  });

  test('registra un pedido y refresca el resumen', async ({ page }, info) => {
    test.skip(
      info.project.name === 'mobile',
      'El registro se ejercita en los navegadores de escritorio',
    );
    const { codigo, zona } =
      ASESORA_POR_PROYECTO[info.project.name] ?? ASESORA_POR_PROYECTO.chromium!;
    await iniciarYBuscar(page, zona, codigo);
    const antes = await pedidosRegistrados(page);
    let resumenes = 0;
    page.on('request', (r) => {
      if (r.method() === 'GET' && r.url().includes('/resumen')) resumenes += 1;
    });
    await llenarPedido(page);
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    await expect(page.getByText(/Pedido C14-\d+ registrado/)).toBeVisible();
    await expect.poll(() => pedidosRegistrados(page)).toBe(antes + 1);
    expect(resumenes).toBe(1);
  });

  test('sin conexión: borrador conservado; respuesta perdida; reintento con la misma clave no duplica', async ({
    page,
  }, info) => {
    test.skip(
      info.project.name === 'mobile',
      'El registro se ejercita en los navegadores de escritorio',
    );
    const { codigo, zona } =
      ASESORA_POR_PROYECTO[info.project.name] ?? ASESORA_POR_PROYECTO.chromium!;
    await iniciarYBuscar(page, zona, codigo);
    const antes = await pedidosRegistrados(page);
    await llenarPedido(page);

    // El servidor confirma el pedido, pero el cliente nunca recibe la respuesta.
    const claves: string[] = [];
    await page.route('**/pedidos', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      claves.push(route.request().headers()['idempotency-key'] ?? '');
      await route.fetch();
      await route.abort('connectionreset').catch(() => undefined); // si el navegador ya lo cerró, no es un fallo de la prueba
    });
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    await expect(page.getByText('No sabemos si el pedido se registró')).toBeVisible();
    await expect(page.getByLabel('Código de producto').first()).toHaveValue('P-3315');
    expect(await axeViolations(page)).toEqual([]);

    await page.unroute('**/pedidos');
    page.on('request', (r) => {
      if (r.method() === 'POST') claves.push(r.headers()['idempotency-key'] ?? '');
    });
    // El reintento manual compite con el automático (2 s): si este ya ocurrió, el botón ya no está.
    await page
      .getByRole('button', { name: 'Reintentar ahora' })
      .click({ timeout: 1_500 })
      .catch(() => undefined);
    await expect(page.getByText(/Pedido C14-\d+ registrado/)).toBeVisible();
    // Puede haber reintentos automáticos acotados además del manual: todos deben usar la misma clave.
    expect(claves.length).toBeGreaterThanOrEqual(2);
    expect(claves[0]).toBeTruthy();
    expect(new Set(claves).size).toBe(1);
    await expect.poll(() => pedidosRegistrados(page)).toBe(antes + 1);
  });

  test('el aviso sin conexión es visible y el borrador sobrevive', async ({
    page,
    context,
  }, info) => {
    const { codigo, zona } =
      ASESORA_POR_PROYECTO[info.project.name] ?? ASESORA_POR_PROYECTO.chromium!;
    await iniciarYBuscar(page, zona, codigo);
    await page.getByLabel('Código de producto').first().fill('P-3315');
    await context.setOffline(true);
    await expect(page.getByText(/Sin conexión/).first()).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
    await context.setOffline(false);
    await expect(page.getByLabel('Código de producto').first()).toHaveValue('P-3315');
  });

  test('cerrar sesión borra el contenido personalizado', async ({ page }) => {
    await iniciarYBuscar(page, 'Z-112', 'A-10233');
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page.getByText(/Resumen de /)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Iniciar sesión de prueba' })).toBeVisible();
    const almacenamiento = await page.evaluate(() => localStorage.length + sessionStorage.length);
    expect(almacenamiento).toBe(0);
  });

  test('es utilizable en viewport de tablet', async ({ page }) => {
    await page.setViewportSize({ width: 834, height: 1112 });
    await iniciarYBuscar(page, 'Z-112', 'A-10233');
    const desborda = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(desborda).toBe(false);
    expect(await axeViolations(page)).toEqual([]);
  });
});
