// Prints what the test app holds, one line each, to compare two runs: the
// accounts (user name, address, role) and the number of tasks. Run with the
// app's own Node.js from the folder of the production build's server
// (build/bundle/programs/server), with MONGO_URL set.
'use strict';

const path = require('path');

const { MongoClient } = require(path.resolve('npm/node_modules/meteor/npm-mongo/node_modules/mongodb'));

(async () => {
  const client = new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/meteor');
  await client.connect();
  try {
    const db = client.db();
    const roles = {};
    for (const a of await db.collection('role-assignment').find({}).toArray()) {
      roles[a.user._id] = (roles[a.user._id] || []).concat(a.role._id);
    }
    const users = await db.collection('users').find({}, { projection: { username: 1, emails: 1 } }).sort({ username: 1 }).toArray();
    for (const u of users) {
      console.log(`account ${u.username} ${(u.emails && u.emails[0] && u.emails[0].address) || ''} ${(roles[u._id] || []).sort().join(',')}`);
    }
    console.log(`tasks ${await db.collection('tasks').countDocuments()}`);
  } finally {
    await client.close();
  }
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
