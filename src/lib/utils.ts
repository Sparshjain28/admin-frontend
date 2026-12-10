import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Policy pages on the public website.
export const PRIVACY_POLICY_URL = 'https://finonest.com/privacy-policy';
export const TERMS_URL = 'https://finonest.com/terms-and-conditions';
