// The Michael Event: Bibirble in reverse. You're given the reference and write
// out the verse, one box per word, in 7 tries. Every word turns brown (right
// word, right place), tan (in the verse, somewhere else) or black. It runs
// March 30 to April 2, New Zealand time (michaelDay in season.js), and joins in
// with Lent by wearing its look. The verse can be any verse in the Bible, but
// March 31 is always from 1 Corinthians 13. The rules must match bibirble's src/MichaelEvent.cpp.
import { loadVersion, stdKey, hashStringToInt, pickByKey } from "./data.js";
import { findVersion, getSavedVersion } from "./versions.js";
import { bookName } from "./books.js";
import { calcScore } from "./submit.js";
import { EMOJI, SITE_URL } from "./answer.js";
import { shareText } from "./share.js";
import { openChapter } from "./chapter.js";

const TRIES = 7;
// The Bible keyboard: made for typing the Bible with two thumbs. The letters
// were placed by a search over every letter pair in the World English Bible
// for the least thumb travel, so the busiest ones are in the middle and common
// pairs like T-H swap thumbs. Then the punctuation, with the commonest marks
// under the thumbs. The same as kBibleKeys in bibirble.
const BIBLE_KEYS = ["jdlfvzigx", "cnhryaeoq", "kwsmbptu", ":.,;-!\"'?"];
const MARK_NAMES = {
    ":": "Colon", ".": "Full stop", ",": "Comma", ";": "Semicolon", "-": "Dash", "!": "Exclamation mark",
    '"': "Quotation mark", "'": "Apostrophe", "?": "Question mark", "(": "Opening bracket", ")": "Closing bracket"
};
const STORAGE_KEY = "michaelEvent"; // today's guesses, so leaving doesn't lose them

// Which verse a day of the event uses: any verse in the World English Bible,
// long or short, the same for everyone. Mature (R18) verses only with R18 mode
// on, like the other games. March 31 (day 2) is always a verse from
// 1 Corinthians 13, the love chapter. Returns its index in web.
const LOVE_DAY = 2;
const LOVE_CHAPTER = "1corinthians 13:";
export function pickMichaelVerse(web, year, day, allowMature) {
    let candidates = web.map((_, i) => i).filter(i => allowMature || !web[i].mature);
    if (day === LOVE_DAY) {
        const love = candidates.filter(i => (stdKey(web[i]) || "").startsWith(LOVE_CHAPTER));
        if (love.length) candidates = love;
    }
    return pickByKey(hashStringToInt(`michael ${year}-${day}`), candidates, web);
}

// Just a word's letters and digits, small: capitals and accents never matter.
const PLAIN = { "æ": "ae", "œ": "oe", "ﬁ": "fi", "ﬂ": "fl", "ü": "u", "ï": "i", "ö": "o", "ë": "e" };
const foldWord = word => word.toLowerCase().replace(/[æœﬁﬂüïöë]/g, c => PLAIN[c]);
export function plainWord(word) {
    return foldWord(word).replace(/[^a-z0-9]/g, "");
}

// A word with its punctuation, as it's compared for brown. Curly quotes count
// as straight ones and every dash as -. Marks that aren't on the Bible keyboard
// (some versions' [brackets]) are left out.
export function fullWord(word) {
    return foldWord(word)
        .replace(/[\u201c\u201d]/g, '"')
        .replace(/[\u2018\u2019`]/g, "'")
        .replace(/[\u2013\u2014]|--+/g, "-")
        .replace(/[^a-z0-9,.;:?!"'()-]/g, "");
}

// Splits text into words at spaces and after long dashes. Punctuation stays
// with its word; a mark on its own joins the word before it, or the word after
// it if it opens something.
export function splitWords(text) {
    const words = [];
    let before = "";
    for (const token of text.replace(/[\u2013\u2014]|--+/g, "$& ").split(/\s+/)) {
        if (plainWord(token) !== "") {
            words.push(before + token);
            before = "";
        } else if (words.length && !before && !/[\u201c\u2018(]/.test(token)) {
            words[words.length - 1] += token;
        } else {
            before += token;
        }
    }
    return words;
}

// Clues for a guess, like the digits in Bibirble. Brown first: the right word
// in the right place, punctuation and all. Then tan: words that are in the verse
// somewhere else, or whose punctuation is off, each used once. Empty boxes are
// wrong.
export function scoreWords(guess, answer) {
    const pool = answer.map(plainWord);
    const words = answer.map((_, i) => plainWord(guess[i] || ""));
    const clues = answer.map((word, i) => {
        if (words[i] === "" || fullWord(guess[i]) !== fullWord(word)) return "wrong";
        pool[i] = null;
        return "right";
    });
    words.forEach((word, i) => {
        const at = clues[i] === "right" || word === "" ? -1 : pool.indexOf(word);
        if (at === -1) return;
        clues[i] = "close";
        pool[at] = null;
    });
    return clues;
}

const $ = id => document.getElementById(id);
let game = null; // { key, ref, date, version, reference, text, answer, guesses }

const cluesOf = () => game.guesses.map(guess => scoreWords(guess, game.answer));
const isRight = clues => clues.every(clue => clue === "right");
function isOver() {
    const all = cluesOf();
    return all.length >= TRIES || (all.length > 0 && isRight(all[all.length - 1]));
}

function readSave(key) {
    try {
        const save = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return save && save.key === key && Array.isArray(save.guesses) ? save : null;
    } catch (e) {
        return null;
    }
}

function writeSave() {
    try {
        localStorage.setItem(STORAGE_KEY,
            JSON.stringify({ key: game.key, ref: game.ref, version: game.version.id, guesses: game.guesses }));
    } catch (e) { /* storage blocked: the game still plays */ }
}

// The menu's Michael Event card. Shown only while the event is on.
export function updateMichaelCard() {
    const { day } = window.BibirbleSeason.michaelDay();
    $("michael-card").classList.toggle("hidden", !day);
    if (day) $("michael-card-title").textContent = `Michael Event, day ${day} of 4.`;
}

// Opens today's puzzle. Returns false if the event isn't on.
export async function openMichael(allowMature = false) {
    const { year, day } = window.BibirbleSeason.michaelDay();
    if (!day) return false;
    const key = `${year}-${day}`;
    const save = readSave(key);
    // A game carries on with the verse and Bible version it was started in.
    const web = await loadVersion(findVersion("web"));
    let version = save ? findVersion(save.version) : getSavedVersion();
    const ref = save ? save.ref : stdKey(web[pickMichaelVerse(web, year, day, allowMature)]);
    const own = await loadVersion(version);
    let item = own.find(v => stdKey(v) === ref && (allowMature || save || !v.mature));
    let notice = "";
    if (!item) {
        notice = `Today's verse is from the World English Bible instead of the ${version.name}.`;
        version = findVersion("web");
        item = web.find(v => stdKey(v) === ref);
    }
    game = {
        key, ref, version, text: item.text, answer: splitWords(item.text),
        date: `${year}-${["03-30", "03-31", "04-01", "04-02"][day - 1]}`,
        reference: `${bookName(item.book)} ${item.chapter}:${item.verse}`,
        guesses: save ? save.guesses : [],
        bible: version.id === "web" ? web : own, item, allowMature // for the chapter reader
    };
    $("michael-day").textContent = `Michael Event ${day}/4`;
    $("michael-reference").textContent = `${game.reference} (${version.short})`;
    $("michael-notice").textContent = notice;
    $("michael-status").textContent = "";
    draw();
    return true;
}

function draw() {
    const all = cluesOf();
    const over = isOver();
    const past = $("michael-guesses");
    past.replaceChildren(...game.guesses.map((guess, g) => {
        const row = document.createElement("div");
        row.className = "word-row";
        all[g].forEach((clue, i) => {
            const tile = row.appendChild(document.createElement("span"));
            tile.className = "word-tile";
            tile.dataset.clue = clue;
            tile.textContent = guess[i] || "\u00a0\u00a0";
        });
        return row;
    }));

    const row = $("michael-input");
    row.replaceChildren();
    $("michael-keys").classList.toggle("hidden", over);
    $("michael-share").classList.toggle("hidden", !over);
    $("michael-chapter").classList.toggle("hidden", !over);
    $("michael-how").classList.toggle("hidden", game.guesses.length > 0);
    if (over) {
        const won = isRight(all[all.length - 1]);
        $("michael-result").textContent = won
            ? `You wrote it! ${game.guesses.length}/${TRIES}. Score: ${calcScore(all)}%`
            : `Out of tries. Keep that one in your heart for next time! Score: ${calcScore(all)}%`;
        $("michael-answer").textContent = game.text;
        return;
    }
    $("michael-result").textContent = `Try ${game.guesses.length + 1} of ${TRIES}: ${game.answer.length} words`;
    $("michael-answer").textContent = "";
    game.answer.forEach((word, i) => {
        const box = row.appendChild(document.createElement("input"));
        box.type = "text";
        box.className = "word-box";
        box.inputMode = "none"; // the Bible keyboard, not the phone's
        box.autocomplete = "off";
        box.autocapitalize = "none";
        box.spellcheck = false;
        box.setAttribute("aria-label", `Word ${i + 1} of ${game.answer.length}`);
        // About as wide as the word, a small clue to its length.
        box.style.width = `${Math.max(3, fullWord(word).length) + 2.5}ch`;
        // A word that was right in an earlier try stays filled in.
        const known = all.findIndex(clues => clues[i] === "right");
        if (known !== -1) {
            box.value = game.guesses[known][i];
            box.dataset.clue = "right";
            box.readOnly = true;
            box.tabIndex = -1;
            return;
        }
        // The right word with its punctuation off stays too, ready to be fixed.
        const last = game.guesses.length ? game.guesses[game.guesses.length - 1][i] : "";
        if (last && plainWord(last) === plainWord(word)) {
            box.value = last;
            box.dataset.clue = "close";
        }
    });
}

const boxes = () => Array.from($("michael-input").children);
const openBoxes = () => boxes().filter(box => !box.readOnly);

function moveFrom(box, step) {
    const list = openBoxes();
    const next = list[list.indexOf(box) + step];
    if (next) next.focus();
}

// Ready to type as soon as the screen opens.
export function focusFirstWord() {
    if (!isOver()) openBoxes()[0].focus();
}

// The box being typed in: the focused one, or the first still empty.
function currentBox() {
    const list = openBoxes();
    return list.find(box => box === document.activeElement) || list.find(box => !box.value) || list[0];
}

function pressKey(key) {
    if (!game || isOver()) return;
    const box = currentBox();
    if (document.activeElement !== box) box.focus();
    if (key === "next") {
        moveFrom(box, 1);
    } else if (key === "del") {
        if (box.value === "") moveFrom(box, -1);
        else box.value = box.value.slice(0, -1);
    } else {
        box.value += key;
    }
}

function buildKeyboard() {
    const addKey = (row, label, key, name) => {
        const button = row.appendChild(document.createElement("button"));
        button.type = "button";
        button.className = "bible-key";
        button.textContent = label;
        if (name) button.setAttribute("aria-label", name);
        // Keeps the word box focused while tapping keys.
        button.addEventListener("pointerdown", event => event.preventDefault());
        button.addEventListener("click", () => pressKey(key));
        return button;
    };
    const keys = $("michael-keys");
    BIBLE_KEYS.forEach((letters, r) => {
        const row = document.createElement("div");
        row.className = "bible-key-row";
        for (const letter of letters) addKey(row, letter.toUpperCase(), letter, MARK_NAMES[letter]);
        if (r === 2) addKey(row, "⌫", "del", "Delete");
        keys.insertBefore(row, keys.lastElementChild);
    });
    const last = keys.lastElementChild;
    for (const mark of "()") addKey(last, mark, mark, MARK_NAMES[mark]);
    addKey(last, "Next word", "next").classList.add("wide");
    last.append(last.firstElementChild); // Submit goes last
}

// Space goes to the next box. Pasted text fills one box per word, going past
// the brown ones only if the text has them too.
function onInput(event) {
    const box = event.target;
    if (!/[\s\u2013\u2014]/.test(box.value)) return;
    const typed = box.value;
    const words = splitWords(typed);
    if (words.length <= 1) {
        box.value = words[0] || "";
        if (words.length) moveFrom(box, 1);
        return;
    }
    const list = boxes();
    let at = list.indexOf(box);
    box.value = "";
    for (const word of words) {
        while (at < list.length && list[at].readOnly && plainWord(list[at].value) !== plainWord(word)) at++;
        if (at >= list.length) break;
        if (!list[at].readOnly) list[at].value = word;
        at++;
    }
    const next = list.slice(at).find(b => !b.readOnly);
    if (next) next.focus();
}

function submit() {
    if (!game || isOver()) return;
    if (openBoxes().every(box => plainWord(box.value) === "")) {
        $("michael-status").textContent = "Write at least one word first.";
        return;
    }
    $("michael-status").textContent = "";
    game.guesses.push(boxes().map(box => box.value.trim()));
    writeSave();
    draw();
    if (isOver()) {
        $("michael-result").scrollIntoView({ block: "center" });
    } else {
        focusFirstWord();
    }
}

// Spoiler-free, like the Daily's. Must match MichaelShareText in bibirble.
export function michaelShareText() {
    const all = cluesOf();
    const rows = all.map(clues => clues.map(clue => EMOJI[clue]).join(""));
    const tries = isRight(all[all.length - 1]) ? all.length : "X";
    return `Bibirble Michael Event ${game.date} ${game.version.short} ${tries}/${TRIES}\n\n${rows.join("\n")}\n\n` +
        `Score: ${calcScore(all)}%\nCan you write out this verse?\n${SITE_URL}`;
}

buildKeyboard();
$("michael-input").addEventListener("input", onInput);
// Keeps the word being typed above the keyboard (its scroll margin is in styles.css).
$("michael-input").addEventListener("focusin", event => event.target.scrollIntoView({ block: "nearest" }));
$("michael-input").addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        submit();
    } else if (event.key === "Backspace" && event.target.value === "") {
        event.preventDefault();
        moveFrom(event.target, -1);
    }
});
$("michael-submit").addEventListener("click", submit);
$("michael-chapter").addEventListener("click", () =>
    openChapter(game.bible, game.item, game.version, game.allowMature));
$("michael-share").addEventListener("click", () => shareText(michaelShareText(), $("michael-status")));
updateMichaelCard();
