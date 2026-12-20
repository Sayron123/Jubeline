import type { ComponentProps } from "react";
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
