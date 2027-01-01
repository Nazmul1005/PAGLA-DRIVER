# Deploy PAGLA DRIVER from GitHub to Cloudflare

Production site: [PAGLA DRIVER](https://pagla-driver.nazmul5.workers.dev/).

The repository includes a Workers Static Assets configuration. The deployed
game needs no application server, database, paid compute or runtime secrets.
The source ZIP stays on GitHub; the playable game and showcase are deployed.

## Connect the repository

1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Choose **Create application**, then the option to import a Git repository.
3. Connect GitHub and grant access to **Nazmul1005/PAGLA-DRIVER**.
4. Select that repository and use these settings:

| Setting | Value |
| --- | --- |
| Worker name | `pagla-driver` |
| Production branch | `main` |
| Root directory | Repository root |
| Build command | `npm run build` |
| Deploy command | `npm run deploy:cloudflare` |
| Static assets directory, if requested | `artifacts/pages` |

The Node.js version is selected by `.node-version`. Cloudflare installs the
locked npm dependencies. Wrangler then runs `npm run build:cloudflare` through
the checked-in custom build configuration: tests, game and showcase generation,
and upload validation all run before deployment. This also works with the
dashboard's default deploy command, `npx wrangler deploy`. The build checks the
per-file upload limit and confirms that the deployed HTML matches the current
game.

5. Choose **Deploy**. Cloudflare asks for GitHub access only during account
   connection; no API token needs to be committed to the repository.
6. Copy the resulting `workers.dev` address and share it. Future pushes to
   `main` trigger another build through the GitHub connection.

If an earlier build failed while deploying because `artifacts/pages` did not
exist, deploy the latest `main` commit. The Wrangler custom build now creates
that directory even when the dashboard build command is `npm run build`. A
retry of an older commit still uses the configuration from that older commit.

## Verify a deployment

Run `node scripts/check-site.mjs DEPLOYED_URL` with the full deployed address.
This checks the desktop and mobile showcase layouts, gallery, videos,
downloaded game bytes, game launch, keyboard acceleration and the mobile play
link with on-screen acceleration. Run `npm run test:mobile` for simultaneous
touches, touch cancellation, portrait and landscape play, mobile menus, map
waypoints, walking and racing.
Run `npm run test:clarity` for light, standard, high-capability and missing-hint
mobile profiles, high-density rendering, texture filtering, clarity settings
and portrait resolution checks. These are browser simulations, not physical
phone benchmarks.

Cloudflare serves the showcase at the root and redirects the game to its
canonical extensionless URL. The existing Play and Download links keep
working, and downloads retain the `.html` filename. HTML is revalidated on future visits, while fonts and
media can be cached. Each host has separate browser saves; changing the
public address does not transfer progress from GitHub Pages.

For local checks, run `npm run build:cloudflare`, then
`npm run preview:cloudflare`. An authenticated maintainer can also run
`npm run deploy:cloudflare` manually.
