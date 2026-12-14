import { cn } from "@/core/lib/utils"
import { IdentityDecisionNoticeBlock } from "@/features/kyc/components/identity-decision-notice"
import { identityCustomerNotice } from "@/features/kyc/lib/identity-reverification-copy"

/**
 * Details for an identity blocked as a duplicate. The sentence includes the ticket link.
 */
export function IdentityDuplicateBlockedNotice({
	reference,
	className,
}: {
	reference: string | null | undefined
	showSupportLink?: boolean
	className?: string
}) {
	const text =
		identityCustomerNotice({
			identityStatus: "rejected",
			identityReviewReason: "dedupe_match",
			identityDeclineReason: "duplicate_account",
			identityBlockedReference: reference,
		})?.text ?? ""
	return (
		<IdentityDecisionNoticeBlock
			text={text}
			reference={reference}
			className={cn("text-red-700 dark:text-red-300", className)}
		/>
	)
}
