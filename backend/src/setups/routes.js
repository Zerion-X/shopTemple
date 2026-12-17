import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import auth from "../routes/auth.js";
import categories from "../routes/categories.js";
import products from "../routes/products.js";
import brands from "../routes/brands.js";
import reviews from "../routes/reviews.js";
import users from "../routes/user.js";
import cart from "../routes/cart.js";
import orders from "../routes/orders.js";
import wishlistRouter from "../routes/wishlist.js";
import homeRoutes from "../routes/home.js";
import checkout from "../routes/checkout.js";
import paymentsRouter from "../routes/payments.js";
import { error } from "../middleware/error.js";

export default function setupRoutes(app) {
    app.use(express.json({limit: '5mb'}));
    app.use(cors({
    origin: "http://localhost:5173",
    credentials: true,
    }));
    app.use(cookieParser());
    app.use('/api/auth', auth);
    app.use('/api/user', users);
    app.use('/api/categories', categories);
    app.use('/api/products', products);
    app.use('/api/brands', brands);
    app.use('/api/reviews', reviews);
    app.use("/api/cart", cart);
    app.use("/api/orders", orders);
    app.use("/api/wishlist", wishlistRouter);
    app.use("/api/home",homeRoutes);
    app.use("/api/checkout", checkout);
    app.use("/api/payments", paymentsRouter);
    app.use(error);
}