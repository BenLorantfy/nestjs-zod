# Contributing

When it comes to open source, there are different ways you can contribute, all
of which are valuable. Here's few guidelines that should help you as you prepare
your contribution.

## Asking for updates

Please don't leave comments that only ask when something will be released, or
that only ask for a progress update. Those comments are hidden automatically by a bot.
Watch the repository's releases if you want to know when a new version is out.

Comments that only ask "any update?" puts pressure on an unpaid volunteer with
limited time and mental energy.  [Maintainer burnout is real](https://www.sonarsource.com/blog/maintainer-burnout-is-real/).

If you need updates or support, [sponsor
@BenLorantfy](https://github.com/sponsors/BenLorantfy) on GitHub Sponsors. The
bot does not hide any comments from sponsors who are supporting the project.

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
│   ├── e2e-zod-3-nest-10/                # zod 3, NestJS 10
│   ├── e2e-zod-3-nest-11/                # zod 3, NestJS 11
│   ├── e2e-zod-3-nest-latest/            # zod 3, latest NestJS
│   ├── e2e-zod-4.0.0-nest-10/            # Oldest zod 4, NestJS 10
│   ├── e2e-zod-4.0.0-nest-11/            # Oldest zod 4, NestJS 11
│   ├── e2e-zod-4.0.0-nest-latest/        # Oldest zod 4, latest NestJS
│   ├── e2e-zod-latest-nest-10/           # Latest zod, NestJS 10
│   ├── e2e-zod-latest-nest-11/           # Latest zod, NestJS 11
│   └── e2e-zod-latest-nest-latest/       # Latest zod, latest NestJS
└── internal/               # Tools that are only used in this repo
    └── eslint-plugin/      # Oxlint rules that copy tests between the packages in tests
```

### Tests

Please write tests for any PR you create

New tests should typically be written in the `tests` directory. A few unit tests for internal functions live next to the code in `packages/nestjs-zod/src`. Those should rarely be touched. Prefer writing e2e tests in `tests`.

There is one package in `tests` for each combination of:
- zod: `latest`, `4.0.0` (the oldest version of zod 4) and `3`. The first two also test `zod/mini`
- NestJS: `latest`, `11` and `10`

Write tests once, in `e2e-zod-latest-nest-latest`. That package uses the latest zod and the latest NestJS. Each test there has a comment that lists the Zod versions it should run on:

```ts
// sync-tests:expected-versions latest, 3, 4.0.0
```

The other packages in `tests` keep copies of those tests between two markers:

```ts
// sync-tests:start from=../../e2e-zod-latest-nest-latest/src/response.test.ts version=3
// ...copied tests...
// sync-tests:end
```

`pnpm -w sync-tests` fills those blocks from the original file. Edit the original test, then run that command. Don't edit anything between `start` and `end`.

We use this "managed duplication"  intentionally, so we can ensure the tests, typechecks, and dependency resolution works in real apps. 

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