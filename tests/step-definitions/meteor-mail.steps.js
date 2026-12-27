'use strict';

// The mail of the accounts (the reset-password mail), read through the web
// API of the local mail catcher (Mailpit; `worldParameters.mailUrl`), and the
// link of a mail opened in the browser.
//
// Only the mail that arrived during the scenario counts: a mail of an earlier
// run, or of another scenario, is never taken for the one a step waits on.

const { Before, When, Then } = require('@cucumber/cucumber');
const { friendly, gotoUrl, OWN_LENGTH, readUntil } = require('webship-js/tests/step-definitions/webship');
const {
  clean,
  listed,
  siteRoot,
  mailRoot,
  eventually,
  client,
  addressOf,
  mailFor,
  mailText,
  forgetSession,
  long,
  lookupBudget,
  mailBudget,
} = require('./meteor-helpers');

// The start of each scenario: mail older than this is not the scenario's.
Before(function () {
  this.meteorScenarioStart = Date.now() - 2000;
});

/** The address of a handle of the users registry, or the address itself. */
function recipient(world, who) {
  return addressOf(world, who);
}

/**
 * Assert that a mail reached an address during this scenario, with a subject
 * (matched as a whole, letter case ignored), and keep it for the next steps.
 * The address is an address, or a handle of the users registry. The step
 * waits for the mail.
 *
 * Example #1: Then an email should be sent to "editor@example.com" with the subject "How to reset your password on Tasks"
 * Example #2: Then an email should be sent to "editor" with the subject "How to reset your password on Tasks"
 * Example #3: And an email should be sent to "viewer@example.com" with the subject "How to reset your password on Tasks"
 * Example #4: Then an email should be sent to "administrator" with the subject "How to verify email address on Tasks"
 * Example #5: And an email should be sent to "editor" with the subject "How to reset your password on Tasks"
 */
Then(/^an email should be sent to "([^"]*)" with the subject "([^"]*)"$/, OWN_LENGTH, long(async function (who, subject) {
  const address = recipient(this, who);
  const wanted = clean(subject).toLowerCase();
  const since = this.meteorScenarioStart || 0;
  const found = await eventually(this, async () => (await mailFor(this, address)).filter((m) => m.date >= since), (list) => list.some((m) => m.subject.toLowerCase() === wanted), (list) => ({
    message: `No email with the subject "${subject}" reached ${address} during this scenario. It got ${list.length ? listed(list.map((m) => m.subject)) : 'none'}.`,
    hint: `The app sends its mail to the mail catcher at ${mailRoot(this)} (worldParameters.mailUrl); check its mail settings (DDEV: MAIL_URL=smtp://127.0.0.1:1025 in the web container).`,
  }), mailBudget(this));
  this.meteorLastMail = found.find((m) => m.subject.toLowerCase() === wanted);
}));

/**
 * Open in the browser the link of the newest mail an address got during this
 * scenario, as a person who clicks it in the mail does: a new page load (the
 * app reads a link such as /#/reset-password/<token> when it starts). The
 * first link to the site is taken, or the first link whose text has the given
 * words.
 *
 * Example #1: When I open the link in the email to "editor@example.com"
 * Example #2: When I open the link in the email to "editor"
 * Example #3: And we open the link in the email to "viewer@example.com"
 * Example #4: When I open the "reset-password" link in the email to "editor"
 * Example #5: And I open the link in the email to "administrator"
 */
When(/^(I |we )*open the( "([^"]*)")* link in the email to "([^"]*)"$/, OWN_LENGTH, long(async function (pronounCase, partCase, who) {
  const part = partCase ? partCase.trim().replace(/^"|"$/g, '') : '';
  const address = recipient(this, who);
  const since = this.meteorScenarioStart || 0;
  const list = (await mailFor(this, address)).filter((m) => m.date >= since);
  const mail = (this.meteorLastMail && list.find((m) => m.id === this.meteorLastMail.id)) || list[0];
  if (!mail) {
    throw friendly({ message: `${address} got no email during this scenario.`, hint: 'Assert the mail first: an email should be sent to "..." with the subject "...".' });
  }
  const text = await mailText(this, mail.id);
  const links = (text.match(/https?:\/\/[^\s"'<>)\]]+/g) || []).map((l) => l.replace(/[.,;]+$/, ''));
  const root = siteRoot(this);
  const link = links.find((l) => l.startsWith(root) && (!part || l.includes(part)));
  if (!link) {
    throw friendly({ message: `The email "${mail.subject}" to ${address} has no link to ${root}${part ? ` with "${part}"` : ''}. Its links: ${listed(links)}.`, hint: 'The app builds its links from its ROOT_URL: it must be the address the suite opens (launchUrl).' });
  }
  // A link that only changes the fragment of the page shown would not load the app again.
  await gotoUrl(this.page, 'about:blank');
  await gotoUrl(this.page, link);
  forgetSession(this);
  await client(this);
}));

/**
 * Assert that no mail reached an address during this scenario. The app sends
 * its mail before it answers the form that asks for it, so the step reads the
 * mail catcher once the form has answered (two seconds at most).
 *
 * Example #1: Then no email should be sent to "nobody@example.org"
 * Example #2: And no email should be sent to "viewer"
 * Example #3: Then no email should be sent to "someone-new@example.org"
 * Example #4: But no email should be sent to "editor@example.com"
 * Example #5: And no email should be sent to "administrator"
 */
Then(/^no email should be sent to "([^"]*)"$/, async function (who) {
  const address = recipient(this, who);
  const since = this.meteorScenarioStart || 0;
  // A mail that comes a moment late counts too: webship-js's readUntil reads the mail catcher for the lookup length.
  const list = (await readUntil(this, async () => (await mailFor(this, address)).filter((m) => m.date >= since), (l) => l.length > 0, lookupBudget(this))) || [];
  if (list.length) {
    throw friendly({ message: `${address} got ${list.length} email(s) during this scenario: ${listed(list.map((m) => m.subject))}.`, hint: 'The app sends a mail only to an address an account has.' });
  }
});
