// Reads .env, or .env.test in test mode, and holds the numbers you can change.

const fs = require('fs');
const path = require('path');
const { parseRegions, LANGUAGE_NAMES } = require('./readers/regions');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const isTestMode = process.argv[2] === 'test';
const settingsFile = isTestMode ? '.env.test' : '.env';
const settingsPath = path.join(__dirname, settingsFile);
if (fs.existsSync(settingsPath)) process.loadEnvFile(settingsPath);

function stop(message) {
  console.error(message);
  process.exit(1);
}

const REQUIRED = [
  'DISCORD_TOKEN', 'OSU_CLIENT_ID', 'OSU_CLIENT_SECRET', 'DRAFT_CHANNEL_ID', 'ANNOUNCEMENT_CHANNEL_ID', 'USER_ID',
];
const missing = REQUIRED.filter(name => !process.env[name]);
if (missing.length) stop(`These are missing from ${settingsFile}: ${missing.join(', ')}`);

// Split a setting like "United States, Canada" into a list
function readList(name) {
  return (process.env[name] ?? '').split(',').map(item => item.trim()).filter(Boolean);
}

// Which countries your server wants. International tournaments are always included.
function readWantedCountries() {
  const names = readList('REGIONS').filter(name => name.toLowerCase() !== 'international');
  if (!names.length) return [];
  const regions = parseRegions(names.join(','));
  if (!regions) {
    stop(`I don't know one of the REGIONS in ${settingsFile}. `
      + 'Use names from readers/regions.js, such as: United States, Canada');
  }
  return regions.countries;
}

function readWantedLanguages() {
  const languages = readList('LANGUAGES');
  const unknown = languages.filter(language => !LANGUAGE_NAMES.includes(language));
  if (unknown.length) {
    stop(`I don't know these LANGUAGES in ${settingsFile}: ${unknown.join(', ')}. Use: ${LANGUAGE_NAMES.join(', ')}`);
  }
  return languages;
}

module.exports = {
  HOUR,
  DAY,
  isTestMode,
  dataFile: path.join(__dirname, isTestMode ? 'state.test.json' : 'state.json'),

  // Numbers you can change
  CHECK_EVERY: DAY,
  NEW_POST_DAYS: 14,                       // Posts older than this don't get a draft
  STAFF_POST_DAYS: 150,                    // How long to wait for a staff-only post to open to players
  RECHECK_AFTER: 6 * HOUR,                 // Don't open the same staff-only post again sooner than this
  IMAGES_TO_READ: 6,
  FAILURES_BEFORE_WARNING: 3,              // How many checks in a row can fail before the bot tells you
  SEND_AFTER: 2 * DAY,                     // When a clear draft is sent without you. Use 0 to turn this off

  // From the settings file. An empty list means everything is wanted.
  discordToken: process.env.DISCORD_TOKEN,
  ownerId: process.env.USER_ID,
  draftChannelId: process.env.DRAFT_CHANNEL_ID,
  announcementChannelId: process.env.ANNOUNCEMENT_CHANNEL_ID,
  wanted: { countries: readWantedCountries(), languages: readWantedLanguages() },
  roleIds: {
    openrank: process.env.OPENRANK_ROLE_ID,
    '3digit': process.env.THREE_DIGIT_ROLE_ID,
    '4digit': process.env.FOUR_DIGIT_ROLE_ID,
    '5digit': process.env.FIVE_DIGIT_ROLE_ID,
    '6digit': process.env.SIX_DIGIT_ROLE_ID,
  },
};
