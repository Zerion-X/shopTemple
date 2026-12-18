import { useQuery } from "@tanstack/react-query";
import ms from "ms";
import { getProducts } from "../../services/productService";

const useProducts = () =>
  useQuery({
    queryKey: ["products"],
    queryFn: getProducts,
    staleTime: ms("1m"),
    refetchOnMount: "always",
    gcTime:ms("10m")
  });

export default useProducts;