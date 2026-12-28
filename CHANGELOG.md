# Changelog

## 2.0.2 (2026-12-28)

- Smart waits from webship-js in place of waitForTimeout and deadline loops (#6).
- Needs webship-js ^2.0.25.

## 2.0.1

- #3 Fix removing the accounts of the test app: the server stopped at startup and the accounts stayed. The build
  script gets `REMOVE_ACCOUNTS=1`, and CI removes the accounts and writes them again.

## 2.0.0

- First release: steps for the account menu of the standard login buttons (sign in, its refusals, sign out, the forms
  to create an account, reset and change a password, and their messages), the reset-password mail and its link, who
  is signed in, the live connection (lost and back), the data of the page and the server's answers, the documents the
  page holds, server methods with their answers and refusals, changes made in another browser, and the production
  mode; a test app on the framework's skeleton, a build script for a DDEV project, features, must-fail checks and CI
  on Node.js 24 and 26.
