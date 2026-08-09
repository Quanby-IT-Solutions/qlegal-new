export interface EnpGuideExternalLink {
	label: string
	href: string
}

export interface EnpGuideStep {
	title: string
	paragraphs: string[]
	bullets?: string[]
	links?: EnpGuideExternalLink[]
	note?: string
}

export interface EnpGuideCta {
	label: string
	href: string
	variant: "default" | "outline" | "secondary"
	description: string
}

export const ENP_COMMISSION_GUIDE = {
	title: "Become an Electronic Notary Public (ENP)",
	subtitle:
		"Provide secure, convenient electronic notarization through QLegal.",
	intro: [
		"Are you a Philippine lawyer interested in providing electronic notarization services?",
		"Apply for an Electronic Notarial Commission (ENC) with the Supreme Court of the Philippines and enroll with QLegal, an Electronic Notarization Facility (ENF), to conduct electronic notarial acts through a secure digital platform.",
		"Electronic notarization is governed by the Supreme Court's Rules on Electronic Notarization, A.M. No. 24-10-14-SC. It is an alternative to traditional notarization and applies to eligible electronic documents.",
	],
	whoCanApply: {
		title: "Who Can Apply?",
		intro:
			"You may apply for an Electronic Notarial Commission if you meet the qualifications prescribed by the Supreme Court.",
		qualificationsIntro: "An applicant must:",
		qualifications: [
			"Be a Member of the Philippine Bar in good standing;",
			"Be compliant with Mandatory Continuing Legal Education (MCLE) requirements;",
			"Be compliant with Unified Legal Aid Service (ULAS) requirements;",
			"Have been a resident of the Philippines for at least one (1) year;",
			"Maintain a regular place of work or business anywhere in the Philippines; and",
			"Not have been convicted by final judgment of any crime involving moral turpitude.",
		],
		important:
			"Enrollment with QLegal does not by itself make a lawyer an Electronic Notary Public. The Electronic Notarial Commission is issued by the Supreme Court through its Electronic Notary Services.",
		journeyHref: "https://sc.judiciary.gov.ph/enotarization/enp-journey/",
	},
	whatYouWillNeed: {
		title: "What You Will Need",
		intro:
			"The Supreme Court currently identifies the following documentary requirements for an ENP application:",
		requirements: [
			"Passport-sized photograph taken within 30 days prior to filing the application;",
			"Proof of payment of the application fee through the Judiciary ePayment System (JePS);",
			"Certificate of Good Standing issued by the Office of the Bar Confidant (OBC);",
			"Certificate of No Pending Case issued by the Integrated Bar of the Philippines (IBP);",
			"Affidavit of Undertaking to Execute Notarial Acts in accordance with the Rules on Electronic Notarization;",
			"Affidavit of Undertaking to comply with the Electronic Notarization Data Sharing Guidelines;",
			"Digital copy of your Electronic Notarial Seal; and",
			"Electronic Facility Provider Certification through QLegal onboarding.",
		],
		assistance:
			"QLegal can assist you with the QLegal enrollment process and the applicable Electronic Facility Provider Certification.",
	},
	processTitle: "How the QLegal + Supreme Court Process Works",
	steps: [
		{
			title: "Step 1: Create Your QLegal Account",
			paragraphs: [
				"Create your professional QLegal account and complete your ENP profile.",
				"During enrollment, you will complete the required QLegal onboarding and orientation covering the QLegal ENF, its available functions and features, and the electronic notarization workflow.",
				"Upon successful completion of the applicable QLegal enrollment requirements, QLegal will issue your Electronic Facility Provider Certification, which you may include among the documentary requirements for your Supreme Court ENP application.",
			],
			note: "Your QLegal certification is not an Electronic Notarial Commission. The authority to commission an ENP remains with the Supreme Court.",
		},
		{
			title: "Step 2: Register for a Philippine Judiciary Platform (PJP) Account",
			paragraphs: [
				"Before submitting your ENP application, register for an account with the Philippine Judiciary Platform (PJP).",
				"According to the Supreme Court, Philippine Bar members registering with the PJP should prepare:",
			],
			bullets: [
				"Latest unretouched photograph;",
				"Government-issued ID, front and back; and",
				"Company ID or a second government-issued ID, front and back.",
			],
			links: [
				{
					label: "PJP / eNotary Application Portal",
					href: "https://sc.judiciary.gov.ph/enotarization/enp-application-portal/",
				},
			],
			note: "The Supreme Court states that applicants may use a valid professional email address and are not limited to a PJ365 email address.",
		},
		{
			title: "Step 3: Prepare Your Supreme Court ENP Application",
			paragraphs: [
				"Complete the Supreme Court's Electronic Notarial Commission application and prepare all required supporting documents.",
				"The Supreme Court's current ENP application process consists of:",
			],
			bullets: [
				"PJP account registration;",
				"Access to the eNotary Portal;",
				"Completion of the eNotary Application Form;",
				"Uploading of the documentary requirements;",
				"Submission of the application;",
				"Processing of the application;",
				"Posting of notice and conduct of a Virtual Summary Hearing, including the applicable opposition process;",
				"Action by the Electronic Notary Administrator (ENA); and",
				"Issuance of the Electronic Notarial Commission if the application is approved.",
			],
			links: [
				{
					label: "Judiciary ePayment System (JePS)",
					href: "https://epayment.judiciary.gov.ph/",
				},
				{
					label: "eNotary Application Portal",
					href: "https://sc.judiciary.gov.ph/enotarization/enp-application-portal/",
				},
				{
					label: "eNotary Application Form",
					href: "https://sc.judiciary.gov.ph/enotarization/enp-application-form/",
				},
				{
					label: "Supreme Court eNotary Resources",
					href: "https://sc.judiciary.gov.ph/enotarization/enp-journey/",
				},
			],
			note: "Applicants should always use the current links and instructions published by the Supreme Court, as online portals and procedures may be updated.",
		},
		{
			title: "Step 4: Complete the Supreme Court Commissioning Process",
			paragraphs: [
				"After submission, your application will undergo the Supreme Court's prescribed review and commissioning process.",
				"This includes the applicable notice, Virtual Summary Hearing, opposition period/process, and action by the Electronic Notary Administrator.",
				"QLegal does not determine whether an applicant is qualified for an Electronic Notarial Commission and cannot guarantee approval.",
				"The Supreme Court determines whether an applicant is granted an Electronic Notarial Commission.",
			],
		},
		{
			title: "Step 5: Receive Your Electronic Notarial Commission",
			paragraphs: [
				"If your application is approved, the Supreme Court will issue your Electronic Notarial Commission (ENC).",
				"Once commissioned, you become an Electronic Notary Public (ENP) authorized to perform electronic notarial acts in accordance with the Rules on Electronic Notarization.",
				"The Supreme Court states that a commissioned ENP may perform electronic notarial acts for principals located anywhere in the Philippines.",
				"An ENP may also perform Remote Electronic Notarization for a principal located outside the Philippines when the conditions prescribed by the Supreme Court are satisfied, including the principal's presence at a Philippine embassy, consular office, or Philippine Honorary Consul's office and confirmation by the designated officer.",
			],
		},
		{
			title: "Step 6: Activate Your QLegal ENP Account",
			paragraphs: [
				"After receiving your Electronic Notarial Commission, upload your commission status certificate in your QLegal account. QLegal will verify your commissioned ENP status and, upon completion of the applicable activation requirements, your QLegal ENP account will become active.",
				"Your account may then provide access to the applicable QLegal electronic notarization functions and services. QLegal is an Electronic Notarization Facility; it does not issue the Electronic Notarial Commission.",
			],
		},
		{
			title: "Step 7: Start Electronic Notarization",
			paragraphs: [
				"Once your QLegal ENP account has been activated, you may use QLegal's accredited Electronic Notarization Facility to perform electronic notarial acts authorized under the Rules.",
				"The Supreme Court's Rules on Electronic Notarization cover:",
			],
			bullets: [
				"Acknowledgment by Electronic Means",
				"Affirmation or Oath by Electronic Means",
				"Jurat by Electronic Means",
				"Signature Witnessing by Electronic Means",
			],
			note: "Notarial wills and depositions are not covered by the Rules on Electronic Notarization.",
		},
	] satisfies EnpGuideStep[],
	ienRen: {
		title: "IEN and REN under the Supreme Court framework",
		items: [
			{
				label: "IEN",
				text: "the principal and witnesses, if any, physically appear before the ENP while using the ENF.",
			},
			{
				label: "REN",
				text: "the principal and witnesses, if any, appear before the ENP through the ENF's videoconferencing facility.",
			},
		],
		support:
			"QLegal supports the electronic notarization workflow through the applicable In-Person Electronic Notarization (IEN) and/or Remote Electronic Notarization (REN) capabilities of the ENF.",
	},
	whatQLegalProvides: {
		title: "What QLegal Provides",
		intro:
			"As an ENF, QLegal is designed to provide the secure technology and features required for electronic notarization, subject to the applicable Supreme Court Rules and Guidelines.",
		capabilitiesIntro: "These include capabilities such as:",
		capabilities: [
			"Electronic document upload and management;",
			"Secure document viewing and transmission;",
			"Electronic signatures;",
			"Electronic Notarial Seal;",
			"e-KYC and identity verification;",
			"Multi-factor authentication;",
			"Liveness detection and anti-spoofing;",
			"Secure videoconferencing for REN;",
			"Geolocation;",
			"VPN detection and blocking;",
			"Real-time document viewing and signing;",
			"Electronic Notarial Book functionality;",
			"Transaction records and audit trails; and",
			"Other applicable support and compliance features.",
		],
		note: "The Supreme Court's ENF requirements specifically identify capabilities including IEN/REN functionality, e-KYC, MFA, liveness/anti-spoofing, electronic signatures and seals, secure document handling, HD videoconferencing, minimum internet-speed information, geolocation, and VPN detection/blocking.",
	},
	cta: {
		title: "Ready to Become a QLegal Electronic Notary Public?",
		subtitle: "Start your QLegal ENP enrollment today.",
		actions: [
			{
				label: "Start ENP Enrollment",
				href: "/register",
				variant: "default",
				description: "Create your QLegal account and begin ENP enrollment.",
			},
			{
				label: "Activate My QLegal ENP Account",
				href: "/login",
				variant: "outline",
				description: "Already have an Electronic Notarial Commission?",
			},
			{
				label: "Contact QLegal Support",
				href: "/talk-to-sales",
				variant: "secondary",
				description: "Need assistance with your application?",
			},
		] satisfies EnpGuideCta[],
	},
} as const
