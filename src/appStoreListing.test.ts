import fs from 'node:fs';
import path from 'node:path';

const listingDirectory = path.join(process.cwd(), 'docs/app-store-listing');
const readListing = (filename: string) =>
  fs.readFileSync(path.join(listingDirectory, filename), 'utf8').trim();

describe('iOS App Store listing package', () => {
  it('keeps localized text within App Store Connect limits', () => {
    expect(readListing('subtitle.txt').length).toBeLessThanOrEqual(30);
    expect(Buffer.byteLength(readListing('keywords.txt'), 'utf8')).toBeLessThanOrEqual(100);
    expect(readListing('description.txt').length).toBeLessThanOrEqual(4000);
    expect(Buffer.byteLength(readListing('review-notes.txt'), 'utf8')).toBeLessThanOrEqual(4000);
  });

  it('gives App Review the required no-login and fallback paths', () => {
    const notes = readListing('review-notes.txt');

    for (const requiredDetail of [
      'No account, sign-in or demo credentials',
      'Active Energy Burned',
      'Basal Energy Burned',
      'deny/cancel',
      'enter the digits in Barcode number',
      'optional',
      'Export data as JSON or Import from JSON backup',
    ]) {
      expect(notes).toContain(requiredDetail);
    }
  });

  it('keeps every external submission decision explicit in the checklist', () => {
    const checklist = readListing('submission-checklist.md');

    for (const requiredField of [
      'Content rights',
      'age-rating questionnaire',
      'DSA trader-status',
      'regulated medical device',
      'App Privacy publication',
      'Export compliance',
      'Pricing, availability, and release',
      'App Review information',
    ]) {
      expect(checklist).toContain(requiredField);
    }
  });
});
