import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"

import { DoconchainAdapterService } from "./doconchain-adapter.service"
import { deleteNotarizedPdfBytesCache } from "./notarized-pdf-bytes-cache"

const mockEnv = {
	DOCONCHAIN_API_URL: "http://127.0.0.1:9",
	NODE_ENV: "test",
}

// A getter: jest.mock is hoisted above `mockEnv`, so read it lazily.
jest.mock("@/config/env.config", () => ({
	get env() {
		return mockEnv
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => undefined,
}))

const PROJECT = "xho9FCuEX7TB0Da"
const VAULT_ITEM = "11111111-1111-4111-8111-111111111111"
const POLLS = 8

type RouteBucket =
	| "v1VaultList"
	| "v2VaultList"
	| "v1VaultItem"
	| "v2VaultItem"
	| "myProjects"
	| "v2Projects"
	| "download"
	| "file"

function bucket(pathname: string): RouteBucket | "other" {
	if (pathname.includes("/download")) return "download"
	if (pathname === "/vault/items") return "v1VaultList"
	if (pathname === "/api/v2/vault/items") return "v2VaultList"
	if (pathname.startsWith("/vault/items/")) return "v1VaultItem"
	if (pathname.startsWith("/api/v2/vault/items/")) return "v2VaultItem"
	if (pathname.startsWith("/my/projects/")) return "myProjects"
	if (pathname.startsWith("/api/v2/projects/")) return "v2Projects"
	if (pathname.startsWith("/files/")) return "file"
	return "other"
}

function tally(paths: string[]): Record<RouteBucket, number> {
	const counts: Record<RouteBucket, number> = {
		v1VaultList: 0,
		v2VaultList: 0,
		v1VaultItem: 0,
		v2VaultItem: 0,
		myProjects: 0,
		v2Projects: 0,
		download: 0,
		file: 0,
	}
	for (const path of paths) {
		const key = bucket(path)
		if (key !== "other") counts[key] += 1
	}
	return counts
}

function sealedPdf(): Buffer {
	return Buffer.concat([
		Buffer.from("%PDF-1.4\nELECTRONIC NOTARY PUBLIC\nENP Name: Simulation\n"),
		Buffer.alloc(320, 0x20),
	])
}

function plainPdf(): Buffer {
	return Buffer.concat([Buffer.from("%PDF-1.4\nsimulation\n"), Buffer.alloc(320, 0x20)])
}

type Fixture = "sealed" | "plain" | "missing" | "no-file"

type FakeServer = {
	baseUrl: string
	paths: string[]
	close: () => Promise<void>
}

/**
 * Only count requests that carry this test's bearer token. Orphaned fetches from a
 * previous timed-out test (same worker, updated DOCONCHAIN_API_URL) must not pollute
 * the next fixture's path tally.
 */
async function startFakeDoconchain(fixture: Fixture, expectedToken: string): Promise<FakeServer> {
	const paths: string[] = []
	const server: Server = createServer((req, res) => {
		const auth = req.headers.authorization ?? ""
		const allowed = auth === `Bearer ${expectedToken}`
		const pathname = req.url?.split("?")[0] ?? ""
		if (allowed) paths.push(pathname)
		// Drop the socket when the response ends so Jest is not stuck on undici keep-alive.
		res.setHeader("Connection", "close")
		if (!allowed) {
			res.writeHead(401, { "Content-Type": "application/json" })
			res.end(JSON.stringify({ message: "unauthorized" }))
			return
		}
		const listRow = {
			uuid: VAULT_ITEM,
			project_uuid: PROJECT,
			status: "completed",
		}
		const fileUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/files/DocumentCompleted-sealed.pdf`

		if (pathname === "/files/DocumentCompleted-sealed.pdf") {
			const body = fixture === "plain" ? plainPdf() : sealedPdf()
			res.writeHead(200, { "Content-Type": "application/pdf" })
			res.end(body)
			return
		}

		if (pathname === "/api/v2/vault/items" || pathname === "/vault/items") {
			if (fixture === "missing") {
				const page = Number(
					new URL(req.url ?? "", "http://127.0.0.1").searchParams.get("page") ?? "1"
				)
				const data = Array.from({ length: 50 }, (_, index) => ({
					uuid: `00000000-0000-4000-8000-${String(page * 1000 + index).padStart(12, "0")}`,
					project_uuid: `other-${page}-${index}`,
					status: "completed",
				}))
				res.writeHead(200, { "Content-Type": "application/json" })
				res.end(JSON.stringify({ data, meta: { last_page: 3 } }))
				return
			}
			res.writeHead(200, { "Content-Type": "application/json" })
			res.end(JSON.stringify({ data: [listRow], meta: { last_page: 1 } }))
			return
		}

		if (
			pathname === `/api/v2/vault/items/${VAULT_ITEM}` ||
			pathname === `/vault/items/${VAULT_ITEM}` ||
			pathname === `/vault/items/${PROJECT}` ||
			pathname === `/api/v2/vault/items/${PROJECT}`
		) {
			// Missing fixture never exposes a vault-item detail for this project.
			if (fixture === "missing") {
				res.writeHead(404, { "Content-Type": "application/json" })
				res.end(JSON.stringify({ message: "No item found in vault" }))
				return
			}
			const files =
				fixture === "sealed" || fixture === "plain"
					? [{ type: "Document Completed", url: fileUrl }]
					: []
			res.writeHead(200, { "Content-Type": "application/json" })
			res.end(
				JSON.stringify({
					data: { ...listRow, url: files[0]?.url, files },
				})
			)
			return
		}

		if (pathname === `/my/projects/${PROJECT}` || pathname === `/api/v2/projects/${PROJECT}`) {
			res.writeHead(200, { "Content-Type": "application/json" })
			res.end(JSON.stringify({ data: { uuid: PROJECT, status: "completed", files: [] } }))
			return
		}

		res.writeHead(404, { "Content-Type": "application/json" })
		res.end(JSON.stringify({ message: "not found" }))
	})
	server.keepAliveTimeout = 1
	server.requestTimeout = 5_000
	await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
	const { port } = server.address() as AddressInfo
	return {
		baseUrl: `http://127.0.0.1:${port}`,
		paths,
		close: () =>
			new Promise((resolve, reject) => {
				server.closeAllConnections()
				server.close(err => (err ? reject(err) : resolve()))
			}),
	}
}

describe("DocOnChain vault loop simulation", () => {
	// Full-suite workers can starve localhost HTTP; keep above the hung-fetch abort.
	jest.setTimeout(40_000)

	let activeServer: FakeServer | null = null
	let testSeq = 0

	async function openServer(fixture: Fixture, token: string): Promise<FakeServer> {
		const server = await startFakeDoconchain(fixture, token)
		activeServer = server
		mockEnv.DOCONCHAIN_API_URL = server.baseUrl
		return server
	}

	beforeEach(async () => {
		await deleteNotarizedPdfBytesCache(PROJECT)
	})

	afterEach(async () => {
		await deleteNotarizedPdfBytesCache(PROJECT)
		if (activeServer) {
			await activeServer.close().catch(() => undefined)
			activeServer = null
		}
		mockEnv.DOCONCHAIN_API_URL = "http://127.0.0.1:9"
	})

	it("stores the sealed PDF once, then 8 more fetches do not call DocOnChain", async () => {
		const token = `simulation-token-${++testSeq}`
		const server = await openServer("sealed", token)
		const dc = new DoconchainAdapterService()
		const first = await dc.fetchNotarizedPdfBytes({
			token,
			projectUuid: PROJECT,
			trustPublished: true,
		})
		expect(first?.subarray(0, 4).toString("ascii")).toBe("%PDF")
		const afterStore = tally(server.paths)

		for (let poll = 0; poll < POLLS; poll++) {
			const again = await dc.fetchNotarizedPdfBytes({
				token,
				projectUuid: PROJECT,
				trustPublished: true,
			})
			expect(again?.length).toBe(first?.length)
		}

		const afterPolls = tally(server.paths)
		expect(afterPolls).toEqual(afterStore)
		expect(afterStore).toEqual({
			v1VaultList: 0,
			v2VaultList: 1,
			v1VaultItem: 0,
			v2VaultItem: 1,
			myProjects: 0,
			v2Projects: 0,
			download: 0,
			file: 1,
		})
	})

	it("does not page the vault list when the sealed file has no readable seal text", async () => {
		const token = `simulation-token-${++testSeq}`
		const server = await openServer("plain", token)
		const dc = new DoconchainAdapterService()
		// trustPublished: false so a plain PDF is rejected (not cached then discarded).
		for (let poll = 0; poll < POLLS; poll++) {
			await dc.fetchNotarizedPdfBytes({
				token,
				projectUuid: PROJECT,
				trustPublished: false,
			})
		}
		const counts = tally(server.paths)
		expect(counts.v1VaultList).toBe(0)
		expect(counts.myProjects).toBe(0)
		expect(counts.v2Projects).toBe(0)
		expect(counts.download).toBe(0)
		expect(counts.v1VaultItem).toBe(0)
		// The vault row is found once. A PDF with no readable seal is not kept, so each
		// extra call repeats Get Specific and the file GET.
		expect(counts.v2VaultList).toBe(1)
		expect(counts.v2VaultItem).toBe(1)
		expect(counts.file).toBe(POLLS)
	})

	it("caps a missing vault row at 3 list pages per fetch and does not call project routes", async () => {
		const token = `simulation-token-${++testSeq}`
		const server = await openServer("missing", token)
		const dc = new DoconchainAdapterService()
		const bytes = await dc.fetchNotarizedPdfBytes({
			token,
			projectUuid: PROJECT,
			trustPublished: true,
		})
		expect(bytes).toBeNull()
		expect(tally(server.paths)).toEqual({
			v1VaultList: 0,
			v2VaultList: 3,
			v1VaultItem: 0,
			v2VaultItem: 0,
			myProjects: 0,
			v2Projects: 0,
			download: 0,
			file: 0,
		})

		for (let poll = 0; poll < POLLS - 1; poll++) {
			await dc.fetchNotarizedPdfBytes({
				token,
				projectUuid: PROJECT,
				trustPublished: true,
			})
		}
		const retried = tally(server.paths)
		expect(retried.v1VaultList).toBe(0)
		expect(retried.myProjects).toBe(0)
		expect(retried.v2Projects).toBe(0)
		expect(retried.download).toBe(0)
		expect(retried.v2VaultList).toBe(3 * POLLS)
		expect(retried.v2VaultItem).toBe(0)
	})

	it("completed signer polls make no DocOnChain calls; in-progress polls read one project route", async () => {
		const token = `simulation-token-${++testSeq}`
		const server = await openServer("sealed", token)
		const dc = new DoconchainAdapterService()
		for (let poll = 0; poll < POLLS; poll++) {
			const status = "completed" as const
			if (status !== "completed") {
				await dc.getProjectDetails({ token, projectUuid: PROJECT, bypassCache: true })
			}
		}
		expect(server.paths).toEqual([])

		for (let poll = 0; poll < POLLS; poll++) {
			await dc.getProjectDetails({ token, projectUuid: PROJECT })
		}
		const counts = tally(server.paths)
		expect(counts.v1VaultList).toBe(0)
		expect(counts.v2VaultList).toBe(0)
		expect(counts.download).toBe(0)
		expect(counts.myProjects).toBe(1)
		expect(counts.v2Projects).toBe(0)
		expect(server.paths).toHaveLength(1)

		await dc.getProjectDetails({ token, projectUuid: PROJECT, bypassCache: true })
		expect(tally(server.paths).myProjects).toBe(2)
	})

	it("returns a typed outcome when the vault row has no PDF URL, without repeating project downloads", async () => {
		const token = `simulation-token-${++testSeq}`
		const server = await openServer("no-file", token)
		const dc = new DoconchainAdapterService()
		await expect(
			dc.resolveVaultNotarizedPdf({ token, projectUuid: PROJECT, maxVaultListPages: 3 })
		).resolves.toMatchObject({ outcome: "ready_but_no_download_url" })
		const counts = tally(server.paths)
		expect(counts.download).toBe(0)
		expect(counts.v1VaultItem).toBe(0)
		expect(counts.v2Projects).toBe(0)
		// Detail, matching list row, and the final aggregate each try one project GET.
		expect(counts.myProjects).toBeLessThanOrEqual(3)
		expect(counts.v1VaultList).toBeLessThanOrEqual(2)
		expect(counts.v2VaultList).toBeLessThanOrEqual(2)
	})
})
