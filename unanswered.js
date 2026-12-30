// Sends clear drafts that nobody answered, after one last look at the forum post.

const osu = require('./osu');
const settings = require('./settings');
const { client, logError, isDeletedMessage } = require('./discord_client');
const { saved, save } = require('./saved');
const { announceDraft } = require('./announcements');
const { closedDraft, currentBannerName, draftMessage, fillDraft, isClear } = require('./drafts');
const { readDetails } = require('./readers/details');
const { signupStatus } = require('./readers/signups');

async function sendUnansweredDrafts() {
  for (const [topicId, draft] of Object.entries(saved.drafts)) {
    const isDue = draft.sendTime && Date.now() >= draft.sendTime;
    if (!isDue) continue;
    try {
      await sendUnansweredDraft(topicId, draft);
    } catch (error) {
      logError(error);                                   // It tries again in an hour
      if (isDeletedMessage(error)) {                     // You deleted the draft, so treat it as denied
        delete saved.drafts[topicId];
        save();
      }
    }
  }
}

async function sendUnansweredDraft(topicId, draft) {
  const channel = await client.channels.fetch(settings.draftChannelId);
  const message = await channel.messages.fetch(draft.messageId);
  const problem = await takeLastLook(topicId, draft);

  const wasJustAnswered = !saved.drafts[topicId]?.sendTime;
  if (wasJustAnswered) return;

  if (problem) {
    draft.sendTime = null;
    draft.warnings = [problem, ...draft.warnings];
    save();
    await message.edit(draftMessage(topicId, draft, currentBannerName(message)));
    return;
  }
  await announceDraft(topicId, draft, message);
  console.log(`Sent without an answer: ${draft.name}`);
  const days = settings.SEND_AFTER / settings.DAY;
  await message.edit(closedDraft(`🕑 **Sent by itself after ${days} days:** ${draft.name}`));
}

// Open the forum post again. Returns the name of a warning if the draft shouldn't be sent, or null if it's fine.
async function takeLastLook(topicId, draft) {
  let topic;
  try {
    topic = await osu.getTopic(topicId);
  } catch (error) {
    if (error.status === 404) return 'postDeleted';
    throw error;
  }
  if (signupStatus(topic.title, topic.description) !== 'open') return 'signupsClosed';

  const facts = ({ rank, team, region, dates }) => JSON.stringify([rank?.isOpen, rank?.ranges, team, region, dates]);
  const before = facts(draft);
  const details = readDetails(topic);
  const updatedDraft = fillDraft(topic, details);
  if (facts(updatedDraft) === before && isClear(details)) return null;

  Object.assign(draft, updatedDraft);
  return 'postChanged';
}

module.exports = { sendUnansweredDrafts };
