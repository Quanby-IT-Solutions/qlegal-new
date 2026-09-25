// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'certified_copy_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The post-notarization lifecycle's transport (NPR-6, wired by `WN-246`).
///
/// A real client. `/signed/*` is bearer-guarded and BEN-1 holds the token, so unlike
/// DEL-1's downloader there is nothing here that has to refuse.

@ProviderFor(certifiedCopyClient)
const certifiedCopyClientProvider = CertifiedCopyClientProvider._();

/// The post-notarization lifecycle's transport (NPR-6, wired by `WN-246`).
///
/// A real client. `/signed/*` is bearer-guarded and BEN-1 holds the token, so unlike
/// DEL-1's downloader there is nothing here that has to refuse.

final class CertifiedCopyClientProvider
    extends
        $FunctionalProvider<
          CertifiedCopyClient,
          CertifiedCopyClient,
          CertifiedCopyClient
        >
    with $Provider<CertifiedCopyClient> {
  /// The post-notarization lifecycle's transport (NPR-6, wired by `WN-246`).
  ///
  /// A real client. `/signed/*` is bearer-guarded and BEN-1 holds the token, so unlike
  /// DEL-1's downloader there is nothing here that has to refuse.
  const CertifiedCopyClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'certifiedCopyClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$certifiedCopyClientHash();

  @$internal
  @override
  $ProviderElement<CertifiedCopyClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  CertifiedCopyClient create(Ref ref) {
    return certifiedCopyClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(CertifiedCopyClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<CertifiedCopyClient>(value),
    );
  }
}

String _$certifiedCopyClientHash() =>
    r'2e210b9659443342293e5613938a211d194b92e7';

/// The client's finished documents and where each lifecycle has got to.
///
/// **One list for every document screen.** The payload is small, the surfaces that need it
/// are several, and a per-document fetch would issue the same request once per row a user
/// opens. Kept alive so returning to a document does not re-spin; refreshed explicitly
/// after anything that changes it.

@ProviderFor(SignedDocuments)
const signedDocumentsProvider = SignedDocumentsProvider._();

/// The client's finished documents and where each lifecycle has got to.
///
/// **One list for every document screen.** The payload is small, the surfaces that need it
/// are several, and a per-document fetch would issue the same request once per row a user
/// opens. Kept alive so returning to a document does not re-spin; refreshed explicitly
/// after anything that changes it.
final class SignedDocumentsProvider
    extends
        $AsyncNotifierProvider<SignedDocuments, List<SignedDocumentRecord>> {
  /// The client's finished documents and where each lifecycle has got to.
  ///
  /// **One list for every document screen.** The payload is small, the surfaces that need it
  /// are several, and a per-document fetch would issue the same request once per row a user
  /// opens. Kept alive so returning to a document does not re-spin; refreshed explicitly
  /// after anything that changes it.
  const SignedDocumentsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'signedDocumentsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$signedDocumentsHash();

  @$internal
  @override
  SignedDocuments create() => SignedDocuments();
}

String _$signedDocumentsHash() => r'd5ad4c225ced69fdee656fba81223ca537c503ae';

/// The client's finished documents and where each lifecycle has got to.
///
/// **One list for every document screen.** The payload is small, the surfaces that need it
/// are several, and a per-document fetch would issue the same request once per row a user
/// opens. Kept alive so returning to a document does not re-spin; refreshed explicitly
/// after anything that changes it.

abstract class _$SignedDocuments
    extends $AsyncNotifier<List<SignedDocumentRecord>> {
  FutureOr<List<SignedDocumentRecord>> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref =
        this.ref
            as $Ref<
              AsyncValue<List<SignedDocumentRecord>>,
              List<SignedDocumentRecord>
            >;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<
                AsyncValue<List<SignedDocumentRecord>>,
                List<SignedDocumentRecord>
              >,
              AsyncValue<List<SignedDocumentRecord>>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The sealed PDF's password, for a document whose copy has been granted (`WN-251`).
///
/// **Fetched, not stumbled upon.** The password reached the screen only as a side effect
/// of pressing Open — `_fetchDocumentFile` read it off the roster on its way to the share
/// sheet — so a client looking at their granted document saw no password at all, and the
/// viewer they eventually handed the file to asked for one they had never been shown. It
/// is a fact about the document, so it is read like one.
///
/// **`autoDispose`, deliberately.** This is a credential. It lives while the screen that
/// needs it is open and leaves with it, rather than sitting in a keep-alive provider for
/// the rest of the session (FR-AU-08).
///
/// Null unless the sealed PDF actually exists and carries a password — only a sealed
/// document has one, and only the sealed fetch proves we hold it.

@ProviderFor(notarizedDocumentPassword)
const notarizedDocumentPasswordProvider = NotarizedDocumentPasswordFamily._();

/// The sealed PDF's password, for a document whose copy has been granted (`WN-251`).
///
/// **Fetched, not stumbled upon.** The password reached the screen only as a side effect
/// of pressing Open — `_fetchDocumentFile` read it off the roster on its way to the share
/// sheet — so a client looking at their granted document saw no password at all, and the
/// viewer they eventually handed the file to asked for one they had never been shown. It
/// is a fact about the document, so it is read like one.
///
/// **`autoDispose`, deliberately.** This is a credential. It lives while the screen that
/// needs it is open and leaves with it, rather than sitting in a keep-alive provider for
/// the rest of the session (FR-AU-08).
///
/// Null unless the sealed PDF actually exists and carries a password — only a sealed
/// document has one, and only the sealed fetch proves we hold it.

final class NotarizedDocumentPasswordProvider
    extends $FunctionalProvider<AsyncValue<String?>, String?, FutureOr<String?>>
    with $FutureModifier<String?>, $FutureProvider<String?> {
  /// The sealed PDF's password, for a document whose copy has been granted (`WN-251`).
  ///
  /// **Fetched, not stumbled upon.** The password reached the screen only as a side effect
  /// of pressing Open — `_fetchDocumentFile` read it off the roster on its way to the share
  /// sheet — so a client looking at their granted document saw no password at all, and the
  /// viewer they eventually handed the file to asked for one they had never been shown. It
  /// is a fact about the document, so it is read like one.
  ///
  /// **`autoDispose`, deliberately.** This is a credential. It lives while the screen that
  /// needs it is open and leaves with it, rather than sitting in a keep-alive provider for
  /// the rest of the session (FR-AU-08).
  ///
  /// Null unless the sealed PDF actually exists and carries a password — only a sealed
  /// document has one, and only the sealed fetch proves we hold it.
  const NotarizedDocumentPasswordProvider._({
    required NotarizedDocumentPasswordFamily super.from,
    required ({String appointmentId, String documentFileId}) super.argument,
  }) : super(
         retry: null,
         name: r'notarizedDocumentPasswordProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$notarizedDocumentPasswordHash();

  @override
  String toString() {
    return r'notarizedDocumentPasswordProvider'
        ''
        '$argument';
  }

  @$internal
  @override
  $FutureProviderElement<String?> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<String?> create(Ref ref) {
    final argument =
        this.argument as ({String appointmentId, String documentFileId});
    return notarizedDocumentPassword(
      ref,
      appointmentId: argument.appointmentId,
      documentFileId: argument.documentFileId,
    );
  }

  @override
  bool operator ==(Object other) {
    return other is NotarizedDocumentPasswordProvider &&
        other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$notarizedDocumentPasswordHash() =>
    r'c5a177d77e6ba10b42641e7f6405504fd714038b';

/// The sealed PDF's password, for a document whose copy has been granted (`WN-251`).
///
/// **Fetched, not stumbled upon.** The password reached the screen only as a side effect
/// of pressing Open — `_fetchDocumentFile` read it off the roster on its way to the share
/// sheet — so a client looking at their granted document saw no password at all, and the
/// viewer they eventually handed the file to asked for one they had never been shown. It
/// is a fact about the document, so it is read like one.
///
/// **`autoDispose`, deliberately.** This is a credential. It lives while the screen that
/// needs it is open and leaves with it, rather than sitting in a keep-alive provider for
/// the rest of the session (FR-AU-08).
///
/// Null unless the sealed PDF actually exists and carries a password — only a sealed
/// document has one, and only the sealed fetch proves we hold it.

final class NotarizedDocumentPasswordFamily extends $Family
    with
        $FunctionalFamilyOverride<
          FutureOr<String?>,
          ({String appointmentId, String documentFileId})
        > {
  const NotarizedDocumentPasswordFamily._()
    : super(
        retry: null,
        name: r'notarizedDocumentPasswordProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The sealed PDF's password, for a document whose copy has been granted (`WN-251`).
  ///
  /// **Fetched, not stumbled upon.** The password reached the screen only as a side effect
  /// of pressing Open — `_fetchDocumentFile` read it off the roster on its way to the share
  /// sheet — so a client looking at their granted document saw no password at all, and the
  /// viewer they eventually handed the file to asked for one they had never been shown. It
  /// is a fact about the document, so it is read like one.
  ///
  /// **`autoDispose`, deliberately.** This is a credential. It lives while the screen that
  /// needs it is open and leaves with it, rather than sitting in a keep-alive provider for
  /// the rest of the session (FR-AU-08).
  ///
  /// Null unless the sealed PDF actually exists and carries a password — only a sealed
  /// document has one, and only the sealed fetch proves we hold it.

  NotarizedDocumentPasswordProvider call({
    required String appointmentId,
    required String documentFileId,
  }) => NotarizedDocumentPasswordProvider._(
    argument: (appointmentId: appointmentId, documentFileId: documentFileId),
    from: this,
  );

  @override
  String toString() => r'notarizedDocumentPasswordProvider';
}

/// The money behind one certified-copy request (`WN-253`).
///
/// **`GET /signed/ctc/{id}/payment` is the only route that reports a wallet balance.** The
/// signed-documents list carries the fee and whether it is settled, and nothing about what
/// the client can afford — so a quote read from the list alone could never resolve to
/// "payment due", only to "insufficient balance" with no figure in it and no control to
/// pay with. Web's payment panel reads this same route for the same reason.
///
/// Asked for only where there is something to pay: a granted, settled or unquoted request
/// spends a round trip to be told nothing.

@ProviderFor(ctcPaymentStatus)
const ctcPaymentStatusProvider = CtcPaymentStatusFamily._();

/// The money behind one certified-copy request (`WN-253`).
///
/// **`GET /signed/ctc/{id}/payment` is the only route that reports a wallet balance.** The
/// signed-documents list carries the fee and whether it is settled, and nothing about what
/// the client can afford — so a quote read from the list alone could never resolve to
/// "payment due", only to "insufficient balance" with no figure in it and no control to
/// pay with. Web's payment panel reads this same route for the same reason.
///
/// Asked for only where there is something to pay: a granted, settled or unquoted request
/// spends a round trip to be told nothing.

final class CtcPaymentStatusProvider
    extends
        $FunctionalProvider<
          AsyncValue<CertifiedCopyRequest?>,
          CertifiedCopyRequest?,
          FutureOr<CertifiedCopyRequest?>
        >
    with
        $FutureModifier<CertifiedCopyRequest?>,
        $FutureProvider<CertifiedCopyRequest?> {
  /// The money behind one certified-copy request (`WN-253`).
  ///
  /// **`GET /signed/ctc/{id}/payment` is the only route that reports a wallet balance.** The
  /// signed-documents list carries the fee and whether it is settled, and nothing about what
  /// the client can afford — so a quote read from the list alone could never resolve to
  /// "payment due", only to "insufficient balance" with no figure in it and no control to
  /// pay with. Web's payment panel reads this same route for the same reason.
  ///
  /// Asked for only where there is something to pay: a granted, settled or unquoted request
  /// spends a round trip to be told nothing.
  const CtcPaymentStatusProvider._({
    required CtcPaymentStatusFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'ctcPaymentStatusProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$ctcPaymentStatusHash();

  @override
  String toString() {
    return r'ctcPaymentStatusProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<CertifiedCopyRequest?> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<CertifiedCopyRequest?> create(Ref ref) {
    final argument = this.argument as String;
    return ctcPaymentStatus(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is CtcPaymentStatusProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$ctcPaymentStatusHash() => r'a9d6f06ae1308fef42d94e57b6ed54ccb567c173';

/// The money behind one certified-copy request (`WN-253`).
///
/// **`GET /signed/ctc/{id}/payment` is the only route that reports a wallet balance.** The
/// signed-documents list carries the fee and whether it is settled, and nothing about what
/// the client can afford — so a quote read from the list alone could never resolve to
/// "payment due", only to "insufficient balance" with no figure in it and no control to
/// pay with. Web's payment panel reads this same route for the same reason.
///
/// Asked for only where there is something to pay: a granted, settled or unquoted request
/// spends a round trip to be told nothing.

final class CtcPaymentStatusFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<CertifiedCopyRequest?>, String> {
  const CtcPaymentStatusFamily._()
    : super(
        retry: null,
        name: r'ctcPaymentStatusProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The money behind one certified-copy request (`WN-253`).
  ///
  /// **`GET /signed/ctc/{id}/payment` is the only route that reports a wallet balance.** The
  /// signed-documents list carries the fee and whether it is settled, and nothing about what
  /// the client can afford — so a quote read from the list alone could never resolve to
  /// "payment due", only to "insufficient balance" with no figure in it and no control to
  /// pay with. Web's payment panel reads this same route for the same reason.
  ///
  /// Asked for only where there is something to pay: a granted, settled or unquoted request
  /// spends a round trip to be told nothing.

  CtcPaymentStatusProvider call(String requestId) =>
      CtcPaymentStatusProvider._(argument: requestId, from: this);

  @override
  String toString() => r'ctcPaymentStatusProvider';
}
