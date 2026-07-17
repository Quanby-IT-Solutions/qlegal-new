/** Sample values for DocOnChain / Supreme Court electronic notarial seal fields. */
export const NOTARIAL_FIELD_HINTS = {
	rollNumber: "29395",
	rollDate: "2026-10-10",
	commissionNumber: "NPN-2026-00013",
	commissionExpiry: "2027-06-05",
	ptrNumber: "6034312",
	ptrLocation: "Mandaluyong City",
	ptrDate: "2026-09-30",
	ibpNumber: "583375",
	ibpDate: "Dec 18, 2024 (for 2025)",
	mclePeriod: "MCLE Exempt — Admitted to the Bar on 24 January 2025",
	mcleNumber: "1234567",
	mcleDate: "2026-09-03",
	/** Full exempt note is kept in profile; the seal exports a compact `Exempt & MM/DD/YYYY` line. */
	officeAddress: "Uranus St Dreamland Subdv Namayan Mandaluyong City",
	residentialAddress: "123 Rizal St., Barangay 1, Legazpi City",
	commissionArea: "Legazpi Albay",
} as const
