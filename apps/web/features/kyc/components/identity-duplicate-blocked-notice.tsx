import { cn } from "@/core/lib/utils"
import {
	IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION,
	IDENTITY_SUPPORT_EMAIL,
	identityDuplicateSupportMailto,
} from "@/features/kyc/lib/identity-reverification-copy"

/**
 * Details for an identity blocked as a duplicate. Pass `showSupportLink={false}` when rendered
 * inside another link (nested anchors are invalid).
 */
export function IdentityDuplicateBlockedNotice({
	reference,
	showSupportLink = true,
	className,
}: {
	reference: string | null | undefined
	showSupportLink?: boolean
	className?: string
}) {
	return (
		<div className={cn("space-y-1.5 text-sm leading-relaxed", className)}>
			<p className="text-red-700 dark:text-red-300">{IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION}</p>
			{reference ? (
				<p className="text-muted-foreground text-xs">
					Reference: <span className="font-mono">{reference}</span>
				</p>
			) : null}
			{showSupportLink ? (
				<p className="text-xs">
					<a
						href={identityDuplicateSupportMailto(reference)}
						className="text-primary font-medium underline underline-offset-2"
					>
						Contact support ({IDENTITY_SUPPORT_EMAIL})
					</a>
				</p>
			) : null}
		</div>
	)
}
