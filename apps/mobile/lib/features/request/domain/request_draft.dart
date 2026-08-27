import 'dart:convert';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';

/// The seven steps of the wizard (REQ-1, FR-REQ-01, SF-12).
///
/// **One task per screen, and the list is the definition.** SF-12 is not a layout
/// preference; it is why the progress indicator can say "Step 3 of 7" truthfully. A screen
/// that asked two questions would make the count a lie.
enum RequestStep {
  document,
  act,
  mode,
  notary,
  signers,
  schedule,
  review;

  int get position => index + 1;

  static int get total => values.length;

  String labelOf(AppL10n l10n) => switch (this) {
    RequestStep.document => l10n.reqStepDocument,
    RequestStep.act => l10n.reqStepAct,
    RequestStep.mode => l10n.reqStepMode,
    RequestStep.notary => l10n.reqStepNotary,
    RequestStep.signers => l10n.reqStepSigners,
    RequestStep.schedule => l10n.reqStepSchedule,
    RequestStep.review => l10n.reqStepReview,
  };

  RequestStep? get next => index + 1 < values.length ? values[index + 1] : null;

  RequestStep? get previous => index > 0 ? values[index - 1] : null;
}

/// Someone else who must sign (FR-REQ-03).
class AdditionalSigner {
  const AdditionalSigner({required this.name, required this.email});

  final String name;
  final String email;

  Map<String, String> toJson() => <String, String>{
    'name': name,
    'email': email,
  };

  static AdditionalSigner? fromJson(Map<String, Object?> json) {
    final Object? name = json['name'];
    final Object? email = json['email'];
    if (name is! String || name.trim().isEmpty) return null;
    if (email is! String || email.trim().isEmpty) return null;
    return AdditionalSigner(name: name, email: email);
  }

  @override
  bool operator ==(Object other) =>
      other is AdditionalSigner &&
      other.email.toLowerCase() == email.toLowerCase();

  /// Equality is **by email alone**, deliberately: two entries for one address are two
  /// invitations to the same person, and the name they were typed under does not change
  /// that.
  @override
  int get hashCode => email.toLowerCase().hashCode;
}

/// Everything the user has chosen so far (REQ-1, SF-25).
///
/// **A value, persisted at every change.** SF-25 requires in-progress input to survive
/// backgrounding and unexpected termination, and SF-21 requires back navigation to lose
/// nothing. Both are the same property here: the draft is written whenever it changes, so
/// there is no "unsaved" state to lose — the same rule FND-6's `DraftStore` was built for
/// and ONB-4 proved.
class RequestDraft {
  const RequestDraft({
    this.documentId,
    this.documentTitle,
    this.act,
    this.mode,
    this.notaryId,
    this.notaryName,
    this.signers = const <AdditionalSigner>[],
    this.scheduledAt,
    this.isOnDemand = false,
  });

  final String? documentId;
  final String? documentTitle;
  final NotarialAct? act;
  final SessionMode? mode;
  final String? notaryId;

  /// Kept alongside the id so the review screen can name the notary without another fetch
  /// — and so a review shown offline still says who, rather than an identifier.
  final String? notaryName;

  final List<AdditionalSigner> signers;

  /// In UTC. Displayed in Asia/Manila by `PhFormats` (NFR-LOC-02).
  final DateTime? scheduledAt;

  final bool isOnDemand;

  /// Whether [step] has everything it needs.
  ///
  /// The signers step is complete when the user has *answered* — including answering "no
  /// one else" — which is why an empty list is not incomplete. Making it so would trap
  /// the common case behind a control the user has no reason to touch.
  bool isComplete(RequestStep step) => switch (step) {
    RequestStep.document => documentId != null,
    RequestStep.act => act != null,
    RequestStep.mode => mode != null,
    RequestStep.notary => notaryId != null,
    RequestStep.signers => true,
    RequestStep.schedule => scheduledAt != null || isOnDemand,
    RequestStep.review => false,
  };

  /// The first step still missing something — where a resumed wizard opens.
  RequestStep get firstIncomplete {
    for (final RequestStep step in RequestStep.values) {
      if (step == RequestStep.review) break;
      if (!isComplete(step)) return step;
    }
    return RequestStep.review;
  }

  bool get isReadyForReview => RequestStep.values
      .where((RequestStep step) => step != RequestStep.review)
      .every(isComplete);

  RequestDraft copyWith({
    String? documentId,
    String? documentTitle,
    NotarialAct? act,
    SessionMode? mode,
    String? notaryId,
    String? notaryName,
    List<AdditionalSigner>? signers,
    DateTime? scheduledAt,
    bool? isOnDemand,
  }) => RequestDraft(
    documentId: documentId ?? this.documentId,
    documentTitle: documentTitle ?? this.documentTitle,
    act: act ?? this.act,
    mode: mode ?? this.mode,
    notaryId: notaryId ?? this.notaryId,
    notaryName: notaryName ?? this.notaryName,
    signers: signers ?? this.signers,
    scheduledAt: scheduledAt ?? this.scheduledAt,
    isOnDemand: isOnDemand ?? this.isOnDemand,
  );

  /// Choosing a scheduled time clears on-demand, and vice versa.
  ///
  /// Its own method because `copyWith` cannot express "set this **and** unset that", and
  /// a draft that is both scheduled and on-demand would reach review with two answers to
  /// one question.
  RequestDraft scheduledFor(DateTime when) => RequestDraft(
    documentId: documentId,
    documentTitle: documentTitle,
    act: act,
    mode: mode,
    notaryId: notaryId,
    notaryName: notaryName,
    signers: signers,
    scheduledAt: when,
    isOnDemand: false,
  );

  RequestDraft asOnDemand() => RequestDraft(
    documentId: documentId,
    documentTitle: documentTitle,
    act: act,
    mode: mode,
    notaryId: notaryId,
    notaryName: notaryName,
    signers: signers,
    scheduledAt: null,
    isOnDemand: true,
  );

  /// Adds a signer, refusing a duplicate address.
  RequestDraft withSigner(AdditionalSigner signer) => signers.contains(signer)
      ? this
      : copyWith(signers: <AdditionalSigner>[...signers, signer]);

  RequestDraft withoutSigner(String email) => copyWith(
    signers: signers
        .where(
          (AdditionalSigner s) => s.email.toLowerCase() != email.toLowerCase(),
        )
        .toList(),
  );

  Map<String, String> toDraftValues() => <String, String>{
    'draft': jsonEncode(<String, Object?>{
      'documentId': documentId,
      'documentTitle': documentTitle,
      'act': act?.wireName,
      'mode': mode?.wireName,
      'notaryId': notaryId,
      'notaryName': notaryName,
      'signers': signers.map((AdditionalSigner s) => s.toJson()).toList(),
      'scheduledAt': scheduledAt?.toUtc().toIso8601String(),
      'isOnDemand': isOnDemand,
    }),
  };

  /// Rebuilds a persisted draft.
  ///
  /// **Every field is optional on the way back in.** A draft written by a build that knew
  /// a field this one does not must still restore the fields it *does* know — losing six
  /// answers because the seventh is unreadable is the outcome SF-25 exists to prevent.
  static RequestDraft fromDraftValues(Map<String, String> values) {
    final String? raw = values['draft'];
    if (raw == null || raw.isEmpty) return const RequestDraft();
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map<String, Object?>) return const RequestDraft();
      return RequestDraft(
        documentId: decoded['documentId'] as String?,
        documentTitle: decoded['documentTitle'] as String?,
        act: NotarialAct.fromWire(decoded['act'] as String?),
        mode: SessionMode.fromWire(decoded['mode'] as String?),
        notaryId: decoded['notaryId'] as String?,
        notaryName: decoded['notaryName'] as String?,
        signers: <AdditionalSigner>[
          for (final Object? row
              in (decoded['signers'] as List<Object?>?) ?? const <Object?>[])
            if (row is Map<String, Object?>)
              if (AdditionalSigner.fromJson(row) case final AdditionalSigner s)
                s,
        ],
        scheduledAt: DateTime.tryParse(decoded['scheduledAt'] as String? ?? ''),
        isOnDemand: decoded['isOnDemand'] == true,
      );
    } on FormatException {
      return const RequestDraft();
    }
  }
}
