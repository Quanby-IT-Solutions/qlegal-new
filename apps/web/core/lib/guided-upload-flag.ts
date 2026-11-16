import { env } from "@/env"

/**
 * Guided step-by-step client upload — see `NEXT_PUBLIC_GUIDED_UPLOAD` in `env.ts`.
 * A function (not a constant) so tests can switch it per case.
 */
export function isGuidedUploadEnabled(): boolean {
	return env.NEXT_PUBLIC_GUIDED_UPLOAD === "true"
}
