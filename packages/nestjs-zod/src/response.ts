/* eslint-disable @typescript-eslint/no-explicit-any */
import { applyDecorators, HttpCode } from '@nestjs/common';
import { ZodSerializerDto } from './serializer';
import { ZodDto } from './dto';
import { assert } from './assert';
import { input, output } from 'zod/v4/core';
import { RequiredBy, UnknownSchema } from './types';
import { ioSymbol } from './symbols';

let ApiResponse: typeof import('@nestjs/swagger').ApiResponse | undefined;
let swaggerLoadError: unknown;
try {
  // `@nestjs/swagger` is an optional peer dependency. Since v12 it is ESM-only
  // and is loaded through require(esm) here.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  ApiResponse = require('@nestjs/swagger').ApiResponse;
} catch (error) {
  // Only surfaced when `ZodResponse` is actually used, so that apps not using
  // it keep working without `@nestjs/swagger`
  swaggerLoadError = error;
}

function getSwaggerLoadErrorMessage() {
  if (swaggerLoadError === undefined) {
    return 'ZodResponse requires @nestjs/swagger to be installed';
  }

  const { code, message } = (swaggerLoadError ?? {}) as {
    code?: unknown;
    message?: unknown;
  };
  if (
    (code === 'MODULE_NOT_FOUND' || code === 'ERR_MODULE_NOT_FOUND') &&
    // Not a missing (transitive) dependency of @nestjs/swagger itself
    typeof message === 'string' &&
    message.includes("'@nestjs/swagger'")
  ) {
    return 'ZodResponse requires @nestjs/swagger to be installed';
  }

  return `ZodResponse requires @nestjs/swagger, but it could not be loaded: ${
    swaggerLoadError instanceof Error
      ? swaggerLoadError.message
      : String(swaggerLoadError)
  }`;
}

/**
 * `@ZodResponse` can be used to set the response information for a method.
 * This is the recommended way to handle responses, since it applies a few
 * related decorators at once to keep them in sync:
 *
 * 1. Uses `@ZodSerializerDto` to serialize the return value of the method.  This
 *    means the return value of the method will be parsed by the DTO's schema.
 * 2. Uses `@ApiResponse` to set the response DTO for the method.  This means
 *    the OpenAPI documentation will be updated to reflect the DTO's schema.
 *    Note that by default ZodResponse automatically uses the output version of
 *    the DTO, so there is no need to use DTO.Output.  If the `codec` option is
 *    set to `true` on the DTO (`createZodDto(z.object({}), { codec: true })`),
 *    then the response schema will be the input version of the DTO.
 * 3. Uses `@HttpCode` to set the HTTP status code for the response if `status`
 *    is provided
 * 4. Lastly, by default it also throws a typescript error if the return value
 *    of the method does not match the DTO's input schema.  However, if the
 *    `codec` option is set to `true` on the DTO, it throws a typescript error
 *    unless the return value matches the DTO's output schema instead.
 *
 * `@ZodResponse` is powerful because it keeps the run-time, compile-time, and
 * docs-time response representations in sync
 *
 *
 * @example
 * ```ts
 * @Get()
 * @ZodResponse({ status: 200, description: 'Get book', type: BookDto })
 * getBook() {
 *   return { id: '1' };
 * }
 * ```
 *
 * @example
 * ```ts
 * @Get()
 * @ZodResponse({ status: 200, description: 'Get books', type: [BookDto] })
 * getBooks() {
 *   return [{ id: '1' }, { id: '2' }];
 * }
 */
export function ZodResponse<TSchema extends UnknownSchema>({
  status,
  description,
  type,
}: {
  status?: number;
  description?: string;
  type: ZodDto<TSchema, true>;
}): (
  target: object,
  propertyKey?: string | symbol,
  descriptor?: Pick<
    TypedPropertyDescriptor<
      (...args: any[]) => output<TSchema> | Promise<output<TSchema>>
    >,
    'value'
  >,
) => void;
export function ZodResponse<
  TSchema extends RequiredBy<UnknownSchema, 'array'>,
>({
  status,
  description,
  type,
}: {
  status?: number;
  description?: string;
  type: [ZodDto<TSchema, true>];
}): (
  target: object,
  propertyKey?: string | symbol,
  descriptor?: Pick<
    TypedPropertyDescriptor<
      (
        ...args: any[]
      ) => Array<output<TSchema>> | Promise<Array<output<TSchema>>>
    >,
    'value'
  >,
) => void;
export function ZodResponse<TSchema extends UnknownSchema>({
  status,
  description,
  type,
}: {
  status?: number;
  description?: string;
  type: ZodDto<TSchema, false>;
}): (
  target: object,
  propertyKey?: string | symbol,
  descriptor?: Pick<
    TypedPropertyDescriptor<
      (...args: any[]) => input<TSchema> | Promise<input<TSchema>>
    >,
    'value'
  >,
) => void;
export function ZodResponse<
  TSchema extends RequiredBy<UnknownSchema, 'array'>,
>({
  status,
  description,
  type,
}: {
  status?: number;
  description?: string;
  type: [ZodDto<TSchema, false>];
}): (
  target: object,
  propertyKey?: string | symbol,
  descriptor?: Pick<
    TypedPropertyDescriptor<
      (...args: any[]) => Array<input<TSchema>> | Promise<Array<input<TSchema>>>
    >,
    'value'
  >,
) => void;
export function ZodResponse<TSchema extends UnknownSchema>({
  status,
  description,
  type,
}: {
  status?: number;
  description?: string;
  type: ZodDto<TSchema, boolean> | [ZodDto<TSchema, boolean>];
}): (
  target: object,
  propertyKey?: string | symbol,
  descriptor?: Pick<
    TypedPropertyDescriptor<
      (
        ...args: any[]
      ) =>
        | Array<input<TSchema>>
        | Promise<Array<input<TSchema>>>
        | input<TSchema>
        | Promise<input<TSchema>>
    >,
    'value'
  >,
) => void {
  if (!ApiResponse) {
    assert(false, getSwaggerLoadErrorMessage());
  }

  if (Array.isArray(type)) {
    assert(
      type[0][ioSymbol] !== 'output',
      'There is no need to use Dto.Output with ZodResponse',
    );

    return applyDecorators(
      ...[
        ...(status ? [HttpCode(status)] : []),
        ZodSerializerDto(type),
        ApiResponse({
          status,
          description,
          type: [
            !type[0].codec && '_zod' in type[0].schema
              ? type[0].Output
              : type[0],
          ],
        }),
        RequirePassthrough(),
      ],
    );
  } else {
    assert(
      type[ioSymbol] !== 'output',
      'There is no need to use Dto.Output with ZodResponse',
    );

    return applyDecorators(
      ...[
        ...(status ? [HttpCode(status)] : []),
        ZodSerializerDto(type),
        ApiResponse({
          status,
          description,
          type: !type.codec && '_zod' in type.schema ? type.Output : type,
        }),
        RequirePassthrough(),
      ],
    );
  }
}

const ROUTE_ARGS_METADATA = '__routeArguments__';
const RESPONSE_PASSTHROUGH_METADATA = '__responsePassthrough__';
const RESPONSE_PARAMTYPE = '1';

function RequirePassthrough(): MethodDecorator {
  return (target, propertyKey) => {
    const args: Record<string, unknown> =
      Reflect.getMetadata(
        ROUTE_ARGS_METADATA,
        target.constructor,
        propertyKey,
      ) || {};
    const hasResponseParam = Object.keys(args).some((key) =>
      key.startsWith(`${RESPONSE_PARAMTYPE}:`),
    );
    if (hasResponseParam) {
      const passthrough = Reflect.getMetadata(
        RESPONSE_PASSTHROUGH_METADATA,
        target.constructor,
        propertyKey,
      );
      assert(
        passthrough === true,
        '@ZodResponse requires the passthrough option to be set (e.g. @Res({ passthrough: true })) when using @Res(). Using @Res() without passthrough bypasses the serialization interceptor.',
      );
    }
  };
}
