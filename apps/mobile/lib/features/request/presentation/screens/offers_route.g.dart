// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'offers_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The standing offers on one open-pool request.
///
/// **Read from the request, like [reviewQuote] beside it.** Offers ride on
/// `DocumentReviewRequestSchema`, so there is no separate endpoint and no second failure to
/// handle; the two providers differ only in which field of the same payload they take.

@ProviderFor(reviewOffers)
const reviewOffersProvider = ReviewOffersFamily._();

/// The standing offers on one open-pool request.
///
/// **Read from the request, like [reviewQuote] beside it.** Offers ride on
/// `DocumentReviewRequestSchema`, so there is no separate endpoint and no second failure to
/// handle; the two providers differ only in which field of the same payload they take.

final class ReviewOffersProvider
    extends
        $FunctionalProvider<
          AsyncValue<MarketplaceOfferBoard>,
          MarketplaceOfferBoard,
          FutureOr<MarketplaceOfferBoard>
        >
    with
        $FutureModifier<MarketplaceOfferBoard>,
        $FutureProvider<MarketplaceOfferBoard> {
  /// The standing offers on one open-pool request.
  ///
  /// **Read from the request, like [reviewQuote] beside it.** Offers ride on
  /// `DocumentReviewRequestSchema`, so there is no separate endpoint and no second failure to
  /// handle; the two providers differ only in which field of the same payload they take.
  const ReviewOffersProvider._({
    required ReviewOffersFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'reviewOffersProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$reviewOffersHash();

  @override
  String toString() {
    return r'reviewOffersProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<MarketplaceOfferBoard> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<MarketplaceOfferBoard> create(Ref ref) {
    final argument = this.argument as String;
    return reviewOffers(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is ReviewOffersProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$reviewOffersHash() => r'b566d74d6b7456e7a2e5999e6211d241b6f0f1c5';

/// The standing offers on one open-pool request.
///
/// **Read from the request, like [reviewQuote] beside it.** Offers ride on
/// `DocumentReviewRequestSchema`, so there is no separate endpoint and no second failure to
/// handle; the two providers differ only in which field of the same payload they take.

final class ReviewOffersFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<MarketplaceOfferBoard>, String> {
  const ReviewOffersFamily._()
    : super(
        retry: null,
        name: r'reviewOffersProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The standing offers on one open-pool request.
  ///
  /// **Read from the request, like [reviewQuote] beside it.** Offers ride on
  /// `DocumentReviewRequestSchema`, so there is no separate endpoint and no second failure to
  /// handle; the two providers differ only in which field of the same payload they take.

  ReviewOffersProvider call(String requestId) =>
      ReviewOffersProvider._(argument: requestId, from: this);

  @override
  String toString() => r'reviewOffersProvider';
}
