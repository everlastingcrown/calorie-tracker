import fs from 'node:fs';
import path from 'node:path';

describe('data model migration policy', () => {
  it('requires compatibility or a written plan for every schema family', () => {
    const instructions = fs.readFileSync(path.join(process.cwd(), 'AGENTS.md'), 'utf8');

    expect(instructions).toMatch(/SQLite, portable JSON, or cloud-sync data model/);
    expect(instructions).toMatch(/backwards compatible or include a written migration plan/);
  });
});
