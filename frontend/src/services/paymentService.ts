import { axiosInstance } from "./api-client"; 

export interface InitiatePaymentResponse {
  message: string;
  payment_id: number;
  payment_url: string;
}

export const initiatePayment = async (orderId: number) => {
  const { data } = await axiosInstance.post<InitiatePaymentResponse>(
    `/payments/${orderId}`,
  );
  return data;
};