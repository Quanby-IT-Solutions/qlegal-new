import type { Tour } from "nextstepjs"

import { NOTARIAL_BOOK_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const stepDefaults = {
	pointerPadding: 8,
	pointerRadius: 12,
} as const

/**
 * Walks an ENP through the Notarial Book page: the summary tiles, the monthly
 * book navigator, the search/filter toolbar, every meaningful column of a
 * register row, and the pagination controls.
 */
export const notarialBookTour: Tour = {
	tour: NOTARIAL_BOOK_TOUR,
	steps: [
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.overview,
			title: "Total acts",
			content:
				"A running count of every notarial act recorded in your electronic notarial book across all monthly books.",
			selector: `#${tourAnchors.notarialBookKpiTotal}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.book,
			title: "Current monthly book",
			content:
				"Entries notarized in the current month's book. Each calendar month opens a fresh notarial book.",
			selector: `#${tourAnchors.notarialBookKpiBook}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.pending,
			title: "Pending SC sync",
			content:
				"How many acts still need to be synced to the Supreme Court registry. Aim to keep this at zero.",
			selector: `#${tourAnchors.notarialBookKpiPending}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.files,
			title: "Monthly book navigator",
			content:
				"Move between monthly books with Previous / Next month, and see how many entries each book holds.",
			selector: `#${tourAnchors.notarialBookMonthlyNav}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.upload,
			title: "Submit book to SCP / ENA",
			content:
				"When a monthly book is complete, submit it to the Supreme Court Portal / Electronic Notarial Archive for filing.",
			selector: `#${tourAnchors.notarialBookSubmit}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.search,
			title: "Search",
			content: "Quickly find an act by document title, document number, entry number, or NRID.",
			selector: `#${tourAnchors.notarialBookSearch}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.calendar,
			title: "Monthly book filter",
			content:
				"Jump straight to a specific monthly book instead of paging through them one by one.",
			selector: `#${tourAnchors.notarialBookFilter}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.sort,
			title: "Sort",
			content:
				"Order the register by latest page first (book order) or by newest entries first, whichever you prefer.",
			selector: `#${tourAnchors.notarialBookSort}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.tag,
			title: "Act type filter",
			content:
				"Narrow the list to a single kind of notarial act, such as acknowledgments or jurats.",
			selector: `#${tourAnchors.notarialBookActType}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.note,
			title: "Record incomplete act",
			content:
				"Manually log an act that couldn't be completed in-app, so your register stays accurate and complete.",
			selector: `#${tourAnchors.notarialBookRecordIncomplete}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.document,
			title: "Export CSV",
			content: "Download the currently filtered entries as a spreadsheet for your own records.",
			selector: `#${tourAnchors.notarialBookExportCsv}`,
		},
		{
			...stepDefaults,
			side: "bottom",
			icon: tourIcon.printer,
			title: "Export PDF",
			content:
				"Generate a printable notarial register PDF, formatted for filing and physical record-keeping.",
			selector: `#${tourAnchors.notarialBookExportPdf}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.expand,
			title: "Act details",
			content:
				"Click any row to open a dialog with the full details of that act, including signers, acknowledgments, and access requests.",
			selector: `#${tourAnchors.notarialBookRowExpand}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.hash,
			title: "Document number",
			content: "The sequential document number assigned to this act within the notarial book.",
			selector: `#${tourAnchors.notarialBookRowDocNo}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.page,
			title: "Page",
			content: "The page of the monthly notarial book on which this entry is recorded.",
			selector: `#${tourAnchors.notarialBookRowPage}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.books,
			title: "Book",
			content: "The book number this entry belongs to — a new book opens as pages fill up.",
			selector: `#${tourAnchors.notarialBookRowBook}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.number,
			title: "Entry no.",
			content:
				"The full registry entry number (document–page–book–year). Badges here flag incomplete, pre-signed, or pending-CTC entries.",
			selector: `#${tourAnchors.notarialBookRowEntry}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.calendarDate,
			title: "Date",
			content: "The date this notarial act was performed and recorded.",
			selector: `#${tourAnchors.notarialBookRowDate}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.document,
			title: "Document",
			content: "The title of the notarized document for this entry.",
			selector: `#${tourAnchors.notarialBookRowDocument}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.signature,
			title: "Notarial act",
			content: "The type of notarial act performed — for example, an acknowledgment or a jurat.",
			selector: `#${tourAnchors.notarialBookRowAct}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.money,
			title: "Fee",
			content: "The notarial fee charged for this act.",
			selector: `#${tourAnchors.notarialBookRowFee}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.link,
			title: "SC Sync status",
			content:
				"Shows whether this act has been synced to the Supreme Court registry — Synced, Pending, or Failed.",
			selector: `#${tourAnchors.notarialBookRowScSync}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.idCard,
			title: "NRID",
			content:
				"The Notarial Registry ID assigned to this act once it is recorded on the Supreme Court registry.",
			selector: `#${tourAnchors.notarialBookRowNrid}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.puzzle,
			title: "Project UUID",
			content: "The blockchain project identifier that anchors this act's integrity record.",
			selector: `#${tourAnchors.notarialBookRowProjectUuid}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.key,
			title: "Password",
			content:
				"The password protecting the notarized PDF. Use the copy button to share it securely with the document owner.",
			selector: `#${tourAnchors.notarialBookRowPassword}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.download,
			title: "Notarized PDF",
			content: "View or download the final notarized PDF for this act at any time.",
			selector: `#${tourAnchors.notarialBookRowNotarizedPdf}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.refresh,
			title: "Sync",
			content:
				"If an act isn't synced yet, use this button to push it to the Supreme Court registry (or retry a failed sync).",
			selector: `#${tourAnchors.notarialBookRowSync}`,
		},
		{
			...stepDefaults,
			side: "top",
			icon: tourIcon.books,
			title: "Pagination",
			content:
				"Adjust rows per page and move between pages to browse all of your notarial book entries.",
			selector: `#${tourAnchors.notarialBookPagination}`,
		},
	],
}
