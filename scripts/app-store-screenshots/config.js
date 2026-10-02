const { CAPTIONS: sharedCaptions } = require('../store-screenshots/config');

const DEFAULT_SIMULATOR = 'iPhone SE (3rd generation)';
const CAPTIONS = sharedCaptions.map((shot) =>
  shot.id === '06-health-connect' ? { ...shot, id: '06-apple-health' } : shot
);

module.exports = { CAPTIONS, DEFAULT_SIMULATOR };
