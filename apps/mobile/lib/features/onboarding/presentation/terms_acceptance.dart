import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/features/onboarding/data/terms_acceptance_client.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// Whether the signed-in account is **known** to owe the Terms and Privacy acceptance
/// (SHIP-13).
///
/// The one seam for the acceptance step: the router's redirect reads it, so "owes" has one
/// definition. **Only an explicit `termsAcceptedAt: null` from the profile counts**
/// ([UserProfile.owesTermsAcceptance]). While the profile loads, or when it could not be
/// read, this is false: an account must never be sent to a legal step on the strength of a
/// request that has not answered, because the server's `PlatformEntryGuard` is the
/// authority and still refuses what it should; the terms interceptor then opens the step.
final Provider<bool> isTermsAcceptancePendingProvider = Provider<bool>(
  (Ref ref) =>
      ref.watch(currentProfileProvider).value?.owesTermsAcceptance ?? false,
);

/// The transport for `POST /profile/me/accept-terms`.
final Provider<TermsAcceptanceClient> termsAcceptanceClientProvider =
    Provider<TermsAcceptanceClient>(
      (Ref ref) => HttpTermsAcceptanceClient(ref.watch(dioProvider)),
    );
