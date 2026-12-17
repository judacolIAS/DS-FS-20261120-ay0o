import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ProblemDetailsFilter } from './common/http/problem-details.filter';
import {
  REQUEST_ID_HEADER,
  requestContextMiddleware,
} from './common/http/request-context.middleware';
import { jsonBodyErrorMapper, jsonBodyParser, urlencodedBodyParser } from './common/http/json-body';
import { createValidationPipe } from './common/http/validation';
import { JsonLogger } from './common/logging/json-logger';
import { type Env, isSwaggerEnabled } from './config/env.validation';

export const API_PREFIX = 'api';

/**
 * Applies every HTTP-level concern. Shared by `main.ts` and the integration
 * tests so tests exercise exactly the pipeline that runs in production.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const swagger = isSwaggerEnabled({
    NODE_ENV: config.get('NODE_ENV', { infer: true }),
    SWAGGER_ENABLED: config.get('SWAGGER_ENABLED', { infer: true }),
  });
  const origins = config.get('CORS_ORIGINS', { infer: true });

  app.useLogger(new JsonLogger(config.get('LOG_LEVEL', { infer: true })));

  app.use(requestContextMiddleware());
  // Swagger UI relies on inline scripts, so CSP is relaxed only when docs are on (development).
  app.use(helmet(swagger ? { contentSecurityPolicy: false } : {}));
  app.enableCors({
    origin: origins.length > 0 ? origins : false,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', REQUEST_ID_HEADER],
    exposedHeaders: [REQUEST_ID_HEADER],
    maxAge: 600,
  });

  app.use(jsonBodyParser);
  app.use(urlencodedBodyParser);
  app.use(jsonBodyErrorMapper);

  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.enableShutdownHooks();

  if (swagger) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Assessment API').setVersion('1.0').build(),
    );
    SwaggerModule.setup('docs', app, document, { useGlobalPrefix: true });
  }
}
