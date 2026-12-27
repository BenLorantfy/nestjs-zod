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
├── packages/               # Published packages and example apps
│   ├── cli/                # CLI that sets up nestjs-zod in an app
│   ├── example/            # Basic example app
│   ├── example-dual-zods/  # Example app that uses both zod v3 and v4
│   ├── example-esm/        # Example app that uses ES modules
│   ├── nestjs-zod/         # The main package
│   └── z/                  # Deprecated, should not need any changes
├── tests/                  # Tests nestjs-zod against real versions of zod
│   ├── e2e-zod-3/          # zod 3
│   ├── e2e-zod-4.0.0/      # Oldest zod 4, and its zod/mini
│   └── e2e-zod-latest/     # Latest zod, and its zod/mini
└── internal/               # Tools that are only used in this repo
    └── eslint-plugin/      # Lint rules that copy tests between zod versions
```

### Tests

Please write tests for any PR you create

Tests that use `nestjs-zod` in an app, or that should run on several versions of zod, live in the `tests` directory:
1. `e2e-zod-latest` - The latest version of zod, and `zod/mini`
2. `e2e-zod-4.0.0` - The oldest version of zod 4, and its `zod/mini`
3. `e2e-zod-3` - zod 3

Unit tests for internal functions live next to the code in `packages/nestjs-zod/src`.

#### Adding a test

1. Add the test to `tests/e2e-zod-latest/src`, with a comment directly above it that lists the other versions it should run on (`3`, `4.0.0`, `4.0.0/mini`, and `mini` for the latest `zod/mini`), or `none`:

    ```ts
    // sync-tests:copy-to 3, 4.0.0
    test('my new test', () => {
    ```

2. Run `pnpm --filter "./tests/*" run lint:fix` from the root of the repo. This copies the test to the other versions.

Don't edit the tests between `// sync-tests:start` and `// sync-tests:end`, since they are overwritten by the next `lint:fix`. Linting fails if they are out of date.

If a test only works on `zod/mini`, write it in a `*.mini.test.ts` file in `tests/e2e-zod-latest/src`, above `// sync-tests:start`, and tag it with `4.0.0/mini` or `none`.

If a test only works on an older version of zod, write it directly in that version's file, above `// sync-tests:start`. It doesn't need a tag.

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