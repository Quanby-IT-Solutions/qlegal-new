import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/features/enp/presentation/whats_new/whats_new_entries.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// Per-device seen watermark — same semantics as web
/// `apps/web/features/whats-new/lib/whats-new-seen.ts` (`qlegal-whats-new:last-seen`).
const String kWhatsNewSeenKey = 'qlegal-whats-new:last-seen';

class WhatsNewSeenNotifier extends Notifier<String?> {
  SharedPreferences get _prefs => ref.read(sharedPreferencesProvider);

  @override
  String? build() => _prefs.getString(kWhatsNewSeenKey);

  Future<void> markSeen(String id) async {
    await _prefs.setString(kWhatsNewSeenKey, id);
    state = id;
  }

  bool get hasUnseen {
    final String? latest = latestWhatsNewId();
    return latest != null && state != latest;
  }
}

final whatsNewSeenProvider =
    NotifierProvider<WhatsNewSeenNotifier, String?>(WhatsNewSeenNotifier.new);
