import type { Route } from "next"
import Link from "next/link"

import type { DocumentRevisionInfo } from "@repo/contracts"

import { formatManilaDateTime } from "../lib/format"

/**
 * T-015 corrected-copy banners on the verify pages. Codes and dates only: the reason, who
 * issued the correction and which fields changed are never shown publicly (Q5, T-015b §9).
 * The "current copy" link follows the chain head, so every older code points to the newest one.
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
					<p className="font-medium">Superseded{nextCode ? ` / replaced by ${nextCode}` : ""}</p>
					<p className="text-muted-foreground mt-0.5">
						A corrected copy of this notarized document was issued on{" "}
						{formatManilaDateTime(revision.supersededAt)}. This copy remains on record and can still
						be downloaded.
					</p>
					{nextCode ? (
						<Link
							href={`/verify/document/${encodeURIComponent(nextCode)}` as Route}
							className="text-foreground mt-1 inline-block underline underline-offset-2"
						>
							View the current copy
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
						{formatManilaDateTime(revision.issuedAt)}. The original copy remains on record and is
						still downloadable from that code. The reason for the correction is not shown on this
						public page.
					</p>
				</div>
			) : null}
		</div>
	)
}
