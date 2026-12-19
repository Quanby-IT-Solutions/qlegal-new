import {
	BadGatewayException,
	BadRequestException,
	Injectable,
	InternalServerErrorException,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { createReadStream, promises as fs } from "node:fs"
import * as path from "node:path"
import { Readable } from "node:stream"
import {
	CopyObjectCommand,
	DeleteObjectCommand,
	GetObjectCommand,
	PutObjectCommand,
	S3Client,
	type S3ClientConfig,
} from "@aws-sdk/client-s3"
import { Upload } from "@aws-sdk/lib-storage"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

import type { Env } from "@/config/env.config"

import { isTenantOwnedStorageKey } from "./document-storage-key"
import type { QlegalFileBucket } from "./file-buckets"
import {
	backendPublicUrl,
	buildLocalDiskSignedGetUrl,
	lexicalLocalDiskPath,
	LocalDiskPathError,
	localDiskSigningSecret,
	resolveLocalDiskObjectPath,
} from "./local-disk-signed-url"

export const FILE_STORAGE_ADAPTER = Symbol("FILE_STORAGE_ADAPTER")

export interface FileStoragePutParams {
	bucket: QlegalFileBucket
	/**
	 * Must be tenant-owned: legacy `<sub_org_id>/…` or
	 * `QuanbyLegal/…/documents/<sub_org_id>/…` (enforced here).
	 */
	key: string
	subOrgId: string
	filePath: string
	contentType: string
}

export interface FileStorageCopyParams {
	sourceBucket: QlegalFileBucket
	sourceKey: string
	bucket: QlegalFileBucket
	/** Destination key; must be tenant-owned for `subOrgId` (same rule as puts). */
	key: string
	subOrgId: string
	contentType: string
}

export interface FileStorageGetSignedUrlParams {
	bucket: QlegalFileBucket
	key: string
	expiresSeconds: number
	/** Override response Content-Type on the presigned GET (e.g. video/mp4 for recordings). */
	responseContentType?: string
	/** e.g. `attachment; filename="IBP-card.pdf"` (T-008 dossier documents). */
	responseContentDisposition?: string
	/** e.g. `no-store` (T-008 dossier documents). */
	responseCacheControl?: string
}

export interface FileStorageGetSignedPutUrlParams {
	bucket: QlegalFileBucket
	key: string
	subOrgId: string
	contentType: string
	expiresSeconds: number
}

export interface FileStorageDeleteParams {
	bucket: QlegalFileBucket
	/** Must be tenant-owned for `subOrgId` (same rule as puts and copies). */
	key: string
	subOrgId: string
}

export interface FileStorageOpenStreamResult {
	stream: Readable
	contentType: string
	contentLength: number
}

export interface FileStorageAdapter {
	putObjectFromFile(params: FileStoragePutParams): Promise<void>
	/** Storage-side copy; bytes never pass through this process. */
	copyObject(params: FileStorageCopyParams): Promise<void>
	getSignedGetUrl(params: FileStorageGetSignedUrlParams): Promise<string>
	/** Presigned PUT URL for direct-to-S3 uploads; returns null on local disk storage. */
	getSignedPutUrl?(params: FileStorageGetSignedPutUrlParams): Promise<string | null>
	openReadStream(bucket: QlegalFileBucket, key: string): Promise<FileStorageOpenStreamResult>
	/** Removes a tenant-owned object (and nothing else). A missing object is not an error. */
	deleteObject(params: FileStorageDeleteParams): Promise<void>
}

function assertTenantKeyPrefix(key: string, subOrgId: string): void {
	if (!isTenantOwnedStorageKey(key, subOrgId)) {
		throw new InternalServerErrorException(
			"Storage key must be tenant-owned (legacy <sub_org_id>/… or QuanbyLegal/…/documents/<sub_org_id>/…)"
		)
	}
}

/** True when access key + secret are set. Endpoint is optional (omit for AWS S3). */
export function hasS3Credentials(
	e: Pick<Env, "S3_ACCESS_KEY_ID" | "S3_SECRET_ACCESS_KEY">
): boolean {
	return Boolean(e.S3_ACCESS_KEY_ID?.trim()) && Boolean(e.S3_SECRET_ACCESS_KEY?.trim())
}

/**
 * Strips a leading `<logicalBucket>/` from keys stored with a legacy prefix.
 * File object rows should store keys relative to the logical bucket only.
 */
export function normalizeLogicalFileKey(logicalBucket: QlegalFileBucket, key: string): string {
	const prefix = `${logicalBucket}/`
	return key.startsWith(prefix) ? key.slice(prefix.length) : key
}

/**
 * Maps a logical QLegal bucket + object key to the physical S3 location.
 * With `S3_BUCKET_NAME`, all logical buckets share one AWS bucket and use
 * `<logicalBucket>/<key>` object keys.
 */
export function resolveS3ObjectLocation(args: {
	logicalBucket: QlegalFileBucket
	key: string
	physicalBucketName?: string | null
}): { bucket: string; key: string } {
	const normalizedKey = normalizeLogicalFileKey(args.logicalBucket, args.key)
	const physical = args.physicalBucketName?.trim()
	if (!physical) {
		return { bucket: args.logicalBucket, key: normalizedKey }
	}
	return {
		bucket: physical,
		key: `${args.logicalBucket}/${normalizedKey}`,
	}
}

function s3ClientFromEnv(e: Env): S3Client {
	const accessKeyId = e.S3_ACCESS_KEY_ID?.trim()
	const secretAccessKey = e.S3_SECRET_ACCESS_KEY?.trim()
	if (!accessKeyId || !secretAccessKey) {
		throw new InternalServerErrorException("S3 configuration is incomplete")
	}

	const region = e.S3_REGION?.trim() || "us-east-1"
	const endpoint = e.S3_ENDPOINT?.trim()
	const cfg: S3ClientConfig = {
		region,
		credentials: { accessKeyId, secretAccessKey },
		// AWS virtual-hosted style by default; set true for Supabase / MinIO path-style endpoints.
		forcePathStyle: e.S3_FORCE_PATH_STYLE === "true",
	}
	if (endpoint) {
		cfg.endpoint = endpoint
	}
	return new S3Client(cfg)
}

@Injectable()
export class S3FileStorageAdapter implements FileStorageAdapter {
	private readonly log = new Logger(S3FileStorageAdapter.name)

	constructor(
		private readonly client: S3Client,
		private readonly physicalBucketName?: string | null
	) {}

	private locate(logicalBucket: QlegalFileBucket, key: string) {
		return resolveS3ObjectLocation({
			logicalBucket,
			key,
			physicalBucketName: this.physicalBucketName,
		})
	}

	async putObjectFromFile(params: FileStoragePutParams): Promise<void> {
		assertTenantKeyPrefix(params.key, params.subOrgId)
		const location = this.locate(params.bucket, params.key)
		const body = createReadStream(params.filePath)
		const upload = new Upload({
			client: this.client,
			params: {
				Bucket: location.bucket,
				Key: location.key,
				Body: body,
				ContentType: params.contentType,
			},
		})
		try {
			await upload.done()
		} catch (err) {
			this.log.warn(`S3 upload failed: ${err instanceof Error ? err.message : String(err)}`)
			throw new BadGatewayException("Object storage upload failed")
		}
	}

	async copyObject(params: FileStorageCopyParams): Promise<void> {
		assertTenantKeyPrefix(params.key, params.subOrgId)
		const source = this.locate(params.sourceBucket, params.sourceKey)
		const target = this.locate(params.bucket, params.key)
		const encodedSourceKey = source.key.split("/").map(encodeURIComponent).join("/")
		try {
			await this.client.send(
				new CopyObjectCommand({
					Bucket: target.bucket,
					Key: target.key,
					CopySource: `${source.bucket}/${encodedSourceKey}`,
					ContentType: params.contentType,
					MetadataDirective: "REPLACE",
				})
			)
		} catch (err) {
			this.log.warn(`S3 copyObject failed: ${err instanceof Error ? err.message : String(err)}`)
			throw new BadGatewayException("Object storage copy failed")
		}
	}

	async deleteObject(params: FileStorageDeleteParams): Promise<void> {
		assertTenantKeyPrefix(params.key, params.subOrgId)
		const location = this.locate(params.bucket, params.key)
		try {
			await this.client.send(
				new DeleteObjectCommand({ Bucket: location.bucket, Key: location.key })
			)
		} catch (err) {
			this.log.warn(`S3 deleteObject failed: ${err instanceof Error ? err.message : String(err)}`)
			throw new BadGatewayException("Object storage delete failed")
		}
	}

	async getSignedGetUrl(params: FileStorageGetSignedUrlParams): Promise<string> {
		const location = this.locate(params.bucket, params.key)
		const cmd = new GetObjectCommand({
			Bucket: location.bucket,
			Key: location.key,
			...(params.responseContentType ? { ResponseContentType: params.responseContentType } : {}),
			...(params.responseContentDisposition
				? { ResponseContentDisposition: params.responseContentDisposition }
				: {}),
			...(params.responseCacheControl ? { ResponseCacheControl: params.responseCacheControl } : {}),
		})
		return getSignedUrl(this.client, cmd, { expiresIn: params.expiresSeconds })
	}

	async getSignedPutUrl(params: FileStorageGetSignedPutUrlParams): Promise<string | null> {
		assertTenantKeyPrefix(params.key, params.subOrgId)
		const location = this.locate(params.bucket, params.key)
		const cmd = new PutObjectCommand({
			Bucket: location.bucket,
			Key: location.key,
			ContentType: params.contentType,
		})
		return getSignedUrl(this.client, cmd, { expiresIn: params.expiresSeconds })
	}

	async openReadStream(
		bucket: QlegalFileBucket,
		key: string
	): Promise<FileStorageOpenStreamResult> {
		const location = this.locate(bucket, key)
		let out
		try {
			out = await this.client.send(
				new GetObjectCommand({ Bucket: location.bucket, Key: location.key })
			)
		} catch (err) {
			const errName = err instanceof Error ? err.name : "UnknownError"
			this.log.warn(
				`S3 getObject failed (${errName}): ${err instanceof Error ? err.message : String(err)}`
			)
			// The DB row exists but the object is gone — a 404, not a storage outage.
			if (errName === "NoSuchKey" || errName === "NotFound") {
				throw new NotFoundException("File object not found in storage")
			}
			// The S3 error name in the message keeps distinct causes (timeouts,
			// auth, throttling) as distinct issues in error tracking.
			throw new BadGatewayException(`Object storage read failed (${errName})`, { cause: err })
		}
		const stream = out.Body
		if (!stream || !(stream instanceof Readable)) {
			throw new BadGatewayException("Object storage returned empty body")
		}
		const contentLength = Number(out.ContentLength ?? 0)
		const contentType = out.ContentType ?? "application/octet-stream"
		return { stream, contentType, contentLength }
	}
}

/**
 * Disk-backed storage for local dev / tests when S3 env vars are not set.
 * Persists bytes under `<rootDir>/<bucket>/<key>` so files survive backend restarts.
 * Content-type is stored alongside as a sidecar `<key>.meta.json` file.
 */
@Injectable()
export class DiskFileStorageAdapter implements FileStorageAdapter {
	private readonly log = new Logger(DiskFileStorageAdapter.name)
	private readonly publicBaseUrl: string
	private readonly signingSecret: string

	constructor(
		private readonly rootDir: string,
		signing?: { publicBaseUrl: string; signingSecret: string }
	) {
		this.publicBaseUrl = signing?.publicBaseUrl ?? "http://127.0.0.1:3000"
		this.signingSecret =
			signing?.signingSecret ??
			localDiskSigningSecret(process.env.NODE_ENV, process.env.LOCAL_DISK_SIGNING_SECRET)
	}

	private objectPath(bucket: QlegalFileBucket, key: string): string {
		try {
			return lexicalLocalDiskPath(this.rootDir, bucket, key)
		} catch (error) {
			if (error instanceof LocalDiskPathError) {
				throw new BadRequestException("Invalid storage key")
			}
			throw error
		}
	}

	private async assertInsideRoot(candidate: string): Promise<void> {
		const rootReal = await fs.realpath(this.rootDir)
		const candidateReal = await fs.realpath(candidate)
		const relative = path.relative(rootReal, candidateReal)
		if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
			throw new BadRequestException("Invalid storage key")
		}
	}

	async putObjectFromFile(params: FileStoragePutParams): Promise<void> {
		assertTenantKeyPrefix(params.key, params.subOrgId)
		const dest = this.objectPath(params.bucket, params.key)
		try {
			await fs.mkdir(path.dirname(dest), { recursive: true })
			await this.assertInsideRoot(path.dirname(dest))
			// Copy (not rename) — `params.filePath` lives in os.tmpdir() and gets unlinked
			// by the caller after this returns, so we need our own persistent copy.
			await fs.copyFile(params.filePath, dest)
			await fs.writeFile(
				`${dest}.meta.json`,
				JSON.stringify({ contentType: params.contentType }),
				"utf8"
			)
		} catch (err) {
			this.log.warn(`Disk write failed: ${err instanceof Error ? err.message : String(err)}`)
			throw new BadGatewayException("Local disk storage write failed")
		}
	}

	async copyObject(params: FileStorageCopyParams): Promise<void> {
		assertTenantKeyPrefix(params.key, params.subOrgId)
		const src = this.objectPath(params.sourceBucket, params.sourceKey)
		const dest = this.objectPath(params.bucket, params.key)
		try {
			await fs.mkdir(path.dirname(dest), { recursive: true })
			await this.assertInsideRoot(path.dirname(dest))
			await fs.copyFile(src, dest)
			await fs.writeFile(
				`${dest}.meta.json`,
				JSON.stringify({ contentType: params.contentType }),
				"utf8"
			)
		} catch (err) {
			this.log.warn(`Disk copy failed: ${err instanceof Error ? err.message : String(err)}`)
			throw new BadGatewayException("Local disk storage copy failed")
		}
	}

	async deleteObject(params: FileStorageDeleteParams): Promise<void> {
		assertTenantKeyPrefix(params.key, params.subOrgId)
		const dest = this.objectPath(params.bucket, params.key)
		await fs.rm(dest, { force: true })
		await fs.rm(`${dest}.meta.json`, { force: true })
	}

	async getSignedGetUrl(params: FileStorageGetSignedUrlParams): Promise<string> {
		return buildLocalDiskSignedGetUrl({
			publicBaseUrl: this.publicBaseUrl,
			secret: this.signingSecret,
			bucket: params.bucket,
			key: params.key,
			expiresSeconds: params.expiresSeconds,
			responseContentType: params.responseContentType,
		})
	}

	async openReadStream(
		bucket: QlegalFileBucket,
		key: string
	): Promise<FileStorageOpenStreamResult> {
		let src: string
		try {
			src = await resolveLocalDiskObjectPath(this.rootDir, bucket, key)
		} catch (error) {
			if (error instanceof LocalDiskPathError && error.reason === "invalid") {
				throw new BadRequestException("Invalid storage key")
			}
			throw new BadGatewayException("Object not found in local disk storage")
		}
		let stats
		try {
			stats = await fs.stat(src)
		} catch {
			throw new BadGatewayException("Object not found in local disk storage")
		}
		let contentType = "application/octet-stream"
		try {
			const raw = await fs.readFile(`${src}.meta.json`, "utf8")
			const parsed = JSON.parse(raw) as { contentType?: unknown }
			if (typeof parsed.contentType === "string") contentType = parsed.contentType
		} catch {
			// Missing or unreadable sidecar — fall back to octet-stream.
		}
		return {
			stream: createReadStream(src),
			contentType,
			contentLength: stats.size,
		}
	}

	async getSignedPutUrl(_params: FileStorageGetSignedPutUrlParams): Promise<string | null> {
		return null
	}
}

export function localFileStorageRoot(e: Pick<Env, "LOCAL_FILE_STORAGE_DIR">): string {
	return e.LOCAL_FILE_STORAGE_DIR ?? path.resolve(process.cwd(), ".local-storage")
}

/** Startup label: S3 bucket name, or the local disk root. No credentials. */
export function describeFileStorage(e: Env): string {
	if (hasS3Credentials(e)) {
		const bucket = e.S3_BUCKET_NAME?.trim()
		return bucket ? `S3 bucket ${bucket}` : "S3 (logical buckets)"
	}
	return `local disk ${localFileStorageRoot(e)}`
}

export function createFileStorageAdapter(e: Env): FileStorageAdapter {
	if (hasS3Credentials(e)) {
		return new S3FileStorageAdapter(s3ClientFromEnv(e), e.S3_BUCKET_NAME)
	}
	if (e.NODE_ENV === "production") {
		throw new Error(
			"S3 storage is required in production (set S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION; optionally S3_BUCKET_NAME / S3_ENDPOINT)"
		)
	}
	// Default to a stable path inside the backend workspace so uploads survive restarts
	// during local development. Override with `LOCAL_FILE_STORAGE_DIR` if needed.
	return new DiskFileStorageAdapter(localFileStorageRoot(e), {
		publicBaseUrl: backendPublicUrl(e),
		signingSecret: localDiskSigningSecret(process.env.NODE_ENV, e.LOCAL_DISK_SIGNING_SECRET),
	})
}

/**
 * Presign a GET for a key at the physical bucket root (e.g. marketing `assets/Qlegal Onboarding.mp4`).
 * Unlike `FileStorageAdapter.getSignedGetUrl`, this does not add a logical-bucket prefix.
 */
export async function createPhysicalObjectSignedGetUrl(args: {
	env: Env
	key: string
	expiresSeconds: number
	responseContentType?: string
}): Promise<string> {
	const { bucket, key } = resolvePhysicalObjectLocation(args.env, args.key)
	const client = s3ClientFromEnv(args.env)
	const cmd = new GetObjectCommand({
		Bucket: bucket,
		Key: key,
		...(args.responseContentType ? { ResponseContentType: args.responseContentType } : {}),
	})
	return getSignedUrl(client, cmd, { expiresIn: args.expiresSeconds })
}

export interface PhysicalObjectReadStreamResult extends FileStorageOpenStreamResult {
	/** Present when a byte range was requested and S3 returned a partial object. */
	contentRange?: string
	statusCode: 200 | 206
}

function resolvePhysicalObjectLocation(e: Env, rawKey: string): { bucket: string; key: string } {
	const bucket = e.S3_BUCKET_NAME?.trim()
	if (!hasS3Credentials(e) || !bucket) {
		throw new InternalServerErrorException(
			"S3_BUCKET_NAME and S3 credentials are required for physical object access"
		)
	}
	const key = rawKey.replace(/^\/+/, "").trim()
	if (!key || key.includes("..")) {
		throw new InternalServerErrorException("Invalid S3 object key")
	}
	return { bucket, key }
}

/**
 * Stream a physical-bucket object (no logical-bucket prefix) using server S3 credentials.
 * Supports HTTP Range requests so `<video>` can seek.
 */
export async function openPhysicalObjectReadStream(args: {
	env: Env
	key: string
	rangeHeader?: string | null
}): Promise<PhysicalObjectReadStreamResult> {
	const { bucket, key } = resolvePhysicalObjectLocation(args.env, args.key)
	const client = s3ClientFromEnv(args.env)
	const range = args.rangeHeader?.trim() || undefined
	let out
	try {
		out = await client.send(
			new GetObjectCommand({
				Bucket: bucket,
				Key: key,
				...(range ? { Range: range } : {}),
			})
		)
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err)
		throw new BadGatewayException(`Object storage read failed: ${message}`)
	}
	const stream = out.Body
	if (!stream || !(stream instanceof Readable)) {
		throw new BadGatewayException("Object storage returned empty body")
	}
	const contentLength = Number(out.ContentLength ?? 0)
	const contentType = out.ContentType ?? "application/octet-stream"
	const contentRange = typeof out.ContentRange === "string" ? out.ContentRange : undefined
	const statusCode: 200 | 206 = contentRange || range ? 206 : 200
	return { stream, contentType, contentLength, contentRange, statusCode }
}
