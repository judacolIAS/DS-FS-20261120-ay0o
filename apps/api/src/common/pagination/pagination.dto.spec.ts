import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MAX_PAGE_SIZE, PaginationQueryDto, toPaginated } from './pagination.dto';

const parse = (query: { page?: string; limit?: string }) =>
  plainToInstance(PaginationQueryDto, query);

describe('PaginationQueryDto', () => {
  it('defaults to page 1, limit 20', async () => {
    const dto = parse({});
    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({ page: 1, limit: 20, offset: 0 });
  });

  it('converts query strings and computes the offset', async () => {
    const dto = parse({ page: '3', limit: '25' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.offset).toBe(50);
  });

  it('accepts the maximum limit', async () => {
    expect(await validate(parse({ limit: String(MAX_PAGE_SIZE) }))).toHaveLength(0);
  });

  it.each([
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { page: 'abc' },
    { page: '' },
    { page: '10001' },
    { limit: '0' },
    { limit: String(MAX_PAGE_SIZE + 1) },
  ])('rejects %j', async (query) => {
    expect((await validate(parse(query))).length).toBeGreaterThan(0);
  });
});

describe('toPaginated', () => {
  it('builds meta with the rounded-up page count', () => {
    expect(toPaginated(['a'], 41, { page: 2, limit: 20 }).meta).toEqual({
      page: 2,
      limit: 20,
      total: 41,
      totalPages: 3,
    });
  });

  it('reports zero pages for an empty result', () => {
    expect(toPaginated([], 0, { page: 1, limit: 20 }).meta.totalPages).toBe(0);
  });
});
