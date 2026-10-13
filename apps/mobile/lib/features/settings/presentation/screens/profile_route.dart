import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/q_error_view.dart';
import 'package:mobile/core/shell/q_loading_view.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/profile_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// The client's profile, wired (SET-2).
///
/// Reached from the account card at the top of Settings — the card that until now was the
/// only thing the app showed a user about themselves.
class ProfileRoute extends ConsumerStatefulWidget {
  const ProfileRoute({
    super.key,
    required this.onVerifyIdentity,
    required this.onBack,
    this.onConfirmEmail,
  });

  final VoidCallback onVerifyIdentity;

  /// Opens the email code step from the email row (PAL-111).
  final VoidCallback? onConfirmEmail;
  final VoidCallback onBack;

  @override
  ConsumerState<ProfileRoute> createState() => _ProfileRouteState();
}

class _ProfileRouteState extends ConsumerState<ProfileRoute> {
  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final AsyncValue<UserProfile?> profile = ref.watch(currentProfileProvider);

    if (profile.isLoading) {
      return QLoadingView(
        label: l10n.shellLoadingLabel,
        body: l10n.shellLoadingBody,
      );
    }

    final UserProfile? held = profile.value;
    if (held == null) {
      // **Null is "we could not read it", not "you have no profile".**
      // `currentProfileProvider` swallows the error and answers null (`WN-057`), so the
      // kind is not knowable here — `unknown` is the honest mapping, and it carries a
      // retry and a support code rather than a blank screen.
      return QErrorView(
        failure: FailureMapper.of(FailureKind.unknown),
        onRetry: () => ref.invalidate(currentProfileProvider),
      );
    }

    return ProfileScreen(
      profile: held,
      onVerifyIdentity: widget.onVerifyIdentity,
      onConfirmEmail: widget.onConfirmEmail,
      onBack: widget.onBack,
    );
  }
}
