import type { LucideIcon } from "lucide-react";
import { Icn } from "@/shared/ui";

/** A button that is only an icon. Its name shows as a tooltip and is read out. */
export default function Tool({
  name,
  icon,
  className = "",
  ...props
}: React.ComponentProps<"button"> & { name: string; icon: LucideIcon }) {
  return (
    <button type="button" title={name} aria-label={name} className={"tool " + className} {...props}>
      <Icn icon={icon} />
    </button>
  );
}
