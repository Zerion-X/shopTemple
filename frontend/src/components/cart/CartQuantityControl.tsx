import { useQueryClient } from "@tanstack/react-query";
import useCart from "../../hooks/Cart/useCart";
import useCartAdd from "../../hooks/Cart/useCartAdd";
import useCartUpdate from "../../hooks/Cart/useCartUpdate";
import useCartDelete from "../../hooks/Cart/useCartDelete";
import { getErrorMessage } from "../../pages/CartPage";
import { Link } from "react-router-dom";

interface Props {
  productId: number;
  stock: number;
}

const MAX_QUANTITY = 1000;

const CartQuantityControl = ({ productId, stock }: Props) => {
  const queryClient = useQueryClient();
  const { data: cart, isPending, isError, refetch } = useCart();

  const addMutation = useCartAdd();
  const updateMutation = useCartUpdate();
  const deleteMutation = useCartDelete();

  const cartItem = cart?.items.find((item) => item.product_id === productId);

  const quantity = cartItem?.quantity ?? 0;
  const maxQuantity = Math.min(MAX_QUANTITY, stock);

  const isUpdating =
    addMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  const mutationError =
    addMutation.error ?? updateMutation.error ?? deleteMutation.error;

  const clearErrors = () => {
    addMutation.reset();
    updateMutation.reset();
    deleteMutation.reset();
  };

  const refreshStock = () => {
    refetch();
    queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const handleAdd = () => {
    clearErrors();
    addMutation.mutate(
      {
        product_id: productId,
        quantity: 1,
      },
      { onError: refreshStock },
    );
  };

  const handleIncrease = () => {
    clearErrors();
    updateMutation.mutate(
      {
        product_id: productId,
        quantity: quantity + 1,
      },
      { onError: refreshStock },
    );
  };

  const handleDecrease = () => {
    clearErrors();

    if (quantity === 1) {
      deleteMutation.mutate(productId);
      return;
    }

    updateMutation.mutate({
      product_id: productId,
      quantity: quantity - 1,
    });
  };

  if (isPending) {
    return <div className="h-12 w-full animate-pulse bg-[#FCE1E5]" />;
  }

  if (isError || !cart) {
    return (
      <button
        type="button"
        onClick={() => refetch()}
        className="w-full border border-[#E7A9B7] px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-[#C93663] hover:bg-[#FCE1E5]"
      >
        Retry Loading Cart
      </button>
    );
  }

  return (
    <div>
      {quantity === 0 ? (
        stock === 0 ? (
          <button
            type="button"
            disabled
            className="w-full cursor-not-allowed border border-rose-200 px-6 py-3 text-sm tracking-widest text-rose-300"
          >
            SOLD OUT
          </button>
        ) : (
          <button
            type="button"
            onClick={handleAdd}
            disabled={isUpdating}
            className="w-full border border-rose-300 px-6 py-3 text-sm tracking-widest text-rose-800 transition hover:bg-rose-800 hover:text-white disabled:opacity-50"
          >
            Add to Cart
          </button>
        )
      ) : (
        <div className="flex w-full items-center gap-3">
          {/* Quantity selector */}
          <div className="flex flex-[1.6] items-center justify-between border border-rose-300 px-5 py-2.5 text-rose-800">
            <button
              type="button"
              onClick={handleDecrease}
              disabled={isUpdating}
              className="text-xl transition hover:text-rose-500 disabled:opacity-50"
            >
              −
            </button>

            <div className="flex flex-col items-center">
              <span className="text-xl leading-none">{quantity}</span>
              <span className="mt-1 text-[10px] tracking-[0.2em]">IN CART</span>
            </div>

            <button
              type="button"
              onClick={handleIncrease}
              disabled={isUpdating || quantity >= maxQuantity}
              className="text-xl transition hover:text-rose-500 disabled:opacity-50"
            >
              +
            </button>
          </div>

          {/* Go to cart */}
          <Link
            to="/cart"
            className="flex flex-1 items-center justify-center gap-2 bg-rose-800 px-4 py-4 text-sm tracking-wide text-white transition hover:bg-rose-700"
          >
            Go to cart
            <span>→</span>
          </Link>
        </div>
      )}

      {mutationError && (
        <p role="alert" className="mt-2 text-xs text-[#C93663]">
          {getErrorMessage(mutationError)}
        </p>
      )}

      {quantity > 0 && stock > 0 && quantity >= stock && !mutationError && (
        <p className="mt-2 text-xs text-[#9B6476]">
          You have the maximum available quantity in your cart.
        </p>
      )}
    </div>
  );
};

export default CartQuantityControl;
