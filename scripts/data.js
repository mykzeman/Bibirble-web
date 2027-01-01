import { openChapter } from "./chapter.js";
import { setRow } from './submit.js';
import { USEFUL_VERSES } from "./useful.js";
import { sortBooks, bookName, fillBookSelect } from "./books.js";
import { CHRISTMAS_VERSES, CHRISTMAS_DAY_VERSE } from "./christmas.js";
import { LENT_VERSES } from "./lent.js";
import { findVersion } from "./versions.js";

// The verses of the Bible the current game is played in.
let bibleData = [];
// Loaded versions by file: the player's version, plus the World English Bible
// when they play another one (every puzzle's verse is picked from it).
const loaded = new Map();

// Loads a Bible version's verses (once; kept for later games).
// Most versions are gzipped (scripts/bibles/<id>.json.gz) and unpacked here;
// a server that already unpacked them (Content-Encoding: gzip) is fine too.
export async function loadVersion(version) {
    if (loaded.has(version.file)) return loaded.get(version.file);
    const res = await fetch(`scripts/${version.file}`);
    if (!res.ok) throw new Error(`couldn't load ${version.file} (${res.status})`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    let text;
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
        if (typeof DecompressionStream === 'undefined') throw new Error('this browser can\'t unpack gzip');
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        text = await new Response(stream).text();
    } else {
        text = new TextDecoder().decode(bytes);
    }
    const data = JSON.parse(text);
    // Keep the World English Bible and one other version at most.
    for (const file of loaded.keys()) {
        if (file !== findVersion('web').file) loaded.delete(file);
    }
    loaded.set(version.file, data);
    return data;
}

// A verse's place in the World English Bible's numbering: "psalms 23:1". The
// Douay-Rheims and CPDV number most Psalms one lower, so their verses carry a
// "ref" (see bibirble's tools/sort.py); null means no World English Bible
// match. Useful, Christmas and Lent verses are listed in World English Bible
// numbers, so this finds the same passage in every version.
export function stdKey(item) {
    if (item.ref === null) return null;
    const [chapter, verse] = item.ref || [item.chapter, item.verse];
    return `${item.book} ${Number(chapter)}:${Number(verse)}`;
}

export function hashStringToInt(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = (hash << 5) - hash + str.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash);
}

function createSeededRandom(seed) {
    let value = seed >>> 0;
    return function() {
        value ^= value << 13;
        value ^= value >>> 17;
        value ^= value << 5;
        return (value >>> 0) / 0x100000000;
    };
}

// Scrambles a seed (murmur3's finalizer) so nearby seeds, like the hashes of
// consecutive dates or seeds 1000 and 1001, land far apart. Without this the
// daily verse just walked forward a verse or two each day. Must match
// MixSeed in bibirble's SeededRandom.cpp.
function mixSeed(seed) {
    let h = seed >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) || 0x9e3779b9; // xorshift gets stuck on 0
}

function pickIndexFromSeed(seed, length) {
    const random = createSeededRandom(mixSeed(seed));
    return Math.floor(random() * length);
}

// Picks a verse by its name, not its place in the list, so a seed gives the
// same verse in every Bible version (versions have different verse counts).
// Each verse gets a score from the seed and its World English Bible reference;
// the highest wins. Scores are scrambled twice, so seeds 1000 and 1001 (or
// two days in a row) land on unrelated verses, never the next verse. A version
// without the winning verse gets its own best one. Must match PickByKey in
// bibirble's SeededRandom.cpp.
export function pickByKey(seed, candidates, data = bibleData) {
    const mixed = mixSeed(seed);
    let best = -1, bestScore = -1;
    for (const i of candidates) {
        const key = stdKey(data[i]);
        if (key === null) continue;
        const score = mixSeed(mixed ^ hashStringToInt(key));
        if (score > bestScore) { best = i; bestScore = score; }
    }
    return best !== -1 ? best : candidates[pickIndexFromSeed(seed, candidates.length)];
}

// The Daily follows the player's own calendar day (like Wordle), so it
// resets at their midnight instead of UTC midnight. Players behind UTC used
// to play "tomorrow's" Daily in the evening and then wait almost a full day.
// Must match GetTodayLocalDateString in bibirble's SeededRandom.cpp.
export function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getDailySeed(date = new Date()) {
    return hashStringToInt(getLocalDateKey(date));
}

// Indices into bibleData that make up the "Useful verses only" pool, in
// dataset order so a seed maps to the same verse every time.
function getUsefulIndices(data = bibleData) {
    const wanted = new Set(USEFUL_VERSES.map(([book, chapter, verse]) => `${book} ${chapter}:${verse}`));
    const indices = [];
    data.forEach((item, i) => {
        if (wanted.has(stdKey(item))) indices.push(i);
    });
    return indices;
}

// Indices into bibleData of a season's verses, in that list's order (not
// dataset order) so the Christmas Daily matches the C++ version.
function getSeasonIndices(season, data = bibleData) {
    const verses = season === 'christmas' ? CHRISTMAS_VERSES : season === 'lent' ? LENT_VERSES : [];
    const indexOf = new Map(data.map((item, i) => [stdKey(item), i]));
    return verses
        .map(([book, chapter, verse]) => indexOf.get(`${book} ${chapter}:${verse}`))
        .filter(i => i !== undefined);
}

// December Daily: a different Christmas verse every day (the list is
// shuffled once per year), and Christmas Day is always Luke 2:11. Must
// match PickChristmasDailyPosition in bibirble's SeededRandom.cpp.
export function pickChristmasDailyPosition(poolLength, specialPosition, year, day) {
    if (day === 25 && specialPosition !== -1) return specialPosition;
    const positions = [];
    for (let k = 0; k < poolLength; k++) {
        if (k !== specialPosition) positions.push(k);
    }
    const random = createSeededRandom(mixSeed(hashStringToInt(`christmas ${year}`)));
    for (let k = positions.length - 1; k > 0; k--) {
        const j = Math.floor(random() * (k + 1));
        [positions[k], positions[j]] = [positions[j], positions[k]];
    }
    return positions[(day - 1) % positions.length];
}

// Picks a Daily/Random verse from one Bible's verses: its index (-1 if
// none), the pool it came from, and its season ('christmas', 'lent' or ''). Must
// match PickGameVerse in bibirble's BibirbleWindow.cpp.
function pickVerse(data, options, mode, seedVal, today) {
    // Candidate verses: the season's verses, the Useful pool or the
    // whole dataset, minus mature (R18) verses unless R18 mode is on.
    const seasonPool = getSeasonIndices(options.season, data);
    const season = seasonPool.length > 0 ? options.season : '';
    let candidates = season ? seasonPool
        : options.usefulOnly ? getUsefulIndices(data) : [];
    if (candidates.length === 0) candidates = data.map((_, i) => i);
    // Useful verses only always stays family friendly: a verse picked
    // from the World English Bible can read as mature in another version.
    if (!options.allowMature || (options.usefulOnly && !season)) {
        candidates = candidates.filter(i => !data[i].mature);
    }
    if (candidates.length === 0) return { idx: -1, candidates, season };
    let idx;
    if (season === 'lent' && mode === 'daily') {
        // Lent: today's verse on the walk from Ash Wednesday to Easter.
        const [book, chapter, verseNum] = LENT_VERSES[window.BibirbleSeason.lentPosition(today)] || [];
        idx = candidates.find(i => stdKey(data[i]) === `${book} ${chapter}:${verseNum}`);
        if (idx === undefined) idx = pickByKey(seedVal, candidates, data);
    } else if (season === 'christmas' && mode === 'daily') {
        const [book, chapter, verseNum] = CHRISTMAS_DAY_VERSE;
        const special = candidates.findIndex(i => stdKey(data[i]) === `${book} ${chapter}:${verseNum}`);
        idx = candidates[pickChristmasDailyPosition(candidates.length, special,
            today.getFullYear(), today.getDate())];
    } else {
        idx = pickByKey(seedVal, candidates, data);
    }
    return { idx, candidates, season };
}

// initGame accepts options: { mode: 'daily'|'random', seed: string|number, usefulOnly: boolean, allowMature: boolean, season: 'christmas'|'lent'|'', version: string }
// season: pick from the Christmas or Lent verses. version: a Bible version id (versions.js).
// Returns { idx, seed, season, version, notice }: version is the Bible the
// game is played in, and notice says when the puzzle's verse isn't in theirs.
export async function initGame(options = { mode: 'daily' }) {
    try {
        let version = findVersion(options.version);
        const own = await loadVersion(version);
        bibleData = own;
        // Determine seed based on mode
        const mode = options.mode || 'daily';
        const today = new Date();
        let seedVal;
        if (mode === 'daily') {
            seedVal = getDailySeed(today);
        } else {
            if (options.seed !== undefined && options.seed !== null && options.seed !== '') {
                // Number seeds (like the one shown after a game) are used as-is so
                // a shared seed replays the same verse; other text is hashed.
                const seedText = String(options.seed).trim();
                seedVal = typeof options.seed === 'number' ? options.seed
                    : /^\d{1,9}$/.test(seedText) ? Number(seedText) : hashStringToInt(seedText);
            } else {
                seedVal = Math.floor(Math.random() * 1e9);
            }
        }

        // The verse is picked from the World English Bible, then found in
        // the player's version, so a seed (and the Daily) is the same verse
        // in every Bible. If their version doesn't have it, a Daily is played
        // in the World English Bible; a Random game picks from their version
        // and says so.
        let pick = pickVerse(own, options, mode, seedVal, today);
        let notice = '';
        const webVersion = findVersion('web');
        if (version.id !== webVersion.id) {
            let web = null;
            try { web = await loadVersion(webVersion); } catch (e) { console.warn(e); }
            const webPick = web ? pickVerse(web, options, mode, seedVal, today) : null;
            if (webPick && webPick.idx !== -1) {
                const key = stdKey(web[webPick.idx]);
                const local = pick.candidates.find(i => stdKey(own[i]) === key);
                if (local !== undefined) {
                    pick = { ...pick, idx: local };
                } else if (mode === 'daily') {
                    notice = `Today's verse isn't in the ${version.name}, so this Daily is in the World English Bible, the same as everyone else's.`;
                    bibleData = web;
                    version = webVersion;
                    pick = webPick;
                } else {
                    notice = `This puzzle's verse isn't in the ${version.name}, so you got a different verse. To play the same verse as everyone else, pick the World English Bible in Settings.`;
                }
            }
        }
        const { idx, candidates, season } = pick;
        const verse = bibleData[idx];
        
        // Populate the dropdowns with only the books that have a verse in
        // this game's pool, so Useful mode doesn't offer impossible books.
        const uniqueValues = sortBooks(new Set(candidates.map(i => bibleData[i].book)));
        document.querySelectorAll(".choice").forEach(el => {
            // Full list, kept so book hints can rebuild the dropdown later.
            el.dataset.allBooks = uniqueValues.join(',');
            fillBookSelect(el, uniqueValues);
        });

        // Set initial reveal
        updateReveal(verse, 0);

        return { idx, seed: seedVal, season, version, notice };
    } catch (e) {
        console.error("Failed to load game data", e);
        const reveal = document.getElementById('reveal-panel');
        if (reveal) reveal.innerText = "Couldn't load this Bible version. Check your connection, or pick another version in Settings.";
        return { idx: 0, seed: 0, season: '', version: findVersion(options.version), notice: '' };
    }
}





// Shows the verse's first chunk of words, then one more chunk per stage.
// Chunks are index ranges, so a word that appears more than once in a verse
// is revealed at the right place (like getRevealedText in bibirble).
function revealVerse(verse, stage) {
    if (stage === -1) {
        return verse.text;
    }
    const words = verse.text.split(" ");
    const size = Math.max(1, Math.floor(words.length / 7));
    const visibleCount = Math.min(words.length, size * (stage + 1));
    return words.map((word, index) => index < visibleCount ? word : "...").join(" ");
}

function updateReveal(verse, stage) {
    const reveal = document.getElementById('reveal-panel');
    if (reveal) {
        reveal.innerText = revealVerse(verse, stage);
    }
    if (stage==-1) {
       const answer= reveal.appendChild(document.createElement("p"));
       answer.id="answer";
       answer.textContent = `- ${bookName(verse.book)} ${verse.chapter}:${verse.verse}`;
    }
}

// Opens the chapter the game's verse is from. version: the Bible it's in.
export function readChapter(idx, version, allowMature) {
    if (bibleData[idx]) openChapter(bibleData, bibleData[idx], version, allowMature);
}

// Today's solved verse, saved so a finished Daily can show it again.
export function getAnswer(idx, version) {
    const verse = bibleData[idx];
    if (!verse) return null;
    return { text: verse.text, reference: `${bookName(verse.book)} ${verse.chapter}:${verse.verse}`, version };
}

export function submitFromData(stage, idx, options = {}) {
    const verse = bibleData[idx];
    if (!verse) return [stage, idx];

    // Provide helper to validate a guessed verse exists in our dataset
    options.isValidVerse = options.isValidVerse || function(book, chapter, verseNum) {
        return bibleData.some(item => item.book === book && Number(item.chapter) === Number(chapter) && Number(item.verse) === Number(verseNum));
    };

    // Check the row (options may include hardMode)
    const nextStage = setRow(stage, verse, options);
    
    // Update the revealed text based on new stage
    updateReveal(verse, nextStage);
    
    return [nextStage, idx];
}