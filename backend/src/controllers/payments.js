import { pool } from "../lib/db.js";
import { requestPayment, verifyPayment, getPaymentUrl } from "../lib/zarinpal.js";

const PAYMENT_TTL_MINUTES = 15;
const MIN_AMOUNT_IRR = 1000;
const PAYABLE_ORDER_STATUSES = ["pending"];

const reject = async (conn, status, message) => {
    await conn.rollback();
    return { error: { status, message } };
};

const frontendResultUrl = (result, orderId) => {
    const params = new URLSearchParams({ status: result });
    if (orderId) params.set("order_id", String(orderId));
    return `${process.env.CLIENT_URL}/payment/result?${params.toString()}`;
};

const preparePayment = async (orderId, userId) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [orders] = await conn.execute(
            `SELECT order_id, user_id, status, payment_status, total_amount
             FROM orders
             WHERE order_id = ?
             FOR UPDATE`,
            [orderId]
        );
        const order = orders[0];

        if (!order || Number(order.user_id) !== Number(userId)) {
            return await reject(conn, 404, "Order not found!");
        }
        if (order.payment_status === "paid") {
            return await reject(conn, 400, "Order has already been paid!");
        }
        if (order.payment_status === "refunded") {
            return await reject(conn, 400, "This order has already been refunded!");
        }
        if (!PAYABLE_ORDER_STATUSES.includes(order.status)) {
            return await reject(conn, 400, "This order cannot be paid!");
        }

        const amount = Number(order.total_amount);
        if (!Number.isSafeInteger(amount) || amount < MIN_AMOUNT_IRR) {
            return await reject(conn, 400, "Invalid order amount!");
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
            `SELECT payment_id, authority
             FROM payments
             WHERE order_id = ? AND status = 'pending'
             LIMIT 1`,
            [orderId]
        );

        if (pending.length > 0) {
            await conn.commit();
            if (pending[0].authority) {
                return { existing: pending[0] };
            }
            return {
                error: {
                    status: 409,
                    message: "A payment attempt for this order is being processed!"
                }
            };
        }

        const [result] = await conn.execute(
            `INSERT INTO payments (order_id, amount, gateway, expires_at)
             VALUES (?, ?, 'zarinpal', DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
            [orderId, amount, PAYMENT_TTL_MINUTES]
        );

        await conn.commit();
        return { payment: { payment_id: result.insertId, amount } };
    } catch (err) {
        try {
            await conn.rollback();
        } catch (rollbackErr) {
            console.error("Rollback failed:", rollbackErr);
        }
        throw err;
    } finally {
        conn.release();
    }
};

const markPaymentFailed = async (paymentId, err) => {
    try {
        await pool.execute(
            `UPDATE payments
             SET status = 'failed', failure_reason = ?, raw_response = ?
             WHERE payment_id = ? AND status = 'pending'`,
            [
                String(err.message || "Unknown error").slice(0, 255),
                err.raw ? JSON.stringify(err.raw) : null,
                paymentId
            ]
        );
    } catch (dbErr) {
        console.error("Failed to mark payment as failed:", dbErr);
    }
};

export const initiatePayment = async (req, res) => {
    const orderId = Number(req.params.order_id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ message: "Invalid order id!" });
    }

    let prepared;
    try {
        prepared = await preparePayment(orderId, req.user.user_id);
    } catch (err) {
        console.error("preparePayment error:", err);
        return res.status(500).json({ message: "Internal server error!" });
    }

    if (prepared.error) {
        return res.status(prepared.error.status).json({ message: prepared.error.message });
    }

    if (prepared.existing) {
        return res.status(200).json({
            message: "Payment attempt already exists!",
            payment_id: prepared.existing.payment_id,
            payment_url: getPaymentUrl(prepared.existing.authority)
        });
    }

    const { payment_id, amount } = prepared.payment;
    try {
        const { authority, raw } = await requestPayment({
            amount,
            callbackUrl: `${process.env.BACKEND_URL}/api/payments/callback`,
            description: `Order #${orderId}`
        });

        await pool.execute(
            `UPDATE payments SET authority = ?, raw_response = ? WHERE payment_id = ?`,
            [authority, JSON.stringify(raw), payment_id]
        );

        return res.status(201).json({
            message: "Payment attempt created successfully!",
            payment_id,
            payment_url: getPaymentUrl(authority)
        });
    } catch (err) {
        console.error("initiatePayment gateway error:", err);
        await markPaymentFailed(payment_id, err);
        return res.status(502).json({
            message: "Could not start the payment. Please try again."
        });
    }
};

const finalizePaidPayment = async (paymentId, orderId, refId, raw) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [orderRows] = await conn.execute(
            `SELECT status FROM orders WHERE order_id = ? FOR UPDATE`,
            [orderId]
        );
        const [rows] = await conn.execute(
            `SELECT status FROM payments WHERE payment_id = ? FOR UPDATE`,
            [paymentId]
        );

        if (rows[0]?.status === "paid") {
            await conn.commit();
            return;
        }

        await conn.execute(
            `UPDATE payments
             SET status = 'paid', ref_id = ?, paid_at = NOW(),
                 failure_reason = NULL, raw_response = ?
             WHERE payment_id = ?`,
            [refId, JSON.stringify(raw), paymentId]
        );

        const [orderResult] = await conn.execute(
            `UPDATE orders
             SET payment_status = 'paid',
                 status = IF(status = 'pending', 'processing', status)
             WHERE order_id = ? AND payment_status = 'unpaid'`,
            [orderId]
        );

        if (orderResult.affectedRows === 0) {
            console.warn(
                `Payment ${paymentId} paid but order ${orderId} was not unpaid. Manual review needed.`
            );
        } else if (orderRows[0]?.status === "cancelled") {
            console.warn(
                `Payment ${paymentId} was paid for CANCELLED order ${orderId}. Refund needed.`
            );
        }

        await conn.commit();
    } catch (err) {
        try {
            await conn.rollback();
        } catch (rollbackErr) {
            console.error("Rollback failed:", rollbackErr);
        }
        throw err;
    } finally {
        conn.release();
    }
};

export const paymentCallback = async (req, res) => {
    const authority =
        typeof req.query.Authority === "string" ? req.query.Authority.trim() : "";
    const gatewayStatus = req.query.Status;

    if (!authority || authority.length > 100) {
        return res.redirect(frontendResultUrl("error"));
    }

    try {
        const [rows] = await pool.execute(
            `SELECT payment_id, order_id, amount, status
             FROM payments
             WHERE gateway = 'zarinpal' AND authority = ?`,
            [authority]
        );
        const payment = rows[0];

        if (!payment) {
            return res.redirect(frontendResultUrl("error"));
        }

        const { payment_id: paymentId, order_id: orderId } = payment;

        if (payment.status === "paid") {
            return res.redirect(frontendResultUrl("success", orderId));
        }
        if (payment.status === "cancelled") {
            return res.redirect(frontendResultUrl("cancelled", orderId));
        }
        if (payment.status === "failed" || payment.status === "refunded") {
            return res.redirect(frontendResultUrl("failed", orderId));
        }

        if (gatewayStatus !== "OK") {
            await pool.execute(
                `UPDATE payments SET status = 'cancelled'
                 WHERE payment_id = ? AND status = 'pending'`,
                [paymentId]
            );
            return res.redirect(frontendResultUrl("cancelled", orderId));
        }

        let result;
        try {
            result = await verifyPayment({
                amount: Number(payment.amount),
                authority
            });
        } catch (err) {
            console.error("verifyPayment error:", err);
            return res.redirect(frontendResultUrl("error", orderId));
        }

        if (!result.verified) {
            await pool.execute(
                `UPDATE payments
                 SET status = 'failed', failure_reason = ?, raw_response = ?
                 WHERE payment_id = ? AND status IN ('pending', 'expired')`,
                [
                    String(result.message).slice(0, 255),
                    JSON.stringify(result.raw),
                    paymentId
                ]
            );
            return res.redirect(frontendResultUrl("failed", orderId));
        }

        await finalizePaidPayment(paymentId, orderId, result.refId, result.raw);
        return res.redirect(frontendResultUrl("success", orderId));
    } catch (err) {
        console.error("paymentCallback error:", err);
        return res.redirect(frontendResultUrl("error"));
    }
};