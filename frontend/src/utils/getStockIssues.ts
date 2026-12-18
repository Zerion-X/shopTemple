import { isAxiosError } from "axios";

export interface StockIssue {
  product_id: number;
  name: string;
  requested: number;
  available: number;
}

export const getStockIssues = (error: unknown): StockIssue[] => {
  if (
    isAxiosError(error) &&
    error.response?.status === 409 &&
    Array.isArray(error.response.data?.items)
  ) {
    return error.response.data.items as StockIssue[];
  }
  return [];
};