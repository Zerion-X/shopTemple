import express from "express";
import { auth } from "../middleware/auth.js";
import arcjetProtect from "../middleware/arcjet.js";

import { initiatePayment } from "../controllers/payments.js";

const router = express.Router();

router.post("/:order_id", arcjetProtect, auth, initiatePayment);

export default router;