async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || `Request failed (${response.status})`);
  }
  return result;
}

const json = (body) => JSON.stringify(body);

export const api = {
  setup: () => request('/setup/status'),
  setupAdmin: (body) => request('/setup/admin', { method: 'POST', body: json(body) }),
  me: () => request('/auth/me'),
  login: (body) => request('/auth/login', { method: 'POST', body: json(body) }),
  register: (body) => request('/auth/register', { method: 'POST', body: json(body) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  events: () => request('/events'),
  registrations: () => request('/registrations'),
  registerForEvent: (body) => request('/registrations', { method: 'POST', body: json(body) }),
  createSOSRequest: (body) => request('/sos/requests', { method: 'POST', body: json(body) }),
  sosRequests: () => request('/sos/requests'),
  sosRequest: (id) => request(`/sos/requests/${encodeURIComponent(id)}`),
  adminOverview: () => request('/admin/overview'),
  updateUserRole: (id, role) => request(`/admin/users/${encodeURIComponent(id)}/role`, {
    method: 'PATCH',
    body: json({ role }),
  }),
  createEvent: (body) => request('/admin/events', { method: 'POST', body: json(body) }),
  checkIn: (code) => request('/check-in', { method: 'POST', body: json({ code }) }),
  certificateApprovals: () => request('/coordinator/approvals'),
  approveCertificate: (id) => request(`/coordinator/approvals/${encodeURIComponent(id)}`, { method: 'PATCH' }),
};
