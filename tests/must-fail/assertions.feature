@must-fail
Feature: Assertions that must fail
  Each scenario asserts what the test app is not, at its last step. tests/check-must-fail.js runs them and checks that
  each one fails with the message of its description and a hint, so that a step that would pass anywhere is caught.
  They only read the app.

  Scenario: An account is not another
    Fails with: Expected "editor" (editor) to be logged in, but "viewer" is signed in.
    Given I am a logged in user with the "viewer" user
    Then I should be logged in as "editor"

  Scenario: A signed-in account is logged in
    Fails with: Expected nobody to be logged in, but "viewer" is signed in.
    Given I am a logged in user with the "viewer" user
    Then I should not be logged in

  Scenario: A visitor is not logged in
    Fails with: Expected to be logged in, but nobody is signed in
    Given I am an anonymous user
    When I go to the homepage
    Then I should be logged in

  Scenario: A wrong password is not refused with another message
    Fails with: Expected the account error message "Your account is locked", but the account menu says "Something went wrong. Please check your credentials." (error).
    Given I am an anonymous user
    When I go to the homepage
    And I log in with the username "viewer" and the password "wrong-password"
    Then I should see the account error message "Your account is locked"

  Scenario: The menu of a visitor offers no sign out
    Fails with: Expected the account menu to offer "Sign out". It offers
    Given I am an anonymous user
    When I go to the homepage
    And I open the account menu
    Then the account menu should offer "Sign out"

  Scenario: A visitor's menu has no password change
    Fails with: The account menu offers no "Change password".
    Given I am an anonymous user
    When I go to the homepage
    And I choose "Change password" in the account menu

  Scenario: A connected page is connected
    Fails with: Expected the app not to be connected to the server, but its connection is "connected".
    Given I am a logged in user with the "viewer" user
    Then the app should not be connected to the server

  Scenario: A page that is connected has no change waiting
    Fails with: No change of the page waits for the server
    Given I am a logged in user with the "viewer" user
    Then my changes should be waiting for the server

  Scenario: The page holds no such task
    Fails with: Expected the page to hold 1 document of "tasks" with "text" "No such task", but it holds 0
    Given I am a logged in user with the "viewer" user
    Then the page should hold 1 document of "tasks" with "text" "No such task"

  Scenario: The page holds no such collection
    Fails with: The page holds no collection "invoices".
    Given I am a logged in user with the "viewer" user
    Then the page should hold 0 documents of "invoices"

  Scenario: A refused call did not succeed
    Fails with: The server method "tasks.insert" was refused: You may not change the tasks. [not-authorized].
    Given I am a logged in user with the "viewer" user
    When I call the server method "tasks.insert" with:
      """
      ["Webship test never added"]
      """
    Then the server method should succeed

  Scenario: A refusal has its own reason
    Fails with: The server refused "tasks.insert" with "Sign in to change the tasks. [not-signed-in]"
    Given I am an anonymous user
    When I go to the homepage
    And I call the server method "tasks.insert" with:
      """
      ["Webship test never added"]
      """
    Then the server should refuse the call with "not-authorized"

  Scenario: The server does not refuse what it allows
    Fails with: The server method "no.such.method" was refused
    Given I am a logged in user with the "viewer" user
    When I call the server method "no.such.method"
    Then the server method should answer "1"

  Scenario: The app does not run in development mode
    Fails with: Expected the app to run in development mode, but it runs in production mode.
    Given I am an anonymous user
    When I go to the homepage
    Then the app should run in development mode

  Scenario: A page that was loaded again has no mark
    Fails with: was loaded again (or is new) since a step of this pack last saw it.
    Given I am a logged in user with the "viewer" user
    When I reload the page
    Then the page should not have reloaded

  Scenario: No mail reached an address without an account
    Fails with: No email with the subject "How to reset your password on Tasks" reached nobody@example.org during this scenario.
    Given I am an anonymous user
    When I go to the homepage
    And I choose "Forgot password" in the account menu
    And I fill in "Email" with "nobody@example.org"
    And I send the account form
    Then an email should be sent to "nobody@example.org" with the subject "How to reset your password on Tasks"

  Scenario: An unknown handle is not in the registry
    Fails with: The user "nobody" is not in the users registry.
    Given I am a logged in user with the "nobody" user
