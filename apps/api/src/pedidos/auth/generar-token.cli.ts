import { loadEnv } from '../../config/load-env';
import { firmarJwt } from './jwt-hs256';

/**
 * Genera un token de PRUEBA firmado con JWT_SECRET (no hay API de autenticación en este corte).
 *   pnpm --silent token:lider --zona Z-112 [--sub lider-112] [--rol lider] [--minutos 60]
 */
function argumento(nombre: string, porDefecto: string): string {
  const indice = process.argv.indexOf(`--${nombre}`);
  const valor = indice >= 0 ? process.argv[indice + 1] : undefined;
  return valor ?? porDefecto;
}

const zona = argumento('zona', 'Z-112');
const minutos = Number(argumento('minutos', '60'));
if (!/^Z-\d{3}$/.test(zona) || !Number.isInteger(minutos) || minutos <= 0) {
  process.stderr.write(
    'Uso: pnpm --silent token:lider --zona Z-112 [--sub <usuario>] [--rol lider] [--minutos 60]\n',
  );
  process.exit(1);
}
const token = firmarJwt(
  {
    sub: argumento('sub', `lider-${zona.slice(2)}`),
    rol: argumento('rol', 'lider'),
    zona,
    exp: Math.floor(Date.now() / 1000) + minutos * 60,
  },
  loadEnv().JWT_SECRET,
);
process.stdout.write(`${token}\n`);
