import { z } from 'zod';

beforeEach(() => {});

// sync-tests:expected-versions latest, 3, 4.0.0
test('everywhere', () => {
  z.string();
});

// sync-tests:expected-versions latest
test('only latest', () => {});

describe('group', () => {
  const shared = 1;

  // sync-tests:expected-versions latest
  test('only latest in group', () => {});

  // Explains the test
  // sync-tests:expected-versions latest, 3
  test.each([true, false])('zod 3 in group %s', () => {
    expect(shared).toBe(1);
  });
});

describe('only latest group', () => {
  // sync-tests:expected-versions latest
  test('nested', () => {});
});
