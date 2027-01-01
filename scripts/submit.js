import { findListKey, findAuthor, filterBooksByClues, bookName, fillBookSelect } from "./books.js";

function getGameRows(rowIndex) {
    const gameRow = document.querySelectorAll(".game-row")[rowIndex];
    if (!gameRow) return [];

    const values = [];
    const bookSelect = gameRow.querySelector(".choice");
    values.push(bookSelect.value);

    const inputs = gameRow.querySelectorAll(".text-ctrl");
    inputs.forEach(element => {
        values.push(element.value);
    });

    // Book + 4 inputs = 5 values. Ensure none are empty.
    if (values.length === 5 && values.every(v => v !== "")) {
        return values;
    } else {
        return [];
    }
}

// The squares of every row played so far in a Daily or Random game.
function playedRows() {
    return Array.from(document.querySelectorAll(".game-row"))
        .map(row => Array.from(row.querySelectorAll(".choice, .text-ctrl")).map(cell => ({
            value: cell.matches(".choice") ? "book" : cell.value, clue: cell.dataset.clue
        })))
        .filter(row => row.every(square => square.clue));
}

// The score as a percentage: a first-try win is 100 and every wrong guess costs
// 10. Finding the verse's different numbers (and its book) early wins back up to
// 9: each one counts once, however often it's in the reference, and adds to
// every wrong guess it was already found by (brown counts 1, tan a half). So a
// win in fewer guesses always scores more. A game that isn't won (the last row
// isn't all brown) scores 0. Must match ScorePercent() in
// bibirble's GuessColor.h.
// rows: one list of { value, clue } squares per row played. value is the number
// guessed, "book" for the book, or the word in the Michael Event.
export function calcScore(rows = playedRows()) {
    if (!rows.length || !rows[rows.length - 1].every(square => square.clue === "right")) return 0;
    const wrongRows = rows.length - 1;
    if (wrongRows === 0) return 100;
    // Every different number (or word) in the answer: 2 once found, 1 if only tan.
    const found = new Map(rows[wrongRows].map(square => [square.value, 0]));
    let halves = 0;
    for (const row of rows.slice(0, -1)) {
        for (const { value, clue } of row) {
            const points = clue === "right" ? 2 : clue === "close" ? 1 : 0;
            if (points > (found.get(value) ?? 2)) found.set(value, points);
        }
        for (const points of found.values()) halves += points;
    }
    return 100 - 10 * wrongRows + Math.round(9 * halves / (2 * wrongRows * found.size));
}

export function setRow(currentStage, verse, options = {}) {
    const inputs = getGameRows(currentStage);

    if (inputs.length === 5) {
        const rowElements = document.querySelectorAll(".game-row");
        const activeRow = rowElements[currentStage];
        const nextRow = rowElements[currentStage + 1];

        // Tan (close) book clues mean "same area", or "same author" in hard mode.
        const groupOf = options.hardMode ? findAuthor : findListKey;

        // Hard-mode enforcement: validate guess against previous clues and dataset before accepting
        if (options.hardMode) {
            // Build constraints from previous rows
            const requiredRight = [null, null, null, null];
            const requiredClose = [];
            let requiredBook = null;
            let requiredArea = null;

            for (let r = 0; r < currentStage; r++) {
                const row = rowElements[r];
                const bookOpt = row.querySelector('.choice');
                const bookClue = bookOpt ? bookOpt.dataset.clue : null;
                if (bookClue === 'right') {
                    requiredBook = bookOpt.value;
                } else if (bookClue === 'close') {
                    requiredArea = requiredArea || groupOf(bookOpt.value);
                }

                const ctrls = row.querySelectorAll('.text-ctrl');
                ctrls.forEach((ctrl, i) => {
                    const clue = ctrl.dataset.clue;
                    if (clue === 'right') requiredRight[i] = ctrl.value;
                    else if (clue === 'close') requiredClose.push(ctrl.value);
                });
            }

            const guessBook = inputs[0];
            const guessDigits = inputs.slice(1);
            // Check book constraints
            if (requiredBook && guessBook !== requiredBook) {
                alert('Hard mode: your guess must use the previously confirmed book.');
                return currentStage;
            }
            if (requiredArea && groupOf(guessBook) !== requiredArea) {
                alert('Hard mode: your guess must be in the previously hinted author.');
                return currentStage;
            }

            // Check brown (right) digit constraints
            for (let i = 0; i < 4; i++) {
                if (requiredRight[i] !== null && guessDigits[i] !== requiredRight[i]) {
                    alert('Hard mode: your guess must keep previously revealed digits in the same positions.');
                    return currentStage;
                }
            }

            // Check tan (close) presence
            for (const cd of requiredClose) {
                if (!guessDigits.includes(cd)) {
                    alert('Hard mode: your guess must include previously revealed digits (tan hints).');
                    return currentStage;
                }
            }

            // Verify guessed verse exists in dataset
            if (typeof options.isValidVerse === 'function') {
                const chapter = guessDigits[0] + guessDigits[1];
                const verseNum = guessDigits[2] + guessDigits[3];
                if (!options.isValidVerse(guessBook, chapter, verseNum)) {
                    alert('Hard mode: guessed verse must exist in the dataset.');
                    return currentStage;
                }
            }
        }

        // Disable current row
        activeRow.classList.add("disabled");
        activeRow.querySelectorAll("input, select").forEach(el => el.disabled = true);

        // Enable next row if it exists
        if (nextRow) {
            nextRow.classList.remove("disabled");
            nextRow.querySelectorAll("input, select").forEach(el => el.disabled = false);
            // Small screens: keep the row you're about to fill in on screen.
            nextRow.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }

        // --- Check Book Answer ---
        let correctCount = 0;
        const bookGuess = inputs[0];
        const bookOption = activeRow.querySelector(".choice");

        // Clues: 'right' (brown), 'close' (tan) or 'wrong' (black). Saved in
        // data-clue; styles.css colours the boxes from it.
        if (bookGuess === verse.book) {
            bookOption.dataset.clue = 'right';
            correctCount++;
        } else if (groupOf(bookGuess) === groupOf(verse.book)) {
            bookOption.dataset.clue = 'close';
        } else {
            bookOption.dataset.clue = 'wrong';
        }

        // --- Check Digit Answers ---
        inputs.shift(); // Remove book, leave 4 digits
        
        const chapterAnswer = String(verse.chapter).padStart(2, '0');
        const verseAnswer = String(verse.verse).padStart(2, '0'); 
        // Target digits: [c1, c2, v1, v2]
        const answerDigits = [chapterAnswer.charAt(0), chapterAnswer.charAt(1), verseAnswer.charAt(0), verseAnswer.charAt(1)];
        const guessDigits = inputs;
        const textCtrls = activeRow.querySelectorAll(".text-ctrl");
        
        // Clue for each digit: 'right', 'close' or 'wrong'
        const results = new Array(4).fill('wrong');
        
        // Pass 1: Find right digits (Exact Matches)
        // We use a copy of answerDigits to mark 'consumed' digits by setting them to null
        const answerPool = [...answerDigits];
        
        guessDigits.forEach((digit, i) => {
            if (digit === answerPool[i]) {
                results[i] = 'right';
                answerPool[i] = null; // Consume match
                correctCount++;
            }
        });

        // Pass 2: Find close digits (Wrong Position)
        guessDigits.forEach((digit, i) => {
            if (results[i] !== 'right') {
                // Look for this digit in the remaining pool
                const poolIndex = answerPool.indexOf(digit);
                if (poolIndex !== -1) {
                    results[i] = 'close';
                    answerPool[poolIndex] = null; // Consume match
                }
            }
        });

        // Apply clues to DOM
        textCtrls.forEach((element, i) => {
            element.dataset.clue = results[i];
        });

        // --- Book hints (accessibility) ---
        if (options.bookHints) {
            applyBookHints(rowElements, currentStage, groupOf);
        }

        // --- Check Win/Loss ---
        const score = calcScore();
        if (correctCount === 5) {
            // Use setTimeout to allow UI to update colors before alert
            setTimeout(() => alert(`You got it correct! Your score: ${score}%`), 10);
            return -1;
        } else if (currentStage + 1 >= 7) {
            setTimeout(() => alert(`You ran out of guesses. The correct answer was ${bookName(verse.book)} ${verse.chapter}:${verse.verse}. Maybe you should read your Bible to reflect on what you got wrong!\n\nYour score: ${score}%`), 10);
            return -1;
        } else {
            return currentStage + 1;
        }
    } else {
        alert("Please complete all fields in the current row before submitting.");
        return currentStage;
    }
}

// Rebuilds the book dropdowns of the rows after currentStage so they only
// offer books that still fit the book clues given so far.
function applyBookHints(rowElements, currentStage, groupOf) {
    const clues = [];
    for (let r = 0; r <= currentStage; r++) {
        const select = rowElements[r].querySelector('.choice');
        clues.push({ book: select.value, clue: select.dataset.clue });
    }
    for (let r = currentStage + 1; r < rowElements.length; r++) {
        const select = rowElements[r].querySelector('.choice');
        const allBooks = (select.dataset.allBooks || '').split(',').filter(Boolean);
        const books = filterBooksByClues(allBooks, clues, groupOf);
        const current = select.value;
        fillBookSelect(select, books);
        // Only one book left (brown clue): pick it for the player.
        if (books.length === 1) select.value = books[0];
        else if (books.includes(current)) select.value = current;
    }
}
