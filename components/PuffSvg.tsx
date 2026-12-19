import type { Accessory, MascotState } from "@/lib/mascot";

type Props = { state: MascotState; color: string; accessory: Accessory };

// Puff: a round cloud with a face. Animation comes from CSS classes in globals.css.
export default function PuffSvg({ state, color, accessory }: Props) {
  return (
    <svg className={`puff ${state}`} viewBox="0 0 200 200" role="img" aria-label={`Puff, ${state}`}>
      <ellipse className="puff-shadow" cx="100" cy="184" rx="52" ry="8" />
      <g className="puff-body">
        <g fill={color} stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round">
          <circle cx="62" cy="96" r="34" />
          <circle cx="138" cy="96" r="34" />
          <circle cx="100" cy="68" r="40" />
          <circle cx="100" cy="122" r="46" />
        </g>
        <g fill={color}>
          <circle cx="62" cy="96" r="31" />
          <circle cx="138" cy="96" r="31" />
          <circle cx="100" cy="68" r="37" />
          <circle cx="100" cy="122" r="43" />
        </g>

        <g className="puff-face">
          <g className="puff-eyes" fill="#1a1a1a">
            <ellipse className="eye" cx="80" cy="112" rx="6" ry="9" />
            <ellipse className="eye" cx="120" cy="112" rx="6" ry="9" />
          </g>
          <circle cx="66" cy="128" r="8" fill="#ff9fb8" opacity="0.7" />
          <circle cx="134" cy="128" r="8" fill="#ff9fb8" opacity="0.7" />
          <path className="mouth-closed" d="M90 130 Q100 140 110 130" fill="none" stroke="#1a1a1a" strokeWidth="5" strokeLinecap="round" />
          <ellipse className="mouth-open" cx="100" cy="134" rx="9" ry="8" fill="#1a1a1a" />
        </g>

        {accessory === "headphones" && (
          <g stroke="#1a1a1a" strokeWidth="5" strokeLinecap="round">
            <path d="M52 100 Q52 40 100 40 Q148 40 148 100" fill="none" strokeWidth="8" />
            <rect x="40" y="92" width="20" height="38" rx="9" fill="#ff5c8a" />
            <rect x="140" y="92" width="20" height="38" rx="9" fill="#ff5c8a" />
          </g>
        )}
        {accessory === "bow" && (
          <g stroke="#1a1a1a" strokeWidth="4" strokeLinejoin="round" fill="#ff5c8a">
            <path d="M100 38 L76 22 L76 54 Z" />
            <path d="M100 38 L124 22 L124 54 Z" />
            <circle cx="100" cy="38" r="8" />
          </g>
        )}
        {accessory === "hat" && (
          <g stroke="#1a1a1a" strokeWidth="4" strokeLinejoin="round">
            <path d="M70 40 L100 0 L130 40 Z" fill="#6c7bff" />
            <ellipse cx="100" cy="40" rx="38" ry="8" fill="#4a58d6" />
            <circle cx="100" cy="2" r="6" fill="#ffd34a" />
          </g>
        )}
      </g>
    </svg>
  );
}
