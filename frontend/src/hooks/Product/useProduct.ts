import { useQuery } from "@tanstack/react-query";
import ms from "ms";
import { getProductById } from "../../services/productService";

const useProduct = (id: number) =>
  useQuery({
    queryKey: ["products", id],
    queryFn: () => getProductById(id),
    staleTime: ms("1m"),
    refetchOnMount: "always"
  });

export default useProduct;