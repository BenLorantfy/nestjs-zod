import { BadRequestException, HttpStatus } from '@nestjs/common';
import { ZodValidationException } from 'nestjs-zod';
import { z } from 'zod';

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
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
