import { Worker } from "bullmq";
import { getRedis } from "../src/server/jobs/queues";
import { generateInvoicePdf, generateReceiptPdf } from "../src/server/jobs/pdf";

const worker = new Worker(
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

worker.on("completed", (job) => {
  console.log(`Job ${job.id} (${job.name}) completed`);
});

worker.on("failed", (job, err) => {
  console.error(`Job ${job?.id} failed`, err);
});

console.log("PDF worker listening on queue pdf-docs");
