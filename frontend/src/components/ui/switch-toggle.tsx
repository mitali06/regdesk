import * as React from "react";
import { cn } from "@/lib/utils";

/** Accessible on/off switch (role="switch"), styled like shadcn's Switch. */
function Switch({ checked, onCheckedChange, className, ...props }:
  Omit<React.ComponentProps<"button">, "onChange"> & { checked: boolean; onCheckedChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} data-state={checked ? "checked" : "unchecked"}
      onClick={() => onCheckedChange(!checked)}
      className={cn("peer inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent shadow-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input", className)}
      {...props}>
      <span className={cn("bg-card pointer-events-none block size-4 rounded-full ring-0 shadow transition-transform", checked ? "translate-x-4" : "translate-x-0.5")} />
    </button>
  );
}

export { Switch };
