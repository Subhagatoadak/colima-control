/* "How it works": interactive flow diagrams (plain SVG, no framework). Loaded before app.js. */
'use strict';
const KIND = {
  user: ['#7c3aed', '#f1ebff'], app: ['#1d63ed', '#e8f0fe'], mac: ['#475569', '#eef1f5'], vm: ['#0f9d58', '#e6f6ee'],
  data: ['#b26a00', '#fff4e0'], ext: ['#c2185b', '#fde7f0'], warn: ['#d93025', '#fdecea'],
};
const N = (id, x, y, kind, icon, label, sub, d, go) => ({ id, x, y, kind, icon, label, sub, d, go });
const E = (from, to, label, o = {}) => ({ from, to, label, ...o });
const TOPICS = [
  { id: 'overview', icon: 'home', title: 'The big picture', summary: 'What runs where when you use Colima Control.',
    nodes: [
      N('you', 90, 110, 'user', 'phone', 'You', 'Mac, iPad or menu bar', 'You click buttons in this page, in the native app window, from the menu-bar icon, or from your iPad over Tailscale.'),
      N('ui', 290, 110, 'app', 'home', 'Colima Control', 'this page', 'Plain HTML and JavaScript. It never talks to Docker itself; it asks the local backend to do things.', 'home'),
      N('backend', 490, 110, 'app', 'shield', 'Local backend', 'Python · 127.0.0.1', 'A small Python server (about 16 MB) that only listens on this Mac. It checks every request (token, origin) and turns allowed actions into fixed commands.', 'settings/about'),
      N('cli', 690, 110, 'mac', 'logs', 'colima & docker', 'command-line tools', 'The backend runs the same colima and docker commands you could type in Terminal, with fixed argument lists and never a shell.'),
      N('vm', 890, 110, 'vm', 'chip', 'Colima VM', 'Linux on Apple Silicon', 'Colima starts a small Linux virtual machine with Apple\'s Virtualization framework. Docker needs Linux, so it lives in here.', 'settings'),
      N('engine', 890, 300, 'vm', 'box', 'Docker engine', 'inside the VM', 'The Docker daemon runs inside the VM. It pulls images, creates containers and manages volumes and networks.', 'containers'),
      N('containers', 690, 300, 'vm', 'box', 'Containers', 'your apps', 'Each container is an isolated Linux process with its own filesystem, started from an image.', 'containers'),
      N('disk', 490, 300, 'data', 'disk', 'VM data disk', 'images & volumes', 'Images, containers, volumes and build cache are stored on the VM\'s data disk, a single file on your Mac\'s SSD.', 'disk'),
      N('mounts', 290, 300, 'mac', 'folder', 'Mac folders', 'home, external drives', 'Your home folder (and any external drive you connect) is shared into the VM with virtiofs, so containers can read your project files.', 'settings/storage'),
    ],
    edges: [E('you', 'ui', 'click'), E('ui', 'backend', 'request'), E('backend', 'cli', 'command'), E('cli', 'vm', 'control'), E('vm', 'engine', 'runs'), E('engine', 'containers', 'starts'), E('engine', 'disk', 'stores', { bend: -70 }), E('mounts', 'containers', 'files', { bend: -70 })],
    steps: [
      { t: 'You click a button: here, in the app window, in the menu bar or on your iPad.', n: ['you', 'ui'], e: ['you>ui'] },
      { t: 'The page sends the request to the local backend, which checks it is really you (secret token, same origin).', n: ['ui', 'backend'], e: ['ui>backend'] },
      { t: 'The backend translates it into a fixed colima or docker command; nothing goes through a shell.', n: ['backend', 'cli'], e: ['backend>cli'] },
      { t: 'colima talks to the Linux VM; docker talks to the Docker engine inside it.', n: ['cli', 'vm', 'engine'], e: ['cli>vm', 'vm>engine'] },
      { t: 'The engine runs your containers and keeps images and volumes on the VM\'s data disk.', n: ['engine', 'containers', 'disk'], e: ['engine>containers', 'engine>disk'] },
      { t: 'Containers can use files from your Mac (and external drives) through shared folders.', n: ['mounts', 'containers'], e: ['mounts>containers'] },
    ] },
  { id: 'start', icon: 'play', title: 'Starting & stopping Docker', summary: 'What happens when you press Start or Stop.',
    nodes: [
      N('you', 90, 200, 'user', 'play', 'Start Docker', 'Home, Settings, menu bar', 'Start is on Home, in Settings → General, in the menu-bar icon and in ⌘K.', 'home'),
      N('check', 300, 90, 'app', 'shield', 'Storage check', 'required drives present?', 'If Docker is set up to use an external drive and it is unplugged, starting is refused with a clear message, because the VM would fail or corrupt data.', 'settings/storage'),
      N('colima', 300, 310, 'mac', 'logs', 'colima start', 'keeps your CPU/RAM/disk', 'Start keeps the profile\'s saved CPU, memory and disk size. Changing them is done in Settings → General (stop first).', 'settings'),
      N('vm', 520, 200, 'vm', 'chip', 'VM boots', '~10–30 seconds', 'macOS\'s Virtualization framework boots a small Linux VM and mounts your shared folders.'),
      N('engine', 740, 90, 'vm', 'box', 'Docker engine', 'starts inside the VM', 'The Docker daemon starts, and your containers with a restart policy come back up.', 'containers'),
      N('ctx', 740, 310, 'mac', 'key', 'docker context', '"colima"', 'Colima registers a docker context so the docker command in Terminal talks to this VM.'),
      N('green', 940, 200, 'app', 'check', 'Docker running', 'status turns green', 'The top-right badge and the status bar turn green. Stopping reverses this: containers stop, images and volumes are kept.', 'home'),
    ],
    edges: [E('you', 'check', '1'), E('check', 'colima', 'ok'), E('colima', 'vm', 'boot'), E('vm', 'engine', 'start'), E('vm', 'ctx', 'register'), E('engine', 'green', 'ready'), E('ctx', 'green', '')],
    steps: [
      { t: 'You press Start Docker.', n: ['you'] },
      { t: 'The backend first checks that every drive Docker depends on is plugged in.', n: ['you', 'check'], e: ['you>check'] },
      { t: 'It runs "colima start", which reuses your saved CPU, memory and disk settings.', n: ['check', 'colima'], e: ['check>colima'] },
      { t: 'The Linux VM boots with Apple\'s Virtualization framework.', n: ['colima', 'vm'], e: ['colima>vm'] },
      { t: 'Docker starts inside the VM, and the "colima" docker context is registered for Terminal.', n: ['vm', 'engine', 'ctx'], e: ['vm>engine', 'vm>ctx'] },
      { t: 'Status turns green. Stopping shuts the VM down; your images, volumes and settings are kept.', n: ['engine', 'ctx', 'green'], e: ['engine>green', 'ctx>green'] },
    ] },
  { id: 'run', icon: 'box', title: 'Running a container', summary: 'From an image to a running app you can open.',
    nodes: [
      N('you', 90, 200, 'user', 'play', 'Run a container', 'image, name, port, volume', 'Containers → Run a container, or Run next to any image. You choose an image, a name, an optional port and an optional volume.', 'containers'),
      N('engine', 320, 200, 'vm', 'box', 'Docker engine', 'docker run -d', 'The backend asks the engine to create and start the container in the background.'),
      N('registry', 320, 60, 'ext', 'download', 'Registry', 'Docker Hub, GHCR…', 'If the image is not on this Mac yet, it is downloaded from a registry first.', 'images'),
      N('image', 560, 60, 'data', 'layers', 'Image', 'read-only layers', 'An image is a read-only template: the app plus its files. Many containers can share one image.', 'images'),
      N('container', 560, 200, 'vm', 'box', 'Container', 'running process', 'A container is the image plus a thin writable layer, running as an isolated process.', 'containers'),
      N('volume', 560, 340, 'data', 'db', 'Volume', 'data that survives', 'Data written to a volume survives when the container is removed. Without one, data disappears with the container.', 'volumes'),
      N('port', 810, 200, 'app', 'external', '127.0.0.1:8080', 'only on this Mac', 'Published ports bind to 127.0.0.1, so the app is reachable from this Mac only (or your Tailscale devices if you share the port).', 'containers'),
    ],
    edges: [E('you', 'engine', 'run'), E('registry', 'image', 'pull'), E('image', 'container', 'create'), E('engine', 'container', 'start'), E('volume', 'container', 'mount'), E('container', 'port', 'publish')],
    steps: [
      { t: 'You pick an image and press Run.', n: ['you', 'engine'], e: ['you>engine'] },
      { t: 'If the image is missing, Docker pulls it from the registry.', n: ['registry', 'image'], e: ['registry>image'] },
      { t: 'Docker creates a container from the image and starts it.', n: ['image', 'container', 'engine'], e: ['image>container', 'engine>container'] },
      { t: 'If you chose a volume, it is mounted so the data outlives the container.', n: ['volume', 'container'], e: ['volume>container'] },
      { t: 'The port is published on 127.0.0.1; click the port link in Containers to open the app.', n: ['container', 'port'], e: ['container>port'] },
    ] },
  { id: 'memory', icon: 'chip', title: 'Memory', summary: 'Where RAM goes, and how Colima Control keeps it healthy.',
    nodes: [
      N('mac', 90, 200, 'mac', 'chip', 'Mac RAM', 'physical memory', 'Your Mac\'s RAM is shared by macOS, your apps and the Colima VM.', 'memory'),
      N('vm', 300, 200, 'vm', 'chip', 'VM memory', 'fixed, e.g. 2 GiB', 'The VM gets a fixed amount of RAM when it starts. Change it in Settings → General (needs a restart).', 'settings'),
      N('apps', 530, 70, 'vm', 'box', 'Containers', 'memory in use', 'Memory your containers actually use. Memory → By container shows each one.', 'memory/containers'),
      N('cache', 530, 200, 'data', 'layers', 'Page cache', 'freeable', 'Linux keeps recently read files in memory. It is freed automatically when needed, or right away with Free memory now.', 'memory'),
      N('swap', 530, 330, 'data', 'shield', 'Swap file', 'safety net', 'Without swap, a full VM kills a container. With 1–2 GiB of swap it slows down instead.', 'memory/automation'),
      N('guard', 780, 200, 'app', 'pulse', 'Memory guard', 'every 30 s (opt-in)', 'Watches available memory and pressure. Under pressure it frees the cache, and it can raise container limits that are nearly full.', 'memory/automation'),
      N('limits', 780, 70, 'app', 'stop', 'Container limits', 'hard caps', 'A limit stops one container from eating all VM memory. Set it in the container panel or Memory → By container.', 'memory/containers'),
      N('oom', 780, 330, 'warn', 'alert', 'OOM killer', 'last resort', 'If RAM and swap both run out, Linux kills a process. Activity shows these events and can notify you.', 'activity'),
    ],
    edges: [E('mac', 'vm', 'allocated'), E('vm', 'apps', ''), E('vm', 'cache', ''), E('vm', 'swap', ''), E('guard', 'cache', 'free'), E('limits', 'apps', 'cap'), E('swap', 'oom', 'if full')],
    steps: [
      { t: 'When Docker starts, the VM reserves a fixed slice of your Mac\'s RAM.', n: ['mac', 'vm'], e: ['mac>vm'] },
      { t: 'Inside the VM, memory goes to your containers and to the page cache (freeable).', n: ['vm', 'apps', 'cache'], e: ['vm>apps', 'vm>cache'] },
      { t: '"Free memory now" (or the guard) drops the cache to give memory back immediately.', n: ['guard', 'cache'], e: ['guard>cache'] },
      { t: 'Container limits keep one hungry container from starving the others.', n: ['limits', 'apps'], e: ['limits>apps'] },
      { t: 'A swap file turns a full VM into a slowdown instead of a crash.', n: ['vm', 'swap'], e: ['vm>swap'] },
      { t: 'Only when RAM and swap are both exhausted does the OOM killer step in; you get notified.', n: ['apps', 'swap', 'oom'], e: ['swap>oom'] },
    ] },
  { id: 'disk', icon: 'disk', title: 'Disk & cleanup', summary: 'Why deleting images does not always free Mac space, and how it is fixed.',
    nodes: [
      N('data', 90, 200, 'vm', 'layers', 'Docker data', 'images, layers, logs', 'Images, build cache, container layers and logs all live inside the VM.', 'disk'),
      N('vdisk', 320, 200, 'data', 'disk', 'VM data disk', '/var/lib/docker', 'A virtual disk inside the VM. It grows as Docker writes data.', 'disk'),
      N('file', 560, 200, 'mac', 'folder', 'Disk image file', 'on your Mac\'s SSD', 'The virtual disk is one sparse file on your Mac. It grows when Docker writes, but does not shrink on its own.', 'disk'),
      N('clean', 320, 60, 'app', 'eraser', 'Clean up', 'prune unused', 'Removes unused images, build cache, stopped containers, unused networks and optionally logs. Volumes are never removed.', 'disk'),
      N('trim', 560, 60, 'app', 'download', 'Return space', 'fstrim', 'Tells the virtual disk which blocks are now empty, so the file on your Mac shrinks. Nothing is deleted.', 'disk'),
      N('free', 800, 200, 'mac', 'check', 'Mac free space', 'back for you', 'The space returns to macOS. In testing this gave back 2.3 GB without deleting anything.', 'disk'),
      N('auto', 800, 60, 'app', 'clock', 'Automatic', 'threshold or daily', 'Disk → Automatic cleanup, or Memory → Automation → Daily maintenance, runs this for you.', 'disk'),
    ],
    edges: [E('data', 'vdisk', 'writes'), E('vdisk', 'file', 'grows'), E('clean', 'vdisk', 'frees'), E('trim', 'file', 'shrinks'), E('file', 'free', ''), E('auto', 'trim', '')],
    steps: [
      { t: 'Docker writes images, layers and logs to the VM\'s data disk…', n: ['data', 'vdisk'], e: ['data>vdisk'] },
      { t: '…which is a single file on your Mac that grows as it fills.', n: ['vdisk', 'file'], e: ['vdisk>file'] },
      { t: 'Clean up frees space inside the virtual disk (volumes are never touched).', n: ['clean', 'vdisk'], e: ['clean>vdisk'] },
      { t: 'Return space runs fstrim so the file on your Mac actually shrinks.', n: ['trim', 'file'], e: ['trim>file'] },
      { t: 'The freed gigabytes are back on your Mac. Automatic cleanup can do all of this for you.', n: ['file', 'free', 'auto'], e: ['file>free', 'auto>trim'] },
    ] },
  { id: 'builds', icon: 'hammer', title: 'Build workflows', summary: 'How a workflow builds, tests and deploys your app.',
    nodes: [
      N('you', 90, 110, 'user', 'play', 'Run', 'or Save & run', 'Press Run on a workflow, or Save & run in the editor.', 'builds'),
      N('files', 90, 300, 'user', 'folder', 'File change', 'auto-run (optional)', 'If enabled, the project folder is checked every 10 seconds and a change starts a run.', 'builds'),
      N('wf', 300, 200, 'app', 'hammer', 'Workflow', 'ordered steps', 'A saved list of steps. Each step type is fixed and validated (no shell scripts).', 'builds'),
      N('runner', 510, 200, 'app', 'restart', 'Job runner', 'one step at a time', 'Runs steps in order and stops at the first failure unless you allowed it to keep going.', 'activity/jobs'),
      N('git', 720, 50, 'mac', 'git', 'git pull', 'latest code', 'Fast-forward pull of your repository.'),
      N('build', 720, 150, 'vm', 'hammer', 'docker build', 'make the image', 'Builds the image from your Dockerfile (build args, platform, no-cache supported).'),
      N('test', 720, 250, 'vm', 'flask', 'Run tests', 'inside a container', 'Your test command runs in a throwaway container from the new image, never on your Mac.'),
      N('deploy', 720, 350, 'vm', 'swap', 'Deploy + health', 'replace · compose · wait', 'Replace the running container or Compose up, then wait for an HTTP health check.'),
      N('out', 920, 200, 'app', 'logs', 'Output & history', 'live log, notifications', 'Watch live per-step progress, cancel any time, and see history. Failures send a notification.', 'builds'),
    ],
    edges: [E('you', 'wf', 'start'), E('files', 'wf', 'auto'), E('wf', 'runner', ''), E('runner', 'git', '1'), E('runner', 'build', '2'), E('runner', 'test', '3'), E('runner', 'deploy', '4'), E('runner', 'out', 'log', { bend: 0 })],
    steps: [
      { t: 'A run starts when you press Run, or automatically when your files change.', n: ['you', 'files', 'wf'], e: ['you>wf', 'files>wf'] },
      { t: 'The job runner takes the steps one at a time.', n: ['wf', 'runner'], e: ['wf>runner'] },
      { t: 'Pull the latest code and build the image.', n: ['runner', 'git', 'build'], e: ['runner>git', 'runner>build'] },
      { t: 'Run the tests inside a container made from the new image.', n: ['runner', 'test'], e: ['runner>test'] },
      { t: 'Deploy, then wait until the app answers its health check.', n: ['runner', 'deploy'], e: ['runner>deploy'] },
      { t: 'Everything streams to the run page; history and notifications tell you how it went.', n: ['runner', 'out'], e: ['runner>out'] },
    ] },
  { id: 'projects', icon: 'compose', title: 'Compose projects', summary: 'Multi-container apps from a compose.yaml.',
    nodes: [
      N('folder', 90, 200, 'mac', 'folder', 'Project folder', 'compose.yaml + .env', 'Add any folder with a Compose file in Projects.', 'projects'),
      N('edit', 300, 80, 'app', 'edit', 'Edit & validate', 'docker compose config', 'Edits to the Compose file or .env are validated before saving.', 'projects'),
      N('ckpt', 300, 320, 'data', 'clock', 'Saved versions', 'roll back any time', 'The previous Compose file is kept privately so you can roll back.', 'projects'),
      N('deploy', 520, 200, 'app', 'play', 'Deploy', 'compose up -d --build', 'Builds and starts all services in the background as a job.', 'projects'),
      N('services', 740, 200, 'vm', 'box', 'Services', 'containers + health', 'See each service, its state, health check and links to published ports.', 'projects'),
      N('scale', 940, 80, 'app', 'layers', 'Autoscaling', 'CPU policy (opt-in)', 'Adds a replica when busy and removes one when idle, with a 3-minute cooldown.', 'projects'),
      N('urls', 940, 320, 'app', 'external', 'Open the app', 'published ports', 'Click a port to open the service in your browser.'),
    ],
    edges: [E('folder', 'edit', ''), E('edit', 'ckpt', 'keep old'), E('edit', 'deploy', 'save'), E('folder', 'deploy', ''), E('deploy', 'services', 'starts'), E('services', 'scale', ''), E('services', 'urls', '')],
    steps: [
      { t: 'Register a folder that contains compose.yaml.', n: ['folder'] },
      { t: 'Edit the Compose file or .env; it is validated and the old version is kept.', n: ['folder', 'edit', 'ckpt'], e: ['folder>edit', 'edit>ckpt'] },
      { t: 'Deploy builds and starts every service in the background.', n: ['edit', 'folder', 'deploy'], e: ['edit>deploy', 'folder>deploy'] },
      { t: 'Services shows state, health and links; autoscaling can add or remove replicas.', n: ['deploy', 'services', 'scale', 'urls'], e: ['deploy>services', 'services>scale', 'services>urls'] },
    ] },
  { id: 'kubernetes', icon: 'k8s', title: 'Kubernetes clusters', summary: 'Several k3d clusters side by side inside one Docker VM.',
    nodes: [
      N('you', 100, 110, 'user', 'phone', 'You', 'New cluster', 'Pick a name, how many control-plane servers and worker agents, and which Mac ports to open.', 'kubernetes'),
      N('k3d', 330, 110, 'app', 'k8s', 'k3d', 'creates the cluster', 'Colima Control runs k3d with fixed arguments. k3d starts k3s (a small, certified Kubernetes) in Docker containers.', 'kubernetes'),
      N('vm', 560, 110, 'vm', 'chip', 'Docker VM', 'shared CPU & memory', 'Every cluster runs inside the same Colima VM, so one VM, one memory guard and one disk serve all of them.', 'settings'),
      N('c1', 790, 40, 'vm', 'box', 'k3d-dev', 'server + agents', 'Each cluster has a server (control plane), optional agents (workers) and a small load balancer.', 'kubernetes'),
      N('c2', 790, 180, 'vm', 'box', 'k3d-staging', 'another cluster', 'Clusters are isolated: separate networks, nodes and workloads. They can even run different Kubernetes versions.', 'kubernetes'),
      N('kc', 330, 300, 'mac', 'logs', 'kubeconfig', 'context k3d-<name>', 'Each cluster adds a context to ~/.kube/config. Your current context only changes if you ask for it.', 'kubernetes'),
      N('api', 560, 300, 'warn', 'shield', 'API on 127.0.0.1', 'random port', 'The Kubernetes API and any opened ports listen only on this Mac, never on your network.', 'kubernetes'),
      N('reg', 790, 320, 'data', 'layers', 'Local registry', 'localhost:5050', 'An optional shared registry: push an image once and every connected cluster can pull it. Or import a local image straight into one cluster.', 'kubernetes'),
    ],
    edges: [E('you', 'k3d', 'create'), E('k3d', 'vm', 'containers'), E('vm', 'c1', ''), E('vm', 'c2', ''), E('k3d', 'kc', 'context'), E('kc', 'api', 'kubectl'), E('api', 'vm', 'TLS'), E('reg', 'c2', 'pull'), E('reg', 'c1', 'pull', { bend: 40 })],
    steps: [
      { t: 'You create a cluster; k3d starts it as containers.', n: ['you', 'k3d'], e: ['you>k3d'] },
      { t: 'All clusters share the one Docker VM.', n: ['k3d', 'vm', 'c1', 'c2'], e: ['k3d>vm', 'vm>c1', 'vm>c2'] },
      { t: 'Each gets its own kubectl context, k3d-<name>.', n: ['k3d', 'kc'], e: ['k3d>kc'] },
      { t: 'kubectl reaches the API on 127.0.0.1 only.', n: ['kc', 'api', 'vm'], e: ['kc>api', 'api>vm'] },
      { t: 'Images come from the shared registry or a direct import.', n: ['reg', 'c1', 'c2'], e: ['reg>c1', 'reg>c2'] },
    ] },
  { id: 'clouds', icon: 'cloud', title: 'Cloud emulators', summary: 'Practice AWS, Azure and GCP on this Mac with floci. No real account, no bill.',
    nodes: [
      N('you', 100, 110, 'user', 'phone', 'You', 'Practice → Start', 'Press Start on the AWS, Azure or GCP card.', 'clouds'),
      N('app', 330, 110, 'app', 'shield', 'Colima Control', 'docker run, private', 'Runs the floci container itself so it can publish the port on 127.0.0.1 only (floci start would open it to your whole network).', 'clouds'),
      N('vm', 560, 110, 'vm', 'chip', 'Docker VM', 'one container per cloud', 'Each emulator is one container (floci, floci-az, floci-gcp) in the same Colima VM as everything else.', 'clouds'),
      N('emu', 790, 110, 'vm', 'cloud', 'Emulator', ':4566 · :4577 · :4588', 'Answers the real cloud APIs: S3, SQS, DynamoDB, Lambda… for AWS; Blob, Cosmos, Service Bus… for Azure; Storage, Pub/Sub, Firestore… for GCP.', 'clouds'),
      N('tools', 330, 300, 'mac', 'logs', 'Your tools & tests', 'aws CLI, SDKs, gcloud libs', 'eval "$(floci aws env)" points them at localhost with fake keys, so nothing ever reaches a real cloud account.', 'clouds'),
      N('api', 560, 300, 'warn', 'shield', 'localhost only', '127.0.0.1', 'The endpoints listen only on this Mac. If an emulator was started from Terminal (open on every interface), the app warns you and Start makes it private.', 'clouds'),
      N('data', 790, 300, 'data', 'db', 'Data volume', 'optional "keep data"', 'Off: every start is a clean cloud. On: state is saved in the floci-<cloud>-data volume (on your external drive) and survives restarts.', 'volumes'),
    ],
    edges: [E('you', 'app', 'Start'), E('app', 'vm', 'docker run'), E('vm', 'emu', ''), E('tools', 'api', 'HTTP'), E('api', 'emu', ''), E('emu', 'data', 'keep data')],
    steps: [
      { t: 'You press Start; the app runs the emulator container.', n: ['you', 'app', 'vm'], e: ['you>app', 'app>vm'] },
      { t: 'The emulator comes up inside the Docker VM in a second or two.', n: ['vm', 'emu'], e: ['vm>emu'] },
      { t: 'Your tools use it through localhost with fake keys.', n: ['tools', 'api', 'emu'], e: ['tools>api', 'api>emu'] },
      { t: 'With "keep data" on, state is saved in a volume.', n: ['emu', 'data'], e: ['emu>data'] },
    ] },
  { id: 'storage', icon: 'folder', title: 'External drives', summary: "Run all of Docker from an APFS drive, protected against unplugging.",
    nodes: [
      N('mac', 110, 100, 'mac', 'chip', 'Your Mac', 'Linux system + saved state', 'The small Linux system (about 1.5 GB) and Colima Control\'s records of what was running stay on the Mac, so they survive the drive being unplugged.', 'settings/storage'),
      N('move', 350, 100, 'app', 'disk', "Move Docker's disk", 'copy → checksum → switch', 'Docker stops, its disk is copied to the drive (only used blocks), verified with SHA-256, then Docker starts from the drive. The Mac copy is deleted only after that start succeeds.', 'settings/storage'),
      N('ext', 590, 100, 'data', 'disk', 'APFS drive', 'images, containers, volumes, cache', "Everything Docker stores lives here: images, containers, volumes and build cache. The disk can grow to the size of the drive.", 'settings/storage'),
      N('guard', 350, 290, 'warn', 'shield', 'Eject guard', 'Finder eject waits', 'When you eject from Finder, macOS asks Colima Control first. It refuses until Docker has stopped cleanly, then ejects the drive itself.', 'settings/storage'),
      N('pull', 590, 290, 'warn', 'alert', 'Cable pulled', 'hold state, stop VM', 'If the drive vanishes anyway, the list of running containers is already saved on the Mac and the VM is stopped at once. Docker flushes writes every 3 s, so only seconds are at stake.', 'settings/storage'),
      N('back', 830, 290, 'app', 'pulse', 'Plugged back in', 'check → repair → restart', 'Docker starts, its disk is checked and repaired with e2fsck, then the saved containers start again. Docker refuses to start while the drive is missing.', 'settings/storage'),
      N('cont', 830, 100, 'vm', 'box', 'Containers', 'running again', 'Containers come back with their data. Volumes are never deleted by any of this.', 'containers'),
      N('vol', 110, 290, 'data', 'db', 'ExFAT drives', 'datasets, backups', 'Drives that are not APFS can still hold external volumes, datasets, models and backups, just not Docker\'s whole disk.', 'volumes'),
    ],
    edges: [E('mac', 'move', 'stop Docker'), E('move', 'ext', 'verified copy'), E('ext', 'cont', 'runs'), E('guard', 'ext', 'clean eject'), E('ext', 'pull', 'unplugged'), E('pull', 'back', 'replug'), E('back', 'cont', 'resume'), E('pull', 'mac', 'state saved')],
    steps: [
      { t: "Move Docker's disk to the APFS drive: copied, checksummed, then switched.", n: ['mac', 'move', 'ext'], e: ['mac>move', 'move>ext'] },
      { t: 'Docker now runs entirely from the drive, so your Mac stays free.', n: ['ext', 'cont'], e: ['ext>cont'] },
      { t: 'Eject in Finder: the guard stops Docker cleanly first, then ejects.', n: ['guard', 'ext'], e: ['guard>ext'] },
      { t: 'Cable pulled: what was running is saved on the Mac and the VM stops.', n: ['ext', 'pull', 'mac'], e: ['ext>pull', 'pull>mac'] },
      { t: 'Plug it back in: the disk is checked and repaired, and everything restarts.', n: ['pull', 'back', 'cont'], e: ['pull>back', 'back>cont'] },
    ] },
  { id: 'backups', icon: 'db', title: 'Backups & restore', summary: 'How a volume is backed up and safely restored.',
    nodes: [
      N('vol', 90, 200, 'data', 'db', 'Volume', 'your data', 'Pick any volume in Volumes and press Back up.', 'volumes'),
      N('stop', 300, 80, 'warn', 'stop', 'Stop users', 'consistent copy', 'Containers using the volume must be stopped first so the copy is consistent.', 'containers'),
      N('helper', 300, 320, 'vm', 'box', 'Helper container', 'alpine · no network', 'A tiny throwaway container mounts the volume read-only and streams a tar archive.'),
      N('tar', 520, 200, 'app', 'shield', 'Archive + SHA-256', 'checksum recorded', 'The archive gets a SHA-256 checksum so a restore can prove the file is intact.'),
      N('where', 740, 200, 'data', 'folder', 'Saved', 'this Mac or external drive', 'Saved privately on this Mac, or on an external drive if you chose "Save backups here".', 'settings/storage'),
      N('restore', 940, 200, 'app', 'restart', 'Restore', 'into a NEW volume', 'Restore verifies the checksum and always creates a new volume; existing volumes are never overwritten.', 'volumes/backups'),
    ],
    edges: [E('stop', 'vol', ''), E('vol', 'helper', 'read-only'), E('helper', 'tar', 'stream'), E('tar', 'where', 'save'), E('where', 'restore', 'verify')],
    steps: [
      { t: 'Stop the containers that use the volume so nothing changes mid-copy.', n: ['stop', 'vol'], e: ['stop>vol'] },
      { t: 'A helper container mounts it read-only, with no network, and streams it out.', n: ['vol', 'helper'], e: ['vol>helper'] },
      { t: 'The archive is checksummed with SHA-256…', n: ['helper', 'tar'], e: ['helper>tar'] },
      { t: '…and saved on this Mac or your external drive.', n: ['tar', 'where'], e: ['tar>where'] },
      { t: 'Restore checks the checksum and writes into a brand-new volume.', n: ['where', 'restore'], e: ['where>restore'] },
    ] },
  { id: 'events', icon: 'bell', title: 'Alerts & auto-heal', summary: 'How you hear about crashes and out-of-memory kills.',
    nodes: [
      N('engine', 90, 200, 'vm', 'box', 'Docker engine', 'emits events', 'Docker reports container starts, exits, OOM kills and health changes as events.'),
      N('watch', 320, 200, 'app', 'eye', 'Event watcher', 'one idle process', 'A single "docker events" stream: it uses no CPU while nothing happens.', 'activity'),
      N('feed', 560, 70, 'app', 'logs', 'Activity feed', 'what happened', 'Every event appears in Activity and the newest on Home.', 'activity'),
      N('notify', 560, 200, 'user', 'bell', 'macOS notification', 'OOM, unhealthy, failed build', 'Important events pop up as notifications (you can turn this off).', 'activity'),
      N('heal', 560, 330, 'app', 'restart', 'Auto-heal', 'opt-in · max 3/hour', 'Restarts a container whose health check fails, with a 5-minute cooldown and at most 3 times an hour.', 'activity'),
      N('you', 800, 200, 'user', 'phone', 'You', 'see it, fix it', 'Open the container panel and use Diagnose to see why it failed.', 'containers'),
    ],
    edges: [E('engine', 'watch', 'event'), E('watch', 'feed', ''), E('watch', 'notify', ''), E('watch', 'heal', 'unhealthy'), E('notify', 'you', ''), E('heal', 'engine', 'restart', { bend: -90 })],
    steps: [
      { t: 'Docker emits an event: a crash, an OOM kill or a failed health check.', n: ['engine', 'watch'], e: ['engine>watch'] },
      { t: 'The watcher records it in Activity…', n: ['watch', 'feed'], e: ['watch>feed'] },
      { t: '…and sends a macOS notification for the serious ones.', n: ['watch', 'notify', 'you'], e: ['watch>notify', 'notify>you'] },
      { t: 'If auto-heal is on, an unhealthy container is restarted (rate-limited).', n: ['watch', 'heal', 'engine'], e: ['watch>heal', 'heal>engine'] },
    ] },
  { id: 'ai', icon: 'sparkles', title: 'Gemini troubleshooting', summary: 'How AI advice is gathered, checked and applied.',
    nodes: [
      N('snap', 90, 200, 'app', 'chip', 'Snapshot', 'numbers & states only', 'VM and Mac memory, swap, disk, settings and container memory/OOM counts. Never logs, environment variables, mounts or paths.', 'memory/ai'),
      N('preview', 90, 340, 'user', 'eye', 'What gets sent?', 'see it first', 'Shows the exact snapshot before anything leaves your Mac.', 'memory/ai'),
      N('gemini', 320, 200, 'ext', 'sparkles', 'Gemini 3.8 Flash', 'Google API', 'Gets the snapshot and returns structured findings and recommendations. Your key is stored only on this Mac.', 'settings/ai'),
      N('check', 550, 200, 'app', 'shield', 'Validation', 'real names, safe values', 'Recommendations must name real containers, use bounded values and allowed actions. Anything else is dropped.'),
      N('recs', 780, 110, 'app', 'logs', 'Recommendations', 'ranked fixes', 'Each fix explains why and has an Apply button.', 'memory/ai'),
      N('you', 780, 300, 'user', 'check', 'You click Apply', 'and confirm', 'Nothing runs until you click and confirm. Gemini can only suggest.'),
    ],
    edges: [E('preview', 'snap', ''), E('snap', 'gemini', 'HTTPS'), E('gemini', 'check', 'advice'), E('check', 'recs', 'safe only'), E('recs', 'you', '')],
    steps: [
      { t: 'A snapshot of numbers and states is collected. You can preview it first.', n: ['snap', 'preview'], e: ['preview>snap'] },
      { t: 'It is sent to Gemini with your API key.', n: ['snap', 'gemini'], e: ['snap>gemini'] },
      { t: 'The answer is validated: unknown containers, unsafe values and unknown actions are dropped.', n: ['gemini', 'check'], e: ['gemini>check'] },
      { t: 'You get ranked recommendations, and nothing happens until you click Apply and confirm.', n: ['check', 'recs', 'you'], e: ['check>recs', 'recs>you'] },
    ] },
  { id: 'remote', icon: 'phone', title: 'iPad & remote access', summary: 'Controlling this Mac from your iPad over Tailscale.',
    nodes: [
      N('ipad', 90, 200, 'user', 'phone', 'iPad Safari', 'or another device', 'Open the pairing link once; afterwards use the Home Screen icon.', 'settings/remote'),
      N('ts', 300, 200, 'ext', 'network', 'Tailscale', 'encrypted private network', 'Your devices talk over an encrypted WireGuard network, not your Wi-Fi or the internet.', 'settings/remote'),
      N('whois', 520, 80, 'app', 'shield', 'Identity check', 'same Tailscale account?', 'Every request is checked with "tailscale whois"; devices on other accounts are refused.'),
      N('cookie', 520, 320, 'app', 'key', 'Pairing cookie', '30 days', 'The pairing link sets a private cookie. "New link" unpairs every device.', 'settings/remote'),
      N('dash', 740, 200, 'app', 'home', 'Dashboard', 'Mac\'s Tailscale IP :8484', 'The same dashboard, served only on the Tailscale address. Remote settings can only be changed on the Mac.', 'settings/remote'),
      N('ports', 940, 200, 'vm', 'external', 'Shared app ports', 'tailscale serve', 'Optionally share a container\'s port so http://your-mac:8080 opens on the iPad.', 'settings/remote'),
    ],
    edges: [E('ipad', 'ts', ''), E('ts', 'whois', ''), E('ts', 'cookie', ''), E('whois', 'dash', 'ok'), E('cookie', 'dash', 'ok'), E('dash', 'ports', '')],
    steps: [
      { t: 'Your iPad connects through Tailscale\'s encrypted network.', n: ['ipad', 'ts'], e: ['ipad>ts'] },
      { t: 'The Mac checks the device belongs to your Tailscale account…', n: ['ts', 'whois'], e: ['ts>whois'] },
      { t: '…and that it was paired (secret cookie from the pairing link).', n: ['ts', 'cookie'], e: ['ts>cookie'] },
      { t: 'Then you get the full dashboard. Containers still run on the Mac.', n: ['whois', 'cookie', 'dash'], e: ['whois>dash', 'cookie>dash'] },
      { t: 'Shared ports let the iPad open apps running in your containers.', n: ['dash', 'ports'], e: ['dash>ports'] },
    ] },
  { id: 'security', icon: 'shield', title: 'Safety & security', summary: 'Why a click here cannot do more than you intended.',
    nodes: [
      N('page', 90, 230, 'app', 'home', 'This page', 'sends a request', 'Every button sends a small JSON request to the local backend.'),
      N('token', 320, 80, 'app', 'key', 'Secret token', 'new every launch', 'Only this page knows the token, so other websites cannot use the backend.'),
      N('origin', 320, 320, 'app', 'shield', 'Origin & Host', 'checked every time', 'Requests from other sites or unexpected host names are refused (blocks DNS-rebinding).'),
      N('allow', 550, 200, 'app', 'check', 'Allowlist', 'known actions only', 'Only named actions exist. Names, paths, ports and sizes are validated.'),
      N('args', 770, 200, 'mac', 'logs', 'Argument lists', 'never a shell', 'Commands run as fixed argument lists, so text you type can never become a command.'),
      N('confirm', 90, 60, 'warn', 'alert', 'Confirmations', 'before anything risky', 'Deleting, stopping and cleaning ask first. Deleting a volume needs its name typed.'),
      N('docker', 970, 320, 'vm', 'box', 'Docker / Colima', 'does the work', 'Only after all checks does the command reach Colima or Docker.'),
    ],
    edges: [E('page', 'token', ''), E('page', 'origin', ''), E('token', 'allow', ''), E('origin', 'allow', ''), E('allow', 'args', ''), E('args', 'docker', ''), E('confirm', 'page', 'you agree')],
    steps: [
      { t: 'Risky actions ask you to confirm first.', n: ['confirm', 'page'], e: ['confirm>page'] },
      { t: 'The request must carry this session\'s secret token and come from this page.', n: ['page', 'token', 'origin'], e: ['page>token', 'page>origin'] },
      { t: 'Only allowlisted actions with validated values are accepted.', n: ['token', 'origin', 'allow'], e: ['token>allow', 'origin>allow'] },
      { t: 'Commands are built as argument lists, never through a shell, and only then reach Docker.', n: ['allow', 'args', 'docker'], e: ['allow>args', 'args>docker'] },
    ] },
];

/* ───────── renderer ───────── */
const SVGNS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); kids.forEach(k => k && e.append(k)); return e };
const NW = 168, NH = 58;
function anchor(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y; if (!dx && !dy) return { x: a.x, y: a.y };
  const t = Math.min(dx ? (NW / 2 + 4) / Math.abs(dx) : Infinity, dy ? (NH / 2 + 4) / Math.abs(dy) : Infinity);
  return { x: a.x + dx * t, y: a.y + dy * t };
}
const SX = 1.16;  // horizontal breathing room between boxes
function drawDiagram(topic, onNode) {
  topic = { ...topic, nodes: topic.nodes.map(n => ({ ...n, x: Math.round(n.x * SX) })) };
  const W = Math.max(1000, ...topic.nodes.map(n => n.x + NW / 2 + 20)), H = Math.max(...topic.nodes.map(n => n.y + NH / 2 + 30));
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'flow', role: 'img', 'aria-label': topic.title + ' diagram' });
  svg.append(sv('defs', {}, ...['idle', 'on'].map(k => sv('marker', { id: 'arrow-' + k, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, sv('path', { d: 'M0,0 L10,5 L0,10 z', fill: k === 'on' ? '#1d63ed' : '#b8c2d1' })))));
  const byId = Object.fromEntries(topic.nodes.map(n => [n.id, n])), edgeEls = {}, nodeEls = {};
  const gEdges = sv('g'), gNodes = sv('g');
  topic.edges.forEach(e => {
    const a = byId[e.from], b = byId[e.to], p1 = anchor(a, b), p2 = anchor(b, a);
    const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2, len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1, bend = e.bend || 0;
    const cx = mx - (p2.y - p1.y) / len * bend, cy = my + (p2.x - p1.x) / len * bend;
    const path = sv('path', { d: `M${p1.x},${p1.y} Q${cx},${cy} ${p2.x},${p2.y}`, class: 'edge', 'marker-end': 'url(#arrow-idle)' });
    const g = sv('g', { class: 'edge-g' }, path);
    if (e.label && len > e.label.length * 6.4 + 30) { const lx = (p1.x + 2 * cx + p2.x) / 4, ly = (p1.y + 2 * cy + p2.y) / 4, w = e.label.length * 6.4 + 14; g.append(sv('rect', { x: lx - w / 2, y: ly - 10, width: w, height: 20, rx: 10, class: 'edge-label-bg' }), sv('text', { x: lx, y: ly + 4, 'text-anchor': 'middle', class: 'edge-label' }, document.createTextNode(e.label))) }
    edgeEls[e.from + '>' + e.to] = g; gEdges.append(g);
  });
  topic.nodes.forEach(n => {
    const [c, soft] = KIND[n.kind] || KIND.app;
    const g = sv('g', { class: 'node', transform: `translate(${n.x - NW / 2},${n.y - NH / 2})`, tabindex: 0, role: 'button', 'aria-label': n.label });
    g.append(sv('rect', { width: NW, height: NH, rx: 12, class: 'node-box', style: `--c:${c}` }), sv('rect', { x: 10, y: 13, width: 32, height: 32, rx: 9, fill: soft }));
    const icon = ic(n.icon); icon.setAttribute('x', 18); icon.setAttribute('y', 21); icon.setAttribute('width', 16); icon.setAttribute('height', 16); icon.style.color = c; g.append(icon);
    g.append(sv('text', { x: 52, y: n.sub ? 26 : 34, class: 'node-label' }, document.createTextNode(n.label)));
    if (n.sub) g.append(sv('text', { x: 52, y: 43, class: 'node-sub' }, document.createTextNode(n.sub)));
    g.addEventListener('click', () => onNode(n)); g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onNode(n) } });
    nodeEls[n.id] = g; gNodes.append(g);
  });
  svg.append(gEdges, gNodes);
  const highlight = (nodes, edges) => {
    const any = nodes && nodes.length;
    Object.entries(nodeEls).forEach(([id, g]) => { g.classList.toggle('on', !!any && nodes.includes(id)); g.classList.toggle('dim', !!any && !nodes.includes(id)) });
    Object.entries(edgeEls).forEach(([id, g]) => { const on = !!edges && edges.includes(id); g.classList.toggle('on', on); g.classList.toggle('dim', !!any && !on); g.querySelector('path').setAttribute('marker-end', on ? 'url(#arrow-on)' : 'url(#arrow-idle)') });
  };
  return { svg, highlight, edgesOf: id => topic.edges.filter(e => e.from === id || e.to === id).map(e => e.from + '>' + e.to) };
}
let learnKeys = null;
const copyBtn = c => B('', () => navigator.clipboard.writeText(c).then(() => toast('Command copied', 'ok'), () => toast('Copy not allowed here', 'bad')), { cls: 'sm ghost icon', icon: 'copy', title: 'Copy command' });
function commandsCard(id) {
  const list = COMMANDS[id]; if (!list) return null;
  return card('Commands behind this', [h('p', { class: 'hint', style: 'margin:0 0 10px' }, CMD_NOTE, ' ', h('a', { href: '#/learn/commands' }, 'See all commands →')), commandList(list, h, copyBtn)]);
}
function viewCommands(root, nav) {
  const st = S('cmds');
  const body = h('div', {});
  const draw = () => {
    const t = st.q.trim().toLowerCase(), m = x => !t || (x.c + ' ' + x.d).toLowerCase().includes(t);
    const parts = TOPICS.filter(tp => (COMMANDS[tp.id] || []).some(m)).map(tp => h('section', { class: 'cmd-group' },
      h('h3', {}, ic(tp.icon), h('a', { href: '#/learn/' + tp.id }, tp.title)), commandList(COMMANDS[tp.id].filter(m), h, copyBtn)));
    body.replaceChildren(...(parts.length ? parts : [h('p', { class: 'muted' }, 'No command matches "' + st.q + '".')]));
  };
  st.redraw = draw; draw();
  const total = Object.values(COMMANDS).reduce((n, l) => n + l.length, 0);
  root.append(h('div', { class: 'learn' }, nav, h('div', { class: 'learn-main' },
    card(null, [h('h2', {}, 'Command reference'), h('p', { style: 'margin:3px 0 12px;font-size:13px' }, `Every command Colima Control runs for you (${total} in all), what it does and how it works. You can copy any of them into Terminal.`),
      h('p', { class: 'hint', style: 'margin:0 0 12px' }, CMD_NOTE, ' Commands marked "changes things" start, stop, create or delete something.'),
      h('div', { class: 'toolbar' }, searchBox(st, 'Search commands, e.g. prune, k3d, swap'))]),
    card(null, body))));
}
function viewLearn(root, args) {
  const topic = TOPICS.find(t => t.id === args[0]) || TOPICS[0];
  root.append(pageHead('How it works', 'Click any box to see what it does, or press Play to walk through the process step by step.'));
  const nav = h('nav', { class: 'learn-nav' }, TOPICS.map(t => h('a', { href: '#/learn/' + t.id, class: 'learn-topic' + (t.id === topic.id && args[0] !== 'commands' ? ' on' : '') }, ic(t.icon), h('span', {}, t.title))),
    h('a', { href: '#/learn/commands', class: 'learn-topic cmd-link' + (args[0] === 'commands' ? ' on' : '') }, ic('logs'), h('span', {}, 'All commands')));
  if (args[0] === 'commands') return viewCommands(root, nav);
  let step = -1, timer = null;
  const counter = h('span', { class: 'muted', style: 'font-size:12.5px;min-width:70px;text-align:center' });
  const detail = h('div', { class: 'learn-detail' }), stepList = h('ol', { class: 'learn-steps' });
  const dia = drawDiagram(topic, n => { stop(); step = -1; markSteps(); dia.highlight([n.id, ...dia.edgesOf(n.id).flatMap(e => e.split('>'))], dia.edgesOf(n.id)); showNode(n) });
  const playBtn = B('Play', () => timer ? stop() : play(), { cls: 'primary sm', icon: 'play' });
  const showNode = n => { const [c] = KIND[n.kind] || KIND.app; detail.replaceChildren(h('div', { class: 'learn-detail-head' }, h('span', { class: 'dot', style: `background:${c}` }), h('b', {}, n.label)), n.sub ? h('div', { class: 'muted', style: 'font-size:12.5px;margin:2px 0 8px' }, n.sub) : null, h('p', {}, n.d), n.go ? h('div', { class: 'actions', style: 'margin-top:12px' }, B('Open in Colima Control', () => go(n.go), { cls: 'sm', icon: 'external' })) : null) };
  const showIntro = () => detail.replaceChildren(h('b', {}, topic.title), h('p', { style: 'margin-top:6px' }, topic.summary), h('p', { class: 'hint' }, 'Tip: click a box, or use ← → to move through the steps.'));
  const markSteps = () => { stepList.querySelectorAll('li').forEach((li, i) => li.classList.toggle('on', i === step)); counter.textContent = step < 0 ? `${topic.steps.length} steps` : `Step ${step + 1} of ${topic.steps.length}` };
  const goStep = i => { step = Math.max(-1, Math.min(i, topic.steps.length - 1)); markSteps(); if (step < 0) { dia.highlight(null, null); showIntro(); return } const s = topic.steps[step]; dia.highlight(s.n, s.e || []); const n = topic.nodes.find(x => x.id === s.n[s.n.length - 1]); detail.replaceChildren(h('div', { class: 'learn-detail-head' }, h('span', { class: 'num' }, step + 1), h('b', {}, s.t)), n ? h('p', { class: 'hint', style: 'margin-top:10px' }, n.label + ': ' + n.d) : null, n && n.go ? h('div', { class: 'actions', style: 'margin-top:12px' }, B('Open in Colima Control', () => go(n.go), { cls: 'sm', icon: 'external' })) : null) };
  function play() { if (step >= topic.steps.length - 1) step = -1; goStep(step + 1); playBtn.replaceChildren(ic('stop'), h('span', {}, 'Pause')); timer = setInterval(() => { if (step >= topic.steps.length - 1) return stop(); goStep(step + 1) }, 2600); viewTimers.push(timer) }
  function stop() { if (timer) clearInterval(timer); timer = null; playBtn.replaceChildren(ic('play'), h('span', {}, 'Play')) }
  topic.steps.forEach((s, i) => { const li = h('li', {}, h('span', { class: 'num' }, i + 1), h('span', {}, s.t)); li.onclick = () => { stop(); goStep(i) }; stepList.append(li) });
  const main = h('div', { class: 'learn-main' },
    card(null, [h('div', { class: 'learn-head' }, h('div', {}, h('h2', {}, topic.title), h('p', { style: 'margin-top:3px;font-size:13px' }, topic.summary)),
      h('div', { class: 'actions' }, B('', () => { stop(); goStep(step - 1) }, { cls: 'sm icon', icon: 'back', title: 'Previous step' }), counter, B('', () => { stop(); goStep(step + 1) }, { cls: 'sm icon', icon: 'play', title: 'Next step' }), playBtn, B('Reset', () => { stop(); goStep(-1) }, { cls: 'sm ghost' }))),
      h('div', { class: 'flow-wrap' }, dia.svg),
      h('div', { class: 'legend learn-legend' }, [['user', 'You'], ['app', 'Colima Control'], ['mac', 'macOS'], ['vm', 'Linux VM / Docker'], ['data', 'Storage'], ['ext', 'Online service'], ['warn', 'Safety']].filter(([k]) => topic.nodes.some(n => n.kind === k)).map(([k, l]) => h('span', { style: `--c:${KIND[k][0]}` }, l)))]),
    h('div', { class: 'grid2' }, card('Steps', stepList), card('Details', detail)));
  main.append(guideCard(topic.id) || '', commandsCard(topic.id) || '');
  root.append(h('div', { class: 'learn' }, nav, main));
  goStep(+args[1] > 0 ? +args[1] - 1 : -1);
  if (learnKeys) document.removeEventListener('keydown', learnKeys);
  learnKeys = e => { if (route().id !== 'learn' || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') || document.querySelector('.modal,.palette')) return; if (e.key === 'ArrowRight') { stop(); goStep(step + 1) } else if (e.key === 'ArrowLeft') { stop(); goStep(step - 1) } };
  document.addEventListener('keydown', learnKeys);
}

/* ───────── detailed guides (shown under each diagram) ───────── */
const GUIDE = {
  overview: [
    { h: 'What Colima Control is', p: ['Colima Control is a lightweight replacement for Docker Desktop. It gives you a visual way to run and manage containers, but the actual work is done by two free command-line tools that are already on your Mac: Colima (which runs a small Linux virtual machine) and Docker (which runs containers inside it).', 'The app itself is just a web page and a tiny Python program. Together they use about 30 MB of memory and no CPU while idle, compared with the hundreds of megabytes a full desktop app typically needs.'] },
    { h: 'Why there is a virtual machine', p: ['Containers are a Linux feature. macOS cannot run Linux containers directly, so Colima starts a minimal Linux VM using Apple\'s built-in Virtualization framework (the same technology Apple uses for its own virtual machines). Docker runs inside that VM. Everything you see as "containers", "images" and "volumes" lives inside it.'] },
    { h: 'The pieces, from you to your app', li: ['This page: buttons, tables and diagrams. It never touches Docker itself.', 'Local backend (control.py): listens only on 127.0.0.1, checks every request, and runs fixed colima/docker commands.', 'colima and docker CLIs: the same commands you could type in Terminal.', 'Colima VM: Linux, with a fixed amount of CPU, memory and disk you choose in Settings.', 'Docker engine: inside the VM; builds images and runs containers.', 'VM data disk: one file on your Mac holding images, containers, volumes and build cache.', 'Shared folders: your home folder (and any external drive you connect) appear inside the VM, so containers can use your files.'] },
    { h: 'Three ways to open it', li: ['The app in /Applications: its own window plus a menu-bar icon (Start/Stop Docker, Quit).', 'Start.command: opens the same dashboard in your browser.', 'Your iPad: through Tailscale, after pairing (Settings → Remote access).'] },
    { h: 'Good to know', li: ['Quitting Colima Control does not stop Docker. Your containers keep running until you press Stop Docker.', 'Automations (memory guard, maintenance, auto-run builds, alerts) only run while the dashboard is open.', 'Everything is local. Only two optional features talk to the internet: Gemini (when you ask it) and Tailscale (for your own devices).'] },
  ],
  start: [
    { h: 'What Start actually does', p: ['Pressing Start runs "colima start" for your profile (normally "default"). Colima boots the Linux VM, mounts your shared folders, starts the Docker engine and registers a docker context named "colima" so the docker command in Terminal points at it. A cold start takes roughly 10–30 seconds.'] },
    { h: 'Your settings are kept', p: ['Start always reuses the CPU, memory and disk size saved for the profile. To change them, open Settings → General → Resources and press Apply. That stops Docker and starts it again with the new values. Disk size can grow but never shrink; memory and CPU can go either way.'] },
    { h: 'The safety check before starting', p: ['If you connected an external drive to Docker and it is unplugged, the start is refused with a message telling you which drive is missing. Starting without it could make containers lose access to their data or fail in confusing ways. Plug the drive in, or choose "Start Docker without it" in Settings → Storage.'] },
    { h: 'What Stop does', li: ['Stops every running container (they get a normal shutdown signal; exit code 143 is expected and is not a crash).', 'Shuts the VM down and frees the memory it was using back to macOS.', 'Keeps images, volumes, containers, settings and backups exactly as they were.', 'Removes the "colima" docker context until the next start, so docker in Terminal shows an error while stopped. That is normal.'] },
    { h: 'Tips', li: ['If Start seems stuck, open Output (bottom right) to see Colima\'s messages.', 'Containers with a restart policy (for example restart: unless-stopped in Compose) come back automatically after Start.', 'Restart is Stop followed by Start; use it after changing VM-level settings or if Docker behaves oddly.'] },
  ],
  run: [
    { h: 'Images vs containers', p: ['An image is a read-only package: an app plus everything it needs (files, libraries, default command). A container is a running copy of an image with its own small writable layer on top. You can start many containers from one image, and removing a container does not remove its image.'] },
    { h: 'What happens when you press Run', li: ['If the image is not on your Mac yet, Docker downloads it from a registry (Docker Hub by default).', 'Docker creates the container with the name you chose and starts it in the background ("detached").', 'If you picked a port like 8080:80, port 8080 on your Mac forwards to port 80 in the container, bound to 127.0.0.1 so only this Mac can reach it.', 'If you picked a volume, it is mounted at the path you chose (default /data).'] },
    { h: 'Where data goes', p: ['Anything a container writes outside a volume lives in its writable layer and disappears when the container is removed. For anything you want to keep (databases, uploads, models), use a volume. Volumes survive container removal and can be backed up from the Volumes page.'] },
    { h: 'Reading container states', li: ['Running / Healthy: working. "Healthy" means its own health check passes.', 'Exited: stopped normally (exit code 0, or 143/130 when it was asked to stop).', 'Killed · 137: forcibly killed, often out of memory or a stop timeout. Check Diagnose.', 'Crashed · N: exited with an error code. Open Logs and Diagnose.', 'Unhealthy: running, but its health check fails.'] },
    { h: 'Tips', li: ['Click a container to open its panel: Overview, Logs (with Follow), Inspect and Diagnose.', 'Select several containers with the checkboxes for bulk start, stop or remove.', 'Removing a container never deletes its volumes.'] },
  ],
  memory: [
    { h: 'Two levels of memory', p: ['Your Mac has physical RAM. When Docker starts, the Colima VM reserves a fixed slice of it (for example 2 GiB). Containers can only use memory inside that slice. If the slice is too small, containers get killed; if it is too big, your Mac has less memory for everything else.'] },
    { h: 'What the numbers mean', li: ['Apps: memory containers and the VM system actually use.', 'Cache: recently read files kept in memory. Linux gives it back automatically when something needs it, so it is not "wasted".', 'Available: what can be used right now, including freeable cache. This is the number that matters.', 'Pressure: the share of time processes were stalled waiting for memory. Near 0% is healthy; sustained high values mean the VM needs more RAM.', 'Swap: disk space used as overflow memory, if you enabled a swap file.'] },
    { h: 'The tools, from gentle to strong', li: ['Free memory now: drops the page cache and compacts memory. Safe and instant; file reads are briefly slower afterwards.', 'Swap file (Automation): 1–2 GiB is a good safety net. Without swap, a full VM kills a container; with swap it slows down instead.', 'Container limits: cap one container (for example 512 MiB) so it cannot starve the rest. Too low a limit kills that container.', 'Memory guard (Automation): every 30 seconds, frees cache under pressure and can raise limits that are nearly full while the VM has room.', 'More VM memory (Settings → General): the real fix when your workloads genuinely need more.'] },
    { h: 'What happens when memory runs out', p: ['If RAM and swap are both exhausted, the Linux kernel\'s OOM ("out of memory") killer stops a process, usually the biggest container. You will see "Killed · 137" or an OOM event in Activity, and a notification if alerts are on. Memory → Ask Gemini can analyse why it happened.'] },
    { h: 'Giving memory back to your Mac', p: ['Memory freed inside the VM is not always returned to macOS immediately. If your Mac is short on memory while the VM sits mostly idle, lower the VM memory in Settings → General. Stopping Docker returns all of it.'] },
  ],
  disk: [
    { h: 'Where Docker keeps its data', p: ['Everything Docker stores (images, image layers, build cache, container files, logs and volumes) lives on the VM\'s data disk. On your Mac this is a single sparse file in ~/.colima/_lima/_disks. "Sparse" means it only takes the space actually written, not its full virtual size (for example 100 GB virtual, 35 GB real).'] },
    { h: 'Why deleting does not free Mac space by itself', p: ['When Docker deletes an image, the space becomes free inside the VM, but the file on your Mac stays the same size; the VM never told macOS those blocks are empty. Return space to macOS runs fstrim inside the VM, which does exactly that, and the file shrinks. It deletes nothing. In testing it returned 2.3 GB.'] },
    { h: 'What Clean up can remove', li: ['Build cache: leftovers from docker build. Safe; future builds may be slower the first time.', 'Untagged images: old versions replaced by rebuilds. Safe.', 'Unused images: images no container uses. Safe; they are pulled or built again when needed.', 'Stopped containers: their writable layers. Their volumes are kept.', 'Unused networks: safe.', 'Container logs: empties log files. Containers keep running.', 'Never: volumes. Your data is only deleted when you delete a volume yourself.'] },
    { h: 'Automatic cleanup', li: ['Disk → Automatic cleanup: when the Docker disk passes a threshold (70/80/90%), build cache and untagged images are removed and the space is returned to macOS.', 'Memory → Automation → Daily maintenance: once a day at the hour you pick, free memory and optionally clean (standard or complete).'] },
    { h: 'Tips', li: ['Check Disk → What uses space before cleaning; images are usually the biggest item.', 'Home warns when your Mac drops below 20 GB free.', 'For big data that does not need to be fast, use an external drive (see "External drives").'] },
  ],
  builds: [
    { h: 'What a workflow is', p: ['A workflow is a saved, repeatable recipe: an ordered list of steps that builds, tests and deploys your app. Instead of typing the same commands every time, you press Run, or let it run automatically when your files change.'] },
    { h: 'The step types', li: ['Git pull: fetch the latest code (fast-forward only, so it never merges for you).', 'Build image: docker build with optional Dockerfile path, build arguments, platform (e.g. linux/amd64 for Intel servers) and no-cache.', 'Run tests in a container: your test command (e.g. npm test) runs inside a throwaway container from the image. Optionally your project folder is mounted at /workspace.', 'Tag image / Push image: name the image for a registry and upload it (log in with docker login first).', 'Compose up / down: deploy or stop a Compose project, optionally pulling newer base images first.', 'Replace running container: stop and remove the old container, start the new image with the same name and port.', 'Wait for HTTP health: poll a URL on this Mac until it answers, or fail after a timeout.', 'Prune build cache / Free VM memory: housekeeping.'] },
    { h: 'How a run behaves', li: ['Steps run one at a time, in order. The first failing step stops the run; later steps are skipped, unless you ticked "Keep going if this step fails".', 'The run page shows each step\'s status and duration plus the live output. You can cancel at any time.', 'Runs are kept in History. A failed run sends a notification.', 'Auto-run checks your project folder every 10 seconds and ignores .git, node_modules, virtual environments and build output folders.'] },
    { h: 'Why it is safe', p: ['There is no free-form shell script. Each step is a fixed command built from validated fields, and the only free-form text (the test command) runs inside a container, never on your Mac.'] },
    { h: 'Getting started', li: ['Builds → pick a template (Build & run a Dockerfile, Deploy a Compose project, Build, test & push).', 'Enter your project folder once in Basics; every step uses it.', 'Adjust the image tag and port, then Save & run.'] },
  ],
  projects: [
    { h: 'What a Compose project is', p: ['Many apps need several containers working together, for example a web server, a database and a worker. Docker Compose describes them in one compose.yaml file. A Project in Colima Control is a folder with such a file that you have registered.'] },
    { h: 'What you can do', li: ['Deploy: docker compose up -d --build. Builds images if needed and starts every service in the background.', 'Stop: stops the services; containers, volumes and networks are kept.', 'Logs: streams the latest log lines of all services as a job you can watch.', 'Services: each service\'s container, state, health check result and clickable ports.', 'Scale: run several copies of a service (it must not use fixed host ports or container_name).', 'Run once: start a one-off copy of a service, for migrations or seed data.'] },
    { h: 'Editing safely', li: ['Compose file: edits are validated with docker compose config before saving, and the previous version is kept. Roll back from the same tab; then Deploy to apply.', '.env: holds settings and often secrets. It is only shown when you click Show .env, is validated before saving, and the old version is backed up privately.'] },
    { h: 'Autoscaling', p: ['Optional and off by default. Every 30 seconds the average CPU of a service is checked: above your "scale up" threshold one replica is added, below the "scale down" threshold one is removed, within your minimum and maximum, with a 3-minute cooldown. An optional idle stop shuts the service down after long low CPU. Low CPU is only a hint, so avoid idle stop for databases.'] },
  ],
  kubernetes: [
    { h: 'What you get', p: ['Real Kubernetes clusters (k3s, a small certified distribution), as many as your memory allows, each in its own set of Docker containers. That makes them light: a 1-server, 1-agent cluster uses about 600 MB and starts in about a minute. Clusters do not share networks or workloads, and each can run a different Kubernetes version.'] },
    { h: 'Set up once', li: ['Install the tools: brew install k3d kubectl.', 'Give Docker at least 4 GiB (Settings) if you want two or more clusters, and add swap on the Memory page.', 'Open Kubernetes → New cluster.'] },
    { h: 'Creating a cluster', li: ['Name: becomes the kubectl context k3d-<name>.', 'Servers: 1 is normal. 3 gives a high-availability control plane and uses about three times the memory.', 'Agents: worker nodes. With 0, the server runs your workloads too.', 'Ports: 8080:80 opens http://localhost:8080 to the cluster\'s ingress (Traefik). Ports listen on 127.0.0.1 only.', 'Shared local registry: push to localhost:5050 and pull as k3d-registry.localhost:5050/<image> from every connected cluster.'] },
    { h: 'Working with it', li: ['Open shows workloads (deployments, pods, services), nodes, an Apply tab for manifests and Connect instructions.', 'Validate runs a server-side dry run: the cluster checks your manifest without changing anything.', 'Use with kubectl makes a cluster your default context. Otherwise use kubectl --context k3d-<name>.', 'Import a local image copies an image you built into one cluster, so you need no registry. Use imagePullPolicy: IfNotPresent.', 'Stop frees the cluster\'s memory and keeps everything. Start brings it back.'] },
    { h: 'Safety', li: ['The Kubernetes API listens on 127.0.0.1 with a random port and TLS client certificates from your kubeconfig.', 'Creating a cluster never changes your current kubectl context unless you tick the box.', 'Delete needs the cluster name typed. It removes the cluster\'s nodes and workloads, not your Docker images or volumes.', 'Applying a manifest can run any container image, so apply only manifests you trust.'] },
    { h: 'Memory', p: ['Clusters share the Docker VM\'s memory with your other containers. The memory guard, swap and the Memory page cover them too. Stop clusters you are not using; stopped clusters use no memory.'] },
  ],
  storage: [
    { h: "Docker's disk on an external drive", p: ["Everything Docker stores (images, containers, volumes and build cache) lives in one virtual disk. On an APFS drive, Settings → Storage → Move to <drive> puts that whole disk on the drive, so rebuilds and big projects never fill your Mac. The Linux system itself (about 1.5 GB) and Colima Control's records stay on the Mac."] },
    { h: 'How the move works', li: ['Docker stops.', 'The disk is copied to <drive>/Colima/engine. Only blocks that hold data are copied, so a 100 GB disk holding 4 GB copies in about a minute.', 'Both copies are hashed with SHA-256 and must match.', 'Docker starts from the drive, and the disk can grow to the size you chose.', 'Only after Docker answers is the copy on the Mac deleted. If anything fails, Undo move puts Docker back on the Mac copy.', 'Move back to this Mac reverses it the same way.'] },
    { h: 'Protection against unplugging', li: ['Eject from Finder: macOS asks Colima Control first. It refuses ("the drive will eject by itself"), stops Docker cleanly, then ejects the drive.', "Cable pulled or Force Eject: the list of running containers is already saved on the Mac (it is updated every 30 seconds). The VM is stopped at once so nothing half-written piles up. Docker flushes writes to the drive every 3 seconds, so only the last few seconds are at risk.", "Plugged back in: Docker starts, its disk is unmounted, checked and repaired with e2fsck (the Linux filesystem checker), mounted again, and the saved containers start. Turn off automatic restart to wait for a click instead.", 'While the drive is missing, Docker refuses to start, so it can never create an empty disk somewhere else.'] },
    { h: 'What it cannot do', p: ['Nothing can save writes that were still in flight at the moment of a pull. The ext4 journal plus the disk check keep the filesystem consistent, but a database mid-transaction may still need its own recovery (most do this automatically on start). Use Safely disconnect or Finder eject when you can.'] },
    { h: 'Other drives', li: ['Drives that are not APFS (for example ExFAT) can still be used with Docker: external volumes in Colima/volumes/<name>, folders mounted directly (-v "/Volumes/<drive>/Colima/models:/models:ro"), and backups.', 'ExFAT ran at about 76 MB/s in testing. It cannot hold Docker\'s whole disk.', 'Reformatting a drive to APFS erases it, so Colima Control never does that.'] },
  ],
  backups: [
    { h: 'What a backup is', p: ['A backup is a tar archive of everything inside one volume, saved with a SHA-256 checksum (a fingerprint that proves the file has not changed).'] },
    { h: 'How it is made', li: ['Stop containers that use the volume first, so files are not changing mid-copy. The app refuses to back up a volume that is in use.', 'A tiny alpine container mounts the volume read-only, with no network, and streams it out as tar.', 'The archive is written to this Mac (~/.colima-control/<profile>) or to your external drive if you chose "Save backups here".', 'The first backup may download the small alpine image.'] },
    { h: 'How restore works', li: ['Restore re-checks the checksum. A damaged file is refused.', 'It always creates a new volume (default name <volume>-restored). Existing volumes are never overwritten.', 'To switch an app to the restored data, point its Compose file or run command at the new volume.', 'If the backup is on an external drive, plug it in first.'] },
    { h: 'Limits', p: ['This is a file-level copy of a stopped volume. It is not a live database backup (use the database\'s own dump tool for that), not a full VM snapshot, and not tied to another machine.'] },
  ],
  events: [
    { h: 'How events are captured', p: ['Docker announces everything that happens to containers: starts, stops, crashes, OOM kills and health-check changes. Colima Control keeps one "docker events" stream open. It sits idle, using no CPU, until something happens.'] },
    { h: 'What you see', li: ['Activity → Container events: a running list with time, container and what happened. Click to open the container.', 'Home → Recent activity and Needs attention.', 'macOS notifications for out-of-memory kills, failed health checks and failed builds (Settings or Activity → Notify me).'] },
    { h: 'Auto-heal', p: ['Off by default. When on, a container whose health check reports "unhealthy" is restarted automatically, at most once every 5 minutes and no more than 3 times an hour per container, so a broken container cannot restart endlessly. Auto-heal only works for containers that define a health check.'] },
    { h: 'Notifications not showing?', p: ['Use Send test. If nothing appears, allow notifications for Script Editor in System Settings → Notifications; macOS shows script notifications under that name.'] },
  ],
  ai: [
    { h: 'What it does', p: ['Ask Gemini reviews a snapshot of your VM and containers and explains memory problems in plain language: what is wrong, how risky it is, and which fixes to try first. Each fix comes with an Apply button.'] },
    { h: 'What is sent, and what is not', li: ['Sent: VM and Mac memory numbers, swap, pressure, Docker disk usage, memory-guard settings, and for each container its name, image, state, exit code, OOM flag, restart count and memory use/limit, plus your optional problem description.', 'Never sent: logs, environment variables (secrets), file paths, mounts or labels.', 'Click "What gets sent?" to see the exact snapshot first.'] },
    { h: 'Why the advice is safe to apply', li: ['Gemini can only choose from a fixed list of actions (free memory, set swap, set a limit, stop a container, clean up, change VM memory, change Compose).', 'Every recommendation is checked: container names must exist, sizes must be in safe ranges, cleanup can never include volumes. Anything else is dropped.', 'Nothing runs until you click Apply and confirm.'] },
    { h: 'Setup', li: ['Get a key at aistudio.google.com, then paste it in Settings → AI assistant. It is stored only on this Mac (readable by your account only) and never shown again.', 'The model is gemini-3.8-flash. Container diagnostics (Containers → Diagnose) can use Gemini too, or a local Ollama model.'] },
  ],
  clouds: [
    { h: 'What it is for', p: ['Learn and test cloud code without a cloud account: create S3 buckets, queues, tables, Pub/Sub topics or Blob containers locally, run your tests against them, and throw everything away. It is free, works offline and can never touch production.'] },
    { h: 'How it works', li: ['floci is a set of open-source emulators: floci (AWS, port 4566), floci-az (Azure, 4577) and floci-gcp (GCP, 4588).', 'Each runs as one container in the Colima VM; idle they use about 15–60 MB of memory each.', 'Colima Control starts them with docker run so their port is bound to 127.0.0.1 only.', 'They also get the VM\'s Docker socket, because some services (Lambda, databases, Kubernetes) start extra containers.'] },
    { h: 'Using it from Terminal', li: ['eval "$(floci aws env)" sets AWS_ENDPOINT_URL and test keys; then aws s3 ls just works.', 'eval "$(floci gcp env)" sets STORAGE_EMULATOR_HOST, PUBSUB_EMULATOR_HOST and friends for Google client libraries.', 'eval "$(floci az env)" sets an Azure Storage connection string; run floci az setup once to let the az CLI use it.'] },
    { h: 'Clean or kept state', li: ['Default: every start is a clean, empty cloud, ideal for tests.', 'Keep data between restarts: the app adds FLOCI_STORAGE_MODE=persistent and saves state in the floci-<cloud>-data volume.', 'Reset deletes every resource but keeps the emulator running. Remove deletes the container and its data volume.'] },
    { h: 'Good to know', li: ['Install the floci command (brew install floci-io/floci/floci) for Reset and the env commands. Start and stop work without it.', 'If you run floci start yourself, the port is open to your network; the card shows a warning and Start makes it private, keeping its data.', 'Snapshots are not supported by the current floci servers yet.'] },
  ],
  remote: [
    { h: 'What it is for', p: ['Control Docker on this Mac from your iPad (or another device): start and stop containers, watch builds, free memory, all from Safari. Containers still run on the Mac; the iPad is a remote control.'] },
    { h: 'Why Tailscale', p: ['Tailscale builds an encrypted private network between your own devices, wherever they are. The dashboard listens only on the Mac\'s Tailscale address (port 8484), so nobody on your Wi-Fi or the internet can reach it.'] },
    { h: 'Three locks', li: ['Network: only Tailscale traffic reaches the dashboard.', 'Identity: every request is checked with "tailscale whois"; devices on other Tailscale accounts are refused, even if shared into your network.', 'Pairing: the device must have opened your secret pairing link, which sets a 30-day private cookie. "New link" unpairs everything.'] },
    { h: 'Setting it up', li: ['Install Tailscale on the Mac and the iPad and sign in with the same account.', 'On the Mac: Settings → Remote access → Turn on remote access → Copy link.', 'Open the link in Safari on the iPad (AirDrop or Universal Clipboard), then Share → Add to Home Screen.'] },
    { h: 'Opening container apps on the iPad', p: ['Share a container\'s port (for example 8080) in Remote access. It is then reachable at http://<your-mac>:8080 from your Tailscale devices. Unlike the dashboard, a shared app port is open to every device on your tailnet, so the app\'s own login is its only protection.'] },
    { h: 'Requirements', li: ['The dashboard must be running on the Mac, and the Mac must be awake.', 'Remote access settings can only be changed on the Mac itself.'] },
  ],
  security: [
    { h: 'Why this matters', p: ['Docker is powerful: whoever controls it can read and change files on your Mac through mounts. Colima Control is designed so that only you, through this page, can make it do anything, and only the things it is built to do.'] },
    { h: 'The layers of protection', li: ['Loopback only: the dashboard listens on 127.0.0.1, unreachable from other computers (except your own paired devices via Tailscale).', 'Secret token: a new random token every launch, known only to this page. Other websites cannot call the backend.', 'Origin and Host checks: requests from other sites or unexpected host names are refused, which blocks DNS-rebinding tricks.', 'Allowlist: only named actions exist. Names, paths, ports, sizes and container IDs are validated.', 'No shell: commands are fixed argument lists, so text you type can never become a command.', 'Confirmations: deleting, stopping and cleaning ask first. Deleting a volume needs its name typed.', 'Secrets: the Gemini key and pairing key are stored with owner-only permissions; .env is only shown when you ask.'] },
    { h: 'What remains your responsibility', li: ['Only build and run Dockerfiles and Compose files you trust. They can run any commands inside their containers.', 'Do not expose the Docker socket or shared app ports to people you do not trust.', 'Keep backups of important volumes, ideally on a second drive.'] },
  ],
};
function guideCard(topicId) {
  const g = GUIDE[topicId]; if (!g) return null;
  return card('In detail', h('div', { class: 'guide' }, g.map(s => h('section', {}, h('h3', {}, s.h), (s.p || []).map(t => h('p', {}, t)), s.li ? h('ul', {}, s.li.map(t => h('li', {}, t))) : null))));
}

/* ───────── command reference: the real commands the backend runs, per topic ─────────
   c = command you can type in Terminal, d = what it does / how it works, w = changes or deletes things. */
const CMD_NOTE = 'The app adds "--context colima" to every docker command and "--profile default" to every colima command, so it always talks to Colima even if your Terminal points elsewhere. Commands are run directly (never through a shell), with fixed arguments. Things like <name> are placeholders.';
const COMMANDS = {
  overview: [
    { c: 'colima status', d: 'Asks Colima whether the Linux VM is running, and with which runtime, CPU, memory and disk. The status pill at the bottom of the app comes from this.' },
    { c: 'docker version --format {{.Server.Version}}', d: 'Asks the Docker engine inside the VM for its version. If this answers, Docker is reachable through the colima context.' },
    { c: 'docker context ls', d: 'Lists Docker contexts. Colima creates one called "colima" that points at the socket ~/.colima/default/docker.sock.' },
  ],
  start: [
    { c: 'colima start --cpu 2 --memory 2 --disk 60 --runtime docker --vm-type vz --mount-type virtiofs', d: 'Creates or boots the VM with Apple\'s Virtualization framework (vz) and fast virtiofs file sharing, then starts Docker inside it. Memory and disk are in GiB. On an existing VM the disk can only grow.', w: 1 },
    { c: 'colima start', d: 'Boots the VM with the settings it already has. Used by "Start" when you have not changed CPU, memory or disk.' },
    { c: 'colima stop', d: 'Stops Docker cleanly, then shuts the VM down. Running containers stop; nothing is deleted.', w: 1 },
    { c: 'colima restart', d: 'Stop followed by start. Useful after changing settings or when Docker is stuck.', w: 1 },
    { c: 'colima list', d: 'Shows every Colima profile with its status, CPU, memory, disk and architecture.' },
  ],
  run: [
    { c: 'docker pull <image>', d: 'Downloads an image (for example nginx:latest) from its registry into the VM.' },
    { c: 'docker run -d --name <name> -p 127.0.0.1:8080:80 -v <volume>:/data <image>', d: 'Creates and starts a container in the background (-d). -p publishes container port 80 as localhost:8080 on your Mac; -v attaches a volume so data survives the container.', w: 1 },
    { c: 'docker ps -a --format {{json .}}', d: 'Lists all containers, including stopped ones, as JSON. The Containers page is built from this.' },
    { c: 'docker stats --no-stream --all', d: 'One snapshot of CPU, memory, network and disk I/O per container.' },
    { c: 'docker start <container>\ndocker stop <container>\ndocker restart <container>', d: 'Starts, stops (SIGTERM, then SIGKILL after 10 s) or restarts a container. Its files and settings are kept.', w: 1 },
    { c: 'docker logs --tail 200 <container>', d: 'Prints the last 200 lines the container wrote to stdout/stderr.' },
    { c: 'docker inspect <container>', d: 'Full JSON description: mounts, ports, environment, limits, health and state.' },
    { c: 'docker rm <container>', d: 'Deletes a stopped container. Its volumes are kept.', w: 1 },
  ],
  memory: [
    { c: 'colima ssh -- free -m', d: 'Runs free inside the VM to show its total, used and available memory (the VM is what actually holds your containers).' },
    { c: 'sysctl -n hw.memsize\nmemory_pressure -Q', d: 'macOS commands for the Mac\'s total RAM and how much memory pressure macOS is under.' },
    { c: 'colima ssh -- sudo sh -c "sync; echo 3 > /proc/sys/vm/drop_caches; echo 1 > /proc/sys/vm/compact_memory"', d: '"Free memory": writes pending data to disk, drops the VM\'s clean file cache, and compacts free memory so it can be handed back. Safe: only cache that can be re-read is dropped.', w: 1 },
    { c: 'colima ssh -- sudo sh -c "fallocate -l 1024M /colima-control.swap && chmod 600 /colima-control.swap && mkswap /colima-control.swap && swapon /colima-control.swap && sysctl -w vm.swappiness=20"', d: 'Adds a swap file inside the VM so a memory spike slows things down instead of killing a container. Swappiness 20 means "only swap when really needed".', w: 1 },
    { c: 'docker update --memory 512m --memory-swap 512m <container>', d: 'Changes a running container\'s memory limit without restarting it. The memory guard uses this to grow or shrink limits dynamically.', w: 1 },
  ],
  disk: [
    { c: 'docker system df', d: 'How much space images, containers, volumes and build cache use, and how much is reclaimable.' },
    { c: 'docker builder prune -a -f', d: 'Deletes all unused build cache. Builds afterwards are slower once, then cached again.', w: 1 },
    { c: 'docker image prune -f', d: 'Deletes dangling images (old layers with no tag).', w: 1 },
    { c: 'docker image prune -a -f', d: 'Deletes every image not used by a container. They can be pulled again.', w: 1 },
    { c: 'docker container prune -f\ndocker network prune -f', d: 'Deletes stopped containers and unused networks. Volumes are never pruned by the app, because they hold data.', w: 1 },
    { c: 'colima ssh -- sudo sh -c \'truncate -s 0 /var/lib/docker/containers/<id>/<id>-json.log\'', d: 'Empties a container\'s log file, which can grow to gigabytes.', w: 1 },
    { c: 'colima ssh -- sudo sh -c "sync; fstrim -v /var/lib/docker; fstrim -v /"', d: 'Tells the virtual disk which blocks are free, so the disk image file on your Mac actually shrinks. Without this, deleting images frees space inside the VM but not on the Mac.', w: 1 },
  ],
  builds: [
    { c: 'git -C <folder> pull --ff-only', d: 'Workflow step "Git pull": updates your code, refusing if it would need a merge.' },
    { c: 'docker build -t <tag> [-f Dockerfile] [--build-arg K=V] [--no-cache] [--platform linux/amd64] <folder>', d: 'Builds an image from a Dockerfile. Layers are cached, so unchanged steps are instant.' },
    { c: 'docker run --rm --network bridge [-v <folder>:/workspace -w /workspace] <image> <command>', d: 'Workflow step "Run tests": runs a throwaway container; a non-zero exit code fails the workflow.' },
    { c: 'docker tag <source> <tag>\ndocker push <tag>', d: 'Gives an image another name, then uploads it to a registry (you must be logged in with docker login).' },
    { c: 'docker stop <name>\ndocker rm <name>\ndocker run -d --name <name> -p 127.0.0.1:<port> <image>', d: 'Workflow step "Replace running container": swaps the old container for one from the new image.', w: 1 },
    { c: 'docker builder prune -f --filter until=168h', d: 'Clears build cache older than 7 days.', w: 1 },
  ],
  projects: [
    { c: 'docker compose --project-directory <folder> -p <name> up -d --build', d: 'Reads compose.yaml, builds what needs building, and starts every service with its networks and volumes.', w: 1 },
    { c: 'docker compose -p <name> ps -a --format json', d: 'Lists the project\'s services and their state.' },
    { c: 'docker compose -p <name> stop\ndocker compose -p <name> down', d: 'stop pauses the services; down also removes their containers and network (volumes are kept).', w: 1 },
    { c: 'docker compose -p <name> logs --follow --tail 100', d: 'Streams the combined logs of all services.' },
    { c: 'docker compose -p <name> pull --ignore-buildable', d: 'Downloads newer versions of the images the project uses.' },
    { c: 'docker compose -p <name> run --rm --no-deps <service>', d: 'Runs a one-off copy of a service (for example a migration) without starting its dependencies.' },
  ],
  kubernetes: [
    { c: 'export DOCKER_HOST=unix://$HOME/.colima/default/docker.sock', d: 'k3d does not know about Docker contexts, so the app points it at Colima\'s Docker socket. Do the same in Terminal before using k3d yourself.' },
    { c: 'k3d cluster create <name> --servers 1 --agents 1 --api-port 127.0.0.1:<port> -p 127.0.0.1:8080:80@loadbalancer --registry-use k3d-registry.localhost:5050 --kubeconfig-update-default --kubeconfig-switch-context=false --wait', d: 'Creates a cluster: each server and agent is a Docker container running k3s, plus a load-balancer container that forwards your ports. The API and ports listen on 127.0.0.1 only. Adds context k3d-<name> to ~/.kube/config without changing your current context.', w: 1 },
    { c: 'k3d registry create registry.localhost --port 127.0.0.1:5050', d: 'A local image registry shared by your clusters. Push with docker push localhost:5050/<image>, use it in pods as k3d-registry.localhost:5050/<image>.', w: 1 },
    { c: 'k3d cluster list -o json', d: 'Lists clusters with their nodes and ports. The cards on the Kubernetes page come from this.' },
    { c: 'k3d cluster start <name>\nk3d cluster stop <name>\nk3d cluster delete <name>', d: 'stop keeps everything and frees memory; delete removes the cluster\'s containers and its kubeconfig entry.', w: 1 },
    { c: 'k3d image import <image> -c <name>', d: 'Copies an image you built locally into every node of the cluster, so pods can use it without a registry.' },
    { c: 'kubectl config get-contexts\nkubectl config use-context k3d-<name>', d: 'Lists clusters kubectl knows about, and makes one the default ("Use with kubectl").' },
    { c: 'kubectl --context k3d-<name> get pods,deployments,services -A -o json', d: 'Reads what is running. The app always names the context explicitly, so it never acts on the wrong cluster.' },
    { c: 'kubectl --context k3d-<name> apply --dry-run=server -f -', d: '"Validate": the cluster checks the manifest (read from stdin) fully but changes nothing. Without --dry-run it is "Apply".', w: 1 },
    { c: 'kubectl --context k3d-<name> scale deployment/<name> --replicas 3 -n <ns>', d: 'Changes how many copies of a deployment run.', w: 1 },
    { c: 'kubectl --context k3d-<name> rollout restart deployment/<name> -n <ns>', d: 'Replaces the pods one by one with fresh ones, without downtime.', w: 1 },
    { c: 'kubectl --context k3d-<name> logs <pod> -n <ns> --all-containers --tail 400 --timestamps', d: 'The last 400 log lines of every container in a pod.' },
    { c: 'kubectl --context k3d-<name> delete pod <pod> -n <ns>', d: 'Deletes a pod; its deployment immediately creates a replacement.', w: 1 },
  ],
  clouds: [
    { c: 'docker run -d --name floci -p 127.0.0.1:4566:4566 -v /var/run/docker.sock:/var/run/docker.sock -v floci-aws-data:/app/data floci/floci:latest', d: 'Start the AWS emulator, private to this Mac. Azure and GCP are the same with floci-az / floci/floci-az:latest on 4577 and floci-gcp / floci/floci-gcp:latest on 4588. The Docker socket is the VM\'s, used for services that need their own containers.', w: 1 },
    { c: '-e FLOCI_STORAGE_MODE=persistent', d: 'Added to docker run when "Keep data between restarts" is on, so state is written to /app/data (the volume) instead of memory.' },
    { c: 'curl http://127.0.0.1:4566/_floci/health', d: 'Health check the app polls: status UP plus the list of running services.' },
    { c: 'eval "$(floci aws env)"\neval "$(floci az env)"\neval "$(floci gcp env)"', d: 'Point the current Terminal at an emulator: endpoint variables and fake credentials.' },
    { c: 'floci aws reset --yes', d: 'Delete every resource in the running emulator (also az, gcp) and keep it running.', w: 1 },
    { c: 'docker stop -t 10 floci', d: 'Stop an emulator. Without "keep data" its state is gone; with it, the volume keeps everything.', w: 1 },
    { c: 'docker rm -f floci\ndocker volume rm floci-aws-data', d: '"Remove emulator and its data". The image stays, so the next start is quick.', w: 1 },
    { c: 'docker logs --tail 300 --timestamps floci', d: 'The emulator\'s own log, shown in the Logs tab.' },
  ],
  storage: [
    { c: 'diskutil info -plist /Volumes/<drive>', d: 'Reads the drive\'s format (APFS, HFS+ or ExFAT), free space and UUID. Docker\'s disk is only allowed on APFS or Mac OS Extended.' },
    { c: 'colima stop\ndiskmove.py out ~/.colima/_lima/_disks/colima /Volumes/<drive>/Colima/engine/colima\ncolima start', d: '"Move Docker to drive": stops the VM, copies the disk image sparsely (only real data, not empty space), verifies it with SHA-256, replaces the original with a link to the copy, then starts again.', w: 1 },
    { c: 'docker info --format "Docker {{.ServerVersion}} is running from the drive"', d: 'Proof step after a move: only succeeds if Docker really came up from the new disk.' },
    { c: 'colima stop --force', d: 'Run immediately when the drive disappears without ejecting: freezes the VM so nothing more is written to a disk that is no longer there.', w: 1 },
    { c: 'colima ssh -- sudo e2fsck -fy <device>', d: 'After an unsafe unplug: stops Docker inside the VM, unmounts its data disk, repairs it with e2fsck, remounts it, and starts Docker. Then the containers that were running are started again with docker start.', w: 1 },
    { c: 'colima ssh -- sudo resize2fs <dev>', d: 'Grows Docker\'s filesystem to fill a larger disk after colima start --disk.', w: 1 },
    { c: 'colima ssh -- sudo sysctl -w vm.dirty_expire_centisecs=300 vm.dirty_writeback_centisecs=100', d: 'Flushes written data to the drive after 3 seconds instead of 30, so less is lost if it is pulled.' },
    { c: 'docker volume create --driver local --opt type=none --opt o=bind --opt device=/Volumes/<drive>/<folder> <name>', d: 'A volume whose files live in a folder on the drive, for datasets and models you also want to open in Finder.', w: 1 },
    { c: 'colima stop\ndiskutil eject /Volumes/<drive>', d: '"Safely eject": stops Docker first, then ejects.', w: 1 },
  ],
  backups: [
    { c: 'docker run --rm --network none -v <volume>:/data:ro alpine tar -cf - -C /data .', d: 'Backup: a temporary Alpine container mounts the volume read-only and streams it as a tar archive, which the app saves and hashes (SHA-256).' },
    { c: 'docker volume create <new-name>', d: 'Restore always goes into a NEW volume, so a backup can never overwrite live data.', w: 1 },
    { c: 'docker run --rm -i --network none -v <new-name>:/data alpine tar -xf - -C /data', d: 'Restore: streams the archive back into the new volume. No network, so nothing can leak.', w: 1 },
    { c: 'docker ps -q --filter volume=<volume>', d: 'Checks which containers use a volume. A backup is refused while any are running, so a database is never copied mid-write.' },
  ],
  events: [
    { c: 'docker events --format {{json .}} --filter type=container --filter event=oom --filter event=die --filter event=health_status --filter event=restart --filter event=start', d: 'A live stream of container events. Crashes and out-of-memory kills become alerts.' },
    { c: 'osascript -e \'display notification "Container crashed" with title "Colima Control"\'', d: 'Shows a macOS notification for an alert.' },
    { c: 'docker restart <container>', d: 'Auto-heal (off by default): restarts a container whose health check reports unhealthy, with a limit on how often.', w: 1 },
  ],
  ai: [
    { c: 'docker inspect <container>', d: 'Evidence for Ask Gemini. Only allowlisted numbers and states are kept (status, exit code, OOM, health, restarts, memory, ports). Logs, environment variables, labels, mounts and paths are never sent.' },
    { c: 'POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent', d: 'The only network call: your API key in the x-goog-api-key header, the allowlisted evidence in the body. Retried once after 3 s if Gemini is busy (429/500/503).' },
    { c: 'docker start <container>\ndocker update --memory 512m --memory-swap 512m <container>', d: 'Fixes are only ever these predefined actions, and only after you click them. Gemini cannot run commands.', w: 1 },
  ],
  remote: [
    { c: 'tailscale status --json', d: 'Finds this Mac\'s Tailscale address and whether Tailscale is connected.' },
    { c: 'tailscale whois --json <ip>', d: 'For every remote request: which Tailscale user and device it comes from. Other accounts are refused.' },
    { c: 'tailscale serve --bg --yes --tcp <port> tcp://127.0.0.1:<port>\ntailscale serve --tcp=<port> off', d: 'Shares (or stops sharing) a container port with your Tailscale devices only.', w: 1 },
  ],
  security: [
    { c: 'curl -H "Origin: http://evil.example" http://127.0.0.1:<port>/api/status', d: 'What a malicious website would try: it is refused, because the origin is wrong and it does not know the per-launch token.' },
    { c: 'lsof -nP -iTCP -sTCP:LISTEN | grep -i python', d: 'Check for yourself that the backend listens on 127.0.0.1 only (plus the Tailscale address when remote access is on).' },
  ],
};
function commandList(list, el, copy) {
  return el('div', { class: 'cmds' }, list.map(x => el('div', { class: 'cmd' + (x.w ? ' w' : '') },
    el('div', { class: 'cmd-line' }, el('code', {}, x.c), copy ? copy(x.c) : null),
    x.d || x.w ? el('p', {}, x.w ? el('span', { class: 'cmd-tag' }, 'changes things') : null, x.d) : null)));
}
