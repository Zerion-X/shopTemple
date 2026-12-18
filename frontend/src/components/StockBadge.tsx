interface Props {
  stock: number;
  className?: string;
}

const LOW_STOCK_THRESHOLD = 5;

const StockBadge = ({ stock, className = "" }: Props) => {
  if (stock === 0) {
    return (
      <span
        className={`text-xs font-medium uppercase tracking-[0.12em] text-[#C93663] ${className}`}
      >
        Out of stock
      </span>
    );
  }

  if (stock <= LOW_STOCK_THRESHOLD) {
    return (
      <span className={`text-xs tracking-wide text-[#A85A70] ${className}`}>
        Only {stock} left
      </span>
    );
  }

  return null;
};

export default StockBadge;
