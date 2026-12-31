import { RefreshCw, WifiOff } from "lucide-react";

interface Props {
  isOffline: boolean;
  updateAvailable: boolean;
  onApplyUpdate: () => void;
}

export default function PwaBanners({ isOffline, updateAvailable, onApplyUpdate }: Props) {
  if (!isOffline && !updateAvailable) return null;

  return (
    <div className="pwa-banners" role="status" aria-live="polite">
      {isOffline && (
        <div className="pwa-banner offline">
          <WifiOff size={15} />
          <span>You&rsquo;re offline — reconnect to sync changes.</span>
        </div>
      )}
      {updateAvailable && (
        <div className="pwa-banner update">
          <RefreshCw size={15} />
          <span>A new version of Nexford CRM is ready.</span>
          <button type="button" className="btn sm primary" onClick={onApplyUpdate}>
            Update now
          </button>
        </div>
      )}
    </div>
  );
}
