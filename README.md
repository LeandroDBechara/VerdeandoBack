# Verdeando API

REST API for **Verdeando**, a recycling ecosystem where users trade recyclable waste for points and redeem them for rewards. It serves the [mobile app](https://github.com/LeandroDBechara/VerdeandoApp) and the [Unity game](https://github.com/LeandroDBechara/VerdeandoTheGame).

**Stack:** NestJS 11 · TypeScript · Prisma 6 · PostgreSQL · Passport JWT · Supabase Storage · Swagger

## How an exchange works

```mermaid
sequenceDiagram
    actor User
    participant API
    actor Collaborator
    User->>API: Create exchange (materials, weights, optional event code)
    API-->>User: Pending exchange + signed token valid for 7 days
    User->>Collaborator: Shows the token as a QR code at the recycling point
    Collaborator->>API: Confirm exchange with the scanned token
    API->>API: Check token, recycling point and event rules
    API-->>User: Exchange completed, points credited
```

Points depend on the material and its weight. An active event can multiply them, and can be limited to certain recycling points.

## Features

- **Authentication and roles:** registration, login and password recovery by email, with bcrypt hashing, JWT and three roles (`USUARIO`, `COLABORADOR`, `ADMIN`).
- **Recycling points:** managed by collaborators, with location, opening hours and accepted materials.
- **Rewards:** a catalog with stock control, redeemed with points.
- **Events:** time-limited campaigns with codes and point multipliers. A daily scheduled job retires expired ones.
- **Statistics:** user rankings, most recycled materials, most redeemed rewards and busiest recycling points, plus an HTML dashboard at `/dashboard`.
- **News:** environmental articles with favorites and view counts.
- **Game saves:** cloud storage of the Unity game's progress.

## API modules

Interactive Swagger documentation is served at the root URL (`/`).

| Route | Purpose |
|---|---|
| `/auth` | Register, log in, recover and reset password |
| `/usuarios` | Users, collaborators and game saves |
| `/residuos` | Recyclable materials and their point values |
| `/puntos-verdes` | Recycling points |
| `/intercambios` | Waste-for-points exchanges |
| `/recompensas` | Rewards and redemptions |
| `/eventos` | Events and multipliers |
| `/estadisticas` | Rankings and statistics |
| `/news`, `/newsletter` | Stored news and articles from NewsAPI |

Route and field names are in Spanish, the language of the product.

## Project structure

```
prisma/          # Schema and migrations
public/          # Handlebars views: dashboard and password reset
src/
├── common/      # Decorators, interceptors, utilities
├── config/      # CORS, JWT, Swagger, environment validation
└── modules/     # One module per domain: controller, service, DTOs
```

## Getting started

You need Node.js and a PostgreSQL database.

```bash
git clone https://github.com/LeandroDBechara/VerdeandoBack.git
cd VerdeandoBack
npm install
```

Create a `.env` file:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection |
| `DIRECT_URL` | Yes | Direct PostgreSQL connection, used by migrations |
| `JWT_SECRET_KEY`, `JWT_EXPIRES_IN` | Yes | Token signing and lifetime, such as `1d` |
| `NEWS_API_KEY` | Yes | [NewsAPI](https://newsapi.org) key |
| `PORT` | No | Defaults to `9000` |
| `HASH_SALT` | No | bcrypt rounds, defaults to `12` |
| `SUPABASE_URL`, `SUPABASE_KEY` | For images | Image storage |
| `MAILJET_API_KEY`, `MAILJET_SECRET_KEY`, `EMAIL_SENDER` | For email | Transactional email |
| `BACKOFFICE_RESET_PASSWORD_URL`, `URL_BACKEND` | For email | Links and images inside emails |

Then create the tables and start the server:

```bash
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

## Status

In development. The next step is automated testing: the current spec files are NestJS scaffolding.

## Contributors

Leandro David Bechara and Alvaro Avellino.
