// The tasks of the test app: a collection, its server methods and their rules,
// shared by the client and the server. On the client a method runs at once as a
// simulation (the change shows before the server answers); the server's answer
// then confirms the change, or undoes it with an error.
import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import { check } from 'meteor/check';
import { Roles } from 'meteor/roles';

export const Tasks = new Mongo.Collection('tasks');

// The roles that may add and change tasks; viewer may only read them.
export const WRITERS = ['administrator', 'editor'];

async function mayChange(userId) {
  if (!userId) {
    throw new Meteor.Error('not-signed-in', 'Sign in to change the tasks.');
  }
  // The client does not know the roles of the account: only the server refuses.
  if (Meteor.isServer && !(await Roles.userIsInRoleAsync(userId, WRITERS))) {
    throw new Meteor.Error('not-authorized', 'You may not change the tasks.');
  }
}

Meteor.methods({
  async 'tasks.insert'(text) {
    check(text, String);
    const trimmed = text.trim();
    if (!trimmed) {
      throw new Meteor.Error('validation-error', 'Enter the text of the task.');
    }
    if (trimmed.length > 100) {
      throw new Meteor.Error('validation-error', 'A task is at most 100 characters long.');
    }
    await mayChange(this.userId);
    const user = await Meteor.users.findOneAsync(this.userId, { fields: { username: 1 } });
    return Tasks.insertAsync({
      text: trimmed,
      checked: false,
      createdAt: new Date(),
      userId: this.userId,
      username: user ? user.username : '',
    });
  },

  async 'tasks.setChecked'(taskId, checked) {
    check(taskId, String);
    check(checked, Boolean);
    await mayChange(this.userId);
    return Tasks.updateAsync(taskId, { $set: { checked } });
  },

  async 'tasks.remove'(taskId) {
    check(taskId, String);
    await mayChange(this.userId);
    if (Meteor.isServer) {
      const task = await Tasks.findOneAsync(taskId);
      if (task && task.userId !== this.userId && !(await Roles.userIsInRoleAsync(this.userId, 'administrator'))) {
        throw new Meteor.Error('not-authorized', 'You may only delete your own tasks.');
      }
    }
    return Tasks.removeAsync(taskId);
  },
});
