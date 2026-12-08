// One-off migration: copies every document from the old "mockInterviewFeedback"
// collection into "mockInterview" (keeping _id), then drops "mockInterviewFeedback".
// Usage (from back-end/): NODE_ENV=development node scripts/migrate-mock-interview.js
const path = require('path');
const mongoose = require('mongoose');

const environment = process.env.NODE_ENV || 'development';
require('dotenv').config({ path: path.resolve(__dirname, '..', `.env.${environment}`) });

const OLD = 'mockInterviewFeedback';
const NEW = 'mockInterview';

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const names = (await db.listCollections().toArray()).map((c) => c.name);

  if (!names.includes(OLD)) {
    console.log(`"${OLD}" does not exist in ${db.databaseName}; nothing to do.`);
    return;
  }

  const docs = await db.collection(OLD).find().toArray();
  if (docs.length) {
    const result = await db.collection(NEW).bulkWrite(
      docs.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })),
    );
    console.log(`Copied ${docs.length} document(s) into "${NEW}" (upserted ${result.upsertedCount}).`);
  }

  const copied = await db.collection(NEW).countDocuments({ _id: { $in: docs.map((d) => d._id) } });
  if (copied !== docs.length) {
    throw new Error(`Only ${copied} of ${docs.length} documents found in "${NEW}"; not dropping "${OLD}".`);
  }

  await db.collection(OLD).drop();
  console.log(`Dropped "${OLD}" from ${db.databaseName}.`);
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
