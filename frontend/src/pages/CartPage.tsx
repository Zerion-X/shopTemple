import { Link } from "react-router-dom";
import useCart from "../hooks/Cart/useCart";
import useCartUpdate from "../hooks/Cart/useCartUpdate";
import useCartDelete from "../hooks/Cart/useCartDelete";
import useCartClear from "../hooks/Cart/useCartClear";
import { isAxiosError } from "axios";
import useUser from "../hooks/Auth/useUser";
import useCheckout from "../hooks/Checkout/useCheckout";
import { getStockIssues } from "../utils/getStockIssues";
import { useEffect, useState } from "react";

export const getErrorMessage = (error: unknown) => {
  if (isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === "string") return data;
    if (typeof data?.message === "string") return data.message;
    if (typeof data?.error === "string") return data.error;
  }

  return "Something went wrong. Please try again.";
};

export const formatPrice = (amount: number) =>
  `${Math.round(amount).toLocaleString("en-US")} IRR`;

const CartPage = () => {
  const { data: cart, isPending, isError, refetch } = useCart();

  const updateMutation = useCartUpdate();
  const deleteMutation = useCartDelete();
  const clearMutation = useCartClear();

  const { data: user } = useUser();
  const checkoutMutation = useCheckout();
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (user?.address) {
      setAddress((prev) => prev || user.address || "");
    }
  }, [user]);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  const trimmedAddress = address.trim();

  const items = cart?.items ?? [];

  const subtotal = items.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );

  const isUpdating =
    updateMutation.isPending ||
    deleteMutation.isPending ||
    clearMutation.isPending;

  const isCheckingOut =
    checkoutMutation.isPending || checkoutMutation.isSuccess;

  const hasStockProblem = items.some(
    (item) => item.quantity > item.stock_quantity,
  );

  const canCheckout =
    trimmedAddress.length >= 5 &&
    !isUpdating &&
    !isCheckingOut &&
    !hasStockProblem;

  const handleIncrease = (productId: number, quantity: number) => {
    updateMutation.mutate(
      {
        product_id: productId,
        quantity: quantity + 1,
      },
      { onError: () => refetch() },
    );
  };

  const handleDecrease = (productId: number, quantity: number) => {
    if (quantity === 1) {
      deleteMutation.mutate(productId);
      return;
    }

    updateMutation.mutate({
      product_id: productId,
      quantity: quantity - 1,
    });
  };

  // Loading state
  if (isPending) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#E8B7C1] border-t-[#8B2942]" />
          <p className="mt-4 text-sm tracking-wide text-[#8B2942]">
            Loading your cart...
          </p>
        </div>
      </div>
    );
  }

  // Error state
  if (isError || !cart) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-4">
        <h2 className="font-serif text-3xl text-[#351522]">
          Something went wrong
        </h2>
        <p className="mt-3 text-sm text-[#8B5A3C]">
          We couldn't load your shopping cart.
        </p>
        <button
          onClick={() => refetch()}
          className="mt-6 bg-[#8B2942] px-8 py-3 text-sm tracking-wide text-white transition hover:bg-[#702036]"
        >
          Try again
        </button>
      </div>
    );
  }

  // Empty cart state
  if (items.length === 0) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center px-4 text-center">
        <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-[#F8EFE5]">
          <span className="text-4xl text-[#8B2942]">♡</span>
        </div>

        <h1 className="font-serif text-4xl text-[#351522]">
          Your cart is empty
        </h1>

        <p className="mt-3 max-w-sm text-sm leading-6 text-[#8B5A3C]">
          Looks like you haven't added anything to your cart yet. Let's find
          something you'll love.
        </p>

        <Link
          to="/"
          className="mt-8 bg-[#8B2942] px-9 py-3.5 text-sm tracking-widest text-white transition hover:bg-[#702036]"
        >
          CONTINUE SHOPPING
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFAF9] px-4 py-12 sm:px-8 lg:px-16">
      <div className="mx-auto max-w-7xl">
        {/* Page heading */}
        <div className="mb-10">
          <p className="text-xs tracking-[0.3em] text-[#9A5B2E]">
            YOUR SHOPPING BAG
          </p>

          <h1 className="mt-2 font-serif text-4xl text-[#351522] sm:text-5xl">
            Shopping Cart
          </h1>

          <p className="mt-3 text-sm text-[#8B5A3C]">
            You have {items.reduce((sum, item) => sum + item.quantity, 0)}{" "}
            {items.reduce((sum, item) => sum + item.quantity, 0) === 1
              ? "item"
              : "items"}{" "}
            in your cart.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.7fr_1fr]">
          {/* Cart items */}
          <section>
            <div className="mb-5 flex items-center justify-between border-b border-[#EBD9D8] pb-4">
              <h2 className="font-serif text-2xl text-[#351522]">Your Items</h2>

              <button
                onClick={() => clearMutation.mutate()}
                disabled={isUpdating}
                className="text-xs tracking-wide text-[#9A5B2E] underline underline-offset-4 transition hover:text-[#8B2942] disabled:opacity-50"
              >
                Clear cart
              </button>
            </div>

            {updateMutation.error && (
              <p role="alert" className="mb-4 text-xs text-[#C93663]">
                {getErrorMessage(updateMutation.error)}
              </p>
            )}

            <div className="space-y-6">
              {items.map((item) => (
                <div
                  key={item.product_id}
                  className="flex gap-4 border-b border-[#EBD9D8] pb-6 sm:gap-6"
                >
                  {/* Product image */}
                  <div className="h-28 w-24 shrink-0 overflow-hidden bg-[#F8EFE5] sm:h-36 sm:w-32">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-3xl text-[#C49A9D]">
                        ♡
                      </div>
                    )}
                  </div>

                  {/* Product information */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <h3 className="font-serif text-lg text-[#351522] sm:text-xl">
                        {item.name}
                      </h3>

                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#8B5A3C] sm:text-sm">
                        {item.description}
                      </p>

                      <p className="mt-2 text-sm font-medium text-[#8B2942]">
                        {formatPrice(item.price)}
                      </p>

                      {item.stock_quantity === 0 ? (
                        <p className="mt-2 text-xs text-[#C93663]">
                          Out of stock. Please remove this item.
                        </p>
                      ) : item.quantity > item.stock_quantity ? (
                        <p className="mt-2 text-xs text-[#C93663]">
                          Only {item.stock_quantity} left. Please reduce the
                          quantity.
                        </p>
                      ) : item.stock_quantity <= 5 ? (
                        <p className="mt-2 text-xs text-[#9A5B2E]">
                          Only {item.stock_quantity} left in stock.
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      {/* Quantity selector */}
                      <div className="flex items-center border border-[#E8B7C1] text-[#8B2942]">
                        <button
                          onClick={() =>
                            handleDecrease(item.product_id, item.quantity)
                          }
                          disabled={isUpdating}
                          className="px-3 py-1.5 transition hover:bg-[#F8EFE5] disabled:opacity-40"
                        >
                          −
                        </button>

                        <span className="min-w-8 text-center text-sm">
                          {item.quantity}
                        </span>

                        <button
                          onClick={() =>
                            handleIncrease(item.product_id, item.quantity)
                          }
                          disabled={
                            isUpdating ||
                            item.quantity >= Math.min(1000, item.stock_quantity)
                          }
                          className="px-3 py-1.5 transition hover:bg-[#F8EFE5] disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>

                      {/* Remove item */}
                      <button
                        onClick={() => deleteMutation.mutate(item.product_id)}
                        disabled={isUpdating}
                        className="text-xs text-[#9A5B2E] underline underline-offset-4 transition hover:text-[#8B2942] disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {/* Item total */}
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-sm font-medium text-[#351522]">
                      {formatPrice(item.price * item.quantity)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Order summary */}
          <aside className="h-fit border border-[#EBD9D8] bg-white p-6 sm:p-8">
            <h2 className="font-serif text-2xl text-[#351522]">
              Order Summary
            </h2>

            <div className="mt-8 space-y-5 text-sm">
              <div className="flex justify-between text-[#8B5A3C]">
                <span>Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
              </div>

              <div className="flex justify-between text-[#8B5A3C]">
                <span>Shipping</span>
                <span className="text-xs">Calculated at checkout</span>
              </div>

              <div className="border-t border-[#EBD9D8] pt-5">
                <div className="flex justify-between">
                  <span className="font-medium text-[#351522]">
                    Estimated Total
                  </span>
                  <span className="font-medium text-[#8B2942]">
                    {formatPrice(subtotal)}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#A77F78]">
                  Shipping costs are not included.
                </p>
              </div>
            </div>

            <div className="mt-8">
              <label
                htmlFor="shipping-address"
                className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-[#9A5B2E]"
              >
                Shipping address
              </label>

              <textarea
                id="shipping-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Street, city, postal code..."
                className="w-full resize-none border border-[#E8B7C1] bg-white p-3 text-sm text-[#351522] outline-none transition placeholder:text-[#A77F78] focus:border-[#8B2942]"
              />

              <p className="mt-1 text-xs text-[#A77F78]">
                At least 5 characters.
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                checkoutMutation.mutate(trimmedAddress, {
                  onError: () => refetch(),
                })
              }
              disabled={!canCheckout}
              className="mt-5 w-full bg-[#8B2942] px-6 py-4 text-sm tracking-[0.15em] text-white transition hover:bg-[#702036] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {checkoutMutation.isSuccess
                ? "REDIRECTING TO PAYMENT..."
                : checkoutMutation.isPending
                  ? "PLEASE WAIT..."
                  : "PAY NOW"}
            </button>

            {hasStockProblem && (
              <p className="mt-3 text-center text-xs leading-5 text-[#C93663]">
                Please fix the highlighted items before checking out.
              </p>
            )}

            {checkoutMutation.error && (
              <div
                role="alert"
                className="mt-3 text-center text-xs leading-5 text-[#C93663]"
              >
                <p>{getErrorMessage(checkoutMutation.error)}</p>

                {getStockIssues(checkoutMutation.error).map((issue) => (
                  <p key={issue.product_id} className="mt-1">
                    {issue.name}: requested {issue.requested}, available{" "}
                    {issue.available}
                  </p>
                ))}
              </div>
            )}

            <Link
              to="/"
              className="mt-5 block text-center text-xs tracking-widest text-[#8B5A3C] underline underline-offset-4 transition hover:text-[#8B2942]"
            >
              CONTINUE SHOPPING
            </Link>

            <p className="mt-8 text-center text-xs leading-5 text-[#A77F78]">
              Thank you for shopping with ShopTemple.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default CartPage;
