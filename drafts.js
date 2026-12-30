// Creates drafts, and lays out the draft message and its edit forms.

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const settings = require('./settings');
const { client } = require('./discord_client');
const { saved, markSeen } = require('./saved');
const { rolesToPing, showRank } = require('./readers/ranks');
const { showPeriod } = require('./readers/dates');
const { showTeam } = require('./readers/teams');
const { showRegion } = require('./readers/regions');

// ---------------------------------------------------------------- Warnings
// Things worth a second look before approving. A draft only stores the names on the left.

const WARNINGS = {
  postDeleted: 'The forum post was deleted, so I didn\'t send this',
  signupsClosed: 'Registration looks closed, so please check before sending this',
  postChanged: 'The forum post changed, so I updated this draft and didn\'t send it',
  regionAssumed: 'No region lock mentioned, so assuming it is international, check forum post for more details',
  regionFromName: 'The region is from the tournament\'s name, please check it',
  regionFromDescription: 'The region is from the description, please check it',
  rankFromImage: 'Rank range is from an image, please check it',
  rankUnclear: 'The rank range is unclear, please check it',
  teamFromImage: 'Team size is from an image, please check it',
  datesFromImage: 'Some dates are from an image, please check them',
};

// Things the bot couldn't find in a post, listed together on one line
const MISSING = {
  noSignupLink: 'signup link',
  noRules: 'rules',
  noMainSheet: 'main sheet',
  noDiscord: 'Discord link',
  noStaffList: 'staff list',
  noRegistrationDates: 'registration dates',
  noTournamentDates: 'tournament dates',
};
const REGION_WARNINGS = ['regionAssumed', 'regionFromName', 'regionFromDescription'];
const DATE_WARNINGS = ['datesFromImage', 'noRegistrationDates', 'noTournamentDates', 'signupsClosed'];
const RANK_AND_TEAM_WARNINGS = ['rankFromImage', 'rankUnclear', 'teamFromImage'];

function findWarnings({ rank, team, region, dates, criteria, source }) {
  const checks = {
    signupsClosed: hasEnded(dates.registration),
    regionAssumed: region.source === 'assumed',
    regionFromName: region.source === 'name',
    regionFromDescription: region.source === 'description',
    rankFromImage: rank && source.rank === 'image',
    rankUnclear: rank?.unsure && source.rank !== 'image',
    teamFromImage: team.format && source.team === 'image',
    datesFromImage: source.dates === 'image',
    noSignupLink: !criteria.signupLink,
    noRules: !criteria.rules,
    noMainSheet: !criteria.mainSheet,
    noDiscord: !criteria.discord,
    noStaffList: !criteria.staffList,
    noRegistrationDates: !dates.registration,
    noTournamentDates: !dates.tournament,
  };
  return Object.keys(checks).filter(name => checks[name]);
}

function hasEnded(period) { return Boolean(period && Date.now() > period.end); }

// Whether a draft is clear enough to be sent without you. Missing dates, a Discord link or a staff list are fine.
function isClear({ rank, team, region, dates, criteria, source }) {
  const rankIsClear = rank && !rank.unsure && source.rank !== 'image' && rolesToPing(rank).length > 0;
  const teamIsClear = team.format && source.team !== 'image';
  const regionIsClear = ['tag', 'assumed'].includes(region.source);
  const datesAreClear = source.dates !== 'image' && !hasEnded(dates.registration);
  const isWellRun = criteria.signupLink && criteria.rules && criteria.mainSheet;
  return Boolean(rankIsClear && teamIsClear && regionIsClear && datesAreClear && isWellRun);
}

// ---------------------------------------------------------------- Posting a draft

async function postDraft(topic, details, { canSendItself }) {
  const sendsItself = canSendItself && settings.SEND_AFTER && isClear(details);
  const draft = {
    ...fillDraft(topic, details),
    link: `https://osu.ppy.sh/community/forums/topics/${topic.id}`,
    comments: '',
    createdTime: topic.createdTime,
    sendTime: sendsItself ? Date.now() + settings.SEND_AFTER : null,
  };

  const message = await sendDraft(topic.id, draft, details.banner);
  draft.messageId = message.id;
  saved.drafts[topic.id] = draft;
  markSeen(topic.id, topic.createdTime);
  console.log(`Posted draft for: ${topic.title}`);
}

// The parts of a draft that come from the forum post
function fillDraft(topic, details) {
  return {
    name: topic.title,
    rank: details.rank,
    team: showTeam(details.team),
    region: details.region,
    dates: details.dates,
    warnings: findWarnings(details),
  };
}

// Send the draft, and try once more without the banner if Discord refuses it
async function sendDraft(topicId, draft, banner) {
  const channel = await client.channels.fetch(settings.draftChannelId);
  try {
    return await channel.send({ ...draftMessage(topicId, draft, banner?.name), files: attachImage(banner) });
  } catch (error) {
    if (!banner) throw error;
    console.error(`Posting without the banner: ${error.message}`);
    return channel.send(draftMessage(topicId, draft));
  }
}

function attachImage(image) {
  return image ? [{ attachment: image.data, name: image.name }] : [];
}

// ---------------------------------------------------------------- The draft message

// Shown for anything the bot couldn't find
const UNREAD = 'Couldn\'t be read, check the forum post';

function showRankOrUnread(rank, unread = UNREAD) { return rank ? showRank(rank) : unread; }
function showTeamOrUnread(team, unread = UNREAD) { return team ?? unread; }
function showDate(period) { return period ? showPeriod(period) : UNREAD; }

// One line, or one for individual players and one for teams if they register separately
function registrationLines(registration, { withCountdown = false } = {}) {
  if (!registration) return [`**Registration:** ${UNREAD}`];
  const phases = registration.phases ?? [{ name: '', ...registration }];
  return phases.map(({ name, start, end }) => {
    const label = `${name} Registration`.trim();
    const countdown = withCountdown ? ` (closes <t:${Math.round(end / 1000)}:R>)` : '';
    return `**${label}:** ${showPeriod({ start, end })}${countdown}`;
  });
}

function draftMessage(topicId, draft, bannerName) {
  return { embeds: [draftEmbed(draft, bannerName)], components: draftButtons(topicId) };
}

function draftEmbed(draft, bannerName) {
  const roleNames = rolesToPing(draft.rank).map(role => `@${role}`).join(', ');
  const warnings = draft.warnings.filter(name => WARNINGS[name]);
  const missing = draft.warnings.filter(name => MISSING[name]);
  const lines = [
    `**Name:** ${draft.name}`,
    `**Link:** ${draft.link}`,
    `**Rank Range:** ${showRankOrUnread(draft.rank)}`,
    `**Team Size:** ${showTeamOrUnread(draft.team)}`,
    `**Region:** ${showRegion(draft.region)}`,
    ...registrationLines(draft.dates.registration),
    `**Tournament:** ${showDate(draft.dates.tournament)}`,
    `**Banner:** ${bannerName ? 'Found ✓' : 'None'}`,
  ];
  if (draft.comments) lines.push('', '**Additional Info:**', draft.comments);
  if (draft.warnings.length) lines.push('');
  lines.push(...warnings.map(name => `-# ⚠️ ${WARNINGS[name]}`));
  if (missing.length) lines.push(`-# ⚠️ Bot cannot parse: ${missing.map(name => MISSING[name]).join(', ')}`);
  lines.push('', `**Will ping:** ${roleNames || 'None'}`);
  if (draft.sendTime) {
    const countdown = `<t:${Math.round(draft.sendTime / 1000)}:R>`;
    lines.push(`-# 🕑 Sends by itself ${countdown}, unless you deny or edit it`);
  }

  const embed = new EmbedBuilder()
    .setColor('#FF66AA')
    .setTitle('🎮 Tournament Draft')
    .setDescription(lines.join('\n'))
    .setTimestamp();
  if (bannerName) embed.setImage(`attachment://${bannerName}`);
  return embed;
}

// Each button's ID holds what it does and which topic it's for, such as "approve_2276043"
function draftButtons(topicId) {
  const button = (action, label, style) =>
    new ButtonBuilder().setCustomId(`${action}_${topicId}`).setLabel(label).setStyle(style);
  return [
    new ActionRowBuilder().addComponents(
      button('approve', '✅ Approve & Send', ButtonStyle.Success),
      button('deny', '❌ Deny', ButtonStyle.Danger),
    ),
    new ActionRowBuilder().addComponents(
      button('edit', '✏️ Edit Details', ButtonStyle.Primary),
      button('region', '🌍 Edit Region', ButtonStyle.Secondary),
      button('dates', '📅 Edit Dates', ButtonStyle.Secondary),
    ),
  ];
}

// What a draft message turns into once it's finished
function closedDraft(text) {
  return { content: text, embeds: [], components: [], attachments: [] };
}

// Find the file name of the banner that's already on a draft, such as "banner.png"
function currentBannerName(message) {
  const url = message.embeds[0]?.image?.url;
  return url && new URL(url).pathname.split('/').pop();
}

// ---------------------------------------------------------------- Edit forms

function textBox(id, label, value, { isRequired = true, isLong = false } = {}) {
  const box = new TextInputBuilder()
    .setCustomId(id)
    .setLabel(label)
    .setValue(value)
    .setRequired(isRequired)
    .setStyle(isLong ? TextInputStyle.Paragraph : TextInputStyle.Short);
  return new ActionRowBuilder().addComponents(box);
}

function editForm(topicId, draft) {
  return new ModalBuilder().setCustomId(`save_${topicId}`).setTitle('Edit Tournament Details').addComponents(
    textBox('name', 'Tournament Name', draft.name),
    textBox('rank', 'Rank Range (10k-99,999, 100k+ or "open")', draft.rank ? showRank(draft.rank) : ''),
    textBox('team', 'Team Size (e.g., 3v3, 2v2 TS4, 1v1)', draft.team ?? '', { isRequired: false }),
    textBox('banner', 'New Banner URL (blank keeps this one)', '', { isRequired: false }),
    textBox('comments', 'Additional Info (host, notes, etc.)', draft.comments, { isRequired: false, isLong: true }),
  );
}

// Discord allows five boxes in a form, so the region and dates have their own
function regionForm(topicId, draft) {
  const currentRegion = draft.region?.names.join(', ') ?? '';
  return new ModalBuilder().setCustomId(`saveregion_${topicId}`).setTitle('Edit Region').addComponents(
    textBox('region', 'Region (e.g., International, Canada, Europe)', currentRegion),
  );
}

function datesForm(topicId, draft) {
  const { registration, tournament } = draft.dates;
  return new ModalBuilder().setCustomId(`savedates_${topicId}`).setTitle('Edit Dates').addComponents(
    textBox('registration', 'Registration (e.g., Nov 3 - Nov 16)', registration ? showPeriod(registration) : '', {
      isRequired: false,
    }),
    textBox('tournament', 'Tournament (e.g., Nov 30 - Jan 18)', tournament ? showPeriod(tournament) : '', {
      isRequired: false,
    }),
  );
}

module.exports = {
  postDraft, fillDraft, isClear, draftMessage, closedDraft, currentBannerName, attachImage,
  editForm, regionForm, datesForm,
  showRankOrUnread, showTeamOrUnread, showDate, registrationLines,
  REGION_WARNINGS, DATE_WARNINGS, RANK_AND_TEAM_WARNINGS,
};
