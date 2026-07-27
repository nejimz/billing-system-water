import { Queue } from "bullmq";
import IORedis from "ioredis";

let connection: IORedis | null = null;

export function getRedis() {
  if (!connection) {
    connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
      maxRetriesPerRequest: null,
    });
  }
  return connection;
}

export function getPdfQueue() {
  return new Queue("pdf-docs", { connection: getRedis() });
}

export function getCollectionsQueue() {
  return new Queue("collections", { connection: getRedis() });
}

export async function enqueueInvoicePdf(billId: string) {
  try {
    const queue = getPdfQueue();
    await queue.add("invoice", { billId }, { removeOnComplete: 100, attempts: 3 });
  } catch {
    // Redis optional in local-dev without worker; PDF can be generated on demand
  }
}

export async function enqueueReceiptPdf(paymentId: string) {
  try {
    const queue = getPdfQueue();
    await queue.add("receipt", { paymentId }, { removeOnComplete: 100, attempts: 3 });
  } catch {
    // ignore if redis down
  }
}

/** Ensure a daily collections job is scheduled (idempotent job id). */
export async function ensureDailyCollectionsJob() {
  const queue = getCollectionsQueue();
  await queue.add(
    "run",
    {},
    {
      jobId: "collections-daily",
      repeat: { pattern: "0 2 * * *" }, // 02:00 daily
      removeOnComplete: 50,
      removeOnFail: 50,
    },
  );
}
