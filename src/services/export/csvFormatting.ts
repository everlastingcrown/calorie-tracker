export interface CsvDialect {
  delimiter: ',' | ';';
  cell: (value: string | number) => string;
}

export function createCsvDialect(locale?: string): CsvDialect {
  const numberFormatter = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 10,
    useGrouping: false,
  });
  const decimalSeparator =
    numberFormatter.formatToParts(1.1).find((part) => part.type === 'decimal')?.value ?? '.';
  const delimiter = decimalSeparator === ',' ? ';' : ',';

  return {
    delimiter,
    cell(value) {
      let text = typeof value === 'number' ? numberFormatter.format(value) : value;
      if (typeof value === 'string' && /^[=+\-@]/.test(text)) {
        text = `'${text}`;
      }
      return new RegExp(`["\\r\\n${delimiter}]`).test(text)
        ? `"${text.replace(/"/g, '""')}"`
        : text;
    },
  };
}
