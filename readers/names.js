// Shortens a forum title to the tournament's name, for announcements that have closed.

// Parts of a title that aren't the name
const NOT_THE_NAME = [
  /\[[^\]]*\]|\([^)]*\)/g,                                                       // "[STD]" or "(Winner: New Jersey!!)"
  /,?\s*\b\d\s*vs?\s*\d\b(?:\s*ts\s*\d+(?:-\d+)?)?/gi,                           // ", 3v3 TS5"
  /#?\d[\d.,]*k?\s*[-–]\s*#?\d[\d.,]*k\b|\b\d+k\+/gi,                            // "1-10K" or "100k+"
  /\b(?:(?:players?|staff|teams?|regs?|registrations?|and)\b[\s&/,]*)+:?\s*(?:now\s*)?(?:open|closed)\b!*/gi,
];

// Turn "[STD] Black Vultures Open Tournament, 3v3 TS5 [REGS OPEN]" into "Black Vultures Open Tournament"
function shortenTitle(title) {
  const withoutExtras = NOT_THE_NAME.reduce((text, pattern) => text.replace(pattern, ' '), title);
  const parts = withoutExtras.split('|').map(part => part.replace(/\s+/g, ' ').trim());
  const name = parts.find(part => /\p{L}{3}/u.test(part) && !/^open rank$/i.test(part));
  return name ?? title.replace(/[[\]]/g, '');
}

module.exports = { shortenTitle };
