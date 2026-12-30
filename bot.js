// Finds new osu!standard tournaments on the osu! forum, posts drafts for you to approve,
// then announces them and pings the right rank roles.
//
//   node bot.js         runs the bot with the settings in .env
//   node bot.js test    runs it with the settings in .env.test, and keeps its own list of seen posts

const { Events } = require('discord.js');
const settings = require('./settings');
const osu = require('./osu');
const { client, logError } = require('./discord_client');
const { load, save } = require('./saved');
const { checkForum, readTopic, scheduleNextCheck } = require('./forum_check');
const { postDraft } = require('./drafts');
const { updateAnnouncements } = require('./announcements');
const { sendUnansweredDrafts } = require('./unanswered');
const { handleInteraction, replyPrivately } = require('./buttons');

const LONGEST_MESSAGE = 2000;              // Discord's limit

// ---------------------------------------------------------------- Commands, only for you
//   !check          checks the forum now
//   !draft <link>   makes a draft of any forum post, however old it is

async function handleMessage(message) {
  if (message.author.id !== settings.ownerId) return;
  if (message.content === '!check') await checkCommand(message);
  if (message.content.startsWith('!draft')) await draftCommand(message);
}

async function checkCommand(message) {
  await message.reply('🔍 Checking for tournaments...');
  const summary = await checkForum() ?? 'A check is already running.';
  await message.reply(summary.slice(0, LONGEST_MESSAGE));
}

async function draftCommand(message) {
  const topicId = message.content.match(/topics\/(\d+)/)?.[1];
  if (!topicId) {
    await message.reply('Use it like this: `!draft https://osu.ppy.sh/community/forums/topics/2276043`');
    return;
  }
  const topic = await osu.getTopic(topicId);
  await postDraft(topic, await readTopic(topic), { canSendItself: false });
  save();
  await message.reply('✅ Draft posted.');
}

// ---------------------------------------------------------------- Starting up

function describeError(error) { return `❌ That didn't work: ${error.message.slice(0, 300)}`; }

client.on(Events.InteractionCreate, async interaction => {
  try {
    await handleInteraction(interaction);
  } catch (error) {
    logError(error);
    await replyPrivately(interaction, describeError(error)).catch(logError);
  }
});

client.on(Events.MessageCreate, async message => {
  try {
    await handleMessage(message);
  } catch (error) {
    logError(error);
    await message.reply(describeError(error)).catch(logError);
  }
});

client.on(Events.Error, logError);

async function runHourlyJobs() {
  await sendUnansweredDrafts();
  await updateAnnouncements({ endedOnly: true }).catch(logError);
}

client.once(Events.ClientReady, () => {
  console.log(`Logged in as ${client.user.tag}${settings.isTestMode ? ' in test mode' : ''}`);
  scheduleNextCheck();
  runHourlyJobs();
  setInterval(runHourlyJobs, settings.HOUR);
});

load();
client.login(settings.discordToken).catch(error => {
  logError(error);
  process.exit(1);
});
