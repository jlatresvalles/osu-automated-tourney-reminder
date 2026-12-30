// Checks the readers against real forum titles. Run it with: npm test

const test = require('node:test');
const assert = require('node:assert/strict');
const { readRank, readRankFromDescription, clearUpRank, rolesToPing, showRank } = require('../readers/ranks');
const { readTeam, showTeam } = require('../readers/teams');
const { isStandard, signupStatus } = require('../readers/signups');
const { readRegion, suitsServer, showRegion } = require('../readers/regions');
const { readDetails } = require('../readers/details');

const NORTH_AMERICAN_SERVER = { countries: ['United States', 'Canada'], languages: ['English'] };

// Title, rank range, roles to ping, team
const RANK_AND_TEAM_TITLES = [
  ['[STD] [2v2 TS3] | Silly Panda Cup | 10k-99,999 NO BWS | Registrations Open!', '10,000 - 99,999', '5digit', '2v2 TS3'],
  ["[STD][LAZER] Croissant's Lazer Ragebait | 3v3 | 100k+ | REGS OPEN", '100,000+', '6digit', '3v3'],
  ['[STD][NA ONLY] the wuaffle house [1v1][500-inf]', '500+', '3digit,4digit,5digit,6digit', '1v1'],
  ["[STD][PH/SG/AU/JP] Bens' Exchange Program | 10k - 99.9k | 2v2 TS2", '10,000 - 99,900', '5digit', '2v2 TS2'],
  ['[STD]SMST 86 1-10K [Open]', '1 - 10,000', '3digit,4digit', null],
  ['[STD]SMST 86 50K-100K [Closed]', '50,000 - 100,000', '5digit', null],
  ['[STD] [1v1] [727 - 100k] Peti\'s Tournament ShowDown 2', '727 - 100,000', '3digit,4digit,5digit', '1v1'],
  ['[1v1/2v2, team size 2] CHaos sYMphony Tournament [#1 - #67k]', '1 - 67,000', 'openrank,3digit,4digit,5digit', '1v1/2v2 TS2'],
  ['[BR] [3v3] Torneio Osu! BR | 1k–90k / 90k–500k', '1,000 - 90,000 / 90,000 - 500,000', '4digit,5digit,6digit', '3v3'],
  ['[STD] Mechanical Mayhem Overdraft | [Open Rank] | 4v4 TS8 |', 'Open Rank', 'openrank', '4v4 TS8'],
  ['[STD] [DACH] Trinitas Proelium | Open Rank | 3vs3 (To6)', 'Open Rank', 'openrank', '3v3 TS6'],
  ['5 digit 1v1 cup', '10,000 - 99,999', '5digit', '1v1'],
  ['7 Digit Tournament 3 [<1000PP]', '1,000,000 - 9,999,999', '', null],
  ['[STD][4v4][4000pp-7200pp] Hello! Shanden Cup', null, '', '4v4'],
  ['ORSC! (Fun cup) 2026-2027 [6.4-7.0*] [TS1-2]', null, '', 'TS1-2'],
];

for (const [title, rank, roles, team] of RANK_AND_TEAM_TITLES) {
  test(`rank and team: ${title}`, () => {
    const foundRank = readRank(title);
    assert.equal(foundRank && showRank(foundRank), rank);
    assert.equal(rolesToPing(foundRank).join(), roles);
    assert.equal(showTeam(readTeam(title)), team);
  });
}

// Title, region, whether a North American server gets it
const REGION_TITLES = [
  ['[STD] [2v2 TS3] | Silly Panda Cup | 10k-99,999 NO BWS', 'International', true],
  ['[STD][NA ONLY] the wuaffle house [1v1][500-inf]', 'North America', true],
  ['[STD | 10k-100k] 5 Digit Canadian 1v1 Tournament 7', 'Canada', true],
  ['[STD, Texas-only] Texas Fall Throwdown | 2v2 TS2', 'United States', true],
  ["[AMERICAS, STD, Open Rank] Cyberoni's All-Star Americas Showdown 2", 'Americas', true],
  ['7 Digit Tournament 3 [<1000PP] [International, STD]', 'International', true],
  ['[STD][1v1][ITA ONLY] 5 Digit Italian Cup 2027', 'Italy', false],
  ["[TR/STD] 112'nin Son Kiş Turnuvası", 'Turkey', false],
  ['osu!Kazakhstan Community Cup 7 [STD, 1v1] (KZ And KG Only)', 'Kazakhstan, Kyrgyzstan', false],
  ['[STD][UK LAN] EPIC49 1v1 Tournament', 'United Kingdom', false],
  ['[STD] 6 Digit European Cup 2027 | 100k-999k', 'Europe', false],
  ['[STD][RU-speaking] ORSC! (Fun cup) [2v2][5k-999k]', 'International (Russian-speaking)', false],
  ['[STD, SPEAK RU ONLY] #74 week Shawonovo Pool cup (weekly)', 'International (Russian-speaking)', false],
];

for (const [title, region, isWanted] of REGION_TITLES) {
  test(`region: ${title}`, () => {
    assert.equal(showRegion(readRegion(title)), region);
    assert.equal(suitsServer(readRegion(title), NORTH_AMERICAN_SERVER), isWanted);
  });
}

// Title, whether players can sign up
const SIGNUP_TITLES = [
  ['[STD] [1v1 | Open Rank] Colorado LAN Duels [PLAYER AND STAFF REGS OPEN]', 'open'],
  ['the wuaffle house [1v1][500-inf] REGS & STAFF REGS OPEN', 'open'],
  ["[STAFF REGS OPEN] [STD] Maty's Cup 2027 (MC27)", 'staff'],
  ['osu! Emirates Cup 2027 (Player Regs closed, Staff Regs open)', 'staff'],
  ['[osu!catch] UK Catch Tournament 2026 (Staff Wanted)', 'staff'],
  ['Hidden Cup: Chapter Golden Lily | Team, FA & Staff Regs Closed!', 'over'],
  ["[STD] [CONCLUDED, Open Rank, 2v2 TS2] Mavo's Blitz Brawl Rewind", 'over'],
];

for (const [title, status] of SIGNUP_TITLES) {
  test(`signups: ${title}`, () => assert.equal(signupStatus(title), status));
}

test('a silent title uses the description to see if a post only wants staff', () => {
  assert.equal(signupStatus('[STD] Quiet Cup', 'Staff Regs Form'), 'staff');
  assert.equal(signupStatus('[STD] Quiet Cup', 'Staff Regs Form\nPlayer Regs Form'), 'open');
});

test('game modes', () => {
  assert.equal(isStandard('[STD][LAZER] A cup'), true);
  assert.equal(isStandard('[o!m 4k] 4k Ex-Yu Mania Cup'), false);
  assert.equal(isStandard('[TW only] Rookie Teaching Cup (2v2, TW5k-∞)'), null);
});

test('a vague rank uses the clearer range in the description', () => {
  const clearedUp = clearUpRank(readRank('Cup 1-10K'), 'Rank: 1,000 - 10,000');
  assert.equal(showRank(clearedUp), '1,000 - 10,000');
});

test('descriptions with tiers give one range per tier', () => {
  const rank = readRankFromDescription('Tier 1: Open Rank\nTier 2: 99k - 3k\nTier 3: 100k+');
  assert.equal(showRank(rank), 'Open Rank / 3,000 - 99,000 / 100,000+');
});

test('dates in a description are not ranks', () => {
  assert.equal(readRankFromDescription('Registration: 2026/12/01 ~ 2026/12/23'), null);
});

test('details missing from the title come from the description', () => {
  const details = readDetails({
    title: "Maty's Cup 2027",
    description: 'MC27 is an international 6-digit 1v1 tournament.',
    links: [],
    createdTime: Date.parse('2026-12-20'),
  });
  assert.equal(showRank(details.rank), '100,000 - 999,999');
  assert.equal(showTeam(details.team), '1v1');
  assert.deepEqual(details.source, { rank: 'description', team: 'description', dates: 'description' });
});

// ---------------------------------------------------------------- Dates
// The wording is from real posts. Each has the day it was posted, its schedule, and what the bot should show.

const { readDates, readTypedPeriod, showPeriod } = require('../readers/dates');

const SCHEDULES = [
  ['Black Vultures Open Tournament', '2026-11-03', 'Nov 3 – Nov 16', 'Nov 30 – Jan 18',
    'Registrations: Nov 3rd - Nov 16\nScreening: Nov 16 - Nov 29\nQualifiers: Nov 30 - Dec 7\nFinals: Dec 28 - Jan 11\n'
    + 'Grand Finals: Jan 11 - Jan 18'],
  ["Bens' Exchange Program", '2026-12-13', 'Dec 14 – Dec 28', 'Jan 16 – Feb 28',
    'Registration Period: December 14, 2026 - December 28, 2026 @ 11:59UTC\n'
    + 'Screening Period: December 29, 2026 - January 11, 2027\nQualifiers: January 16, 2027 - January 17, 2027\n'
    + 'Grand Finals: February 27, 2027 - February 28, 2027'],
  ['5 Digit World Cup 2026', '2026-01-24', 'Jan 24 – Feb 6', 'Mar 3 – May 3',
    'Player registrations: January 24 - February 6, 23:59 UTC\nTeam submission deadline: February 16, 23:59 UTC\n'
    + 'Qualifiers showcase: TBD Late February\nQualifiers: March 3 - March 8, 20:59 UTC\nGrand Finals: May 2 - May 3'],
  ['osu! Love Live! Tournament 3', '2026-12-03', 'Dec 3 – Jan 3', 'Jan 12 – Feb 28',
    'Registration: 3rd December - 3rd January\nScreening: 4th January - 12th January\n'
    + 'Qualifiers: 12th January - 17th January\nGrand Finals: 23th February - 28th February'],
  ['Silly Panda Cup', '2026-12-28', 'Dec 28 – Jan 10', 'Jan 29 – Mar 22',
    'Registration -> Dec 28th - Jan 10th\nScreening Period -> TBD\nQualifiers -> Jan 29th - Feb 1st\n'
    + 'Grandfinals -> Mar 19th - Mar 22nd'],
  ['the wuaffle house', '2026-12-15', 'Dec 15 – Jan 10', 'Dec 15 – Feb 14',
    'Announcement -> 12/15/26\nRegistration -> 12/15/26 - 1/10/27\nQualifiers -> 12/15/26 - 1/10/27\n'
    + 'Grand Finals -> 2/13/27 - 2/14/27'],
  ["Jeong's Asia Tournament", '2026-12-01', 'Dec 1 – Dec 23', null, 'Registration Open : 2026/12/01 ~ 2026/12/23'],
  ["Croissant's Lazer Ragebait", '2026-12-28', 'Dec 28 – Jan 6', null,
    'Team sign-ups run December 28 to January 6, 23:59. Players can be added until January 8.'],
  ['day first', '2026-12-01', 'Dec 1 – Dec 20', 'Jan 5 – Jan 30',
    'Registration: 01/12/2026 - 20/12/2026\nQualifiers: 05/01/2027 - 06/01/2027\nFinals: 30/01/2027'],
  ['separate lines', '2026-12-01', 'Dec 5 – Dec 20', 'Jan 16 – Jan 17',
    'Registrations open: Dec 5\nRegistrations close: Dec 20\nStaff registrations close: Dec 9\nFinals: January 16-17'],
  ['headings', '2026-12-01', 'Dec 1 – Dec 20', 'Jan 9 – Jan 10', 'REGISTRATION\nDec 1 - Dec 20\nQUALIFIERS\n9-10 January'],
  ['no dates', '2026-12-29', null, null, 'Staff Regs Form!\nPrizes (AS OF NOW)\nRound of 16 is best of 9\nFinals (7.6*)'],
];

for (const [name, posted, registration, tournament, text] of SCHEDULES) {
  test(`dates: ${name}`, () => {
    const dates = readDates(text, Date.parse(posted));
    assert.equal(dates.registration && showPeriod(dates.registration), registration);
    assert.equal(dates.tournament && showPeriod(dates.tournament), tournament);
  });
}

test('registration ends at the time the post gives, or at the end of the day', () => {
  const end = text => new Date(readDates(text, Date.parse('2026-12-13')).registration.end).toISOString();
  assert.equal(end('Registration: December 14 - December 28 @ 11:59UTC'), '2026-12-28T11:59:00.000Z');
  assert.equal(end('Registration: December 14 - January 3'), '2027-01-03T23:59:00.000Z');
});

test('dates typed in the edit form', () => {
  const show = text => { const period = readTypedPeriod(text, Date.parse('2026-11-03')); return period && showPeriod(period); };
  assert.equal(show('Nov 3 - Nov 16'), 'Nov 3 – Nov 16');
  assert.equal(show('Nov 3 – Nov 16'), 'Nov 3 – Nov 16');
  assert.equal(show('until Nov 16'), 'until Nov 16');
  assert.equal(show('Jan 16-17'), 'Jan 16 – Jan 17');
  assert.equal(show('soon'), null);
});

// ---------------------------------------------------------------- What a post has

const { readCriteria } = require('../readers/criteria');

test('a well-run tournament has everything', () => {
  const links = [
    { url: 'https://docs.google.com/spreadsheets/d/1', label: 'Main Sheet' },
    { url: 'https://discord.gg/abc', label: 'Discord' },
    { url: 'https://docs.google.com/document/d/1', label: 'Rules' },
    { url: 'https://forms.gle/a', label: 'Staff Registrations' },
    { url: 'https://forms.gle/b', label: 'Team Registrations' },
  ];
  const criteria = readCriteria('Host: A\nReferees: B, C\nStreamer: D', links);
  assert.deepEqual(criteria, { signupLink: true, rules: true, mainSheet: true, discord: true, staffList: true });
});

test('a staff form or a report form is not a player signup link', () => {
  const links = [
    { url: 'https://forms.gle/a', label: 'Staff Registration' },
    { url: 'https://tcomm.hivie.tn/reports', label: 'Tournament Reports Form' },
  ];
  assert.equal(readCriteria('', links).signupLink, false);
});

test('a rules heading counts, but a passing mention does not', () => {
  assert.equal(readCriteria('MATCH PROCEDURE\n1. Be on time', []).rules, true);
  assert.equal(readCriteria('Anyone who breaks the rules will be removed from the tournament.', []).rules, false);
});

test('titles from finished tournaments and extra suffixes', () => {
  assert.equal(signupStatus('[STD] 5 Digit United States Cup 2026 [10k - 99.9k] (Winner: New Jersey!!)'), 'over');
  assert.equal(showRank(readRank('[STD] [1v1] [900-10,500k] [PLAYER/STAFF REGS OPEN] | MWS, Whisked')), '900 - 10,500');
});

// ---------------------------------------------------------------- Short names

const { shortenTitle } = require('../readers/names');

const SHORT_NAMES = [
  ['[STD] Black Vultures Open Tournament, 3v3 TS5 [REGISTRATIONS OPEN]', 'Black Vultures Open Tournament'],
  ['[STD] [2v2 TS3] | Silly Panda Cup | 10k-99,999 NO BWS | Registrations Open!', 'Silly Panda Cup'],
  ['[STD][NA ONLY] the wuaffle house [1v1][500-inf] REGS & STAFF REGS OPEN', 'the wuaffle house'],
  ['[STD | 10k-100k] 5 Digit Canadian 1v1 Tournament 7', '5 Digit Canadian Tournament 7'],
  ['[STD]SMST 86 1-10K [Open]', 'SMST 86'],
  ['[STD | 1v1 | Open Rank] The Bronco Brawl osu! LAN (Fall 2026)', 'The Bronco Brawl osu! LAN'],
  ['[STD] 6 Digit European Cup 2027 | 100k-999k | REGS OPEN', '6 Digit European Cup 2027'],
];

for (const [title, name] of SHORT_NAMES) {
  test(`short name: ${title}`, () => assert.equal(shortenTitle(title), name));
}

test('individual players and teams can register separately', () => {
  const text = 'Individual registration opens – December 18th, as of Forum Post Release\n'
    + 'Individual registration ends*, Team registration opens – January 10th at 23:59 UTC\n'
    + 'Team rosters lock – January 17th at 23:59 UTC (can be extended)';
  const { registration } = readDates(text, Date.parse('2026-12-18'));
  const phases = registration.phases.map(phase => `${phase.name} ${showPeriod(phase)}`);
  assert.deepEqual(phases, ['Individual Dec 18 – Jan 10', 'Team Jan 10 – Jan 17']);
  assert.equal(showPeriod(registration), 'Dec 18 – Jan 17');
});

test('"open until" is when registration ends', () => {
  const { registration } = readDates('Registration is open until December 20', Date.parse('2026-12-01'));
  assert.equal(showPeriod(registration), 'until Dec 20');
});

test('a region that is only assumed says so', () => {
  assert.equal(readRegion('[STD] Silly Panda Cup').source, 'assumed');
  assert.equal(readRegion('7 Digit Tournament 3 [International, STD]').source, 'tag');
});

test('"teams of up to 6 players" is a team size', () => {
  assert.equal(showTeam(readTeam('Matches are 3v3, with teams of up to 6 players.')), '3v3 TS6');
});
