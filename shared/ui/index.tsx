import type { ComponentProps, CSSProperties, ReactNode } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";

export function Glass({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={"glass " + className} {...props} />;
}

export function Btn({ className = "", ...props }: ComponentProps<"button">) {
  return <button type="button" className={"btn " + className} {...props} />;
}

export function Icn({ icon: Icon, ...props }: LucideProps & { icon: LucideIcon }) {
  return <Icon aria-hidden size={18} strokeWidth={1.9} {...props} />;
}

export function Inp({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={"inp " + className} {...props} />;
}

export function Sel({ className = "", ...props }: ComponentProps<"select">) {
  return <select className={"sel " + className} {...props} />;
}

export function Sw({ className = "", ...props }: ComponentProps<"input">) {
  return <input type="checkbox" role="switch" className={"sw " + className} {...props} />;
}

export function Slider({ className = "", ...props }: ComponentProps<"input">) {
  return <input type="range" className={"slider " + className} {...props} />;
}

export function Tab({ className = "", ...props }: ComponentProps<"button">) {
  return <button type="button" className={"tab " + className} {...props} />;
}

export function Dlg({ className = "", ...props }: ComponentProps<"dialog">) {
  return <dialog className={"dlg " + className} {...props} />;
}

export function Tip({ className = "", ...props }: ComponentProps<"span">) {
  return <span role="tooltip" className={"tip " + className} {...props} />;
}

export function Chip({ className = "", ...props }: ComponentProps<"span">) {
  return <span className={"chip " + className} {...props} />;
}

export function Seg<T extends string>({
  value,
  options,
  onChange,
  label,
  className = "",
}: {
  value: T;
  options: { id: T; name: ReactNode }[];
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  const at = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div
      className={"seg " + className}
      role="radiogroup"
      aria-label={label}
      style={{ "--i": at, "--n": options.length } as CSSProperties}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          onKeyDown={(ev) => {
            const step = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 0;
            if (!step) return;
            ev.preventDefault();
            const next = options[(at + step + options.length) % options.length];
            onChange(next.id);
            (ev.currentTarget.parentElement?.children[options.indexOf(next)] as HTMLElement | undefined)?.focus();
          }}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}
