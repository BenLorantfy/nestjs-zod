import {
  ArgumentMetadata,
  Body,
  Controller,
  createParamDecorator,
  ExecutionContext,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { IsString } from 'class-validator';
import {
  createZodDto,
  createZodValidationPipe,
  ZodValidationException,
  ZodValidationPipe,
} from 'nestjs-zod';
import request from 'supertest';
import { z } from 'zod';
import { setupApp } from './helpers';

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
test('should use manually passed Schema / DTO for validation', async () => {
  const UserSchema = z.object({
    username: z.string(),
    password: z.string(),
  });

  const UserDto = class Dto extends createZodDto(UserSchema) {};

  for (const schemaOrDto of [UserSchema, UserDto]) {
    const pipe = new ZodValidationPipe(schemaOrDto);

    const valid = {
      username: 'vasya',
      password: '123',
    };

    const invalid = {
      username: 'vasya',
      password: 123,
    };

    const metadata: ArgumentMetadata = {
      type: 'body',
    };

    expect(pipe.transform(valid, metadata)).toEqual(valid);
    expect(() => pipe.transform(invalid, metadata)).toThrowError();
  }
});

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
test('should use contextual Dto for validation', async () => {
  const UserSchema = z.object({
    username: z.string(),
    password: z.string(),
  });

  const pipe = new ZodValidationPipe();

  const valid = {
    username: 'vasya',
    password: '123',
  };

  const invalid = {
    username: 'vasya',
    password: 123,
  };

  const metadata: ArgumentMetadata = {
    type: 'body',
    metatype: class Dto extends createZodDto(UserSchema) {},
  };

  expect(pipe.transform(valid, metadata)).toEqual(valid);
  expect(() => pipe.transform(invalid, metadata)).toThrowError(
    ZodValidationException,
  );
});

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
describe('issue#162', () => {
  test('should throw an error if strictSchemaDeclaration is true and using a primitive type', async () => {
    const StrictZodValidationPipe = createZodValidationPipe({
      strictSchemaDeclaration: true,
    });

    @Controller('users')
    class UserController {
      @Post()
      createUser(@Body() body: string) {
        return { received: body };
      }
    }

    const { app } = await setupApp(UserController, {
      pipe: StrictZodValidationPipe,
    });

    await request(app.getHttpServer())
      .post('/users')
      .send({ name: 'test' })
      .expect(500)
      .expect((res) => {
        expect(res.body.message).toBe('Internal Server Error');
      });
  });

  test('should throw an error if strictSchemaDeclaration is true and using a class-validator DTO', async () => {
    const StrictZodValidationPipe = createZodValidationPipe({
      strictSchemaDeclaration: true,
    });

    class ClassValidatorUserDto {
      @IsString()
      name!: string;
    }

    @Controller('users')
    class UserController {
      @Post()
      createUser(@Body() body: ClassValidatorUserDto) {
        return body;
      }
    }

    const { app } = await setupApp(UserController, {
      pipe: StrictZodValidationPipe,
    });

    await request(app.getHttpServer())
      .post('/users')
      .send({ name: 'test' })
      .expect(500)
      .expect((res) => {
        expect(res.body.message).toBe('Internal Server Error');
      });
  });

  test('should not throw an error when using a primitive type if strictSchemaDeclaration is not set', async () => {
    @Controller('users')
    class UserController {
      @Post()
      createUser(@Body() body: string) {
        return { received: body };
      }
    }

    const { app } = await setupApp(UserController);

    await request(app.getHttpServer())
      .post('/users')
      .send({ name: 'test' })
      .expect(201);
  });

  test('should not throw an error when using a class-validator DTO if strictSchemaDeclaration is not set', async () => {
    class ClassValidatorUserDto {
      @IsString()
      name!: string;
    }

    @Controller('users')
    class UserController {
      @Post()
      createUser(@Body() body: ClassValidatorUserDto) {
        return body;
      }
    }

    const { app } = await setupApp(UserController);

    await request(app.getHttpServer())
      .post('/users')
      .send({ name: 'test' })
      .expect(201);
  });
});

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
describe('issue#415', () => {
  const Session = createParamDecorator(
    (_data: unknown, ctx: ExecutionContext) => {
      const req = ctx.switchToHttp().getRequest();
      return { user: { id: req.headers['x-user-id'] ?? 'user-1' } };
    },
  );

  test('should not throw an error for a custom param decorator with a non-DTO type when strictSchemaDeclaration is true', async () => {
    const StrictZodValidationPipe = createZodValidationPipe({
      strictSchemaDeclaration: true,
    });

    type UserSession = { user: { id: string } };

    @Controller('sessions')
    class SessionController {
      @Post()
      createSession(@Session() session: UserSession) {
        return session;
      }
    }

    const { app } = await setupApp(SessionController, {
      pipe: StrictZodValidationPipe,
    });

    await request(app.getHttpServer())
      .post('/sessions')
      .set('x-user-id', 'abc')
      .expect(201)
      .expect({ user: { id: 'abc' } });
  });

  test('should still validate a custom param decorator typed with a ZodDto when strictSchemaDeclaration is true', async () => {
    const StrictZodValidationPipe = createZodValidationPipe({
      strictSchemaDeclaration: true,
    });

    class StrictSessionDto extends createZodDto(
      z.object({
        user: z.object({
          id: z.string(),
        }),
      }),
    ) {}

    @Controller('sessions')
    class SessionController {
      @Post()
      createSession(@Session() session: StrictSessionDto) {
        return session;
      }
    }

    const { app } = await setupApp(SessionController, {
      pipe: StrictZodValidationPipe,
    });

    await request(app.getHttpServer())
      .post('/sessions')
      .set('x-user-id', 'abc')
      .expect(201)
      .expect({ user: { id: 'abc' } });
  });

  test('should reject invalid data from a custom param decorator typed with a ZodDto', async () => {
    const StrictZodValidationPipe = createZodValidationPipe({
      strictSchemaDeclaration: true,
    });

    const BadSession = createParamDecorator(() => ({ user: { id: 123 } }));

    class StrictSessionDto extends createZodDto(
      z.object({
        user: z.object({
          id: z.string(),
        }),
      }),
    ) {}

    @Controller('sessions')
    class SessionController {
      @Post()
      createSession(@BadSession() session: StrictSessionDto) {
        return session;
      }
    }

    const { app } = await setupApp(SessionController, {
      pipe: StrictZodValidationPipe,
    });

    await request(app.getHttpServer()).post('/sessions').expect(400);
  });

  test('should still validate custom metadata when schemaOrDto is passed manually', () => {
    const StrictZodValidationPipe = createZodValidationPipe({
      strictSchemaDeclaration: true,
    });

    const pipe = new StrictZodValidationPipe(z.object({ id: z.string() }));

    expect(pipe.transform({ id: 'ok' }, { type: 'custom' })).toEqual({
      id: 'ok',
    });
    expect(() => pipe.transform({ id: 123 }, { type: 'custom' })).toThrowError(
      ZodValidationException,
    );
  });

  test('should still throw for query and param without a ZodDto when strictSchemaDeclaration is true', async () => {
    const StrictZodValidationPipe = createZodValidationPipe({
      strictSchemaDeclaration: true,
    });

    @Controller('items')
    class ItemController {
      @Post('query')
      byQuery(@Query('q') q: string) {
        return { q };
      }

      @Post(':id')
      byParam(@Param('id') id: string) {
        return { id };
      }
    }

    const { app } = await setupApp(ItemController, {
      pipe: StrictZodValidationPipe,
    });

    await request(app.getHttpServer()).post('/items/query?q=hi').expect(500);
    await request(app.getHttpServer()).post('/items/123').expect(500);
  });
});
