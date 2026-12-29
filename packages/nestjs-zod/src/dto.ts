import { UnknownSchema } from './types';
import type * as z3 from 'zod/v3';
import {
  toJSONSchema,
  globalRegistry,
  $ZodType,
  JSONSchema,
} from 'zod/v4/core';
import { assert } from './assert';
import {
  DEFS_KEY,
  EMPTY_TYPE_KEY,
  PARENT_ADDITIONAL_PROPERTIES_KEY,
  PARENT_HAS_REFS_KEY,
  PARENT_ID_KEY,
  UNWRAP_ROOT_KEY,
  SELF_REQUIRED_KEY,
  PARENT_METADATA_KEY,
  USES_THREE_POINT_ONE_SYNTAX_KEY,
  TYPE_ARRAY_KEY,
} from './const';
import { walkJsonSchema } from './utils';
import { zodV3ToOpenAPI } from './zodV3ToOpenApi';
import { ioSymbol } from './symbols';

export interface ZodDto<
  TSchema extends UnknownSchema = UnknownSchema,
  TCodec extends boolean = boolean,
> {
  new (): ReturnType<TSchema['parse']>;
  isZodDto: true;
  schema: TSchema;
  codec: TCodec;
  [ioSymbol]?: 'input' | 'output';
  create(input: unknown): ReturnType<TSchema['parse']>;
  Output: ZodDto<UnknownSchema, TCodec>;
  _OPENAPI_METADATA_FACTORY(): unknown;
}

export function createZodDto<
  TSchema extends UnknownSchema,
  TCodec extends boolean = false,
>(schema: TSchema, options?: { codec: TCodec }) {
  class AugmentedZodDto {
    public static readonly isZodDto = true;
    public static readonly schema = schema;
    public static readonly codec = options?.codec || false;
    public static readonly [ioSymbol] = 'input';

    public static create(input: unknown) {
      return this.schema.parse(input);
    }

    static get Output() {
      assert(
        '_zod' in schema,
        'Output DTOs can only be created from zod v4 schemas',
      );

      class AugmentedZodDto {
        public static readonly isZodDto = true;
        public static readonly schema = schema;
        public static readonly [ioSymbol] = 'output';

        public static create(input: unknown) {
          return this.schema.parse(input);
        }

        public static _OPENAPI_METADATA_FACTORY() {
          return openApiMetadataFactory({ schema: this.schema, io: 'output' });
        }
      }

      Object.defineProperty(AugmentedZodDto, 'name', {
        value: `${this.name}_Output`,
      });

      return AugmentedZodDto;
    }

    public static _OPENAPI_METADATA_FACTORY() {
      return openApiMetadataFactory({ schema: this.schema, io: 'input' });
    }
  }

  return AugmentedZodDto as unknown as ZodDto<TSchema, TCodec>;
}

function openApiMetadataFactory({
  schema,
  io,
}: {
  schema:
    | UnknownSchema
    | z3.ZodTypeAny
    | ($ZodType & { parse: (input: unknown) => unknown });
  io: 'input' | 'output';
}) {
  if (!('_zod' in schema) && '_def' in schema && io === 'output') {
    throw new Error('[nestjs-zod] Output schemas are not supported for zod@v3');
  }

  if (!('_zod' in schema) && !('_def' in schema)) {
    return {};
  }

  const {
    $defs,
    $schema: _$schema,
    ...generatedJsonSchema
  } = generateJsonSchema(schema, io);

  const zodId = '_zod' in schema ? globalRegistry.get(schema)?.id : undefined;
  const rootId = zodId && io === 'output' ? `${zodId}_Output` : zodId;

  /**
   * nestjs expects us to return a record of properties
   *
   * However, in some cases, we can't return a record of properties.  For
   * example, arrays, intersections, and unions can not be represented like this
   *
   * As a workaround, we wrap the schema in a "root" object.  Then in the
   * `cleanupOpenApiDoc` function, we unwrap the root object.
   */
  const jsonSchema: JSONSchema.JSONSchema & {
    type: 'object';
    required?: string[];
    properties?: Record<string, Record<string, unknown>>;
  } = !isObjectTypeWithProperties(generatedJsonSchema)
    ? {
        type: 'object' as const,
        title: generatedJsonSchema.title,
        properties: {
          root: {
            ...generatedJsonSchema,
            [UNWRAP_ROOT_KEY]: true,
          },
        },
        $defs,
      }
    : {
        ...generatedJsonSchema,
        $defs,
      };

  const { hasRefs, usesThreePointOneSyntax } = getSchemaMetadata(jsonSchema);

  const properties: Record<string, unknown> = {};
  for (const [propertyKey, propertySchema] of Object.entries(
    jsonSchema.properties || {},
  )) {
    const newPropertySchema: Record<string, unknown> = {
      // TODO: figure out why this fails at compile time
      ...(propertySchema as Record<string, unknown>),

      // Note: nestjs throws the following error message if `type` is
      // missing on the schema:
      //
      // > A circular dependency has been detected...
      //
      // This error message is not accurate.  There is no circular
      // dependency.  However, as a workaround, we need to set `type` to
      // an empty string so nestjs does not throw an error
      //
      // An empty string is not a valid value for `type` as per jsonSchema
      // standards, but we clean this up and remove this field in
      // `cleanupOpenApiDoc`
      type: typeof propertySchema.type === 'string' ? propertySchema.type : '',
    };

    // zod >= 4.5 emits unions of bare types (e.g. `z.string().nullable()`) as
    // `type: ['string', 'null']`.  nestjs/swagger interprets an array-valued
    // `type` as its `[String]` nested-array shorthand and would turn this
    // into `{ type: 'array', items: { type: 'string' } }`.  So we stash the
    // array here and restore it in `cleanupOpenApiDoc`
    if (Array.isArray(propertySchema.type)) {
      newPropertySchema[TYPE_ARRAY_KEY] = propertySchema.type;
    }

    if (usesThreePointOneSyntax) {
      newPropertySchema[USES_THREE_POINT_ONE_SYNTAX_KEY] = true;
    }

    if (hasRefs) {
      newPropertySchema[PARENT_HAS_REFS_KEY] = true;
    }

    // Add a marker so we know to clean this up.  We could just remove any
    // empty type, but we really only want to remove the empty types we
    // added
    if (typeof propertySchema.type !== 'string') {
      newPropertySchema[EMPTY_TYPE_KEY] = true;
    }

    // nestjs expects us to return a record of properties, instead of a
    // proper jsonschema.  Because nestjs doesn't expect a jsonschema, the
    // `required: ["field1", "field2"]` mechanism isn't available to us.
    //
    // As an apparent (and undocumented) workaround, nestjs expects you to
    // return `selfRequired: true` (for objects) or `required: true` (for
    // non-objects) if the field is required
    const required = Boolean(
      'required' in jsonSchema && jsonSchema.required?.includes(propertyKey),
    );
    if (newPropertySchema.type === 'object') {
      newPropertySchema.selfRequired = required;
      // This is needed for parameters that are objects.  In those cases, nestjs
      // has some buggy behavior regarding `required`.  nestjs makes `required`
      // always `true` (never false), OR an array of fields that are required
      // Also, `selfRequired` is not present in the OpenAPI document for some
      // reason, so we need our own field here...  ¯\_(ツ)_/¯
      newPropertySchema[SELF_REQUIRED_KEY] = required;
    } else {
      newPropertySchema.required = required;
    }

    // nestjs expects us to return a record of properties, instead of a
    // proper jsonschema.  This means the $defs object on the root schema
    // is lost. Here, we add $defs to each property instead, under a custom
    // field name
    if (jsonSchema.$defs) {
      newPropertySchema[DEFS_KEY] = jsonSchema.$defs;
    }

    // nestjs expects us to return a record of properties, instead of a
    // proper jsonschema.  This means `id` is lost.  So here, we add it
    // back to each property, under a custom field name
    if (rootId) {
      newPropertySchema[PARENT_ID_KEY] = rootId;
    }

    if (typeof jsonSchema.additionalProperties === 'boolean') {
      newPropertySchema[PARENT_ADDITIONAL_PROPERTIES_KEY] =
        jsonSchema.additionalProperties;
    }

    // nestjs expects us to return a record of properties, instead of a
    // proper jsonschema.  This means metadata (like description, example, etc.)
    // from .meta() is lost. So here, we add them to each property, under a
    // custom field name
    const reservedKeys = new Set([
      'type',
      'properties',
      'required',
      'additionalProperties',
      '$defs',
      'id',
    ]);
    const parentMetadata: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(jsonSchema)) {
      if (!reservedKeys.has(key) && value !== undefined) {
        parentMetadata[key] = value;
      }
    }
    if (Object.keys(parentMetadata).length > 0) {
      newPropertySchema[PARENT_METADATA_KEY] = parentMetadata;
    }

    properties[propertyKey] = newPropertySchema;
  }

  return properties;
}

function generateJsonSchema(
  schema: z3.ZodTypeAny | ($ZodType & { parse: (input: unknown) => unknown }),
  io: 'input' | 'output',
) {
  const generatedJsonSchema =
    '_zod' in schema
      ? toJSONSchema(schema, {
          io,
        })
      : zodV3ToOpenAPI(schema);

  const $defs =
    '$defs' in generatedJsonSchema && generatedJsonSchema.$defs
      ? generatedJsonSchema.$defs
      : undefined;

  // @ts-expect-error FIXME
  const newSchema = cleanupRefs(generatedJsonSchema, io);

  const newDefs: Record<string, JSONSchema.BaseSchema> = {};
  Object.entries($defs || {}).forEach(([defKey, defValue]) => {
    const newKey = io === 'output' ? `${defKey}_Output` : defKey;
    if (newDefs[newKey]) {
      throw new Error(`[nestjs-zod] Duplicate id in $defs: ${newKey}`);
    }
    newDefs[newKey] = cleanupRefs(defValue, io);
  });

  if ($defs) {
    newSchema.$defs = newDefs;
  }

  // zod >= 4.5 extracts a named root (`schema.meta({ id })`) into `$defs`
  // and leaves the root as `{ $ref: '#/$defs/<id>' }`.  nestjs/swagger needs
  // real properties, so splice that def back in as the root (the pre-4.5
  // shape).  `$ref`s have already been `_Output`-suffixed, so the def key
  // matches the rewritten ref.
  const rootRef = newSchema.$ref;
  if (
    typeof rootRef === 'string' &&
    rootRef.startsWith('#/$defs/') &&
    newSchema.$defs
  ) {
    const defKey = rootRef.replace('#/$defs/', '');
    const def = newSchema.$defs[defKey];
    if (def) {
      delete newSchema.$defs[defKey];
      const remainingDefs = newSchema.$defs;
      delete newSchema.$ref;
      delete newSchema.$defs;

      Object.assign(newSchema, def);

      if (Object.keys(remainingDefs).length > 0) {
        newSchema.$defs = remainingDefs;
      }
    }
  }

  return newSchema;
}

/**
 * Suffixes refs with `_Output` if `io` is `output`
 *
 * Also removes the `id` field from the schema, since this is not a valid
 * openapi field.  Some earlier versions of zod 4 included `id`
 */
function cleanupRefs(
  rootSchema: JSONSchema.JSONSchema,
  io: 'input' | 'output',
) {
  return walkJsonSchema(
    rootSchema,
    (schema) => {
      if (schema.$ref && schema.$ref.startsWith('#/$defs/')) {
        const defKey = schema.$ref.replace('#/$defs/', '');
        if (defKey && io === 'output') {
          schema.$ref = `#/$defs/${defKey}_Output`;
        }
      }
      if ('id' in schema) {
        delete schema['id'];
      }
      return schema;
    },
    { clone: true },
  );
}

function getSchemaMetadata(jsonSchema: JSONSchema.BaseSchema) {
  let hasRefs = false;
  let usesThreePointOneSyntax = false;
  walkJsonSchema(jsonSchema, (schema) => {
    if (
      schema.type === 'null' ||
      // OpenAPI 3.0 requires `type` to be a single string
      Array.isArray(schema.type) ||
      // Not a truthiness check: `z.literal('')`, `0` and `false` are `const`s too
      typeof schema.const !== 'undefined' ||
      schema.id ||
      'propertyNames' in schema ||
      'contentEncoding' in schema ||
      'contentMediaType' in schema ||
      'contentSchema' in schema ||
      // OpenAPI 3.0 has no tuples
      Array.isArray(schema.prefixItems) ||
      typeof schema.exclusiveMinimum === 'number' ||
      typeof schema.exclusiveMaximum === 'number'
    ) {
      usesThreePointOneSyntax = true;
    }
    if (schema.$ref) {
      hasRefs = true;
    }
    return schema;
  });

  return {
    hasRefs,
    usesThreePointOneSyntax,
  };
}

export function isZodDto(
  metatype: unknown,
): metatype is ZodDto<UnknownSchema, boolean> {
  return Boolean(
    metatype &&
    (typeof metatype === 'object' || typeof metatype === 'function') &&
    'isZodDto' in metatype &&
    metatype.isZodDto,
  );
}

function isObjectTypeWithProperties(
  jsonSchema: JSONSchema.BaseSchema,
): jsonSchema is JSONSchema.BaseSchema & {
  type: 'object';
  required?: string[];
  properties?: Record<string, Record<string, unknown>>;
} {
  return (
    jsonSchema.type === 'object' &&
    !!jsonSchema.properties &&
    Object.keys(jsonSchema.properties).length > 0
  );
}
