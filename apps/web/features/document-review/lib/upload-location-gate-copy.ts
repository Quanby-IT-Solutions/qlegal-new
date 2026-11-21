/**
 * Every user-facing string of the upload location gate lives here (one seam for later
 * localization). The repo has no i18n library, so this is English only.
 *
 * Rules (owner decisions): notarization copy never mentions consultation; notarization’s only
 * action label is exactly "Retry"; no reason codes, coordinates or addresses. Consultation soft
 * continue lives in {@link consultationUploadLocationGateCopy}.
 */

export const UPLOAD_LOCATION_GATE_RETRY_LABEL = "Retry"
export const UPLOAD_LOCATION_GATE_CLOSE_LABEL = "Close"
export const UPLOAD_LOCATION_GATE_CONTINUE_LABEL = "Continue"

export type UploadLocationBrowser = "chrome" | "safari" | "firefox" | "edge" | "phone"

export interface UploadLocationGateStateCopy {
	title: string
	body: string
	hint?: string
}

export const uploadLocationGateCopy = {
	verifying: {
		title: "Verifying location…",
		body: "Your browser may ask for permission. Please allow location access.",
		hint: "We confirm you’re in the Philippines before you upload for notarization.",
		reverifyTitle: "Let’s verify your location again",
		stages: {
			network: "Checking your network…",
			locating: "Finding your location…",
			confirming: "Confirming you’re in the Philippines…",
			slow: "Still working. This can take a few seconds, especially indoors.",
		},
	},
	success: {
		title: "Location verified",
		body: "You’re in the Philippines.",
		status: "Opening your upload…",
		srPrefix: "Location verified.",
	},
	outside_ph: {
		title: "Uploads are only available in the Philippines",
		body: "We couldn’t confirm you’re in the Philippines, which is required for notarization.",
		hint: "Already in the Philippines? Make sure your device’s location is accurate, then try again.",
	},
	vpn: {
		title: "Turn off your VPN or proxy",
		body: "We can only verify your location when your network matches your device. Disconnect any VPN or proxy, then try again.",
		hint: "Using mobile data or shared Wi-Fi? Switching networks can help.",
	},
	permission_denied: {
		title: "Location access is off",
		enableBody: "Allow location for this site so we can confirm you’re in the Philippines.",
		helpBody: "Allow location for this site in your browser settings, then try again.",
	},
	unavailable: {
		title: "We couldn’t find your location",
		body: "Turn on location services on your device and try again.",
		hint: "A weak GPS or Wi-Fi signal can cause this. Moving near a window can help.",
		unsupportedHint:
			"If you opened this link inside another app, open it in Chrome or Safari instead.",
	},
	timeout: {
		title: "Taking too long",
		body: "We couldn’t get your location in time. Check your connection, then try again.",
	},
	error: {
		title: "Something went wrong",
		body: "We couldn’t verify your location. Check your connection and try again.",
	},
} as const

/**
 * Landing-page resume toast. The resume path has no location gate, so with server enforcement on a
 * saved notarization draft can be rejected for a missing or stale location check. The draft is only
 * cleared after a successful create, so it is still saved.
 */
export const UPLOAD_LOCATION_LANDING_RESUME_MESSAGE =
	"Your document is saved. Verify your location by starting an upload, then try again."

/**
 * Soft outside-PH copy for book-a-consultation. Kept separate so notarization copy never
 * mentions consultation (see gate-copy tests).
 */
export const consultationUploadLocationGateCopy = {
	outside_ph: {
		title: "You’re outside the Philippines",
		body: "You can still book a consultation. Outside the Philippines, the rate is 5 Qredits per 30 minutes.",
		hint: "Already in the Philippines? Make sure your device’s location is accurate, then try again.",
	},
	verifyingHint: "We check your location to apply the right Qredit rate for your consultation.",
	successOutside: {
		title: "Location checked",
		body: "You’re outside the Philippines. Overseas consultation rates will apply.",
		status: "Opening your booking…",
	},
} as const

export const uploadLocationBrowserLabels: Record<UploadLocationBrowser, string> = {
	chrome: "Chrome",
	safari: "Safari",
	firefox: "Firefox",
	edge: "Edge",
	phone: "Phone",
}

/** Step lists for the permission help tabs. Wording is general browser knowledge: QA should recheck it. */
export const uploadLocationBrowserSteps: Record<UploadLocationBrowser, readonly string[]> = {
	chrome: [
		"Select the settings icon (or padlock) at the left of the address bar.",
		"Set Location to Allow.",
		"Come back here and select Retry. If it still doesn’t work, reload the page.",
	],
	safari: [
		"In the menu bar, choose Safari → Settings for This Website…",
		"Set Location to Allow.",
		"Select Retry. Still blocked? Open System Settings → Privacy & Security → Location Services and turn on Safari Websites.",
	],
	firefox: [
		"Select the permissions icon at the left of the address bar.",
		"Next to Blocked: Location, select the x to clear it.",
		"Select Retry, then choose Allow when Firefox asks.",
	],
	edge: [
		"Select the padlock at the left of the address bar.",
		"Select Permissions for this site.",
		"Set Location to Allow.",
		"Select Retry.",
	],
	phone: [
		"iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using. Then in Safari tap aA → Website Settings → Location → Allow.",
		"Android: tap the padlock → Permissions → Location → Allow. Make sure Location is on in Quick Settings.",
		"Then return here and select Retry.",
	],
}

/** Best-effort default tab. Edge is checked before Chrome; iOS and Android count as Phone. */
export function detectUploadLocationBrowser(userAgent: string | undefined): UploadLocationBrowser {
	const ua = userAgent ?? ""
	if (/iPhone|iPad|iPod|Android|CriOS|FxiOS/i.test(ua)) return "phone"
	if (/Edg\//.test(ua)) return "edge"
	if (/Firefox\//.test(ua)) return "firefox"
	if (/Chrome\//.test(ua)) return "chrome"
	if (/Safari\//.test(ua)) return "safari"
	return "chrome"
}
