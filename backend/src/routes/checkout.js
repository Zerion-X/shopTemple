import express from "express";
import Joi from "joi";
import { auth } from "../middleware/auth.js";
import arcjetProtect from "../middleware/arcjet.js";

import { createOrderFromCart } from "../controllers/orders.js";

const router = express.Router();

const checkoutSchema = Joi.object({
    shipping_address: Joi.string().trim().min(5).max(500).required()
});

router.post("/", arcjetProtect, auth, async (req, res, next) => {
    const { error } = checkoutSchema.validate(req.body);

    if (error) return res.status(400).json({ message: error.details[0].message });

    return createOrderFromCart(req, res);
});

export default router;