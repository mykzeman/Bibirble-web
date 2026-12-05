// feedback.js: the Feedback and Desktop game card in Settings, and the Feedback button on the menu.
// The Google Form and its Sheet are made by tools/feedback-form.gs: paste its "Share link" here.
// While this is empty the Feedback buttons stay hidden.
export const FEEDBACK_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfiCzQVq2CTBPfqsxI6gyZFKI-TBWW6gIa0ap0cBZH3vxn37A/viewform';

// The main download is on itch.io (a plain link in index.html). Preview builds come from GitHub:
// their links point at the releases page until GitHub tells us the newest release's files.
const RELEASES_API = 'https://api.github.com/repos/mykzeman/bibirble/releases?per_page=1';

function showFeedbackButtons() {
    if (!FEEDBACK_FORM_URL) return;
    document.querySelectorAll('[data-feedback-link]').forEach((link) => {
        link.href = FEEDBACK_FORM_URL;
        link.classList.remove('hidden');
    });
}

// Point each preview link straight at its file in the newest GitHub release (alpha releases included).
async function linkNewestDownloads() {
    try {
        const res = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
        if (!res.ok) return;
        const [release] = await res.json();
        if (!release) return;
        document.querySelectorAll('[data-download]').forEach((link) => {
            const asset = (release.assets || []).find((a) => a.name === link.dataset.download);
            if (asset) link.href = asset.browser_download_url;
        });
        const tag = document.getElementById('desktop-version');
        if (tag) tag.textContent = release.tag_name;
    } catch {
        // Offline or rate-limited: the preview links keep the releases page.
    }
}

document.addEventListener('DOMContentLoaded', () => {
    showFeedbackButtons();
    const card = document.getElementById('feedback-card');
    if (card) card.addEventListener('toggle', () => { if (card.open) linkNewestDownloads(); }, { once: true });
});
