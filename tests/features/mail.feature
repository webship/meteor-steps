@mail
Feature: The reset-password mail
  As a person who forgot the password
  I want a mail with a link that lets me set a new one
  So that I can sign in again

  # The new password is the same as the old one, so the run leaves the account as it found it.

  Scenario: A reset-password mail signs the account in with a new password
    Given I am an anonymous user
    When I go to the homepage
    And I choose "Forgot password" in the account menu
    And I fill in "Email" with "editor@example.com"
    And I send the account form
    Then I should see the account information message "Email sent"
    And an email should be sent to "editor" with the subject "How to reset your password on Tasks"
    When I open the "reset-password" link in the email to "editor"
    Then I should see "New password"
    When I fill in "New password" with "dD.123123ddd"
    And I send the account form
    Then I should see "Password reset. You are now logged in as editor."
    And I should be logged in as "editor"

  Scenario: The reset-password form answers the same for an address no account has, and sends nothing
    Given I am an anonymous user
    When I go to the homepage
    And I choose "Forgot password" in the account menu
    And I fill in "Email" with "nobody@example.org"
    And I send the account form
    Then I should see the account information message "Email sent"
    And no email should be sent to "nobody@example.org"
