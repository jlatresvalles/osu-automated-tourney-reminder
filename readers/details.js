// Puts together what the other readers find about a tournament.
// "source" remembers where each detail came from, so a draft can show it.

const { readRank, readRankFromDescription, clearUpRank } = require('./ranks');
const { readTeam } = require('./teams');
const { readRegion } = require('./regions');
const { readDates } = require('./dates');
const { readCriteria } = require('./criteria');

// Use the title first, then fill in what's missing from the description
function readDetails({ title, description, links, createdTime }) {
  const titleRank = clearUpRank(readRank(title), description);
  const titleTeam = readTeam(title);
  const descriptionTeam = readTeam(description, { firstFormatOnly: true });
  const needsTeamSize = titleTeam.format !== '1v1';

  return {
    rank: titleRank ?? readRankFromDescription(description),
    team: {
      format: titleTeam.format ?? descriptionTeam.format,
      size: titleTeam.size ?? (needsTeamSize ? descriptionTeam.size : null),
    },
    region: readRegion(title, description),
    dates: readDates(description, createdTime),
    criteria: readCriteria(description, links),
    source: {
      rank: titleRank ? 'title' : 'description',
      team: titleTeam.format ? 'title' : 'description',
      dates: 'description',
    },
  };
}

function isMissingSomething({ rank, team, dates }) {
  return !rank || !team.format || !dates.registration || !dates.tournament;
}

// Fill in what's still missing, using words read from an image
function addImageText(details, imageText, createdTime) {
  if (!details.rank) {
    details.rank = readRankFromDescription(imageText);
    details.source.rank = 'image';
  }
  if (!details.team.format) {
    const imageTeam = readTeam(imageText, { firstFormatOnly: true });
    details.team = { format: imageTeam.format, size: details.team.size ?? imageTeam.size };
    details.source.team = 'image';
  }
  const imageDates = readDates(imageText, createdTime);
  for (const period of ['registration', 'tournament']) {
    if (details.dates[period] || !imageDates[period]) continue;
    details.dates[period] = imageDates[period];
    details.source.dates = 'image';
  }
}

module.exports = { readDetails, isMissingSomething, addImageText };
