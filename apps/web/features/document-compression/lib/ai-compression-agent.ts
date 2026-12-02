/**
 * AI Compression Agent (Ver 1) — client-side.
 * Marketing name for easy PDF bloat cleanup + phone-photo → compressed PDF.
 * Not a trained model; deterministic resize / re-encode / pdf-lib rewrite.
 *
 * A PDF that already carries a digital signature is never rewritten (`signed_pdf`): any re-save
 * would invalidate the signature it was uploaded with.
 */

import { pdfHasSignature } from "@repo/contracts"

export const AI_COMPRESSION_AGENT_NAME = "AI Compression Agent"
export const AI_COMPRESSION_AGENT_VERSION = "1.0.0"

const PAGE_W = 612
const PAGE_H = 792
const MARGIN = 54
/** Longest edge for phone photos before embedding. */
const MAX_IMAGE_EDGE = 2000
const JPEG_QUALITY = 0.72
const MIN_INPUT_BYTES = 80_000
const MIN_SAVINGS_RATIO = 0.05

export type AiCompressionClientReport = {
	agent: typeof AI_COMPRESSION_AGENT_NAME
	version: typeof AI_COMPRESSION_AGENT_VERSION
	status: "applied" | "skipped" | "failed"
	originalBytes: number
	finalBytes: number
	savedBytes: number
	reason?: string
}

function fileExtension(name: string): string {
	const dot = name.lastIndexOf(".")
	return dot === -1 ? "" : name.slice(dot).toLowerCase()
}

function stemFromFileName(name: string): string {
	return name.replace(/\.(pdf|docx|jpe?g|png)$/i, "") || "document"
}

function isPdfFile(file: File): boolean {
	const mime = file.type.toLowerCase()
	return mime === "application/pdf" || fileExtension(file.name) === ".pdf"
}

function isImageFile(file: File): boolean {
	const mime = file.type.toLowerCase()
	const ext = fileExtension(file.name)
	return (
		mime === "image/jpeg" ||
		mime === "image/jpg" ||
		mime === "image/png" ||
		ext === ".jpg" ||
		ext === ".jpeg" ||
		ext === ".png"
	)
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatCompressionToast(
	report: AiCompressionClientReport,
	fileName: string
): string {
	if (report.status !== "applied" || report.savedBytes <= 0) {
		return `Added ${fileName}`
	}
	return `${AI_COMPRESSION_AGENT_NAME} optimized ${fileName}: ${formatBytes(report.originalBytes)} → ${formatBytes(report.finalBytes)}`
}

async function resizeImageToJpeg(file: File): Promise<{
	bytes: Uint8Array
	width: number
	height: number
}> {
	const bitmap = await createImageBitmap(file)
	try {
		const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height))
		const width = Math.max(1, Math.round(bitmap.width * scale))
		const height = Math.max(1, Math.round(bitmap.height * scale))
		const canvas = document.createElement("canvas")
		canvas.width = width
		canvas.height = height
		const ctx = canvas.getContext("2d")
		if (!ctx) throw new Error("Could not prepare image canvas")
		ctx.drawImage(bitmap, 0, 0, width, height)
		const blob = await new Promise<Blob>((resolve, reject) => {
			canvas.toBlob(
				b => (b ? resolve(b) : reject(new Error("Could not encode image"))),
				"image/jpeg",
				JPEG_QUALITY
			)
		})
		return {
			bytes: new Uint8Array(await blob.arrayBuffer()),
			width,
			height,
		}
	} finally {
		bitmap.close()
	}
}

async function jpegBytesToPdfFile(
	jpeg: Uint8Array,
	width: number,
	height: number,
	fileName: string
): Promise<File> {
	const { PDFDocument } = await import("pdf-lib")
	const pdf = await PDFDocument.create()
	const image = await pdf.embedJpg(jpeg)
	const maxW = PAGE_W - MARGIN * 2
	const maxH = PAGE_H - MARGIN * 2
	const scale = Math.min(maxW / width, maxH / height, 1)
	const drawW = width * scale
	const drawH = height * scale
	const page = pdf.addPage([PAGE_W, PAGE_H])
	page.drawImage(image, {
		x: (PAGE_W - drawW) / 2,
		y: (PAGE_H - drawH) / 2,
		width: drawW,
		height: drawH,
	})
	const out = await pdf.save({ useObjectStreams: true })
	return new File([new Uint8Array(out)], `${stemFromFileName(fileName)}.pdf`, {
		type: "application/pdf",
		lastModified: Date.now(),
	})
}

async function compressPdfFile(file: File): Promise<File> {
	const { PDFDocument } = await import("pdf-lib")
	const input = new Uint8Array(await file.arrayBuffer())
	const src = await PDFDocument.load(input, {
		ignoreEncryption: true,
		updateMetadata: false,
	})
	const out = await PDFDocument.create()
	const pages = await out.copyPages(src, src.getPageIndices())
	for (const page of pages) out.addPage(page)
	const bytes = await out.save({ useObjectStreams: true })
	return new File(
		[new Uint8Array(bytes)],
		file.name.toLowerCase().endsWith(".pdf") ? file.name : `${stemFromFileName(file.name)}.pdf`,
		{
			type: "application/pdf",
			lastModified: Date.now(),
		}
	)
}

/**
 * Optimize a PDF (or image→PDF) before upload.
 * Safe to call after `ensureMeetingDocumentPdf` — images should already be PDF,
 * but raw images are still handled for camera / direct picks.
 */
export async function runAiCompressionAgentClient(
	file: File
): Promise<{ file: File; report: AiCompressionClientReport }> {
	const originalBytes = file.size

	const baseReport = {
		agent: AI_COMPRESSION_AGENT_NAME,
		version: AI_COMPRESSION_AGENT_VERSION,
		originalBytes,
	} as const

	if (originalBytes < MIN_INPUT_BYTES) {
		return {
			file,
			report: {
				...baseReport,
				status: "skipped",
				finalBytes: originalBytes,
				savedBytes: 0,
				reason: "below_min_size",
			},
		}
	}

	try {
		let optimized: File

		if (isImageFile(file)) {
			const jpeg = await resizeImageToJpeg(file)
			optimized = await jpegBytesToPdfFile(jpeg.bytes, jpeg.width, jpeg.height, file.name)
			// Image → PDF is always the desired output (phone photo path). Prefer it
			// whenever the PDF is not larger than the source photo.
			if (optimized.size <= originalBytes) {
				return {
					file: optimized,
					report: {
						...baseReport,
						status: "applied",
						finalBytes: optimized.size,
						savedBytes: Math.max(0, originalBytes - optimized.size),
					},
				}
			}
			return {
				file: optimized,
				report: {
					...baseReport,
					status: "applied",
					finalBytes: optimized.size,
					savedBytes: 0,
					reason: "converted_image_to_pdf",
				},
			}
		} else if (isPdfFile(file)) {
			if (pdfHasSignature(new Uint8Array(await file.arrayBuffer()))) {
				return {
					file,
					report: {
						...baseReport,
						status: "skipped",
						finalBytes: originalBytes,
						savedBytes: 0,
						reason: "signed_pdf",
					},
				}
			}
			optimized = await compressPdfFile(file)
		} else {
			return {
				file,
				report: {
					...baseReport,
					status: "skipped",
					finalBytes: originalBytes,
					savedBytes: 0,
					reason: "unsupported_type",
				},
			}
		}

		const savings = (originalBytes - optimized.size) / originalBytes
		if (optimized.size >= originalBytes || savings < MIN_SAVINGS_RATIO) {
			return {
				file,
				report: {
					...baseReport,
					status: "skipped",
					finalBytes: originalBytes,
					savedBytes: 0,
					reason: "insufficient_savings",
				},
			}
		}

		return {
			file: optimized,
			report: {
				...baseReport,
				status: "applied",
				finalBytes: optimized.size,
				savedBytes: originalBytes - optimized.size,
			},
		}
	} catch {
		return {
			file,
			report: {
				...baseReport,
				status: "failed",
				finalBytes: originalBytes,
				savedBytes: 0,
				reason: "compression_failed",
			},
		}
	}
}
