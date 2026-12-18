const API_TIMEOUT_MS = 15000;

const isSandbox = () => process.env.ZARINPAL_SANDBOX === "true";
const apiBase = () =>
    isSandbox() ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";

export class ZarinpalError extends Error {
    constructor(message, { code = null, raw = null } = {}) {
        super(message);
        this.name = "ZarinpalError";
        this.code = code;
        this.raw = raw;
    }
}

export const getPaymentUrl = (authority) =>
    `${apiBase()}/pg/StartPay/${authority}`;

export const requestPayment = async ({ amount, callbackUrl, description }) => {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID;
    if (!merchantId) {
        throw new ZarinpalError("ZARINPAL_MERCHANT_ID is not set");
    }

    let json;
    try {
        const response = await fetch(`${apiBase()}/pg/v4/payment/request.json`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json"
            },
            body: JSON.stringify({
                merchant_id: merchantId,
                currency: "IRR",
                amount,
                callback_url: callbackUrl,
                description
            }),
            signal: AbortSignal.timeout(API_TIMEOUT_MS)
        });
        json = await response.json();
    } catch (err) {
        throw new ZarinpalError("Could not reach Zarinpal", {
            raw: { error: err.message }
        });
    }

    const data = json?.data;
    if (data && data.code === 100 && data.authority) {
        return { authority: data.authority, raw: json };
    }

    throw new ZarinpalError(
        json?.errors?.message || data?.message || "Zarinpal request failed",
        { code: json?.errors?.code ?? data?.code ?? null, raw: json }
    );
};

export const verifyPayment = async ({ amount, authority }) => {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID;
    if (!merchantId) {
        throw new ZarinpalError("ZARINPAL_MERCHANT_ID is not set");
    }

    let json;
    try {
        const response = await fetch(`${apiBase()}/pg/v4/payment/verify.json`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json"
            },
            body: JSON.stringify({
                merchant_id: merchantId,
                amount,
                authority
            }),
            signal: AbortSignal.timeout(API_TIMEOUT_MS)
        });
        json = await response.json();
    } catch (err) {
        throw new ZarinpalError("Could not reach Zarinpal", {
            raw: { error: err.message }
        });
    }

    const data = json?.data;
    if (data && (data.code === 100 || data.code === 101) && data.ref_id != null) {
        return {
            verified: true,
            alreadyVerified: data.code === 101,
            refId: String(data.ref_id),
            raw: json
        };
    }

    return {
        verified: false,
        code: json?.errors?.code ?? data?.code ?? null,
        message: json?.errors?.message || data?.message || "Verification failed",
        raw: json
    };
};


export const getUnverifiedPayments = async () => {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID;

    if (!merchantId) {
        throw new ZarinpalError("ZARINPAL_MERCHANT_ID is not set");
    }

    let json;

    try {
        const response = await fetch(
            `${apiBase()}/pg/v4/payment/unVerified.json`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json"
                },
                body: JSON.stringify({
                    merchant_id: merchantId
                }),
                signal: AbortSignal.timeout(API_TIMEOUT_MS)
            }
        );

        json = await response.json();

        if (!response.ok) {
            throw new ZarinpalError("Unverified payments request failed", {
                code: json?.errors?.code ?? null,
                raw: json
            });
        }
    } catch (err) {
        if (err instanceof ZarinpalError) {
            throw err;
        }

        throw new ZarinpalError("Could not reach Zarinpal", {
            raw: { error: err.message }
        });
    }

    const data = json?.data;

    if (!data || !Array.isArray(data.authorities)) {
        throw new ZarinpalError(
            json?.errors?.message || "Invalid unverified payments response",
            {
                code: json?.errors?.code ?? data?.code ?? null,
                raw: json
            }
        );
    }

    return {
        payments: data.authorities,
        raw: json
    };
};

