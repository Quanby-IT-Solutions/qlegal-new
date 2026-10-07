import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// "Check again" (PAL-92): asks the server for the identity status and returns it.
///
/// **Never silent.** While a person is still reviewing, nothing on screen changes, so a
/// tap that only refetched would look like a dead button. The snackbar says it is still
/// being checked and that the user will be notified, which is the whole answer.
///
/// **Only where [context] is inside a Scaffold.** A snackbar is drawn by a Scaffold, and
/// Settings is a pushed page on a `ColoredBox` (`QPage._opaque`) with none of its own, so
/// one raised there would not be drawn on Settings. Its card shows the re-read in progress
/// on the button instead, and its state line already says the ID is being checked.
///
/// Shared by Settings, Home's verification sheet and the request gate, so the three cannot
/// disagree about what "Check again" does.
Future<IdentityStatus?> checkIdentityAgain(
  BuildContext context,
  WidgetRef ref,
) async {
  ref.invalidate(currentProfileProvider);
  final UserProfile? profile = await ref.read(currentProfileProvider.future);
  final IdentityStatus? status = profile?.identityStatus;
  if (status?.isUnderReview == true &&
      context.mounted &&
      Scaffold.maybeOf(context) != null) {
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
      SnackBar(
        key: const Key('identity-still-under-review'),
        content: Text(context.l10n.identityReviewStill),
      ),
    );
  }
  return status;
}
