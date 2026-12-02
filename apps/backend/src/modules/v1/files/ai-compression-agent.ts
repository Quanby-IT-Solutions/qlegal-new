import { readFile, unlink, writeFile } from "node:fs/promises"
import * as os from "node:os"
import { join } from "node:path"
import { PDFDocument } from "pdf-lib"

import { bytesLookLikePdf, pdfHasSignature } from "@repo/contracts"

/** Marketing name — Ver 1 is deterministic PDF/image cleanup, not a trained model. */
export const AI_COMPRESSION_AGENT_NAME = "AI Compression Agent"
export const AI_COMPRESSION_AGENT_VERSION = "1.0.0"

/** Skip tiny files; not worth the CPU. */
export const AI_COMPRESSION_MIN_INPUT_BYTES = 100_000

/** Only keep the result when we save at least this fraction of the original size. */
export const AI_COMPRESSION_MIN_SAVINGS_RATIO = 0.05

const PAGE_W = 612
const PAGE_H = 792
const MARGIN = 54

export type AiCompressionStatus = "applied" | "skipped" | "failed"

export type AiCompressionReport = {
	agent: typeof AI_COMPRESSION_AGENT_NAME
	version: typeof AI_COMPRESSION_AGENT_VERSION
	status: AiCompressionStatus
	originalBytes: number
	finalBytes: number
	savedBytes: number
	reason?: string
}

export type AiCompressionResult = AiCompressionReport & {
	/** Path to optimized file when status is `applied`; caller must unlink. */
	outputPath?: string
	mime: string
	/** Suggested download / storage filename when conversion changed the type. */
	suggestedFileName?: string
}

const COMPRESSIBLE_PURPOSES = new Set(["appointment_attachment", "qs_original", "dm_attachment"])

export function isAiCompressionPurpose(purpose: string): boolean {
	return COMPRESSIBLE_PURPOSES.has(purpose)
}

/**
 * T-013: purposes whose images must stay images. A QChat photo is shown inline and saved under
 * its own name, so turning it into a PDF broke both; PDF recompression still applies to them.
 */
const KEEP_IMAGE_PURPOSES = new Set(["dm_attachment"])

export function keepsImagesAsImages(purpose: string | undefined): boolean {
	return purpose !== undefined && KEEP_IMAGE_PURPOSES.has(purpose)
}

function stemFromFileName(name: string): string {
	const base = name.replace(/^.*[/\\]/, "")
	return base.replace(/\.(pdf|jpe?g|png)$/i, "") || "document"
}

function isPdfMime(mime: string, fileName?: string): boolean {
	const m = mime.toLowerCase()
	if (m === "application/pdf") return true
	return Boolean(fileName && /\.pdf$/i.test(fileName))
}

/**
 * Thrown by {@link compressPdfBytes} for a PDF that already carries a digital signature: a
 * rebuild would drop the signature (and any certification) the file was uploaded with.
 */
export class SignedPdfNotCompressibleError extends Error {
	constructor() {
		super("signed_pdf")
		this.name = "SignedPdfNotCompressibleError"
	}
}

function isImageMime(mime: string, fileName?: string): boolean {
	const m = mime.toLowerCase()
	if (m === "image/jpeg" || m === "image/jpg" || m === "image/png") return true
	return Boolean(fileName && /\.(jpe?g|png)$/i.test(fileName))
}

function skipped(originalBytes: number, reason: string, mime: string): AiCompressionResult {
	return {
		agent: AI_COMPRESSION_AGENT_NAME,
		version: AI_COMPRESSION_AGENT_VERSION,
		status: "skipped",
		originalBytes,
		finalBytes: originalBytes,
		savedBytes: 0,
		reason,
		mime,
	}
}

function applied(args: {
	originalBytes: number
	finalBytes: number
	mime: string
	outputPath: string
	suggestedFileName?: string
}): AiCompressionResult {
	return {
		agent: AI_COMPRESSION_AGENT_NAME,
		version: AI_COMPRESSION_AGENT_VERSION,
		status: "applied",
		originalBytes: args.originalBytes,
		finalBytes: args.finalBytes,
		savedBytes: Math.max(0, args.originalBytes - args.finalBytes),
		mime: args.mime,
		outputPath: args.outputPath,
		suggestedFileName: args.suggestedFileName,
	}
}

async function writeTempPdf(bytes: Uint8Array): Promise<{ path: string; size: number }> {
	const path = join(
		os.tmpdir(),
		`ai-compress-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`
	)
	await writeFile(path, bytes)
	return { path, size: bytes.byteLength }
}

/**
 * Easy PDF bloat pass: re-serialize with object streams (Flate) via pdf-lib.
 * Catches incremental-update / unoptimized writer bloat; not aggressive image recompress.
 * Refuses a signed PDF ({@link SignedPdfNotCompressibleError}): those are never rebuilt.
 */
export async function compressPdfBytes(input: Uint8Array): Promise<Uint8Array> {
	if (pdfHasSignature(input)) throw new SignedPdfNotCompressibleError()
	const src = await PDFDocument.load(input, {
		ignoreEncryption: true,
		updateMetadata: false,
	})
	const out = await PDFDocument.create()
	const indices = src.getPageIndices()
	const pages = await out.copyPages(src, indices)
	for (const page of pages) {
		out.addPage(page)
	}
	return out.save({ useObjectStreams: true })
}

/** Phone photo / image → single-page PDF (embedded as JPEG or PNG). */
export async function imageBytesToPdf(
	input: Uint8Array,
	mime: string,
	fileName?: string
): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	const lower = mime.toLowerCase()
	const isPng = lower === "image/png" || Boolean(fileName && /\.png$/i.test(fileName))
	const image = isPng ? await pdf.embedPng(input) : await pdf.embedJpg(input)

	const maxW = PAGE_W - MARGIN * 2
	const maxH = PAGE_H - MARGIN * 2
	const scale = Math.min(maxW / image.width, maxH / image.height, 1)
	const drawW = image.width * scale
	const drawH = image.height * scale
	const page = pdf.addPage([PAGE_W, PAGE_H])
	page.drawImage(image, {
		x: (PAGE_W - drawW) / 2,
		y: (PAGE_H - drawH) / 2,
		width: drawW,
		height: drawH,
	})

	return pdf.save({ useObjectStreams: true })
}

/**
 * Run the Ver 1 AI Compression Agent on a temp upload file.
 * On `applied`, `outputPath` is a new temp file the caller must delete.
 */
export async function runAiCompressionAgent(args: {
	filePath: string
	mime: string
	originalName: string
	originalSizeBytes: number
	/** Upload purpose; `dm_attachment` keeps images as images (T-013). */
	purpose?: string
}): Promise<AiCompressionResult> {
	const originalBytes = args.originalSizeBytes
	const mime = args.mime

	if (originalBytes < AI_COMPRESSION_MIN_INPUT_BYTES) {
		return skipped(originalBytes, "below_min_size", mime)
	}
	if (keepsImagesAsImages(args.purpose) && isImageMime(mime, args.originalName)) {
		return skipped(originalBytes, "image_kept_for_purpose", mime)
	}

	try {
		const input = await readFile(args.filePath)

		if (isImageMime(mime, args.originalName)) {
			const pdfBytes = await imageBytesToPdf(input, mime, args.originalName)
			// Image → PDF is the phone-photo path; always prefer the PDF when produced.
			const written = await writeTempPdf(pdfBytes)
			return applied({
				originalBytes,
				finalBytes: written.size,
				mime: "application/pdf",
				outputPath: written.path,
				suggestedFileName: `${stemFromFileName(args.originalName)}.pdf`,
			})
		}

		// The bytes decide, not the name: an extension-less or octet-stream PDF is still a PDF.
		if (isPdfMime(mime, args.originalName) || bytesLookLikePdf(input.subarray(0, 1024))) {
			// Never compress or rebuild a PDF that is already signed (Dropbox Sign, DocuSign,
			// Adobe, …), on every purpose including `qs_original`: the original bytes are kept.
			if (pdfHasSignature(input)) return skipped(originalBytes, "signed_pdf", mime)
			const compressed = await compressPdfBytes(input)
			const savings = (originalBytes - compressed.byteLength) / originalBytes
			if (savings < AI_COMPRESSION_MIN_SAVINGS_RATIO) {
				return skipped(originalBytes, "insufficient_savings", mime)
			}
			const written = await writeTempPdf(compressed)
			return applied({
				originalBytes,
				finalBytes: written.size,
				mime: "application/pdf",
				outputPath: written.path,
				suggestedFileName: args.originalName.toLowerCase().endsWith(".pdf")
					? args.originalName
					: `${stemFromFileName(args.originalName)}.pdf`,
			})
		}

		return skipped(originalBytes, "unsupported_type", mime)
	} catch (error) {
		const reason = error instanceof Error ? error.message : "compression_failed"
		return {
			agent: AI_COMPRESSION_AGENT_NAME,
			version: AI_COMPRESSION_AGENT_VERSION,
			status: "failed",
			originalBytes,
			finalBytes: originalBytes,
			savedBytes: 0,
			reason,
			mime,
		}
	}
}

export async function safeUnlink(path: string | undefined): Promise<void> {
	if (!path) return
	try {
		await unlink(path)
	} catch {
		// ignore
	}
}
