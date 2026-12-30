// Reads the format and team size, such as "2v2 TS3".
//
// A team looks like { format: '2v2', size: '3' }, with null for anything missing.

// "2v2", "3vs3" or "2 vs 2"
const FORMAT = /(?<![\d.])([1-8])\s*(?:vs?\.?|x)\s*([1-8])(?![\d.])/gi;

// "TS3", "TS3-5", "(To6)", "Team size: 2" or "teams of up to 6 players"
const TEAM_SIZE = new RegExp(
  String.raw`(?:\bts|\(to|team\s*sizes?|teams?\s*of)\s*(?:is|of|[:=])?\s*(?:up\s*to\s*)?`
  + String.raw`(\d{1,2})(?:\s*(?:-|–|~|to|\/)\s*(\d{1,2}))?`, 'i');

// "3 to 5 players per team"
const PLAYERS_PER_TEAM = new RegExp(
  String.raw`(\d{1,2})(?:\s*(?:-|–|~|to)\s*(\d{1,2}))?\s*players?\s*`
  + String.raw`(?:per|in|on|for)\s*(?:a|an|each|every|the)?\s*team`, 'i');

const LARGEST_TEAM = 16;

// Titles can list several formats, as in "[1v1/2v2]". In descriptions, only the first one is safe to use.
function readTeam(text, { firstFormatOnly = false } = {}) {
  const formats = new Set();
  for (const [, ourSide, otherSide] of text.matchAll(FORMAT)) {
    if (ourSide === otherSide) formats.add(`${ourSide}v${otherSide}`);
  }
  const formatsToKeep = [...formats].slice(0, firstFormatOnly ? 1 : 3);
  return { format: formatsToKeep.join('/') || null, size: readTeamSize(text) };
}

function readTeamSize(text) {
  const match = text.match(TEAM_SIZE) ?? text.match(PLAYERS_PER_TEAM);
  if (!match) return null;
  const [, smallest, largest] = match;
  const isPossible = Number(smallest) >= 1 && Number(largest ?? smallest) <= LARGEST_TEAM;
  if (!isPossible) return null;
  return largest ? `${smallest}-${largest}` : smallest;
}

// Returns null if nothing was found
function showTeam({ format, size }) {
  if (!format && !size) return null;
  if (!format) return `TS${size}`;
  const sizeIsObvious = !size || (format === '1v1' && size === '1');
  return sizeIsObvious ? format : `${format} TS${size}`;
}

module.exports = { readTeam, showTeam };
