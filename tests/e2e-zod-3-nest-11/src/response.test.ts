// This file is copied from `e2e-zod-3-nest-latest`. Edit it there, then run `pnpm -w sync-tests`
// sync-tests:start from=../../e2e-zod-3-nest-latest/src/response.test.ts
import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import { z } from 'zod';

describe('issue#398 - enforce `passthrough: true` when using `@Res`', () => {
  test('throws error if @Res() is used without passthrough: true', () => {
    class BookDto extends createZodDto(
      z.object({
        id: z.string(),
      }),
    ) {}

    expect(() => {
      @Controller('books')
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class BookController {
        @Get()
        @ZodResponse({ type: BookDto })
        getBook(@Res() _res: Response) {
          return { id: '1' };
        }
      }
    }).toThrow(
      '[nestjs-zod] @ZodResponse requires the passthrough option to be set (e.g. @Res({ passthrough: true })) when using @Res(). Using @Res() without passthrough bypasses the serialization interceptor.',
    );
  });

  test('does not throw if @Res({ passthrough: true }) is used', () => {
    class BookDto extends createZodDto(
      z.object({
        id: z.string(),
      }),
    ) {}

    expect(() => {
      @Controller('books')
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class BookController {
        @Get()
        @ZodResponse({ type: BookDto })
        getBook(@Res({ passthrough: true }) _res: Response) {
          return { id: '1' };
        }
      }
    }).not.toThrow();
  });
});
// sync-tests:end
