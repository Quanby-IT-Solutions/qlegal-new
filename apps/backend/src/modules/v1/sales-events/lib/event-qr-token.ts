import { createHash, randomBytes } from "node:crypto"

export function generateEventQrToken(): string {
	return randomBytes(32).toString("base64url")
}

export function hashEventQrToken(token: string): string {
	return createHash("sha256").update(token).digest("hex")
}
