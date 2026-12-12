import { cleanupOpenApiDoc } from './cleanupOpenApiDoc';
import { PARENT_ID_KEY } from './const';

test('rewrites request and response schema references for HTTP QUERY', () => {
  const content = {
    'application/json': { schema: { $ref: '#/components/schemas/IdsDto' } },
  };
  const query = {
    requestBody: { content },
    responses: { '200': { description: 'Success', content } },
  };
  const ids = {
    type: 'array',
    items: { type: 'string' },
    [PARENT_ID_KEY]: 'Ids',
  } as const;
  const pathItem = { summary: 'Find things', query };
  const doc = cleanupOpenApiDoc({
    openapi: '3.2.0',
    info: { title: 'Things', version: '1.0.0' },
    paths: { '/things': pathItem },
    components: {
      schemas: { IdsDto: { type: 'object', properties: { ids } } },
    },
  });

  const schemaName = '#/components/schemas/Ids';
  const cleanedContent = {
    'application/json': { schema: { $ref: schemaName } },
  };
  expect(doc.paths['/things']).toEqual({
    summary: 'Find things',
    query: {
      requestBody: { content: cleanedContent },
      responses: { '200': { description: 'Success', content: cleanedContent } },
    },
  });
  expect(doc.components?.schemas?.Ids).toEqual({
    type: 'object',
    properties: { ids: { type: 'array', items: { type: 'string' } } },
  });
});
