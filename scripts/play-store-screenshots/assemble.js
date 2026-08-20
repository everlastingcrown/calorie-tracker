const crypto = require('node:crypto');
const { Buffer } = require('node:buffer');
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const { CAPTIONS, HEADER_HEIGHT, SCREENSHOT_HEIGHT, SCREENSHOT_WIDTH } = require('./config');

const EMERALD = '#047857';

async function sha256(file) {
  const contents = await fs.readFile(file);
  return crypto.createHash('sha256').update(contents).digest('hex');
}

function captionSvg(caption) {
  const escaped = caption.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return Buffer.from(`<svg width="${SCREENSHOT_WIDTH}" height="${HEADER_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="${EMERALD}"/>
    <text x="${SCREENSHOT_WIDTH / 2}" y="${HEADER_HEIGHT / 2 + 17}" text-anchor="middle"
      fill="#ffffff" font-family="sans-serif" font-size="58" font-weight="700">${escaped}</text>
  </svg>`);
}

async function assertRawImage(file) {
  const metadata = await sharp(file).metadata();
  if (metadata.width !== SCREENSHOT_WIDTH || metadata.height !== SCREENSHOT_HEIGHT) {
    throw new Error(
      `${path.basename(file)} must be ${SCREENSHOT_WIDTH}x${SCREENSHOT_HEIGHT}; received ${metadata.width}x${metadata.height}`
    );
  }
}

async function assembleScreenshots({ rawDir, finalDir, metadata }) {
  await fs.mkdir(finalDir, { recursive: true });
  const viewportHeight = SCREENSHOT_HEIGHT - HEADER_HEIGHT;
  const entries = [];

  for (const [index, shot] of CAPTIONS.entries()) {
    const filename = `${shot.id}.png`;
    const rawPath = path.join(rawDir, filename);
    const finalPath = path.join(finalDir, filename);
    await assertRawImage(rawPath);
    const viewport = await sharp(rawPath)
      .resize(SCREENSHOT_WIDTH, viewportHeight, {
        fit: 'contain',
        background: EMERALD,
      })
      .png()
      .toBuffer();
    await sharp({
      create: {
        width: SCREENSHOT_WIDTH,
        height: SCREENSHOT_HEIGHT,
        channels: 3,
        background: EMERALD,
      },
    })
      .composite([
        { input: captionSvg(shot.caption), left: 0, top: 0 },
        { input: viewport, left: 0, top: HEADER_HEIGHT },
      ])
      .removeAlpha()
      .toColourspace('srgb')
      .png()
      .toFile(finalPath);
    entries.push({
      order: index + 1,
      id: shot.id,
      caption: shot.caption,
      raw: `raw/${filename}`,
      final: `final/${filename}`,
      rawSha256: await sha256(rawPath),
      finalSha256: await sha256(finalPath),
    });
  }

  const thumbWidth = 216;
  const thumbHeight = 384;
  const labelHeight = 52;
  const contactSheet = path.join(path.dirname(finalDir), 'contact-sheet.png');
  const contactComposites = [];
  for (const [index, shot] of CAPTIONS.entries()) {
    const thumbnail = await sharp(path.join(finalDir, `${shot.id}.png`))
      .resize(thumbWidth, thumbHeight)
      .png()
      .toBuffer();
    contactComposites.push({
      input: thumbnail,
      left: (index % 4) * thumbWidth,
      top: Math.floor(index / 4) * (thumbHeight + labelHeight),
    });
  }
  await sharp({
    create: {
      width: thumbWidth * 4,
      height: (thumbHeight + labelHeight) * 2,
      channels: 3,
      background: '#111827',
    },
  })
    .composite(contactComposites)
    .png()
    .toFile(contactSheet);

  const manifest = {
    schemaVersion: 1,
    generatedAt: metadata.generatedAt,
    appVersion: metadata.appVersion,
    commit: metadata.commit,
    capture: metadata.capture,
    output: {
      width: SCREENSHOT_WIDTH,
      height: SCREENSHOT_HEIGHT,
      format: 'png',
      colourSpace: 'srgb',
      alpha: false,
      headerHeight: HEADER_HEIGHT,
      fit: 'complete viewport, scaled proportionally without cropping',
    },
    contactSheet: {
      file: 'contact-sheet.png',
      sha256: await sha256(contactSheet),
    },
    screenshots: entries,
  };
  const manifestPath = path.join(path.dirname(finalDir), 'manifest.json');
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return { contactSheet, entries, manifest, manifestPath };
}

module.exports = { assembleScreenshots, assertRawImage, sha256 };
