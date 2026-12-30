// Works out which countries and languages a tournament is for.
// Every region is a list of countries, so "North America" and "Canada only" can be compared directly.

// Name | tags used on the forum | other names used in titles
const COUNTRIES = `
United States | US USA PNW | american america u.s.a.
Canada | CAN | canadian
Mexico | MX MEX | méxico mexican mexicano
Brazil | BR BRA | brasil brazilian brasileiro brasileira
Argentina | AR ARG | argentinian argentine argentino
Chile | CL CHL | chilean chileno
Peru | PE PER | perú peruvian peruano
Colombia | CO COL | colombian colombiano
Venezuela | VE VEN | venezuelan venezolano
Ecuador | EC ECU | ecuadorian ecuatoriano
Uruguay | UY URU | uruguayan
Costa Rica | CR CRC | costarican
United Kingdom | UK GB GBR | british england scotland scottish wales
Ireland | IE IRL | irish
France | FR FRA | french français française
Germany | DE GER DEU | german deutsche deutschland
Austria | AT AUT | austrian
Switzerland | CH SUI |
Italy | IT ITA | italian italia italiano italiana
Spain | ES ESP | spanish españa español
Portugal | PT POR PRT | portuguese português
Netherlands | NL NED NLD | dutch nederland
Belgium | BE BEL | belgian
Poland | PL POL | polska polski
Czechia | CZ CZE | czech
Slovakia | SK SVK | slovak
Hungary | HU HUN | hungarian magyar
Romania | RO ROU | romanian
Bulgaria | BG BGR BUL | bulgarian
Greece | GR GRE | greek
Croatia | HR CRO HRV | croatian
Serbia | RS SRB | serbian
Bosnia | BA BIH | bosnian
Slovenia | SI SLO SVN | slovenian
Montenegro | MNE | montenegrin
North Macedonia | MK MKD | macedonian
Albania | AL ALB | albanian
Norway | NO NOR | norwegian norges norge
Sweden | SE SWE | swedish svenska
Denmark | DK DEN DNK | danish dansk
Finland | FI FIN | finnish suomi
Iceland | IS ISL | icelandic
Estonia | EE EST | estonian
Latvia | LV LAT LVA | latvian
Lithuania | LT LTU | lithuanian
Ukraine | UA UKR | ukrainian
Russia | RU RUS | russian
Belarus | BY BLR | belarusian
Moldova | MD MDA | moldovan
Kazakhstan | KZ KAZ | kazakh
Kyrgyzstan | KG KGZ | kyrgyz
Uzbekistan | UZ UZB | uzbek
Armenia | AM ARM | armenian
Azerbaijan | AZ AZE | azerbaijani
Turkey | TR TUR | turkish türkiye türk
Israel | IL ISR | israeli
Saudi Arabia | KSA SAU | saudi
United Arab Emirates | UAE ARE | emirates emirati
Egypt | EG EGY | egyptian
Morocco | MA MAR | moroccan
South Africa | ZA RSA | south-african
India | IN IND | indian
Pakistan | PK PAK | pakistani
Bangladesh | BD BGD | bangladeshi
Sri Lanka | LK LKA | sri-lankan
Nepal | NP NPL | nepali
China | CN CHN | chinese 中国
Taiwan | TW TWN | taiwanese 台灣 台湾
Hong Kong | HK HKG |
Japan | JP JPN | japanese 日本
South Korea | KR KOR | korea korean 한국
Mongolia | MN MNG | mongolian
Indonesia | ID IDN INA | indonesian
Malaysia | MY MYS MAS | malaysian
Singapore | SG SGP | singaporean
Philippines | PH PHL PHI | filipino pinoy
Thailand | TH THA | thai
Vietnam | VN VNM VIE | vietnamese
Australia | AU AUS | australian
New Zealand | NZ NZL |
`.trim().split('\n').map(line => {
  const [name, tags, others] = line.split('|').map(part => part.trim());
  return { name, tags: tags.split(' '), others: others ? others.split(' ').map(word => word.replaceAll('-', ' ')) : [] };
});

const NORDICS = 'Norway, Sweden, Denmark, Finland, Iceland';
const BALTICS = 'Estonia, Latvia, Lithuania';
const DACH = 'Germany, Austria, Switzerland';
const BALKANS = 'Croatia, Serbia, Bosnia, Slovenia, Montenegro, North Macedonia, Albania, Bulgaria, Romania, Greece';
const NORTH_AMERICA = 'United States, Canada, Mexico';
const SOUTH_AMERICA = 'Brazil, Argentina, Chile, Peru, Colombia, Venezuela, Ecuador, Uruguay';
const CIS = 'Russia, Belarus, Moldova, Kazakhstan, Kyrgyzstan, Uzbekistan, Armenia, Azerbaijan';
const EUROPE = [
  NORDICS, BALTICS, DACH, BALKANS, 'United Kingdom, Ireland, France, Italy, Spain, Portugal, Netherlands, Belgium',
  'Poland, Czechia, Slovakia, Hungary, Ukraine, Russia, Belarus, Moldova',
].join(', ');
const SOUTH_ASIA = 'India, Pakistan, Bangladesh, Sri Lanka, Nepal';
const SOUTHEAST_ASIA = 'Indonesia, Malaysia, Singapore, Philippines, Thailand, Vietnam';
const EAST_ASIA = 'China, Taiwan, Hong Kong, Japan, South Korea, Mongolia';

// Name, tags, other names, countries
const GROUPS = [
  ['North America', ['NA'], ['north american'], NORTH_AMERICA],
  ['South America', [], ['south american'], SOUTH_AMERICA],
  ['Latin America', ['LATAM'], ['latam', 'latin american'], `${SOUTH_AMERICA}, Mexico, Costa Rica`],
  ['Americas', [], ['the americas'], `${NORTH_AMERICA}, ${SOUTH_AMERICA}, Costa Rica`],
  ['Europe', ['EU'], ['european'], EUROPE],
  ['Nordics', [], ['nordic', 'scandinavia', 'scandinavian'], NORDICS],
  ['Baltics', [], ['baltic'], BALTICS],
  ['DACH', ['DACH'], [], DACH],
  ['Balkans', [], ['balkan', 'ex yu', 'ex-yu'], BALKANS],
  ['Benelux', [], [], 'Belgium, Netherlands'],
  ['CIS', ['CIS'], [], CIS],
  ['Asia', [], ['asian'], `${SOUTH_ASIA}, ${SOUTHEAST_ASIA}, ${EAST_ASIA}`],
  ['South Asia', [], ['south asian'], SOUTH_ASIA],
  ['Southeast Asia', ['SEA'], ['southeast asian'], SOUTHEAST_ASIA],
  ['East Asia', [], ['east asian'], EAST_ASIA],
  ['Oceania', ['OCE', 'ANZ'], ['oceanic'], 'Australia, New Zealand'],
  ['Middle East', ['MENA'], [], 'Turkey, Israel, Saudi Arabia, United Arab Emirates, Egypt, Morocco'],
].map(([name, tags, others, countries]) => ({ name, tags, others, countries: countries.split(', ') }));

// State tournaments count as United States. Georgia is left out, because it's also a country.
const US_STATES = [
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'socal', 'norcal', 'colorado', 'connecticut',
  'delaware', 'florida', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana',
  'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska',
  'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio',
  'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas',
  'utah', 'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming', 'pacific northwest',
];
COUNTRIES.find(country => country.name === 'United States').others.push(...US_STATES);

const REGIONS = [
  ...GROUPS,
  ...COUNTRIES.map(country => ({ ...country, countries: [country.name] })),
];

const REGION_BY_TAG = new Map();
const REGION_BY_NAME = new Map();
for (const region of REGIONS) {
  for (const tag of region.tags) REGION_BY_TAG.set(tag, region);
  for (const name of [region.name.toLowerCase(), ...region.others]) REGION_BY_NAME.set(name, region);
}

// ---------------------------------------------------------------- Text patterns

// Any region name on its own, as in "5 Digit Canadian 1v1 Tournament 7".
// Longer names go first, so "New Mexico" isn't read as Mexico.
const NAMES_LONGEST_FIRST = [...REGION_BY_NAME.keys()]
  .sort((a, b) => b.length - a.length)
  .map(name => name.replaceAll('.', '\\.'));
const REGION_NAME = new RegExp(`(?<!\\p{L})(?:${NAMES_LONGEST_FIRST.join('|')})(?!\\p{L})`, 'giu');

// Everything that separates tags in a title, as in "[TR/STD]" or "(KZ And KG Only)"
const TAG_SEPARATOR = /[[\](){}|/,&+]|\band\b/i;

// A tag right before "only", as in "9,000 - 99,999 BWS 1v1 | USA ONLY"
const TAG_ONLY = /\b([A-Z]{2,5})[\s-]+only\b/gi;

const INTERNATIONAL = new RegExp([
  String.raw`\binternational\b`,
  'worldwide',
  String.raw`\b(?:all|any|every)\s+(?:countr(?:y|ies)|regions?)\b`,          // "open to all countries"
  String.raw`no\s+region(?:al)?\s*(?:lock|restriction|limit)`,               // "no region lock"
  String.raw`region[\s-]*free`,
].join('|'), 'i');

// "[STD, RU-SPEAKING]" or "SPEAK RU ONLY"
const LANGUAGE_RULE = /[\p{L}]+[\s-]*speaking(?:\s+only)?|speak(?:ing)?\s+[\p{L}]+(?:\s+only)?/giu;

// A line in a description about who can join
const JOIN_RULE = /\bonly\b|must be from|eligib|\b(?:region|country|countries)\s*:/i;

// ---------------------------------------------------------------- Languages

const LANGUAGE_TAGS = {
  English: ['EN', 'ENG'],
  Russian: ['RU', 'RUS'],
  Chinese: ['CN', '中文'],
  Japanese: ['JP', '日本語'],
  Korean: ['KR'],
  Spanish: ['ES', 'ESP'],
  Portuguese: ['PT', 'BR'],
  French: ['FR'],
  German: ['DE', 'GER'],
  Italian: ['IT', 'ITA'],
  Polish: ['PL'],
  Turkish: ['TR'],
  Indonesian: ['ID'],
  Vietnamese: ['VN'],
  Thai: ['TH'],
};

// How much of a description has to use an alphabet before the bot counts it as that language.
// Japanese goes before Chinese and needs less, because Japanese text also uses Chinese characters.
const ALPHABETS = [
  { language: 'Japanese', letters: /[\p{Script=Hiragana}\p{Script=Katakana}]/gu, share: 0.2 },
  { language: 'Chinese', letters: /\p{Script=Han}/gu, share: 0.5 },
  { language: 'Korean', letters: /\p{Script=Hangul}/gu, share: 0.5 },
  { language: 'Russian', letters: /\p{Script=Cyrillic}/gu, share: 0.5 },
];
const FEWEST_LETTERS = 100;                // Shorter descriptions don't say enough to tell the language

// Find the language players have to speak, or null if there isn't one
function readLanguage(title, description) {
  for (const [language, tags] of Object.entries(LANGUAGE_TAGS)) {
    const names = [language, ...tags].join('|');
    const rule = new RegExp(`(?<!\\p{L})(?:${names})[\\s-]*speak|speak(?:ing|s)?\\s+(?:${names})(?!\\p{L})`, 'iu');
    if (rule.test(title)) return language;
  }
  if (title.includes('中文')) return 'Chinese';
  if (title.includes('日本語')) return 'Japanese';

  const count = pattern => description.match(pattern)?.length ?? 0;
  const letterCount = count(/\p{L}/gu);
  if (letterCount < FEWEST_LETTERS) return null;
  const alphabet = ALPHABETS.find(({ letters, share }) => count(letters) / letterCount > share);
  return alphabet?.language ?? null;
}

// ---------------------------------------------------------------- Reading regions

// Find tags that stand on their own, like [TR/STD], (KZ and KG only), [UK LAN] or | BR |
function findRegionTags(title) {
  const parts = title.split(TAG_SEPARATOR).map(part => part.replace(/[\s-]*\b(?:only|LAN)\b.*$/i, '').trim());
  const tagsWithOnly = [...title.matchAll(TAG_ONLY)].map(([, tag]) => tag.toUpperCase());
  return [...parts, ...tagsWithOnly].map(tag => REGION_BY_TAG.get(tag)).filter(Boolean);
}

function findRegionNames(text) {
  return [...text.matchAll(REGION_NAME)].map(([name]) => REGION_BY_NAME.get(name.toLowerCase()));
}

function combineRegions(regions, source) {
  const uniqueRegions = [...new Set(regions)];
  return {
    names: uniqueRegions.map(region => region.name),
    countries: [...new Set(uniqueRegions.flatMap(region => region.countries))],
    source,
  };
}

function international(source) {
  return { names: ['International'], countries: [], source };
}

// Work out who a tournament is for.
//   names:      what to show, such as ['Canada']
//   countries:  the countries that can join. Empty means everyone, as far as the bot can tell
//   source:     'tag' if it's stated clearly, like [TR], "Italy only" or "international",
//               'name' for "Canadian Cup", 'description', or 'assumed' if the post doesn't mention a region
//   language:   a language players have to speak, or null
function readRegion(title, description = '') {
  return { ...findRegion(title, description), language: readLanguage(title, description) };
}

function findRegion(title, description) {
  const titleWithoutLanguage = title.replace(LANGUAGE_RULE, ' ');
  const tags = findRegionTags(titleWithoutLanguage);
  const names = findRegionNames(titleWithoutLanguage);
  const saysOnly = /\bonly\b/i.test(titleWithoutLanguage);

  if (tags.length || (names.length && saysOnly)) return combineRegions([...tags, ...names], 'tag');
  if (INTERNATIONAL.test(title)) return international('tag');

  // A "Canadian Cup" that says it's international needs a second look
  if (INTERNATIONAL.test(description)) return international(names.length ? 'description' : 'tag');
  if (names.length) return combineRegions(names, 'name');

  const joinRules = description.split('\n').filter(line => JOIN_RULE.test(line));
  const namesInRules = joinRules.map(findRegionNames).find(found => found.length);
  if (namesInRules) return combineRegions(namesInRules, 'description');
  return international('assumed');
}

// Read a list typed by a person, such as "United States, Canada". Returns null if something isn't a region.
function parseRegions(text) {
  if (/^\s*international\s*$/i.test(text)) return international('you');
  const parts = text.split(',').map(part => part.trim()).filter(Boolean);
  const regions = parts.map(part => REGION_BY_TAG.get(part.toUpperCase()) ?? REGION_BY_NAME.get(part.toLowerCase()));
  return regions.length && regions.every(Boolean) ? combineRegions(regions, 'you') : null;
}

// ---------------------------------------------------------------- Using regions

// Whether a tournament suits a server. Anything the bot can't tell counts as a yes,
// so nothing is hidden by mistake.
function suitsServer(region, wanted) {
  const isOpenToAll = !region.countries.length || !wanted.countries.length;
  const countriesFit = isOpenToAll || region.countries.some(country => wanted.countries.includes(country));
  const languageFits = !region.language || !wanted.languages.length || wanted.languages.includes(region.language);
  return countriesFit && languageFits;
}

function showRegion(region) {
  const names = region?.names?.join(', ') || 'Not given';
  return region?.language ? `${names} (${region.language}-speaking)` : names;
}

module.exports = {
  readRegion, parseRegions, suitsServer, showRegion, LANGUAGE_NAMES: Object.keys(LANGUAGE_TAGS),
};
