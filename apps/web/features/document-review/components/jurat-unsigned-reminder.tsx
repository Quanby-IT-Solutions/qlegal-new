"use client"

export function JuratUnsignedReminder({ title, children }: { title: string; children: string }) {
	return (
		<div
			role="alert"
			className="flex items-start gap-3 rounded-lg border-2 border-amber-600 bg-amber-100 px-4 py-4 text-amber-950 shadow-sm dark:border-amber-400 dark:bg-amber-950 dark:text-amber-50"
		>
			<span
				aria-hidden="true"
				className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-600 text-lg font-bold text-white dark:bg-amber-400 dark:text-amber-950"
			>
				!
			</span>
			<div className="min-w-0 space-y-1">
				<p className="text-base leading-snug font-semibold">{title}</p>
				<p className="text-sm leading-relaxed">{children}</p>
			</div>
		</div>
	)
}

export const CLIENT_JURAT_UNSIGNED_TITLE = "Your selected document type must be unsigned"

export const CLIENT_JURAT_UNSIGNED_BODY =
	"Affidavits, sworn declarations, depositions, court verifications, and license petitions are jurats. Upload this document without a signature. You will sign it during the session. They have to be signed in front of the notary."
