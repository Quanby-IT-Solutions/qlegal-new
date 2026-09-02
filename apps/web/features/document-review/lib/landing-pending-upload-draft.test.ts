import { describe, expect, it } from "vitest"

import {
	LANDING_PENDING_UPLOAD_RESUME_PATH,
	readLandingPendingUploadDraftMeta,
} from "./landing-pending-upload-draft"

describe("landing pending upload draft", () => {
	it("exposes the post-auth resume path for book-appointments", () => {
		expect(LANDING_PENDING_UPLOAD_RESUME_PATH).toBe("/book-appointments?resumeLandingUpload=1")
	})

	it("returns null when no draft metadata is stored", () => {
		expect(readLandingPendingUploadDraftMeta()).toBeNull()
	})
})
