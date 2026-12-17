interface Props {
  status: "unpaid" | "paid" | "refunded";
}

const STYLES: Record<Props["status"], string> = {
  unpaid: "bg-[#FCE1E5] text-[#C93663]",
  paid: "bg-emerald-50 text-emerald-700",
  refunded: "bg-[#FFF4F5] text-[#A85A70]",
};

const PaymentStatusBadge = ({ status }: Props) => (
  <span
    className={`px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] ${STYLES[status]}`}
  >
    {status}
  </span>
);

export default PaymentStatusBadge;
