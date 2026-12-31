import BrandMark from "./BrandMark";

interface Props {
  brandName?: string;
  brandMark?: string;
  fading?: boolean;
}

export default function SplashScreen({
  brandName = "Nexford Technologies",
  brandMark = "NF",
  fading = false,
}: Props) {
  return (
    <div className={`splash-screen${fading ? " is-fading" : ""}`} role="status" aria-live="polite" aria-label={`Loading ${brandName}`}>
      <div className="splash-glow" aria-hidden="true" />
      <div className="splash-content">
        <div className="splash-logo-wrap">
          <BrandMark mark={brandMark} size={92} className="splash-logo" />
        </div>
        <h1 className="splash-name">{brandName}</h1>
        <p className="splash-tag">Sales CRM</p>
        <div className="splash-bar" aria-hidden="true">
          <span />
        </div>
      </div>
      <div className="splash-foot">Loading workspace&hellip;</div>
    </div>
  );
}
