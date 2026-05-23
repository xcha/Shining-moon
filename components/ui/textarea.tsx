import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "block w-full resize-y bg-transparent border border-rule px-4 py-3 text-[15px] leading-7 text-parchment placeholder:text-parchment-faint focus:outline-none focus:border-bronze transition-colors font-serif",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export { Textarea };
