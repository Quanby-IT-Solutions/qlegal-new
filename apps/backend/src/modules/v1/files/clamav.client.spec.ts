import { createServer, type Server, type Socket as NetSocket } from "node:net"
import { Readable } from "node:stream"

import { ClamAvClient } from "./clamav.client"

const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"

/** Minimal clamd INSTREAM mock: wait for zero-length chunk, then reply. */
function createInstreamMockServer(reply: string): {
	server: Server
	received: () => Buffer
} {
	let bytes = Buffer.alloc(0)
	const server = createServer((socket: NetSocket) => {
		let buf = Buffer.alloc(0)
		let started = false
		socket.on("data", chunk => {
			bytes = Buffer.concat([bytes, chunk])
			buf = Buffer.concat([buf, chunk])
			if (!started) {
				const nul = buf.indexOf(0)
				if (nul < 0) return
				started = true
				buf = buf.subarray(nul + 1)
			}
			while (buf.length >= 4) {
				const len = buf.readUInt32BE(0)
				if (len === 0) {
					socket.end(reply)
					return
				}
				if (buf.length < 4 + len) return
				buf = buf.subarray(4 + len)
			}
		})
	})
	return { server, received: () => bytes }
}

async function listenLocal(server: Server): Promise<number> {
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject)
		server.listen(0, "127.0.0.1", () => resolve())
	})
	const address = server.address()
	if (!address || typeof address === "string") {
		throw new Error("Test server did not bind a TCP port")
	}
	return address.port
}

async function closeServer(server: Server): Promise<void> {
	await new Promise<void>((resolve, reject) =>
		server.close(error => (error ? reject(error) : resolve()))
	)
}

describe("ClamAvClient", () => {
	it(
		"streams the EICAR test file and reports the ClamAV infected result",
		async () => {
			const { server, received } = createInstreamMockServer(
				"stream: Win.Test.EICAR_HDB-1 FOUND\0"
			)
			const port = await listenLocal(server)

			try {
				const client = new ClamAvClient("127.0.0.1", port, 5_000)
				await expect(client.scanStream(Readable.from([Buffer.from(EICAR)]))).resolves.toEqual({
					infected: true,
					signature: "Win.Test.EICAR_HDB-1",
				})
				expect(received().toString("utf8")).toContain(EICAR)
			} finally {
				await closeServer(server)
			}
		},
		15_000
	)

	it(
		"treats ClamAV OK as clean",
		async () => {
			const { server } = createInstreamMockServer("stream: OK\0")
			const port = await listenLocal(server)

			try {
				const client = new ClamAvClient("127.0.0.1", port, 5_000)
				await expect(
					client.scanStream(Readable.from([Buffer.from("safe document")]))
				).resolves.toEqual({
					infected: false,
				})
			} finally {
				await closeServer(server)
			}
		},
		15_000
	)
})
