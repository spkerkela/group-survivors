import { useSyncExternalStore } from "react";
import { isMuted, onSoundChange, toggleSound } from "./sound";

export default function SoundButton() {
  const muted = useSyncExternalStore(onSoundChange, isMuted);
  const label = muted ? "Enable sound" : "Mute sound";
  return (
    <button
      className="utility sound"
      type="button"
      title={`${label} (M)`}
      aria-label={label}
      onClick={toggleSound}
    >
      <svg
        viewBox="0 0 20 16"
        width="24"
        height="20"
        fill="currentColor"
        aria-hidden="true"
        shapeRendering="crispEdges"
      >
        <path d="M1 5h4V3h2V1h3v14H7v-2H5v-2H1z" />
        <path
          d={
            muted
              ? "M12 5h2v2h2V5h2v2h-2v2h2v2h-2V9h-2v2h-2V9h2V7h-2z"
              : "M12 5h2v6h-2zM15 2h2v2h-2zM17 4h2v8h-2zM15 12h2v2h-2z"
          }
        />
      </svg>
    </button>
  );
}
