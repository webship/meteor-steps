@session
Feature: The session and the account menu
  As a person who uses the app
  I want to sign in and out through the account menu
  So that the app knows who I am, and refuses a wrong password

  Scenario: A visitor sees the welcome page and the sign-in entries of the account menu
    Given I am an anonymous user
    When I go to the homepage
    Then I should see "Click Me"
    And I should see "Sign in to see the tasks."
    And I should not be logged in
    When I open the account menu
    Then the account menu should offer "Sign in"
    And the account menu should offer "Create account"
    And the account menu should offer "Forgot password"
    But the account menu should not offer "Sign out"

  Scenario: An account signs in with the login form and signs out again
    Given I am an anonymous user
    When I go to the homepage
    And I log in as "editor" with the login form
    Then I should be logged in as "editor"
    And I should see "Your role: editor"
    When I open the account menu
    Then the account menu should offer "Change password"
    And the account menu should offer "Sign out"
    When I log out
    Then I should not be logged in
    And I should see "Sign in to see the tasks."

  Scenario: The login form refuses a wrong password and an unknown account alike
    Given I am an anonymous user
    When I go to the homepage
    And I log in with the username "editor" and the password "wrong-password"
    Then I should see the account error message "Something went wrong. Please check your credentials."
    And I should not be logged in
    When I log in with the username "no-such-account" and the password "Whatever-123!"
    Then I should see the account error message "Something went wrong. Please check your credentials."
    And I should not be logged in

  Scenario: The login form takes the address of an account too
    Given I am an anonymous user
    When I go to the homepage
    And I log in with the username "viewer@example.com" and the password "dD.123123ddd"
    Then I should be logged in as "viewer"
    And I should see "Your role: viewer"

  Scenario Outline: Each account signs in with its role
    Given I am a logged in user with the "<account>" user
    Then I should be logged in as "<account>"
    And I should see "Your role: <account>"
    And I should see "Tasks ("

    Examples:
      | account       |
      | administrator |
      | editor        |
      | viewer        |

  Scenario: A session lasts across a page load
    Given I am a logged in user with the "editor" user
    When I reload the page
    Then I should be logged in as "editor"
