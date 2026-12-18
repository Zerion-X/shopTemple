import { pool } from "../lib/db.js";
import { invalidateHomeCache } from "../utils/homeCache.js";
const createOrderFromCart = async (req, res) => {
  const userId = req.user.user_id;
  const { shipping_address } = req.body;

  if (typeof shipping_address !== "string" || shipping_address.trim() === "") {
    return res.status(400).json({ message: "Address is required!" });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [cartItems] = await connection.execute(
      `SELECT ci.product_id, ci.quantity, p.price, p.name, p.stock_quantity
       FROM cart_items ci
       JOIN carts c ON ci.cart_id = c.cart_id
       JOIN products p ON ci.product_id = p.product_id
       WHERE c.user_id = ?
       ORDER BY ci.product_id
       FOR UPDATE`,
      [userId]
    );

    if (cartItems.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: "Cart is empty!" });
    }

    const unavailable = cartItems.filter(
      (item) => item.quantity > item.stock_quantity
    );

    if (unavailable.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        message: "Some items are no longer available in the requested quantity!",
        items: unavailable.map((item) => ({
          product_id: item.product_id,
          name: item.name,
          requested: item.quantity,
          available: item.stock_quantity,
        })),
      });
    }

    const totalAmount = cartItems.reduce((acc, item) => {
      return acc + Number(item.price) * item.quantity;
    }, 0);

    const [orderResult] = await connection.execute(
      `INSERT INTO orders (user_id, total_amount, shipping_address, status)
       VALUES (?, ?, ?, 'pending')`,
      [userId, totalAmount, shipping_address.trim()]
    );

    const orderId = orderResult.insertId;

    const orderItemsValues = cartItems.map((item) => [
      orderId,
      item.product_id,
      item.name,
      item.quantity,
      item.price,
    ]);

    await connection.query(
      `INSERT INTO order_items (order_id, product_id, product_name, quantity, price_per_unit)
       VALUES ?`,
      [orderItemsValues]
    );

    for (const item of cartItems) {
      const [stockResult] = await connection.execute(
        `UPDATE products
         SET stock_quantity = stock_quantity - ?
         WHERE product_id = ? AND stock_quantity >= ?`,
        [item.quantity, item.product_id, item.quantity]
      );

      if (stockResult.affectedRows === 0) {
        throw new Error(`Stock changed for product ${item.product_id}`);
      }
    }

    await connection.execute(
      `DELETE ci FROM cart_items ci
       JOIN carts c ON ci.cart_id = c.cart_id
       WHERE c.user_id = ?`,
      [userId]
    );

    await connection.commit();

    invalidateHomeCache();

    return res.status(201).json({
      message: "Order registered successfully.",
      order_id: orderId,
      total_amount: totalAmount,
    });
  } catch (error) {
    await connection.rollback();
    console.error("Error creating order:", error);
    return res.status(500).json({ message: "Error creating order!" });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];

const getUserOrders = async (req, res) => {
  const userId = req.user.user_id;

  try {
    const [orders] = await pool.execute(
      `SELECT o.order_id, o.total_amount, o.shipping_address, o.status, o.payment_status, o.created_at,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS items_count
       FROM orders o
       WHERE o.user_id = ?
       ORDER BY o.created_at DESC`,
      [userId]
    );

    return res.status(200).json({
      orders: orders.map((order) => ({
        ...order,
        total_amount: Number(order.total_amount),
      })),
    });
  } catch (error) {
    console.error("Error fetching user orders:", error);
    return res.status(500).json({ message: "Error fetching orders!" });
  }
};


const getOrderById = async (req, res) => {
  const orderId = Number(req.params.id);
  const user = req.user;

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ message: "Invalid order id!" });
  }

  try {
    const [orders] = await pool.execute(
      `SELECT order_id, user_id, total_amount, shipping_address, status, payment_status, created_at
       FROM orders
       WHERE order_id = ?`,
      [orderId]
    );

    if (orders.length === 0) {
      return res.status(404).json({ message: "Order not found!" });
    }

    const order = orders[0];

    if (
      user.role !== "admin" &&
      Number(order.user_id) !== Number(user.user_id)
    ) {
      return res.status(403).json({
        message: "You are not allowed to see this order!",
      });
    }

    const [items] = await pool.execute(
      `SELECT 
         oi.product_id,
         oi.product_name AS name,
         oi.quantity,
         oi.price_per_unit,
         p.image_url
       FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.product_id
       WHERE oi.order_id = ?`,
      [orderId]
    );

    return res.status(200).json({
      order: {
        ...order,
        total_amount: Number(order.total_amount),
        items: items.map((item) => ({
          ...item,
          price_per_unit: Number(item.price_per_unit),
          image_url: item.image_url ?? null,
        })),
      },
    });
  } catch (error) {
    console.error("Error fetching order:", error);
    return res.status(500).json({
      message: "Error fetching order!",
    });
  }
};


const getAllOrders = async (req, res) => {
  try {
    const [orders] = await pool.execute(
      `SELECT o.order_id, o.total_amount, o.shipping_address, o.status, o.payment_status, o.created_at,
              u.user_id, u.full_name, u.email
       FROM orders o
       JOIN users u ON o.user_id = u.user_id
       ORDER BY o.created_at DESC`
    );

    return res.status(200).json({
      orders: orders.map((order) => ({
        ...order,
        total_amount: Number(order.total_amount),
      })),
    });
  } catch (error) {
    console.error("Error fetching all orders:", error);
    return res.status(500).json({ message: "Error fetching orders!" });
  }
};

const cancelOrderWithRestock = async (connection, orderId) => {
  await connection.execute(
    `UPDATE products p
     JOIN (
       SELECT product_id, SUM(quantity) AS qty
       FROM order_items
       WHERE order_id = ?
       GROUP BY product_id
     ) oi ON oi.product_id = p.product_id
     SET p.stock_quantity = p.stock_quantity + oi.qty`,
    [orderId]
  );

  await connection.execute(
    `UPDATE payments SET status = 'cancelled'
     WHERE order_id = ? AND status = 'pending'`,
    [orderId]
  );

  await connection.execute(
    `UPDATE orders SET status = 'cancelled' WHERE order_id = ?`,
    [orderId]
  );
};

const updateOrderStatus = async (req, res) => {
  const orderId = Number(req.params.id);
  const { status } = req.body;

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ message: "Invalid order id!" });
  }

  if (!status || !ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ message: "Invalid order status!" });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [orders] = await connection.execute(
      `SELECT status, payment_status FROM orders WHERE order_id = ? FOR UPDATE`,
      [orderId]
    );

    if (orders.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: "Order not found!" });
    }

    const current = orders[0];

    if (current.status === status) {
      await connection.rollback();
      return res.status(200).json({ message: "Order status was updated" });
    }

    if (current.status === "cancelled") {
      await connection.rollback();
      return res
        .status(409)
        .json({ message: "Cancelled orders cannot be changed!" });
    }

    if (status === "cancelled") {
      await cancelOrderWithRestock(connection, orderId);
    } else {
      await connection.execute(
        `UPDATE orders SET status = ? WHERE order_id = ?`,
        [status, orderId]
      );
    }

    await connection.commit();

    invalidateHomeCache();

    return res.status(200).json({
      message:
        status === "cancelled" && current.payment_status === "paid"
          ? "Order cancelled. It was already paid, so it needs a manual refund."
          : "Order status was updated",
    });
  } catch (error) {
    await connection.rollback();
    console.error("Error updating order status:", error);
    return res.status(500).json({ message: "Error updating order status!" });
  } finally {
    connection.release();
  }
};

export { createOrderFromCart, getUserOrders, getOrderById, getAllOrders, updateOrderStatus ,cancelOrderWithRestock};