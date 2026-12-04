const STYLES = {
  submitted: "bg-warn-light text-warn",
  pending: "bg-warn-light text-warn",
  under_review: "bg-warn-light text-warn",
  more_info_needed: "bg-warn-light text-warn",
  approved: "bg-good-light text-good",
  paid: "bg-good-light text-good",
  rejected: "bg-danger-light text-danger",
  denied: "bg-danger-light text-danger",
};

export default function StatusBadge({ status }) {
  const style = STYLES[status] || "bg-gray-100 text-muted";
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded text-xs font-medium capitalize ${style}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}
