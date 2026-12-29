// sync-tests:expected-versions latest, 3
test('above the block', () => {});

// These tests are copied from `books.test.ts`. Edit them there, then run `pnpm -w sync-tests`
// sync-tests:start from=./books.test.ts version=mini
test('copied', () => {});
// sync-tests:end

// Below the block
// sync-tests:expected-versions latest, 3
test('below the block', () => {});
