// One-off import: loads rows from the "Mock Interview Feedback" Excel export into the
// "mockInterview" collection. Re-running is safe: a row identical to an existing record
// is skipped instead of added again.
// Usage (from back-end/):
//   NODE_ENV=development node scripts/import-mock-interviews.js "../Mock Interview Feedback(1-833).xlsx"
//   add --dry-run to check and count the rows without touching the database.
const path = require('path');
const mongoose = require('mongoose');

// xlsx is a front-end dependency; use it from there if the back-end does not have it.
const XLSX = require(require.resolve('xlsx', {
  paths: [__dirname, path.resolve(__dirname, '..', '..', 'front-end')],
}));

const environment = process.env.NODE_ENV || 'development';
require('dotenv').config({ path: path.resolve(__dirname, '..', `.env.${environment}`) });

// Keep in step with mockInterviewSchema in index.js.
const STREAMS = [
  'Functional', 'Guidewire', 'Test Automation', 'Performance Testing', 'Data Migration', 'ETL DEV', 'Agile',
];
const SUB_STREAMS = [
  'GW - PC', 'GW - BC', 'GW - CC', 'GW - Digital', 'GW - Integration', 'Selenium', 'Java', 'TestCafe',
  'Playwright-TypeScript', 'Playwright-C#', 'API Testing', 'Testing', 'API',
];
const RATINGS = ['Good', 'Needs Improvement'];
const mockInterviewSchema = new mongoose.Schema({
  interviewDate: { type: Date, required: true },
  forProject: { type: String, required: true, trim: true },
  interviewerName: { type: String, required: true, trim: true },
  candidateName: { type: String, required: true, trim: true },
  interviewStream: { type: String, enum: STREAMS, required: true },
  subStreams: { type: [{ type: String, enum: SUB_STREAMS }], default: [] },
  communicationSkills: { type: String, enum: RATINGS, required: true },
  confidenceLevel: { type: String, enum: RATINGS, required: true },
  overallStatus: { type: String, enum: RATINGS, required: true },
  detailedFeedback: { type: String, trim: true, maxlength: 4000, default: '' },
}, { timestamps: true });
const MockInterview = mongoose.model('MockInterview', mockInterviewSchema, 'mockInterview');

const text = (v) => (v == null ? '' : String(v).trim());

// Excel stores dates as day serials; keep the calendar day at UTC midnight, as the form does.
const excelDate = (serial) => new Date(Math.round((serial - 25569) * 86400000));

const toRecord = (row, skippedSubStreams) => {
  const subs = text(row['Sub Stream']).split(',').map((s) => s.trim()).filter(Boolean);
  subs.filter((s) => !SUB_STREAMS.includes(s))
    .forEach((s) => { skippedSubStreams[s] = (skippedSubStreams[s] || 0) + 1; });
  return {
    interviewDate: excelDate(row['Date of Mock Interview']),
    forProject: text(row['For Project']),
    interviewerName: text(row['Interviewer Name']),
    candidateName: text(row['Candidate Name']),
    interviewStream: text(row['Interview Stream']),
    subStreams: SUB_STREAMS.filter((s) => subs.includes(s)),
    communicationSkills: text(row['Communication Skills']),
    confidenceLevel: text(row['Confidence Level']),
    overallStatus: text(row['Overall Interview Status']),
    detailedFeedback: text(row['Detailed Feedback']),
  };
};

(async () => {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const file = args.find((a) => !a.startsWith('--'));
  if (!file) throw new Error('Give the path of the Excel file.');

  const workbook = XLSX.readFile(path.resolve(file));
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: null, raw: true });

  const skippedSubStreams = {};
  const records = rows.map((row) => toRecord(row, skippedSubStreams));
  const invalid = records
    .map((record, i) => ({ line: i + 2, error: new MockInterview(record).validateSync() }))
    .filter((r) => r.error);
  invalid.forEach((r) => console.error(`Row ${r.line}: ${r.error.message}`));
  if (Object.keys(skippedSubStreams).length) {
    console.log('Sub streams not in the app, left out:', skippedSubStreams);
  }
  if (invalid.length) throw new Error(`${invalid.length} invalid row(s); nothing imported.`);

  console.log(`${records.length} valid row(s) read from ${path.basename(file)}.`);
  if (dryRun) return;

  await mongoose.connect(process.env.MONGODB_URI);
  // Match on the whole row: the sheet has rows that share date, interviewer and candidate
  // but differ in feedback, and each of those is its own record.
  const now = new Date();
  const result = await MockInterview.bulkWrite(records.map((record) => ({
    updateOne: {
      filter: record,
      update: { $setOnInsert: { ...record, createdAt: now, updatedAt: now } },
      upsert: true,
      timestamps: false,
    },
  })));
  console.log(`Inserted ${result.upsertedCount}, already present ${result.matchedCount}, in ` +
    `"${mongoose.connection.db.databaseName}.mockInterview".`);
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
