import { initGame, submitFromData, getLocalDateKey, getAnswer, readChapter } from "./data.js";
import { share } from "./answer.js";
import { calcScore } from "./submit.js";
import { focusFirstWord, openMichael, updateMichaelCard } from "./michael.js";
import { AREAS, AREA_NAMES, bookName } from "./books.js";
import { VERSIONS, findVersion, getSavedVersion, saveVersion } from "./versions.js";

var stage = 0;
var targetIndex = 0;
var currentMode = 'daily';
var currentSeed = null;
var currentHardMode = false;
var currentUsefulOnly = false;
var currentBookHints = false;
var currentAllowMature = false;
var currentSeason = ''; // 'christmas', 'lent' or ''
var currentVersion = getSavedVersion();
var gameOver = false;

function getTodayKey() {
    return getLocalDateKey();
}

// The Main Menu button (above the title) only shows when leaving is allowed:
// Random games outside hard mode, or any game that's over.
function canLeaveGame() {
    return gameOver || (currentMode === 'random' && !currentHardMode);
}

function updateTopBar() {
    const topBar = document.getElementById('game-top-bar');
    if (topBar) topBar.classList.toggle('hidden', !canLeaveGame());
}

// Shows the digit keys and Enter while playing, or one big Share key once the
// game is over.
function setKeypadGameOver(over) {
    const keyboard = document.querySelector('.keyboard-panel');
    if (keyboard) keyboard.classList.toggle('game-over', over);
    const submit = document.getElementById('submit');
    if (!submit) return;
    submit.disabled = false;
    submit.innerHTML = over
        ? '<span class="icon" aria-hidden="true">share</span> Share'
        : '<span class="icon" aria-hidden="true">keyboard_return</span>';
    submit.setAttribute('aria-label', over ? 'Share' : 'Submit Answer');
}

function lockGameForToday() {
    const revealPanel = document.getElementById('reveal-panel');
    const submit = document.getElementById('submit');

    if (revealPanel) {
        // Show today's solved verse (saved when the Daily was finished).
        let answer = null;
        try {
            answer = JSON.parse(localStorage.getItem('dailyAnswer'));
        } catch (e) { /* storage blocked or old data: just show the message */ }
        if (answer && answer.date === getTodayKey() && answer.text) {
            revealPanel.innerText = answer.text;
            const ref = revealPanel.appendChild(document.createElement('p'));
            ref.id = 'answer';
            ref.textContent = `- ${answer.reference}` + (answer.version ? ` (${answer.version})` : '');
            const note = revealPanel.appendChild(document.createElement('p'));
            note.textContent = "You already played today! Come back tomorrow 🙌";
        } else {
            revealPanel.innerText = "You already played today! Come back tomorrow 🙌";
        }
    }

    document.querySelectorAll('.game-row').forEach(row => {
        row.querySelectorAll('input, select, button').forEach(el => {
            el.disabled = true;
        });
    });

    if (submit) {
        submit.innerText = "Played Today";
        submit.disabled = true;
    }
}

// The menu banner in Lent. Matches LentBanner in bibirble's StartScreen.cpp.
function lentBanner() {
    const position = window.BibirbleSeason.lentPosition();
    const day = window.BibirbleSeason.lentDay(position);
    const special = {
        0: '✝\uFE0E <strong>Ash Wednesday, day 1 of 40.</strong> Lent begins! Every Daily follows the road to Easter.',
        39: '🌿 <strong>Palm Sunday.</strong> Hosanna! The King rides into Jerusalem.',
        43: `✝\uFE0E <strong>Maundy Thursday, day ${day} of 40.</strong> The night of the Last Supper.`,
        44: `✝\uFE0E <strong>Good Friday, day ${day} of 40.</strong> Jesus gave his life for us.`,
        45: `✝\uFE0E <strong>Holy Saturday, day ${day} of 40.</strong> The tomb is sealed. Sunday is coming!`,
        46: '🌅 <strong>He is risen! Happy Easter!</strong> Today\'s Daily is extra special.'
    };
    if (special[position]) return special[position];
    return day === 0
        ? '🌿 <strong>A Sunday in Lent.</strong> Sundays aren\'t part of the 40 days, so today\'s Daily is a verse of hope.'
        : `✝\uFE0E <strong>Lent, day ${day} of 40.</strong> Every Daily follows the road to Easter.`;
}

// Initialize the game on load
// game.js
document.addEventListener('DOMContentLoaded', () => {
    const startDailyBtn = document.getElementById('start-daily');
    const startRandomBtn = document.getElementById('start-random');
    const openSettingsBtn = document.getElementById('open-settings');
    const settingsScreen = document.getElementById('settings-screen');
    const settingsBackBtn = document.getElementById('settings-back');
    const seedInput = document.getElementById('settings-seed');
    const newSeedBtn = document.getElementById('settings-new-seed');
    const hardSwitch = document.getElementById('hard-mode');
    const usefulSwitch = document.getElementById('useful-only');
    const hintsSwitch = document.getElementById('book-hints');
    // The time of year (season.js) and its verses switch. A shared link can
    // set the season of the one game it opens.
    const season = window.BibirbleSeason.current();
    const seasonSwitch = season ? document.getElementById(`${season}-verses`) : null;
    let linkSeason = null;

    // The GitHub Pages copy will be deprecated: its menu says so and points to
    // bibirble.app. The Cloudflare site (bibirble.app) never shows this.
    if (location.hostname.endsWith('.github.io')) {
        const deprecated = document.getElementById('deprecated-banner');
        if (deprecated) deprecated.classList.remove('hidden');
    }

    // Christmas and Lent: a banner on the menu and the season's verses switch.
    // (The look itself is switched on in season.js.)
    if (season) {
        const banner = document.getElementById('season-banner');
        if (banner) {
            banner.innerHTML = season === 'lent' ? lentBanner()
                : new Date().getDate() === 25
                ? '🎁 <strong>Merry Christmas!</strong> Jesus is born! Today\'s Daily is extra special.'
                : '🎄 <strong>Merry Christmas!</strong> Every Daily this season is a Christmas verse.';
            banner.classList.remove('hidden');
        }
        const seasonRow = document.getElementById(`${season}-row`);
        if (seasonRow) seasonRow.classList.remove('hidden');
    }

    // R18 mode: only switches on after a date-of-birth check (18 or older).
    const r18Switch = document.getElementById('r18-mode');
    const r18Verify = document.getElementById('r18-verify');
    const r18Dob = document.getElementById('r18-dob');
    const r18Confirm = document.getElementById('r18-confirm');
    const r18Message = document.getElementById('r18-message');
    let r18Verified = false;

    function showR18Message(text) {
        if (!r18Message) return;
        r18Message.textContent = text;
        r18Message.classList.toggle('hidden', !text);
    }

    if (r18Switch) {
        r18Switch.addEventListener('change', () => {
            if (r18Switch.checked && !r18Verified) {
                r18Switch.checked = false;
                if (r18Verify) r18Verify.classList.remove('hidden');
                showR18Message('Enter your date of birth to turn on R18 mode.');
                if (r18Dob) r18Dob.focus();
            } else if (!r18Switch.checked) {
                if (r18Verify) r18Verify.classList.add('hidden');
                showR18Message('');
            }
        });
    }

    if (r18Confirm) {
        r18Confirm.addEventListener('click', (e) => {
            e.preventDefault();
            const age = ageFromBirthDate(r18Dob ? r18Dob.value : '', new Date());
            if (age === null) {
                showR18Message('Please enter a valid date of birth.');
            } else if (age < 18) {
                showR18Message('Sorry, R18 mode is only for players 18 or older.');
            } else {
                r18Verified = true;
                r18Switch.checked = true;
                if (r18Verify) r18Verify.classList.add('hidden');
                showR18Message('R18 mode is on.');
            }
        });
    }
    const currentSeedDisplay = document.getElementById('current-seed-display');
    const startScreen = document.getElementById('start-screen');
    const gameArea = document.querySelector('.game-scroll-area');
    const keyboard = document.querySelector('.keyboard-panel');
    const backMenuBtn = document.getElementById('btn-back-menu');
    const areasRef = document.getElementById('areas-ref');
    let settingsReturnTo = 'menu';

    // Bible version: remembered on this device, used from the next game on.
    // Its short name (like WEB) shows in the top right corner.
    const versionSelect = document.getElementById('bible-version');
    const versionTag = document.getElementById('version-tag');
    function showVersion(version) {
        if (!versionTag) return;
        versionTag.textContent = version.short;
        versionTag.title = version.name;
        versionTag.setAttribute('aria-label', `Bible version: ${version.name}`);
    }
    if (versionSelect) {
        VERSIONS.forEach(v => {
            const option = versionSelect.appendChild(document.createElement('option'));
            option.value = v.id;
            option.textContent = `${v.name} (${v.short})`;
        });
        versionSelect.value = getSavedVersion().id;
        versionSelect.addEventListener('change', () => {
            saveVersion(versionSelect.value);
            showVersion(findVersion(versionSelect.value));
        });
    }
    showVersion(getSavedVersion());

    // Book areas reference (what a tan book clue means outside hard mode),
    // listing only the books this game's Bible version has.
    const areasList = document.getElementById('areas-list');
    function fillAreasList(gameBooks) {
        if (!areasList) return;
        areasList.innerHTML = '';
        const have = new Set(gameBooks);
        Object.entries(AREAS).forEach(([area, books]) => {
            const shown = books.filter(b => have.has(b));
            if (shown.length === 0) return;
            const item = areasList.appendChild(document.createElement('li'));
            item.appendChild(document.createElement('strong')).textContent = (AREA_NAMES[area] || area) + ': ';
            // No-break spaces keep names like "2 Samuel" on one line.
            item.appendChild(document.createTextNode(
                shown.map(b => bookName(b).replace(/ /g, '\u00a0')).join(', ')));
        });
    }

    if (startDailyBtn) {
        startDailyBtn.addEventListener('click', async () => {
            currentMode = 'daily';
            // if already played, lock
            if (localStorage.getItem('lastPlayedDaily') === getTodayKey()) {
                lockGameForToday();
                return;
            }
            // hide start/settings screens, show game
            if (startScreen) startScreen.classList.add('hidden');
            if (settingsScreen) settingsScreen.classList.add('hidden');
            if (gameArea) gameArea.classList.remove('hidden');
            if (keyboard) keyboard.classList.remove('hidden');
            currentHardMode = !!(hardSwitch && hardSwitch.checked);
            currentUsefulOnly = !!(usefulSwitch && usefulSwitch.checked);
            currentBookHints = !!(hintsSwitch && hintsSwitch.checked);
            currentAllowMature = !!(r18Switch && r18Switch.checked);
            settingsReturnTo = 'game';
            await startGameFromUI();
        });
    }

    if (startRandomBtn) {
        startRandomBtn.addEventListener('click', async () => {
            currentMode = 'random';
            if (startScreen) startScreen.classList.add('hidden');
            if (settingsScreen) settingsScreen.classList.add('hidden');
            if (gameArea) gameArea.classList.remove('hidden');
            if (keyboard) keyboard.classList.remove('hidden');
            currentHardMode = !!(hardSwitch && hardSwitch.checked);
            currentUsefulOnly = !!(usefulSwitch && usefulSwitch.checked);
            currentBookHints = !!(hintsSwitch && hintsSwitch.checked);
            currentAllowMature = !!(r18Switch && r18Switch.checked);
            settingsReturnTo = 'game';
            await startGameFromUI();
        });
    }

    if (seedInput) {
        seedInput.addEventListener('change', () => {
            if (currentSeedDisplay) currentSeedDisplay.textContent = seedInput.value || 'none';
        });
    }

    if (newSeedBtn) {
        newSeedBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (seedInput) {
                const randomValue = Math.floor(Math.random() * 1e9);
                seedInput.value = String(randomValue);
                if (currentSeedDisplay) currentSeedDisplay.textContent = String(randomValue);
            }
        });
    }

    if (openSettingsBtn) {
        openSettingsBtn.addEventListener('click', () => {
            if (startScreen) startScreen.classList.add('hidden');
            if (settingsScreen) settingsScreen.classList.remove('hidden');
            settingsReturnTo = 'menu';
            pushScreenEntry();
        });
    }

    function closeSettings() {
        if (settingsScreen) settingsScreen.classList.add('hidden');
        if (settingsReturnTo === 'menu' && startScreen) {
            startScreen.classList.remove('hidden');
        } else if (settingsReturnTo === 'game' && gameArea) {
            gameArea.classList.remove('hidden');
            if (keyboard) keyboard.classList.remove('hidden');
        }
    }

    if (settingsBackBtn) {
        settingsBackBtn.addEventListener('click', () => {
            closeSettings();
            popScreenEntry();
        });
    }

    // Michael Event (michael.js). You can leave any time: guesses are saved.
    const michaelScreen = document.getElementById('michael-screen');
    document.getElementById('start-michael').addEventListener('click', async () => {
        try {
            if (!await openMichael(!!(r18Switch && r18Switch.checked))) {
                updateMichaelCard();
                showToast('The Michael Event is over. See you next year!');
                return;
            }
        } catch (e) {
            console.error(e);
            showToast("Couldn't load the verse. Check your connection.");
            return;
        }
        startScreen.classList.add('hidden');
        michaelScreen.classList.remove('hidden');
        focusFirstWord();
        pushScreenEntry();
    });

    function closeMichael() {
        michaelScreen.classList.add('hidden');
        startScreen.classList.remove('hidden');
        updateMichaelCard();
    }

    document.getElementById('michael-back').addEventListener('click', () => {
        closeMichael();
        popScreenEntry();
    });

    // Phone back button: the game and settings screens each get a history
    // entry, so back returns to the menu instead of closing the app. An
    // unfinished Daily (or hard mode) game puts the entry straight back, so
    // back can't be used to skip out of it.
    function pushScreenEntry() {
        if (!(history.state && history.state.bibirbleScreen)) {
            history.pushState({ bibirbleScreen: true }, '');
        }
    }

    // Drops our entry after leaving with an on-screen button, so the next
    // back press isn't swallowed.
    function popScreenEntry() {
        if (history.state && history.state.bibirbleScreen) history.back();
    }

    window.addEventListener('popstate', () => {
        const inGame = gameArea && !gameArea.classList.contains('hidden');
        const inSettings = settingsScreen && !settingsScreen.classList.contains('hidden');
        if (inGame) {
            if (canLeaveGame()) {
                goToMainMenu(false);
            } else {
                history.pushState({ bibirbleScreen: true }, '');
                showToast(currentMode === 'daily'
                    ? 'Finish the Daily challenge first!'
                    : 'Finish this hard mode game first!');
            }
        } else if (inSettings) {
            closeSettings();
        } else if (!michaelScreen.classList.contains('hidden')) {
            closeMichael();
        }
    });

    let toastTimer = null;
    function showToast(text) {
        let toast = document.getElementById('toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'toast';
            toast.className = 'toast';
            toast.setAttribute('role', 'status');
            document.body.appendChild(toast);
        }
        toast.textContent = text;
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('show'), 2000);
    }

    // Show timer for daily mode (resets at local midnight)
    startDailyTimer();

    async function startGameFromUI(forceNewRandom = false) {
        // Reset UI rows before starting
        resetGameUI();
        pushScreenEntry();
        // Main Menu button: random games only, never daily or hard mode.
        updateTopBar();
        // Areas reference: not in hard mode.
        if (areasRef) {
            areasRef.classList.toggle('hidden', currentHardMode);
            areasRef.open = false;
        }

        // Christmas and Lent: the Daily is always one of the season's verses;
        // Random games are too while its verses switch is on.
        const gameSeason = linkSeason !== null ? linkSeason
            : currentMode === 'daily' || (seasonSwitch && seasonSwitch.checked) ? season : '';
        linkSeason = null;
        currentVersion = findVersion(versionSelect ? versionSelect.value : getSavedVersion().id);
        showVersion(currentVersion);
        const opts = { mode: currentMode, usefulOnly: currentUsefulOnly, allowMature: currentAllowMature, season: gameSeason,
            version: currentVersion.id };
        const seedVal = seedInput && seedInput.value ? seedInput.value.trim() : '';
        if (currentMode === 'random') {
            if (!seedVal || forceNewRandom) opts.seed = undefined;
            else opts.seed = seedVal;
        }

        const result = await initGame(opts);
        // A Daily whose verse isn't in the player's Bible is played in the
        // World English Bible (result.version), so share/answer name that.
        currentVersion = result.version || currentVersion;
        showVersion(currentVersion);
        const notice = document.getElementById('version-notice');
        if (notice) {
            notice.textContent = result.notice || '';
            notice.classList.toggle('hidden', !result.notice);
        }
        targetIndex = result.idx;
        currentSeed = result.seed;
        currentSeason = result.season || '';
        const firstSelect = document.querySelector('.choice');
        fillAreasList(firstSelect ? (firstSelect.dataset.allBooks || '').split(',') : []);
        if (currentSeedDisplay) {
            currentSeedDisplay.textContent = currentMode === 'random' ? String(currentSeed) : 'none';
        }
        if (currentMode === 'random' && seedInput) seedInput.value = String(currentSeed);
        showIntrosOnce();
    }

    // Pop-up guides, each shown once per device: what the square colours
    // mean (the first game after the brown/tan/black update), then the hard
    // mode rules (the first hard mode game). Only one is open at a time.
    const colourGuide = document.getElementById('colour-guide');
    const hardIntro = document.getElementById('hard-mode-intro');
    const introQueue = [];

    function openNextIntro() {
        const next = introQueue.shift();
        if (next) next.showModal();
    }

    [colourGuide, hardIntro].forEach(dialog => {
        if (!dialog) return;
        const ok = dialog.querySelector('.intro-ok');
        if (ok) ok.addEventListener('click', () => dialog.close());
        dialog.addEventListener('close', openNextIntro);
    });

    // Shows the dialog unless this device has seen it (key in localStorage).
    function queueIntroOnce(dialog, key) {
        if (!dialog || typeof dialog.showModal !== 'function') return;
        try {
            if (localStorage.getItem(key)) return;
            localStorage.setItem(key, '1');
        } catch (e) { /* storage blocked: still show it this time */ }
        introQueue.push(dialog);
    }

    function showIntrosOnce() {
        queueIntroOnce(colourGuide, 'seenColourGuide');
        if (currentHardMode) queueIntroOnce(hardIntro, 'seenHardModeIntro');
        if (!document.querySelector('dialog[open]')) openNextIntro();
    }

    // The help button in the game opens the colour guide again.
    const colourHelpBtn = document.getElementById('btn-colour-help');
    if (colourHelpBtn && colourGuide) {
        colourHelpBtn.addEventListener('click', () => {
            if (!colourGuide.open && typeof colourGuide.showModal === 'function') colourGuide.showModal();
        });
    }
    
    // Post-game controls wiring
    const btnPlayRandom = document.getElementById('btn-play-random');
    const btnViewSeed = document.getElementById('btn-view-seed');
    const postGame = document.getElementById('post-game-controls');

    const btnReadChapter = document.getElementById('btn-read-chapter');
    if (btnReadChapter) {
        btnReadChapter.addEventListener('click', () =>
            readChapter(targetIndex, currentVersion, !!(r18Switch && r18Switch.checked)));
    }

    function resetGameUI() {
        stage = 0;
        gameOver = false;
        const view = document.getElementById('view');
        if (view) view.remove();
        // Clear reveal panel
        const reveal = document.getElementById('reveal-panel');
        if (reveal) {
            reveal.innerText = '';
            const ans = document.getElementById('answer');
            if (ans) ans.remove();
        }

        const rows = document.querySelectorAll('.game-row');
        rows.forEach((row, i) => {
            const isFirst = i === 0;
            if (isFirst) row.classList.remove('disabled'); else row.classList.add('disabled');
            row.querySelectorAll('input, select').forEach(el => {
                el.disabled = !isFirst;
                if (el.tagName === 'INPUT') el.value = '';
                if (el.tagName === 'SELECT') el.value = '';
                // clear the clue colours
                delete el.dataset.clue;
            });
        });

        setKeypadGameOver(false);
        updateKeypadColours();
        if (postGame) postGame.classList.add('hidden');
    }

    function goToMainMenu(fromButton = true) {
        resetGameUI();
        if (gameArea) gameArea.classList.add('hidden');
        if (keyboard) keyboard.classList.add('hidden');
        if (startScreen) startScreen.classList.remove('hidden');
        const topBar = document.getElementById('game-top-bar');
        if (topBar) topBar.classList.add('hidden');
        settingsReturnTo = 'menu';
        if (fromButton) popScreenEntry();
    }

    if (backMenuBtn) backMenuBtn.addEventListener('click', () => goToMainMenu());

    if (btnPlayRandom) btnPlayRandom.addEventListener('click', async () => {
        // Start another random game
        currentMode = 'random';
        if (startScreen) startScreen.classList.add('hidden');
        if (gameArea) gameArea.classList.remove('hidden');
        if (keyboard) keyboard.classList.remove('hidden');
        // clear any seed input to force new random
        if (seedInput) seedInput.value = '';
        await startGameFromUI(true);
    });

    if (btnViewSeed) btnViewSeed.addEventListener('click', async () => {
        // Allow viewing/setting seed after game
        const current = currentSeed || '';
        const entered = prompt('View or enter seed (leave blank to cancel):', String(current));
        if (entered === null) return; // cancelled
        // If user provided a value, set it and start a random game with that seed
        if (entered !== '') {
            if (seedInput) seedInput.value = entered;
            currentMode = 'random';
            if (startScreen) startScreen.classList.add('hidden');
            if (gameArea) gameArea.classList.remove('hidden');
            if (keyboard) keyboard.classList.remove('hidden');
            await startGameFromUI(false);
        }
    });

    // A shared link (bibirble.app/?seed=123, see shareLink() in answer.js)
    // opens that Random puzzle straight away, in the player's own version.
    // The link's switches are only used for this game, not saved.
    const linkParams = new URLSearchParams(location.search);
    const linkSeed = (linkParams.get('seed') || '').trim();
    if (/^\d{1,9}$/.test(linkSeed) && seedInput && startRandomBtn) {
        history.replaceState(null, '', location.pathname);
        seedInput.value = linkSeed;
        const savedUseful = usefulSwitch && usefulSwitch.checked;
        if (usefulSwitch) usefulSwitch.checked = linkParams.get('useful') === '1';
        linkSeason = ['christmas', 'lent'].find(s => linkParams.get(s) === '1') || '';
        startRandomBtn.click(); // reads the switches before its first await
        if (usefulSwitch) usefulSwitch.checked = savedUseful;
    }
});

// Submit button: checks the guess, or shares the result once the game is over.
export function onSubmitPressed() {
    if (gameOver) {
        share({ mode: currentMode, seed: currentSeed, hardMode: currentHardMode, usefulOnly: currentUsefulOnly && !currentSeason,
            season: currentSeason,
            version: currentVersion.short });
    } else {
        FinalSubmit();
    }
}

export function FinalSubmit() {
    const today = getTodayKey();
    const result = submitFromData(stage, targetIndex, { hardMode: currentHardMode, bookHints: currentBookHints });
    stage = result[0];
    updateKeypadColours();

    if (stage === -1) {
        if (currentMode === 'daily') {
            localStorage.setItem('lastPlayedDaily', today);
            const answer = getAnswer(targetIndex, currentVersion.short);
            if (answer) localStorage.setItem('dailyAnswer', JSON.stringify({ date: today, ...answer }));
        }
        gameOver = true;
        setKeypadGameOver(true);
        updateTopBar();
        // Show post-game controls and the score between them
        const scoreEl = document.getElementById('score');
        if (scoreEl) scoreEl.textContent = `Score: ${calcScore()}%`;
        const postGame = document.getElementById('post-game-controls');
        if (postGame) postGame.classList.remove('hidden');
    }
}

// Number keys show the best clue each digit has had this game, like a
// Wordle keyboard: brown (right) beats tan (close) beats black (wrong).
// Matches UpdateDigitKeyColours in bibirble's BibirbleWindow.cpp.
function updateKeypadColours() {
    const rank = { wrong: 1, close: 2, right: 3 };
    const best = {};
    document.querySelectorAll('.game-row .text-ctrl').forEach(ctrl => {
        const clue = ctrl.dataset.clue;
        if (!rank[clue] || ctrl.value === '') return;
        if (!best[ctrl.value] || rank[clue] > rank[best[ctrl.value]]) best[ctrl.value] = clue;
    });
    document.querySelectorAll('.keypad .button').forEach(key => {
        const digit = key.textContent.trim();
        key.classList.remove('key-right', 'key-close', 'key-wrong');
        if (/^\d$/.test(digit) && best[digit]) key.classList.add(`key-${best[digit]}`);
    });
}

// Whole years between a YYYY-MM-DD birth date and today, or null if the
// date is missing, invalid, or in the future.
export function ageFromBirthDate(value, today) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (!match) return null;
    const [year, month, day] = match.slice(1).map(Number);
    const birth = new Date(year, month - 1, day);
    if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) return null;
    if (birth > today) return null;
    let age = today.getFullYear() - year;
    const hadBirthday = today.getMonth() > month - 1 ||
        (today.getMonth() === month - 1 && today.getDate() >= day);
    if (!hadBirthday) age--;
    return age;
}

function startDailyTimer() {
    const timerEl = document.getElementById('timer');
    if (!timerEl) return;

    function update() {
        const now = new Date();
        // Next challenge arrives at the player's local midnight.
        const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        let diff = nextMidnight - now;
        if (diff < 0) diff = 0;
        const hrs = Math.floor(diff / 3600000);
        const mins = Math.floor((diff % 3600000) / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        timerEl.innerText = `Next Challenge arrives in: ${String(hrs).padStart(2,'0')}:${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
    }

    update();
    setInterval(update, 1000);
}