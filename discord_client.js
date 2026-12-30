// The connection to Discord, shared by every file that sends messages.

const { Client, GatewayIntentBits, Options } = require('discord.js');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  // Keep almost nothing in memory, because the bot doesn't look back at old messages or members
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 0,
    ReactionManager: 0,
    PresenceManager: 0,
    GuildMemberManager: { maxSize: 5, keepOverLimit: member => member.id === member.client.user.id },
  }),
});

// Show errors without stopping the bot
function logError(error) { console.error('❌', error.message); }

// Discord's code for a message that no longer exists
function isDeletedMessage(error) { return error.code === 10008; }

module.exports = { client, logError, isDeletedMessage };
