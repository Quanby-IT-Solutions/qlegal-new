// GENERATED FILE — DO NOT EDIT BY HAND.
//
// Run `node scripts/mobile/faq-content-sync.mjs` to regenerate it from the NotarioPH web
// copy snapshot in `scripts/mobile/faq-source/notarioph/`. These are the Client's
// published answers: the app shows the same words as the website, because a caller who
// read one and is told the other is being given two answers to one question.

import 'package:mobile/features/help/domain/published_faq.dart';

/// The categories the website groups its questions under, in its order.
const List<String> publishedFaqCategories = <String>[
  'General Information',
  'Electronic Notarization',
  'Legal Compliance',
  'Pricing',
  'For Electronic Notary Publics (ENPs)',
  'For Enterprises',
];

/// Every published question, in the order the website lists them (FR-SUP-05).
const List<PublishedFaq> publishedFaqs = <PublishedFaq>[
  PublishedFaq(
    id: 'what-is-notario-ph-by-qlegal',
    category: 'General Information',
    question: 'What is Notario.PH by Qlegal?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Notario.PH by Qlegal is a digital trust network connecting consumers, businesses, institutions, and commissioned Electronic Notaries Public through Notario.PH’s secure Electronic Notarization Facility. We combine trusted professionals and secure technology to enable simple, accessible, and verifiable notarization.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'who-can-use-notario-ph-by-qlegal',
    category: 'General Information',
    question: 'Who can use Notario.PH by Qlegal?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Notario.PH by Qlegal is designed for individuals, businesses, organizations, and participating Electronic Notary Publics (ENPs), providing a secure and convenient network for trusted electronic notarization.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'do-i-need-an-account-to-use-notario-ph-by-qlegal',
    category: 'General Information',
    question: 'Do I need an account to use Notario.PH by Qlegal?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Creating an account is required to submit notarization requests, securely upload documents, manage appointments, complete identity verification, and access your notarized documents anytime.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'is-creating-a-notario-ph-by-qlegal-account-free',
    category: 'General Information',
    question: 'Is creating a Notario.PH by Qlegal account free?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Creating and activating your Notario.PH by Qlegal account is free. You only pay when you use paid notarial services, with fees clearly quoted by the Electronic Notaries Public (ENP) before you proceed.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-do-i-create-and-verify-my-account',
    category: 'General Information',
    question: 'How do I create and verify my account?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Create your Notario.PH by Qlegal account using your basic information. Verify your email or contact details, then complete the required identity verification (KYC) to securely access electronic notarization services.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-devices-can-i-use-to-access-notario-ph-by-qlegal',
    category: 'General Information',
    question: 'What devices can I use to access Notario.PH by Qlegal?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Access Notario.PH by Qlegal anytime, anywhere from your desktop, laptop, tablet, or smartphone. Enjoy a seamless and secure notarization experience across all your devices.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'is-notario-ph-by-qlegal-available-24-7',
    category: 'General Information',
    question: 'Is Notario.PH by Qlegal available 24/7?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Notario.PH by Qlegal is available anytime, anywhere, so you can start your notarization request whenever it’s convenient for you. Your notarization session will then be scheduled with an available participating ENP.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-is-electronic-notarization-or-enotarization',
    category: 'Electronic Notarization',
    question: 'What is Electronic Notarization or ENotarization?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Electronic notarization is the performance of a notarial act such as an acknowledgment, affirmation or oath, jurat, or signature witnessing by a commissioned Electronic Notary Public (ENP) using an accredited Electronic Notarization Facility (ENF) and electronic documents.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-types-of-electronic-notarial-acts-are-covered-by-the-ru',
    category: 'Electronic Notarization',
    question:
        'What types of electronic notarial acts are covered by the Rules on eNotarization?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'The Rules on eNotarization cover four types of electronic notarial acts:',
      ),
      FaqSteps(<String>[
        'Acknowledgment by Electronic Means',
        'Affirmation or Oath by Electronic Means',
        'Jurat by Electronic Means',
        'Signature Witnessing by Electronic Means',
      ]),
      FaqNote(
        'Notarial wills and deposition-taking are excluded from the scope of eNotarization.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-is-the-difference-between-ien-and-ren',
    category: 'Electronic Notarization',
    question: 'What is the difference between IEN and REN?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'IEN (In-Person Electronic Notarization) is performed when all required participants are physically present before the Electronic Notary Public (ENP), while the documents, signatures, and notarial act are completed electronically through the Electronic Notarization Facility (ENF).',
      ),
      FaqParagraph(
        'REN (Remote Electronic Notarization) allows eligible notarization sessions to be conducted remotely through a secure ENF, enabling participants to connect with an ENP from anywhere within the Philippines, subject to the requirements of the Rules on eNotarization. International use may be supported where permitted by applicable laws and regulations.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-do-i-get-a-document-notarized-through-notario-ph-by-qleg',
    category: 'Electronic Notarization',
    question: 'How do I get a document notarized through Notario.PH by Qlegal?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Create or log in to your Notario.PH by Qlegal account, upload your document, and choose In-Person Electronic Notarization (IEN) or Remote Electronic Notarization (REN). Submit your request, complete the required identity verification and payment, and your selected or assigned Electronic Notary Public (ENP) will review your documents and guide you through the notarization process.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-documents-can-be-electronically-notarized',
    category: 'Electronic Notarization',
    question: 'What documents can be electronically notarized?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'The Rules on eNotarization recognize electronic documents in Portable Document Format (PDF) or Portable Document Format for Archival (PDF/A). These may include documents created electronically or scanned copies of paper documents, provided they meet the applicable requirements for electronic notarization.',
      ),
      FaqParagraph(
        'However, notarial wills and depositions are expressly excluded from eNotarization. Even if they are submitted in PDF or PDF/A format, they cannot be the subject of electronic notarial acts under the Rules on eNotarization.',
      ),
      FaqParagraph(
        'Notarial wills, depositions, and paper documents or instruments continue to be governed by A.M. No. 02-8-13, or the 2004 Rules on Notarial Practice.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'do-i-need-to-be-physically-present-for-enotarization',
    category: 'Electronic Notarization',
    question: 'Do I need to be physically present for Enotarization?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Not necessarily. eNotarization may be completed through either In-Person Electronic Notarization (IEN), Remote Electronic Notarization (REN), or a combination of both, depending on the applicable requirements.',
      ),
      FaqParagraph(
        'IEN is performed when the principal and any required witnesses are physically present before the Electronic Notary Public (ENP), while the electronic documents, signatures, and notarial act are processed through the Electronic Notarization Facility (ENF).',
      ),
      FaqParagraph(
        'REN allows the principal and any required witnesses to appear before the ENP through secure videoconferencing using the ENF, subject to the requirements of the Rules on eNotarization.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'when-is-ien-ren-or-a-combination-of-both-appropriate',
    category: 'Electronic Notarization',
    question: 'When is IEN, REN, or a combination of both appropriate?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'REN (Remote Electronic Notarization) is appropriate when the principal and any required witnesses cannot physically appear before the ENP. They appear remotely through the ENF’s secure videoconferencing facility and may participate in the same notarial transaction, subject to the requirements of the Rules on eNotarization.',
      ),
      FaqParagraph(
        'IEN (In-Person Electronic Notarization) is appropriate when the principal and any required witnesses can physically appear before the ENP. The participants appear in person, while the electronic document, signatures, and notarial act are completed through the ENF.',
      ),
      FaqParagraph(
        'A combination of REN and IEN may be used when some participants can appear physically before the ENP while others participate remotely, subject to the applicable requirements.',
      ),
      FaqHeading('In simple terms'),
      FaqBullets(<String>[
        'REN = appear remotely',
        'IEN = appear in person',
        'REN + IEN = participants may appear through a combination of remote and in-person participation',
      ]),
    ],
  ),
  PublishedFaq(
    id: 'can-witnesses-join-the-notarization-session-remotely',
    category: 'Electronic Notarization',
    question: 'Can witnesses join the notarization session remotely?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Witnesses may participate remotely in an REN session, complete the required identity verification, and electronically sign the document, subject to the Rules on eNotarization and the ENP’s requirements.',
      ),
      FaqParagraph(
        'Each witness must have their own Notario.PH by Qlegal account. Witnesses cannot use the principal’s account or share the principal’s device for the same videoconference session. This is because the ENF must independently verify the identity and credentials of every participant before the notarial act is performed.',
      ),
      FaqParagraph(
        'This separate-account requirement helps protect the identity of each participant and maintain the integrity, security, and auditability of the electronic notarial transaction.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-a-witness-use-the-principal-s-notario-ph-by-qlegal-accou',
    category: 'Electronic Notarization',
    question:
        'Can a witness use the principal’s Notario.PH by Qlegal account or device?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'No. Witnesses must also create and use their own accounts because the identity and credential of each participant is verified by the ENF prior to the performance of the notarial act. This procedure ensures the integrity of the notarial transaction.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-long-does-enotarization-take',
    category: 'Electronic Notarization',
    question: 'How long does Enotarization take?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Processing time depends on the type of document, completeness of your submission, required verification, and ENP availability. Once all requirements are complete, many straightforward notarization transactions can be completed in as little as five (5) minutes.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-reschedule-my-notarization-session',
    category: 'Electronic Notarization',
    question: 'Can I reschedule my notarization session?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. You may request to reschedule your notarization session through Notario.PH by Qlegal, subject to the availability of your selected ENP and applicable scheduling or rescheduling policies.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-notarize-documents-from-outside-the-philippines',
    category: 'Electronic Notarization',
    question: 'Can I notarize documents from outside the Philippines?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Electronic Notary Publics (ENPs) may perform Remote Electronic Notarization (REN) for principals located outside the Philippines, but only under specific conditions. At the time of the electronic notarial act:',
      ),
      FaqBullets(<String>[
        'The principal must be physically present within a Philippine embassy, consular office, or the office of a Philippine Honorary Consul; and',
        'A designated officer of the Philippine foreign service post must confirm the principal’s presence.',
      ]),
      FaqNote(
        'Important: This limited cross-border REN arrangement is subject to the laws, regulations, and practical restrictions of the country where the principal is located and may not be available in all jurisdictions.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'do-i-have-to-be-in-the-same-locality-as-the-enp-to-have-my-d',
    category: 'Electronic Notarization',
    question:
        'Do I have to be in the same locality as the ENP to have my documents electronically notarized?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'No. You do not need to be in the same locality as the ENP. Under the Rules on eNotarization, an ENP may perform Remote Electronic Notarization (REN) for eligible principals located anywhere in the Philippines, subject to the applicable requirements of the Rules.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-scan-a-paper-document-with-wet-signatures-and-upload-i',
    category: 'Electronic Notarization',
    question:
        'Can I scan a paper document with wet signatures and upload it to the ENF in PDF format for electronic notarization?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Scanned copies of paper documents bearing wet-ink signatures may be treated as electronic documents for purposes of the Rules on eNotarization.',
      ),
      FaqParagraph(
        'However, pre-signed electronic documents are permitted only for certain notarial acts, such as acknowledgment, affirmation, or oath, and remain subject to the applicable requirements of the Rules and the ENP.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-upload-multiple-documents-or-use-batch-enotarization-w',
    category: 'Electronic Notarization',
    question:
        'Can I upload multiple documents or use batch eNotarization with Notario.PH by Qlegal?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. You can upload multiple eligible documents and process them in a single Remote (REN) or In-Person Electronic Notarization (IEN) session, with a combined upload limit of 25 MB.',
      ),
      FaqParagraph(
        'Need more capacity? You can add another 25 MB for an additional fee, allowing you to process larger document sets efficiently in one notarization session.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'are-electronically-notarized-documents-legally-acceptable-an',
    category: 'Legal Compliance',
    question:
        'Are electronically notarized documents legally acceptable and recognized?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Under the Supreme Court Rules on eNotarization, a notarial act performed in accordance with the Rules has the same validity, force, and effect as a notarial act performed under the 2004 Rules on Notarial Practice.',
      ),
      FaqParagraph(
        'Accordingly, an electronically notarized document may be relied upon to the same extent as a traditionally notarized document, provided that all applicable legal requirements are satisfied and the notarial act is properly performed by a duly commissioned Electronic Notary Public (ENP).',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-does-notario-ph-by-qlegal-verify-my-identity',
    category: 'Legal Compliance',
    question: 'How does Notario.PH by Qlegal verify my identity?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Notario.PH by Qlegal uses KYC, document verification, liveness detection, and other security controls to support the identity-verification process. However, technology is not the final authority. The ENP is.',
      ),
      FaqParagraph(
        'At the heart of every IEN and REN transaction is a duly commissioned Electronic Notary Public (ENP) who remains responsible for the proper performance of the notarial act. AI and automated verification tools assist the ENP by helping validate identity, documents, and transaction integrity, while professional human judgment remains essential.',
      ),
      FaqParagraph(
        'Notario.PH by Qlegal combines trusted professionals with secure technology to create a scalable model of decentralized digital trust enabling people and organizations to verify, transact, and notarize securely and confidently in the digital economy.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-is-kyc-and-liveness-verification',
    category: 'Legal Compliance',
    question: 'What is KYC and liveness verification?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'KYC (Know Your Customer) verifies your identity by collecting required personal information and valid identification documents.',
      ),
      FaqParagraph(
        'Liveness verification helps confirm that you are a real, live person and that you match the identity being verified, helping protect against impersonation, fraud, and spoofing attempts.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-are-my-documents-and-personal-information-protected',
    category: 'Legal Compliance',
    question: 'How are my documents and personal information protected?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Notario.PH by Qlegal uses encryption, secure access controls, identity verification, audit trails, and other security safeguards designed to protect your documents and personal information throughout the notarization process.',
      ),
      FaqParagraph(
        'Our security measures are designed to support compliance with applicable data privacy, information security, and electronic notarization requirements, helping keep your information secure, confidential, and traceable.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'are-notarized-documents-tamper-evident',
    category: 'Legal Compliance',
    question: 'Are notarized documents tamper-evident?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Notario.PH by Qlegal uses digital notarial seals and tamper-evident records, including blockchain-based security controls, to help protect the integrity, authenticity, and traceability of electronically notarized documents.',
      ),
      FaqParagraph(
        'These technologies provide an additional layer of trust and help make unauthorized alteration or tampering detectable and auditable throughout the document lifecycle.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-verify-the-authenticity-of-a-notarized-document',
    category: 'Legal Compliance',
    question: 'Can I verify the authenticity of a notarized document?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Notario.PH by Qlegal provides secure mechanisms to verify electronically notarized documents and their associated notarial records, subject to the applicable verification process.',
      ),
      FaqParagraph(
        'To verify a Notario.PH by Qlegal–notarized document, simply scan its QR code to access the available verification information and confirm its authenticity and integrity.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-long-are-documents-and-session-recordings-stored',
    category: 'Legal Compliance',
    question: 'How long are documents and session recordings stored?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Completed notarized documents and live session recordings are securely stored and accessible through your Notario.PH by Qlegal account for up to 90 days under the standard retention period.',
      ),
      FaqParagraph(
        'Extended storage may be available for an additional fee, subject to Notario.PH’s applicable policies, legal requirements, and retention rules.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'is-the-performance-of-an-electronic-notarial-act-required-to',
    category: 'Legal Compliance',
    question:
        'Is the performance of an electronic notarial act required to be recorded?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'No. AV recording is not automatic. The creation and retention of an audiovisual (AV) recording is at the discretion and for the benefit of the principal. If you want your REN session recorded, you must request the recording before the electronic notarial act begins.',
      ),
      FaqParagraph(
        'If requested, the AV recording may be created and made available for download, subject to applicable retention policies, fees, and legal requirements. The process is similar to recording and downloading a session using a standard videoconferencing platform.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-will-the-enp-know-the-location-of-the-parties-to-ren',
    category: 'Legal Compliance',
    question: 'How will the ENP know the location of the parties to REN?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Notario.PH by Qlegal uses geolocation and other security controls to verify a participant’s location during an electronic notarization session. The platform is designed to detect and restrict the use of VPNs or similar technologies intended to mask or alter the user’s actual location, in accordance with the Rules on eNotarization.',
      ),
      FaqParagraph(
        'The ENP may also require participants to pan or move their camera during the session to help visually confirm their physical surroundings and location.',
      ),
      FaqParagraph(
        'These measures work together to strengthen location verification, transaction integrity, and compliance with the applicable eNotarization requirements.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-much-does-electronic-notarization-cost',
    category: 'Pricing',
    question: 'How much does Electronic Notarization cost?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Fees vary depending on the type of notarization, the document, and the applicable Electronic Notary Public (ENP) fees. As a general guide, fees may start at approximately ₱400–₱600 or more, depending on the transaction.',
      ),
      FaqParagraph(
        'The total applicable cost will be clearly displayed for your review before you confirm the notarization request, so you know the fees in advance.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'are-there-additional-fees-for-ien-or-ren',
    category: 'Pricing',
    question: 'Are there additional fees for IEN or REN?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'IEN and REN sessions are priced at the same standard notarization rate, although fees may vary depending on the applicable ENP and type of notarial act.',
      ),
      FaqParagraph('Additional services may incur separate fees, such as:'),
      FaqBullets(<String>[
        'REN session recording – secure audiovisual recording upon request',
        'Additional document upload capacity – an additional 25 MB beyond the standard limit',
        'Extended document access – extend online access to a completed notarized document for up to one year per document',
      ]),
      FaqParagraph(
        'All applicable fees will be clearly disclosed before you confirm the transaction, so you can review the total cost in advance.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-do-i-pay-for-a-notarization-session',
    category: 'Pricing',
    question: 'How do I pay for a notarization session?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Payments can be made through the available cash and online payment options provided by Notario.PH by Qlegal. For Electronic Notary Publics (ENPs) using designated payment facilities, applicable payments may be credited directly to the ENP’s account, subject to the terms, conditions, and processing requirements of the applicable payment provider.',
      ),
      FaqParagraph(
        'All applicable fees and charges will be clearly presented before the transaction is confirmed.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-is-the-cancellation-rescheduling-and-refund-policy',
    category: 'Pricing',
    question: 'What is the cancellation, rescheduling, and refund policy?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Refund eligibility depends on the reason for cancellation, transaction status, applicable ENP policies, and Notario.PH by Qlegal’s prevailing terms and conditions. Any approved refund will be processed in accordance with the applicable refund policy.',
      ),
      FaqHeading('Cancellation during an ongoing notarization session'),
      FaqBullets(<String>[
        'First cancellation: The cancellation fee is waived.',
        'Second and subsequent cancellations: A ₱75 cancellation fee will apply when the cancellation is initiated by the client/signatory during an ongoing session.',
      ]),
      FaqHeading('Rescheduling'),
      FaqBullets(<String>[
        'You may reschedule your session free of charge up to 24 hours before the scheduled appointment, subject to ENP availability.',
        'If rescheduling is requested during an ongoing notarization session, a ₱50 rescheduling fee will apply.',
      ]),
      FaqHeading('No-show'),
      FaqParagraph(
        'A ₱50 no-show fee applies if the client/signatory fails to appear or participate during the scheduled notarization session.',
      ),
      FaqParagraph(
        'All applicable fees and refund conditions will be disclosed in accordance with Notario.PH by Qlegal’s prevailing policies and terms.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-do-i-become-a-notario-ph-by-qlegal-partner-enp',
    category: 'For Electronic Notary Publics (ENPs)',
    question: 'How do I become a Notario.PH by Qlegal Partner ENP?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Getting started is simple. Create your Notario.PH by Qlegal account, complete the required business information, and upload the legal and supporting documents required for ENP registration.',
      ),
      FaqParagraph(
        'Once your application is submitted, our team will review your requirements and send you an email with the application status and confirmation. The review and confirmation process typically takes up to three (3) business days, subject to the completeness and verification of your submitted documents.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-does-an-enp-receive-notarization-requests',
    category: 'For Electronic Notary Publics (ENPs)',
    question: 'How does an ENP receive notarization requests?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Participating Electronic Notary Publics (ENPs) can receive notarization requests from clients through the Notario.PH by Qlegal platform. Requests may be matched or assigned based on the ENP’s profile, availability, service coverage, and applicable booking procedures.',
      ),
      FaqParagraph(
        'ENPs can manage their availability and accept eligible requests through the platform, helping clients connect with the right notarial professional efficiently and securely.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-set-my-own-schedule-and-availability',
    category: 'For Electronic Notary Publics (ENPs)',
    question: 'Can I set my own schedule and availability?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. ENPs can manage their availability and schedules through Notario.PH by Qlegal, allowing them to accept notarization requests based on their preferred working hours, availability, and capacity.',
      ),
      FaqParagraph(
        'This gives ENPs greater flexibility and control while helping clients connect with an available ENP at a convenient time.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-i-reschedule-a-notarization-session',
    category: 'For Electronic Notary Publics (ENPs)',
    question: 'Can I reschedule a notarization session?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. ENPs may coordinate with clients and reschedule notarization sessions through Notario.PH by Qlegal, subject to client communication, ENP availability, and applicable scheduling policies.',
      ),
      FaqParagraph(
        'If an ENP initiates or requests rescheduling during an ongoing electronic notarization session, a 1 Qredit rescheduling fee will apply.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-do-enps-receive-payments',
    category: 'For Electronic Notary Publics (ENPs)',
    question: 'How do ENPs receive payments?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'ENPs can receive applicable payments through their preferred designated payment facility. Notario.PH by Qlegal provides participating ENPs with available payment options and facilitates the application and account-linking process.',
      ),
      FaqParagraph(
        'ENPs may select a payment facility, complete the required partner application, and link their bank or eligible payment account, subject to the payment provider’s terms, fees, verification procedures, and account requirements.',
      ),
      FaqParagraph(
        'Payments will be processed and credited in accordance with the applicable payment facility’s policies.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-are-qredits-and-how-are-they-consumed',
    category: 'For Electronic Notary Publics (ENPs)',
    question: 'What are Qredits and how are they consumed?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Qredits are Notario.PH by Qlegal’s platform usage credits. 1 Qredit = ₱50 and may be used for eligible platform services and features.',
      ),
      FaqParagraph(
        'For participating Partner ENPs, the applicable partnership package may include a minimum monthly or annual Qredits commitment, with credits consumed based on the services used.',
      ),
      FaqParagraph(
        'Qredit validity and transferability depend on the applicable partnership terms and policies.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-happens-when-my-enp-commission-expires-is-suspended-or-',
    category: 'For Electronic Notary Publics (ENPs)',
    question:
        'What happens when my ENP commission expires, is suspended, or revoked?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Notario.PH by Qlegal ENP Partner status and access to perform electronic notarization are subject to maintaining a valid and active Electronic Notary Public (ENP) commission.',
      ),
      FaqParagraph(
        'If an ENP’s commission expires, is suspended, cancelled, or revoked, Notario.PH by Qlegal may temporarily suspend the ENP’s electronic notarization access until the commission is renewed or reinstated and all applicable requirements are satisfied.',
      ),
      FaqParagraph(
        'This helps ensure that electronic notarization services are performed only by duly commissioned and authorized ENPs.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-is-the-jurisdiction-of-enps',
    category: 'For Electronic Notary Publics (ENPs)',
    question: 'What is the jurisdiction of ENPs?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'A duly commissioned Electronic Notary Public (ENP) may perform eligible electronic notarial acts:',
      ),
      FaqBullets(<String>[
        'For principals located anywhere in the Philippines, subject to the requirements of the Rules on eNotarization; and',
        'For principals located outside the Philippines, provided that, at the time of the electronic notarial act: the ENP is physically located in the Philippines; and the principal is physically present within the premises of a Philippine Embassy, Consular Office, or Office of a Philippine Honorary Consul, as applicable.',
      ]),
      FaqParagraph(
        'This limited cross-border REN arrangement is subject to the Rules on eNotarization and applicable laws and regulations of the jurisdiction where the principal is located.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'do-i-have-to-possess-an-existing-notarial-commission-under-t',
    category: 'For Electronic Notary Publics (ENPs)',
    question:
        'Do I have to possess an existing notarial commission under the 2004 Notarial Rules before I can apply for and be issued an Electronic Notarial Commission?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'No. Holding an existing notarial commission under the 2004 Rules on Notarial Practice is not a prerequisite for obtaining an Electronic Notarial Commission (ENP Commission).',
      ),
      FaqParagraph(
        'Applicants must, however, meet the qualifications and requirements prescribed under the Supreme Court Rules on eNotarization for the issuance of an Electronic Notarial Commission.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'what-steps-should-i-take-if-a-principal-is-located-abroad',
    category: 'For Electronic Notary Publics (ENPs)',
    question: 'What steps should I take if a principal is located abroad?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'The ENP must verify that all applicable conditions under Section 5, Rule IV of the Rules on eNotarization are satisfied before proceeding. This includes:',
      ),
      FaqBullets(<String>[
        'Confirming the principal’s declared location;',
        'Requesting the principal to pan or move the camera to help verify the declared location; and',
        'For principals located abroad, obtaining confirmation from a designated officer of the Philippine foreign service post that the principal is physically present within the required premises.',
      ]),
      FaqParagraph(
        'If all applicable requirements are satisfied, the electronic notarial transaction may proceed. If any required condition is not met, the ENP may refuse to perform or complete the electronic notarial act.',
      ),
      FaqParagraph(
        'Any refusal to proceed must be properly recorded in the Electronic Notarial Book, in accordance with Section 2(b), Rule VIII of the Rules on eNotarization.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'do-enps-have-the-same-reportorial-obligation-as-those-under-',
    category: 'For Electronic Notary Publics (ENPs)',
    question:
        'Do ENPs have the same reportorial obligation as those under the 2004 Notarial Rules?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. During the Transitional Period from the effectivity of the Rules on eNotarization until the Supreme Court Central Notarial Database (SC-CND) is established and operational, the ENP must submit the required electronic records to the Supreme Court through the designated reporting channel.',
      ),
      FaqParagraph(
        'The ENP must submit, within the first ten (10) days of the following month:',
      ),
      FaqBullets(<String>[
        'A certified electronic copy of the Electronic Notarial Book containing the month’s entries; and',
        'Copies of the corresponding electronically notarized documents.',
      ]),
      FaqNote(
        'Example: Records for January must be submitted on or before February 10.',
      ),
      FaqParagraph(
        'If there are no entries for the month, the ENP must instead submit a statement confirming that there were no notarial entries to report.',
      ),
      FaqParagraph(
        'Once the SC-CND is established and operational, this manual reporting requirement will cease, as the ENF will automatically transmit the required records to the SC-CND in accordance with the Rules.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'is-the-creation-and-retention-of-av-recordings-of-the-electr',
    category: 'For Electronic Notary Publics (ENPs)',
    question:
        'Is the creation and retention of AV recordings of the electronic notarial act mandatory?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'No. The creation and retention of an audiovisual (AV) recording of an electronic notarial act is at the discretion and for the benefit of the principal. An ENP is not required to create or retain an AV recording unless the principal requests one, subject to the applicable rules and requirements.',
      ),
      FaqParagraph(
        'If an AV recording is requested, the request should be made before the electronic notarial act begins.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'are-the-enps-required-to-retain-copies-of-the-notarized-docu',
    category: 'For Electronic Notary Publics (ENPs)',
    question:
        'Are the ENPs required to retain copies of the notarized documents, and copies of the Electronic Notarial Book?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'ENPs are required to retain copies of electronically notarized documents for the duration of their Electronic Notarial Commission, unless a court of competent jurisdiction orders a longer retention period.',
      ),
      FaqParagraph(
        'ENPs must also maintain a duplicate copy of their Electronic Notarial Book for the duration of their commission.',
      ),
      FaqParagraph(
        'These retention requirements help preserve the integrity, accessibility, and auditability of electronic notarial records in accordance with the Rules on eNotarization.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-enterprises-integrate-notario-ph-by-qlegal-with-their-ex',
    category: 'For Enterprises',
    question:
        'Can enterprises integrate Notario.PH by Qlegal with their existing systems?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Notario.PH by Qlegal is designed to integrate with eligible ERP, case management, document management, and other enterprise systems through secure APIs.',
      ),
      FaqParagraph(
        'This enables organizations to initiate notarization requests, exchange documents and data, track transaction status, and retrieve notarized records directly within their existing workflows, reducing manual processes and creating a seamless digital notarization experience.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'does-notario-ph-by-qlegal-offer-api-integration',
    category: 'For Enterprises',
    question: 'Does Notario.PH by Qlegal offer API integration?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Notario.PH by Qlegal provides secure API capabilities that allow organizations to integrate electronic notarization directly into their existing systems, applications, and business workflows.',
      ),
      FaqParagraph(
        'This enables organizations to incorporate notarization seamlessly into their digital processes while maintaining security, traceability, and compliance with applicable requirements.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-we-automate-our-enotarization-workflows',
    category: 'For Enterprises',
    question: 'Can we automate our ENotarization workflows?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Organizations can integrate Notario.PH by Qlegal into their existing systems, applications, and workflows through secure APIs. This can help automate key processes such as document submission, notarization requests, electronic signing, transaction tracking, and record management, subject to the applicable integration scope and requirements.',
      ),
      FaqParagraph(
        'This allows organizations to embed electronic notarization directly into their digital processes without disrupting their existing workflows.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-multiple-users-manage-enotarization-requests',
    category: 'For Enterprises',
    question: 'Can multiple users manage ENotarization requests?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Business and organizational accounts can support multiple authorized users with role-based access, depending on the organization’s Notario.PH by Qlegal account configuration.',
      ),
      FaqParagraph(
        'This allows organizations to assign appropriate access and responsibilities to team members while maintaining security, accountability, and control over notarization transactions and records.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-notario-ph-by-qlegal-support-high-volume-notarization',
    category: 'For Enterprises',
    question: 'Can Notario.PH by Qlegal support high-volume notarization?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Notario.PH by Qlegal is designed to support scalable, high-volume electronic notarization workflows for businesses and organizations.',
      ),
      FaqParagraph(
        'Organizations can streamline large-volume transactions through features such as batch eNotarization, multiple document uploads, and scheduling of multiple REN sessions, helping teams process notarizations more efficiently while maintaining secure verification, tracking, and record management.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'can-we-track-and-audit-enotarization-transactions',
    category: 'For Enterprises',
    question: 'Can we track and audit ENotarization transactions?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Yes. Notario.PH by Qlegal maintains verifiable notarization records, audit trails, transaction histories, and electronic notarial records to support monitoring, traceability, and audit requirements.',
      ),
      FaqParagraph(
        'These records help provide a clear and traceable history of each transaction, subject to applicable retention, privacy, security, and regulatory requirements.',
      ),
    ],
  ),
  PublishedFaq(
    id: 'how-can-our-organization-become-a-notario-ph-by-qlegal-enter',
    category: 'For Enterprises',
    question:
        'How can our organization become a Notario.PH by Qlegal Enterprise Partner?',
    blocks: <FaqBlock>[
      FaqParagraph(
        'Organizations can partner with Notario.PH by Qlegal to integrate electronic notarization into their business workflows, serving clients at scale. We offer flexible partnership opportunities based on your organization’s transaction volume, integration requirements, and business objectives.',
      ),
      FaqHeading('Explore our partnership programs'),
      FaqBullets(<String>[
        'Notario.PH by Qlegal for Business – Enterprise solutions for businesses and organizations.',
        'Notario.PH by Qlegal Affiliate Partner – Grow your business by referring clients to Notario.PH.',
        'Notario.PH by Qlegal Referral Partner – Earn through qualified client referrals and introductions.',
      ]),
      FaqParagraph(
        'Contact us to discuss partnership opportunities, API integration, high-volume notarization, and customized solutions.',
      ),
    ],
  ),
];
