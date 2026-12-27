'use strict';

// The live app: the connection to the server (lost and back), the data of
// the page (every subscription ready), the server's answers to the changes of
// the page, the documents the page holds, server methods called by name with
// their answers and refusals, changes made in another browser, and the mode
// the app runs in.
//
// A change in the app shows at once (the client runs the method itself first)
// and the server then confirms it, or undoes it with an error. These steps
// wait on the framework's own signals for each of those moments, never on a
// fixed sleep or on the network going quiet (a live connection never does).

const { When, Then } = require('@cucumber/cucumber');
const { friendly, gotoUrl, OWN_LENGTH } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  listed,
  siteUrl,
  eventually,
  clientState,
  client,
  onApp,
  settled,
  describeState,
  resolveUser,
  signInInPage,
  long,
  lookupBudget,
} = require('./meteor-helpers');

/** Parse the arguments of a server method: a JSON array, or one JSON value. */
function methodArguments(docString) {
  if (docString === undefined || docString === null || !String(docString).trim()) return [];
  let value;
  try {
    value = JSON.parse(docString);
  } catch (e) {
    throw friendly({ message: `The arguments of the server method are not JSON: ${clean(docString).slice(0, 120)}`, hint: 'Write them as a JSON array, one item per argument: ["first", 2, true].', cause: e });
  }
  return Array.isArray(value) ? value : [value];
}

/** Call a server method in a page through the framework's client; the answer or the error. */
async function callInPage(page, name, args) {
  return page.evaluate(async ({ name, args }) => {
    const M = window.Package.meteor.Meteor;
    try {
      const result = await M.callAsync(name, ...args);
      return { ok: true, result: result === undefined ? null : result };
    } catch (error) {
      return { ok: false, error: { code: error.error === undefined ? null : String(error.error), reason: error.reason || '', message: error.message || String(error) } };
    }
  }, { name, args });
}

/**
 * Assert that the page is, or is not, connected to the server: the
 * connection status of the framework's client is "connected" (or anything
 * else: "connecting", "waiting", "offline", "failed").
 *
 * Example #1: Then the app should be connected to the server
 * Example #2: Then the app should not be connected to the server
 * Example #3: And the app should be connected to the server
 * Example #4: But the app should not be connected to the server
 * Example #5: Given the app should be connected to the server
 */
Then(/^the app should( not)* be connected to the server$/, async function (notCase) {
  await onApp(this);
  await eventually(this, () => clientState(this.page), (s) => s && s.connected === !notCase, (s) => ({
    message: `Expected the app ${notCase ? 'not ' : ''}to be connected to the server, but its connection is "${s ? s.status : 'unknown'}".`,
    hint: notCase ? 'The connection is lost with: the connection to the server is lost.' : 'Check that the server of the app runs, and that the router lets the live connection (a WebSocket) through.',
  }));
});

/**
 * Cut the live connection of the page to the server, as a network that drops
 * does: the page stays, its data stays, and the changes made now wait in the
 * page until the connection comes back. The step waits until the client says
 * so (status "offline").
 *
 * Example #1: When the connection to the server is lost
 * Example #2: Given the connection to the server is lost
 * Example #3: And the connection to the server is lost
 * Example #4: When the connection to the server is lost
 * Example #5: Then the connection to the server is lost
 */
When(/^the connection to the server is lost$/, async function () {
  await settled(this);
  await this.page.evaluate(() => window.Package.meteor.Meteor.disconnect());
  await eventually(this, () => clientState(this.page), (s) => s && !s.connected, (s) => ({
    message: `The connection did not drop: its status is "${s ? s.status : 'unknown'}".`,
    hint: 'The step asks the framework\'s client to disconnect; check that the page is a page of the app.',
  }));
});

/**
 * Let the live connection come back: the client connects again, sends the
 * changes that waited, and the step waits until the server has answered every
 * one of them and the data of the page is ready again.
 *
 * Example #1: When the connection to the server comes back
 * Example #2: And the connection to the server comes back
 * Example #3: Then the connection to the server comes back
 * Example #4: Given the connection to the server comes back
 * Example #5: When the connection to the server comes back
 */
When(/^the connection to the server comes back$/, async function () {
  await client(this);
  await this.page.evaluate(() => window.Package.meteor.Meteor.reconnect());
  await eventually(this, () => clientState(this.page), (s) => s && s.connected && !s.methodsWaiting && s.subscriptionsReady && !s.loggingIn, (s) => ({
    message: `The connection did not come back in full: ${describeState(s)}.`,
    hint: 'Check that the server of the app runs.',
  }));
});

/**
 * Wait until the data of the page is ready: the page is connected and every
 * subscription it made has its first data. The assertion form fails when it
 * is not ready within the wait budget.
 *
 * Example #1: When I wait for the data of the page
 * Example #2: Then the data of the page should be ready
 * Example #3: And we wait for the data of the page
 * Example #4: Given I wait for the data of the page
 * Example #5: And the data of the page should be ready
 */
When(/^((I |we )*wait for the data of the page|the data of the page should be ready)$/, async function (phrase) {
  await onApp(this);
  await settled(this);
});

/**
 * Wait until the server has answered every change the page sent (no server
 * method of the page is still waiting for its answer): a change shown at once
 * is then confirmed, or undone with its error. The page must be connected.
 *
 * Example #1: When I wait for the server to answer
 * Example #2: And we wait for the server to answer
 * Example #3: Then I wait for the server to answer
 * Example #4: When I wait for the server to answer
 * Example #5: Given we wait for the server to answer
 */
When(/^(I |we )*wait for the server to answer$/, async function (pronounCase) {
  await client(this);
  await eventually(this, () => clientState(this.page), (s) => s && !s.methodsWaiting, (s) => ({
    message: `The server did not answer every change of the page: ${describeState(s)}.`,
    hint: s && !s.connected ? 'The page is not connected: the changes wait until the connection comes back.' : 'A server method of the app is slow or hangs; check the log of the server.',
  }));
});

/**
 * Assert that changes of the page are, or are not, waiting for the server's
 * answer (a server method sent, or kept in the page while the connection is
 * lost). Not waiting: every change was confirmed or undone.
 *
 * Example #1: Then my changes should be waiting for the server
 * Example #2: Then my changes should not be waiting for the server
 * Example #3: And our changes should be waiting for the server
 * Example #4: But my changes should not be waiting for the server
 * Example #5: And the changes should be waiting for the server
 */
Then(/^(my|our|the) changes should( not)* be waiting for the server$/, async function (whoseCase, notCase) {
  await client(this);
  await eventually(this, () => clientState(this.page), (s) => s && s.methodsWaiting === !notCase, (s) => ({
    message: notCase ? `Changes of the page still wait for the server: ${describeState(s)}.` : `No change of the page waits for the server: ${describeState(s)}.`,
    hint: notCase ? 'Wait for the answer first (I wait for the server to answer), with the page connected.' : 'A change waits while the connection is lost (the connection to the server is lost), or until its answer arrives.',
  }), notCase ? budget(this) : lookupBudget(this));
});

/**
 * Assert how many documents of a collection the page holds (the client's own
 * copy of the data its subscriptions sent, and the changes shown at once),
 * all of them or those whose field has a value. The step waits for the
 * number.
 *
 * Example #1: Then the page should hold 3 documents of "tasks"
 * Example #2: Then the page should hold 0 documents of "tasks"
 * Example #3: And the page should hold 1 document of "tasks" with "text" "Webship test call"
 * Example #4: Then the page should hold 2 documents of "tasks" with "checked" "false"
 * Example #5: And the page should hold 1 document of "users"
 */
Then(/^the page should hold (\d+) documents? of "([^"]*)"(?: with "([^"]*)" "([^"]*)")?$/, async function (count, collection, field, value) {
  await client(this);
  const wanted = Number(count);
  const read = () => this.page.evaluate(({ collection, field, value }) => {
    const M = window.Package.meteor.Meteor;
    const store = (M.connection._mongo_livedata_collections || {})[collection];
    if (!store) return { missing: true, known: Object.keys(M.connection._mongo_livedata_collections || {}) };
    const docs = store.find({}).fetch();
    const matching = field === undefined || field === null ? docs : docs.filter((d) => String(d[field]) === value);
    return { count: matching.length, total: docs.length };
  }, { collection, field, value });
  const found = await eventually(this, read, (r) => r && !r.missing && r.count === wanted, (r) => (r && r.missing
    ? { message: `The page holds no collection "${collection}". It holds ${listed(r.known)}.`, hint: 'A collection is in the page once the app defines it on the client; its documents come from a subscription of the page.' }
    : { message: `Expected the page to hold ${wanted} document${wanted === 1 ? '' : 's'} of "${collection}"${field ? ` with "${field}" "${value}"` : ''}, but it holds ${r ? r.count : 'none'} (${r ? r.total : 0} in all).`, hint: 'The page holds what its subscriptions sent and the changes it made; wait for the data of the page first.' }));
  return found;
});

/** Call a server method in the page of the scenario and keep its answer for the next step. */
async function callAndKeep(world, name, args) {
  await settled(world);
  world.meteorLastCall = { name, args, ...(await callInPage(world.page, name, args)) };
}

/**
 * Call a server method of the app by its name, with no arguments, as the
 * signed-in account of the page (or as a visitor). The step keeps the answer
 * or the error for the next step; it does not fail on a refusal.
 *
 * Example #1: When I call the server method "webship-test.fail"
 * Example #2: When we call the server method "no.such.method"
 * Example #3: And I call the server method "webship-test.fail"
 * Example #4: And I call the server method "no.such.method"
 * Example #5: When we call the server method "tasks.count"
 */
When(/^(I |we )*call the server method "([^"]*)"$/, async function (pronounCase, name) {
  await callAndKeep(this, name, []);
});

/**
 * Call a server method of the app by its name, as the signed-in account of
 * the page (or as a visitor), with its arguments as a JSON array in a doc
 * string (one JSON value is one argument). The step keeps the answer or the
 * error for the next step; it does not fail on a refusal.
 *
 * Example #1: When I call the server method "tasks.insert" with:
 * Example #2: When we call the server method "tasks.remove" with:
 * Example #3: And I call the server method "tasks.setChecked" with:
 * Example #4: And we call the server method "tasks.insert" with:
 * Example #5: When I call the server method "tasks.remove" with:
 */
When(/^(I |we )*call the server method "([^"]*)" with:$/, async function (pronounCase, name, docString) {
  await callAndKeep(this, name, methodArguments(docString));
});

/** The last server method of the scenario, or a friendly error. */
function lastCall(world) {
  if (!world.meteorLastCall) throw friendly({ message: 'No server method was called in this scenario.', hint: 'Call one first: I call the server method "..." with: ["..."]' });
  return world.meteorLastCall;
}

/** Fail when the last server method was refused. */
function assertSucceeded(last) {
  if (!last.ok) {
    throw friendly({ message: `The server method "${last.name}" was refused: ${last.error.message}.`, hint: 'Check the arguments and the account the page is signed in with.' });
  }
}

/**
 * Assert that the last server method called (I call the server method
 * "...") succeeded.
 *
 * Example #1: Then the server method should succeed
 * Example #2: And the server method should succeed
 * Example #3: Then the server method should succeed
 * Example #4: But the server method should succeed
 * Example #5: Given the server method should succeed
 */
Then(/^the server method should succeed$/, async function () {
  assertSucceeded(lastCall(this));
});

/**
 * Assert that the last server method called succeeded with an answer: a text
 * as it is, any other value as JSON ("1", "null", "true", "[1,2]").
 *
 * Example #1: Then the server method should answer "1"
 * Example #2: And the server method should answer "null"
 * Example #3: Then the server method should answer "0"
 * Example #4: And the server method should answer "true"
 * Example #5: Then the server method should answer "Webship test call"
 */
Then(/^the server method should answer "([^"]*)"$/, async function (answer) {
  const last = lastCall(this);
  assertSucceeded(last);
  const got = typeof last.result === 'string' ? last.result : JSON.stringify(last.result);
  if (got !== answer) {
    throw friendly({ message: `The server method "${last.name}" answered ${got}, not ${answer}.`, hint: 'An object or a list is compared as JSON; a text as it is.' });
  }
});

/**
 * Assert that the server refused the last server method called, with its
 * reason or its error code ("not-authorized", "404", "500") as the text
 * given; the text matches the reason, the code, or the whole message
 * ("Internal server error [500]"). A server failure that is not a refusal of
 * the app reaches the page as "Internal server error", never with its
 * details.
 *
 * Example #1: Then the server should refuse the call with "You may not change the tasks."
 * Example #2: Then the server should refuse the call with "not-authorized"
 * Example #3: And the server should refuse the call with "Internal server error"
 * Example #4: Then the server should refuse the call with "404"
 * Example #5: And the server should refuse the call with "Enter the text of the task."
 */
Then(/^the server should refuse the call with "([^"]*)"$/, async function (text) {
  const last = lastCall(this);
  if (last.ok) {
    throw friendly({ message: `The server method "${last.name}" succeeded (answer ${JSON.stringify(last.result)}); it was not refused.`, hint: 'Check the account the page is signed in with: a refusal depends on it.' });
  }
  const wanted = clean(text).toLowerCase();
  const { code, reason, message } = last.error;
  if (![code, reason, message].some((v) => clean(v).toLowerCase() === wanted)) {
    throw friendly({ message: `The server refused "${last.name}" with "${message}" (code ${code}, reason "${reason}"), not "${text}".`, hint: 'The text is the reason of the refusal, its code, or the whole message.' });
  }
});

/**
 * As another account, in another browser of its own (a new session, as
 * another person on another computer), call a server method of the app with
 * its arguments as a JSON array. The page of this scenario stays as it is:
 * assert next that the change shows on it without a reload. The other
 * browser is closed after the call; the step fails when the server refuses.
 *
 * Example #1: When "administrator" calls the server method "tasks.insert" in another browser with:
 * Example #2: When "editor" calls the server method "tasks.remove" in another browser with:
 * Example #3: And "editor" calls the server method "tasks.insert" in another browser with:
 * Example #4: Given "administrator" calls the server method "tasks.setChecked" in another browser with:
 * Example #5: And "administrator" calls the server method "tasks.remove" in another browser with:
 */
When(/^"([^"]*)" calls the server method "([^"]*)" in another browser with:$/, OWN_LENGTH, long(async function (handle, name, docString) {
  const user = resolveUser(this, handle);
  const args = methodArguments(docString);
  const browser = this.page.context().browser();
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const other = await context.newPage();
    await gotoUrl(other, siteUrl(this, '/'));
    const world = { page: other, parameters: this.parameters, minWaitTime: this.minWaitTime, launchUrl: this.launchUrl };
    await settled(world);
    const error = await signInInPage(other, user, '');
    if (error) throw friendly({ message: `The other browser could not sign in "${handle}": ${error}`, hint: 'Check the account in worldParameters.users.' });
    const answer = await callInPage(other, name, args);
    if (!answer.ok) {
      throw friendly({ message: `"${handle}" called "${name}" in another browser and the server refused: ${answer.error.message}.`, hint: 'Check the arguments and the role of the account.' });
    }
    this.meteorLastCall = { name, args, ...answer };
    await other.evaluate(() => new Promise((resolve) => window.Package.meteor.Meteor.logout(() => resolve()))).catch(() => {});
  } finally {
    await context.close().catch(() => {});
  }
}));

/**
 * Assert that the browser still shows the page it loaded: no reload and no
 * new page since a step of this pack first saw it (a change that shows came
 * through the live connection, not through a page load).
 *
 * Example #1: Then the page should not have reloaded
 * Example #2: And the page should not have reloaded
 * Example #3: But the page should not have reloaded
 * Example #4: Then the page should not have reloaded
 * Example #5: And the page should not have reloaded
 */
Then(/^the page should not have reloaded$/, async function () {
  const mark = await this.page.evaluate(() => window.__webshipPageMark || 0).catch(() => 0);
  if (!mark) {
    throw friendly({ message: `The page at ${this.page.url()} was loaded again (or is new) since a step of this pack last saw it.`, hint: 'Wait for the data of the page before the change (I wait for the data of the page), then make the change without opening a page.' });
  }
});

/**
 * Assert the mode the app runs in: production (a built app: no development
 * tools, minified code) or development (the app's development server).
 *
 * Example #1: Then the app should run in production mode
 * Example #2: Then the app should run in development mode
 * Example #3: And the app should run in production mode
 * Example #4: But the app should run in production mode
 * Example #5: Given the app should run in production mode
 */
Then(/^the app should run in (production|development) mode$/, async function (mode) {
  const state = await onApp(this);
  const actual = state.production ? 'production' : (state.development ? 'development' : 'an unknown');
  if (actual !== mode) {
    throw friendly({ message: `Expected the app to run in ${mode} mode, but it runs in ${actual} mode.`, hint: mode === 'production' ? 'Serve the built app (the production build), not the development server.' : 'Run the development server of the app.' });
  }
});
