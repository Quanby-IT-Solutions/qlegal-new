import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Readable } from "node:stream"

import {
	buildLocalDiskSignedGetUrl,
	byteRangeFromHeader,
	LOCAL_DISK_SIGNING_DEV_SECRET,
	LocalDiskPathError,
	localDiskSigningSecret,
	LocalDiskTokenError,
	openLocalDiskObject,
	resolveLocalDiskObjectPath,
	verifyLocalDiskGetToken,
} from "./local-disk-signed-url"

const SECRET = "0123456789abcdef0123456789abcdef"

function tokenFrom(url: string): string {
	return new URL(url).searchParams.get("token") ?? ""
}

async function readStream(stream: Readable): Promise<Buffer> {
	const chunks: Uint8Array[] = []
	for await (const chunk of stream) {
		chunks.push(chunk instanceof Uint8Array ? chunk : Buffer.from(String(chunk)))
	}
	return Buffer.concat(chunks)
}

describe("localDiskSigningSecret", () => {
	it("uses the dev default only when NODE_ENV is exactly development and the secret is unset", () => {
		expect(localDiskSigningSecret("development", undefined)).toBe(LOCAL_DISK_SIGNING_DEV_SECRET)
		expect(localDiskSigningSecret("development", "  ")).toBe(LOCAL_DISK_SIGNING_DEV_SECRET)
		expect(localDiskSigningSecret("development", "explicit-test-secret")).toBe(
			"explicit-test-secret"
		)
	})

	it.each(["production", "test", "staging", "", undefined, "Development"] as const)(
		"fails closed when NODE_ENV is %j and the secret is unset",
		nodeEnv => {
			expect(() => localDiskSigningSecret(nodeEnv, undefined)).toThrow(
				/LOCAL_DISK_SIGNING_SECRET is required/
			)
			expect(() => localDiskSigningSecret(nodeEnv, "   ")).toThrow(
				/LOCAL_DISK_SIGNING_SECRET is required/
			)
		}
	)

	it("accepts an explicit secret for test and every other non-development env", () => {
		for (const nodeEnv of ["test", "production", "staging", "", undefined] as const) {
			expect(localDiskSigningSecret(nodeEnv, "explicit-test-secret")).toBe("explicit-test-secret")
		}
	})
})

describe("local disk signed URLs", () => {
	it("builds an http URL whose token carries the key and expiry", () => {
		const now = new Date("2026-11-11T00:00:00.000Z")
		const url = buildLocalDiskSignedGetUrl({
			publicBaseUrl: "http://127.0.0.1:3080/",
			secret: SECRET,
			bucket: "qlegal-documents",
			key: "org/deed.pdf",
			expiresSeconds: 60,
			responseContentType: "application/pdf",
			now,
		})
		const parsed = new URL(url)
		expect(parsed.protocol).toBe("http:")
		expect(parsed.host).toBe("127.0.0.1:3080")
		expect(parsed.pathname).toBe("/api/v1/files/local-object")
		expect(url.startsWith("file:")).toBe(false)
		const payload = verifyLocalDiskGetToken(tokenFrom(url), SECRET, now)
		expect(payload).toMatchObject({
			b: "qlegal-documents",
			k: "org/deed.pdf",
			e: Math.floor(now.getTime() / 1000) + 60,
			c: "application/pdf",
		})
	})

	it("rejects an expired token", () => {
		const now = new Date("2026-11-11T00:00:00.000Z")
		const url = buildLocalDiskSignedGetUrl({
			publicBaseUrl: "http://127.0.0.1:3080",
			secret: SECRET,
			bucket: "qlegal-documents",
			key: "org/deed.pdf",
			expiresSeconds: 30,
			now,
		})
		expect(() =>
			verifyLocalDiskGetToken(tokenFrom(url), SECRET, new Date(now.getTime() + 30_000))
		).toThrow(LocalDiskTokenError)
		try {
			verifyLocalDiskGetToken(tokenFrom(url), SECRET, new Date(now.getTime() + 30_000))
		} catch (error) {
			expect(error).toBeInstanceOf(LocalDiskTokenError)
			expect((error as LocalDiskTokenError).reason).toBe("expired")
		}
	})

	it("rejects a tampered token", () => {
		const url = buildLocalDiskSignedGetUrl({
			publicBaseUrl: "http://127.0.0.1:3080",
			secret: SECRET,
			bucket: "qlegal-documents",
			key: "org/deed.pdf",
			expiresSeconds: 60,
		})
		const token = tokenFrom(url)
		const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`
		expect(() => verifyLocalDiskGetToken(tampered, SECRET)).toThrow(LocalDiskTokenError)
		try {
			verifyLocalDiskGetToken(tampered, SECRET)
		} catch (error) {
			expect((error as LocalDiskTokenError).reason).toBe("tampered")
		}
	})

	it.each([
		["..", "../outside.pdf"],
		["absolute", "/etc/passwd"],
		["nul", "org/deed.pdf\0"],
		["encoded-dotdot", "org/%2e%2e/deed.pdf"],
	])("rejects a %s storage key", (_label, key) => {
		expect(() =>
			buildLocalDiskSignedGetUrl({
				publicBaseUrl: "http://127.0.0.1:3080",
				secret: SECRET,
				bucket: "qlegal-documents",
				key,
				expiresSeconds: 60,
			})
		).toThrow(LocalDiskPathError)
	})

	it("rejects a symlink that leaves the storage root and streams a real object", async () => {
		const root = await mkdtemp(join(tmpdir(), "qlegal-disk-"))
		try {
			const outside = join(root, "outside.txt")
			const storage = join(root, "storage")
			await mkdir(join(storage, "qlegal-documents"), { recursive: true })
			await writeFile(outside, "secret")
			let symlinkCreated = false
			try {
				await symlink(outside, join(storage, "qlegal-documents", "escape.pdf"))
				symlinkCreated = true
			} catch (error) {
				const code = (error as NodeJS.ErrnoException).code
				// Windows blocks symlink creation without Developer Mode / admin (EPERM).
				// Skip only the escape assertion; keep the real-object stream half.
				const windowsPrivilege =
					process.platform === "win32" && (code === "EPERM" || code === "EACCES")
				if (!windowsPrivilege) throw error
			}
			if (symlinkCreated) {
				await expect(
					resolveLocalDiskObjectPath(storage, "qlegal-documents", "escape.pdf")
				).rejects.toMatchObject({ reason: "invalid" })
			}

			const bytes = Buffer.from("%PDF-1.4 local deed")
			await writeFile(join(storage, "qlegal-documents", "deed.pdf"), bytes)
			await writeFile(
				join(storage, "qlegal-documents", "deed.pdf.meta.json"),
				JSON.stringify({ contentType: "application/pdf" })
			)
			const url = buildLocalDiskSignedGetUrl({
				publicBaseUrl: "http://127.0.0.1:3080",
				secret: SECRET,
				bucket: "qlegal-documents",
				key: "deed.pdf",
				expiresSeconds: 60,
			})
			const opened = await openLocalDiskObject({
				rootDir: storage,
				token: tokenFrom(url),
				secret: SECRET,
			})
			expect(opened.contentType).toBe("application/pdf")
			expect(opened.contentLength).toBe(bytes.length)
			await expect(readStream(opened.stream)).resolves.toEqual(bytes)
			expect(await readFile(join(storage, "qlegal-documents", "deed.pdf"))).toEqual(bytes)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})
})

describe("byteRangeFromHeader", () => {
	it("reads a single byte range and ignores a missing or multi-range header", () => {
		expect(byteRangeFromHeader(undefined, 585)).toBeNull()
		expect(byteRangeFromHeader("bytes=0-99", 585)).toEqual({ start: 0, end: 99 })
		expect(byteRangeFromHeader("bytes=100-", 585)).toEqual({ start: 100, end: 584 })
		expect(byteRangeFromHeader("bytes=-20", 585)).toEqual({ start: 565, end: 584 })
		expect(byteRangeFromHeader("bytes=0-99,200-299", 585)).toBeNull()
	})
})
