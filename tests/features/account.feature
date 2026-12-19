@account
Feature: The forms of the account menu
  As a person who uses the app
  I want the account forms to refuse what they cannot take
  So that no account is made or changed by mistake

  # A suite never makes an account: the form that creates one is tested through its refusals only.

  Scenario: Creating an account is refused for a user name that is taken
    Given I am an anonymous user
    When I go to the homepage
    And I choose "Create account" in the account menu
    And I fill in "Username" with "editor"
    And I fill in "Email" with "someone-new@example.org"
    And I fill in "Password" with "dD.123123ddd"
    And I send the account form
    Then I should see the account error message "Something went wrong. Please check your credentials."
    And I should not be logged in

  Scenario: Creating an account is refused for a short password, a short user name and a wrong address
    Given I am an anonymous user
    When I go to the homepage
    And I choose "Create account" in the account menu
    And I fill in "Username" with "someone-new"
    And I fill in "Email" with "someone-new@example.org"
    And I fill in "Password" with "abc"
    And I send the account form
    Then I should see the account error message "Password must be at least 6 characters long"
    When I fill in "Username" with "x"
    And I fill in "Password" with "dD.123123ddd"
    And I send the account form
    Then I should see the account error message "Username must be at least 3 characters long"
    When I fill in "Username" with "someone-new"
    And I fill in "Email" with "not-an-address"
    And I send the account form
    Then I should see the account error message "Invalid email"
    And I should not be logged in

  Scenario: Changing the password asks for the current one
    Given I am a logged in user with the "editor" user
    When I choose "Change password" in the account menu
    And I fill in "Current Password" with "wrong-password"
    And I fill in "New Password" with "dD.123123ddd"
    And I send the account form
    Then I should see the account error message "Something went wrong. Please check your credentials."
    When I fill in "Current Password" with "dD.123123ddd"
    And I fill in "New Password" with "dD.123123ddd"
    And I send the account form
    Then I should see the account information message "Password changed"
    And I should be logged in as "editor"
