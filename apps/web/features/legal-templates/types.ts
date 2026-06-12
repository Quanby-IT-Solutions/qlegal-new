export type TemplateId =
	| "affidavit-of-loss"
	| "affidavit-of-discrepancy"
	| "sworn-affidavit-name-discrepancy"
	| "affidavit-of-undertaking"
	| "affidavit-of-undertaking-with-minor"
	| "sworn-statement-assets-liabilities-net-worth"
	| "affidavit-of-desistance"

export interface TemplateInfo {
	id: TemplateId
	title: string
	description: string
}

export const LEGAL_TEMPLATES: TemplateInfo[] = [
	{
		id: "affidavit-of-loss",
		title: "Affidavit of Loss",
		description:
			"Used to declare the loss of an important document or item and to report it to the appropriate authority.",
	},
	{
		id: "affidavit-of-discrepancy",
		title: "Affidavit of Discrepancy",
		description:
			"Declares that two documents with discrepant information pertain to one and the same person.",
	},
	{
		id: "sworn-affidavit-name-discrepancy",
		title: "Sworn Affidavit of Name Discrepancy",
		description:
			"Attests that different name variations in records and stock documents refer to one and the same person.",
	},
	{
		id: "affidavit-of-undertaking",
		title: "Affidavit of Undertaking (LUC Form No. 2)",
		description:
			"Template for land conversion undertaking with dynamic occupant lines and compensation schedule rows.",
	},
	{
		id: "affidavit-of-undertaking-with-minor",
		title: "Affidavit of Undertaking with Minor",
		description:
			"Affidavit for a companion undertaking responsibility for a minor during travel.",
	},
	{
		id: "sworn-statement-assets-liabilities-net-worth",
		title: "Sworn Statement of Assets, Liabilities and Net Worth",
		description:
			"Required statement of assets, liabilities, net worth, business interests, and relatives in government service.",
	},
	{
		id: "affidavit-of-desistance",
		title: "Affidavit of Desistance",
		description:
			"Affidavit for voluntary withdrawal of a criminal complaint and request for dismissal.",
	},
]

export interface AffidavitOfDesistanceData {
	cityMunicipality: string
	affiantName: string
	legalAge: string
	citizenship: string
	address: string
	lawViolation: string
	offense: string
	respondentName: string
	caseTitle: string
	criminalCaseNo: string
	courtBranchNo: string
	courtLocation: string
	desistanceReason: string
	withdrawalStatement: string
	dismissalRequest: string
	witnessDay: string
	witnessMonthYear: string
	witnessCityMunicipality: string
	affiantRole: string
	subscribedDay: string
	subscribedMonthYear: string
	subscribedCityMunicipality: string
	idType: string
	idNumber: string
}

export const defaultAffidavitOfDesistance: AffidavitOfDesistanceData = {
	cityMunicipality: "",
	affiantName: "",
	legalAge: "",
	citizenship: "Filipino",
	address: "",
	lawViolation: "Republic Act 10591",
	offense: "Attempted Murder",
	respondentName: "",
	caseTitle: "",
	criminalCaseNo: "",
	courtBranchNo: "",
	courtLocation: "",
	desistanceReason:
		"That after my sober and soul searching assessment and analysis of the incident, I realized that at the time I filed my complaint, I have not yet talked to the accused regarding his actions to me. But because of his repentance and fervent remorse about what he had done to me and not to mention his good deeds to my late mother, I am now forgiving accused and just avail of amicable settlement which we already had made;",
	withdrawalStatement:
		"That through this Affidavit, I am informing the assigned Public Prosecutor in this case that I am withdrawing my complaint.",
	dismissalRequest:
		"That I likewise request the Regional Trial Court to dismiss with prejudice the said criminal case, and I further manifest under oath that I am now desisting from pursuing or testifying against him in Court or in any other government entity or agency in connection with any possible criminal case against him.",
	witnessDay: "",
	witnessMonthYear: "",
	witnessCityMunicipality: "",
	affiantRole: "Complaining Witness",
	subscribedDay: "",
	subscribedMonthYear: "",
	subscribedCityMunicipality: "",
	idType: "Driver's License",
	idNumber: "",
}

export interface SwornStatementChildRow {
	name: string
	dateOfBirth: string
	age: string
}

export interface SwornStatementRealPropertyRow {
	description: string
	kind: string
	exactLocation: string
	assessedValue: string
	currentFairMarketValue: string
	acquisitionYear: string
	acquisitionMode: string
	acquisitionCost: string
}

export interface SwornStatementPersonalPropertyRow {
	description: string
	yearAcquired: string
	acquisitionCostAmount: string
}

export interface SwornStatementLiabilityRow {
	nature: string
	creditor: string
	outstandingBalance: string
}

export interface SwornStatementBusinessInterestRow {
	nameOfEntity: string
	businessAddress: string
	natureOfBusinessInterest: string
	dateOfAcquisition: string
}

export interface SwornStatementRelativeRow {
	name: string
	relationship: string
	position: string
	agencyOfficeAddress: string
}

export interface SwornStatementAssetsLiabilitiesNetWorthData {
	asOfDate: string
	filingType: "joint" | "separate" | "not-applicable"
	declarantFamilyName: string
	declarantFirstName: string
	declarantMiddleInitial: string
	declarantPosition: string
	declarantAgencyOffice: string
	declarantOfficeAddress: string
	spouseFamilyName: string
	spouseFirstName: string
	spouseMiddleInitial: string
	spousePosition: string
	spouseAgencyOffice: string
	spouseOfficeAddress: string
	householdChildren: SwornStatementChildRow[]
	realProperties: SwornStatementRealPropertyRow[]
	personalProperties: SwornStatementPersonalPropertyRow[]
	totalAssets: string
	liabilities: SwornStatementLiabilityRow[]
	totalLiabilities: string
	netWorth: string
	businessInterests: SwornStatementBusinessInterestRow[]
	relativesInGovernmentService: SwornStatementRelativeRow[]
	statementDate: string
	declarantGovIdType: string
	declarantGovIdNo: string
	declarantGovIdDateIssued: string
	spouseGovIdType: string
	spouseGovIdNo: string
	spouseGovIdDateIssued: string
	subscribedDay: string
	subscribedMonth: string
	subscribedYear: string
	subscribedLocation: string
	oathAdministeringName: string
}

export const defaultSwornStatementAssetsLiabilitiesNetWorth: SwornStatementAssetsLiabilitiesNetWorthData = {
	asOfDate: "",
	filingType: "not-applicable",
	declarantFamilyName: "",
	declarantFirstName: "",
	declarantMiddleInitial: "",
	declarantPosition: "",
	declarantAgencyOffice: "",
	declarantOfficeAddress: "",
	spouseFamilyName: "",
	spouseFirstName: "",
	spouseMiddleInitial: "",
	spousePosition: "",
	spouseAgencyOffice: "",
	spouseOfficeAddress: "",
	householdChildren: [
		{ name: "", dateOfBirth: "", age: "" },
		{ name: "", dateOfBirth: "", age: "" },
		{ name: "", dateOfBirth: "", age: "" },
		{ name: "", dateOfBirth: "", age: "" },
	],
	realProperties: [
		{
			description: "",
			kind: "",
			exactLocation: "",
			assessedValue: "",
			currentFairMarketValue: "",
			acquisitionYear: "",
			acquisitionMode: "",
			acquisitionCost: "",
		},
		{
			description: "",
			kind: "",
			exactLocation: "",
			assessedValue: "",
			currentFairMarketValue: "",
			acquisitionYear: "",
			acquisitionMode: "",
			acquisitionCost: "",
		},
	],
	personalProperties: [
		{ description: "", yearAcquired: "", acquisitionCostAmount: "" },
		{ description: "", yearAcquired: "", acquisitionCostAmount: "" },
		{ description: "", yearAcquired: "", acquisitionCostAmount: "" },
		{ description: "", yearAcquired: "", acquisitionCostAmount: "" },
	],
	totalAssets: "",
	liabilities: [
		{ nature: "", creditor: "", outstandingBalance: "" },
		{ nature: "", creditor: "", outstandingBalance: "" },
		{ nature: "", creditor: "", outstandingBalance: "" },
		{ nature: "", creditor: "", outstandingBalance: "" },
	],
	totalLiabilities: "",
	netWorth: "",
	businessInterests: [
		{ nameOfEntity: "", businessAddress: "", natureOfBusinessInterest: "", dateOfAcquisition: "" },
		{ nameOfEntity: "", businessAddress: "", natureOfBusinessInterest: "", dateOfAcquisition: "" },
		{ nameOfEntity: "", businessAddress: "", natureOfBusinessInterest: "", dateOfAcquisition: "" },
		{ nameOfEntity: "", businessAddress: "", natureOfBusinessInterest: "", dateOfAcquisition: "" },
	],
	relativesInGovernmentService: [
		{ name: "", relationship: "", position: "", agencyOfficeAddress: "" },
		{ name: "", relationship: "", position: "", agencyOfficeAddress: "" },
		{ name: "", relationship: "", position: "", agencyOfficeAddress: "" },
		{ name: "", relationship: "", position: "", agencyOfficeAddress: "" },
	],
	statementDate: "",
	declarantGovIdType: "",
	declarantGovIdNo: "",
	declarantGovIdDateIssued: "",
	spouseGovIdType: "",
	spouseGovIdNo: "",
	spouseGovIdDateIssued: "",
	subscribedDay: "",
	subscribedMonth: "",
	subscribedYear: "",
	subscribedLocation: "",
	oathAdministeringName: "",
}

export interface CompanionLine {
	name: string
	civilStatus: string
}

export interface AffidavitOfUndertakingWithMinorData {
	companionLines: CompanionLine[]
	companionAddress: string
	companionLegalAge: string
	minorFirstName: string
	minorLastName: string
	minorRelationship: string
	minorParentFirstName: string
	minorParentLastName: string
	travelCountry: string
	travelDateStart: string
	travelPurpose: string
	returnDate: string
	returnCountry: string
	signatureDay: string
	signatureMonth: string
	signatureYear: string
	signatureLocation: string
	subscribedDay: string
	subscribedMonth: string
	subscribedYear: string
	subscribedLocation: string
	governmentIdType: string
	governmentIdNumber: string
	governmentIdDate: string
	docNo: string
	pageNo: string
	bookNo: string
	seriesOf: string
}

export const defaultAffidavitOfUndertakingWithMinor: AffidavitOfUndertakingWithMinorData = {
	companionLines: [
		{ name: "", civilStatus: "single" },
	],
	companionAddress: "",
	companionLegalAge: "",
	minorFirstName: "",
	minorLastName: "",
	minorRelationship: "",
	minorParentFirstName: "",
	minorParentLastName: "",
	travelCountry: "",
	travelDateStart: "",
	travelPurpose: "",
	returnDate: "",
	returnCountry: "Philippines",
	signatureDay: "",
	signatureMonth: "",
	signatureYear: "",
	signatureLocation: "",
	subscribedDay: "",
	subscribedMonth: "",
	subscribedYear: "",
	subscribedLocation: "",
	governmentIdType: "",
	governmentIdNumber: "",
	governmentIdDate: "",
	docNo: "",
	pageNo: "",
	bookNo: "",
	seriesOf: "",
}

export interface UndertakingPaymentRow {
	name: string
	amount: string
	paymentDue: string
}

export interface AffidavitOfUndertakingData {
	municipality: string
	province: string
	affiantName: string
	legalAge: string
	citizenship: string
	civilStatus: string
	spouseName: string
	address: string
	parcelCount: string
	personsMode: "none" | "with-persons"
	personsCount: string
	personNames: string[]
	paymentRows: UndertakingPaymentRow[]
	billboardCount: string
	applicantTin: string
	applicantCtcNo: string
	applicantPlace: string
	applicantDate: string
	subscribedDay: string
	subscribedPlace: string
	ctcIssuedOn: string
	ctcIssuedYear: string
	ctcIssuedAt: string
}

export const defaultAffidavitOfUndertaking: AffidavitOfUndertakingData = {
	municipality: "",
	province: "",
	affiantName: "",
	legalAge: "",
	citizenship: "",
	civilStatus: "single",
	spouseName: "",
	address: "",
	parcelCount: "",
	personsMode: "none",
	personsCount: "",
	personNames: [""],
	paymentRows: [
		{ name: "", amount: "", paymentDue: "" },
		{ name: "", amount: "", paymentDue: "" },
		{ name: "", amount: "", paymentDue: "" },
	],
	billboardCount: "",
	applicantTin: "",
	applicantCtcNo: "",
	applicantPlace: "",
	applicantDate: "",
	subscribedDay: "",
	subscribedPlace: "",
	ctcIssuedOn: "",
	ctcIssuedYear: "",
	ctcIssuedAt: "",
}

// Affidavit of Loss
export interface AffidavitOfLossData {
	city: string
	affiantName: string
	legalAge: string
	address: string
	itemDescription: string
	dateDay: string
	dateMonth: string
	dateYear: string
	numberOfItems: string
	itemType: string
	lossCircumstances: string
	searchDescription: string
	reportingTo: string
	witnessDay: string
	witnessMonth: string
	witnessYear: string
	witnessCity: string
	// Notarial details
	swornDay: string
	swornMonth: string
	swornYear: string
	docNo: string
	pageNo: string
	bookNo: string
	seriesOf: string
}

export const defaultAffidavitOfLoss: AffidavitOfLossData = {
	city: "",
	affiantName: "",
	legalAge: "",
	address: "",
	itemDescription: "",
	dateDay: "",
	dateMonth: "",
	dateYear: "",
	numberOfItems: "",
	itemType: "",
	lossCircumstances: "",
	searchDescription: "",
	reportingTo: "",
	witnessDay: "",
	witnessMonth: "",
	witnessYear: "",
	witnessCity: "",
	swornDay: "",
	swornMonth: "",
	swornYear: "",
	docNo: "",
	pageNo: "",
	bookNo: "",
	seriesOf: "",
}

// Affidavit of Discrepancy
export interface DiscrepancyDocument {
	type: string
	issuedOn: string
	issuedAt: string
	valueShown: string
}

export interface AffidavitOfDiscrepancyData {
	affiantName: string
	civilStatus: string
	spouseName: string
	address: string
	discrepancyType: string
	documents: DiscrepancyDocument[]
	signatureDate: string
	signatureCity: string
	jurisdiction1: string
	jurisdiction2: string
	jurisdiction3: string
	swornDate: string
	swornAt: string
	passportNo: string
	passportIssuedIn: string
	passportIssuedOn: string
	validUntil: string
	notaryDate: string
	serviceNo: string
	orNo: string
	feePaid: string
}

export const defaultAffidavitOfDiscrepancy: AffidavitOfDiscrepancyData = {
	affiantName: "",
	civilStatus: "single",
	spouseName: "",
	address: "",
	discrepancyType: "",
	documents: [
		{ type: "", issuedOn: "", issuedAt: "", valueShown: "" },
		{ type: "", issuedOn: "", issuedAt: "", valueShown: "" },
	],
	signatureDate: "",
	signatureCity: "",
	jurisdiction1: "",
	jurisdiction2: "",
	jurisdiction3: "",
	swornDate: "",
	swornAt: "",
	passportNo: "",
	passportIssuedIn: "",
	passportIssuedOn: "",
	validUntil: "",
	notaryDate: "",
	serviceNo: "",
	orNo: "",
	feePaid: "",
}

// Sworn Affidavit of Name Discrepancy
export interface SwornAffidavitNameDiscrepancyData {
	city: string
	province: string
	affiantName: string
	civilStatus: string
	address: string
	stockCertificateNo: string
	nameAppearedAs: string
	recordsName: string
	explanations: string[]
	name1: string
	name2: string
	name3: string
	companyName: string
	signDay: string
	signMonth: string
	signYear: string
	signCity: string
	swornDate: string
	swornAt: string
	docNo: string
	pageNo: string
	bookNo: string
	seriesOf: string
}

export const defaultSwornAffidavitNameDiscrepancy: SwornAffidavitNameDiscrepancyData = {
	city: "",
	province: "",
	affiantName: "",
	civilStatus: "single",
	address: "",
	stockCertificateNo: "",
	nameAppearedAs: "",
	recordsName: "",
	explanations: [""],
	name1: "",
	name2: "",
	name3: "",
	companyName: "",
	signDay: "",
	signMonth: "",
	signYear: "",
	signCity: "",
	swornDate: "",
	swornAt: "",
	docNo: "",
	pageNo: "",
	bookNo: "",
	seriesOf: "",
}
