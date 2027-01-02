# osu! Automated Tourney Reminder

A Discord bot that finds new osu!standard tournaments on the osu! forum, announces them in your server, and pings the right rank roles.
It uses the osu! API to read each post.

> **This is an early version.** For the final version, I would like people to add this to their server and edit the specific kind of tournaments they would like to see (e.g., a Canadian Discord server would only alert players of Canadian and international tournaments. Because of this, this bot is only going to be hosted in one server.

## Why I Made This

I have been playing in osu! tournaments since 2022 and have been a big fan of finding ways to improve certain systems. There is
already a tournament bot in the New York Discord server that does something similar, but I wanted to find small but significant
ways of helping others find tournaments.

So, I made a bot that does this for me by reading each new forum post, making a small draft with important details (like
registration date, team size, region, etc.), and letting me approve it before it is released.

## What It Does

- It reads the rank range and only pings the roles that can join.
- Announcements have the team size, rank range, region, registration period and tournament
  dates, so people know if they can play before opening the post.
- You choose your regions, and tournaments locked to other countries or languages are
  skipped.
- When registration closes, the announcement shrinks to two lines.

<img src="screenshots/announcement.png" width="380" alt="An announcement for Talented Trio Triage with its format, rank range, region, registration period and tournament dates">

## Using the Bot

New tournaments show up as drafts in a private channel:

<img src="screenshots/draft.png" width="480" alt="A draft for Bens' Exchange Program with its details, a warning that registration looks closed, and buttons to approve, deny or edit it">

| Button | What it does |
|---|---|
| **Approve & Send** | Announces the tournament and pings the roles |
| **Deny** | Discards the draft |
| **Edit Details** | Changes the name, rank range, team size, banner or extra info |
| **Edit Region** | Changes who the tournament is for |
| **Edit Dates** | Changes the registration and tournament dates |

The owner of the bot can also use two commands:

| Command | What it does |
|---|---|
| `!check` | Checks the forum now, and lists the tournaments it skipped for other regions |
| `!draft <forum link>` | Makes a draft of any forum post |

**Notes**
- The bot checks the forum once a day, and only drafts posts from the last 14 days.
- Posts that only want staff are watched for up to 150 days, and get a draft once players can sign up.
- A draft is sent by itself after 2 days if its details are clear and the post has a signup link, rules and a main sheet. The bot
  opens the post one more time before sending it. Any other draft waits for an answer.
- If a post doesn't mention a region, the bot assumes it's international and says so.
- Anything the bot can't read says "Couldn't be read, check the forum post".

## Feedback

If the bot misread a tournament, or you have a bug or an idea, please open an issue on this GitHub page or contact me at
**@jstyn_** on Discord. For a misread tournament, include the link to its forum post.

## Revisions from the Previous Iteration

- The osu! API gives each post's real creation date, so an old post with a new reply isn't mistaken for a
  new tournament.
- The bot looks at the title first, then the description, and then the images if something is still missing.
  Details from an image are marked so I can check them.
- I looked at well-made tournament posts to decide what a good one should have, such as rules and a main sheet.
- 70 tests check the bot against real forum titles and schedules. They run with `npm test`.
- Requests to the osu! API are at least 1.5 seconds apart, which stays under the API's limit of 60 a minute. Finished posts
  aren't requested again.
- The bot is made to run 24/7 on a small Ubuntu server with 1 GB of memory. It restarts by itself after a crash, and sends a
  message if it can't reach the forum.
- Improved the code readability by separating and reviewing the functions into different files

Built with JavaScript (Node.js), discord.js, the osu! API and Tesseract.

## Credits

- **[osu!](https://osu.ppy.sh)**: the forum and the API.
- **[discord.js](https://discord.js.org)**: the connection to Discord.
- **[Tesseract](https://github.com/tesseract-ocr/tesseract)**: reading text in images.

Made by [jstyn](https://osu.ppy.sh/users/jstyn). This project isn't affiliated with osu!. Thanks to the New York Discord
server for giving me this idea in the first place.

If you would like to talk about this project further, feel free to message me on Discord (**@jstyn_**).
