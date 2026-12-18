import { pool } from "../lib/db.js";
import { requestPayment, verifyPayment, getPaymentUrl} from "../lib/zarinpal.js";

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
            `SELECT status, payment_status
             FROM orders
             WHERE order_id = ?
             FOR UPDATE`,
            [orderId]
        );

        const [rows] = await conn.execute(
            `SELECT status
             FROM payments
             WHERE payment_id = ?
             FOR UPDATE`,
            [paymentId]
        );

        const paymentStatus = rows[0]?.status;

        if (!rows[0]) {
            throw new Error("Payment not found!");
        }

        if (paymentStatus === "paid") {
            await conn.commit();

            return {
                paymentFinalized: true,
                orderUpdated: orderRows[0]?.payment_status === "paid"
            };
        }

        if (!["pending", "expired", "cancelled"].includes(paymentStatus)) {
            await conn.commit();

            console.warn(
                `Payment ${paymentId} cannot be finalized. Status: ${paymentStatus}`
            );

            return {
                paymentFinalized: false,
                orderUpdated: false,
                reason: `Invalid payment status: ${paymentStatus}`
            };
        }

        await conn.execute(
            `UPDATE payments
             SET status = 'paid',
                 ref_id = ?,
                 paid_at = NOW(),
                 failure_reason = NULL,
                 raw_response = ?
             WHERE payment_id = ?`,
            [refId, JSON.stringify(raw), paymentId]
        );

        const [orderResult] = await conn.execute(
            `UPDATE orders
             SET payment_status = 'paid',
                 status = CASE
                     WHEN status = 'pending' THEN 'processing'
                     ELSE status
                 END
             WHERE order_id = ?
               AND payment_status = 'unpaid'
               AND status != 'cancelled'`,
            [orderId]
        );

        if (orderResult.affectedRows === 0) {
            if (orderRows[0]?.status === "cancelled") {
                console.warn(
                    `Payment ${paymentId} was paid for CANCELLED order ${orderId}. Refund needed.`
                );
            } else {
                console.warn(
                    `Payment ${paymentId} was verified, but order ${orderId} could not be updated. Manual review needed.`
                );
            }
        }

        await conn.commit();

        return {
            paymentFinalized: true,
            orderUpdated: orderResult.affectedRows > 0
        };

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



export const verifyAndFinalizePayment = async (authority) => {
    const [rows] = await pool.execute(
        `SELECT payment_id, order_id, amount, status
         FROM payments
         WHERE gateway = 'zarinpal' AND authority = ?
         LIMIT 1`,
        [authority]
    );

    const payment = rows[0];

    if (!payment) {
        return { status: "not_found" };
    }

    const {
        payment_id: paymentId,
        order_id: orderId,
        amount,
        status
    } = payment;

    if (status === "paid") {
        return {
            status: "success",
            orderId,
            alreadyPaid: true
        };
    }

    if (["failed", "refunded"].includes(status)) {
        return {
            status,
            orderId
        };
    }

    if (!["pending", "expired", "cancelled"].includes(status)) {
        return {
            status: "invalid_status",
            orderId
        };
    }

    const result = await verifyPayment({
        amount: Number(amount),
        authority
    });

    if (!result.verified) {
        await pool.execute(
            `UPDATE payments
             SET status = 'failed',
                 failure_reason = ?,
                 raw_response = ?
             WHERE payment_id = ?
               AND status IN ('pending', 'expired')`,
            [
                String(result.message).slice(0, 255),
                JSON.stringify(result.raw),
                paymentId
            ]
        );

        return {
            status: "failed",
            orderId,
            message: result.message
        };
    }

    const finalization = await finalizePaidPayment(
        paymentId,
        orderId,
        result.refId,
        result.raw
    );

    return {
        status: finalization.paymentFinalized
            ? finalization.orderUpdated
                ? "success"
                : "review"
            : "review",
        orderId,
        finalization
    };
};

export const recoverUnverifiedPayments = async () => {
    const [payments] = await pool.execute(
        `SELECT payment_id, order_id, amount, authority, status
        FROM payments
        WHERE gateway = 'zarinpal'
        AND authority IS NOT NULL
        AND status IN ('pending', 'expired', 'cancelled')
        AND (
            status IN ('expired', 'cancelled')
            OR expires_at <= NOW()
        )
        AND (
            recovery_checked_at IS NULL
            OR recovery_checked_at <= DATE_SUB(NOW(), INTERVAL 30 MINUTE)
        )
        ORDER BY created_at ASC
        LIMIT 100`
    );

    const summary = {
        total: payments.length,
        processed: 0,
        successful: 0,
        review: 0,
        notPaid: 0,
        errors: 0
    };

    for (const payment of payments) {
        const {
            payment_id: paymentId,
            order_id: orderId,
            amount,
            authority
        } = payment;

        try {
            const result = await verifyPayment({
                amount: Number(amount),
                authority
            });

            summary.processed++;

            await pool.execute(
                `UPDATE payments
                SET recovery_checked_at = NOW()
                WHERE payment_id = ?`,
                [paymentId]
            );

            if (!result.verified) {
                summary.notPaid++;

                console.log(
                    `Payment ${paymentId} not verified:`,
                    result.message
                );

                continue;
            }

            const finalization = await finalizePaidPayment(
                paymentId,
                orderId,
                result.refId,
                result.raw
            );

            if (!finalization.paymentFinalized) {
                summary.review++;
            } else if (finalization.orderUpdated) {
                summary.successful++;
            } else {
                summary.review++;
            }

        } catch (err) {
            summary.errors++;

            console.error(
                `Recovery failed for payment ${paymentId}:`,
                err.message
            );
        }
    }

    console.log("Zarinpal recovery completed:", summary);

    return summary;
};



export const paymentCallback = async (req, res) => {
    const authority =
        typeof req.query.Authority === "string"
            ? req.query.Authority.trim()
            : "";

    const gatewayStatus = req.query.Status;

    if (!authority || authority.length > 100) {
        return res.redirect(frontendResultUrl("error"));
    }

    try {
        const [rows] = await pool.execute(
            `SELECT payment_id, order_id, status
             FROM payments
             WHERE gateway = 'zarinpal' AND authority = ?
             LIMIT 1`,
            [authority]
        );

        const payment = rows[0];

        if (!payment) {
            return res.redirect(frontendResultUrl("error"));
        }

        if (payment.status === "paid") {
            return res.redirect(
                frontendResultUrl("success", payment.order_id)
            );
        }

        if (gatewayStatus !== "OK") {
            await pool.execute(
                `UPDATE payments
                 SET status = 'cancelled'
                 WHERE payment_id = ?
                   AND status = 'pending'`,
                [payment.payment_id]
            );

            return res.redirect(
                frontendResultUrl("cancelled", payment.order_id)
            );
        }

        const result = await verifyAndFinalizePayment(authority);

        return res.redirect(
            frontendResultUrl(result.status, result.orderId)
        );

    } catch (err) {
        console.error("paymentCallback error:", err);

        return res.redirect(frontendResultUrl("error"));
    }
};