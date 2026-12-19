@methods
Feature: Server methods and their refusals
  As a developer of the app
  I want each server method to refuse what an account may not do, with a reason
  So that the rules hold whatever the page sends

  Scenario: A server method checks what it is sent
    Given I am a logged in user with the "editor" user
    When I call the server method "tasks.insert" with:
      """
      ["   "]
      """
    Then the server should refuse the call with "Enter the text of the task."
    And the server should refuse the call with "validation-error"

  Scenario: A server method refuses an account whose role may only read
    Given I am a logged in user with the "viewer" user
    When I call the server method "tasks.insert" with:
      """
      ["Webship test by a reader"]
      """
    Then the server should refuse the call with "You may not change the tasks."
    And the server should refuse the call with "not-authorized"
    And the page should hold 0 documents of "tasks" with "text" "Webship test by a reader"

  Scenario: A server method refuses a visitor
    Given I am an anonymous user
    When I go to the homepage
    And I call the server method "tasks.insert" with:
      """
      ["Webship test by a visitor"]
      """
    Then the server should refuse the call with "Sign in to change the tasks."

  Scenario: A server method answers, and the page holds its change
    Given I am a logged in user with the "editor" user
    When I wait for the data of the page
    And I call the server method "tasks.insert" with:
      """
      ["Webship test call"]
      """
    Then the server method should succeed
    And the page should hold 1 document of "tasks" with "text" "Webship test call"
    When I call the server method "tasks.insert" with:
      """
      ["Webship test call"]
      """
    Then the server method should succeed
    And the page should hold 2 documents of "tasks" with "text" "Webship test call"
    When I press "Delete Webship test call"
    And I wait for the server to answer
    And I press "Delete Webship test call"
    And I wait for the server to answer
    Then the page should hold 0 documents of "tasks" with "text" "Webship test call"

  Scenario: A failure of the server reaches the page without its details
    Given I am a logged in user with the "editor" user
    When I call the server method "webship-test.fail"
    Then the server should refuse the call with "Internal server error"
    And the server should refuse the call with "500"
    When I call the server method "no.such.method"
    Then the server should refuse the call with "404"

  Scenario: Only the author of a task or an administrator deletes it
    Given I am a logged in user with the "editor" user
    When I wait for the data of the page
    And "administrator" calls the server method "tasks.insert" in another browser with:
      """
      ["Webship test of the administrator"]
      """
    Then I should see "Webship test of the administrator"
    When I press "Delete Webship test of the administrator"
    Then I should see "You may only delete your own tasks."
    And I should see "Webship test of the administrator"
    When I log out
    And I am a logged in user with the "administrator" user
    And I wait for the data of the page
    And I press "Delete Webship test of the administrator"
    And I wait for the server to answer
    Then I should not see "Webship test of the administrator"
