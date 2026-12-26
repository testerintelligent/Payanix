require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  next();
});
app.use(cors());
app.use(express.json());

// Every /api endpoint needs a live session token ("Authorization: Bearer <token>"
// from /api/login), except these. See the "Login sessions" section below.
const PUBLIC_API_ROUTES = new Set([
  'POST /api/login',
  'POST /api/register',
  'POST /api/logout',
  'POST /api/session/heartbeat', // answers 401 itself when the session is gone
]);
app.use('/api', async (req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  if (PUBLIC_API_ROUTES.has(`${req.method} ${(req.baseUrl + req.path).replace(/\/+$/, '')}`)) {
    return next();
  }
  try {
    const session = await findRequestSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Your session has ended. Please log in again.' });
    }
    req.userSession = session;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Could not check your session.' });
  }
});

const path = require('path');
const environment = process.env.NODE_ENV || 'development';

require('dotenv').config({
  path: path.resolve(__dirname, `.env.${environment}`)
});

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection;
db.on('error', console.error.bind(console, 'MongoDB connection error:'));
db.once('open', () => console.log('Connected to MongoDB - trainingData'));

// Separate MongoDB connection for the recruitment database
const recruitmentConnection = mongoose.createConnection(process.env.RECRUITMENT_MONGODB_URI);
recruitmentConnection.on('error', console.error.bind(console, 'MongoDB connection error (recruitment):'));
recruitmentConnection.once('open', () => console.log('Connected to MongoDB - recruitment'));

// Employee Training Schema
const trainingSchema = new mongoose.Schema({
  empId: { type: String, required: true },
  employeeName: { type: String, required: true },
  course: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  status: { type: String, enum: ['Completed', 'In Progress', 'Not Started'], required: true },
  trainerName: { type: String, required: true },
  trainingType: { type: String, enum: ['Udemy', 'Coursera', 'Classroom', 'Virtual'], required: true },
  percentCompleted: { type: Number, min: 0, max: 100, default: 0 },
  projectName: { type: String, enum: process.env.PROJECT_NAMES ? process.env.PROJECT_NAMES.split(',') : ['ABC', 'CDE', 'EFG','HIJ','KLM'], required: true },
}, { timestamps: true }); // createdAt = "Created on", updatedAt = "Updated on"
const Training = mongoose.model('Training', trainingSchema);

// Candidate Assessment Schema (stored in the recruitment database)
const ratingValues = [0, 1, 2, 3, 4, 5];
const candidateSchema = new mongoose.Schema({
  candidateId: { type: String, required: true },
  empId: { type: String },
  candidateName: { type: String, required: true },
  candidateEmail: { type: String, required: true },
  course: { type: String, required: true },
  department: { type: String, required: true },
  totalScore: { type: Number },
  writtenTestStatus: { type: String, enum: ['', 'Selected', 'Not Selected', 'On Hold'], default: '' },
  groupDiscussionStatus: { type: String, enum: ['', 'Selected', 'Not Selected', 'On Hold'], default: '' },
  writtenTestScore: { type: Number, enum: ratingValues, default: 0 },
  groupDiscussionScore: { type: Number, enum: ratingValues, default: 0 },
  preliminaryTestsRemarks: { type: String },
  l1ConductedBy: { type: String },
  l1ConductedDate: { type: Date },
  l1Status: { type: String, enum: ['', 'Selected', 'Not Selected', 'On Hold'], default: '' },
  l1Remarks: { type: String },
  l1Communication: { type: Number, enum: ratingValues, required: true },
  l1TechnicalSkill: { type: Number, enum: ratingValues, required: true },
  l1ProgrammingLanguageSkill: { type: Number, enum: ratingValues, required: true },
  l1DatabaseSkill: { type: Number, enum: ratingValues, required: true },
  l1AttitudeTowardsLearning: { type: Number, enum: ratingValues, required: true },
  l1DevExperience: { type: Number, enum: ratingValues, required: true },
  l1Score: { type: Number },
  l2ConductedBy: { type: String },
  l2ConductedDate: { type: Date },
  l2Status: { type: String, enum: ['', 'Selected', 'Not Selected', 'On Hold'], default: '' },
  l2Remarks: { type: String },
  l2Communication: { type: Number, enum: ratingValues, required: true },
  l2TechnicalSkill: { type: Number, enum: ratingValues, required: true },
  l2ProgrammingLanguageSkill: { type: Number, enum: ratingValues, required: true },
  l2DatabaseSkill: { type: Number, enum: ratingValues, required: true },
  l2AttitudeTowardsLearning: { type: Number, enum: ratingValues, required: true },
  l2DevExperience: { type: Number, enum: ratingValues, required: true },
  l2Score: { type: Number },
  // Email of the login that created the record; see requireOwnCandidate.
  createdBy: { type: String, select: false },
}, { timestamps: true });
const Candidate = recruitmentConnection.model('Candidate', candidateSchema);

// Copies only the model's own fields from a request body, so clients cannot send
// update operators ("$unset", ...) or set fields the server manages.
const SERVER_MANAGED_FIELDS = new Set(['_id', '__v', 'createdAt', 'updatedAt', 'createdBy']);
const pickModelFields = (model, body) =>
  Object.fromEntries(
    Object.keys(model.schema.paths)
      .filter((field) => !SERVER_MANAGED_FIELDS.has(field) && Object.hasOwn(body, field))
      .map((field) => [field, body[field]])
  );

// Atomic sequence counter used to generate employee IDs (EXP00001, EXP00002, ...).
const counterSchema = new mongoose.Schema({
  _id: { type: String },
  seq: { type: Number, default: 0 },
});
const Counter = recruitmentConnection.model('Counter', counterSchema);

const nextEmpId = async () => {
  const counter = await Counter.findOneAndUpdate(
    { _id: 'empId' },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true }
  );
  return `EXP${String(counter.seq).padStart(5, '0')}`;
};

// empId is server-managed: clients cannot set it. It is assigned once, when both
// L1 and L2 statuses are 'Selected', and never changes afterwards.
const withEmpId = async (data, existing) => {
  delete data.empId;
  if (existing && existing.empId) return data;
  if (data.l1Status === 'Selected' && data.l2Status === 'Selected') {
    data.empId = await nextEmpId();
  }
  return data;
};

// Login Endpoint
// Credentials are validated against the configurable demo account (set via the
// DEMO_LOGIN_ID / DEMO_LOGIN_PASSWORD env vars, always role "Admin") or a user
// from the "registeredUser" collection.
const DEMO_LOGIN_ID = process.env.DEMO_LOGIN_ID || '';
const DEMO_LOGIN_PASSWORD = process.env.DEMO_LOGIN_PASSWORD || '';
if (environment === 'production' && DEMO_LOGIN_PASSWORD === '12345') {
  console.warn('WARNING: the demo Admin account uses the default password. Set DEMO_LOGIN_PASSWORD.');
}

// Slows down password guessing: after 10 failed logins for the same login ID from
// the same address, further attempts are refused until 15 minutes after the first.
const MAX_LOGIN_FAILURES = 10;
const LOGIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;
const loginFailures = new Map(); // key -> { count, resetAt }
const loginFailureKey = (req, loginId) => `${req.ip}|${String(loginId).trim().toLowerCase()}`;
const isLoginBlocked = (key) => {
  const entry = loginFailures.get(key);
  return Boolean(entry && entry.resetAt > Date.now() && entry.count >= MAX_LOGIN_FAILURES);
};
const recordLoginFailure = (key) => {
  const now = Date.now();
  loginFailures.forEach((entry, k) => {
    if (entry.resetAt <= now) loginFailures.delete(k);
  });
  const entry = loginFailures.get(key) || { count: 0, resetAt: now + LOGIN_FAILURE_WINDOW_MS };
  entry.count += 1;
  loginFailures.set(key, entry);
};

// Accepts either the demo account or a user from the "registeredUser"
// collection (login ID = the email ID used at sign-up).
app.post('/api/login', async (req, res) => {
  const { loginId, password } = req.body || {};
  if (!loginId || !password) {
    return res.status(400).json({ error: 'Login ID and password are required.' });
  }
  const failureKey = loginFailureKey(req, loginId);
  if (isLoginBlocked(failureKey)) {
    return res.status(429).json({ error: 'Too many failed logins. Please try again in 15 minutes.' });
  }
  try {
    if (loginId === DEMO_LOGIN_ID && password === DEMO_LOGIN_PASSWORD) {
      loginFailures.delete(failureKey);
      const sessionToken = await createSession({ email: String(loginId), role: 'Admin', isDemo: true });
      return res.json({
        success: true,
        message: 'Login successful.',
        role: 'Admin',
        tileAccess: [...TILE_KEYS],
        sessionToken,
      });
    }
    const user = await RegisteredUser.findOne({ email: String(loginId).trim().toLowerCase() });
    if (user && (await verifyPassword(String(password), user.passwordHash))) {
      loginFailures.delete(failureKey);
      const { role, tileAccess } = serializeUser(user);
      const sessionToken = await createSession({ email: user.email, role });
      return res.json({ success: true, message: 'Login successful.', role, tileAccess, sessionToken });
    }
    recordLoginFailure(failureKey);
    res.status(401).json({ error: 'Invalid login ID or password.' });
  } catch (err) {
    res.status(500).json({ error: 'Login failed.' });
  }
});

// Registered User Schema (stored in the "registeredUser" collection)
const crypto = require('crypto');
// "Admin" can access every page; "Manager" can view every page except the form entry
// pages (read-only); "User" can only access the form entry pages of their granted tiles.
const USER_ROLES = ['Admin', 'Manager', 'User'];
// Home-page tiles that can be granted per user from the User Access page.
const TILE_KEYS = ['hiring', 'training', 'onboarding', 'prism', 'agal'];
const LEGACY_USER_TILES = ['hiring', 'training', 'prism'];
// Tiles a newly signed-up user gets by default.
const NEW_USER_TILES = ['prism', 'agal'];
const registeredUserSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, default: 'User' },
    // Home-page tiles this user may open (ignored for "Admin", who can open all).
    // Left unset for users created before tile access existed; see effectiveTileAccess.
    tileAccess: { type: [{ type: String, enum: TILE_KEYS }], default: undefined },
  },
  { timestamps: true }
);
const RegisteredUser = mongoose.model('RegisteredUser', registeredUserSchema, 'registeredUser');

// Users created before tile access existed keep the tiles they could already open.
const effectiveTileAccess = (user) => {
  if (user.role === 'Admin') return [...TILE_KEYS];
  if (!Array.isArray(user.tileAccess)) return [...LEGACY_USER_TILES];
  return TILE_KEYS.filter((t) => user.tileAccess.includes(t));
};

// Public shape of a registered user (password hashes are never returned).
const serializeUser = (user) => ({
  _id: user._id,
  email: user.email,
  role: USER_ROLES.includes(user.role) ? user.role : 'User',
  tileAccess: effectiveTileAccess(user),
  createdAt: user.createdAt,
});
const USER_PUBLIC_FIELDS = { email: 1, role: 1, tileAccess: 1, createdAt: 1 };

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const hashPassword = (password) =>
  new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) return reject(err);
      resolve(`${salt}:${key.toString('hex')}`);
    });
  });

// Checks a plain password against a stored "salt:hash" scrypt value.
const verifyPassword = (password, stored) =>
  new Promise((resolve, reject) => {
    const [salt, hashHex] = String(stored || '').split(':');
    if (!salt || !hashHex) return resolve(false);
    const expected = Buffer.from(hashHex, 'hex');
    crypto.scrypt(password, salt, expected.length, (err, key) => {
      if (err) return reject(err);
      resolve(key.length === expected.length && crypto.timingSafeEqual(key, expected));
    });
  });

// Login sessions (stored in the "userSession" collection). Each login gets a random
// token; only its SHA-256 hash is stored. The app sends the token as
// "Authorization: Bearer <token>" and checks in every 30 seconds, which keeps
// lastSeenAt fresh. Deleting a session (Live Users page) makes the next check-in
// fail, and the app then logs that user out.
const LIVE_WINDOW_MS = 2 * 60 * 1000; // seen within 2 minutes = logged in now
const SESSION_IDLE_EXPIRY_S = 12 * 60 * 60; // idle sessions are removed after 12 hours
const userSessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  email: { type: String, required: true },
  role: { type: String, enum: USER_ROLES, required: true },
  // True for the DEMO_LOGIN_ID account, which has no registeredUser record.
  isDemo: { type: Boolean, default: false },
  loginAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now, index: { expires: SESSION_IDLE_EXPIRY_S } },
});
const UserSession = mongoose.model('UserSession', userSessionSchema, 'userSession');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const createSession = async ({ email, role, isDemo = false }) => {
  const token = crypto.randomBytes(32).toString('hex');
  await UserSession.create({ tokenHash: hashToken(token), email, role, isDemo });
  return token;
};

// The session of the request's bearer token, or null.
const findRequestSession = async (req) => {
  const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(req.get('Authorization') || '');
  return match ? UserSession.findOne({ tokenHash: hashToken(match[1]) }) : null;
};

// What the session's user may do right now, or null when the user was deleted. Read
// from the database each time, so changes on the User Access page apply straight away.
const loadAccess = async (session) => {
  if (session.isDemo) return { role: 'Admin', tiles: TILE_KEYS };
  const user = await RegisteredUser.findOne({ email: session.email }, { role: 1, tileAccess: 1 });
  if (!user) return null;
  const { role, tileAccess } = serializeUser(user);
  return { role, tiles: tileAccess };
};

// Middleware that lets a request through only when isAllowed(access) is true.
// req.userSession is set by the /api session check at the top of this file.
const requireAccess = (isAllowed, message) => async (req, res, next) => {
  try {
    const access = await loadAccess(req.userSession);
    if (!access) return res.status(401).json({ error: 'Your session has ended. Please log in again.' });
    if (!isAllowed(access)) return res.status(403).json({ error: message });
    req.userAccess = access;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Could not check your access.' });
  }
};

// The same rules the app's menus follow:
// - requireTile: any role that was granted one of the tiles (form entry pages).
// - requireViewer: Admins, and Managers granted the tile (summary pages).
// - requireAdmin: Admins only (editing and deleting saved records, User Access).
const requireTile = (...tiles) =>
  requireAccess(
    (access) => tiles.some((t) => access.tiles.includes(t)),
    'You do not have access to this page.'
  );
const requireViewer = (tile) =>
  requireAccess(
    (access) => access.role !== 'User' && access.tiles.includes(tile),
    'Only an Admin or Manager can view these records.'
  );
const requireAdmin = requireAccess((access) => access.role === 'Admin', 'Only an Admin can do this.');

// Check-in from an open app. 401 tells the app to log out (session ended or expired).
app.post('/api/session/heartbeat', async (req, res) => {
  try {
    const session = await findRequestSession(req);
    if (!session) return res.status(401).json({ error: 'Your session has ended.' });
    session.lastSeenAt = new Date();
    await session.save();
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: 'Could not check the session.' });
  }
});

app.post('/api/logout', async (req, res) => {
  const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(req.get('Authorization') || '');
  if (match) await UserSession.deleteOne({ tokenHash: hashToken(match[1]) }).catch(() => {});
  res.status(204).end();
});

// Live Users (Admin only): sessions whose app checked in recently.
app.get('/api/live-sessions', requireAdmin, async (req, res) => {
  try {
    const sessions = await UserSession.find({
      lastSeenAt: { $gte: new Date(Date.now() - LIVE_WINDOW_MS) },
    }).sort({ lastSeenAt: -1 });
    res.json(
      sessions.map((s) => ({
        _id: s._id,
        email: s.email,
        role: s.role,
        loginAt: s.loginAt,
        lastSeenAt: s.lastSeenAt,
        isCurrent: s._id.equals(req.userSession._id),
      }))
    );
  } catch (err) {
    res.status(500).json({ error: 'Failed to load live users.' });
  }
});

// Live Users (Admin only): end another user's session, logging them out.
app.delete('/api/live-sessions/:id', requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid session id.' });
  }
  if (req.userSession._id.equals(req.params.id)) {
    return res.status(400).json({ error: 'Use Logout to end your own session.' });
  }
  try {
    const session = await UserSession.findByIdAndDelete(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found or already ended.' });
    res.json({ success: true, _id: session._id, email: session.email });
  } catch (err) {
    res.status(500).json({ error: 'Failed to end the session.' });
  }
});

// User Access: list of registered users and their roles (password hashes are never returned).
app.get('/api/registered-users', requireAdmin, async (req, res) => {
  try {
    const users = await RegisteredUser.find({}, USER_PUBLIC_FIELDS).sort({ createdAt: -1 });
    res.json(users.map(serializeUser));
  } catch (err) {
    res.status(500).json({ error: 'Failed to load registered users.' });
  }
});

// User Access: change a registered user's role.
app.patch('/api/registered-users/:id/role', requireAdmin, async (req, res) => {
  const { role } = req.body || {};
  if (!USER_ROLES.includes(role)) {
    return res.status(400).json({ error: `Role must be one of: ${USER_ROLES.join(', ')}.` });
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user id.' });
  }
  try {
    const user = await RegisteredUser.findByIdAndUpdate(
      req.params.id,
      { role },
      { returnDocument: 'after', runValidators: true, projection: USER_PUBLIC_FIELDS }
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json(serializeUser(user));
  } catch (err) {
    res.status(500).json({ error: 'Failed to update role.' });
  }
});

// User Access: set which home-page tiles a registered user may open.
app.patch('/api/registered-users/:id/tile-access', requireAdmin, async (req, res) => {
  const { tileAccess } = req.body || {};
  if (!Array.isArray(tileAccess) || tileAccess.some((t) => !TILE_KEYS.includes(t))) {
    return res
      .status(400)
      .json({ error: `tileAccess must be a list of: ${TILE_KEYS.join(', ')}.` });
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user id.' });
  }
  try {
    const user = await RegisteredUser.findByIdAndUpdate(
      req.params.id,
      { tileAccess: TILE_KEYS.filter((t) => tileAccess.includes(t)) },
      { returnDocument: 'after', runValidators: true, projection: USER_PUBLIC_FIELDS }
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json(serializeUser(user));
  } catch (err) {
    res.status(500).json({ error: 'Failed to update tile access.' });
  }
});

// User Access: delete a registered user.
app.delete('/api/registered-users/:id', requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user id.' });
  }
  try {
    const user = await RegisteredUser.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    await UserSession.deleteMany({ email: user.email });
    res.json({ success: true, message: 'User deleted.', _id: user._id, email: user.email });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

// Sign-up Endpoint
app.post('/api/register', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email ID and password are required.' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email ID.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  try {
    const existing = await RegisteredUser.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email ID already exists.' });
    }
    const passwordHash = await hashPassword(String(password));
    // Sign-up always creates a "User"; any role sent by the client is ignored.
    // New users start with the PRISM and Agal tiles so they can enter that data;
    // an admin grants further tiles from the User Access page.
    const user = await RegisteredUser.create({
      email: normalizedEmail,
      passwordHash,
      role: 'User',
      tileAccess: [...NEW_USER_TILES],
    });
    res.status(201).json({
      success: true,
      message: 'User registered successfully.',
      user: { id: user._id, email: user.email, role: user.role, createdAt: user.createdAt },
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email ID already exists.' });
    }
    res.status(500).json({ error: 'Failed to register user.' });
  }
});

// CRUD Endpoints
// Builds a training document from a request body.
const trainingPayload = (body) => ({
  ...pickModelFields(Training, body),
  startDate: new Date(body.startDate),
  endDate: new Date(body.endDate),
});

app.get('/api/trainings', requireViewer('training'), async (req, res) => {
  const trainings = await Training.find();
  res.json(trainings);
});

app.post('/api/trainings', requireTile('training'), async (req, res) => {
  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'Request body is required.' });
  }
  const data = trainingPayload(req.body);
  const training = new Training(data);
  await training.save();
  res.status(201).json(training);
});

app.get('/api/trainings/employee/:empId', requireViewer('training'), async (req, res) => {
  const trainings = await Training.find({ empId: req.params.empId });
  res.json(trainings);
});

app.put('/api/trainings/:id', requireAdmin, async (req, res) => {
  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'Request body is required.' });
  }
  const data = trainingPayload(req.body);
  const training = await Training.findByIdAndUpdate(req.params.id, data, { returnDocument: 'after' });
  res.json(training);
});

// Updates a training record by empId rather than Mongo _id. If more than one
// record exists for the employee, the first match is updated.
app.put('/api/trainings/employee/:empId', requireAdmin, async (req, res) => {
  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'Request body is required.' });
  }
  const data = trainingPayload(req.body);
  const training = await Training.findOneAndUpdate({ empId: req.params.empId }, data, { returnDocument: 'after' });
  if (!training) {
    return res.status(404).json({ error: 'No training record found for the given empId.' });
  }
  res.json(training);
});

app.delete('/api/trainings/:id', requireAdmin, async (req, res) => {
  await Training.findByIdAndDelete(req.params.id);
  res.status(204).end();
});

// Deletes every training record for the given empId, i.e. the employee's
// entire training history.
app.delete('/api/trainings/employee/:empId', requireAdmin, async (req, res) => {
  const result = await Training.deleteMany({ empId: req.params.empId });
  if (result.deletedCount === 0) {
    return res.status(404).json({ error: 'No training record found for the given empId.' });
  }
  res.json({ deletedCount: result.deletedCount });
});

// Candidate Assessment CRUD Endpoints
app.get('/api/candidates', requireViewer('hiring'), async (req, res) => {
  const candidates = await Candidate.find();
  res.json(candidates);
});

// Employee IDs and names only, for the EMP ID lookup on the Add Training form.
app.get('/api/candidates/employees', requireTile('training', 'hiring'), async (req, res) => {
  const employees = await Candidate.find(
    { empId: { $nin: [null, ''] } },
    { empId: 1, candidateName: 1 }
  );
  res.json(employees);
});

// The Candidate Assessment form saves a draft and then updates (or discards) it, so
// everyone may change the records they created; other records are Admin only.
const requireOwnCandidate = async (req, res, next) => {
  const candidate = await Candidate.findById(req.params.id).select('+createdBy');
  if (!candidate) return res.status(404).json({ error: 'Candidate record not found.' });
  if (req.userAccess.role !== 'Admin' && candidate.createdBy !== req.userSession.email) {
    return res.status(403).json({ error: 'You can only change candidate records you created.' });
  }
  req.candidate = candidate;
  next();
};

// Empty date-input strings ('') would fail Mongoose's Date cast, so normalize
// blank L1/L2 conducted dates to null before writing to the database.
// l1Score, l2Score and totalScore are always recomputed server-side from the
// rating fields rather than trusting whatever (if anything) the client sends.
const sumFields = (body, fields) =>
  fields.reduce((sum, field) => sum + (Number(body[field]) || 0), 0);

const L1_SCORE_FIELDS = [
  'l1Communication',
  'l1TechnicalSkill',
  'l1ProgrammingLanguageSkill',
  'l1DatabaseSkill',
  'l1AttitudeTowardsLearning',
  'l1DevExperience',
];
const L2_SCORE_FIELDS = [
  'l2Communication',
  'l2TechnicalSkill',
  'l2ProgrammingLanguageSkill',
  'l2DatabaseSkill',
  'l2AttitudeTowardsLearning',
  'l2DevExperience',
];

const normalizeCandidateData = (body = {}) => {
  const l1Score = sumFields(body, L1_SCORE_FIELDS);
  const l2Score = sumFields(body, L2_SCORE_FIELDS);
  const preliminaryScore = sumFields(body, ['writtenTestScore', 'groupDiscussionScore']);
  return {
    ...pickModelFields(Candidate, body),
    l1ConductedDate: body.l1ConductedDate || null,
    l2ConductedDate: body.l2ConductedDate || null,
    l1Score,
    l2Score,
    totalScore: preliminaryScore + l1Score + l2Score,
  };
};

app.post('/api/candidates', requireTile('hiring'), async (req, res) => {
  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'Request body is required.' });
  }
  const candidate = new Candidate({
    ...(await withEmpId(normalizeCandidateData(req.body), null)),
    createdBy: req.userSession.email,
  });
  await candidate.save();
  res.status(201).json(candidate);
});

app.put('/api/candidates/:id', requireTile('hiring'), requireOwnCandidate, async (req, res) => {
  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'Request body is required.' });
  }
  const candidate = await Candidate.findByIdAndUpdate(
    req.params.id,
    await withEmpId(normalizeCandidateData(req.body), req.candidate),
    { returnDocument: 'after' }
  );
  res.json(candidate);
});

app.delete('/api/candidates/:id', requireTile('hiring'), requireOwnCandidate, async (req, res) => {
  await Candidate.findByIdAndDelete(req.params.id);
  res.status(204).end();
});

// Gets candidate assessment records for a specific candidate by candidateId.
app.get('/api/candidates/candidate/:candidateId', requireViewer('hiring'), async (req, res) => {
  const candidates = await Candidate.find({ candidateId: req.params.candidateId });
  res.json(candidates);
});

// Updates a candidate assessment record by candidateId rather than Mongo _id.
// If more than one record exists for the candidate, the first match is updated.
app.put('/api/candidates/candidate/:candidateId', requireAdmin, async (req, res) => {
  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'Request body is required.' });
  }
  const existing = await Candidate.findOne({ candidateId: req.params.candidateId });
  const candidate = await Candidate.findOneAndUpdate(
    { candidateId: req.params.candidateId },
    await withEmpId(normalizeCandidateData(req.body), existing),
    { returnDocument: 'after' }
  );
  if (!candidate) {
    return res.status(404).json({ error: 'No candidate record found for the given candidateId.' });
  }
  res.json(candidate);
});

// Deletes every candidate assessment record for the given candidateId.
app.delete('/api/candidates/candidate/:candidateId', requireAdmin, async (req, res) => {
  const result = await Candidate.deleteMany({ candidateId: req.params.candidateId });
  if (result.deletedCount === 0) {
    return res.status(404).json({ error: 'No candidate record found for the given candidateId.' });
  }
  res.json({ deletedCount: result.deletedCount });
});

// Separate MongoDB connection for the PRISM database
const prismConnection = mongoose.createConnection(process.env.PRISM_MONGODB_URI);
prismConnection.on('error', console.error.bind(console, 'MongoDB connection error (prism):'));
prismConnection.once('open', () => console.log('Connected to MongoDB - prism'));

// PRISM session schema (stored in the "prism" collection of the PRISM database)
const prismSchema = new mongoose.Schema({
  sessionDate: { type: Date, required: true },
  projectName: { type: String, required: true, trim: true },
  presenterName: { type: String, required: true, trim: true },
  mentorName: { type: String, required: true, trim: true },
  activityType: { type: String, enum: ['Practice', 'Assessment', 'Mentoring'], required: true },
  attendance: { type: String, enum: ['Present', 'Absent'], required: true },
  // Ratings on a 1-5 scale
  confidence: { type: Number, min: 1, max: 5, required: true },
  clarity: { type: Number, min: 1, max: 5, required: true },
  sentenceFormation: { type: Number, min: 1, max: 5, required: true },
  grammar: { type: Number, min: 1, max: 5, required: true },
  pronunciation: { type: Number, min: 1, max: 5, required: true },
  overallFeedback: { type: String, enum: ['Good', 'Need Improvement'], required: true },
  areaOfImprovement: { type: String, trim: true, maxlength: 2000, default: '' },
}, { timestamps: true });
const Prism = prismConnection.model('Prism', prismSchema, 'prism');

app.get('/api/prism', requireViewer('prism'), async (req, res) => {
  const records = await Prism.find().sort({ sessionDate: -1, createdAt: -1 });
  res.json(records);
});

// Distinct project, presenter and mentor names already saved, for the form's autocomplete.
// Declared before /api/prism/:id so "names" is not treated as an id.
app.get('/api/prism/names', requireTile('prism'), async (req, res) => {
  const sortNames = (names) =>
    names.filter((n) => typeof n === 'string' && n.trim()).sort((a, b) => a.localeCompare(b));
  const [projectNames, presenterNames, mentorNames] = await Promise.all([
    Prism.distinct('projectName'),
    Prism.distinct('presenterName'),
    Prism.distinct('mentorName'),
  ]);
  res.json({
    projectNames: sortNames(projectNames),
    presenterNames: sortNames(presenterNames),
    mentorNames: sortNames(mentorNames),
  });
});

// The words of a name, lower-cased and sorted, so "Priya Raman", "raman priya"
// and "priya.raman" all compare equal.
const nameKey = (name) =>
  String(name || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(' ');

// PRISM feedback about the logged-in user only. Records hold no email, so the part
// of the login email before "@" must match the whole presenter name; a partial match
// is ignored so nobody sees another person's feedback.
// Declared before /api/prism/:id so "mine" is not treated as an id.
app.get('/api/prism/mine', requireTile('prism'), async (req, res) => {
  const ownKey = nameKey(req.userSession.email.split('@')[0]);
  if (!ownKey) return res.json([]);
  const presenterNames = await Prism.distinct('presenterName');
  const ownNames = presenterNames.filter((name) => nameKey(name) === ownKey);
  const records = await Prism.find(
    { presenterName: { $in: ownNames } },
    { projectName: 1, presenterName: 1, mentorName: 1, areaOfImprovement: 1 }
  ).sort({ sessionDate: -1, createdAt: -1 });
  res.json(records);
});

// Picks the allowed PRISM fields from a request body and checks the ratings.
// Returns { data } on success or { error } with a message for a 400 response.
const parsePrismBody = (body) => {
  if (!body || Object.keys(body).length === 0) {
    return { error: 'Request body is required.' };
  }
  const {
    sessionDate, projectName, presenterName, mentorName, activityType, attendance,
    confidence, clarity, sentenceFormation, grammar, pronunciation, overallFeedback, areaOfImprovement,
  } = body;
  const ratings = { confidence, clarity, sentenceFormation, grammar, pronunciation };
  for (const [field, value] of Object.entries(ratings)) {
    if (!Number.isInteger(Number(value)) || value === '' || value == null) {
      return { error: `${field} must be a whole number from 1 to 5.` };
    }
  }
  return {
    data: { sessionDate, projectName, presenterName, mentorName, activityType, attendance, ...ratings, overallFeedback, areaOfImprovement },
  };
};

app.get('/api/prism/:id', requireViewer('prism'), async (req, res) => {
  const record = await Prism.findById(req.params.id);
  if (!record) return res.status(404).json({ error: 'PRISM entry not found.' });
  res.json(record);
});

app.post('/api/prism', requireTile('prism'), async (req, res) => {
  const { data, error } = parsePrismBody(req.body);
  if (error) return res.status(400).json({ error });
  const record = new Prism(data);
  try {
    await record.save();
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    throw err;
  }
  res.status(201).json(record);
});

app.put('/api/prism/:id', requireAdmin, async (req, res) => {
  const { data, error } = parsePrismBody(req.body);
  if (error) return res.status(400).json({ error });
  let record;
  try {
    record = await Prism.findByIdAndUpdate(req.params.id, data, { returnDocument: 'after', runValidators: true });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    throw err;
  }
  if (!record) return res.status(404).json({ error: 'PRISM entry not found.' });
  res.json(record);
});

app.delete('/api/prism/:id', requireAdmin, async (req, res) => {
  const record = await Prism.findByIdAndDelete(req.params.id);
  if (!record) return res.status(404).json({ error: 'PRISM entry not found.' });
  res.status(204).end();
});

// Agal: Mock Interview Feedback (stored in the "mockInterview" collection
// of the main database).
const MOCK_INTERVIEW_STREAMS = [
  'Functional', 'Guidewire', 'Test Automation', 'Performance Testing', 'Data Migration', 'ETL DEV', 'Agile',
];
const MOCK_INTERVIEW_SUB_STREAMS = [
  'GW - PC', 'GW - BC', 'GW - CC', 'GW - Digital', 'GW - Integration', 'Selenium', 'Java', 'TestCafe',
  'Playwright-TypeScript', 'Playwright-C#', 'Testing', 'API',
];
const MOCK_INTERVIEW_RATINGS = ['Good', 'Needs Improvement'];
const mockInterviewSchema = new mongoose.Schema({
  interviewDate: { type: Date, required: true },
  forProject: { type: String, required: true, trim: true },
  interviewerName: { type: String, required: true, trim: true },
  candidateName: { type: String, required: true, trim: true },
  interviewStream: { type: String, enum: MOCK_INTERVIEW_STREAMS, required: true },
  subStreams: { type: [{ type: String, enum: MOCK_INTERVIEW_SUB_STREAMS }], default: [] },
  communicationSkills: { type: String, enum: MOCK_INTERVIEW_RATINGS, required: true },
  confidenceLevel: { type: String, enum: MOCK_INTERVIEW_RATINGS, required: true },
  overallStatus: { type: String, enum: MOCK_INTERVIEW_RATINGS, required: true },
  detailedFeedback: { type: String, trim: true, maxlength: 4000, default: '' },
}, { timestamps: true });
const MockInterview = mongoose.model('MockInterview', mockInterviewSchema, 'mockInterview');

// Picks the allowed fields from a request body. Returns { data } or { error }.
const parseMockInterviewBody = (body) => {
  if (!body || Object.keys(body).length === 0) {
    return { error: 'Request body is required.' };
  }
  const {
    interviewDate, forProject, interviewerName, candidateName, interviewStream, subStreams,
    communicationSkills, confidenceLevel, overallStatus, detailedFeedback,
  } = body;
  if (subStreams != null && !Array.isArray(subStreams)) {
    return { error: 'subStreams must be a list.' };
  }
  return {
    data: {
      interviewDate, forProject, interviewerName, candidateName, interviewStream,
      // Keep the defined order and drop duplicates.
      subStreams: MOCK_INTERVIEW_SUB_STREAMS.filter((s) => (subStreams || []).includes(s))
        .concat((subStreams || []).filter((s) => !MOCK_INTERVIEW_SUB_STREAMS.includes(s))),
      communicationSkills, confidenceLevel, overallStatus, detailedFeedback,
    },
  };
};

app.get('/api/mock-interviews', requireViewer('agal'), async (req, res) => {
  const records = await MockInterview.find().sort({ interviewDate: -1, createdAt: -1 });
  res.json(records);
});

// Distinct project, interviewer and candidate names already saved, for the form's
// autocomplete. Declared before /api/mock-interviews/:id so "names" is not treated as an id.
app.get('/api/mock-interviews/names', requireTile('agal'), async (req, res) => {
  const sortNames = (names) =>
    names.filter((n) => typeof n === 'string' && n.trim()).sort((a, b) => a.localeCompare(b));
  const [projectNames, interviewerNames, candidateNames] = await Promise.all([
    MockInterview.distinct('forProject'),
    MockInterview.distinct('interviewerName'),
    MockInterview.distinct('candidateName'),
  ]);
  res.json({
    projectNames: sortNames(projectNames),
    interviewerNames: sortNames(interviewerNames),
    candidateNames: sortNames(candidateNames),
  });
});

// Mock interview feedback about the logged-in user only, matched on the candidate
// name in the same way as /api/prism/mine.
// Declared before /api/mock-interviews/:id so "mine" is not treated as an id.
app.get('/api/mock-interviews/mine', requireTile('agal'), async (req, res) => {
  const ownKey = nameKey(req.userSession.email.split('@')[0]);
  if (!ownKey) return res.json([]);
  const candidateNames = await MockInterview.distinct('candidateName');
  const ownNames = candidateNames.filter((name) => nameKey(name) === ownKey);
  const records = await MockInterview.find(
    { candidateName: { $in: ownNames } },
    { forProject: 1, interviewerName: 1, candidateName: 1, detailedFeedback: 1 }
  ).sort({ interviewDate: -1, createdAt: -1 });
  res.json(records);
});

app.get('/api/mock-interviews/:id', requireViewer('agal'), async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid id.' });
  }
  const record = await MockInterview.findById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Mock interview feedback not found.' });
  res.json(record);
});

app.post('/api/mock-interviews', requireTile('agal'), async (req, res) => {
  const { data, error } = parseMockInterviewBody(req.body);
  if (error) return res.status(400).json({ error });
  const record = new MockInterview(data);
  try {
    await record.save();
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    throw err;
  }
  res.status(201).json(record);
});

app.put('/api/mock-interviews/:id', requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid id.' });
  }
  const { data, error } = parseMockInterviewBody(req.body);
  if (error) return res.status(400).json({ error });
  let record;
  try {
    record = await MockInterview.findByIdAndUpdate(req.params.id, data, { returnDocument: 'after', runValidators: true });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    throw err;
  }
  if (!record) return res.status(404).json({ error: 'Mock interview feedback not found.' });
  res.json(record);
});

app.delete('/api/mock-interviews/:id', requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid id.' });
  }
  const record = await MockInterview.findByIdAndDelete(req.params.id);
  if (!record) return res.status(404).json({ error: 'Mock interview feedback not found.' });
  res.status(204).end();
});

// Swagger API documentation
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Employee Training API',
      version: '1.0.0',
      description:
        'API for managing employee training records. Entry endpoints need the matching tile; viewing saved records needs an Admin or Manager; editing and deleting them needs an Admin. Otherwise the answer is 403.',
    },
    servers: [
      { url: `${process.env.REACT_APP_API_BASE_URL || 'http://localhost'}:${process.env.PORT || 5002}` }
    ],
    tags: [
      { name: 'Auth', description: 'Login and authentication' },
      { name: 'Trainings', description: 'Operations related to employee training records' },
      { name: 'Candidates', description: 'Operations related to candidate assessment records' },
      { name: 'PRISM', description: 'PRISM session feedback (stored in the "prism" collection of the PRISM database)' },
      { name: 'Agal', description: 'Agal mock interview feedback (stored in the "mockInterview" collection)' }
    ],
    components: {
      securitySchemes: {
        // Token returned as "sessionToken" by POST /api/login.
        bearerAuth: { type: 'http', scheme: 'bearer', description: 'The sessionToken returned by POST /api/login' },
      },
    },
    // Every endpoint needs the session token unless its docs say "security: []"
    // (the routes in PUBLIC_API_ROUTES).
    security: [{ bearerAuth: [] }],
  },
  apis: ['./index.js'], // Path to the API docs
};
const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Ensure the projectName enum in the swagger spec reflects the runtime environment
const projectNames = process.env.PROJECT_NAMES ? process.env.PROJECT_NAMES.split(',').map(s => s.trim()) : ['ABC', 'CDE', 'EFG', 'HIJ', 'KLM'];
if (swaggerSpec) {
  swaggerSpec.components = swaggerSpec.components || {};
  swaggerSpec.components.schemas = swaggerSpec.components.schemas || {};
  // If Training schema exists from JSDoc, update its projectName enum, otherwise create the property
  if (swaggerSpec.components.schemas.Training && swaggerSpec.components.schemas.Training.properties && swaggerSpec.components.schemas.Training.properties.projectName) {
    swaggerSpec.components.schemas.Training.properties.projectName.enum = projectNames;
  } else {
    swaggerSpec.components.schemas.Training = swaggerSpec.components.schemas.Training || { type: 'object', properties: {} };
    swaggerSpec.components.schemas.Training.properties = swaggerSpec.components.schemas.Training.properties || {};
    swaggerSpec.components.schemas.Training.properties.projectName = { type: 'string', enum: projectNames };
  }
}

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

/**
 * @swagger
 * components:
 *   schemas:
 *     LoginRequest:
 *       type: object
 *       required:
 *         - loginId
 *         - password
 *       properties:
 *         loginId:
 *           type: string
 *           example: demo
 *         password:
 *           type: string
 *           format: password
 *           example: your-password
 *     LoginResponse:
 *       type: object
 *       properties:
 *         success:
 *           type: boolean
 *           example: true
 *         message:
 *           type: string
 *           example: Login successful.
 *         role:
 *           type: string
 *           enum: [Admin, Manager, User]
 *           example: Admin
 *         tileAccess:
 *           type: array
 *           description: Home-page tiles this user may open (all tiles for Admin)
 *           items:
 *             type: string
 *             enum: [hiring, training, onboarding, prism, agal]
 *         sessionToken:
 *           type: string
 *           description: 'Send as "Authorization: Bearer <sessionToken>" on every other endpoint'
 *           example: 3f9c2a7e5b1d4c8a9e6f0b2d7c4a1e8f3b5d9c2a7e6f1b4d8c3a5e9f2b7d1c6a
 */

/**
 * @swagger
 * /api/login:
 *   post:
 *     summary: Log in with the demo credentials or a registered user
 *     description: 'Validates loginId/password against the demo account (set by the DEMO_LOGIN_ID/DEMO_LOGIN_PASSWORD environment variables) or against a user in the "registeredUser" collection, where loginId is the email ID used at sign-up. On success it starts a session (stored in the "userSession" collection) and returns its sessionToken. Send that token as "Authorization: Bearer <sessionToken>" on every other endpoint (use Authorize above); idle sessions are removed after 12 hours.'
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Login successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LoginResponse'
 *       400:
 *         description: Login ID and/or password missing from the request body
 *       401:
 *         description: Invalid login ID or password
 */

/**
 * @swagger
 * /api/registered-users:
 *   get:
 *     summary: List registered users and their roles
 *     description: Returns every user in the "registeredUser" collection (email, role, createdAt), newest first. Password hashes are never included.
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: List of registered users
 */

/**
 * @swagger
 * /api/registered-users/{id}/role:
 *   patch:
 *     summary: Change a registered user's role
 *     tags: [Auth]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [role]
 *             properties:
 *               role:
 *                 type: string
 *                 enum: [Admin, Manager, User]
 *     responses:
 *       200:
 *         description: Role updated; returns the user (without password hash)
 *       400:
 *         description: Invalid role or user id
 *       404:
 *         description: User not found
 */

/**
 * @swagger
 * /api/registered-users/{id}/tile-access:
 *   patch:
 *     summary: Set which home-page tiles a registered user may open
 *     description: Users with role "User" or "Manager" only see (and can work in) the tiles listed here. Admins always have every tile.
 *     tags: [Auth]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [tileAccess]
 *             properties:
 *               tileAccess:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [hiring, training, onboarding, prism, agal]
 *     responses:
 *       200:
 *         description: Tile access updated; returns the user (without password hash)
 *       400:
 *         description: Invalid tile list or user id
 *       404:
 *         description: User not found
 */

/**
 * @swagger
 * /api/registered-users/{id}:
 *   delete:
 *     summary: Delete a registered user
 *     tags: [Auth]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: User deleted
 *       400:
 *         description: Invalid user id
 *       404:
 *         description: User not found
 */

/**
 * @swagger
 * /api/register:
 *   post:
 *     summary: Sign up a new user
 *     description: Creates a user in the "registeredUser" collection with role "User" (any role in the request is ignored) and access to the PRISM and Agal tiles only; an admin can grant more tiles from the User Access page. The password is stored as a salted scrypt hash.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: user@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 minLength: 6
 *                 example: secret123
 *     responses:
 *       201:
 *         description: User registered successfully
 *       400:
 *         description: Missing or invalid email ID / password
 *       409:
 *         description: An account with this email ID already exists
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     Training:
 *       type: object
 *       required:
 *         - empId
 *         - employeeName
 *         - course
 *         - startDate
 *         - endDate
 *         - status
 *         - trainerName
 *         - trainingType
 *         - projectName
 *       properties:
 *         empId:
 *           type: string
 *         employeeName:
 *           type: string
 *         course:
 *           type: string
 *         startDate:
 *           type: string
 *           format: date
 *         endDate:
 *           type: string
 *           format: date
 *         status:
 *           type: string
 *           enum: [Completed, In Progress, Not Started]
 *         trainerName:
 *           type: string
 *         trainingType:
 *           type: string
 *           enum: [Udemy, Coursera, Classroom, Virtual]
 *         percentCompleted:
 *           type: number
 *           minimum: 0
 *           maximum: 100
 *         projectName:
 *           type: string
 *           enum: [ABC, CDE, EFG,HIJ,KLM]
 */

/**
 * @swagger
 * /api/trainings:
 *   get:
 *     summary: Get all training records
 *     tags: [Trainings]
 *     responses:
 *       200:
 *         description: List of training records
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Training'
 *   post:
 *     summary: Create a new training record
 *     tags: [Trainings]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Training'
 *     responses:
 *       201:
 *         description: Training record created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Training'
 */

/**
 * @swagger
 * /api/trainings/employee/{empId}:
 *   get:
 *     summary: Get training records for a specific employee by empId
 *     tags: [Trainings]
 *     parameters:
 *       - in: path
 *         name: empId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: List of training records for the employee
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Training'
 *   put:
 *     summary: Update a training record by empId (updates the first matching record if more than one exists)
 *     tags: [Trainings]
 *     parameters:
 *       - in: path
 *         name: empId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Training'
 *     responses:
 *       200:
 *         description: Training record updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Training'
 *       404:
 *         description: No training record found for the given empId
 *   delete:
 *     summary: Delete all training records for an employee by empId
 *     description: Deletes every training record matching that empId, i.e. the employee's entire training history.
 *     tags: [Trainings]
 *     parameters:
 *       - in: path
 *         name: empId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Training records deleted
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 deletedCount:
 *                   type: number
 *       404:
 *         description: No training record found for the given empId
 */

/**
 * @swagger
 * /api/trainings/{id}:
 *   put:
 *     summary: Update a training record
 *     tags: [Trainings]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Training'
 *     responses:
 *       200:
 *         description: Training record updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Training'
 *   delete:
 *     summary: Delete a training record
 *     tags: [Trainings]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Training record deleted
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     Candidate:
 *       type: object
 *       required:
 *         - candidateId
 *         - candidateName
 *         - candidateEmail
 *         - course
 *         - department
 *         - l1Communication
 *         - l1TechnicalSkill
 *         - l1ProgrammingLanguageSkill
 *         - l1DatabaseSkill
 *         - l1AttitudeTowardsLearning
 *         - l1DevExperience
 *         - l2Communication
 *         - l2TechnicalSkill
 *         - l2ProgrammingLanguageSkill
 *         - l2DatabaseSkill
 *         - l2AttitudeTowardsLearning
 *         - l2DevExperience
 *       properties:
 *         candidateId:
 *           type: string
 *         empId:
 *           type: string
 *           readOnly: true
 *           description: Auto-generated (EXP + 5-digit sequence) when L1 and L2 status are both Selected
 *         candidateName:
 *           type: string
 *         candidateEmail:
 *           type: string
 *         course:
 *           type: string
 *         department:
 *           type: string
 *         totalScore:
 *           type: number
 *           readOnly: true
 *           description: preliminaryScore (writtenTestScore + groupDiscussionScore) + l1Score + l2Score. Computed server-side; any client-supplied value is ignored.
 *         writtenTestStatus:
 *           type: string
 *           enum: ['', Selected, Not Selected, On Hold]
 *         groupDiscussionStatus:
 *           type: string
 *           enum: ['', Selected, Not Selected, On Hold]
 *         writtenTestScore:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         groupDiscussionScore:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         preliminaryTestsRemarks:
 *           type: string
 *         l1ConductedBy:
 *           type: string
 *         l1ConductedDate:
 *           type: string
 *           format: date
 *         l1Status:
 *           type: string
 *           enum: ['', Selected, Not Selected, On Hold]
 *         l1Remarks:
 *           type: string
 *         l1Communication:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l1TechnicalSkill:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l1ProgrammingLanguageSkill:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l1DatabaseSkill:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l1AttitudeTowardsLearning:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l1DevExperience:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l1Score:
 *           type: number
 *           readOnly: true
 *           description: Sum of l1Communication, l1TechnicalSkill, l1ProgrammingLanguageSkill, l1DatabaseSkill, l1AttitudeTowardsLearning and l1DevExperience. Computed server-side; any client-supplied value is ignored.
 *         l2ConductedBy:
 *           type: string
 *         l2ConductedDate:
 *           type: string
 *           format: date
 *         l2Status:
 *           type: string
 *           enum: ['', Selected, Not Selected, On Hold]
 *         l2Remarks:
 *           type: string
 *         l2Communication:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l2TechnicalSkill:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l2ProgrammingLanguageSkill:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l2DatabaseSkill:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l2AttitudeTowardsLearning:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l2DevExperience:
 *           type: number
 *           enum: [0, 1, 2, 3, 4, 5]
 *         l2Score:
 *           type: number
 *           readOnly: true
 *           description: Sum of l2Communication, l2TechnicalSkill, l2ProgrammingLanguageSkill, l2DatabaseSkill, l2AttitudeTowardsLearning and l2DevExperience. Computed server-side; any client-supplied value is ignored.
 */

/**
 * @swagger
 * /api/candidates:
 *   get:
 *     summary: Get all candidate assessment records
 *     tags: [Candidates]
 *     responses:
 *       200:
 *         description: List of candidate assessment records
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Candidate'
 *   post:
 *     summary: Create a new candidate assessment record
 *     tags: [Candidates]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Candidate'
 *     responses:
 *       201:
 *         description: Candidate assessment record created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Candidate'
 */

/**
 * @swagger
 * /api/candidates/candidate/{candidateId}:
 *   get:
 *     summary: Get candidate assessment records for a specific candidate by candidateId
 *     tags: [Candidates]
 *     parameters:
 *       - in: path
 *         name: candidateId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: List of candidate assessment records for the candidate
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Candidate'
 *   put:
 *     summary: Update a candidate assessment record by candidateId (updates the first matching record if more than one exists)
 *     tags: [Candidates]
 *     parameters:
 *       - in: path
 *         name: candidateId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Candidate'
 *     responses:
 *       200:
 *         description: Candidate assessment record updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Candidate'
 *       404:
 *         description: No candidate record found for the given candidateId
 *   delete:
 *     summary: Delete all candidate assessment records for a candidate by candidateId
 *     description: Deletes every candidate assessment record matching that candidateId.
 *     tags: [Candidates]
 *     parameters:
 *       - in: path
 *         name: candidateId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Candidate assessment records deleted
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 deletedCount:
 *                   type: number
 *       404:
 *         description: No candidate record found for the given candidateId
 */

/**
 * @swagger
 * /api/candidates/{id}:
 *   put:
 *     summary: Update a candidate assessment record
 *     tags: [Candidates]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Candidate'
 *     responses:
 *       200:
 *         description: Candidate assessment record updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Candidate'
 *   delete:
 *     summary: Delete a candidate assessment record
 *     tags: [Candidates]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Candidate assessment record deleted
 */

/**
 * @swagger
 * /api/candidates/employees:
 *   get:
 *     summary: List employee IDs and names
 *     description: Only the empId and candidateName of candidates who were given an employee ID, for the Add Training form.
 *     tags: [Candidates]
 *     responses:
 *       200:
 *         description: Employee IDs and names
 */

/**
 * @swagger
 * /api/prism/mine:
 *   get:
 *     summary: List the logged-in user's own PRISM feedback
 *     description: Returns only records whose presenter name has the same words as the part of the login email before "@" (priya.raman@example.com matches "Priya Raman"). Only the project, presenter, mentor and area of improvement are included.
 *     tags: [PRISM]
 *     responses:
 *       200:
 *         description: The user's own records, newest session first (empty when no name matches)
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     PrismInput:
 *       type: object
 *       required:
 *         - sessionDate
 *         - projectName
 *         - presenterName
 *         - mentorName
 *         - activityType
 *         - attendance
 *         - confidence
 *         - clarity
 *         - sentenceFormation
 *         - grammar
 *         - pronunciation
 *         - overallFeedback
 *       properties:
 *         sessionDate:
 *           type: string
 *           format: date
 *           example: '2026-12-01'
 *         projectName:
 *           type: string
 *           example: ABC
 *         presenterName:
 *           type: string
 *           example: Priya Raman
 *         mentorName:
 *           type: string
 *           example: Arun Kumar
 *         activityType:
 *           type: string
 *           enum: [Practice, Assessment, Mentoring]
 *         attendance:
 *           type: string
 *           enum: [Present, Absent]
 *         confidence:
 *           type: integer
 *           minimum: 1
 *           maximum: 5
 *           example: 4
 *         clarity:
 *           type: integer
 *           minimum: 1
 *           maximum: 5
 *           example: 4
 *         sentenceFormation:
 *           type: integer
 *           minimum: 1
 *           maximum: 5
 *           example: 3
 *         grammar:
 *           type: integer
 *           minimum: 1
 *           maximum: 5
 *           example: 4
 *         pronunciation:
 *           type: integer
 *           minimum: 1
 *           maximum: 5
 *           example: 5
 *         overallFeedback:
 *           type: string
 *           enum: [Good, Need Improvement]
 *         areaOfImprovement:
 *           type: string
 *           maxLength: 2000
 *           default: ''
 *     Prism:
 *       allOf:
 *         - type: object
 *           properties:
 *             _id:
 *               type: string
 *               example: 6752f0c1a2b3c4d5e6f70812
 *         - $ref: '#/components/schemas/PrismInput'
 *         - type: object
 *           properties:
 *             createdAt:
 *               type: string
 *               format: date-time
 *             updatedAt:
 *               type: string
 *               format: date-time
 *     MockInterviewInput:
 *       type: object
 *       required:
 *         - interviewDate
 *         - forProject
 *         - interviewerName
 *         - candidateName
 *         - interviewStream
 *         - communicationSkills
 *         - confidenceLevel
 *         - overallStatus
 *       properties:
 *         interviewDate:
 *           type: string
 *           format: date
 *           example: '2026-12-01'
 *         forProject:
 *           type: string
 *           example: ABC
 *         interviewerName:
 *           type: string
 *           example: Arun Kumar
 *         candidateName:
 *           type: string
 *           example: Priya Raman
 *         interviewStream:
 *           type: string
 *           enum: [Functional, Guidewire, Test Automation, Performance Testing, Data Migration, ETL DEV, Agile]
 *         subStreams:
 *           type: array
 *           description: Saved in the order listed here, without duplicates
 *           default: []
 *           items:
 *             type: string
 *             enum: [GW - PC, GW - BC, GW - CC, GW - Digital, GW - Integration, Selenium, Java, TestCafe, Playwright-TypeScript, Playwright-C#, API Testing, Testing, API]
 *         communicationSkills:
 *           type: string
 *           enum: [Good, Needs Improvement]
 *         confidenceLevel:
 *           type: string
 *           enum: [Good, Needs Improvement]
 *         overallStatus:
 *           type: string
 *           enum: [Good, Needs Improvement]
 *         detailedFeedback:
 *           type: string
 *           maxLength: 4000
 *           default: ''
 *     MockInterview:
 *       allOf:
 *         - type: object
 *           properties:
 *             _id:
 *               type: string
 *               example: 6752f0c1a2b3c4d5e6f70812
 *         - $ref: '#/components/schemas/MockInterviewInput'
 *         - type: object
 *           properties:
 *             createdAt:
 *               type: string
 *               format: date-time
 *             updatedAt:
 *               type: string
 *               format: date-time
 *     ErrorResponse:
 *       type: object
 *       properties:
 *         error:
 *           type: string
 *   responses:
 *     Unauthorized:
 *       description: Missing, invalid or ended session token
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *     BadRequest:
 *       description: Invalid request body or id
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *   parameters:
 *     RecordId:
 *       in: path
 *       name: id
 *       required: true
 *       description: MongoDB ObjectId of the record
 *       schema:
 *         type: string
 */

/**
 * @swagger
 * /api/prism:
 *   get:
 *     summary: Get all PRISM entries
 *     description: Newest session date first.
 *     tags: [PRISM]
 *     responses:
 *       200:
 *         description: List of PRISM entries
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Prism'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     summary: Create a PRISM entry
 *     tags: [PRISM]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PrismInput'
 *     responses:
 *       201:
 *         description: PRISM entry created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Prism'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /api/prism/names:
 *   get:
 *     summary: Get the project, presenter and mentor names already saved
 *     description: Distinct, sorted names, used by the PRISM form's autocomplete.
 *     tags: [PRISM]
 *     responses:
 *       200:
 *         description: Project, presenter and mentor names
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 projectNames:
 *                   type: array
 *                   items:
 *                     type: string
 *                 presenterNames:
 *                   type: array
 *                   items:
 *                     type: string
 *                 mentorNames:
 *                   type: array
 *                   items:
 *                     type: string
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /api/prism/{id}:
 *   get:
 *     summary: Get a PRISM entry
 *     tags: [PRISM]
 *     parameters:
 *       - $ref: '#/components/parameters/RecordId'
 *     responses:
 *       200:
 *         description: The PRISM entry
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Prism'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         description: PRISM entry not found
 *   put:
 *     summary: Update a PRISM entry
 *     description: Replaces the entry's fields; send every required field.
 *     tags: [PRISM]
 *     parameters:
 *       - $ref: '#/components/parameters/RecordId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PrismInput'
 *     responses:
 *       200:
 *         description: PRISM entry updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Prism'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         description: PRISM entry not found
 *   delete:
 *     summary: Delete a PRISM entry
 *     tags: [PRISM]
 *     parameters:
 *       - $ref: '#/components/parameters/RecordId'
 *     responses:
 *       204:
 *         description: PRISM entry deleted
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         description: PRISM entry not found
 */

/**
 * @swagger
 * /api/mock-interviews/mine:
 *   get:
 *     summary: List the logged-in user's own mock interview feedback
 *     description: Returns only records whose candidate name has the same words as the part of the login email before "@" (priya.raman@example.com matches "Priya Raman"). Only the project, interviewer, candidate and detailed feedback are included.
 *     tags: [Agal]
 *     responses:
 *       200:
 *         description: The user's own records, newest interview first (empty when no name matches)
 */

/**
 * @swagger
 * /api/mock-interviews:
 *   get:
 *     summary: Get all Agal mock interview feedback
 *     description: Newest interview date first.
 *     tags: [Agal]
 *     responses:
 *       200:
 *         description: List of mock interview feedback
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/MockInterview'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     summary: Create mock interview feedback
 *     tags: [Agal]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/MockInterviewInput'
 *     responses:
 *       201:
 *         description: Mock interview feedback created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MockInterview'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /api/mock-interviews/names:
 *   get:
 *     summary: Get the project, interviewer and candidate names already saved
 *     description: Distinct, sorted names, used by the Agal form's autocomplete.
 *     tags: [Agal]
 *     responses:
 *       200:
 *         description: Project, interviewer and candidate names
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 projectNames:
 *                   type: array
 *                   items:
 *                     type: string
 *                 interviewerNames:
 *                   type: array
 *                   items:
 *                     type: string
 *                 candidateNames:
 *                   type: array
 *                   items:
 *                     type: string
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

/**
 * @swagger
 * /api/mock-interviews/{id}:
 *   get:
 *     summary: Get mock interview feedback
 *     tags: [Agal]
 *     parameters:
 *       - $ref: '#/components/parameters/RecordId'
 *     responses:
 *       200:
 *         description: The mock interview feedback
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MockInterview'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         description: Mock interview feedback not found
 *   put:
 *     summary: Update mock interview feedback
 *     description: Replaces the record's fields; send every required field.
 *     tags: [Agal]
 *     parameters:
 *       - $ref: '#/components/parameters/RecordId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/MockInterviewInput'
 *     responses:
 *       200:
 *         description: Mock interview feedback updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MockInterview'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         description: Mock interview feedback not found
 *   delete:
 *     summary: Delete mock interview feedback
 *     tags: [Agal]
 *     parameters:
 *       - $ref: '#/components/parameters/RecordId'
 *     responses:
 *       204:
 *         description: Mock interview feedback deleted
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         description: Mock interview feedback not found
 */

// Central error handler. Express 5 forwards any error thrown/rejected by an
// async route handler here automatically, so route handlers don't need their
// own try/catch. Without this, an unhandled error (e.g. a Mongoose
// ValidationError from a missing required field) falls through to Express's
// default handler, which returns a bare "Internal Server Error" HTML page
// with no indication of what actually went wrong.
app.use((err, req, res, next) => {
  console.error(`Error handling ${req.method} ${req.originalUrl}:`, err);

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Validation failed.',
      details: Object.fromEntries(
        Object.entries(err.errors).map(([field, e]) => [field, e.message])
      ),
    });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ error: `Invalid value for field "${err.path}".` });
  }

  res.status(500).json({ error: 'Internal server error.' });
});

const PORT = process.env.PORT || 5002;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
