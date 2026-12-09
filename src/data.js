export const events = {
  festival: {
    title: 'Almaty Summer Festival',
    shortName: 'Summer Festival',
    day: '18',
    date: '18 July 2026',
    schedule: '09:00–22:00',
    location: 'Central Park, Almaty',
    category: 'Festival',
    open: 12,
    duration: '4–8 hours',
    description: 'Help welcome festival guests and make the venue safe and easy to navigate.',
    role: 'Gate assistant',
    duties: 'Check tickets, guide queues, and welcome guests.',
    shifts: [
      { name: 'Morning', time: '09:00–13:00', arrival: '08:45', hours: 4 },
      { name: 'Afternoon', time: '13:00–17:00', arrival: '12:45', hours: 4 },
    ],
    stations: [{ name: 'Gate A', places: 4 }, { name: 'Info Desk', places: 2 }],
  },
  riverside: {
    title: 'Riverside Clean-up',
    shortName: 'Riverside Clean-up',
    day: '25',
    date: '25 July 2026',
    schedule: '09:00–12:00',
    location: 'Esentai River',
    category: 'Environment',
    open: 8,
    duration: '3 hours',
    description: 'Join other volunteers to collect and sort litter along the Esentai River.',
    role: 'Clean-up volunteer',
    duties: 'Collect litter, sort recyclables, and keep pathways clear.',
    shifts: [{ name: 'Morning', time: '09:00–12:00', arrival: '08:45', hours: 3 }],
    stations: [{ name: 'Meeting point', places: 8 }],
  },
};

const storageKey = 'voluncrew-registrations-v1';

export function loadRegistrations() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return Object.entries(saved ?? {}).reduce((registrations, [id, selection]) => {
      const event = Object.hasOwn(events, id) && events[id];
      if (event && event.shifts[selection?.shift] && event.stations[selection?.station]) {
        registrations[id] = selection;
      }
      return registrations;
    }, {});
  } catch {
    return {};
  }
}

export function saveRegistrations(registrations) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(registrations));
    return true;
  } catch {
    return false;
  }
}
