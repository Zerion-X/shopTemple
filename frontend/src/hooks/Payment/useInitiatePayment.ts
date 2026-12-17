import { useMutation } from "@tanstack/react-query";
import { initiatePayment } from "../../services/paymentService";

const useInitiatePayment = () =>
  useMutation({
    mutationFn: initiatePayment,
    onSuccess: (data) => {
      window.location.assign(data.payment_url);
    },
  });

export default useInitiatePayment;