# Testing

- NEVER add any unit tests
- ONLY ever add e2e tests inside the tests folder
- Ensure you run `sync-tests` at the root to copy your tests to the other test suites
- If fixing a specific github issue, add the issue number to the test or describe message

# `cleanupOpenApiDoc`

- A basic openapi doc that doesn't use any advanced zod features should not require cleanup.  It should not leave any `x-nestjs_zod` markers in the document.  This is why we only add special markers when needed.
- `cleanupOpenApiDoc` should _only_ touch schemas that were generated from a `nestjs-zod` DTO.  For example, this is why we use `USES_THREE_POINT_ONE_SYNTAX_KEY` to indicate a schema has 3.0 syntax and only clean up that schema, rather than look for open 3.0 syntax directly.
