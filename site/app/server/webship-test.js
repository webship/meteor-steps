// The fixtures of the test app (Webship step pack), nothing a real app needs:
//
// - The accounts. At startup the server reads the file WEBSHIP_TEST_ACCOUNTS_FILE
//   names, if it exists, and deletes it: {"password": "...", "add": [{"username",
//   "email", "role"}], "remove": ["username", ...]}. The build writes that file
//   (only its owner may read it) and restarts the server; the features never
//   create or delete an account.
// - One server method that fails with an error that is not a Meteor.Error, for
//   the steps of a server failure (the client gets "Internal server error"
//   and never the details).
import fs from 'fs';
import { Meteor } from 'meteor/meteor';
import { Accounts } from 'meteor/accounts-base';
import { Roles } from 'meteor/roles';

async function applyAccountsFile(file) {
  let plan;
  try {
    plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  } finally {
    fs.rmSync(file, { force: true });
  }
  for (const username of plan.remove || []) {
    const user = await Meteor.users.findOneAsync({ username });
    if (user) {
      // On the server a cursor's fetch() is a promise: the role assignments go by the account's id.
      await Meteor.roleAssignment.removeAsync({ 'user._id': user._id });
      await Meteor.users.removeAsync(user._id);
      console.log(`webship-test: removed the account ${username}`);
    }
  }
  for (const account of plan.add || []) {
    let user = await Meteor.users.findOneAsync({ username: account.username });
    if (!user) {
      const id = await Accounts.createUserAsync({ username: account.username, email: account.email, password: plan.password });
      user = await Meteor.users.findOneAsync(id);
    } else {
      await Accounts.setPasswordAsync(user._id, plan.password, { logout: false });
    }
    await Meteor.users.updateAsync(user._id, { $set: { 'emails.0.verified': true } });
    await Roles.setUserRolesAsync(user._id, [account.role]);
    console.log(`webship-test: the account ${account.username} (${account.role}) is ready`);
  }
}

Meteor.startup(async () => {
  const file = process.env.WEBSHIP_TEST_ACCOUNTS_FILE;
  if (file && fs.existsSync(file)) {
    await applyAccountsFile(file);
  }
});

Meteor.methods({
  async 'webship-test.fail'() {
    throw new Error('A failure on purpose, for the steps of a server failure.');
  },
});
