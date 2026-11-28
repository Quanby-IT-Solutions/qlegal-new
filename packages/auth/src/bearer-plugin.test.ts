import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type * as BetterAuth from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { afterEach, describe, expect, it, vi } from "vitest"

import { AUTH_BASE_PATH, clearAuthLifecycleHandlers, createAuth } from "./config.js"

const { memoryState } = vi.hoisted(() => ({
	memoryState: {
		user: [] as Record<string, unknown>[],
		session: [] as Record<string, unknown>[],
		account: [] as Record<string, unknown>[],
		verification: [] as Record<string, unknown>[],
	},
}))

vi.mock("better-auth", async importOriginal => {
	const actual = await importOriginal<typeof BetterAuth>()
	return {
		...actual,
		betterAuth: (options: Record<string, unknown>) =>
			actual.betterAuth({
				...options,
				database: memoryAdapter(memoryState),
			}),
	}
})

vi.mock("@repo/db/client", () => ({
	createDBClient: () => ({
		update: () => ({ set: () => ({ where: async () => undefined }) }),
		select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
	}),
}))

vi.mock("./claim-pending-secretary-invite.js", () => ({
	claimPendingSecretaryInvite: vi.fn(),
}))

vi.mock("./claim-pending-sub-org-admin.js", () => ({
	claimPendingSubOrgAdminInvite: vi.fn(),
}))

vi.mock("./mfa-requirement.js", () => ({
	getEmailMfaDefaultEnabled: vi.fn(() => false),
	invalidateEmailMfaPreferenceCache: vi.fn(),
	isEmailMfaRequiredForUser: vi.fn(async () => false),
}))

const PASSWORD = "Signup-test-password-42!"
const ORIGIN = "http://localhost:3001"
const authSource = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "config.ts"), "utf8")
const pluginSource = readFileSync(
	join(dirname(fileURLToPath(import.meta.url)), "mobile-bearer.ts"),
	"utf8"
)

function resetMemory() {
	memoryState.user = []
	memoryState.session = []
	memoryState.account = []
	memoryState.verification = []
}

afterEach(() => {
	clearAuthLifecycleHandlers()
	resetMemory()
})

type HeaderInit = Record<string, string>

/** Native mobile: the Flutter client header, no Origin and no Sec-Fetch-*. */
function nativeHeaders(init: HeaderInit = {}): Headers {
	const headers = new Headers(init)
	headers.delete("origin")
	headers.delete("sec-fetch-site")
	headers.delete("sec-fetch-mode")
	headers.set("X-Qlegal-Client", "mobile")
	return headers
}

/** A browser page on an allowed origin spoofing the mobile header: Origin is present. */
function spoofedHeaders(init: HeaderInit = {}): Headers {
	const headers = new Headers({ origin: ORIGIN, ...init })
	headers.set("X-Qlegal-Client", "mobile")
	return headers
}

/**
 * A same-origin browser GET spoofing the mobile header. Browsers send no `Origin` on a
 * same-origin GET, but always send `Sec-Fetch-Site` / `Sec-Fetch-Mode`, which page
 * JavaScript cannot set or remove.
 */
function sameOriginFetchHeaders(init: HeaderInit = {}): Headers {
	const headers = new Headers(init)
	headers.delete("origin")
	headers.set("X-Qlegal-Client", "mobile")
	headers.set("Sec-Fetch-Site", "same-origin")
	headers.set("Sec-Fetch-Mode", "cors")
	return headers
}

function webHeaders(init: HeaderInit = {}): Headers {
	return new Headers({ origin: ORIGIN, ...init })
}

function expectNoBearerToken(response: Response): void {
	expect(response.headers.get("set-auth-token")).toBeNull()
	const expose = response.headers.get("Access-Control-Expose-Headers") ?? ""
	expect(expose.toLowerCase()).not.toContain("set-auth-token")
}

function expectNativeBearerToken(response: Response): string {
	const token = response.headers.get("set-auth-token")
	expect(token).toBeTruthy()
	expect(token).toContain(".")
	const expose = response.headers.get("Access-Control-Expose-Headers") ?? ""
	expect(expose.toLowerCase()).not.toContain("set-auth-token")
	return token!
}

/** Force get-session past `updateAge` so Better Auth re-issues the session cookie. */
const EXPIRES_IN_MS = 60 * 60 * 24 * 7 * 1000
const UPDATE_AGE_MS = 60 * 60 * 24 * 1000

function ageSessionsForRefresh(): void {
	for (const row of memoryState.session) {
		row.expiresAt = new Date(Date.now() + EXPIRES_IN_MS - UPDATE_AGE_MS - 5_000)
	}
}

function sessionCookieName(setCookie: string[]): string {
	for (const line of setCookie) {
		const name = line.split("=", 1)[0]?.trim()
		if (name?.endsWith("better-auth.session_token") || name?.includes("session_token")) {
			return name
		}
	}
	throw new Error(`No session cookie in: ${setCookie.join(" | ")}`)
}

function cookieHeaderFrom(response: Response): { name: string; header: string; value: string } {
	const setCookie = response.headers.getSetCookie?.() ?? []
	const name = sessionCookieName(setCookie)
	const line = setCookie.find(entry => entry.startsWith(`${name}=`))!
	const value = line
		.slice(name.length + 1)
		.split(";", 1)[0]!
		.trim()
	return { name, value, header: `${name}=${value}` }
}

async function signUp(
	auth: ReturnType<typeof createAuth>,
	email: string,
	headers: Headers
): Promise<Response> {
	return auth.api.signUpEmail({
		body: { name: email.split("@")[0]!, email, password: PASSWORD },
		headers,
		asResponse: true,
	})
}

async function signIn(
	auth: ReturnType<typeof createAuth>,
	email: string,
	headers: Headers
): Promise<Response> {
	return auth.api.signInEmail({
		body: { email, password: PASSWORD },
		headers,
		asResponse: true,
	})
}

async function getSessionHttp(
	auth: ReturnType<typeof createAuth>,
	headers: Headers
): Promise<Response> {
	return auth.handler(
		new Request(`http://localhost:3001${AUTH_BASE_PATH}/get-session`, {
			method: "GET",
			headers,
		})
	)
}

describe("mobileBearerPlugin registration", () => {
	it("is the plugin createAuth registers, with requireSignature true", () => {
		expect(authSource).toContain("mobileBearerPlugin()")
		expect(authSource).not.toContain("bearer({ requireSignature: false })")
		expect(pluginSource).toContain("bearer({ requireSignature: true })")
	})
})

describe("D1 — unsigned raw session tokens do not authenticate", () => {
	it("rejects a raw DB session.token and accepts the signed token", async () => {
		resetMemory()
		const auth = createAuth()
		const issued = await signUp(auth, "d1@example.com", nativeHeaders())
		expect(issued.status).toBe(200)
		const signed = issued.headers.get("set-auth-token")
		expect(signed).toBeTruthy()
		expect(signed).toContain(".")

		const accepted = await auth.api.getSession({
			headers: nativeHeaders({ authorization: `Bearer ${signed}` }),
			asResponse: true,
		})
		expect(accepted.status).toBe(200)
		const acceptedBody = (await accepted.json()) as { user?: { email?: string } } | null
		expect(acceptedBody?.user?.email).toBe("d1@example.com")

		const raw = signed!.split(".")[0]!
		expect(raw).not.toContain(".")
		expect(memoryState.session.some(row => row.token === raw)).toBe(true)

		const rejected = await auth.api.getSession({
			headers: nativeHeaders({ authorization: `Bearer ${raw}` }),
			asResponse: true,
		})
		const rejectedBody = (await rejected.json().catch(() => null)) as { user?: unknown } | null
		expect(
			rejected.status === 401 || rejectedBody?.user === undefined || rejectedBody?.user === null
		).toBe(true)
		if (rejected.status === 200) {
			expect(rejectedBody?.user).toBeFalsy()
		}
	})
})

describe("D2 — set-auth-token is only emitted to native mobile clients", () => {
	it("does not emit or expose set-auth-token on a web sign-in (no mobile header)", async () => {
		resetMemory()
		const auth = createAuth()
		await signUp(auth, "d2-web@example.com", webHeaders())
		const signedIn = await signIn(auth, "d2-web@example.com", webHeaders())
		expect(signedIn.status).toBe(200)
		expectNoBearerToken(signedIn)
		expect(cookieHeaderFrom(signedIn).value).toBeTruthy()
	})

	it("does not emit or expose set-auth-token when the mobile header is spoofed with an Origin (sign-in)", async () => {
		resetMemory()
		const auth = createAuth()
		await signUp(auth, "d2-spoof-signin@example.com", webHeaders())
		const signedIn = await signIn(auth, "d2-spoof-signin@example.com", spoofedHeaders())
		expect(signedIn.status).toBe(200)
		expectNoBearerToken(signedIn)
		expect(cookieHeaderFrom(signedIn).value).toBeTruthy()
	})

	it("emits a signed set-auth-token on a native sign-in (header, no Origin) and does not expose it", async () => {
		resetMemory()
		const auth = createAuth()
		await signUp(auth, "d2-mobile@example.com", nativeHeaders())
		const signedIn = await signIn(auth, "d2-mobile@example.com", nativeHeaders())
		expect(signedIn.status).toBe(200)
		const token = expectNativeBearerToken(signedIn)
		const raw = token.split(".")[0]!
		expect(memoryState.session.some(row => row.token === raw)).toBe(true)
	})

	it("re-issues set-auth-token on a native get-session past updateAge, without exposing it", async () => {
		resetMemory()
		const auth = createAuth()
		await signUp(auth, "d2-refresh-native@example.com", nativeHeaders())
		const signedIn = await signIn(auth, "d2-refresh-native@example.com", nativeHeaders())
		const token = expectNativeBearerToken(signedIn)
		ageSessionsForRefresh()
		const refreshed = await getSessionHttp(
			auth,
			nativeHeaders({ authorization: `Bearer ${token}` })
		)
		expect(refreshed.status).toBe(200)
		expectNativeBearerToken(refreshed)
	})

	it("does not emit or expose set-auth-token on a same-origin sign-in with Sec-Fetch-* and no Origin", async () => {
		resetMemory()
		const auth = createAuth()
		await signUp(auth, "d2-fetch-signin@example.com", webHeaders())
		const signedIn = await signIn(auth, "d2-fetch-signin@example.com", sameOriginFetchHeaders())
		expect(signedIn.status).toBe(200)
		expectNoBearerToken(signedIn)
		expect(cookieHeaderFrom(signedIn).value).toBeTruthy()
	})

	it("does not emit set-auth-token when only Sec-Fetch-Site or only Sec-Fetch-Mode is present", async () => {
		resetMemory()
		const auth = createAuth()
		await signUp(auth, "d2-fetch-partial@example.com", webHeaders())
		for (const name of ["Sec-Fetch-Site", "Sec-Fetch-Mode"]) {
			const headers = nativeHeaders()
			headers.set(name, name === "Sec-Fetch-Site" ? "same-origin" : "cors")
			const signedIn = await signIn(auth, "d2-fetch-partial@example.com", headers)
			expect(signedIn.status).toBe(200)
			expectNoBearerToken(signedIn)
		}
	})

	it("does not emit or expose set-auth-token on a same-origin get-session past updateAge (R5-1)", async () => {
		resetMemory()
		const auth = createAuth()
		await signUp(auth, "d2-fetch-refresh@example.com", nativeHeaders())
		const signedIn = await signIn(auth, "d2-fetch-refresh@example.com", nativeHeaders())
		const token = expectNativeBearerToken(signedIn)
		const cookie = cookieHeaderFrom(signedIn)
		ageSessionsForRefresh()
		const refreshed = await getSessionHttp(auth, sameOriginFetchHeaders({ cookie: cookie.header }))
		expect(refreshed.status).toBe(200)
		expectNoBearerToken(refreshed)
		// the refresh did happen: the cookie was re-issued, only the bearer copy is withheld
		expect(refreshed.headers.getSetCookie().some(line => line.includes("session_token"))).toBe(true)
		expect(token).toContain(".")
	})

	it("does not emit or expose set-auth-token on a spoofed get-session past updateAge", async () => {
		resetMemory()
		const auth = createAuth()
		await signUp(auth, "d2-refresh-spoof@example.com", nativeHeaders())
		const signedIn = await signIn(auth, "d2-refresh-spoof@example.com", nativeHeaders())
		const token = expectNativeBearerToken(signedIn)
		ageSessionsForRefresh()
		const refreshed = await getSessionHttp(
			auth,
			spoofedHeaders({ authorization: `Bearer ${token}` })
		)
		expect(refreshed.status).toBe(200)
		expectNoBearerToken(refreshed)
	})
})

describe("D3 — a cookie for user A plus a bearer for user B is rejected", () => {
	it("returns 401 when the cookie and bearer identify different users", async () => {
		resetMemory()
		const auth = createAuth()
		const userA = await signUp(auth, "d3-a@example.com", nativeHeaders())
		const cookieA = cookieHeaderFrom(userA)
		const bearerA = userA.headers.get("set-auth-token")
		expect(bearerA).toBeTruthy()
		const userB = await signUp(auth, "d3-b@example.com", nativeHeaders())
		const bearerB = userB.headers.get("set-auth-token")
		expect(bearerB).toBeTruthy()
		expect(unsignedOf(cookieA.value)).not.toBe(unsignedOf(bearerB!))

		const mixed = await getSessionHttp(
			auth,
			webHeaders({
				cookie: cookieA.header,
				authorization: `Bearer ${bearerB}`,
			})
		)
		expect(mixed.status).toBe(401)

		// Same token on both credentials still authenticates (the mobile app may send both).
		const matched = await getSessionHttp(
			auth,
			nativeHeaders({
				cookie: cookieA.header,
				authorization: `Bearer ${bearerA}`,
			})
		)
		expect(matched.status).toBe(200)
		const matchedBody = (await matched.json()) as { user?: { email?: string } } | null
		expect(matchedBody?.user?.email).toBe("d3-a@example.com")
	})
})

function unsignedOf(value: string): string {
	const decoded = decodeURIComponent(value)
	const dot = decoded.indexOf(".")
	return dot === -1 ? decoded : decoded.slice(0, dot)
}
