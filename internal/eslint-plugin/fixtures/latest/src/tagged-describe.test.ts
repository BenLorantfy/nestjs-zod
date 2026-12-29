// Explains the group
// sync-tests:copy-to 3
describe('group', () => {
  const shared = 1;

  test('first', () => {
    expect(shared).toBe(1);
  });

  describe('nested', () => {
    test('second', () => {});
  });
});

// sync-tests:copy-to none
describe('only latest', () => {
  test('third', () => {});
});
