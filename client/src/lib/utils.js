/**
 * Shared class-name helper used by the shadcn/ui-style components in
 * src/components/ui (button.jsx, animated-hero.jsx).
 */
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Join class names, dropping falsy values and letting later Tailwind classes
 * override earlier ones: cn("px-4 py-2", isWide && "px-8") → "py-2 px-8".
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
