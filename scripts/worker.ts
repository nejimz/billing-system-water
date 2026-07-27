import { Worker } from "bullmq";
import { ensureDailyCollectionsJob, getRedis } from "../src/server/jobs/queues";
import { generateInvoicePdf, generateReceiptPdf } from "../src/server/jobs/pdf";
import { runCollections } from "../src/server/domain/collections";

const pdfWorker = new Worker(
  "pdf-docs",
  async (job) => {
    if (job.name === "invoice") {
      await generateInvoicePdf(job.data.billId);
    } else if (job.name === "receipt") {
      await generateReceiptPdf(job.data.paymentId);
    }
  },
  { connection: getRedis() },
);

pdfWorker.on("completed", (job) => {
  console.log(`PDF job ${job.id} (${job.name}) completed`);
});

pdfWorker.on("failed", (job, err) => {
  console.error(`PDF job ${job?.id} failed`, err);
});

const collectionsWorker = new Worker(
  "collections",
  async (job) => {
    if (job.name === "run") {
      const result = await runCollections("system");
      console.log("Collections run complete", result);
      return result;
    }
  },
  { connection: getRedis() },
);

collectionsWorker.on("completed", (job) => {
  console.log(`Collections job ${job.id} completed`);
});

collectionsWorker.on("failed", (job, err) => {
  console.error(`Collections job ${job?.id} failed`, err);
});

ensureDailyCollectionsJob()
  .then(() => console.log("Daily collections job scheduled (02:00)"))
  .catch((err) => console.error("Failed to schedule collections job", err));

console.log("Workers listening on queues: pdf-docs, collections");
