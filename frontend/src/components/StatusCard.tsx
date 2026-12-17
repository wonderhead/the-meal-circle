type StatusCardProps = {
  title: string;
  description: string;
  variant?: "default" | "error";
  as?: "section" | "div";
};

export default function StatusCard({
  title,
  description,
  variant = "default",
  as = "section",
}: StatusCardProps) {
  const Element = as;

  return (
    <Element className={`status-card${variant === "error" ? " status-card-error" : ""}`}>
      <h3 className="status-card-title">{title}</h3>
      <p className="status-card-text">{description}</p>
    </Element>
  );
}
