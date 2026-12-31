interface Props {
  mark?: string;
  size?: number;
  className?: string;
}

export default function BrandMark({ mark = "NF", size = 38, className = "brand-mark" }: Props) {
  const clean = mark.trim().toUpperCase();
  const isDefault = !clean || clean === "NF" || clean === "NT";

  if (!isDefault) {
    return (
      <div className={className} style={{ width: size, height: size }} aria-hidden="true">
        {clean.slice(0, 3)}
      </div>
    );
  }

  return (
    <div
      className={`${className} is-logo-img`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img
        src="/nexford-logo.png"
        alt="Nexford Technologies"
        width={size}
        height={size}
        draggable={false}
      />
    </div>
  );
}
