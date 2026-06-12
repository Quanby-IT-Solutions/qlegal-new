export type TemplateId =
	| "affidavit-of-loss"
	| "affidavit-of-discrepancy"
	| "sworn-affidavit-name-discrepancy"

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
]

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
	explanation2: string
	explanation3: string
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
	explanation2: "",
	explanation3: "",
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
