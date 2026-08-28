// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'booking_invite_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The booking-invite transport (WIR-5). **A real one** — the route is anonymous and takes
/// an optional session, verified by reading the handler (`WN-069`).

@ProviderFor(bookingInviteClient)
const bookingInviteClientProvider = BookingInviteClientProvider._();

/// The booking-invite transport (WIR-5). **A real one** — the route is anonymous and takes
/// an optional session, verified by reading the handler (`WN-069`).

final class BookingInviteClientProvider
    extends
        $FunctionalProvider<
          BookingInviteClient,
          BookingInviteClient,
          BookingInviteClient
        >
    with $Provider<BookingInviteClient> {
  /// The booking-invite transport (WIR-5). **A real one** — the route is anonymous and takes
  /// an optional session, verified by reading the handler (`WN-069`).
  const BookingInviteClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'bookingInviteClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$bookingInviteClientHash();

  @$internal
  @override
  $ProviderElement<BookingInviteClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  BookingInviteClient create(Ref ref) {
    return bookingInviteClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(BookingInviteClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<BookingInviteClient>(value),
    );
  }
}

String _$bookingInviteClientHash() =>
    r'a468647ad35b0684d522b5e03d46ecaec4fb814b';

/// Resolves one token. Keyed on the token so a second link does not show the first's notary.

@ProviderFor(resolvedBookingInvite)
const resolvedBookingInviteProvider = ResolvedBookingInviteFamily._();

/// Resolves one token. Keyed on the token so a second link does not show the first's notary.

final class ResolvedBookingInviteProvider
    extends
        $FunctionalProvider<
          AsyncValue<ResolvedBookingInvite>,
          ResolvedBookingInvite,
          FutureOr<ResolvedBookingInvite>
        >
    with
        $FutureModifier<ResolvedBookingInvite>,
        $FutureProvider<ResolvedBookingInvite> {
  /// Resolves one token. Keyed on the token so a second link does not show the first's notary.
  const ResolvedBookingInviteProvider._({
    required ResolvedBookingInviteFamily super.from,
    required String? super.argument,
  }) : super(
         retry: null,
         name: r'resolvedBookingInviteProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$resolvedBookingInviteHash();

  @override
  String toString() {
    return r'resolvedBookingInviteProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<ResolvedBookingInvite> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<ResolvedBookingInvite> create(Ref ref) {
    final argument = this.argument as String?;
    return resolvedBookingInvite(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is ResolvedBookingInviteProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$resolvedBookingInviteHash() =>
    r'7c6c8eca300b16ccc4f2965ca4d917cc3400729c';

/// Resolves one token. Keyed on the token so a second link does not show the first's notary.

final class ResolvedBookingInviteFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<ResolvedBookingInvite>, String?> {
  const ResolvedBookingInviteFamily._()
    : super(
        retry: null,
        name: r'resolvedBookingInviteProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// Resolves one token. Keyed on the token so a second link does not show the first's notary.

  ResolvedBookingInviteProvider call(String? token) =>
      ResolvedBookingInviteProvider._(argument: token, from: this);

  @override
  String toString() => r'resolvedBookingInviteProvider';
}
