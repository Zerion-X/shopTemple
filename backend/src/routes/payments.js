import express from "express";
import { auth } from "../middleware/auth.js";
import arcjetProtect from "../middleware/arcjet.js";
import isAdmin from "../middleware/admin.js";
import {
    recoverUnverifiedPayments,
    initiatePayment,
    paymentCallback
} from "../controllers/payments.js";

const router = express.Router();

router.get("/callback", paymentCallback);

router.post("/recover", arcjetProtect, auth, isAdmin, async (req, res) => {
    try {
        const summary = await recoverUnverifiedPayments();

        return res.json({
            message: "Recovery completed",
            summary
        });
    } catch (err) {
        console.error("Recovery error:", err);

        return res.status(500).json({
            message: "Recovery failed"
        });
    }
});

router.post("/:order_id", arcjetProtect, auth, initiatePayment);

export default router;