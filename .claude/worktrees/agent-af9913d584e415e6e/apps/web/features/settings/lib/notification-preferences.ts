export type DocumentUploadAlertMode = "sound" | "voice" | "off"

export interface NotificationPreferences {
	appointmentReminders: boolean
	documentUpdates: boolean
	/** Audio alert for new principal uploads: chime (default), voice, or off. */
	documentUploadAlert: DocumentUploadAlertMode
	sessionAlerts: boolean
	emailDigest: boolean
}

const STORAGE_KEY = "qlegal-notification-preferences"

export const defaultNotificationPreferences: NotificationPreferences = {
	appointmentReminders: true,
	documentUpdates: true,
	documentUploadAlert: "sound",
	sessionAlerts: true,
	emailDigest: false,
}

function normalizeDocumentUploadAlert(
	parsed: Partial<NotificationPreferences> & {
		/** @deprecated Migrated from boolean toggle. */
		documentUploadSound?: boolean
	}
): DocumentUploadAlertMode {
	if (
		parsed.documentUploadAlert === "sound" ||
		parsed.documentUploadAlert === "voice" ||
		parsed.documentUploadAlert === "off"
	) {
		return parsed.documentUploadAlert
	}
	// Older builds stored a boolean voice/sound toggle.
	if (typeof parsed.documentUploadSound === "boolean") {
		return parsed.documentUploadSound ? "voice" : "off"
	}
	return defaultNotificationPreferences.documentUploadAlert
}

export function loadNotificationPreferences(): NotificationPreferences {
	if (typeof window === "undefined") return defaultNotificationPreferences
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY)
		if (!raw) return defaultNotificationPreferences
		const parsed = JSON.parse(raw) as Partial<NotificationPreferences> & {
			documentUploadSound?: boolean
		}
		const { documentUploadSound: _legacy, ...rest } = parsed
		return {
			...defaultNotificationPreferences,
			...rest,
			documentUploadAlert: normalizeDocumentUploadAlert(parsed),
		}
	} catch {
		return defaultNotificationPreferences
	}
}

export function saveNotificationPreferences(prefs: NotificationPreferences): void {
	window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
}
