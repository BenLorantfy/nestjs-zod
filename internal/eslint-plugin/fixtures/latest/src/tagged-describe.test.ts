// Explains the group
// sync-tests:expected-versions latest, 3
describe('group', () => {
  const shared = 1;

  test('first', () => {
    expect(shared).toBe(1);
  });

  describe('nested', () => {
    test('second', () => {});
  });
});

// sync-tests:expected-versions latest
describe('only latest', () => {
  test('third', () => {});
});
