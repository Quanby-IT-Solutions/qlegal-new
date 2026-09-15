import { deriveOnboardingStep } from "./derive-onboarding-step"

/**
 * A client-only account was reported finished from the moment it existed (`QA-ONB-2`).
 *
 * `deriveOnboardingStep` answered `complete` for any account with a client profile and no
 * ENP profile — and the client profile row is written at sign-up, before the user has
 * photographed anything. So `GET /onboarding/progress` said `{"isComplete":true}` while
 * `/profile/me`, from the same derivation, said `"identityStatus":"unverified"` in the same
 * response.
 *
 * The cost is not cosmetic. ONB-11 asks the server on every launch precisely so a reinstall
 * or a second device resumes in the right place, and `OnboardingResume` maps a finished
 * stage to Annex A screen 10. With the server always saying finished, server-side resume
 * could never work for the app's main user type: a user killed on screen 7 relaunched onto
 * the home page with identity verification half done. Observed on a simulator against a
 * local backend while walking `QA-ONB-2` AC 1.
 *
 * The ENP path is untouched — it already derived a real step from the certification state.
 */
describe("deriveOnboardingStep — client accounts", () => {
	type ClientRow = Parameters<typeof deriveOnboardingStep>[1]

	const client = (identityStatus: string): NonNullable<ClientRow> =>
		({ identityStatus }) as unknown as NonNullable<ClientRow>

	it("is not complete while identity is unverified", () => {
		expect(deriveOnboardingStep(undefined, client("unverified"))).toBe("identity_verification")
	})

	it("is not complete when identity verification failed", () => {
		// A failed check is the one state that most needs the user sent back to it.
		expect(deriveOnboardingStep(undefined, client("failed"))).toBe("identity_verification")
	})

	it("is complete once identity is verified", () => {
		expect(deriveOnboardingStep(undefined, client("verified"))).toBe("complete")
	})

	it("is under review while a human is still looking, not back at the camera", () => {
		// `pending` means the capture is done and submitted. Answering
		// `identity_verification` would send them to re-photograph an ID they have already
		// provided; answering `complete` would claim an outcome nobody has decided yet.
		expect(deriveOnboardingStep(undefined, client("pending"))).toBe("review")
	})

	it("still asks for a profile when neither row exists", () => {
		expect(deriveOnboardingStep(undefined, undefined)).toBe("profile")
	})
})
