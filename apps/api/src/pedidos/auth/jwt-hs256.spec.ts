import { firmarJwt, verificarJwt } from './jwt-hs256';

const SECRETO = 'secreto-de-prueba-con-al-menos-32-caracteres';
const AHORA = 1_800_000_000;
const claims = { sub: 'lider-112', rol: 'lider', zona: 'Z-112', exp: AHORA + 60 };

describe('verificarJwt', () => {
  it('acepta un token HS256 válido y vigente', () => {
    expect(verificarJwt(firmarJwt(claims, SECRETO), SECRETO, AHORA)).toEqual(claims);
  });

  it('rechaza otra llave, token alterado y token vencido (en el límite exacto)', () => {
    const token = firmarJwt(claims, SECRETO);
    expect(verificarJwt(token, 'otra-llave-con-al-menos-32-caracteres-xx', AHORA)).toBeNull();
    const [cabecera, , firma] = token.split('.') as [string, string, string];
    const otraCarga = Buffer.from(JSON.stringify({ ...claims, zona: 'Z-207' })).toString(
      'base64url',
    );
    expect(verificarJwt(`${cabecera}.${otraCarga}.${firma}`, SECRETO, AHORA)).toBeNull();
    expect(verificarJwt(token, SECRETO, claims.exp)).toBeNull();
    expect(verificarJwt(token, SECRETO, claims.exp - 1)).not.toBeNull();
  });

  it.each([
    ['sin zona', { ...claims, zona: undefined }],
    ['zona inválida', { ...claims, zona: 'Zona 1' }],
    ['sin sub', { ...claims, sub: '' }],
    ['exp como texto', { ...claims, exp: String(AHORA + 60) }],
    ['aún no válido (nbf)', { ...claims, nbf: AHORA + 10 }],
  ])('rechaza claims inválidos: %s', (_nombre, cambios) => {
    expect(verificarJwt(firmarJwt(cambios, SECRETO), SECRETO, AHORA)).toBeNull();
  });

  it('rechaza algoritmos distintos de HS256 y basura', () => {
    const b64 = (valor: object) => Buffer.from(JSON.stringify(valor)).toString('base64url');
    expect(verificarJwt(`${b64({ alg: 'none' })}.${b64(claims)}.`, SECRETO, AHORA)).toBeNull();
    expect(verificarJwt(`${b64({ alg: 'HS512' })}.${b64(claims)}.x`, SECRETO, AHORA)).toBeNull();
    expect(verificarJwt('no-es-un-token', SECRETO, AHORA)).toBeNull();
    expect(verificarJwt('a.b.c', SECRETO, AHORA)).toBeNull();
  });
});
