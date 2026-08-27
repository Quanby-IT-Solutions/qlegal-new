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
