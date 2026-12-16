#!/usr/bin/env bash
# The one command. `./demo.sh up` builds and checks everything, starts AWS Emulator, applies the Terraform,
# starts the app and runs the end-to-end tests. `./demo.sh down` stops and removes everything it made.
# Needs only Docker (with Compose v2). Nothing here reads ~/.aws or calls real AWS.
set -euo pipefail
cd "$(dirname "$0")"

export EMULATOR_VERSION="$(cat .emulator-version)"
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-sda}"  # override with SDA_PORT and SDA_STATE_DIR to run a second stack beside this one
STATE="${SDA_STATE_DIR:-.state}"
export SDA_STATE="$(cd "$(dirname "$STATE")" && pwd)/$(basename "$STATE")"  # compose.yaml mounts the terraform state and function bundles from here
DC=(docker compose)

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[31mFAILED: %s\033[0m\n' "$*" >&2; exit 1; }

# Refuse to run unless the AWS caller is the emulator's single account (README, "Run it").
guard_account() {
  local account
  account="$("${DC[@]}" run --rm -T aws sts get-caller-identity --query Account --output text | tr -d '\r')"
  [ "$account" = "000000000000" ] || die "AWS caller account is '$account', not the emulator's 000000000000. Stopping."
  echo "AWS caller account: $account (AWS Emulator)"
}

secret() { od -An -tx1 -N"${1:-32}" /dev/urandom | tr -d ' \n'; }

write_env() {
  # Per-run secrets, generated here and never committed (.state/ is ignored by git).
  local table queue
  table="$("${DC[@]}" run --rm -T terraform output -raw table_name)"
  queue="$("${DC[@]}" run --rm -T terraform output -raw notice_queue_url)"
  [ -n "$table" ] && [ -n "$queue" ] || die "Terraform outputs table_name and notice_queue_url are missing"
  local rider_a rider_b operator
  rider_a="$(secret 12)"; rider_b="$(secret 12)"; operator="$(secret 12)"
  cat > "$STATE/app.env" <<ENV
SDA_TABLE_NAME=$table
SDA_NOTICE_QUEUE_URL=$queue
SDA_TIMETABLE_GRAPHQL_URL=http://127.0.0.1:4000/graphql
SDA_SESSION_SECRET=$(secret 32)
SDA_REVALIDATE_SECRET=$(secret 32)
SDA_DEMO_USERS=rider-a:rider:$rider_a,rider-b:rider:$rider_b,operator:operator:$operator
ENV
  cat > "$STATE/e2e.env" <<ENV
SDA_DEMO_USERS=rider-a:rider:$rider_a,rider-b:rider:$rider_b,operator:operator:$operator
SDA_REVALIDATE_SECRET=$(sed -n 's/^SDA_REVALIDATE_SECRET=//p' "$STATE/app.env")
SDA_SESSION_SECRET=$(sed -n 's/^SDA_SESSION_SECRET=//p' "$STATE/app.env")
ENV
}

wait_healthy() {
  local service=$1 id status
  for _ in $(seq 60); do
    id="$("${DC[@]}" ps -q "$service")"
    status="$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || echo starting)"
    [ "$status" = healthy ] && return 0
    sleep 2
  done
  "${DC[@]}" logs --tail 80 "$service" >&2
  die "$service did not become healthy"
}

up() {
  command -v docker >/dev/null || die "Docker is required"
  umask 077  # .state/ holds this run's secrets: readable by the owner only
  clean_state && mkdir -p "$STATE/terraform" "$STATE/functions" "$STATE/e2e/report" "$STATE/e2e/results"
  : > "$STATE/app.env"; : > "$STATE/e2e.env"

  say "1/8 Checks: lint, types, Dependency Rule, unit and contract tests, code generation drift"
  docker build -q --target dev -t sda-dev:local . >/dev/null
  docker run --rm sda-dev:local npm run -s verify

  say "2/8 Build: the function bundle, the app image, the upstream timetable service, the emulator image"
  docker run --rm -v "$PWD/$STATE/functions:/out" sda-dev:local npm run -s functions:build -- /out
  "${DC[@]}" build emulator upstream app
  "${DC[@]}" --profile tools build e2e

  say "3/8 Start AWS Emulator $EMULATOR_VERSION (telemetry off, memory only)"
  "${DC[@]}" up -d emulator
  wait_healthy emulator
  guard_account

  say "4/8 Terraform: test, then apply the whole stack to the emulator (fresh state)"
  # terraform test runs from infra/ (its tests/ folder must sit inside the root it tests) with a mocked
  # provider, in its own data directory so it never touches the emulator root's.
  local tf_test=(run --rm -T -e TF_DATA_DIR=/state/.terraform-test --workdir /repo/infra terraform)
  "${DC[@]}" "${tf_test[@]}" init -backend=false
  "${DC[@]}" "${tf_test[@]}" test
  "${DC[@]}" run --rm -T terraform init -backend-config=path=/state/terraform.tfstate
  "${DC[@]}" run --rm -T terraform apply -auto-approve
  "${DC[@]}" run --rm -T terraform output -json > "$STATE/terraform/outputs.json"
  "${DC[@]}" run --rm -T terraform state list | grep -vcE '(^|\.)data\.' | xargs printf 'Managed resources in state: %s\n'
  write_env

  say "5/8 Contract tests of the DynamoDB and SQS adapters against the emulator"
  "${DC[@]}" --profile tools run --rm -T \
    -e SDA_TABLE_NAME="$(sed -n 's/^SDA_TABLE_NAME=//p' "$STATE/app.env")" \
    -e SDA_NOTICE_QUEUE_URL="$(sed -n 's/^SDA_NOTICE_QUEUE_URL=//p' "$STATE/app.env")" \
    integration

  say "6/8 Start the upstream timetable service and the app (the image the ECS task definition is written for)"
  "${DC[@]}" up -d upstream app
  wait_healthy upstream
  wait_healthy app

  say "7/8 End-to-end tests (Playwright, against the running container)"
  "${DC[@]}" --profile tools run --rm -T e2e

  say "8/8 Running"
  echo "Open http://127.0.0.1:${SDA_PORT:-3000}"
  echo "Stop and remove everything: ./demo.sh down"
  echo "Demo sign-ins for this run (name:role:password):"
  sed -n 's/^SDA_DEMO_USERS=//p' "$STATE/app.env" | tr ',' '\n' | sed 's/^/  /'
  echo "All steps passed in ${SECONDS} s"
}

# The terraform container runs as root, so on Linux it leaves root-owned files in .state/: delete them as
# root inside a short-lived container (the image is already there), then the folder itself.
clean_state() {
  [ -d "$STATE" ] || return 0
  docker run --rm -v "$PWD/$STATE:/s" --entrypoint find hashicorp/terraform:1.17.3 /s -mindepth 1 -delete
  rm -rf "$STATE"
}

down() {
  EMULATOR_VERSION="$EMULATOR_VERSION" "${DC[@]}" --profile tools down -v --remove-orphans
  clean_state
}

case "${1:-}" in
  up) up ;;
  down) down ;;
  *) echo "usage: ./demo.sh up | down"; exit 2 ;;
esac
