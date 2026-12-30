// Reads rank ranges such as "10k-99,999", "100k+", "5 digit" or "Open Rank", and picks the roles to ping.
//
// A rank looks like { isOpen, ranges, unsure }, where ranges is a list of { min, max }.
// The max is Infinity for ranges like "100k+".

// ---------------------------------------------------------------- Text patterns

// One number, in three parts: an optional #, the digits, and an optional k or m.
// Matches "#10,000", "10.000", "99.9k" and "1m"
const NUMBER = String.raw`(#?)\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*([km](?![a-z]))?`;

// The end of a range without a limit, as in "500-inf" or "TW5k-∞"
const NO_LIMIT = String.raw`#?\s*(?:inf(?:inity|inite)?\b|∞|unlimited)`;

// A range can't start in the middle of a date, a time or another number
const NOT_INSIDE_NUMBER = String.raw`(?<![\d.,/:*-])`;

// Two numbers with a dash, ~ or "to" between them, as in "[#7,777-#77,777 BWS]" or "#1~200k"
const RANGE = new RegExp(
  String.raw`${NOT_INSIDE_NUMBER}${NUMBER}\s*(?:[-–—~]+|\bto\b)\s*(?:${NUMBER}|(${NO_LIMIT}))`, 'gi');

// One number with a plus, as in "[2v2 TS2 | 120K +]"
const NUMBER_OR_MORE = new RegExp(String.raw`${NOT_INSIDE_NUMBER}${NUMBER}\s*\+(?!\d)`, 'gi');

// "5 Digit Italian Cup", "6-digit" or "4-5 digit"
const DIGIT_RANKS = /([3-7])(?:\s*(?:-|–|to|\/|&|and)\s*([3-7]))?[\s-]*digits?/gi;

// "[Open Rank]", "rank: any", "no rank limit" or "all ranks"
const OPEN_RANK = /open[\s-]*rank|ranks?\s*:?\s*(?:open|any|all)\b|no\s*rank|unrestricted|(?:all|any)\s*ranks?\b/i;

// Text right before or after a range that means it isn't about ranks,
// as in "SUM5k-150k", "TS3-5", "4000pp-7200pp" or "6.4-7.0*"
const NOT_A_RANK_BEFORE = /(?:sum|ts|bo|ro|top|size|seeds?|[$€£])\s*:?\s*$/i;
const NOT_A_RANK_AFTER = /^\s*(?:pp|\*|★|stars?|sr\b|players?|teams?|bpm|usd|eur|[$€£%]|[/:]\d)/i;

const THOUSANDS_SEPARATED = /^\d{1,3}(?:[.,]\d{3})+$/;   // "10,000" or "10.000"
const HIGHEST_RANK = 3000000;                            // Nobody is ranked lower than about this
const LOWEST_USEFUL_MAX = 500;                           // Smaller ranges are team sizes, seeds or dates

// ---------------------------------------------------------------- Reading ranges

// Turn "10,000", "10.000" or "99.9" with an optional k or m into a whole number
function toNumber(digits, suffix) {
  const number = THOUSANDS_SEPARATED.test(digits)
    ? Number(digits.replace(/[.,]/g, ''))
    : Number(digits.replace(',', '.'));
  const multiplier = { k: 1000, m: 1000000 }[suffix?.toLowerCase()] ?? 1;
  const isExtraSuffix = THOUSANDS_SEPARATED.test(digits) && number * multiplier > HIGHEST_RANK;
  return Math.round(isExtraSuffix ? number : number * multiplier);   // "900-10,500k" means 10,500
}

function isAboutRanks(text, start, end) {
  return !NOT_A_RANK_BEFORE.test(text.slice(0, start)) && !NOT_A_RANK_AFTER.test(text.slice(end));
}

// Turn one match of RANGE into a range, or null if it isn't really a rank range.
//   isVague:        the first number could be read two ways, as in "1-10k"
//   isWrittenLikeRank: it has a #, a k, a comma or no limit, so it can be trusted in a description
function readRange(match) {
  const [, minHash, minDigits, minSuffix, maxHash, maxDigits, maxSuffix, noLimit] = match;
  let min = toNumber(minDigits, minSuffix);
  let max = noLimit ? Infinity : toNumber(maxDigits, maxSuffix);

  // Only the second number has a k. Read "10-50k" as 10,000 to 50,000, but "1-10k" as #1 to #10,000.
  const minIsPlain = !minHash && !minSuffix && !/[.,]/.test(minDigits);
  const sharesSuffix = minIsPlain && maxSuffix && min < 100;
  const isVague = Boolean(sharesSuffix && min < 10);
  if (sharesSuffix && min > 1) min *= 1000;

  // Only the first number has a k, as in "10k-50"
  if (minSuffix && !maxSuffix && max < 1000) max *= 1000;

  // Some hosts write the higher number first, as in "99k - 3k"
  if (min > max) [min, max] = [max, min];

  const isYears = minIsPlain && !maxSuffix && min >= 1990 && max <= 2100;   // "2026-2027"
  if (max < LOWEST_USEFUL_MAX || isYears) return null;

  const hasSeparator = /[.,]\d{3}/.test(minDigits + maxDigits);
  const isWrittenLikeRank = Boolean(minHash || minSuffix || maxSuffix || noLimit || hasSeparator);
  return { min, max, isVague, isWrittenLikeRank };
}

// Find every range of numbers in the text
function findNumberRanges(text) {
  const ranges = [];
  let textWithoutRanges = text;

  for (const match of text.matchAll(RANGE)) {
    const end = match.index + match[0].length;
    if (isAboutRanks(text, match.index, end)) ranges.push(readRange(match));
    // Blank it out, so the "100k+" step below can't read the same number again
    textWithoutRanges = textWithoutRanges.replace(match[0], ' ');
  }

  for (const match of textWithoutRanges.matchAll(NUMBER_OR_MORE)) {
    const [whole, , digits, suffix] = match;
    const min = toNumber(digits, suffix);
    const end = match.index + whole.length;
    if (min >= LOWEST_USEFUL_MAX && isAboutRanks(textWithoutRanges, match.index, end)) {
      ranges.push({ min, max: Infinity, isVague: false, isWrittenLikeRank: true });
    }
  }
  return ranges.filter(Boolean);
}

// Turn "5 digit" into 10,000 to 99,999, and "4-5 digit" into 1,000 to 99,999
function findDigitRanges(text) {
  return [...text.matchAll(DIGIT_RANKS)].map(([, fewestDigits, mostDigits]) => ({
    min: 10 ** (Number(fewestDigits) - 1),
    max: 10 ** Number(mostDigits ?? fewestDigits) - 1,
  }));
}

// Keep only the min and max, without repeats
function withoutRepeats(ranges) {
  const unique = new Map();
  for (const { min, max } of ranges) unique.set(`${min}-${max}`, { min, max });
  return [...unique.values()];
}

// Read the rank from one title or line. Returns null if it doesn't have one.
function readRank(text) {
  const numberRanges = findNumberRanges(text);
  const ranges = numberRanges.length ? numberRanges : findDigitRanges(text);
  const isOpen = OPEN_RANK.test(text);
  if (!ranges.length && !isOpen) return null;

  const vagueRanges = numberRanges.filter(range => range.isVague);
  return {
    isOpen,
    ranges: withoutRepeats(ranges),
    unsure: vagueRanges.some(range => range.min > 1),    // "1-10k" is always read as #1 to #10,000
    isVague: vagueRanges.length > 0,
  };
}

// Read the rank from a long description, one line at a time
function readRankFromDescription(description) {
  const lines = description.split('\n');

  // Tournaments with tiers list one range per line, so collect them all
  const tierLines = lines.filter(line => /^\W*(?:tier|division|div|bracket)\b/i.test(line));
  const tiers = tierLines.map(readRank).filter(Boolean);
  if (tiers.length > 1) {
    return {
      isOpen: tiers.some(tier => tier.isOpen),
      ranges: withoutRepeats(tiers.flatMap(tier => tier.ranges)),
      unsure: tiers.some(tier => tier.unsure),
    };
  }

  // Then look for a line that is about ranks
  const rankLines = lines.filter(line => /rank|bws|digit/i.test(line));
  const rank = rankLines.map(readRank).find(Boolean);
  if (rank) return rank;

  // Anywhere else, only trust ranges that are written like a rank
  for (const line of lines) {
    const ranges = findNumberRanges(line).filter(range => range.isWrittenLikeRank);
    if (ranges.length) return { isOpen: false, ranges: withoutRepeats(ranges), unsure: true };
  }
  return null;
}

// When a title is vague ("1-10K"), see if the description writes the same range out in full
function clearUpRank(rank, description) {
  if (!rank?.isVague) return rank;
  const clearRanges = description.split('\n')
    .flatMap(findNumberRanges)
    .filter(range => range.isWrittenLikeRank && !range.isVague);
  const findClearRange = range => clearRanges.find(clear => clear.max === range.max);

  return {
    ...rank,
    ranges: withoutRepeats(rank.ranges.map(range => findClearRange(range) ?? range)),
    unsure: rank.unsure && !rank.ranges.every(findClearRange),
  };
}

// ---------------------------------------------------------------- Using ranks

const ROLE_RANKS = {
  '3digit': [100, 999],
  '4digit': [1000, 9999],
  '5digit': [10000, 99999],
  '6digit': [100000, 999999],
};

// Pick the roles to ping. A range that only touches a role's first or last rank doesn't count,
// so 50K-100K doesn't ping 6 digits.
function rolesToPing(rank) {
  const roles = new Set();
  if (rank?.isOpen) roles.add('openrank');
  for (const { min, max } of rank?.ranges ?? []) {
    if (min <= 100 && max > 10000) roles.add('openrank');   // Starts at the top, so it's close to open rank
    for (const [role, [lowest, highest]] of Object.entries(ROLE_RANKS)) {
      if (min < highest && max > lowest) roles.add(role);
    }
  }
  return [...roles];
}

function showRank(rank) {
  const withCommas = number => number.toLocaleString('en-US');
  const ranges = rank.ranges.map(({ min, max }) =>
    (max === Infinity ? `${withCommas(min)}+` : `${withCommas(min)} - ${withCommas(max)}`));
  if (rank.isOpen) ranges.unshift('Open Rank');
  return ranges.join(' / ');
}

module.exports = { readRank, readRankFromDescription, clearUpRank, rolesToPing, showRank };
