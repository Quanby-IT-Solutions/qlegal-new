import 'package:shared_preferences/shared_preferences.dart';

import 'notario_core_support_screens.dart';
import 'notario_onboarding_auth_screens.dart';
import 'notario_screen_entry.dart';
import 'notario_settings_state_screens.dart';
import 'notario_workflow_screens.dart';

abstract final class NotarioScreenManifest {
  static List<NotarioScreenEntry> screens(SharedPreferences preferences) =>
      <NotarioScreenEntry>[
        ...notarioOnboardingAuthScreens,
        ...notarioCoreSupportScreens,
        ...notarioWorkflowScreens,
        ...notarioSettingsStateScreens(preferences),
      ];
}
