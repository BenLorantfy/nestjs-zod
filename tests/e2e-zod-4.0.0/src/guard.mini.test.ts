import { createMock } from '@golevelup/ts-jest';
import { ExecutionContext } from '@nestjs/common';
import { createZodDto, ZodGuard, ZodValidationException } from 'nestjs-zod';
import { z } from 'zod/mini';

type Source = 'body' | 'query' | 'params';

// These tests are copied from `e2e-zod-latest`. Edit them there, then run `pnpm lint:fix`
// sync-tests:start from=../../e2e-zod-latest/src/guard.test.ts version=4.0.0/mini
test('should work with any source and with Schema or DTO', async () => {
  const UserSchema = z.object({
    username: z.string(),
    password: z.string(),
  });

  const UserDto = class Dto extends createZodDto(UserSchema) {};

  const contextMock = createMock<ExecutionContext>();

  function mockSource(source: Source, value: unknown) {
    contextMock.switchToHttp().getRequest.mockReturnValue({ [source]: value });
  }

  const sources: Source[] = ['body', 'params', 'query'];

  for (const source of sources) {
    for (const schemaOrDto of [UserSchema, UserDto]) {
      const guard = new ZodGuard(source, schemaOrDto);

      const valid = {
        username: 'vasya',
        password: '123',
      };

      const invalid = {
        username: 'vasya',
        password: 123,
      };

      mockSource(source, valid);
      expect(guard.canActivate(contextMock)).toBe(true);

      mockSource(source, invalid);
      expect(() => guard.canActivate(contextMock)).toThrowError(
        ZodValidationException,
      );
    }
  }
});
// sync-tests:end
