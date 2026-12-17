import { z } from 'zod';

/**
 * Zod 4 probes `new Function('')` to enable its JIT parser. Under a CSP without
 * `'unsafe-eval'` that probe is blocked and reported as a violation (parsing
 * still works via the fallback). Disabling the JIT avoids the probe, so the
 * production CSP can stay strict. Must be imported before any schema module.
 */
z.config({ jitless: true });
