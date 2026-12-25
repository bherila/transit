# Nearby

A phone-first web app that lists the transit routes nearest to you, sorted by distance, with
live arrivals for each. It starts with the San Francisco Bay Area: Muni, BART and Caltrain.

- Lists nearby lines with the next arrivals in each direction, and leads with one you can still
  walk to in time.
- Keeps pinned lines in one place, with how they are running wherever you are.
- Detects your region, with room for more regions later.
- Keeps working without a connection, showing the latest saved times and when they were saved.
- Installs from the browser, and follows the device's light or dark setting.
- Works without an account. Signing in only keeps pins in step across devices.

## How it works

On the first visit, try the sample departures, pick a place or use your location.
Returning riders go straight to their board. **Install Nearby** is available on both
screens. It opens the browser's install prompt when available, or shows instructions
for the device. The button stays hidden when running as a standalone app.

Timetables (stops, lines and trips) are imported from the agencies' published GTFS files by
`transit:import`. The scheduler runs `transit:refresh` every 30 seconds, which reads the
GTFS-realtime feeds that are due and caches the result. Phones only read that copy, so the
number of requests to the agencies does not depend on how many people use the app, and it
drops to a trickle when nobody does.

The phone downloads its region's stops once and works out what is nearby itself. Your location
is never sent to the server.

Regions, agencies, feeds and how often each is read are in `config/transit.php`.

Bay Area data is provided by [511.org](https://511.org). This project is not affiliated with
511.org or any transit agency.

## Tech Stack

- **Backend**: Laravel 13 on PHP ^8.5
- **Frontend**: React 19 with TypeScript and plain CSS
- **Build**: Vite
- **Database**: SQLite by default for development and tests
- **Package manager**: pnpm for JavaScript dependencies

## Getting Started

### Prerequisites

- PHP 8.5 or higher
- Composer
- Node.js 22.22.2+, 24.15.0+, or 26+
- pnpm 12.23.0
- SQLite

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/bherila/transit.git
   cd transit
   ```

2. **Install dependencies**
   ```bash
   composer install
   pnpm install
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   php artisan key:generate
   ```

   The default `.env.example` uses the local SQLite file at
   `database/database.sqlite`.

4. **Initialize the local SQLite database when needed**
   ```bash
   php artisan migrate --database=sqlite --no-interaction
   ```

   Tests are configured separately to use SQLite in-memory.

5. **Load the timetables and live times**

   Request a free token at [511.org](https://511.org/open-data/token), set
   `TRANSIT_511_API_KEY` in `.env`, then:
   ```bash
   php artisan transit:import
   php artisan transit:refresh
   ```

6. **Build assets when needed**
   ```bash
   pnpm run build
   ```

### Development

Run the full local development stack:

```bash
composer dev
```

Or run services separately:

```bash
php artisan serve
pnpm run dev
```

## Project Structure

- `app/Transit/` - feeds, timetable import, caching and what the phone is sent
- `config/transit.php` - regions and agencies
- `resources/js/transit/` - the app: `nearby.ts`, `live.ts`, `status.ts`, `account.ts`, and `ui/`
- `resources/css/nearby.css` - its styles
- `public/sw.js` - opens the app without a connection
- `tests-ts/` - Jest tests
- `tests/` - PHPUnit feature and unit tests

## Validation

### Frontend

```bash
pnpm run type-check
pnpm run lint
pnpm run test
pnpm run build
```

### Browser

The browser checks use the built assets, a real service worker and synthetic transit data.
They start their own loopback server and block external requests. No API key, database or
running app is needed.

```bash
pnpm exec playwright-core install --only-shell chromium
pnpm run build
pnpm run test:browser
```

### Backend

```bash
./vendor/bin/pint --test
composer test
```

## Database Safety

Development defaults to SQLite using `database/database.sqlite`.

Tests always use SQLite in-memory. This is enforced in two places:

1. `phpunit.xml` sets `DB_CONNECTION=sqlite` and `DB_DATABASE=:memory:`.
2. `Tests\SafeTestCase` verifies the active test database at runtime.

This prevents tests from accidentally running against a persistent or shared
database.

## Secrets

**No real secret value belongs in this repository.** The repository is
public and git history cannot be retracted, so a mistake is permanent even after a later
commit deletes it.

- `.env.example` is tracked and holds **placeholders only**.
- The real `.env` is untracked, lives on the server, and is excluded from the deploy
  rsync so a deploy can never overwrite it.
- Keep the off-server copy of record in a private secret store that is **not** a git
  repository with a remote. A dotfiles or notes repository that is pushed anywhere is the
  wrong place: a gitignore is one `git add -f` away from failing.

When provisioning a secret on a server, write it server-side and never echo it — pipe
into the target `.env` over ssh rather than printing it. This applies to terminals, CI
logs, and agent transcripts alike.

Two values deserve specific care:

- **`APP_KEY`** decrypts every encrypted column. Rotating it against a populated
  production database renders that data permanently unreadable. There is no recovery
  path, so never run `key:generate` on a live database.
- **OAuth client secrets** are cheap by comparison — regenerate and re-authenticate.
  Back them up for convenience, not because loss is fatal.

## Deployment

`.github/workflows/deploy.yml` deploys to a Linux host on every push to `main`, after the test
job passes, using the shared atomic deploy action. It is **off until you opt in** with the
`DEPLOY_ENABLED` variable.

[.github/workflows/README.md](.github/workflows/README.md) covers the one-time setup, the
secrets and variables, the `.env` keys a deploy requires, and the host's cron. Two rules worth knowing up front:

- **Migrations must be safe under the previous release.** They run before the new release
  is selected, and a failure leaves the old release in maintenance. Add defaulted columns;
  drop or rename in a later release.
- **Runtime state lives in `storage/`.** Every release shares it. Anything the app writes
  elsewhere in the application directory is replaced on the next deploy.

## Monitoring live times

Point an external uptime monitor at `GET /api/regions/{region}/health` for each configured
region. Expect HTTP 200 and `"ok":true`. Alert on sustained failures and notify on recovery.
The probe reads cached feed timestamps without marking anyone active or refreshing feeds.

HTTP 503 lists the affected agency codes in `unhealthy`. A missing feed, a timestamp more
than five minutes in the future, or data older than the idle polling interval plus five
minutes (20 minutes total) fails the check. A fresh feed with no trips is healthy.
This checks trip update freshness only. It cannot detect missing individual trips or alerts.

## License

All rights reserved.
