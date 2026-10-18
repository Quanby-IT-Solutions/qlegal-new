import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://stg-api2.doconchain.com",
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => undefined,
}))

import {
	fetchDoconchainNoProjectDownload,
	isDoconchainProjectDownloadUrl,
} from "./doconchain-adapter.service"

const PROJECT_DOWNLOAD_PATH = "/api/v2/projects/jEDq7aHfxFcIeYy/download"

async function startRecordingServer(): Promise<{
	baseUrl: string
	paths: string[]
	close: () => Promise<void>
}> {
	const paths: string[] = []
	const server: Server = createServer((req, res) => {
		const path = req.url?.split("?")[0] ?? ""
		paths.push(path)
		if (path.startsWith("/api/v2/vault/items/") && path.endsWith("/download")) {
			const location = req.headers["x-test-location"]
			res.writeHead(302, {
				Location: typeof location === "string" ? location : PROJECT_DOWNLOAD_PATH,
			})
			res.end()
			return
		}
		if (path === "/files/sealed.pdf") {
			res.writeHead(200, { "Content-Type": "application/pdf" })
			res.end("%PDF-test")
			return
		}
		res.writeHead(404)
		res.end("missing")
	})
	await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
	const { port } = server.address() as AddressInfo
	return {
		baseUrl: `http://127.0.0.1:${port}`,
		paths,
		close: () =>
			new Promise((resolve, reject) => server.close(err => (err ? reject(err) : resolve()))),
	}
}

describe("DocOnChain project download route", () => {
	it("recognizes the missing /projects/{id}/download route", () => {
		expect(
			isDoconchainProjectDownloadUrl(
				"https://stg-api2.doconchain.com/api/v2/projects/jEDq7aHfxFcIeYy/download"
			)
		).toBe(true)
		expect(
			isDoconchainProjectDownloadUrl(
				"https://sb-api2.doconchain.com/api/v2/projects/v6Wd8Im/download?user_type=ENTERPRISE_API"
			)
		).toBe(true)
		expect(
			isDoconchainProjectDownloadUrl(
				"https://stg-api2.doconchain.com/api/v2/vault/items/11111111-1111-1111-1111-111111111111/download"
			)
		).toBe(false)
	})

	it("does not request /projects/{id}/download when a vault response redirects there", async () => {
		const server = await startRecordingServer()
		try {
			const vaultUrl = `${server.baseUrl}/api/v2/vault/items/11111111-1111-1111-1111-111111111111/download?user_type=ENTERPRISE_API`
			const res = await fetchDoconchainNoProjectDownload(vaultUrl, {
				headers: { Authorization: "Bearer test" },
			})
			expect(res.status).toBe(404)
			expect(server.paths).toEqual([
				"/api/v2/vault/items/11111111-1111-1111-1111-111111111111/download",
			])
			expect(server.paths.some(path => path.includes("/projects/") && path.endsWith("/download"))).toBe(
				false
			)
		} finally {
			await server.close()
		}
	})

	it("does not follow an absolute redirect onto /projects/{id}/download", async () => {
		const server = await startRecordingServer()
		try {
			const vaultUrl = `${server.baseUrl}/api/v2/vault/items/22222222-2222-2222-2222-222222222222/download`
			const res = await fetchDoconchainNoProjectDownload(vaultUrl, {
				headers: {
					Authorization: "Bearer test",
					"x-test-location": `${server.baseUrl}${PROJECT_DOWNLOAD_PATH}?user_type=ENTERPRISE_API`,
				},
			})
			expect(res.status).toBe(404)
			expect(server.paths).not.toContain(PROJECT_DOWNLOAD_PATH)
		} finally {
			await server.close()
		}
	})

	it("still follows a redirect to a real file", async () => {
		const server = await startRecordingServer()
		try {
			const vaultUrl = `${server.baseUrl}/api/v2/vault/items/33333333-3333-3333-3333-333333333333/download`
			const res = await fetchDoconchainNoProjectDownload(vaultUrl, {
				headers: {
					Authorization: "Bearer test",
					"x-test-location": "/files/sealed.pdf",
				},
			})
			expect(res.status).toBe(200)
			expect(server.paths).toEqual([
				"/api/v2/vault/items/33333333-3333-3333-3333-333333333333/download",
				"/files/sealed.pdf",
			])
		} finally {
			await server.close()
		}
	})
})
