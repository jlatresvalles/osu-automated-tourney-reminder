// Checks whether a post has what well-run tournaments usually have.
// Each check is true if the post has it. Links look like { url, label }.

const FORM = /forms\.gle|docs\.google\.com\/forms|\bform/i;
const NOT_FOR_PLAYERS = /staff|report|feedback|complain|tcomm/i;       // Other kinds of forms
const SIGNUP_LABEL = /\bregs?\b|regist|sign[\s-]?up|\bjoin\b/i;
const RULES_LABEL = /\brules?\b|rulebook/i;
const RULES_HEADING = /^\W*(?:[\w']+\s+){0,3}(?:rules?|procedures?)\W*$/im;   // "Rules" or "MATCH PROCEDURE"
const STAFF_ROLES = ['host', 'referee', 'streamer', 'commentator', 'mappooler', 'playtester', 'tester', 'sheeter', 'gfx'];
const FEWEST_STAFF_ROLES = 3;                                          // Fewer could just be a mention

function readCriteria(description, links) {
  const hasLink = isMatch => links.some(isMatch);
  const staffRoles = STAFF_ROLES.filter(role => new RegExp(String.raw`\b${role}s?\b`, 'i').test(description));

  return {
    signupLink: hasLink(({ url, label }) =>
      !NOT_FOR_PLAYERS.test(url + label) && (FORM.test(url + label) || SIGNUP_LABEL.test(label))),
    rules: RULES_HEADING.test(description)
      || hasLink(({ url, label }) => RULES_LABEL.test(label) || url.includes('docs.google.com/document')),
    mainSheet: hasLink(({ url, label }) => url.includes('docs.google.com/spreadsheets') || /\bsheet\b/i.test(label)),
    discord: hasLink(({ url, label }) => /discord\.(?:gg|com)/i.test(url) || /discord/i.test(label)),
    staffList: staffRoles.length >= FEWEST_STAFF_ROLES,
  };
}

module.exports = { readCriteria };
