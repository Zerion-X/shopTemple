import express from "express";
import { auth } from "../middleware/auth.js";
import arcjetProtect from "../middleware/arcjet.js";

import { initiatePayment, paymentCallback } from "../controllers/payments.js";

const router = express.Router();

router.get("/callback", paymentCallback);

router.post("/:order_id", arcjetProtect, auth, initiatePayment);

export default router;