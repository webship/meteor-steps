<p align="center"><img src="https://raw.githubusercontent.com/webship/meteor-steps/2.0.x/assets/logo.svg" alt="Meteor logo" width="160"></p>

# meteor-steps

[![Test](https://github.com/webship/meteor-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/meteor-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/meteor-steps) · [GitHub](https://github.com/webship/meteor-steps) · [Issues](https://github.com/webship/meteor-steps/issues) · [Changelog](https://github.com/webship/meteor-steps/blob/2.0.x/CHANGELOG.md) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing apps built with Meteor, the full-stack JavaScript framework, with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. A Meteor app is a single page that keeps a live connection to its server: a page load is only the start,
and a change shows at once before the server confirms it. A framework ships no fixed screens, so the pack covers what
the framework and its own packages give every app:

- **the session and the account menu** of the standard login buttons (the accounts packages): signing in and its
  refusal, who is signed in, signing out, the forms of the menu (create an account, forgot password, change password)
  with their messages, and a session that lasts across a page load;
- **the mail of the accounts**: the reset-password mail read from the local mail catcher, and its link opened in the
  browser;
- **the live connection**: connected or not, lost and back, with the changes made meanwhile sent when it comes back;
- **the data of the page and the server's answers**: every subscription of the page ready, no change still waiting for
  the server, the documents the page holds;
- **server methods** called by name, with their answer or their refusal (a reason, an error code, or "Internal server
  error" for a failure the app does not report);
- **changes from somebody else**: a server method called as another account in another browser, and the change showing
  on the page without a reload;
- **the mode** the app runs in (production or development).

Every step waits on the framework's own signals: the connection status of its client, whether every subscription of
the page is ready (`DDP._allSubscriptionsReady()`), whether a server method still waits for its answer, and whether a
login is running. No step waits on the clock, and none waits for the network to go quiet (a live connection never
does).

No step phrase names the framework: a scenario reads `When the connection to the server is lost` and `Then the server
should refuse the call with "You may not change the tasks."`.

Meteor is under the MIT licence. The pack's test app (in [`site/app`](site/app)) is our own small app on the skeleton
the framework's own tool makes (`meteor create --blaze`): the standard login buttons (`accounts-password`,
`accounts-ui`), roles (the `roles` package), a shared task list with its server methods and their rules, the mail of
the accounts, and one server method that fails on purpose.

CI builds that app with [DDEV](https://ddev.com) on the runner, runs the whole suite against it twice on every push and
pull request (Node.js 24 and 26), checks after each run that the app holds what it held before, then runs the
assertions that must fail. See [The test app](#the-test-app) and [`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by logging in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "editor" user` | Signs in an account of the users registry, by its handle, through the framework's client. The first time in a run with its password, then by resuming its session |
| `When I log in as "viewer" with the login form` | A new session through the account menu ("Sign in ▾"); fails when the app refuses it |
| `When I log in with the username "viewer" and the password "…"` | Sends the login form of the menu as typed and asserts nothing: for scenarios about the login itself |
| `Given I am an anonymous user` | webship-js's own: the browser forgets its session |
| `Then I should be logged in as "editor"` / `Then I should be logged in` / `should not be logged in` | The account the client holds, and the name the account menu shows |
| `When I log out` | "Sign out" in the account menu |

```gherkin
Scenario: An editor signs in and out
  Given I am an anonymous user
  When I go to the homepage
  And I log in as "editor" with the login form
  Then I should be logged in as "editor"
  When I log out
  Then I should not be logged in
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The app runs
in one DDEV project (one web container, capped at 2 GB: the production build needs about 1 GB; the app and its
database then use about 300 MB). The framework's tool (about 2.4 GB unpacked, with its own Node.js and MongoDB) is
downloaded into the project folder.

**1. The app.** Either way makes the same app: the skeleton of the framework's release 3.6.4 with the test app, built
for production, and the accounts `administrator`, `editor` and `viewer` (each `@example.com`; see
[Users and roles](#users-and-roles)).

The pack's own build script (the one CI runs) makes it in a DDEV project; its accounts have the password
`dD.123123ddd`:

```bash
git clone https://github.com/webship/meteor-steps.git
SITE_DIR="$PWD/meteor-app" meteor-steps/.github/scripts/build-ddev-site.sh
```

The app answers at `https://meteorsteps.ddev.site`, and its mail catcher at `https://meteorsteps.ddev.site:8026`.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its plugin for this
framework builds the same app in a sites folder and wires this pack into the testing setup of the site. Its accounts
are the same three, with the workspace's shared password. A new workspace has the `dev/` sites folder:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-meteor --with-needs
bash core/scripts/plugins.sh --activate meteor --with-needs
bash core/scripts/plugins.sh --install meteor
bash dev/cmd-meteor-project.sh meteorsite --install --add-users
bash dev/cmd-tools-testing.sh meteorsite --run
```

That app answers at `https://meteorsite.ddev.site`.

**2. A test project.**

```bash
mkdir app-tests && cd app-tests
npm init -y
npm install --save-dev webship-js @webship-js/meteor-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/meteor-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  launchUrl: process.env.LAUNCH_URL || 'https://meteorsteps.ddev.site',
  // The web API of the mail catcher that receives the mail of the app (DDEV: port 8026 of the site).
  mailUrl: process.env.MAIL_URL || 'https://meteorsteps.ddev.site:8026',
  users: {
    administrator: { username: 'administrator', email: 'administrator@example.com', password: process.env.CMS_ADMINISTRATOR_PASSWORD || 'dD.123123ddd' },
    editor: { username: 'editor', email: 'editor@example.com', password: process.env.CMS_EDITOR_PASSWORD || 'dD.123123ddd' },
    viewer: { username: 'viewer', email: 'viewer@example.com', password: process.env.CMS_VIEWER_PASSWORD || 'dD.123123ddd' },
  },
  // How long the steps wait, in ms: webship-js's waitBudget lengths (WEBSHIP_WAIT_<KIND> wins), and the pack's own
  // for a step that does a whole flow and for a mail (METEOR_WAIT_LONG, METEOR_WAIT_MAIL win).
  timeouts: { lookup: 5000, step: 10000, page: 30000 },
  meteor: { waits: { long: 120000, mail: 30000 } },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

The pack needs webship-js 2.0.23 or later: its waits are webship-js's `waitBudget`, `readUntil`, `OWN_LENGTH` and `withinTimeLimit`.

No browser console noise has to be left out: the test app answers every page with 200 and ships a favicon. This
repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/meteor-steps/tests/features/`) into your `tests/features/`, or write one:

```gherkin
Feature: The tasks
  Scenario: The server undoes a change it refuses
    Given I am a logged in user with the "viewer" user
    When I wait for the data of the page
    And the connection to the server is lost
    And I fill in "New task" with "Webship test refused"
    And I press "Add task"
    Then I should see "Webship test refused"
    And my changes should be waiting for the server
    When the connection to the server comes back
    Then I should not see "Webship test refused"
    And I should see "You may not change the tasks."
```

**5. Run.** Set `LAUNCH_URL` to the app's address (the default is the build script's), and `MAIL_URL` when the app is
not the build script's, and run:

```bash
LAUNCH_URL=https://meteorsteps.ddev.site npx cucumber-js
LAUNCH_URL=https://meteorsite.ddev.site MAIL_URL=https://meteorsite.ddev.site:8026 npx cucumber-js   # the Workspace's app
npx cucumber-js tests/features/live.feature                     # one feature
CUCUMBER_TAGS=@session npx cucumber-js                          # one tag
```

## Install

```bash
npm install --save-dev webship-js @webship-js/meteor-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the
[`@webship.co/workspace-meteor`](https://github.com/webship/workspace-meteor) plugin builds an app and wires this pack
into its tests: see [its Install section](https://github.com/webship/workspace-meteor#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### The account menu

| Step | What it does |
| --- | --- |
| `When I open the account menu` | "Sign in ▾" for a visitor, the account's name for somebody signed in |
| `Then the account menu should offer "Sign out"` / `should not offer` | An entry of the open menu or dialog, by its text |
| `When I choose "Create account" in the account menu` | Opens the menu if needed and chooses an entry: a form ("Create account", "Forgot password", "Change password"), "Sign in" or "Close" |
| `When I send the account form` | The form's own button ("Sign in", "Create account", "Reset password", "Change password", "Set password"); waits for its answer |
| `Then I should see the account error message "…"` (`information`, or neither) | The message line of the menu or dialog |

Fill in the fields of a form with webship-js's own `I fill in "Username" with "…"`: the fields have labels
("Username or Email", "Username", "Email", "Password", "Current Password", "New Password", "New password").

### The mail of the accounts

| Step | What it does |
| --- | --- |
| `Then an email should be sent to "editor" with the subject "…"` | A mail that reached the address (or the handle's address) during the scenario |
| `When I open the "reset-password" link in the email to "editor"` (or `the link`) | Its link to the site, in a new page load (the app reads such a link when it starts) |
| `Then no email should be sent to "nobody@example.org"` | No mail reached the address during the scenario |

### The live connection and the data of the page

| Step | What it does |
| --- | --- |
| `Then the app should be connected to the server` / `should not be` | The connection status of the client |
| `When the connection to the server is lost` | The client disconnects, as a network that drops: the page and its data stay |
| `When the connection to the server comes back` | It connects again and the step waits until every waiting change has its answer and the data is ready |
| `When I wait for the data of the page` / `Then the data of the page should be ready` | Connected, no login running, every subscription ready |
| `When I wait for the server to answer` | No server method of the page still waits for its answer |
| `Then my changes should be waiting for the server` / `should not be` | A change sent, or kept while the connection is lost |
| `Then the page should hold 3 documents of "tasks"` (`with "text" "…"`) | The client's own copy of a collection |
| `Then the page should not have reloaded` | The page is the one a step of the pack saw first: a change came through the live connection |

### Server methods

| Step | What it does |
| --- | --- |
| `When I call the server method "tasks.insert" with:` + a JSON array | Calls a method as the account of the page (or as a visitor) and keeps its answer |
| `When I call the server method "webship-test.fail"` | The same, with no arguments |
| `Then the server method should succeed` / `should answer "…"` | Its answer |
| `Then the server should refuse the call with "not-authorized"` | Its refusal: the reason, the error code, or the whole message |
| `When "editor" calls the server method "tasks.insert" in another browser with:` + a JSON array | Another account, in a browser of its own, changes the data; the page of the scenario stays |
| `Then the app should run in production mode` (`development`) | The mode the client reports |

The text, the clicks and the plain filling of fields are webship-js's own steps (`I go to the homepage`, `I fill in`,
`I press`, `I should see`, `I reload the page`).

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes one. The form that creates
  an account is tested through its refusals only.
- **What a scenario adds, it deletes**: name what a scenario adds "Webship test …".
- **A password a scenario changes, it sets back**: the reset-password and change-password scenarios set the same
  password again.
- **The app runs in production mode**, as a live app does (`meteor build`).

## What the app does that a suite meets

- The account menu answers a wrong password and an unknown account alike ("Something went wrong. Please check your
  credentials."), and the forgot-password form says "Email sent" for any address, but sends mail only to an address an
  account has.
- The session lives in the browser's local storage (a login token), not in a cookie.
- A password reset signs the account in and ends its other sessions: the pack drops the sessions it keeps after a
  reset link, and signs in with the password again.
- The reset-password link (`/#/reset-password/<token>`) is read when the app starts: opening it in a page of the app
  that is already loaded does nothing, so the step loads it anew.
- A change shows at once and the server confirms it or undoes it: a refused task shows, then goes, and the page shows
  the reason. When the connection comes back, the account signs in again and the page draws its list anew.
- A server failure that is not a refusal of the app reaches the page as "Internal server error [500]", and an unknown
  method as "Method '…' not found [404]".

## Users and roles

The accounts this suite signs in as, each with a role of the `roles` package.

| User | Role | What they can do |
| --- | --- | --- |
| `administrator` | `administrator` | Read the tasks, add, check, and delete every task |
| `editor` | `editor` | Read the tasks, add, check, and delete its own |
| `viewer` | `viewer` | Read the tasks |

## The test app

The build script [`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes the app in a DDEV
project of type `generic` (the framework has no DDEV type of its own), the web container capped at 2 GB:

1. the framework's tool at release 3.6.4, from the framework's own download (what its installer fetches), unpacked in
   the project;
2. `meteor create --blaze app`, the skeleton with the framework's own templates, and the packages `accounts-password`,
   `accounts-ui`, `roles`, `check` and `email`;
3. the test app of [`site/app`](site/app) over it: the account menu, the task list (`tasks.insert`, `tasks.setChecked`,
   `tasks.remove`, the publication `tasks`), the mail settings, a blank favicon, and the fixtures (the accounts file the
   server reads at startup, and `webship-test.fail`);
4. `meteor build --server-only` and the packages of its server, served by the web container as a daemon on port 3000
   (the router sends the project's address to it), with the MongoDB server the tool ships as a second daemon and the
   project's Mailpit as the mail server;
5. the accounts, written to a file only its owner reads, which the server applies at startup and deletes.

The test app ships in the npm package too (`site/`): the Webship Workspace's builder takes it from there.

Settings: `PROJECT_NAME`, `SITE_DIR`, `METEOR_RELEASE`, `ACCOUNT_PASSWORD`, `MEMORY_LIMIT`; `ACCOUNTS_ONLY=1` makes the
accounts again, `REMOVE_ACCOUNTS=1` removes them, `COUNTS_ONLY=1` prints what the app holds.

## Not covered

- Apps on React, Vue, Svelte or Solid: the steps of the account menu need the standard login buttons, which are drawn
  with the framework's own templates; the live, data and server-method steps read the framework's client, so they hold
  on any front end, but CI proves the app with the framework's own templates only.
- Routers (the framework ships none): the app is one page.
- Sign-in with other services (OAuth), passwordless and two-factor sign-in, the mobile builds, and hot code push.
- The development server (`meteor run`): CI proves the production build only.

## Licence

MIT, see [LICENSE](LICENSE).

---

Logo: "Meteor", from [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), in the brand colour the set lists (#DE4F4F).
