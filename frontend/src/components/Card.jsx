export default function Card({ title, eyebrow, action, children, className = "", accent = false, hover = false }) {
  return (
    <div
      className={`bg-white border border-line rounded-md shadow-card ${
        accent ? "border-l-4 border-l-brand" : ""
      } ${hover ? "card-hover" : ""} ${className}`}
    >
      {(title || eyebrow || action) && (
        <div className="px-5 pt-4 pb-3 flex items-start justify-between border-b border-line">
          <div>
            {eyebrow && <div className="eyebrow mb-0.5">{eyebrow}</div>}
            {title && <h3 className="text-base font-semibold text-dark">{title}</h3>}
          </div>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}
