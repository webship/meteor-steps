'use strict';

// The session and the account menu: logging in by a handle of the users
// registry or with a user name and a password, logging out, who is signed in,
// and the account menu of the standard login buttons (its entries, its forms,
// its messages).
//
// Accounts are configuration, not test data: they are listed in cucumber.js
// (`worldParameters.users`) and created once by the build of the app. A
// feature never creates or deletes users: the form that creates an account is
// tested through its refusals only.
//
// Every assertion waits on the framework's own signals (a login running, who
// is signed in), and every failure is a friendly error with a hint.

const { Given, When, Then } = require('@cucumber/cucumber');
const { friendly, OWN_LENGTH } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  listed,
  eventually,
  clientState,
  settled,
  onApp,
  describeState,
  resolveUser,
  forgetSession,
  logInAs,
  MENU_HINT,
  menu,
  openMenu,
  menuEntries,
  menuEntry,
  menuMessage,
  submitMenuForm,
  long,
  lookupBudget,
} = require('./meteor-helpers');

/**
 * Log in as an account of the users registry (`worldParameters.users` in
 * cucumber.js), by its handle, through the framework's own client. An account
 * that logged in earlier in the run resumes its session (its login token);
 * otherwise, or when the server no longer knows the token, the step sends the
 * user name and the password. The browser stays on the page of the app it
 * shows (the home page when it showed none).
 *
 * Example #1: Given I am a logged in user with the "administrator" user
 * Example #2: Given we are a logged in user with the "editor" user
 * Example #3: Given I am a logged in user with "viewer"
 * Example #4: And I am a logged in user with the "viewer" user
 * Example #5: Given we are a logged in user with the "administrator" user
 */
Given(/^(I am |we are )*a logged in user with( the)* "([^"]*)"( user)*$/, OWN_LENGTH, long(async function (pronounCase, theCase, handle, userCase) {
  await logInAs(this, handle);
}));

/**
 * Log in through the account menu as a person does: open it ("Sign in ▾"),
 * fill in "Username or Email" and "Password" with the account of the users
 * registry, and press "Sign in". A new session, never one resumed. For the
 * scenarios that test the menu itself; the step fails when the app refuses
 * the login.
 *
 * Example #1: When I log in as "viewer" with the login form
 * Example #2: When we log in as "administrator" with the login form
 * Example #3: When I log in as "editor" with the login form
 * Example #4: And I log in as "editor" with the login form
 * Example #5: When we log in as "viewer" with the login form
 */
When(/^(I |we )*log in as "([^"]*)" with the login form$/, OWN_LENGTH, long(async function (pronounCase, handle) {
  const user = resolveUser(this, handle);
  await logInThroughTheMenu(this, user.username, user.password);
  const state = await clientState(this.page);
  if (!state || !state.userId) {
    const message = await menuMessage(this);
    throw friendly({
      message: `The login form refused "${handle}" (${user.username})${message ? `: "${message.text}"` : ''}.`,
      hint: 'Check the user name and the password of the account in worldParameters.users, and that the build of the app created the account.',
    });
  }
}));

/**
 * Send the login form of the account menu with a user name (or an address)
 * and a password. The step does not expect the login to succeed: assert the
 * outcome with the next step (the account error message, who is logged in).
 *
 * Example #1: When I log in with the username "viewer" and the password "wrong-password"
 * Example #2: When we log in with the username "nobody" and the password "Whatever-123!"
 * Example #3: When I log in with the username "editor@example.com" and the password "wrong-password"
 * Example #4: And I log in with the username "" and the password "wrong-password"
 * Example #5: When we log in with the username "no-such-account" and the password "Nothing-at-all-1!"
 */
When(/^(I |we )*log in with the username "([^"]*)" and the password "([^"]*)"$/, OWN_LENGTH, long(async function (pronounCase, username, password) {
  await logInThroughTheMenu(this, username, password);
}));

/** Open the account menu as a visitor and send its login form. */
async function logInThroughTheMenu(world, username, password) {
  await onApp(world);
  const state = await settled(world);
  if (state.userId) {
    throw friendly({ message: `"${state.username}" is signed in already: the account menu offers no login form.`, hint: 'Log out first (I log out), or start from a new visitor (I am an anonymous user).' });
  }
  const m = await openMenu(world);
  const field = m.list.locator('#login-username-or-email, #login-username, #login-email').filter({ visible: true }).first();
  const pass = m.list.locator('#login-password').filter({ visible: true }).first();
  if (!(await pass.count())) {
    throw friendly({ message: `The account menu shows no login form. Its entries: ${listed(await menuEntries(world))}.`, hint: MENU_HINT });
  }
  await field.fill(username);
  await pass.fill(password);
  await submitMenuForm(world);
}

/**
 * Log out as a person does: open the account menu (the name of the signed-in
 * account) and choose "Sign out". The step waits until nobody is signed in.
 * The session of the account ends on the server, so no later scenario
 * resumes it.
 *
 * Example #1: When I log out
 * Example #2: When we log out
 * Example #3: And I log out
 * Example #4: Then I log out
 * Example #5: Given I log out
 */
When(/^(I |we )*log out$/, async function (pronounCase) {
  const state = await settled(this);
  if (!state.userId) {
    throw friendly({ message: 'Nobody is signed in: there is nothing to log out of.', hint: 'Log in first (I am a logged in user with the "..." user).' });
  }
  forgetSession(this);
  await openMenu(this);
  const entry = menuEntry(this, 'Sign out');
  if (!(await entry.count())) {
    throw friendly({ message: `The account menu offers no "Sign out". Its entries: ${listed(await menuEntries(this))}.`, hint: MENU_HINT });
  }
  await entry.first().click();
  await eventually(this, () => clientState(this.page), (s) => s && !s.userId && !s.loggingIn, (s) => ({
    message: `Still signed in after "Sign out": ${describeState(s)}.`,
    hint: 'The server ends the session; check that the connection status is "connected".',
  }));
});

/**
 * Assert that somebody is, or nobody is, signed in, as the framework's client
 * of the page knows it (after any login that is still running).
 *
 * Example #1: Then I should be logged in
 * Example #2: Then I should not be logged in
 * Example #3: Then we should be logged in
 * Example #4: And we should not be logged in
 * Example #5: But I should not be logged in
 */
Then(/^(I |we )*should( not)* be logged in$/, async function (pronounCase, notCase) {
  await onApp(this);
  await eventually(this, () => clientState(this.page), (s) => s && !s.loggingIn && !!s.userId === !notCase, (s) => (s && s.userId
    ? { message: `Expected nobody to be logged in, but "${s.username}" is signed in.`, hint: 'Log out first (I log out), or start from a new visitor (I am an anonymous user).' }
    : { message: `Expected to be logged in, but nobody is signed in (${describeState(s)}).`, hint: 'Log in first (I am a logged in user with the "..." user).' }));
});

/**
 * Assert who is signed in, by a handle of the users registry: the account the
 * framework's client holds has its user name (or its address), and the
 * account menu shows that name.
 *
 * Example #1: Then I should be logged in as "viewer"
 * Example #2: Then we should be logged in as "administrator"
 * Example #3: And I should be logged in as "editor"
 * Example #4: Then I should be logged in as "administrator"
 * Example #5: And we should be logged in as "viewer"
 */
Then(/^(I |we )*should be logged in as "([^"]*)"$/, async function (pronounCase, handle) {
  const user = resolveUser(this, handle);
  await onApp(this);
  const names = [user.username, user.email].filter(Boolean).map((n) => n.toLowerCase());
  const state = await eventually(this, () => clientState(this.page), (s) => s && !s.loggingIn && names.includes(String(s.username).toLowerCase()), (s) => ({
    message: s && s.userId ? `Expected "${handle}" (${user.username}) to be logged in, but "${s.username}" is signed in.` : `Expected "${handle}" (${user.username}) to be logged in, but nobody is signed in.`,
    hint: 'Log in first (I am a logged in user with the "..." user).',
  }));
  const shown = clean(await menu(this).toggle.first().innerText().catch(() => ''));
  if (!shown.toLowerCase().includes(String(state.username).toLowerCase())) {
    throw friendly({ message: `"${state.username}" is signed in, but the account menu shows "${shown || '(nothing)'}".`, hint: MENU_HINT });
  }
});

/**
 * Open the account menu: "Sign in ▾" for a visitor, the name of the account
 * for somebody signed in.
 *
 * Example #1: When I open the account menu
 * Example #2: When we open the account menu
 * Example #3: And I open the account menu
 * Example #4: Given I open the account menu
 * Example #5: Then I open the account menu
 */
When(/^(I |we )*open the account menu$/, async function (pronounCase) {
  await onApp(this);
  await openMenu(this);
});

/**
 * Assert the entries the open account menu (or the dialog it opened) offers,
 * by their text: links ("Create account", "Forgot password"), buttons ("Sign
 * in") and the entries of a signed-in account ("Change password", "Sign
 * out"). Letter case is ignored.
 *
 * Example #1: Then the account menu should offer "Sign out"
 * Example #2: Then the account menu should not offer "Create account"
 * Example #3: And the account menu should offer "Change password"
 * Example #4: Then the account menu should offer "Forgot password"
 * Example #5: But the account menu should not offer "Sign out"
 */
Then(/^the account menu should( not)* offer "([^"]*)"$/, async function (notCase, text) {
  await openMenu(this);
  const entry = menuEntry(this, text);
  try {
    await entry.first().waitFor({ state: notCase ? 'hidden' : 'visible', timeout: notCase ? lookupBudget(this) : budget(this) });
  } catch {
    throw friendly({
      message: `${notCase ? 'Expected the account menu not to offer' : 'Expected the account menu to offer'} "${text}". It offers ${listed(await menuEntries(this))}.`,
      hint: `${MENU_HINT} A visitor gets "Sign in", "Create account" and "Forgot password"; a signed-in account "Change password" and "Sign out".`,
    });
  }
});

/**
 * Choose an entry of the open account menu, by its text (letter case
 * ignored): a form ("Create account", "Forgot password", "Change password"),
 * the way back ("Sign in") or "Close". The menu is opened first when it is
 * closed. To send a form, use: I send the account form.
 *
 * Example #1: When I choose "Create account" in the account menu
 * Example #2: When we choose "Forgot password" in the account menu
 * Example #3: And I choose "Change password" in the account menu
 * Example #4: When I choose "Close" in the account menu
 * Example #5: And we choose "Sign in" in the account menu
 */
When(/^(I |we )*choose "([^"]*)" in the account menu$/, async function (pronounCase, text) {
  await onApp(this);
  await openMenu(this);
  const entry = menuEntry(this, text);
  if (!(await entry.count())) {
    throw friendly({ message: `The account menu offers no "${text}". It offers ${listed(await menuEntries(this))}.`, hint: MENU_HINT });
  }
  await entry.first().click();
  await settled(this);
});

/**
 * Send the form the account menu (or a dialog of it) shows, with its own
 * button: "Sign in", "Create account", "Reset password", "Change password" or
 * "Set password". Fill in its fields first by their labels (I fill in
 * "Username" with "..."). The step waits for the answer: a message of the
 * form, a change of who is signed in, or the form closing.
 *
 * Example #1: When I send the account form
 * Example #2: When we send the account form
 * Example #3: And I send the account form
 * Example #4: Then I send the account form
 * Example #5: And we send the account form
 */
When(/^(I |we )*send the account form$/, OWN_LENGTH, long(async function (pronounCase) {
  await settled(this);
  await submitMenuForm(this);
}));

/**
 * Assert the message of the open account menu or dialog: an error ("Something
 * went wrong. Please check your credentials.", "Password must be at least 6
 * characters long") or information ("Email sent", "Password changed"). The
 * text matches as a whole, letter case and spaces ignored; "message" alone
 * accepts either kind.
 *
 * Example #1: Then I should see the account error message "Something went wrong. Please check your credentials."
 * Example #2: Then I should see the account information message "Email sent"
 * Example #3: And we should see the account message "Password changed"
 * Example #4: Then I should see the account error message "Password must be at least 6 characters long"
 * Example #5: Then we should see the account information message "Password changed"
 */
Then(/^(I |we )*should see the account( error| information)* message "([^"]*)"$/, async function (pronounCase, kindCase, text) {
  const kind = kindCase ? kindCase.trim() : '';
  const wanted = clean(text).toLowerCase();
  const found = await eventually(this, () => menuMessage(this), (m) => m && m.text.toLowerCase() === wanted && (!kind || m.kind === kind), (m) => ({
    message: m ? `Expected the account ${kind || 'message'}${kind ? ' message' : ''} "${text}", but the account menu says "${m.text}" (${m.kind}).` : `Expected the account ${kind ? `${kind} message` : 'message'} "${text}", but the account menu shows no message.`,
    hint: 'The message is the line the account menu shows after a form is sent (I send the account form, or I log in with the username "..." and the password "...").',
  }));
  return found;
});
