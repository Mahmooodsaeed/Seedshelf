// Turns a raw torrent name like "Some.Movie.2023.1080p.WEB-DL.x264-GRP" into
// { title: "Some Movie", year: 2023, kind: "movie" } so a poster can be looked up.

const VIDEO_EXT = /\.(mkv|mp4|avi|mov|m4v|wmv|webm|ts|m2ts|mpg|mpeg|flv)$/i;
const AUDIO_EXT = /\.(flac|mp3|m4a|aac|ogg|opus|wav|alac|ape|wv)$/i;
const BOOK_EXT = /\.(epub|pdf|mobi|azw3|cbz|cbr|m4b)$/i;
const SOFT_EXT = /\.(iso|img|exe|msi|dmg|zip|rar|7z|apk)$/i;

const QUALITY = /\b(2160p|1080p|1080i|720p|576p|480p|4k|uhd|hdr10\+?|hdr|dv|dovi|web[- ]?dl|web[- ]?rip|webrip|web|bluray|blu[- ]?ray|bdrip|brrip|bdremux|remux|dvdrip|dvdscr|dvd|hdtv|hdrip|hdcam|cam|ts|x264|x265|h ?264|h ?265|hevc|avc|xvid|divx|10bit|8bit|aac|ac3|eac3|dts(?:-hd)?|truehd|atmos|ddp?(?: ?[257] ?[01])?|proper|repack|extended|unrated|uncut|remastered|directors cut|imax|multi|dual|subbed|dubbed|nf|amzn|dsnp|hmax|atvp|yts|yify|rarbg|criterion)\b/i;
const TV = [
  /\bS(\d{1,2}) ?E(\d{1,3})\b/i,
  /\b(\d{1,2})x(\d{2,3})\b/,
  /\bSeason ?(\d{1,2})\b/i,
  /\bS(\d{1,2})\b(?! ?\d)/i,
  /\bComplete Series\b/i,
  / - (\d{1,4})(?:v\d)?(?= |$)/, // anime: "Show - 12"
];
const MUSIC = /\b(flac|mp3|320 ?kbps|256 ?kbps|v0|alac|lossless|24 ?bit|16 ?bit|discography|album|ep|single|ost|soundtrack|vinyl|web flac|cd ?rip)\b/i;
const GAME = /\b(fitgirl|dodi|gog|elamigos|codex|plaza|skidrow|empress|tenoke|rune|flt|razor1911|steam ?rip|pc game|nsw|switch|nsp|xci|ps[2345]|xbox|repack by)\b/i;
const SOFTWARE = /\b(iso|x64|x86|amd64|arm64|win(dows)? ?(7|8|10|11)?|macos|linux|ubuntu|debian|fedora|arch|mint|portable|setup|installer|keygen|v\d+\.\d+(\.\d+)?)\b/i;
const BOOK = /\b(epub|pdf|mobi|azw3|audiobook|ebook|e-book|comic|cbr|cbz|m4b)\b/i;

const cache = new Map();

export function parseName(name, contentPath = '') {
  const key = name + '|' + contentPath;
  if (cache.has(key)) return cache.get(key);
  const result = parse(name || '', contentPath || '');
  cache.set(key, result);
  return result;
}

function parse(name, contentPath) {
  let s = name.replace(/\.(mkv|mp4|avi|mov|m4v|iso|zip|rar|7z|torrent)$/i, '');
  s = s.replace(/^(\[[^\]]*\]\s*)+/, '');      // leading [Group] tags
  s = s.replace(/^www\.[^\s]+\s*-\s*/i, '');   // leading site names
  s = s.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Year inside brackets/parens counts, then brackets are dropped.
  const bracketYear = /[([](19[2-9]\d|20[0-4]\d)[)\]]/.exec(s);
  const plain = s.replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ').replace(/\(([^)]*)\)/g, ' $1 ').replace(/\s+/g, ' ').trim();

  let title = plain, year = null, season = null, episode = null, kind = null;

  for (const re of TV) {
    const m = re.exec(plain);
    if (m && m.index > 0) {
      title = plain.slice(0, m.index);
      const anime = m[0].startsWith(' - ');
      season = m[1] && !anime ? Number(m[1]) : null;
      episode = anime ? Number(m[1]) : m[2] ? Number(m[2]) : null;
      kind = 'tv';
      break;
    }
  }

  const q = QUALITY.exec(plain);
  const qualityAt = q ? q.index : plain.length;

  // Pick the last year that sits before the quality tags and is not the very first word.
  const years = [...plain.matchAll(/\b(19[2-9]\d|20[0-4]\d)\b/g)].filter((m) => m.index > 0 && m.index <= qualityAt);
  if (years.length) {
    const y = years[years.length - 1];
    year = Number(y[1]);
    if (kind !== 'tv') title = plain.slice(0, y.index);
  } else if (bracketYear) {
    year = Number(bracketYear[1]);
  }
  if (kind !== 'tv' && !years.length && q && q.index > 0) title = plain.slice(0, q.index);

  title = title.replace(/[\s\-–:|,+]+$/g, '').replace(/^[\s\-–:|]+/, '').trim() || plain;
  title = stripTrailingYear(title, year, (y) => { year = y; });

  const ext = contentPath.match(/\.[a-z0-9]{2,4}$/i)?.[0] || '';
  if (!kind) {
    if (VIDEO_EXT.test(ext) || (q && /\d{3,4}[pi]|4k|uhd|web|bluray|blu ray|remux|hdtv|dvd|x26|hevc|h 26/i.test(q[0]))) kind = 'movie';
    else if (GAME.test(s)) kind = 'game';
    else if (AUDIO_EXT.test(ext) || MUSIC.test(s)) kind = 'music';
    else if (BOOK_EXT.test(ext) || BOOK.test(s)) kind = 'book';
    else if (SOFT_EXT.test(ext) || SOFTWARE.test(s)) kind = 'software';
    else if (year) kind = 'movie';
    else kind = 'other';
  }

  // Music & software names read better with the original casing and dashes kept.
  if (kind === 'music' || kind === 'software' || kind === 'book' || kind === 'game') {
    title = plain.replace(QUALITY, '').replace(/\b(flac|mp3|epub|pdf|iso)\b/gi, '').replace(/\s+/g, ' ').replace(/[\s\-–]+$/, '').trim() || plain;
    if (kind === 'music' && year) title = title.replace(new RegExp('\\s*' + year + '\\s*$'), '').trim();
    if (kind === 'game') title = stripTrailingYear(title.replace(new RegExp(GAME.source, 'gi'), '').replace(/\s*[-–]\s*$/, '').replace(/\s+/g, ' ').trim() || title, year, (y) => { year = y; });
    if (kind === 'software') title = name.replace(/\.(iso|img|exe|msi|dmg|zip|rar|7z|apk)$/i, '');
  }

  return { title, year, season, episode, kind };
}

// "Show Name 1954" -> "Show Name" when 1954 is the release year (or none was found).
// "Blade Runner 2049" released 2017 keeps its number.
function stripTrailingYear(title, knownYear, onYear) {
  const m = /\s(19[2-9]\d|20[0-4]\d)$/.exec(title);
  if (!m || m.index === 0) return title;
  const y = Number(m[1]);
  if (knownYear != null && knownYear !== y) return title;
  onYear(y);
  return title.slice(0, m.index).trim();
}

export const KIND_LABEL = {
  movie: 'Movie', tv: 'TV', music: 'Music', game: 'Game', software: 'Software', book: 'Book', other: 'File',
};
