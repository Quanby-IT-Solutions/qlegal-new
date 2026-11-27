// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'request_wizard_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The wizard's saved answers (SF-25, SF-21).
///
/// **FND-6's draft store, not a new one.** The store already lives in the encrypted vault
/// for exactly this reason: a request draft holds the document's name and the names and
/// email addresses of everyone being asked to sign, which is personal data at rest on a
/// device that gets lost.

@ProviderFor(RequestDraftController)
const requestDraftControllerProvider = RequestDraftControllerProvider._();

/// The wizard's saved answers (SF-25, SF-21).
///
/// **FND-6's draft store, not a new one.** The store already lives in the encrypted vault
/// for exactly this reason: a request draft holds the document's name and the names and
/// email addresses of everyone being asked to sign, which is personal data at rest on a
/// device that gets lost.
final class RequestDraftControllerProvider
    extends $AsyncNotifierProvider<RequestDraftController, RequestDraft> {
  /// The wizard's saved answers (SF-25, SF-21).
  ///
  /// **FND-6's draft store, not a new one.** The store already lives in the encrypted vault
  /// for exactly this reason: a request draft holds the document's name and the names and
  /// email addresses of everyone being asked to sign, which is personal data at rest on a
  /// device that gets lost.
  const RequestDraftControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'requestDraftControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$requestDraftControllerHash();

  @$internal
  @override
  RequestDraftController create() => RequestDraftController();
}

String _$requestDraftControllerHash() =>
    r'900892ce62564aa6f2d86c855bd103d42ba96398';

/// The wizard's saved answers (SF-25, SF-21).
///
/// **FND-6's draft store, not a new one.** The store already lives in the encrypted vault
/// for exactly this reason: a request draft holds the document's name and the names and
/// email addresses of everyone being asked to sign, which is personal data at rest on a
/// device that gets lost.

abstract class _$RequestDraftController extends $AsyncNotifier<RequestDraft> {
  FutureOr<RequestDraft> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<AsyncValue<RequestDraft>, RequestDraft>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<RequestDraft>, RequestDraft>,
              AsyncValue<RequestDraft>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The booking transport (WIR-14). Reachable because of BEN-1.

@ProviderFor(requestClient)
const requestClientProvider = RequestClientProvider._();

/// The booking transport (WIR-14). Reachable because of BEN-1.

final class RequestClientProvider
    extends $FunctionalProvider<RequestClient, RequestClient, RequestClient>
    with $Provider<RequestClient> {
  /// The booking transport (WIR-14). Reachable because of BEN-1.
  const RequestClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'requestClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$requestClientHash();

  @$internal
  @override
  $ProviderElement<RequestClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  RequestClient create(Ref ref) {
    return requestClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RequestClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RequestClient>(value),
    );
  }
}

String _$requestClientHash() => r'cd56d976325a830db7f18401c324ffcc094ffae8';

/// The chosen notary's priced document types (WIR-14, FR-REQ-01).
///
/// Keyed on the notary, because the prices are theirs: a single unkeyed provider would show
/// one ENP's price list beside another ENP's name.

@ProviderFor(requestDocumentTypes)
const requestDocumentTypesProvider = RequestDocumentTypesFamily._();

/// The chosen notary's priced document types (WIR-14, FR-REQ-01).
///
/// Keyed on the notary, because the prices are theirs: a single unkeyed provider would show
/// one ENP's price list beside another ENP's name.

final class RequestDocumentTypesProvider
    extends
        $FunctionalProvider<
          AsyncValue<List<RequestDocumentType>>,
          List<RequestDocumentType>,
          FutureOr<List<RequestDocumentType>>
        >
    with
        $FutureModifier<List<RequestDocumentType>>,
        $FutureProvider<List<RequestDocumentType>> {
  /// The chosen notary's priced document types (WIR-14, FR-REQ-01).
  ///
  /// Keyed on the notary, because the prices are theirs: a single unkeyed provider would show
  /// one ENP's price list beside another ENP's name.
  const RequestDocumentTypesProvider._({
    required RequestDocumentTypesFamily super.from,
    required String? super.argument,
  }) : super(
         retry: null,
         name: r'requestDocumentTypesProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$requestDocumentTypesHash();

  @override
  String toString() {
    return r'requestDocumentTypesProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<List<RequestDocumentType>> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<List<RequestDocumentType>> create(Ref ref) {
    final argument = this.argument as String?;
    return requestDocumentTypes(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is RequestDocumentTypesProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$requestDocumentTypesHash() =>
    r'0e35e51bbc636e1d8f20398fe4cfc0464def4171';

/// The chosen notary's priced document types (WIR-14, FR-REQ-01).
///
/// Keyed on the notary, because the prices are theirs: a single unkeyed provider would show
/// one ENP's price list beside another ENP's name.

final class RequestDocumentTypesFamily extends $Family
    with
        $FunctionalFamilyOverride<
          FutureOr<List<RequestDocumentType>>,
          String?
        > {
  const RequestDocumentTypesFamily._()
    : super(
        retry: null,
        name: r'requestDocumentTypesProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The chosen notary's priced document types (WIR-14, FR-REQ-01).
  ///
  /// Keyed on the notary, because the prices are theirs: a single unkeyed provider would show
  /// one ENP's price list beside another ENP's name.

  RequestDocumentTypesProvider call(String? enpId) =>
      RequestDocumentTypesProvider._(argument: enpId, from: this);

  @override
  String toString() => r'requestDocumentTypesProvider';
}

/// Submits the wizard, once (WIR-14, FR-REQ-02).
///
/// The key is written to the draft **before** the request is sent, so an app killed
/// mid-submission resumes knowing an attempt was made. That is the whole point: a key
/// generated after a successful response would only ever exist when it was not needed.

@ProviderFor(RequestSubmissionController)
const requestSubmissionControllerProvider =
    RequestSubmissionControllerProvider._();

/// Submits the wizard, once (WIR-14, FR-REQ-02).
///
/// The key is written to the draft **before** the request is sent, so an app killed
/// mid-submission resumes knowing an attempt was made. That is the whole point: a key
/// generated after a successful response would only ever exist when it was not needed.
final class RequestSubmissionControllerProvider
    extends
        $AsyncNotifierProvider<RequestSubmissionController, SubmittedRequest?> {
  /// Submits the wizard, once (WIR-14, FR-REQ-02).
  ///
  /// The key is written to the draft **before** the request is sent, so an app killed
  /// mid-submission resumes knowing an attempt was made. That is the whole point: a key
  /// generated after a successful response would only ever exist when it was not needed.
  const RequestSubmissionControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'requestSubmissionControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$requestSubmissionControllerHash();

  @$internal
  @override
  RequestSubmissionController create() => RequestSubmissionController();
}

String _$requestSubmissionControllerHash() =>
    r'af27fc35a546aa718cc38c586b3d2723251be7bc';

/// Submits the wizard, once (WIR-14, FR-REQ-02).
///
/// The key is written to the draft **before** the request is sent, so an app killed
/// mid-submission resumes knowing an attempt was made. That is the whole point: a key
/// generated after a successful response would only ever exist when it was not needed.

abstract class _$RequestSubmissionController
    extends $AsyncNotifier<SubmittedRequest?> {
  FutureOr<SubmittedRequest?> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref =
        this.ref as $Ref<AsyncValue<SubmittedRequest?>, SubmittedRequest?>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<SubmittedRequest?>, SubmittedRequest?>,
              AsyncValue<SubmittedRequest?>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The notary directory transport (WIR-1). **A real one** — `GET /appointments/directory`
/// carries `@AllowAnonymous()`, so `R-01` does not reach it.

@ProviderFor(notaryDirectory)
const notaryDirectoryProvider = NotaryDirectoryProvider._();

/// The notary directory transport (WIR-1). **A real one** — `GET /appointments/directory`
/// carries `@AllowAnonymous()`, so `R-01` does not reach it.

final class NotaryDirectoryProvider
    extends
        $FunctionalProvider<NotaryDirectory, NotaryDirectory, NotaryDirectory>
    with $Provider<NotaryDirectory> {
  /// The notary directory transport (WIR-1). **A real one** — `GET /appointments/directory`
  /// carries `@AllowAnonymous()`, so `R-01` does not reach it.
  const NotaryDirectoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notaryDirectoryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notaryDirectoryHash();

  @$internal
  @override
  $ProviderElement<NotaryDirectory> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  NotaryDirectory create(Ref ref) {
    return notaryDirectory(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(NotaryDirectory value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<NotaryDirectory>(value),
    );
  }
}

String _$notaryDirectoryHash() => r'd665c26c00b60768978a354969b23e028061b6f1';

/// Where the cached directory lives.
///
/// Plain preferences, not the vault: a public directory of commissioned notaries says
/// nothing about the person holding the phone, and SEC-02's audit stays meaningful only
/// while the vault has few doors.

@ProviderFor(notaryDirectoryCache)
const notaryDirectoryCacheProvider = NotaryDirectoryCacheProvider._();

/// Where the cached directory lives.
///
/// Plain preferences, not the vault: a public directory of commissioned notaries says
/// nothing about the person holding the phone, and SEC-02's audit stays meaningful only
/// while the vault has few doors.

final class NotaryDirectoryCacheProvider
    extends
        $FunctionalProvider<
          NotaryDirectoryCache,
          NotaryDirectoryCache,
          NotaryDirectoryCache
        >
    with $Provider<NotaryDirectoryCache> {
  /// Where the cached directory lives.
  ///
  /// Plain preferences, not the vault: a public directory of commissioned notaries says
  /// nothing about the person holding the phone, and SEC-02's audit stays meaningful only
  /// while the vault has few doors.
  const NotaryDirectoryCacheProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notaryDirectoryCacheProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notaryDirectoryCacheHash();

  @$internal
  @override
  $ProviderElement<NotaryDirectoryCache> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  NotaryDirectoryCache create(Ref ref) {
    return notaryDirectoryCache(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(NotaryDirectoryCache value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<NotaryDirectoryCache>(value),
    );
  }
}

String _$notaryDirectoryCacheHash() =>
    r'39dae5ac4b7032c9b88a6ae344049d7de4b9ed5b';

@ProviderFor(notaryDirectoryLoader)
const notaryDirectoryLoaderProvider = NotaryDirectoryLoaderProvider._();

final class NotaryDirectoryLoaderProvider
    extends
        $FunctionalProvider<
          NotaryDirectoryLoader,
          NotaryDirectoryLoader,
          NotaryDirectoryLoader
        >
    with $Provider<NotaryDirectoryLoader> {
  const NotaryDirectoryLoaderProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notaryDirectoryLoaderProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notaryDirectoryLoaderHash();

  @$internal
  @override
  $ProviderElement<NotaryDirectoryLoader> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  NotaryDirectoryLoader create(Ref ref) {
    return notaryDirectoryLoader(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(NotaryDirectoryLoader value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<NotaryDirectoryLoader>(value),
    );
  }
}

String _$notaryDirectoryLoaderHash() =>
    r'59ee8d41b3d149e0862f54da6785ad5241756c6f';

/// The notaries for the act the user has chosen (FR-REQ-03).
///
/// Keyed on the act, so choosing a different one refetches rather than showing the previous
/// act's notaries — the failure a single unkeyed provider would produce silently.

@ProviderFor(notaryDirectoryFor)
const notaryDirectoryForProvider = NotaryDirectoryForFamily._();

/// The notaries for the act the user has chosen (FR-REQ-03).
///
/// Keyed on the act, so choosing a different one refetches rather than showing the previous
/// act's notaries — the failure a single unkeyed provider would produce silently.

final class NotaryDirectoryForProvider
    extends
        $FunctionalProvider<
          AsyncValue<NotaryDirectoryState>,
          NotaryDirectoryState,
          FutureOr<NotaryDirectoryState>
        >
    with
        $FutureModifier<NotaryDirectoryState>,
        $FutureProvider<NotaryDirectoryState> {
  /// The notaries for the act the user has chosen (FR-REQ-03).
  ///
  /// Keyed on the act, so choosing a different one refetches rather than showing the previous
  /// act's notaries — the failure a single unkeyed provider would produce silently.
  const NotaryDirectoryForProvider._({
    required NotaryDirectoryForFamily super.from,
    required (NotarialAct?, SessionMode?) super.argument,
  }) : super(
         retry: null,
         name: r'notaryDirectoryForProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$notaryDirectoryForHash();

  @override
  String toString() {
    return r'notaryDirectoryForProvider'
        ''
        '$argument';
  }

  @$internal
  @override
  $FutureProviderElement<NotaryDirectoryState> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<NotaryDirectoryState> create(Ref ref) {
    final argument = this.argument as (NotarialAct?, SessionMode?);
    return notaryDirectoryFor(ref, argument.$1, argument.$2);
  }

  @override
  bool operator ==(Object other) {
    return other is NotaryDirectoryForProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$notaryDirectoryForHash() =>
    r'd093e0df204ebd1b4d580807a8388ef0257bbaa8';

/// The notaries for the act the user has chosen (FR-REQ-03).
///
/// Keyed on the act, so choosing a different one refetches rather than showing the previous
/// act's notaries — the failure a single unkeyed provider would produce silently.

final class NotaryDirectoryForFamily extends $Family
    with
        $FunctionalFamilyOverride<
          FutureOr<NotaryDirectoryState>,
          (NotarialAct?, SessionMode?)
        > {
  const NotaryDirectoryForFamily._()
    : super(
        retry: null,
        name: r'notaryDirectoryForProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The notaries for the act the user has chosen (FR-REQ-03).
  ///
  /// Keyed on the act, so choosing a different one refetches rather than showing the previous
  /// act's notaries — the failure a single unkeyed provider would produce silently.

  NotaryDirectoryForProvider call(NotarialAct? act, SessionMode? mode) =>
      NotaryDirectoryForProvider._(argument: (act, mode), from: this);

  @override
  String toString() => r'notaryDirectoryForProvider';
}

/// Which step the user is on. Not persisted: the *answers* are what matter, and the
/// wizard opens at the top of the sequence rather than wherever the app happened to die.
///
/// **[RequestStep.purpose], because that is the first step** (NPR-2). This answered
/// `document` from REQ-1, when `document` was the first step. NPR-2 inserted `purpose`
/// ahead of it and made `isComplete(RequestStep.purpose)` insist on a non-null `purpose`,
/// and this was left alone — so the wizard opened on step 2 of 4, the one screen that
/// writes the field was never shown, and `isReadyForReview` could not hold. Send request
/// was disabled on every first notarisation, naming a step the user had not seen, and the
/// review summary links back to that step only for a consultation — so there was no way to
/// it either. A consultation could not be booked at all, which is the whole of NPR-2.
///
/// The field stays nullable and the guard stays as it is: the three states are what keep a
/// draft written before consultations existed out of the review step, and the enum's own
/// comment says purpose is first because it decides whether the document step may be
/// skipped and which modes the mode step may offer. Asking it later is not available.

@ProviderFor(RequestStepController)
const requestStepControllerProvider = RequestStepControllerProvider._();

/// Which step the user is on. Not persisted: the *answers* are what matter, and the
/// wizard opens at the top of the sequence rather than wherever the app happened to die.
///
/// **[RequestStep.purpose], because that is the first step** (NPR-2). This answered
/// `document` from REQ-1, when `document` was the first step. NPR-2 inserted `purpose`
/// ahead of it and made `isComplete(RequestStep.purpose)` insist on a non-null `purpose`,
/// and this was left alone — so the wizard opened on step 2 of 4, the one screen that
/// writes the field was never shown, and `isReadyForReview` could not hold. Send request
/// was disabled on every first notarisation, naming a step the user had not seen, and the
/// review summary links back to that step only for a consultation — so there was no way to
/// it either. A consultation could not be booked at all, which is the whole of NPR-2.
///
/// The field stays nullable and the guard stays as it is: the three states are what keep a
/// draft written before consultations existed out of the review step, and the enum's own
/// comment says purpose is first because it decides whether the document step may be
/// skipped and which modes the mode step may offer. Asking it later is not available.
final class RequestStepControllerProvider
    extends $NotifierProvider<RequestStepController, RequestStep> {
  /// Which step the user is on. Not persisted: the *answers* are what matter, and the
  /// wizard opens at the top of the sequence rather than wherever the app happened to die.
  ///
  /// **[RequestStep.purpose], because that is the first step** (NPR-2). This answered
  /// `document` from REQ-1, when `document` was the first step. NPR-2 inserted `purpose`
  /// ahead of it and made `isComplete(RequestStep.purpose)` insist on a non-null `purpose`,
  /// and this was left alone — so the wizard opened on step 2 of 4, the one screen that
  /// writes the field was never shown, and `isReadyForReview` could not hold. Send request
  /// was disabled on every first notarisation, naming a step the user had not seen, and the
  /// review summary links back to that step only for a consultation — so there was no way to
  /// it either. A consultation could not be booked at all, which is the whole of NPR-2.
  ///
  /// The field stays nullable and the guard stays as it is: the three states are what keep a
  /// draft written before consultations existed out of the review step, and the enum's own
  /// comment says purpose is first because it decides whether the document step may be
  /// skipped and which modes the mode step may offer. Asking it later is not available.
  const RequestStepControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'requestStepControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$requestStepControllerHash();

  @$internal
  @override
  RequestStepController create() => RequestStepController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RequestStep value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RequestStep>(value),
    );
  }
}

String _$requestStepControllerHash() =>
    r'96fbcbe9702d9b514eb4f401bde91862a1dc611c';

/// Which step the user is on. Not persisted: the *answers* are what matter, and the
/// wizard opens at the top of the sequence rather than wherever the app happened to die.
///
/// **[RequestStep.purpose], because that is the first step** (NPR-2). This answered
/// `document` from REQ-1, when `document` was the first step. NPR-2 inserted `purpose`
/// ahead of it and made `isComplete(RequestStep.purpose)` insist on a non-null `purpose`,
/// and this was left alone — so the wizard opened on step 2 of 4, the one screen that
/// writes the field was never shown, and `isReadyForReview` could not hold. Send request
/// was disabled on every first notarisation, naming a step the user had not seen, and the
/// review summary links back to that step only for a consultation — so there was no way to
/// it either. A consultation could not be booked at all, which is the whole of NPR-2.
///
/// The field stays nullable and the guard stays as it is: the three states are what keep a
/// draft written before consultations existed out of the review step, and the enum's own
/// comment says purpose is first because it decides whether the document step may be
/// skipped and which modes the mode step may offer. Asking it later is not available.

abstract class _$RequestStepController extends $Notifier<RequestStep> {
  RequestStep build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<RequestStep, RequestStep>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<RequestStep, RequestStep>,
              RequestStep,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The notary's quote for one appointment (WIR-14, FR-REQ-06).

@ProviderFor(bookingQuote)
const bookingQuoteProvider = BookingQuoteFamily._();

/// The notary's quote for one appointment (WIR-14, FR-REQ-06).

final class BookingQuoteProvider
    extends
        $FunctionalProvider<
          AsyncValue<BookingQuote?>,
          BookingQuote?,
          FutureOr<BookingQuote?>
        >
    with $FutureModifier<BookingQuote?>, $FutureProvider<BookingQuote?> {
  /// The notary's quote for one appointment (WIR-14, FR-REQ-06).
  const BookingQuoteProvider._({
    required BookingQuoteFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'bookingQuoteProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$bookingQuoteHash();

  @override
  String toString() {
    return r'bookingQuoteProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<BookingQuote?> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<BookingQuote?> create(Ref ref) {
    final argument = this.argument as String;
    return bookingQuote(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is BookingQuoteProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$bookingQuoteHash() => r'8c04b459ef4284967453c5a664677ff447c4f4ff';

/// The notary's quote for one appointment (WIR-14, FR-REQ-06).

final class BookingQuoteFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<BookingQuote?>, String> {
  const BookingQuoteFamily._()
    : super(
        retry: null,
        name: r'bookingQuoteProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The notary's quote for one appointment (WIR-14, FR-REQ-06).

  BookingQuoteProvider call(String appointmentId) =>
      BookingQuoteProvider._(argument: appointmentId, from: this);

  @override
  String toString() => r'bookingQuoteProvider';
}

/// The quote an ENP sent on a pooled request (`WN-179`).
///
/// Separate from [bookingQuote] rather than replacing it: an appointment's quote and a
/// pooled request's quote are different routes on different objects, and the wizard now
/// creates the second kind. A request the notary has not answered yet reports `null`, which
/// the screen already draws as waiting.

@ProviderFor(reviewQuote)
const reviewQuoteProvider = ReviewQuoteFamily._();

/// The quote an ENP sent on a pooled request (`WN-179`).
///
/// Separate from [bookingQuote] rather than replacing it: an appointment's quote and a
/// pooled request's quote are different routes on different objects, and the wizard now
/// creates the second kind. A request the notary has not answered yet reports `null`, which
/// the screen already draws as waiting.

final class ReviewQuoteProvider
    extends
        $FunctionalProvider<
          AsyncValue<BookingQuote?>,
          BookingQuote?,
          FutureOr<BookingQuote?>
        >
    with $FutureModifier<BookingQuote?>, $FutureProvider<BookingQuote?> {
  /// The quote an ENP sent on a pooled request (`WN-179`).
  ///
  /// Separate from [bookingQuote] rather than replacing it: an appointment's quote and a
  /// pooled request's quote are different routes on different objects, and the wizard now
  /// creates the second kind. A request the notary has not answered yet reports `null`, which
  /// the screen already draws as waiting.
  const ReviewQuoteProvider._({
    required ReviewQuoteFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'reviewQuoteProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$reviewQuoteHash();

  @override
  String toString() {
    return r'reviewQuoteProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<BookingQuote?> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<BookingQuote?> create(Ref ref) {
    final argument = this.argument as String;
    return reviewQuote(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is ReviewQuoteProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$reviewQuoteHash() => r'839aa2437dda2edca4459a60b6411e405b88e569';

/// The quote an ENP sent on a pooled request (`WN-179`).
///
/// Separate from [bookingQuote] rather than replacing it: an appointment's quote and a
/// pooled request's quote are different routes on different objects, and the wizard now
/// creates the second kind. A request the notary has not answered yet reports `null`, which
/// the screen already draws as waiting.

final class ReviewQuoteFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<BookingQuote?>, String> {
  const ReviewQuoteFamily._()
    : super(
        retry: null,
        name: r'reviewQuoteProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The quote an ENP sent on a pooled request (`WN-179`).
  ///
  /// Separate from [bookingQuote] rather than replacing it: an appointment's quote and a
  /// pooled request's quote are different routes on different objects, and the wizard now
  /// creates the second kind. A request the notary has not answered yet reports `null`, which
  /// the screen already draws as waiting.

  ReviewQuoteProvider call(String requestId) =>
      ReviewQuoteProvider._(argument: requestId, from: this);

  @override
  String toString() => r'reviewQuoteProvider';
}

/// The real charge behind a pooled request's quote (PAL-16, `QA-PAY-1`).
///
/// **A second, read-only fetch — never a POST.** [reviewQuote] reports what the ENP
/// typed, which is only the notarial line; the platform's Qredits fee, processing and VAT
/// are not in that response at all. They are on
/// `GET /appointments/{quoteAppointmentId}/booking-quote/payment`, the same read
/// [HttpRequestClient.quotePaymentStatus] already makes for the in-app checkout flow.
/// Deliberately not `startQuotePayment`, which also *creates* a checkout as a side
/// effect the moment it is called — merely opening this screen must not do that.
///
/// **A not-found is an error here, not "no charge".** The id came from the server's own
/// quote, so a 404 means the appointment behind it is gone (the orphaned-payment shape,
/// where an appointment is deleted out from under its quote). Treating that as `null`
/// would leave the unmerged quote on screen, and with it the ENP's notarial fee on the
/// Pay button: the exact defect this fetch exists to remove. So every failure surfaces as
/// the screen's refusal instead.

@ProviderFor(reviewQuoteCharge)
const reviewQuoteChargeProvider = ReviewQuoteChargeFamily._();

/// The real charge behind a pooled request's quote (PAL-16, `QA-PAY-1`).
///
/// **A second, read-only fetch — never a POST.** [reviewQuote] reports what the ENP
/// typed, which is only the notarial line; the platform's Qredits fee, processing and VAT
/// are not in that response at all. They are on
/// `GET /appointments/{quoteAppointmentId}/booking-quote/payment`, the same read
/// [HttpRequestClient.quotePaymentStatus] already makes for the in-app checkout flow.
/// Deliberately not `startQuotePayment`, which also *creates* a checkout as a side
/// effect the moment it is called — merely opening this screen must not do that.
///
/// **A not-found is an error here, not "no charge".** The id came from the server's own
/// quote, so a 404 means the appointment behind it is gone (the orphaned-payment shape,
/// where an appointment is deleted out from under its quote). Treating that as `null`
/// would leave the unmerged quote on screen, and with it the ENP's notarial fee on the
/// Pay button: the exact defect this fetch exists to remove. So every failure surfaces as
/// the screen's refusal instead.

final class ReviewQuoteChargeProvider
    extends
        $FunctionalProvider<
          AsyncValue<QuotePayment?>,
          QuotePayment?,
          FutureOr<QuotePayment?>
        >
    with $FutureModifier<QuotePayment?>, $FutureProvider<QuotePayment?> {
  /// The real charge behind a pooled request's quote (PAL-16, `QA-PAY-1`).
  ///
  /// **A second, read-only fetch — never a POST.** [reviewQuote] reports what the ENP
  /// typed, which is only the notarial line; the platform's Qredits fee, processing and VAT
  /// are not in that response at all. They are on
  /// `GET /appointments/{quoteAppointmentId}/booking-quote/payment`, the same read
  /// [HttpRequestClient.quotePaymentStatus] already makes for the in-app checkout flow.
  /// Deliberately not `startQuotePayment`, which also *creates* a checkout as a side
  /// effect the moment it is called — merely opening this screen must not do that.
  ///
  /// **A not-found is an error here, not "no charge".** The id came from the server's own
  /// quote, so a 404 means the appointment behind it is gone (the orphaned-payment shape,
  /// where an appointment is deleted out from under its quote). Treating that as `null`
  /// would leave the unmerged quote on screen, and with it the ENP's notarial fee on the
  /// Pay button: the exact defect this fetch exists to remove. So every failure surfaces as
  /// the screen's refusal instead.
  const ReviewQuoteChargeProvider._({
    required ReviewQuoteChargeFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'reviewQuoteChargeProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$reviewQuoteChargeHash();

  @override
  String toString() {
    return r'reviewQuoteChargeProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<QuotePayment?> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<QuotePayment?> create(Ref ref) {
    final argument = this.argument as String;
    return reviewQuoteCharge(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is ReviewQuoteChargeProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$reviewQuoteChargeHash() => r'a4774370fc0ff735ab38bf916a92dbcc12cbae22';

/// The real charge behind a pooled request's quote (PAL-16, `QA-PAY-1`).
///
/// **A second, read-only fetch — never a POST.** [reviewQuote] reports what the ENP
/// typed, which is only the notarial line; the platform's Qredits fee, processing and VAT
/// are not in that response at all. They are on
/// `GET /appointments/{quoteAppointmentId}/booking-quote/payment`, the same read
/// [HttpRequestClient.quotePaymentStatus] already makes for the in-app checkout flow.
/// Deliberately not `startQuotePayment`, which also *creates* a checkout as a side
/// effect the moment it is called — merely opening this screen must not do that.
///
/// **A not-found is an error here, not "no charge".** The id came from the server's own
/// quote, so a 404 means the appointment behind it is gone (the orphaned-payment shape,
/// where an appointment is deleted out from under its quote). Treating that as `null`
/// would leave the unmerged quote on screen, and with it the ENP's notarial fee on the
/// Pay button: the exact defect this fetch exists to remove. So every failure surfaces as
/// the screen's refusal instead.

final class ReviewQuoteChargeFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<QuotePayment?>, String> {
  const ReviewQuoteChargeFamily._()
    : super(
        retry: null,
        name: r'reviewQuoteChargeProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The real charge behind a pooled request's quote (PAL-16, `QA-PAY-1`).
  ///
  /// **A second, read-only fetch — never a POST.** [reviewQuote] reports what the ENP
  /// typed, which is only the notarial line; the platform's Qredits fee, processing and VAT
  /// are not in that response at all. They are on
  /// `GET /appointments/{quoteAppointmentId}/booking-quote/payment`, the same read
  /// [HttpRequestClient.quotePaymentStatus] already makes for the in-app checkout flow.
  /// Deliberately not `startQuotePayment`, which also *creates* a checkout as a side
  /// effect the moment it is called — merely opening this screen must not do that.
  ///
  /// **A not-found is an error here, not "no charge".** The id came from the server's own
  /// quote, so a 404 means the appointment behind it is gone (the orphaned-payment shape,
  /// where an appointment is deleted out from under its quote). Treating that as `null`
  /// would leave the unmerged quote on screen, and with it the ENP's notarial fee on the
  /// Pay button: the exact defect this fetch exists to remove. So every failure surfaces as
  /// the screen's refusal instead.

  ReviewQuoteChargeProvider call(String quoteAppointmentId) =>
      ReviewQuoteChargeProvider._(argument: quoteAppointmentId, from: this);

  @override
  String toString() => r'reviewQuoteChargeProvider';
}

/// The booked appointment's status, read when an answered quote is reopened (PAL-81).
///
/// **Not kept alive.** The point of the read is a fresh answer on each visit: a booking
/// that was cancelled or whose session ended since the last one must stop offering
/// "Cancel this booking".

@ProviderFor(bookedAppointmentStatus)
const bookedAppointmentStatusProvider = BookedAppointmentStatusFamily._();

/// The booked appointment's status, read when an answered quote is reopened (PAL-81).
///
/// **Not kept alive.** The point of the read is a fresh answer on each visit: a booking
/// that was cancelled or whose session ended since the last one must stop offering
/// "Cancel this booking".

final class BookedAppointmentStatusProvider
    extends $FunctionalProvider<AsyncValue<String?>, String?, FutureOr<String?>>
    with $FutureModifier<String?>, $FutureProvider<String?> {
  /// The booked appointment's status, read when an answered quote is reopened (PAL-81).
  ///
  /// **Not kept alive.** The point of the read is a fresh answer on each visit: a booking
  /// that was cancelled or whose session ended since the last one must stop offering
  /// "Cancel this booking".
  const BookedAppointmentStatusProvider._({
    required BookedAppointmentStatusFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'bookedAppointmentStatusProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$bookedAppointmentStatusHash();

  @override
  String toString() {
    return r'bookedAppointmentStatusProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<String?> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<String?> create(Ref ref) {
    final argument = this.argument as String;
    return bookedAppointmentStatus(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is BookedAppointmentStatusProvider &&
        other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$bookedAppointmentStatusHash() =>
    r'cc47d5a972e829729d57f4c049dc030b64d546fb';

/// The booked appointment's status, read when an answered quote is reopened (PAL-81).
///
/// **Not kept alive.** The point of the read is a fresh answer on each visit: a booking
/// that was cancelled or whose session ended since the last one must stop offering
/// "Cancel this booking".

final class BookedAppointmentStatusFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<String?>, String> {
  const BookedAppointmentStatusFamily._()
    : super(
        retry: null,
        name: r'bookedAppointmentStatusProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The booked appointment's status, read when an answered quote is reopened (PAL-81).
  ///
  /// **Not kept alive.** The point of the read is a fresh answer on each visit: a booking
  /// that was cancelled or whose session ended since the last one must stop offering
  /// "Cancel this booking".

  BookedAppointmentStatusProvider call(String appointmentId) =>
      BookedAppointmentStatusProvider._(argument: appointmentId, from: this);

  @override
  String toString() => r'bookedAppointmentStatusProvider';
}
