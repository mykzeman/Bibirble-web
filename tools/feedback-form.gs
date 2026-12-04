/**
 * Bibirble testing feedback: makes the Google Form and its Google Sheet.
 *
 * How to use it (once):
 *  1. Go to https://script.google.com and click New project.
 *  2. Delete what's there, paste this whole file in and click Save.
 *  3. Pick createBibirbleFeedbackForm in the function list and click Run.
 *     Google asks you to allow it to make Forms and Sheets in your Drive: allow it.
 *  4. Open View > Logs (or the Execution log). It prints the form's links and the sheet's link.
 *  5. Copy the "Share link" into FEEDBACK_FORM_URL at the top of Bibirble-web's
 *     scripts/feedback.js, so the site's Feedback button opens it.
 *
 * Every answer lands in the "Form responses 1" tab of the sheet. The "SUS scores" tab works out
 * each person's System Usability Scale score (0-100) and the average. 68 is about average; 80+ is great.
 */

const DOWNLOADS_URL = 'https://github.com/mykzeman/bibirble/releases';
const SITE_URL = 'https://bibirble.app';

// The ten standard System Usability Scale (SUS) statements, in order. Don't reword or reorder them:
// the score only works with the standard wording (odd ones are positive, even ones negative).
const SUS_STATEMENTS = [
  'I think that I would like to use Bibirble frequently.',
  'I found Bibirble unnecessarily complex.',
  'I thought Bibirble was easy to use.',
  'I think that I would need the support of a technical person to be able to use Bibirble.',
  'I found the various functions in Bibirble were well integrated.',
  'I thought there was too much inconsistency in Bibirble.',
  'I would imagine that most people would learn to use Bibirble very quickly.',
  'I found Bibirble very cumbersome to use.',
  'I felt very confident using Bibirble.',
  'I needed to learn a lot of things before I could get going with Bibirble.',
];

function createBibirbleFeedbackForm() {
  const form = FormApp.create('Bibirble Testing Feedback');
  form.setDescription(
    'Thanks for testing Bibirble, the Bible verse guessing game! 📖\n\n' +
    'Play on the web: ' + SITE_URL + '\n' +
    'Download the desktop game (Windows: Bibirble.exe, Linux: Bibirble-linux-x86_64): ' + DOWNLOADS_URL + '\n\n' +
    'It takes about 5 minutes. Only the starred questions need an answer.'
  );
  form.setCollectEmail(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Thank you! Your feedback helps make Bibirble better. 🙏');

  // 1. About your game
  form.addSectionHeaderItem().setTitle('About your game');
  form.addMultipleChoiceItem()
    .setTitle('Which Bibirble did you play?')
    .setChoiceValues(['Website (bibirble.app)', 'Windows desktop', 'Linux desktop', 'More than one'])
    .setRequired(true);
  form.addMultipleChoiceItem()
    .setTitle('What did you play it on?')
    .setChoiceValues(['Phone', 'Tablet', 'Computer'])
    .showOtherOption(true)
    .setRequired(true);
  form.addMultipleChoiceItem()
    .setTitle('How much have you played?')
    .setChoiceValues(['Just once', 'A few games', 'Most days'])
    .setRequired(true);
  form.addCheckboxItem()
    .setTitle('What did you try?')
    .setChoiceValues(['Daily', 'Random', 'Hard Mode', 'Story Mode (desktop)', 'A different Bible version',
      'Book hints', 'Useful verses only', 'Sharing my result'])
    .showOtherOption(true);

  // 2. SUS
  form.addPageBreakItem()
    .setTitle('How easy is Bibirble to use?')
    .setHelpText('Ten quick statements (the System Usability Scale). Go with your first thought: ' +
      '1 = strongly disagree, 5 = strongly agree.');
  SUS_STATEMENTS.forEach((statement, i) => {
    form.addScaleItem()
      .setTitle('SUS ' + (i + 1) + '. ' + statement)
      .setBounds(1, 5)
      .setLabels('Strongly disagree', 'Strongly agree')
      .setRequired(true);
  });

  // 3. Testing
  form.addPageBreakItem().setTitle('Your thoughts');
  form.addScaleItem()
    .setTitle('How fun is Bibirble?')
    .setBounds(1, 5)
    .setLabels('Not fun', 'Super fun')
    .setRequired(true);
  form.addScaleItem()
    .setTitle('How hard are the verses?')
    .setBounds(1, 5)
    .setLabels('Too easy', 'Too hard');
  form.addMultipleChoiceItem()
    .setTitle('Did anything go wrong (a bug, a crash, something that looked broken)?')
    .setChoiceValues(['No', 'Yes'])
    .setRequired(true);
  form.addParagraphTextItem()
    .setTitle('If yes, what happened? What were you doing just before?');
  form.addParagraphTextItem().setTitle('Was anything confusing?');
  form.addParagraphTextItem().setTitle('What did you like most?');
  form.addParagraphTextItem().setTitle('What would you add or change?');
  form.addScaleItem()
    .setTitle('How likely are you to tell a friend about Bibirble?')
    .setBounds(0, 10)
    .setLabels('Not likely', 'Very likely');
  form.addTextItem()
    .setTitle('Email (only if you are happy for us to ask you more)');

  // The linked sheet
  const sheet = SpreadsheetApp.create('Bibirble Testing Feedback (responses)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());
  SpreadsheetApp.flush();
  addSusScoreTab_(sheet);

  Logger.log('Share link (put this in scripts/feedback.js): ' + form.getPublishedUrl());
  Logger.log('Short link: ' + form.shortenFormUrl(form.getPublishedUrl()));
  Logger.log('Edit the form: ' + form.getEditUrl());
  Logger.log('Responses sheet: ' + sheet.getUrl());
}

// Adds a "SUS scores" tab: one score per response, plus the average.
// SUS score = 2.5 x (sum of (answer - 1) for odd statements + sum of (5 - answer) for even ones).
function addSusScoreTab_(spreadsheet) {
  const responses = spreadsheet.getSheets().find((s) => s.getFormUrl());
  const headers = responses.getRange(1, 1, 1, responses.getLastColumn()).getValues()[0];
  const susCols = SUS_STATEMENTS.map((_, i) => {
    const col = headers.findIndex((h) => String(h).indexOf('SUS ' + (i + 1) + '. ') === 0) + 1;
    return columnLetter_(col);
  });
  const name = "'" + responses.getName() + "'!";
  const parts = susCols.map((c, i) => (i % 2 === 0)
    ? '(' + name + c + '2:' + c + ' - 1)'
    : '(5 - ' + name + c + '2:' + c + ')');

  const tab = spreadsheet.insertSheet('SUS scores');
  tab.getRange('A1:C1').setValues([['Submitted', 'SUS score (0-100)', 'Average SUS score']]).setFontWeight('bold');
  tab.getRange('A2').setFormula('=ARRAYFORMULA(IF(' + name + 'A2:A = "", "", ' + name + 'A2:A))');
  tab.getRange('B2').setFormula('=ARRAYFORMULA(IF(' + name + 'A2:A = "", "", 2.5 * (' + parts.join(' + ') + ')))');
  tab.getRange('C2').setFormula('=IFERROR(ROUND(AVERAGE(B2:B), 1), "No answers yet")');
  tab.getRange('A2:A').setNumberFormat('yyyy-mm-dd hh:mm');
  tab.autoResizeColumns(1, 3);
}

function columnLetter_(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
