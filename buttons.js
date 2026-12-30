// Handles the buttons under a draft and the forms they open.

const { MessageFlags } = require('discord.js');
const osu = require('./osu');
const { saved, save } = require('./saved');
const { announceDraft } = require('./announcements');
const {
  draftMessage, closedDraft, currentBannerName, attachImage, editForm, regionForm, datesForm,
  REGION_WARNINGS, DATE_WARNINGS, RANK_AND_TEAM_WARNINGS,
} = require('./drafts');
const { readRank } = require('./readers/ranks');
const { parseRegions } = require('./readers/regions');
const { readTypedPeriod, showPeriod } = require('./readers/dates');

const LONGEST_TITLE = 256;                 // Discord's limit

// What to do for each button or form. The names match the button IDs in drafts.js.
const ACTIONS = {
  approve,
  deny,
  edit: (interaction, topicId, draft) => interaction.showModal(editForm(topicId, draft)),
  region: (interaction, topicId, draft) => interaction.showModal(regionForm(topicId, draft)),
  dates: (interaction, topicId, draft) => interaction.showModal(datesForm(topicId, draft)),
  save: saveDetails,
  saveregion: saveRegion,
  savedates: saveDates,
};

async function handleInteraction(interaction) {
  if (!interaction.isButton() && !interaction.isModalSubmit()) return;
  const [action, topicId] = interaction.customId.split('_');
  const draft = saved.drafts[topicId];
  if (!draft) {
    await replyPrivately(interaction, '❌ This draft is finished or from an older version. '
      + 'Use `!draft` with its forum link to make a new one.');
    return;
  }
  await ACTIONS[action](interaction, topicId, draft);
}

// Only the person who pressed the button sees this
function replyPrivately(interaction, text) {
  const reply = { content: text, flags: MessageFlags.Ephemeral };
  const alreadyAnswered = interaction.deferred || interaction.replied;
  return alreadyAnswered ? interaction.followUp(reply) : interaction.reply(reply);
}

// ---------------------------------------------------------------- Approve and deny

async function approve(interaction, topicId, draft) {
  if (!draft.rank) {
    await replyPrivately(interaction, '❌ This draft has no rank range, so I don\'t know who to ping. '
      + 'Add one with **Edit Details** first.');
    return;
  }
  // Start announcing before answering Discord, so a second click finds no draft
  const announcing = announceDraft(topicId, draft, interaction.message).catch(error => error);
  await interaction.deferUpdate();
  const problem = await announcing;
  if (problem) throw problem;
  await interaction.editReply(closedDraft(`✅ **Approved and sent:** ${draft.name}`));
}

async function deny(interaction, topicId, draft) {
  delete saved.drafts[topicId];
  save();
  await interaction.deferUpdate();
  await interaction.editReply(closedDraft(`❌ **Denied:** ${draft.name}`));
}

// ---------------------------------------------------------------- Saving edits

async function saveDetails(interaction, topicId, draft) {
  await interaction.deferUpdate();
  const [name, rankText, team, bannerUrl, comments] = ['name', 'rank', 'team', 'banner', 'comments']
    .map(box => interaction.fields.getTextInputValue(box).trim());

  const rank = rankText.toLowerCase() === 'open' ? { isOpen: true, ranges: [] } : readRank(rankText);
  if (!rank) {
    await replyPrivately(interaction, `❌ I couldn't read the rank range "${rankText}", so nothing was saved. `
      + 'Try 10000-99999, 100k+ or open.');
    return;
  }

  const newBanner = bannerUrl ? await osu.downloadImage(bannerUrl) : null;
  Object.assign(draft, { name: name.slice(0, LONGEST_TITLE), rank, team: team || null, comments });
  removeWarnings(draft, RANK_AND_TEAM_WARNINGS);
  await updateDraft(interaction, topicId, draft, newBanner);

  if (bannerUrl && !newBanner) {
    await replyPrivately(interaction, '⚠️ I saved the rest, but that banner link is not an image under 8 MB.');
  }
}

async function saveRegion(interaction, topicId, draft) {
  await interaction.deferUpdate();
  const regionText = interaction.fields.getTextInputValue('region');
  const region = parseRegions(regionText);
  if (!region) {
    await replyPrivately(interaction, `❌ I don't know the region "${regionText}", so nothing was saved. `
      + 'Try International, or names like United States, Canada.');
    return;
  }
  draft.region = { ...region, language: draft.region?.language ?? null };
  removeWarnings(draft, REGION_WARNINGS);
  await updateDraft(interaction, topicId, draft);
}

async function saveDates(interaction, topicId, draft) {
  await interaction.deferUpdate();
  const dates = {};
  for (const box of ['registration', 'tournament']) {
    const text = interaction.fields.getTextInputValue(box).trim();
    const oldPeriod = draft.dates[box];
    const isUnchanged = oldPeriod && text === showPeriod(oldPeriod);   // Keeps separate team registration
    if (isUnchanged) dates[box] = oldPeriod;
    else dates[box] = text ? readTypedPeriod(text, draft.createdTime) : null;
    if (text && !dates[box]) {
      await replyPrivately(interaction, `❌ I couldn't read the dates "${text}", so nothing was saved. `
        + 'Try Nov 3 - Nov 16, or just Nov 16.');
      return;
    }
  }
  draft.dates = dates;
  draft.datesWereEdited = true;                          // So the forum post doesn't overwrite them later
  removeWarnings(draft, DATE_WARNINGS);
  await updateDraft(interaction, topicId, draft);
}

function removeWarnings(draft, names) {
  draft.warnings = draft.warnings.filter(warning => !names.includes(warning));
}

// Save an edited draft and refresh its message. Editing also stops it from sending itself.
async function updateDraft(interaction, topicId, draft, newBanner = null) {
  draft.sendTime = null;
  save();
  const message = draftMessage(topicId, draft, newBanner?.name ?? currentBannerName(interaction.message));
  if (newBanner) Object.assign(message, { files: attachImage(newBanner), attachments: [] });
  await interaction.editReply(message);
}

module.exports = { handleInteraction, replyPrivately };
