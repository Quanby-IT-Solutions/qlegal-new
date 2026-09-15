/**
 * Clause structures derived from the legal-templates feature's editor components.
 * Each entry maps the exact template title (as used in DOCUMENT_INSTRUMENT_OPTIONS)
 * to a structural guide injected into the AI create prompt so the output mirrors
 * the established qLegal template format.
 */
export const TEMPLATE_OUTLINES: Record<string, string> = {
	"Contract of Lease": [
		"Title: CONTRACT OF LEASE.",
		"Opening: identify Lessor and Lessee with age, civil status, and address.",
		"WHEREAS clauses: (1) Lessor owns the property; (2) parties agree to lease terms.",
		"NOW THEREFORE clause.",
		"Numbered clauses: 1. Lease Period (start and end dates). 2. Monthly Rental (amount and due day). 3. Security Deposit (amount, forfeiture conditions). 4. Utility Bills (Lessee responsibility). 5. Use of Property (residential only, no illegal use). 6. Improvements (no alterations without written consent). 7. Repairs (major by Lessor, minor by Lessee). 8. Sub-lease (prohibited without written consent). 9. Default (grounds for termination, five-day notice). 10. Property Condition (return in same good condition). 11. Collection of Arrears (Lessor's legal remedies). 12. Abandonment (Lessor may repossess). 13. Rent Increase (advance written notice required). 14. Cleanliness (Lessee to maintain sanitation).",
		"Signature block: Lessor and Lessee with two witnesses.",
		"Notarial Acknowledgment section.",
	].join(" "),

	"Contract of Services": [
		"Title: CONTRACT OF SERVICES.",
		"Opening: identify Service Provider and Client with addresses and authorized representatives.",
		"RECITALS: (A) Provider is engaged in the service described; (B) Client requires such service.",
		"NOW THEREFORE clause.",
		"Numbered clauses: 1. Scope of Work and deliverables. 2. Qualification of Personnel. 3. Place of Work. 4. Supplies, Tools and Equipment (responsibility). 5. Consideration and Billing (rate, billing cycle, due days, late interest). 6. Cash Advance and Reimbursement. 7. Mode of Payment. 8. Overtime and Holiday Services (rates and conditions). 9. Benefits under the Labor Code (Provider's obligation). 10. Posting of Bond (amount, purpose). 11. No Employer-Employee Relationship.",
		"Effectivity clause with city and date.",
		"Signature block: authorized signatories for both parties with witnesses.",
		"Notarial Acknowledgment section.",
	].join(" "),

	"Deed of Absolute Sale": [
		"Title: DEED OF ABSOLUTE SALE.",
		"Opening: identify Seller (VENDOR) and Buyer (VENDEE) with age, civil status, and address.",
		"WHEREAS: Vendor is the registered owner of the described real property.",
		"NOW THEREFORE: for and in consideration of the purchase price (state amount in words and figures), Vendor sells, transfers, and conveys the property to Vendee.",
		"Property description: TCT/OCT number, lot number, area in square meters, boundaries (North, South, East, West).",
		"Warranties: Vendor warrants title is free from liens and encumbrances.",
		"Tax declaration reference.",
		"Effectivity / execution date, city.",
		"Signature block: Vendor and Vendee with two witnesses.",
		"Notarial Acknowledgment section.",
	].join(" "),

	"Deed of Donation": [
		"Title: DEED OF DONATION.",
		"Opening: identify Donor and Donee with age, civil status, and address.",
		"Recital: Donor is the registered owner of the real property described.",
		"Donation clause: for and in consideration of love and affection and other valuable considerations, Donor freely and voluntarily donates to Donee the property.",
		"Property description: TCT/OCT number, lot number, area, boundaries.",
		"Acceptance clause: Donee accepts the donation with sincere appreciation.",
		"Declaration: property is free from liens, encumbrances, and adverse claims.",
		"Execution date and city.",
		"Signature block: Donor and Donee with two witnesses.",
		"Notarial Acknowledgment section.",
	].join(" "),

	"Special Power of Attorney": [
		"Title: SPECIAL POWER OF ATTORNEY.",
		"Opening: identify Principal with age, civil status, and address.",
		"Grant clause: Principal appoints Attorney-in-Fact (name, age, address) as true and lawful attorney.",
		"Enumerated powers: list each specific power granted (e.g., to sell, to mortgage, to collect, to sign documents, etc.).",
		"Ratification clause: Principal ratifies all acts performed by Attorney-in-Fact within the authority granted.",
		"Effectivity date and city.",
		"Principal signature with two witnesses.",
		"Notarial Acknowledgment section.",
	].join(" "),

	"General Power of Attorney": [
		"Title: GENERAL POWER OF ATTORNEY.",
		"Opening: identify Principal with age, civil status, and address.",
		"Grant clause: Principal appoints Attorney-in-Fact as true and lawful agent and attorney.",
		"General powers: authority to act in all matters including but not limited to — managing and controlling property, collecting debts and claims, making payments, entering into contracts, prosecuting or defending legal proceedings, and all other acts as fully as the Principal could do.",
		"Ratification clause.",
		"Effectivity date and city.",
		"Principal signature with two witnesses.",
		"Notarial Acknowledgment section.",
	].join(" "),

	"Real Estate Mortgage": [
		"Title: REAL ESTATE MORTGAGE.",
		"Opening: identify Mortgagor and Mortgagee with age, civil status, and address.",
		"WHEREAS: Mortgagor is the registered owner of the real property; Mortgagee agreed to extend a loan.",
		"NOW THEREFORE: for and in consideration of the loan (amount), Mortgagor mortgages the property as security.",
		"Property description: TCT/OCT number, lot number, area, boundaries.",
		"Loan terms: principal amount, interest rate, repayment schedule, maturity date.",
		"Foreclosure clause: upon default, Mortgagee may foreclose per applicable law.",
		"Warranties: property free from prior encumbrances; Mortgagor to pay taxes.",
		"Execution date and city.",
		"Signature block: Mortgagor and Mortgagee with two witnesses.",
		"Notarial Acknowledgment section.",
	].join(" "),

	"Affidavit of Loss": [
		"Title: AFFIDAVIT OF LOSS.",
		"Venue / Republic of the Philippines header.",
		"Personal circumstances of affiant: name, age, civil status, citizenship, address.",
		"Body: numbered paragraphs — (1) affiant is the lawful owner/holder of the lost item/document; (2) description of the lost item (name, identifying numbers, date issued, issuing authority); (3) circumstances of loss (where, when, how discovered); (4) diligent search was made but item cannot be found; (5) affiant is executing this affidavit to attest to the truth of the foregoing and for all legal purposes this affidavit may serve.",
		"Signature of affiant.",
		"Subscribed and sworn to before a Notary Public.",
		"Notary details and commission information.",
	].join(" "),

	"Affidavit of Discrepancy": [
		"Title: AFFIDAVIT OF DISCREPANCY.",
		"Venue / Republic of the Philippines header.",
		"Personal circumstances of affiant.",
		"Body: (1) affiant is the same person appearing in Document A (description, date, issuing authority) and Document B (description, date, issuing authority); (2) the discrepancy in [name / date of birth / other field] between the two documents is due to [reason]; (3) both documents refer to one and the same person — the affiant; (4) affiant executes this affidavit to attest to the truth and for whatever legal purpose this may serve.",
		"Affiant signature.",
		"Subscribed and sworn before Notary Public.",
	].join(" "),

	"Affidavit of Name Discrepancy (Stocks)": [
		"Title: AFFIDAVIT (Name Discrepancy).",
		"Venue / Republic of the Philippines header.",
		"Personal circumstances of affiant.",
		"Body: (1) affiant's name appears in various forms in records and stock documents; (2) enumerate the name variations and the documents where each appears; (3) all name variations refer to one and the same person — the affiant; (4) the variation was caused by [reason, e.g., clerical error, nickname usage]; (5) affiant executes this affidavit for all legal purposes.",
		"Affiant signature.",
		"Subscribed and sworn before Notary Public.",
	].join(" "),

	"Judicial Affidavit (Affirmation or Oath)": [
		"Title: JUDICIAL AFFIDAVIT.",
		"Court / Branch header: case title, case number, branch, city/province.",
		"Witness section: name, civil status, address, relationship to the case.",
		"Lawyer attestation: examining lawyer's name, PTR number, Roll number, address, party represented.",
		"Question and answer body: numbered Q&A format covering witness testimony.",
		"Witness signature and affirmation/oath.",
		"Lawyer attestation paragraph.",
		"Subscribed before Notary Public / Judge.",
	].join(" "),

	"Affidavit of Undertaking (LUC Form No. 2)": [
		"Title: AFFIDAVIT OF UNDERTAKING (Land Use Conversion — LUC Form No. 2).",
		"Venue / Republic of the Philippines header.",
		"Affiant: name, position, address of the applicant entity.",
		"Body undertakings numbered: (1) applicant will not displace current occupants during application period; (2) list of current occupants with lot areas occupied and compensation schedule; (3) applicant will develop in accordance with approved conversion order; (4) failure to comply results in revocation; (5) affiant binds applicant to these undertakings.",
		"Affiant signature and position.",
		"Subscribed and sworn before Notary Public.",
	].join(" "),

	"Affidavit of Undertaking with Minor": [
		"Title: AFFIDAVIT OF UNDERTAKING.",
		"Venue / Republic of the Philippines header.",
		"Affiant: name, age, civil status, address.",
		"Body: (1) affiant is the parent/guardian of the minor (name, age); (2) affiant undertakes full responsibility for the minor during [activity/travel/event]; (3) affiant will ensure the minor's safety and compliance with all requirements; (4) affiant executes this undertaking freely and voluntarily.",
		"Affiant signature.",
		"Subscribed and sworn before Notary Public.",
	].join(" "),

	"Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate": [
		"Title: AFFIDAVIT OF UNDERTAKING.",
		"Header referencing bar examination or applicable proceeding.",
		"Personal circumstances of affiant.",
		"Body: (1) affiant is a bar examinee / applicant; (2) affiant was unable to submit a PSA-certified copy of [birth/marriage] certificate due to [reason]; (3) affiant undertakes to submit the required PSA document within [period]; (4) affiant understands that failure to comply may result in [consequence]; (5) this affidavit is executed to explain the deficiency.",
		"Affiant signature.",
		"Subscribed and sworn before Notary Public.",
	].join(" "),

	"Omnibus Sworn Statement": [
		"Title: OMNIBUS SWORN STATEMENT (Republic Act 9184).",
		"Venue header.",
		"Identification of affiant: name, age, address, position/designation, name of bidder/entity.",
		"Declarations (numbered): (1) bidder is not blacklisted; (2) each signatory is authorized; (3) bidder has not been convicted of fraud; (4) no conflict of interest; (5) compliance with non-disclosure requirements; (6) compliance with labor laws; (7) declaration against collusion, bribery, and corruption.",
		"Affiant signature.",
		"Subscribed and sworn before Notary Public.",
	].join(" "),

	"Copy Certification": [
		"Title: COPY CERTIFICATION.",
		"Venue / Republic of the Philippines header.",
		"Certifying officer: name, position, office/agency.",
		"Certification body: I hereby certify that the attached document is a true and faithful reproduction of [document title / description] on file with this office.",
		"Purpose statement: this certification is issued for [purpose] and for whatever legal purpose this may serve.",
		"Date and place of issuance.",
		"Signature of certifying officer with designation.",
		"Official seal (if applicable).",
		"Notarial acknowledgment (if notarized).",
	].join(" "),

	"Verification and Certification Against Forum Shopping": [
		"Title: VERIFICATION AND CERTIFICATION AGAINST FORUM SHOPPING.",
		"Complainant / petitioner identification.",
		"Verification paragraph: I, [name], under oath, verify that I have read the complaint/petition and the allegations therein are true and correct based on my personal knowledge and authentic records.",
		"Certification against forum shopping: I certify that: (1) I have not filed any action involving the same issues in any court, tribunal, or quasi-judicial agency; (2) to my knowledge no such action is pending; (3) if I should learn that a similar action has been filed, I will report that fact within five days.",
		"Signatory signature.",
		"Subscribed and sworn before Notary Public.",
	].join(" "),

	"Petition for Voluntary Confinement for Treatment": [
		"Title: PETITION FOR VOLUNTARY SUBMISSION TO CONFINEMENT, TREATMENT AND REHABILITATION (Annex D, RA 9165).",
		"Court / agency heading.",
		"Petitioner: name, age, civil status, address.",
		"Prayer: petitioner voluntarily submits to confinement and treatment in [facility].",
		"Body: (1) petitioner is a drug dependent as defined under RA 9165; (2) petitioner desires to be rehabilitated; (3) petitioner voluntarily submits to a treatment and rehabilitation program; (4) specific facility requested for confinement.",
		"Verification: petitioner under oath affirms allegations are true.",
		"Petitioner signature with counsel details.",
	].join(" "),

	"GSIS Board of Trustees Petition": [
		"Title: PETITION.",
		"Addressee: The Board of Trustees, Government Service Insurance System.",
		"Petitioner identification: name, position, agency, GSIS number.",
		"Statement of Facts: numbered paragraphs detailing the factual background.",
		"Arguments / Discussion: legal and factual grounds for the petition.",
		"Prayer: specific relief sought (e.g., reconsideration of denial, payment of claim, etc.).",
		"Verification and Certification Against Forum Shopping.",
		"Petitioner signature with date and address.",
	].join(" "),

	"Sworn Statement of Assets, Liabilities and Net Worth": [
		"Title: SWORN STATEMENT OF ASSETS, LIABILITIES AND NET WORTH (SALN).",
		"Declarant: name, position, agency/office, address.",
		"Part I — Assets: real properties (description, location, assessed value, current fair market value, year acquired, mode of acquisition); personal properties (description, year acquired, acquisition cost, current fair market value).",
		"Part II — Liabilities: nature of liability, name of creditor, outstanding balance.",
		"Part III — Net Worth: total assets minus total liabilities.",
		"Part IV — Business Interests and Financial Connections.",
		"Part V — Relatives in Government Service.",
		"Verification and oath: declarant affirms under penalty of perjury.",
		"Subscribed and sworn before Notary Public / administering officer.",
	].join(" "),

	"Affidavit of Desistance": [
		"Title: AFFIDAVIT OF DESISTANCE.",
		"Venue / Republic of the Philippines header.",
		"Personal circumstances of affiant.",
		"Body: (1) affiant filed a complaint against Respondent for [offense] (case title, criminal case number, court/branch); (2) affiant is voluntarily withdrawing the complaint; (3) reason for desistance (e.g., parties have amicably settled, matter has been resolved); (4) affiant requests the court/prosecutor to dismiss the case; (5) affiant executes this affidavit freely and without coercion.",
		"Affiant signature.",
		"Subscribed and sworn before Notary Public.",
	].join(" "),
}

/**
 * Returns the structural guide string for the given contract type,
 * or undefined if no matching template outline exists.
 */
export function getTemplateOutline(contractType: string): string | undefined {
	return TEMPLATE_OUTLINES[contractType.trim()]
}
