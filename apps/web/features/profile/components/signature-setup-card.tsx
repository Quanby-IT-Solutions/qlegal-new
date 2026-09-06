"use client"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import {
	useInvalidateSignatureQueries,
	useMySignatureAndInitialQuery,
	useSignatureSetupIframeQuery,
} from "@/features/profile/api/signature-setup.hooks"

function errorMessage(err: unknown): string {
	if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
		return err.message
	}
	return "Could not load signature setup. Try again."
}

function MarkPreview({
	label,
	imageDataUrl,
	imageUrl,
	text,
}: {
	label: string
	imageDataUrl?: string | null
	imageUrl?: string | null
	text?: string | null
}) {
	const src = imageDataUrl?.startsWith("data:image/")
		? imageDataUrl
		: imageUrl?.startsWith("http")
			? imageUrl
			: null

	return (
		<div className="bg-muted/20 flex min-h-24 flex-col gap-2 rounded-lg border p-3">
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
			{src ? (
				// eslint-disable-next-line @next/next/no-img-element -- DocOnChain data URLs / CDN marks
				<img src={src} alt={label} className="mx-auto max-h-20 w-auto object-contain" />
			) : text ? (
				<p className="font-serif text-2xl italic">{text}</p>
			) : (
				<p className="text-muted-foreground text-sm">Not set yet</p>
			)}
		</div>
	)
}

export function SignatureSetupCard({ className }: { className?: string }) {
	const iframeQ = useSignatureSetupIframeQuery()
	const marksQ = useMySignatureAndInitialQuery()
	const invalidateSignatures = useInvalidateSignatureQueries()
	const iframeUrl = iframeQ.data?.iframeUrl ?? null
	const showSkeleton = iframeQ.isPending || (iframeQ.isFetching && !iframeUrl)
	const marks = marksQ.data

	const refreshAll = () => {
		invalidateSignatures()
		void iframeQ.refetch()
		void marksQ.refetch()
	}

	return (
		<Card
			id="profile-signature-setup"
			className={cn("border-border/80 scroll-mt-24 overflow-hidden shadow-sm", className)}
		>
			<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
				<div className="min-w-0 space-y-1.5">
					<CardTitle className="text-base">Signature & initials</CardTitle>
					<CardDescription className="max-w-prose leading-relaxed">
						Draw, type, or upload the signature and initials DocOnChain uses when you sign
						documents. Saved marks are used on the notarial book.
					</CardDescription>
				</div>
				{iframeUrl || iframeQ.isError ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="shrink-0"
						onClick={refreshAll}
						disabled={iframeQ.isFetching || marksQ.isFetching}
					>
						{iframeQ.isFetching || marksQ.isFetching ? "Refreshing…" : "Refresh"}
					</Button>
				) : null}
			</CardHeader>
			<CardContent className="space-y-4 pt-0">
				{marksQ.isPending ? (
					<div className="grid gap-3 sm:grid-cols-2">
						<Skeleton className="h-28 w-full rounded-lg" />
						<Skeleton className="h-28 w-full rounded-lg" />
					</div>
				) : marks?.hasSignature || marks?.initial ? (
					<div className="grid gap-3 sm:grid-cols-2">
						<MarkPreview
							label="Signature"
							imageDataUrl={marks.signature?.imageDataUrl}
							imageUrl={marks.signature?.imageUrl}
							text={marks.signature?.text}
						/>
						<MarkPreview
							label="Initials"
							imageDataUrl={marks.initial?.imageDataUrl}
							imageUrl={marks.initial?.imageUrl}
							text={marks.initial?.text}
						/>
					</div>
				) : null}

				{iframeQ.isError && !iframeUrl ? (
					<div className="border-destructive/30 bg-destructive/5 flex flex-col gap-3 rounded-lg border px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-destructive text-sm leading-relaxed">
							{errorMessage(iframeQ.error)}
						</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="shrink-0"
							onClick={refreshAll}
							disabled={iframeQ.isFetching}
						>
							{iframeQ.isFetching ? "Retrying…" : "Try again"}
						</Button>
					</div>
				) : null}

				{showSkeleton ? (
					<div className="space-y-3 rounded-lg border border-dashed p-3">
						<Skeleton className="h-8 w-48" />
						<Skeleton className="h-[min(28rem,55vh)] w-full rounded-md" />
						<Skeleton className="mx-auto h-4 w-64" />
					</div>
				) : null}

				{iframeUrl && !showSkeleton ? (
					<div className="bg-muted/30 overflow-hidden rounded-lg border">
						<iframe
							title="DocOnChain signature setup"
							src={iframeUrl}
							className="bg-background block h-[min(48rem,78vh)] w-full"
							allow="clipboard-write"
						/>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}
