#!/usr/bin/env bash
set -euo pipefail

# Deploy TabletkaOn Web Push backend to Yandex Cloud.
# Requires an authenticated yc CLI (`yc init` or `yc config set token ...`).
# Secrets are stored locally in .vapid.json (gitignored) and never committed.

cd "$(dirname "$0")/.."

YC="${YC:-yc}"
FOLDER_ID="${FOLDER_ID:-b1ghij72llfbucfcuk2o}"
FUNCTION_NAME="${FUNCTION_NAME:-tabletkaon-push}"
SA_NAME="${SA_NAME:-tabletkaon-push-sa}"
TRIGGER_NAME="${TRIGGER_NAME:-tabletkaon-push-timer}"
BUCKET_NAME="${BUCKET_NAME:-tabletkaon-push-${FOLDER_ID}}"
RUNTIME="${RUNTIME:-nodejs22}"
VAPID_SUBJECT="${VAPID_SUBJECT:-mailto:grizly911-crypto@users.noreply.github.com}"
ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-https://grizly911-crypto.github.io;http://localhost:5173;http://127.0.0.1:5173;http://localhost:4173;http://127.0.0.1:4173}"

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Missing command: $1" >&2
    exit 1
  }
}
need node
need "$YC"

echo "==> Building function bundle"
node scripts/build.mjs

SECRETS_FILE=".vapid.json"
if [[ ! -f "$SECRETS_FILE" ]]; then
  echo "==> Generating VAPID keys into $SECRETS_FILE"
  node scripts/generate-vapid.mjs >"$SECRETS_FILE"
  chmod 600 "$SECRETS_FILE"
fi

read_secret() {
  node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); const v=s[process.argv[2]] ?? ""; process.stdout.write(String(v));' "$SECRETS_FILE" "$1"
}
write_secret() {
  node -e 'const fs=require("fs"); const p=process.argv[1]; const s=JSON.parse(fs.readFileSync(p,"utf8")); s[process.argv[2]]=process.argv[3]; fs.writeFileSync(p, JSON.stringify(s,null,2));' "$SECRETS_FILE" "$2" "$3"
}

VAPID_PUBLIC_KEY="$(read_secret publicKey)"
VAPID_PRIVATE_KEY="$(read_secret privateKey)"
if [[ -z "$VAPID_PUBLIC_KEY" || -z "$VAPID_PRIVATE_KEY" ]]; then
  echo "VAPID keys are missing in $SECRETS_FILE" >&2
  exit 1
fi

echo "==> Service account $SA_NAME"
if ! "$YC" iam service-account get "$SA_NAME" >/dev/null 2>&1; then
  "$YC" iam service-account create --name "$SA_NAME" --folder-id "$FOLDER_ID" --description "TabletkaOn Web Push backend" >/dev/null
fi
SA_ID="$("$YC" iam service-account get "$SA_NAME" --format json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).id))')"
echo "SA_ID=$SA_ID"

bind_role() {
  local role="$1"
  "$YC" resource-manager folder add-access-binding "$FOLDER_ID" --role "$role" --subject "serviceAccount:$SA_ID" >/dev/null 2>&1 || true
}
bind_role storage.editor
bind_role functions.functionInvoker

echo "==> Object Storage bucket $BUCKET_NAME"
if ! "$YC" storage bucket get "$BUCKET_NAME" >/dev/null 2>&1; then
  "$YC" storage bucket create --name "$BUCKET_NAME" --folder-id "$FOLDER_ID" --default-storage-class standard >/dev/null
  "$YC" storage bucket update "$BUCKET_NAME" --folder-id "$FOLDER_ID" --max-size 10485760 >/dev/null 2>&1 || true
fi

AWS_ACCESS_KEY_ID="$(read_secret accessKeyId)"
AWS_SECRET_ACCESS_KEY="$(read_secret secretAccessKey)"
if [[ -z "$AWS_ACCESS_KEY_ID" || -z "$AWS_SECRET_ACCESS_KEY" ]]; then
  echo "==> Creating static access key for $SA_NAME"
  KEY_JSON="$("$YC" iam access-key create --service-account-id "$SA_ID" --description "tabletkaon-push-s3" --format json)"
  AWS_ACCESS_KEY_ID="$(printf '%s' "$KEY_JSON" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).access_key.key_id))')"
  AWS_SECRET_ACCESS_KEY="$(printf '%s' "$KEY_JSON" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).secret))')"
  write_secret "$SECRETS_FILE" accessKeyId "$AWS_ACCESS_KEY_ID"
  write_secret "$SECRETS_FILE" secretAccessKey "$AWS_SECRET_ACCESS_KEY"
fi

echo "==> Function $FUNCTION_NAME"
if ! "$YC" serverless function get "$FUNCTION_NAME" >/dev/null 2>&1; then
  "$YC" serverless function create --name "$FUNCTION_NAME" --folder-id "$FOLDER_ID" --description "TabletkaOn Web Push reminders" >/dev/null
fi
FUNCTION_ID="$("$YC" serverless function get "$FUNCTION_NAME" --format json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).id))')"
echo "FUNCTION_ID=$FUNCTION_ID"

echo "==> Creating function version"
"$YC" serverless function version create \
  --function-id "$FUNCTION_ID" \
  --runtime "$RUNTIME" \
  --entrypoint index.handler \
  --memory 256MB \
  --execution-timeout 30s \
  --service-account-id "$SA_ID" \
  --source-path dist \
  --environment "VAPID_PUBLIC_KEY=${VAPID_PUBLIC_KEY},VAPID_PRIVATE_KEY=${VAPID_PRIVATE_KEY},VAPID_SUBJECT=${VAPID_SUBJECT},S3_BUCKET=${BUCKET_NAME},S3_ENDPOINT=https://storage.yandexcloud.net,S3_REGION=ru-central1,AWS_ACCESS_KEY_ID=${AWS_ACCESS_KEY_ID},AWS_SECRET_ACCESS_KEY=${AWS_SECRET_ACCESS_KEY},ALLOWED_ORIGINS=${ALLOWED_ORIGINS}" \
  --description "TabletkaOn push backend $(date -u +%Y-%m-%dT%H:%M:%SZ)"

echo "==> Making function public"
"$YC" serverless function allow-unauthenticated-invoke "$FUNCTION_NAME" >/dev/null 2>&1 || true

echo "==> Timer trigger $TRIGGER_NAME"
if ! "$YC" serverless trigger get "$TRIGGER_NAME" >/dev/null 2>&1; then
  "$YC" serverless trigger create timer "$TRIGGER_NAME" \
    --folder-id "$FOLDER_ID" \
    --cron-expression "* * * * ? *" \
    --invoke-function-id "$FUNCTION_ID" \
    --invoke-function-service-account-id "$SA_ID" \
    --description "TabletkaOn push every minute" >/dev/null
fi

FUNCTION_URL="https://functions.yandexcloud.net/${FUNCTION_ID}"
echo "==> Done"
echo "Function URL: ${FUNCTION_URL}"
echo "Set VITE_PUSH_API=${FUNCTION_URL} for PWA builds (GitHub Actions variable VITE_PUSH_API)."
