// Reads when registration and the tournament itself take place.
//
// Dates look like { registration, tournament }. Each is { start, end } in UTC, or null if it wasn't found.
// The start of a registration period can also be null, as in "Registrations close on December 20".
// If individual players and teams register separately, registration also has phases.

const DAY = 24 * 60 * 60 * 1000;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const LONGEST_TOURNAMENT = 300 * DAY;

// ---------------------------------------------------------------- Text patterns

const MONTH = String.raw`(?<month>jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?`;
const DAY_NUMBER = String.raw`(?<day>\d{1,2})(?:st|nd|rd|th)?(?![\d:])`;
const LAST_DAY = String.raw`(?:\s*[-–—~]\s*(?<lastDay>\d{1,2})(?:st|nd|rd|th)?(?![\d:]|\s*[a-z]{3}))?`;
const YEAR = String.raw`(?:,?\s*(?<year>20\d{2}))?`;
const FIRST_DAY = String.raw`(?:(?<firstDay>\d{1,2})(?:st|nd|rd|th)?\s*[-–—~]\s*)?`;

const DATE_FORMATS = [
  // "Nov 3rd", "December 14, 2026" or "January 16-17, 2027"
  new RegExp(String.raw`\b${MONTH}\s*${DAY_NUMBER}${LAST_DAY}${YEAR}`, 'gi'),
  // "3rd December" or "16-17 January 2027"
  new RegExp(String.raw`(?<![\d:])${FIRST_DAY}${DAY_NUMBER}\s*(?:of\s+)?${MONTH}${YEAR}`, 'gi'),
  // "2026/12/01"
  /(?<year>20\d{2})[/.-](?<monthNumber>\d{1,2})[/.-](?<day>\d{1,2})/g,
];

// "12/15/26" in the US, or "15/12/2026" in most other countries
const MONTH_FIRST = /(?<![\d/])(?<monthNumber>\d{1,2})\/(?<day>\d{1,2})\/(?<year>(?:20)?\d{2})(?!\d)/g;
const DAY_FIRST = /(?<![\d/])(?<day>\d{1,2})\/(?<monthNumber>\d{1,2})\/(?<year>(?:20)?\d{2})(?!\d)/g;

// "@ 11:59UTC" or ", 23:59 UTC" right after a date
const TIME_AFTER_DATE = /^[\s,@()]*(?:at\s*)?(\d{1,2}):(\d{2})/i;

// "Registration Period: ...", "Player registrations: ..." or "Team sign-ups run ..."
const REGISTRATION_LINE = /\bregs?\b|\bregistrations?\b|\bsign[\s-]?ups?\b/i;
const STARTS = /\bopens?\b|\bstarts?\b|\bbegins?\b/i;
const ENDS = /\bends?\b|\bclos(?:es?|ing)\b|\buntil\b|\bdeadline\b/i;

// "Team rosters lock - January 17th"
const ROSTER_DEADLINE = /\brosters?\b.*\b(?:lock|clos|deadline|due|final)/i;

// "Qualifiers: ...", "Round of 16: ...", "RO32", "Grand Finals: ..." or "Tournament dates: ..."
const STAGE_LINE = new RegExp([
  String.raw`\bqualifiers?\b`, String.raw`\bgroup\s*stages?\b`, String.raw`\bround\s*(?:of\s*)?\d+`, String.raw`\bro\d+\b`,
  String.raw`\bquarter\s*-?finals?\b`, String.raw`\bsemi\s*-?finals?\b`, String.raw`\b(?:grand)?finals?\b`,
  String.raw`\bbracket\b`, String.raw`\bweek\s*\d`, String.raw`\btournament\s*(?:dates?|period)\b`,
].join('|'), 'i');
const NOT_A_MATCH = /showcase|stream|screening|release|deadline|\bregs?\b|registration|sign[\s-]?up/i;

// ---------------------------------------------------------------- Finding dates

// Hosts often leave out the year, so pick the one that isn't long before the post was made
function guessYear(month, day, postedTime) {
  const postedYear = new Date(postedTime).getUTCFullYear();
  const isLongBefore = Date.UTC(postedYear, month, day) < postedTime - 60 * DAY;
  return isLongBefore ? postedYear + 1 : postedYear;
}

function isRealDate(month, day) {
  return month >= 0 && month <= 11 && day >= 1 && day <= 31;
}

// A number above 12 can't be a month, so it shows which way round a post writes its dates.
// If every date could be read both ways, use the US order.
function findSlashFormat(text) {
  const isDayFirst = [...text.matchAll(DAY_FIRST)].some(({ groups }) => Number(groups.day) > 12);
  return isDayFirst ? DAY_FIRST : MONTH_FIRST;
}

// Turn one match into { start, end }, or null if it isn't a real date
function toPeriod(groups, textAfter, postedTime) {
  const { month: monthName, monthNumber, day, firstDay, lastDay, year } = groups;
  const month = monthName ? MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) : Number(monthNumber) - 1;
  const startDay = Number(firstDay ?? day);
  const endDay = Number(lastDay ?? day);
  if (!isRealDate(month, startDay) || !isRealDate(month, endDay) || endDay < startDay) return null;

  const fullYear = year ? Number(year) % 100 + 2000 : guessYear(month, startDay, postedTime);
  const [, hours = 23, minutes = 59] = textAfter.match(TIME_AFTER_DATE) ?? [];
  return {
    start: Date.UTC(fullYear, month, startDay),
    end: Date.UTC(fullYear, month, endDay, Number(hours), Number(minutes)),
  };
}

// Find every date in a line, in the order they're written. Each is { start, end },
// which is one day, or a few days for "Jan 16-17".
function findDates(line, postedTime, slashFormat = MONTH_FIRST) {
  const found = [];
  for (const format of [...DATE_FORMATS, slashFormat]) {
    for (const match of line.matchAll(format)) {
      const position = match.index;
      const textEnd = position + match[0].length;
      const isAlreadyFound = found.some(other => position < other.textEnd && textEnd > other.position);
      const period = toPeriod(match.groups, line.slice(textEnd), postedTime);
      if (period && !isAlreadyFound) found.push({ position, textEnd, period });
    }
  }
  return found.sort((a, b) => a.position - b.position).map(({ period }) => period);
}

// Pair each line with its dates. A heading without dates, such as "Registrations", uses the line below it.
function findDatedLines(text, postedTime) {
  const slashFormat = findSlashFormat(text);
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
  return lines.map((line, i) => {
    let dates = findDates(line, postedTime, slashFormat);
    const nextLine = lines[i + 1] ?? '';
    const isHeading = !dates.length && line.length < 40;
    const nextLineHasItsOwnLabel = STAGE_LINE.test(nextLine) || REGISTRATION_LINE.test(nextLine);
    if (isHeading && !nextLineHasItsOwnLabel) dates = findDates(nextLine, postedTime, slashFormat);
    return { line, dates };
  }).filter(({ dates }) => dates.length);
}

// ---------------------------------------------------------------- Registration and tournament

// Who a line is about: 'individual', 'team', or 'anyone' if it doesn't say
function findWho(text) {
  if (/\bteams?\b|captain/i.test(text)) return 'team';
  if (/individual|\bsolo\b|free\s*agents?|\bfa\b|players?/i.test(text)) return 'individual';
  return 'anyone';
}

function isOnlyAboutStaff(text) { return /staff/i.test(text) && !/player/i.test(text); }

// Find when registration opens and closes. Some tournaments have one period for individual players and
// a later one for teams, so those are also kept apart in "phases".
function findRegistration(datedLines) {
  const periods = {
    anyone: { start: null, end: null },
    individual: { start: null, end: null },
    team: { start: null, end: null },
  };
  let rosterDeadline = null;

  for (const { line, dates } of datedLines) {
    if (dates.length > 1) {
      if (!REGISTRATION_LINE.test(line) || isOnlyAboutStaff(line)) continue;
      const period = periods[findWho(line)];
      period.start ??= dates[0].start;
      period.end ??= dates[1].end;
      continue;
    }

    // One date can be for two things, as in "Individual registration ends, Team registration opens - January 10th"
    const [date] = dates;
    for (const part of line.split(/[,;&]|\band\b/i)) {
      if (isOnlyAboutStaff(part)) continue;
      if (ROSTER_DEADLINE.test(part)) rosterDeadline ??= date.end;
      if (!REGISTRATION_LINE.test(part)) continue;
      const period = periods[findWho(part)];
      const isOpening = STARTS.test(part) && !ENDS.test(part);
      if (isOpening) period.start ??= date.start;
      else period.end ??= date.end;
    }
  }

  const { anyone, individual, team } = periods;
  if (team.start) team.end ??= rosterDeadline;
  if (isPossible(individual) && isPossible(team)) {
    const starts = [individual.start, team.start].filter(Boolean);
    return {
      start: starts.length ? Math.min(...starts) : null,
      end: Math.max(individual.end, team.end),
      phases: [{ name: 'Individual', ...individual }, { name: 'Team', ...team }],
    };
  }

  const period = [anyone, individual, team].find(isPossible);
  if (!period) return null;
  const start = period.start ?? anyone.start ?? individual.start ?? team.start;
  return { start: start && start <= period.end ? start : null, end: period.end };
}

function isPossible({ start, end }) { return Boolean(end) && (!start || start <= end); }

// The tournament runs from its first match stage to its last
function findTournament(datedLines) {
  const stageDates = datedLines
    .filter(({ line }) => STAGE_LINE.test(line) && !NOT_A_MATCH.test(line))
    .flatMap(({ dates }) => dates);
  if (!stageDates.length) return null;
  const start = Math.min(...stageDates.map(date => date.start));
  const end = Math.max(...stageDates.map(date => date.end));
  return end - start > LONGEST_TOURNAMENT ? null : { start, end };
}

function readDates(text, postedTime) {
  const datedLines = findDatedLines(text, postedTime);
  return { registration: findRegistration(datedLines), tournament: findTournament(datedLines) };
}

// Read a period typed by a person, such as "Nov 3 - Nov 16" or just "Nov 16". Returns null if it isn't one.
function readTypedPeriod(text, postedTime) {
  const dates = findDates(text, postedTime);
  if (!dates.length || dates.length > 2) return null;
  const isRange = dates.length === 2 || dates[0].end - dates[0].start > DAY;
  const period = { start: isRange ? dates[0].start : null, end: dates.at(-1).end };
  return period.start && period.start > period.end ? null : period;
}

// ---------------------------------------------------------------- Showing dates

function showDay(time) {
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// "Nov 3 – Nov 16", "until Nov 16" or "Jan 30"
function showPeriod({ start, end }) {
  if (!start) return `until ${showDay(end)}`;
  return showDay(start) === showDay(end) ? showDay(start) : `${showDay(start)} – ${showDay(end)}`;
}

module.exports = { readDates, readTypedPeriod, showPeriod };
