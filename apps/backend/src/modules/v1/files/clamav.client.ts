import { Socket } from "node:net"
import type { Readable } from "node:stream"

export type VirusScanResult = { infected: false } | { infected: true; signature: string }

/** Minimal ClamAV clamd `INSTREAM` protocol client. No object is buffered to disk or memory. */
export class ClamAvClient {
	constructor(
		private readonly host: string,
		private readonly port: number,
		private readonly timeoutMs: number
	) {}

	async scanStream(stream: Readable): Promise<VirusScanResult> {
		const socket = new Socket()
		const response = await new Promise<string>((resolve, reject) => {
			const chunks: Buffer[] = []
			socket.setTimeout(this.timeoutMs)
			socket.once("error", reject)
			socket.once("timeout", () => {
				socket.destroy()
				reject(new Error("ClamAV scan timed out"))
			})
			socket.on("data", (chunk: Buffer) => chunks.push(chunk))
			socket.once("end", () =>
				resolve(Buffer.concat(chunks).toString("utf8").replace(/\0/g, "").trim())
			)
			socket.connect(this.port, this.host, () => {
				void (async () => {
					try {
						socket.write("zINSTREAM\0")
						for await (const chunk of stream) {
							const body = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
							const header = Buffer.allocUnsafe(4)
							header.writeUInt32BE(body.length)
							if (!socket.write(Buffer.concat([header, body]))) {
								await new Promise<void>(resolveDrain => socket.once("drain", resolveDrain))
							}
						}
						socket.end(Buffer.alloc(4))
					} catch (error) {
						socket.destroy(error instanceof Error ? error : new Error(String(error)))
					}
				})()
			})
		})

		if (/\bOK$/i.test(response)) return { infected: false }
		const found = response.match(/:\s*(.+?)\s+FOUND$/i)
		if (found?.[1]) return { infected: true, signature: found[1] }
		throw new Error(`Unexpected ClamAV response: ${response || "empty response"}`)
	}
}
