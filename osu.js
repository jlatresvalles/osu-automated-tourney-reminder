// Gets tournament posts from osu!'s API, and downloads and reads their images.

const { spawn } = require('child_process');

const API = 'https://osu.ppy.sh/api/v2';
const TOURNAMENT_FORUM = 55;
const SECONDS_BETWEEN = 1.5;                // osu!'s limit is 60 requests a minute, so stay well under it
const USER_AGENT = 'osu-tournament-bot (https://github.com/jlatresvalles/osu-automated-tourney-reminder)';
const MAX_PAGES = 5;                       // 50 posts per page
const SMALLEST_BANNER = 300;              // In pixels. Narrower images are flags and icons
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;   // Discord allows 10 MB per message
const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

let token = { value: '', expires: 0 };
let nextRequestTime = 0;

// Every request to osu!'s API goes through here, so they are always spaced out
async function request(url, options) {
  const wait = Math.max(0, nextRequestTime - Date.now());
  nextRequestTime = Date.now() + wait + SECONDS_BETWEEN * 1000;
  await new Promise(resolve => setTimeout(resolve, wait));
  return fetch(url, {
    ...options,
    headers: { ...options.headers, Accept: 'application/json', 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(20000),
  });
}

async function getToken() {
  if (Date.now() < token.expires) return token.value;
  const response = await request('https://osu.ppy.sh/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: process.env.OSU_CLIENT_ID,
      client_secret: process.env.OSU_CLIENT_SECRET,
      grant_type: 'client_credentials',
      scope: 'public',
    }),
  });
  if (!response.ok) throw new Error(`osu! didn't accept the client ID and secret (code ${response.status})`);
  const data = await response.json();
  token = { value: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
  return token.value;
}

async function callApi(path) {
  const response = await request(API + path, { headers: { Authorization: `Bearer ${await getToken()}` } });
  if (response.status === 401) token.expires = 0;        // Log in again next time
  if (!response.ok) {
    const error = new Error(`osu! answered with code ${response.status}`);
    throw Object.assign(error, { status: response.status });
  }
  return response.json();
}

// Get every topic with activity since a given time. The newest activity comes first.
async function recentTopics(since) {
  const topics = [];
  let cursor = '';
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await callApi(`/forums/topics?forum_id=${TOURNAMENT_FORUM}&limit=50${cursor}`);
    topics.push(...data.topics);
    const oldest = data.topics.at(-1);
    if (!oldest || !data.cursor_string || Date.parse(oldest.updated_at) < since) break;
    cursor = `&cursor_string=${encodeURIComponent(data.cursor_string)}`;
  }
  return topics.filter(topic => topic.type === 'normal');  // Skip pinned topics
}

// Get one topic with its description and image links
async function getTopic(id) {
  const { topic, posts } = await callApi(`/forums/topics/${id}?limit=1`);
  const body = posts[0]?.body ?? { raw: '', html: '' };
  return {
    id: topic.id,
    title: topic.title,
    createdTime: Date.parse(topic.created_at),
    description: toPlainText(body.raw),
    links: findLinks(body.raw),
    imageUrls: findImages(body.html),
  };
}

// Remove the forum's formatting codes and links, but keep the names of clickable areas on images
function toPlainText(raw) {
  return raw
    .replace(/\[img\][\s\S]*?\[\/img\]/gi, '')
    .replace(/^\s*(?:[\d.]+ ){4}\S+/gm, '')
    .replace(/\[\/?[a-z*]+(?:=[^\]]*)?\]/gi, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[ \t]+/g, ' ');
}

// Find every link with its name. The name is empty when the link is an icon or a bare address.
function findLinks(raw) {
  const links = [];
  const add = (url, label = '') => links.push({ url, label: label.replace(/\[[^\]]*\]|https?:\/\/\S+/g, ' ').trim() });

  // "[url=https://...]Player Registration[/url]"
  for (const [, url, label] of raw.matchAll(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi)) add(url, label);
  // Clickable areas on an image: four numbers, the address and a name
  for (const [, url, label] of raw.matchAll(/^\s*(?:[\d.]+ ){4}(https?:\S+)(.*)$/gm)) add(url, label);
  // "Main Sheet: https://..."
  for (const [, label, url] of raw.matchAll(/^([^\n[]*?)(https?:\/\/[^\s[\]]+)/gm)) add(url, label);
  return links;
}

// osu! serves post images from its own i.ppy.sh, so the bot never has to visit a host's website.
function findImages(html) {
  const images = [];
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const url = tag.match(/\ssrc="(https:\/\/i\.ppy\.sh\/[^"]+)"/i)?.[1];
    const width = tag.match(/width:\s*(\d+)px/i)?.[1];
    const isSmall = width && Number(width) < SMALLEST_BANNER;
    if (url && !isSmall) images.push(url.replaceAll('&amp;', '&'));
  }
  return images;
}

// Download an image. Returns null if it's missing, too big or not an image.
async function downloadImage(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    const type = IMAGE_TYPES[response.headers.get('content-type')?.split(';')[0]];
    if (!response.ok || !type || Number(response.headers.get('content-length')) > MAX_IMAGE_BYTES) {
      await response.body?.cancel();
      return null;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > MAX_IMAGE_BYTES) return null;
      chunks.push(chunk);
    }
    return { data: Buffer.concat(chunks), name: `banner.${type}` };
  } catch (error) {
    console.error(`Couldn't download an image: ${error.message}`);
    return null;
  }
}

// Read the words in an image with Tesseract, a separate free program that only runs when it's needed.
// Without Tesseract installed, the bot skips this step.
function readImage(image) {
  return new Promise(resolve => {
    const reader = spawn('tesseract', ['stdin', 'stdout', '--psm', '11'], {
      env: { ...process.env, OMP_THREAD_LIMIT: '1' },
      stdio: ['pipe', 'pipe', 'ignore'],
      timeout: 60000,
    });
    let text = '';
    reader.stdout.on('data', chunk => { text += chunk; });
    reader.stdin.on('error', () => {});
    reader.on('error', () => resolve(''));
    reader.on('close', () => resolve(text));
    reader.stdin.end(image.data);
  });
}

module.exports = { recentTopics, getTopic, downloadImage, readImage };
