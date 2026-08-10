import { toast } from "sonner"

import { env } from "@/env"

const DEFAULT_CERTIFICATE_S3_BASE = "https://qlearn-lms.s3.amazonaws.com/certificates"

/** Collapse spacing so `QLRN - 2026 - ABC` matches `QLRN-2026-ABC` for S3 keys and validation. */
export function normalizeQlearnCertificateNumber(certificateNumber: string): string {
	return certificateNumber.replace(/\s+/g, "").toUpperCase()
}

/** QLearn-issued certificate numbers use this prefix (e.g. QLRN-2026-FBBAA7DB). */
export function isQlearnCertificateId(certificateId?: string | null): boolean {
	if (!certificateId?.trim()) return false
	return normalizeQlearnCertificateNumber(certificateId).startsWith("QLRN-")
}

/** Infer QLearn S3 PDF URL from a stored certificate number when the API omits pdfUrl. */
export function inferQlearnCertificatePdfUrl(
	certificateNumber: string | null | undefined
): string | undefined {
	if (!certificateNumber?.trim()) return undefined
	const id = normalizeQlearnCertificateNumber(certificateNumber)
	if (!id.startsWith("QLRN-")) return undefined
	return `${DEFAULT_CERTIFICATE_S3_BASE}/${encodeURIComponent(id)}.pdf`
}

/** True when qLegal invented the id locally — not from QLearn certificates/query. */
export function isLocallyGeneratedCertificateId(certificateId?: string | null): boolean {
	if (!certificateId?.trim()) return false
	const id = certificateId.trim().toUpperCase()
	return id.startsWith("QL-ENP-") || id.startsWith("QL-LMS-")
}

/** True when the QLearn certificate proxy download should be offered. */
export function isLmsCertificateDownloadAvailable(certificateId?: string | null): boolean {
	return isQlearnCertificateId(certificateId)
}

function parseDownloadErrorMessage(json: unknown, fallback: string): string {
	if (!json || typeof json !== "object") return fallback
	const body = json as Record<string, unknown>
	if (typeof body.message === "string" && body.message.trim()) return body.message.trim()
	const nested = body.error
	if (nested && typeof nested === "object") {
		const message = (nested as Record<string, unknown>).message
		if (typeof message === "string" && message.trim()) return message.trim()
	}
	return fallback
}

async function blobLooksLikePdf(blob: Blob): Promise<boolean> {
	const bytes = new Uint8Array(await blob.slice(0, 1024).arrayBuffer())
	let prefix = ""
	for (let i = 0; i < bytes.length; i++) {
		prefix += String.fromCharCode(bytes[i]!)
	}
	return prefix.includes("%PDF-")
}

/** QLearn per-cert detail URLs (`/student/certificates/crt_…`) 404 — use the list page. */
export function resolveQlearnStudentCertificateViewUrl(url?: string | null): string {
	const listUrl = "https://qlearn.quanbyit.com/student/certificates"
	const raw = url?.trim()
	if (!raw) return listUrl
	try {
		const parsed = new URL(raw)
		if (/\/student\/certificates\/[^/?#]+/i.test(parsed.pathname)) return listUrl
		return raw
	} catch {
		return listUrl
	}
}

export function lmsCertificateDownloadHref(asAttachment = true): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const path = `${base}/v1/integration/lms/training/certificate/download`
	return asAttachment ? `${path}?download=1` : path
}

/** Admin session proxy — streams another ENP's QLearn certificate PDF by user id. */
export function adminLmsCertificateDownloadHref(userId: string, asAttachment = true): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const path = `${base}/v1/integration/lms/training/certificate/admin/${encodeURIComponent(userId)}/download`
	return asAttachment ? `${path}?download=1` : path
}

/**
 * QLearn-hosted PDF URL (S3). Useful for server-side fetch / new-tab open.
 * Browser `fetch()` cannot rely on these — qlearn-lms S3 CORS preflight allows GET,
 * but GET responses omit Access-Control-Allow-Origin, so JS cannot read the body.
 */
export function isDirectQlearnCertificatePdfUrl(url: string | null | undefined): boolean {
	if (!url?.trim()) return false
	try {
		const parsed = new URL(url.trim())
		if (!parsed.protocol.startsWith("http")) return false
		if (parsed.pathname.toLowerCase().endsWith(".pdf")) return true
		return (
			parsed.hostname.includes("amazonaws.com") &&
			parsed.hostname.includes("s3") &&
			parsed.pathname.includes("/certificates/")
		)
	} catch {
		return false
	}
}

/**
 * Load certificate PDF bytes via a qLegal session proxy URL.
 * The backend fetches S3 / QLearn integration download (no browser CORS).
 */
export async function fetchCertificatePdfViaProxy(
	proxyHref: string
): Promise<{ blob: Blob; filename: string }> {
	let res: Response
	try {
		res = await fetch(proxyHref, { credentials: "include" })
	} catch {
		throw new Error(
			"Could not reach the certificate service. Check your connection, then click Refresh and try again."
		)
	}

	if (!res.ok) {
		let message = `Download failed (${res.status})`
		try {
			message = parseDownloadErrorMessage(await res.json(), message)
		} catch {
			const text = await res.text().catch(() => "")
			if (text.trim()) message = text.trim().slice(0, 240)
		}
		if (res.status === 404) {
			throw new Error(
				"Certificate PDF is not ready yet. Finish the Final Quiz on QLearn, wait a minute, then click Refresh."
			)
		}
		if (res.status === 403) {
			throw new Error("You do not have permission to view this certificate.")
		}
		if (
			res.status === 502 ||
			/not on QLearn storage|not return a valid certificate PDF|qlearn-cert\.png/i.test(message)
		) {
			throw new Error(
				"Certificate PDF is not available from QLearn yet. Open it on QLearn (Student → Certificates), or wait a minute and click Refresh."
			)
		}
		throw new Error(message)
	}

	const blob = await res.blob()
	if (blob.size < 256) {
		throw new Error("Certificate file is empty or not ready yet.")
	}

	if (!(await blobLooksLikePdf(blob))) {
		throw new Error(
			"QLearn certificate PDF is not ready yet. Finish the Final Quiz on QLearn, wait a minute, then click Refresh."
		)
	}

	const disposition = res.headers.get("content-disposition") ?? ""
	const match = /filename="?([^";]+)"?/i.exec(disposition)
	const filename = match?.[1] ?? "qlearn-certificate.pdf"
	return { blob, filename }
}

/**
 * Load certificate PDF bytes via the qLegal session proxy.
 * The backend fetches S3 / QLearn integration download (no browser CORS).
 * `directPdfUrl` is accepted for call-site compatibility but is not fetched in-browser.
 * Pass `proxyHref` to fetch another user's certificate (admin) or a stored file URL.
 */
export async function fetchLmsCertificatePdf(
	_directPdfUrl?: string | null,
	options?: { proxyHref?: string | null }
): Promise<{ blob: Blob; filename: string }> {
	const url = options?.proxyHref?.trim() || lmsCertificateDownloadHref(true)
	return fetchCertificatePdfViaProxy(url)
}

/** Download QLearn certificate PDF through the qLegal session proxy. */
export async function downloadLmsCertificate(
	directPdfUrl?: string | null,
	options?: { proxyHref?: string | null }
): Promise<void> {
	try {
		const { blob, filename } = await fetchLmsCertificatePdf(directPdfUrl, options)
		const blobUrl = URL.createObjectURL(blob)
		const anchor = document.createElement("a")
		anchor.href = blobUrl
		anchor.download = filename
		anchor.rel = "noopener"
		document.body.appendChild(anchor)
		anchor.click()
		anchor.remove()
		URL.revokeObjectURL(blobUrl)
		toast.success("Certificate downloaded")
	} catch (e) {
		toast.error(e instanceof Error ? e.message : "Could not download certificate")
	}
}
