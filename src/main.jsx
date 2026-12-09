import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import { events, loadRegistrations, saveRegistrations } from './data';
import { Pass, VenueMap } from './PassAndMap';
import './styles.css';

const defaultFilters = { date: '18', category: '', availability: 'open' };
const pages = {
  events: 'Hello, Amina',
  details: 'Event details',
  registration: 'Shift and station',
  confirmation: 'You are registered',
  shifts: 'My shifts',
  pass: 'Digital QR pass',
  map: 'Venue map',
};

const navItems = [
  ['Events', 'd854d.svg', 'f1c85.svg'],
  ['My Shifts', 'c8455.svg', '9da55.svg'],
  ['QR Pass', '62475.svg', '87f29.svg'],
  ['Map', 'ab6e9.svg', '17b86.svg'],
  ['Profile', '7c2ca.svg', '54d4c.svg'],
];

function Action({ children, primary, shaded, className = '', ...props }) {
  return <button type="button" className={`action ${primary ? 'primary' : ''} ${shaded ? 'shaded' : ''} ${className}`} {...props}>{children}</button>;
}

function Card({ title, detail, note, className = '', onClick }) {
  const content = <><span className="card-title">{title}</span><span className="card-detail">{detail}</span>{note && <span className="card-note">{note}</span>}</>;
  if (onClick) return <button type="button" className={`card ${className}`} onClick={onClick}>{content}</button>;
  return <div className={`card ${className}`}>{content}</div>;
}

function Dialog({ title, children, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="dialog-title">
      <div className="dialog-content">
        <h2 id="dialog-title">{title}</h2>
        {children}
        <Action onClick={() => dialog.current.close()}>Close</Action>
      </div>
    </dialog>
  );
}

function FilterDialog({ kind, filters, onClose, onApply }) {
  const [draft, setDraft] = useState(filters);
  return (
    <Dialog title={kind === 'date' ? 'Date and location' : 'Category and availability'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onApply(draft); }}>
        {kind === 'date' ? <>
          <label>Date<select value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })}>
            <option value="">All dates</option><option value="18">18 July</option><option value="25">25 July</option>
          </select></label>
          <label>Location<select defaultValue="Almaty"><option>Almaty</option></select></label>
        </> : <>
          <label>Category<select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
            <option value="">All</option><option>Festival</option><option>Environment</option>
          </select></label>
          <label>Availability<select value={draft.availability} onChange={(e) => setDraft({ ...draft, availability: e.target.value })}>
            <option value="open">Open</option><option value="all">All</option>
          </select></label>
        </>}
        <button className="action primary" type="submit">Apply filters</button>
      </form>
    </Dialog>
  );
}

function EventList({ query, setQuery, filters, setFilters, openEvent, onFilter, upcoming, openShifts }) {
  const search = query.trim().toLowerCase();
  const matching = Object.entries(events).filter(([, event]) =>
    `${event.title} ${event.location}`.toLowerCase().includes(search) &&
    (!filters.date || event.day === filters.date) &&
    (!filters.category || event.category === filters.category) &&
    (filters.availability !== 'open' || event.open > 0)
  );
  return <>
    <Card title="Your next shift" detail={`${upcoming.event.shortName} ${upcoming.event.day} Jul ${upcoming.shift.time}`} note="Your next shift" className="next-shift" onClick={openShifts} />
    <input type="search" aria-label="Search events or locations" placeholder="Search events or locations" value={query} onChange={(e) => setQuery(e.target.value)} />
    <p className="filter-label">Filter events</p>
    <Action onClick={() => onFilter('date')}>Date {filters.date ? `${filters.date} Jul` : 'All'} | Location Almaty</Action>
    <Action onClick={() => onFilter('category')}>Category {filters.category || 'All'} | Availability {filters.availability === 'open' ? 'Open' : 'All'}</Action>
    <h2>Upcoming events</h2>
    {matching.length === 0 && <>
      <p role="status">No events match your search and filters.</p>
      <Action onClick={() => { setQuery(''); setFilters({ ...defaultFilters, date: '' }); }}>Clear search and filters</Action>
    </>}
    {matching.map(([id, event]) => <React.Fragment key={id}>
      <Card title={event.title} detail={`${event.day} Jul 2026 ${event.location}`} note={`${event.open} positions open ${event.duration}`} onClick={() => openEvent(id)} />
      {id === 'festival' && <Action primary onClick={() => openEvent(id)}>Register for Summer Festival</Action>}
    </React.Fragment>)}
  </>;
}

function EventDetails({ event, isFestival, back, apply, openSchedule }) {
  return <>
    <Action onClick={back}>Back to events</Action>
    {isFestival && <img className="event-photo" src="/assets/e55b4.png" alt="Festival attendees in front of the outdoor stage" width="1280" height="854" />}
    <h2 className="large-title">{event.title}</h2>
    <p>{event.date} {event.schedule}<br />{event.location}</p>
    <p>{event.description}</p>
    <Action primary onClick={apply}>Apply now</Action>
    <h2>Positions &amp; responsibilities</h2>
    <Card title={`${event.role} ${event.open} places`} detail={event.duties} />
    {isFestival && <>
      <p>Requirements: age 18+, comfortable standing, basic safety briefing. Wear closed shoes; bring water.</p>
      <p>Stations: Gate A, Info Desk, Main Stage. Accessible routes and seated duties are available.</p>
      <Card title="Organizer Almaty Community Events" detail="Contact: events@voluncrew.example" />
    </>}
    <Action onClick={openSchedule}>View {isFestival ? 'festival' : 'event'} schedule</Action>
  </>;
}

function Registration({ event, selection, setSelection, back, confirm }) {
  const shift = event.shifts[selection.shift];
  const station = event.stations[selection.station];
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); confirm(); }}>
    <Action onClick={back}>Back to event</Action>
    <fieldset className="stack">
      <legend>1. Choose a shift</legend>
      {event.shifts.map((option, index) => (
        <label key={option.name} className="card choice">
          <input type="radio" name="shift" value={index} checked={selection.shift === index} onChange={() => setSelection({ ...selection, shift: index })} />
          <span className="card-title">{option.name} {option.time}</span>
          <span className="card-detail">{event.day} July Estimated {option.hours} volunteering hours</span>
          <span className="card-note">{event.open / event.shifts.length} places available{selection.shift === index ? ' Selected' : ''}</span>
        </label>
      ))}
    </fieldset>
    <fieldset className="stack">
      <legend>2. Choose your station</legend>
      {event.stations.map((option, index) => (
        <label key={option.name} className="action station choice">
          <input type="radio" name="station" value={index} checked={selection.station === index} onChange={() => setSelection({ ...selection, station: index })} />
          <img width="13" height="13" src="/assets/9be86.svg" alt="" />
          <span>{option.name} {option.places} places available</span>
        </label>
      ))}
    </fieldset>
    <p className="status selection" aria-live="polite">Selection: {shift.name} {station.name} {shift.hours} hours</p>
    <p className="fine-print">Arrive 15 minutes before your shift. Your coordinator is assigned after registration.</p>
    <button type="submit" className="action primary">Confirm registration</button>
  </form>;
}

function Confirmation({ booking, openShifts, openPass, persistError }) {
  const { event, shift, station } = booking;
  return <>
    <p className="status" role="status">Success Registration confirmed</p>
    <h2 className="large-title">Thank you for joining, Amina.</h2>
    <Card className="selected-surface" title={event.title} detail={`${event.day} July ${shift.time} ${shift.hours} hours`} />
    <Card className="selected-surface" title="Daniyar Karim Coordinator" detail={`${station.name} +7 701 555 0123`} note="Your contact for shift support" />
    <p>Meet at {station.name} by {shift.arrival}. Your pass and map are available in the app.</p>
    {persistError && <p role="alert">This browser couldn't save your registration for future visits.</p>}
    <Action primary onClick={openShifts}>View my shift</Action>
    <Action onClick={openPass}>Open QR pass</Action>
  </>;
}

function Shifts({ bookings, openDialog, browse }) {
  const [tab, setTab] = useState('upcoming');
  return <>
    <div className="split" aria-label="Shift status">
      <Action primary={tab === 'upcoming'} aria-pressed={tab === 'upcoming'} onClick={() => setTab('upcoming')}>Upcoming</Action>
      <Action primary={tab === 'completed'} aria-pressed={tab === 'completed'} onClick={() => setTab('completed')}>Completed</Action>
    </div>
    {tab === 'completed' ? <p role="status">Your completed shifts will appear here.</p> :
      bookings.length ? bookings.map(({ id, event, shift, station }) => <section key={id} className="stack" aria-label={event.title}>
        <p className="status">Confirmed Not checked in</p>
        <Card className="selected-surface" title={event.title} detail={`${event.day} Jul ${shift.time} ${shift.hours} hours`} />
        <Action onClick={() => openDialog('pass', id)}>Open QR pass</Action>
        <Action onClick={() => openDialog('map', id)}>Navigate to {station.name}</Action>
        <h3>Coordinator</h3>
        <p>Daniyar Karim&nbsp; +7 701 555 0123</p>
        <a className="action" href="tel:+77015550123">Contact coordinator</a>
        <h3>Instructions &amp; duty checklist</h3>
        <p>Read the safety briefing. Arrive at {station.name} by {shift.arrival}. Check in with your QR pass. {event.duties}</p>
      </section>) : <><p role="status">You have no registered shifts yet.</p><Action onClick={browse}>Browse events</Action></>}
  </>;
}

function makeBooking(id, selection) {
  const event = events[id];
  return { id, event, shift: event.shifts[selection.shift], station: event.stations[selection.station] };
}

function App() {
  const [page, setPage] = useState('events');
  const [eventId, setEventId] = useState('festival');
  const [selection, setSelection] = useState({ shift: 0, station: 0 });
  const [registrations, setRegistrations] = useState(loadRegistrations);
  const [persistError, setPersistError] = useState(false);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(defaultFilters);
  const [dialog, setDialog] = useState(null);
  const [supportEvent, setSupportEvent] = useState(null);
  const main = useRef(null);
  const heading = useRef(null);

  const event = events[eventId];
  const bookings = Object.keys(events).filter((id) => registrations[id]).map((id) => makeBooking(id, registrations[id]));
  const upcoming = bookings[0] ?? makeBooking('festival', { shift: 0, station: 0 });
  const supportBooking = bookings.find(({ id }) => id === supportEvent) ?? bookings[0];

  function navigate(next) {
    if (page === next) return;
    setPage(next);
    main.current.scrollTop = 0;
    requestAnimationFrame(() => heading.current.focus({ preventScroll: true }));
  }

  function openEvent(id) {
    setEventId(id);
    setSelection(registrations[id] ?? { shift: 0, station: 0 });
    navigate('details');
  }

  function confirm() {
    const next = { ...registrations, [eventId]: selection };
    setRegistrations(next);
    setPersistError(!saveRegistrations(next));
    navigate('confirmation');
  }

  function openDialog(kind, id) {
    if (kind === 'pass' || kind === 'map') {
      setSupportEvent(id ?? null);
      navigate(kind);
    } else {
      setDialog({ kind, id });
    }
  }

  const closeDialog = () => setDialog(null);
  const navActions = [() => navigate('events'), () => navigate('shifts'), () => openDialog('pass'),
    () => openDialog('map'), () => openDialog('profile')];
  const activeNav = { shifts: 1, pass: 2, map: 3 }[page] ?? 0;

  return (
    <div className="app">
      <header className="top">
        <h1 ref={heading} tabIndex={-1}>{pages[page]}</h1>
        <div className={`split toolbar ${['details', 'confirmation', 'map'].includes(page) ? 'toolbar-even' : ''}`}>
          <Action shaded onClick={() => openDialog('notifications')}>Notifications</Action>
          {page !== 'pass' && <Action onClick={() => openDialog('sos')}>SOS</Action>}
        </div>
      </header>
      <main ref={main} className="screen stack">
        {page === 'events' && <EventList query={query} setQuery={setQuery} filters={filters} setFilters={setFilters} openEvent={openEvent} onFilter={openDialog} upcoming={upcoming} openShifts={() => bookings.length ? navigate('shifts') : openEvent('festival')} />}
        {page === 'details' && <EventDetails event={event} isFestival={eventId === 'festival'} back={() => navigate('events')} apply={() => navigate('registration')} openSchedule={() => openDialog('schedule')} />}
        {page === 'registration' && <Registration event={event} selection={selection} setSelection={setSelection} back={() => navigate('details')} confirm={confirm} />}
        {page === 'confirmation' && <Confirmation booking={makeBooking(eventId, registrations[eventId])} openShifts={() => navigate('shifts')} openPass={() => openDialog('pass', eventId)} persistError={persistError} />}
        {page === 'pass' && <Pass booking={supportBooking} openShifts={() => navigate('shifts')} />}
        {page === 'map' && <VenueMap booking={supportBooking} />}
        {page === 'shifts' && <Shifts bookings={bookings} browse={() => navigate('events')} openDialog={openDialog} />}
      </main>
      <nav className="bottom-nav" aria-label="Volunteer navigation">
        {navItems.map(([label, icon, shiftsIcon], index) =>
          <button type="button" key={label} aria-current={index === activeNav ? 'page' : undefined} onClick={navActions[index]}>
            <img src={`/assets/${page === 'shifts' ? shiftsIcon : icon}`} width="24" height="24" alt="" /><span>{label}</span>
          </button>
        )}
      </nav>
      {dialog && (dialog.kind === 'date' || dialog.kind === 'category') &&
        <FilterDialog kind={dialog.kind} filters={filters} onClose={closeDialog} onApply={(next) => { setFilters(next); closeDialog(); }} />}
      {dialog?.kind === 'schedule' && <Dialog title="Event schedule" onClose={closeDialog}>
        <p>{event.date} {event.schedule}</p>
        <ul>{event.shifts.map((shift) => <li key={shift.name}>{shift.name} volunteer shift {shift.time}</li>)}</ul>
      </Dialog>}
      {dialog?.kind === 'notifications' && <Dialog title="Notifications" onClose={closeDialog}>
        {bookings.length ? bookings.map(({ id, event }) => <p key={id}>Registration confirmed for {event.title}.</p>) : <p>You have no new notifications.</p>}
      </Dialog>}
      {dialog?.kind === 'sos' && <Dialog title="SOS" onClose={closeDialog}><p>Emergency dispatch is unavailable in this demo.</p></Dialog>}
      {dialog?.kind === 'profile' && <Dialog title="Profile" onClose={closeDialog}><p>Amina · Volunteer</p></Dialog>}

    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
