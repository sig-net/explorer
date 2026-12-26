# Explorer

The explorer shows sig.network activity across supported networks. On Midnight it lists every
request made to the Signet contracts, with the MPC's signatures and attestations, and checks each
of them in the browser.

## How it fits together

The explorer is three parts.

- **The UI** is a React single-page application, served as static files from GitHub Pages or from
  its own image. It reads Midnight data from the backend alone, through the backend's HTTP API,
  whose URL it takes from `VITE_EXPLORER_API_URL` at build or start time. It checks signatures
  and attestations itself, and asks EVM RPC nodes, Tron nodes and the MPC's output cache directly
  from the browser for what those checks need.
- **The backend** is a Node process. For each configured Midnight network it reads the Signet
  contracts' events from an indexer (Nexus's, on preprod), inspects the transaction behind
  each request, and stores everything in PostgreSQL. It serves what it stored to the UI as
  read-only JSON, across origins under CORS. The indexer's credentials stay on the server.
- **PostgreSQL** 17 holds one schema per network. Only the backend writes them: it creates and
  migrates the schemas at start.

Why it is built this way is recorded in [DECISIONS.md](DECISIONS.md).

## Workspaces

The repository is a Yarn workspaces root with four packages:

| Folder             | Package                     | What it holds                                                                                                                                           |
| ------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/ui`      | `@sig-net/explorer-ui`      | The browser app. Its reference is [packages/ui/README.md](packages/ui/README.md)                                                                        |
| `packages/backend` | `@sig-net/explorer-backend` | The backend and its image. Its reference is [packages/backend/README.md](packages/backend/README.md)                                                    |
| `packages/api`     | `@sig-net/explorer-api`     | The HTTP contract between them: the service interface, the wire format, the routes and the client the UI calls                                          |
| `packages/lib`     | `@sig-net/explorer-lib`     | What the browser and Node both run: the network set, contract address parsing, Signet event decoding and the grouping of events into request lifecycles |

## Requirements

- Node.js 24 or newer: the backend runs its TypeScript sources directly.
- Corepack, which ships with Node.js. Running `yarn` picks up the version pinned in
  `package.json`. If the shim is missing, run `corepack enable` once.
- Docker, for the local PostgreSQL and the images.
- The Chromium build the UI's tests run in, installed once with:

```bash
yarn workspace @sig-net/explorer-ui playwright install chromium
```

## Scripts

| Command             | What it does                                                             |
| ------------------- | ------------------------------------------------------------------------ |
| `yarn dev:ui`       | Start the UI's dev server with hot module replacement                    |
| `yarn dev:backend`  | Start the backend with `packages/backend/.env.local`                     |
| `yarn db:up`        | Start a local PostgreSQL 18 for the backend and wait until it is healthy |
| `yarn db:down`      | Stop the local PostgreSQL, keeping its data                              |
| `yarn build`        | Type-check the UI and emit its production build to `packages/ui/dist`    |
| `yarn preview`      | Serve the UI's production build locally                                  |
| `yarn typecheck`    | Type-check every workspace                                               |
| `yarn lint`         | Run Oxlint over the repository                                           |
| `yarn format`       | Format the repository with Oxfmt                                         |
| `yarn format:check` | Fail if any file is not formatted                                        |
| `yarn test`         | Run every workspace's tests once                                         |
| `yarn check`        | Typecheck, lint, format check and test in sequence                       |

## Running it locally against preprod

Install the dependencies:

```bash
yarn install
```

Start PostgreSQL. It listens on `127.0.0.1:5432`, or on the port `EXPLORER_POSTGRES_PORT` names,
which the database URL below then carries:

```bash
yarn db:up
```

The backend reads preprod from an indexer. Nexus's needs an API key: create a key for Midnight
Preprod at <https://nexus.gerowallet.io> and copy it. Write the backend's configuration to
`packages/backend/.env.local`, which git ignores:

```dotenv
EXPLORER_DATABASE_URL=postgres://explorer:explorer@127.0.0.1:5432/explorer
EXPLORER_HOST=127.0.0.1
EXPLORER_CORS_ORIGINS=http://localhost:5173
EXPLORER_MIDNIGHT_NETWORKS=preprod
EXPLORER_MIDNIGHT_PREPROD_INDEXER_URL=https://nexus.gerowallet.io/api/midnight/midnight-preprod/indexer/graphql
EXPLORER_MIDNIGHT_PREPROD_NEXUS_API_KEY=<your API key>
```

Start the backend. It listens on `127.0.0.1:8080`, migrates the database and starts reading
preprod from its key version 2 start block, logging each range it stores:

```bash
yarn dev:backend
```

Point the UI at it in `packages/ui/.env.local`:

```dotenv
VITE_EXPLORER_API_URL=http://127.0.0.1:8080
```

Start the UI and open <http://localhost:5173/>:

```bash
yarn dev:ui
```

The page lists the requests stored so far and says how far the backend has indexed. Every variable
the backend reads is in [packages/backend/README.md](packages/backend/README.md), and every variable
the UI reads in [packages/ui/README.md](packages/ui/README.md).

## Running it locally against a local stack

The [Midnight examples](https://github.com/sig-net/midnight-examples) run a whole `undeployed`
network in Docker: a Midnight node, its indexer and a proof server, a local Tron node, a local EVM
chain and a fakenet MPC that signs, attests and fills an output cache. Their setup deploys the
Signet signer and responder and the vaults. With a Tron vault and an ERC20 vault deployed on one
stack, the explorer lists the requests of both, each with its destination, and checks them against
the stack's own chains. The stack publishes on the host:

| Service                    | URL                                    |
| -------------------------- | -------------------------------------- |
| The indexer                | `http://127.0.0.1:8088/api/v4/graphql` |
| The Tron node              | `http://127.0.0.1:9090`                |
| The EVM chain              | `http://127.0.0.1:8545`                |
| The fakenet's output cache | `http://127.0.0.1:3040/v1/fakenet`     |

Every stack generates its contracts and its MPC key afresh. The examples' `.env` names them:
`MIDNIGHT_SIGNER_CONTRACT_ADDRESS`, `MIDNIGHT_RESPONDER_CONTRACT_ADDRESS` and
`MPC_SECP256K1_PUBKEY`.

Start PostgreSQL with `yarn db:up` as above, and write the backend's configuration to
`packages/backend/.env.local`. The stack's chain starts at block 0:

```dotenv
EXPLORER_DATABASE_URL=postgres://explorer:explorer@127.0.0.1:5432/explorer
EXPLORER_HOST=127.0.0.1
EXPLORER_CORS_ORIGINS=http://localhost:5173
EXPLORER_MIDNIGHT_NETWORKS=undeployed
EXPLORER_MIDNIGHT_UNDEPLOYED_INDEXER_URL=http://127.0.0.1:8088/api/v4/graphql
EXPLORER_MIDNIGHT_UNDEPLOYED_SIGNER_CONTRACT_ADDRESS=<MIDNIGHT_SIGNER_CONTRACT_ADDRESS>
EXPLORER_MIDNIGHT_UNDEPLOYED_RESPONDER_CONTRACT_ADDRESS=<MIDNIGHT_RESPONDER_CONTRACT_ADDRESS>
EXPLORER_MIDNIGHT_UNDEPLOYED_START_BLOCK=0
```

Start the backend with `yarn dev:backend`. It logs `stored blocks` for each range and `caught up`
once it has read to the indexer's tip.

Write the UI's configuration to `packages/ui/.env.local`:

```dotenv
VITE_EXPLORER_API_URL=http://127.0.0.1:8080
VITE_MIDNIGHT_DEFAULT_NETWORK=undeployed
VITE_MIDNIGHT_UNDEPLOYED_MPC_ROOT_PUBLIC_KEY=<MPC_SECP256K1_PUBKEY>
VITE_MIDNIGHT_UNDEPLOYED_MPC_OUTPUT_CACHE_URL=http://127.0.0.1:3040/v1/fakenet
VITE_MIDNIGHT_UNDEPLOYED_TRON_NODE_URL=http://127.0.0.1:9090
VITE_MIDNIGHT_ETHEREUM_SEPOLIA_RPC_URL=http://127.0.0.1:8545
```

The UI picks an EVM node by the chain id a request names, and the stack's EVM chain answers with
Sepolia's chain id, 11155111, so its URL goes under the Sepolia variable. A Tron request names no
Tron network, so the Tron node is the one configured for the `undeployed` network.

Start the UI with `yarn dev:ui` and open <http://localhost:5173/>. The list shows each request's
destination, Ethereum or Tron, and the filter panel narrows the list to one of them.

A backend that stored requests before it could read them all (an older version, or one that ran
before a fix to its decoder) repairs them in place with its reinspect command, which takes the
backend's env file:

```bash
node --env-file=packages/backend/.env.local packages/backend/src/main.ts reinspect-network undeployed
```

It prints how many stored transactions it inspected, how many it changed and how many notifications
are left with no request record, and a second run changes nothing.
[packages/backend/README.md](packages/backend/README.md) describes it in full.

## Tests

The backend's tests that touch the database need a PostgreSQL 18 named by
`EXPLORER_TEST_DATABASE_URL`, and fail without it. With `yarn db:up` running:

```bash
EXPLORER_TEST_DATABASE_URL=postgres://explorer:explorer@127.0.0.1:5432/explorer yarn check
```

The UI's tests run in headless Chromium.

## Images

There are two images, and both are built with the repository root as context:

```bash
docker build -f packages/ui/Dockerfile -t explorer .
```

```bash
docker build -f packages/backend/Dockerfile -t explorer-backend .
```

The UI's image serves the production build with nginx on port 8080 and takes its `VITE_` variables
from the container's environment at start. The backend's image runs the backend on port 8080 and
is meant for a Kubernetes deployment of one replica. Each package's README says how to run its
image.

The `docker-build` workflow builds both images for linux/amd64 and linux/arm64 on every push that
touches them, each on a runner of that architecture, and runs each one: the backend's migration
and server against a PostgreSQL, and the UI's page. It pushes nothing.

The `docker-publish` workflow publishes both images on a release tag:

```bash
git tag v1.2.0-rc.1 && git push origin v1.2.0-rc.1
```

gives `ghcr.io/sig-net/explorer:v1.2.0-rc.1` (the UI, on GitHub Packages) and
`europe-west1-docker.pkg.dev/near-cs-dev/explorer/explorer-backend:v1.2.0-rc.1` (the backend, on
Google Artifact Registry), each also tagged with the commit hash and, for every publish, `latest`.
A stable tag (`v1.2.0`) must point at a commit on `main`, while `-rc` tags may come from any
branch. The workflow builds linux/amd64 and linux/arm64 on native runners and combines them into
one multi-architecture manifest, passing the tag to the UI's build as `EXPLORER_VERSION` for the
footer. The arm64 builds run without credentials and hand their images over as run artifacts,
which only the publishing jobs push.

The publishing jobs run in the `deploy-backend` environment of the repository. The backend's job pushes
with a Google service account key, which the environment holds as the secret
`GOOGLE_CREDENTIALS`: the key of an account that may write to the `explorer` repository of
Artifact Registry in `near-cs-dev`.

## GitHub Pages

The `pages-deploy` workflow builds the UI and deploys it to GitHub Pages, at
<https://sig-net.github.io/explorer/>. There is one environment, so the release flow is short:
merge `dev` into `main`, tag the commit on `main` as `vX.Y.Z`, and push the tag. The workflow runs
for that tag form alone, and it fails before building anything when the tagged commit is not on
`main`. Pages holds one site, so each deploy replaces the one before it.

The site is served under `/explorer/`, which the workflow passes to the build as
`EXPLORER_BASE_PATH`. After the build the workflow gives every route of the app a page of its own,
so that a deep link such as `/explorer/midnight/explorer` answers with status 200, and keeps a
`404.html` that loads the app with status 404 for every other path.
[packages/ui/README.md](packages/ui/README.md) explains both. The deployment runs in the
`github-pages` environment, whose deployment rules must allow release tags (a tag rule
`v[0-9]*.[0-9]*.[0-9]*`). Under Settings, Pages, the source is "GitHub Actions".

Vite inlines `VITE_` values at build time, and the workflow sets `VITE_EXPLORER_API_URL` to
`https://explorer-api.sig.network`, the backend on the dev cluster. That backend lists
`https://sig-net.github.io` in its `EXPLORER_CORS_ORIGINS`.
