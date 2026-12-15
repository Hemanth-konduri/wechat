# WeChat

Real-time chat application built with:

- **Frontend (`client`)**: React, TypeScript, Vite, Tailwind CSS, Socket.IO Client
- **Backend (`server`)**: Node.js, Express, Socket.IO, TypeScript

## Getting Started

### 1. Start the backend

```bash
cd server
npm install
npm run dev
```

The server runs on `http://localhost:5000` by default (see `server/.env.example`).

### 2. Start the frontend

```bash
cd client
npm install
npm run dev
```

The client runs on `http://localhost:5173` and proxies `/api` and `/socket.io` requests to `http://localhost:5000`.
