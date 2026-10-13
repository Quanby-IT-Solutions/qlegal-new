import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/features/session/data/pending_ien_signing_client.dart';

/// Re-reads the pending in-person signings when the app comes back to the foreground
/// (IEN-5, PAL-137).
///
/// **Resume and pull are the refresh, not a socket.** A notary sends the signing link while
/// the client's phone is in a pocket; the app has no shared event layer to hear
/// `quicksign:signing-link-sent` on (the existing socket providers each own their own
/// event list), so the list is read again when the user returns and when they pull.
class RefreshSigningsOnResume extends ConsumerStatefulWidget {
  const RefreshSigningsOnResume({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<RefreshSigningsOnResume> createState() =>
      _RefreshSigningsOnResumeState();
}

class _RefreshSigningsOnResumeState
    extends ConsumerState<RefreshSigningsOnResume>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.invalidate(pendingIenSigningsProvider);
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
