import { expect, test, type Page } from '@playwright/test';
import { axeViolations } from './support/axe';
import {
  ASESORA_ACCESIBILIDAD,
  ASESORA_POR_PROYECTO,
  iniciarYBuscar,
  llenarPedido,
  tokenDeLider,
} from './support/pedido-campana';

// Datos personales de A-10233 en la semilla (apps/api/src/database/seed/datos-c14.ts).
const SENSIBLES_A10233 = ['43871245', '3104528871', '61200457710', 'Bancolombia ahorros'];

const asesoraDe = (proyecto: string) =>
  ASESORA_POR_PROYECTO[proyecto] ?? ASESORA_POR_PROYECTO.chromium!;

async function enfocado(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement;
    return `${el?.tagName ?? ''}|${el?.getAttribute('aria-label') ?? el?.id ?? ''}|${(el as HTMLInputElement | null)?.labels?.[0]?.textContent ?? ''}`;
  });
}

test.describe('Privacidad en el navegador @smoke', () => {
  test('las respuestas de la red, el DOM y el almacenamiento nunca contienen cédula, celular ni cuenta completos', async ({
    page,
  }) => {
    const cuerpos: string[] = [];
    page.on('response', async (res) => {
      if (res.url().includes('/api/v1/')) {
        cuerpos.push(await res.text());
      }
    });
    await iniciarYBuscar(page, 'Z-112', 'A-10233');
    expect(cuerpos.length).toBeGreaterThan(0);
    for (const texto of [...cuerpos, await page.content()]) {
      for (const valor of SENSIBLES_A10233) {
        expect(texto).not.toContain(valor);
      }
    }
    await expect(page.getByText(/XXXX1245/)).toBeVisible();
    // El token tampoco queda en almacenamiento ni cookies.
    const token = tokenDeLider('Z-112').split('.')[1] ?? '';
    const persistido = await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage, cookie: document.cookie }),
    );
    expect(persistido).not.toContain(token);
    expect(persistido).toBe('{"cookie":""}');
  });

  test('tras cerrar sesión no queda nada personalizado ni peticiones en curso, y otra líder empieza limpia', async ({
    page,
  }) => {
    await iniciarYBuscar(page, 'Z-112', 'A-10233');
    await page.getByLabel('Código de producto').first().fill('P-3315');
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    const html = await page.content();
    for (const valor of [...SENSIBLES_A10233, 'XXXX1245', 'Luz Marina', 'P-3315']) {
      expect(html).not.toContain(valor);
    }
    // Otra líder (Z-207) inicia sesión: no aparece nada de la anterior.
    await page.getByLabel(/Token de prueba/).fill(tokenDeLider('Z-207'));
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page.getByLabel(/^Código de asesora/)).toHaveValue('');
    const html2 = await page.content();
    for (const valor of ['XXXX1245', 'Luz Marina', 'P-3315', 'Pedidos registrados']) {
      expect(html2).not.toContain(valor);
    }
  });

  test('la consola del navegador no recibe datos personales ni el token', async ({ page }) => {
    const consola: string[] = [];
    page.on('console', (m) => consola.push(m.text()));
    page.on('pageerror', (e) => consola.push(e.message));
    await iniciarYBuscar(page, 'Z-112', 'A-10233');
    const token = tokenDeLider('Z-112');
    for (const linea of consola) {
      for (const valor of [...SENSIBLES_A10233, 'Luz Marina', token]) {
        expect(linea).not.toContain(valor);
      }
    }
  });
});

test.describe('Accesibilidad de la pantalla de registro (axe + teclado) @a11y', () => {
  test.describe.configure({ mode: 'serial' });

  test('estados con datos, con error de validación y con registro exitoso pasan axe; errores asociados y foco lógico', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'mobile', 'El registro se ejercita en escritorio');
    test.setTimeout(90_000); // cuatro análisis axe y tres envíos; Firefox bajo carga paralela excedía 30 s
    await iniciarYBuscar(page, 'Z-112', ASESORA_ACCESIBILIDAD[info.project.name] ?? 'A-80001');

    // 1) Con datos
    await llenarPedido(page);
    expect(await axeViolations(page)).toEqual([]);

    // 2) Error de validación local: foco en el primer campo inválido, error asociado.
    await page.getByLabel('Código de producto').nth(1).fill('XX');
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    const invalido = page.getByLabel('Código de producto').nth(1);
    await expect(invalido).toBeFocused();
    await expect(invalido).toHaveAttribute('aria-invalid', 'true');
    const idError = await invalido.getAttribute('aria-describedby');
    expect(idError).toBeTruthy();
    await expect(page.locator(`[id="${idError ?? ''}"]`)).toContainText(/c[oó]digo|formato/i);
    expect(await axeViolations(page)).toEqual([]);

    // 3) Error devuelto por el servidor (producto inexistente): asociado al campo y con foco.
    await invalido.fill('P-9999');
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    await expect(invalido).toHaveAttribute('aria-invalid', 'true');
    await expect(invalido).toBeFocused();
    const idServidor = await invalido.getAttribute('aria-describedby');
    await expect(page.locator(`[id="${idServidor ?? ''}"]`)).not.toBeEmpty();
    expect(await axeViolations(page)).toEqual([]);

    // 4) Registro exitoso: aviso role=status con el foco, accesible.
    await invalido.fill('P-3420');
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    const exito = page.getByRole('status').filter({ hasText: /registrado/ });
    await expect(exito).toBeVisible();
    await expect(exito).toBeFocused();
    expect(await axeViolations(page)).toEqual([]);
  });

  test('todo el flujo se opera solo con teclado y el foco es visible', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'El teclado se verifica en escritorio');
    await page.goto('/pedido-campana');
    await page.getByLabel(/Token de prueba/).focus();
    await page.keyboard.type(tokenDeLider(asesoraDe(info.project.name).zona));
    await page.keyboard.press('Enter'); // envía el formulario de sesión
    await expect(page.getByLabel(/^Código de asesora/)).toBeVisible();
    await page.getByLabel(/^Código de asesora/).focus();
    await page.keyboard.type(asesoraDe(info.project.name).codigo);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: /^Resumen de / })).toBeVisible();

    // Tab desde el buscador: Buscar -> código de producto -> cantidad -> Quitar/Agregar -> Registrar
    await page.getByRole('button', { name: 'Buscar' }).focus();
    await page.keyboard.press('Tab');
    expect(await enfocado(page)).toContain('Código de producto');
    await page.keyboard.type('P-3315');
    await page.keyboard.press('Tab');
    expect(await enfocado(page)).toContain('Cantidad');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Agregar línea' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Código de producto')).toHaveCount(2);
    await page.getByRole('button', { name: 'Agregar línea' }).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab'); // foco por teclado => :focus-visible
    await expect(page.getByRole('button', { name: 'Agregar línea' })).toBeFocused();
    const contorno = await page.getByRole('button', { name: 'Agregar línea' }).evaluate((el) => {
      const e = getComputedStyle(el);
      return `${e.outlineStyle}|${e.boxShadow}`;
    });
    expect(contorno, 'el foco por teclado debe verse (anillo o contorno)').not.toMatch(
      /^none\|none$/,
    );
    // Quitar la línea 2 con el teclado
    await page
      .getByRole('button', { name: /Quitar/ })
      .last()
      .focus();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Código de producto')).toHaveCount(1);
  });
});

test.describe('Pérdida de conectividad de 2 minutos (tiempo real, solo chromium)', () => {
  test('el borrador sobrevive 2 minutos sin conexión, sin sondeo del resumen ni ráfagas de reintentos', async ({
    page,
    context,
  }, info) => {
    test.skip(info.project.name !== 'chromium', 'Prueba de 2 minutos reales: solo en chromium');
    test.setTimeout(240_000);
    const { codigo, zona } = asesoraDe(info.project.name);
    await iniciarYBuscar(page, zona, codigo);
    await llenarPedido(page);
    const peticiones: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/api/v1/')) peticiones.push(`${r.method()} ${r.url()}`);
    });
    await context.setOffline(true);
    await page.waitForTimeout(125_000);
    expect(peticiones.filter((p) => p.includes('/resumen'))).toEqual([]);
    await expect(page.getByText(/Sin conexión/).first()).toBeVisible();
    await expect(page.getByLabel('Código de producto').first()).toHaveValue('P-3315');
    await expect(page.getByLabel('Código de producto').nth(2)).toHaveValue('P-3502');
    await context.setOffline(false);
    await expect(page.getByLabel('Código de producto').first()).toHaveValue('P-3315');
    expect(peticiones.filter((p) => p.startsWith('POST'))).toEqual([]);
  });
});
