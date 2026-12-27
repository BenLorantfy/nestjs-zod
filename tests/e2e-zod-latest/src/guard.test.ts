import { createMock } from '@golevelup/ts-jest';
import { ExecutionContext } from '@nestjs/common';
import { createZodDto, ZodGuard, ZodValidationException } from 'nestjs-zod';
import { z } from 'zod';

type Source = 'body' | 'query' | 'params';

// sync-tests:copy-to 3, 4.0.0, 4.0.0/mini, mini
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
