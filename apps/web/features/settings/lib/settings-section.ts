/**
 * Settings tabs follow the URL. A click is a link to `?section=`, so the panel
 * cannot stay on Account while the address bar already says notifications.
 */
export function settingsSectionFromParam(value: string | null, allowed: readonly string[]): string {
	if (value && allowed.includes(value)) return value
	return "account"
}
