"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"
import {
	CheckmarkCircle02Icon,
	File02Icon,
	InformationCircleIcon,
	Key01Icon,
	Shield01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentHashLegacyVerified } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { ScrollablePdfPreview } from "@/core/components/scrollable-pdf-preview"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Separator } from "@/core/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"

import {
	getCertificateOfCompletionUrl,
	verifyDocumentByCode,
	type VerifyDocumentResponse,
} from "../lib/verify-document-api"
import { QsignLegacyHashVerification } from "../qsign/components/qsign-legacy-hash-verification"
import { lookupDocumentByHash } from "../qsign/lib/document-verification-client"
import { sha256HexOfFile } from "../qsign/lib/file-sha256"

const MAX_PDF_MB = 20

const UPLOAD_NOT_FOUND_MESSAGE =
	"No sealed document matches this file. It may have been altered, re-saved or printed, or not sealed on this platform. Enter the QS code printed in the footer instead."

/**
 * QuickSign seals print `QS-XXXXX-XXXXX`; those live on our own verify page. Matches the
 * prefixed 12-symbol form only, like the backend normalizer. Any other code is checked
 * as a legacy DocOnChain record.
 */
function qsignVerifyRoute(raw: string, via: "entry" | "upload"): Route | null {
	const cleaned = raw.toUpperCase().replace(/[^0-9A-Z]/g, "")
	if (cleaned.length !== 12 || !cleaned.startsWith("QS")) return null
	return `/verify/document/${encodeURIComponent(raw.trim())}?via=${via}` as Route
}

/** What the Upload PDF tab found when the file's fingerprint did not open a QS record. */
type UploadOutcome =
	| { kind: "legacy"; result: DocumentHashLegacyVerified }
	| { kind: "not_found"; verificationSessionId: string }

export function VerifyDocumentContent() {
	const searchParams = useSearchParams()
	const router = useRouter()
	const [code, setCode] = React.useState(() => searchParams.get("code") ?? "")
	const [actNumber, setActNumber] = React.useState(() => searchParams.get("actNumber") ?? "")
	const [file, setFile] = React.useState<File | null>(null)
	const [loading, setLoading] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	/** Legacy DocOnChain answer for a non-QS code (code tab only). */
	const [result, setResult] = React.useState<VerifyDocumentResponse | null>(null)
	const [upload, setUpload] = React.useState<UploadOutcome | null>(null)
	const [certificateOpen, setCertificateOpen] = React.useState(false)
	const codeFromUrl = searchParams.get("code")?.trim()
	const [tab, setTab] = React.useState<"code" | "upload">(() => (codeFromUrl ? "code" : "upload"))

	React.useEffect(() => {
		const fromUrlCode = searchParams.get("code")
		const fromUrlAct = searchParams.get("actNumber")
		if (fromUrlCode) setCode(fromUrlCode)
		if (fromUrlAct) setActNumber(fromUrlAct)
		if (fromUrlCode?.trim()) setTab("code")
	}, [searchParams])

	async function runVerify(mode: "code" | "upload") {
		setError(null)
		setResult(null)
		setUpload(null)
		setCertificateOpen(false)
		setLoading(true)
		try {
			if (mode === "code") {
				if (!code.trim()) {
					setError("Enter the document code from the notarized PDF or QR.")
					return
				}
				const qsignRoute = qsignVerifyRoute(code, "entry")
				if (qsignRoute) {
					router.push(qsignRoute)
					return
				}
				const data = await verifyDocumentByCode({
					code: code.trim(),
					actNumber: actNumber.trim() || undefined,
				})
				setResult(data)
			} else {
				if (!file) {
					setError("Choose a PDF file to upload.")
					return
				}
				if (file.size > MAX_PDF_MB * 1024 * 1024) {
					setError(`PDF must be ${MAX_PDF_MB} MB or smaller.`)
					return
				}
				// Only the fingerprint leaves the device; the PDF is never parsed, so a
				// password-protected file needs no password.
				const sha256 = await sha256HexOfFile(file)
				if (!sha256) {
					setError(
						"This browser cannot fingerprint the file here. Use a current browser over HTTPS, or enter the QS code printed in the footer instead."
					)
					return
				}
				const found = await lookupDocumentByHash(sha256)
				if (found.status === "matched") {
					const route = qsignVerifyRoute(found.verificationCode, "upload")
					if (route) {
						router.push(route)
						return
					}
					setError(UPLOAD_NOT_FOUND_MESSAGE)
				} else if (found.status === "legacy_verified") {
					setUpload({ kind: "legacy", result: found })
				} else {
					setUpload({ kind: "not_found", verificationSessionId: found.verificationSessionId })
				}
			}
		} catch (e) {
			setError(e instanceof Error ? e.message : "Verification failed.")
		} finally {
			setLoading(false)
		}
	}

	return (
		<div className="mx-auto max-w-2xl space-y-6">
			<div className="space-y-3 text-center">
				<p className="text-primary bg-primary/10 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase">
					<HugeiconsIcon icon={Shield01Icon} className="size-3.5" strokeWidth={2} aria-hidden />
					Public verification
				</p>
				<h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Verify Notarized Document</h1>
				<p className="text-muted-foreground text-base">
					Check whether a notarized PDF from {brand.name} is authentic and unchanged.
				</p>
				<p className="text-muted-foreground mx-auto max-w-xl text-sm">
					Use the <strong>document code</strong> from the sealed PDF or QR. If you do not have the
					code, you can upload the notarized PDF instead (password-protected files work without the
					password). You can also find the code in your{" "}
					<a href="/registry" className="underline underline-offset-2">
						Notarial Book
					</a>{" "}
					entry (expand a row).
				</p>
				<p className="text-muted-foreground text-sm">
					<a href="/verify" className="underline underline-offset-2">
						Need to verify an ENP certificate?
					</a>{" "}
					Use the certificate verifier.
				</p>
			</div>

			<Card className="border-border/80 rounded-2xl shadow-sm">
				<CardHeader>
					<CardTitle className="text-lg">Document verification</CardTitle>
					<CardDescription className="text-sm">
						Upload the notarized PDF (max {MAX_PDF_MB} MB), or switch to document code if you have
						the code from the sealed PDF or QR.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Tabs value={tab} onValueChange={v => setTab(v as "code" | "upload")}>
						<TabsList className="bg-muted/70 grid h-12 w-full grid-cols-2 rounded-xl p-1">
							<TabsTrigger value="upload" className="gap-2 rounded-lg text-sm">
								<HugeiconsIcon icon={File02Icon} className="size-4" strokeWidth={2} aria-hidden />
								Upload PDF
							</TabsTrigger>
							<TabsTrigger value="code" className="gap-2 rounded-lg text-sm">
								<HugeiconsIcon icon={Key01Icon} className="size-4" strokeWidth={2} aria-hidden />
								Document code
							</TabsTrigger>
						</TabsList>

						<TabsContent value="upload" className="mt-4 space-y-3">
							<div className="space-y-2">
								<Label htmlFor="pdf-file">Notarized PDF</Label>
								<div className="bg-muted/35 rounded-xl border border-dashed p-3">
									<Input
										id="pdf-file"
										type="file"
										accept="application/pdf,.pdf"
										onChange={e => setFile(e.target.files?.[0] ?? null)}
									/>
									<p className="text-muted-foreground mt-2 text-xs">
										PDF only, up to {MAX_PDF_MB}MB. Use the file exactly as you received or
										downloaded it.
									</p>
								</div>
							</div>
							<Button
								type="button"
								className="h-11 w-full"
								disabled={loading}
								onClick={() => void runVerify("upload")}
							>
								{loading ? "Verifying…" : "Verify PDF"}
							</Button>
						</TabsContent>

						<TabsContent value="code" className="mt-4 space-y-3">
							<div className="space-y-2">
								<Label htmlFor="doc-code">Document code</Label>
								<Input
									id="doc-code"
									placeholder="QS-XXXXX-XXXXX"
									value={code}
									onChange={e => setCode(e.target.value)}
									autoComplete="off"
								/>
								<p className="text-muted-foreground text-xs">
									Use the QS code printed in the document footer or embedded in the QR. Older codes
									from DocOnChain are checked as legacy records.
								</p>
							</div>
							<div className="space-y-2">
								<Label htmlFor="act-number">Act number (optional, legacy codes)</Label>
								<Input
									id="act-number"
									placeholder="Registry act number"
									value={actNumber}
									onChange={e => setActNumber(e.target.value)}
									autoComplete="off"
								/>
							</div>
							<Button
								type="button"
								className="h-11 w-full"
								disabled={loading}
								onClick={() => void runVerify("code")}
							>
								{loading ? "Verifying…" : "Verify by code"}
							</Button>
						</TabsContent>
					</Tabs>

					<div className="bg-muted/35 mt-4 rounded-lg border px-3 py-2">
						<p className="text-muted-foreground flex items-start gap-2 text-xs">
							<HugeiconsIcon
								icon={InformationCircleIcon}
								className="mt-0.5 size-3.5 shrink-0"
								strokeWidth={2}
								aria-hidden
							/>
							If the code fails, retry using PDF upload.
						</p>
					</div>
				</CardContent>
			</Card>

			{error ? (
				<Alert variant="destructive">
					<AlertTitle>Verification error</AlertTitle>
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			) : null}

			{upload?.kind === "legacy" ? <QsignLegacyHashVerification result={upload.result} /> : null}

			{upload?.kind === "not_found" ? (
				<Alert variant="destructive">
					<AlertTitle>Not verified</AlertTitle>
					<AlertDescription>
						<p>{UPLOAD_NOT_FOUND_MESSAGE}</p>
						<p className="mt-1 font-mono text-xs">
							Verification session {upload.verificationSessionId}
						</p>
					</AlertDescription>
				</Alert>
			) : null}

			{result ? (
				<LegacyDoconchainResult
					result={result}
					onOpenCertificate={() => setCertificateOpen(true)}
				/>
			) : null}

			<p className="text-muted-foreground text-center text-xs">
				Verification checks the document against Notario.PH sealed records. Your PDF stays on your
				device; only its SHA-256 fingerprint is checked. Lookups are rate-limited per IP.
			</p>

			{result?.isValid && result.certificateAccessKey && result.hasCertificateOfCompletion ? (
				<Dialog open={certificateOpen} onOpenChange={setCertificateOpen}>
					<DialogContent className="flex max-h-[90vh] max-w-3xl flex-col gap-0 p-0 sm:max-w-4xl">
						<DialogHeader className="border-b px-4 py-3">
							<DialogTitle className="text-sm">
								Certificate of Completion (Legacy record, DocOnChain)
							</DialogTitle>
							<DialogDescription className="text-xs">
								DocOnChain&apos;s certificate of completion is the transaction audit trail for this
								legacy notarization, including signature timestamps, authentication key, and
								recipient activity.
							</DialogDescription>
						</DialogHeader>
						<div className="min-h-0 flex-1 p-2">
							<ScrollablePdfPreview
								title="Certificate of Completion"
								src={getCertificateOfCompletionUrl(result.certificateAccessKey)}
								className="bg-muted h-[min(70vh,720px)] w-full rounded-md border"
							/>
						</div>
						<div className="flex justify-end gap-2 border-t px-4 py-3">
							<a
								href={getCertificateOfCompletionUrl(result.certificateAccessKey, {
									download: true,
								})}
								download="certificate-of-completion.pdf"
								className={buttonVariants({ variant: "outline" })}
							>
								Download PDF
							</a>
							<Button type="button" onClick={() => setCertificateOpen(false)}>
								Close
							</Button>
						</div>
					</DialogContent>
				</Dialog>
			) : null}
		</div>
	)
}

/**
 * A non-QS code checked against DocOnChain (documents notarized before QuickSign seals).
 * Kept only for those legacy records; uploads never reach DocOnChain.
 */
function LegacyDoconchainResult({
	result,
	onOpenCertificate,
}: {
	result: VerifyDocumentResponse
	onOpenCertificate: () => void
}) {
	if (!result.isValid) {
		return (
			<Alert variant="destructive">
				<AlertTitle>Not verified (Legacy record, DocOnChain)</AlertTitle>
				<AlertDescription>
					{result.reason ??
						result.message ??
						"This code could not be verified as a legacy notarized record. For documents sealed on this platform, enter the QS code printed in the footer, or upload the PDF."}
				</AlertDescription>
			</Alert>
		)
	}
	return (
		<Card className="rounded-2xl border-emerald-200/70 shadow-sm">
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-base">
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						className="size-5 text-emerald-600"
						strokeWidth={2}
						aria-hidden
					/>
					Document verified
					<Badge>Authentic</Badge>
				</CardTitle>
				<CardDescription>Legacy record (DocOnChain)</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3 text-sm">
				<p className="text-muted-foreground">{result.message}</p>
				<div className="grid gap-3">
					{result.documentCode ? (
						<>
							<div className="flex justify-between gap-4">
								<span className="text-muted-foreground shrink-0">Document code</span>
								<span className="text-right font-mono">{result.documentCode}</span>
							</div>
							<Separator />
						</>
					) : null}
					{result.actNumber ? (
						<>
							<div className="flex justify-between gap-4">
								<span className="text-muted-foreground">Act number</span>
								<span className="font-mono">{result.actNumber}</span>
							</div>
							<Separator />
						</>
					) : null}
					{result.title ? (
						<>
							<div className="flex justify-between gap-4">
								<span className="text-muted-foreground">Title</span>
								<span className="text-right">{result.title}</span>
							</div>
							<Separator />
						</>
					) : null}
					{result.enpName ? (
						<>
							<div className="flex justify-between gap-4">
								<span className="text-muted-foreground">Notary</span>
								<span className="text-right font-medium">{result.enpName}</span>
							</div>
							<Separator />
						</>
					) : null}
					<div className="flex justify-between gap-4">
						<span className="text-muted-foreground">Verified at</span>
						<span>{new Date(result.verifiedAt).toLocaleString()}</span>
					</div>
				</div>
				{result.doconchainDetails ? (
					<div className="space-y-3 border-t pt-3">
						<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							DocOnChain details
						</p>
						{result.doconchainDetails.documentName ? (
							<div className="flex justify-between gap-4 text-sm">
								<span className="text-muted-foreground shrink-0">Document</span>
								<span className="text-right">{result.doconchainDetails.documentName}</span>
							</div>
						) : null}
						{result.doconchainDetails.projectName ? (
							<div className="flex justify-between gap-4 text-sm">
								<span className="text-muted-foreground shrink-0">Project</span>
								<span className="text-right">{result.doconchainDetails.projectName}</span>
							</div>
						) : null}
						{result.doconchainDetails.projectReferenceNumber ? (
							<div className="flex justify-between gap-4 text-sm">
								<span className="text-muted-foreground shrink-0">Reference</span>
								<span className="text-right font-mono">
									{result.doconchainDetails.projectReferenceNumber}
								</span>
							</div>
						) : null}
						{result.doconchainDetails.verificationDate ? (
							<div className="flex justify-between gap-4 text-sm">
								<span className="text-muted-foreground shrink-0">DocOnChain verified</span>
								<span className="text-right">
									{new Date(result.doconchainDetails.verificationDate).toLocaleString()}
								</span>
							</div>
						) : null}
						{result.doconchainDetails.signers.length > 0 ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-xs">Signers</p>
								<ul className="space-y-2 text-sm">
									{result.doconchainDetails.signers.map(signer => (
										<li
											key={`${signer.email}-${signer.signedAt ?? ""}`}
											className="rounded-md border px-3 py-2"
										>
											<p className="font-medium">{signer.name}</p>
											<p className="text-muted-foreground text-xs">{signer.email}</p>
											<p className="text-muted-foreground mt-1 text-xs">
												{signer.status}
												{signer.signedAt ? ` · ${new Date(signer.signedAt).toLocaleString()}` : ""}
											</p>
										</li>
									))}
								</ul>
							</div>
						) : null}
					</div>
				) : null}
				{result.hasCertificateOfCompletion && result.certificateAccessKey ? (
					<div className="flex flex-col gap-2 pt-2 sm:flex-row">
						<Button type="button" variant="default" className="flex-1" onClick={onOpenCertificate}>
							View Certificate of Completion
						</Button>
						<a
							href={getCertificateOfCompletionUrl(result.certificateAccessKey, {
								download: true,
							})}
							download="certificate-of-completion.pdf"
							className={cn(buttonVariants({ variant: "outline" }), "flex-1")}
						>
							Download certificate
						</a>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}
