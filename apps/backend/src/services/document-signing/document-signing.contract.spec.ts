// `@t3-oss/env-core` is ESM and jest cannot transform it, so env.config is mocked —
// the same approach doconchain-adapter.prv-1.spec.ts already uses.
jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "test", DOCUMENT_SIGNING_PROVIDER: "doconchain" },
	docusignConfigured: () => false,
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => undefined,
	usesDocusignForLiveSigning: () => false,
	publicAppUrl: () => "http://localhost:3001",
	docusignEmbeddedReturnUrl: () => "http://localhost:3001/quicksign/docusign-return",
}))

import { env } from "@/config/env.config"

import { DoconchainSigningAdapter } from "./adapters/doconchain-signing.adapter"
import { DocusignSigningAdapter } from "./adapters/docusign-signing.adapter"
import { DocumentSigningModule } from "./document-signing.module"
import { DocumentSigningRegistry } from "./document-signing.registry"
import {
	UnsupportedSigningCapabilityError,
	type DocumentSigningProvider,
	type SigningCapabilities,
	type SigningProviderId,
} from "./document-signing.types"

const ctx = { enpUserId: "enp-1", enpEmail: "enp@example.test" }

function fakeProvider(
	id: SigningProviderId,
	capabilities: Partial<SigningCapabilities> = {},
	configured = true
): DocumentSigningProvider {
	return {
		id,
		capabilities: {
			updateDraftParties: true,
			signatureImage: true,
			perPartyReturnUrl: true,
			reportsFieldPlacement: false,
			vaultProvenance: false,
			...capabilities,
		},
		isConfigured: () => configured,
	} as DocumentSigningProvider
}

describe("document signing contract (DS-PRV-1 / F-16, F-18)", () => {
	describe("capabilities are declared, never assumed (F-18)", () => {
		it("DocuSign declares signature-image support, which the ENB book needs", () => {
			const adapter = new DocusignSigningAdapter({ isConfigured: () => true } as never)
			expect(adapter.capabilities.signatureImage).toBe(true)
			expect(adapter.capabilities.updateDraftParties).toBe(true)
			expect(adapter.capabilities.perPartyReturnUrl).toBe(true)
		})

		it("DocuSign declares it cannot report field placement — only Adobe can", () => {
			const adapter = new DocusignSigningAdapter({ isConfigured: () => true } as never)
			expect(adapter.capabilities.reportsFieldPlacement).toBe(false)
		})

		it("DocOnChain declares no per-party return URL", () => {
			const adapter = new DoconchainSigningAdapter({ isConfigured: () => true } as never)
			expect(adapter.capabilities.perPartyReturnUrl).toBe(false)
			expect(adapter.capabilities.signatureImage).toBe(true)
		})

		it("only DocOnChain declares vault provenance — the registry branches on that, not on vendor", () => {
			const dc = new DoconchainSigningAdapter({ isConfigured: () => true } as never)
			const ds = new DocusignSigningAdapter({ isConfigured: () => true } as never)
			expect(dc.capabilities.vaultProvenance).toBe(true)
			expect(ds.capabilities.vaultProvenance).toBe(false)
		})

		it("asking for an undeclared capability fails with a named, actionable error", async () => {
			// Stands in for Adobe, whose updateDraftSigners throws and which has no
			// signature-image endpoint at all.
			const adapter = new DocusignSigningAdapter({ isConfigured: () => true } as never)
			Object.assign(adapter.capabilities, { signatureImage: false })

			await expect(
				adapter.fetchSignatureImage({ ctx, vendorDocumentId: "x", party: { email: "a@b.test" } })
			).rejects.toBeInstanceOf(UnsupportedSigningCapabilityError)

			await expect(
				adapter.fetchSignatureImage({ ctx, vendorDocumentId: "x", party: { email: "a@b.test" } })
			).rejects.toThrow(/does not support "signatureImage"/)
		})
	})

	describe("registry resolution", () => {
		it("returns the provider a document was created with", () => {
			const registry = new DocumentSigningRegistry([
				fakeProvider("doconchain"),
				fakeProvider("docusign"),
			])
			expect(registry.get("docusign").id).toBe("docusign")
		})

		it("fails explicitly for a vendor with no registered adapter, rather than misrouting (F-15)", () => {
			// A document created under Adobe, opened on a deployment where Adobe is
			// not registered, must not be handed to whichever vendor is configured now.
			const registry = new DocumentSigningRegistry([fakeProvider("doconchain")])
			expect(() => registry.get("adobe_sign")).toThrow(
				/No signing provider is registered for "adobe_sign"/
			)
		})
	})

	describe("both adapters satisfy the interface surface", () => {
		const methods = [
			"createDraft",
			"updateDraftParties",
			"openAuthoringView",
			"openSigningView",
			"send",
			"getState",
			"fetchSignatureImage",
			"downloadCompletedPdf",
			"isConfigured",
		] as const

		it.each([
			["docusign", new DocusignSigningAdapter({ isConfigured: () => true } as never)],
			["doconchain", new DoconchainSigningAdapter({ isConfigured: () => true } as never)],
		])("%s implements every method", (_name, adapter) => {
			for (const method of methods) {
				expect(typeof (adapter as unknown as Record<string, unknown>)[method]).toBe("function")
			}
		})
	})

	describe("a provider that cannot serve the ENB book fails at startup, not mid-session", () => {
		const mutableEnv = env as { DOCUMENT_SIGNING_PROVIDER: string }
		const originalProvider = mutableEnv.DOCUMENT_SIGNING_PROVIDER

		afterEach(() => {
			mutableEnv.DOCUMENT_SIGNING_PROVIDER = originalProvider
		})

		function moduleWith(providers: DocumentSigningProvider[]): DocumentSigningModule {
			return new DocumentSigningModule(new DocumentSigningRegistry(providers))
		}

		it("throws at boot when the configured provider cannot supply signature images", () => {
			// Adobe's position today: no signature-image endpoint at all (F-18).
			mutableEnv.DOCUMENT_SIGNING_PROVIDER = "adobe_sign"
			const module = moduleWith([
				fakeProvider("doconchain"),
				fakeProvider("adobe_sign", { signatureImage: false }),
			])
			expect(() => module.onModuleInit()).toThrow(/cannot supply signatureImage/)
			expect(() => module.onModuleInit()).toThrow(/ENB notarial book requires/)
		})

		it("boots when the configured provider declares the capability", () => {
			mutableEnv.DOCUMENT_SIGNING_PROVIDER = "docusign"
			const module = moduleWith([fakeProvider("doconchain"), fakeProvider("docusign")])
			expect(() => module.onModuleInit()).not.toThrow()
		})

		it("runs no provider validation at all when the switch is doconchain", () => {
			// Rollback must stay costless: selecting doconchain must not require any
			// other vendor to be registered or configured.
			mutableEnv.DOCUMENT_SIGNING_PROVIDER = "doconchain"
			const module = moduleWith([])
			expect(() => module.onModuleInit()).not.toThrow()
		})
	})

	describe("an unreadable DocOnChain project is an explicit unknown, not an empty success", () => {
		const unreadable = {
			isConfigured: () => true,
			getAccessToken: async () => "tok",
			getProjectDetails: async () => null,
		} as never

		it("reports status unknown with no parties rather than inventing a completed document", async () => {
			const adapter = new DoconchainSigningAdapter(unreadable)
			await expect(adapter.getState({ ctx, vendorDocumentId: "uuid" })).resolves.toEqual({
				status: "unknown",
				parties: [],
				fieldsPlaced: null,
			})
		})

		it("returns no signature image rather than throwing", async () => {
			const adapter = new DoconchainSigningAdapter(unreadable)
			await expect(
				adapter.fetchSignatureImage({
					ctx,
					vendorDocumentId: "uuid",
					party: { email: "a@b.test" },
				})
			).resolves.toBeNull()
		})
	})

	describe("fetchSignatureImage returns a data URL from every provider, never a vendor URL", () => {
		it("converts DocOnChain's S3 URL, bypassing the project cache as the ENB path does", async () => {
			const calls: Array<Record<string, unknown>> = []
			const dc = {
				isConfigured: () => true,
				getAccessToken: async (email: string, opts: unknown) => {
					calls.push({ email, opts })
					return "tok"
				},
				getProjectDetails: async (a: Record<string, unknown>) => {
					calls.push(a)
					return {
						projectStatus: "COMPLETED",
						completedAt: null,
						signers: [
							{
								email: "Signer@Example.test",
								firstName: "S",
								lastName: "One",
								status: "SIGNED",
								signedAt: new Date(),
								sequence: 1,
								role: "Signer",
								signatureUrl: "https://s3.example.test/sig.png",
								signatureSource: "draw",
							},
						],
					}
				},
				fetchSignatureImageAsDataUrl: async (url: string) => {
					calls.push({ fetched: url })
					return "data:image/png;base64,AAAA"
				},
			} as never

			const adapter = new DoconchainSigningAdapter(dc)
			await expect(
				adapter.fetchSignatureImage({
					ctx,
					vendorDocumentId: "uuid",
					party: { email: "signer@example.test" },
				})
			).resolves.toBe("data:image/png;base64,AAAA")

			expect(calls).toContainEqual({ fetched: "https://s3.example.test/sig.png" })
			// A signature applied moments ago must not be read through the cache.
			expect(calls.some(c => c.bypassCache === true)).toBe(true)
			// Reads use the plain ENP token, not the org fallback.
			expect(calls[0]).toEqual({
				email: ctx.enpEmail,
				opts: { allowOrgFallback: false, preferGenerated: false },
			})
		})

		it("returns null when the party has signed nothing yet, rather than a bare URL", async () => {
			const dc = {
				isConfigured: () => true,
				getAccessToken: async () => "tok",
				getProjectDetails: async () => ({
					projectStatus: "IN_PROGRESS",
					completedAt: null,
					signers: [
						{
							email: "signer@example.test",
							firstName: "S",
							lastName: "One",
							status: "SENT",
							signedAt: null,
							sequence: 1,
							role: "Signer",
							signatureUrl: null,
							signatureSource: null,
						},
					],
				}),
				fetchSignatureImageAsDataUrl: async () => "should-not-be-called",
			} as never
			const adapter = new DoconchainSigningAdapter(dc)
			await expect(
				adapter.fetchSignatureImage({
					ctx,
					vendorDocumentId: "uuid",
					party: { email: "signer@example.test" },
				})
			).resolves.toBeNull()
		})

		it("mints a link-capable token for signing and authoring views, not a read token", async () => {
			const opts: unknown[] = []
			const dc = {
				isConfigured: () => true,
				getAccessToken: async (_e: string, o: unknown) => {
					opts.push(o)
					return "tok"
				},
				getSignLink: async () => "https://dc.example.test/sign",
				getEditDraftProjectLink: async () => "https://dc.example.test/plot",
			} as never
			const adapter = new DoconchainSigningAdapter(dc)
			await adapter.openSigningView({
				ctx,
				vendorDocumentId: "uuid",
				party: { email: "a@b.test" },
			})
			await adapter.openAuthoringView({ ctx, vendorDocumentId: "uuid" })
			// A static org token cannot generate links on ENP-owned projects.
			expect(opts).toEqual([
				{ allowOrgFallback: false, preferGenerated: true },
				{ allowOrgFallback: false, preferGenerated: true },
			])
		})
	})

	describe("DocOnChain's unwired methods fail loudly rather than silently dropping the stamp", () => {
		it("createDraft names DS-PRV-2 instead of uploading an unstamped PDF (F-06)", async () => {
			const adapter = new DoconchainSigningAdapter({ isConfigured: () => true } as never)
			await expect(adapter.createDraft()).rejects.toThrow(/not wired yet.*DS-PRV-2/s)
		})

		it("downloadCompletedPdf names DS-PRV-2 rather than bypassing the seal checks", async () => {
			const adapter = new DoconchainSigningAdapter({ isConfigured: () => true } as never)
			await expect(adapter.downloadCompletedPdf()).rejects.toThrow(/not wired yet.*DS-PRV-2/s)
		})
	})
})
