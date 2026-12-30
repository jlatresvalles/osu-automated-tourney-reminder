// Reads which game mode a post is about, and whether players can sign up yet.

// ---------------------------------------------------------------- Game mode

// "[STD]", "osu!std" or "[osu!Standard]"
const STANDARD = /\bstd\b|osu!?\s*std|o!std|\bstandard\b/i;

// "[CTB]", "[o!m 4k]" or "osu!catch". A rank such as "4k-10k" isn't the mania mode 4K.
const OTHER_MODE = /mania|\bctb\b|catch|taiko|o!m|sentakki|stki|(?<![-–\d]\s*)\b[47]k\b(?!\s*[-–+])/i;

// Returns true for osu!standard, false for another mode, and null if the text doesn't say
function isStandard(text) {
  if (STANDARD.test(text)) return true;
  return OTHER_MODE.test(text) ? false : null;
}

// ---------------------------------------------------------------- Signups

const SIGNUPS = String.raw`(?:regs?|registrations?|sign[\s-]?ups?)`;

const PLAYERS_CAN_SIGN_UP = new RegExp([
  String.raw`players?(?:(?!clos|soon).){0,30}open`,                          // "[Player Regs OPEN]"
  String.raw`\b${SIGNUPS}\s*(?:&|and|\+)\s*staff(?:(?!clos).)*open`,         // "REGS & STAFF REGS OPEN"
  String.raw`(?<!staff\s*)\b${SIGNUPS}\W*(?:are\s*)?(?:now\s*)?open`,        // "Registrations Open!"
].join('|'), 'i');

const STAFF_CAN_SIGN_UP = /staff[^,|\])]*open/i;                             // "[STAFF REGS OPEN]"
const IS_OVER = /\bclosed\b|concluded|\bended\b|finished|ongoing|in progress|cancell?ed|\bwinners?\s*:/i;

// "Staff Regs Form" or "staff application"
const STAFF_FORM = /staff\s*(?:\w+\s*)?(?:regs?|registrations?|applications?|sign[\s-]?ups?|forms?)/gi;
const ANY_SIGNUP = /\bregs?\b|regist|sign[\s-]?up/i;

// Returns 'open' if players can sign up, 'staff' if a post only wants staff so far, or 'over'
function signupStatus(title, description = '') {
  if (PLAYERS_CAN_SIGN_UP.test(title)) return 'open';
  if (STAFF_CAN_SIGN_UP.test(title)) return 'staff';
  if (IS_OVER.test(title)) return 'over';
  if (/staff/i.test(title)) return 'staff';

  // The title doesn't say, so see if the description only asks for staff
  const withoutStaffForms = description.replace(STAFF_FORM, '');
  const hasStaffForm = withoutStaffForms !== description;
  const hasPlayerForm = ANY_SIGNUP.test(withoutStaffForms);
  return hasStaffForm && !hasPlayerForm ? 'staff' : 'open';
}

module.exports = { isStandard, signupStatus };
