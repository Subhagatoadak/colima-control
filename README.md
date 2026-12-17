<p align="center"><img src="icon.svg" width="112" alt="Colima Control logo"></p>

<h1 align="center">Colima Control</h1>

<p align="center"><b>A light, friendly Docker Desktop alternative for Colima on macOS.</b><br>
Containers, images, volumes, builds, memory, disk and external drives, all in one clean white dashboard.</p>

<p align="center">
  <img alt="macOS 13+" src="https://img.shields.io/badge/macOS-13%2B-000?logo=apple">
  <img alt="Apple Silicon" src="https://img.shields.io/badge/Apple%20Silicon-arm64-555">
  <img alt="Python stdlib only" src="https://img.shields.io/badge/Python-stdlib%20only-3776AB?logo=python&logoColor=white">
  <img alt="No Electron" src="https://img.shields.io/badge/Electron-none-2ea44f">
  <img alt="Tests" src="https://img.shields.io/badge/tests-58%20passing-2ea44f">
</p>

<p align="center"><a href="https://colima-control.github.io/"><b>🌐 Website</b></a> · <a href="https://colima-control.github.io/docs.html"><b>📖 Docs</b></a> · <a href="https://colima-control.github.io/downloads/Colima-Control-macOS.dmg"><b>⬇️ macOS DMG</b></a> · <a href="https://colima-control.github.io/downloads/colima-control-linux.tar.gz">Linux (experimental)</a></p>

---

## Why

Docker Desktop is heavy. Colima is light but has no interface. Colima Control is a light interface for Colima. It is plain Python 3 (standard library only) plus a plain JavaScript page, with no Electron, no Node server and no extra VM. **When idle it uses about 30 MB of memory and no CPU.**

## Highlights

| | |
|---|---|
| 🧭 **Home** | Engine status, tiles, and a "Needs attention" list (crashes, low memory, no swap, a full disk, an unplugged drive), each with a one-click fix |
| 📦 **Containers & images** | Search, filters, live CPU and memory, port links, bulk actions, logs (follow), inspect, a diagnose view, and memory limits |
| 🛠️ **Workflow builder** | Build → test → push → deploy → health check, from templates. Can auto-run when your project files change |
| 🧩 **Compose projects** | Deploy, scale, a validated Compose editor with rollback, an `.env` editor and CPU autoscaling |
| 🧠 **Memory** | Free memory now, a swap safety net, an opt-in guard that runs every 30 s, daily maintenance, and per-container limits |
| 💽 **Disk** | Shows what fills the disk, cleans by category, and **returns space to macOS** with `fstrim`. Volumes are never deleted by any cleanup |
| ☁️ **Practice clouds** | **AWS, Azure and GCP emulators** (floci) under *Practice → Cloud emulators*: start/stop, private to this Mac, clean or kept state, reset, env commands, logs |
| ☸️ **Kubernetes** | Several **k3d clusters side by side** in the one Docker VM: create, start/stop, workloads, nodes, apply YAML with a server-side dry run, logs, scaling, image import and a shared local registry |
| 🔌 **External drives** | Run **all of Docker from an APFS drive**, with protection against ejects and unplugging |
| ✨ **Gemini troubleshooting** | Optional. You see exactly what is sent, and every recommendation needs your click |
| 📱 **iPad & remote** | Over Tailscale only: same-user devices, a pairing cookie, and the Mac's Tailscale IP only |
| 📖 **How it works** | Clickable, animated flow diagrams and a detailed guide for every feature |

## Quick start

```bash
brew install colima docker docker-compose docker-buildx python
git clone https://github.com/Subhagatoadak/colima-control.git
cd colima-control
./Start.command                      # opens the dashboard in your browser
COLIMA_PROFILE=work ./Start.command  # use another Colima profile
```

<kbd>Ctrl</kbd>+<kbd>C</kbd> stops the dashboard only. Docker keeps running.

### Native app

| Command | Result |
|---|---|
| `./BuildNative.command` | `Colima Control.app`: a window plus a menu-bar item |
| `./BuildDMG.command` | `Colima Control.dmg`: drag the app to Applications |

`./BuildLinux.command` packages the browser dashboard for Colima on Linux (experimental: the Mac-only storage, eject guard and notification features are left out). There is no Windows build because Colima doesn't run on Windows. From Windows, use remote access over Tailscale in a browser.

Both macOS builds need the Xcode Command Line Tools. The app is ad-hoc signed, not notarized. The first time on another Mac, right-click it and choose Open.

## Using it

- Press **⌘K** anywhere to jump to a page or run an action. **/** focuses search.
- Every page has its own address (for example `#/memory/ai`), so Back and bookmarks work.
- **Live** (bottom right) refreshes the page every 10 s. It pauses while you type or when the tab is hidden.
- **How it works** (in the sidebar, or the button on most pages) explains each feature with a diagram. Click a box for details, press Play to step through, and use ← → to move between steps. Deep links work too, for example `#/learn/storage/3`.

### Workflow builder
Start from a template: *Build & run a Dockerfile*, *Deploy a Compose project* or *Build, test & push*. The steps are:
- git pull
- build (Dockerfile, build args, platform, no-cache)
- run tests inside a throwaway container
- tag and push
- Compose up/down
- replace a running container
- wait for HTTP health
- prune the build cache
- free memory

Runs stream their output, can be cancelled and are kept in history. Nothing runs in a host shell.

### Memory and disk
- **Free memory now** drops the VM's page cache and compacts memory. It is non-destructive.
- **Swap:** Colima's VM has no swap, so when memory runs out, containers are killed. A 1–2 GiB swap file turns that into a slowdown.
- **Return space to macOS:** Docker deleting data does not shrink the disk file until the VM trims it. Cleanups trim automatically.

### Kubernetes (multiple clusters)
Install the tools once with `brew install k3d kubectl`, then go to **Kubernetes → New cluster**. Each cluster is k3s running in a few Docker containers inside the Colima VM. A 1-server, 1-agent cluster uses about 600 MB and starts in about 90 s. Many clusters can run side by side, even on different Kubernetes versions.
- **Contexts:** each cluster gets the kubectl context `k3d-<name>`. Your current context changes only if you tick "Make it the active kubectl context" or click **Use with kubectl**.
- **Localhost only:** the API listens on 127.0.0.1 on a random port, and opened ports (for example `8080:80` for Ingress) bind to 127.0.0.1 too.
- **Open a cluster** to see:
  - deployments (scale, rolling restart), pods (logs, delete) and services
  - nodes
  - an **Apply** tab with **Validate** (a server-side dry run) and an example app
  - **Connect** commands
- **Images:** use **Import a local image** to run what you built without a registry, or tick **shared local registry** to push to `localhost:5050` and pull as `k3d-registry.localhost:5050/<image>` from every connected cluster.
- **Memory:** clusters share the VM's memory. Give Docker 4 GiB for two or more clusters and add swap. Stopped clusters use no memory.
- **Deep links:** `#/kubernetes/<cluster>/workloads|nodes|apply|connect`.

### Practice clouds (AWS, Azure, GCP)
Go to **Practice → Cloud emulators** and press **Start** on a card. Each cloud is one [floci](https://floci.io) container in the Docker VM; the first start downloads its image (AWS ≈ 530 MB, Azure ≈ 220 MB, GCP ≈ 320 MB). Idle, they use roughly 15–60 MB of memory each.

| Cloud | Container | Endpoint | Point your tools at it |
|---|---|---|---|
| AWS | `floci` | `localhost:4566` | `eval "$(floci aws env)"` then `aws s3 ls` |
| Azure | `floci-az` | `localhost:4577` | `eval "$(floci az env)"` (run `floci az setup` once for the az CLI) |
| GCP | `floci-gcp` | `localhost:4588` | `eval "$(floci gcp env)"` for Google client libraries |

- **Private:** the app starts the containers with `-p 127.0.0.1:<port>`; `floci start` alone publishes the port on every network interface. An emulator started from Terminal is flagged *Open to your network*, and **Start** recreates it privately, keeping its data.
- **Clean or kept state:** by default every start is an empty cloud. **Keep data between restarts** adds `FLOCI_STORAGE_MODE=persistent` and stores state in the `floci-<cloud>-data` volume.
- **Reset** deletes every resource but keeps the emulator running (needs the floci CLI: `brew install floci-io/floci/floci`). **Remove** deletes the container and its data volume.
- **Deep links:** `#/clouds/aws|az|gcp/connect|services|logs`.

### External drives

```mermaid
flowchart LR
  A[Move Docker's disk] -->|copy only used blocks<br>SHA-256 verify| B[(APFS drive)]
  B --> C[Docker runs from the drive]
  D[Finder eject] -->|refused until Docker stops| B
  B -->|cable pulled| E[State saved on Mac<br>VM stopped]
  E -->|plugged back in| F[e2fsck check & repair]
  F --> C
```

- **Move Docker's disk to an APFS drive.** Images, containers, volumes and build cache move to `<drive>/Colima/engine`. The disk can grow to the size you choose, and the filesystem is grown to match. The copy on the Mac is deleted only after Docker has started from the drive. **Undo move** and **Move back to this Mac** reverse it.
- **Eject guard.** Finder and `diskutil` ejects are refused while Docker uses the drive. Docker is stopped cleanly, then the drive ejects by itself.
- **Unplug protection.** The running containers are recorded every 30 s and the VM flushes writes every 3 s. If the drive disappears, the VM is stopped at once. When the drive returns, Docker starts, the disk is checked and repaired, and the containers start again. Docker refuses to start while the drive is missing.
- **Any drive, ExFAT included:** external volumes, folders mounted directly, and backups. Keep databases on fast storage.
- The first time, macOS asks whether Colima Control may access removable volumes. Click **Allow**.

### Gemini troubleshooting
Paste an API key in Settings → AI assistant, or set `GEMINI_API_KEY`. The key is stored in `~/.colima-control/<profile>/gemini.key` with mode 600. The model defaults to `gemini-3.8-flash`; change it with `COLIMA_GEMINI_MODEL`.

Only numbers and states are sent: never logs, environment variables or paths. "What gets sent?" shows the exact snapshot.

### iPad and remote access (Tailscale)
1. Install Tailscale on the Mac and the iPad, signed in to the same account.
2. On the Mac, go to Settings → Remote access → Turn on, then copy the pairing link.
3. Open the link in Safari on the iPad.

Every request must come from a device owned by your Tailscale user and carry a pairing cookie that lasts 30 days. Remote settings can only be changed on the Mac. The Mac must stay awake.

## How it is built

```mermaid
flowchart LR
  UI["Browser / iPad / native window<br>app.js · learn.js · app.css"] -->|token + origin checks| S["control.py<br>ThreadingHTTPServer on 127.0.0.1"]
  S --> ADV["advanced.py<br>jobs · projects · backups"]
  ADV --> M[memguard.py] & D[disk.py] & ST["storage.py<br>diskmove.py · diskguard.py"] & W[workflows.py] & EV[events.py] & AI[ai.py]
  S --> R[remote.py<br>Tailscale]
  ADV -->|argument lists, never a shell| CLI["colima · docker · diskutil"]
  CLI --> VM[(Colima VM · Docker)]
```

| File | Role |
|---|---|
| `control.py` | HTTP server, authentication, core Docker and Colima actions |
| `advanced.py` | Job runner (multi-step, optional steps), projects, backups |
| `memguard.py` | Memory probe, reclaim, swap, guard and maintenance |
| `disk.py` | Disk usage, log cleanup, `fstrim` |
| `floci.py` | Practice clouds: floci AWS/Azure/GCP emulators, private start, keep-data, reset, env, logs |
| `kube.py` | k3d clusters: create/start/stop/delete, workloads, nodes, apply, logs, scale, image import, registry |
| `storage.py` | Drives, external volumes, moving the engine disk, unplug watcher, resume |
| `diskmove.py` | Sparse-aware, checksummed copy of the disk folder |
| `diskguard.py` | DiskArbitration unmount-approval callback (ctypes) |
| `workflows.py` | Workflow steps, templates, file watcher |
| `events.py` | `docker events` watcher, notifications, opt-in auto-heal |
| `ai.py` | Gemini REST client with a response schema and validation |
| `remote.py` | Tailscale binding, whois checks, pairing |
| `native/main.swift` | AppKit/WebKit wrapper and menu-bar item |

## Security model

- **Loopback only:** the dashboard listens on 127.0.0.1, with a random token for each launch and Origin and Host checks.
- **Fixed commands:** commands come from fixed allowlists and run as argument lists. Nothing runs through a host shell.
- **Confirmations:** destructive actions ask first. Deleting a volume requires typing its name.
- **Private state:** state lives in `~/.colima-control/<profile>` with mode 700.
- **Trusted projects only:** Dockerfiles and Compose files can run arbitrary build steps.
- **Never expose Docker:** don't make the Docker socket or this dashboard reachable beyond your own devices.

## Website

The site in `site/` is built by `node site/build.mjs`. It reuses the app's own `learn.js` diagrams and guides and the icons from `app.js`, so the docs always match the app. It is published at **https://colima-control.github.io** (repo `colima-control/colima-control.github.io`) by running `./PublishSite.command`. That script runs the tests, builds the site, the DMG and the Linux package with checksums, and pushes them using your normal GitHub login. On every push to `main`, the **Build check & redirect** workflow checks that everything builds and keeps the old address redirecting here.

## Testing

```bash
uv run --no-project python -m unittest -v test_control.py
```

The suite mocks the Docker, Colima, Tailscale and Gemini CLIs and APIs. It also runs real loopback HTTP, subprocess and sparse-copy tests. These features were also tested end to end on a throwaway Colima VM:
- moving the disk
- Finder eject
- force-detaching mid-write
- resume with `e2fsck`
- moving back

## Requirements

macOS 13 or later on Apple Silicon, Colima 0.10+, the Docker CLI with Compose, and Python 3.
