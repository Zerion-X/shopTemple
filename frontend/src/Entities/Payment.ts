export const PAYMENT_STATUSES: PaymentStatus[] = [
  "paid",
  "refunded",
  "unpaid"
];

export type PaymentStatus =
  | "paid"
  | "refunded"
  | "unpaid"
