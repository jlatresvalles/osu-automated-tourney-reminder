// Everything the bot has to remember after a restart, kept in state.json. Each list uses the topic's ID.
//   lastCheck:     when the forum was last checked
//   seen:          topics the bot is finished with, and when each was created
//   waiting:       staff-only posts, and posts that need another try
//   drafts:        drafts with working buttons
//   announced:     announced tournaments whose registration is still open
//   failedChecks:  how many checks in a row have failed

const fs = require('fs');
const { DAY, STAFF_POST_DAYS, dataFile } = require('./settings');

const saved = { lastCheck: 0, seen: {}, waiting: {}, drafts: {}, announced: {}, failedChecks: 0 };

function load() {
  if (fs.existsSync(dataFile)) Object.assign(saved, JSON.parse(fs.readFileSync(dataFile, 'utf8'), readInfinity));
}

// Write to a second file first, so a crash can't leave a half-written one
function save() {
  const newFile = `${dataFile}.new`;
  fs.writeFileSync(newFile, JSON.stringify(saved, writeInfinity, 1));
  fs.renameSync(newFile, dataFile);
}

// JSON can't store Infinity, which is the max of ranges like "100k+"
function writeInfinity(key, value) { return value === Infinity ? 'Infinity' : value; }
function readInfinity(key, value) { return value === 'Infinity' ? Infinity : value; }

function daysOld(createdTime) { return (Date.now() - createdTime) / DAY; }

function isKnown(topicId) {
  return Boolean(saved.seen[topicId] || saved.waiting[topicId] || saved.drafts[topicId]);
}

function markSeen(topicId, createdTime) {
  saved.seen[topicId] = createdTime;
  delete saved.waiting[topicId];
}

// Forget topics that are too old to be drafted again, so the file stays small
function forgetOldTopics() {
  for (const [topicId, createdTime] of Object.entries(saved.seen)) {
    if (daysOld(createdTime) > STAFF_POST_DAYS) delete saved.seen[topicId];
  }
  for (const [topicId, { createdTime }] of Object.entries(saved.waiting)) {
    if (daysOld(createdTime) > STAFF_POST_DAYS) delete saved.waiting[topicId];
  }
  for (const [topicId, { createdTime }] of Object.entries(saved.announced)) {
    if (daysOld(createdTime) > STAFF_POST_DAYS) delete saved.announced[topicId];
  }
}

module.exports = { saved, load, save, daysOld, isKnown, markSeen, forgetOldTopics };
