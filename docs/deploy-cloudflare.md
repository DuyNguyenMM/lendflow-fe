# Putting the four applications on Cloudflare Pages

Written while setting it up, so it is the order that works rather than the order the Cloudflare
documentation presents.

## Read this first: the backend has to exist before the frontend is built

Vite does not read configuration at run time. It writes it into the bundle. So the address of
Keycloak is decided when the build runs, not when the page loads, and a bundle built before the
backend has a public address is a bundle that points at nothing.

That leaves two orders:

- **Backend first.** Get Keycloak reachable at a fixed address — the Cloudflare Tunnel hostname,
  not the box's, because the box is created and destroyed every session — then set the variables
  below and deploy the frontend once.
- **Frontend first,** to get Pages working, knowing sign-in cannot work yet. Then set the
  variables and push again. Nothing is wasted; the second run rebuilds.

Either is fine. What does not work is deploying the frontend and expecting to point it at the
backend afterwards. `API_ORIGIN` in step 5 is the one address that *is* decided at run time, and
it only covers `/api` and `/lab`.

## 1. The account, and a token

From the Cloudflare dashboard: **Workers & Pages** → the account ID is on the right.

For the token: **My Profile** → **API Tokens** → **Create Token** → **Custom token**, with
permission **Account · Cloudflare Pages · Edit**. Nothing else is needed.

## 2. Four Pages projects

The project name decides the hostname — `lendflow-customer-web` gives
`lendflow-customer-web.pages.dev`. Those four exact hostnames are already written into
`infra/keycloak/realm-lendflow.json` in the services repository, so if a name is taken and you
have to choose another, the realm has to be changed to match or Keycloak will refuse the redirect.

```
pnpm exec wrangler pages project create lendflow-customer-web --production-branch main
pnpm exec wrangler pages project create lendflow-banker-web   --production-branch main
pnpm exec wrangler pages project create lendflow-loan-ops-web --production-branch main
pnpm exec wrangler pages project create lendflow-lab-web      --production-branch main
```

The workflow deploys to a project; it does not create one. A missing project is a failed deploy.

## 3. Two secrets in GitHub

**Settings** → **Secrets and variables** → **Actions** → **Secrets**:

| | |
|---|---|
| `CLOUDFLARE_API_TOKEN` | the token from step 1 |
| `CLOUDFLARE_ACCOUNT_ID` | the account ID from step 1 |

## 4. Five variables in GitHub

Same page, the **Variables** tab. These are variables and not secrets on purpose: Vite writes
every one of them into the bundle, where anyone who opens the page can read them. They are
variables so they can be changed without a commit, not to keep them hidden.

| | |
|---|---|
| `KEYCLOAK_URL` | where a browser reaches Keycloak, e.g. `https://auth.example.com` |
| `KEYCLOAK_REALM` | `lendflow` |
| `MAILPIT_URL` | where a browser reaches Mailpit — the customer app's panel reads the one-time code from it |
| `LAB_URL` | where a browser reaches `lab-api` |
| `BANKER_WEB_URL` | where the customer app's panel links to the banker workbench |

The last three are read by the customer application alone; the other three applications need only
the first two.

Leave one empty and the build stops and names it. That guard exists because an unset variable
does not arrive as `undefined` — it arrives as `""`, which Vite inlines, and
`import.meta.env.VITE_KEYCLOAK_URL ?? 'http://localhost:8080'` keeps the empty string, because
`??` answers to `null` and `undefined` and not to `""`. The bundle then ships with
`authority:"/realms/"`, pointed at the Pages site itself. It builds, it deploys, and sign-in
fails on a URL nobody will recognise.

## 5. `API_ORIGIN`, on each Pages project

This is the one thing decided at run time. `_worker.js` — `edge/api-forwarder.js`, copied into the
bundle by the workflow — forwards `/api` and `/lab` to it, so the browser talks to one origin and
there is no CORS to configure for those two prefixes.

Each application points at its own service:

| project | `API_ORIGIN` |
|---|---|
| `lendflow-customer-web` | the tunnel hostname for `customer-api` |
| `lendflow-banker-web` | the tunnel hostname for `banker-api` |
| `lendflow-loan-ops-web` | the tunnel hostname for `loan-api` |
| `lendflow-lab-web` | the tunnel hostname for `lab-api` |

In the dashboard: the project → **Settings** → **Variables and secrets** → add it for
**Production**. Or from the command line, which stores it encrypted and reaches the worker the
same way:

```bash
pnpm exec wrangler pages secret put API_ORIGIN --project-name lendflow-customer-web
```

Unset, the forwarder answers 503 and says so rather than handing the application an HTML page
where it expected JSON. That is the error to expect if a deployed page loads but every request
fails.

## 6. The backend has to allow these origins

Two settings in the services repository, both already parameterised:

- `CORS_ALLOWED_ORIGINS` — the deployed web origins, comma separated. `/api` and `/lab` go
  through the forwarder and need no CORS, but the customer application calls `LAB_URL` and
  `MAILPIT_URL` directly, cross-origin, so `lab-api` has to allow its origin. (Mailpit already
  answers any origin; it holds nothing but test mail.)
- `infra/keycloak/realm-lendflow.json` — each client's `redirectUris` and `webOrigins`. The four
  `pages.dev` hostnames are already there. Keycloak reads this file only when it has no realm
  yet, so on a Keycloak that has already started, change it in Keycloak rather than in the file.

## What the pipeline does with all this

On a push to `main`, for each application that changed:

1. checks the variables above are set,
2. builds the bundle,
3. copies `edge/api-forwarder.js` in as `_worker.js`,
4. runs that forwarder in workerd, through wrangler, against the bundle about to ship,
5. deploys to Pages,
6. separately, builds an image of the same application, boots it, checks it serves and forwards,
   and publishes it to GHCR.

Step 6 has nothing to do with Pages. It is for running the applications beside the services on
one box, and for the end-to-end suite. See the `Dockerfile`.
