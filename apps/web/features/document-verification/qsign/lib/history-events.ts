import {
	Cancel01Icon,
	CheckmarkBadge01Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	Delete02Icon,
	Download01Icon,
	Download04Icon,
	Edit02Icon,
	FileEditIcon,
	FileViewIcon,
	MapsIcon,
	Link04Icon,
	SecurityLockIcon,
	SquareLockPasswordIcon,
	SquareUnlock01Icon,
	Stamp01Icon,
	TaskDone01Icon,
	TaskDone02Icon,
	ViewIcon,
} from "@hugeicons/core-free-icons"

type HugeIcon = typeof Clock01Icon

/** Labels for every History action, used when the server sends only the raw event name. */
export const HISTORY_ACTION_LABELS: Record<string, string> = {
	field_placed: "Signature field placed",
	field_signed: "Signed",
	field_cleared: "Signature cleared for redo",
	fields_batch_signed: "Signed multiple fields",
	fields_confirmed: "ENP confirmed the signature fields",
	assent_accepted: "Accepted electronic signing consent",
	declined: "Declined to sign",
	completed: "Completed signing",
	notarized: "Notarized by the ENP",
	sealed: "Sealed",
	password_failed: "Wrong password entered",
	password_verified: "Password verified",
	opened: "Opened the document",
	viewed: "Viewed the verification page",
	downloaded: "Downloaded the document",
	certificate_downloaded: "Downloaded the certificate of completion",
	revision_published: "Corrected copy issued",
	superseded: "Superseded by a corrected copy",
}

const HISTORY_ACTION_ICONS: Record<string, HugeIcon> = {
	field_placed: MapsIcon,
	field_signed: Edit02Icon,
	field_cleared: Delete02Icon,
	fields_batch_signed: TaskDone01Icon,
	fields_confirmed: CheckmarkBadge01Icon,
	assent_accepted: CheckmarkCircle02Icon,
	declined: Cancel01Icon,
	completed: TaskDone02Icon,
	notarized: Stamp01Icon,
	sealed: SecurityLockIcon,
	password_failed: SquareLockPasswordIcon,
	password_verified: SquareUnlock01Icon,
	opened: FileViewIcon,
	viewed: ViewIcon,
	downloaded: Download01Icon,
	certificate_downloaded: Download04Icon,
	revision_published: FileEditIcon,
	superseded: Link04Icon,
}

/** The icon for a History action; unknown actions get a neutral clock. */
export function historyActionIcon(action: string): HugeIcon {
	return HISTORY_ACTION_ICONS[action] ?? Clock01Icon
}

/** The server label, unless it is only the raw event name (an older server). */
export function historyActionLabel(action: string, label: string | null | undefined): string {
	const trimmed = label?.trim()
	if (trimmed && trimmed !== action) return trimmed
	return HISTORY_ACTION_LABELS[action] ?? action
}
