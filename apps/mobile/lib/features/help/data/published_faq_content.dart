// GENERATED FILE — DO NOT EDIT BY HAND.
//
// Run `node scripts/mobile/faq-content-sync.mjs` to regenerate it from the web copy in
// `apps/web/features/home/lib/`. These are the Client's published answers: the app shows
// the same words as the website, because a caller who read one and is told the other is
// being given two answers to one question.

import 'package:mobile/features/help/domain/published_faq.dart';

/// The categories the website groups its questions under, in its order.
const List<String> publishedFaqCategories = <String>[
  'Enrollment',
  'Fees',
  'Account',
  'Commission',
  'Policies',
  'Documents',
];

/// Every published question, in the order the website lists them (FR-SUP-05).
const List<PublishedFaq> publishedFaqs = <PublishedFaq>[
  PublishedFaq(
    id: 'choose-the-qlegal-account-that-fits-your-needs',
    category: 'Enrollment',
    question: 'Choose the QLegal Account That Fits Your Needs',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Whether you need a document notarized, manage notarization services for your organization, or are a lawyer planning to become a Commissioned Electronic Notary Public (ENP), QLegal provides an account designed for you.',
      ),
      FaqHeading('Individual Account'),
      FaqParagraph(
        'Create a Free Account to access QLegal\'s notarization services, manage your documents, book appointments, and connect with an Electronic Notary Public.',
      ),
      FaqHeading('Business Account'),
      FaqParagraph(
        'Designed for law firms, ENPs, IBP Chapters, private enterprises, and government agencies that need team-based, scalable, and enterprise notarization solutions. Talk to Sales — our team reviews your inquiry and documents, prepares your enterprise application, and sends your organization a secure application link.',
      ),
      FaqHeading('Applicant-ENP Account'),
      FaqParagraph(
        'Apply as an ENP subject to QLegal\'s verification and onboarding requirements.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-long-does-it-take-to-obtain-the-electronic-facility-prov',
    category: 'Enrollment',
    question:
        'How long does it take to obtain the Electronic Facility Provider Certification?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'QLegal\'s Electronic Facility Provider Certification is intended to confirm that the applicant has completed the applicable QLegal enrollment/orientation requirements and is enrolled with QLegal as an ENP user.',
      ),
      FaqHeading('Expected QLegal processing time'),
      FaqNote('[INSERT QLEGAL APPROVED PROCESSING TIME]'),
      FaqParagraph('For example:'),
      FaqBullets(<String>[
        'Standard processing: Within [X] business days after QLegal receives the applicant\'s complete requirements.',
        'Applications with incomplete, inconsistent, or unverifiable information may require additional processing time.',
      ]),
      FaqHeading('Important distinction'),
      FaqParagraph(
        'The QLegal certification timeline is separate from the Supreme Court\'s ENP commissioning timeline.',
      ),
      FaqParagraph(
        'QLegal cannot guarantee the time required by the Supreme Court to review, hear, approve, or issue an Electronic Notarial Commission.',
      ),
      FaqParagraph(
        'The Supreme Court\'s published ENP process includes account registration, submission of the eNotary application and documents, processing, posting of notice, virtual summary hearing/opposition, action on the application, and issuance of the commission if approved.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'does-qlegal-require-a-subscription-fee',
    category: 'Fees',
    question: 'Does QLegal require a subscription fee?',
    blocks: <FaqBlock>[
      FaqHeading('Individual Accounts'),
      FaqParagraph(
        'No. QLegal does not charge a subscription fee. You only pay when you request notarization services through a QLegal ENP Partner. The applicable notarial service fee and Documentary Stamp Tax (DST), if applicable, will be included in the quotation provided by the ENP and paid directly to the ENP. QLEGAL does not perform notarization. Only the ENP performs notarization.',
      ),
      FaqHeading('ENP Partners'),
      FaqParagraph(
        'There is also no subscription fee. However, to perform notarization transactions through QLegal, certified ENPs must purchase Quanby Tokens (Qredits), a non-monetary consumption unit used for notarization sessions. One (1) Quanby Token is priced at ₱50. Session consumption is 1 Qredit per signer (including the ENP).',
      ),
      FaqParagraph(
        'Once certified, ENPs may purchase Quanby Tokens directly from their QLegal dashboard through bank transfer or online payment. They may request a discount by messaging QLegal Sales in their messaging tab.',
      ),
      FaqHeading('Business Accounts'),
      FaqParagraph(
        'Fees depend on the organization\'s specific requirements, including customization, additional features, integrations, storage, and other enterprise services. QLegal will provide a custom proposal detailing the applicable fees and commercial terms before implementation.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'does-qlegal-offer-free-onboarding-for-enps-and-business-acco',
    category: 'Fees',
    question:
        'Does QLegal offer free onboarding for ENPs and Business Accounts?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. QLegal offers free onboarding for ENPs and Business Accounts, subject to the applicable terms and availability of the onboarding program.',
      ),
      FaqParagraph(
        'This includes initial platform orientation, account setup, and guidance on using QLegal\'s key features and workflows.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'does-qlegal-provide-orientation-and-platform-demonstrations-',
    category: 'Fees',
    question:
        'Does QLegal provide orientation and platform demonstrations for ENPs and businesses?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. QLegal provides platform orientation and demonstrations for ENPs, law firms, businesses, and organizations. To request an orientation or demo, simply click Book a Demo and choose your preferred date and time with the QLegal Team.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-much-does-qlegal-charge-per-notarial-transaction-to-the-',
    category: 'Fees',
    question:
        'How much does QLegal charge per notarial transaction to the client needing notarization?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'QLegal does not charge Individual Users a notarial service fee. QLegal operates as an Electronic Notarization Facility (ENF) and does not directly provide notarial services to individual clients.',
      ),
      FaqParagraph(
        'The certified and commissioned Electronic Notary Public (ENP) provides the notarial service and determines the applicable notarial service fee, which is quoted and paid directly by the client to the ENP. Documentary Stamp Tax (DST), if applicable, may also apply.',
      ),
      FaqParagraph(
        'QLegal directly transacts with ENPs, law firms, businesses, government agencies, and enterprises for its electronic notarization facility and related services.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'does-qlegal-require-a-minimum-subscription-period-or-a-minim',
    category: 'Fees',
    question:
        'Does QLegal require a minimum subscription period or a minimum number of transactions?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'No. QLegal does not require a minimum transaction commitment or a minimum number of notarization transactions.',
      ),
      FaqHeading('Individual Accounts'),
      FaqParagraph(
        'No subscription fee and no minimum transaction requirement. Pay only when you request notarization through a QLegal ENP Partner.',
      ),
      FaqHeading('Applicant-ENPs and Commissioned ENPs'),
      FaqParagraph(
        'No subscription fee and no minimum transaction commitment. ENPs only need to maintain sufficient Quanby Tokens to perform notarization transactions through QLegal.',
      ),
      FaqHeading('Business Accounts'),
      FaqParagraph(
        'Commercial terms, including any applicable subscription, service, or transaction arrangements, are customized based on the organization\'s requirements and stated in the QLegal proposal.',
      ),
      FaqParagraph(
        'There is no mandatory minimum transaction volume or commitment unless specifically agreed upon under a Business Account proposal or applicable commercial agreement.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-is-included-in-the-qlegal-enp-account',
    category: 'Account',
    question: 'What is included in the QLegal ENP account?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'A QLegal ENP account is designed to provide the technology and administrative tools necessary to conduct electronic notarization through an accredited ENF.',
      ),
      FaqParagraph('Depending on the selected plan, features may include:'),
      FaqHeading('ENP Dashboard'),
      FaqBullets(<String>[
        'Active and completed transactions',
        'Pending notarizations',
        'Scheduled appointments',
        'Client/principal management',
        'Notifications',
        'Transaction history',
      ]),
      FaqHeading('Electronic Notarial Book'),
      FaqParagraph(
        'QLegal provides functionality for maintaining the ENP\'s Electronic Notarial Book, subject to the applicable Supreme Court requirements.',
      ),
      FaqParagraph(
        'The Supreme Court requires ENPs to maintain a duplicate copy of the Electronic Notarial Book until expiration of the commission.',
      ),
      FaqHeading('Scheduling'),
      FaqParagraph('ENPs can manage:'),
      FaqBullets(<String>[
        'Appointment schedules',
        'Client invitations',
        'Notarization sessions',
        'IEN appointments',
        'REN appointments',
      ]),
      FaqHeading('Secure Videoconferencing'),
      FaqParagraph(
        'QLegal supports the applicable electronic notarization workflow, including remote electronic notarization where permitted.',
      ),
      FaqParagraph(
        'The Supreme Court recognizes both In-Person Electronic Notarization (IEN) and Remote Electronic Notarization (REN).',
      ),
      FaqHeading('Electronic Identity Verification'),
      FaqParagraph('QLegal may provide:'),
      FaqBullets(<String>[
        'e-KYC',
        'Identity document verification',
        'Multi-factor authentication',
        'Facial verification',
        'Liveness detection',
        'Other required security controls',
      ]),
      FaqParagraph(
        'These are particularly important because the Supreme Court\'s ENF requirements include e-KYC, MFA, and liveness/anti-spoofing capabilities.',
      ),
      FaqHeading('Electronic Signatures and Notarial Seal'),
      FaqParagraph(
        'The platform supports the applicable electronic signature and electronic notarial seal processes required for electronic notarization.',
      ),
      FaqHeading('Audit Trail'),
      FaqParagraph(
        'QLegal maintains transaction-related records necessary to establish the sequence and integrity of the electronic notarization process.',
      ),
      FaqHeading('Document Storage'),
      FaqParagraph(
        'QLegal provides secure storage of electronic notarization records according to the applicable service plan and retention requirements.',
      ),
      FaqHeading('Reporting and Compliance'),
      FaqParagraph(
        'QLegal is designed to support ENP compliance and applicable reporting requirements.',
      ),
      FaqParagraph(
        'The Supreme Court\'s current FAQ states that, before the Supreme Court Central Notarial Database becomes operational, ENPs have monthly reporting obligations involving certified electronic copies of the Electronic Notarial Book and corresponding notarized documents. Once the Central Notarial Database becomes operational, transmission from the ENF is expected to become automatic.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-happens-if-i-want-to-leave-qlegal-and-transfer-my-recor',
    category: 'Account',
    question:
        'What happens if I want to leave QLegal and transfer my records to another ENF?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'An ENP may discontinue use of QLegal subject to the applicable QLegal Terms and Conditions.',
      ),
      FaqParagraph(
        'QLegal\'s record-transfer process should provide for the secure export or transfer of records that the ENP is legally entitled or required to retain.',
      ),
      FaqHeading('Recommended QLegal exit process'),
      FaqSteps(<String>[
        'ENP submits a record-transfer request.',
        'QLegal verifies the ENP\'s identity and authority.',
        'QLegal identifies the records covered by the request.',
        'Records are exported in an appropriate electronic format.',
        'QLegal provides the records securely to the ENP or authorized recipient.',
      ]),
      FaqParagraph(
        'QLegal maintains records only for the period required by law, regulation, contractual obligations, or its applicable retention policy.',
      ),
      FaqParagraph(
        'QLegal should not represent that all records can simply be deleted upon cancellation, because ENPs have continuing record-retention obligations.',
      ),
      FaqParagraph(
        'The Supreme Court states that ENPs must retain copies of electronically notarized documents for the duration of their commission unless a court orders a longer retention period, and must retain a duplicate copy of the Electronic Notarial Book until expiration of the commission.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-are-qlegal-s-terms-and-conditions-and-privacy-policy',
    category: 'Enrollment',
    question: 'What are QLegal\'s Terms and Conditions and Privacy Policy?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Before completing enrollment, applicant-ENPs should be provided with access to:',
      ),
      FaqBullets(<String>[
        'QLegal Terms and Conditions;',
        'ENP Enrollment Agreement;',
        'Privacy Policy;',
        'Data Processing/Privacy Notice;',
        'Subscription Agreement, if applicable;',
        'Schedule of Fees;',
        'Record Retention Policy;',
        'Cancellation and Refund Policy;',
        'Service-Level Agreement, if applicable;',
        'Business Continuity/Disaster Recovery Policy, where applicable; and',
        'Record Export/Transfer Procedure.',
      ]),
      FaqParagraph(
        'QLegal should ensure that these documents are readily accessible from the ENP dashboard and website.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-is-qlegal-s-service-level-commitment',
    category: 'Account',
    question: 'What is QLegal\'s service-level commitment?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'QLegal\'s applicable service-level commitments are stated in its Service-Level Agreement (SLA) or Terms and Conditions.',
      ),
      FaqParagraph('The SLA should specify:'),
      FaqBullets(<String>[
        'Platform availability;',
        'Scheduled maintenance;',
        'System maintenance notifications;',
        'Incident response;',
        'Technical support;',
        'Security incident procedures;',
        'Service interruptions;',
        'Disaster recovery;',
        'Business continuity; and',
        'Escalation procedures.',
      ]),
      FaqHeading('Current QLegal SLA'),
      FaqBullets(<String>[
        'Platform Availability Target: [99.X%]',
        'Support Hours: [INSERT]',
        'Critical Incident Response: [INSERT]',
        'Standard Support: [INSERT]',
      ]),
    ],
  ),
  PublishedFaq(
    id: 'does-qlegal-provide-an-orientation-or-demonstration-for-appl',
    category: 'Enrollment',
    question:
        'Does QLegal provide an orientation or demonstration for applicant-ENPs?',
    blocks: <FaqBlock>[
      FaqParagraph('Yes.'),
      FaqParagraph(
        'QLegal should offer applicant-ENPs an orientation covering:',
      ),
      FaqHeading('1. QLegal Platform'),
      FaqBullets(<String>[
        'ENP dashboard',
        'Account management',
        'Scheduling',
        'Transactions',
      ]),
      FaqHeading('2. Electronic Notarization Workflow'),
      FaqBullets(<String>[
        'IEN',
        'REN',
        'Principal onboarding',
        'Witness onboarding',
        'Identity verification',
        'Electronic signing',
        'Electronic notarial seal',
      ]),
      FaqHeading('3. Compliance'),
      FaqBullets(<String>[
        'Electronic Notarial Book',
        'Audit trails',
        'Document retention',
        'Reporting',
        'Data privacy',
      ]),
      FaqHeading('4. Security'),
      FaqBullets(<String>[
        'Authentication',
        'e-KYC',
        'MFA',
        'Liveness detection',
        'Transaction security',
      ]),
      FaqHeading('5. Fees'),
      FaqBullets(<String>[
        'Subscription',
        'Transaction charges',
        'Client payment',
        'ENP payment',
        'Third-party fees',
      ]),
    ],
  ),
  PublishedFaq(
    id: 'can-i-request-a-qlegal-trial-account',
    category: 'Enrollment',
    question: 'Can I request a QLegal trial account?',
    blocks: <FaqBlock>[
      FaqHeading('Recommended policy'),
      FaqParagraph(
        'Yes. QLegal may provide applicant-ENPs with a demo, sandbox, or limited trial account, subject to availability and the applicable terms.',
      ),
      FaqParagraph('A trial account may allow the applicant to experience:'),
      FaqBullets(<String>[
        'ENP dashboard;',
        'Client onboarding;',
        'Document upload;',
        'Scheduling;',
        'Videoconferencing;',
        'Identity verification;',
        'Electronic signing;',
        'Transaction workflow; and',
        'Reporting features.',
      ]),
      FaqParagraph(
        'Trial accounts are for demonstration/testing purposes and should not be represented as authorization to perform actual electronic notarial acts unless the lawyer has been duly commissioned and the applicable QLegal account has been activated for production use.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'do-i-need-an-existing-traditional-notarial-commission-before',
    category: 'Commission',
    question:
        'Do I need an existing traditional Notarial Commission before applying as an ENP?',
    blocks: <FaqBlock>[
      FaqParagraph('No.'),
      FaqParagraph(
        'The Supreme Court expressly states that an existing commission under the 2004 Rules on Notarial Practice is not a prerequisite for applying for an Electronic Notarial Commission. However, a traditional notarial commission does not automatically authorize electronic notarization.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-use-qlegal-if-i-am-already-commissioned-as-a-tradition',
    category: 'Commission',
    question:
        'Can I use QLegal if I am already commissioned as a traditional Notary Public?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes, provided that you separately obtain an Electronic Notarial Commission from the Supreme Court.',
      ),
      FaqParagraph(
        'A traditional notarial commission and an Electronic Notarial Commission are separate authorities.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-use-another-enf-while-i-am-enrolled-with-qlegal',
    category: 'Enrollment',
    question: 'Can I use another ENF while I am enrolled with QLegal?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'The Supreme Court\'s FAQ states that ENPs can use different ENFs.',
      ),
      FaqParagraph(
        'QLegal\'s applicable Terms and Conditions should govern any QLegal-specific subscription, exclusivity, pricing, or account restrictions.',
      ),
      FaqParagraph(
        'QLegal does not claim to restrict an ENP\'s use of other Supreme Court-accredited ENFs except where an applicable contractual arrangement expressly provides otherwise.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-qlegal-guarantee-that-my-enp-application-will-be-approve',
    category: 'Commission',
    question: 'Can QLegal guarantee that my ENP application will be approved?',
    blocks: <FaqBlock>[
      FaqParagraph('No.'),
      FaqParagraph(
        'QLegal can assist an applicant in completing the applicable QLegal onboarding and obtaining the Electronic Facility Provider Certification required for the ENP application.',
      ),
      FaqParagraph(
        'However, the Supreme Court, rather than QLegal, determines whether an applicant is granted an Electronic Notarial Commission.',
      ),
      FaqParagraph('QLegal therefore cannot guarantee:'),
      FaqBullets(<String>[
        'Approval of an ENP application;',
        'The date of approval;',
        'The duration of Supreme Court processing; or',
        'The issuance of an Electronic Notarial Commission.',
      ]),
    ],
  ),
  PublishedFaq(
    id: 'what-documents-do-i-need-to-submit-to-the-supreme-court',
    category: 'Commission',
    question: 'What documents do I need to submit to the Supreme Court?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'The Supreme Court currently identifies the following ENP documentary requirements:',
      ),
      FaqBullets(<String>[
        'Passport-sized photograph taken within 30 days before filing;',
        'JePS payment receipt;',
        'Certificate of Good Standing issued by the Office of the Bar Confidant;',
        'Certificate of No Pending Case issued by the IBP;',
        'Affidavit of Undertaking to execute notarial acts according to the eNotarization Rules;',
        'Affidavit of Undertaking to comply with the eNotarization Data Sharing Guidelines;',
        'Digital copy of the Electronic Notarial Seal; and',
        'Electronic Facility Provider Certification.',
      ]),
      FaqParagraph(
        'QLegal may assist the applicant with the QLegal-related portion of this checklist but does not replace the Supreme Court\'s application process.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-documents-will-qlegal-provide-to-me',
    category: 'Enrollment',
    question: 'What documents will QLegal provide to me?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Upon successful enrollment, QLegal should provide or make available, as applicable:',
      ),
      FaqHeading('ENP Enrollment Documents'),
      FaqBullets(<String>[
        'QLegal ENP Enrollment Agreement',
        'Electronic Facility Provider Certification',
        'QLegal Terms and Conditions',
        'Privacy Policy',
        'Schedule of Fees',
        'ENP User Guide',
        'ENP Training/Orientation Materials',
        'Platform instructional materials',
        'Support/contact information',
        'Record export/transfer procedures',
        'Cancellation procedures',
      ]),
      FaqParagraph(
        'Where applicable, QLegal may also provide certificates confirming completion of required platform orientation or training.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'where-can-i-get-the-current-qlegal-enrollment-agreement-and-',
    category: 'Enrollment',
    question:
        'Where can I get the current QLegal enrollment agreement and fee schedule?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Applicant-ENPs may request the latest versions of the following:',
      ),
      FaqSteps(<String>[
        'QLegal ENP Enrollment Agreement',
        'QLegal Schedule of Fees',
        'QLegal Terms and Conditions',
        'QLegal Privacy Policy',
        'ENP User Guide',
        'ENP Orientation/Training Materials',
        'Electronic Facility Provider Certification template/process',
        'Record Retention and Transfer Policy',
        'Cancellation and Refund Policy',
        'Service-Level Agreement, where applicable',
      ]),
      FaqParagraph('Request these documents from: inquiries@quanbyit.com'),
    ],
  ),
  PublishedFaq(
    id: 'what-is-qlegal-s-cancellation-and-refund-policy-for-notariza',
    category: 'Policies',
    question:
        'What is QLegal\'s cancellation and refund policy for notarization transactions?',
    blocks: <FaqBlock>[
      FaqHeading('Individual Client Accounts'),
      FaqParagraph(
        'QLegal does not directly charge the client for the ENP\'s notarial service. Cancellation, rescheduling, or refund of the notarial service fee is subject to the terms and policies established in agreement with the commissioned ENP. QLegal may assist with the transaction and platform-related concerns, but the ENP determines the applicable refund or cancellation terms for their professional service.',
      ),
      FaqReference('qlegal-enp-cancellation-rescheduling-no-show-fee-policy'),
      FaqHeading('Business Accounts'),
      FaqParagraph(
        'Cancellation and refund terms for QLegal services, subscriptions, tokens, storage, customization, or other enterprise services are governed by the Business Account agreement or proposal. Any applicable refund, cancellation period, or termination conditions will be clearly stated in the commercial terms before the account or service is activated.',
      ),
      FaqReference(
        'qlegal-for-business-token-expiration-suspension-non-cancella',
      ),
      FaqNote(
        'Important: Electronic Documentary Stamp purchased is non-refundable and non-cancellable once paid at checkout. Once a notarization has been completed and the electronic notarial record has been finalized, the transaction is generally not reversible or refundable as a completed notarization service, subject to applicable Supreme Court rules and the ENP\'s professional obligations.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'qlegal-enp-cancellation-rescheduling-no-show-fee-policy',
    category: 'Policies',
    question: 'QLegal ENP Cancellation, Rescheduling & No-Show Fee Policy',
    nestedUnder: 'what-is-qlegal-s-cancellation-and-refund-policy-for-notariza',
    blocks: <FaqBlock>[
      FaqParagraph('Effective Date: October 19, 2026'),
      FaqParagraph(
        'Applies To: QLegal Electronic Notary Public (ENP) Partners and their clients',
      ),
      FaqHeading('1. Purpose'),
      FaqParagraph(
        'This policy establishes clear and transparent guidelines for the cancellation, rescheduling, and no-show of notarization appointments booked through QLegal.',
      ),
      FaqParagraph(
        'The policy is intended to protect the time and professional services of commissioned ENPs while providing clients with reasonable flexibility to manage their appointments.',
      ),
      FaqHeading('2. ENP-Set Notarial Fees'),
      FaqParagraph(
        'The notarial service fee is determined by the commissioned ENP and must be clearly disclosed to the client before the appointment is confirmed.',
      ),
      FaqParagraph(
        'QLegal does not determine or collect the ENP\'s professional notarial service fee unless otherwise agreed under a specific QLegal service arrangement.',
      ),
      FaqParagraph(
        'Applicable Documentary Stamp Tax (DST) and other legally required charges, if any, should be disclosed separately.',
      ),
      FaqHeading('3. Cancellation by the Client'),
      FaqHeading('More than 24 Hours Before the Appointment'),
      FaqParagraph(
        'A client may cancel an appointment more than 24 hours before the scheduled time without a cancellation fee imposed by QLegal. Any refund of an amount already paid to the ENP will be subject to the ENP\'s disclosed cancellation and refund terms.',
      ),
      FaqHeading('Within 24 Hours of the Appointment'),
      FaqParagraph(
        'For cancellations made within 24 hours but more than 2 hours before the appointment, the ENP may charge a cancellation fee of up to 10% of the quoted notarial service fee, provided that this fee was disclosed to and accepted by the client before confirmation. Documentary Stamps purchased are non-refundable as per BIR policy.',
      ),
      FaqHeading('Less Than 2 Hours Before the Appointment'),
      FaqParagraph(
        'For cancellations made less than 2 hours before the appointment, the ENP may charge a cancellation fee of up to 20% of the quoted notarial service fee, subject to prior disclosure and client acceptance.',
      ),
      FaqHeading('4. Rescheduling'),
      FaqParagraph(
        'Clients may request to reschedule their appointment through the QLegal platform.',
      ),
      FaqHeading('More Than 24 Hours Before the Appointment'),
      FaqParagraph('First rescheduling request: No rescheduling fee.'),
      FaqHeading('Within 24 Hours'),
      FaqParagraph(
        'A rescheduling request made within 24 hours may be subject to a ₱50 rescheduling fee, or another amount clearly disclosed by the ENP before confirmation. The fee may be waived at the ENP\'s discretion for reasonable circumstances.',
      ),
      FaqHeading('Repeated Rescheduling'),
      FaqParagraph(
        'A second or subsequent rescheduling request may be subject to a reasonable administrative fee determined by the ENP and disclosed before the rescheduled appointment is confirmed.',
      ),
      FaqHeading('5. Client No-Show'),
      FaqParagraph(
        'A client is considered a no-show if they fail to attend the scheduled appointment and do not provide reasonable notice.',
      ),
      FaqParagraph(
        'For an ENP REN/IEN appointment, the ENP may charge a no-show fee of up to 20% of the quoted notarial service fee, provided the fee was disclosed and accepted by the client in advance.',
      ),
      FaqParagraph(
        'If the client remains unavailable after the ENP\'s reasonable waiting period set at 10 minutes after the session starts, the ENP may close the appointment as a no-show.',
      ),
      FaqHeading('5A. Starting the Session'),
      FaqParagraph(
        'For REN and consultation video meetings, either the assigned ENP or the assigned client may open the session once the schedule window allows. After the session is open, both parties may join the LiveKit room.',
      ),
      FaqHeading('5B. ENP No-Show'),
      FaqParagraph(
        'If the ENP does not join within 10 minutes after the session starts, the client may close the appointment as a notary no-show. Any held online payment is refunded in full to the client wallet, and no client cancellation fee applies. The client should be offered free rescheduling or a refund consistent with Section 6.',
      ),
      FaqHeading('6. ENP Cancellation or Rescheduling'),
      FaqParagraph(
        'If the ENP must cancel or reschedule an appointment for reasons attributable to the ENP, the client should be offered:',
      ),
      FaqBullets(<String>[
        'Free rescheduling; or',
        'Refund of the amount paid for the affected notarial service, as applicable.',
      ]),
      FaqParagraph(
        'The ENP should not charge the client a cancellation or rescheduling fee when the change is initiated by the ENP, except where otherwise justified and agreed upon.',
      ),
      FaqHeading('7. QLegal Platform Fees'),
      FaqParagraph(
        'QLegal platform-related fees, including applicable Quanby Token consumption, are governed separately by QLegal\'s applicable commercial and token policies. Where a notarization transaction is cancelled before the ENP begins the notarization process, QLegal may, subject to its transaction rules, determine whether the consumed token can be restored or credited.',
      ),
      FaqParagraph(
        'Once a notarization has been completed and the electronic notarial record has been finalized, the transaction is considered completed and is generally not reversible or refundable through QLegal, subject to applicable law and Supreme Court rules.',
      ),
      FaqHeading('8. Refund Processing'),
      FaqParagraph(
        'Where a refund is approved, the refund will be processed according to the applicable payment method and QLegal or ENP processing procedures.',
      ),
      FaqParagraph(
        'Any refund of the ENP\'s professional notarial fee is the responsibility of the ENP, subject to the ENP\'s disclosed terms and applicable professional and legal requirements.',
      ),
      FaqHeading('9. Exceptional Circumstances'),
      FaqParagraph(
        'Cancellation or rescheduling fees may be waived or adjusted for reasonable circumstances, including:',
      ),
      FaqBullets(<String>[
        'Emergency situations',
        'Serious illness or incapacity',
        'Natural disasters or severe weather',
        'Government-declared emergencies',
        'Significant technical or connectivity problems',
        'Other circumstances reasonably beyond the client\'s control',
      ]),
      FaqParagraph(
        'The ENP may request reasonable supporting information where appropriate.',
      ),
      FaqHeading('10. Transparency Requirement'),
      FaqParagraph(
        'Before a client confirms an appointment, the applicable Notarial Service Fee + Applicable Taxes/Charges + Cancellation/Rescheduling Terms must be clearly presented to the client.',
      ),
      FaqParagraph(
        'By confirming the appointment, the client acknowledges and accepts the applicable fees and cancellation/rescheduling conditions.',
      ),
      FaqHeading('11. Policy Authority'),
      FaqParagraph(
        'This policy governs QLegal\'s platform-level appointment management framework. The commissioned ENP remains responsible for the provision of the notarial service and compliance with applicable Supreme Court rules, professional obligations, and applicable laws.',
      ),
      FaqParagraph(
        'QLegal reserves the right to update this policy when necessary to reflect changes in applicable regulations, platform functionality, or business requirements.',
      ),
      FaqParagraph('QLegal — Secure. Compliant. Connected.'),
    ],
  ),
  PublishedFaq(
    id: 'qlegal-for-business-token-expiration-suspension-non-cancella',
    category: 'Policies',
    question:
        'QLEGAL FOR BUSINESS TOKEN EXPIRATION, SUSPENSION, NON-CANCELLATION AND NON-REFUND POLICY',
    nestedUnder: 'what-is-qlegal-s-cancellation-and-refund-policy-for-notariza',
    blocks: <FaqBlock>[
      FaqHeading('1. Nature and Purpose of Quanby Tokens'),
      FaqParagraph(
        'Quanby Tokens are proprietary, non-monetary Platform consumption units issued, administered, and controlled by Quanby Solutions, Inc. ("QLegal") solely for the purpose of measuring and consuming designated services, features, resources, and transaction functions made available through the Quanby Solutions Inc. - QLegal Electronic Notarization Facility.',
      ),
      FaqParagraph('Quanby Tokens:'),
      FaqBullets(<String>[
        'are Platform consumption units only;',
        'are not money, currency, or electronic money;',
        'are not stored value, a deposit, or a payment account;',
        'are not securities, investments, or financial instruments;',
        'do not constitute credit, a loan, or a cash balance;',
        'have no independent monetary or cash value;',
        'are not intended to be used as a medium of exchange;',
        'are not redeemable or exchangeable for cash;',
        'are not transferable between unrelated accounts except where expressly authorized by QLegal;',
        'do not represent ownership, equity, or any interest in QLegal;',
        'may only be used for designated QLegal Platform Services; and',
        'may be consumed, suspended, expired, or otherwise rendered unavailable in accordance with this Agreement and the applicable Commercial Schedule.',
      ]),
      FaqParagraph(
        'Any amount stated in Philippine Pesos in connection with a Quanby Token allocation represents the contract price for the applicable prepaid Platform consumption allocation and related Platform Services. Such amount shall not be construed as establishing a cash, redemption, stored-value, or monetary value of the Quanby Tokens themselves.',
      ),
      FaqHeading(
        '2. Prepaid Platform Consumption Model and Successful Transaction-Based Token Deduction',
      ),
      FaqParagraph(
        'The Partner acknowledges and agrees that Quanby Solutions, Inc., doing business as QLegal ("QLegal"), operates a prepaid Platform consumption model. Before designated Platform Services may be used, the ENP or Partner shall purchase or procure the applicable Quanby Token allocation in accordance with the applicable Commercial Schedule, quotation, invoice, Purchase Order ("PO"), or other written commercial arrangement.',
      ),
      FaqParagraph(
        'Upon QLegal\'s acceptance of the applicable purchase and completion of the required payment or credit arrangement, the corresponding Quanby Tokens shall be credited to the designated ENP or Partner account and shall constitute the Partner\'s prepaid allocation for consumption of QLegal Platform Services.',
      ),
      FaqHeading('2.1 Token Consumption Upon Successful Platform Service'),
      FaqParagraph(
        'Quanby Tokens shall be deducted upon successful completion of a notarization session (or other designated Platform charge) as recorded by the QLegal Platform. For notarization sessions, consumption is one (1) Quanby Token per registered signer in the session, including the ENP.',
      ),
      FaqParagraph(
        'For purposes of this Agreement, a "Successful Transaction" means a Platform transaction or designated Platform function that has been successfully completed, processed, or made available by QLegal in accordance with the applicable transaction workflow and is recorded in the Platform\'s system records as successfully completed.',
      ),
      FaqParagraph(
        'Depending on the applicable transaction and Commercial Schedule, Token consumption may include:',
      ),
      FaqBullets(<String>[
        'notarization session fees at one (1) Quanby Token per registered signer (including the ENP);',
        'ENP identity verification (KYC) onboarding;',
        'registry / secure document storage upgrades;',
        'and other designated QLegal Platform charges expressly identified in the applicable Commercial Schedule.',
      ]),
      FaqHeading(
        '2.2 No Deduction Solely for a Failed or Unsuccessful Transaction',
      ),
      FaqParagraph(
        'A Quanby Token shall not be deemed consumed solely because a transaction was initiated, attempted, or abandoned where the applicable Platform Service was not successfully completed or processed.',
      ),
      FaqParagraph(
        'Where a Platform function fails before successful completion due solely to a verified technical error attributable to QLegal, QLegal shall review the applicable system records and, where appropriate, restore or credit the Tokens incorrectly deducted.',
      ),
      FaqParagraph(
        'For clarity, the following shall not automatically constitute a QLegal technical error:',
      ),
      FaqBullets(<String>[
        'a Principal, Witness, or ENP failing identity verification;',
        'failure of liveness verification;',
        'incorrect or incomplete information submitted by a user;',
        'a user abandoning or cancelling a transaction;',
        'failure to appear for a required session;',
        'failure to complete an electronic signature;',
        'expiration or invalidity of an identification document;',
        'an ENP declining or determining not to proceed with notarization;',
        'failure to satisfy a legal or notarial requirement;',
        'internet, telecommunications, device, browser, or connectivity problems outside QLegal\'s control;',
        'failure of a third-party service provider not caused by QLegal\'s breach of its applicable obligations; or',
        'any other circumstance in which the Platform successfully performs the applicable service but the overall notarization does not proceed for reasons unrelated to a QLegal technical failure.',
      ]),
      FaqHeading('2.3 Transaction Records and Token Ledger'),
      FaqParagraph(
        'The QLegal Platform\'s transaction records, system logs, audit trails, and Token ledger shall serve as the primary operational record of Platform consumption, subject to the Partner\'s right to raise a good-faith dispute concerning an alleged erroneous deduction.',
      ),
      FaqParagraph(
        'Upon reasonable request, QLegal may provide the Partner with applicable transaction information sufficient to identify:',
      ),
      FaqBullets(<String>[
        'the transaction reference;',
        'date and time of consumption;',
        'Platform function performed;',
        'applicable Token consumption;',
        'account from which Tokens were deducted; and',
        'transaction status.',
      ]),
      FaqHeading('2.4 Disputed Token Deduction'),
      FaqParagraph(
        'If the Partner reasonably believes that Tokens were deducted without a corresponding Successful Transaction, the Partner shall notify QLegal promptly and provide the relevant transaction reference or supporting information. QLegal shall review its applicable system records and determine whether the deduction resulted from:',
      ),
      FaqBullets(<String>[
        'a Successful Transaction;',
        'a user-initiated or user-caused event;',
        'a third-party service issue;',
        'an authorized Platform consumption event; or',
        'a verified technical error attributable solely to QLegal.',
      ]),
      FaqParagraph(
        'If QLegal confirms that a Token deduction resulted solely from a verified QLegal technical error and that the applicable Platform Service was not successfully delivered or completed, QLegal shall restore the improperly deducted Quanby Tokens to the applicable account, without converting the Tokens into cash or creating a monetary refund obligation.',
      ),
      FaqHeading('2.5 No Monetary Character of Token Restoration'),
      FaqParagraph(
        'Any restoration or adjustment of Quanby Tokens under this Section shall be made in Quanby Tokens only. Such restoration shall not:',
      ),
      FaqBullets(<String>[
        'constitute a cash refund;',
        'create a cash balance;',
        'establish a monetary value for Quanby Tokens;',
        'convert Quanby Tokens into electronic money or stored value; or',
        'create any right to redeem Quanby Tokens for cash.',
      ]),
      FaqParagraph(
        'Quanby Tokens remain proprietary, non-monetary Platform consumption units governed by the Agreement and applicable Commercial Schedule.',
      ),
      FaqHeading('2.6 Illustrative Token Consumption'),
      FaqParagraph(
        'For example, where an IEN or REN notarization session successfully completes with three registered signers (ENP, principal, and one witness), three (3) Quanby Tokens shall be deducted from the ENP\'s or Partner\'s prepaid Token balance — one Token per signer — in accordance with the applicable Token Schedule. When the client and/or ENP opts into session recording on a REN appointment, one (1) additional Token is charged per opt-in. Session length does not increase this session charge.',
      ),
      FaqParagraph(
        'The fact that the ENP ultimately decides not to perform the notarial act after successfully completed Platform functions does not, by itself, reverse Token consumption for Platform Services that were already successfully performed.',
      ),
      FaqHeading('2.7 Commercial Principle'),
      FaqParagraph(
        'The Parties expressly acknowledge that Quanby Tokens are consumed for successful QLegal Platform Services and not as a professional or notarial fee. QLegal\'s Token consumption is separate from any professional fee independently determined and charged by the ENP. QLegal does not determine, control, collect, or receive the ENP\'s professional notarial fee unless expressly agreed under a separate written arrangement.',
      ),
      FaqHeading('3. Purchase Order Is Binding and Non-Cancellable'),
      FaqParagraph(
        'Once a Purchase Order or PO for Quanby Tokens or a prepaid Platform consumption allocation has been submitted, transmitted, accepted, confirmed, or otherwise issued by the Partner to QLegal, the Purchase Order shall constitute a firm, binding, and non-cancellable commercial commitment of the Partner. Unless otherwise expressly agreed in writing by QLegal:',
      ),
      FaqBullets(<String>[
        'the Partner may not cancel, withdraw, revoke, reduce, suspend, or modify the PO after submission to QLegal;',
        'the Partner remains obligated to pay the full amount stated in the applicable PO, quotation, or commercial confirmation;',
        'failure by the Partner to utilize all purchased Quanby Tokens shall not constitute grounds for cancellation, refund, credit, reimbursement, or reduction of the purchase price;',
        'the Partner\'s failure to use the Platform, reduced transaction volume, business closure, change in business requirements, loss of anticipated customers, change in ENP availability, or other internal business circumstances shall not relieve the Partner of its payment obligation;',
        'QLegal\'s acceptance, processing, allocation, or activation of the requested Token allocation may be relied upon by QLegal as a commercial commitment to reserve and make available the corresponding Platform consumption capacity; and',
        'any cancellation, modification, reduction, or reversal of a PO shall require the prior written approval of QLegal, which may be granted or denied in QLegal\'s sole discretion, subject to applicable law.',
      ]),
      FaqHeading('3.1 No Unilateral Cancellation'),
      FaqParagraph(
        'The Partner expressly acknowledges that a PO is not a cancellable reservation or tentative order. Submission of the PO constitutes the Partner\'s confirmation that it has reviewed and accepted:',
      ),
      FaqBullets(<String>[
        'the applicable Token allocation;',
        'Platform consumption rates;',
        'pricing;',
        'applicable taxes and charges;',
        'payment terms;',
        'Token validity and expiration;',
        'non-refund provisions; and',
        'the applicable commercial terms.',
      ]),
      FaqHeading('4. Non-Refundable Platform Consumption Allocation'),
      FaqParagraph(
        'Except where a refund is expressly required by applicable law, ordered by a competent authority, or expressly approved in writing by QLegal, all purchased Quanby Token allocations and prepaid Platform consumption commitments are non-refundable. No refund, reimbursement, reversal, or cash equivalent shall be due solely because:',
      ),
      FaqBullets(<String>[
        'the Partner did not use all allocated Tokens;',
        'the Partner used fewer Tokens than anticipated;',
        'the Partner\'s transaction volume decreased;',
        'the Partner ceased or reduced its business operations;',
        'an ENP stopped using the Platform;',
        'an ENP\'s commission expired, was suspended, revoked, or terminated;',
        'the Partner changed its business model;',
        'the Partner obtained another service provider;',
        'the Partner no longer requires the applicable Platform Services; or',
        'the applicable Tokens subsequently expire.',
      ]),
      FaqHeading('5. No Cancellation After Token Allocation'),
      FaqParagraph(
        'Once the applicable Quanby Tokens have been credited or allocated to the Partner\'s account, the Partner shall have no unilateral right to cancel the purchase or require QLegal to reverse the allocation. Where QLegal agrees to a cancellation or adjustment as an exceptional commercial accommodation, QLegal may impose reasonable administrative, payment-processing, transaction, or other costs associated with the requested adjustment, subject to applicable law. Any such accommodation shall not establish a precedent or continuing right of cancellation.',
      ),
      FaqHeading('6. Partner Responsibility for Token Consumption'),
      FaqParagraph(
        'The Partner acknowledges that it is responsible for all Token consumption generated through its account, including Token consumption resulting from transactions initiated or performed by:',
      ),
      FaqBullets(<String>[
        'the Partner;',
        'its authorized personnel;',
        'authorized ENPs;',
        'Principals;',
        'Witnesses;',
        'administrators;',
        'agents;',
        'representatives; or',
        'other authorized users,',
      ]),
      FaqParagraph(
        'whether such consumption occurs directly or through an authorized integration, API, workflow, or Platform function. The Partner shall maintain appropriate internal controls over its Token balance and user access. The Partner shall promptly notify QLegal of any suspected unauthorized use. The Partner shall not be responsible for Token consumption that is solely and demonstrably caused by a proven technical error attributable to QLegal, provided that the Partner promptly notifies QLegal and reasonably cooperates in investigating the incident.',
      ),
      FaqHeading('7. Standard Token Expiration'),
      FaqParagraph(
        'Unless a different validity period is expressly stated in the applicable Commercial Schedule, quotation, or written agreement, unused Quanby Tokens shall remain available for twelve (12) months from the date of purchase. Upon expiration:',
      ),
      FaqBullets(<String>[
        'the Tokens shall automatically become unavailable for Platform consumption;',
        'the Tokens shall have no cash or redemption value;',
        'the expired Tokens shall not be transferable;',
        'no refund shall be due solely because of expiration; and',
        'the Partner shall have no right to require QLegal to repurchase or convert the expired Tokens into cash.',
      ]),
      FaqParagraph(
        'QLegal may, in its discretion, extend the validity of unused Tokens as a commercial accommodation. Any extension must be expressly confirmed in writing by QLegal.',
      ),
      FaqHeading('8. ENP Commission Status'),
      FaqParagraph(
        'The expiration, suspension, revocation, non-renewal, resignation, or termination of an ENP\'s commission does not automatically cause Partner-level Quanby Tokens to expire, unless:',
      ),
      FaqBullets(<String>[
        'the Tokens were specifically allocated exclusively to that ENP; and',
        'the applicable Commercial Schedule expressly provides that such Tokens expire upon the relevant change in ENP status.',
      ]),
      FaqParagraph(
        'Where an ENP is no longer authorized to perform electronic notarial acts, QLegal may immediately restrict or suspend the ENP\'s access to electronic notarization functions to prevent unauthorized use. Remaining Partner-level Tokens may, subject to applicable requirements, continue to be used by other duly authorized ENPs or users of the Partner. Nothing in this section authorizes an ENP whose commission has expired, been suspended, revoked, or terminated to perform an electronic notarial act.',
      ),
      FaqHeading('9. Account Suspension'),
      FaqParagraph(
        'QLegal may suspend or restrict access to the Platform or specific Platform functions where reasonably necessary because of:',
      ),
      FaqBullets(<String>[
        'suspected fraud;',
        'unauthorized access;',
        'cybersecurity threats;',
        'misuse of the Platform;',
        'material breach of the Agreement;',
        'non-payment;',
        'invalid or expired ENP credentials;',
        'regulatory requirements;',
        'court or government orders;',
        'risks to transaction integrity; or',
        'other circumstances that materially affect the secure or lawful operation of the Platform.',
      ]),
      FaqParagraph(
        'Suspension Does Not Equal Cancellation: Suspension of Platform access does not constitute cancellation of the Partner\'s PO, purchase commitment, or payment obligation. Unless otherwise required by law or expressly agreed in writing, Tokens remain subject to their applicable validity period during suspension.',
      ),
      FaqHeading('10. Account Termination'),
      FaqParagraph(
        'If the Partner terminates its account or the Agreement, all outstanding payment obligations, including amounts relating to accepted POs and prepaid Platform consumption commitments, shall remain due and payable. Unless otherwise required by applicable law or expressly agreed in writing:',
      ),
      FaqBullets(<String>[
        'unused Tokens do not become refundable upon termination;',
        'QLegal is not required to convert Tokens into cash;',
        'unused Tokens associated exclusively with a terminated account may expire upon termination; and',
        'termination does not invalidate or cancel previously accepted POs.',
      ]),
      FaqParagraph(
        'QLegal may, at its discretion, provide a reasonable transition period or migration arrangement where appropriate.',
      ),
      FaqHeading('11. No Cash Redemption or Monetary Conversion'),
      FaqParagraph('Quanby Tokens may not be:'),
      FaqBullets(<String>[
        'redeemed for cash;',
        'exchanged for Philippine Pesos;',
        'exchanged for another currency;',
        'withdrawn from the Platform;',
        'treated as a deposit;',
        'transferred into a bank account; or',
        'converted into electronic money.',
      ]),
      FaqParagraph(
        'The Philippine Peso amount appearing on an invoice, quotation, PO, or commercial schedule represents the contract price payable for the prepaid Platform consumption allocation and associated Platform Services, and not the monetary value of the Tokens.',
      ),
      FaqHeading('12. Token Transferability'),
      FaqParagraph(
        'Quanby Tokens are associated with the purchasing Partner or ENP account and are generally non-transferable between unrelated accounts. Quanby Solutions Inc. - QLegal may, however, permit allocation or reassignment of Tokens:',
      ),
      FaqBullets(<String>[
        'between authorized users within the same Partner organization;',
        'among ENPs within an approved Partner Network;',
        'as part of an approved corporate account structure; or',
        'in other circumstances expressly approved by QLegal in writing.',
      ]),
      FaqParagraph(
        'Any permitted transfer does not create a right to cash redemption or monetary conversion.',
      ),
      FaqHeading('13. Taxes and Other Charges'),
      FaqParagraph(
        'Unless otherwise stated in the applicable quotation or Commercial Schedule, all prices for Quanby Solutions Inc. - QLegal Platform Services and prepaid Platform consumption allocations are exclusive of applicable taxes, government charges, payment-processing fees, bank charges, and other applicable transaction costs. Where required by law, Quanby Solutions Inc. shall issue the appropriate invoice, receipt, or other legally required tax documentation. Any applicable VAT or other lawful tax shall be separately identified or incorporated into the invoice in accordance with applicable Philippine tax requirements.',
      ),
      FaqHeading('14. Expiration Notice'),
      FaqParagraph(
        'QLegal may, where commercially practicable, provide electronic notification concerning upcoming Token expiration.',
      ),
      FaqParagraph('Failure to receive an expiration notification shall not:'),
      FaqBullets(<String>[
        'extend the Token validity period;',
        'create a refund right;',
        'create a cancellation right; or',
        'otherwise modify the terms of the Agreement.',
      ]),
      FaqHeading('15. Exceptions Required by Law'),
      FaqParagraph(
        'Nothing in this Section shall exclude or restrict any right, refund, cancellation, remedy, or other protection that cannot lawfully be waived, excluded, or contracted away under applicable Philippine law, or that is required by a competent court, regulator, or government authority.',
      ),
      FaqHeading('16. Token Expiration, Cancellation and Refund Summary'),
      FaqTable(
        headers: <String>['Item', 'Policy'],
        rows: <List<String>>[
          <String>[
            'Nature of Quanby Token',
            'Proprietary, non-monetary Platform consumption unit',
          ],
          <String>[
            'Monetary Value',
            'No independent monetary, cash, stored-value, or redemption value',
          ],
          <String>['Payment Model', 'Prepaid Platform consumption allocation'],
          <String>[
            'PO Status',
            'Firm and binding upon submission/issuance to QLegal, subject to QLegal\'s acceptance and applicable law',
          ],
          <String>[
            'PO Cancellation',
            'Not permitted unilaterally after submission/issuance',
          ],
          <String>[
            'PO Modification/Reduction',
            'Requires prior written approval of QLegal',
          ],
          <String>[
            'Payment Obligation',
            'Partner remains responsible for the accepted PO amount',
          ],
          <String>[
            'Token Consumption Responsibility',
            'Partner is responsible for consumption generated through its account, except solely for proven technical error attributable to QLegal',
          ],
          <String>[
            'Standard Token Validity',
            '12 months from purchase unless otherwise stated in the Commercial Schedule',
          ],
          <String>[
            'Unused Tokens',
            'Automatically expire at the end of the applicable validity period',
          ],
          <String>[
            'ENP Commission Expiration',
            'Does not automatically expire Partner-level Tokens unless expressly provided otherwise',
          ],
          <String>[
            'Account Suspension',
            'Does not automatically constitute Token expiration or PO cancellation',
          ],
          <String>[
            'Account Termination',
            'Does not cancel outstanding PO/payment obligations',
          ],
          <String>['Cash Redemption', 'Not permitted'],
          <String>[
            'Refund',
            'Not permitted except where required by law or expressly approved in writing by QLegal',
          ],
          <String>[
            'Transferability',
            'Generally non-transferable between unrelated accounts',
          ],
          <String>['Extension', 'May be granted by QLegal in writing'],
          <String>[
            'Taxes',
            'Applicable taxes and lawful charges apply in addition to stated prices unless expressly included',
          ],
          <String>[
            'Commercial Schedule',
            'May establish different Token validity periods or commercial arrangements',
          ],
        ],
      ),
      FaqHeading('17. Acknowledgment and Acceptance'),
      FaqParagraph(
        'By submitting, issuing, transmitting, electronically approving, or otherwise authorizing a Purchase Order for Quanby Tokens or prepaid Platform consumption, the Partner expressly acknowledges and agrees that:',
      ),
      FaqSteps(<String>[
        'the Purchase Order constitutes a firm and binding commercial commitment;',
        'the Partner has reviewed and accepted the applicable pricing, Token consumption rates, validity period, taxes, and payment terms;',
        'the Purchase Order may not be unilaterally cancelled, withdrawn, reduced, or revoked after submission to QLegal;',
        'purchased Quanby Tokens are proprietary, non-monetary Platform consumption units and are not money, electronic money, stored value, or a financial instrument;',
        'unused Tokens do not have any cash or redemption value;',
        'the Partner is responsible for Token consumption generated through its account, subject to the express exception for proven technical errors solely attributable to QLegal; and',
        'the Partner\'s failure to consume all purchased Tokens does not create a right to a refund, cancellation, reimbursement, or cash conversion, except where such right is mandatorily provided by applicable law.',
      ]),
      FaqHeading('Sample Purchase Order'),
      FaqParagraph(
        'QUANBY SOLUTIONS, INC. — Doing Business As: QLEGAL — PURCHASE ORDER — Prepaid Platform Consumption / Quanby Token Allocation',
      ),
      FaqParagraph(
        'PO No.: QL-2026-0001 | PO Date: August 16, 2026 | Quotation No.: QL-QTN-2026-0001 | Agreement Reference: Quanby Legal Master Business, Electronic Notarization Facility and Data Processing Agreement | Effective Agreement Date: August 6, 2026',
      ),
      FaqHeading('1. Customer / Partner Information'),
      FaqParagraph(
        'Partner / Customer: NOTARIO PH. Authorized Representative, business address, TIN, email, contact number, and ENP / Partner Account ID shall be completed on the executed Purchase Order.',
      ),
      FaqHeading('2. Supplier / Facility'),
      FaqParagraph(
        'Supplier: QUANBY SOLUTIONS, INC. - QLEGAL | Address: 4F DOSC Bldg Landco Business Park Kapantawan Legazpi City Albay 4500 | TIN: 625-263-719-000 | Email: accounting@quanbyit.com',
      ),
      FaqHeading('3. Purchase Order Details'),
      FaqTable(
        headers: <String>['Item', 'Description', 'Qty', 'Unit Price', 'Amount'],
        rows: <List<String>>[
          <String>[
            '1',
            'Quanby Platform Consumption Allocation',
            '1',
            '₱50,000.00',
            '₱50,000.00',
          ],
          <String>['', 'Subtotal', '', '', '₱50,000.00'],
          <String>[
            '',
            'Applicable 12% VAT / Digital Tax*',
            '',
            '',
            '₱6,000.00',
          ],
          <String>['', 'TOTAL AMOUNT DUE', '', '', '₱56,000.00'],
        ],
      ),
      FaqNote(
        '*Applicable tax treatment shall be determined and reflected by QLegal in accordance with applicable Philippine tax laws and regulations.',
      ),
      FaqParagraph(
        'Total Contract Price: ₱56,000.00 — Amount in Words: Fifty-Six Thousand Pesos Only',
      ),
      FaqHeading('4. Quanby Token Allocation'),
      FaqParagraph(
        'For purposes of this Purchase Order, the Partner shall receive 1,000 Quanby Tokens at the applicable commercial rate of ₱50.00 per Quanby Token. The foregoing amount represents the prepaid price for the applicable QLegal Platform consumption allocation. The Quanby Tokens themselves are proprietary, non-monetary Platform consumption units and do not constitute money, electronic money, stored value, a deposit, a security, or a financial instrument.',
      ),
      FaqHeading('5. Intended Platform Consumption'),
      FaqParagraph(
        'The Quanby Tokens may be consumed for designated QLegal Platform charges, including, where applicable:',
      ),
      FaqBullets(<String>[
        'notarization sessions at one (1) Quanby Token per registered signer (including the ENP);',
        'ENP identity verification (KYC);',
        'registry / secure document storage upgrades; and',
        'other Platform charges designated by QLegal.',
      ]),
      FaqParagraph(
        'Actual Token consumption shall be determined by the applicable QLegal Token Consumption Schedule in effect for the Partner\'s account.',
      ),
      FaqHeading('6. Payment Terms'),
      FaqParagraph(
        'Payment Model: Prepaid. The Partner shall pay the full amount stated in this Purchase Order prior to or upon activation of the corresponding Platform consumption allocation, unless QLegal has expressly approved alternative payment terms in writing.',
      ),
      FaqParagraph(
        'Payment may be made through payment channels made available or approved by QLegal, including bank transfer, online payment, approved payment gateway, corporate payment arrangements, or other payment methods expressly approved by QLegal.',
      ),
      FaqHeading(
        '7. Non-Cancellable / Non-Refundable Platform Consumption Commitment',
      ),
      FaqParagraph(
        'By issuing or submitting this Purchase Order, the Partner confirms a firm and binding commitment to purchase the stated prepaid QLegal Platform consumption allocation. Upon submission or issuance to QLegal, the Purchase Order may not be unilaterally cancelled, withdrawn, reduced, or revoked, and the corresponding payment obligation shall remain due, subject to QLegal\'s acceptance and applicable law. Quanby Tokens are proprietary, non-monetary Platform consumption units only and have no cash, stored-value, redemption, or monetary value. Unused Quanby Tokens are non-refundable and expire in accordance with the Quanby Token Expiration Policy.',
      ),
      FaqHeading('8. Purchase Order Acceptance'),
      FaqParagraph(
        'The Partner acknowledges that submission of this Purchase Order constitutes confirmation that the Partner has reviewed and accepted the quantity of Quanby Tokens ordered, applicable Token consumption rates, Platform pricing, taxes and charges, prepaid payment structure, Token expiration policy, non-cancellation policy, non-refund policy, Partner responsibility for Token consumption, and the applicable terms of the Quanby Legal Master Business, Electronic Notarization Facility and Data Processing Agreement.',
      ),
      FaqHeading('9. Partner Responsibility for Token Consumption'),
      FaqParagraph(
        'The Partner is responsible for all Quanby Token consumption generated through its account, including consumption resulting from transactions initiated by the Partner, authorized Partner personnel, ENPs, Principals, Witnesses, administrators, representatives, and other authorized users. The Partner shall maintain appropriate internal controls and promptly notify QLegal of suspected unauthorized use.',
      ),
      FaqHeading('10. Token Validity and Expiration'),
      FaqParagraph(
        'Unless otherwise stated in the applicable Commercial Schedule, Quanby Tokens are valid for twelve (12) months from the date of purchase. Unused Tokens automatically expire at the end of the applicable validity period. Expired Tokens cannot be consumed, transferred, exchanged for cash, redeemed for Philippine Pesos, treated as stored value, or refunded. QLegal may, at its discretion, grant an extension in writing.',
      ),
      FaqHeading('11. No Cash Value'),
      FaqParagraph(
        'The Partner expressly acknowledges that Quanby Tokens have no independent monetary value. The Philippine Peso amount appearing in this Purchase Order represents the contract price for the prepaid QLegal Platform consumption allocation and related Platform Services. It does not represent a deposit, stored-value balance, electronic-money balance, cash equivalent, or redemption value of the Quanby Tokens.',
      ),
      FaqHeading('12. Taxes'),
      FaqParagraph(
        'The prices stated in this Purchase Order are subject to applicable Philippine taxes. Where applicable, QLegal shall issue the appropriate invoice, receipt, or other legally required tax documentation.',
      ),
      FaqHeading('13. Professional Notarial Fees'),
      FaqParagraph(
        'This Purchase Order relates solely to QLegal Platform consumption and Facility charges. It does not include or determine the professional notarial fees of an Electronic Notary Public. The ENP independently determines the professional fee payable for the ENP\'s professional and notarial services. QLegal does not determine, interfere with, collect, or receive the ENP\'s professional fee unless the Parties separately agree in writing to a different arrangement.',
      ),
      FaqHeading('14. No Platform Fee to Principals or Witnesses'),
      FaqParagraph(
        'QLegal does not separately charge Principals or Witnesses a Platform fee for participating in an electronic notarization transaction. The applicable Platform consumption generated by the transaction is charged against the ENP\'s or Partner\'s Quanby Token balance in accordance with the applicable Token Consumption Schedule.',
      ),
      FaqHeading('15. Customization, White-Labeling and Integration'),
      FaqParagraph(
        'This Purchase Order does not include customization, white-labeling, bespoke development, dedicated infrastructure, API integration, system integration, enterprise implementation, special workflow development, or other professional or technical services unless expressly stated in this Purchase Order or a separate Statement of Work. Additional costs may apply for white-labeling, custom branding, API integration, enterprise integration, custom workflows, dedicated infrastructure, data migration, implementation services, training, technical consulting, bespoke development, and other non-standard Platform requirements.',
      ),
      FaqHeading('16. Order Acceptance by Quanby Solutions Inc - QLegal'),
      FaqParagraph(
        'This Purchase Order shall become effective upon acceptance by QLegal. QLegal may accept this Purchase Order by written confirmation, electronic confirmation, issuance of an invoice, allocation or activation of the ordered Quanby Tokens, commencement of fulfillment, or other written or electronic confirmation evidencing acceptance.',
      ),
      FaqHeading('17. Governing Agreement'),
      FaqParagraph(
        'This Purchase Order is governed by and incorporated into the QUANBY LEGAL MASTER BUSINESS, ELECTRONIC NOTARIZATION FACILITY AND DATA PROCESSING AGREEMENT between Quanby Solutions, Inc. and the Partner. In case of conflict, the applicable order of precedence under the Master Agreement shall apply.',
      ),
      FaqHeading('18. Acknowledgment by Partner'),
      FaqParagraph(
        'By signing, issuing, electronically approving, or submitting this Purchase Order, the Partner expressly acknowledges that the Purchase Order is firm and binding, non-cancellable after submission/issuance, prepaid, and that Quanby Tokens are non-monetary Platform consumption units with no cash, stored-value, or redemption value; unused Tokens are non-refundable and subject to the applicable 12-month expiration period unless otherwise agreed in writing; the Partner is responsible for Token consumption generated through its account; professional ENP fees are separate from QLegal Platform charges; and customization, white-labeling, and integrations are subject to separate quotation unless expressly included.',
      ),
      FaqHeading('Purchase Order Summary'),
      FaqTable(
        headers: <String>['Commercial Item', 'Terms'],
        rows: <List<String>>[
          <String>['PO No.', 'QL-2026-0001'],
          <String>['Partner', 'NotarioPH / Partner'],
          <String>['Platform', 'Quanby Legal'],
          <String>['Purchase', 'Prepaid QLegal Platform Consumption'],
          <String>['Quanby Tokens', '1,000'],
          <String>['Reference Price', '₱50.00 per Token'],
          <String>['Platform Allocation Price', '₱50,000.00'],
          <String>['Applicable 12% Tax*', '₱6,000.00'],
          <String>['Total', '₱56,000.00'],
          <String>['Payment', 'Prepaid'],
          <String>[
            'Cancellation',
            'Not permitted after submission/issuance, subject to QLegal acceptance and applicable law',
          ],
          <String>[
            'Refund',
            'No refund except where required by law or expressly approved',
          ],
          <String>['Token Monetary Value', 'None'],
          <String>['Token Redemption', 'Not permitted'],
          <String>['Token Validity', '12 months unless otherwise agreed'],
          <String>[
            'Token Transfer',
            'Generally prohibited between unrelated accounts',
          ],
          <String>[
            'Professional ENP Fee',
            'Separate; independently determined by ENP',
          ],
          <String>[
            'Principal Platform Fee',
            'None separately charged by QLegal',
          ],
          <String>['Witness Platform Fee', 'None separately charged by QLegal'],
          <String>['Customization / White Label', 'Separate quotation'],
          <String>[
            'API / Integration',
            'Separate quotation unless expressly included',
          ],
          <String>[
            'Governing Agreement',
            'QLegal Master Business, Electronic Notarization Facility and Data Processing Agreement',
          ],
        ],
      ),
      FaqNote(
        '*Tax treatment should be confirmed by QLegal\'s Philippine tax/accounting adviser before putting a specific "12% digital tax" label on the PO. The invoice should use the legally applicable tax classification rather than calling VAT itself a "digital tax" unless that is specifically the applicable statutory treatment.',
      ),
      FaqHeading('18. Adjustment of Quanby Token Rates and Commercial Terms'),
      FaqHeading('18.1 Prior Notice'),
      FaqParagraph(
        'QLegal shall provide the Partner with at least thirty (30) days\' prior written notice of any material increase in the applicable Token purchase rate or Token consumption rates, unless a shorter period is required by law, regulation, government action, third-party pricing changes, or circumstances beyond QLegal\'s reasonable control.',
      ),
      FaqHeading('18.2 Grounds for Adjustment'),
      FaqParagraph(
        'Pricing or Token consumption rates may be adjusted to reflect material changes in:',
      ),
      FaqBullets(<String>[
        'technology infrastructure costs;',
        'cloud hosting or storage costs;',
        'identity-verification, KYC, or liveness provider costs;',
        'cybersecurity requirements;',
        'blockchain or document-integrity services;',
        'telecommunications or Live Session infrastructure;',
        'third-party service costs;',
        'inflation;',
        'taxes or government charges;',
        'regulatory or Supreme Court requirements;',
        'security requirements;',
        'foreign exchange fluctuations;',
        'force majeure events; or',
        'other material changes affecting the cost of providing the Platform Services.',
      ]),
      FaqHeading('18.3 Prospective Application'),
      FaqParagraph(
        'Unless otherwise required by law or competent authority, a revised Token purchase rate or consumption schedule shall apply prospectively from its stated effective date. Quanby Tokens validly purchased before the effective date of a price increase shall not be retroactively repriced. However, their consumption shall remain subject to any applicable Platform functionality, technical requirements, and Token expiration rules.',
      ),
      FaqHeading('18.4 No Change to Quanby Token Nature'),
      FaqParagraph(
        'A change in the Quanby Token purchase rate does not change the nature of Quanby Tokens. Regardless of the applicable purchase price, Quanby Tokens remain non-monetary Platform consumption units and do not become money, electronic money, stored value, credit, securities, or redeemable assets.',
      ),
      FaqHeading('18.5 Bulk Purchases and Discounts'),
      FaqParagraph(
        'QLegal may offer discounted pricing for qualifying bulk Quanby Token purchases. Any bulk discount may be subject to minimum purchase quantities, validity periods, promotional periods, Partner eligibility, advance payment, minimum commitments, or other commercial conditions. Unless otherwise expressly stated, a bulk discount does not create a permanent entitlement to discounted pricing.',
      ),
      FaqHeading('18.6 Taxes and Government Charges'),
      FaqParagraph(
        'Any adjustment to Platform pricing shall be exclusive of applicable VAT, digital-service taxes, government charges, payment-processing fees, bank charges, or other legally applicable costs, unless expressly stated otherwise. Where applicable, such amounts may be separately identified on the invoice issued to the ENP or Partner.',
      ),
      FaqHeading('18.7 Formal Contract Statement'),
      FaqParagraph(
        'For purposes of inclusion as a concise contractual provision: "Quanby Tokens are proprietary, non-monetary Platform consumption units used solely for the consumption of QLegal Platform Services. Unless otherwise stated in the applicable Commercial Schedule, unused Quanby Tokens shall remain valid for twelve (12) months from the date of purchase and shall automatically expire thereafter. The expiration, suspension, revocation, resignation, or non-renewal of an individual ENP\'s Electronic Notarial Commission shall not automatically cause Tokens held in a Partner or organizational account to expire, unless such Tokens are specifically allocated to that ENP and the applicable Commercial Schedule expressly provides otherwise. QLegal may suspend the affected ENP\'s access to electronic notarization functions upon the expiration, suspension, revocation, resignation, or termination of the ENP\'s commission. Expired Quanby Tokens are non-transferable, non-refundable, and cannot be redeemed for cash, except where otherwise required by applicable law or expressly agreed in writing. QLegal may prospectively adjust Token purchase rates and consumption rates upon the notice required under this Agreement. Such adjustments shall not retroactively alter the purchase price of validly purchased Tokens."',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-my-document-be-e-notarized',
    category: 'Documents',
    question: 'Can My Document Be E-Notarized?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Most electronic documents can be subject to the Supreme Court Rules and the requirements of the organization receiving your document.',
      ),
      FaqTable(
        headers: <String>['Document', 'E-Notarization', 'Simple Explanation'],
        rows: <List<String>>[
          <String>[
            'Contracts & Agreements',
            '✅ Generally eligible',
            'Supply, service, business, lease, NDA and similar agreements may be e-notarized when notarization is required.',
          ],
          <String>[
            'Affidavits & Sworn Statements',
            '✅ Generally eligible',
            'Can be notarized electronically through an electronic oath or jurat, subject to the receiving agency or institution\'s requirements.',
          ],
          <String>[
            'Powers of Attorney',
            '✅ Generally eligible',
            'General or special powers of attorney may be electronically notarized, subject to any additional requirements of the organization or government office receiving them.',
          ],
          <String>[
            'Corporate Documents',
            '✅ Generally eligible',
            'Board resolutions, secretary\'s certificates and similar documents may be e-notarized when notarization is required.',
          ],
          <String>[
            'Deeds & Property Documents',
            '⚠️ Check First',
            'The document may qualify for e-notarization, but check the requirements of the Registry of Deeds, government agency, bank, or other receiving party before proceeding.',
          ],
          <String>[
            'Loan & Mortgage Documents',
            '⚠️ Check First',
            'May be eligible for e-notarization, but separate registration or filing requirements may apply.',
          ],
          <String>[
            'Court Documents',
            '⚠️ Check First',
            'Electronic notarization may be possible, but the court\'s filing and document requirements must also be followed.',
          ],
          <String>[
            'Government Forms & Submissions',
            '⚠️ Check First',
            'Acceptance depends on the specific government agency and its filing requirements.',
          ],
          <String>[
            'Notarial Wills',
            '❌ Not covered',
            'Notarial wills are specifically excluded from the Rules on Electronic Notarization.',
          ],
          <String>[
            'Depositions',
            '❌ Not covered',
            'Depositions are specifically excluded from electronic notarization under the Rules.',
          ],
        ],
      ),
    ],
  ),
];
