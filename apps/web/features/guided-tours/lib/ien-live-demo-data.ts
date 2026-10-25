import { env } from "@/env"

const appBase = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")

/** Shared mock data for the IEN live-signing demo (no real API calls). */

export const ienLiveDemo = {
	upload: {
		title: "Affidavit of Loss",
		clientName: "Christian Montesor",
		enpName: "ATTY. Mavis Montesor",
		fileName: "affidavit-of-loss-1782089195132.pdf",
		fileSizeLabel: "2.4 KB",
		createdAtLabel: "Jul 9, 2026, 3:29 PM",
		sessionMode: "in_person" as const,
		sessionModeLabel: "In-Person",
		signingModeLabel: "Live signing",
	},
	quote: {
		notarialActLabel: "Acknowledgment",
		feePhp: 100,
		edstAmountPhp: 45,
		edstAtcCode: "DS200",
		notarialServiceLabel: "Jurat",
		notes: "Please bring a valid government ID for the in-person visit.",
		visitSlotIsos: [
			"2026-07-10T02:00:00.000Z",
			"2026-07-13T02:00:00.000Z",
			"2026-07-14T02:00:00.000Z",
			"2026-07-15T02:00:00.000Z",
			"2026-07-16T02:00:00.000Z",
		],
		visitSlotDrafts: [
			{ date: "2026-07-10", time: "10:00" },
			{ date: "2026-07-13", time: "10:00" },
			{ date: "2026-07-14", time: "10:00" },
			{ date: "2026-07-15", time: "10:00" },
			{ date: "2026-07-16", time: "10:00" },
		],
		paymentBreakdown: {
			notarialFeePhp: 100,
			qreditsConsumed: 0,
			qreditsFeePhp: 0,
			convenienceFeePhp: 0,
			processingFeePhp: 3,
			processingFeeLabel: "Card · 3%",
			vatPhp: 12,
			totalPhp: 115,
		},
	},
	session: {
		principalName: "Christian Montesor",
		principalEmail: "cmontesor122@gmail.com",
		acceptedAtLabel: "Jul 3, 2026, 12:29 PM",
		quotedTotalPhp: 100,
		documentCount: 1,
		currentDocumentIndex: 1,
		signingLink: `${appBase}/appointments/dd78141c-8fce-4e/ien-sign?documentFileId=demo&role=principal`,
		enbSigningLink: `${appBase}/appointments/dd78141c-8fce-4e/enb-sign`,
		appointmentId: "dd78141c-8fce-4e",
	},
	files: [
		{
			fileName: "affidavit-of-loss-1782089195132.pdf",
			fileSizeLabel: "2.4 KB",
			notarialActLabel: "Acknowledgment",
			feePhp: 100,
		},
	],
} as const
