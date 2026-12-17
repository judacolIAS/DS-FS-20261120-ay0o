import { JsonLogger } from './json-logger';

function capture() {
  const out = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
  const err = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  const lines = (spy: jest.SpyInstance) =>
    spy.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>);
  return { out: () => lines(out), err: () => lines(err) };
}

afterEach(() => jest.restoreAllMocks());

describe('JsonLogger', () => {
  it('writes one JSON object per line with level, context and fields', () => {
    const logs = capture();
    new JsonLogger('debug').log({ msg: 'hello', requestId: 'r1' }, 'Ctx');
    expect(logs.out()).toEqual([
      expect.objectContaining({ level: 'info', context: 'Ctx', msg: 'hello', requestId: 'r1' }),
    ]);
  });

  it('wraps plain string messages', () => {
    const logs = capture();
    new JsonLogger('debug').warn('careful', 'Ctx');
    expect(logs.out()[0]).toMatchObject({ level: 'warn', msg: 'careful' });
  });

  it('sends errors to stderr with stack and context', () => {
    const logs = capture();
    new JsonLogger('debug').error({ msg: 'boom' }, 'the-stack', 'Ctx');
    expect(logs.err()[0]).toMatchObject({ level: 'error', stack: 'the-stack', context: 'Ctx' });
    expect(logs.out()).toHaveLength(0);
  });

  it('filters below the threshold and supports silent', () => {
    const logs = capture();
    const warnOnly = new JsonLogger('warn');
    warnOnly.debug('d');
    warnOnly.log('i');
    warnOnly.warn('w');
    new JsonLogger('silent').error('e');
    expect(logs.out()).toHaveLength(1);
    expect(logs.err()).toHaveLength(0);
  });
});
