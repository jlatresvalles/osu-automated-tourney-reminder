// Announces approved tournaments, and keeps their announcements up to date until registration closes.

const { EmbedBuilder } = require('discord.js');
const osu = require('./osu');
const settings = require('./settings');
const { client, logError, isDeletedMessage } = require('./discord_client');
const { saved, save } = require('./saved');
const {
  attachImage, currentBannerName, showTeamOrUnread, showRankOrUnread, showDate, registrationLines,
} = require('./drafts');
const { rolesToPing } = require('./readers/ranks');
const { showRegion } = require('./readers/regions');
const { readDates, showPeriod } = require('./readers/dates');
const { signupStatus } = require('./readers/signups');
const { shortenTitle } = require('./readers/names');

// ---------------------------------------------------------------- Announcing

// Announce a tournament and close its draft. The draft is removed first, so a double click can't announce
// it twice, and put back if something goes wrong. The banner comes from the draft message,
// so it's never stored on the server.
async function announceDraft(topicId, draft, draftMessage) {
  delete saved.drafts[topicId];
  try {
    const message = await sendAnnouncement(draft, draftMessage.embeds[0]?.image?.url);
    saved.announced[topicId] = { ...draft, messageId: message.id };
  } catch (error) {
    saved.drafts[topicId] = draft;
    throw error;
  }
  save();
}

async function sendAnnouncement(draft, bannerUrl) {
  const banner = bannerUrl ? await osu.downloadImage(bannerUrl) : null;
  const roleIds = rolesToPing(draft.rank).map(role => settings.roleIds[role]).filter(Boolean);
  const channel = await client.channels.fetch(settings.announcementChannelId);
  return channel.send({
    content: roleIds.map(roleId => `<@&${roleId}>`).join(' '),
    embeds: [announcementEmbed(draft, banner?.name)],
    files: attachImage(banner),
    allowedMentions: { roles: roleIds },
  });
}

function announcementEmbed(tournament, bannerName) {
  const comments = tournament.comments.split('\n').map(line => line.trim()).filter(Boolean);
  const lines = [
    '### Forum Post',
    tournament.link,
    '',
    `**Format:** ${showTeamOrUnread(tournament.team)}`,
    `**Rank:** ${showRankOrUnread(tournament.rank)}`,
    `**Region:** ${showRegion(tournament.region)}`,
    ...registrationLines(tournament.dates.registration, { withCountdown: true }),
    `**Tournament:** ${showDate(tournament.dates.tournament)}`,
  ];
  if (comments.length) lines.push('', ...comments.map(comment => `-# ${comment}`));
  if (tournament.region.source === 'assumed') {
    lines.push('', '-# ⚠️ The post doesn\'t mention a region lock, so check it before you sign up.');
  }

  const embed = new EmbedBuilder().setColor('#3b82f6').setTitle(tournament.name).setDescription(lines.join('\n'));
  if (bannerName) embed.setImage(`attachment://${bannerName}`);
  return embed;
}

// ---------------------------------------------------------------- Closing

// The small version of an announcement, without the ping, banner or preview
function closedAnnouncement(tournament) {
  const facts = [showTeamOrUnread(tournament.team, ''), showRankOrUnread(tournament.rank, '')];
  if (tournament.dates.tournament) facts.push(`Plays ${showPeriod(tournament.dates.tournament)}`);
  return {
    content: `🔒 **Registration closed:** [${shortenTitle(tournament.name)}](<${tournament.link}>)\n`
      + `-# ${facts.filter(Boolean).join(' · ')}`,
    embeds: [],
    attachments: [],
    allowedMentions: { parse: [] },
  };
}

// Open the forum post again, then close the announcement or update its dates if they changed
async function updateAnnouncement(topicId) {
  const tournament = saved.announced[topicId];
  const topic = await osu.getTopic(topicId).catch(error => {
    if (error.status === 404) return null;               // The post was deleted
    throw error;
  });

  const oldDates = JSON.stringify(tournament.dates);
  if (topic && !tournament.datesWereEdited) {
    const newDates = readDates(topic.description, topic.createdTime);
    tournament.dates = {
      registration: newDates.registration ?? tournament.dates.registration,
      tournament: newDates.tournament ?? tournament.dates.tournament,
    };
  }

  const isClosed = !topic || signupStatus(topic.title) === 'over' || hasEnded(tournament);
  const datesChanged = JSON.stringify(tournament.dates) !== oldDates;
  if (!isClosed && !datesChanged) return;

  const channel = await client.channels.fetch(settings.announcementChannelId);
  const message = await channel.messages.fetch(tournament.messageId);
  if (isClosed) {
    await message.edit(closedAnnouncement(tournament));
    delete saved.announced[topicId];
    console.log(`Closed: ${tournament.name}`);
  } else {
    const embed = announcementEmbed(tournament, currentBannerName(message));
    await message.edit({ embeds: [embed], allowedMentions: { parse: [] } });
  }
  save();
}

function hasEnded({ dates }) {
  return Boolean(dates.registration && Date.now() > dates.registration.end);
}

// Update every open announcement, or only the ones whose registration just ended
async function updateAnnouncements({ endedOnly = false } = {}) {
  for (const [topicId, tournament] of Object.entries(saved.announced)) {
    if (endedOnly && !hasEnded(tournament)) continue;
    try {
      await updateAnnouncement(topicId);
    } catch (error) {
      logError(error);
      if (isDeletedMessage(error)) {                     // The announcement was deleted, so there's nothing to update
        delete saved.announced[topicId];
        save();
      }
      if (error.status === 429) throw error;             // osu! asked the bot to slow down
    }
  }
}

module.exports = { announceDraft, updateAnnouncements };
