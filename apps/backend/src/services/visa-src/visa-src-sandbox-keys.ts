import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { env } from "@/config/env.config"

const PAN_ENCRYPTION_PUBLIC_FILE =
	"Visa Click to Pay Sandbox PAN Encryption Key for Inbound Request.txt"
const PAYLOAD_ENCRYPTION_PRIVATE_FILE =
	"Visa Click to Pay Sandbox Payload Encryption Key for Outbound Response.txt"
const PAYLOAD_SIGNING_PUBLIC_FILE =
	"Visa Click to Pay Sandbox Payload Signing Key for Outbound Response.txt"

function readKeyFile(path: string | undefined): string | null {
	if (!path?.trim()) return null
	const resolved = path.trim()
	if (!existsSync(resolved)) return null
	return readFileSync(resolved, "utf8").trim()
}

function readKeyFromDirectory(directory: string, filename: string): string | null {
	return readKeyFile(join(directory, filename))
}

export interface VisaSrcSandboxKeys {
	panEncryptionPublicKey: string
	payloadEncryptionPrivateKey: string
	payloadSigningPublicKey: string
}

export function visaSrcSandboxKeysConfigured(): boolean {
	return Boolean(loadVisaSrcSandboxKeys())
}

/** Load Visa VDC sandbox asset keys (same for all clients in SBX). */
export function loadVisaSrcSandboxKeys(): VisaSrcSandboxKeys | null {
	const directory = env.VISA_SRC_SANDBOX_KEYS_DIR?.trim()
	const panEncryptionPublicKey =
		readKeyFile(env.VISA_SRC_SANDBOX_PAN_ENCRYPTION_KEY_PATH) ??
		(directory ? readKeyFromDirectory(directory, PAN_ENCRYPTION_PUBLIC_FILE) : null)
	const payloadEncryptionPrivateKey =
		readKeyFile(env.VISA_SRC_SANDBOX_PAYLOAD_DECRYPTION_KEY_PATH) ??
		(directory ? readKeyFromDirectory(directory, PAYLOAD_ENCRYPTION_PRIVATE_FILE) : null)
	const payloadSigningPublicKey =
		readKeyFile(env.VISA_SRC_SANDBOX_PAYLOAD_SIGNING_KEY_PATH) ??
		(directory ? readKeyFromDirectory(directory, PAYLOAD_SIGNING_PUBLIC_FILE) : null)

	if (!panEncryptionPublicKey || !payloadEncryptionPrivateKey || !payloadSigningPublicKey) {
		return null
	}

	return {
		panEncryptionPublicKey,
		payloadEncryptionPrivateKey,
		payloadSigningPublicKey,
	}
}
