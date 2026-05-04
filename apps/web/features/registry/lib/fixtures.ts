"use client"

export type ActType =
	| "acknowledgment"
	| "jurat"
	| "oath_affirmation"
	| "copy_certification"
	| "signature_witnessing"

export const ACT_TYPE_LABELS: Record<ActType, string> = {
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath_affirmation: "Oath / Affirmation",
	copy_certification: "Copy Certification",
	signature_witnessing: "Signature Witnessing",
}

export type DCStatus = "uploaded" | "pending" | "failed"
export type SCSyncStatus = "synced" | "pending" | "failed" | "not_started"

export const DC_STATUS_LABELS: Record<DCStatus, string> = {
	uploaded: "Uploaded",
	pending: "Pending",
	failed: "Failed",
}

export const SC_SYNC_LABELS: Record<SCSyncStatus, string> = {
	synced: "Synced",
	pending: "Pending",
	failed: "Failed",
	not_started: "Not Started",
}

export interface RegistryPrincipal {
	name: string
	role: string
}

export interface RegistryAct {
	id: string
	registryNo: string
	date: string
	documentTitle: string
	actType: ActType
	fee: number
	dcStatus: DCStatus
	scSync: SCSyncStatus
	nrid: string
	nrn: string
	principals: RegistryPrincipal[]
	witnesses: string[]
	location: string
	dcVaultLink: string
	scFailureReason: string | null
	scFailureTimestamp: string | null
	pdfUploadPending: boolean
	commissionInactive: boolean
}

export const FIXTURE_REGISTRY_ACTS: RegistryAct[] = [
	{
		id: "act-001",
		registryNo: "2026-001",
		date: "2026-04-28",
		documentTitle: "Deed of Sale — Lot 15, Makati",
		actType: "acknowledgment",
		fee: 500,
		dcStatus: "uploaded",
		scSync: "synced",
		nrid: "NRID-2026-001",
		nrn: "NRN-PH-001",
		principals: [
			{ name: "Juan Dela Cruz", role: "Vendor" },
			{ name: "Carmen Lim", role: "Vendee" },
		],
		witnesses: ["Ana Santos", "Miguel Garcia"],
		location: "Makati City, Metro Manila",
		dcVaultLink: "https://doconchain.example/vault/act-001",
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
	},
	{
		id: "act-002",
		registryNo: "2026-002",
		date: "2026-04-25",
		documentTitle: "Affidavit of Loss — Passport",
		actType: "jurat",
		fee: 300,
		dcStatus: "uploaded",
		scSync: "pending",
		nrid: "NRID-2026-002",
		nrn: "NRN-PH-002",
		principals: [{ name: "Ricardo Tan", role: "Affiant" }],
		witnesses: ["Jose Reyes"],
		location: "Quezon City, Metro Manila",
		dcVaultLink: "https://doconchain.example/vault/act-002",
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
	},
	{
		id: "act-003",
		registryNo: "2026-003",
		date: "2026-04-22",
		documentTitle: "Sworn Statement — Insurance Claim",
		actType: "oath_affirmation",
		fee: 400,
		dcStatus: "pending",
		scSync: "not_started",
		nrid: "NRID-2026-003",
		nrn: "NRN-PH-003",
		principals: [{ name: "Miguel Garcia", role: "Claimant" }],
		witnesses: ["Maria Cruz"],
		location: "Cebu City",
		dcVaultLink: "",
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: true,
		commissionInactive: false,
	},
	{
		id: "act-004",
		registryNo: "2026-004",
		date: "2026-04-20",
		documentTitle: "Certified True Copy — Diploma",
		actType: "copy_certification",
		fee: 200,
		dcStatus: "uploaded",
		scSync: "failed",
		nrid: "NRID-2026-004",
		nrn: "NRN-PH-004",
		principals: [{ name: "Ana Santos", role: "Requestor" }],
		witnesses: [],
		location: "Pasig City, Metro Manila",
		dcVaultLink: "https://doconchain.example/vault/act-004",
		scFailureReason: "SC endpoint timeout — server unreachable",
		scFailureTimestamp: "2026-04-20T14:33:00Z",
		pdfUploadPending: false,
		commissionInactive: false,
	},
	{
		id: "act-005",
		registryNo: "2026-005",
		date: "2026-04-18",
		documentTitle: "Contract of Lease — Commercial",
		actType: "acknowledgment",
		fee: 600,
		dcStatus: "failed",
		scSync: "not_started",
		nrid: "NRID-2026-005",
		nrn: "NRN-PH-005",
		principals: [
			{ name: "Carmen Lim", role: "Lessor" },
			{ name: "Ricardo Tan", role: "Lessee" },
		],
		witnesses: ["Juan Dela Cruz"],
		location: "Taguig City, Metro Manila",
		dcVaultLink: "",
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
	},
	{
		id: "act-006",
		registryNo: "2026-006",
		date: "2026-04-15",
		documentTitle: "Witness Statement — Civil Case",
		actType: "signature_witnessing",
		fee: 350,
		dcStatus: "uploaded",
		scSync: "synced",
		nrid: "NRID-2026-006",
		nrn: "NRN-PH-006",
		principals: [{ name: "Jose Reyes", role: "Witness" }],
		witnesses: ["Maria Cruz", "Ana Santos"],
		location: "Mandaluyong City, Metro Manila",
		dcVaultLink: "https://doconchain.example/vault/act-006",
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
	},
	{
		id: "act-007",
		registryNo: "2026-007",
		date: "2026-04-12",
		documentTitle: "Special Power of Attorney",
		actType: "acknowledgment",
		fee: 500,
		dcStatus: "uploaded",
		scSync: "pending",
		nrid: "NRID-2026-007",
		nrn: "NRN-PH-007",
		principals: [
			{ name: "Juan Dela Cruz", role: "Principal" },
			{ name: "Ana Santos", role: "Attorney-in-Fact" },
		],
		witnesses: ["Carmen Lim"],
		location: "Makati City, Metro Manila",
		dcVaultLink: "https://doconchain.example/vault/act-007",
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: true,
	},
	{
		id: "act-008",
		registryNo: "2026-008",
		date: "2026-04-10",
		documentTitle: "Joint Affidavit — Name Correction",
		actType: "jurat",
		fee: 300,
		dcStatus: "uploaded",
		scSync: "synced",
		nrid: "NRID-2026-008",
		nrn: "NRN-PH-008",
		principals: [
			{ name: "Miguel Garcia", role: "Affiant 1" },
			{ name: "Ricardo Tan", role: "Affiant 2" },
		],
		witnesses: ["Jose Reyes"],
		location: "Quezon City, Metro Manila",
		dcVaultLink: "https://doconchain.example/vault/act-008",
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
	},
]

export function getRegistryKpis() {
	const now = new Date()
	const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
	const total = FIXTURE_REGISTRY_ACTS.length
	const monthly = FIXTURE_REGISTRY_ACTS.filter((a) => a.date.startsWith(thisMonth)).length
	const pendingSync = FIXTURE_REGISTRY_ACTS.filter(
		(a) => a.scSync === "pending" || a.scSync === "not_started"
	).length
	return { total, monthly, pendingSync }
}

export function generateCsvContent(acts: RegistryAct[]): string {
	const header = "Registry No.,Date,Document,Act Type,Fee,DC Status,SC Sync,NRID"
	const rows = acts.map(
		(a) =>
			`"${a.registryNo}","${a.date}","${a.documentTitle}","${ACT_TYPE_LABELS[a.actType]}","${a.fee}","${DC_STATUS_LABELS[a.dcStatus]}","${SC_SYNC_LABELS[a.scSync]}","${a.nrid}"`
	)
	return [header, ...rows].join("\n")
}

export type UserRole = "enp" | "client" | "staff" | "admin"
