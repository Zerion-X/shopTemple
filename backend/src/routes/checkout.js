import express from "express";
import Joi from "joi";
import { auth } from "../middleware/auth.js";
import arcjetProtect from "../middleware/arcjet.js";

import { createOrderFromCart } from "../controllers/orders.js";

const router = express.Router();

const checkoutSchema = Joi.object({
    shipping_address: Joi.string().trim().min(5).max(500).required()
});

const validateCheckout = (req, res, next) => {
    const { error, value } = checkoutSchema.validate(req.body);
    if (error) {
        return res.status(400).json({ message: error.details[0].message });
    }
    req.body = value;
    next();
};

router.post("/", arcjetProtect, auth, validateCheckout, createOrderFromCart);

export default router;