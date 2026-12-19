import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from 'meteor/reactive-var';
import { Accounts } from 'meteor/accounts-base';
import { Roles } from 'meteor/roles';
import { Tasks } from '/imports/api/tasks';

import './main.html';

// The login buttons sign in with a user name or an address, and a new account
// asks for both.
Accounts.ui.config({ passwordSignupFields: 'USERNAME_AND_EMAIL' });

Template.hello.onCreated(function helloOnCreated() {
  // counter starts at 0
  this.counter = new ReactiveVar(0);
});

Template.hello.helpers({
  counter() {
    return Template.instance().counter.get();
  },
});

Template.hello.events({
  'click button'(event, instance) {
    // increment the counter when button is clicked
    instance.counter.set(instance.counter.get() + 1);
  },
});

// The last refusal of the server, shown until the next action. It lives
// outside the template: when the connection comes back, the account signs in
// again and the list is drawn anew, and a refusal that arrives meanwhile must
// still show.
const lastError = new ReactiveVar('');

Template.tasks.onCreated(function tasksOnCreated() {
  this.hideCompleted = new ReactiveVar(false);
  this.subscribe('tasks');
});

// Calls a server method: the change shows at once (the simulation on the
// client), and an error of the server is shown until the next action.
function call(name, ...args) {
  lastError.set('');
  Meteor.callAsync(name, ...args).catch((error) => {
    lastError.set(error.reason || error.message);
  });
}

Template.tasks.helpers({
  tasks() {
    const filter = Template.instance().hideCompleted.get() ? { checked: { $ne: true } } : {};
    return Tasks.find(filter, { sort: { createdAt: -1 } });
  },
  incompleteCount() {
    return Tasks.find({ checked: { $ne: true } }).count();
  },
  hideCompleted() {
    return Template.instance().hideCompleted.get() ? 'true' : 'false';
  },
  error() {
    return lastError.get();
  },
  role() {
    const roles = Roles.getRolesForUser(Meteor.userId());
    return roles.length ? roles.join(', ') : 'none';
  },
});

Template.tasks.events({
  'submit .new-task'(event, instance) {
    event.preventDefault();
    const input = event.target.text;
    call('tasks.insert', input.value);
    input.value = '';
  },
  'click .hide-completed'(event, instance) {
    instance.hideCompleted.set(!instance.hideCompleted.get());
  },
  'change .toggle-checked'(event, instance) {
    call('tasks.setChecked', this._id, event.target.checked);
  },
  'click .delete'(event, instance) {
    call('tasks.remove', this._id);
  },
});
