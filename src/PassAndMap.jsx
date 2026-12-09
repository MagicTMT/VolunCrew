import React, { useState } from 'react';

const passRows = [
  '111111101010011111111',
  '110010100101001010011',
  '101111110010101111101',
  '111110101001011011101',
  '101110110100101011111',
  '100101101010011100101',
  '111111100101001111111',
  '101001010010100101001',
  '010100101001010010100',
  '001010010100101001010',
  '100101001010010100101',
  '010010100101001010010',
  '101001010010100101001',
  '010100101001010010100',
  '111111110100101001010',
  '100101101010010100101',
  '111110100101001010010',
  '101111110010100101001',
  '111110101001010010100',
  '101010110100101001010',
  '111111101010010100101',
];

export function Pass({ booking, openShifts }) {
  return <>
    {booking ? <>
      <section className="card" aria-label="Demo volunteer pass">
        <h3 className="card-title">Amina Sarsen&nbsp; VC-00482</h3>
        <p className="card-detail">{booking.event.title}<br />{booking.event.role} {booking.station.name}</p>
        <svg className="qr-matrix" viewBox="0 0 21 21" width="210" height="210" shapeRendering="crispEdges" role="img" aria-label="Demo QR matrix">
          <rect width="21" height="21" fill="white" />
          {passRows.flatMap((row, y) => Array.from(row, (pixel, x) => pixel === '1' &&
            <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />))}
        </svg>
        <p className="card-note">Demo pass</p>
      </section>
      <p className="status">Check-in: Not yet Check-out: Not yet</p>
      <p className="fine-print">Show this pass to your coordinator. Keep screen brightness high. The demo matrix is not a valid entry credential.</p>
    </> : <p>Register for a shift to see your pass details.</p>}
    <button type="button" className="action" onClick={openShifts}>Back to my shift</button>
  </>;
}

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

  if (booking?.id === 'riverside') {
    const location = encodeURIComponent('Esentai River, Almaty, Kazakhstan');
    return <>
      <p className="status">{station} Assigned station</p>
      <p>{booking.event.location}, Almaty</p>
      <a className="action" href={`https://www.google.com/maps/search/?api=1&query=${location}`} target="_blank" rel="noreferrer">Open location in maps</a>
    </>;
  }

  const zones = zoomed ? venue.filter(([label]) => label === 'ENTRY A' || label === stationLabel || label === 'M Medical') : venue;
  return <>
    <p className="status">Venue map Updated 18 Jul, 08:00</p>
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
