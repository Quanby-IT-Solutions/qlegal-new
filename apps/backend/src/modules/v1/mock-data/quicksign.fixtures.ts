const now = new Date().toISOString()
const yesterday = new Date(Date.now() - 86400000).toISOString()
const lastWeek = new Date(Date.now() - 7 * 86400000).toISOString()
const lastMonth = new Date(Date.now() - 30 * 86400000).toISOString()
const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString()

export const mockQuicksignProjects = [
	{
		id: "qs_001",
		title: "Deed of Sale — Condo Unit 4B",
		description: "Signatures needed from buyer, seller, and two witnesses.",
		ownerId: "usr_enp_001",
		ownerName: "Atty. Maria Santos",
		status: "completed" as const,
		documentUrl: "https://storage.qlegal.ph/quicksign/qs_001.pdf",
		signatories: [
			{ id: "sig_001", name: "Pedro Reyes", email: "pedro.reyes@example.com", signedAt: lastMonth, order: 1 },
			{ id: "sig_002", name: "Anna Cruz", email: "anna.cruz@example.com", signedAt: lastMonth, order: 2 },
		],
		expiresAt: null,
		completedAt: lastMonth,
		createdAt: lastMonth,
		updatedAt: lastMonth,
	},
	{
		id: "qs_002",
		title: "Non-Disclosure Agreement",
		description: "Standard NDA between two parties.",
		ownerId: "usr_enp_001",
		ownerName: "Atty. Maria Santos",
		status: "pending_signatures" as const,
		documentUrl: "https://storage.qlegal.ph/quicksign/qs_002.pdf",
		signatories: [
			{ id: "sig_003", name: "Ana Mendoza", email: "ana.mendoza@example.com", signedAt: null, order: 1 },
			{ id: "sig_004", name: "Carlos Tan", email: "carlos.tan@example.com", signedAt: null, order: 2 },
		],
		expiresAt: nextWeek,
		completedAt: null,
		createdAt: yesterday,
		updatedAt: now,
	},
	{
		id: "qs_003",
		title: "Employment Contract — Garcia Law",
		description: null,
		ownerId: "usr_enp_003",
		ownerName: "Atty. Rosa Garcia",
		status: "partially_signed" as const,
		documentUrl: "https://storage.qlegal.ph/quicksign/qs_003.pdf",
		signatories: [
			{ id: "sig_005", name: "Atty. Rosa Garcia", email: "rosa.garcia@example.com", signedAt: lastWeek, order: 1 },
			{ id: "sig_006", name: "Mark Villanueva", email: "mark.v@example.com", signedAt: null, order: 2 },
		],
		expiresAt: nextWeek,
		completedAt: null,
		createdAt: lastWeek,
		updatedAt: lastWeek,
	},
	{
		id: "qs_004",
		title: "Retainer Agreement",
		description: "Monthly retainer for legal services.",
		ownerId: "usr_enp_001",
		ownerName: "Atty. Maria Santos",
		status: "expired" as const,
		documentUrl: "https://storage.qlegal.ph/quicksign/qs_004.pdf",
		signatories: [
			{ id: "sig_007", name: "Pedro Reyes", email: "pedro.reyes@example.com", signedAt: null, order: 1 },
		],
		expiresAt: lastWeek,
		completedAt: null,
		createdAt: lastMonth,
		updatedAt: lastWeek,
	},
]
