import cron from "node-cron";
import { recoverUnverifiedPayments } from "../controllers/payments.js";

let isRunning = false;

export const startPaymentRecovery = () => {
    cron.schedule("*/5 * * * *", async () => {
        if (isRunning) {
            console.log("Previous payment recovery is still running. Skipping...");
            return;
        }

        isRunning = true;

        console.log("Starting automatic Zarinpal payment recovery...");

        try {
            await recoverUnverifiedPayments();
        } catch (err) {
            console.error("Automatic payment recovery failed:", err);
        } finally {
            isRunning = false;
        }
    });

    console.log("Payment recovery scheduler started.");
};