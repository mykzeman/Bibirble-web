/**
 * Bibirble testimonies: makes the Google Form and its Google Sheet.
 *
 * How to use it (once):
 *  1. Go to https://script.google.com and click New project.
 *  2. Delete what's there, paste this whole file in and click Save.
 *  3. Pick createBibirbleTestimonyForm in the function list and click Run.
 *     Google asks you to allow it to make Forms and Sheets in your Drive: allow it.
 *  4. Open View > Logs (or the Execution log). It prints the form's links and the sheet's link.
 *  5. Copy the "Prefill link" into TESTIMONY_FORM_URL at the top of Bibirble-web's
 *     scripts/share.js, so the site's "Send It to Us" button opens the form with the
 *     player's testimony already typed in.
 *
 * Every testimony lands in the "Form responses 1" tab of the sheet. Players say if you may
 * share it, and with or without their name: check that column before you share one.
 */

const SITE_URL = 'https://bibirble.app';

// The site swaps this word for the player's testimony. Keep it the same as in scripts/share.js.
const PLACEHOLDER = 'TESTIMONY';

function createBibirbleTestimonyForm() {
  const form = FormApp.create('Bibirble Testimonies');
  form.setDescription(
    'Has God worked in your life? We would love to hear about it! 🙏\n' +
    '"Let the redeemed of the Lord say so." (Psalm 107:2)\n\n' +
    'Play Bibirble: ' + SITE_URL + '\n\n' +
    'Only the starred questions need an answer.'
  );
  form.setCollectEmail(false);
  form.setConfirmationMessage('Thank you for sharing! Praise God for what He has done. 🙏');

  const testimony = form.addParagraphTextItem()
    .setTitle('Your testimony')
    .setHelpText('What has God done for you?')
    .setRequired(true);
  form.addTextItem()
    .setTitle('Your name (or a nickname)');
  form.addMultipleChoiceItem()
    .setTitle('May we share your testimony?')
    .setHelpText('For example, in the game or on its pages. We will never share your email.')
    .setChoiceValues(['Yes, with my name', 'Yes, but without my name', 'No, it is just for you'])
    .setRequired(true);
  form.addTextItem()
    .setTitle('Email (only if you are happy for us to write back)');

  // The linked sheet
  const sheet = SpreadsheetApp.create('Bibirble Testimonies (responses)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  // A link that opens the form with PLACEHOLDER in the testimony box.
  const prefill = form.createResponse()
    .withItemResponse(testimony.createResponse(PLACEHOLDER))
    .toPrefilledUrl();

  Logger.log('Prefill link (put this in scripts/share.js): ' + prefill);
  Logger.log('Share link: ' + form.getPublishedUrl());
  Logger.log('Edit the form: ' + form.getEditUrl());
  Logger.log('Responses sheet: ' + sheet.getUrl());
}
