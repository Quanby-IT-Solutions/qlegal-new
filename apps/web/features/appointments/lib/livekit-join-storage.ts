import type { JoinTokenPayload } from "@repo/contracts"

function storageKey(appointmentId: string): string {
	return `qlegal:livekit-join:${appointmentId}`
}

function sessionStorageUnsafe(): Storage | null {
	if (typeof window === "undefined") return null
	try {
		return window.sessionStorage
	} catch {
		return null
	}
}

export function storeJoinPayload(appointmentId: string, payload: JoinTokenPayload): void {
	const s = sessionStorageUnsafe()
	if (!s) return
	s.setItem(storageKey(appointmentId), JSON.stringify(payload))
}

export function readJoinPayload(appointmentId: string): JoinTokenPayload | null {
	const s = sessionStorageUnsafe()
	if (!s) return null
	const raw = s.getItem(storageKey(appointmentId))
	if (!raw) return null
	try {
		return JSON.parse(raw) as JoinTokenPayload
	} catch {
		s.removeItem(storageKey(appointmentId))
		return null
	}
}

export function clearJoinPayload(appointmentId: string): void {
	const s = sessionStorageUnsafe()
	if (!s) return
	s.removeItem(storageKey(appointmentId))
}
