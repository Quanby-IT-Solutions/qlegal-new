/** Shared mock data for the IEN live-signing demo (no real API calls). */

export const ienLiveDemo = {
	upload: {
		title: "Affidavit of Loss",
		clientName: "Christian Montesor",
		enpName: "Mavis Montesor",
		fileName: "affidavit-of-loss-1782089195132.pdf",
		fileSizeLabel: "2.4 KB",
		createdAtLabel: "Jul 8, 2026, 5:00 PM",
		sessionModeLabel: "In-Person",
		signingModeLabel: "Live signing",
	},
	quote: {
		durationMinutes: "60",
		primaryActLabel: "Use per-document acts",
		notarialActLabel: "Acknowledgment",
		feePhp: 100,
		notarialServiceLabel: "Jurat",
		notes: "Please bring a valid government ID for the in-person visit.",
		visitSlotDrafts: [
			{ date: "2026-07-13", time: "10:00" },
			{ date: "2026-07-14", time: "10:00" },
			{ date: "2026-07-15", time: "10:00" },
			{ date: "2026-07-16", time: "10:00" },
			{ date: "2026-07-17", time: "10:00" },
		],
	},
} as const
