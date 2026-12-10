#!/usr/bin/env bash
# Smoke tests the packed nestjs-zod package the way real consumers use it:
# installed from a tarball with npm (outside of the pnpm workspace), compiled
# with tsc and run as a CommonJS and as an ES module app.
#
# Usage: consumer-tests/run.sh <path to nestjs-zod tarball>
# Env:   NEST_VERSION=11|12 (default: 12)
set -euo pipefail

TARBALL=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
NEST_VERSION=${NEST_VERSION:-12}
FIXTURE_DIR=$(cd "$(dirname "$0")" && pwd)
WORK_DIR=$(mktemp -d)
trap 'rm -rf "$WORK_DIR"' EXIT

case "$NEST_VERSION" in
  11) SWAGGER_VERSION=11 ;;
  12) SWAGGER_VERSION=12 ;;
  *) echo "Unsupported NEST_VERSION: $NEST_VERSION" >&2; exit 1 ;;
esac

NODE_VERSION=$(node -p 'process.versions.node')
echo "Node.js $NODE_VERSION, NestJS $NEST_VERSION, $TARBALL"

# Jest (ts-jest, CommonJS) can only load the ESM-only NestJS 12 on Node >= 24.9
JEST_SUPPORTED=$(node -p '
  const [major, minor] = process.versions.node.split(".").map(Number);
  process.env.NEST_VERSION === "11" || major > 24 || (major === 24 && minor >= 9)
')

for MODULE_TYPE in commonjs module; do
  echo "::group::$MODULE_TYPE consumer"
  APP_DIR="$WORK_DIR/$MODULE_TYPE"
  mkdir -p "$APP_DIR"
  cp -R "$FIXTURE_DIR/src" "$FIXTURE_DIR/tsconfig.json" "$FIXTURE_DIR/jest.config.cjs" "$APP_DIR/"
  cd "$APP_DIR"
  printf '{ "name": "nestjs-zod-consumer", "private": true, "type": "%s" }\n' "$MODULE_TYPE" > package.json

  npm install --no-audit --no-fund --loglevel=error \
    "$TARBALL" \
    "@nestjs/common@^$NEST_VERSION" \
    "@nestjs/core@^$NEST_VERSION" \
    "@nestjs/platform-express@^$NEST_VERSION" \
    "@nestjs/swagger@^$SWAGGER_VERSION" \
    "@nestjs/testing@^$NEST_VERSION" \
    reflect-metadata rxjs zod@^4 \
    typescript@^6 @types/node@^22 \
    jest@^30.5 ts-jest@^29.4 @types/jest@^30 supertest @types/supertest

  # Makes failures caused by new releases of (floating) dependencies traceable
  npm ls --depth=0

  npx tsc -p tsconfig.json
  node dist/main.js

  if [ "$MODULE_TYPE" = commonjs ]; then
    if [ "$JEST_SUPPORTED" = true ]; then
      NODE_OPTIONS="${NODE_OPTIONS:-} --experimental-vm-modules" npx jest --config jest.config.cjs
    else
      echo "Skipping jest: NestJS $NEST_VERSION needs Node >= 24.9 for jest (found $NODE_VERSION)"
    fi
  fi
  echo "::endgroup::"
done
