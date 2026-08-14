import { createServer } from "node:net"
import { Readable } from "node:stream"

import { ClamAvClient } from "./clamav.client"

const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"

describe("ClamAvClient", () => {
	it("streams the EICAR test file and reports the ClamAV infected result", async () => {
		let bytes = Buffer.alloc(0)
		const server = createServer(socket => {
			socket.on("data", chunk => {
				bytes = Buffer.concat([bytes, chunk])
				if (bytes.subarray(-4).equals(Buffer.alloc(4))) {
					socket.end("stream: Win.Test.EICAR_HDB-1 FOUND\0")
				}
			})
		})
		await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
		const address = server.address()
		if (!address || typeof address === "string")
			throw new Error("Test server did not bind a TCP port")

		try {
			const client = new ClamAvClient("127.0.0.1", address.port, 2_000)
			await expect(client.scanStream(Readable.from([Buffer.from(EICAR)]))).resolves.toEqual({
				infected: true,
				signature: "Win.Test.EICAR_HDB-1",
			})
			expect(bytes.toString("utf8")).toContain(EICAR)
		} finally {
			await new Promise<void>((resolve, reject) =>
				server.close(error => (error ? reject(error) : resolve()))
			)
		}
	})

	it("treats ClamAV OK as clean", async () => {
		const server = createServer(socket => {
			socket.on("data", chunk => {
				if (chunk.subarray(-4).equals(Buffer.alloc(4))) socket.end("stream: OK\0")
			})
		})
		await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
		const address = server.address()
		if (!address || typeof address === "string")
			throw new Error("Test server did not bind a TCP port")

		try {
			const client = new ClamAvClient("127.0.0.1", address.port, 2_000)
			await expect(
				client.scanStream(Readable.from([Buffer.from("safe document")]))
			).resolves.toEqual({
				infected: false,
			})
		} finally {
			await new Promise<void>((resolve, reject) =>
				server.close(error => (error ? reject(error) : resolve()))
			)
		}
	})
})
