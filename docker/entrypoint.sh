#!/bin/sh
set -e

echo "Waiting for Postgres..."
until node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.\$connect().then(() => p.\$disconnect()).then(() => process.exit(0)).catch(() => process.exit(1));
" 2>/dev/null; do
  sleep 1
done

echo "Running migrations..."
npx prisma migrate deploy

if [ "${RUN_SEED:-true}" = "true" ]; then
  echo "Seeding database..."
  npx tsx prisma/seed.ts || true
fi

echo "Starting: $*"
exec "$@"
