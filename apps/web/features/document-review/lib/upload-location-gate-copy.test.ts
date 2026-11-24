import { describe, expect, it } from "vitest"

import {
	detectUploadLocationBrowser,
	UPLOAD_LOCATION_GATE_RETRY_LABEL,
	UPLOAD_LOCATION_LANDING_RESUME_MESSAGE,
	uploadLocationBrowserSteps,
	uploadLocationGateCopy,
} from "./upload-location-gate-copy"

describe("upload location gate copy", () => {
	it("keeps the owner-approved wording", () => {
		expect(uploadLocationGateCopy.verifying.title).toBe("Verifying location…")
		expect(uploadLocationGateCopy.outside_ph.title).toBe(
			"Uploads are only available in the Philippines"
		)
		expect(UPLOAD_LOCATION_GATE_RETRY_LABEL).toBe("Retry")
	})

	it("never mentions consultation in notarization copy", () => {
		const everything = JSON.stringify([uploadLocationGateCopy, uploadLocationBrowserSteps])
		expect(everything).not.toMatch(/consult/i)
	})

	it.each([
		["Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Safari/604.1", "phone"],
		["Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537", "phone"],
		["Mozilla/5.0 (Windows NT 10) Chrome/120 Safari/537 Edg/120", "edge"],
		["Mozilla/5.0 (Windows NT 10) Chrome/120 Safari/537", "chrome"],
		["Mozilla/5.0 (Macintosh) Version/17 Safari/605", "safari"],
		["Mozilla/5.0 (X11; Linux) Gecko/20100101 Firefox/120", "firefox"],
		[undefined, "chrome"],
	])("detects %s as %s", (ua, expected) => {
		expect(detectUploadLocationBrowser(ua)).toBe(expected)
	})
})

describe("upload location gate copy: strings live in one place", () => {
	it("holds the landing resume toast and no unused retry string", () => {
		expect(UPLOAD_LOCATION_LANDING_RESUME_MESSAGE).toBe(
			"Your document is saved. Verify your location by starting an upload, then try again."
		)
		expect(uploadLocationGateCopy).not.toHaveProperty("retrying")
	})
})
