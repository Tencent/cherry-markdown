# Client-specific contribution notes

Excited to hear that you are interested in contributing to this project! Thanks!

The repository-wide contribution flow, branch conventions, Changesets, and Vite+ commands are documented in [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md). This file only records requirements specific to the Tauri client.

See [客户端发布与自动更新](./docs/updater.md) for signing key setup and release verification.

### Setup (locally)

**This client project is developed using Node+rust, so you must first ensure that the development environment is correct.**

- The first step is to [install rust](https://www.rust-lang.org/tools/install).
- And you need to [install node](https://nodejs.org/) too(It is recommended to use [nvm](https://github.com/nvm-sh/nvm) or [nvm-windows](https://github.com/coreybutler/nvm-windows) to install).

---

Install dependencies from the repository root with pnpm; do not create a separate pnpm lockfile for this workspace.

```shell
pnpm install
```

The client is a workspace managed by Vite+. `pnpm dev:client` invokes `tauri dev` and opens the native desktop client; use the package-level `dev` script only when you need the standalone web server.

### Development

- Start the native Tauri client in development mode.

```shell
pnpm dev:client

```

- Build the current Cherry Markdown package, then build the client frontend.

```shell
pnpm build:core
pnpm build:client
```

`pnpm dev:client` runs the package `tauri:dev` script through Vite+ and starts the native window and configured Vite dev server. `pnpm build:client` runs the client `build` script, which checks types and builds frontend assets; it does not build the Cherry package or create a native installer. Build Cherry first when its current source is needed.

After installing Rust and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/), build Cherry first if needed, then create the native Tauri bundle:

```shell
./node_modules/.bin/vp run -F @cherry-markdown/client tauri:build
```

#### More

- Now using [tauri v2.0](https://tauri.app/).
