import { QSIGN_ASSENT_VERSION_ID } from "./assent"

/** Survives refresh in the same tab so Complete signature is not stuck after a prior accept. */
export function qsignAssentStorageKey(scopeKey: string): string {
	return `qlegal:qsign-assent:${scopeKey}`
}

export function readStoredQsignAssent(scopeKey: string): string | null {
	if (typeof sessionStorage === "undefined") return null
	try {
		const value = sessionStorage.getItem(qsignAssentStorageKey(scopeKey))
		return value === QSIGN_ASSENT_VERSION_ID ? value : null
	} catch {
		return null
	}
}

export function writeStoredQsignAssent(scopeKey: string, versionId: string): void {
	if (typeof sessionStorage === "undefined") return
	try {
		if (versionId === QSIGN_ASSENT_VERSION_ID) {
			sessionStorage.setItem(qsignAssentStorageKey(scopeKey), versionId)
		} else {
			sessionStorage.removeItem(qsignAssentStorageKey(scopeKey))
		}
	} catch {
		/* private mode / quota */
	}
}

export function signingScopeStorageKey(scope: {
	kind: string
	appointmentId?: string
	documentFileObjectId?: string
	quicksignProjectId?: string
}): string {
	if (scope.kind === "meeting") {
		return `meeting:${scope.appointmentId ?? ""}:${scope.documentFileObjectId ?? ""}`
	}
	return `quicksign:${scope.quicksignProjectId ?? ""}`
}
