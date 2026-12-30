// The time of year on the player's own calendar: Christmas month, Lent, or
// neither. A plain script loaded in index.html's <head> (not a module), so the
// seasonal look is on before the page first shows; the modules use
// window.BibirbleSeason too.
(function () {
    const DAY = 86400000;

    // Easter Sunday (Western churches) as [month 1-12, day], by the
    // "anonymous Gregorian" method. Must match EasterSunday in bibirble's
    // SeededRandom.cpp.
    function easterSunday(year) {
        const a = year % 19, b = Math.floor(year / 100), c = year % 100;
        const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
        const g = Math.floor((b - f + 1) / 3);
        const h = (19 * a + b - d - g + 15) % 30;
        const i = Math.floor(c / 4), k = c % 4;
        const l = (32 + 2 * e + 2 * i - h - k) % 7;
        const m = Math.floor((a + 11 * h + 22 * l) / 451);
        const n = h + l - 7 * m + 114;
        return [Math.floor(n / 31), (n % 31) + 1];
    }

    // Days since Ash Wednesday: 0 on Ash Wednesday, 46 on Easter Sunday, -1
    // outside Lent. Must match LentPosition in bibirble's SeededRandom.cpp.
    function lentPosition(date = new Date()) {
        const [month, day] = easterSunday(date.getFullYear());
        // Date.UTC, so a clock change in Lent can't lose or add an hour.
        const position = 46 + (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
            Date.UTC(date.getFullYear(), month - 1, day)) / DAY;
        return position >= 0 && position <= 46 ? position : -1;
    }

    // Which of the 40 days it is, or 0 on Sundays, which aren't counted.
    // Position 4 is the first Sunday.
    function lentDay(position) {
        if (position < 0 || position % 7 === 4) return 0;
        return position + 1 - Math.floor((position + 3) / 7);
    }

    // The Michael Event: March 30 to April 2, New Zealand time, for everyone at
    // the same moment. Returns { year, day }: day 1 to 4, or 0 outside it.
    // New Zealand leaves daylight time (UTC+13 to UTC+12) on the first Sunday
    // in April, so a midnight after that Sunday is an hour later in UTC. Must
    // match MichaelDay in bibirble's MichaelEvent.cpp.
    function michaelDay(date = new Date()) {
        const year = date.getUTCFullYear();
        const firstSunday = 1 + (7 - new Date(Date.UTC(year, 3, 1)).getUTCDay()) % 7;
        // When day k + 1 starts: midnight at the start of March 30 + k.
        const starts = k => Date.UTC(year, 2, 30 + k) - (k - 1 > firstSunday ? 12 : 13) * DAY / 24;
        let day = 0;
        while (day <= 4 && date.getTime() >= starts(day)) day++;
        return { year, day: day <= 4 ? day : 0 };
    }

    // The last day of Christmas season in December: Christmas Day, except in
    // 2026, when it ran on to December 30. Must match ChristmasLastDay in
    // bibirble's SeededRandom.cpp.
    function christmasLastDay(year) {
        return year === 2026 ? 30 : 25;
    }

    // 'christmas' (December 1 to Christmas Day), 'lent' (Ash Wednesday to
    // Easter) or ''.
    function current(date = new Date()) {
        if (date.getMonth() === 11 && date.getDate() <= christmasLastDay(date.getFullYear())) return 'christmas';
        return lentPosition(date) !== -1 ? 'lent' : '';
    }

    window.BibirbleSeason = { christmasLastDay, easterSunday, lentPosition, lentDay, michaelDay, current };

    // The .christmas and .lent styles in styles.css. The Michael Event wears
    // Lent's look, even in a year when Easter has already been.
    const season = current() || (michaelDay().day ? 'lent' : '');
    if (season) {
        document.documentElement.classList.add(season);
        document.querySelector('meta[name="theme-color"]')
            .setAttribute('content', season === 'lent' ? '#f8eeec' : '#f7f2e4');
    }
})();
