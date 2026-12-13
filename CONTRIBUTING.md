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

3. Use the Node.js version from `.nvmrc` (e.g. `nvm use`). Development requires Node.js >= 24.15 (the minimum of the build tooling, e.g. `@nestjs/schematics` and `tsdown`): `pnpm install` fails on older versions (`engines` + `engine-strict` in the root `package.json` / `.npmrc`). Note that this check only runs on install and for root scripts, not for scripts run inside a package.

4. Run `pnpm i` to install dependencies.

### Directory structure

This repository is a monorepo and includes several packages under the `packages` directory:
1. `cli` - This is a command line utility that can be used to automatically setup `nestjs-zod`
2. `example` - A basic example of using `nestjs-zod`
3. `example-dual-zod` - An example that uses both `zod` v4 and v3
4. `nestjs-zod` - The main package
5. `z` - Deprecated package that should not need any changes

### Tests

Please write tests for any PR you create

The `nestjs-zod` test suite runs against both NestJS 12 and NestJS 11:

- `pnpm test` runs it against NestJS 12. Because NestJS 12 is ESM-only, this requires Node.js >= 24.9 (Jest only supports `require()` of ES modules from that version on)
- `pnpm test:nest11` runs it against NestJS 11. Some tests (e.g. the ones for `@nestjs/swagger` v7) only run in this mode

Please run both before opening a PR.

`consumer-tests/` contains a smoke test that installs the packed `nestjs-zod` package with npm (like a real user would) and runs it as a CommonJS and as an ES module app. CI runs it for NestJS 11 and 12 on several Node.js versions. To run it locally:

```bash
cd packages/nestjs-zod && pnpm build && pnpm pack --out ../../nestjs-zod.tgz && cd ../..
NEST_VERSION=12 ./consumer-tests/run.sh nestjs-zod.tgz
```

Note that this Node.js requirement only applies to developing `nestjs-zod`. The published package itself has no `engines` restriction and supports the Node.js versions of the respective NestJS major. CI additionally runs the NestJS 11 suite on Node.js 22.

### Documentation

The `nestjs-zod` documentation lives in the README.md. Be sure to document any API changes you implement.

## License

By contributing your code to the `nestjs-zod` GitHub repository, you agree to
license your contribution under the MIT license.