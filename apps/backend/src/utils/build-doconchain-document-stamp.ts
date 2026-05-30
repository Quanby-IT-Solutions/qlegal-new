/**
 * DocOnChain `document_stamp` payload (parity with quanby `backend/main.py` `_build_dc_stamp`).
 * All string fields are always present so DC templates do not interpolate `undefined`.
 */

export type DoconchainEnpStampRow = {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
	email: string
	rollNo: string | null
	rollDate: Date | null
	npnCommissionNo: string | null
	commissionValidUntil: Date | null
	ptrNo: string | null
	ptrLocation: string | null
	ptrDate: Date | null
	ibpNo: string | null
	ibpDate: Date | null
	mcleNo: string | null
	mclePeriod: string | null
	mcleDate: Date | null
	notaryAddress: string | null
}

function str(v: string | null | undefined): string {
	if (v === null || v === undefined) return ""
	return String(v).trim()
}

function dcDate(d: Date | null | undefined): string {
	if (!d) return ""
	const t = d instanceof Date ? d : new Date(d)
	if (Number.isNaN(t.getTime())) return ""
	return t.toISOString().slice(0, 10)
}

function formatEnpDisplayName(
	row: Pick<DoconchainEnpStampRow, "prefix" | "firstName" | "lastName" | "suffix">
): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	const full = parts.join(" ").trim() || "ENP"
	return full.toUpperCase().includes("ATTY") ? full : `ATTY. ${full}`
}

export type AppointmentSessionMode = "remote" | "in_person" | "hybrid"

/**
 * DocOnChain notarial seal footer: `REN` (remote) vs `IEN` (in-person).
 * Hybrid sessions use REN (remote-capable), matching legacy booking `mode` semantics.
 */
export function resolveDoconchainModeOfNotarization(
	sessionMode?: AppointmentSessionMode | null
): "REN" | "IEN" {
	if (sessionMode === "in_person") return "IEN"
	return "REN"
}

export function buildDoconchainDocumentStampJson(
	enp: DoconchainEnpStampRow,
	options?: { modeOfNotarization?: string; sessionMode?: AppointmentSessionMode | null }
): string {
	const fullName = formatEnpDisplayName(enp)
	const roll = str(enp.rollNo)
	const commission = str(enp.npnCommissionNo)
	/** Same ordering as current quanby `main.py`: roll / NPN / commission fallback */
	const enpRoleNumber = roll || commission

	const explicit = str(options?.modeOfNotarization)
	const mode = explicit || resolveDoconchainModeOfNotarization(options?.sessionMode)

	const stamp = {
		seal: {
			type: "seal",
			enp_name: fullName,
			enp_role_number: enpRoleNumber,
		},
		notary_info: {
			type: "notary",
			atty_name: fullName,
			roll_no: roll,
			roll_no_date: dcDate(enp.rollDate),
			commission_no: commission,
			commission_no_valid_until: dcDate(enp.commissionValidUntil),
			PTR_no: str(enp.ptrNo),
			PTR_no_location: str(enp.ptrLocation),
			PTR_no_date: dcDate(enp.ptrDate),
			IBP_no: str(enp.ibpNo),
			IBP_no_date: dcDate(enp.ibpDate),
			email: str(enp.email),
			address: str(enp.notaryAddress),
			MCLE_no_period: str(enp.mclePeriod),
			MCLE_no: str(enp.mcleNo),
			MCLE_no_date: dcDate(enp.mcleDate),
			mode_of_notarization: mode,
		},
	}

	return JSON.stringify(stamp)
}

/** Row shape from `enp_profiles` + `users.email` join for DocOnChain project creation. */
export type EnpDoconchainStampDbRow = {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
	email: string
	rollNo: string | null
	rollDate: Date | null
	npnCommissionNo: string | null
	commissionValidUntil: Date | null
	ptrNo: string | null
	ptrLocation: string | null
	ptrDate: Date | null
	ibpNo: string | null
	ibpDate: Date | null
	mcleNo: string | null
	mclePeriod: string | null
	mcleDate: Date | null
	notaryAddress: string | null
}

export function mapEnpRowToDoconchainStampRow(row: EnpDoconchainStampDbRow): DoconchainEnpStampRow {
	return {
		prefix: row.prefix,
		firstName: row.firstName,
		lastName: row.lastName,
		suffix: row.suffix,
		email: row.email,
		rollNo: row.rollNo,
		rollDate: row.rollDate,
		npnCommissionNo: row.npnCommissionNo,
		commissionValidUntil: row.commissionValidUntil,
		ptrNo: row.ptrNo,
		ptrLocation: row.ptrLocation,
		ptrDate: row.ptrDate,
		ibpNo: row.ibpNo,
		ibpDate: row.ibpDate,
		mcleNo: row.mcleNo,
		mclePeriod: row.mclePeriod,
		mcleDate: row.mcleDate,
		notaryAddress: row.notaryAddress,
	}
}

export function buildDoconchainStampJsonFromEnpRow(
	row: EnpDoconchainStampDbRow,
	options?: { modeOfNotarization?: string; sessionMode?: AppointmentSessionMode | null }
): string {
	return buildDoconchainDocumentStampJson(mapEnpRowToDoconchainStampRow(row), options)
}
