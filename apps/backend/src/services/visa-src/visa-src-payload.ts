import { visaSrcJweDecrypt } from "./visa-src-jwe"
import { loadVisaSrcSandboxKeys } from "./visa-src-sandbox-keys"

export function visaSrcDecryptEncryptedPayload(
	encryptedPayload: string
): Record<string, unknown> | null {
	const trimmed = encryptedPayload.trim()
	if (!trimmed) return null

	const keys = loadVisaSrcSandboxKeys()
	if (!keys) return null

	try {
		const plaintext = visaSrcJweDecrypt(trimmed, keys.payloadEncryptionPrivateKey)
		const parsed: unknown = JSON.parse(plaintext)
		return parsed && typeof parsed === "object"
			? (parsed as Record<string, unknown>)
			: { value: parsed }
	} catch {
		return null
	}
}
