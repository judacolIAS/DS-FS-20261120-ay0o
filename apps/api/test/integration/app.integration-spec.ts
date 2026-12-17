import { Body, Controller, Get, Logger, Post, Query } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { IsInt, IsString, Length } from 'class-validator';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { PaginationQueryDto, toPaginated } from '../../src/common/pagination/pagination.dto';

interface ResponseBody {
  status: number;
  errors: unknown[];
  requestId: string;
  meta: unknown;
}
const bodyOf = (res: request.Response): ResponseBody => res.body as ResponseBody;

class ProbeDto {
  @IsString()
  @Length(2, 10)
  name!: string;

  @IsInt()
  age!: number;
}

/** Test-only controller: exercises global pipes/filters without any business endpoint. */
@Controller('probe')
class ProbeController {
  @Post('validate')
  validate(@Body() dto: ProbeDto): ProbeDto {
    return dto;
  }

  @Get('page')
  page(@Query() query: PaginationQueryDto) {
    return toPaginated([], 0, query);
  }

  @Get('boom')
  boom(): never {
    throw new Error('password=hunter2 relation "secret_table" does not exist');
  }
}

async function createApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ProbeController],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('API infrastructure (real test database)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  describe('health', () => {
    it('GET /api/health/live returns 200', async () => {
      await http().get('/api/health/live').expect(200, { status: 'ok' });
    });

    it('GET /api/health/ready returns 200 and checks the database', async () => {
      const res = await http().get('/api/health/ready').expect(200);
      expect(res.body).toMatchObject({ status: 'ok', info: { database: { status: 'up' } } });
    });

    it('runs against the isolated test database', async () => {
      const [row] = await app
        .get(DataSource)
        .query<{ name: string }[]>('SELECT current_database() AS name');
      expect(row?.name).toMatch(/_test$/);
    });

    it('readiness returns 503 problem details without leaking internals when the DB is down', async () => {
      const broken = await createApp();
      try {
        await broken.get(DataSource).destroy();
        const res = await request(broken.getHttpServer()).get('/api/health/ready').expect(503);
        expect(res.headers['content-type']).toContain('application/problem+json');
        expect(res.body).toMatchObject({ status: 503, title: 'Service Unavailable' });
        expect(JSON.stringify(res.body)).not.toMatch(/database|postgres|ECONN|localhost/i);
      } finally {
        await broken.close();
      }
    });
    it('logs the underlying reason of a readiness failure with the request id, without secrets', async () => {
      const broken = await createApp();
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      try {
        await broken.get(DataSource).destroy();
        const res = await request(broken.getHttpServer())
          .get('/api/health/ready')
          .set('x-request-id', 'readiness-diagnostics-1')
          .expect(503);
        expect(res.headers['x-request-id']).toBe('readiness-diagnostics-1');

        const entries = warn.mock.calls
          .map(([entry]) => entry as Record<string, unknown>)
          .filter((entry) => entry.msg === 'readiness check failed');
        expect(entries).toHaveLength(1);
        expect(entries[0]).toMatchObject({
          check: 'database',
          requestId: 'readiness-diagnostics-1',
          errorName: expect.any(String) as string,
        });

        const logged = JSON.stringify(entries);
        const password = new URL(process.env.TEST_DATABASE_URL ?? 'postgresql://x:y@h/db_test')
          .password;
        expect(logged).not.toMatch(/postgres(ql)?:\/\//);
        if (password !== '') {
          expect(logged).not.toContain(password);
        }
      } finally {
        warn.mockRestore();
        await broken.close();
      }
    });
  });

  describe('error responses', () => {
    it('returns 404 problem details with the correlation id', async () => {
      const res = await http()
        .get('/api/nope?token=secret')
        .set('X-Request-Id', 'req-42')
        .expect(404);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.headers['x-request-id']).toBe('req-42');
      expect(res.body).toEqual({
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        detail: expect.stringContaining('/api/nope') as unknown,
        instance: '/api/nope',
        requestId: 'req-42',
      });
    });

    it('is not served outside the /api prefix', async () => {
      await http().get('/health/live').expect(404);
    });

    it('returns structured validation errors and rejects unknown properties', async () => {
      const res = await http()
        .post('/api/probe/validate')
        .send({ name: 'x', age: 'old', admin: true })
        .expect(400);
      expect(bodyOf(res).status).toBe(400);
      expect(bodyOf(res).errors).toEqual(
        expect.arrayContaining([
          { field: 'name', messages: [expect.stringContaining('longer than or equal to 2')] },
          { field: 'age', messages: [expect.stringContaining('integer')] },
          { field: 'admin', messages: ['property admin should not exist'] },
        ]),
      );
    });

    it('accepts a valid payload', async () => {
      await http()
        .post('/api/probe/validate')
        .send({ name: 'Ada', age: 36 })
        .expect(201, { name: 'Ada', age: 36 });
    });

    it('returns 400 for malformed JSON without echoing the body', async () => {
      const res = await http()
        .post('/api/probe/validate')
        .set('Content-Type', 'application/json')
        .send('{"name": "secret-value"')
        .expect(400);
      expect(res.body).toMatchObject({ status: 400, detail: 'Malformed request body.' });
      expect(JSON.stringify(res.body)).not.toContain('secret-value');
    });

    it('returns 413 for oversized bodies', async () => {
      const res = await http()
        .post('/api/probe/validate')
        .send({ name: 'x'.repeat(200_000), age: 1 })
        .expect(413);
      expect(bodyOf(res).status).toBe(413);
    });

    it('returns 413 for oversized urlencoded bodies', async () => {
      const res = await http()
        .post('/api/probe/validate')
        .type('form')
        .send(`a=${'x'.repeat(200_000)}`)
        .expect(413);
      expect(bodyOf(res).status).toBe(413);
    });

    it('hides internal error details on unhandled exceptions', async () => {
      const res = await http().get('/api/probe/boom').expect(500);
      expect(res.body).toMatchObject({
        title: 'Internal Server Error',
        status: 500,
        detail: 'The server could not complete the request.',
      });
      expect(JSON.stringify(res.body)).not.toMatch(/hunter2|secret_table|Error:|at /);
      expect(bodyOf(res).requestId).toBe(res.headers['x-request-id']);
    });
  });

  describe('shutdown', () => {
    it('closing the app releases the database connection', async () => {
      const closing = await createApp();
      const dataSource = closing.get(DataSource);
      expect(dataSource.isInitialized).toBe(true);
      await closing.close();
      expect(dataSource.isInitialized).toBe(false);
    });
  });

  describe('request correlation', () => {
    it('generates an id when none is supplied and replaces unsafe ones', async () => {
      const generated = await http().get('/api/health/live');
      expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);

      const replaced = await http().get('/api/health/live').set('X-Request-Id', 'bad id!');
      expect(replaced.headers['x-request-id']).not.toBe('bad id!');
    });
  });

  describe('pagination DTO through the global pipe', () => {
    it('applies defaults', async () => {
      const res = await http().get('/api/probe/page').expect(200);
      expect(bodyOf(res).meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
    });

    it.each(['page=0', 'limit=101', 'limit=abc', 'page=1&sort=name'])(
      'rejects ?%s',
      async (query) => {
        const res = await http().get(`/api/probe/page?${query}`).expect(400);
        expect(bodyOf(res).errors.length).toBeGreaterThan(0);
      },
    );
  });

  describe('security', () => {
    it('sets helmet headers and hides x-powered-by', async () => {
      const res = await http().get('/api/health/live');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-security-policy']).toBeDefined();
      expect(res.headers['strict-transport-security']).toBeDefined();
    });

    it('allows only configured CORS origins', async () => {
      const allowed = await http().get('/api/health/live').set('Origin', 'http://allowed.test');
      expect(allowed.headers['access-control-allow-origin']).toBe('http://allowed.test');

      const denied = await http().get('/api/health/live').set('Origin', 'http://evil.test');
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('does not expose Swagger outside development', async () => {
      await http().get('/api/docs').expect(404);
      await http().get('/api/docs-json').expect(404);
    });
  });
});
