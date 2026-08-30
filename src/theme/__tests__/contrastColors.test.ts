import contrastColors from '@/theme/contrastColors.json';

function relativeLuminance(hex: string): number {
  const channels = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((value) => parseInt(value, 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(first: string, second: string): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

describe('food surface contrast tokens', () => {
  test.each([
    ['light muted text on a card', contrastColors['content-muted'], '#ffffff', 4.5],
    ['light muted text on the page', contrastColors['content-muted'], '#f9fafb', 4.5],
    ['dark muted text on a card', contrastColors['content-muted-dark'], '#1f2937', 4.5],
    ['muted text on the always-dark barcode surface', '#9ca3af', '#030712', 4.5],
    ['light card outline', contrastColors['contrast-border'], '#ffffff', 3],
    ['dark card outline', contrastColors['contrast-border-dark'], '#1f2937', 3],
    ['light action label', contrastColors['action-on'], contrastColors.action, 4.5],
    ['dark action label', contrastColors['action-on-dark'], contrastColors['action-dark'], 4.5],
    ['light action boundary', contrastColors.action, '#ffffff', 3],
    ['dark action boundary', contrastColors['action-dark'], '#1f2937', 3],
  ])('%s meets WCAG AA', (_name, foreground, background, minimum) => {
    expect(contrastRatio(foreground as string, background as string)).toBeGreaterThanOrEqual(
      minimum as number
    );
  });
});
