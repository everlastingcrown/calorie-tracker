import { createCsvDialect } from '../csvFormatting';

describe('createCsvDialect', () => {
  it('supports runtimes whose number formatter does not implement formatToParts', () => {
    const numberFormatSpy = jest.spyOn(Intl, 'NumberFormat').mockImplementation(
      () =>
        ({
          format: (value: number) => String(value).replace('.', ','),
        }) as Intl.NumberFormat
    );

    try {
      const dialect = createCsvDialect('de-DE');

      expect(dialect.delimiter).toBe(';');
      expect(dialect.cell(1.5)).toBe('1,5');
    } finally {
      numberFormatSpy.mockRestore();
    }
  });
});
