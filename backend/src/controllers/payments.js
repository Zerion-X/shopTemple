import { pool } from "../lib/db.js";

const findOrderById = async (orderId) => {
    const [orders] = await pool.execute(
        `SELECT * FROM orders WHERE order_id = ?`,
        [orderId]
    );

    return orders[0] || null;
};

const getPaymentbyOrderId = async (orderId) => {
    const [payments] = await pool.execute(
        `SELECT * FROM payments
         WHERE order_id = ?
         ORDER BY created_at DESC, payment_id DESC
         LIMIT 1`,
        [orderId]
    );

    return payments[0] || null;
};

const createPayment = async (orderId, amount) => {
    const [result] = await pool.execute(
        `INSERT INTO payments (order_id, amount, gateway) VALUES (?, ?, ?)`,
        [orderId, amount, "zarinpal"]
    );

    return result.insertId;
};

const initiatePayment = async (req, res) => {
    const order_id = Number(req.params.order_id);
    if (!Number.isInteger(order_id) || order_id <= 0) {
        return res.status(400).json({ message: "Invalid order id!" });
    }

    const order = await findOrderById(order_id);
    if (order === null) {
        return res.status(404).json({ message: "Order not found!" });
    }

    if (Number(order.user_id) !== Number(req.user.user_id)) {
        return res.status(403).json({ message: "You are not allowed to pay for this order!" });
    }

    if (order.payment_status === "paid") {
        return res.status(400).json({ message: "Order has already been paid!" });
    }

    if (order.status === "cancelled") {
        return res.status(400).json({ message: "Cancelled orders cannot be paid!" });
    }

    const amount = order.total_amount;
    const payment = await getPaymentbyOrderId(order_id);

    if (payment !== null && payment.status === "pending") {
        return res.status(409).json({ //for now
            message: "There is already a pending payment attempt for this order!"
        });
    }

    if (payment !== null && payment.status === "refunded") {
        return res.status(400).json({
            message: "This order has already been refunded!"
        });
    }

    const payment_id = await createPayment(order_id, amount);

    return res.status(201).json({
        message: "Payment attempt created successfully!",
        payment_id
    });
};

export default initiatePayment;