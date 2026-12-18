# ClearCents Reference Frontend

This directory contains the React and TypeScript client used to demonstrate and manually exercise the ClearCents backend. It is built with Vite, Tailwind CSS, and Recharts.

The frontend supports the project’s backend workflows but is not ClearCents’s primary contribution or architectural focus.

## Run the frontend locally

Requirements:

- Node.js 22
- npm
- access to either a local or deployed ClearCents API

Install the dependencies:

```bash
npm ci
```

The Vite development server forwards relative `/api` requests to the backend configured through `VITE_API_PROXY_TARGET`.

If `frontend/.env.local` already exists, keep it and verify that it points to the backend you intend to use.

To use a locally running API:

```properties
VITE_API_PROXY_TARGET=http://localhost:8080
```

To use the deployed AWS API:

```properties
VITE_API_PROXY_TARGET=https://your-cloudfront-domain.cloudfront.net
```

To use the hosted demo API (Vercel + Neon):

```properties
VITE_API_PROXY_TARGET=https://clearcents.vercel.app
```

The demo account is `demo` / `ClearCents#2026`. `.env.local` is git-ignored.

Start the development server:

```bash
npm run dev
```

Then open `http://localhost:5173`.

## UI behavior worth knowing

- **Guest preview:** when signed out, `/dashboard` shows sample data (`src/utils/guestSample.ts`) with the detail sections blurred. Clicks outside elements marked `data-guest-allow` are intercepted and show a log-in prompt.
- **Themes:** dark is the default; the top-bar toggle switches to light and remembers the choice.
- **Currency:** amount icons and formatting follow the account or base currency (`src/utils/currencyIcon.ts`).
- **Profile:** the display name can be changed; the email address is read-only.

## Verify changes

Run:

```bash
npm run lint
npm run build
```

For complete project setup and troubleshooting, see the [local development guide](../docs/getting-started/local-development.md).
