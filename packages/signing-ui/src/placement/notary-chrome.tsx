"use client"

import { NOTARY_ROLE_LABEL } from "./notary-notes.js"

export {
	CERTIFICATE_PAGE_NOTE,
	CERTIFICATE_PAGE_REFUSAL,
	NOTARY_ROLE_LABEL,
	NOTARY_SIGNED_NOTE,
	NOTARY_SIGNS_LAST_NOTE,
	SIGNERS_FIXED_AT_UPLOAD_NOTE,
} from "./notary-notes.js"

export function NotaryRoleChip({ className }: { className?: string }) {
	return (
		<span
			data-testid="notary-role-chip"
			className={`inline-flex shrink-0 items-center rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-800 dark:bg-blue-900/50 dark:text-blue-200 ${className ?? ""}`}
		>
			{NOTARY_ROLE_LABEL}
		</span>
	)
}
