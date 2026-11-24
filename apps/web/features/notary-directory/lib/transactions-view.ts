import type { TransactionService } from "./transaction-calendar"

/**
 * Where the Transactions page is: which service, and which way of looking at it.
 *
 * `calendar` and `list` are two looks at the same paid / rescheduled / cancelled bookings;
 * `uploads` is the upload cards still on their way to a booking (and, under Consultations,
 * the lawyer directory); `signing` is the queue waiting for the principal's signature.
 */
export type TransactionsView = "calendar" | "list" | "uploads" | "signing"

/** Lawyer directory books a consultation. Notary directory books a specific ENP. */
export type TransactionsDirectory = "lawyer" | "notary" | null

export type TransactionsLocation = {
	service: TransactionService
	view: TransactionsView
	directory: TransactionsDirectory
}

/**
 * Read the page location from the URL, honouring the old `?tab=` links.
 *
 * The page used to be four tabs. Links to each are scattered through emails, toasts and
 * guided tours, so each old tab still lands somewhere sensible: Notarizations and
 * Consultations open their uploads, Appointments opens the calendar, and Principal
 * signing opens the signing queue.
 */
export function transactionsLocationFromParams(params: URLSearchParams): TransactionsLocation {
	const tab = params.get("tab")
	const serviceParam = params.get("service")
	const viewParam = params.get("view")

	const directory: TransactionsDirectory =
		tab === "find-lawyer" ? "lawyer" : tab === "find-notary" ? "notary" : null

	const service: TransactionService =
		directory === "lawyer"
			? "consultation"
			: directory === "notary"
				? "notarization"
				: serviceParam === "notarization" ||
					  serviceParam === "consultation" ||
					  serviceParam === "all"
					? serviceParam
					: tab === "consultations"
						? "consultation"
						: tab === "uploads"
							? "notarization"
							: "all"

	const view: TransactionsView =
		directory !== null
			? "list"
			: viewParam === "calendar" ||
				  viewParam === "list" ||
				  viewParam === "uploads" ||
				  viewParam === "signing"
				? viewParam
				: tab === "ien-signing"
					? "signing"
					: tab === "uploads" || tab === "consultations"
						? "uploads"
						: "calendar"

	return { service, view, directory }
}

export function transactionsSearch(
	location: Omit<TransactionsLocation, "directory"> & { directory?: TransactionsDirectory }
) {
	if (location.directory === "lawyer") return "tab=find-lawyer"
	if (location.directory === "notary") return "tab=find-notary"
	const params = new URLSearchParams()
	if (location.service !== "all") params.set("service", location.service)
	if (location.view !== "calendar") params.set("view", location.view)
	return params.toString()
}
