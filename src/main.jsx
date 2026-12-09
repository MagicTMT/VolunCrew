import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import QRCode from 'qrcode';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import { api } from './api';
import { VenueMap } from './PassAndMap';
import './styles.css';

const roleNames = { volunteer: 'Volunteer', coordinator: 'Coordinator', organizer: 'Organizer', admin: 'Administrator' };

function Button({ children, primary = false, className = '', ...props }) {
  return <button className={`button ${primary ? 'primary' : ''} ${className}`} {...props}>{children}</button>;
}

function Brand({ compact = false, className = '' }) {
  return <span className={`brand ${compact ? 'compact' : ''} ${className}`} aria-label="VolunCrew">VOLUN <span>/</span> CREW</span>;
}

function Icon({ name }) {
  const icons = {
    calendar: 'd854d.svg',
    bag: 'c8455.svg',
    qr: '87f29.svg',
    map: 'ab6e9.svg',
    person: '7c2ca.svg',
    dashboard: 'd854d.svg',
    groups: '7c2ca.svg',
    document: '87f29.svg',
  };
  return <img className="nav-icon" src={`/assets/${icons[name]}`} alt="" />;
}

function Header({ title, role, onNotifications, onUrgent }) {
  const urgentLabel = role === 'coordinator' || role === 'organizer' || role === 'admin' ? 'Urgent' : 'SOS';
  return <header className="topbar">
    <h1 className="screen-title">{title}</h1>
    <div className="topbar-actions">
      <Button onClick={onNotifications}>Notifications</Button>
      <Button onClick={onUrgent}>{urgentLabel}</Button>
    </div>
  </header>;
}

function SOSForm({ booking, busy, error, onSubmit }) {
  const [type, setType] = useState('medical');
  const [location, setLocation] = useState('');
  const [showOfflineExample, setShowOfflineExample] = useState(false);
  const assignedLocation = booking ? `${booking.station.name}, ${booking.event.location}` : '';
  const requestLocation = assignedLocation || location.trim();

  return <form className="page-stack sos-page" onSubmit={(event) => {
    event.preventDefault();
    onSubmit({ type, location: requestLocation, registrationId: booking?.id });
  }}>
    <div className="sos-intro">
      <h2>Need urgent assistance?</h2>
      <p>Select the help you need. Your assigned station is included with the request.</p>
    </div>
    <div className="sos-choice-list" role="radiogroup" aria-label="Type of assistance">
      {[
        ['medical', 'Medical assistance'],
        ['security', 'Security assistance'],
      ].map(([value, label]) => <label key={value} className={`option-card sos-choice ${type === value ? 'selected' : ''}`}>
        <input type="radio" name="sos-type" value={value} checked={type === value} onChange={() => setType(value)} />
        <span className="option-mark">{type === value ? '✓' : ''}</span><strong>{label}</strong>
      </label>)}
    </div>
    <div className="sos-location">
      <strong>{assignedLocation ? `Location: ${assignedLocation}` : 'Location needed'}</strong>
      {!assignedLocation && <label>
        Your current location
        <input required maxLength="180" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Enter a nearby gate, station, or landmark" />
      </label>}
    </div>
    <p className="sos-guidance">GPS is not available. Confirm your location with the responding team. If you are in immediate danger, call 112 or ask event staff for help.</p>
    {error && <p className="notice error" role="alert">{error}</p>}
    {showOfflineExample && <p className="notice error" role="status">Offline example: the SOS request was not sent. Check your connection before trying again.</p>}
    <Button primary type="submit" disabled={busy || (!requestLocation && !location.trim())}>
      {busy ? 'Sending request…' : `SOS Send ${type} request`}
    </Button>
    <Button type="button" className="offline-example" onClick={() => setShowOfflineExample(true)}>Offline delivery failure example</Button>
  </form>;
}

function SOSConfirmation({ request, onReturn, returnLabel }) {
  if (!request) return <div className="empty-state"><h3>No SOS request to show</h3><Button primary onClick={onReturn}>{returnLabel}</Button></div>;
  const kind = request.type === 'medical' ? 'medical' : 'security';
  return <div className="page-stack sos-confirmation">
    <div className="notice sos-status"><strong>Sent {request.id}</strong><span>Awaiting response</span></div>
    <h2>Your {kind} request was delivered.</h2>
    <p>Location shared: {request.location}</p>
    <p>Your request is in the event team’s urgent requests inbox. Keep your phone available and do not submit duplicate requests.</p>
    <p className="sos-guidance">If conditions worsen, call 112 or ask an event staff member for help.</p>
    <Button onClick={onReturn}>{returnLabel}</Button>
  </div>;
}

function SOSInbox() {
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    try {
      const result = await api.sosRequests();
      setRequests(result.requests);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { refresh(); }, []);

  return <div className="page-stack sos-inbox">
    <div className="section-heading">
      <div><h2>Urgent requests</h2><p>Requests from volunteers who need event assistance.</p></div>
      <Button onClick={refresh} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</Button>
    </div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {loading && !requests.length ? <p className="loading-copy">Loading urgent requests…</p> :
      requests.length ? requests.map((request) => <article className="sos-request-card" key={request.id}>
        <div className="sos-request-head"><strong>{request.id} · {request.type} assistance</strong><span className="tag">{request.status === 'awaiting-response' ? 'Awaiting response' : request.status}</span></div>
        <p>{request.volunteer} · {request.location}</p>
        {request.eventTitle && <p>{request.eventTitle}</p>}
        <time dateTime={request.createdAt}>{new Date(request.createdAt).toLocaleString()}</time>
      </article>) :
        !error && <div className="empty-state"><h3>No urgent requests</h3><p>New volunteer SOS requests will appear here.</p></div>}
  </div>;
}

function AuthPanel({ mode, needsAdmin, onMode, onComplete, onError }) {
  const isSetup = mode === 'setup';
  const isRegister = mode === 'register';
  const [values, setValues] = useState({ fullName: '', email: '', phone: '', password: '', emergencyContact: '', requestedRole: 'volunteer' });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const update = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    onError('');
    try {
      const result = isSetup ? await api.setupAdmin(values) : isRegister ? await api.register(values) : await api.login(values);
      await onComplete(result.user);
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="auth-card">
    <div className="auth-heading">
      <h2>{isSetup ? 'Create your admin account' : isRegister ? 'Create account' : 'Sign in'}</h2>
      <p>{isSetup ? 'Set up your workspace. This account can manage events and approve staff.' : isRegister ? 'One account for every event. Fields marked * are required.' : 'Sign in to keep your shifts, pass, map, and team together.'}</p>
    </div>
    <form className="form-grid" onSubmit={submit}>
      {(isSetup || isRegister) && <label>Full name<input autoComplete="name" required maxLength="100" value={values.fullName} onChange={update('fullName')} placeholder="Amina Sarsen" /></label>}
      <label>Email address<input type="email" autoComplete="email" required maxLength="254" value={values.email} onChange={update('email')} placeholder="amina@example.com" /></label>
      {isRegister && <label>Phone number<input type="tel" autoComplete="tel" required maxLength="40" value={values.phone} onChange={update('phone')} placeholder="+7 701 555 0148" /></label>}
      <label>Password<input type="password" autoComplete={isSetup || isRegister ? 'new-password' : 'current-password'} required minLength={isSetup || isRegister ? 12 : undefined} maxLength={isSetup || isRegister ? 128 : undefined} value={values.password} onChange={update('password')} placeholder={isSetup || isRegister ? 'At least 12 characters' : 'Your password'} /></label>
      {isRegister && <>
        <label>Emergency contact<input required maxLength="100" value={values.emergencyContact} onChange={update('emergencyContact')} placeholder="Dana Sarsen · +7 701 555 0182" /></label>
        <label className="consent-row"><input type="checkbox" required checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} /><span>I agree to terms and privacy</span></label>
        <p className="field-note">Use at least 12 characters. Emergency contact is visible only to authorized event staff.</p>
      </>}
      <Button primary type="submit" disabled={busy}>{busy ? 'Please wait…' : isSetup ? 'Create workspace' : isRegister ? 'Create account' : 'Sign in'}</Button>
      {isRegister && <details className="role-request">
        <summary>Request coordinator or organizer access</summary>
        <label>Account type
          <select value={values.requestedRole} onChange={update('requestedRole')}>
            <option value="volunteer">Volunteer</option>
            <option value="coordinator">Coordinator — approval required</option>
            <option value="organizer">Organizer — approval required</option>
          </select>
        </label>
      </details>}
    </form>
    {!isSetup && <p className="auth-switch">
      {isRegister ? 'Already have an account?' : 'New to VolunCrew?'}{' '}
      <button type="button" onClick={() => onMode(isRegister ? 'login' : 'register')}>{isRegister ? 'Sign in' : 'Create account'}</button>
    </p>}
    {!isSetup && !isRegister && needsAdmin && <button className="setup-link" type="button" onClick={() => onMode('setup')}>Set up the workspace administrator</button>}
  </section>;
}

function WelcomeControls({ dark, onTheme }) {
  return <div className="welcome-controls">
    <div className="language-switch" role="group" aria-label="Language">
      <span>KZ</span><span>RU</span><span className="selected" aria-current="true">EN</span>
    </div>
    <Button className="welcome-theme" onClick={onTheme}>{dark ? 'Light' : 'Dark'}</Button>
  </div>;
}

function Welcome({ needsAdmin, authMode, onMode, onComplete, onError, error, dark, onTheme }) {
  const isLanding = authMode === 'welcome';
  return <div className="welcome-page">
    <main className={`welcome-content ${isLanding ? '' : 'auth-mode'}`}>
      {isLanding ? <>
        <section className="welcome-hero">
          <WelcomeControls dark={dark} onTheme={onTheme} />
          <Brand className="welcome-brand" />
          <h1>Your time. A shared purpose.</h1>
          <p>Find meaningful events, choose a shift, and keep your pass, map, and team in one place.</p>
          <img className="welcome-photo" src="/assets/welcome-photo.png" alt="A community group gathered in an auditorium" />
        </section>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="welcome-actions">
          <Button primary onClick={() => onMode('login')}>Sign in</Button>
          <Button onClick={() => onMode('register')}>Create account</Button>
          <p>Volunteer access is open. Coordinator and organizer access must be approved.</p>
        </div>
      </> : <section className="auth-flow">
        <button className="back-link" type="button" onClick={() => { onError(''); onMode('welcome'); }}>← Back</button>
        {error && <p className="notice error" role="alert">{error}</p>}
        <AuthPanel mode={authMode} needsAdmin={needsAdmin} onMode={onMode} onComplete={onComplete} onError={onError} />
      </section>}
    </main>
  </div>;
}

function EventCard({ event, onClick }) {
  return <button className="event-card" onClick={onClick}>
    {event.id === 'festival' && <img src="/assets/e55b4.png" alt="" className="event-image" />}
    <div className="event-body">
      <div className="event-meta"><span className="tag">{event.category}</span><span>{event.open} places left</span></div>
      <h3>{event.title}</h3>
      <p>{event.date} · {event.location}</p>
      <div className="event-foot"><span>{event.duration}</span><span className="text-link">View event <b>→</b></span></div>
    </div>
  </button>;
}

function Events({ events, bookings, query, setQuery, openEvent, openShifts, user }) {
  const matching = events.filter((event) => `${event.title} ${event.location} ${event.category}`.toLowerCase().includes(query.trim().toLowerCase()) && event.open > 0);
  return <div className="page-stack">
    {bookings[0] && <button className="next-card" onClick={openShifts}><span className="eyebrow">YOUR NEXT SHIFT</span><strong>{bookings[0].event.title}</strong><span>{bookings[0].event.date} · {bookings[0].shift.time}</span><b>View shift →</b></button>}
    <div className="section-heading"><div><h2>Upcoming events</h2><p>Find an event and make a difference.</p></div><label className="search-box"><span aria-hidden="true">⌕</span><input type="search" aria-label="Search events" placeholder="Search events or locations" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
    {matching.length ? <div className="event-grid">{matching.map((event) => <EventCard key={event.id} event={event} onClick={() => openEvent(event.id)} />)}</div> :
      <div className="empty-state"><span className="empty-icon">⌕</span><h3>No events found</h3><p>Try a different search, or check back for new opportunities.</p><Button onClick={() => setQuery('')}>Clear search</Button></div>}
  </div>;
}

function EventDetails({ event, back, apply }) {
  return <div className="page-stack details-page">
    <button className="back-link" onClick={back}>← All events</button>
    {event.id === 'festival' && <img className="details-image" src="/assets/e55b4.png" alt="Festival attendees gathered in front of the stage" />}
    <span className="tag">{event.category}</span>
    <h1>{event.title}</h1>
    <p className="lead">{event.description}</p>
    <div className="detail-grid">
      <div className="detail-tile"><span>WHEN</span><strong>{event.date}</strong><p>{event.schedule}</p></div>
      <div className="detail-tile"><span>WHERE</span><strong>{event.location}</strong><p>Meet your team on arrival</p></div>
      <div className="detail-tile"><span>YOUR ROLE</span><strong>{event.role}</strong><p>{event.open} places available</p></div>
    </div>
    <section className="info-panel"><h2>What you’ll do</h2><p>{event.duties}</p><p>Arrive 15 minutes before your shift. Your coordinator will share the safety briefing and help you get started.</p></section>
    <section className="info-panel"><h2>Choose your shift</h2>{event.shifts.map((shift) => <p key={shift.name}><strong>{shift.name}</strong> · {shift.time} · {shift.hours} hours</p>)}</section>
    <Button primary onClick={apply}>Choose a shift <span>→</span></Button>
  </div>;
}

function Registration({ event, selection, setSelection, back, confirm, busy }) {
  return <div className="page-stack registration-page">
    <button className="back-link" onClick={back}>← Back to event</button>
    <div className="page-intro"><div><span className="eyebrow">ALMOST THERE</span><h1>Choose your shift.</h1><p>Pick a time and the station where you’d like to help.</p></div></div>
    <fieldset className="option-field"><legend>1. Your shift</legend><div className="option-grid">
      {event.shifts.map((shift, index) => <label key={shift.name} className={`option-card ${selection.shift === index ? 'selected' : ''}`}>
        <input type="radio" name="shift" checked={selection.shift === index} onChange={() => setSelection({ ...selection, shift: index })} />
        <span className="option-mark">{selection.shift === index ? '✓' : ''}</span><strong>{shift.name}</strong><span>{shift.time}</span><small>{shift.hours} volunteering hours</small>
      </label>)}
    </div></fieldset>
    <fieldset className="option-field"><legend>2. Your station</legend><div className="option-grid station-grid">
      {event.stations.map((station, index) => <label key={station.name} className={`option-card ${selection.station === index ? 'selected' : ''}`}>
        <input type="radio" name="station" checked={selection.station === index} onChange={() => setSelection({ ...selection, station: index })} />
        <span className="option-mark">{selection.station === index ? '✓' : ''}</span><strong>{station.name}</strong><span>{station.places} places available</span>
      </label>)}
    </div></fieldset>
    <div className="notice"><span>✦</span><p>Your coordinator and arrival instructions will be included with your confirmed shift.</p></div>
    <Button primary onClick={confirm} disabled={busy}>{busy ? 'Confirming…' : 'Confirm registration'}</Button>
  </div>;
}

function Shifts({ bookings, onPass, onMap, onBrowse }) {
  const [tab, setTab] = useState('upcoming');
  const filtered = tab === 'completed' ? bookings.filter((item) => item.checkedInAt) : bookings.filter((item) => !item.checkedInAt);
  return <div className="page-stack">
    <div className="page-intro"><div><span className="eyebrow">YOUR VOLUNTEER JOURNEY</span><h1>My shifts.</h1><p>Everything you need for the day, all in one place.</p></div></div>
    <div className="tab-row"><button className={tab === 'upcoming' ? 'active' : ''} onClick={() => setTab('upcoming')}>Upcoming <span>{bookings.filter((item) => !item.checkedInAt).length}</span></button><button className={tab === 'completed' ? 'active' : ''} onClick={() => setTab('completed')}>Completed <span>{bookings.filter((item) => item.checkedInAt).length}</span></button></div>
    {filtered.length ? <div className="shift-list">{filtered.map((booking) => <article className="shift-card" key={booking.id}>
      <div className="shift-header"><span className={`tag ${booking.checkedInAt ? 'tag-done' : ''}`}>{booking.checkedInAt ? 'Checked in' : 'Confirmed'}</span><span>{booking.event.category}</span></div>
      <h2>{booking.event.title}</h2><p>{booking.event.date} · {booking.shift.time} · {booking.shift.hours} hours</p>
      <div className="shift-location">⌖ <span>{booking.station.name} · {booking.event.location}</span></div>
      <div className="shift-actions"><Button primary onClick={() => onPass(booking)}>Open QR pass</Button><Button onClick={() => onMap(booking)}>View venue map</Button></div>
      <details className="instructions"><summary>Instructions &amp; duty checklist</summary><p>Arrive by {booking.shift.arrival}. Check in with your QR pass. {booking.event.duties}</p><p>Coordinator: Daniyar Karim · +7 701 555 0123</p></details>
    </article>)}</div> :
      <div className="empty-state"><span className="empty-icon">{tab === 'completed' ? '✦' : '↗'}</span><h3>{tab === 'completed' ? 'Your story is just beginning' : 'No shifts booked yet'}</h3><p>{tab === 'completed' ? 'Completed shifts will show up here after check-in.' : 'Find a cause you care about and join your first event.'}</p>{tab === 'upcoming' && <Button primary onClick={onBrowse}>Explore events</Button>}</div>}
  </div>;
}

function PassPage({ booking, user, onShifts }) {
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!booking?.qrCode) {
      setImage('');
      return () => { active = false; };
    }
    QRCode.toDataURL(booking.qrCode, { width: 280, margin: 2, color: { dark: '#173e2b', light: '#ffffff' } })
      .then((dataUrl) => { if (active) setImage(dataUrl); })
      .catch(() => { if (active) setError('We couldn’t generate your QR pass. Please try again.'); });
    return () => { active = false; };
  }, [booking?.qrCode]);
  if (!booking) return <div className="empty-state"><span className="empty-icon">▦</span><h3>No pass yet</h3><p>Register for a volunteer shift to receive your digital QR pass.</p><Button primary onClick={onShifts}>View my shifts</Button></div>;
  return <div className="page-stack pass-page">
    <div className="page-intro"><div><span className="eyebrow">YOUR DIGITAL ENTRY PASS</span><h1>You’re on the list.</h1><p>Show this pass to your coordinator when you arrive.</p></div></div>
    <article className="digital-pass">
      <div className="pass-brand"><Brand compact /><span>VOLUNTEER PASS</span></div>
      <div className="pass-user"><span className="avatar large">{user.fullName?.[0]?.toUpperCase() || 'V'}</span><div><h2>{user.fullName}</h2><p>{roleNames[user.role]} · {booking.event.role}</p></div></div>
      <div className="pass-event"><strong>{booking.event.title}</strong><span>{booking.event.date} · {booking.shift.time}</span><span>{booking.station.name} · {booking.event.location}</span></div>
      <div className="qr-wrap">{image ? <img src={image} alt={`Check-in QR pass for ${user.fullName}`} /> : <span>Preparing secure pass…</span>}</div>
      <div className="pass-code"><span>PASS CODE</span><strong>{booking.qrCode}</strong></div>
      <div className="pass-checkin"><span className={`status-dot ${booking.checkedInAt ? 'checked-in' : ''}`} />{booking.checkedInAt ? `Checked in ${new Date(booking.checkedInAt).toLocaleString()}` : 'Ready for check-in'}</div>
    </article>
    {error && <p className="notice error" role="alert">{error}</p>}
    <p className="fine-print">This QR code is unique to your registration. Keep it private and show it only to your event coordinator.</p>
    <Button onClick={onShifts}>← Back to my shifts</Button>
  </div>;
}

function Scanner({ onScan, busy, result, error }) {
  const video = useRef(null);
  const callback = useRef(onScan);
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  callback.current = onScan;
  useEffect(() => {
    let active = true;
    let stream;
    let frame;
    async function start() {
      if (!('BarcodeDetector' in globalThis)) {
        setCameraError('QR scanning is not supported in this browser. Enter the pass code below.');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is unavailable. Enter the pass code below.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.current.srcObject = stream;
        const detector = new globalThis.BarcodeDetector({ formats: ['qr_code'] });
        const scan = async () => {
          if (!active) return;
          if (video.current?.readyState >= 2) {
            try {
              const codes = await detector.detect(video.current);
              if (codes[0]?.rawValue) {
                active = false;
                stream?.getTracks().forEach((track) => track.stop());
                callback.current(codes[0].rawValue);
                return;
              }
            } catch {
              setCameraError('The camera could not read this QR code. Enter its pass code below.');
            }
          }
          frame = requestAnimationFrame(scan);
        };
        video.current.onloadeddata = scan;
      } catch {
        setCameraError('Camera permission was denied or no camera is available. Enter the pass code below.');
      }
    }
    start();
    return () => {
      active = false;
      if (frame) cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);
  return <div className="page-stack">
    <div className="page-intro"><div><span className="eyebrow">EVENT TEAM</span><h1>Scan a volunteer pass.</h1><p>Check in a registered volunteer securely at the event.</p></div></div>
    <div className="scanner-frame"><video ref={video} autoPlay playsInline muted aria-label="Camera QR scanner" /><span className="scanner-guide" /><span className="scanner-caption">Position the QR code inside the frame</span></div>
    {cameraError && <p className="notice">{cameraError}</p>}
    <form className="manual-scan" onSubmit={(event) => { event.preventDefault(); onScan(manualCode); }}>
      <label>Or enter pass code<input autoComplete="off" value={manualCode} onChange={(event) => setManualCode(event.target.value)} placeholder="VC-…" /></label>
      <Button primary type="submit" disabled={busy || !manualCode.trim()}>{busy ? 'Checking…' : 'Check in volunteer'}</Button>
    </form>
    {error && <p className="notice error" role="alert">{error}</p>}
    {result && <div className="notice success" role="status"><strong>Volunteer checked in</strong><span>{result.volunteer} · {result.registration.event.title}</span><span>{result.registration.station.name} · {result.registration.shift.time}</span></div>}
  </div>;
}

function Admin({ user, onDataChanged, onScan }) {
  const [overview, setOverview] = useState(null);
  const [tab, setTab] = useState('overview');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [eventForm, setEventForm] = useState({ id: '', title: '', location: '', category: 'Community', date: '', schedule: '09:00–13:00', open: '10' });
  async function refresh() {
    try {
      setOverview(await api.adminOverview());
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }
  useEffect(() => { refresh(); }, []);
  async function approve(account, role) {
    setBusy(true); setError(''); setMessage('');
    try {
      await api.updateUserRole(account.id, role);
      setMessage(`${account.fullName} is now a ${roleNames[role]}.`);
      await refresh();
      onDataChanged();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }
  async function addEvent(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const created = await api.createEvent(eventForm);
      setMessage(`${created.event.title} has been added.`);
      setEventForm({ id: '', title: '', location: '', category: 'Community', date: '', schedule: '09:00–13:00', open: '10' });
      await refresh(); onDataChanged();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }
  return <div className="page-stack admin-page">
    <div className="page-intro"><div><span className="eyebrow">{roleNames[user.role]} WORKSPACE</span><h1>Community, in motion.</h1><p>Manage your events, team approvals, and check-ins.</p></div></div>
    {['coordinator', 'organizer', 'admin'].includes(user.role) && <Button onClick={onScan}>Open QR scanner</Button>}
    <div className="admin-stats">{[['Volunteers', overview?.stats.volunteers], ['Awaiting approval', overview?.stats.pending], ['Registrations', overview?.stats.registrations], ['Checked in', overview?.stats.checkedIn]].map(([label, count]) => <div className="stat-card" key={label}><span>{label}</span><strong>{count ?? '—'}</strong></div>)}</div>
    <div className="tab-row admin-tabs"><button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>Overview</button><button className={tab === 'people' ? 'active' : ''} onClick={() => setTab('people')}>People {overview?.stats.pending ? <span>{overview.stats.pending}</span> : null}</button><button className={tab === 'events' ? 'active' : ''} onClick={() => setTab('events')}>Events</button></div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {message && <p className="notice success" role="status">{message}</p>}
    {!overview && !error && <p className="loading-copy">Loading your workspace…</p>}
    {overview && tab === 'overview' && <section className="admin-panel"><div className="section-heading"><div><h2>Recent registrations</h2><p>Volunteer activity across your events.</p></div></div>
      {overview.registrations.length ? <div className="table-wrap"><table><thead><tr><th>Volunteer</th><th>Event</th><th>Shift</th><th>Status</th></tr></thead><tbody>{overview.registrations.slice().reverse().map((item) => <tr key={item.id}><td>{item.volunteer.fullName}</td><td>{item.event.title}</td><td>{item.shift.time}</td><td><span className={`tag ${item.checkedInAt ? 'tag-done' : ''}`}>{item.checkedInAt ? 'Checked in' : 'Confirmed'}</span></td></tr>)}</tbody></table></div> : <div className="empty-state compact-empty"><h3>No registrations yet</h3><p>New volunteer registrations will appear here.</p></div>}</section>}
    {overview && tab === 'people' && <section className="admin-panel"><div className="section-heading"><div><h2>People &amp; roles</h2><p>Approve team access and manage member roles.</p></div></div>
      <div className="people-list">{overview.users.map((account) => <article key={account.id} className="person-row"><span className="avatar">{account.fullName?.[0]?.toUpperCase() || 'V'}</span><div className="person-details"><strong>{account.fullName}</strong><span>{account.email} · {roleNames[account.role]}</span>{account.approvalStatus === 'pending' && <small>Requested: {roleNames[account.requestedRole]}</small>}</div>
        {account.approvalStatus === 'pending' ? <div className="person-actions"><Button primary disabled={busy} onClick={() => approve(account, account.requestedRole)}>Approve</Button><Button disabled={busy} onClick={() => approve(account, 'volunteer')}>Volunteer</Button></div> : account.role === 'admin' ? <span className="tag tag-done">{roleNames[account.role]}</span> : <select className="role-select" aria-label={`Role for ${account.fullName}`} value={account.role} disabled={busy} onChange={(event) => approve(account, event.target.value)}><option value="volunteer">Volunteer</option><option value="coordinator">Coordinator</option><option value="organizer">Organizer</option></select>}</article>)}</div>
    </section>}
    {overview && tab === 'events' && <section className="admin-panel"><div className="section-heading"><div><h2>Event management</h2><p>Publish a new opportunity for your community.</p></div></div>
      <div className="admin-event-list">{overview.events.map((event) => <div key={event.id} className="admin-event-row"><div><strong>{event.title}</strong><span>{event.date} · {event.location}</span></div><span className="tag">{event.open} open</span></div>)}</div>
      {['admin', 'organizer'].includes(user.role) && <form className="form-grid create-event-form" onSubmit={addEvent}>
        <h3>Add an event</h3>
        <div className="form-columns"><label>Event ID<input required pattern="[a-z0-9-]{2,48}" value={eventForm.id} onChange={(e) => setEventForm({ ...eventForm, id: e.target.value })} placeholder="park-cleanup" /></label><label>Event name<input required value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} placeholder="Community park clean-up" /></label></div>
        <div className="form-columns"><label>Location<input required value={eventForm.location} onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })} placeholder="Central Park, Almaty" /></label><label>Category<input value={eventForm.category} onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })} placeholder="Community" /></label></div>
        <div className="form-columns"><label>Date<input value={eventForm.date} onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })} placeholder="18 July 2027" /></label><label>Open places<input type="number" min="1" max="500" value={eventForm.open} onChange={(e) => setEventForm({ ...eventForm, open: e.target.value })} /></label></div>
        <Button primary type="submit" disabled={busy}>{busy ? 'Saving…' : 'Publish event'}</Button>
      </form>}
    </section>}
  </div>;
}

function Profile({ user, onLogout, busy, dark, onTheme }) {
  return <div className="page-stack profile-page">
    <section className="profile-settings">
      <div className="language-switch" role="group" aria-label="Language"><span>KZ</span><span>RU</span><span className="selected" aria-current="true">EN</span></div>
      <div className="appearance-switch" role="group" aria-label="Appearance">
        <Button className={!dark ? 'selected' : ''} onClick={() => onTheme(false)}>Light</Button>
        <Button className={dark ? 'selected' : ''} onClick={() => onTheme(true)}>Dark</Button>
      </div>
    </section>
    <section className="profile-card"><span className="avatar huge">{user.fullName?.[0]?.toUpperCase() || 'V'}</span><h2>{user.fullName}</h2><p>{user.email}</p><span className="tag tag-done">{roleNames[user.role]}</span>
      {user.approvalStatus === 'pending' && <p className="notice">Your {roleNames[user.requestedRole]?.toLowerCase()} access request is waiting for an administrator’s approval. You can volunteer in the meantime.</p>}
      <div className="profile-details"><span>Phone<strong>{user.phone || 'Not provided'}</strong></span><span>Emergency contact<strong>{user.emergencyContact || 'Not provided'}</strong></span><span>Member since<strong>{new Date(user.createdAt).toLocaleDateString()}</strong></span></div>
    </section>
    <Button className="logout-button" onClick={onLogout} disabled={busy}>{busy ? 'Signing out…' : 'Sign out'}</Button>
  </div>;
}

function App() {
  const [page, setPage] = useState('loading');
  const [authMode, setAuthMode] = useState('welcome');
  const [user, setUser] = useState(null);
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [selection, setSelection] = useState({ shiftIndex: 0, stationIndex: 0 });
  const [query, setQuery] = useState('');
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sosRequest, setSOSRequest] = useState(null);
  const [dark, setDark] = useState(localStorage.getItem('voluncrew-theme') === 'dark');
  const [scanResult, setScanResult] = useState(null);
  const [scanError, setScanError] = useState('');
  const heading = useRef(null);
  const bodyRef = useRef(null);

  async function refreshBookings() {
    const result = await api.registrations();
    setBookings(result.registrations);
    return result.registrations;
  }
  async function refreshEvents() {
    const result = await api.events();
    setEvents(result.events);
  }
  async function completeSignIn(account) {
    setUser(account);
    setError('');
    await Promise.all([refreshBookings(), refreshEvents()]);
    setPage(account.role === 'admin' || account.role === 'organizer' ? 'admin' : 'events');
  }
  useEffect(() => {
    let active = true;
    Promise.all([api.setup(), api.events(), api.me()])
      .then(async ([setup, eventResult, me]) => {
        if (!active) return;
        setSetupNeeded(setup.needsAdmin);
        setEvents(eventResult.events);
        if (me.user) {
          setUser(me.user);
          const result = await api.registrations();
          if (!active) return;
          setBookings(result.registrations);
          setPage(me.user.role === 'admin' || me.user.role === 'organizer' ? 'admin' : 'events');
        } else {
          setAuthMode('welcome');
          setPage('welcome');
        }
      })
      .catch((requestError) => { if (active) { setError(requestError.message); setPage('welcome'); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('voluncrew-theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    if (page !== 'loading') requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  }, [page]);

  const navigate = (next) => {
    setPage(next);
    setError('');
    setNotice('');
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };
  const event = events.find((item) => item.id === selectedEvent);
  const currentBooking = selectedBooking || bookings[0] || null;
  const canScan = ['coordinator', 'organizer', 'admin'].includes(user?.role);
  const canAdmin = ['organizer', 'admin'].includes(user?.role);
  const pageTitles = {
    events: user ? `Hello, ${user.fullName.split(' ')[0]}!` : 'Events',
    details: 'Event details',
    registration: 'Choose a shift',
    confirmation: 'Registration success',
    shifts: 'My shifts',
    pass: 'Digital QR pass',
    map: 'Venue map',
    scan: 'QR scanner',
    sos: 'Emergency SOS',
    'sos-confirmation': 'Assistance requested',
    'sos-inbox': 'Urgent requests',
    admin: user?.role === 'coordinator' ? 'Coordinator dashboard' : 'Dashboard',
    profile: 'My profile',
  };

  function openEvent(id) {
    setSelectedEvent(id);
    setSelection({ shiftIndex: 0, stationIndex: 0 });
    navigate('details');
  }
  async function confirmRegistration() {
    if (!event) return;
    setBusy(true); setError('');
    try {
      const result = await api.registerForEvent({ eventId: event.id, ...selection });
      setSelectedBooking(result.registration);
      await Promise.all([refreshBookings(), refreshEvents()]);
      setNotice('Your spot is confirmed. Your personal QR pass is ready.');
      navigate('confirmation');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true);
    try {
      await api.logout();
      setUser(null); setBookings([]); setPage('welcome'); setAuthMode('welcome');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }
  async function onScan(code) {
    setBusy(true); setScanError(''); setScanResult(null);
    try {
      const result = await api.checkIn(code);
      setScanResult({ registration: result.registration, volunteer: result.volunteer });
    } catch (requestError) { setScanError(requestError.message); }
    finally { setBusy(false); }
  }
  async function submitSOS(body) {
    setBusy(true);
    setError('');
    try {
      const result = await api.createSOSRequest(body);
      setSOSRequest(result.request);
      navigate('sos-confirmation');
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? 'The SOS request could not be sent. Check your connection and try again.'
        : requestError.message);
    } finally {
      setBusy(false);
    }
  }
  const activePage = { details: 'events', registration: 'events', confirmation: 'shifts', 'sos-confirmation': 'shifts', sos: 'shifts', 'sos-inbox': 'admin', pass: 'pass', map: 'map', admin: 'admin', scan: 'scan', profile: 'profile' }[page] || page;
  const navigation = user?.role === 'coordinator'
    ? [
      { id: 'events', icon: 'calendar', label: 'Events' },
      { id: 'scan', icon: 'qr', label: 'QR scanner', show: canScan },
      { id: 'shifts', icon: 'bag', label: 'My shifts' },
      { id: 'map', icon: 'map', label: 'Map' },
      { id: 'profile', icon: 'person', label: 'Profile' },
    ]
    : canAdmin
      ? [
        { id: 'events', icon: 'calendar', label: 'Events' },
        { id: 'map', icon: 'map', label: 'Locations' },
        { id: 'admin', icon: 'groups', label: 'Volunteers' },
        { id: 'pass', icon: 'document', label: 'QR pass' },
        { id: 'profile', icon: 'person', label: 'Profile' },
      ]
      : [
        { id: 'events', icon: 'calendar', label: 'Events' },
        { id: 'shifts', icon: 'bag', label: 'My shifts' },
        { id: 'pass', icon: 'qr', label: 'QR pass' },
        { id: 'map', icon: 'map', label: 'Map' },
        { id: 'profile', icon: 'person', label: 'Profile' },
      ];

  if (page === 'loading') return <div className="loading-screen"><Brand /><span>Preparing your community…</span></div>;
  if (!user || page === 'welcome') return <div className={`app-root ${dark ? 'theme-dark' : ''}`}><Welcome needsAdmin={setupNeeded} authMode={authMode} onMode={setAuthMode} onComplete={completeSignIn} onError={setError} error={error} dark={dark} onTheme={() => setDark(!dark)} /></div>;
  return <div className={`app-root ${dark ? 'theme-dark' : ''}`}>
    <Header
      title={pageTitles[page] || 'VolunCrew'}
      role={user.role}
      onNotifications={() => setNotice('You’re all caught up. There are no new notifications.')}
      onUrgent={() => navigate(canScan ? 'sos-inbox' : 'sos')}
    />
    {notice && <div className="global-notice notice success" role="status">{notice}</div>}
    <main className="app-content" ref={bodyRef}>
      {page === 'events' && <Events events={events} bookings={bookings} query={query} setQuery={setQuery} openEvent={openEvent} openShifts={() => navigate('shifts')} user={user} />}
      {page === 'details' && event && <EventDetails event={event} back={() => navigate('events')} apply={() => navigate('registration')} />}
      {page === 'registration' && event && <Registration event={event} selection={selection} setSelection={setSelection} back={() => navigate('details')} confirm={confirmRegistration} busy={busy} />}
      {page === 'confirmation' && currentBooking && <div className="page-stack confirmation-page"><span className="success-icon">✓</span><span className="eyebrow">REGISTRATION CONFIRMED</span><h1>Thank you for showing up.</h1><p className="lead">Your time makes a difference. Your shift details and pass are ready.</p><article className="shift-card"><span className="tag tag-done">Confirmed</span><h2>{currentBooking.event.title}</h2><p>{currentBooking.event.date} · {currentBooking.shift.time} · {currentBooking.shift.hours} hours</p><p>{currentBooking.station.name} · Arrive by {currentBooking.shift.arrival}</p></article><Button primary onClick={() => navigate('pass')}>Open my QR pass</Button><Button onClick={() => navigate('shifts')}>View all my shifts</Button></div>}
      {page === 'shifts' && <Shifts bookings={bookings} onPass={(booking) => { setSelectedBooking(booking); navigate('pass'); }} onMap={(booking) => { setSelectedBooking(booking); navigate('map'); }} onBrowse={() => navigate('events')} />}
      {page === 'pass' && <PassPage booking={currentBooking} user={user} onShifts={() => navigate('shifts')} />}
      {page === 'map' && <div className="page-stack"><div className="page-intro"><div><span className="eyebrow">GETTING THERE</span><h1>Your event map.</h1><p>Find your station and meet your team.</p></div></div><VenueMap booking={currentBooking} /></div>}
      {page === 'scan' && canScan && <Scanner onScan={onScan} busy={busy} result={scanResult} error={scanError} />}
      {page === 'sos' && <SOSForm booking={currentBooking} busy={busy} error={error} onSubmit={submitSOS} />}
      {page === 'sos-confirmation' && <SOSConfirmation request={sosRequest} onReturn={() => navigate(bookings.length ? 'shifts' : 'events')} returnLabel={bookings.length ? 'Return to my shift' : 'Return to events'} />}
      {page === 'sos-inbox' && canScan && <SOSInbox />}
      {page === 'admin' && canAdmin && <Admin user={user} onDataChanged={() => { refreshEvents(); refreshBookings(); }} onScan={() => navigate('scan')} />}
      {page === 'profile' && <Profile user={user} onLogout={logout} busy={busy} dark={dark} onTheme={setDark} />}
      {error && !['scan', 'admin', 'sos', 'sos-inbox'].includes(page) && <p className="notice error global-error" role="alert">{error}</p>}
      {page === 'details' && !event && <div className="empty-state"><h3>Event not found</h3><Button onClick={() => navigate('events')}>Back to events</Button></div>}
    </main>
    <nav className="bottom-nav" aria-label="Main navigation">
      {navigation.filter((item) => item.show !== false).map((item) => <button key={item.id} className={activePage === item.id ? 'active' : ''} aria-label={item.label} aria-current={activePage === item.id ? 'page' : undefined} onClick={() => { setSelectedBooking(null); navigate(item.id); }}><Icon name={item.icon} /><span className="nav-label">{item.label}</span></button>)}
    </nav>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
