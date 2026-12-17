import { toSafeErrorFields } from './safe-error';

describe('toSafeErrorFields', () => {
  it('keeps name, code and message of an ordinary error', () => {
    const error = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5433'), {
      code: 'ECONNREFUSED',
    });
    expect(toSafeErrorFields(error)).toEqual({
      errorName: 'Error',
      errorCode: 'ECONNREFUSED',
      errorMessage: 'connect ECONNREFUSED 127.0.0.1:5433',
    });
  });

  it('redacts connection strings and bounds the message length', () => {
    const error = new Error(
      `bad url postgresql://user:s3cret@db.internal:5432/app and ${'x'.repeat(500)}`,
    );
    const { errorMessage } = toSafeErrorFields(error);
    expect(errorMessage).not.toMatch(/s3cret|postgresql:\/\//);
    expect(errorMessage).toContain('[redacted-url]');
    expect(errorMessage?.length).toBeLessThanOrEqual(200);
  });

  it('does not expose the value of non-Error throwables', () => {
    expect(toSafeErrorFields('password=hunter2')).toEqual({ errorName: 'string' });
  });
});
