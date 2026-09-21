/**
 * Which vendor is asked for a notarized PDF.
 *
 * `DOCUMENT_SIGNING_PROVIDER` is deployment-wide, but `doconchain_project_uuid` holds
 * whichever vendor's id created the row. On the DocuSign-configured staging host that made a
 * DocOnChain-created document unreadable: DocuSign was handed a slug it has never seen,
 * refused it as a malformed GUID, and the resolve returned empty-handed without ever asking
 * the vault that holds the instrument — which the ENP saw as a View that loaded forever.
 */

const usesDocusignForLiveSigning = jest.fn()

jest.mock("@/config/env.config", () => ({
	usesDocusignForLiveSigning: (mode: string | null | undefined) =>
		usesDocusignForLiveSigning(mode) as boolean,
	doconchainOrgEmailFallback: () => null,
}))

jest.mock("@/common/database/database.client", () => ({ db: {} }))

import {
	ARCHIVE_RETRY_DELAYS_MS,
	describeNotarizedResolveDiag,
	newNotarizedResolveDiag,
	NotarizedPdfArchiveService,
	VIEW_RESOLVE_RETRY_DELAYS_MS,
} from "./notarized-pdf-archive.service"

/** Real shapes from live data — DocuSign mints GUIDs, DocOnChain mints short slugs. */
const ENVELOPE = "a0af2520-593e-8953-8049-834b3e90104d"
const DOCONCHAIN_PROJECT = "WluRAATl97QrmUk"

describe("the vendor that owns the document decides the read", () => {
	let service: NotarizedPdfArchiveService
	let routes: (mode: string | null, uuid: string | null) => boolean

	beforeEach(() => {
		usesDocusignForLiveSigning.mockReset()
		service = new NotarizedPdfArchiveService(
			null as never,
			null as never,
			null as never,
			null as never
		)
		const reads = (
			service as unknown as {
				readsFromDocusign: (m: unknown, u: unknown) => boolean
			}
		).readsFromDocusign.bind(service)
		routes = (mode, uuid) => reads(mode, uuid)
	})

	it("keeps DocuSign documents on DocuSign", () => {
		usesDocusignForLiveSigning.mockReturnValue(true)
		expect(routes("live", ENVELOPE)).toBe(true)
	})

	it("sends a DocOnChain document to DocOnChain even where the env says docusign", () => {
		// The regression: the env var alone said "ask DocuSign" about a document DocuSign
		// has never heard of, and the malformed-GUID refusal was swallowed into a warning.
		usesDocusignForLiveSigning.mockReturnValue(true)
		expect(routes("live", DOCONCHAIN_PROJECT)).toBe(false)
	})

	it("never reaches DocuSign on a DocOnChain deployment", () => {
		usesDocusignForLiveSigning.mockReturnValue(false)
		expect(routes("live", ENVELOPE)).toBe(false)
		expect(routes("live", DOCONCHAIN_PROJECT)).toBe(false)
	})

	it("treats a missing id as not DocuSign's, rather than asking about nothing", () => {
		usesDocusignForLiveSigning.mockReturnValue(true)
		expect(routes("live", null)).toBe(false)
		expect(routes("live", "   ")).toBe(false)
	})
})

describe("the wait a person sits through is not the wait a background job can afford", () => {
	const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

	it("keeps the in-request ladder inside a human's patience", () => {
		// This slept 166s before answering "not published yet" — and the browser repeated the
		// whole request up to three times, because neither side knows the other is retrying.
		// The sentence was just as true, and far more useful, after ten seconds.
		expect(sum(VIEW_RESOLVE_RETRY_DELAYS_MS)).toBeLessThanOrEqual(15_000)
	})

	it("leaves the long ladder to the archive job, where waiting costs nobody anything", () => {
		expect(sum(ARCHIVE_RETRY_DELAYS_MS)).toBeGreaterThan(sum(VIEW_RESOLVE_RETRY_DELAYS_MS) * 10)
	})

	it("still retries inside the request, so a seal landing moments later is caught", () => {
		// Not a single attempt: the point is a short ladder, not no ladder.
		expect(VIEW_RESOLVE_RETRY_DELAYS_MS.length).toBeGreaterThan(1)
		expect(VIEW_RESOLVE_RETRY_DELAYS_MS[0]).toBe(0)
	})
})

describe("a refusal says which side of the line the fault is on", () => {
	it("names our heuristic when the vault gave us a PDF and we refused it", () => {
		// The case that cost days: identical user-facing sentence, opposite cause.
		const d = { ...newNotarizedResolveDiag(), tokens: 1, sawBytes: true, refusedBytes: true }
		expect(describeNotarizedResolveDiag(d)).toContain("failed our seal check")
	})

	it("names the upstream when DocOnChain simply had nothing", () => {
		const d = { ...newNotarizedResolveDiag(), tokens: 1 }
		expect(describeNotarizedResolveDiag(d)).toContain("nothing has been published")
	})

	it("distinguishes never having reached the vault at all", () => {
		expect(describeNotarizedResolveDiag(newNotarizedResolveDiag())).toContain("no DocOnChain access token")
	})

	it("does not blame the vault when only a stale stored copy was rejected", () => {
		const d = { ...newNotarizedResolveDiag(), tokens: 2, storedRefused: true }
		expect(describeNotarizedResolveDiag(d)).toContain("stored copy exists")
	})

	it("the two opposite causes never read the same", () => {
		const refused = { ...newNotarizedResolveDiag(), tokens: 1, sawBytes: true, refusedBytes: true }
		const unpublished = { ...newNotarizedResolveDiag(), tokens: 1 }
		expect(describeNotarizedResolveDiag(refused)).not.toBe(describeNotarizedResolveDiag(unpublished))
	})
})
