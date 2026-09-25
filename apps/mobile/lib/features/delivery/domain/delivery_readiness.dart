import 'package:mobile/core/l10n/l10n.dart';

/// What the client may honestly say about a finished session's document (NPR-5).
///
/// **The distinction the delivery surface did not draw.** `NotarizedDocument` answered one
/// question — is there a `fileObjectId` to fetch? — and everything else collapsed into
/// "download unavailable". Six different things produce that answer, and they are not the
/// same thing to tell a client:
///
///   * finalization is still running, and waiting is all there is to do;
///   * only the uploaded original exists, and it is **not** a notarized document;
///   * the seal is published and the bytes are ready;
///   * the provider refused, or the document is unpublished, or the scan blocked it;
///   * the registry entry has been voided;
///   * this account is not authorized for it.
///
/// The one that matters most is the second. An unsealed source presented as notarized is a
/// client taking an unnotarized PDF to a bank, which is why the ticket's technical note is
/// *"never silently fall back from refused sealed PDF to original"*.
enum DeliveryReadiness {
  /// The session ended and the server has not published a seal yet.
  ///
  /// Not an error and not readiness: the client shows progress and re-reads.
  processing,

  /// The uploaded source exists and no seal does.
  ///
  /// **Labelled as the original, always.** This is the state that must never borrow the
  /// word "notarized".
  originalOnly,

  /// A published sealed PDF this client is authorized to read.
  sealedReady,

  /// The provider refused, the document is unpublished, or the scan blocked it.
  refused,

  /// The registry entry was voided. The sealed artefact is no longer a valid output.
  voided,

  /// A different account, a revoked grant, or an expired link.
  unauthorized,

  /// A state this build does not recognise.
  ///
  /// **Never resolved to ready.** An unknown delivery state that rendered as notarized is
  /// the worst outcome this enum exists to prevent.
  unknown;

  /// Whether the sealed bytes may be fetched.
  bool get allowsExport => this == DeliveryReadiness.sealedReady;

  /// Whether this document may be described as notarized at all.
  bool get isNotarized => this == DeliveryReadiness.sealedReady;

  /// Whether re-reading the server could change the answer.
  bool get resolvesByRefreshing =>
      this == DeliveryReadiness.processing || this == DeliveryReadiness.unknown;

  /// What the client is told. One sentence per state, never a shared one.
  String labelOf(AppL10n l10n) => switch (this) {
    DeliveryReadiness.processing => l10n.delStateProcessing,
    DeliveryReadiness.originalOnly => l10n.delStateOriginalOnly,
    DeliveryReadiness.sealedReady => l10n.delStateSealedReady,
    DeliveryReadiness.refused => l10n.delStateRefused,
    DeliveryReadiness.voided => l10n.delStateVoided,
    DeliveryReadiness.unauthorized => l10n.delStateUnauthorized,
    DeliveryReadiness.unknown => l10n.delStateUnknown,
  };

  /// Reads the state from a signed-document row.
  ///
  /// **Order matters, and it runs from the most final answer to the least.** A voided entry
  /// is voided whatever else is true of it; an unauthorized caller learns nothing more; and
  /// only when none of those apply does the presence of a seal decide between ready,
  /// original and still-processing.
  static DeliveryReadiness fromJson(Map<String, Object?> json) {
    if (json['voided'] == true || json['registryStatus'] == 'void') {
      return DeliveryReadiness.voided;
    }
    if (json['authorized'] == false) return DeliveryReadiness.unauthorized;
    if (json['refused'] == true ||
        json['scanBlocked'] == true ||
        json['published'] == false) {
      return DeliveryReadiness.refused;
    }

    final Object? sealed = json['notarizedFileObjectId'];
    if (sealed is String && sealed.trim().isNotEmpty) {
      return DeliveryReadiness.sealedReady;
    }
    // **A seal the server says is coming is not a seal.** `notarizedPdfReady` is the
    // server's own word for finalization still running.
    if (json['notarizedPdfReady'] == false) return DeliveryReadiness.processing;

    final Object? original = json['documentFileId'] ?? json['fileObjectId'];
    if (original is String && original.trim().isNotEmpty) {
      return DeliveryReadiness.originalOnly;
    }
    // Nothing named at all: the session may have ended moments ago.
    return json.isEmpty
        ? DeliveryReadiness.unknown
        : DeliveryReadiness.processing;
  }
}
