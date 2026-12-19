import { Meteor } from 'meteor/meteor';
import { Accounts } from 'meteor/accounts-base';
import { Roles } from 'meteor/roles';
import { Tasks } from '/imports/api/tasks';
import './webship-test';

// The signed-in account sees every task (a shared list), newest first.
Meteor.publish('tasks', function publishTasks() {
  if (!this.userId) {
    return this.ready();
  }
  return Tasks.find({}, { sort: { createdAt: -1 } });
});

// The roles of the signed-in account, so the page can say which one it has.
Meteor.publish(null, function publishOwnRoles() {
  if (!this.userId) {
    return this.ready();
  }
  return Meteor.roleAssignment.find({ 'user._id': this.userId });
});

// The mail of the accounts: the reset-password link goes to the address of the account.
Accounts.emailTemplates.siteName = 'Tasks';
Accounts.emailTemplates.from = 'Tasks <no-reply@example.com>';

Meteor.startup(async () => {
  for (const role of ['administrator', 'editor', 'viewer']) {
    await Roles.createRoleAsync(role, { unlessExists: true });
  }
  await Tasks.createIndexAsync({ createdAt: -1 });
});
