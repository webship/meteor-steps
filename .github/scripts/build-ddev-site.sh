#!/usr/bin/env bash
# Builds the app the suite runs against, in a DDEV project of type generic: a
# new app made with the framework's own tool (`meteor create --blaze`, the
# skeleton with the framework's own templates), with the test app of this
# pack (site/app: the standard login buttons of the accounts packages, roles,
# a shared task list with its server methods and their rules, the mail of the
# accounts, and one server method that fails on purpose), built for
# production (`meteor build`) and served by the web container as a daemon at
# https://<PROJECT_NAME>.ddev.site, with the MongoDB server the tool ships as
# its database and the project's Mailpit as its mail server.
#
# The tool brings its own Node.js and MongoDB; the web container keeps Node.js
# 24 for the Webship tools.
#
# Settings (environment variables, all optional):
#   PROJECT_NAME      the DDEV project name                          (default meteorsteps)
#   SITE_DIR          the project folder                             (default a new temporary folder)
#   METEOR_RELEASE    the release of the framework's tool            (default 3.6.4)
#   ACCOUNT_PASSWORD  the password of the accounts below             (default dD.123123ddd)
#   MEMORY_LIMIT      the memory cap of the web container            (default 2g: the production build needs it)
#   ACCOUNTS_ONLY     1: build nothing; write the accounts below again
#   REMOVE_ACCOUNTS   1: build nothing; remove the accounts below
#   COUNTS_ONLY       1: build nothing; print what the app holds (accounts, tasks), to compare runs
#
# The accounts are configuration: this script writes them (the server reads a
# file only its owner may read at startup, and deletes it) and cucumber.js
# names them; the features never create or delete accounts.
#   administrator  administrator@example.com  adds tasks, deletes every task
#   editor         editor@example.com         adds tasks, deletes its own
#   viewer         viewer@example.com         reads the tasks
#
# Nothing is installed that the app does not bring: no hosted service, no
# account at any vendor.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-meteorsteps}"
METEOR_RELEASE="${METEOR_RELEASE:-3.6.4}"
ACCOUNT_PASSWORD="${ACCOUNT_PASSWORD:-dD.123123ddd}"
MEMORY_LIMIT="${MEMORY_LIMIT:-2g}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
SITE_URL="https://${PROJECT_NAME}.ddev.site"
ACCOUNTS='[{"username":"administrator","email":"administrator@example.com","role":"administrator"},{"username":"editor","email":"editor@example.com","role":"editor"},{"username":"viewer","email":"viewer@example.com","role":"viewer"}]'

mkdir -p "$SITE_DIR"
SITE_DIR="$(cd "$SITE_DIR" && pwd)"
cd "$SITE_DIR"

# A command in the web container, with the framework's tool on PATH and stdin
# closed (an open stdin pipe keeps some tools waiting for input).
in_web() {
  ddev exec ". /var/www/html/.ddev/meteor-env.sh && $1" </dev/null
}

# (Re)start the database and the app. Both daemons give up while the tool or
# the build is missing (as on the first start of a new project), so they are
# started again once those exist.
restart_app() {
  ddev exec "supervisorctl start webextradaemons:mongod >/dev/null 2>&1; supervisorctl restart webextradaemons:meteor >/dev/null 2>&1; true" </dev/null
}

# Wait until the app answers on its own port in the web container.
wait_for_app() {
  local attempt
  for attempt in $(seq 1 120); do
    if ddev exec "curl -fsS -o /dev/null http://127.0.0.1:3000/" </dev/null >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "The app did not answer; the last lines of the web container:" >&2
  ddev logs -s web --tail 40 </dev/null >&2 || true
  return 1
}

# The accounts (see the header): a file only its owner reads, which the server
# applies and deletes when it starts.
write_accounts() {
  if [ "${1:-add}" = remove ]; then
    (umask 077; printf '{"remove":%s}\n' "$(printf '%s' "$ACCOUNTS" | python3 -c 'import json,sys; print(json.dumps([a["username"] for a in json.load(sys.stdin)]))')" > .ddev/meteor-accounts.json)
  else
    (umask 077; printf '{"password":%s,"add":%s}\n' "$(printf '%s' "$ACCOUNT_PASSWORD" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))')" "$ACCOUNTS" > .ddev/meteor-accounts.json)
  fi
  restart_app
  wait_for_app
  local attempt
  for attempt in $(seq 1 30); do
    [ -f .ddev/meteor-accounts.json ] || return 0
    sleep 1
  done
  echo "The server did not take the accounts file (.ddev/meteor-accounts.json); its log:" >&2
  ddev logs -s web --tail 40 </dev/null >&2 || true
  rm -f .ddev/meteor-accounts.json
  return 1
}

# What the app holds, one line each.
counts() {
  in_web 'cd /var/www/html/build/bundle/programs/server && MONGO_URL=mongodb://127.0.0.1:27017/meteor "$METEOR_NODE" /var/www/html/webship-test-counts.js'
}

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  write_accounts
  exit 0
fi
if [ "${REMOVE_ACCOUNTS:-}" = "1" ]; then
  write_accounts remove
  exit 0
fi
if [ "${COUNTS_ONLY:-}" = "1" ]; then
  counts
  exit 0
fi

# A project of this name somewhere else is somebody else's: never touch it.
if ddev describe "$PROJECT_NAME" -j </dev/null >/dev/null 2>&1; then
  EXISTING="$(ddev describe "$PROJECT_NAME" -j </dev/null 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['approot'])" || true)"
  if [ -n "$EXISTING" ] && [ "$EXISTING" != "$SITE_DIR" ]; then
    echo "A DDEV project named $PROJECT_NAME already lives at $EXISTING. Choose another PROJECT_NAME, or delete that project first." >&2
    exit 1
  fi
fi

# A generic project with no database container: the web container runs no web
# server of its own; the router sends ports 80 and 443 of the project's address
# to the app's server on port 3000.
ddev config --project-type=generic --webserver-type=generic --docroot="" --project-name="$PROJECT_NAME" \
  --nodejs-version=24 --omit-containers=db </dev/null

cat > .ddev/meteor-env.sh <<'EOF'
# The framework's tool of the project (in .meteor-tool) on PATH, with its own
# Node.js and MongoDB server.
if [ "$(readlink "$HOME/.meteor" 2>/dev/null)" != /var/www/html/.meteor-tool/.meteor ]; then
  rm -rf "$HOME/.meteor"
  ln -s /var/www/html/.meteor-tool/.meteor "$HOME/.meteor"
fi
export PATH="$HOME/.meteor:$PATH"
METEOR_NODE="$(ls -d /var/www/html/.meteor-tool/.meteor/packages/meteor-tool/*/mt-os.linux.x86_64/dev_bundle/bin/node 2>/dev/null | tail -1)"
METEOR_MONGOD="$(ls -d /var/www/html/.meteor-tool/.meteor/packages/meteor-tool/*/mt-os.linux.x86_64/dev_bundle/mongodb/bin/mongod 2>/dev/null | tail -1)"
export METEOR_NODE METEOR_MONGOD
EOF
cat > .ddev/meteor-mongod.sh <<'EOF'
#!/usr/bin/env bash
# The database of the app: the MongoDB server the framework's tool ships, on
# 127.0.0.1:27017, its data in .mongodb of the project.
. /var/www/html/.ddev/meteor-env.sh
[ -x "$METEOR_MONGOD" ] || { sleep 5; exit 1; }
mkdir -p /var/www/html/.mongodb
exec "$METEOR_MONGOD" --dbpath /var/www/html/.mongodb --bind_ip 127.0.0.1 --port 27017 --wiredTigerCacheSizeGB 0.25 --quiet --nounixsocket
EOF
cat > .ddev/meteor-serve.sh <<'EOF'
#!/usr/bin/env bash
# Serves the production build of the app (build/bundle) on port 3000, with the
# project's MongoDB and Mailpit. It waits for the build rather than fail.
. /var/www/html/.ddev/meteor-env.sh
cd /var/www/html/build/bundle 2>/dev/null && [ -f main.js ] && [ -d programs/server/node_modules ] || { sleep 5; exit 1; }
export PORT=3000 ROOT_URL="https://${DDEV_HOSTNAME%%,*}" MONGO_URL=mongodb://127.0.0.1:27017/meteor MAIL_URL=smtp://127.0.0.1:1025
export WEBSHIP_TEST_ACCOUNTS_FILE=/var/www/html/.ddev/meteor-accounts.json
exec "$METEOR_NODE" main.js
EOF
chmod +x .ddev/meteor-mongod.sh .ddev/meteor-serve.sh
cat > .ddev/config.meteor.yaml <<'EOF'
# The app in this project. The web container serves no files of its own: the
# router sends ports 80 and 443 of the project's address to the app's server
# on port 3000. The web container runs the app and its database as daemons.
web_extra_exposed_ports:
  - name: meteor
    container_port: 3000
    http_port: 80
    https_port: 443
web_extra_daemons:
  - name: mongod
    command: "bash /var/www/html/.ddev/meteor-mongod.sh"
    directory: /var/www/html
  - name: meteor
    command: "bash /var/www/html/.ddev/meteor-serve.sh"
    directory: /var/www/html
EOF
# A memory cap, so a build on a shared machine never takes more than its share.
cat > .ddev/docker-compose.memory.yaml <<EOF
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
EOF
ddev start -y </dev/null

# The framework's tool, from the framework's own download (what its installer
# fetches), into the project.
if [ ! -x .meteor-tool/.meteor/meteor ]; then
  ddev exec "mkdir -p /var/www/html/.meteor-tool && curl -fsSL https://static.meteor.com/packages-bootstrap/${METEOR_RELEASE}/meteor-bootstrap-os.linux.x86_64.tar.gz | tar xz -C /var/www/html/.meteor-tool" </dev/null
fi
in_web 'meteor --version'

# The app: the skeleton with the framework's own templates, the accounts and
# roles packages, and the test app of this pack over it.
rm -rf app build
in_web 'cd /var/www/html && meteor create --blaze app'
in_web 'cd /var/www/html/app && meteor add accounts-password accounts-ui roles check email'
cp -a "$REPO_DIR/site/app/." app/
cp "$REPO_DIR/site/bin/webship-test-counts.js" .

# The production build, with the packages of its server.
in_web 'cd /var/www/html/app && meteor build --directory /var/www/html/build --server-only'
in_web 'cd /var/www/html/build/bundle/programs/server && meteor npm install --omit=dev --no-audit --no-fund'
restart_app
wait_for_app
write_accounts

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
echo "Built the app on the framework's release ${METEOR_RELEASE} (production) at $SITE_URL"
