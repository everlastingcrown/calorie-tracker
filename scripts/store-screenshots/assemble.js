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

function captionSvg(caption, width, headerHeight) {
  const fontSize = Math.round((58 * width) / 1080);
  const escaped = caption.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return Buffer.from(`<svg width="${width}" height="${headerHeight}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="${EMERALD}"/>
    <text x="${width / 2}" y="${headerHeight / 2 + (17 * width) / 1080}" text-anchor="middle"
      fill="#ffffff" font-family="sans-serif" font-size="${fontSize}" font-weight="700">${escaped}</text>
  </svg>`);
}

async function assertRawImage(file, width = SCREENSHOT_WIDTH, height = SCREENSHOT_HEIGHT) {
  const metadata = await sharp(file).metadata();
  if (metadata.width !== width || metadata.height !== height) {
    throw new Error(
      `${path.basename(file)} must be ${width}x${height}; received ${metadata.width}x${metadata.height}`
    );
  }
}

async function assembleScreenshots({
  rawDir,
  finalDir,
  metadata,
  captions = CAPTIONS,
  width = SCREENSHOT_WIDTH,
  height = SCREENSHOT_HEIGHT,
  headerHeight = HEADER_HEIGHT,
}) {
  await fs.mkdir(finalDir, { recursive: true });
  const viewportHeight = height - headerHeight;
  const entries = [];

  for (const [index, shot] of captions.entries()) {
    const filename = `${shot.id}.png`;
    const rawPath = path.join(rawDir, filename);
    const finalPath = path.join(finalDir, filename);
    await assertRawImage(rawPath, width, height);
    const viewport = await sharp(rawPath)
      .resize(width, viewportHeight, {
        fit: 'contain',
        background: EMERALD,
      })
      .png()
      .toBuffer();
    await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: EMERALD,
      },
    })
      .composite([
        { input: captionSvg(shot.caption, width, headerHeight), left: 0, top: 0 },
        { input: viewport, left: 0, top: headerHeight },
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
  const thumbHeight = Math.round((thumbWidth * height) / width);
  const labelHeight = 52;
  const contactSheet = path.join(path.dirname(finalDir), 'contact-sheet.png');
  const contactComposites = [];
  for (const [index, shot] of captions.entries()) {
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
      height: (thumbHeight + labelHeight) * Math.ceil(captions.length / 4),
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
      width,
      height,
      format: 'png',
      colourSpace: 'srgb',
      alpha: false,
      headerHeight,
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
