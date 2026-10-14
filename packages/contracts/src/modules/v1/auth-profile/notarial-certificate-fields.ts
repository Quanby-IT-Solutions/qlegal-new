/**
 * The credentials a notarial certificate prints, and therefore the ones an ENP must have
 * before they can notarize.
 *
 * **One list, two enforcers.** The profile uses it to say what is missing; the server uses
 * it to refuse a notarial act while any of it is blank. They were separate ideas — the
 * profile nagged, the server allowed — so an ENP could notarize with no ULAS compliance and
 * no IBP chapter, and the gap only showed on the finished document.
 *
 * Consultation-only lawyers are outside this entirely: they issue no certificate, so none of
 * it applies to them. That exemption lives at the call sites, which know who is asking.
 */
export type NotarialCertificateValues = {
	rollNumber?: string | null
	rollDate?: string | null
	commissionNumber?: string | null
	commissionExpiry?: string | null
	ptrNumber?: string | null
	ptrLocation?: string | null
	ptrDate?: string | null
	ibpNumber?: string | null
	ibpDate?: string | null
	ibpChapter?: string | null
	mcleStatus?: string | null
	mclePeriod?: string | null
	mcleNumber?: string | null
	mcleDate?: string | null
	officeAddress?: string | null
	commissionArea?: string | null
	/** `N/A` is a valid answer — it prints, and it says the compliance does not exist yet. */
	ulasCompliance?: string | null
}

export type NotarialCertificateField = {
	key: keyof NotarialCertificateValues
	label: string
}

function filled(value: string | null | undefined): boolean {
	return typeof value === "string" && value.trim().length > 0
}

/**
 * Every field, in the order the profile asks for them.
 *
 * `mcleNumber` is conditional: a newly admitted lawyer has no compliance number, and the
 * certificate prints "Newly Admitted" in its place.
 */
export function listNotarialCertificateFields(
	values: NotarialCertificateValues
): NotarialCertificateField[] {
	const newlyAdmitted = values.mcleStatus === "newly_admitted"

	return [
		{ key: "rollNumber", label: "Roll of Attorneys no." },
		{ key: "rollDate", label: "Roll date" },
		{ key: "commissionNumber", label: "NPN" },
		{ key: "commissionExpiry", label: "Commission valid until" },
		{ key: "ptrNumber", label: "PTR no." },
		{ key: "ptrLocation", label: "PTR place" },
		{ key: "ptrDate", label: "PTR date" },
		{ key: "ibpNumber", label: "IBP membership no." },
		{ key: "ibpDate", label: "IBP date" },
		{ key: "ibpChapter", label: "Member of IBP chapter" },
		{ key: "mcleStatus", label: "MCLE compliance (Newly Admitted / Practicing)" },
		{ key: "mclePeriod", label: "MCLE compliance note" },
		...(newlyAdmitted
			? [{ key: "mcleDate", label: "Date of admission" } as NotarialCertificateField]
			: [
					{ key: "mcleNumber", label: "MCLE compliance no." } as NotarialCertificateField,
					{ key: "mcleDate", label: "Date of MCLE Compliance" } as NotarialCertificateField,
				]),
		{ key: "officeAddress", label: "Business / notary address" },
		{ key: "commissionArea", label: "Commission area" },
		{ key: "ulasCompliance", label: "ULAS compliance" },
	]
}

export function missingNotarialCertificateFields(
	values: NotarialCertificateValues
): NotarialCertificateField[] {
	return listNotarialCertificateFields(values).filter(field => !filled(values[field.key]))
}

export function hasCompleteNotarialCertificateFields(values: NotarialCertificateValues): boolean {
	return missingNotarialCertificateFields(values).length === 0
}
