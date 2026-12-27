'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions and no hooks. It holds the
// plumbing the steps use and that a project can require for its own steps:
// the wait budget, the users registry and the session cache, the framework's
// own signals read in the page (the live connection, the data of the page, the
// server's answers, who is signed in), the account menu of the standard login
// buttons, and the mail catcher's web API.
//
// The app is a single page that keeps a live connection to its server: a page
// load is only the start. Every wait reads what the framework itself knows
// (its connection status, whether every subscription of the page is ready,
// whether a server method is still waiting for its answer) instead of a fixed
// sleep or the network going quiet, which a live connection never does.
//
// Everything builds on webship-js's own helpers (`gotoUrl`, `friendly`) so the
// steps fail the way the core webship-js steps do.

const { gotoUrl, friendly, waitBudget, readUntil, withinTimeLimit } = require('webship-js/tests/step-definitions/webship');

/**
 * The per-assertion wait budget: webship-js's step length, `waitBudget(world, 'step')` (WEBSHIP_WAIT_STEP, then
 * worldParameters.timeouts.step of cucumber.js, 10 seconds), kept below webship-js's 45 second step timeout.
 *
 * @param {object} world
 * @returns {number}
 */
function budget(world) {
  return waitBudget(world, 'step');
}

/** The short wait of something that shows only sometimes, or a "not" check: webship-js's lookup length. */
function lookupBudget(world) {
  return waitBudget(world, 'lookup');
}

/** A length of the pack's own: METEOR_WAIT_<NAME>, then worldParameters.meteor.waits.<name> (ms), else the page length. */
function packWait(world, name) {
  const fromEnv = Number(process.env[`METEOR_WAIT_${name.toUpperCase()}`]);
  const params = world && world.parameters && world.parameters.meteor;
  const fromConfig = Number(params && params.waits && params.waits[name]);
  return fromEnv > 0 ? fromEnv : fromConfig > 0 ? fromConfig : waitBudget(world, 'page');
}

/** How long a mail may take to reach the mail catcher: worldParameters.meteor.waits.mail. */
function mailBudget(world) {
  return packWait(world, 'mail');
}

/**
 * A step that does a whole flow (a login, a call in another browser, a mail): defined with webship-js's OWN_LENGTH (no
 * cucumber time limit of its own) and bounded by withinTimeLimit to worldParameters.meteor.waits.long. The wrapper
 * keeps the step function's arity, which cucumber checks against the step's parameters.
 */
function long(fn) {
  const wrapped = function (...args) {
    return withinTimeLimit(packWait(this, 'long'), 'The step', () => fn.apply(this, args));
  };
  Object.defineProperty(wrapped, 'length', { value: fn.length });
  return wrapped;
}

/** White space collapsed and trimmed. */
function clean(text) {
  return String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();
}

/** A list for an error message: `"a", "b", "c"` or `(none)`. */
function listed(values) {
  const items = [...new Set((values || []).map(clean).filter(Boolean))];
  return items.length ? items.map((item) => `"${item}"`).join(', ') : '(none)';
}

/** The site root without a trailing slash. */
function siteRoot(world) {
  return String(world.launchUrl || (world.parameters && world.parameters.launchUrl) || '').replace(/\/+$/, '');
}

/** Join the site root and a path with exactly one slash. Absolute URLs pass through. */
function siteUrl(world, url) {
  if (!url) return siteRoot(world) + '/';
  if (/^https?:\/\//i.test(url)) return url;
  return siteRoot(world) + '/' + String(url).replace(/^\/+/, '');
}

/** The web API of the mail catcher (`worldParameters.mailUrl`, port 8026 of the site by default). */
function mailRoot(world) {
  const configured = world.parameters && world.parameters.mailUrl;
  return String(configured || `${siteRoot(world)}:8026`).replace(/\/+$/, '');
}

/** Whether the browser shows a page of the site under test. */
function onSite(world) {
  try {
    return new URL(world.page.url()).origin === new URL(siteUrl(world, '/')).origin;
  } catch {
    return false;
  }
}

/**
 * Poll `read` until `check` accepts its value, at most `timeout` ms (the
 * budget by default); then throw the friendly error `explain` builds from the
 * last value.
 */
async function eventually(world, read, check, explain, timeout) {
  // webship-js's readUntil reads again until the check holds, bounded by the step's time limit.
  const value = await readUntil(world, read, check, timeout || budget(world));
  if (check(value)) return value;
  throw friendly(explain(value));
}

// ---------------------------------------------------------------------------
// The framework in the page
// ---------------------------------------------------------------------------

const NOT_THE_APP = 'The page has no client of the framework: open a page of the app first (I go to the homepage), and check launchUrl in cucumber.js.';

/**
 * What the framework's client says about the page, read in the page: the
 * connection status, whether every subscription is ready, whether a server
 * method is still waiting for its answer, who is signed in, whether a login is
 * running, and the mode the app runs in. `null` when the page has no client.
 */
async function clientState(page) {
  return page.evaluate(() => {
    const pkg = window.Package;
    if (!pkg || !pkg.meteor || !pkg.meteor.Meteor) return null;
    const M = pkg.meteor.Meteor;
    const status = M.status();
    const user = M.user && M.user();
    const ddp = pkg['ddp-client'] && pkg['ddp-client'].DDP;
    return {
      status: status.status,
      connected: !!status.connected,
      retryCount: status.retryCount,
      subscriptionsReady: ddp && ddp._allSubscriptionsReady ? !!ddp._allSubscriptionsReady() : true,
      subscriptions: Object.values(M.connection._subscriptions || {}).map((s) => `${s.name}${s.ready ? '' : ' (waiting)'}`),
      methodsWaiting: M.connection._anyMethodsAreOutstanding ? !!M.connection._anyMethodsAreOutstanding() : false,
      userId: M.userId(),
      username: user ? user.username || (user.emails && user.emails[0] && user.emails[0].address) || '' : '',
      loggingIn: !!(M.loggingIn && M.loggingIn()),
      production: !!M.isProduction,
      development: !!M.isDevelopment,
    };
  }).catch(() => null);
}

/**
 * Wait until the page has the framework's client, then return its state. The
 * page is marked once (a property of its window), so a later step can tell
 * that the page was never loaded again.
 */
async function client(world, timeout) {
  const state = await eventually(world, () => clientState(world.page), (s) => !!s, () => ({
    message: `The page ${world.page.url()} has no client of the framework (window.Package.meteor is missing).`,
    hint: NOT_THE_APP,
  }), timeout);
  await world.page.evaluate(() => { if (!window.__webshipPageMark) window.__webshipPageMark = Date.now(); }).catch(() => {});
  return state;
}

/** Open the home page of the app when the browser is not on a page of it, and wait for its client. */
async function onApp(world) {
  if (!onSite(world)) await gotoUrl(world.page, siteUrl(world, '/'));
  return client(world);
}

/** Wait until the client is connected, no login is running and every subscription of the page is ready. */
async function settled(world, timeout) {
  await client(world, timeout);
  return eventually(world, () => clientState(world.page), (s) => s && s.connected && !s.loggingIn && s.subscriptionsReady, (s) => ({
    message: `The page did not settle: ${describeState(s)}.`,
    hint: 'The app waits on its server: check that the server runs (the connection status says "connected") and that every subscription of the page gets ready.',
  }), timeout);
}

/** A short account of the client state, for a failure message. */
function describeState(s) {
  if (!s) return 'the page has no client of the framework';
  return [
    `connection "${s.status}"${s.retryCount ? ` (attempt ${s.retryCount})` : ''}`,
    s.subscriptionsReady ? 'every subscription ready' : `subscriptions waiting: ${listed(s.subscriptions.filter((x) => /waiting/.test(x)))}`,
    s.methodsWaiting ? 'a server method is waiting for its answer' : 'no server method waiting',
    s.userId ? `signed in as "${s.username}"` : 'nobody signed in',
  ].join(', ');
}

// ---------------------------------------------------------------------------
// The users registry and the session
// ---------------------------------------------------------------------------

/** An account of the users registry (`worldParameters.users`), by its handle. */
function resolveUser(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const entry = users[handle];
  if (!entry) {
    throw friendly({
      message: `The user "${handle}" is not in the users registry. Known users: ${Object.keys(users).join(', ') || '(none)'}.`,
      hint: `Add it to worldParameters.users in cucumber.js: users: { ${handle}: { username: '${handle}', email: '${handle}@example.com', password: process.env.${String(handle).toUpperCase()}_PASSWORD } }. The account itself is created once by the build of the app, never by a feature.`,
    });
  }
  if (!(entry.username || entry.email) || !entry.password) {
    throw friendly({
      message: `The user "${handle}" has no ${entry.password ? 'user name' : 'password'} in the users registry.`,
      hint: `Set worldParameters.users.${handle}.username and .password in cucumber.js, from environment variables.`,
    });
  }
  return { handle, email: entry.email || '', username: entry.username || entry.email, password: entry.password };
}

/** The address of a handle of the users registry, or the text itself when it is an address. */
function addressOf(world, who) {
  if (/@/.test(who)) return who;
  const user = resolveUser(world, who);
  if (!user.email) {
    throw friendly({ message: `The user "${who}" has no address in the users registry.`, hint: `Set worldParameters.users.${who}.email in cucumber.js.` });
  }
  return user.email;
}

/**
 * The login tokens of the run, by site and handle: a scenario that logs in as
 * an account that logged in before resumes its session instead of sending the
 * password again. A token the server no longer knows (after a password reset,
 * or a log out) is dropped, and the step logs in with the password.
 */
const SESSIONS = new Map();

function sessionKey(world, handle) {
  return `${siteRoot(world)}|${handle}`;
}

/** Forget the cached session of an account, or of every account of the site. */
function forgetSession(world, handle) {
  if (handle) {
    SESSIONS.delete(sessionKey(world, handle));
    return;
  }
  for (const key of [...SESSIONS.keys()]) {
    if (key.startsWith(`${siteRoot(world)}|`)) SESSIONS.delete(key);
  }
}

/**
 * Sign in in the page through the framework's own client: with a cached login
 * token when there is one, else with the user name and the password. Returns
 * the error text, or '' on success.
 */
async function signInInPage(page, user, token) {
  return page.evaluate(async ({ username, password, token }) => {
    const M = window.Package.meteor.Meteor;
    const call = (fn) => new Promise((resolve) => { fn((error) => resolve(error ? (error.reason || error.message || String(error)) : '')); });
    if (M.userId()) await call((done) => M.logout(done));
    if (token) {
      const error = await call((done) => M.loginWithToken(token, done));
      if (!error) return '';
    }
    return call((done) => M.loginWithPassword(username, password, done));
  }, { username: user.username, password: user.password, token: token || '' });
}

/** The login token the page keeps (the framework keeps it in localStorage). */
async function pageLoginToken(page) {
  return page.evaluate(() => window.localStorage.getItem('Meteor.loginToken')).catch(() => null);
}

/** Log in as an account of the users registry, resuming its session when the run has one. */
async function logInAs(world, handle) {
  const user = resolveUser(world, handle);
  await onApp(world);
  await settled(world);
  const key = sessionKey(world, handle);
  const error = await signInInPage(world.page, user, SESSIONS.get(key));
  if (error) {
    SESSIONS.delete(key);
    throw friendly({
      message: `The app refused to sign in "${handle}" (${user.username}): ${error}`,
      hint: 'Check the user name and the password of the account in worldParameters.users, and that the build of the app created the account.',
    });
  }
  await settled(world);
  const token = await pageLoginToken(world.page);
  if (token) SESSIONS.set(key, token);
  return user;
}

// ---------------------------------------------------------------------------
// The account menu of the standard login buttons
// ---------------------------------------------------------------------------

const MENU_HINT = 'The account menu is the standard login buttons of the app ({{> loginButtons}}): the link "Sign in ▾" for a visitor, the user name and "▾" for a signed-in account.';

/** The account menu: its toggle link, its open list, and the dialogs it opens in the middle of the page. */
function menu(world) {
  const page = world.page;
  return {
    root: page.locator('#login-buttons'),
    toggle: page.locator('#login-sign-in-link, #login-name-link'),
    list: page.locator('#login-dropdown-list'),
    dialog: page.locator('.accounts-dialog').filter({ visible: true }),
  };
}

/** Open the account menu (a click on its toggle), unless it is open already. */
async function openMenu(world) {
  await settled(world);
  const m = menu(world);
  if (await m.list.isVisible().catch(() => false)) return m;
  try {
    await m.toggle.first().waitFor({ state: 'visible', timeout: budget(world) });
  } catch {
    throw friendly({ message: 'The page has no account menu (neither "Sign in ▾" nor the name of a signed-in account).', hint: MENU_HINT });
  }
  await m.toggle.first().click();
  await m.list.waitFor({ state: 'visible', timeout: budget(world) }).catch(() => {
    throw friendly({ message: 'The account menu did not open after a click on its toggle.', hint: MENU_HINT });
  });
  return m;
}

/** The visible entries of the open account menu or dialog (links, buttons and the button-like entries). */
async function menuEntries(world) {
  return world.page.locator('.accounts-dialog').filter({ visible: true })
    .locator('a, button, .login-button')
    .filter({ visible: true })
    .allInnerTexts()
    .then((texts) => texts.map(clean).filter((t) => t && t !== '×'))
    .catch(() => []);
}

/** An entry of the open account menu or dialog by its text (exact, letter case ignored). */
function menuEntry(world, text) {
  const exact = new RegExp(`^\\s*${String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  return world.page.locator('.accounts-dialog').filter({ visible: true })
    .locator('a, button, .login-button')
    .filter({ visible: true, hasText: exact });
}

/** The message of the open account menu or dialog: its text and its kind (error or information). */
async function menuMessage(world) {
  const message = world.page.locator('.accounts-dialog .message').filter({ visible: true });
  if (!(await message.count())) return null;
  const first = message.first();
  const className = (await first.getAttribute('class')) || '';
  return { text: clean(await first.innerText()), kind: /error/.test(className) ? 'error' : 'information' };
}

/**
 * Send the form of the open account menu or dialog with its own button (the
 * "Sign in", "Create account", "Reset password", "Change password" or "Set
 * password" entry), and wait for the outcome: a message, a change of who is
 * signed in, or the form closing.
 */
async function submitMenuForm(world) {
  const page = world.page;
  const before = await clientState(page);
  const submit = page.locator('.accounts-dialog .login-button-form-submit').filter({ visible: true });
  if (!(await submit.count())) {
    throw friendly({ message: `The account menu has no form open. Its entries: ${listed(await menuEntries(world))}.`, hint: `Open the menu and choose a form first (I open the account menu, then I choose "Create account" in the account menu). ${MENU_HINT}` });
  }
  const form = submit.first().locator('xpath=ancestor::*[contains(@class,"accounts-dialog")][1]');
  const shownBefore = await menuMessage(world);
  await submit.first().click();
  await eventually(world, async () => ({ state: await clientState(page), message: await menuMessage(world), open: await form.isVisible().catch(() => false) }), (o) => {
    if (!o.state || o.state.loggingIn || o.state.methodsWaiting) return false;
    if (o.message && (!shownBefore || o.message.text !== shownBefore.text)) return true;
    if (o.state.userId !== (before && before.userId)) return true;
    return !o.open;
  }, () => ({ message: 'The account form showed no answer (no message, no change of who is signed in).', hint: 'Check that the server runs: the connection status of the page must be "connected".' })).catch((e) => {
    // A message equal to the one shown before (the same refusal twice) is an answer too.
    if (shownBefore) return;
    throw e;
  });
  await settled(world);
}

// ---------------------------------------------------------------------------
// The mail catcher (Mailpit's web API)
// ---------------------------------------------------------------------------

/** The messages the mail catcher holds for an address, newest first: id, subject, date. */
async function mailFor(world, address) {
  const url = `${mailRoot(world)}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}&limit=20`;
  let response;
  try {
    response = await world.page.context().request.get(url, { ignoreHTTPSErrors: true, timeout: budget(world) });
  } catch (e) {
    throw friendly({ message: `The mail catcher did not answer at ${mailRoot(world)}.`, hint: 'Set worldParameters.mailUrl in cucumber.js (MAIL_URL) to the web address of the mail catcher that receives the mail of the app (DDEV: port 8026 of the site).', cause: e });
  }
  if (!response.ok()) {
    throw friendly({ message: `The mail catcher answered HTTP ${response.status()} at ${url}.`, hint: 'worldParameters.mailUrl is the web address of a Mailpit (its /api/v1 is read).' });
  }
  const body = await response.json();
  return (body.messages || []).map((m) => ({ id: m.ID, subject: clean(m.Subject), date: Date.parse(m.Created || m.Date || 0) || 0, snippet: m.Snippet || '' }));
}

/** The text of a message of the mail catcher. */
async function mailText(world, id) {
  const response = await world.page.context().request.get(`${mailRoot(world)}/api/v1/message/${id}`, { ignoreHTTPSErrors: true, timeout: budget(world) });
  const body = await response.json();
  return String(body.Text || body.HTML || '');
}

module.exports = {
  budget,
  lookupBudget,
  mailBudget,
  long,
  clean,
  listed,
  siteRoot,
  siteUrl,
  mailRoot,
  onSite,
  eventually,
  NOT_THE_APP,
  clientState,
  client,
  onApp,
  settled,
  describeState,
  resolveUser,
  addressOf,
  SESSIONS,
  sessionKey,
  forgetSession,
  signInInPage,
  pageLoginToken,
  logInAs,
  MENU_HINT,
  menu,
  openMenu,
  menuEntries,
  menuEntry,
  menuMessage,
  submitMenuForm,
  mailFor,
  mailText,
};
