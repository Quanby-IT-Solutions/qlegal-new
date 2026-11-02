import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"

import {
	fetchDoconchainNoProjectDownload,
	isDoconchainAbsentProjectRoute,
} from "./doconchain-adapter.service"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://stg-api2.doconchain.com",
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => undefined,
}))

const VAULT_ITEM = "/api/v2/vault/items/11111111-1111-4111-8111-111111111111"

async function startRecordingServer(): Promise<{
	baseUrl: string
	paths: string[]
	close: () => Promise<void>
}> {
	const paths: string[] = []
	const server: Server = createServer((req, res) => {
		const path = req.url?.split("?")[0] ?? ""
		paths.push(path)
		if (path === VAULT_ITEM) {
			const location = req.headers["x-test-location"]
			if (typeof location === "string" && location.length > 0) {
				res.writeHead(302, { Location: location })
				res.end()
				return
			}
			res.writeHead(200, { "Content-Type": "application/json" })
			res.end(JSON.stringify({ data: { uuid: "11111111-1111-4111-8111-111111111111" } }))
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

describe("DocOnChain missing project routes", () => {
	it("treats the two prelive routes as absent and leaves the real project GET alone", () => {
		expect(
			isDoconchainAbsentProjectRoute(
				"https://sb-api2.doconchain.com/api/v2/projects/y1SMlRtt49Foiww/download"
			)
		).toBe(true)
		expect(
			isDoconchainAbsentProjectRoute("https://sb-api2.doconchain.com/projects/s8ZUom6jOXe0GnS")
		).toBe(true)
		expect(
			isDoconchainAbsentProjectRoute(
				"https://sb-api2.doconchain.com/my/projects/s8ZUom6jOXe0GnS?user_type=ENTERPRISE_API"
			)
		).toBe(false)
		expect(
			isDoconchainAbsentProjectRoute(
				"https://sb-api2.doconchain.com/api/v2/vault/items/11111111-1111-4111-8111-111111111111"
			)
		).toBe(false)
		expect(
			isDoconchainAbsentProjectRoute(
				"https://sb-api2.doconchain.com/api/v2/projects/s8ZUom6jOXe0GnS/passport?view=certificate_url"
			)
		).toBe(false)
	})

	it("does not follow a vault redirect onto either missing route", async () => {
		const server = await startRecordingServer()
		try {
			const vaultUrl = `${server.baseUrl}${VAULT_ITEM}?user_type=ENTERPRISE_API`
			const blocked = await fetchDoconchainNoProjectDownload(vaultUrl, {
				headers: {
					"Authorization": "Bearer test",
					"x-test-location": "/projects/s8ZUom6jOXe0GnS",
				},
			})
			expect(blocked.status).toBe(404)
			expect(server.paths).toEqual([VAULT_ITEM])

			server.paths.length = 0
			const blockedDownload = await fetchDoconchainNoProjectDownload(vaultUrl, {
				headers: {
					"Authorization": "Bearer test",
					"x-test-location": "/api/v2/projects/y1SMlRtt49Foiww/download",
				},
			})
			expect(blockedDownload.status).toBe(404)
			expect(server.paths).toEqual([VAULT_ITEM])
		} finally {
			await server.close()
		}
	})

	it("still follows a vault redirect to the sealed file", async () => {
		const server = await startRecordingServer()
		try {
			const vaultUrl = `${server.baseUrl}${VAULT_ITEM}`
			const res = await fetchDoconchainNoProjectDownload(vaultUrl, {
				headers: {
					"Authorization": "Bearer test",
					"x-test-location": "/files/sealed.pdf",
				},
			})
			expect(res.status).toBe(200)
			expect(await res.text()).toBe("%PDF-test")
			expect(server.paths).toEqual([VAULT_ITEM, "/files/sealed.pdf"])
		} finally {
			await server.close()
		}
	})
})
