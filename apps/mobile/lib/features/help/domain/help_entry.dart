import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';

/// Help for one screen, keyed to the NAV-1 registry (SUP-1, FR-SUP-04).
class HelpEntry {
  const HelpEntry({
    required this.topic,
    required this.title,
    required this.body,
  });

  /// The registry's `helpTopic`. **The same key FND-4's inventory audit uses**, which is
  /// what makes coverage checkable rather than assumed — the ticket's own technical note.
  final String topic;

  final String title;
  final String body;
}

/// The help content that ships with the app (SUP-1, FR-SUP-04, FR-SUP-07).
///
/// **Bundled, not fetched.** FR-SUP-07 requires previously retrieved help to remain
/// viewable offline, and a cache satisfies that only from the second time onwards: the
/// first time a user needs help with no signal — which is exactly when a person reaches for
/// help — a cache is empty. Content authored in the LOC-1 catalogue ships in the binary, so
/// help reads offline always, including on a first launch. `HelpContentSource` overlays
/// server-supplied copy on top when it can be fetched; the bundled text is the floor and
/// can never be missing.
///
/// The cost is that changing a sentence needs a release. That is already true of every
/// other string in the app under LOC-1, and DSG-1's Copy Deck is a release-time artefact.
class HelpCatalogue {
  const HelpCatalogue._();

  /// Topics with no help entry, and why.
  ///
  /// **Empty, deliberately.** The DoD requires "every screen has a mapped help entry or a
  /// filed exemption", so the exemption list is a real mechanism rather than an idea — but
  /// nothing is exempt today. A future full-screen capture step might be; it would be
  /// listed here with its reason, in a diff, rather than quietly falling through.
  static const Map<String, String> exemptions = <String, String>{};

  /// Every entry, by registry topic.
  static Map<String, HelpEntry> of(AppL10n l10n) => <String, HelpEntry>{
    'getting_started': HelpEntry(
      topic: 'getting_started',
      title: l10n.helpTopicGettingStartedTitle,
      body: l10n.helpTopicGettingStartedBody,
    ),
    'signing_in': HelpEntry(
      topic: 'signing_in',
      title: l10n.helpTopicSigningInTitle,
      body: l10n.helpTopicSigningInBody,
    ),
    'your_details': HelpEntry(
      topic: 'your_details',
      title: l10n.helpTopicYourDetailsTitle,
      body: l10n.helpTopicYourDetailsBody,
    ),
    'email_verification': HelpEntry(
      topic: 'email_verification',
      title: l10n.helpTopicEmailVerificationTitle,
      body: l10n.helpTopicEmailVerificationBody,
    ),
    'identity_verification': HelpEntry(
      topic: 'identity_verification',
      title: l10n.helpTopicIdentityVerificationTitle,
      body: l10n.helpTopicIdentityVerificationBody,
    ),
    'account_recovery': HelpEntry(
      topic: 'account_recovery',
      title: l10n.helpTopicAccountRecoveryTitle,
      body: l10n.helpTopicAccountRecoveryBody,
    ),
    'home': HelpEntry(
      topic: 'home',
      title: l10n.helpTopicHomeTitle,
      body: l10n.helpTopicHomeBody,
    ),
    'documents': HelpEntry(
      topic: 'documents',
      title: l10n.helpTopicDocumentsTitle,
      body: l10n.helpTopicDocumentsBody,
    ),
    'add_document': HelpEntry(
      topic: 'add_document',
      title: l10n.helpTopicAddDocumentTitle,
      body: l10n.helpTopicAddDocumentBody,
    ),
    'notarization_request': HelpEntry(
      topic: 'notarization_request',
      title: l10n.helpTopicNotarizationRequestTitle,
      body: l10n.helpTopicNotarizationRequestBody,
    ),
    'payment': HelpEntry(
      topic: 'payment',
      title: l10n.helpTopicPaymentTitle,
      body: l10n.helpTopicPaymentBody,
    ),
    'video_session': HelpEntry(
      topic: 'video_session',
      title: l10n.helpTopicVideoSessionTitle,
      body: l10n.helpTopicVideoSessionBody,
    ),
    'signing': HelpEntry(
      topic: 'signing',
      title: l10n.helpTopicSigningTitle,
      body: l10n.helpTopicSigningBody,
    ),
    'invitations': HelpEntry(
      topic: 'invitations',
      title: l10n.helpTopicInvitationsTitle,
      body: l10n.helpTopicInvitationsBody,
    ),
    'delivery': HelpEntry(
      topic: 'delivery',
      title: l10n.helpTopicDeliveryTitle,
      body: l10n.helpTopicDeliveryBody,
    ),
    'notifications': HelpEntry(
      topic: 'notifications',
      title: l10n.helpTopicNotificationsTitle,
      body: l10n.helpTopicNotificationsBody,
    ),
    'settings': HelpEntry(
      topic: 'settings',
      title: l10n.helpTopicSettingsTitle,
      body: l10n.helpTopicSettingsBody,
    ),
    'help': HelpEntry(
      topic: 'help',
      title: l10n.helpTopicHelpTitle,
      body: l10n.helpTopicHelpBody,
    ),
  };

  /// Help for the screen at [path], or null when the registry does not publish it.
  static HelpEntry? forPath(AppL10n l10n, String path) {
    final String? topic = RouteRegistry.byPath(path)?.helpTopic;
    return topic == null ? null : of(l10n)[topic];
  }

  /// Every topic the registry publishes. The audit's left-hand side.
  static Set<String> publishedTopics() =>
      RouteRegistry.routes.map((AppRoute r) => r.helpTopic).toSet();

  /// Topics with neither an entry nor an exemption. **Must be empty** (the DoD).
  static Set<String> uncovered(AppL10n l10n) {
    final Map<String, HelpEntry> entries = of(l10n);
    return publishedTopics()
        .where(
          (String topic) =>
              !entries.containsKey(topic) && !exemptions.containsKey(topic),
        )
        .toSet();
  }

  /// Entries with no route pointing at them — dead help, which is its own kind of drift.
  static Set<String> orphaned(AppL10n l10n) {
    final Set<String> published = publishedTopics();
    return of(l10n).keys.where((String t) => !published.contains(t)).toSet();
  }
}

/// One FAQ item (FR-SUP-05).
class FaqItem {
  const FaqItem({required this.question, required this.answer});

  final String question;
  final String answer;

  /// The five the proposed design lists, in its order.
  ///
  /// [hasPhoneLine] is `SupportContact.isConfigured`. Without a number the phone answer
  /// points to chat instead of saying "Call us" (MQA-8, 10/29): the page shows no number
  /// to call, so the promise could not be kept.
  static List<FaqItem> all(
    AppL10n l10n, {
    bool hasPhoneLine = false,
  }) => <FaqItem>[
    FaqItem(
      question: l10n.helpFaqJuratQuestion,
      answer: l10n.helpFaqJuratAnswer,
    ),
    FaqItem(question: l10n.helpFaqCostQuestion, answer: l10n.helpFaqCostAnswer),
    FaqItem(
      question: l10n.helpFaqLegalQuestion,
      answer: l10n.helpFaqLegalAnswer,
    ),
    FaqItem(question: l10n.helpFaqIdsQuestion, answer: l10n.helpFaqIdsAnswer),
    FaqItem(
      question: l10n.helpFaqPhoneQuestion,
      answer: hasPhoneLine
          ? l10n.helpFaqPhoneAnswer
          : l10n.helpFaqPhoneAnswerNoLine,
    ),
  ];
}
