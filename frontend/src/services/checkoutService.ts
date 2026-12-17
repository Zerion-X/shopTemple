import { axiosInstance } from "./api-client";

export interface CheckoutResponse {
  order_id: number;
}

export const createOrderFromCart = async (shippingAddress: string) => {
  const { data } = await axiosInstance.post<CheckoutResponse>("/checkout", {
    shipping_address: shippingAddress,
  });
  return data;
};