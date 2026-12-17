// share.js: the Share Bibirble button on the menu, and the Share and Testimony card in Settings.
// Nothing is sent to us: the text goes to the player's own share sheet, or the clipboard.
import { SITE_URL } from "./answer.js";

const INVITE = "Try Bibirble, a daily game where you guess the Bible verse from its first words!";

// Native share sheet on phones, clipboard otherwise. Says how it went in the status line.
async function shareText(text, status) {
    const say = (msg) => { if (status) status.textContent = msg; };
    if (navigator.share) {
        try {
            await navigator.share({ text });
            say("Shared! Thank you!");
            return;
        } catch (e) {
            if (e && e.name === "AbortError") return; // closed the share sheet
        }
    }
    try {
        await navigator.clipboard.writeText(text);
        say("Copied! Paste it wherever you like.");
    } catch {
        say("Couldn't copy. Select the text and copy it by hand.");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const menuStatus = document.getElementById("share-menu-status");
    document.getElementById("share-game")?.addEventListener("click", () =>
        shareText(`${INVITE}\n${SITE_URL}`, menuStatus));
    document.getElementById("share-game-settings")?.addEventListener("click", () =>
        shareText(`${INVITE}\n${SITE_URL}`, document.getElementById("testimony-status")));

    // The testimony is kept on this device only, so it isn't lost if the app closes.
    const box = document.getElementById("testimony-text");
    if (!box) return;
    box.value = localStorage.getItem("testimony") || "";
    box.addEventListener("input", () => localStorage.setItem("testimony", box.value));
    document.getElementById("share-testimony")?.addEventListener("click", () => {
        const status = document.getElementById("testimony-status");
        const words = box.value.trim();
        if (!words) {
            status.textContent = "Write your testimony first.";
            box.focus();
            return;
        }
        shareText(`My testimony:\n${words}\n\n${INVITE}\n${SITE_URL}`, status);
    });
});
