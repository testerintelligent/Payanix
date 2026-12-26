# Payanix

Web application for training, hiring, PRISM and Agal (mock interview) records.

- `front-end` - React + TypeScript app
- `back-end` - Node.js + Express API, with MongoDB
- `collections` - Postman collection, run with Newman

## Run locally

Needs Node.js 20.19 or later and MongoDB on `localhost:27017`.

```sh
cd back-end && npm install && npm run dev     # API on http://localhost:5002
cd front-end && npm install && npm start      # app on http://localhost:3000
```

API documentation: http://localhost:5002/api-docs

## Run with Docker

```sh
DEMO_LOGIN_PASSWORD='a-strong-password' docker compose up --build -d
```

The app is then on port 8002 and the API on port 5002. `DEMO_LOGIN_PASSWORD` sets the
password of the demo Admin account; always set it on a server.

## Roles

| Role | Can do |
| --- | --- |
| User | Enter data in the granted tiles; see the feedback word clouds, filtered by project and person |
| Manager | The same, and view all records of the granted tiles |
| Admin | Everything, including editing and deleting records and User Access |
