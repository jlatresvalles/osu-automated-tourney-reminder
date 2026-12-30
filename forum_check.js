// Looks through the forum for new tournaments, and decides which ones get a draft.

const osu = require('./osu');
const settings = require('./settings');
const { saved, save, daysOld, isKnown, markSeen, forgetOldTopics } = require('./saved');
const { postDraft } = require('./drafts');
const { client, logError } = require('./discord_client');
const { updateAnnouncements } = require('./announcements');
const { isStandard, signupStatus } = require('./readers/signups');
const { readDetails, isMissingSomething, addImageText } = require('./readers/details');
const { readRegion, suitsServer, showRegion } = require('./readers/regions');

let isChecking = false;
let skippedForRegion = [];                 // Tournaments for other regions, from the latest check

// Look for new tournaments. Returns a short summary, or null if a check is already running.
async function checkForum() {
  if (isChecking) return null;
  isChecking = true;
  skippedForRegion = [];
  try {
    const startTime = Date.now();
    const topics = await osu.recentTopics(saved.lastCheck);
    topics.forEach(sortNewTopic);
    const newDrafts = await openWaitingTopics();
    await updateAnnouncements();

    saved.lastCheck = startTime;
    forgetOldTopics();
    save();
    return summarize(newDrafts);
  } finally {
    isChecking = false;
  }
}

// Open every topic that is due for a look. Returns how many got a draft.
async function openWaitingTopics() {
  let newDrafts = 0;
  for (const [topicId, { createdTime, openedTime }] of Object.entries(saved.waiting)) {
    if (Date.now() - openedTime < settings.RECHECK_AFTER) continue;
    try {
      if (await openTopic(topicId)) newDrafts++;
    } catch (error) {
      // One bad post can't stop the others. It gets another try next time.
      console.error(`Couldn't check topic ${topicId}: ${error.message}`);
      if (error.status === 404) markSeen(topicId, createdTime);
      if (error.status === 429) throw error;             // osu! asked the bot to slow down, so stop this check
    }
    save();
  }
  return newDrafts;
}

function summarize(newDrafts) {
  const lines = [
    `New drafts: ${newDrafts}. Posts I'm still watching: ${Object.keys(saved.waiting).length}. `
      + `For other regions: ${skippedForRegion.length}.`,
    ...skippedForRegion.map(title => `-# ${title}`),
  ];
  const summary = lines.join('\n');
  console.log(`Checked the forum. ${summary}`);
  return summary;
}

// ---------------------------------------------------------------- Deciding about one topic

// Decide from the title alone whether a new topic is worth opening
function sortNewTopic(topic) {
  if (isKnown(topic.id)) return;
  const createdTime = Date.parse(topic.created_at);
  const status = signupStatus(topic.title);
  const oldestAllowed = status === 'staff' ? settings.STAFF_POST_DAYS : settings.NEW_POST_DAYS;

  const isUnwanted = daysOld(createdTime) > oldestAllowed
    || status === 'over'
    || isStandard(topic.title) === false
    || isForOtherRegion(topic.title, readRegion(topic.title), ['tag']);

  if (isUnwanted) markSeen(topic.id, createdTime);
  else saved.waiting[topic.id] = { createdTime, openedTime: 0 };
}

// Open a topic and post a draft if players can sign up. Returns true if it posted one.
async function openTopic(topicId) {
  const topic = await osu.getTopic(topicId);
  const status = signupStatus(topic.title, topic.description);
  if (status === 'staff') {
    saved.waiting[topicId] = { createdTime: topic.createdTime, openedTime: Date.now() };
    return false;
  }

  const isStandardMode = isStandard(topic.title) ?? isStandard(topic.description);
  const region = readRegion(topic.title, topic.description);
  if (status === 'over' || isStandardMode === false || isForOtherRegion(topic.title, region, ['tag', 'name'])) {
    markSeen(topicId, topic.createdTime);
    return false;
  }

  const details = await readTopic(topic);
  const isJustChat = isStandardMode === null && !details.rank && !details.team.format;
  if (isJustChat) {
    markSeen(topicId, topic.createdTime);
    return false;
  }

  await postDraft(topic, details, { canSendItself: true });
  return true;
}

// Whether a tournament is clearly for another region. A region that only comes from the description
// isn't clear enough, so that tournament still gets a draft.
function isForOtherRegion(title, region, clearSources) {
  const isClear = region.language || clearSources.includes(region.source);
  if (!isClear || suitsServer(region, settings.wanted)) return false;
  skippedForRegion.push(`${title} (${showRegion(region)})`);
  return true;
}

// Read the title and description, then the images if something is still missing
async function readTopic(topic) {
  const details = readDetails(topic);
  const [bannerUrl, ...otherImageUrls] = topic.imageUrls.slice(0, settings.IMAGES_TO_READ);
  details.banner = bannerUrl ? await osu.downloadImage(bannerUrl) : null;

  const useImage = async image => addImageText(details, await osu.readImage(image), topic.createdTime);
  if (details.banner && isMissingSomething(details)) await useImage(details.banner);
  for (const url of otherImageUrls) {
    if (!isMissingSomething(details)) break;
    const image = await osu.downloadImage(url);
    if (image) await useImage(image);
  }
  return details;
}

// ---------------------------------------------------------------- When to check

// Check once a day, counting from the last check, so a restart doesn't cause an extra one
function scheduleNextCheck() {
  const nextCheck = saved.lastCheck + settings.CHECK_EVERY;
  runCheckIn(Math.max(0, nextCheck - Date.now()));
}

function runCheckIn(wait) {
  setTimeout(async () => {
    const usedCheckCommand = Date.now() - saved.lastCheck < settings.CHECK_EVERY;
    if (usedCheckCommand) return scheduleNextCheck();
    try {
      await checkForum();
      await reportRecovery();
      scheduleNextCheck();
    } catch (error) {
      logError(error);
      await reportFailure(error);
      runCheckIn(settings.HOUR);
    }
  }, wait);
}

// ---------------------------------------------------------------- Telling you when something breaks

async function reportFailure(error) {
  saved.failedChecks++;
  save();
  if (saved.failedChecks !== settings.FAILURES_BEFORE_WARNING) return;   // Only once, not every hour
  await tellOwner(`⚠️ I couldn't check the forum ${saved.failedChecks} times in a row, so new tournaments may be `
    + `missing. I'll keep trying every hour. The last problem was: ${error.message.slice(0, 300)}`);
}

async function reportRecovery() {
  const wasBroken = saved.failedChecks >= settings.FAILURES_BEFORE_WARNING;
  saved.failedChecks = 0;
  save();
  if (wasBroken) await tellOwner('✅ Checking the forum works again.');
}

async function tellOwner(text) {
  try {
    const channel = await client.channels.fetch(settings.draftChannelId);
    await channel.send(`<@${settings.ownerId}> ${text}`);
  } catch (error) {
    logError(error);
  }
}

module.exports = { checkForum, readTopic, scheduleNextCheck };
