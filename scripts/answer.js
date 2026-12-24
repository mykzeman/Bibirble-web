import { getLocalDateKey } from "./data.js";
import { calcScore } from "./submit.js";

// Share grid squares for each clue. There's no tan square emoji, so close
// clues use the yellow one, the nearest match.
export const EMOJI = {
    "right": "🟫",
    "close": "🟨",
    "wrong": "⬛"
};

// The game's home. A Random game's link carries its seed (plus the Useful
// verses, Christmas and Lent switches), so it opens the same puzzle: the verse is
// picked by its World English Bible reference, then shown in the player's
// own version. Opened by the shared-link code in game.js.
export const SITE_URL = "https://bibirble.app";

export function shareLink(info = {}) {
    if (info.mode !== "random" || info.seed === null || info.seed === undefined) return SITE_URL;
    let link = `${SITE_URL}/?seed=${info.seed}`;
    if (info.usefulOnly) link += "&useful=1";
    if (info.season) link += `&${info.season}=1`;
    return link;
}

// Builds the spoiler-free share text from the colored rows.
// info: { mode: 'daily'|'random', seed, hardMode, usefulOnly, season: 'christmas'|'lent'|'', version: 'WEB'|'KJV'|... }
export function buildShareText(info = {}) {
    const lines = [];
    document.querySelectorAll(".game-row").forEach(row => {
        const cells = Array.from(row.querySelectorAll("select, .text-ctrl"));
        const emojis = cells.map(cell => EMOJI[cell.dataset.clue]);
        // Skip rows that were never submitted
        if (emojis.length && emojis.every(Boolean)) lines.push(emojis.join(""));
    });

    const solved = lines[lines.length - 1] === EMOJI.right.repeat(5);
    const guesses = `${solved ? lines.length : "X"}/7${info.hardMode ? "*" : ""}`;
    const label = (info.mode === "daily"
        ? `Daily ${getLocalDateKey()}`
        : `Random (seed ${info.seed})`) + (info.version ? ` ${info.version}` : "") + ({ christmas: " 🎄", lent: " ✝️" }[info.season] || "");

    return `Bibirble ${label} ${guesses}\n\n${lines.join("\n")}\n\nScore: ${calcScore()}/100\nCould you beat this score?\n${shareLink(info)}`;
}

// Shares the result: native share sheet on phones, clipboard otherwise, and
// always shows the text so it can be copied by hand.
export async function share(info = {}) {
    const shareText = buildShareText(info);
    const shareEl = document.getElementById("submit");

    let view = document.getElementById("view");
    if (!view) {
        view = document.createElement("div");
        view.id = "view";
        document.querySelector(".frame").appendChild(view);
    }
    view.innerHTML = "";
    const heading = view.appendChild(document.createElement("h6"));
    heading.innerText = "Copy the following text if automatic copying doesn't work!";
    const p = view.appendChild(document.createElement("p"));
    p.innerText = shareText;

    if (navigator.share) {
        try {
            await navigator.share({ text: shareText });
            if (shareEl) shareEl.innerText = "Shared!";
            return;
        } catch (e) {
            if (e && e.name === "AbortError") return; // player closed the share sheet
        }
    }
    try {
        await navigator.clipboard.writeText(shareText);
        if (shareEl) shareEl.innerText = "Copied to Clipboard";
    } catch (e) {
        if (shareEl) shareEl.innerText = "Copy the text below";
    }
}
