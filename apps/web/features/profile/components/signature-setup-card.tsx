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
import { useSignatureSetupIframeQuery } from "@/features/profile/api/signature-setup.hooks"

function errorMessage(err: unknown): string {
	if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
		return err.message
	}
	return "Could not load signature setup. Try again."
}

export function SignatureSetupCard({ className }: { className?: string }) {
	const iframeQ = useSignatureSetupIframeQuery()
	const iframeUrl = iframeQ.data?.iframeUrl ?? null
	const showSkeleton = iframeQ.isPending || (iframeQ.isFetching && !iframeUrl)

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
						documents. Changes save in DocOnChain for this account.
					</CardDescription>
				</div>
				{iframeUrl || iframeQ.isError ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="shrink-0"
						onClick={() => void iframeQ.refetch()}
						disabled={iframeQ.isFetching}
					>
						{iframeQ.isFetching ? "Refreshing…" : "Refresh"}
					</Button>
				) : null}
			</CardHeader>
			<CardContent className="pt-0">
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
							onClick={() => void iframeQ.refetch()}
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
