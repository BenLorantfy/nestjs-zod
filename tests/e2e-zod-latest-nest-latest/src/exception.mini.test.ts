import { BadRequestException, HttpStatus } from '@nestjs/common';
import { ZodValidationException } from 'nestjs-zod';
import { z } from 'zod/mini';

// These tests are copied from `exception.test.ts`. Edit them there, then run `pnpm -w sync-tests`
// sync-tests:start from=./exception.test.ts version=mini
test('should correctly create exception', async () => {
  const UserSchema = z.object({
    username: z.string(),
    password: z.string(),
  });

  const invalidUser = {
    username: 123,
    password: true,
  };

  const result = UserSchema.safeParse(invalidUser);
  expect(result.success).toBe(false);
  if (result.success) return;

  const error = new ZodValidationException(result.error);
  expect(error).toBeInstanceOf(BadRequestException);
  expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
  expect(error.message).toBe('Validation failed');
  expect(error.getZodError()).toBe(result.error);
});
// sync-tests:end
