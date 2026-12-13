// Smoke test of the packed nestjs-zod package as a real consumer would use it.
// Exits with a non-zero exit code if any check fails.
import assert from 'node:assert/strict';
import { createApp } from './app.js';

async function main() {
  const { app, doc } = await createApp();

  const schemas = doc.components?.schemas ?? {};
  assert.ok(schemas.CreateBookDto, 'CreateBookDto is in the OpenAPI doc');
  assert.ok(schemas.BookDto_Output, 'BookDto_Output (response) is in the OpenAPI doc');
  assert.doesNotMatch(
    JSON.stringify(doc),
    /_NESTJS_ZOD|nestjs_zod/i,
    'cleanupOpenApiDoc removed all nestjs-zod internals',
  );

  await app.listen(0);
  const url = await app.getUrl();

  const invalid = await fetch(`${url}/books`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: '' }),
  });
  assert.equal(invalid.status, 400, 'invalid body is rejected');

  const valid = await fetch(`${url}/books`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Dune' }),
  });
  assert.equal(valid.status, 201);
  assert.deepEqual(await valid.json(), { id: '1', title: 'Dune' });

  const list = await fetch(`${url}/books`);
  assert.deepEqual(
    await list.json(),
    [{ id: '1', title: 'Dune' }],
    'response is serialized with the zod DTO',
  );

  await app.close();
  console.log(`consumer smoke test passed (node ${process.version})`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
