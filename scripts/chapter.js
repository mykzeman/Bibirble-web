// The chapter reader: "Read the whole chapter" after a game opens the chapter
// the verse is from, in the Bible the game was played in. The same as bibirble's
// src/ChapterDialog.cpp.
import { bookName } from "./books.js";

// The verses too short to be puzzles ("Jesus wept."), by Bible version: lists of
// [book, chapter, verse, text], plus true if R18. Built by bibirble's tools/sort.py.
let extras = null;
async function loadExtras(version) {
    if (!extras) {
        const res = await fetch("scripts/chapter_extras.json");
        if (!res.ok) throw new Error(`couldn't load chapter_extras.json (${res.status})`);
        extras = await res.json();
    }
    return extras[version.id].map(([book, chapter, verse, text, mature]) => ({ book, chapter, verse, text, mature }));
}

// A chapter's verses in order. Mature (R18) ones are left out unless R18 mode is
// on, like in the games. Returns { verses, hidden }: hidden is how many were.
export function getChapter(data, item, allowMature) {
    const all = data
        .filter(v => v.book === item.book && Number(v.chapter) === Number(item.chapter))
        .sort((a, b) => a.verse - b.verse);
    const verses = all.filter(v => allowMature || !v.mature);
    return { verses, hidden: all.length - verses.length };
}

// Opens the reader at the top of the chapter, with the game's verse in bold.
// version: the Bible it's in (versions.js).
export async function openChapter(data, item, version, allowMature) {
    let short = [], missing = false;
    try { short = await loadExtras(version); } catch (e) { console.warn(e); missing = true; }
    const { verses, hidden } = getChapter(data.concat(short), item, allowMature);
    document.getElementById("chapter-title").textContent = `${bookName(item.book)} ${item.chapter} (${version.short})`;
    const text = document.getElementById("chapter-text");
    text.replaceChildren(...verses.map(v => {
        const line = document.createElement("p");
        line.className = Number(v.verse) === Number(item.verse) ? "chapter-verse" : "";
        line.appendChild(document.createElement("sup")).textContent = v.verse;
        line.append(` ${v.text}`);
        return line;
    }));
    if (missing) {
        text.appendChild(document.createElement("p")).textContent =
            "Couldn't load the chapter's shortest verses, so some may be missing. Check your connection and open it again.";
    }
    if (hidden) {
        text.appendChild(document.createElement("p")).textContent =
            "Some verses are left out because they're only shown in R18 mode. Your own Bible has them all.";
    }
    const dialog = document.getElementById("chapter-dialog");
    if (!dialog.open) dialog.showModal(); // a double tap opens it once
    text.scrollTop = 0;
}

document.getElementById("chapter-close").addEventListener("click", () =>
    document.getElementById("chapter-dialog").close());
