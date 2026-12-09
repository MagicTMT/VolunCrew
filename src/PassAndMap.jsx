import React, { useState } from 'react';

const venue = [
  ['ENTRY A', ''], ['EXIT B', ''],
  ['A Gate A', ''], ['M Medical', 'Main walkway'],
  ['Seating', 'Blocks 1–4'], ['Main Stage', ''],
  ['Info /', 'Lost & found'], ['Break room', ''],
];

export function VenueMap({ booking }) {
  const [zoomed, setZoomed] = useState(false);
  const station = booking?.station.name ?? 'Gate A';
  const stationLabel = station === 'Info Desk' ? 'Info /' : 'A Gate A';

  if (booking?.eventId === 'riverside') {
    const location = encodeURIComponent(`${booking.event.location}, Almaty, Kazakhstan`);
    return <>
      <p className="status">{station} Assigned station</p>
      <p>{booking.event.location}, Almaty</p>
      <a className="action" href={`https://www.google.com/maps/search/?api=1&query=${location}`} target="_blank" rel="noreferrer">Open location in maps</a>
    </>;
  }

  const zones = zoomed ? venue.filter(([label]) => label === 'ENTRY A' || label === stationLabel || label === 'M Medical') : venue;
  return <>
    <p className="status">Central Park event plan</p>
    <p className="fine-print">Central Park Schematic, not to scale</p>
    <div className="venue" aria-label="Central Park venue schematic">
      {zones.map(([label, detail]) => <div key={label} className={label === stationLabel ? 'assigned' : ''}>
        {label}{(detail || label === stationLabel) && <><br />{label === stationLabel ? 'Your station' : detail}</>}
      </div>)}
    </div>
    <p className="status">{station} Assigned station</p>
    <button type="button" className="action" aria-pressed={zoomed} onClick={() => setZoomed(true)}>Zoom in (+) View {station}</button>
    <button type="button" className="action" aria-pressed={!zoomed} onClick={() => setZoomed(false)}>Zoom out (−) Full venue</button>
    <p className="fine-print">Start from Entry A and follow the main walkway.</p>
  </>;
}
