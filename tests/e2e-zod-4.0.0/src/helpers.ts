// This file is copied from `e2e-zod-latest`. Edit it there, then run `pnpm lint:fix`
// sync-tests:start from=../../e2e-zod-latest/src/helpers.ts
import {
  ArgumentsHost,
  Catch,
  HttpException,
  Module,
  NestInterceptor,
  PipeTransform,
  Type,
} from '@nestjs/common';
import {
  APP_FILTER,
  APP_INTERCEPTOR,
  APP_PIPE,
  BaseExceptionFilter,
  NestFactory,
} from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { SwaggerModule as SwaggerModuleV7 } from '@nestjs/swagger-v7';
import { Test, TestingModule } from '@nestjs/testing';
import { Spectral } from '@stoplight/spectral-core';
import { oas } from '@stoplight/spectral-rulesets';
import express, { Response } from 'express';
import * as OpenApiValidator from 'express-openapi-validator';
import {
  cleanupOpenApiDoc,
  ZodSerializationException,
  ZodSerializerInterceptor,
  ZodValidationPipe,
} from 'nestjs-zod';
import request from 'supertest';
import { ZodError } from 'zod';

/** The prefix of the temporary keys that `cleanupOpenApiDoc` should remove */
export const PREFIX = 'x-nestjs_zod';

export async function setupApp(
  controllerClass: Type<unknown>,
  {
    includeIssuesInSerializationErrorResponses,
    interceptor,
    pipe,
  }: {
    includeIssuesInSerializationErrorResponses?: boolean;
    interceptor?: new (...args: unknown[]) => NestInterceptor;
    pipe?: Type<PipeTransform>;
  } = {},
) {
  @Catch(HttpException)
  class HttpExceptionFilter extends BaseExceptionFilter {
    catch(exception: HttpException, host: ArgumentsHost) {
      const ctx = host.switchToHttp();
      const response = ctx.getResponse<Response>();
      const status = exception.getStatus();

      if (exception instanceof ZodSerializationException) {
        const zodError = exception.getZodError();

        if (zodError instanceof ZodError) {
          response.status(status).json({
            statusCode: status,
            message: 'Internal Server Error',
            issues: zodError.issues,
          });
          return;
        }
      }

      super.catch(exception, host);
    }
  }

  @Module({
    imports: [],
    controllers: [controllerClass],
    providers: [
      {
        provide: APP_PIPE,
        useClass: pipe || ZodValidationPipe,
      },
      {
        provide: APP_INTERCEPTOR,
        useClass: interceptor || ZodSerializerInterceptor,
      },
      ...(includeIssuesInSerializationErrorResponses
        ? [
            {
              provide: APP_FILTER,
              useClass: HttpExceptionFilter,
            },
          ]
        : []),
    ],
  })
  class AppModule {}

  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication();
  await app.init();

  return {
    app,
    openApiDoc: cleanupOpenApiDoc(
      SwaggerModule.createDocument(app, new DocumentBuilder().build()),
    ),
  };
}

export async function createApp(controllerClass: Type<unknown>) {
  @Module({
    imports: [],
    controllers: [controllerClass],
    providers: [],
  })
  class AppModule {}

  const app = await NestFactory.create(AppModule, {
    logger: false,
  });

  return app;
}

export async function getSwaggerDoc(
  controllerClass: Type<unknown>,
  {
    cleanUp = true,
    version,
    swaggerVersion,
  }: {
    cleanUp?: boolean;
    version?: '3.1' | '3.0' | 'auto';
    swaggerVersion?: '7' | 'default';
  } = {},
) {
  const app = await createApp(controllerClass);

  const doc = (
    swaggerVersion === '7' ? SwaggerModuleV7 : SwaggerModule
  ).createDocument(app, new DocumentBuilder().build());
  if (cleanUp) {
    // @ts-expect-error - FIXME
    return cleanupOpenApiDoc(doc, { version });
  } else {
    return doc;
  }
}

export async function testPayload(
  doc: unknown,
  payload: Record<string, unknown>,
) {
  const app = express();
  app.use(express.json());
  app.use(
    OpenApiValidator.middleware({
      // @ts-expect-error - FIXME
      apiSpec: doc,
      validateRequests: true,
    }),
  );
  app.post('/', (req, res) => {
    res.json(req.body);
  });
  const errorHandler: express.ErrorRequestHandler = (err, _req, res, _next) => {
    res.status(err.status || 500).json({
      message: err.message,
      errors: err.errors,
    });
  };
  app.use(errorHandler);

  return request(app).post('/').send(payload);
}

export async function getOpenApiErrors(doc: object, version: '3.0' | '3.1') {
  const versionedDoc = {
    ...doc,
    openapi: version === '3.0' ? '3.0.0' : '3.1.0',
  };

  const spectral = new Spectral();
  // @ts-expect-error - FIXME
  spectral.setRuleset(oas);
  const results = await spectral.run(versionedDoc);
  return results.filter((r) => r.severity === 0);
}
// sync-tests:end
