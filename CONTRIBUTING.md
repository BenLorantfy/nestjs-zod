# Contributing

When it comes to open source, there are different ways you can contribute, all
of which are valuable. Here's few guidelines that should help you as you prepare
your contribution.

## When reporting a bug, create a test

When you report a bug, it's helpful to include in the description a failing test that you expect to pass

Alternatively, you can provide a GitHub repository with a minimal reproduction

## Create a GitHub issue before creating a PR

Please create a GitHub issue before creating a PR.  This gives us a chance to discuss wether the change is needed and discuss the approach.

## Creating a PR

The following steps will get you setup to contribute changes to this repo:

1. Fork this repo.

2. Clone your forked repo: `git clone git@github.com:{your_username}/nestjs-zod.git`

3. Run `pnpm i` to install dependencies.

### Directory structure

This repository is a monorepo:

```bash
nestjs-zod/
├── packages/               # Published packages
│   ├── cli/                # CLI that sets up nestjs-zod in an app
│   ├── nestjs-zod/         # The main package
│   └── z/                  # Deprecated, should not need any changes
├── examples/               # Example apps
│   ├── example/            # Basic example app
│   ├── example-dual-zods/  # Example app that uses both zod v3 and v4
│   └── example-esm/        # Example app that uses ES modules
├── tests/                  # Tests nestjs-zod against real versions of zod and NestJS
│   ├── e2e-zod-3-nest-{11,latest}/       # zod 3
│   ├── e2e-zod-4.0.0-nest-{11,latest}/   # Oldest zod 4, and its zod/mini
│   ├── e2e-zod-latest-nest-{11,latest}/  # Latest zod, and its zod/mini
│   └── e2e-zod-*-nest-10/                # Only test version 7 of @nestjs/swagger
└── internal/               # Tools that are only used in this repo
    └── eslint-plugin/      # Oxlint rules that copy tests between the packages in tests
```

### Tests

Please write tests for any PR you create

Tests that use `nestjs-zod` in an app, or that should run on several versions of zod or NestJS, live in the `tests` directory. There is one package for each combination of:
- zod: `latest`, `4.0.0` (the oldest version of zod 4) and `3`. The first two also test `zod/mini`
- NestJS: `latest`, `11` and `10`. The packages for `10` only have a test for version 7 of `@nestjs/swagger`

Tests are written in `e2e-zod-latest-nest-latest`, and copied to the other packages by our Oxlint plugin.

Unit tests for internal functions live next to the code in `packages/nestjs-zod/src`.

#### Adding a test

1. Add the test to `tests/e2e-zod-latest-nest-latest/src`, with a comment directly above it that lists the other versions it should run on (`3`, `4.0.0`, `4.0.0/mini`, and `mini` for the latest `zod/mini`), or `none`:

    ```ts
    // sync-tests:copy-to 3, 4.0.0
    test('my new test', () => {
    ```

    To copy a whole `describe`, put the comment above the `describe` instead. The tests inside it then don't need their own.

2. Run `pnpm -w sync-tests`. This copies the test to the other versions of zod, and then to NestJS 11.

If you add a new file, linting tells you which copies to create, and `pnpm -w sync-tests` fills them.

Don't edit anything between `// sync-tests:start` and `// sync-tests:end`, since it is overwritten by the next `pnpm -w sync-tests`. Linting fails if they are out of date.

If a test only works on `zod/mini`, write it in a `*.mini.test.ts` file in `tests/e2e-zod-latest-nest-latest/src`, above `// sync-tests:start`, and tag it with `4.0.0/mini` or `none`.

If a test only works on an older version of zod, write it directly in that version's `nest-latest` package, above `// sync-tests:start`. It doesn't need a tag.

If a test only works on an older version of NestJS, write it in a separate file in that version's `e2e-zod-latest` package, like `swagger-7.test.ts` in `e2e-zod-latest-nest-10`, and tag it with the other versions of zod it should run on.

#### Running the tests

The tests use the build of `nestjs-zod`, so build it again after changing it:

```sh
pnpm --filter nestjs-zod run build
pnpm --filter "./tests/*" run test
```

### Documentation

The `nestjs-zod` documentation lives in the README.md. Be sure to document any API changes you implement.

## License

By contributing your code to the `nestjs-zod` GitHub repository, you agree to
license your contribution under the MIT license.