import { pool } from "../lib/db.js";
import { cancelOrderWithRestock } from "../controllers/orders.js";

const ORDER_TTL_MINUTES = Number(process.env.UNPAID_ORDER_TTL_MINUTES) || 60;
const RUN_EVERY_MS = 5 * 60 * 1000;
const BATCH_SIZE = 50;

let isRunning = false;

export const cancelStaleUnpaidOrders = async () => {
    await pool.execute(
        `UPDATE payments SET status = 'expired'
         WHERE status = 'pending'
           AND expires_at IS NOT NULL
           AND expires_at <= NOW()`
    );

    const [candidates] = await pool.execute(
        `SELECT o.order_id
         FROM orders o
         WHERE o.status = 'pending'
           AND o.payment_status = 'unpaid'
           AND o.created_at < DATE_SUB(NOW(), INTERVAL ? MINUTE)
           AND NOT EXISTS (
               SELECT 1 FROM payments p
               WHERE p.order_id = o.order_id AND p.status = 'pending'
           )
         ORDER BY o.created_at
         LIMIT ${BATCH_SIZE}`,
        [ORDER_TTL_MINUTES]
    );

    let cancelled = 0;

    for (const { order_id: orderId } of candidates) {
        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();

            const [orders] = await connection.execute(
                `SELECT status, payment_status FROM orders
                 WHERE order_id = ? FOR UPDATE`,
                [orderId]
            );
            const [active] = await connection.execute(
                `SELECT 1 FROM payments
                 WHERE order_id = ? AND status = 'pending' LIMIT 1`,
                [orderId]
            );

            const order = orders[0];
            if (
                !order ||
                order.status !== "pending" ||
                order.payment_status !== "unpaid" ||
                active.length > 0
            ) {
                await connection.rollback();
                continue;
            }

            await cancelOrderWithRestock(connection, orderId);
            await connection.commit();
            cancelled += 1;
        } catch (err) {
            try {
                await connection.rollback();
            } catch (rollbackErr) {
                console.error("Rollback failed:", rollbackErr);
            }
            console.error(`Failed to cancel stale order ${orderId}:`, err);
        } finally {
            connection.release();
        }
    }

    return cancelled;
};

export const startOrderExpiryJob = () => {
    const run = async () => {
        if (isRunning) return;
        isRunning = true;
        try {
            const count = await cancelStaleUnpaidOrders();
            if (count > 0) {
                console.log(`Cancelled ${count} stale unpaid order(s).`);
            }
        } catch (err) {
            console.error("Order expiry job failed:", err);
        } finally {
            isRunning = false;
        }
    };

    run();
    setInterval(run, RUN_EVERY_MS).unref();
};