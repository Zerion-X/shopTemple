import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

type PaymentResult = "success" | "failed" | "cancelled" | "error";

const CONTENT: Record<
  PaymentResult,
  { icon: string; iconClass: string; title: string; description: string }
> = {
  success: {
    icon: "✓",
    iconClass: "text-emerald-700",
    title: "Payment successful",
    description: "Your payment was received. Thank you for your order!",
  },
  failed: {
    icon: "✕",
    iconClass: "text-[#C93663]",
    title: "Payment failed",
    description:
      "The payment could not be completed. You can try again from your order page.",
  },
  cancelled: {
    icon: "–",
    iconClass: "text-[#9A5B2E]",
    title: "Payment cancelled",
    description:
      "You cancelled the payment. Your order is still waiting for payment.",
  },
  error: {
    icon: "!",
    iconClass: "text-[#C93663]",
    title: "We couldn't confirm your payment",
    description:
      "If money was deducted from your account, check your order status in a few minutes or contact support.",
  },
};

const isPaymentResult = (value: string | null): value is PaymentResult =>
  value === "success" ||
  value === "failed" ||
  value === "cancelled" ||
  value === "error";

const PaymentResultPage = () => {
  const [params] = useSearchParams();
  const queryClient = useQueryClient();

  const rawStatus = params.get("status");
  const status: PaymentResult = isPaymentResult(rawStatus)
    ? rawStatus
    : "error";

  const orderId = Number(params.get("order_id"));
  const hasOrder = Number.isInteger(orderId) && orderId > 0;

  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["cart"] });
  }, [queryClient]);

  const content = CONTENT[status];

  return (
    <div className="flex min-h-[65vh] flex-col items-center justify-center px-4 text-center">
      <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-[#F8EFE5]">
        <span className={`text-4xl ${content.iconClass}`}>{content.icon}</span>
      </div>

      <p className="text-xs tracking-[0.3em] text-[#9A5B2E]">PAYMENT</p>

      <h1 className="mt-2 font-serif text-4xl text-[#351522]">
        {content.title}
      </h1>

      <p className="mt-3 max-w-sm text-sm leading-6 text-[#8B5A3C]">
        {content.description}
      </p>

      {hasOrder && (
        <Link
          to={`/orders/${orderId}`}
          className="mt-8 bg-[#8B2942] px-9 py-3.5 text-sm tracking-widest text-white transition hover:bg-[#702036]"
        >
          VIEW ORDER
        </Link>
      )}

      <Link
        to="/orders"
        className="mt-5 block text-center text-xs tracking-widest text-[#8B5A3C] underline underline-offset-4 transition hover:text-[#8B2942]"
      >
        ALL ORDERS
      </Link>
    </div>
  );
};

export default PaymentResultPage;
