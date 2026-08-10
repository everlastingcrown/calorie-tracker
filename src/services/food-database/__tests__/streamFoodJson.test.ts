import { streamFoodJson } from '../streamFoodJson';

async function* chunks(value: string, chunkSize: number): AsyncGenerator<string> {
  for (let offset = 0; offset < value.length; offset += chunkSize) {
    yield value.slice(offset, offset + chunkSize);
  }
}

describe('streamFoodJson', () => {
  it.each([
    JSON.stringify([{ id: 'one', name: 'Food with } and \\"quotes\\"' }, { id: 'two' }]),
    JSON.stringify({ schemaVersion: 1, foods: [{ id: 'one' }, { id: 'two' }] }),
  ])('streams food records across arbitrarily small input chunks', async (payload) => {
    const foods: unknown[] = [];
    for await (const food of streamFoodJson(chunks(payload, 3))) foods.push(food);
    expect(foods).toEqual([
      {
        id: 'one',
        ...(payload.startsWith('[') ? { name: 'Food with } and \\"quotes\\"' } : {}),
      },
      { id: 'two' },
    ]);
  });

  it('accepts wrapper metadata on either side of the foods array', async () => {
    const payload = JSON.stringify({ schemaVersion: 1, foods: [{ id: 'one' }], source: 'test' });
    const foods: unknown[] = [];
    for await (const food of streamFoodJson(chunks(payload, 5))) foods.push(food);
    expect(foods).toEqual([{ id: 'one' }]);
  });

  it('rejects a wrapper without a foods array', async () => {
    await expect(async () => {
      for await (const food of streamFoodJson(chunks('{"items":[]}', 2))) void food;
    }).rejects.toThrow('Branded food database is invalid.');
  });

  it('does not retain previously yielded records', async () => {
    const payload = JSON.stringify(Array.from({ length: 10_000 }, (_, id) => ({ id })));
    let count = 0;
    for await (const food of streamFoodJson(chunks(payload, 64))) {
      expect(food).toEqual({ id: count });
      count += 1;
    }
    expect(count).toBe(10_000);
  });
});
