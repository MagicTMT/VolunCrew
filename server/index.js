import { createServer } from 'node:http';
import { randomBytes, randomUUID, scrypt as scryptCallback, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { events as seedEvents } from '../src/data.js';

const scrypt = promisify(scryptCallback);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dataFile = path.resolve(process.env.VOLUNCREW_DATA_FILE || path.join(root, 'data', 'voluncrew.json'));
const port = Number(process.env.API_PORT || 3001);
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const roles = new Set(['volunteer', 'coordinator', 'organizer', 'admin']);
const requestedRoles = new Set(['volunteer', 'coordinator', 'organizer']);
let store;
let writes = Promise.resolve();

function freshStore() {
  return {
    users: [],
    events: structuredClone(seedEvents),
    registrations: [],
    sosRequests: [],
    sessions: [],
  };
}

async function loadStore() {
  try {
    store = JSON.parse(await readFile(dataFile, 'utf8'));
    for (const key of ['users', 'events', 'registrations', 'sosRequests', 'sessions']) {
      if (!store[key]) store[key] = key === 'events' ? structuredClone(seedEvents) : [];
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    store = freshStore();
    await persistStore();
  }
}

async function persistStore() {
  await mkdir(path.dirname(dataFile), { recursive: true });
  const temporary = `${dataFile}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(store, null, 2), { mode: 0o600 });
  await rename(temporary, dataFile);
}

function updateStore(change) {
  const operation = writes.then(async () => {
    const result = await change();
    await persistStore();
    return result;
  });
  writes = operation.catch(() => {});
  return operation;
}

function respond(res, status, body, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(body));
}

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

async function bodyOf(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 50_000) fail(413, 'Request body is too large.');
  }
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    fail(400, 'Request body must be valid JSON.');
  }
}

const clean = (value, limit = 180) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');
const emailValue = (value) => clean(value, 254).toLowerCase();
const cookieValue = (req, key) => {
  const pair = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${key}=`));
  return pair ? pair.slice(key.length + 1) : '';
};
const tokenHash = (value) => createHash('sha256').update(value).digest('hex');
const sessionCookie = (token, maxAge) => `voluncrew_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;

function publicUser(user) {
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}

function serializeRegistration(registration) {
  const event = store.events[registration.eventId];
  if (!event) return null;
  return {
    id: registration.id,
    eventId: registration.eventId,
    event,
    shift: event.shifts[registration.shiftIndex],
    station: event.stations[registration.stationIndex],
    qrCode: registration.qrCode,
    status: registration.status,
    checkedInAt: registration.checkedInAt || null,
    certificateApprovedAt: registration.certificateApprovedAt || null,
    createdAt: registration.createdAt,
  };
}

async function currentUser(req) {
  const token = cookieValue(req, 'voluncrew_session');
  if (!token) return null;
  const hash = tokenHash(token);
  const session = store.sessions.find((item) => item.tokenHash === hash && item.expiresAt > Date.now());
  return session ? store.users.find((user) => user.id === session.userId) || null : null;
}

async function requireUser(req) {
  const user = await currentUser(req);
  if (!user) fail(401, 'Please sign in to continue.');
  return user;
}

async function requireRole(req, accepted) {
  const user = await requireUser(req);
  if (!accepted.includes(user.role)) fail(403, 'Your account does not have permission for this action.');
  return user;
}

async function createSession(user, res) {
  const token = randomBytes(32).toString('base64url');
  await updateStore(() => {
    store.sessions = store.sessions.filter((session) => session.expiresAt > Date.now());
    store.sessions.push({
      tokenHash: tokenHash(token),
      userId: user.id,
      expiresAt: Date.now() + sessionLifetime,
    });
  });
  return { headers: { 'Set-Cookie': sessionCookie(token, sessionLifetime / 1000) }, body: { user: publicUser(user) } };
}

async function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${key.toString('hex')}`;
}

async function verifyPassword(password, saved) {
  const [, salt, hash] = saved.split('$');
  const expected = Buffer.from(hash, 'hex');
  const actual = await scrypt(password, salt, expected.length);
  return timingSafeEqual(expected, actual);
}

function validateAccount(body, { admin = false } = {}) {
  const fullName = clean(body.fullName, 100);
  const email = emailValue(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter your name and a valid email address.');
  if (password.length < 12 || password.length > 128) fail(400, 'Password must be between 12 and 128 characters.');
  if (!admin && (!clean(body.phone, 40) || !clean(body.emergencyContact, 100))) {
    fail(400, 'Phone number and emergency contact are required.');
  }
  return { fullName, email, password };
}

function eventList() {
  return Object.entries(store.events).map(([id, event]) => ({
    id,
    ...event,
    open: Math.max(0, Math.min(
      event.open - store.registrations.filter((item) => item.eventId === id).length,
      event.shifts.reduce((sum) => sum + event.stations.reduce((places, station) => places + station.places, 0), 0) -
        store.registrations.filter((item) => item.eventId === id).length,
    )),
  }));
}

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const method = req.method;

  if (method === 'GET' && pathname === '/api/setup/status') {
    return respond(res, 200, { needsAdmin: !store.users.some((user) => user.role === 'admin') });
  }
  if (method === 'POST' && pathname === '/api/setup/admin') {
    const body = await bodyOf(req);
    const account = validateAccount(body, { admin: true });
    const result = await updateStore(async () => {
      if (store.users.some((user) => user.role === 'admin')) fail(409, 'An administrator account has already been created.');
      if (store.users.some((user) => user.email === account.email)) fail(409, 'An account with this email already exists.');
      const user = {
        id: randomUUID(),
        ...account,
        passwordHash: await passwordHash(account.password),
        phone: '',
        emergencyContact: '',
        role: 'admin',
        requestedRole: 'admin',
        approvalStatus: 'approved',
        createdAt: new Date().toISOString(),
      };
      delete user.password;
      store.users.push(user);
      return user;
    });
    const session = await createSession(result, res);
    return respond(res, 201, session.body, session.headers);
  }
  if (method === 'GET' && pathname === '/api/events') {
    return respond(res, 200, { events: eventList() });
  }
  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await bodyOf(req);
    const account = validateAccount(body);
    const requestedRole = requestedRoles.has(body.requestedRole) ? body.requestedRole : 'volunteer';
    const user = await updateStore(async () => {
      if (store.users.some((item) => item.email === account.email)) fail(409, 'An account with this email already exists.');
      const created = {
        id: randomUUID(),
        ...account,
        passwordHash: await passwordHash(account.password),
        phone: clean(body.phone, 40),
        emergencyContact: clean(body.emergencyContact, 100),
        role: 'volunteer',
        requestedRole,
        approvalStatus: requestedRole === 'volunteer' ? 'approved' : 'pending',
        createdAt: new Date().toISOString(),
      };
      delete created.password;
      store.users.push(created);
      return created;
    });
    const session = await createSession(user, res);
    return respond(res, 201, session.body, session.headers);
  }
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await bodyOf(req);
    const email = emailValue(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    const user = store.users.find((item) => item.email === email);
    if (!user || !(await verifyPassword(password, user.passwordHash))) fail(401, 'Email or password is incorrect.');
    const session = await createSession(user, res);
    return respond(res, 200, session.body, session.headers);
  }
  if (method === 'POST' && pathname === '/api/auth/logout') {
    const token = cookieValue(req, 'voluncrew_session');
    await updateStore(() => {
      store.sessions = store.sessions.filter((session) => session.tokenHash !== tokenHash(token));
    });
    return respond(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
  }
  if (method === 'GET' && pathname === '/api/auth/me') {
    const user = await currentUser(req);
    return respond(res, 200, { user: user ? publicUser(user) : null });
  }
  if (method === 'GET' && pathname === '/api/registrations') {
    const user = await requireUser(req);
    const registrations = store.registrations
      .filter((item) => item.userId === user.id)
      .map(serializeRegistration)
      .filter(Boolean);
    return respond(res, 200, { registrations });
  }
  if (method === 'POST' && pathname === '/api/registrations') {
    const user = await requireUser(req);
    const body = await bodyOf(req);
    const event = store.events[body.eventId];
    if (!event) fail(404, 'Event not found.');
    const shiftIndex = Number(body.shiftIndex);
    const stationIndex = Number(body.stationIndex);
    if (!Number.isInteger(shiftIndex) || !event.shifts[shiftIndex] ||
        !Number.isInteger(stationIndex) || !event.stations[stationIndex]) fail(400, 'Choose a valid shift and station.');
    const created = await updateStore(() => {
      if (store.registrations.some((item) => item.userId === user.id && item.eventId === body.eventId)) {
        fail(409, 'You already have a registration for this event.');
      }
      const eventRegistrations = store.registrations.filter((item) => item.eventId === body.eventId);
      if (eventRegistrations.length >= event.open ||
          eventRegistrations.filter((item) => item.shiftIndex === shiftIndex && item.stationIndex === stationIndex).length >= event.stations[stationIndex].places) {
        fail(409, 'This shift or station no longer has open places.');
      }
      const registration = {
        id: randomUUID(),
        userId: user.id,
        eventId: body.eventId,
        shiftIndex,
        stationIndex,
        qrCode: `VC-${randomBytes(18).toString('base64url')}`,
        status: 'confirmed',
        createdAt: new Date().toISOString(),
      };
      store.registrations.push(registration);
      return registration;
    });
    return respond(res, 201, { registration: serializeRegistration(created) });
  }
  if (method === 'POST' && pathname === '/api/sos/requests') {
    const user = await requireUser(req);
    const body = await bodyOf(req);
    const type = clean(body.type, 20);
    if (!['medical', 'security'].includes(type)) fail(400, 'Choose medical or security assistance.');
    const registrationId = clean(body.registrationId, 80);
    const registration = registrationId
      ? store.registrations.find((item) => item.id === registrationId && item.userId === user.id)
      : null;
    if (registrationId && !registration) fail(404, 'Your assigned shift could not be found.');
    const assignment = registration ? serializeRegistration(registration) : null;
    const location = clean(body.location, 180) || (assignment ? `${assignment.station.name}, ${assignment.event.location}` : '');
    if (!location) fail(400, 'Enter your current location so event staff can find you.');
    const created = await updateStore(() => {
      const previousNumber = store.sosRequests.reduce((highest, item) => {
        const number = Number(item.id?.replace(/^SOS-/, '')) || 0;
        return Math.max(highest, number);
      }, 23);
      const request = {
        id: `SOS-${String(previousNumber + 1).padStart(3, '0')}`,
        userId: user.id,
        registrationId: registration?.id || null,
        eventId: registration?.eventId || null,
        type,
        location,
        status: 'awaiting-response',
        createdAt: new Date().toISOString(),
      };
      store.sosRequests.push(request);
      return request;
    });
    return respond(res, 201, {
      request: {
        ...created,
        eventTitle: created.eventId ? store.events[created.eventId]?.title || '' : '',
      },
    });
  }
  if (method === 'GET' && pathname === '/api/sos/requests') {
    await requireRole(req, ['coordinator', 'organizer', 'admin']);
    const requests = store.sosRequests.slice().reverse().map((item) => ({
      id: item.id,
      type: item.type,
      location: item.location,
      status: item.status,
      createdAt: item.createdAt,
      eventTitle: item.eventId ? store.events[item.eventId]?.title || '' : '',
      volunteer: store.users.find((user) => user.id === item.userId)?.fullName || 'Volunteer',
    }));
    return respond(res, 200, { requests });
  }
  const sosRequestMatch = pathname.match(/^\/api\/sos\/requests\/([^/]+)$/);
  if (method === 'GET' && sosRequestMatch) {
    const user = await requireUser(req);
    const id = decodeURIComponent(sosRequestMatch[1]);
    const request = store.sosRequests.find((item) => item.id === id && item.userId === user.id);
    if (!request) fail(404, 'SOS request not found.');
    return respond(res, 200, {
      request: {
        id: request.id,
        type: request.type,
        location: request.location,
        status: request.status,
        createdAt: request.createdAt,
        eventTitle: request.eventId ? store.events[request.eventId]?.title || '' : '',
      },
    });
  }
  if (method === 'GET' && pathname === '/api/coordinator/approvals') {
    await requireRole(req, ['coordinator', 'organizer', 'admin']);
    const approvals = store.registrations
      .filter((item) => item.checkedInAt && !item.certificateApprovedAt)
      .slice()
      .reverse()
      .map((item) => {
        const registration = serializeRegistration(item);
        return {
          id: item.id,
          volunteerName: store.users.find((user) => user.id === item.userId)?.fullName || 'Volunteer',
          eventTitle: registration.event.title,
          eventDate: registration.event.date,
          shiftTime: registration.shift.time,
          hours: Number(registration.shift.hours) || 0,
          checkedInAt: item.checkedInAt,
        };
      });
    return respond(res, 200, { approvals });
  }
  const certificateApprovalMatch = pathname.match(/^\/api\/coordinator\/approvals\/([^/]+)$/);
  if (method === 'PATCH' && certificateApprovalMatch) {
    const coordinator = await requireRole(req, ['coordinator', 'organizer', 'admin']);
    const id = decodeURIComponent(certificateApprovalMatch[1]);
    const registration = await updateStore(() => {
      const match = store.registrations.find((item) => item.id === id);
      if (!match) fail(404, 'Registration not found.');
      if (!match.checkedInAt) fail(409, 'The volunteer must be checked in before their hours can be approved.');
      if (!match.certificateApprovedAt) {
        match.certificateApprovedAt = new Date().toISOString();
        match.certificateApprovedBy = coordinator.id;
      }
      return match;
    });
    return respond(res, 200, { registration: serializeRegistration(registration) });
  }
  if (method === 'POST' && pathname === '/api/check-in') {
    await requireRole(req, ['coordinator', 'organizer', 'admin']);
    const body = await bodyOf(req);
    const code = clean(body.code, 100);
    if (!code) fail(400, 'Scan or enter a QR pass code.');
    const registration = await updateStore(() => {
      const match = store.registrations.find((item) => item.qrCode === code);
      if (!match) fail(404, 'No valid registration matches this QR code.');
      if (match.checkedInAt) fail(409, `This pass was already checked in at ${new Date(match.checkedInAt).toLocaleTimeString()}.`);
      match.checkedInAt = new Date().toISOString();
      match.status = 'checked-in';
      return match;
    });
    const volunteer = store.users.find((item) => item.id === registration.userId);
    return respond(res, 200, { registration: serializeRegistration(registration), volunteer: volunteer?.fullName || 'Volunteer' });
  }
  if (method === 'GET' && pathname === '/api/admin/overview') {
    await requireRole(req, ['organizer', 'admin']);
    return respond(res, 200, {
      users: store.users.map(publicUser),
      events: eventList(),
      registrations: store.registrations.map((item) => ({
        ...serializeRegistration(item),
        volunteer: publicUser(store.users.find((user) => user.id === item.userId) || { fullName: 'Unknown volunteer' }),
      })).filter(Boolean),
      stats: {
        volunteers: store.users.filter((user) => user.role === 'volunteer').length,
        pending: store.users.filter((user) => user.approvalStatus === 'pending').length,
        registrations: store.registrations.length,
        checkedIn: store.registrations.filter((item) => item.checkedInAt).length,
      },
    });
  }
  const roleMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
  if (method === 'PATCH' && roleMatch) {
    await requireRole(req, ['admin']);
    const body = await bodyOf(req);
    if (!roles.has(body.role) || body.role === 'admin') fail(400, 'Choose volunteer, coordinator, or organizer.');
    const id = decodeURIComponent(roleMatch[1]);
    const user = await updateStore(() => {
      const found = store.users.find((item) => item.id === id);
      if (!found) fail(404, 'User not found.');
      if (found.role === 'admin') fail(409, 'Administrator access cannot be changed here.');
      found.role = body.role;
      found.approvalStatus = 'approved';
      return found;
    });
    return respond(res, 200, { user: publicUser(user) });
  }
  if (method === 'POST' && pathname === '/api/admin/events') {
    await requireRole(req, ['organizer', 'admin']);
    const body = await bodyOf(req);
    const id = clean(body.id, 48).toLowerCase();
    const title = clean(body.title, 120);
    const location = clean(body.location, 160);
    if (!/^[a-z0-9-]{2,48}$/.test(id) || !title || !location) fail(400, 'Provide a short event ID, event name, and location.');
    const created = await updateStore(() => {
      if (store.events[id]) fail(409, 'An event with this ID already exists.');
      const event = {
        title,
        shortName: title,
        day: clean(body.day, 2) || '18',
        date: clean(body.date, 50) || '18 July 2027',
        schedule: clean(body.schedule, 40) || '09:00–13:00',
        location,
        category: clean(body.category, 50) || 'Community',
        open: Math.max(1, Math.min(500, Number(body.open) || 10)),
        duration: clean(body.duration, 30) || '4 hours',
        description: clean(body.description, 500) || 'Join the community and make a difference.',
        role: clean(body.role, 80) || 'Volunteer',
        duties: clean(body.duties, 500) || 'Welcome participants and support the event team.',
        shifts: [{ name: 'Morning', time: clean(body.schedule, 40) || '09:00–13:00', arrival: '08:45', hours: 4 }],
        stations: [{ name: 'Main entrance', places: Math.max(1, Number(body.open) || 10) }],
      };
      store.events[id] = event;
      return { id, ...event };
    });
    return respond(res, 201, { event: created });
  }

  if (pathname.startsWith('/api/')) return respond(res, 404, { error: 'API route not found.' });
  return serveStatic(pathname, res);
}

async function serveStatic(pathname, res) {
  const decoded = decodeURIComponent(pathname);
  const requested = path.resolve(root, 'dist', `.${decoded === '/' ? '/index.html' : decoded}`);
  const dist = path.resolve(root, 'dist');
  if (!requested.startsWith(`${dist}${path.sep}`) && requested !== path.join(dist, 'index.html')) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  try {
    const content = await readFile(requested);
    const ext = path.extname(requested);
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
    res.end(content);
  } catch {
    if (!path.extname(pathname)) {
      try {
        const index = await readFile(path.join(dist, 'index.html'));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(index);
      } catch {
        res.writeHead(404);
        return res.end('Production build not found. Run npm run build first.');
      }
    }
    res.writeHead(404);
    res.end('Not found');
  }
}

await loadStore();
const server = createServer((req, res) => {
  route(req, res).catch((error) => {
    if (res.headersSent) return res.destroy(error);
    respond(res, error.status || 500, { error: error.status ? error.message : 'The server could not complete this request.' });
    if (!error.status) console.error(error);
  });
});
server.listen(port, '0.0.0.0', () => console.log(`VolunCrew API listening on http://localhost:${port}`));
