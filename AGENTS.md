# Testing

- NEVER add any unit tests
- ONLY ever add e2e tests inside the tests folder
- Ensure you run `sync-tests` at the root to copy your tests to the other test suites

# `cleanupOpenApiDoc`

- A basic openapi doc that doesn't use any advanced zod features should not require cleanup.  It should not leave any `x-nestjs_zod` markers in the document.  This is why we only add special markers when needed.
