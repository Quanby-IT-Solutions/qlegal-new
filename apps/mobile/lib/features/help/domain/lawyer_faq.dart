import 'package:mobile/features/help/domain/published_faq.dart';

/// The website's own grouping for lawyers (ENPs), as `publishedFaqCategories` names it.
const String lawyerFaqCategory = 'For Electronic Notary Publics (ENPs)';

/// The answers a lawyer is shown under "Common questions" on the Help tab.
///
/// **The website's answers, not ours.** The app's own five bundled questions are what a
/// person getting a document notarised asks (what a jurat is, which IDs are accepted), and a
/// lawyer was being shown them. The website already publishes a category for ENPs, so the
/// lawyer's list is picked from it, and no legal copy is written here.
///
/// The ones chosen are what an enrolled ENP most often needs while working: how requests
/// arrive, their own schedule, how they are paid, how Qredits are consumed, and what
/// happens to a commission that lapses. "How do I become a Partner ENP" is enrolment and is
/// left to the full list. An id the website later drops simply falls out of the list; if
/// none is left the Help tab returns to its own questions rather than showing a bare list.
const List<String> lawyerCommonQuestionIds = <String>[
  'how-does-an-enp-receive-notarization-requests',
  'can-i-set-my-own-schedule-and-availability',
  'how-do-enps-receive-payments',
  'what-are-qredits-and-how-are-they-consumed',
  'what-happens-when-my-enp-commission-expires-is-suspended-or-',
];

/// [all] filtered to the lawyer's common questions, in the order above.
List<PublishedFaq> lawyerCommonQuestions(List<PublishedFaq> all) =>
    <PublishedFaq>[
      for (final String id in lawyerCommonQuestionIds)
        for (final PublishedFaq faq in all)
          if (faq.id == id && faq.category == lawyerFaqCategory && faq.isListed)
            faq,
    ];
