"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import {
	downloadNotarizedPdfFromApiUrl,
	fetchNotarizedPdfBlob,
	getNotarizedPdfDocumentPassword,
	notarizedPdfOpenErrorMessage,
	notifyNotarizedPdfOpenFailure,
} from "@/features/appointments/lib/open-notarized-pdf"
import {
	PASSWORD_PROTECTED_PDF_PREVIEW_MESSAGE,
	pdfBlobLooksEncrypted,
} from "@/features/appointments/lib/pdf-encryption"
import {
	inspectPdfPageSize,
	type PdfPageSizeSummary,
} from "@/features/appointments/lib/pdf-page-size"
import { env } from "@/env"

import { applyZoomScrollAnchor, useDocumentZoomGestures } from "@repo/signing-ui"

import { PasswordUnlockedPdfPreview } from "./password-unlocked-pdf-preview"
import { PdfPreviewZoomControls, usePdfPreviewZoom } from "./pdf-preview-zoom-controls"

export type DocumentPreviewKycImage = {
	url: string
	contentType?: string
}

export type DocumentPreviewKycPanel = {
	/** Display name in the side panel header. */
	name: string
	governmentIdType: string | null
	front: DocumentPreviewKycImage | null
	back: DocumentPreviewKycImage | null
	loading?: boolean
	error?: boolean
	/** Copy when images are missing. */
	emptyMessage?: string
	/** Copy when the KYC query fails. */
	errorMessage?: string
	/** Fallback label under the name when governmentIdType is null. */
	idTypeFallback?: string
}

type DocumentPreviewSourceProps = {
	/** Original upload file id (cookie-auth `/v1/files/{id}`). Ignored when `pdfSourceUrl` is set. */
	fileObjectId?: string | null
	/**
	 * Alternate authenticated PDF URL (e.g. sealed notarized PDF meeting API).
	 * Fetched with credentials via {@link fetchNotarizedPdfBlob}.
	 */
	pdfSourceUrl?: string | null
	/** Download URL for sealed PDFs (usually the same path with `?download=1`). */
	downloadPdfSourceUrl?: string | null
	/** Filename used when downloading from `downloadPdfSourceUrl` / `pdfSourceUrl`. */
	downloadFilename?: string | null
	/**
	 * Open-password for sealed DocOnChain PDFs when the API header is unavailable.
	 * Prefer the `X-Qlegal-Document-Password` response header from the inline stream.
	 */
	documentPassword?: string | null
	displayName: string
	/** When null/undefined, PDF-only layout (no right panel). */
	kyc?: DocumentPreviewKycPanel | null
	/** Extra content shown at the top of the right panel (e.g. per-party signing status). */
	sidePanelExtra?: React.ReactNode
	/** Called after the uploaded PDF's page dimensions are inspected. */
	onPageSizeChange?: (summary: PdfPageSizeSummary | null) => void
}

export type DocumentPreviewWithKycPanelProps = DocumentPreviewSourceProps & {
	/**
	 * Native PDF viewer hash (Chrome/Edge), e.g. `#view=FitH` so a narrow pane does not
	 * open at 100% zoom with the page clipped.
	 */
	viewerHash?: string | null
	/** When false, skip loading and clear the preview. Defaults to true. */
	active?: boolean
	className?: string
}

type DocumentPreviewWithKycDialogProps = DocumentPreviewSourceProps & {
	open: boolean
	onOpenChange: (open: boolean) => void
	description: string
	/** Native PDF viewer hash forwarded to the panel (e.g. `#view=FitH`). */
	viewerHash?: string | null
}

export function meetingKycImageContentUrl(
	apiBase: string,
	meetingId: string,
	subject: "client" | "enp",
	side: "front" | "back"
): string {
	const base = apiBase.replace(/\/$/, "")
	const segment = subject === "client" ? "client-kyc-id" : "enp-kyc-id"
	return `${base}/v1/sessions/meetings/${encodeURIComponent(meetingId)}/${segment}/content?side=${side}`
}

function isMeetingKycContentUrl(url: string): boolean {
	try {
		const path = new URL(url, "http://localhost").pathname
		return /\/v1\/sessions\/meetings\/[^/]+\/(?:client|enp)-kyc-id\/content$/.test(path)
	} catch {
		return false
	}
}

async function fetchFileBlob(fileObjectId: string): Promise<Blob> {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${apiBase}/v1/files/${encodeURIComponent(fileObjectId)}`, {
		credentials: "include",
	})
	if (!res.ok) {
		let message = `Could not load document (${res.status})`
		try {
			const json = (await res.json()) as {
				error?: { message?: string }
				message?: string
			}
			const m = json?.error?.message ?? json?.message
			if (typeof m === "string" && m.trim()) message = m.trim()
		} catch {
			/* not JSON */
		}
		throw new Error(message)
	}
	return res.blob()
}

function KycIdFigure({ url, alt, caption }: { url: string; alt: string; caption: string }) {
	const credentialed = isMeetingKycContentUrl(url)
	const [src, setSrc] = React.useState<string | null>(credentialed ? null : url)
	const [failed, setFailed] = React.useState(false)

	React.useEffect(() => {
		if (!isMeetingKycContentUrl(url)) {
			setSrc(url)
			setFailed(false)
			return
		}

		let cancelled = false
		let blobUrl: string | null = null
		setSrc(null)
		setFailed(false)

		void fetch(url, { credentials: "include" })
			.then(async res => {
				if (!res.ok) throw new Error("Could not load the government ID.")
				const blob = await res.blob()
				const objectUrl = URL.createObjectURL(blob)
				if (cancelled) {
					URL.revokeObjectURL(objectUrl)
					return
				}
				blobUrl = objectUrl
				setSrc(objectUrl)
			})
			.catch(() => {
				if (!cancelled) setFailed(true)
			})

		return () => {
			cancelled = true
			if (blobUrl) URL.revokeObjectURL(blobUrl)
		}
	}, [url])

	return (
		<figure className="space-y-2">
			<figcaption className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
				{caption}
			</figcaption>
			{failed ? (
				<p className="text-muted-foreground text-sm">Could not load the government ID.</p>
			) : src ? (
				// eslint-disable-next-line @next/next/no-img-element -- blob or same-app image URL
				<img
					src={src}
					alt={alt}
					className="border-border bg-muted/40 w-full rounded-md border object-contain"
				/>
			) : (
				<div className="flex min-h-40 items-center justify-center">
					<Spinner className="size-6" />
				</div>
			)}
		</figure>
	)
}

async function downloadFile(fileObjectId: string, filename: string): Promise<void> {
	const blob = await fetchFileBlob(fileObjectId)
	const url = URL.createObjectURL(blob)
	const trimmed = filename.trim() || "document"
	const safe = trimmed.replace(/[^\w.\-]+/g, "_").slice(0, 200)
	const safeName = safe.toLowerCase().endsWith(".pdf") ? safe : `${safe}.pdf`
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = safeName
	anchor.rel = "noopener"
	document.body.appendChild(anchor)
	anchor.click()
	anchor.remove()
	URL.revokeObjectURL(url)
}

function resolvePdfViewerSrc(pdfUrl: string, viewerHash?: string | null): string {
	const hash = viewerHash?.trim()
	if (!hash) return pdfUrl
	return `${pdfUrl}${hash.startsWith("#") ? hash : `#${hash}`}`
}

function SealedPdfPasswordGate({
	knownPassword,
	onUnlock,
}: {
	knownPassword: string | null
	onUnlock: (password: string) => void
}) {
	const [password, setPassword] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)

	function submit(event: React.FormEvent) {
		event.preventDefault()
		const value = password.trim()
		if (!value) {
			setError("Enter the document password to open this sealed PDF.")
			return
		}
		setError(null)
		onUnlock(value)
	}

	return (
		<div className="flex h-full min-h-[50vh] items-center justify-center px-6">
			<form onSubmit={submit} className="w-full max-w-sm space-y-4">
				<div className="space-y-1.5 text-center">
					<p className="text-sm font-medium">Password required</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						This notarized PDF is password-protected. Enter the document password to preview it.
						Download still opens the encrypted file in your browser.
					</p>
				</div>
				<div className="space-y-2">
					<Label htmlFor="sealed-pdf-preview-password">Document password</Label>
					<Input
						id="sealed-pdf-preview-password"
						type="password"
						autoComplete="off"
						value={password}
						onChange={event => {
							setPassword(event.target.value)
							if (error) setError(null)
						}}
						placeholder="Enter password"
					/>
					{error ? (
						<p className="text-destructive text-xs" role="alert">
							{error}
						</p>
					) : null}
					{knownPassword ? (
						<p className="text-muted-foreground text-xs">
							Hint: the document password is also shown next to View / Download on this page.
						</p>
					) : null}
				</div>
				<Button type="submit" className="w-full">
					Unlock preview
				</Button>
			</form>
		</div>
	)
}

export function DocumentPreviewWithKycPanel({
	fileObjectId = null,
	pdfSourceUrl = null,
	downloadPdfSourceUrl = null,
	downloadFilename = null,
	documentPassword = null,
	displayName,
	kyc = null,
	sidePanelExtra = null,
	onPageSizeChange,
	viewerHash = null,
	active = true,
	className,
}: DocumentPreviewWithKycPanelProps) {
	const [pdfUrl, setPdfUrl] = React.useState<string | null>(null)
	const [encryptedBlob, setEncryptedBlob] = React.useState<Blob | null>(null)
	/** True when the fetched sealed PDF needs pdf.js unlock (has `/Encrypt`). */
	const [sealedNeedsPdfJsUnlock, setSealedNeedsPdfJsUnlock] = React.useState(false)
	const [knownPassword, setKnownPassword] = React.useState<string | null>(null)
	const [unlockPassword, setUnlockPassword] = React.useState<string | null>(null)
	const [pdfLoading, setPdfLoading] = React.useState(false)
	const [pdfError, setPdfError] = React.useState<string | null>(null)
	const [iframeZoom, setIframeZoom] = usePdfPreviewZoom(1)
	const iframeScrollRef = React.useRef<HTMLDivElement>(null)
	const iframeZoomRef = React.useRef(iframeZoom)

	React.useEffect(() => {
		iframeZoomRef.current = iframeZoom
	}, [iframeZoom])

	const handleIframeScaleChange = React.useCallback(
		(next: number, anchorClient?: { x: number; y: number }) => {
			const from = iframeZoomRef.current
			setIframeZoom(next)
			const scroll = iframeScrollRef.current
			if (!scroll || !anchorClient || Math.abs(next - from) < 1e-6) return
			requestAnimationFrame(() => {
				applyZoomScrollAnchor({
					container: scroll,
					fromScale: from,
					toScale: next,
					anchorClientX: anchorClient.x,
					anchorClientY: anchorClient.y,
				})
			})
		},
		[setIframeZoom]
	)

	useDocumentZoomGestures({
		containerRef: iframeScrollRef,
		scale: iframeZoom,
		onScaleChange: handleIframeScaleChange,
		enabled: Boolean(pdfUrl) && !pdfLoading && !pdfError && !encryptedBlob,
	})

	const showKyc = Boolean(kyc)
	const title = displayName.trim() || "Document"
	const notarizedUrl = pdfSourceUrl?.trim() || null
	const canLoadPdf = Boolean(notarizedUrl) || Boolean(fileObjectId)
	const loadKey = notarizedUrl ?? fileObjectId ?? null
	const propPassword = documentPassword?.trim() || null

	React.useEffect(() => {
		setIframeZoom(1)
	}, [loadKey, active, setIframeZoom])

	React.useEffect(() => {
		if (!active || !canLoadPdf) {
			setPdfUrl(prev => {
				if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev)
				return null
			})
			setEncryptedBlob(null)
			setSealedNeedsPdfJsUnlock(false)
			setKnownPassword(null)
			setUnlockPassword(null)
			setPdfError(null)
			setPdfLoading(false)
			onPageSizeChange?.(null)
			return
		}

		let cancelled = false
		let createdBlobUrl: string | null = null
		setPdfLoading(true)
		setPdfError(null)
		setEncryptedBlob(null)
		setSealedNeedsPdfJsUnlock(false)
		setKnownPassword(null)
		setUnlockPassword(null)
		onPageSizeChange?.(null)

		const load = notarizedUrl
			? fetchNotarizedPdfBlob(notarizedUrl, {
					bypassCache: true,
					maxAttempts: 1,
					timeoutMs: 45_000,
				})
			: fetchFileBlob(fileObjectId!)

		void load
			.then(async blob => {
				if (cancelled) return
				const password =
					(notarizedUrl
						? getNotarizedPdfDocumentPassword(notarizedUrl)?.trim() || propPassword
						: propPassword) || null
				const encrypted = await pdfBlobLooksEncrypted(blob)

				/**
				 * Sealed notarized View: require typing the open-password when the PDF is encrypted
				 * or we already know the document password. Fetch still happens first (blob is kept).
				 * - Encrypted → gate → pdf.js unlock
				 * - Password known but no `/Encrypt` → gate for UX, then iframe (do not risk pdf.js)
				 * - Neither → iframe so View never goes blank
				 */
				if (notarizedUrl && (encrypted || password)) {
					setEncryptedBlob(blob)
					setSealedNeedsPdfJsUnlock(encrypted)
					setKnownPassword(password)
					setUnlockPassword(null)
					onPageSizeChange?.(null)
					setPdfUrl(prev => {
						if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev)
						return null
					})
					return
				}

				if (encrypted) {
					onPageSizeChange?.(null)
					setPdfError(PASSWORD_PROTECTED_PDF_PREVIEW_MESSAGE)
					return
				}

				void inspectPdfPageSize(blob).then(size => {
					if (!cancelled) onPageSizeChange?.(size)
				})
				const url = URL.createObjectURL(blob)
				if (cancelled) {
					URL.revokeObjectURL(url)
					return
				}
				createdBlobUrl = url
				setEncryptedBlob(null)
				setSealedNeedsPdfJsUnlock(false)
				setKnownPassword(null)
				setUnlockPassword(null)
				setPdfUrl(prev => {
					if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev)
					return url
				})
			})
			.catch((e: unknown) => {
				if (cancelled) return
				const notarizedMessage = notarizedUrl ? notarizedPdfOpenErrorMessage(e) : null
				setPdfError(
					notarizedMessage || (e instanceof Error ? e.message : "Could not load document")
				)
			})
			.finally(() => {
				if (!cancelled) setPdfLoading(false)
			})

		return () => {
			cancelled = true
			if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl)
		}
	}, [active, canLoadPdf, loadKey, notarizedUrl, onPageSizeChange, fileObjectId, propPassword])

	function handleSealedPasswordUnlock(password: string) {
		if (sealedNeedsPdfJsUnlock) {
			setUnlockPassword(password)
			return
		}
		// Password typed for UX, but the stream is not encrypted — show the already-fetched blob.
		if (!encryptedBlob) return
		const blob = encryptedBlob
		const url = URL.createObjectURL(blob)
		setEncryptedBlob(null)
		setKnownPassword(null)
		setSealedNeedsPdfJsUnlock(false)
		setUnlockPassword(null)
		setPdfUrl(prev => {
			if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev)
			return url
		})
		void inspectPdfPageSize(blob).then(size => onPageSizeChange?.(size))
	}

	const hasKycImages = Boolean(kyc?.front?.url || kyc?.back?.url)
	const kycName = kyc?.name?.trim() || "Participant"
	const canDownload = Boolean(notarizedUrl) || Boolean(fileObjectId)

	async function handleDownload() {
		try {
			if (notarizedUrl) {
				const downloadUrl = downloadPdfSourceUrl?.trim() || notarizedUrl
				await downloadNotarizedPdfFromApiUrl(
					downloadUrl,
					downloadFilename?.trim() || `${title.replace(/\.pdf$/i, "")}-notarized.pdf`,
					{ bypassCache: true }
				)
				return
			}
			if (fileObjectId) {
				await downloadFile(fileObjectId, title)
			}
		} catch (e: unknown) {
			if (notarizedUrl) {
				notifyNotarizedPdfOpenFailure(e)
			} else {
				toast.error(e instanceof Error ? e.message : "Could not download document")
			}
		}
	}

	return (
		<div
			className={cn(
				"grid min-h-0 flex-1 overflow-hidden",
				showKyc ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,22rem)]" : "grid-cols-1",
				className
			)}
		>
			<div className="bg-muted/30 min-h-0 overflow-hidden border-b lg:border-r lg:border-b-0">
				{pdfLoading ? (
					<div className="flex h-full min-h-[50vh] items-center justify-center">
						<Spinner className="size-8" />
					</div>
				) : pdfError ? (
					<div className="text-muted-foreground flex h-full min-h-[50vh] items-center justify-center px-6 text-center text-sm">
						{pdfError}
					</div>
				) : encryptedBlob && unlockPassword && sealedNeedsPdfJsUnlock ? (
					<PasswordUnlockedPdfPreview
						blob={encryptedBlob}
						password={unlockPassword}
						title={title}
						onRetry={() => setUnlockPassword(null)}
					/>
				) : encryptedBlob ? (
					<SealedPdfPasswordGate
						knownPassword={knownPassword}
						onUnlock={handleSealedPasswordUnlock}
					/>
				) : pdfUrl ? (
					<div className="relative size-full min-h-[50vh] overflow-hidden">
						<div
							ref={iframeScrollRef}
							className="size-full overflow-auto overscroll-contain"
						>
							<div
								className="origin-top-left pb-16"
								style={{
									transform: `scale(${iframeZoom})`,
									width: `${100 / iframeZoom}%`,
									height: `${100 / iframeZoom}%`,
								}}
							>
								<iframe
									title={`Document preview: ${title}`}
									src={resolvePdfViewerSrc(pdfUrl, viewerHash)}
									className="size-full min-h-[50vh] border-0"
								/>
							</div>
						</div>
						<PdfPreviewZoomControls
							scale={iframeZoom}
							onScaleChange={next => handleIframeScaleChange(next)}
						/>
					</div>
				) : null}
			</div>

			{showKyc && kyc ? (
				<aside className="bg-background flex min-h-0 flex-col overflow-hidden">
					<div className="border-border shrink-0 space-y-1 border-b px-4 py-3">
						<p className="text-sm font-medium">{kycName}</p>
						<p className="text-muted-foreground text-xs">
							{kyc.governmentIdType?.trim() || kyc.idTypeFallback || "Government ID on file"}
						</p>
					</div>
					<div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
						{sidePanelExtra ? (
							<div className="border-border border-b pb-4">{sidePanelExtra}</div>
						) : null}
						{kyc.loading ? (
							<div className="flex min-h-40 items-center justify-center">
								<Spinner className="size-6" />
							</div>
						) : kyc.error ? (
							<p className="text-muted-foreground text-sm">
								{kyc.errorMessage ?? "Could not load the government ID."}
							</p>
						) : !hasKycImages ? (
							<p className="text-muted-foreground text-sm">
								{kyc.emptyMessage ?? "No KYC ID image is on file yet."}
							</p>
						) : (
							<>
								{kyc.front?.url ? (
									<KycIdFigure
										url={kyc.front.url}
										alt={`${kycName} government ID front`}
										caption="Front"
									/>
								) : null}
								{kyc.back?.url ? (
									<KycIdFigure
										url={kyc.back.url}
										alt={`${kycName} government ID back`}
										caption="Back"
									/>
								) : null}
							</>
						)}
					</div>
					{canDownload ? (
						<div className="border-border shrink-0 border-t px-4 py-3">
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="w-full"
								disabled={pdfLoading || Boolean(pdfError)}
								onClick={() => void handleDownload()}
							>
								Download PDF
							</Button>
						</div>
					) : null}
				</aside>
			) : null}
		</div>
	)
}

export function DocumentPreviewWithKycDialog({
	open,
	onOpenChange,
	displayName,
	description,
	...preview
}: DocumentPreviewWithKycDialogProps) {
	const title = displayName.trim() || "Document"
	const [pageSize, setPageSize] = React.useState<PdfPageSizeSummary | null>(null)

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[min(92vh,900px)] w-[min(96vw,80rem)] max-w-[min(96vw,80rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-none">
				<DialogHeader className="border-border shrink-0 border-b px-5 py-4 pr-14">
					<DialogTitle className="truncate pr-2">{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
					{pageSize ? (
						<p className="text-muted-foreground text-xs">
							Paper size: {pageSize.label} ({pageSize.dimensions}) · {pageSize.pageCount}{" "}
							{pageSize.pageCount === 1 ? "page" : "pages"}
						</p>
					) : null}
				</DialogHeader>
				<DocumentPreviewWithKycPanel
					{...preview}
					displayName={displayName}
					active={open}
					onPageSizeChange={setPageSize}
				/>
			</DialogContent>
		</Dialog>
	)
}
