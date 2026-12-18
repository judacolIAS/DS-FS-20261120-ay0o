import { expect, type Page } from '@playwright/test';
import { firmarJwt } from '../../../apps/api/src/pedidos/auth/jwt-hs256';

// Contra la API real y la base `*_e2e_test` sembrada. Cada proyecto de navegador registra pedidos
// con su propia asesora para que las ejecuciones en paralelo no se interfieran.
export const ASESORA_POR_PROYECTO: Record<string, { codigo: string; zona: string }> = {
  chromium: { codigo: 'A-20941', zona: 'Z-207' },
  chrome: { codigo: 'A-20977', zona: 'Z-207' },
  msedge: { codigo: 'A-10587', zona: 'Z-112' },
  firefox: { codigo: 'A-11002', zona: 'Z-112' },
  mobile: { codigo: 'A-10233', zona: 'Z-112' },
};

export function tokenDeLider(zona: string): string {
  const secreto = process.env.JWT_SECRET;
  if (secreto === undefined) {
    throw new Error('JWT_SECRET es necesario (.env o entorno) para firmar el token de prueba');
  }
  return firmarJwt(
    { sub: `e2e-${zona}`, rol: 'lider', zona, exp: Math.floor(Date.now() / 1000) + 3600 },
    secreto,
  );
}

export async function iniciarYBuscar(page: Page, zona: string, codigo: string) {
  await page.goto('/pedido-campana');
  await page.getByLabel(/Token de prueba/).fill(tokenDeLider(zona));
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByLabel(/^Código de asesora/).fill(codigo);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('heading', { name: /^Resumen de / })).toBeVisible();
}

export async function pedidosRegistrados(page: Page): Promise<number> {
  const texto = await page
    .getByText('Pedidos registrados')
    .locator('xpath=following-sibling::dd')
    .innerText();
  return Number(texto);
}

export async function llenarPedido(page: Page) {
  const lineas = [
    ['P-3315', '1'],
    ['P-3420', '1'],
    ['P-3502', '1'],
  ] as const;
  for (const [indice, [codigo, cantidad]] of lineas.entries()) {
    if (indice > 0) {
      await page.getByRole('button', { name: 'Agregar línea' }).click();
    }
    await page.getByLabel('Código de producto').nth(indice).fill(codigo);
    await page.getByLabel('Cantidad').nth(indice).fill(cantidad);
  }
}

/** Asesoras creadas solo en la base E2E (prepare-e2e-database.ts) para la prueba de accesibilidad de registro. */
export const ASESORA_ACCESIBILIDAD: Record<string, string> = {
  chromium: 'A-80001',
  chrome: 'A-80002',
  msedge: 'A-80003',
  firefox: 'A-80004',
  mobile: 'A-80005',
};
