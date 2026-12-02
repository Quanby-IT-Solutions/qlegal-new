import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

/** Merge class names. One implementation, shared with the Qsign web app. */
export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs))
}
