# VolunCrew

Volunteer event platform based on the supplied VolunCrew UX/UI reference. The app includes account registration, role approvals, event sign-up, persistent QR passes, staff check-in, and an admin dashboard.

## Run locally

Requires Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

The development command starts the Vite website and the Node API. The API persists accounts, events, sessions, and registrations in `data/voluncrew.json`; set `VOLUNCREW_DATA_FILE` to change the database location.

On first visit, create the workspace administrator. Volunteers can register directly; coordinator and organizer requests need admin approval. Admins can manage roles and events, while approved coordinators, organizers, and admins can scan volunteer passes for check-in.

Volunteers can submit medical or security SOS requests with their assigned station or a manually entered location. Requests are saved in the event team’s urgent requests inbox; the app does not contact emergency services. In immediate danger, call 112 or ask event staff for help.

QR check-in uses `BarcodeDetector` when the browser supports it and provides a manual code entry fallback. Camera access requires localhost or HTTPS.

Run `npm run build` to create the production website in `dist/`. `npm start` serves the production build and API on port 3001 after building. Set `API_PORT` to change the port.

## Run with Docker

Build and run the production image with persistent application data:

```sh
docker build -t voluncrew .

docker volume create voluncrew-data
docker run --name voluncrew -p 3001:3001 --mount source=voluncrew-data,target=/app/data voluncrew
```

Open `http://localhost:3001` and create the workspace administrator on first visit. The named volume preserves accounts, registrations, SOS requests, and events when the container is replaced. The image enables secure session cookies; use HTTPS when accessing it outside localhost or behind a public domain.

Passwords are stored as scrypt hashes and sessions use HTTP-only cookies. Configure HTTPS and appropriate operational controls before exposing this starter app publicly; it is not a substitute for a production security review.
