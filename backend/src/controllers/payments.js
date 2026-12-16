import { pool } from "../lib/db.js";

const PAYMENT_TTL_MINUTES = 30;
const MIN_AMOUNT_IRR = 1000;

const PAYABLE_ORDER_STATUSES = ["pending"];

export const initiatePayment = async (req, res) => {
    const orderId = Number(req.params.order_id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ message: "Invalid order id!" });
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
پ
        const [orders] = await conn.execute(
            `SELECT order_id, user_id, status, payment_status, total_amount
             FROM orders
             WHERE order_id = ?
             FOR UPDATE`,
            [orderId]
        );
        const order = orders[0];

        if (!order || Number(order.user_id) !== Number(req.user.user_id)) {
            await conn.rollback();
            return res.status(404).json({ message: "Order not found!" });
        }

        if (order.payment_status === "paid") {
            await conn.rollback();
            return res.status(400).json({ message: "Order has already been paid!" });
        }

        if (order.payment_status === "refunded") {
            await conn.rollback();
            return res.status(400).json({ message: "This order has already been refunded!" });
        }

        if (!PAYABLE_ORDER_STATUSES.includes(order.status)) {
            await conn.rollback();
            return res.status(400).json({ message: "This order cannot be paid!" });
        }

        const amount = Number(order.total_amount);
        if (!Number.isSafeInteger(amount) || amount < MIN_AMOUNT_IRR) {
            await conn.rollback();
            return res.status(400).json({ message: "Invalid order amount!" });
        }

        await conn.execute(
            `UPDATE payments
             SET status = 'expired'
             WHERE order_id = ?
               AND status = 'pending'
               AND expires_at IS NOT NULL
               AND expires_at <= NOW()`,
            [orderId]
        );

        const [pending] = await conn.execute(
            `SELECT payment_id
             FROM payments
             WHERE order_id = ? AND status = 'pending'
             LIMIT 1`,
            [orderId]
        );

        if (pending.length > 0) {
            await conn.rollback();
            return res.status(409).json({
                message: "There is already a pending payment attempt for this order!"
            });
        }

        const [result] = await conn.execute(
            `INSERT INTO payments (order_id, amount, gateway, expires_at)
             VALUES (?, ?, 'zarinpal', DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
            [orderId, amount, PAYMENT_TTL_MINUTES]
        );

        await conn.commit();

        return res.status(201).json({
            message: "Payment attempt created successfully!",
            payment_id: result.insertId
        });
    } catch (err) {
        try {
            await conn.rollback();
        } catch (rollbackErr) {
            console.error("Rollback failed:", rollbackErr);
        }
        console.error("initiatePayment error:", err);
        return res.status(500).json({ message: "Internal server error!" });
    } finally {
        conn.release();
    }
};