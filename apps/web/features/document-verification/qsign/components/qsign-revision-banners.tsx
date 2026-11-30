import type { Route } from "next"
import Link from "next/link"

import type { DocumentRevisionInfo } from "@repo/contracts"

import { formatManilaDate } from "../lib/format"

/**
 * T-015 corrected-copy banners on the verify pages. Codes and dates only: the reason and who
 * issued the correction are never shown publicly (Q5).
 */
export function QsignRevisionBanners({
	revision,
}: {
	revision: DocumentRevisionInfo | null | undefined
}) {
	if (!revision) return null
	const nextCode = revision.currentCode ?? revision.supersededByCode
	return (
		<div className="flex flex-col gap-2">
			{revision.supersededAt ? (
				<div role="status" className="bg-muted/50 rounded-lg border p-3 text-sm">
					<p className="font-medium">
						Superseded{nextCode ? ` by ${nextCode}` : ""} on{" "}
						{formatManilaDate(revision.supersededAt)}.
					</p>
					<p className="text-muted-foreground mt-0.5">
						A corrected copy of this document was issued. This copy is unchanged and still
						verifiable, but rely on the current version.
					</p>
					{nextCode ? (
						<Link
							href={`/verify/document/${encodeURIComponent(nextCode)}` as Route}
							className="text-foreground mt-1 inline-block underline underline-offset-2"
						>
							View current version
						</Link>
					) : null}
				</div>
			) : null}
			{revision.number > 0 ? (
				<div role="status" className="bg-muted/50 rounded-lg border p-3 text-sm">
					<p className="font-medium">Corrected copy</p>
					<p className="text-muted-foreground mt-0.5">
						This is revision {revision.number}
						{revision.originalCode ? ` of ${revision.originalCode}` : ""}, issued{" "}
						{formatManilaDate(revision.issuedAt)}. The original notarization is unchanged; this copy
						corrects details on it.
					</p>
				</div>
			) : null}
		</div>
	)
}
