import { useEffect } from "react";
import { isAxiosError } from "axios";
import useInitiatePayment from "../hooks/Payment/useInitiatePayment";

interface Props {
  orderId: number;
  className?: string;
}

const getErrorMessage = (error: unknown) => {
  if (isAxiosError(error)) {
    return error.response?.data?.message ?? "Could not start the payment.";
  }
  return "Something went wrong. Please try again.";
};

const PayOrderButton = ({ orderId, className = "" }: Props) => {
  const { mutate, reset, isPending, isSuccess, error } = useInitiatePayment();
  const isBusy = isPending || isSuccess;

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [reset]);

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => mutate(orderId)}
        disabled={isBusy}
        className="w-full bg-[#C93663] px-6 py-4 text-xs font-medium uppercase tracking-[0.2em] text-white transition-all duration-300 hover:bg-[#79163F] disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isSuccess
          ? "REDIRECTING TO PAYMENT..."
          : isPending
            ? "PLEASE WAIT..."
            : "PAY ONLINE"}
      </button>

      {error && (
        <p
          role="alert"
          className="mt-3 text-center text-xs leading-5 text-[#C93663]"
        >
          {getErrorMessage(error)}
        </p>
      )}
    </div>
  );
};

export default PayOrderButton;
