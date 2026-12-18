import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { createOrderFromCart } from "../../services/checkoutService";
import { initiatePayment } from "../../services/paymentService";

const useCheckout = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async (shippingAddress: string) => {
        
      const order = await createOrderFromCart(shippingAddress);

      try {
        const payment = await initiatePayment(order.order_id);
        return { orderId: order.order_id, paymentUrl: payment.payment_url };
      } catch {
        return { orderId: order.order_id, paymentUrl: null };
      }
    },
    onSuccess: ({ orderId, paymentUrl }) => {

    queryClient.invalidateQueries({ queryKey: ["products"] });

    if (paymentUrl) {
        window.location.assign(paymentUrl);
        return;
    }

    queryClient.invalidateQueries({ queryKey: ["cart"] }); 
    navigate(`/orders/${orderId}`);
    },
    onError: () => {
    queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
};

export default useCheckout;