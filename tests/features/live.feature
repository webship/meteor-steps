@live
Feature: Live data and the connection to the server
  As a person who uses the app
  I want my changes to show at once and the changes of others to arrive by themselves
  So that the page is always up to date, even when the network drops for a while

  # Every task a scenario adds is named "Webship test ..." and deleted at its end.

  Scenario: The page is connected and its data is ready
    Given I am a logged in user with the "editor" user
    Then the app should be connected to the server
    And the data of the page should be ready
    And the app should run in production mode
    And my changes should not be waiting for the server

  Scenario: A task added shows at once and the server keeps it
    Given I am a logged in user with the "editor" user
    When I wait for the data of the page
    And I fill in "New task" with "Webship test added"
    And I press "Add task"
    Then I should see "Webship test added"
    When I wait for the server to answer
    Then the page should hold 1 document of "tasks" with "text" "Webship test added"
    When I reload the page
    Then I should see "Webship test added"
    When I press "Delete Webship test added"
    And I wait for the server to answer
    Then I should not see "Webship test added"
    And the page should hold 0 documents of "tasks" with "text" "Webship test added"

  Scenario: A task added while the connection is lost is sent when it comes back
    Given I am a logged in user with the "editor" user
    When I wait for the data of the page
    And the connection to the server is lost
    Then the app should not be connected to the server
    When I fill in "New task" with "Webship test offline"
    And I press "Add task"
    Then I should see "Webship test offline"
    And my changes should be waiting for the server
    When the connection to the server comes back
    Then my changes should not be waiting for the server
    And the page should not have reloaded
    When I reload the page
    Then I should see "Webship test offline"
    When I press "Delete Webship test offline"
    And I wait for the server to answer
    Then I should not see "Webship test offline"

  Scenario: The server undoes a change it refuses, and the page says why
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
    And the page should hold 0 documents of "tasks" with "text" "Webship test refused"

  Scenario: A task added in another browser shows without a reload
    Given I am a logged in user with the "administrator" user
    When I wait for the data of the page
    And "editor" calls the server method "tasks.insert" in another browser with:
      """
      ["Webship test from another browser"]
      """
    Then I should see "Webship test from another browser"
    And I should see "by editor"
    And the page should not have reloaded
    When I press "Delete Webship test from another browser"
    And I wait for the server to answer
    Then I should not see "Webship test from another browser"
