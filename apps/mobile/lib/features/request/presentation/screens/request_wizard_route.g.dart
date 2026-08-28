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

/// Which step the user is on. Not persisted: the *answers* are what matter, and a resumed
/// wizard opens at the first thing still missing rather than wherever the app happened to
/// die.

@ProviderFor(RequestStepController)
const requestStepControllerProvider = RequestStepControllerProvider._();

/// Which step the user is on. Not persisted: the *answers* are what matter, and a resumed
/// wizard opens at the first thing still missing rather than wherever the app happened to
/// die.
final class RequestStepControllerProvider
    extends $NotifierProvider<RequestStepController, RequestStep> {
  /// Which step the user is on. Not persisted: the *answers* are what matter, and a resumed
  /// wizard opens at the first thing still missing rather than wherever the app happened to
  /// die.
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
    r'aad7efeae8eb2d4654f1ca7b9f2e717fdbe0924c';

/// Which step the user is on. Not persisted: the *answers* are what matter, and a resumed
/// wizard opens at the first thing still missing rather than wherever the app happened to
/// die.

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
