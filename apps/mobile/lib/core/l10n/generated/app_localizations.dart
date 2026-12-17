import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppL10n
/// returned by `AppL10n.of(context)`.
///
/// Applications need to include `AppL10n.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'generated/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppL10n.localizationsDelegates,
///   supportedLocales: AppL10n.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppL10n.supportedLocales
/// property.
abstract class AppL10n {
  AppL10n(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppL10n of(BuildContext context) {
    return Localizations.of<AppL10n>(context, AppL10n)!;
  }

  static const LocalizationsDelegate<AppL10n> delegate = _AppL10nDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        ...GlobalMaterialLocalizations.delegates,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('en', 'XA'),
  ];

  /// LOC-1 — the application name shown in the task switcher and app listing. Product name, per the TOR and DOMAIN-MODEL; not translated.
  ///
  /// In en, this message translates to:
  /// **'NotarioPH'**
  String get appTitle;

  /// Annex A screen 1 — the original wordmark strapline, adapted to sentence case for NotarioPH interface copy.
  ///
  /// In en, this message translates to:
  /// **'Your electronic notarization guide'**
  String get appTagline;

  /// Annex A screens 2, 5, 7 — the primary action label.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get commonContinue;

  /// WN-183 — spoken when the pull-to-refresh gesture starts, so the action is announced rather than inferred from a spinner (SF-06).
  ///
  /// In en, this message translates to:
  /// **'Refresh'**
  String get commonRefresh;

  /// Shared — abandons an in-progress edit without saving. Added at DOC-3; every later ticket with a two-button form uses it rather than adding its own.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get commonCancel;

  /// LOC-1 — the FR-GEN-04 Back control's default label. Screens that can name their destination more precisely should.
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get commonBack;

  /// LOC-1 — the SF-20 progress indicator's accessible value and visible label. See written note WN-009 on whether the numbers are drawn as well as announced.
  ///
  /// In en, this message translates to:
  /// **'Step {current} of {total}'**
  String commonStepOf(int current, int total);

  /// LOC-1 — the router's fallback when a route cannot be resolved. Externalised as-is, wording unchanged: FND-6 owns the shared error surface and its plain-language copy (FR-GEN-05) and NAV-1 owns the route registry, so LOC-1 moved the string without rewriting it or the screen around it.
  ///
  /// In en, this message translates to:
  /// **'Page not found: {location}'**
  String routeNotFound(String location);

  /// The entry screen headline, taken from the web app's hero so the app and notario.ph make the same promise in the same words. Held whole rather than split in two: onbWelcomeHeadlineAccent names the word the screen draws in red, so a translator never receives half a sentence.
  ///
  /// In en, this message translates to:
  /// **'Get Your Document Notarized Online.'**
  String get onbWelcomeHeadline;

  /// The paragraph under the headline, from the web app's hero subhead. Names the accreditation because that is the one fact a first-time user needs to trust the rest.
  ///
  /// In en, this message translates to:
  /// **'Connect with a Supreme Court–accredited Electronic Notary Public (ENP) through secure online or in-person electronic notarization, anywhere in the Philippines.'**
  String get onbWelcomeBody;

  /// The upload step, named. Shown on Annex A screen 2.
  ///
  /// In en, this message translates to:
  /// **'Upload your document'**
  String get onbStepUploadTitle;

  /// The identity step, named. Shown on Annex A screen 2.
  ///
  /// In en, this message translates to:
  /// **'Verify your identity'**
  String get onbStepVerifyTitle;

  /// The notary-session step, named. Shown on Annex A screen 2.
  ///
  /// In en, this message translates to:
  /// **'Meet with your notary'**
  String get onbStepNotaryTitle;

  /// The delivery step, named. Shortened so it holds one line at phone width; the word notarized moved into the detail, where it still reads. Shown on Annex A screen 2.
  ///
  /// In en, this message translates to:
  /// **'Receive your document'**
  String get onbStepReceiveTitle;

  /// Annex A screen 1 — primary action.
  ///
  /// In en, this message translates to:
  /// **'Get started'**
  String get onbWelcomeAction;

  /// Annex A screen 2 — the headline.
  ///
  /// In en, this message translates to:
  /// **'How online notarization works'**
  String get onbHowItWorksHeadline;

  /// Annex A screen 2 — the paragraph under the headline.
  ///
  /// In en, this message translates to:
  /// **'A simple 4-step process to complete your notarization securely, wherever you are in the Philippines.'**
  String get onbHowItWorksBody;

  /// Annex A screen 2 — step 1 detail.
  ///
  /// In en, this message translates to:
  /// **'Choose a PDF, a Word document or a photo.'**
  String get onbHowStepUploadLine;

  /// Annex A screen 2 — step 2 detail.
  ///
  /// In en, this message translates to:
  /// **'A quick ID and face check.'**
  String get onbHowStepVerifyLine;

  /// Annex A screen 2 — step 3 detail.
  ///
  /// In en, this message translates to:
  /// **'Join at your scheduled time.'**
  String get onbHowStepNotaryLine;

  /// Annex A screen 2 — step 4 detail.
  ///
  /// In en, this message translates to:
  /// **'Download it safely online.'**
  String get onbHowStepReceiveLine;

  /// Annex A screen 2 — primary action.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get onbHowItWorksContinue;

  /// Annex A screen 2 — heading adapted only to the NotarioPH product name (DES-33).
  ///
  /// In en, this message translates to:
  /// **'Let\'s make notarization simple.'**
  String get onbHowItWorksTitle;

  /// Annex A screen 2 — subtitle.
  ///
  /// In en, this message translates to:
  /// **'Notarize your documents online in just a few simple steps.'**
  String get onbHowItWorksSubtitle;

  /// Annex A screen 2 — step 1 of the illustrated sequence.
  ///
  /// In en, this message translates to:
  /// **'Upload your document'**
  String get onbHowItWorksStepUpload;

  /// Annex A screen 2 — step 2.
  ///
  /// In en, this message translates to:
  /// **'Verify your identity'**
  String get onbHowItWorksStepVerify;

  /// Annex A screen 2 — step 3.
  ///
  /// In en, this message translates to:
  /// **'Meet with a notary'**
  String get onbHowItWorksStepMeet;

  /// Annex A screen 2 — step 4.
  ///
  /// In en, this message translates to:
  /// **'Receive your notarized document'**
  String get onbHowItWorksStepReceive;

  /// Annex A screen 3 — screen title. The choice recorded here is the ONB-3 intent (DOMAIN-MODEL).
  ///
  /// In en, this message translates to:
  /// **'What would you like to do today?'**
  String get onbIntentTitle;

  /// Annex A screen 3 — subtitle.
  ///
  /// In en, this message translates to:
  /// **'This helps us personalize your experience.'**
  String get onbIntentSubtitle;

  /// Annex A screen 3 — intent (a), verbatim. Routes to REQ-1 after screen 10.
  ///
  /// In en, this message translates to:
  /// **'Notarize a document'**
  String get onbIntentNotarize;

  /// Annex A screen 3 — intent (b), verbatim. Routes to SGN-1, not the notarization wizard: FR-SGN-01 forbids assuming signing is a variant of Module D.
  ///
  /// In en, this message translates to:
  /// **'Sign a document'**
  String get onbIntentSign;

  /// Annex A screen 3 — intent (c), verbatim. Routes to INV-1.
  ///
  /// In en, this message translates to:
  /// **'I was invited to sign'**
  String get onbIntentInvited;

  /// Annex A screen 3 — intent (d); routes to NAV-1 browse-only.
  ///
  /// In en, this message translates to:
  /// **'I\'m just exploring'**
  String get onbIntentExploring;

  /// Annex A screen 4 — screen title.
  ///
  /// In en, this message translates to:
  /// **'What\'s your name?'**
  String get onbNameTitle;

  /// Annex A screen 4 — subtitle.
  ///
  /// In en, this message translates to:
  /// **'Let\'s start with the basics.'**
  String get onbNameSubtitle;

  /// Annex A screen 4 — field label.
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get onbNameFirstLabel;

  /// Annex A screen 4 — field placeholder. Supplementary to the label, never a replacement for it.
  ///
  /// In en, this message translates to:
  /// **'Enter your first name'**
  String get onbNameFirstHint;

  /// Annex A screen 4 — field label.
  ///
  /// In en, this message translates to:
  /// **'Last name'**
  String get onbNameLastLabel;

  /// Annex A screen 4 — field placeholder.
  ///
  /// In en, this message translates to:
  /// **'Enter your last name'**
  String get onbNameLastHint;

  /// Annex A screen 5 — screen title.
  ///
  /// In en, this message translates to:
  /// **'What\'s your email?'**
  String get onbEmailTitle;

  /// Annex A screen 5 — subtitle.
  ///
  /// In en, this message translates to:
  /// **'We\'ll use your email to secure your account and send important updates.'**
  String get onbEmailSubtitle;

  /// ONB-5 — the account needs a credential, because it is the same account apps/web creates and the web app can only sign in with a password or Google (WN-100).
  ///
  /// In en, this message translates to:
  /// **'Create a password'**
  String get onbPasswordLabel;

  /// ONB-5 — a short pointer to the rules card, stated before the rules are enforced rather than after (SF-08). The exact rules, with the length, are the card's rows.
  ///
  /// In en, this message translates to:
  /// **'Letters, a number and a symbol'**
  String get onbPasswordHint;

  /// ONB-5 — plain, and asks rather than accuses (SF-19).
  ///
  /// In en, this message translates to:
  /// **'Please choose a password.'**
  String get onbPasswordRequired;

  /// ONB-5 / MQA-1 F3 — shown under the password field after Continue when one or more rules in the card are unmet. Points at the card rather than repeating it, because the card already says which, live.
  ///
  /// In en, this message translates to:
  /// **'That password does not meet every rule yet. The list below shows what is still needed.'**
  String get onbPasswordRulesUnmet;

  /// ONB-5 / MQA-1 F3 — the server's ceiling, said as a number.
  ///
  /// In en, this message translates to:
  /// **'That password is too long. It can be at most {count} characters.'**
  String onbPasswordTooLong(int count);

  /// ONB-5 / SF-30 — the reveal control, labelled for a screen reader.
  ///
  /// In en, this message translates to:
  /// **'Show password'**
  String get onbPasswordShow;

  /// ONB-5 / SF-30 — the same control in its other state.
  ///
  /// In en, this message translates to:
  /// **'Hide password'**
  String get onbPasswordHide;

  /// Annex A screen 5 — field label, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Email address'**
  String get onbEmailLabel;

  /// Annex A screen 5 — field placeholder, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Enter your email address'**
  String get onbEmailHint;

  /// Annex A screen 6 — heading, verbatim (DES-33).
  ///
  /// In en, this message translates to:
  /// **'Let\'s verify your email'**
  String get onbVerifyEmailTitle;

  /// Annex A screen 6 — confirmation line. The address is the user's own, so it is a parameter.
  ///
  /// In en, this message translates to:
  /// **'We sent a verification link to {email}'**
  String onbVerifyEmailSentTo(String email);

  /// Annex A screen 6 — instruction card.
  ///
  /// In en, this message translates to:
  /// **'Open your email and tap Verify my email to continue.'**
  String get onbVerifyEmailInstruction;

  /// Annex A screen 6 — primary action; opens the mail app.
  ///
  /// In en, this message translates to:
  /// **'Open Email'**
  String get onbVerifyEmailOpenAction;

  /// Annex A screen 6 — recovery prompt. SF-26 forward path.
  ///
  /// In en, this message translates to:
  /// **'Didn\'t receive the email?'**
  String get onbVerifyEmailNotReceived;

  /// Annex A screen 6 — recovery action.
  ///
  /// In en, this message translates to:
  /// **'Resend email'**
  String get onbVerifyEmailResend;

  /// Annex A screen 6 — recovery action.
  ///
  /// In en, this message translates to:
  /// **'Change email'**
  String get onbVerifyEmailChange;

  /// Annex A screen 7 — screen title.
  ///
  /// In en, this message translates to:
  /// **'Let\'s verify your identity'**
  String get onbConsentTitle;

  /// Annex A screen 7 — explanation of why identity verification is required. Transcribed verbatim; the consent text itself and the accepted-ID list (open item #6) are Client-authored and are deliberately absent from this catalogue (DES-32).
  ///
  /// In en, this message translates to:
  /// **'Because notarization is a legal process, we need to confirm that you are really you.'**
  String get onbConsentExplanation;

  /// Annex A screen 7 — assurance list item.
  ///
  /// In en, this message translates to:
  /// **'Secure & private'**
  String get onbConsentAssuranceSecure;

  /// Annex A screen 7 — assurance list item.
  ///
  /// In en, this message translates to:
  /// **'Quick & easy'**
  String get onbConsentAssuranceQuick;

  /// Annex A screen 7 — assurance list item.
  ///
  /// In en, this message translates to:
  /// **'Legally compliant'**
  String get onbConsentAssuranceCompliant;

  /// Annex A screen 8 — heading, verbatim (DES-33).
  ///
  /// In en, this message translates to:
  /// **'Capture your ID'**
  String get onbIdCaptureTitle;

  /// Annex A screen 8 — instruction.
  ///
  /// In en, this message translates to:
  /// **'Place your ID inside the frame.'**
  String get onbIdCaptureInstruction;

  /// Annex A screen 8 — checkmark guidance list (DES-25).
  ///
  /// In en, this message translates to:
  /// **'Make sure all corners are visible'**
  String get onbIdCaptureTipCorners;

  /// Annex A screen 8 — checkmark guidance list.
  ///
  /// In en, this message translates to:
  /// **'Avoid glare and shadows'**
  String get onbIdCaptureTipGlare;

  /// Annex A screen 8 — checkmark guidance list.
  ///
  /// In en, this message translates to:
  /// **'Make sure text is readable'**
  String get onbIdCaptureTipReadable;

  /// Annex A screen 9 — heading, verbatim (DES-33).
  ///
  /// In en, this message translates to:
  /// **'Get ready to verify your face.'**
  String get onbLivenessTitle;

  /// Annex A screen 9 — subtitle.
  ///
  /// In en, this message translates to:
  /// **'Look at the camera and follow the instructions.'**
  String get onbLivenessSubtitle;

  /// Annex A screen 9 — the one liveness prompt the annex shows. The remaining prompts come from the KYC SDK (INT-03) and are added by ONB-9 once the vendor contract is known; they are not invented here.
  ///
  /// In en, this message translates to:
  /// **'Great! Now turn your head slightly to the right.'**
  String get onbLivenessPromptTurnRight;

  /// Annex A screen 10 — screen title.
  ///
  /// In en, this message translates to:
  /// **'You\'re all set'**
  String get onbSuccessTitle;

  /// Annex A screen 10 — subtitle.
  ///
  /// In en, this message translates to:
  /// **'Your identity has been successfully verified.'**
  String get onbSuccessSubtitle;

  /// Annex A screen 10 — next-steps card.
  ///
  /// In en, this message translates to:
  /// **'You can now start notarizing or signing documents with NotarioPH.'**
  String get onbSuccessNextSteps;

  /// Annex A screen 10 — primary action. ONB-10's label and destination derive from the recorded intent (DOMAIN-MODEL routing contract), so ONB-10 may override this with an intent-specific label.
  ///
  /// In en, this message translates to:
  /// **'Go to NotarioPH'**
  String get onbSuccessAction;

  /// FND-2 — the text-size control's heading. Settings copy: FND-2 owns the control, SET-1 places it, and DSG-1 confirms the wording with the Settings screen (WN-015).
  ///
  /// In en, this message translates to:
  /// **'Text size'**
  String get textSizeTitle;

  /// FND-2 — what the text-size control does, in plain language. Wording pending DSG-1 (WN-015).
  ///
  /// In en, this message translates to:
  /// **'Choose the size that is easiest for you to read. It applies everywhere in the app.'**
  String get textSizeDescription;

  /// FND-2 — a sentence rendered at the selected size so the effect is visible before leaving the screen. Product language rather than a pangram: a senior user is judging whether they can read the app, not a font. Wording pending DSG-1 (WN-015).
  ///
  /// In en, this message translates to:
  /// **'Your notarized document is ready to download.'**
  String get textSizePreview;

  /// FND-2 — text-size step at 100%. Not 'Small': nothing renders below the SF-01 floor.
  ///
  /// In en, this message translates to:
  /// **'Normal'**
  String get textSizeStepNormal;

  /// FND-2 — text-size step at 125%.
  ///
  /// In en, this message translates to:
  /// **'Large'**
  String get textSizeStepLarge;

  /// FND-2 — text-size step at 150%.
  ///
  /// In en, this message translates to:
  /// **'Larger'**
  String get textSizeStepLarger;

  /// FND-2 — text-size step at 175%.
  ///
  /// In en, this message translates to:
  /// **'Largest'**
  String get textSizeStepLargest;

  /// FND-2 — text-size step at 200%. 'Biggest' rather than 'Maximum': SF-15 asks for Grade 5–6 reading level, and 'maximum' is not that word.
  ///
  /// In en, this message translates to:
  /// **'Biggest'**
  String get textSizeStepMaximum;

  /// FND-2 — what a screen reader announces for one step. Position and percentage are included because 'Larger' alone tells a non-sighted user nothing about where they are in the list (SF-30).
  ///
  /// In en, this message translates to:
  /// **'{label}, {percent} percent, {index} of {total}'**
  String textSizeStepSemantics(String label, int percent, int index, int total);

  /// NAV-1 / FR-NAV-02 — navigation destination 1, verbatim from Annex A-2 screen 1.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get navHome;

  /// NAV-1 / FR-NAV-02 — navigation destination 2. Annex A-2 says "Documents"; the destination now holds consultations as well, and a consultation may carry no document at all. Recorded as a deviation in docs/governance/decisions/DES-36-requests-tab-name.md (`WN-287`).
  ///
  /// In en, this message translates to:
  /// **'Requests'**
  String get navDocuments;

  /// NAV-1 / FR-NAV-02 — navigation destination 3, verbatim from Annex A-2. Not 'Alerts' — that is the proposed placeholder's wording; Annex A-2 governs (DES-01).
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get navNotifications;

  /// NTF-10 / SF-07: what a screen reader says for the Notifications tab while it carries an unread badge. The badge's numeral alone is not a second channel; this gives it words.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{Notifications, 1 unread} other{Notifications, {count} unread}}'**
  String navNotificationsUnread(num count);

  /// NAV-1 / FR-NAV-02 — navigation destination 4, verbatim from Annex A-2. Not 'Profile' — see WN-040.
  ///
  /// In en, this message translates to:
  /// **'Help'**
  String get navHelp;

  /// Annex A support panel — heading. Consumed by FND-4.
  ///
  /// In en, this message translates to:
  /// **'Need help?'**
  String get supportTitle;

  /// Annex A support panel — heading continuation.
  ///
  /// In en, this message translates to:
  /// **'We\'re here for you!'**
  String get supportSubtitle;

  /// Annex A support panel — body.
  ///
  /// In en, this message translates to:
  /// **'Our support team is ready to assist you at any step of the way.'**
  String get supportBody;

  /// Annex A support panel — chat affordance. Vendor is open item #5.
  ///
  /// In en, this message translates to:
  /// **'Chat with us'**
  String get supportChatTitle;

  /// Annex A support panel — chat affordance detail.
  ///
  /// In en, this message translates to:
  /// **'We usually reply within minutes.'**
  String get supportChatSubtitle;

  /// Annex A support panel — hotline affordance.
  ///
  /// In en, this message translates to:
  /// **'Call us'**
  String get supportCallTitle;

  /// Annex A support panel — the hotline number. The annex shows a placeholder; the real number is Annex E open item #9 and is Client-owned, so it is a parameter and is never baked into the catalogue. FND-4 supplies it, bundled for offline dialling (NFR-OFF-04).
  ///
  /// In en, this message translates to:
  /// **'{number}'**
  String supportCallNumber(String number);

  /// Annex A support panel — operating hours. Open item #9, same treatment as the number.
  ///
  /// In en, this message translates to:
  /// **'{hours}'**
  String supportCallHours(String hours);

  /// FND-4 — the persistent support affordance's label. Annex A depicts the support panel (screen 11) but no affordance on screens 1-10; the placement and wording are submitted as WN-017.
  ///
  /// In en, this message translates to:
  /// **'Get help'**
  String get supportOpenLabel;

  /// FND-4 — dismisses the support sheet. SF-34 requires an announced means of dismissal.
  ///
  /// In en, this message translates to:
  /// **'Close help'**
  String get supportCloseLabel;

  /// FND-4 — shown in place of the number while Annex E open item #9 is unconfirmed. States the situation plainly and keeps a forward path (SF-26, FR-GEN-05). Removed the moment #9 is answered; wording pending DSG-1 (WN-017).
  ///
  /// In en, this message translates to:
  /// **'Our phone line isn\'t set up in this version yet. Chat with us instead — we\'re here for you.'**
  String get supportCallUnavailable;

  /// MQA-8 F3 — the Call card on the support sheet when there is no hotline and no chat (signed out). Support chat needs an account, so it points at signing in rather than at a chat tile that is not there (SF-26).
  ///
  /// In en, this message translates to:
  /// **'Our phone line isn\'t set up in this version yet. Once you\'re signed in, you can chat with our team.'**
  String get supportCallAndChatUnavailable;

  /// FND-4 — offered outside the stated operating hours (FR-SUP-02). Wording pending DSG-1 (WN-017).
  ///
  /// In en, this message translates to:
  /// **'Request a call back'**
  String get supportCallbackTitle;

  /// FND-4 — the out-of-hours forward path, so being outside hours is never a dead end (SF-26). Wording pending DSG-1 (WN-017).
  ///
  /// In en, this message translates to:
  /// **'We\'re closed right now. Leave your number and we\'ll call you when we open.'**
  String get supportCallbackBody;

  /// FND-4 — surfaced automatically after the same step fails twice (SF-29), without the user having to look for it. Wording pending DSG-1 (WN-017).
  ///
  /// In en, this message translates to:
  /// **'Having trouble? Let us help.'**
  String get supportProactiveTitle;

  /// FND-4 — dismisses the proactive offer. Proactive help that cannot be dismissed becomes an obstacle rather than an offer.
  ///
  /// In en, this message translates to:
  /// **'No thanks, I\'ll keep trying'**
  String get supportProactiveDismiss;

  /// FND-4 — NFR-OFF-04: the hotline is bundled into the app and dials without a connection, so being offline must not read as being cut off. Wording pending DSG-1 (WN-017).
  ///
  /// In en, this message translates to:
  /// **'You\'re offline, but you can still call us.'**
  String get supportOfflineNote;

  /// Annex A security notice — heading. Consumed by FND-5 and rendered by ONB-7.
  ///
  /// In en, this message translates to:
  /// **'Your data is safe with us.'**
  String get securityNoticeTitle;

  /// Annex A security notice — body.
  ///
  /// In en, this message translates to:
  /// **'We use industry-standard security to protect your information and documents.'**
  String get securityNoticeBody;

  /// Annex A security notice — action opening the security explainer (FND-5).
  ///
  /// In en, this message translates to:
  /// **'Learn more about security'**
  String get securityNoticeAction;

  /// FND-5 — the security explainer's screen title. A navigational label, not a regulatory statement: the explanations themselves are Client-authored (DES-32) and live in the Copy Deck. Wording pending DSG-1.
  ///
  /// In en, this message translates to:
  /// **'How we protect your data'**
  String get securityExplainerTitle;

  /// FND-5 — shown while the Copy Deck's security sections are absent (WN-013). Says what is true and offers a forward path rather than dead-ending (SF-26). Deliberately makes no claim about how data is handled — that would be the Developer authoring a regulatory statement, which DES-32 forbids.
  ///
  /// In en, this message translates to:
  /// **'The full details aren\'t in this version of the app yet. If you have a question about your data right now, we can answer it.'**
  String get securityExplainerUnavailable;

  /// FND-5 — the Copy Deck version of the text shown. SEC-08 requires consent to be recorded with the version of the document the user saw; ONB-7 records it, and this is what the user can see so the record is checkable.
  ///
  /// In en, this message translates to:
  /// **'Version {version}'**
  String securityExplainerVersion(String version);

  /// LOC-1 — the display name of the English locale, shown in the SET-1 language control (FR-SET-02). Written in its own language, as language pickers conventionally are.
  ///
  /// In en, this message translates to:
  /// **'English'**
  String get localeNameEnglish;

  /// FND-6 — the persistent connectivity indicator (NFR-OFF-01). Verbatim from mock_offline.png. Deliberately not alarming: it states a condition, not a fault, and never blames the user or their device.
  ///
  /// In en, this message translates to:
  /// **'No connection right now'**
  String get shellOfflineTitle;

  /// FND-6 — verbatim from mock_offline.png. Paired with the title so the indicator answers the question it raises (NFR-OFF-03: input is preserved).
  ///
  /// In en, this message translates to:
  /// **'Don\'t worry — we saved your work.'**
  String get shellOfflineBody;

  /// FND-6 — verbatim from mock_offline.png. The forward path out of a retryable failure (SF-26).
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get shellRetryAction;

  /// FND-6 — verbatim from mock_offline.png. Shown when a draft was preserved through a connectivity loss (NFR-OFF-03).
  ///
  /// In en, this message translates to:
  /// **'Everything you typed is safe.'**
  String get shellDraftSafeTitle;

  /// FND-6 — verbatim from mock_offline.png.
  ///
  /// In en, this message translates to:
  /// **'We\'ll pick up right where you left off.'**
  String get shellDraftSafeBody;

  /// FND-6 — NFR-OFF-06 requires the app to say plainly that a connection is required *before* the user starts a step that cannot complete offline, rather than letting them begin and fail. Developer-authored pending the Copy Deck (DES-31, WN-013).
  ///
  /// In en, this message translates to:
  /// **'You\'ll need a connection for this'**
  String get shellConnectionRequiredTitle;

  /// FND-6 — NFR-OFF-06. States what to expect rather than instructing the user to fix their connection, which they may not be able to do. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'This step needs to reach our service. We\'ll start it as soon as you\'re back online.'**
  String get shellConnectionRequiredBody;

  /// FND-6 — FR-GEN-09 forbids an unexplained blank screen for any operation over one second. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Just a moment'**
  String get shellLoadingLabel;

  /// FND-6 — the reassuring copy FR-GEN-09 asks for beside the progress state. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'re getting this ready for you.'**
  String get shellLoadingBody;

  /// FND-6 — FR-GEN-05 permits a small support-referenceable code beneath the message. It is generated from the failure kind, so it is stable across backend changes and carries nothing about the user or the request.
  ///
  /// In en, this message translates to:
  /// **'Support reference: {code}'**
  String shellSupportCode(String code);

  /// FND-6 — FR-GEN-05 error copy: what happened. Developer-authored pending the Copy Deck. MQA-8 (2026-10-22, Miguel's call): it no longer restates the connectivity banner, which already says there is no connection and that work is saved; the card names what the action needs.
  ///
  /// In en, this message translates to:
  /// **'This needs a connection'**
  String get shellErrorOfflineTitle;

  /// FND-6 — FR-GEN-05: why, then what to do. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Try again once you\'re back online.'**
  String get shellErrorOfflineBody;

  /// FND-6 — FR-GEN-05 error copy for a request that did not come back in time. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That took longer than expected'**
  String get shellErrorTimeoutTitle;

  /// FND-6 — SF-19 forbids blaming language; the slowness is described as a condition, not as the user's fault. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'The connection is slow at the moment. Trying again usually works.'**
  String get shellErrorTimeoutBody;

  /// FND-6 — FR-GEN-05. Names the app as the source rather than leaving the user to wonder whether they caused it. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong on our side'**
  String get shellErrorServerTitle;

  /// FND-6 — SF-19: never blaming language. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'This isn\'t anything you did. Please try again in a moment.'**
  String get shellErrorServerBody;

  /// FND-6 — the plain-language notice FR-AU-04 requires when a session ends. AUTH-1 owns where it leads. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Please sign in again'**
  String get shellErrorSessionTitle;

  /// FND-6 — explains the reason, which is the difference between a security measure and an apparent malfunction. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'For your security, we signed you out after a while away. Your progress is saved.'**
  String get shellErrorSessionBody;

  /// FND-6 — FR-GEN-05 copy for a permitted-but-refused action. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'This isn\'t available to you'**
  String get shellErrorForbiddenTitle;

  /// FND-6 — SF-26: the forward path is a human, because the app cannot resolve it. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your account doesn\'t have access to this. Our team can tell you why.'**
  String get shellErrorForbiddenBody;

  /// FND-6 — FR-GEN-05. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t find that'**
  String get shellErrorNotFoundTitle;

  /// FND-6 — SF-26 forward path. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'It may have been moved or removed. Going back should help.'**
  String get shellErrorNotFoundBody;

  /// FND-6 — a duplicate or stale submission. Never auto-retried (NFR-OFF-07): a conflict retried is a duplicate created. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'This looks like it already went through'**
  String get shellErrorConflictTitle;

  /// FND-6 — reassures that the app has not duplicated the action, which is the user's first worry. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We didn\'t send it twice. Please check before trying again.'**
  String get shellErrorConflictBody;

  /// FND-6 — SF-19 forbids 'invalid input'. The per-field explanation sits beside its field (SF-08); this is only the summary. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Some details need another look'**
  String get shellErrorValidationTitle;

  /// FND-6 — points at the field-level messages rather than repeating them. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'ve marked the ones to check.'**
  String get shellErrorValidationBody;

  /// FND-6 — the exhaustive fallback. Reached only when the app does not recognise the failure, which is why its forward path is a human. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Something unexpected happened'**
  String get shellErrorUnknownTitle;

  /// FND-6 / FR-GEN-05 — the 425 case. Nothing has failed: the notarization is finished and the sealed copy is still being published.
  ///
  /// In en, this message translates to:
  /// **'This isn\'t ready just yet'**
  String get shellErrorNotReadyTitle;

  /// FND-6 / FR-GEN-05 — says the wait is short and the way out is to try again, not to contact anyone.
  ///
  /// In en, this message translates to:
  /// **'It\'s still being prepared. Try again in a few moments.'**
  String get shellErrorNotReadyBody;

  /// FND-6 — SF-26: honest about not knowing, and still not a dead end. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'re not sure what went wrong. Our team can help you from here.'**
  String get shellErrorUnknownBody;

  /// FND-6 — SF-23 requires a warning *before* expiry, not a notice after it. Phrased as a question because the answer is one tap away. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Do you need more time?'**
  String get shellTimeoutWarningTitle;

  /// FND-6 — SF-23 and AC-A-09: states the reason and promises the data preservation the shell actually performs. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'ll close this shortly to keep your details secure. Everything you\'ve entered is saved either way.'**
  String get shellTimeoutWarningBody;

  /// FND-6 — SF-23 names this affordance in these words: a one-tap extension. Kept verbatim from the requirement.
  ///
  /// In en, this message translates to:
  /// **'I need more time'**
  String get shellTimeoutExtendAction;

  /// FND-6 — the dismissal that also extends, so neither button in the warning is a way to lose your work. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'I\'m still here'**
  String get shellTimeoutContinueAction;

  /// FND-6 — SF-23's expiry state. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We closed this to keep it secure'**
  String get shellTimeoutExpiredTitle;

  /// FND-6 — AC-A-09 requires entered data to survive expiry, and the copy must say so or the user assumes otherwise and starts again. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Everything you entered is still here. Pick up where you left off.'**
  String get shellTimeoutExpiredBody;

  /// FND-6 — SF-30: the banner is announced as one node with its meaning, rather than read as two disconnected fragments. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You are offline. Your work is saved.'**
  String get shellOfflineIndicatorSemantics;

  /// NPH-OB-1 AC6 — precedes the Sign in link under the main action on every onboarding step after Welcome, replacing the second full-width Sign in button.
  ///
  /// In en, this message translates to:
  /// **'Already have an account?'**
  String get onbHaveAccountPrompt;

  /// ONB-1 — the subordinate sign-in action. Rendered as a tertiary control at full touch-target size (SF-10), so it is subordinate in weight without being harder to hit.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get onbWelcomeSignInAction;

  /// ONB-1 — the step name in the onboarding progress indicator, verbatim from Annex A screen 1 ("1 Welcome").
  ///
  /// In en, this message translates to:
  /// **'Welcome'**
  String get onbStepWelcome;

  /// Annex A screen 2 — the expectation-setting line beneath the heading, verbatim.
  ///
  /// In en, this message translates to:
  /// **'A few quick steps and you\'re on your way.'**
  String get onbHowItWorksIntro;

  /// Annex A screen 2 — step 1 verb. Split from its object so the annex's emphasis on the action survives translation; the two are announced as one sentence.
  ///
  /// In en, this message translates to:
  /// **'Upload'**
  String get onbHowStepUploadTitle;

  /// Annex A screen 2 — step 1 object, verbatim.
  ///
  /// In en, this message translates to:
  /// **'your document'**
  String get onbHowStepUploadDetail;

  /// Annex A screen 2 — step 2 verb, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get onbHowStepVerifyTitle;

  /// Annex A screen 2 — step 2 object, verbatim.
  ///
  /// In en, this message translates to:
  /// **'your identity'**
  String get onbHowStepVerifyDetail;

  /// Annex A screen 2 — step 3 verb, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Meet with'**
  String get onbHowStepNotaryTitle;

  /// Annex A screen 2 — step 3 object, verbatim.
  ///
  /// In en, this message translates to:
  /// **'a notary'**
  String get onbHowStepNotaryDetail;

  /// Annex A screen 2 — step 4 verb, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Receive your'**
  String get onbHowStepReceiveTitle;

  /// Annex A screen 2 — step 4 object, verbatim.
  ///
  /// In en, this message translates to:
  /// **'notarized document'**
  String get onbHowStepReceiveDetail;

  /// ONB-2 — SF-30: names the step list for the screen reader so four sentences arrive as a list rather than as loose prose. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'How notarizing works, in four steps'**
  String get onbHowItWorksStepsLabel;

  /// Annex A screens 2 onward — the primary action, verbatim. Shared across onboarding screens that simply advance.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get onbContinueAction;

  /// Reference-board screen 3 — primary action that starts onboarding.
  ///
  /// In en, this message translates to:
  /// **'Get started'**
  String get onbHowItWorksAction;

  /// ONB-2 — the step name in the onboarding progress indicator, verbatim from Annex A screen 2 ("2 How it works").
  ///
  /// In en, this message translates to:
  /// **'How it works'**
  String get onbStepHowItWorks;

  /// Annex A screen 3 — heading, verbatim (DES-33).
  ///
  /// In en, this message translates to:
  /// **'What would you like to do today?'**
  String get onbChooseOptionTitle;

  /// Annex A screen 3 — the headline.
  ///
  /// In en, this message translates to:
  /// **'Choose an option.'**
  String get onbChooseOptionHeadline;

  /// Annex A screen 3 — the paragraph under the headline.
  ///
  /// In en, this message translates to:
  /// **'Tell us what you need today so we can guide you to the right next step.'**
  String get onbChooseOptionBody;

  /// Annex A screen 3 — what the notarize choice does.
  ///
  /// In en, this message translates to:
  /// **'Start a new online notarization request.'**
  String get onbIntentNotarizeDetail;

  /// Annex A screen 3 — what the sign choice does.
  ///
  /// In en, this message translates to:
  /// **'Sign a document that is ready for you.'**
  String get onbIntentSignDetail;

  /// Annex A screen 3 — what the invitation choice does.
  ///
  /// In en, this message translates to:
  /// **'Open a signing invitation sent to you.'**
  String get onbIntentInvitedDetail;

  /// Annex A screen 3 — what the browse-only choice does. Says the identity step is deferred, which is the whole point of the option (FR-ON-RES-03).
  ///
  /// In en, this message translates to:
  /// **'Look around first. No ID needed yet.'**
  String get onbIntentExploreDetail;

  /// Annex A screen 3 — primary action. Advances once a choice is made.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get onbChooseOptionContinue;

  /// Annex A screen 3 — why Continue is unavailable before a choice is made (SF-08: a disabled control explains itself).
  ///
  /// In en, this message translates to:
  /// **'Choose an option above to continue.'**
  String get onbChooseOptionNoChoiceYet;

  /// Annex A screen 3 — the line beneath the heading, verbatim.
  ///
  /// In en, this message translates to:
  /// **'This helps us personalize your experience.'**
  String get onbChooseOptionIntro;

  /// Annex A screen 3 — intent (d), verbatim. Routes to NAV-1 browse-only, with identity verification deferred until a real transaction (FR-ON-RES-03).
  ///
  /// In en, this message translates to:
  /// **'I\'m just exploring'**
  String get onbIntentExplore;

  /// ONB-3 — SF-30: names the option group so a screen reader introduces the choices rather than reading loose phrases. Three since MQA-2 removed Just exploring. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'What would you like to do? Three options'**
  String get onbChooseOptionListLabel;

  /// ONB-3 — announced when a choice is made, so a screen-reader user learns the tap registered before the screen changes (SF-30). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'{option} selected'**
  String onbIntentSelected(String option);

  /// ONB-3 — the step name in the onboarding progress indicator, verbatim from Annex A screen 3 ("3 Choose an option").
  ///
  /// In en, this message translates to:
  /// **'Choose an option'**
  String get onbStepChooseOption;

  /// ONB-4 — the shortcut past screens 4, 5 and 6 for a user whose account is on Google. Read aloud as the button's name, so it must equal the wording in Google's artwork, "Sign in with Google" (WCAG 2.5.3, MQA-1 F2).
  ///
  /// In en, this message translates to:
  /// **'Sign in with Google'**
  String get onbUseGoogleAction;

  /// ONB-4 / SF-19 — says what will be taken and what is gained, in plain words, before the user commits to it.
  ///
  /// In en, this message translates to:
  /// **'We\'ll use your Google name and email, so you can skip these steps.'**
  String get onbUseGoogleHint;

  /// Annex A screen 4 — heading, verbatim (DES-33).
  ///
  /// In en, this message translates to:
  /// **'What\'s your name?'**
  String get onbYourNameTitle;

  /// The create-your-account phase line, on every screen in that phase. Stored in sentence case and rendered in capitals by the screen.
  ///
  /// In en, this message translates to:
  /// **'Create your account'**
  String get onbCreateAccountEyebrow;

  /// Annex A screen 4 — the headline.
  ///
  /// In en, this message translates to:
  /// **'Your name.'**
  String get onbYourNameHeadline;

  /// Annex A screen 4 — the paragraph under the headline. The reference adds a second sentence about reviewing details later; the guidance note below the fields says it, so it is not said twice.
  ///
  /// In en, this message translates to:
  /// **'We\'ll use your name for your NotarioPH account and to personalize your experience.'**
  String get onbYourNameBody;

  /// The create-your-account phase counter, drawn. Counts that phase — name, email, verify, identity — not the whole ten-step flow.
  ///
  /// In en, this message translates to:
  /// **'Step {current} of {total}'**
  String onbAccountPhase(int current, int total);

  /// What the create-your-account phase counter announces. Names the phase, because a bare count would describe a four-screen journey that does not exist.
  ///
  /// In en, this message translates to:
  /// **'Step {current} of {total}, creating your account'**
  String onbAccountPhaseSpoken(int current, int total);

  /// CON-DEV-15 — what the request wizard's step counter announces: the position and the step's own name. It read only the name ('Document'), so a screen-reader user never heard where they were in the four steps.
  ///
  /// In en, this message translates to:
  /// **'Step {current} of {total}, {name}'**
  String reqStepSpoken(int current, int total, String name);

  /// Annex A screen 4 — confirms the form is ready to submit. Shown only once both required fields hold a usable name, so it reports rather than predicts.
  ///
  /// In en, this message translates to:
  /// **'Required fields completed'**
  String get onbYourNameReady;

  /// Annex A screen 4 — the line beneath the heading, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Let\'s start with the basics.'**
  String get onbYourNameIntro;

  /// Annex A screen 4 — field label, verbatim. A visible, persistent label; the placeholder below is not a substitute (SF-30).
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get onbFirstNameLabel;

  /// Annex A screen 4 — field placeholder, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Enter your first name'**
  String get onbFirstNameHint;

  /// ONB-4 — collected because apps/web collects it and it appears on the ID this flow goes on to check (WN-100). Marked optional in the label rather than by absence, so nobody wonders whether they have missed a required field.
  ///
  /// In en, this message translates to:
  /// **'Middle name (optional)'**
  String get onbMiddleNameLabel;

  /// ONB-4 — a Philippine middle name, by example rather than by rule (SF-19).
  ///
  /// In en, this message translates to:
  /// **'e.g. Santos'**
  String get onbMiddleNameHint;

  /// Annex A screen 4 — field label, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Last name'**
  String get onbLastNameLabel;

  /// Annex A screen 4 — field placeholder, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Enter your last name'**
  String get onbLastNameHint;

  /// ONB-4 AC 5 — states plainly why the name must match the ID. Annex A screen 4 does not draw this element although the criterion requires it (WN-028). Copy is Developer-authored pending the Copy Deck; it describes a consequence of the notarial process rather than making a legal assertion, so DES-32 is not engaged.
  ///
  /// In en, this message translates to:
  /// **'Use the name exactly as it appears on your government-issued ID. It will appear on your notarial record.'**
  String get onbNameLegalNote;

  /// ONB-4 — SF-19 pattern: what happened, why, what to do. Never blaming language. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Please enter your first name. We need it to match your ID later.'**
  String get onbNameErrorEmptyFirst;

  /// ONB-4 — as above, for the last-name field.
  ///
  /// In en, this message translates to:
  /// **'Please enter your last name. We need it to match your ID later.'**
  String get onbNameErrorEmptyLast;

  /// ONB-4 — mirrors the server rule in words the user can act on, rather than naming a pattern. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Names can use letters, spaces, hyphens and apostrophes. Please remove anything else.'**
  String get onbNameErrorCharacters;

  /// ONB-4 — the server's 255-character ceiling, stated as an action. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That name is longer than we can store. Please shorten it.'**
  String get onbNameErrorTooLong;

  /// ONB-4 — the step name in the onboarding progress indicator, verbatim from Annex A screen 4 ("4 Your name").
  ///
  /// In en, this message translates to:
  /// **'Your name'**
  String get onbStepYourName;

  /// Annex A screen 5 — heading, verbatim (DES-33).
  ///
  /// In en, this message translates to:
  /// **'What\'s your email?'**
  String get onbYourEmailTitle;

  /// Annex A screen 5 — the headline.
  ///
  /// In en, this message translates to:
  /// **'Your email.'**
  String get onbYourEmailHeadline;

  /// Annex A screen 5 — the paragraph under the headline.
  ///
  /// In en, this message translates to:
  /// **'We\'ll use your email for account access and important updates. Create a secure password to keep your account safe.'**
  String get onbYourEmailBody;

  /// Annex A screen 5 — the second password field. A password this flow cannot show back to the user is one a typo locks them out of, so it is typed twice.
  ///
  /// In en, this message translates to:
  /// **'Confirm password'**
  String get onbConfirmPasswordLabel;

  /// Annex A screen 5 — the confirm field's placeholder.
  ///
  /// In en, this message translates to:
  /// **'Type your password again'**
  String get onbConfirmPasswordHint;

  /// Annex A screen 5 — shown under the confirm field when the two entries differ. Names what happened, not who is at fault (SF-19).
  ///
  /// In en, this message translates to:
  /// **'Those two passwords are different. Please check both.'**
  String get onbPasswordMismatch;

  /// Annex A screen 5 — how a satisfied password rule is announced. The drawn tick is invisible to a screen reader, so the state is said in words.
  ///
  /// In en, this message translates to:
  /// **'Done: {rule}'**
  String onbPasswordRuleMetSpoken(String rule);

  /// Annex A screen 5 — how an unsatisfied password rule is announced.
  ///
  /// In en, this message translates to:
  /// **'Still needed: {rule}'**
  String onbPasswordRuleUnmetSpoken(String rule);

  /// Annex A screen 5 — heading of the live rules card.
  ///
  /// In en, this message translates to:
  /// **'Your password must have:'**
  String get onbPasswordRulesTitle;

  /// Annex A screen 5 — the length rule. The count is PasswordPolicy.minLength, the account system's own minimum (packages/auth/src/password-policy.ts), not a phone-side choice (MQA-1 F3).
  ///
  /// In en, this message translates to:
  /// **'At least {count} characters'**
  String onbPasswordRuleLength(int count);

  /// Annex A screen 5 / MQA-1 F3 — mirrors the server's label for the number rule.
  ///
  /// In en, this message translates to:
  /// **'At least one number'**
  String get onbPasswordRuleNumber;

  /// Annex A screen 5 / MQA-1 F3 — mirrors the server's label for the symbol rule.
  ///
  /// In en, this message translates to:
  /// **'At least one symbol (e.g. ! @ # \$)'**
  String get onbPasswordRuleSymbol;

  /// Annex A screen 5 / MQA-1 F3 — mirrors the server's label for the capital-letter rule.
  ///
  /// In en, this message translates to:
  /// **'One uppercase letter'**
  String get onbPasswordRuleUppercase;

  /// Annex A screen 5 / MQA-1 F3 — mirrors the server's label for the small-letter rule.
  ///
  /// In en, this message translates to:
  /// **'One lowercase letter'**
  String get onbPasswordRuleLowercase;

  /// Annex A screen 5 — the second live rule: the confirmation matches.
  ///
  /// In en, this message translates to:
  /// **'The same in both boxes'**
  String get onbPasswordRuleMatch;

  /// Annex A screen 5 — shown once the address and both passwords are usable.
  ///
  /// In en, this message translates to:
  /// **'Your account details are valid!'**
  String get onbAccountValidTitle;

  /// Annex A screen 5 — the line under onbAccountValidTitle.
  ///
  /// In en, this message translates to:
  /// **'You\'re all set to continue.'**
  String get onbAccountValidBody;

  /// Annex A screen 5 — verbatim. AC 1 requires copy explaining that the email secures the account and delivers updates; the annex already says exactly that.
  ///
  /// In en, this message translates to:
  /// **'We\'ll use your email to secure your account and send important updates.'**
  String get onbYourEmailIntro;

  /// ONB-5 — SF-19: what happened, why, what to do. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Please enter your email address. We\'ll send your verification message there.'**
  String get onbEmailErrorEmpty;

  /// ONB-5 AC 2 — the approved plain pattern, quoted verbatim from the ticket. Teaches by example rather than naming a format.
  ///
  /// In en, this message translates to:
  /// **'That email address doesn\'t look complete. It should look like juan@email.com.'**
  String get onbEmailErrorIncomplete;

  /// ONB-5 AC 3 — a duplicate address is a path, never a bare error. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You already have an account'**
  String get onbEmailAlreadyRegisteredTitle;

  /// ONB-5 AC 3 — explains the outcome and names the way forward. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'This email is already registered. Sign in instead and we\'ll pick up where you left off.'**
  String get onbEmailAlreadyRegisteredBody;

  /// ONB-5 AC 3 — the action, which carries the address so the user does not retype what they just typed. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Sign in instead'**
  String get onbEmailSignInInstead;

  /// ONB-5 — the step name in the onboarding progress indicator, verbatim from Annex A screen 5 ("5 Your email").
  ///
  /// In en, this message translates to:
  /// **'Your email'**
  String get onbStepYourEmail;

  /// Annex A screen 6 draws "We sent a verification link to". The implemented backend issues a six-digit code, not a link (WN-029), so the noun follows the mechanism; the sentence and the emphasis on the address below it are unchanged.
  ///
  /// In en, this message translates to:
  /// **'We sent a verification code to'**
  String get onbVerifySentTo;

  /// Annex A screen 6 draws "Open your email and tap Verify my email to continue." Adapted to the code the backend actually sends (WN-029). NotarioPH voice: calm, brief, and direct.
  ///
  /// In en, this message translates to:
  /// **'Open your email and enter the 6-digit code to continue.'**
  String get onbVerifyInstruction;

  /// ONB-6 AC 1 requires a calm spam-folder reminder. Annex A screen 6 does not draw one (WN-028 pattern). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Can\'t find it? Have a look in your spam or junk folder.'**
  String get onbVerifySpamReminder;

  /// ONB-6 — the code field label. A visible, persistent label (SF-30). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'6-digit code'**
  String get onbVerifyCodeLabel;

  /// ONB-6 — the code field placeholder. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Enter the code'**
  String get onbVerifyCodeHint;

  /// Annex A screen 6 — the primary action, verbatim. Still the right action with a code: the code is in the inbox.
  ///
  /// In en, this message translates to:
  /// **'Open Email'**
  String get onbVerifyOpenEmail;

  /// ONB-6 — submits the entered code. The words are Annex A screen 6's own, moved from the instruction sentence to the button that now performs the action.
  ///
  /// In en, this message translates to:
  /// **'Verify my email'**
  String get onbVerifySubmitCode;

  /// Annex A screen 6 — verbatim, above the recovery links.
  ///
  /// In en, this message translates to:
  /// **'Didn\'t receive the email?'**
  String get onbVerifyNotReceived;

  /// Annex A screen 6 — recovery link, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Resend email'**
  String get onbVerifyResend;

  /// Annex A screen 6 — why Resend is unavailable (SF-08). Distinct from the button's own label: passing the countdown to both printed the same sentence twice, once on the control and once under it. The countdown is the m:ss string OneTimeCode.formatCountdown makes, the same form the login code screen shows (MQA-1 F5).
  ///
  /// In en, this message translates to:
  /// **'You can ask for a new code in {countdown}.'**
  String onbVerifyResendWait(String countdown);

  /// ONB-6 AC 3 — the countdown, announced as well as drawn. Counted from the server's own resendAvailableAt, not from a client guess: showing 60 seconds and then failing with 429 is worse than showing the truth (WN-029).
  ///
  /// In en, this message translates to:
  /// **'Resend email in {seconds}s'**
  String onbVerifyResendIn(int seconds);

  /// Annex A screen 6 — the headline.
  ///
  /// In en, this message translates to:
  /// **'Verify your email.'**
  String get onbVerifyHeadline;

  /// Annex A screen 6 — the first line under the headline. The address is interpolated so it can be emphasised on its own, which is how the reference sets it.
  ///
  /// In en, this message translates to:
  /// **'We\'ve sent a verification email to {email}.'**
  String onbVerifySentToEmail(String email);

  /// Annex A screen 6 — the second line under the headline.
  ///
  /// In en, this message translates to:
  /// **'Enter the 6-digit code from the email to confirm your email address.'**
  String get onbVerifyCodeInstruction;

  /// Annex A screen 6 — heading of the guidance row above the actions.
  ///
  /// In en, this message translates to:
  /// **'Open your email app'**
  String get onbVerifyOpenAppTitle;

  /// Annex A screen 6 — the guidance row's detail. Names the button rather than saying 'tap below', because the row itself is not the control: the reference draws a chevron on it and a button under it, which would be two controls for one destination.
  ///
  /// In en, this message translates to:
  /// **'Tap Open Email below to find the verification message.'**
  String get onbVerifyOpenAppDetail;

  /// Annex A screen 6 — submits the code. Subordinate to Open Email in the reference, because a code cannot be typed before it has been read.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get onbVerifyContinue;

  /// Annex A screen 6 — why Continue is unavailable before the code is complete (SF-08: a disabled control explains itself).
  ///
  /// In en, this message translates to:
  /// **'Enter all 6 digits to continue.'**
  String get onbVerifyCodeIncomplete;

  /// Annex A screen 6 — recovery link, verbatim. Reopens screen 5 with the address editable and nothing lost.
  ///
  /// In en, this message translates to:
  /// **'Change email'**
  String get onbVerifyChangeEmail;

  /// ONB-6 AC 5 — an expired code must never dead-end (SF-26). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That code has expired'**
  String get onbVerifyExpiredTitle;

  /// ONB-6 AC 5 — states the reason, so an expiry reads as a security measure rather than a malfunction. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Codes last a few minutes for your security. We can send you a new one now.'**
  String get onbVerifyExpiredBody;

  /// ONB-6 AC 5 — the one-tap recovery the criterion names. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Send me a new code'**
  String get onbVerifySendNewCode;

  /// ONB-6 — SF-19: never blaming language, and always a forward path. A wrong code is an ordinary thing a person does. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That code didn\'t match. Please check it and try again, or ask for a new one.'**
  String get onbVerifyCodeWrong;

  /// ONB-6 — teaches the shape rather than reporting a validation failure. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'The code is 6 digits. Please enter all of them.'**
  String get onbVerifyCodeMalformed;

  /// ONB-6 — announced on resend so a screen-reader user learns it worked; the visible change is only a countdown restarting. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'A new code is on its way.'**
  String get onbVerifyResendAnnouncement;

  /// ONB-6 — the step name in the onboarding progress indicator, verbatim from Annex A screen 6 ("6 Verify email").
  ///
  /// In en, this message translates to:
  /// **'Verify email'**
  String get onbStepVerifyEmail;

  /// Annex A screen 7 — heading, verbatim (DES-33).
  ///
  /// In en, this message translates to:
  /// **'Let\'s verify your identity'**
  String get onbIdentityIntroTitle;

  /// Annex A screen 7 — assurance pill 1, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Secure & private'**
  String get onbAssuranceSecure;

  /// Annex A screen 7 — assurance pill 2, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Quick & easy'**
  String get onbAssuranceQuick;

  /// Annex A screen 7 — assurance pill 3, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Legally compliant'**
  String get onbAssuranceCompliant;

  /// ONB-7 — SF-30: names the group of assurance pills so a screen reader introduces three claims rather than reading three loose phrases. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'What this means for you'**
  String get onbAssuranceListLabel;

  /// Annex A screen 7 — the phase line above the headline. Stored in sentence case and rendered in capitals by the screen.
  ///
  /// In en, this message translates to:
  /// **'Almost there'**
  String get onbIdentityEyebrow;

  /// Annex A screen 7 — the headline.
  ///
  /// In en, this message translates to:
  /// **'Verify your identity.'**
  String get onbIdentityHeadline;

  /// Annex A screen 7 — the paragraph under the headline. Says why the step exists before asking for a government ID and a photograph of a face.
  ///
  /// In en, this message translates to:
  /// **'Identity verification keeps your notarization secure and legally compliant. It helps us confirm you are you, protects against fraud, and meets regulatory requirements in the Philippines.'**
  String get onbIdentityBody;

  /// Annex A screen 7 — the line under the accepted-ID heading.
  ///
  /// In en, this message translates to:
  /// **'You may use any of the following valid and unexpired IDs:'**
  String get onbAcceptedIdsSubtitle;

  /// Annex A screen 7 — heading of the data-protection card.
  ///
  /// In en, this message translates to:
  /// **'Your information is protected'**
  String get onbProtectionHeading;

  /// Annex A screen 7 — protection point 1.
  ///
  /// In en, this message translates to:
  /// **'Secure & encrypted'**
  String get onbProtectionEncryptedTitle;

  /// Annex A screen 7 — protection point 1, detail.
  ///
  /// In en, this message translates to:
  /// **'Your data is protected with industry-standard encryption and stored securely.'**
  String get onbProtectionEncryptedDetail;

  /// Annex A screen 7 — protection point 2.
  ///
  /// In en, this message translates to:
  /// **'Used only for verification'**
  String get onbProtectionPurposeTitle;

  /// Annex A screen 7 — protection point 2, detail.
  ///
  /// In en, this message translates to:
  /// **'Your information is used solely to verify your identity and will not be used for other purposes.'**
  String get onbProtectionPurposeDetail;

  /// Annex A screen 7 — protection point 3.
  ///
  /// In en, this message translates to:
  /// **'Reviewed under privacy safeguards'**
  String get onbProtectionSafeguardsTitle;

  /// Annex A screen 7 — protection point 3, detail.
  ///
  /// In en, this message translates to:
  /// **'Handled by licensed notaries and in compliance with applicable data privacy laws in the Philippines.'**
  String get onbProtectionSafeguardsDetail;

  /// Annex A screen 7 — heading of the three-step preview.
  ///
  /// In en, this message translates to:
  /// **'What happens next?'**
  String get onbWhatNextHeading;

  /// Annex A screen 7 — next step 1.
  ///
  /// In en, this message translates to:
  /// **'Capture your ID'**
  String get onbWhatNextCaptureTitle;

  /// Annex A screen 7 — next step 1, detail.
  ///
  /// In en, this message translates to:
  /// **'Take a clear photo of your valid ID.'**
  String get onbWhatNextCaptureDetail;

  /// Annex A screen 7 — next step 2.
  ///
  /// In en, this message translates to:
  /// **'Take a liveness check'**
  String get onbWhatNextLivenessTitle;

  /// Annex A screen 7 — next step 2, detail.
  ///
  /// In en, this message translates to:
  /// **'A quick selfie to confirm you\'re a real person.'**
  String get onbWhatNextLivenessDetail;

  /// Annex A screen 7 — next step 3.
  ///
  /// In en, this message translates to:
  /// **'Finish review'**
  String get onbWhatNextReviewTitle;

  /// Annex A screen 7 — next step 3, detail.
  ///
  /// In en, this message translates to:
  /// **'We\'ll verify your information and notify you shortly.'**
  String get onbWhatNextReviewDetail;

  /// ONB-7 AC 1 — heads the accepted-ID list. The list itself is Annex E open item #6 and is Client-authored legal copy (DES-32); nothing is listed until it is supplied.
  ///
  /// In en, this message translates to:
  /// **'Supported Government IDs'**
  String get onbAcceptedIdsHeading;

  /// ONB-7 — shown while open item #6 is unanswered. States what is missing without guessing at it: naming an ID the Client has not approved would be the Developer authoring regulatory copy (DES-32). SF-26: the forward path is the support affordance already on screen.
  ///
  /// In en, this message translates to:
  /// **'We\'ll show the full list of accepted IDs here. In the meantime, our team can tell you whether yours will work.'**
  String get onbAcceptedIdsUnavailable;

  /// Annex A screen 7 — one entry of the accepted-ID list, transcribed from the approved design pack (screen 07). Client-authored regulatory copy (DES-32): change it only when the Client changes it.
  ///
  /// In en, this message translates to:
  /// **'Driver\'s License'**
  String get onbAcceptedIdDriversLicense;

  /// Annex A screen 7 — one entry of the accepted-ID list, transcribed from the approved design pack (screen 07). Client-authored regulatory copy (DES-32): change it only when the Client changes it.
  ///
  /// In en, this message translates to:
  /// **'Passport'**
  String get onbAcceptedIdPassport;

  /// Annex A screen 7 — one entry of the accepted-ID list, transcribed from the approved design pack (screen 07). Client-authored regulatory copy (DES-32): change it only when the Client changes it.
  ///
  /// In en, this message translates to:
  /// **'PhilSys ID (National ID)'**
  String get onbAcceptedIdPhilsys;

  /// Accepted-ID list entry. Source: the HyperVerge onboarding workflow's supported documents (`workflow_onboarding`, code `umid`), read 2026-11-10 (MQA-13 finding AE). Keep the list equal to what that workflow offers.
  ///
  /// In en, this message translates to:
  /// **'UMID'**
  String get onbAcceptedIdUmid;

  /// Accepted-ID list entry. Source: the HyperVerge onboarding workflow's supported documents (`workflow_onboarding`, code `taxid`), read 2026-11-10 (MQA-13 finding AE). Keep the list equal to what that workflow offers.
  ///
  /// In en, this message translates to:
  /// **'TIN ID'**
  String get onbAcceptedIdTin;

  /// Accepted-ID list entry: the printed digital PhilSys ID. Source: the HyperVerge onboarding workflow's supported documents (`workflow_onboarding`, code `ephil`), read 2026-11-10 (MQA-13 finding AE). Keep the list equal to what that workflow offers.
  ///
  /// In en, this message translates to:
  /// **'ePhil ID'**
  String get onbAcceptedIdEphil;

  /// Accepted-ID list entry. Source: the HyperVerge onboarding workflow's supported documents (`workflow_onboarding`, code `philhealth`), read 2026-11-10 (MQA-13 finding AE). Keep the list equal to what that workflow offers.
  ///
  /// In en, this message translates to:
  /// **'PhilHealth ID'**
  String get onbAcceptedIdPhilhealth;

  /// Accepted-ID list entry. Source: the HyperVerge onboarding workflow's supported documents (`workflow_onboarding`, code `postalid`), read 2026-11-10 (MQA-13 finding AE). Keep the list equal to what that workflow offers.
  ///
  /// In en, this message translates to:
  /// **'Postal ID'**
  String get onbAcceptedIdPostal;

  /// Accepted-ID list entry. Source: the HyperVerge onboarding workflow's supported documents (`workflow_onboarding`, code `sss`), read 2026-11-10 (MQA-13 finding AE). Keep the list equal to what that workflow offers.
  ///
  /// In en, this message translates to:
  /// **'SSS ID'**
  String get onbAcceptedIdSss;

  /// Accepted-ID list entry. Source: the HyperVerge onboarding workflow's supported documents (`workflow_onboarding`, code `nbi`), read 2026-11-10 (MQA-13 finding AE). Keep the list equal to what that workflow offers.
  ///
  /// In en, this message translates to:
  /// **'NBI Clearance'**
  String get onbAcceptedIdNbi;

  /// ONB-7 AC 2 — the affirmative, unbundled consent action (SEC-08). Covers identity verification and nothing else: consent bundled with anything further would not be consent under RA 10173. Never pre-ticked. Developer-authored pending the Copy Deck and Client legal review.
  ///
  /// In en, this message translates to:
  /// **'I agree to NotarioPH verifying my identity using my government ID and a photo of my face.'**
  String get onbConsentLabel;

  /// ONB-7 — why Continue is unavailable (SF-08). States what to do rather than what went wrong. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Please agree above so we can verify your identity.'**
  String get onbConsentRequired;

  /// ONB-7 — SEC-08 records the notice version with the consent. The Copy Deck has not issued one (WN-013), so the screen says so rather than recording a version that does not exist. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Privacy Notice version pending'**
  String get onbConsentVersionUnavailable;

  /// ONB-7 AC 3 — SEC-10 requires a plain-language explanation before the OS prompt. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Next, we\'ll need your camera'**
  String get onbCameraPrePermissionTitle;

  /// ONB-7 AC 3 — says what the permission is for and bounds it, so the OS dialog is expected rather than alarming. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your phone will ask for permission. For this check, the camera takes a photo of your ID and a short video of your face.'**
  String get onbCameraPrePermissionBody;

  /// ONB-7 AC 3 — the action that raises the OS prompt. Shared wording with the other onboarding screens.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get onbCameraPrePermissionAction;

  /// ONB-7 AC 4 — states the consequence plainly, without blame (SF-19). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We can\'t verify without the camera'**
  String get onbCameraDeniedTitle;

  /// ONB-7 AC 4 — two forward paths, never a dead end (SF-26). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Identity verification needs a photo of your ID and of you. You can turn the camera on in Settings, or talk to us and we\'ll find another way.'**
  String get onbCameraDeniedBody;

  /// ONB-7 AC 4 — the one-tap OS-settings route. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Open Settings'**
  String get onbCameraOpenSettings;

  /// ONB-7 — the step name in the onboarding progress indicator, verbatim from Annex A screen 7 ("7 Identity intro").
  ///
  /// In en, this message translates to:
  /// **'Identity intro'**
  String get onbStepIdentityIntro;

  /// Annex A screen 8 — the line beneath the heading, verbatim. Names the side, because each side is its own screen (AC 4) and 'your ID' left the user to guess which one.
  ///
  /// In en, this message translates to:
  /// **'Place the front of your ID inside the frame.'**
  String get onbIdCaptureIntro;

  /// ONB-8 AC 4 — the screen-8 instruction for the second side. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Place the back of your ID inside the frame.'**
  String get onbIdCaptureBackIntro;

  /// ONB-8 AC 4 — each side is its own one-task screen with its own guidance. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Now the back of your ID'**
  String get onbIdCaptureBackTitle;

  /// Annex A screen 8 — approved checkmark tip 1, verbatim. AC 1 requires these exactly. The board states each tip as a short claim with the instruction beneath it; the claim is what a reader skimming three ticks actually reads.
  ///
  /// In en, this message translates to:
  /// **'Full ID visible'**
  String get onbIdTipCorners;

  /// Annex A screen 8 — the line beneath tip 1, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Make sure all corners are inside the frame.'**
  String get onbIdTipCornersDetail;

  /// Annex A screen 8 — approved checkmark tip 2, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Avoid glare and shadows'**
  String get onbIdTipGlare;

  /// Annex A screen 8 — the line beneath tip 2, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Use good lighting for a clear photo.'**
  String get onbIdTipGlareDetail;

  /// Annex A screen 8 — approved checkmark tip 3, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Text must be readable'**
  String get onbIdTipReadable;

  /// Annex A screen 8 — the line beneath tip 3, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Ensure the details are clear and in focus.'**
  String get onbIdTipReadableDetail;

  /// Annex A screen 8 — the torch toggle beside the shutter. Drawn only where something can actually switch a light on; see IdCaptureScreen.onToggleFlash.
  ///
  /// In en, this message translates to:
  /// **'Flash'**
  String get onbIdFlash;

  /// ONB-8 — SF-30 name for the framed sample. Says 'example' out loud because the panel is a picture of a well-framed ID, not a live camera view, and a screen-reader user has no other way to tell.
  ///
  /// In en, this message translates to:
  /// **'Example: a government ID placed inside the capture frame'**
  String get onbIdSampleLabel;

  /// ONB-8 — SF-30: names the tip list so a screen reader introduces three tips rather than reading three loose phrases. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Tips for a good photo'**
  String get onbIdTipsLabel;

  /// ONB-8 — the capture control's accessible name. Annex A draws it as a large unlabelled shutter; the label is what a screen reader announces (SF-30). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Take photo'**
  String get onbIdTakePhoto;

  /// ONB-8 AC 6 — the clearly-labelled gallery-select secondary action. Annex A draws an unlabelled icon; DES-27 pairs every icon with a label. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Upload from gallery'**
  String get onbIdChooseFromGallery;

  /// ONB-8 AC 3 — the review step. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Does this look right?'**
  String get onbIdReviewTitle;

  /// ONB-8 AC 3 — equally discoverable with 'Use this photo'. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Retake'**
  String get onbIdRetake;

  /// ONB-8 AC 3 — equally discoverable with 'Retake'. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Use this photo'**
  String get onbIdUsePhoto;

  /// ONB-8 AC 5 — the approved plain pattern, quoted verbatim from the ticket. One corrective instruction, never a list.
  ///
  /// In en, this message translates to:
  /// **'The photo was a bit blurry. Let\'s take it again — hold the phone steady and tap the button once.'**
  String get onbIdRejectBlurry;

  /// ONB-8 AC 5 — one corrective instruction. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'There\'s a reflection across your ID. Let\'s take it again — tilt the card slightly away from the light.'**
  String get onbIdRejectGlare;

  /// ONB-8 AC 5 — one corrective instruction. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'A corner was outside the frame. Let\'s take it again — move the phone back a little so the whole card fits.'**
  String get onbIdRejectCorners;

  /// ONB-8 AC 5 — one corrective instruction. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'It was too dark to read. Let\'s take it again — move somewhere brighter.'**
  String get onbIdRejectTooDark;

  /// ONB-8 AC 5 — one corrective instruction. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That doesn\'t look like a government ID. Let\'s try again with one from the accepted list.'**
  String get onbIdRejectWrongDocument;

  /// ONB-8 AC 5 — used when the provider declines without saying why, which is every rejection today (R-22). One instruction, like every other rejection: naming two things to change when the cause is unknown makes the user diagnose it themselves, and inventing 'blurry' when the cause was glare sends them to fix the wrong thing.
  ///
  /// In en, this message translates to:
  /// **'That one didn\'t come through. Let\'s take it again in good light.'**
  String get onbIdRejectUnclear;

  /// ONB-8 — the provider asked for a human review. Neither pass nor fail, so it says so. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'re checking your ID'**
  String get onbIdNeedsReviewTitle;

  /// ONB-8 — releases the user rather than parking them on a screen (SF-26). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Someone from our team is taking a look. We\'ll let you know as soon as it\'s done — you don\'t need to wait here.'**
  String get onbIdNeedsReviewBody;

  /// ONB-8 — the ID check could not start because the camera would not open. Not a server fault and not a rejected ID: the user can usually fix it.
  ///
  /// In en, this message translates to:
  /// **'We can\'t open the camera'**
  String get onbIdCameraBlockedTitle;

  /// ONB-8 — what to do when the camera will not open. Names the one action that resolves it in the common case, which is a denied permission.
  ///
  /// In en, this message translates to:
  /// **'The ID check needs your camera. Check that camera access is allowed for NotarioPH in your device settings, then try again.'**
  String get onbIdCameraBlockedBody;

  /// ONB-8 — shown when the KYC provider is not configured on this build (INT-03, R-04). States the situation without blaming the user or pretending. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We can\'t open the ID check yet'**
  String get onbIdUnavailableTitle;

  /// ONB-8 — SF-26: the forward path is the support affordance already on screen. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'This part of verification isn\'t ready on this version of the app. Our team can tell you what to do next.'**
  String get onbIdUnavailableBody;

  /// ONB-8 — the step name in the onboarding progress indicator, verbatim from Annex A screen 8 ("8 ID verification").
  ///
  /// In en, this message translates to:
  /// **'ID verification'**
  String get onbStepIdVerification;

  /// Annex A screen 9 — the line beneath the heading, verbatim. Says why the check exists, which is what a nervous user is actually asking at this point.
  ///
  /// In en, this message translates to:
  /// **'We\'ll check that you\'re a real person to keep your documents and identity safe.'**
  String get onbLivenessIntro;

  /// Annex A screen 9 — the small title beside the back control, naming the check the user is about to take.
  ///
  /// In en, this message translates to:
  /// **'Liveness check'**
  String get onbLivenessEyebrow;

  /// Annex A screen 9 — briefing step 1 of 3, verbatim. Read *before* the check starts; the one-at-a-time instructions delivered during it (SF-18) are onbLivenessStep*.
  ///
  /// In en, this message translates to:
  /// **'Center your face'**
  String get onbLivenessPrepCentreTitle;

  /// Annex A screen 9 — the line beneath briefing step 1, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Position your face within the frame.'**
  String get onbLivenessPrepCentreDetail;

  /// Annex A screen 9 — briefing step 2 of 3, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Look at the camera'**
  String get onbLivenessPrepCameraTitle;

  /// Annex A screen 9 — the line beneath briefing step 2, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Keep a neutral, natural expression.'**
  String get onbLivenessPrepCameraDetail;

  /// Annex A screen 9 — briefing step 3 of 3, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Turn your head when prompted'**
  String get onbLivenessPrepTurnTitle;

  /// Annex A screen 9 — the line beneath briefing step 3, verbatim.
  ///
  /// In en, this message translates to:
  /// **'We\'ll ask you to look left and right.'**
  String get onbLivenessPrepTurnDetail;

  /// Annex A screen 9 — the reassurance card above the primary action, verbatim. The duration is the thing a user hesitating over a face scan wants to know first.
  ///
  /// In en, this message translates to:
  /// **'This only takes a few seconds.'**
  String get onbLivenessDurationTitle;

  /// Annex A screen 9 — the line beneath the reassurance card's heading, verbatim.
  ///
  /// In en, this message translates to:
  /// **'It helps us prevent fraud and keep your notarization secure.'**
  String get onbLivenessDurationBody;

  /// ONB-9 — the first instruction. One at a time (SF-18), spoken as well as shown (SF-32). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Look straight at the camera.'**
  String get onbLivenessStepCentre;

  /// Annex A screen 9 — the instruction shown on the sheet, verbatim. Says what the user should do, not what the camera is looking for.
  ///
  /// In en, this message translates to:
  /// **'Great! Now turn your head slightly to the right.'**
  String get onbLivenessStepTurnRight;

  /// ONB-9 — the third instruction, in the annex's own voice. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Nearly done. Now turn your head slightly to the left.'**
  String get onbLivenessStepTurnLeft;

  /// ONB-9 — SF-20/SF-30: the progress dots stated in words, because a row of dots tells a screen-reader user nothing. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Step {current} of {total}'**
  String onbLivenessProgress(int current, int total);

  /// ONB-9 AC 3 — the unhurried readiness cue before capture starts. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Get comfortable'**
  String get onbLivenessReadyTitle;

  /// ONB-9 AC 3 — says the check is about to begin and removes the hurry, because a cue that only counts down adds pressure rather than removing surprise. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Hold your phone at eye level. We\'ll start in a moment — there\'s no rush.'**
  String get onbLivenessReadyBody;

  /// ONB-9 AC 3 — the countdown, announced as well as drawn. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Starting in {seconds}'**
  String onbLivenessCountdown(int seconds);

  /// ONB-9 AC 3 — the user starts the check rather than it starting at them. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'I\'m ready'**
  String get onbLivenessStart;

  /// ONB-9 AC 5 — plain reason, one instruction, no blame (SF-19). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We lost sight of your face. Let\'s try again — hold the phone at eye level.'**
  String get onbLivenessFailFaceNotFound;

  /// ONB-9 AC 5 — one instruction. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That was a little quick for us. Let\'s try again — move slowly.'**
  String get onbLivenessFailTooFast;

  /// ONB-9 AC 5 — one instruction. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'It was too dark to see clearly. Let\'s try again somewhere brighter.'**
  String get onbLivenessFailTooDark;

  /// ONB-9 AC 5 — used when the provider declines without saying why, which is every failure today (R-22). One instruction, and never names a cause it does not know.
  ///
  /// In en, this message translates to:
  /// **'That check didn\'t complete. Let\'s try again in good light.'**
  String get onbLivenessFailUnclear;

  /// ONB-9 AC 6 / SF-35 — the assisted alternative, framed as an equal route rather than a concession: a user who cannot complete an automated check has not failed at anything. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We can do this with you instead'**
  String get onbLivenessAssistedTitle;

  /// ONB-9 AC 6 — states that the alternative is equivalent, not lesser. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Takes a few minutes and works the same way.'**
  String get onbLivenessAssistedBody;

  /// ONB-9 AC 6 / SF-35 — the one-tap route to support-completed verification. Present from the start, not only after a failure. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'I need human assistance'**
  String get onbLivenessAssistedAction;

  /// ONB-9 AC 6 — releases the user rather than parking them on a screen (SF-26). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'ve asked our team to help. They\'ll be in touch shortly, and you don\'t need to wait here.'**
  String get onbLivenessAssistedRequested;

  /// ONB-9 — the step name in the onboarding progress indicator, verbatim from Annex A screen 9 ("9 Liveness check").
  ///
  /// In en, this message translates to:
  /// **'Liveness check'**
  String get onbStepLiveness;

  /// ONB-10 AC 1 — the action labelled by the user's Screen-3 intent, quoted from the ticket's own example. Annex A draws a generic product destination (onbSuccessAction); the criterion requires the specific label and overrides it — see WN-030.
  ///
  /// In en, this message translates to:
  /// **'Start my notarization'**
  String get onbSuccessActionNotarize;

  /// ONB-10 AC 1 — intent (b), routing to SGN-1. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Start signing my document'**
  String get onbSuccessActionSign;

  /// ONB-10 AC 1 — intent (c), routing to INV-1. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Open my invitation'**
  String get onbSuccessActionInvited;

  /// ONB-10 AC 1 — intent (d), routing to NAV-1 browse-only. Names what the user said they wanted rather than pushing them toward a transaction they declined. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Take a look around'**
  String get onbSuccessActionExplore;

  /// ONB-10 AC 2 — the pending-manual-review state, said plainly. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'re checking your details'**
  String get onbPendingTitle;

  /// ONB-10 AC 2 — confirms notification and releases the user rather than parking them (SF-26). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Someone from our team is reviewing your ID. We\'ll notify you as soon as it\'s done — you don\'t need to stay on this screen.'**
  String get onbPendingBody;

  /// ONB-10 AC 2 — the expected waiting time. Client-owned: a waiting time is a service commitment rather than a Developer estimate, so it is a parameter and the sentence is omitted entirely until one is supplied. See WN-031.
  ///
  /// In en, this message translates to:
  /// **'Most reviews finish within {window}.'**
  String onbPendingWindow(String window);

  /// ONB-10 — the step name in the onboarding progress indicator, verbatim from Annex A screen 10 ("10 Completed").
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get onbStepCompleted;

  /// AUTH-2 — the OTP screen heading, verbatim from mock_otp.png. Proposed design pending DSG-1 approval (DES-02).
  ///
  /// In en, this message translates to:
  /// **'Verify it\'s you.'**
  String get mfaTitle;

  /// AUTH-2 AC 1 — names the exact address the code went to, so a user who mistyped it can see that rather than wait. Verbatim from mock_otp.png.
  ///
  /// In en, this message translates to:
  /// **'We sent a 6-digit code to {email}.'**
  String mfaSentTo(String email);

  /// AUTH-2 — used when the address is not known to the client. Never invents one: showing the wrong address is worse than not showing one.
  ///
  /// In en, this message translates to:
  /// **'We sent a 6-digit code to your email address.'**
  String get mfaSentToUnknown;

  /// AUTH-2 — the accessible name of the whole code entry, read once rather than six times (SF-30).
  ///
  /// In en, this message translates to:
  /// **'6-digit code'**
  String get mfaCodeFieldLabel;

  /// AUTH-2 AC 1 — the resend countdown, verbatim from mock_otp.png. Counted from the server's own resendAvailableAt, not from SF-22's 60-second ceiling: the server refuses for five minutes and a shorter countdown would offer a button that fails. See WN-038.
  ///
  /// In en, this message translates to:
  /// **'Didn\'t get it? Resend in {countdown}'**
  String mfaResendIn(String countdown);

  /// AUTH-2 AC 1 — the resend action once the countdown has elapsed.
  ///
  /// In en, this message translates to:
  /// **'Didn\'t get it? Send a new code'**
  String get mfaResendNow;

  /// AUTH-2 — announced to a screen reader after a resend, because a countdown restarting is a silent change (SF-30).
  ///
  /// In en, this message translates to:
  /// **'A new code is on its way.'**
  String get mfaResendAnnouncement;

  /// AUTH-2 — the primary action, verbatim from the approved reference. Names the act rather than the direction, which "Continue" did not.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get mfaVerifyAction;

  /// AUTH-2 — the reference's second action, drawn only where a second factor exists. There is one today, so it is not shown; see OtpChallengeContent.onTryAnotherMethod.
  ///
  /// In en, this message translates to:
  /// **'Try another method'**
  String get mfaTryAnotherMethod;

  /// AUTH-2 — the countdown beside the code boxes, verbatim from the approved reference. The same instant as the resend wait: email-mfa.service.ts sets resendAvailableAt = expiresAt, so one number is the truth for both (WN-038).
  ///
  /// In en, this message translates to:
  /// **'Code expires in {countdown}'**
  String mfaCodeExpiresIn(String countdown);

  /// AUTH-2 — the reassurance card above the footer, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Your account is protected'**
  String get mfaProtectedTitle;

  /// AUTH-2 — the line beneath the reassurance card's heading, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'We use multi-factor authentication to keep your information secure.'**
  String get mfaProtectedDetail;

  /// AUTH-2 — the heading of the refusal card, verbatim from the approved reference. The sentence beneath it says what to do.
  ///
  /// In en, this message translates to:
  /// **'That code isn\'t working.'**
  String get mfaErrorWrongCodeTitle;

  /// AUTH-2 AC 3 — plain, and blames nobody (SF-19). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That code doesn\'t match. Check the six digits in your email and enter them again.'**
  String get mfaErrorWrongCode;

  /// AUTH-2 AC 3 — states the limit and the way out in one sentence. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That code has expired. Codes last 5 minutes — send a new one and we\'ll email it straight away.'**
  String get mfaErrorExpired;

  /// AUTH-2 AC 3 — the server has no challenge on file; the way out is a resend. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We don\'t have a code waiting for you. Send a new one to continue.'**
  String get mfaErrorNoChallenge;

  /// AUTH-2 AC 3 — caught on the client before anything is sent. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Please enter all 6 digits.'**
  String get mfaCodeIncomplete;

  /// AUTH-2 — the primary action's loading label, and its disabled reason (SF-08). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Checking your code'**
  String get mfaSubmitting;

  /// AUTH-2 — shown when the MFA transport is missing (R-01). States the situation without pretending. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We can\'t check your code yet'**
  String get mfaUnavailableTitle;

  /// AUTH-2 — SF-26: the forward path is the support affordance already on screen. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Signing in on this app isn\'t finished yet, so we can\'t send or check codes here. Get help and we\'ll sort it out with you.'**
  String get mfaUnavailableBody;

  /// AUTH-1 sign-in screen heading, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Welcome back.'**
  String get signInTitle;

  /// AUTH-1 sign-in screen sub-heading.
  ///
  /// In en, this message translates to:
  /// **'Sign in to continue with NotarioPH.'**
  String get signInSubtitle;

  /// AUTH-1 — the primary sign-in button. Matches onbWelcomeSignInAction, which is the same act named on Annex A screen 1.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get signInAction;

  /// AUTH-1 — the recovery entry on the sign-in screen, verbatim from the approved reference. Deliberately narrower than recoveryEntry ("Can't get in?"), which titles the screen it opens and covers more than a forgotten password.
  ///
  /// In en, this message translates to:
  /// **'Forgot password?'**
  String get signInForgotPassword;

  /// AUTH-1 — the password field label on the sign-in screen.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get signInPasswordLabel;

  /// AUTH-1 — the password field is empty.
  ///
  /// In en, this message translates to:
  /// **'Please enter your password.'**
  String get signInPasswordRequired;

  /// AUTH-1 — below the server's real minimum, PasswordPolicy.minLength (6 since MQA-1 F3; it was 8 when this was verified against the backend, and a password of 6 or 7 characters is now valid and must be allowed to sign in).
  ///
  /// In en, this message translates to:
  /// **'Passwords are at least {count} characters.'**
  String signInPasswordTooShort(int count);

  /// AUTH-1 — the confirmation shown after a successful sign-in. Was hardcoded English on the screen, so it never translated.
  ///
  /// In en, this message translates to:
  /// **'Welcome back!'**
  String get signInSuccessTitle;

  /// AUTH-1 — body of the sign-in confirmation. Was hardcoded English on the screen.
  ///
  /// In en, this message translates to:
  /// **'You have signed in successfully.'**
  String get signInSuccessBody;

  /// AUTH-1 — precedes the sign-up entry at the foot of the sign-in screen. Was hardcoded English on the screen. NPH-OB-7: shortened from "Don't have an account?" so it and "Create an account" share one line above the trust footer.
  ///
  /// In en, this message translates to:
  /// **'New here?'**
  String get signInNoAccountPrompt;

  /// AUTH-1 — opens Annex A screen 3, which is where a NotarioPH account is actually made; there is no separate registration form. Was hardcoded English on the screen.
  ///
  /// In en, this message translates to:
  /// **'Create an account'**
  String get signInCreateAccountAction;

  /// AUTH-1 — separates signing in with an email and password from continuing with Google. One word, because it is a separator and not an instruction; the two controls either side already say what they do.
  ///
  /// In en, this message translates to:
  /// **'or'**
  String get signInOrDivider;

  /// WIR-26 — native Google sign-in. Read aloud as the button's name, so it must equal the wording in Google's artwork, 'Sign in with Google' (WCAG 2.5.3, MQA-1 F2).
  ///
  /// In en, this message translates to:
  /// **'Sign in with Google'**
  String get signInWithGoogle;

  /// WIR-26 / SF-26 — names the alternative rather than leaving the user with a failed action and nothing else.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t sign you in with Google just then. Please try again, or use your email.'**
  String get signInWithGoogleUnavailable;

  /// App Store Guideline 4.8 — native Sign in with Apple, offered on iOS wherever Google sign-in is. Shown on Apple's own button and read aloud as its name.
  ///
  /// In en, this message translates to:
  /// **'Sign in with Apple'**
  String get signInWithApple;

  /// App Store Guideline 4.8 / SF-26 — the one fixed sentence for every Apple sign-in failure; names the alternative rather than leaving a failed action.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t sign you in with Apple just then. Please try again, or use your email.'**
  String get signInWithAppleUnavailable;

  /// AUTH-1 — a 429 on sign-in. Distinguished from an outage by `retryAfter`, the same way AUTH-3's recovery screen tells the two apart (WN-123).
  ///
  /// In en, this message translates to:
  /// **'Too many attempts'**
  String get signInThrottledTitle;

  /// AUTH-1 / SF-26 — waiting fixes this and retrying does not, so the copy says wait rather than offering an action that will fail again. Names the code path, which is a different route in.
  ///
  /// In en, this message translates to:
  /// **'For your security we\'ve paused sign-in for a moment. Wait a minute and try again.'**
  String get signInThrottledBody;

  /// AUTH-1 — a failed sign-in. A 401 on the call that *creates* a session cannot be an expired one, so the shell's expiry copy is wrong here (WN-122).
  ///
  /// In en, this message translates to:
  /// **'That didn\'t match'**
  String get signInWrongCredentialsTitle;

  /// AUTH-1 / SF-19 — what happened, then what to do. Points at the code option because someone whose password is wrong may never have set one (WN-089).
  ///
  /// In en, this message translates to:
  /// **'That email and password don\'t match an account. Check them and try again, or reset your password.'**
  String get signInWrongCredentialsBody;

  /// WN-115 — tapping the code entry with an empty or incomplete address. The title names the field; the body carries ONB-5's plain pattern, so the two screens say the same thing about the same mistake. Not the button's own label, which would repeat what the user just pressed.
  ///
  /// In en, this message translates to:
  /// **'Check your email address'**
  String get signInCodeNeedsEmailTitle;

  /// WN-089 — the way in for an account created passwordlessly by BEN-6, which has no password to type. Says what will happen rather than naming the mechanism: 'one-time passcode' is jargon to the user this app is written for (SF-19).
  ///
  /// In en, this message translates to:
  /// **'Email me a sign-in code'**
  String get signInWithCodeEntry;

  /// AUTH-3 AC 1 — the one-tap entry on the sign-in screen. The same words as the screen it opens, so the user can see they arrived where they meant to. Verbatim from mock_recovery.png.
  ///
  /// In en, this message translates to:
  /// **'Can\'t get in?'**
  String get recoveryEntry;

  /// AUTH-3 — the recovery screen heading, verbatim from mock_recovery.png. Proposed design pending DSG-1 approval (DES-02).
  ///
  /// In en, this message translates to:
  /// **'Recover your account'**
  String get recoveryTitle;

  /// AUTH-3 — verbatim from mock_recovery.png. Puts the choice with the user rather than prescribing a route, and opens by saying it is not their fault.
  ///
  /// In en, this message translates to:
  /// **'Regain access to your NotarioPH account through any of the available recovery methods.'**
  String get recoveryIntro;

  /// AUTH-3 — route 1, verbatim from mock_recovery.png.
  ///
  /// In en, this message translates to:
  /// **'Reset password by email'**
  String get recoveryEmailTitle;

  /// AUTH-3 — verbatim from mock_recovery.png. The backend genuinely sends a link here (Better Auth sendResetPassword), unlike ONB-6 where the annex said link and the service sends a code.
  ///
  /// In en, this message translates to:
  /// **'We\'ll send a secure link to your registered email address.'**
  String get recoveryEmailSubtitle;

  /// AUTH-3 — route 2, verbatim from mock_recovery.png.
  ///
  /// In en, this message translates to:
  /// **'Call us and we\'ll help'**
  String get recoveryCallTitle;

  /// AUTH-3 — the hotline and its hours. Both are Client-owned (Annex E open item #9); the card says it is unavailable rather than showing the mock's placeholder number.
  ///
  /// In en, this message translates to:
  /// **'{hotline} · {hours}'**
  String recoveryCallSubtitle(String hotline, String hours);

  /// AUTH-3 AC 3 / SF-26 — shown instead of the mock's placeholder number while open item #9 is open. The card stays on screen rather than disappearing: an option the user remembers seeing and can no longer find is a dead end they cannot even name.
  ///
  /// In en, this message translates to:
  /// **'Our phone line isn\'t set up in the app yet'**
  String get recoveryCallUnavailable;

  /// AUTH-3 — route 3, verbatim from mock_recovery.png.
  ///
  /// In en, this message translates to:
  /// **'Chat with support'**
  String get recoveryChatTitle;

  /// AUTH-3 — verbatim from mock_recovery.png. Shown only when a chat provider is wired; a reply time we cannot keep is a promise, not copy.
  ///
  /// In en, this message translates to:
  /// **'We usually reply within minutes'**
  String get recoveryChatSubtitle;

  /// AUTH-3 AC 3 — while FND-4's chat provider is unwired (open item #4). Says what is true rather than opening a sheet that cannot connect.
  ///
  /// In en, this message translates to:
  /// **'Chat isn\'t switched on in the app yet'**
  String get recoveryChatUnavailable;

  /// AUTH-3 — the pill beside the first route on the approved reference. Marks the route that works without waiting for anyone, not a route that is better in some absolute sense.
  ///
  /// In en, this message translates to:
  /// **'Recommended'**
  String get recoveryRecommended;

  /// AUTH-3 — the heading of the card beneath the routes, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'No longer have access to your usual recovery method?'**
  String get recoveryNoAccessTitle;

  /// AUTH-3 — the line beneath that heading, verbatim from the approved reference. SF-26: the route that is left when every other one is closed.
  ///
  /// In en, this message translates to:
  /// **'You can contact our support team for further assistance and account verification.'**
  String get recoveryNoAccessDetail;

  /// AUTH-3 AC 3 / SF-26 — the forward path attached to every unavailable route, so no card is ever an end in itself.
  ///
  /// In en, this message translates to:
  /// **'Use one of the other options above and we\'ll help you from there.'**
  String get recoveryUnavailableHint;

  /// AUTH-3 — the reset-by-email step. One question per screen (SF-04). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Reset your password'**
  String get recoveryEmailPromptTitle;

  /// AUTH-3 — says what will happen before it happens. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Enter your email address and we\'ll send you a password reset link if it\'s associated with a NotarioPH account.'**
  String get recoveryEmailPromptBody;

  /// AUTH-3 — the field label.
  ///
  /// In en, this message translates to:
  /// **'Email address'**
  String get recoveryEmailFieldLabel;

  /// AUTH-3 — the primary action, naming the outcome rather than saying Submit (SF-19).
  ///
  /// In en, this message translates to:
  /// **'Send reset link'**
  String get recoveryEmailAction;

  /// AUTH-3 — the busy state (FR-GEN-09).
  ///
  /// In en, this message translates to:
  /// **'Sending your link'**
  String get recoveryEmailSending;

  /// AUTH-3 — the backend sets revokeSessionsOnPasswordReset. Said before the user commits: finding a tablet logged out afterwards reads as something having gone wrong. The second sentence keeps it from sounding like a penalty.
  ///
  /// In en, this message translates to:
  /// **'Setting a new password signs you out on your other devices. You\'ll just sign in again there.'**
  String get recoverySignOutWarning;

  /// AUTH-3 — the sent state. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Check your email'**
  String get recoverySentTitle;

  /// AUTH-3 — 'if ... has an account' is deliberate: the server answers the same way whether or not the address is registered, so claiming an email was sent would be stating something the app was not told. The hour is Better Auth's resetPasswordTokenExpiresIn.
  ///
  /// In en, this message translates to:
  /// **'If {email} has a NotarioPH account, a link is on its way. It works for the next hour.'**
  String recoverySentBody(String email);

  /// AUTH-3 AC 3 — the forward path from the sent state, which is otherwise the easiest place in the flow to strand someone.
  ///
  /// In en, this message translates to:
  /// **'Nothing arrived?'**
  String get recoverySentNotArrived;

  /// AUTH-3 — resend from the sent state.
  ///
  /// In en, this message translates to:
  /// **'Send it again'**
  String get recoverySentResend;

  /// AUTH-3 AC 3 / SF-26 — returns to the three routes rather than leaving the user with only a resend that may keep failing.
  ///
  /// In en, this message translates to:
  /// **'Try another way in'**
  String get recoverySentOtherWays;

  /// AUTH-3 AC 3 — a 429. Waiting fixes this and retrying does not, so the copy says wait rather than offering a button that will fail again. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'ve just sent one. Give it a minute, then check your email — including your spam folder.'**
  String get recoveryErrorThrottled;

  /// AUTH-3 AC 3 / SF-26 — two forward paths, because the one that just failed may keep failing. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t send the link just now. Try again, or use one of the other ways in.'**
  String get recoveryErrorFailed;

  /// AUTH-3 — the security card above the footer, verbatim from the approved reference. Explains why the outcome is the same whatever address is entered, which otherwise reads as the app failing to find the account.
  ///
  /// In en, this message translates to:
  /// **'For your security, we don\'t reveal whether an account exists with this email address.'**
  String get recoveryPrivacyNotice;

  /// AUTH-3 / SF-26 — returns to the three routes from the email form, verbatim from the approved reference. Not a help affordance: it goes to the recovery chooser, not to SUP-1.
  ///
  /// In en, this message translates to:
  /// **'I need another recovery method'**
  String get recoveryAnotherMethod;

  /// AUTH-3 — checked on the device so a typo is a hint rather than a silent non-delivery. Uses a reserved documentation domain (RFC 2606), unlike ONB-5's approved copy — see WN-036 F-10.
  ///
  /// In en, this message translates to:
  /// **'That doesn\'t look like an email address. It should look like juan@example.com.'**
  String get recoveryEmailInvalid;

  /// NAV-1 / FR-NAV-02 — appended to the selected destination's screen-reader label, so the active tab is conveyed by more than colour and more than a filled icon.
  ///
  /// In en, this message translates to:
  /// **'selected'**
  String get navSelectedSuffix;

  /// NAV-1 — adapted from the Annex A-2 screen 1 greeting without the legacy emoji. Time-of-day aware because the annex shows 'Good morning'.
  ///
  /// In en, this message translates to:
  /// **'Good morning, {name}!'**
  String homeGreetingMorning(String name);

  /// NAV-1 — the afternoon form of the Annex A-2 greeting.
  ///
  /// In en, this message translates to:
  /// **'Good afternoon, {name}!'**
  String homeGreetingAfternoon(String name);

  /// NAV-1 — the evening form of the Annex A-2 greeting.
  ///
  /// In en, this message translates to:
  /// **'Good evening, {name}!'**
  String homeGreetingEvening(String name);

  /// NAV-1 — used when no name is known. Greeting someone by a blank or by 'user' is worse than greeting them warmly without a name.
  ///
  /// In en, this message translates to:
  /// **'Welcome back!'**
  String get homeGreetingNoName;

  /// NAV-1 — the Annex A-2 legacy mascot line, adapted as calm product guidance.
  ///
  /// In en, this message translates to:
  /// **'Need something notarized, or a lawyer\'s advice? We\'re here to make it simple.'**
  String get homeGreetingSubtitle;

  /// NAV-1 / FR-NAV-01 — the one dominant primary action. DELIBERATE DEVIATION from Annex A-2 screen 1, which says "Start a notarization". The card routes to the request wizard whose first step is the purpose question (Notarization / Consultation, NPR-2), so the approved line promised one of the two products and a client wanting a consultation had no reason to press it. The words cover both; the composition, the single action and the placement are unchanged. Re-confirm with the design owner before treating this as reference copy again.
  ///
  /// In en, this message translates to:
  /// **'What do you need?'**
  String get homePrimaryTitle;

  /// NAV-1 / FR-NAV-01 — opens the request wizard at the purpose step. DELIBERATE DEVIATION from Annex A-2 screen 1, which says "Start a notarization". The card routes to the request wizard whose first step is the purpose question (Notarization / Consultation, NPR-2), so the approved line promised one of the two products and a client wanting a consultation had no reason to press it. The words cover both; the composition, the single action and the placement are unchanged. Re-confirm with the design owner before treating this as reference copy again.
  ///
  /// In en, this message translates to:
  /// **'Get started'**
  String get homePrimaryAction;

  /// NAV-1 — Annex A-2 screen 1 section heading, verbatim.
  ///
  /// In en, this message translates to:
  /// **'Your notarizations'**
  String get homeDocumentsTitle;

  /// NAV-1 — Annex A-2 screen 1, verbatim. Goes to the Documents tab.
  ///
  /// In en, this message translates to:
  /// **'View all'**
  String get homeDocumentsSeeAll;

  /// NAV-1 — the line beneath the hero card's heading. DELIBERATE DEVIATION from Annex A-2 screen 1, which says "Start a notarization". The card routes to the request wizard whose first step is the purpose question (Notarization / Consultation, NPR-2), so the approved line promised one of the two products and a client wanting a consultation had no reason to press it. The words cover both; the composition, the single action and the placement are unchanged. Re-confirm with the design owner before treating this as reference copy again.
  ///
  /// In en, this message translates to:
  /// **'Get a document notarized, or talk to a lawyer on video, anywhere in the Philippines.'**
  String get homePrimaryBody;

  /// NAV-1 — heads the documents still being worked on, verbatim from the approved reference. Kept apart from statusInProgress: one names a section, the other labels a badge, and they are free to diverge in translation.
  ///
  /// In en, this message translates to:
  /// **'In Progress'**
  String get homeSectionInProgress;

  /// NAV-1 — heads the finished documents, verbatim from the approved reference. Kept apart from statusCompleted for the same reason as homeSectionInProgress.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get homeSectionCompleted;

  /// NAV-1 — the filled card an account with no activity gets instead of the campaign hero, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Start your first request.'**
  String get homeFirstTitle;

  /// NAV-1 — the whole journey in one sentence, for someone who has never been through it. Verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Get a document notarized or talk to a lawyer on video. Verify your identity once, and everything happens in one place.'**
  String get homeFirstBody;

  /// NAV-1 — the first reassurance beneath the empty state, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Safe and secure'**
  String get homeAssuranceSafeTitle;

  /// NAV-1 — the line beneath homeAssuranceSafeTitle, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Your information is protected.'**
  String get homeAssuranceSafeDetail;

  /// NAV-1 — the second reassurance beneath the empty state, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Fast and convenient'**
  String get homeAssuranceFastTitle;

  /// NAV-1 — the line beneath homeAssuranceFastTitle, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Everything happens online.'**
  String get homeAssuranceFastDetail;

  /// NAV-1 / FR-NAV-06 — the empty state. Never a blank area (FR-GEN-09). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You don\'t have any requests yet.'**
  String get homeEmptyDocumentsTitle;

  /// NAV-1 / FR-NAV-06 — says what will fill the space rather than that it is empty. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your notarizations and consultations will appear here, with their progress in plain words.'**
  String get homeEmptyDocumentsBody;

  /// NAV-1 / FR-NAV-05 — shown when a browse-only user starts a transaction. States the requirement without implying they did something wrong. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We need to check who you are first'**
  String get verifyNeededTitle;

  /// NAV-1 / FR-NAV-05 — explains plainly why, how long, and that they will be returned to what they were doing. The last clause is the one that matters: without it, verifying feels like losing your place.
  ///
  /// In en, this message translates to:
  /// **'Notarization is a legal process, so we have to confirm your identity before you can start. It takes a few minutes and you\'ll come straight back here afterwards.'**
  String get verifyNeededBody;

  /// NAV-1 / FR-NAV-05 — resumes the deferred flow at ONB-11's entry step.
  ///
  /// In en, this message translates to:
  /// **'Verify my identity'**
  String get verifyNeededAction;

  /// NAV-1 / FR-NAV-05 — declining returns to browsing rather than trapping the user in the prompt (SF-26).
  ///
  /// In en, this message translates to:
  /// **'Not right now'**
  String get verifyNeededLater;

  /// PAL-92 — the identity check went to a person for review (identityStatus pending). Shown on Home's verification sheet and the request gate instead of 'We need to check who you are first', because the user has already done their part.
  ///
  /// In en, this message translates to:
  /// **'We\'re checking your ID'**
  String get identityReviewTitle;

  /// PAL-92 — says who is acting (a person), that the user will be told, and that there is nothing to redo. No time promise: the review window is not ours to state.
  ///
  /// In en, this message translates to:
  /// **'Someone from our team is looking at it. We\'ll send you a notification when it\'s done, and you can check again here any time.'**
  String get identityReviewBody;

  /// PAL-92 (Sean) — re-reads the identity status from the server. Replaces 'Verify my identity' while under review, because the server refuses a new attempt then (409).
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get identityReviewCheckAgain;

  /// PAL-92 — the tooltip and screen-reader label of the Settings card's reload control while the status is being re-read. Settings has no Scaffold of its own, so the spinner, not a snackbar, is its feedback.
  ///
  /// In en, this message translates to:
  /// **'Checking…'**
  String get identityReviewChecking;

  /// PAL-92 — the answer to 'Check again' when nothing has changed yet, so the button is never silent.
  ///
  /// In en, this message translates to:
  /// **'Still being checked. We\'ll notify you when it\'s done.'**
  String get identityReviewStill;

  /// Daily liveness — the Settings card's heading. Named for the day it covers, because the whole point is that one check covers every meeting until midnight in Manila.
  ///
  /// In en, this message translates to:
  /// **'Today\'s liveness'**
  String get livenessDailyTitle;

  /// Daily liveness — what the check is and why it is only asked once. Says what the user gets, not which table the server writes.
  ///
  /// In en, this message translates to:
  /// **'A quick selfie, once per day. Every meeting you join today uses that one check.'**
  String get livenessDailyBody;

  /// Daily liveness — the status badge when today's check is still outstanding.
  ///
  /// In en, this message translates to:
  /// **'Required'**
  String get livenessDailyBadgeRequired;

  /// Daily liveness — the status badge once today's check has passed.
  ///
  /// In en, this message translates to:
  /// **'Complete'**
  String get livenessDailyBadgeComplete;

  /// Daily liveness — the status badge while the server is being asked. Not 'Required': an unanswered question is not a refusal, and showing one would ask the user for a check they may already have taken.
  ///
  /// In en, this message translates to:
  /// **'Checking…'**
  String get livenessDailyBadgeChecking;

  /// Daily liveness — shown when the pass exists but the server sent no date with it.
  ///
  /// In en, this message translates to:
  /// **'You\'re verified for today.'**
  String get livenessDailyDone;

  /// Daily liveness — the pass and the calendar day it covers. The date is the server's Asia/Manila day, shown rather than computed: a phone set to another timezone would otherwise draw a different date beside the same pass.
  ///
  /// In en, this message translates to:
  /// **'You\'re verified for {date}.'**
  String livenessDailyDoneOn(Object date);

  /// Daily liveness — the action. Names the day so it does not read as a repeat of onboarding's one-time liveness check.
  ///
  /// In en, this message translates to:
  /// **'Start today\'s check'**
  String get livenessDailyStart;

  /// Daily liveness — the action while the hosted provider is being opened.
  ///
  /// In en, this message translates to:
  /// **'Starting…'**
  String get livenessDailyStarting;

  /// Daily liveness — the provider ran and said no. Distinct from 'not done yet' (FND-6): the user has already tried, and a remedy beats a restatement.
  ///
  /// In en, this message translates to:
  /// **'Today\'s check didn\'t pass. Try again somewhere brighter, with your face fully in frame.'**
  String get livenessDailyRefused;

  /// Daily liveness — confirmation after a pass. Stated as a fact about today, so a user who sees it tomorrow is not misled into thinking they are done.
  ///
  /// In en, this message translates to:
  /// **'Today\'s check is complete.'**
  String get livenessDailyPassed;

  /// Daily liveness — the server refuses to start the check for an unverified account (PRECONDITION_FAILED). Two different requirements with two different remedies, so they get two different sentences.
  ///
  /// In en, this message translates to:
  /// **'Verify your identity first, then take today\'s check.'**
  String get livenessDailyNeedsIdentity;

  /// Daily liveness — the launch prompt's eyebrow, matching the web notice's label.
  ///
  /// In en, this message translates to:
  /// **'Daily liveness'**
  String get livenessPromptEyebrow;

  /// Daily liveness — the launch prompt's heading. Mirrors apps/web's DailyLivenessNotice so a user on both platforms meets the same requirement in the same words.
  ///
  /// In en, this message translates to:
  /// **'Complete today\'s liveness check'**
  String get livenessPromptTitle;

  /// Daily liveness — the launch prompt's body: who it applies to, how often, and what is blocked without it. The consequence is stated up front rather than discovered at a lobby (NPR-2).
  ///
  /// In en, this message translates to:
  /// **'Notaries and principals take a quick selfie once per day. You won\'t be able to join a meeting until today\'s check passes.'**
  String get livenessPromptBody;

  /// Daily liveness — declining the launch prompt. Returns the user to what they were doing rather than trapping them in it (SF-26).
  ///
  /// In en, this message translates to:
  /// **'Remind me later'**
  String get livenessPromptLater;

  /// Daily liveness — what 'Remind me later' does and, just as importantly, what it does not do. Dismissing a notice never dismisses the requirement.
  ///
  /// In en, this message translates to:
  /// **'This hides the reminder for 24 hours. Joining a meeting still needs today\'s check.'**
  String get livenessPromptLaterNote;

  /// Daily liveness — the launch prompt's way to the Settings card, for a user who would rather see the check in context than start it from a dialog.
  ///
  /// In en, this message translates to:
  /// **'Open Settings'**
  String get livenessPromptOpenSettings;

  /// NAV-1 — document status, verbatim from Annex A-2 screen 1. DOC-2 owns the full vocabulary; NAV-1 shows the two the annex draws.
  ///
  /// In en, this message translates to:
  /// **'In Progress'**
  String get statusInProgress;

  /// NAV-1 — document status, verbatim from Annex A-2 screen 1.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get statusCompleted;

  /// NAV-1 — the plain-language sub-line under an in-progress document, verbatim from Annex A-2 screen 1. Says what is happening rather than naming a state machine.
  ///
  /// In en, this message translates to:
  /// **'Waiting for notary'**
  String get statusWaitingForNotary;

  /// DOC-1 / FR-DOC-01 — the add-document heading. Annex A-2 screen 3 says "Upload your document"; "Add" is used because photographing pages is not uploading a file and the screen offers all three routes. Submitted with WN-042.
  ///
  /// In en, this message translates to:
  /// **'Add document'**
  String get docAddTitle;

  /// DOC-1 — puts the choice with the user rather than ranking the routes. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Choose how you\'d like to provide your document. Make sure it\'s clear, complete, and easy to read.'**
  String get docAddIntro;

  /// DOC-1 / FR-DOC-01 — route 1 of three, plainly labelled.
  ///
  /// In en, this message translates to:
  /// **'Take a photo'**
  String get docSourcePhotosTitle;

  /// DOC-1 — says the multi-page capture is guided, so a user with a ten-page deed knows before starting.
  ///
  /// In en, this message translates to:
  /// **'We\'ll guide you page by page'**
  String get docSourcePhotosSubtitle;

  /// DOC-1 / FR-DOC-01 — route 2 of three.
  ///
  /// In en, this message translates to:
  /// **'Choose from files'**
  String get docSourceFileTitle;

  /// Subtitle of the only file route. It read "PDF, Word, or images" while a second tile, "Browse cloud files", sat beside it opening the identical system picker. The tile is gone; this names where the route can reach so the cloud is still advertised, and the accepted types are stated in docLimitsTypesOnly directly below the tiles.
  ///
  /// In en, this message translates to:
  /// **'On this phone, Drive or iCloud'**
  String get docSourceFileSubtitle;

  /// CON-DEV-16 — the Choose from files subtitle on Android, where iCloud is not a source.
  ///
  /// In en, this message translates to:
  /// **'On this phone or Google Drive'**
  String get docSourceFileSubtitleAndroid;

  /// DOC-1 / FR-DOC-03 — heads the accepted types on the facts card, verbatim from the approved reference. The list itself is docFactsFormatsDetail, transcribed from the server rather than from the reference.
  ///
  /// In en, this message translates to:
  /// **'Supported formats'**
  String get docFactsFormatsTitle;

  /// DOC-1 / FR-DOC-03 — what file-buckets.ts actually accepts for the qlegal-documents bucket: application/pdf, .docx, and any image/*. The reference lists PDF, JPG, JPEG, PNG and HEIC, which both omits Word and enumerates image types the server does not distinguish.
  ///
  /// In en, this message translates to:
  /// **'PDF, Office documents (Word, Excel, PowerPoint, OpenDocument, RTF, text), and photos.'**
  String get docFactsFormatsDetail;

  /// DOC-1 / FR-DOC-03 — heads the size limit, verbatim from the approved reference. The row is drawn only where a limit is configured; see UploadConstraints and Annex E open item #8.
  ///
  /// In en, this message translates to:
  /// **'Maximum file size'**
  String get docFactsSizeTitle;

  /// DOC-1 / FR-DOC-03 — the configured limit, never a Developer guess. The reference says 20 MB; the server's effective ceiling on this route is 4 GB, which is the absence of a product limit rather than one (WN-042).
  ///
  /// In en, this message translates to:
  /// **'Up to {limit} per document.'**
  String docFactsSizeDetail(String limit);

  /// DOC-1 — heads the readability guidance on the facts card, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Make sure it\'s clear'**
  String get docFactsClearTitle;

  /// DOC-1 — the readability guidance, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'The document should be complete, in focus, and all information should be visible and readable.'**
  String get docFactsClearDetail;

  /// DOC-1 / FR-DOC-03 — heads the safety line. The reference says "Your privacy matters — files are securely uploaded and encrypted", which is a claim about storage this app cannot verify; what it can say is what the pipeline actually does, which docLimitsTypesOnly already stated.
  ///
  /// In en, this message translates to:
  /// **'Checked before your notary sees it'**
  String get docFactsSafetyTitle;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `docFactsSafetyTitle`. A consultation's file is read by a lawyer, not a notary.
  ///
  /// In en, this message translates to:
  /// **'Checked before your lawyer sees it'**
  String get docFactsSafetyTitleConsultation;

  /// DOC-1 / FR-DOC-03 — the safety line, carried over from docLimitsTypesOnly so the fact survives the card's restructuring.
  ///
  /// In en, this message translates to:
  /// **'We check every file for safety before your notary sees it.'**
  String get docFactsSafetyDetail;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `docFactsSafetyDetail`. A consultation's file is read by a lawyer, not a notary.
  ///
  /// In en, this message translates to:
  /// **'We check every file for safety before your lawyer sees it.'**
  String get docFactsSafetyDetailConsultation;

  /// DOC-1 / FR-DOC-03 — stated BEFORE any upload attempt. No size is named because Annex E open item #8 owns the value and a stated limit is a promise about what will work. See WN-042.
  ///
  /// In en, this message translates to:
  /// **'You can add a PDF, an Office document (Word, Excel, PowerPoint and others), or photos. We\'ll check every file for safety before your notary sees it.'**
  String get docLimitsTypesOnly;

  /// DOC-1 / FR-DOC-03 — used once open item #8 supplies a size.
  ///
  /// In en, this message translates to:
  /// **'You can add a PDF, an Office document (Word, Excel, PowerPoint and others), or photos, up to {limit}. We\'ll check every file for safety before your notary sees it.'**
  String docLimitsWithSize(String limit);

  /// SUP-1 — the help topic for DOC-1's add-document screen. Its own topic rather than the request wizard's, because "how do I add my document?" is the question asked here.
  ///
  /// In en, this message translates to:
  /// **'Adding your document'**
  String get helpTopicAddDocumentTitle;

  /// SUP-1 — answers the three routes, the accepted types, and the retake-one-page reassurance, which is the worry a user photographing a document actually has.
  ///
  /// In en, this message translates to:
  /// **'You can photograph paper pages one at a time, choose a file already on this phone, or pick one from Google Drive or iCloud. We accept PDFs, Office documents (Word, Excel, PowerPoint and others) and photos. If a page comes out blurry you can retake just that page — you won\'t have to start again.'**
  String get helpTopicAddDocumentBody;

  /// DOC-1 / FR-DOC-01 — a chosen route could not run: no camera, a refused permission, or a picker the platform would not open. Names the other routes because one of them will work.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open that just now. Try one of the other ways to add your document.'**
  String get docSourceUnavailable;

  /// DOC-1 / `WN-291` — the pick never answered. Android runs the chooser in another activity, and a result can be lost on the way back — the plugin's pending result dropped when the activity was recreated, or refused as already active. The screen unlocks itself and says so, rather than swallowing every later tap in silence.
  ///
  /// In en, this message translates to:
  /// **'The file chooser closed without giving us anything. Tap to try again.'**
  String get docPickerNoAnswer;

  /// DOC-1 / FR-DOC-03 — shown before any upload. Names what will work rather than what did not (SF-19). Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We can\'t use that kind of file. Try a PDF, an Office document (Word, Excel, PowerPoint and others), or a photo instead.'**
  String get docRejectUnsupported;

  /// DOC-1 / FR-DOC-03 — offers the route that solves it rather than telling the user to find a smaller file they do not have.
  ///
  /// In en, this message translates to:
  /// **'That file is bigger than {limit}. Try photographing the pages instead — we\'ll keep them small for you.'**
  String docRejectTooLarge(String limit);

  /// DOC-1 / FR-DOC-03 — a legacy .doc. The general refusal tells the user to try a Word document, which is what they just did; this names the one action that works.
  ///
  /// In en, this message translates to:
  /// **'That\'s an older Word file (.doc). Open it in Word and choose Save As, then pick Word Document (.docx) or PDF — either will work.'**
  String get docRejectLegacyWord;

  /// DOC-1 / FR-DOC-03 — its own message: a 0-byte scan is not a size problem, and telling the user to find a smaller file sends them to fix the wrong thing.
  ///
  /// In en, this message translates to:
  /// **'That file seems to be empty. Open it to check it saved properly, then try again.'**
  String get docRejectEmpty;

  /// DOC-1 / FR-DOC-02 — the multi-page capture screen. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Review captured pages'**
  String get docCaptureTitle;

  /// DOC-1 — the letterspaced line above the capture heading, verbatim from the approved reference. Rendered in caps by the screen.
  ///
  /// In en, this message translates to:
  /// **'Upload document'**
  String get docCaptureEyebrow;

  /// DOC-1 — the line beneath the capture heading, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Make sure the pages are in the correct order and all information is clear and readable.'**
  String get docCaptureSubtitle;

  /// DOC-1 — the dashed panel beneath the captured pages, verbatim from the approved reference. Distinct from docCaptureAddPage, which is the first-page action on an empty screen.
  ///
  /// In en, this message translates to:
  /// **'Add another page'**
  String get docCaptureAddAnother;

  /// DOC-1 — the line beneath docCaptureAddAnother, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Capture more pages if needed.'**
  String get docCaptureAddAnotherDetail;

  /// DOC-1 — the notice directly above the finishing action, verbatim from the approved reference. Says what the user is agreeing to by continuing.
  ///
  /// In en, this message translates to:
  /// **'Please confirm the pages are in the correct order and all details are clear and readable.'**
  String get docCaptureConfirm;

  /// DOC-1 / FR-DOC-02 — the on-screen page count the criterion requires.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No pages yet} =1{1 page} other{{count} pages}}'**
  String docCapturePageCount(num count);

  /// DOC-1 / FR-DOC-02 — adds the next page.
  ///
  /// In en, this message translates to:
  /// **'Take a photo'**
  String get docCaptureAddPage;

  /// DOC-1 / FR-DOC-02 — per-page retake. The page keeps its position, so retaking page 3 of a deed does not reorder the document.
  ///
  /// In en, this message translates to:
  /// **'Retake'**
  String get docCaptureRetake;

  /// MUL-3 — the request wizard's document step once at least one document is attached; a request now carries several.
  ///
  /// In en, this message translates to:
  /// **'Your documents'**
  String get reqDocumentsTitle;

  /// MUL-3 — adds a further document to the request. Adding used to replace the one attached ('Choose a different document').
  ///
  /// In en, this message translates to:
  /// **'Add another document'**
  String get reqDocumentAddAnother;

  /// MUL-3 — on each attached document's card; opens Rename, Move up, Move down and Remove. Read together with the document's name by a screen reader.
  ///
  /// In en, this message translates to:
  /// **'Change'**
  String get reqDocumentChange;

  /// MUL-3 — renames an attached document; the name is what the notary sees.
  ///
  /// In en, this message translates to:
  /// **'Rename'**
  String get reqDocumentRename;

  /// MUL-3 — the rename dialog's title.
  ///
  /// In en, this message translates to:
  /// **'Name this document'**
  String get reqDocumentRenamePrompt;

  /// MUL-3 — moves an attached document one place earlier in the request.
  ///
  /// In en, this message translates to:
  /// **'Move up'**
  String get reqDocumentMoveUp;

  /// MUL-3 — moves an attached document one place later in the request.
  ///
  /// In en, this message translates to:
  /// **'Move down'**
  String get reqDocumentMoveDown;

  /// MUL-3 — detaches a document from the request before it is sent. Names the verb and its object (SF-24).
  ///
  /// In en, this message translates to:
  /// **'Remove document'**
  String get reqDocumentRemove;

  /// MUL-3 — announced to a screen reader after a document is removed.
  ///
  /// In en, this message translates to:
  /// **'{title} removed'**
  String reqDocumentRemoved(String title);

  /// MUL-3 — why Add another document is unavailable; the contract allows 1 to 20 stored files per request.
  ///
  /// In en, this message translates to:
  /// **'This request already carries {max} files, the most one request can hold.'**
  String reqDocumentLimitReached(int max);

  /// MUL-3 — confirms a new name for an attached document.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get reqDocumentRenameSave;

  /// MUL-3 — the review step's label when the request carries more than one document.
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get reqReviewDocuments;

  /// MUL-2 AC3 / MUL-3 — the review step's fee line for a notarisation that books more than one document, before any notary has quoted. The count is the number of documents the server will create, one per stored file, so it is the number of fees the quote will carry. Only shown for two or more.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, other{This books {count} documents, and your notary sets a fee for each. You\'ll see each fee and the total before you pay.}}'**
  String reqReviewFeeBooks(num count);

  /// MUL-2 AC3 — beside a document's name on the review step when it is sent as several files, each of which the server books as its own document with its own fee. Only shown for two or more.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, other{{count} files, each booked separately}}'**
  String reqReviewDocumentFiles(num count);

  /// DOC-1 / FR-DOC-02 — removes one page.
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get docCaptureRemove;

  /// DOC-1 / FR-DOC-02 / SF-14 — reordering by tap. Named for what it does to the document rather than for the direction it moves on screen.
  ///
  /// In en, this message translates to:
  /// **'Move earlier'**
  String get docCaptureMoveUp;

  /// DOC-1 / FR-DOC-02 / SF-14 — the simple-tap equivalent of a drag, which a user with a tremor cannot complete.
  ///
  /// In en, this message translates to:
  /// **'Move later'**
  String get docCaptureMoveDown;

  /// DOC-1 / FR-DOC-02 — each page announces its place, so a screen-reader user reordering pages can hear where they are.
  ///
  /// In en, this message translates to:
  /// **'Page {position} of {total}'**
  String docCapturePageLabel(num position, num total);

  /// DOC-1 / FR-GEN-09 — never a blank screen. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'No pages yet. Take a photo of the first page and we\'ll go from there.'**
  String get docCaptureEmpty;

  /// DOC-1 — finishes the capture.
  ///
  /// In en, this message translates to:
  /// **'Use these pages'**
  String get docCaptureDone;

  /// Names the photographed document before it is sent. A capture has no filename of its own — the camera's temporary name reached the request as its title — so the user gives it one here.
  ///
  /// In en, this message translates to:
  /// **'Document name'**
  String get docCaptureNameLabel;

  /// Example content for the document name. Supplementary to the label, never a replacement for it.
  ///
  /// In en, this message translates to:
  /// **'Deed of Sale'**
  String get docCaptureNameHint;

  /// Why the name is asked for, said before there is anything to correct.
  ///
  /// In en, this message translates to:
  /// **'This is what the notary sees. Change it to something you\'ll recognise.'**
  String get docCaptureNameHelper;

  /// The name a capture carries until the user changes it. Prefilled rather than required: a blank field blocking the one action on the screen is worse than a plain name the user can edit.
  ///
  /// In en, this message translates to:
  /// **'Scanned document'**
  String get docCaptureNameDefault;

  /// SF-08 — why the name field is held while the pages send. Its own sentence rather than the action's: two identical lines on one screen read as one line drawn twice.
  ///
  /// In en, this message translates to:
  /// **'The name is on its way up with the first page, so it can\'t be changed now.'**
  String get docCaptureNameLocked;

  /// Announced on the finishing action while the pages upload (SF-30). A spinner alone says nothing about what is happening.
  ///
  /// In en, this message translates to:
  /// **'Sending your pages…'**
  String get docCaptureSending;

  /// DOC-1 — the capture provider is held with ONB-8's (INT-03, R-04). Says what is true rather than drawing a shutter that does nothing.
  ///
  /// In en, this message translates to:
  /// **'The camera isn\'t switched on in the app yet'**
  String get docCaptureUnavailable;

  /// DOC-1 / FR-DOC-04 — queue state in words, not a spinner alone (SF-07).
  ///
  /// In en, this message translates to:
  /// **'Waiting to send'**
  String get docUploadQueuedLabel;

  /// DOC-1 / FR-DOC-04 — real progress, not an indeterminate bar.
  ///
  /// In en, this message translates to:
  /// **'Sending — {percent}%'**
  String docUploadSendingLabel(num percent);

  /// DOC-1 / FR-DOC-04 / NFR-OFF-02 — an offline pause is NOT an error. It says the app will handle it, so the user does not go looking for a button.
  ///
  /// In en, this message translates to:
  /// **'Paused — we\'ll carry on when you\'re back online'**
  String get docUploadWaitingLabel;

  /// CON-21 step 1 — the upload card when the server refused the assembled document as too large (HTTP 413). Replaces 'That didn't send', which came with a Try again that could never work.
  ///
  /// In en, this message translates to:
  /// **'Too large to send'**
  String get docUploadRefusedTooLarge;

  /// CON-21 step 1 — the refusal when the server rejects one document as over its per-file limit (SIGNABLE_DOCUMENT_MAX_BYTES, after its own compression). No number: the limit is the server's, applied after compressing, so the phone cannot state it truthfully. The remedy matches the server's own message.
  ///
  /// In en, this message translates to:
  /// **'This document is too large to send. Compress the PDF, or split it into separate documents, then add it again.'**
  String get docRejectTooLargeServer;

  /// DOC-1 / FR-DOC-04 — a genuine failure, paired with the one-tap retry the criterion requires.
  ///
  /// In en, this message translates to:
  /// **'That didn\'t send'**
  String get docUploadFailedLabel;

  /// DOC-1 / FR-DOC-04 — the one tap. Offered only for a real failure, never during an offline pause.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get docUploadRetry;

  /// DOC-1 / FR-DOC-04 — done.
  ///
  /// In en, this message translates to:
  /// **'Sent'**
  String get docUploadCompletedLabel;

  /// DOC-1 / FR-DOC-04 — shown while the upload route cannot resume. Saying so beats a progress bar that appears to continue and does not: the user watching it restart would otherwise think it was stuck. Removed when a resumable endpoint lands. See WN-042.
  ///
  /// In en, this message translates to:
  /// **'If the connection drops we\'ll start this file again from the beginning — we can\'t pick up part-way yet.'**
  String get docUploadRestartsWarning;

  /// DOC-1 / FR-DOC-04 AC 4 — a multi-page capture is never restarted, and the user is told so at the moment they would fear otherwise.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{Your page is saved and won\'t need retaking.} other{Your {count} pages are saved and won\'t need retaking.}}'**
  String docUploadPagesKept(num count);

  /// WN-222 — the type the document was STORED as, shown on the upload card once it is sent. A Word document converted server-side reads PDF here, which is how the user sees the conversion worked. Same word as docSourceFileSubtitle and docLimitsTypesOnly already use.
  ///
  /// In en, this message translates to:
  /// **'PDF'**
  String get docTypePdf;

  /// WN-222 — the stored type when a .docx was kept as a .docx: the converter was not configured, or it failed and the original was stored. Worded exactly as docLimitsTypesOnly and docRejectUnsupported already word it.
  ///
  /// In en, this message translates to:
  /// **'Word document'**
  String get docTypeWord;

  /// WN-222 — the stored type for any image/*. "Photo" rather than "Image" because that is the word the add-document screen, the help topic and the rejection copy all use for the same file.
  ///
  /// In en, this message translates to:
  /// **'Photo'**
  String get docTypePhoto;

  /// DOC-2 — the list heading. Annex A-2 says "My documents"; see navDocuments and DES-36. The two tabs under it name the product, so the heading stays the container word rather than repeating the open tab one size larger.
  ///
  /// In en, this message translates to:
  /// **'My requests'**
  String get docListTitle;

  /// MUL-5 — heading of the sheet that opens when a Requests row carries more than one document. Always two or more.
  ///
  /// In en, this message translates to:
  /// **'This request has {count} documents'**
  String docAppointmentDocumentsTitle(int count);

  /// MUL-5 — under the heading; each document then opens its own preview, sealed copy and password.
  ///
  /// In en, this message translates to:
  /// **'Choose one to read or download.'**
  String get docAppointmentDocumentsBody;

  /// DOC-2 / FR-DOC-09 — the search field label. It searches the open tab, which may be consultations (`WN-287`).
  ///
  /// In en, this message translates to:
  /// **'Search requests'**
  String get docListSearchHint;

  /// DOC-2 — the line beneath the list heading, verbatim from the approved reference. Drawn for an account that has only notarisations; see docListSubtitleWithConsultations for the other case.
  ///
  /// In en, this message translates to:
  /// **'Manage your notarization requests in one place.'**
  String get docListSubtitle;

  /// DOC-2 / `WN-284` — the same line for an account that also has consultations, which the reference's wording excludes. Swapped rather than replaced: a client who has never booked a consultation should not be told this screen manages one.
  ///
  /// In en, this message translates to:
  /// **'Manage your notarizations and consultations in one place.'**
  String get docListSubtitleWithConsultations;

  /// DOC-2 — the first chip in the status filter row, which clears the filter and shows every document. Deliberately one word: it sits beside status names the Copy Deck already approved (docStatus*), and the row reads as a set.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get docListFilterAll;

  /// DOC-2 — how many rows a chip or a tab would show, spoken rather than drawn: "Cancelled, 3 of them". Not "3 documents": under the Consultations tab the rows are bookings, and some carry no document (`WN-287`).
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 of them} other{{count} of them}}'**
  String docListFilterCount(num count);

  /// DOC-2 — the live-region line announced when a status filter is applied, so a screen-reader user learns the list changed under them. {status} is a docStatus* label, {count} is docListFilterCount.
  ///
  /// In en, this message translates to:
  /// **'Showing {status}. {count}.'**
  String docListFilterSelected(String status, String count);

  /// DOC-2 — section heading, verbatim from Annex A-2 screen 10.
  ///
  /// In en, this message translates to:
  /// **'In Progress'**
  String get docListSectionInProgress;

  /// DOC-2 — section heading. Annex A-2 screen 10 says Completed; this section also holds cancelled and expired documents, and calling those completed tells the user their notarisation went through when it did not. Recorded as a deviation in docs/governance/decisions/DES-34-finished-section.md (WN-188).
  ///
  /// In en, this message translates to:
  /// **'Finished'**
  String get docListSectionCompleted;

  /// DOC-2 — the document's reference, verbatim from Annex A-2 screen 10. Shown because it is what a support agent will ask for.
  ///
  /// In en, this message translates to:
  /// **'Ref No. {reference}'**
  String docListReference(String reference);

  /// DOC-2 / FR-DOC-05 — a file that has not cleared scanning. Reassuring, never an error, and the safe fallback for any state this build does not recognise. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Being checked'**
  String get docStatusBeingChecked;

  /// DOC-2 / FR-DOC-05 — says why the wait exists and that it is short, so the user does not read a pause as a problem.
  ///
  /// In en, this message translates to:
  /// **'We check every file for safety. This usually takes a moment.'**
  String get docStatusBeingCheckedDetail;

  /// DOC-2 — a scan-rejected file. Non-alarming by construction: 'infected' is a word that frightens someone who does not know what it means, and a malformed scan is not the user's fault. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Needs another copy'**
  String get docStatusNeedsAnotherCopy;

  /// DOC-2 — the approved non-alarming explanation, paired with one-tap support. Names the fix first.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open this file safely. Adding it again usually fixes it — or we can help.'**
  String get docStatusNeedsAnotherCopyDetail;

  /// CON-6 — heads the block on a consultation quote that states what was bought: how long and when.
  ///
  /// In en, this message translates to:
  /// **'Your consultation'**
  String get reqQuoteConsultationTitle;

  /// CON-6 — the quoted consultation length (quoteDurationMinutes). {length} is a whole phrase from ConsultationDuration.labelOf, e.g. "1 hour".
  ///
  /// In en, this message translates to:
  /// **'Length: {length}'**
  String reqQuoteConsultationLength(String length);

  /// CON-6 — the quote fixes a time (quoteScheduledAt). {time} is a full date and time.
  ///
  /// In en, this message translates to:
  /// **'Booked for {time}'**
  String reqQuoteConsultationBookedFor(String time);

  /// CON-6 — no fixed time and no offered times: the server books it at the moment of acceptance (resolveInstantQuoteScheduledAt).
  ///
  /// In en, this message translates to:
  /// **'No set time. Your lawyer can start the consultation as soon as you have paid.'**
  String get reqQuoteConsultationInstant;

  /// CON-6 — the lawyer offered times; the client must pick one before accepting (resolveAcceptedQuoteSlot).
  ///
  /// In en, this message translates to:
  /// **'Choose one of the times your lawyer offered, below.'**
  String get reqQuoteConsultationPickTime;

  /// CON-6 — reqQuoteSlotsIntro for a consultation, where the person quoting is a lawyer, not a notary.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer is free at these times. Pick the one that suits you.'**
  String get reqQuoteSlotsIntroConsultation;

  /// CON-6 — reqQuoteNotesTitle for a consultation.
  ///
  /// In en, this message translates to:
  /// **'From your lawyer'**
  String get reqQuoteNotesTitleConsultation;

  /// CON-6 — the fee card's heading on a consultation, where "Notarial fees" would be wrong.
  ///
  /// In en, this message translates to:
  /// **'Fees'**
  String get reqQuoteFeesTitleConsultation;

  /// REQ-2 — the notary offered specific times with the quote. Accepting requires one of them; the server refuses any other value.
  ///
  /// In en, this message translates to:
  /// **'Choose a time'**
  String get reqQuoteSlotsTitle;

  /// REQ-2 — says the list is the notary's availability, not a general calendar.
  ///
  /// In en, this message translates to:
  /// **'Your notary is free at these times. Pick the one that suits you.'**
  String get reqQuoteSlotsIntro;

  /// REQ-2 / SF-08 — why Accept is unavailable until a time is chosen. Refused here rather than by the server, which answers a validation error the user cannot act on (WN-076).
  ///
  /// In en, this message translates to:
  /// **'Choose one of the times above first.'**
  String get reqQuoteSlotRequired;

  /// REQ-2 — the note the ENP sent with the quote (quoteNotes).
  ///
  /// In en, this message translates to:
  /// **'From your notary'**
  String get reqQuoteNotesTitle;

  /// SHIP-15 — heading above the address the notary gave for an in-person session (quoteMeetingAddress). Same word as the web.
  ///
  /// In en, this message translates to:
  /// **'Meeting address'**
  String get reqQuoteMeetingAddressTitle;

  /// SHIP-17 — heading above who signs a hybrid session and how each person appears. Same words as the web.
  ///
  /// In en, this message translates to:
  /// **'Signing setup'**
  String get reqQuoteHybridTitle;

  /// SHIP-17 — help under the signing setup heading on a hybrid quote. Same words as the web.
  ///
  /// In en, this message translates to:
  /// **'Check who signs and how each person appears before you pay. Your notary set this up.'**
  String get reqQuoteHybridHelp;

  /// SHIP-17 — one signer in the read-only hybrid setup on the client's quote: their role, then their email.
  ///
  /// In en, this message translates to:
  /// **'{role} · {email}'**
  String reqQuoteHybridPerson(String role, String email);

  /// SHIP-17 — how a hybrid session's participant appears (appearanceMode in_person).
  ///
  /// In en, this message translates to:
  /// **'Appears in person'**
  String get reqQuoteHybridInPerson;

  /// SHIP-17 — how a hybrid session's participant appears (appearanceMode remote).
  ///
  /// In en, this message translates to:
  /// **'Appears on video'**
  String get reqQuoteHybridRemote;

  /// SHIP-17 — the client's tick that confirms a hybrid session's signing setup. Same words as the web.
  ///
  /// In en, this message translates to:
  /// **'I confirm the signing setup'**
  String get reqQuoteHybridConfirm;

  /// SHIP-17 — why accept and pay are off on a hybrid quote until the setup is ticked. The server's own sentence (assertHybridSetupConfirmed).
  ///
  /// In en, this message translates to:
  /// **'Confirm your signing setup before accepting or paying the quote.'**
  String get reqQuoteHybridConfirmFirst;

  /// REQ-2 — the primary action for a priced quote. Names the amount, because a button that says only Pay asks for agreement to a number the user has to remember.
  ///
  /// In en, this message translates to:
  /// **'Pay {amount} and accept'**
  String reqQuotePayAction(Object amount);

  /// REQ-2 — the checkout runs on the provider's own page, in the browser, so the user is told where they are going before they get there.
  ///
  /// In en, this message translates to:
  /// **'Opening a secure payment page…'**
  String get reqQuotePayOpening;

  /// REQ-2 / SF-30 — the check-payment control while the server is being asked. A busy control announces what it is doing rather than going quiet (WN-243).
  ///
  /// In en, this message translates to:
  /// **'Checking your payment…'**
  String get reqQuotePayChecking;

  /// REQ-2 / QA-PAY-1 / SF-30 — the pay control while the real charge is still being read. The figure on screen is the notary's until this finishes, so the control works rather than disables (WN-243).
  ///
  /// In en, this message translates to:
  /// **'Checking the final amount…'**
  String get reqQuoteReadingAmount;

  /// REQ-2 — payment happens on the provider's page, so nothing tells the app when it completes. Returning from the browser is evidence of leaving it, not of paying.
  ///
  /// In en, this message translates to:
  /// **'Finished paying? Tap below and we\'ll check.'**
  String get reqQuotePayReturned;

  /// REQ-2 — asks the server whether the payment landed. Never assumed from the user's word alone; the server is asked.
  ///
  /// In en, this message translates to:
  /// **'I\'ve paid — check now'**
  String get reqQuotePayCheck;

  /// REQ-2 — the payment has not landed. Not an error: a provider can take a few seconds, and calling it a failure would tell the user something untrue.
  ///
  /// In en, this message translates to:
  /// **'We can\'t see your payment yet. If you\'ve just paid, give it a moment and check again.'**
  String get reqQuotePayNotYet;

  /// REQ-2 — the browser refused to open the checkout. Offers a retry and a human, rather than leaving the user at a dead end.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open the payment page. Please try again, or ask us for help.'**
  String get reqQuotePayCouldNotOpen;

  /// REQ-2 / WN-089 — a priced quote cannot be accepted until it is paid, and payment is not built here yet. Says so plainly and names two ways forward rather than offering a control that cannot finish (WN-185).
  ///
  /// In en, this message translates to:
  /// **'This price has to be paid before your notary can start. Paying isn\'t in this version of the app yet — you can accept it on the NotarioPH website, or ask us and we\'ll help.'**
  String get reqQuotePaymentNotInApp;

  /// REQ-2 / SF-08 — why Accept is unavailable once the price has been accepted. A disabled control must say why, and 'because you already did' is the answer (WN-184).
  ///
  /// In en, this message translates to:
  /// **'You\'ve already accepted this price.'**
  String get reqQuoteAcceptedAlready;

  /// REQ-2 / SF-30 — the accept control while the server is confirming. Names the act, not the mechanism (WN-243).
  ///
  /// In en, this message translates to:
  /// **'Confirming your booking…'**
  String get reqQuoteAcceptWorking;

  /// REQ-2 — what happens next for a remote or hybrid session, matching the web client's wording.
  ///
  /// In en, this message translates to:
  /// **'Accepted. Your online meeting will be ready at the time you chose — we\'ll tell you when to join.'**
  String get reqQuoteAcceptedVideo;

  /// PAL-82 — after accepting a consultation quote. The lawyer set the time, so it never says the client chose it. {time} is a full date and time.
  ///
  /// In en, this message translates to:
  /// **'Accepted. Your consultation is booked for {time}. We\'ll tell you when your lawyer opens the room.'**
  String reqQuoteAcceptedConsultation(String time);

  /// PAL-82 — after accepting a consultation quote that fixes no time (an instant booking).
  ///
  /// In en, this message translates to:
  /// **'Accepted. We\'ll tell you when your lawyer opens the room.'**
  String get reqQuoteAcceptedConsultationNoTime;

  /// REQ-2 — what happens next for an in-person session. The two outcomes are genuinely different and one sentence cannot cover both.
  ///
  /// In en, this message translates to:
  /// **'Accepted. Please visit your notary at the agreed time to sign in person.'**
  String get reqQuoteAcceptedInPerson;

  /// Quote screen: shown instead of any payment method when the total due is zero.
  ///
  /// In en, this message translates to:
  /// **'Nothing is due for this request.'**
  String get reqQuoteNothingDue;

  /// Quote screen (notarisation): the time the notary fixed or the client picked. {time} is a full date and time in Asia/Manila.
  ///
  /// In en, this message translates to:
  /// **'Scheduled for {time}'**
  String reqQuoteWhenLine(String time);

  /// After accepting a remote or hybrid notarisation quote whose time is known. {time} is a full date and time.
  ///
  /// In en, this message translates to:
  /// **'Accepted. Your online meeting is set for {time}. We\'ll tell you when to join.'**
  String reqQuoteAcceptedVideoAt(String time);

  /// After accepting an in-person notarisation quote whose time is known. {time} is a full date and time. The place is not part of the quote the app receives, so it is not named.
  ///
  /// In en, this message translates to:
  /// **'Accepted. Please visit your notary on {time} to sign in person.'**
  String reqQuoteAcceptedInPersonAt(String time);

  /// REQ-2 — declining an ENP quote on a pooled request. A question, because it is a decision and not a confirmation of something already begun.
  ///
  /// In en, this message translates to:
  /// **'Decline this quote?'**
  String get reqQuoteDeclineTitle;

  /// REQ-2 / SF-24 — the consequence stated before the action. Declining a quote costs nothing, unlike cancelling a booked appointment, and says the document is not lost.
  ///
  /// In en, this message translates to:
  /// **'Your notary will be told and this request will close. Nothing is charged, and you can send the document again to another notary.'**
  String get reqQuoteDeclineConsequence;

  /// FLOW-2 — on the add-document step of a notarization request. The server refuses a pre-signed jurat; web says the same at upload.
  ///
  /// In en, this message translates to:
  /// **'If your document is a jurat (a sworn statement), upload it unsigned. You sign it during the session with your notary.'**
  String get reqDocumentJuratUnsigned;

  /// FLOW-2 — under the signing mode of a jurat line in the ENP quote sheet, where Pre-signed is disabled.
  ///
  /// In en, this message translates to:
  /// **'A jurat is signed during the session, so it cannot be pre-signed.'**
  String get enpQuoteJuratLiveOnly;

  /// FLOW-3 — heading of the countdown card on a priced quote; the server cancels it 30 minutes after it is sent if unpaid.
  ///
  /// In en, this message translates to:
  /// **'Time left to pay'**
  String get reqQuoteTimeLeft;

  /// FLOW-3 — under the countdown: what happens when it runs out.
  ///
  /// In en, this message translates to:
  /// **'If it is not paid in time, the quote is cancelled and your notary is told.'**
  String get reqQuoteTimeLeftBody;

  /// FLOW-3 — what a screen reader says for the countdown card, in words, instead of the ticking m:ss.
  ///
  /// In en, this message translates to:
  /// **'{minutes, plural, =1{Less than a minute left to pay this quote.} other{About {minutes} minutes left to pay this quote.}}'**
  String reqQuoteTimeLeftSpoken(int minutes);

  /// FLOW-3 — what a screen reader says for the countdown card when an hour or more is left.
  ///
  /// In en, this message translates to:
  /// **'{hours, plural, =1{About an hour left to pay this quote.} other{About {hours} hours left to pay this quote.}}'**
  String reqQuoteTimeLeftSpokenHours(int hours);

  /// FLOW-3 — the countdown card once time has run out.
  ///
  /// In en, this message translates to:
  /// **'This quote has expired'**
  String get reqQuoteExpiredTitle;

  /// FLOW-3 — under the expired title: why, and where the request now is.
  ///
  /// In en, this message translates to:
  /// **'It was not paid in time, so it was cancelled. You can find the request in Requests.'**
  String get reqQuoteExpiredBody;

  /// FLOW-3 — said when the time runs out on the quote or pay screen, or when Accept, Pay or Submit proof is refused after the deadline; the screen then returns to the request.
  ///
  /// In en, this message translates to:
  /// **'This quote expired before it was paid, so it was cancelled.'**
  String get reqQuoteExpired;

  /// FLOW-6 — on a priced quote and on the pay screen when the notary gave a secretary contact; web's quote notice says the same.
  ///
  /// In en, this message translates to:
  /// **'After you pay, contact your notary\'s secretary at {contact}, or message your notary, to confirm your booking.'**
  String reqQuoteSecretaryContact(String contact);

  /// FLOW-6 — ENP quote sheet: shown to the client as who to contact after paying. Only when the quote has a fee.
  ///
  /// In en, this message translates to:
  /// **'Secretary name (optional)'**
  String get enpQuoteSecretaryName;

  /// FLOW-6 — ENP quote sheet: the secretary's number for the client. Only when the quote has a fee.
  ///
  /// In en, this message translates to:
  /// **'Secretary phone (optional)'**
  String get enpQuoteSecretaryPhone;

  /// FLOW-5 — per document on the add-document step; sent as purposeOfNotarization and written to the notarial register. Required, as on web.
  ///
  /// In en, this message translates to:
  /// **'Purpose of notarization'**
  String get reqDocumentPurposeLabel;

  /// FLOW-5 — placeholder in the purpose field (web's wording).
  ///
  /// In en, this message translates to:
  /// **'Why do you need this notarized?'**
  String get reqDocumentPurposeHint;

  /// FLOW-5 — under the purpose field (web's wording).
  ///
  /// In en, this message translates to:
  /// **'A short reason is enough, like a bank requirement or a property transfer.'**
  String get reqDocumentPurposeHelper;

  /// FLOW-5 — why Continue is held on the document step when a document has no purpose.
  ///
  /// In en, this message translates to:
  /// **'Add the purpose of each document to continue.'**
  String get reqDocumentPurposeNeeded;

  /// FLOW-5 — under a document in the ENP quote sheet: the client's purpose of notarization.
  ///
  /// In en, this message translates to:
  /// **'Purpose: {purpose}'**
  String enpQuotePurpose(String purpose);

  /// FLOW-8 — under the eDST stamps: the DST amount the notary typed, which the fee must cover. Replaces the fixed ₱30-per-stamp line.
  ///
  /// In en, this message translates to:
  /// **'Includes ₱{amount} DST in the notarial fee.'**
  String enpQuoteIncludesDst(int amount);

  /// FLOW-8 — with stamps attached: what was paid for them, in whole pesos.
  ///
  /// In en, this message translates to:
  /// **'eDST amount paid (₱)'**
  String get enpQuoteEdstAmountLabel;

  /// FLOW-8 — the server's wording when stamps are attached without an amount.
  ///
  /// In en, this message translates to:
  /// **'Enter the eDST amount paid.'**
  String get enpQuoteEdstAmountNeeded;

  /// FLOW-8 — the BIR ATC code for the stamps; letters and numbers, up to 16.
  ///
  /// In en, this message translates to:
  /// **'eDST ATC code'**
  String get enpQuoteEdstAtcLabel;

  /// FLOW-8 — the server's wording when stamps are attached without an ATC code.
  ///
  /// In en, this message translates to:
  /// **'Enter the eDST ATC code.'**
  String get enpQuoteEdstAtcNeeded;

  /// FLOW-9 — after the first identity check, before the terms: the name read from the ID, to confirm or correct.
  ///
  /// In en, this message translates to:
  /// **'Confirm your name'**
  String get kycNameTitle;

  /// FLOW-9 — why the name is asked for and what it is used for.
  ///
  /// In en, this message translates to:
  /// **'This is the name we read from your ID. Correct anything that\'s wrong: it\'s the name on your notarized documents.'**
  String get kycNameBody;

  /// FLOW-9 — the ID's name is still being read (OCR), so there is nothing to confirm yet.
  ///
  /// In en, this message translates to:
  /// **'Reading your ID'**
  String get kycNameReadingTitle;

  /// FLOW-9 — while OCR is still working.
  ///
  /// In en, this message translates to:
  /// **'We\'re reading the name on your ID. This usually takes a moment.'**
  String get kycNameReadingBody;

  /// FLOW-9 — re-reads the profile to see whether the ID's name is ready.
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get kycNameCheckAgain;

  /// FLOW-9 — name confirmation field.
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get kycNameFirstLabel;

  /// FLOW-9 — name confirmation field.
  ///
  /// In en, this message translates to:
  /// **'Middle name (optional)'**
  String get kycNameMiddleLabel;

  /// FLOW-9 — name confirmation field.
  ///
  /// In en, this message translates to:
  /// **'Last name'**
  String get kycNameLastLabel;

  /// FLOW-9 — the first name is required.
  ///
  /// In en, this message translates to:
  /// **'Enter your first name.'**
  String get kycNameFirstNeeded;

  /// FLOW-9 — the last name is required.
  ///
  /// In en, this message translates to:
  /// **'Enter your last name.'**
  String get kycNameLastNeeded;

  /// FLOW-9 — saves the name and goes on to the terms step.
  ///
  /// In en, this message translates to:
  /// **'This is my name'**
  String get kycNameConfirm;

  /// FLOW-1 — the screen before the request wizard when the profile has no Philippine mobile number; the server refuses a client's request without one.
  ///
  /// In en, this message translates to:
  /// **'Add your mobile number'**
  String get reqPhoneTitle;

  /// FLOW-1 — why the number is asked for, and where it goes.
  ///
  /// In en, this message translates to:
  /// **'We need a Philippine mobile number before you send a request. It is saved to your profile.'**
  String get reqPhoneBody;

  /// FLOW-1 — the field's label.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get reqPhoneLabel;

  /// FLOW-1 — example in the empty field: a Philippine mobile number in local form.
  ///
  /// In en, this message translates to:
  /// **'0917 123 4567'**
  String get reqPhoneHint;

  /// FLOW-1 — Save pressed with the field empty.
  ///
  /// In en, this message translates to:
  /// **'Enter your mobile number.'**
  String get reqPhoneRequired;

  /// FLOW-1 — the number fails the server's rule (09XXXXXXXXX, 639XXXXXXXXX or +639XXXXXXXXX).
  ///
  /// In en, this message translates to:
  /// **'Enter a Philippine mobile number, like 0917 123 4567 or +63 917 123 4567.'**
  String get reqPhoneInvalid;

  /// FLOW-1 — saves the number to the profile, then opens the request wizard.
  ///
  /// In en, this message translates to:
  /// **'Save and continue'**
  String get reqPhoneSave;

  /// MQA-4 — the consequence before declining a quote on a request the client started: the server returns it to the open pool for other notaries rather than closing it.
  ///
  /// In en, this message translates to:
  /// **'Your notary will be told, and your request goes back to the open list so another notary can quote it. Nothing is charged.'**
  String get reqQuoteDeclineConsequenceToPool;

  /// MQA-4 — the confirm button of 'Decline this quote?'. Was 'Yes, cancel it', which sat beside a 'Cancel' that keeps the quote.
  ///
  /// In en, this message translates to:
  /// **'Decline quote'**
  String get reqQuoteDeclineConfirm;

  /// REQ-2 — the decline reason the contract requires. Asked as optional because a user who simply does not want the price should not be made to justify it.
  ///
  /// In en, this message translates to:
  /// **'Anything you\'d like your notary to know? (optional)'**
  String get reqQuoteDeclineReasonPrompt;

  /// REQ-2 — sent when the user leaves the reason blank. The contract requires a non-empty reason; this states the fact without inventing a sentiment the user did not express.
  ///
  /// In en, this message translates to:
  /// **'The client declined the quote.'**
  String get reqQuoteDeclineDefaultReason;

  /// REQ-2 — confirmation after declining.
  ///
  /// In en, this message translates to:
  /// **'Your notary has been told.'**
  String get reqQuoteDeclineDone;

  /// DOC-2 — the notary has answered with a price and the user must decide. Its own status because "waiting for a notary" is the opposite of true once a quote exists.
  ///
  /// In en, this message translates to:
  /// **'Your quote is ready'**
  String get docStatusQuoteReady;

  /// DOC-2 — says what the user will find and, before they tap, that opening it costs nothing.
  ///
  /// In en, this message translates to:
  /// **'Your notary has sent a price. Open it to accept or decline — nothing is charged until you agree.'**
  String get docStatusQuoteReadyDetail;

  /// DOC-2 — the notarial session is running and the user is not in it. **An instruction, not a state.** This read "Your notary is waiting", which is true but sits one word away from "Waiting for notary" on the very same list — and those two mean opposite things: one says do nothing, this one says act. Told apart by word order alone, on a label people glance at, they were mistaken for each other. Opening with a verb cannot be read as passive. Who is waiting, and why it is urgent, moves to the detail line beneath (WN-190 named who waits for whom; this keeps that and stops it being skimmed as the opposite).
  ///
  /// In en, this message translates to:
  /// **'Join now'**
  String get docStatusSessionLive;

  /// DOC-2 — carries what the label no longer has room for: who is waiting, and that the tap joins them. "Waiting for you" rather than "has started" because a session someone is sitting in is a stronger reason to move than a status change.
  ///
  /// In en, this message translates to:
  /// **'Your notary is waiting for you. Tap to join.'**
  String get docStatusSessionLiveDetail;

  /// DOC-2 / FR-DOC-06 — verbatim from Annex A-2 screen 10. One phrase for the server's pending and confirmed. It no longer covers quote_sent or in_session: both hand the decision back to the user, and telling them to wait for something waiting for them is the WN-179 / WN-190 mistake.
  ///
  /// In en, this message translates to:
  /// **'Waiting for notary'**
  String get docStatusWaitingForNotary;

  /// DOC-2 — verbatim from Annex A-2's tracking screen. Releases the user from watching the list.
  ///
  /// In en, this message translates to:
  /// **'We\'ll notify you once a notary is ready.'**
  String get docStatusWaitingForNotaryDetail;

  /// DOC-2 / FR-DOC-06 — named in the user story. Covers pending_signatures and partially_signed.
  ///
  /// In en, this message translates to:
  /// **'Ready to sign'**
  String get docStatusReadyToSign;

  /// DOC-2 / FR-DOC-06 — the pending-invitation status, verbatim from the criterion.
  ///
  /// In en, this message translates to:
  /// **'You are invited to sign'**
  String get docStatusInvitedToSign;

  /// DOC-2 / FR-DOC-06 — named in the user story.
  ///
  /// In en, this message translates to:
  /// **'Notarized'**
  String get docStatusNotarized;

  /// DOC-2 — an expired document. Says what it means for the user rather than naming the state; 'Expired' reads as a reprimand for having been slow.
  ///
  /// In en, this message translates to:
  /// **'No longer available'**
  String get docStatusExpired;

  /// CON-15 — a consultation appointment that is pending or confirmed. Replaces 'Waiting for notary': a consultation is with a lawyer, and it is booked.
  ///
  /// In en, this message translates to:
  /// **'Consultation booked'**
  String get docStatusConsultationBooked;

  /// CON-15 — an ended consultation. Never 'Notarized': no notarial act happened, and the row must not say one did.
  ///
  /// In en, this message translates to:
  /// **'Consultation complete'**
  String get docStatusConsultationComplete;

  /// CON-15 — a consultation still in the open pool, nobody has taken it yet. The consultation form of docStatusWaitingForNotary.
  ///
  /// In en, this message translates to:
  /// **'Waiting for a lawyer'**
  String get docStatusWaitingForLawyer;

  /// CON-15 — second line under docStatusWaitingForLawyer; the consultation form of docStatusWaitingForNotaryDetail.
  ///
  /// In en, this message translates to:
  /// **'We\'ll notify you once a lawyer is ready.'**
  String get docStatusWaitingForLawyerDetail;

  /// MQA-13 AB — a quote paid directly whose proof the client has sent; the notary has not confirmed it yet. Replaces 'Open it to accept or decline', which asked for a decision already made.
  ///
  /// In en, this message translates to:
  /// **'Proof sent. Waiting for your notary to confirm it.'**
  String get docStatusProofSentDetail;

  /// CON-15 — the consultation form of docStatusQuoteReadyDetail.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer has sent a price. Open it to accept or decline — nothing is charged until you agree.'**
  String get docStatusQuoteReadyDetailConsultation;

  /// CON-15 — the consultation form of docStatusSessionLiveDetail.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer is waiting for you. Tap to join.'**
  String get docStatusSessionLiveDetailConsultation;

  /// CON-15 — the consultation form of docStatusOffersReady.
  ///
  /// In en, this message translates to:
  /// **'Lawyers have quoted'**
  String get docStatusOffersReadyConsultation;

  /// CON-15 — the consultation form of docStatusOffersReadyCount.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 lawyer has quoted} other{{count} lawyers have quoted}}'**
  String docStatusOffersReadyCountConsultation(num count);

  /// DOC-2 / `WN-285` — the facts line for a booked session with no length to state: the notary or lawyer, and when it starts. A notarisation carries no duration the way a consultation does (the client buys the act, not the hour), so the consultation line's third field is dropped rather than left blank.
  ///
  /// In en, this message translates to:
  /// **'{who} · {when}'**
  String docSessionFacts(Object who, Object when);

  /// DOC-2 / `WN-285` — docSessionFacts before anyone is assigned. The time alone, which is the fact the user has to act on.
  ///
  /// In en, this message translates to:
  /// **'{when}'**
  String docSessionFactsNoName(Object when);

  /// DOC-2 — section heading above Upcoming, holding every session running now, whose row action is Join.
  ///
  /// In en, this message translates to:
  /// **'Happening now'**
  String get docListSectionHappeningNow;

  /// DOC-2 / `WN-285` — the section above In Progress, holding every row with a session to attend: a consultation booked for Thursday, a notarial session starting in an hour. A meeting running right now sits under Happening now. Sorted by when it starts rather than when it last changed, because an appointment is a thing you have to be at.
  ///
  /// In en, this message translates to:
  /// **'Upcoming'**
  String get docListSectionUpcoming;

  /// CON-15 — a consultation row's facts line: the lawyer's name, the scheduled date and time (PhFormats.dateTime), and the length (ConsultationDuration.labelOf, e.g. '1 hour 30 minutes').
  ///
  /// In en, this message translates to:
  /// **'{lawyer} · {when} · {length}'**
  String docConsultationFacts(String lawyer, String when, String length);

  /// CON-15 — docConsultationFacts when no lawyer is named yet.
  ///
  /// In en, this message translates to:
  /// **'{when} · {length}'**
  String docConsultationFactsNoLawyer(String when, String length);

  /// DOC-2 — a withdrawn document.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get docStatusCancelled;

  /// DOC-2 / FR-DOC-05 — why a row cannot be opened. A row that simply does nothing when tapped is how a user concludes the app is broken.
  ///
  /// In en, this message translates to:
  /// **'You\'ll be able to open this once the check finishes.'**
  String get docListNotActionable;

  /// DOC-2 — the one-tap support on a refused or unrecognised row.
  ///
  /// In en, this message translates to:
  /// **'Get help with this'**
  String get docListGetHelp;

  /// DOC-2 / FR-DOC-09 — the heading of the offline banner, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'You\'re offline.'**
  String get docListOfflineTitle;

  /// DOC-2 / FR-DOC-09 — the line beneath the offline heading, verbatim from the approved reference. Says the list is old without claiming it is wrong.
  ///
  /// In en, this message translates to:
  /// **'You may be viewing cached information. Some details may be outdated.'**
  String get docListOfflineBody;

  /// DOC-2 / NFR-OFF-04 — the card beneath the list, verbatim from the approved reference. The reference prints a clock time; this prints the same relative phrase the rest of the screen uses, so one list does not describe its own age two ways.
  ///
  /// In en, this message translates to:
  /// **'Last updated: {when}'**
  String docListLastUpdated(String when);

  /// DOC-2 — used when the cache has no timestamp. Never invents one.
  ///
  /// In en, this message translates to:
  /// **'We don\'t know when this list was last updated.'**
  String get docListLastUpdatedUnknown;

  /// DOC-2 / NFR-OFF-04 — what to do about it, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Connect to the internet to see the latest documents and updates.'**
  String get docListLastUpdatedBody;

  /// DOC-2 / FR-DOC-09 / NFR-OFF-04 — the staleness indication. Names when, because 'may not be current' without a time leaves the user unable to judge how much to trust it.
  ///
  /// In en, this message translates to:
  /// **'You\'re offline. This list was last updated {when} and may not be current.'**
  String docListOfflineNotice(String when);

  /// DOC-2 / FR-DOC-09 — used when the cache has no timestamp. Never invents one.
  ///
  /// In en, this message translates to:
  /// **'You\'re offline. This list may not be current.'**
  String get docListOfflineNoticeUnknown;

  /// DOC-2 — the empty state heading, for an account with nothing at all. Not "No documents yet": the screen holds consultations too, and a client who booked a call and nothing else would be told their booking does not exist (`WN-287`).
  ///
  /// In en, this message translates to:
  /// **'Nothing here yet'**
  String get docListEmptyTitle;

  /// DOC-2 — the empty state body. Names both products, because the screen holds both and a client with neither should be told what either one is (`WN-287`).
  ///
  /// In en, this message translates to:
  /// **'Send a document for notarization, or book a consultation, and it will appear here with its progress in plain words.'**
  String get docListEmptyBody;

  /// DOC-2 — the no-results state, which is not the same as having no documents. Names what to try rather than only reporting failure.
  ///
  /// In en, this message translates to:
  /// **'Nothing matched \"{query}\". Try part of the name or the reference number.'**
  String docListNoMatches(String query);

  /// DOC-2 — staleness, under a minute.
  ///
  /// In en, this message translates to:
  /// **'just now'**
  String get docListRelativeJustNow;

  /// DOC-2 — staleness in minutes.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 minute ago} other{{count} minutes ago}}'**
  String docListRelativeMinutes(num count);

  /// DOC-2 — staleness in hours.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 hour ago} other{{count} hours ago}}'**
  String docListRelativeHours(num count);

  /// DOC-2 — staleness in days. Past a day the exact hour stops mattering and 'yesterday' is what a person would say.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{yesterday} other{{count} days ago}}'**
  String docListRelativeDays(num count);

  /// DOC-3 / FR-DOC-07 — the page indicator, verbatim from mock_doc_preview.png.
  ///
  /// In en, this message translates to:
  /// **'Page {position} of {total}'**
  String docPreviewPageOf(num position, num total);

  /// DOC-3 / SF-14 — page navigation by tap. The mock draws only a forward chevron; both directions are needed, and both are named rather than left as bare arrows (SF-07).
  ///
  /// In en, this message translates to:
  /// **'Previous page'**
  String get docPreviewPreviousPage;

  /// DOC-3 / SF-14 — the tap equivalent of a swipe, which a user with a tremor cannot rely on.
  ///
  /// In en, this message translates to:
  /// **'Next page'**
  String get docPreviewNextPage;

  /// DOC-3 / FR-DOC-07 / SF-14 — the tap equivalent of a pinch. Pinch is a two-finger gesture and is exactly what an arthritic hand cannot do.
  ///
  /// In en, this message translates to:
  /// **'Zoom in'**
  String get docPreviewZoomIn;

  /// DOC-3 — the other half of the zoom control.
  ///
  /// In en, this message translates to:
  /// **'Zoom out'**
  String get docPreviewZoomOut;

  /// DOC-3 — returns to the whole page. A user who has zoomed in and lost their place needs one tap back, not a reverse pinch.
  ///
  /// In en, this message translates to:
  /// **'Fit to screen'**
  String get docPreviewZoomReset;

  /// DOC-3 — announced after a zoom, because a magnification change is silent to a screen reader.
  ///
  /// In en, this message translates to:
  /// **'Zoom {percent}%'**
  String docPreviewZoomLevel(num percent);

  /// DOC-3 / `WN-265` — replaces the "Preview unavailable" heading once the document can be rendered in the app. Nothing is unavailable any more.
  ///
  /// In en, this message translates to:
  /// **'Read it here'**
  String get docPreviewInlineTitle;

  /// DOC-3 / `WN-265` — says what View does, and that the document does not go to another app.
  ///
  /// In en, this message translates to:
  /// **'Open this document full screen without leaving the app.'**
  String get docPreviewInlineBody;

  /// DOC-3 / SF-08 / SF-30 / WN-241 — why the open control is briefly unavailable, and what it announces while busy. A network read is not instant and a tap that has not finished must not read as one that did nothing.
  ///
  /// In en, this message translates to:
  /// **'Getting your document…'**
  String get docPreviewOpening;

  /// DOC-3 — the heading of the empty preview panel, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Preview unavailable'**
  String get docPreviewUnavailableTitle;

  /// DOC-3 — the line beneath the empty preview panel, verbatim from the approved reference. The missing preview is not a missing document, and the user's next step is unaffected.
  ///
  /// In en, this message translates to:
  /// **'You can still proceed with your notarization. The document will be securely processed during your session.'**
  String get docPreviewUnavailableReassurance;

  /// DOC-3 — the timestamp on the document's summary card, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Last updated: {when}'**
  String docPreviewLastUpdated(String when);

  /// DOC-3 — shown when the document cannot be fetched. Says the app cannot, never that the user did something wrong.
  ///
  /// In en, this message translates to:
  /// **'We can\'t show this document yet'**
  String get docPreviewUnavailable;

  /// PAL-132 — the unavailable-panel line for a cancelled or expired request, either purpose. Replaces the notarization copy and the 'you can still proceed' reassurance, neither of which is true of a closed request.
  ///
  /// In en, this message translates to:
  /// **'This request is closed, so there is no document to view or download.'**
  String get docPreviewClosedBody;

  /// PAL-132 — the unavailable-panel line for a consultation that is not closed. Names no notarized copy and no notarization, which a consultation never produces.
  ///
  /// In en, this message translates to:
  /// **'A consultation does not produce a document to download.'**
  String get docPreviewConsultationBody;

  /// DOC-3 / `WN-263` — the honest unavailable state, with a forward path (SF-26). Said what it said because downloading was unimplemented; it is implemented now, and the real reason a row reaches this panel is that no sealed PDF exists yet.
  ///
  /// In en, this message translates to:
  /// **'There\'s no notarized copy of this one yet. Once your notary finishes it, you can view and download it here.'**
  String get docPreviewUnavailableBody;

  /// DOC-3 / SF-24 — the entry to the confirmation, never the deletion itself.
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get docDeleteAction;

  /// DOC-3 / SF-24 — verbatim from mock_doc_preview.png.
  ///
  /// In en, this message translates to:
  /// **'Delete this document?'**
  String get docDeleteTitle;

  /// DOC-3 / SF-24 — verbatim from mock_doc_preview.png. NAMES the document and states irreversibility, which are two of the four clauses SF-24 requires.
  ///
  /// In en, this message translates to:
  /// **'\"{title}\" will be removed. This cannot be undone.'**
  String docDeleteConsequence(String title);

  /// DOC-3 / SF-24 — the destructive verb, verbatim from the mock and from the criterion. Never OK, never Yes.
  ///
  /// In en, this message translates to:
  /// **'Delete document'**
  String get docDeleteConfirm;

  /// DOC-3 / SF-24 — the safe option, verbatim from the mock. Presented first.
  ///
  /// In en, this message translates to:
  /// **'Keep it'**
  String get docDeleteKeep;

  /// DOC-3 — announced after the deletion, because a screen disappearing is not the same as being told what happened.
  ///
  /// In en, this message translates to:
  /// **'\"{title}\" was deleted.'**
  String docDeleteDone(String title);

  /// REQ-1 — the instrument label required by documents[].documentType. Asked in plain words because 'instrument' is the legal term, not the everyday one.
  ///
  /// In en, this message translates to:
  /// **'What kind of document is this?'**
  String get reqInstrumentTitle;

  /// REQ-1 — says why the question is being asked, and that an approximate answer is fine.
  ///
  /// In en, this message translates to:
  /// **'Choose the closest one, so your notary knows what they\'re being asked to do.'**
  String get reqInstrumentIntro;

  /// REQ-1 — the escape from a list of common instruments. Always offered: the catalogue is the common ones, not every one.
  ///
  /// In en, this message translates to:
  /// **'Something else'**
  String get reqInstrumentOther;

  /// REQ-1 — the free-text answer when the document is not on the list.
  ///
  /// In en, this message translates to:
  /// **'What is your document called?'**
  String get reqInstrumentPrompt;

  /// REQ-1 / FR-REQ-01 — wizard step 1 name, shown in the FND-1 progress indicator.
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get reqStepDocument;

  /// REQ-1 — wizard step 2. Named for what the user is deciding rather than for the legal term 'notarial act'.
  ///
  /// In en, this message translates to:
  /// **'What\'s needed'**
  String get reqStepAct;

  /// REQ-1 — wizard step 3.
  ///
  /// In en, this message translates to:
  /// **'How to meet'**
  String get reqStepMode;

  /// REQ-1 — wizard step 4.
  ///
  /// In en, this message translates to:
  /// **'Your notary'**
  String get reqStepNotary;

  /// REQ-1 — wizard step 5.
  ///
  /// In en, this message translates to:
  /// **'Other signers'**
  String get reqStepSigners;

  /// REQ-1 — wizard step 6.
  ///
  /// In en, this message translates to:
  /// **'When'**
  String get reqStepSchedule;

  /// REQ-1 — wizard step 7.
  ///
  /// In en, this message translates to:
  /// **'Check and confirm'**
  String get reqStepReview;

  /// REQ-1 / FR-REQ-02 — the act step, asked in everyday terms. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Choose the notarial act'**
  String get reqActTitle;

  /// REQ-1 / FR-REQ-02 — points at the comparison helper without making it a prerequisite.
  ///
  /// In en, this message translates to:
  /// **'Select the type of notarial act you need. If you\'re not sure, we can help you.'**
  String get reqActIntro;

  /// REQ-1 — the letterspaced line above each wizard step's heading, verbatim from the approved reference. Rendered in caps by the screen.
  ///
  /// In en, this message translates to:
  /// **'New notarization request'**
  String get reqEyebrow;

  /// REQ-1 / FR-REQ-02 — the optional comparison helper, verbatim from the ticket.
  ///
  /// In en, this message translates to:
  /// **'What\'s the difference?'**
  String get reqActCompare;

  /// REQ-1 — act, from AppointmentNotarizationTypeEnum.
  ///
  /// In en, this message translates to:
  /// **'Acknowledgment'**
  String get reqActAcknowledgmentLabel;

  /// REQ-1 / FR-REQ-02 — says what the user is confirming, not what the act is called in law. Developer-authored pending the Copy Deck; regulatory wording is DES-32's, so this is proposed rather than settled.
  ///
  /// In en, this message translates to:
  /// **'You confirm the signature is yours and you signed freely.'**
  String get reqActAcknowledgmentExplain;

  /// REQ-1 — the comparison line. Names the everyday request that maps to this act.
  ///
  /// In en, this message translates to:
  /// **'Use this when someone asks for a document to be \"notarized\" without saying more. You do not swear to the contents.'**
  String get reqActAcknowledgmentDifference;

  /// REQ-1 — act, from AppointmentNotarizationTypeEnum.
  ///
  /// In en, this message translates to:
  /// **'Jurat'**
  String get reqActJuratLabel;

  /// REQ-1 / FR-REQ-02 — the two things a jurat requires, in the order they happen. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You swear the contents are true, and sign in front of the notary.'**
  String get reqActJuratExplain;

  /// REQ-1 — the practical consequence that catches people out: a pre-signed affidavit cannot take a jurat.
  ///
  /// In en, this message translates to:
  /// **'Use this for affidavits and sworn statements. You must sign during the session, not before.'**
  String get reqActJuratDifference;

  /// REQ-1 — act, from AppointmentNotarizationTypeEnum.
  ///
  /// In en, this message translates to:
  /// **'Oath or affirmation'**
  String get reqActOathLabel;

  /// REQ-1 / FR-REQ-02. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You promise out loud that what you are saying is true.'**
  String get reqActOathExplain;

  /// REQ-1 — separates the act from the document-centred ones.
  ///
  /// In en, this message translates to:
  /// **'Use this when you are being sworn in, rather than having a document notarized.'**
  String get reqActOathDifference;

  /// REQ-1 — act, from AppointmentNotarizationTypeEnum.
  ///
  /// In en, this message translates to:
  /// **'Certified copy'**
  String get reqActCopyLabel;

  /// REQ-1 / FR-REQ-02. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'The notary confirms your copy matches the original.'**
  String get reqActCopyExplain;

  /// REQ-1 — states the requirement that would otherwise be discovered mid-session.
  ///
  /// In en, this message translates to:
  /// **'Use this when you need a copy accepted in place of the original. You will need the original with you.'**
  String get reqActCopyDifference;

  /// REQ-1 — act, from AppointmentNotarizationTypeEnum.
  ///
  /// In en, this message translates to:
  /// **'Signature witnessing'**
  String get reqActWitnessLabel;

  /// REQ-1 / FR-REQ-02. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'The notary watches you sign and records that they did.'**
  String get reqActWitnessExplain;

  /// REQ-1 — the everyday request that maps to this act.
  ///
  /// In en, this message translates to:
  /// **'Use this when the person receiving the document asked for a witness rather than a notarization.'**
  String get reqActWitnessDifference;

  /// REQ-1 / FR-REQ-01 — the session-mode step, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Choose your session mode'**
  String get reqModeTitle;

  /// REQ-1 / FR-REQ-01 — the line beneath the session-mode heading, verbatim from the approved reference. Says availability is not guaranteed before the user picks, rather than after.
  ///
  /// In en, this message translates to:
  /// **'Select how you want the notarization to happen. Availability may depend on your document type and the notary\'s schedule.'**
  String get reqModeIntro;

  /// UI pass 1015 finding 6 — why Continue is unavailable on the Add document step. It said what is missing; it used to repeat the intro card word for word.
  ///
  /// In en, this message translates to:
  /// **'Add a document to continue.'**
  String get reqDocumentNeeded;

  /// UI pass 1015 finding 6 — why Continue is unavailable once a document is added but its type is not chosen. It used to repeat the instruction above the choices.
  ///
  /// In en, this message translates to:
  /// **'Choose the type of document to continue.'**
  String get reqInstrumentNeeded;

  /// UI pass 1015 finding 6 — why Continue is unavailable on the notarial act step. It used to repeat the step's intro.
  ///
  /// In en, this message translates to:
  /// **'Choose a type of notarial act to continue.'**
  String get reqActNeeded;

  /// UI pass 1015 finding 6 — why Continue is unavailable on the session mode step of a notarisation. It used to repeat the step's intro.
  ///
  /// In en, this message translates to:
  /// **'Choose a session mode to continue.'**
  String get reqModeNeeded;

  /// CON-DEV-16 — why Continue is unavailable on the meeting step of a consultation. The notarisation reason ('how you want the notarization to happen') was shown on consultations.
  ///
  /// In en, this message translates to:
  /// **'Choose how you\'ll meet to continue.'**
  String get reqModeNeededConsultation;

  /// REQ-1 — the notice directly above the continuing action. MQA-13 Y (2026-11-09): the approved reference said 'You can review notary schedule availability in the next step', but the next step is the review screen and the time arrives with the quote.
  ///
  /// In en, this message translates to:
  /// **'Your notary proposes a time when they send your quote.'**
  String get reqModeNextStep;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqModeNextStep`. A consultation's next step is the review; there is no notary schedule to look at.
  ///
  /// In en, this message translates to:
  /// **'You\'ll check your request before sending it in the next step.'**
  String get reqModeNextStepConsultation;

  /// REQ-1 — session mode 'remote', named the way a user would say it.
  ///
  /// In en, this message translates to:
  /// **'Online'**
  String get reqModeRemoteLabel;

  /// REQ-1 — Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'A video call from wherever you are.'**
  String get reqModeRemoteExplain;

  /// REQ-1 — session mode 'in_person'.
  ///
  /// In en, this message translates to:
  /// **'In person'**
  String get reqModeInPersonLabel;

  /// REQ-1 — Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You visit the notary in their office.'**
  String get reqModeInPersonExplain;

  /// REQ-1 — session mode 'hybrid'. Named for what it gives the user rather than for the mixed arrangement it describes.
  ///
  /// In en, this message translates to:
  /// **'Either'**
  String get reqModeHybridLabel;

  /// REQ-1 — Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Some people join online and some in person.'**
  String get reqModeHybridExplain;

  /// REQ-1 / FR-REQ-01 — the selection step, used when the directory offers a choice.
  ///
  /// In en, this message translates to:
  /// **'Choose your notary'**
  String get reqNotaryTitle;

  /// REQ-1 / FR-REQ-01 — the alternative the criterion names, used where assignment is automatic.
  ///
  /// In en, this message translates to:
  /// **'We\'ll assign your notary'**
  String get reqNotaryAssignedTitle;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqNotaryAssignedTitle`. A consultation goes to the lawyers' pool (CON-1), not to a notary.
  ///
  /// In en, this message translates to:
  /// **'We\'ll assign your lawyer'**
  String get reqLawyerAssignedTitle;

  /// REQ-1 / FR-REQ-01 — states plainly that a commissioned ENP will be assigned, verbatim in substance from the criterion.
  ///
  /// In en, this message translates to:
  /// **'A commissioned Electronic Notary Public will be assigned to your session. We\'ll tell you who it is before you meet.'**
  String get reqNotaryAssignedBody;

  /// REQ-1 — the notary's base fee. 'From', because the total also carries convenience, processing and VAT — quoting the base alone as the price would be the trick the user story is written against.
  ///
  /// In en, this message translates to:
  /// **'From {fee}'**
  String reqNotaryFee(String fee);

  /// REQ-1 — the rating in words as well as a number, because a row of stars tells a screen-reader user nothing (SF-07).
  ///
  /// In en, this message translates to:
  /// **'{rating} out of 5, {count, plural, =1{1 review} other{{count} reviews}}'**
  String reqNotaryRating(String rating, num count);

  /// REQ-1 / FR-GEN-09 — the empty state of the directory.
  ///
  /// In en, this message translates to:
  /// **'No notaries match what you\'ve chosen'**
  String get reqNotaryNone;

  /// REQ-1 / SF-26 — a forward path rather than a dead end.
  ///
  /// In en, this message translates to:
  /// **'Try a different way of meeting, and we\'ll look again.'**
  String get reqNotaryNoneBody;

  /// Request wizard — heading of the signer count card.
  ///
  /// In en, this message translates to:
  /// **'Who is signing?'**
  String get reqSignersTitle;

  /// REQ-1 / FR-REQ-03 — 'one at a time' is the criterion; the second sentence is what each will receive.
  ///
  /// In en, this message translates to:
  /// **'Add them one at a time. We\'ll email each person an invitation.'**
  String get reqSignersIntro;

  /// REQ-1 / FR-REQ-03 — a clear statement of what the signer will receive and do, said per person and before they are added rather than after.
  ///
  /// In en, this message translates to:
  /// **'{name} will get an email with a link. They\'ll verify who they are, then sign the document — the same way you did.'**
  String reqSignersWhatHappens(String name);

  /// REQ-1 — the signer's name field.
  ///
  /// In en, this message translates to:
  /// **'Their full name'**
  String get reqSignersNameLabel;

  /// REQ-1 — the signer's email field.
  ///
  /// In en, this message translates to:
  /// **'Their email address'**
  String get reqSignersEmailLabel;

  /// REQ-1 — names the outcome rather than saying Add (SF-19).
  ///
  /// In en, this message translates to:
  /// **'Add this signer'**
  String get reqSignersAdd;

  /// REQ-1 — removes one signer, naming them so the control is distinguishable in a list (SF-30).
  ///
  /// In en, this message translates to:
  /// **'Remove {name}'**
  String reqSignersRemove(String name);

  /// REQ-1 — the common case, offered as an answer rather than requiring the user to leave the step empty.
  ///
  /// In en, this message translates to:
  /// **'No one else — just me'**
  String get reqSignersNone;

  /// REQ-1 — a duplicate signer would mean two invitations to one person; caught before it is added.
  ///
  /// In en, this message translates to:
  /// **'{email} is already on the list.'**
  String reqSignersDuplicate(String email);

  /// REQ-1 — adding yourself as an additional signer is a mistake that produces an invitation the user cannot accept.
  ///
  /// In en, this message translates to:
  /// **'That\'s your own address. You\'re already signing.'**
  String get reqSignersSelf;

  /// REQ-1 / FR-REQ-04 — the scheduling step.
  ///
  /// In en, this message translates to:
  /// **'When would you like to meet?'**
  String get reqScheduleTitle;

  /// REQ-1 / FR-REQ-04 — date first, then time, in one column.
  ///
  /// In en, this message translates to:
  /// **'Pick a day'**
  String get reqScheduleDateLabel;

  /// REQ-1 / FR-REQ-04 — the second half of date-then-time.
  ///
  /// In en, this message translates to:
  /// **'Pick a time'**
  String get reqScheduleTimeLabel;

  /// REQ-1 / NFR-LOC-02 — Asia/Manila stated on the screen, so a user abroad is not left to work it out.
  ///
  /// In en, this message translates to:
  /// **'All times are Philippine time.'**
  String get reqScheduleTimezone;

  /// REQ-1 / FR-GEN-09 — the empty state of a chosen date.
  ///
  /// In en, this message translates to:
  /// **'No times left on that day'**
  String get reqScheduleNoSlots;

  /// REQ-1 / SF-26 — a forward path.
  ///
  /// In en, this message translates to:
  /// **'Choose another day and we\'ll show you what\'s free.'**
  String get reqScheduleNoSlotsBody;

  /// REQ-1 / FR-REQ-04 — the on-demand path.
  ///
  /// In en, this message translates to:
  /// **'As soon as a notary is free'**
  String get reqScheduleOnDemand;

  /// REQ-1 / FR-REQ-04 — the expected waiting time. Client-owned like ONB-10's review window: a waiting time is a service commitment, not a Developer estimate, so the sentence is omitted entirely until one is supplied. See WN-045.
  ///
  /// In en, this message translates to:
  /// **'Most sessions start within {window}.'**
  String reqScheduleOnDemandWait(String window);

  /// REQ-1 / FR-REQ-05 — the review step, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Review your request'**
  String get reqReviewTitle;

  /// REQ-1 / FR-REQ-05 — the line beneath the review heading, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Confirm the details below before submitting your notarization request.'**
  String get reqReviewIntro;

  /// REQ-1 — returns to the step that set a line, verbatim from the approved reference. Named for the act rather than the destination, because the destination is whichever step owns the line.
  ///
  /// In en, this message translates to:
  /// **'Edit'**
  String get reqReviewEdit;

  /// REQ-1 / SF-30 — what a screen reader hears for an Edit link, because five links all called "Edit" are five identical announcements.
  ///
  /// In en, this message translates to:
  /// **'Change {field}'**
  String reqReviewEditHint(String field);

  /// REQ-1 / WIR-14 — the notice directly above Send request, verbatim from the approved reference. The estimate on this screen is not a bill; the quote comes from the notary afterwards.
  ///
  /// In en, this message translates to:
  /// **'You won\'t be charged yet. Fees are only charged after you accept a notary quote.'**
  String get reqReviewNoChargeYet;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqReviewNoChargeYet`. The quote on a consultation comes from a lawyer.
  ///
  /// In en, this message translates to:
  /// **'You won\'t be charged yet. Fees are only charged after you accept your lawyer\'s quote.'**
  String get reqReviewNoChargeYetConsultation;

  /// REQ-1 / FR-REQ-05 — review row label.
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get reqReviewDocument;

  /// REQ-1 / FR-REQ-05 — review row label.
  ///
  /// In en, this message translates to:
  /// **'What\'s needed'**
  String get reqReviewAct;

  /// REQ-1 / FR-REQ-05 — review row label.
  ///
  /// In en, this message translates to:
  /// **'How you\'ll meet'**
  String get reqReviewMode;

  /// REQ-1 / FR-REQ-05 — review row label.
  ///
  /// In en, this message translates to:
  /// **'Your notary'**
  String get reqReviewNotary;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqReviewNotary`. Review row label on a consultation.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer'**
  String get reqReviewNotaryConsultation;

  /// REQ-1 / FR-REQ-05 — review row label.
  ///
  /// In en, this message translates to:
  /// **'When'**
  String get reqReviewWhen;

  /// REQ-1 / FR-REQ-05 — review row label.
  ///
  /// In en, this message translates to:
  /// **'Who is signing'**
  String get reqReviewParties;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqReviewParties`. Nobody signs anything in a consultation (CON-9), so the row names who attends.
  ///
  /// In en, this message translates to:
  /// **'Who is attending'**
  String get reqReviewPartiesConsultation;

  /// REQ-1 — the user, listed among the parties.
  ///
  /// In en, this message translates to:
  /// **'You'**
  String get reqReviewYou;

  /// REQ-1 / FR-REQ-05 — the total, in large type, inclusive of all charges.
  ///
  /// In en, this message translates to:
  /// **'Total to pay'**
  String get reqReviewTotal;

  /// REQ-1 / FR-REQ-05 — the user story is 'nothing feels like a trick'; saying the total is final is what answers it.
  ///
  /// In en, this message translates to:
  /// **'Everything is included. There is nothing to add at the end.'**
  String get reqReviewTotalInclusive;

  /// REQ-1 — fee line, from MeetingFeeBreakdownSchema.
  ///
  /// In en, this message translates to:
  /// **'Notarial fee'**
  String get reqReviewFeeNotarial;

  /// CON-5 — fee line for qreditsFeePhp, named as web's MeetingFeeBreakdownView names it. Drawn only when the server bills a Qredits amount.
  ///
  /// In en, this message translates to:
  /// **'Platform fee'**
  String get reqReviewFeePlatform;

  /// REQ-1 — fee line for convenienceFeePhp, named the way a receipt would.
  ///
  /// In en, this message translates to:
  /// **'Service fee'**
  String get reqReviewFeeConvenience;

  /// REQ-1 — fee line for processingFeePhp.
  ///
  /// In en, this message translates to:
  /// **'Payment processing'**
  String get reqReviewFeeProcessing;

  /// REQ-1 — fee line for vatPhp.
  ///
  /// In en, this message translates to:
  /// **'VAT'**
  String get reqReviewFeeVat;

  /// REQ-1 / FR-REQ-05 — shown when no quote has been received. Never a guessed total; the payment step will not proceed without one.
  ///
  /// In en, this message translates to:
  /// **'We\'ll show the full price before you pay.'**
  String get reqReviewFeeUnavailable;

  /// REQ-1 — hands off to REQ-2. Names where the tap goes.
  ///
  /// In en, this message translates to:
  /// **'Continue to payment'**
  String get reqReviewConfirm;

  /// WIR-14 / FR-REQ-01 — the notary's own priced list, on the review step. Their price, not ours.
  ///
  /// In en, this message translates to:
  /// **'What do you need notarised?'**
  String get reqTypesTitle;

  /// WIR-14 — says whose price it is, so a later quote that differs is not a surprise.
  ///
  /// In en, this message translates to:
  /// **'Pick each one. Your notary sets these prices.'**
  String get reqTypesBody;

  /// WIR-14 — one document type's listed price.
  ///
  /// In en, this message translates to:
  /// **'{amount}'**
  String reqTypesPrice(String amount);

  /// WIR-14 — an empty price list is a real state, not an error. Names a way forward (SF-26).
  ///
  /// In en, this message translates to:
  /// **'This notary has not listed anything yet. Please pick another, or ask us and we will help.'**
  String get reqTypesNone;

  /// WIR-14 — the disabled reason on review.
  ///
  /// In en, this message translates to:
  /// **'Pick at least one thing to notarise'**
  String get reqTypesRequired;

  /// WIR-14 — replaces "Continue to payment": the price comes after the notary quotes, so this asks, it does not pay.
  ///
  /// In en, this message translates to:
  /// **'Send request'**
  String get reqReviewSend;

  /// WIR-14 / FR-REQ-02 — the confirmation after POST /appointments.
  ///
  /// In en, this message translates to:
  /// **'Request sent'**
  String get reqSentTitle;

  /// WIR-14 — what the user quotes to support.
  ///
  /// In en, this message translates to:
  /// **'Your reference: {reference}'**
  String reqSentReference(String reference);

  /// WIR-14 — says what happens next and that no money has moved.
  ///
  /// In en, this message translates to:
  /// **'Our notary or service team will review your request and send you a quote or next step notification soon.'**
  String get reqSentBody;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqSentBody`. A consultation is reviewed and quoted by a lawyer.
  ///
  /// In en, this message translates to:
  /// **'A lawyer will review your request and send you a quote soon.'**
  String get reqSentBodyConsultation;

  /// WIR-14 — the line beneath the confirmation heading, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Your notarization request has been submitted successfully.'**
  String get reqSentSubtitle;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqSentSubtitle`. A consultation is not a notarization request.
  ///
  /// In en, this message translates to:
  /// **'Your consultation request has been submitted successfully.'**
  String get reqSentSubtitleConsultation;

  /// WIR-14 — labels the reference on the confirmation card, verbatim from the approved reference. Rendered in caps by the screen.
  ///
  /// In en, this message translates to:
  /// **'Request reference'**
  String get reqSentReferenceLabel;

  /// WIR-14 — heads the payment notice on the confirmation, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'No charge has been made yet'**
  String get reqSentNoChargeTitle;

  /// WIR-14 — the line beneath reqSentNoChargeTitle, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'You will only be charged once you accept a quote from our notary, or when applicable based on the selected service.'**
  String get reqSentNoChargeBody;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqSentNoChargeBody`. The quote on a consultation comes from a lawyer.
  ///
  /// In en, this message translates to:
  /// **'You will only be charged once you accept a quote from your lawyer.'**
  String get reqSentNoChargeBodyConsultation;

  /// WIR-14 — heads the three steps on the confirmation, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'What happens next?'**
  String get reqSentNextTitle;

  /// WIR-14 — step 1 of the confirmation's what-happens-next, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Request review'**
  String get reqSentNextReviewTitle;

  /// WIR-14 — the line beneath step 1, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Our notary or service team will review your document and details.'**
  String get reqSentNextReviewDetail;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `reqSentNextReviewDetail`. A consultation may have no document at all (NPR-2).
  ///
  /// In en, this message translates to:
  /// **'A lawyer will review your request and any documents you attached.'**
  String get reqSentNextReviewDetailConsultation;

  /// WIR-14 — step 2 of the confirmation's what-happens-next, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Receive quote or schedule'**
  String get reqSentNextQuoteTitle;

  /// WIR-14 — the line beneath step 2, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'You\'ll get a notification with a quote or proposed schedule, if needed.'**
  String get reqSentNextQuoteDetail;

  /// WIR-14 — step 3 of the confirmation's what-happens-next, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Proceed when ready'**
  String get reqSentNextProceedTitle;

  /// WIR-14 — the line beneath step 3, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Once you accept the quote (if applicable), we\'ll guide you through the next steps.'**
  String get reqSentNextProceedDetail;

  /// WIR-14 — the confirmation's action, verbatim from the approved reference. Names where it goes, which "Continue" did not.
  ///
  /// In en, this message translates to:
  /// **'Continue to dashboard'**
  String get reqSentContinue;

  /// WIR-14 — shown when a retried submission matched an existing appointment.
  ///
  /// In en, this message translates to:
  /// **'You had already sent this one, so we did not send it twice.'**
  String get reqSentAlready;

  /// WIR-14 / FR-REQ-06 — the quote screen, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Review notary quote'**
  String get reqQuoteTitle;

  /// MQA-4 (PAL-179) — the quote screen's heading once the client has accepted. "Review your quote" read as still waiting on the client; the accepted card below carries the next step, so the intro line is hidden in this state.
  ///
  /// In en, this message translates to:
  /// **'Quote accepted'**
  String get reqQuoteTitleAccepted;

  /// WIR-14 / FR-REQ-06 — heads the breakdown, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Notarial fees'**
  String get reqQuoteFeesTitle;

  /// WIR-14 — a quote that has not arrived is not an error.
  ///
  /// In en, this message translates to:
  /// **'Your notary has not sent a price yet. We will let you know when they do.'**
  String get reqQuoteWaiting;

  /// WIR-14 — a separate, explicit action. Accepting is never folded into anything else.
  ///
  /// In en, this message translates to:
  /// **'Accept quote'**
  String get reqQuoteAccept;

  /// WIR-14 — says what follows, so payment does not arrive unannounced.
  ///
  /// In en, this message translates to:
  /// **'Price accepted. We will take you to payment next.'**
  String get reqQuoteAccepted;

  /// REQ-2 — declines the ENP quote. The label used to read Cancel this request, which described the appointment flow it once called; declining a price does not cancel the request, and the document can be quoted again (WN-182).
  ///
  /// In en, this message translates to:
  /// **'Decline'**
  String get reqQuoteCancel;

  /// REQ-2 / SF-30 — the decline control while the server is being told. The tapped control shows its own progress instead of greying out beside the one that was not tapped (WN-243).
  ///
  /// In en, this message translates to:
  /// **'Declining this price…'**
  String get reqQuoteDeclining;

  /// NPR-2 — accepts the price to be settled in cash with the notary. Offered only where the server permits it: bookingQuoteCashAllowed is in-person only.
  ///
  /// In en, this message translates to:
  /// **'Pay in cash at the session'**
  String get reqQuoteAcceptCash;

  /// #1186 — what choosing PayMongo means.
  ///
  /// In en, this message translates to:
  /// **'Pay by card or QR Ph on PayMongo\'s secure page.'**
  String get reqQuoteChannelPaymongoHint;

  /// #1186 — the AltPayNet checkout.
  ///
  /// In en, this message translates to:
  /// **'Online payment'**
  String get reqQuoteChannelAltpaynet;

  /// #1186 — what choosing AltPayNet means.
  ///
  /// In en, this message translates to:
  /// **'Pay online through the AltPayNet checkout.'**
  String get reqQuoteChannelAltpaynetHint;

  /// #1186 — paying the notary in cash.
  ///
  /// In en, this message translates to:
  /// **'Cash'**
  String get reqQuoteChannelCash;

  /// #1186 — what choosing cash means.
  ///
  /// In en, this message translates to:
  /// **'Pay your notary in cash. No online payment is needed now.'**
  String get reqQuoteChannelCashHint;

  /// #1186 — shown on Continue while the chosen payment method is recorded.
  ///
  /// In en, this message translates to:
  /// **'Saving your choice…'**
  String get reqQuoteChannelWorking;

  /// #1186 — why Continue cannot be used yet.
  ///
  /// In en, this message translates to:
  /// **'Choose how you\'ll pay first.'**
  String get reqQuoteChannelPickFirst;

  /// NPR-2 / SF-24 — cancels the appointment after the price was accepted. A different act from declining a price: this one can cost money, so it opens the preview sheet rather than acting on the tap.
  ///
  /// In en, this message translates to:
  /// **'Cancel this booking'**
  String get reqQuoteCancelBooking;

  /// NPR-2 / SF-30 — the cancel-booking control while the server is being asked.
  ///
  /// In en, this message translates to:
  /// **'Cancelling your booking…'**
  String get reqQuoteCancelBookingWorking;

  /// WIR-14 / SF-24 — the consequence is stated before the action.
  ///
  /// In en, this message translates to:
  /// **'Cancel this request?'**
  String get reqCancelTitle;

  /// WIR-14 — credit, not a refund to the card. Saying "refund" would be wrong about where the money goes.
  ///
  /// In en, this message translates to:
  /// **'This one is free to cancel. Anything you have paid comes back as credit you can use on your next booking.'**
  String get reqCancelFree;

  /// WIR-14 — when matters as much as how much.
  ///
  /// In en, this message translates to:
  /// **'Cancelling costs {amount}. You are not charged now — it is added to your next price.'**
  String reqCancelFee(String amount);

  /// WIR-14 — the wallet outcome, stated plainly.
  ///
  /// In en, this message translates to:
  /// **'{amount} of what you have paid comes back as credit for your next booking.'**
  String reqCancelCredit(String amount);

  /// WIR-14 — the confirming action names what it does.
  ///
  /// In en, this message translates to:
  /// **'Yes, cancel it'**
  String get reqCancelConfirm;

  /// WIR-14 — the outcome is confirmed, not left to be guessed at.
  ///
  /// In en, this message translates to:
  /// **'Your request is cancelled.'**
  String get reqCancelDone;

  /// WIR-14 — the reason sent to the server. Required by the API; never shown to the user.
  ///
  /// In en, this message translates to:
  /// **'Cancelled by the client from the app'**
  String get reqCancelReason;

  /// WIR-16 / FR-VID-01 — the jurisdiction check in the lobby list. Not "GPS": the user cares where they are, not how we found out.
  ///
  /// In en, this message translates to:
  /// **'Where you are'**
  String get vidCheckLocation;

  /// WIR-16 / SEC-10 — the location permission was refused. Says what it is for before what to do: the app is asking for the one thing in this flow that says where a person physically is.
  ///
  /// In en, this message translates to:
  /// **'Let the app see where you are. A notary may only act while you are in the Philippines, so the session cannot start without it — turn Location on for NotarioPH in Settings, then check again.'**
  String get vidFixLocationDenied;

  /// WIR-16 — location services are off device-wide. Not the app's permission page, which does not carry that switch, so no Settings shortcut is offered here.
  ///
  /// In en, this message translates to:
  /// **'Location is switched off on this phone. Turn it on in your phone\'s settings, then check again.'**
  String get vidFixLocationOff;

  /// WIR-16 — allowed, and no position arrived. The fix is physical, so the line names what to do rather than what failed.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t work out where you are. Move near a window or step outside, then check again.'**
  String get vidFixLocationUnavailable;

  /// WIR-16 — why the join did not go through. Said by the lobby before the token is asked for, because the server refuses one without a recent location verification and its own refusal reads as an account problem.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t confirm you are in the Philippines, which a notary has to know before the session starts. Check again, then join.'**
  String get vidLocationNotVerified;

  /// WIR-16 — states the rule and names a way forward rather than just refusing (SF-26).
  ///
  /// In en, this message translates to:
  /// **'A notary here can only act while you are in the Philippines. Ask us and we will tell you what your options are.'**
  String get vidFixOutsideJurisdiction;

  /// WIR-16 — says why it matters, so it does not read as an arbitrary rule.
  ///
  /// In en, this message translates to:
  /// **'Turn off your VPN and check again — it hides where you really are, and a notary has to know.'**
  String get vidFixBehindVpn;

  /// WIR-19 / FR-SUP-01 — the support conversation screen.
  ///
  /// In en, this message translates to:
  /// **'Support chat'**
  String get supChatTitle;

  /// WIR-19 — an empty thread invites a first message rather than sitting blank (FR-GEN-09).
  ///
  /// In en, this message translates to:
  /// **'Say what is going wrong and someone will reply here.'**
  String get supChatEmpty;

  /// WIR-19 — the input label, for the screen reader.
  ///
  /// In en, this message translates to:
  /// **'Your message'**
  String get supChatField;

  /// WIR-19 — the send action.
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get supChatSend;

  /// WIR-19 — shown while a message is in flight, so the user does not send it twice.
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get supChatSending;

  /// WIR-19 — says the text was not lost, which is the first thing anyone wants to know.
  ///
  /// In en, this message translates to:
  /// **'That did not send. Check your connection and try again — your words are still here.'**
  String get supChatFailed;

  /// MQA-13 — a signing link in a message, shown as a button under it instead of the raw web address. Opens the in-app sign page.
  ///
  /// In en, this message translates to:
  /// **'Open signing page'**
  String get msgOpenSigningPage;

  /// MQA-13 — a session lobby link in a message, shown as a button under it instead of the raw web address.
  ///
  /// In en, this message translates to:
  /// **'Go to the lobby'**
  String get msgOpenLobby;

  /// WIR-19 — labels a platform note, so it is not read as something a person typed.
  ///
  /// In en, this message translates to:
  /// **'Note'**
  String get supChatNoteFrom;

  /// WIR-3 / FR-GEN-10 — the advance-notice banner heading.
  ///
  /// In en, this message translates to:
  /// **'Planned maintenance'**
  String get opsPlannedTitle;

  /// WIR-3 — the window in Manila time, 12-hour (NFR-LOC-02). Stating both ends lets the user plan around it.
  ///
  /// In en, this message translates to:
  /// **'The app will be unavailable from {start} to {end}.'**
  String opsPlannedWindow(String start, String end);

  /// REQ-2 / FR-REQ-06 — shown before the hand-off. Said before it happens, because a browser opening unannounced looks like something went wrong.
  ///
  /// In en, this message translates to:
  /// **'Continue to payment'**
  String get payHandoffTitle;

  /// REQ-2 / FR-REQ-06 — signals the secure page and promises a definite outcome on return, which is the user story in one sentence. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You\'ll now be redirected to our secure payment provider to complete your payment. You may leave the app or continue in a provider-controlled payment flow.'**
  String get payHandoffBody;

  /// REQ-2 — names where the tap goes.
  ///
  /// In en, this message translates to:
  /// **'Continue to payment'**
  String get payHandoffAction;

  /// REQ-2 — labels the amount on the hand-off card, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Total amount due'**
  String get payAmountDue;

  /// REQ-2 / FR-REQ-07 — heads the notice above the hand-off action, verbatim from the approved reference. Said before leaving, because the app cannot say anything at all while the provider's page is open.
  ///
  /// In en, this message translates to:
  /// **'Your payment is not yet complete.'**
  String get payNotCompleteTitle;

  /// REQ-2 / FR-REQ-07 — the line beneath payNotCompleteTitle, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Please wait for the confirmation page and return to the app after a successful payment.'**
  String get payNotCompleteBody;

  /// REQ-2 — leaves the hand-off without paying, verbatim from the approved reference. The quote is not declined by it; the user simply has not paid yet.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get payCancel;

  /// REQ-2 — the amount, restated at the hand-off so the last thing the user reads before leaving is what they will be charged.
  ///
  /// In en, this message translates to:
  /// **'You\'re paying {amount}'**
  String payAmount(String amount);

  /// REQ-2 / FR-REQ-07 — outcome 1 of 5. Unambiguous: the user story asks for 'paid or not paid'.
  ///
  /// In en, this message translates to:
  /// **'Paid — thank you'**
  String get paySuccessTitle;

  /// REQ-2 — says what happened next, so the user does not wonder whether anything else is required. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your payment went through. We\'ve told your notary and your session is confirmed.'**
  String get paySuccessBody;

  /// REQ-2 / FR-REQ-08 — the number the user quotes to support.
  ///
  /// In en, this message translates to:
  /// **'Reference number {reference}'**
  String payReference(String reference);

  /// REQ-2 / FR-REQ-08 — used when the gateway has not issued one yet. A success screen with an invented reference is worse than one that says the number is coming: the user writes it down and it matches nothing.
  ///
  /// In en, this message translates to:
  /// **'Your reference number is on its way — it will appear on your receipt.'**
  String get payReferencePending;

  /// REQ-2 / FR-REQ-08 — the receipt, retrievable in-app.
  ///
  /// In en, this message translates to:
  /// **'View receipt'**
  String get payReceiptAction;

  /// REQ-2 — a refunded payment still happened. Stated on the success screen rather than reported as 'not paid', which would be the ambiguity FR-REQ-07 removes.
  ///
  /// In en, this message translates to:
  /// **'This payment was refunded.'**
  String get payRefunded;

  /// REQ-2 / FR-REQ-07 — outcome 2 of 5. Names the payment, not the user.
  ///
  /// In en, this message translates to:
  /// **'That payment didn\'t go through'**
  String get payFailedTitle;

  /// REQ-2 — the first clause is what the user most needs to hear. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Nothing has been charged. You can try again, or use a different payment method.'**
  String get payFailedBody;

  /// REQ-2 / FR-REQ-07 / NFR-OFF-07 — the explicit confirmation. Payment is never retried without this tap.
  ///
  /// In en, this message translates to:
  /// **'Try paying again'**
  String get payRetryAction;

  /// REQ-2 / FR-REQ-07 — outcome 3 of 5. Not an error: nothing went wrong, and a red screen would be the app blaming someone who changed their mind.
  ///
  /// In en, this message translates to:
  /// **'You didn\'t complete the payment'**
  String get payCancelledTitle;

  /// REQ-2 — says the work is not lost, which is what stops a cancelled payment becoming an abandoned request. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Nothing has been charged. Your request is saved — you can pay whenever you\'re ready.'**
  String get payCancelledBody;

  /// REQ-2 / FR-REQ-07 — outcome 4 of 5.
  ///
  /// In en, this message translates to:
  /// **'We\'re confirming your payment'**
  String get payPendingTitle;

  /// REQ-2 — the technical note forbids leaving the user on an indeterminate screen, so the screen says it is resolving itself. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your bank is still processing this. It usually takes a few moments — you can stay here and we\'ll update this screen.'**
  String get payPendingBody;

  /// REQ-2 / FR-REQ-07 — outcome 5 of 5. Honest: the app stopped waiting, and says so rather than pretending to know.
  ///
  /// In en, this message translates to:
  /// **'We don\'t have an answer yet'**
  String get payTimeoutTitle;

  /// REQ-2 — 'don't pay again' is the most important sentence on this screen: a second payment while the first is unresolved is how someone is charged twice. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your bank hasn\'t told us either way. Don\'t pay again — check your messages from your bank, and we\'ll email you as soon as we know.'**
  String get payTimeoutBody;

  /// REQ-2 — asks the server once more. A GET, so it is safe; it is not a second payment.
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get payTimeoutCheck;

  /// REQ-2 / SF-26 — every outcome screen has a way onward.
  ///
  /// In en, this message translates to:
  /// **'Back to my request'**
  String get payBackToRequest;

  /// REQ-2 / FR-REQ-09 — the cancellation and reschedule policy, headed plainly.
  ///
  /// In en, this message translates to:
  /// **'If you need to cancel or move this'**
  String get payPolicyTitle;

  /// REQ-2 / FR-REQ-09 — shown while the policy text is unconfirmed. The terms are the Client's; inventing them would be the Developer writing a refund policy. See WN-046.
  ///
  /// In en, this message translates to:
  /// **'We\'ll show the cancellation and reschedule terms here before you pay.'**
  String get payPolicyUnavailable;

  /// REQ-2 / FR-REQ-09 — stated plainly BEFORE confirmation, and affirmatively acknowledged rather than assumed from continuing.
  ///
  /// In en, this message translates to:
  /// **'I understand the cancellation terms'**
  String get payPolicyAcknowledge;

  /// REQ-2 / INT-06 — the merchant configuration and sandbox are Client-supplied. Says the app cannot, never that the user did something wrong.
  ///
  /// In en, this message translates to:
  /// **'We can\'t take payments in the app yet'**
  String get payUnavailableTitle;

  /// REQ-2 / SF-26 — a forward path rather than a dead end.
  ///
  /// In en, this message translates to:
  /// **'Payment isn\'t switched on here yet. Get help and we\'ll take you through it.'**
  String get payUnavailableBody;

  /// REQ-2 / FR-REQ-07 — why the payment control is unavailable once a payment has succeeded. SF-08 requires a disabled control to say why; without this the user taps a dead button and concludes the app is broken — on the one screen where they most need certainty.
  ///
  /// In en, this message translates to:
  /// **'You\'ve already paid for this. There\'s nothing more to do.'**
  String get payAlreadyPaid;

  /// REQ-2 — why the control is unavailable while a request is in flight (SF-08, FR-GEN-09).
  ///
  /// In en, this message translates to:
  /// **'Setting up your payment'**
  String get paySubmitting;

  /// SGN-1 — the holding screen for onboarding intent (b). The flow's shape is a Client determination (Annex E open item #24) and FR-SGN-01 forbids building on an assumed answer, so intent (b) lands somewhere real and honest rather than on a route that does not exist. See WN-047.
  ///
  /// In en, this message translates to:
  /// **'Signing is coming soon'**
  String get signHoldingTitle;

  /// SGN-1 — says what the user chose, what is missing, and why they are seeing this. Never implies the user did something wrong. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You chose to sign a document rather than have one notarized. We\'re still setting that part up — it isn\'t ready yet, and we didn\'t want to send you somewhere that doesn\'t work.'**
  String get signHoldingBody;

  /// SGN-1 / SF-26 — a forward path. Offered rather than assumed: signing and notarizing are different things, and FR-SGN-01 exists because the product must not treat one as a variant of the other.
  ///
  /// In en, this message translates to:
  /// **'Have a document notarized instead'**
  String get signHoldingNotarize;

  /// SGN-1 / SF-26 — the second forward path, to FND-4 support, for a user whose need is genuinely signing.
  ///
  /// In en, this message translates to:
  /// **'Talk to us about signing'**
  String get signHoldingHelp;

  /// INV-1 / FR-INV-01 — while the token is being resolved. Named for what is happening rather than 'Loading' (FR-GEN-09).
  ///
  /// In en, this message translates to:
  /// **'Opening your invitation'**
  String get invOpeningTitle;

  /// INV-1 / FR-INV-05 — an unrecognised link. Says the app could not, never that the user did something wrong. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open that invitation'**
  String get invInvalidTitle;

  /// INV-1 / FR-INV-05 — names the commonest cause and gives two ways forward (SF-26).
  ///
  /// In en, this message translates to:
  /// **'The link may have been copied incompletely. Try opening it again from the email, or we can look it up for you.'**
  String get invInvalidBody;

  /// INV-1 / FR-INV-05 — an expired link. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That invitation has expired'**
  String get invExpiredTitle;

  /// INV-1 / FR-INV-05 — the fix is someone else's action, so it says whose and how small it is.
  ///
  /// In en, this message translates to:
  /// **'Invitations don\'t last forever. Ask the person who sent it to send a new one — it only takes them a moment.'**
  String get invExpiredBody;

  /// INV-1 / FR-INV-05 — an already-completed invitation. Reassuring: the user has done what was asked. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'You\'ve already signed this'**
  String get invCompletedTitle;

  /// INV-1 / FR-INV-05 — 'nothing more is needed' is what the user actually wants to know.
  ///
  /// In en, this message translates to:
  /// **'Nothing more is needed from you. You\'ll find the document in your list.'**
  String get invCompletedBody;

  /// INV-1 / FR-INV-05 — a revoked invitation. Passive, because who withdrew it and why is not ours to say. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'That invitation was withdrawn'**
  String get invRevokedTitle;

  /// INV-1 / FR-INV-05 — points at the person who can explain rather than guessing at a reason.
  ///
  /// In en, this message translates to:
  /// **'The person who sent it has cancelled it. If you were expecting to sign something, they\'ll know why.'**
  String get invRevokedBody;

  /// INV-1 / FR-INV-06 — the account mismatch. States the fact, no blame. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'This invitation is for a different email'**
  String get invMismatchTitle;

  /// INV-1 / FR-INV-06 — names BOTH addresses, because the user usually cannot remember which account they are in. Two resolution paths, so neither is a dead end (SF-26).
  ///
  /// In en, this message translates to:
  /// **'It was sent to {invited}, and you\'re signed in as {current}. Sign out and sign in with {invited} to continue, or ask for a new invitation to this address.'**
  String invMismatchBody(String invited, String current);

  /// INV-1 / FR-INV-06 — the first resolution path, naming the address so the user knows which to use.
  ///
  /// In en, this message translates to:
  /// **'Sign in as {invited}'**
  String invMismatchSwitch(String invited);

  /// INV-1 / INT-07 — no invitation-resolution contract exists. Says the app cannot, never that the link is bad — the user's link may be perfectly good. See WN-048.
  ///
  /// In en, this message translates to:
  /// **'We can\'t open invitations yet'**
  String get invUnavailableTitle;

  /// INV-1 / SF-26 — a human is the forward path while the contract is missing.
  ///
  /// In en, this message translates to:
  /// **'Opening invitations from a link isn\'t finished in the app yet. Get in touch and we\'ll find the document for you.'**
  String get invUnavailableBody;

  /// INV-1 / FR-INV-04 — the pending invitation as surfaced on Home and in the list.
  ///
  /// In en, this message translates to:
  /// **'Someone asked you to sign'**
  String get invPendingTitle;

  /// INV-1 / FR-INV-04 — names who and what, because 'you have a pending invitation' tells the user neither.
  ///
  /// In en, this message translates to:
  /// **'{sender} sent you {document} to sign.'**
  String invPendingBody(String sender, String document);

  /// INV-1 / FR-INV-04 — resolves in one step to the pending item.
  ///
  /// In en, this message translates to:
  /// **'Open the document'**
  String get invOpenAction;

  /// INV-1 / FR-INV-05 — one-tap human help on every error screen.
  ///
  /// In en, this message translates to:
  /// **'Get help with this invitation'**
  String get invGetHelp;

  /// VID-1 — verbatim from Annex A-2 screen 6.
  ///
  /// In en, this message translates to:
  /// **'Your notary session is ready!'**
  String get vidLobbyTitle;

  /// VID-1 — verbatim from Annex A-2 screen 6.
  ///
  /// In en, this message translates to:
  /// **'Your notary is now available.'**
  String get vidLobbySubtitle;

  /// Lobby heading shown to the lawyer (the host) of a notarisation. The client's heading, vidLobbyTitle, says the notary is available, which is the wrong way round for the notary.
  ///
  /// In en, this message translates to:
  /// **'Your session is ready'**
  String get vidLobbyHostTitle;

  /// Lobby subtitle shown to the lawyer (the host) of a notarisation.
  ///
  /// In en, this message translates to:
  /// **'Check your setup, then join your client.'**
  String get vidLobbyHostSubtitle;

  /// CON-11 — the lobby heading for a consultation; vidLobbyTitle calls it a notary session.
  ///
  /// In en, this message translates to:
  /// **'Your consultation'**
  String get vidLobbyConsultationTitle;

  /// CON-11 — a confirmed consultation may be started any time before its window ends (computeCanStart). {time} is the end of the window, date and time.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer can start it any time until {time}.'**
  String vidLobbyConsultationOpen(String time);

  /// CON-DEV-17 item 3 — the lobby line for a consultation the lawyer has already opened (lobbyCheck admits only in_session). Replaces vidLobbyConsultationOpen, which said the lawyer "can start it" after they had. Same words as docStatusSessionLiveDetailConsultation.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer is waiting for you.'**
  String get vidLobbyConsultationStarted;

  /// CON-11 — replaces vidLobbyDuration (a notarisation estimate) with the consultation's own booked length. {length} is a whole phrase from ConsultationDuration.labelOf.
  ///
  /// In en, this message translates to:
  /// **'Booked for {length}.'**
  String vidLobbyConsultationLength(String length);

  /// CON-11 — a confirmed consultation whose window ended before it was started.
  ///
  /// In en, this message translates to:
  /// **'The time for this consultation has passed'**
  String get vidLobbyConsultationClosedTitle;

  /// CON-11 — says what the client can actually do. The server's own advice, Reschedule to continue, names a route a consultation cannot use (per-signer rescheduling is refused). {time} is the end of the window.
  ///
  /// In en, this message translates to:
  /// **'It was booked until {time}. A consultation can\'t be moved to a new time, but you can book a new one or message your lawyer.'**
  String vidLobbyConsultationClosedBody(String time);

  /// CON-11 — the lobby's Reschedule action for a consultation, which opens a new request rather than moving this one.
  ///
  /// In en, this message translates to:
  /// **'Book a new consultation'**
  String get vidLobbyConsultationBookNew;

  /// CON-11 — opens Messages from a closed consultation.
  ///
  /// In en, this message translates to:
  /// **'Message your lawyer'**
  String get vidLobbyConsultationMessage;

  /// CON-11 — the lawyer's start refusal for a consultation whose window ended, in place of vidLobbyStartWindow.
  ///
  /// In en, this message translates to:
  /// **'This consultation\'s time has passed, so it can\'t be started. The client can book a new one.'**
  String get vidLobbyConsultationClosedEnp;

  /// VID-1 — verbatim from Annex A-2 screen 6. Sets the expectation before the user commits to a video call.
  ///
  /// In en, this message translates to:
  /// **'The session usually takes 10-15 minutes.'**
  String get vidLobbyDuration;

  /// VID-1 / WN-244 — the length the ENP actually booked, which replaces the generic estimate whenever the appointment states one. The estimate was written for a notarisation and was shown over a 90-minute consultation too.
  ///
  /// In en, this message translates to:
  /// **'This session is booked for {duration}.'**
  String vidLobbyBookedFor(Object duration);

  /// VID-1 / FR-VID-03 — the single large unmistakable action, verbatim from Annex A-2 screen 6.
  ///
  /// In en, this message translates to:
  /// **'Join session'**
  String get vidLobbyJoin;

  /// VID-1 — verbatim from Annex A-2 screen 6. A way out that is not abandoning the request (SF-26).
  ///
  /// In en, this message translates to:
  /// **'Reschedule'**
  String get vidLobbyReschedule;

  /// VID-1 / FR-VID-01 — heads the readiness checks. Framed as doing it together, because the user story is about the app checking WITH them. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Let\'s check everything works'**
  String get vidLobbyChecksTitle;

  /// VID-1 / FR-VID-01 — check name.
  ///
  /// In en, this message translates to:
  /// **'Camera'**
  String get vidCheckCamera;

  /// VID-1 / FR-VID-01 — check name.
  ///
  /// In en, this message translates to:
  /// **'Microphone'**
  String get vidCheckMicrophone;

  /// Session lobby: the service is reachable; not a video bandwidth measurement.
  ///
  /// In en, this message translates to:
  /// **'Connected'**
  String get vidConnectionReachable;

  /// VID-1 / FR-VID-01 — check name.
  ///
  /// In en, this message translates to:
  /// **'Connection'**
  String get vidCheckConnection;

  /// VID-1 / FR-VID-01 — check name.
  ///
  /// In en, this message translates to:
  /// **'Battery'**
  String get vidCheckBattery;

  /// VID-1 / FR-VID-01 / SF-07 — the state in words, paired with an icon, never a green dot alone.
  ///
  /// In en, this message translates to:
  /// **'Ready'**
  String get vidCheckPassed;

  /// VID-1 / FR-VID-01 — a failed check. Not 'Error': something needs doing, and the next line says what.
  ///
  /// In en, this message translates to:
  /// **'Needs attention'**
  String get vidCheckFailed;

  /// VID-1 / FR-VID-01 — a check that could not run. Its own state: claiming a camera works when we never asked is worse than saying we do not know.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t check this'**
  String get vidCheckUnknown;

  /// VID-1 — a check in progress.
  ///
  /// In en, this message translates to:
  /// **'Checking'**
  String get vidCheckChecking;

  /// VID-1 / FR-VID-01 / SEC-10 — the one-line fix for a previously denied camera permission, paired with the one-tap Settings route the criterion requires.
  ///
  /// In en, this message translates to:
  /// **'Turn on camera access for NotarioPH in Settings, then come back.'**
  String get vidFixCameraDenied;

  /// VID-1 / FR-VID-01 / SEC-10 — the one-line fix for a denied microphone permission.
  ///
  /// In en, this message translates to:
  /// **'Turn on microphone access for NotarioPH in Settings, then come back.'**
  String get vidFixMicrophoneDenied;

  /// VID-1 — the commonest cause of a camera that is permitted but unusable, and the fix in one line.
  ///
  /// In en, this message translates to:
  /// **'Close any other app that might be using your camera, then check again.'**
  String get vidFixCameraUnavailable;

  /// VID-1 — one line, one action.
  ///
  /// In en, this message translates to:
  /// **'Unplug any headset and check again, or use the audio-only option below.'**
  String get vidFixMicrophoneUnavailable;

  /// VID-1 / NFR-OFF-05 — the one-line fix for a weak connection. Two options because one of them is usually unavailable.
  ///
  /// In en, this message translates to:
  /// **'Move closer to your wifi router, or switch to mobile data.'**
  String get vidFixConnectionWeak;

  /// VID-1 — offline is not a weak connection, and the fix is different.
  ///
  /// In en, this message translates to:
  /// **'You\'re not connected right now. Reconnect and we\'ll check again.'**
  String get vidFixConnectionOffline;

  /// VID-1 / FR-VID-01 — says why, because a battery warning without a reason reads as fussy.
  ///
  /// In en, this message translates to:
  /// **'Plug your phone in before you start — video calls use a lot of battery.'**
  String get vidFixBatteryLow;

  /// VID-1 — an unrunnable check never blocks joining. Blocking on a check that could not run would strand a user whose equipment is perfectly fine.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t check this one. You can still join, and we\'ll help if anything goes wrong.'**
  String get vidFixUnknown;

  /// VID-1 / SEC-10 — the one-tap route to the OS settings page, for a permission the user previously denied.
  ///
  /// In en, this message translates to:
  /// **'Open Settings'**
  String get vidOpenSettings;

  /// VID-1 — re-runs the checks after the user has fixed something.
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get vidCheckAgain;

  /// VID-1 / FR-VID-02 — the self-view confirmation, asked as a question the user answers rather than a preview they are left to judge.
  ///
  /// In en, this message translates to:
  /// **'Can you see yourself?'**
  String get vidSelfViewTitle;

  /// VID-1 / FR-VID-02 — the confirmation. Explicit, because a preview the user did not look at is not a check.
  ///
  /// In en, this message translates to:
  /// **'Yes, I can see myself'**
  String get vidSelfViewConfirm;

  /// NTF-9 / `WN-283` — how much of the inbox is drawn, under the last row. NTF-17 never prunes unread entries, so an inbox nobody opens has no ceiling.
  ///
  /// In en, this message translates to:
  /// **'Showing {shown} of {total} notifications.'**
  String notShowingCount(int shown, int total);

  /// NTF-9 / `WN-283` — draws the next page of rows.
  ///
  /// In en, this message translates to:
  /// **'Show more notifications'**
  String get notShowMore;

  /// DOC-2 / `WN-284` — the filter chip for this pile: the file is still being scanned. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Checking'**
  String get docChipChecking;

  /// DOC-2 / `WN-284` — the filter chip for this pile: scanning refused the file. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Needs a copy'**
  String get docChipNeedsCopy;

  /// DOC-2 / `WN-284` — the filter chip for this pile: sent, and waiting on a notary or a lawyer — one pile for both, so the chip names neither. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get docChipWaiting;

  /// DOC-2 / `WN-284` — the filter chip for this pile: notaries have bid in the open pool and the user has to compare them. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Offers'**
  String get docChipOffers;

  /// DOC-2 / `WN-284` — the filter chip for this pile: one notary has answered with a price. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Quote'**
  String get docChipQuote;

  /// DOC-2 / `WN-284` — the filter chip for this pile: a consultation with a time on it. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Booked'**
  String get docChipBooked;

  /// UI pass 2026-10-14 — a session the server still calls live whose booked time ended over two hours ago. Replaces 'Join now' so a row never invites the client into an empty room; it says what is true rather than that something failed.
  ///
  /// In en, this message translates to:
  /// **'Session time has passed'**
  String get docStatusSessionEnded;

  /// UI pass 2026-10-14 — the filter chip for sessions whose time has passed; short for the same reason as the other chips. Spoken in full as the row's own badge.
  ///
  /// In en, this message translates to:
  /// **'Time passed'**
  String get docChipSessionEnded;

  /// MQA-6 — a session the server has closed without the notarial book being signed (time limit, or a signer gone before the book), so nothing was notarized. Neutral rather than a failure: it says what happened and does not claim a notarial act.
  ///
  /// In en, this message translates to:
  /// **'Session ended'**
  String get docStatusSessionEndedUnnotarized;

  /// MQA-6 — the filter chip for sessions that ended without a notarization; already short, so the same words as the badge.
  ///
  /// In en, this message translates to:
  /// **'Session ended'**
  String get docChipSessionEndedUnnotarized;

  /// DOC-2 / `WN-284` — the filter chip for this pile: the session is running — the full wording is already short, and shortening it further would lose the instruction. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Join now'**
  String get docChipJoinNow;

  /// DOC-2 / `WN-284` — the filter chip for this pile: the document is waiting for the user's signature. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'To sign'**
  String get docChipToSign;

  /// DOC-2 / `WN-284` — the filter chip for this pile: someone else's document, which the user has been asked to sign. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Invited'**
  String get docChipInvited;

  /// DOC-2 / `WN-284` — the filter chip for this pile: finished and sealed. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Notarized'**
  String get docChipNotarized;

  /// DOC-2 / `WN-284` — the filter chip for this pile: a consultation that has happened. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get docChipCompleted;

  /// DOC-2 / `WN-284` — the filter chip for this pile: the row's own badge keeps the gentler wording; a filter chip is a pile, not a verdict about someone's document. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get docChipExpired;

  /// DOC-2 / `WN-284` — the filter chip for this pile: cancelled by either side. Short because the row of chips wraps to four lines on a 390pt phone when every chip carries its full sentence, and the full wording is on every row's own badge, which is where it is the thing being said. The chip is still spoken in full.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get docChipCancelled;

  /// DOC-2 / `WN-286` — the Notarizations tab with nothing in it. A tab is a destination and is always drawn, so each one has to explain its own emptiness rather than leaving a blank screen (FR-GEN-09).
  ///
  /// In en, this message translates to:
  /// **'No notarizations yet. Send a document and a notary will quote for it.'**
  String get docListEmptyNotarizations;

  /// DOC-2 / `WN-286` — the Consultations tab with nothing in it. Says what a consultation is, because the user reading this line is the one who has never booked one.
  ///
  /// In en, this message translates to:
  /// **'No consultations yet. Book one to talk a document through with a lawyer before it is signed.'**
  String get docListEmptyConsultations;

  /// DOC-2 / `WN-284` — one of the two product chips in the filter row, beside the statuses. Plural, because the chip names a pile rather than a booking.
  ///
  /// In en, this message translates to:
  /// **'Notarizations'**
  String get docListKindNotarizations;

  /// DOC-2 / `WN-284` — narrows the list to consultations: the other product, which until now could only be found through the two statuses that happen to name it.
  ///
  /// In en, this message translates to:
  /// **'Consultations'**
  String get docListKindConsultations;

  /// DOC-2 / `WN-283` — how much of the list is drawn, under the last row. No noun for the rows: they are notarisations under one tab and consultations under the other, and a consultation may carry no document (`WN-287`).
  ///
  /// In en, this message translates to:
  /// **'Showing {shown} of {total}.'**
  String docListShowingCount(int shown, int total);

  /// DOC-2 / `WN-283` — draws the next page of rows. No noun: the rows are notarisations under one tab and consultations under the other (`WN-287`).
  ///
  /// In en, this message translates to:
  /// **'Show more'**
  String get docListShowMore;

  /// VID-1 / FR-VID-02 — what the self-view preview is, for a screen reader. The picture itself cannot be described, so the node says what it shows.
  ///
  /// In en, this message translates to:
  /// **'Your camera — this is how your notary will see you.'**
  String get vidSelfViewLabel;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `vidSelfViewLabel`. In a consultation the other side of the call is a lawyer.
  ///
  /// In en, this message translates to:
  /// **'Your camera — this is how your lawyer will see you.'**
  String get vidSelfViewLabelConsultation;

  /// MQA-10 walk 10/29 — the self-view label when the viewer is the notary or lawyer hosting the session. The client's line told the notary 'this is how your notary will see you'.
  ///
  /// In en, this message translates to:
  /// **'Your camera. This is how your client will see you.'**
  String get vidSelfViewLabelHost;

  /// VID-1 / FR-VID-02 — while the camera is being opened, so the empty frame is explained rather than left blank (FR-GEN-09).
  ///
  /// In en, this message translates to:
  /// **'Opening your camera…'**
  String get vidSelfViewStarting;

  /// VID-1 / FR-VID-02 — the preview could not open. It never blocks joining: a test that could not run says nothing about the equipment.
  ///
  /// In en, this message translates to:
  /// **'Your camera preview could not start. You can still join — your notary will tell you if they cannot see you.'**
  String get vidSelfViewUnavailable;

  /// MQA-10, iOS 11/3 — vidSelfViewUnavailable for the notary or lawyer hosting the session. The client's line told the notary 'your notary will tell you'.
  ///
  /// In en, this message translates to:
  /// **'Your camera preview could not start. You can still join — your client will tell you if they cannot see you.'**
  String get vidSelfViewUnavailableHost;

  /// VID-1 / FR-VID-02 — the audio test. Names what to do, because 'test your microphone' leaves the user waiting for something to happen. The app now measures the input, so the question asks what it can actually answer rather than promising playback.
  ///
  /// In en, this message translates to:
  /// **'Say something — can we hear you?'**
  String get vidAudioTestTitle;

  /// VID-1 / FR-VID-02 — the audio confirmation.
  ///
  /// In en, this message translates to:
  /// **'Yes, I can be heard'**
  String get vidAudioTestConfirm;

  /// VID-1 / FR-VID-02 — what the meter is, before anything has been heard.
  ///
  /// In en, this message translates to:
  /// **'The bars move while you speak.'**
  String get vidAudioTestSpeak;

  /// VID-1 / FR-VID-02 — the microphone has registered a voice. A live region, so it is announced rather than only drawn.
  ///
  /// In en, this message translates to:
  /// **'We can hear you.'**
  String get vidAudioTestHeard;

  /// VID-1 / FR-VID-02 — the microphone could not be opened for the test. As with the camera, it never blocks joining.
  ///
  /// In en, this message translates to:
  /// **'The microphone test could not start. You can still join — check the microphone row above if your notary cannot hear you.'**
  String get vidAudioTestUnavailable;

  /// MQA-10, iOS 11/3 — vidAudioTestUnavailable for the notary or lawyer hosting the session.
  ///
  /// In en, this message translates to:
  /// **'The microphone test could not start. You can still join — check the microphone row above if your client cannot hear you.'**
  String get vidAudioTestUnavailableHost;

  /// VID-1 / FR-VID-02 / SF-08 — why the Join action is unavailable. The criterion says the confirmation happens BEFORE joining.
  ///
  /// In en, this message translates to:
  /// **'Confirm you can be seen and heard before joining.'**
  String get vidReadinessPending;

  /// VID-1 / NFR-OFF-05 — the pre-session warning.
  ///
  /// In en, this message translates to:
  /// **'Your connection looks weak'**
  String get vidPoorConnectionTitle;

  /// VID-1 / NFR-OFF-05 — the second clause matters most: a user offered audio-only will refuse it unless told the session is still valid.
  ///
  /// In en, this message translates to:
  /// **'Video may freeze. You can join with audio only — the notary can still verify you and the session still counts.'**
  String get vidPoorConnectionBody;

  /// VID-1 / NFR-OFF-05 — the fallback, offered where the provider supports it.
  ///
  /// In en, this message translates to:
  /// **'Join with audio only'**
  String get vidAudioOnlyJoin;

  /// VID-1 — the backend requires a guest to have a linked Google account before joining (sessions.service.ts, guest_requires_google). Says the one thing that unblocks them.
  ///
  /// In en, this message translates to:
  /// **'You\'ll need to sign in with Google first'**
  String get vidLobbyGoogleRequiredTitle;

  /// VID-1 / SF-26 — the forward path is a person until Google sign-in exists in the app (WN-090).
  ///
  /// In en, this message translates to:
  /// **'To join as a guest, your account needs to be connected to Google. Get in touch and we\'ll help you set that up before your session.'**
  String get vidLobbyGoogleRequiredBody;

  /// VID-1 — the lobby's identity liveness row. Named for what it proves rather than for the provider running it (WN-191).
  ///
  /// In en, this message translates to:
  /// **'Identity check'**
  String get vidCheckLiveness;

  /// VID-1 / FR-VID-01 — the one-line fix. Says what the check is and why it is not optional, because the server refuses the join without it.
  ///
  /// In en, this message translates to:
  /// **'A quick selfie confirms you\'re the account holder. Your notary can\'t start without it.'**
  String get vidFixLivenessRequired;

  /// VID-1 — a refusal is not the same sentence as "not done yet": the user has already tried, and the fix names the usual cause rather than repeating the instruction.
  ///
  /// In en, this message translates to:
  /// **'That check didn\'t pass. Try again somewhere brighter, with your face fully in frame.'**
  String get vidFixLivenessRefused;

  /// VID-1 — starts the provider's hosted check. First person, because the user is confirming themselves.
  ///
  /// In en, this message translates to:
  /// **'Verify my identity'**
  String get vidLivenessVerify;

  /// VID-1 — while the provider is being opened, so a tap that takes a moment does not read as a tap that did nothing.
  ///
  /// In en, this message translates to:
  /// **'Opening…'**
  String get vidLivenessOpening;

  /// VID-1 / SF-26 — the provider could not be reached. Offers a person, never blames the user's device.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open the identity check. Get in touch and we\'ll help you through it.'**
  String get vidLivenessCouldNotOpen;

  /// VID-1 — confirms the check passed and names what it unblocks, so the user knows the wait is over.
  ///
  /// In en, this message translates to:
  /// **'Identity confirmed. You can join now.'**
  String get vidLivenessPassed;

  /// VID-1 — a closed gate whose specific reason has no approved copy yet. Says only what is certainly true rather than guessing (WN-090).
  ///
  /// In en, this message translates to:
  /// **'We can\'t let you into this session'**
  String get vidLobbyGateBlockedTitle;

  /// VID-1 / SF-26 — general but honest, and never blames the user's equipment.
  ///
  /// In en, this message translates to:
  /// **'Something about this session means we can\'t let you in right now. Get in touch and we\'ll sort it out with you.'**
  String get vidLobbyGateBlockedBody;

  /// VID-1 — the join did not go through. Was "we can't start video sessions yet", which stopped being true when INT-04 was wired (WN-193): a backend that was simply down told the user the feature did not exist. Says the app could not, never that the user's equipment is at fault.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t start your session'**
  String get vidLobbyUnavailableTitle;

  /// VID-1 / SF-26 — the retry comes first because most of these are transient, and a person second. The specific server reason replaces this line whenever there is one.
  ///
  /// In en, this message translates to:
  /// **'Something stopped us opening the video. Try again in a moment — if it keeps happening, get in touch and we\'ll sort it out with you.'**
  String get vidLobbyUnavailableBody;

  /// VID-2 — the camera control when the device has none, or the permission was refused. Names the state rather than offering an action that cannot work (WN-089, WN-198).
  ///
  /// In en, this message translates to:
  /// **'No camera'**
  String get vidControlCameraUnavailable;

  /// VID-2 / NFR-OFF-05 — says what the user has, why, and that it is sufficient. The last clause matters: a client mid-notarisation needs to know an audio-only session is still valid.
  ///
  /// In en, this message translates to:
  /// **'Audio only — this device has no camera we can use. Your notary can still hear you, and the session still counts.'**
  String get vidAudioOnlyNotice;

  /// VID-2 — the microphone control when the device has none, or the permission was refused. Names the state rather than offering a mute that does nothing (WN-089, WN-200).
  ///
  /// In en, this message translates to:
  /// **'No microphone'**
  String get vidControlMicUnavailable;

  /// VID-2 / SF-26 — both tracks failed, which is the iOS Simulator. Says what still works before what does not, and offers a person, because a notarial act the client cannot speak in needs one.
  ///
  /// In en, this message translates to:
  /// **'This device can\'t send audio or video. You\'re in the session and can see and hear your notary — get in touch if you need to speak to them.'**
  String get vidNoMediaNotice;

  /// VID-2 — the client is in the room and nobody else is, and nobody else has been. Distinct from vidNotaryDroppedTitle, which claims a connection was lost (WN-202).
  ///
  /// In en, this message translates to:
  /// **'Waiting for your notary to join'**
  String get vidNotaryNotJoinedTitle;

  /// VID-2 — confirms the user's own side is fine before saying what to do, because the first thing someone alone in a meeting doubts is whether they joined correctly. Tells them to stay, since leaving is the failure this screen exists to prevent.
  ///
  /// In en, this message translates to:
  /// **'You\'re connected and in the right place. They\'ll appear here as soon as they join — please stay on this screen.'**
  String get vidNotaryNotJoinedBody;

  /// VID-2 / WN-229 — the Android notification title while the screen is being shared. Android requires a permanent notification for media projection; it is the only thing telling a user their screen is still being captured once they leave the app, so it says the fact rather than the app's name.
  ///
  /// In en, this message translates to:
  /// **'Sharing your screen'**
  String get vidShareServiceTitle;

  /// VID-2 / WN-229 — the body of that notification. Names where to stop it, because the notification itself cannot be dismissed while capture is running.
  ///
  /// In en, this message translates to:
  /// **'Your notarial session can see your screen. Tap Stop sharing in the session to end it.'**
  String get vidShareServiceBody;

  /// VID-2 / WN-229 — the session control that starts publishing this device's screen. Drawn only where the platform can do it; absent, never disabled, on a build that cannot.
  ///
  /// In en, this message translates to:
  /// **'Share screen'**
  String get vidControlShare;

  /// VID-2 / WN-229 — the same control while sharing. Says what the tap will do, not what is currently true, like the microphone and camera labels.
  ///
  /// In en, this message translates to:
  /// **'Stop sharing'**
  String get vidControlStopShare;

  /// VID-2 / WN-229 — shown while this device is sharing. The counterpart of vidScreenShareNotice, which is about the notary's screen; a user who cannot tell whose screen is on the stage cannot tell whether they are still exposing theirs.
  ///
  /// In en, this message translates to:
  /// **'You are sharing your screen'**
  String get vidOwnScreenShareNotice;

  /// VID-2 — states that the main view is a shared screen rather than leaving the user to work it out from the picture (SF-07). Named as the notary's, because it is their document being shown (WN-204).
  ///
  /// In en, this message translates to:
  /// **'Your notary is sharing their screen'**
  String get vidScreenShareNotice;

  /// VID-2 — the small tile's action when the shared screen holds the main view. Says what tapping does, never just "switch".
  ///
  /// In en, this message translates to:
  /// **'Show your notary instead'**
  String get vidSwapToCamera;

  /// VID-2 — the small tile's action when the notary's camera holds the main view.
  ///
  /// In en, this message translates to:
  /// **'Show the shared screen instead'**
  String get vidSwapToScreen;

  /// VID-2 — opens the in-session message panel. Named for what it holds, not for the act of chatting, because this is a record of a legal proceeding (WN-205).
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get vidChatOpen;

  /// VID-2 — the unread count, spoken. A badge alone would carry the meaning in a dot, which SF-07 forbids.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 unread message} other{{count} unread messages}}'**
  String vidChatUnread(int count);

  /// VID-2 — the empty panel. Says who writes here and when, so a silent panel is not read as a broken one.
  ///
  /// In en, this message translates to:
  /// **'No messages yet. Anything your notary types during the session appears here.'**
  String get vidChatEmpty;

  /// VID-2 — the message field's label.
  ///
  /// In en, this message translates to:
  /// **'Type a message'**
  String get vidChatHint;

  /// VID-2 — sends the typed message.
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get vidChatSend;

  /// VID-2 — dismisses the panel and returns to the session. Names what closing does, since the session continues behind it.
  ///
  /// In en, this message translates to:
  /// **'Close messages'**
  String get vidChatClose;

  /// VID-2 / SF-26 — a failed send keeps the text in the field, and says so. Losing a sentence a client typed during a notarisation is worse than the failure itself.
  ///
  /// In en, this message translates to:
  /// **'That message didn\'t send. Check your connection and try again — nothing you typed has been lost.'**
  String get vidChatFailed;

  /// VID-2 — opens signing when the notary has started it. Present tense and immediate, because it appears only while the notary is waiting for this signature (WN-209).
  ///
  /// In en, this message translates to:
  /// **'Sign now'**
  String get vidSignNow;

  /// VID-2 / WN-294 — heads the list of documents in a session that carries more than one. A position rather than a count, because the signer is being told where they are in a sequence they have to finish.
  ///
  /// In en, this message translates to:
  /// **'Document {position} of {total}'**
  String vidDocsQueueTitle(int position, int total);

  /// VID-2 / WN-294 — names a document the server returned without a display name. Numbered rather than left blank, so every row in the list can be referred to out loud on the call.
  ///
  /// In en, this message translates to:
  /// **'Document {position}'**
  String vidDocsUnnamed(int position);

  /// VID-2 / WN-294 — this document is waiting for this signer. The shortest form, because it sits at the end of a row holding a file name.
  ///
  /// In en, this message translates to:
  /// **'Your turn'**
  String get vidDocsStateYourTurn;

  /// VID-2 / WN-294 / WN-220 — the notary has not plotted the signature fields on this document yet, so the server will refuse a signing link for it. Names who is working rather than saying "not ready", which reads as broken.
  ///
  /// In en, this message translates to:
  /// **'Notary preparing'**
  String get vidDocsStateAwaitingNotary;

  /// VID-2 / WN-294 — assigned, but someone ahead of this signer has not finished this document.
  ///
  /// In en, this message translates to:
  /// **'Waiting for others'**
  String get vidDocsStateWaitingOthers;

  /// VID-2 / WN-294 — this signer's signature is on this document. Says what they did, not what the act has reached: the notarisation may still be in progress.
  ///
  /// In en, this message translates to:
  /// **'Signed'**
  String get vidDocsStateSigned;

  /// VID-2 / WN-294 — a party refused this document, so it will not be notarised. Shown per document because a refusal on one does not end the others.
  ///
  /// In en, this message translates to:
  /// **'Declined'**
  String get vidDocsStateDeclined;

  /// VID-2 / WN-294 — this signer is not on this document's roster. Said rather than hidden: the document is in their session and they can see it listed.
  ///
  /// In en, this message translates to:
  /// **'Not yours to sign'**
  String get vidDocsStateNotYours;

  /// VID-2 / WN-294 / SF-30 — says the rows are controls. The list moves to the next document on its own, so without this the rows read as a read-only summary.
  ///
  /// In en, this message translates to:
  /// **'Tap a document to open it'**
  String get vidDocsSwitchHint;

  /// VID-2 / SF-26 — the server refused without a sentence we can show. Names the notary as the way forward, because during a session they are the fastest one (WN-211).
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open your signing link just yet. Your notary is still here — ask them, and they can start it from their side.'**
  String get vidSignRefusedUnknown;

  /// VID-2 — the signing sheet's heading. Named apart from `vidSignTitle` because both keys existed with that name and the second silently won, so the sheet was headed "Review & Sign" (WN-218).
  ///
  /// In en, this message translates to:
  /// **'Sign this document'**
  String get vidSignSheetTitle;

  /// VID-2 / WN-219 — heads the statement a signer acknowledges before the signing page opens. Names the moment rather than the mechanism, because the signer has just pressed Sign and needs to know why they are not signing yet.
  ///
  /// In en, this message translates to:
  /// **'Before you sign'**
  String get vidSignAcknowledgeTitle;

  /// VID-2 / SF-30 / WN-219 — dismisses the acknowledgement sheet without recording it. Named for what it closes, so nobody reads it as declining the act.
  ///
  /// In en, this message translates to:
  /// **'Close this statement'**
  String get vidSignAcknowledgeClose;

  /// VID-2 — records the acknowledgement. The statement itself is fetched from the server, never composed in the app: it is the record of intent in a notarial act and its wording belongs to whoever is accountable for the act.
  ///
  /// In en, this message translates to:
  /// **'I acknowledge this'**
  String get vidSignAcknowledgeConfirm;

  /// VID-2 / SF-26 — the server holds no wording for this act. Refuses rather than inventing one, and offers a person.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load the statement you need to acknowledge. Get in touch — your notary can continue this with you.'**
  String get vidSignAcknowledgeMissing;

  /// VID-2 / SF-08 — why the acknowledge button is briefly unavailable. One acknowledgement, entered once, against a notarial act.
  ///
  /// In en, this message translates to:
  /// **'Recording your acknowledgement…'**
  String get vidSignAcknowledging;

  /// VID-2 — between the acknowledgement and the signing page appearing.
  ///
  /// In en, this message translates to:
  /// **'Opening the signing page…'**
  String get vidSignOpening;

  /// VID-2 / SF-26 — says the session is not lost, because a failure here mid-act reads as the whole notarisation collapsing.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open the signing page. Your notary is still here — get in touch and they\'ll continue with you.'**
  String get vidSignFailed;

  /// QSIGN — the in-app signing or plotting page did not accept the app's session and sent the user to the web sign-in page.
  ///
  /// In en, this message translates to:
  /// **'The signing page asked you to sign in again. Close it, sign out and back in, then try again.'**
  String get vidSignSignInRequired;

  /// VID-2 — dismisses the signing sheet and returns to the session, which is still running behind it.
  ///
  /// In en, this message translates to:
  /// **'Close signing'**
  String get vidSignClose;

  /// VID-2 — why the action is not available yet. SF-08: a control that cannot act says why rather than being silently absent.
  ///
  /// In en, this message translates to:
  /// **'Your notary hasn\'t started signing yet. They\'ll ask when the document is ready.'**
  String get vidSignNotReady;

  /// VID-2 / WN-218 — signing is sequential and the server enforces the order. Names the person rather than saying "please wait", because a signer who knows who they are waiting for can ask them on the call.
  ///
  /// In en, this message translates to:
  /// **'Waiting for {name} to sign first. We\'ll tell you the moment it\'s your turn.'**
  String vidSignWaitingTurn(String name);

  /// VID-2 / WN-218 — the same wait, when the roster does not name who is ahead.
  ///
  /// In en, this message translates to:
  /// **'Another signer is going first. We\'ll tell you the moment it\'s your turn.'**
  String get vidSignWaitingTurnUnknown;

  /// VID-2 / WN-218 — how far the document has got. A count rather than a bar: the signer wants to know how many people are left, not a proportion.
  ///
  /// In en, this message translates to:
  /// **'{signed} of {total} signatures done'**
  String vidSignProgress(num signed, num total);

  /// VID-2 / WN-218 — between the signing page closing and the server confirming. Named for what is happening rather than "please wait", because this step unblocks the next signer.
  ///
  /// In en, this message translates to:
  /// **'Recording your signature…'**
  String get vidSignRecording;

  /// VID-2 / WN-218 — confirms the thing the signer cannot see: that the server was told, and the queue has moved.
  ///
  /// In en, this message translates to:
  /// **'Your signature is recorded. The next signer can go ahead.'**
  String get vidSignRecorded;

  /// MQA-10, iOS 11/3 — vidSignRecorded for the last signer, usually the notary: there is no next signer to go ahead.
  ///
  /// In en, this message translates to:
  /// **'Your signature is recorded. Everyone has signed.'**
  String get vidSignRecordedLast;

  /// VID-2 / SF-26 / WN-218 — a cancelled or expired signing session. Says plainly that no signature exists, because the app used to claim one did, and offers the retry rather than describing the failure.
  ///
  /// In en, this message translates to:
  /// **'The signing page closed without recording a signature. Nothing is lost — you can open it and sign again.'**
  String get vidSignNotRecorded;

  /// VID-2 / SF-26 / WN-218 — a refusal ends the act. Distinguished from a delay on purpose: a screen still saying "waiting for the others" would be telling the signer to wait for something that will never come.
  ///
  /// In en, this message translates to:
  /// **'Someone declined this document, so it can\'t be notarised. Your notary is still here and will explain what happens next.'**
  String get vidSignDeclinedByParty;

  /// VID-2 / WN-233 — shown to a party who has signed while the notary has not. The book entry now waits for the whole act to be signed, so without this the control simply is not there and the wait has no stated reason. Names what is happening and what follows it.
  ///
  /// In en, this message translates to:
  /// **'Your signature is recorded. Your notary is signing now, and the notarial book opens straight after.'**
  String get vidSignWaitingNotary;

  /// VID-2 / WN-240 — shown while the sealed PDF is being fetched for sharing, which is a network read and not instant. Says what is happening so a tap that has not finished does not read as a tap that did nothing.
  ///
  /// In en, this message translates to:
  /// **'Getting your notarised document…'**
  String get vidDocumentPreparing;

  /// VID-2 / WN-240 — confirms the handover once the system sheet has been offered, so the signer knows the document reached their phone.
  ///
  /// In en, this message translates to:
  /// **'Your notarised document is ready to save or share.'**
  String get vidDocumentReady;

  /// VID-2 / WN-218 — the document is fully signed. Names what the notary is doing so the wait has a reason.
  ///
  /// In en, this message translates to:
  /// **'Everyone has signed. Your notary is completing the notarisation now.'**
  String get vidSignAllDone;

  /// VID-2 / WN-220 — the document has no signature fields yet, so the server would refuse a signing link. Says who is acting and that the wait ends on its own, because the signer has nothing to fix and no reason to keep tapping.
  ///
  /// In en, this message translates to:
  /// **'The notary is still setting up where the signatures go. Your button appears here the moment it\'s ready.'**
  String get vidSignAwaitingPlot;

  /// VID-2 / WN-218 — a participant who is not a signer. Says they may stay, because the alternative reading of "nothing to sign" is that they are in the wrong place.
  ///
  /// In en, this message translates to:
  /// **'You\'re not one of the signers on this document, so there\'s nothing for you to sign. You can stay in the session.'**
  String get vidSignNotAssigned;

  /// VID-2 / WN-218 — the heading of the Electronic Notarial Book sheet. The second signature a notarial act needs, and the one the app never asked for.
  ///
  /// In en, this message translates to:
  /// **'Notarial book entry'**
  String get enbTitle;

  /// VID-2 / SF-30 / WN-218 — the sheet's dismiss control, named for what it closes rather than "close".
  ///
  /// In en, this message translates to:
  /// **'Close notarial book entry'**
  String get enbClose;

  /// VID-2 / WN-218 — which entry is being signed. The book's own entry number is shown because it is what the record is filed under.
  ///
  /// In en, this message translates to:
  /// **'Entry {entryNumber} — {documentTitle}'**
  String enbEntryOf(String entryNumber, String documentTitle);

  /// VID-2 / WN-218 — the capacity the signer is signing in.
  ///
  /// In en, this message translates to:
  /// **'Principal'**
  String get enbRolePrincipal;

  /// VID-2 / WN-218 — the capacity the signer is signing in.
  ///
  /// In en, this message translates to:
  /// **'Witness'**
  String get enbRoleWitness;

  /// VID-2 / WN-218 — the server signs every entry the user owes in one go. Said once rather than asking the same person the same question for each document.
  ///
  /// In en, this message translates to:
  /// **'Signing here records all {count} of your entries in this session at once.'**
  String enbCoversAll(int count);

  /// VID-2 / WN-218 — the confirmation control beside the notarial statement. The statement itself is not in this catalogue: it is submitted verbatim as the record and must match the web app word for word, so a pseudo-localised build would otherwise file gibberish as the signer's own words.
  ///
  /// In en, this message translates to:
  /// **'I have read and acknowledge the foregoing statement.'**
  String get enbAcknowledge;

  /// VID-2 / WN-218 — live sessions reuse the signature already captured by the signing provider. Said out loud, because a sheet that simply had no signature pad would read as a missing step.
  ///
  /// In en, this message translates to:
  /// **'The signature you made on the document is used for this entry too. You don\'t need to draw it again.'**
  String get enbUsesDocumentSignature;

  /// VID-2 / WN-218 — submits the notarial book entry.
  ///
  /// In en, this message translates to:
  /// **'Sign the book entry'**
  String get enbSubmit;

  /// VID-2 / SF-08 / WN-218 — why the submit control is briefly unavailable.
  ///
  /// In en, this message translates to:
  /// **'Recording your signature…'**
  String get enbSubmitting;

  /// VID-2 / SF-08 / WN-218 — why submitting is unavailable, naming the next action rather than restating that it is disabled.
  ///
  /// In en, this message translates to:
  /// **'Tick the box above to confirm you\'ve read the statement.'**
  String get enbNeedsAcknowledgement;

  /// VID-2 / SF-08 / WN-218 — why submitting is unavailable once the statement is acknowledged but no mark has been confirmed.
  ///
  /// In en, this message translates to:
  /// **'Draw your signature above, then choose \"Use this signature\".'**
  String get enbNeedsSignature;

  /// VID-2 / WN-218 — the sheet opened with an empty pending list, which is a state rather than a failure.
  ///
  /// In en, this message translates to:
  /// **'There\'s nothing waiting for your signature in the notarial book.'**
  String get enbNothingPending;

  /// VID-2 / WN-228 — the status line shown the moment the notarial book entry opens, which is immediately after the user's own document signature lands and before the notary has signed. Without it the action silently changed from "Sign now" to "Sign the notarial book" and read as the app asking for the same signature twice.
  ///
  /// In en, this message translates to:
  /// **'Your document signature is recorded. One step left: the notarial book entry.'**
  String get enbNextStep;

  /// VID-2 / WN-218 — the session action that opens the book entry, offered once document signing is behind the signer.
  ///
  /// In en, this message translates to:
  /// **'Sign the notarial book'**
  String get enbOpen;

  /// VID-2 / SF-26 / WN-218 — the drawn mark could not be encoded. Asks for the one action that fixes it rather than reporting an internal failure.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t save the signature you drew. Clear it and draw it once more.'**
  String get enbSignatureLost;

  /// VID-2 / FR-VID-10 / WN-218 — the definite ending. A signer who is not told this is done will keep waiting for something else to happen.
  ///
  /// In en, this message translates to:
  /// **'Your notarial book entry is signed. That\'s everything you needed to do.'**
  String get enbSigned;

  /// VID-2 — the session header, verbatim from Annex A-2 screen 7.
  ///
  /// In en, this message translates to:
  /// **'Notary Session'**
  String get vidSessionTitle;

  /// VID-2 — the security indicator, verbatim from Annex A-2 screen 7.
  ///
  /// In en, this message translates to:
  /// **'Secure'**
  String get vidSessionSecure;

  /// FLOW-4 — a REN room's header in place of the elapsed time: what is left of the booked 30-minute block. {time} is 24:31, or 1:05:00 past an hour.
  ///
  /// In en, this message translates to:
  /// **'{time} left'**
  String vidTimeLeft(String time);

  /// FLOW-4 — the screen reader's reading of vidTimeLeft, in whole minutes rather than digits.
  ///
  /// In en, this message translates to:
  /// **'{minutes, plural, =0{Less than a minute left in this session} =1{1 minute left in this session} other{{minutes} minutes left in this session}}'**
  String vidTimeLeftSpoken(int minutes);

  /// FLOW-4 — the REN room's banner for the last five minutes of the booked block. Web's warning, with the minutes counting down. The server ends the meeting about two minutes after zero unless the notary adds a block.
  ///
  /// In en, this message translates to:
  /// **'{minutes, plural, =0{Less than a minute left.} =1{1 minute left.} other{{minutes} minutes left.}} Finish signing: the session ends on its own when time is up.'**
  String vidTimeWarning(int minutes);

  /// FLOW-4 — the screen reader's reading of the countdown pill at 00:00. Device check 10/27: vidTimeLeftSpoken read "Less than a minute left" at zero.
  ///
  /// In en, this message translates to:
  /// **'Time is up in this session'**
  String get vidTimeUpSpoken;

  /// FLOW-4 — the REN room's banner once the booked block reaches zero. Web's wording.
  ///
  /// In en, this message translates to:
  /// **'Time is up. Your notary can add 30 minutes, or the session ends shortly.'**
  String get vidTimeUp;

  /// FLOW-4 — title of the extension card in the room's dock, client and notary.
  ///
  /// In en, this message translates to:
  /// **'Add 30 minutes for ₱{amount}'**
  String vidExtTitle(int amount);

  /// FLOW-4 — the client's line before choosing how to pay. Web's meeting-payment-panel wording.
  ///
  /// In en, this message translates to:
  /// **'The next 30 minutes start after the ₱{amount} is paid.'**
  String vidExtBody(int amount);

  /// FLOW-4 — client's choice: pay the ₱50 online. Web's label.
  ///
  /// In en, this message translates to:
  /// **'Pay online'**
  String get vidExtPayOnline;

  /// FLOW-4 — client's choice: pay the notary by GCash, Maya or bank transfer, then send the receipt. Web's label.
  ///
  /// In en, this message translates to:
  /// **'Pay the notary directly'**
  String get vidExtPayDirect;

  /// FLOW-4 — client's choice: pay the ₱50 in cash; the notary confirms it. Web's label.
  ///
  /// In en, this message translates to:
  /// **'Pay cash'**
  String get vidExtPayCash;

  /// FLOW-4 — client, after choosing cash. Web's wording, addressed to the client.
  ///
  /// In en, this message translates to:
  /// **'The next 30 minutes start after your notary confirms the ₱{amount} cash.'**
  String vidExtCashClient(int amount);

  /// FLOW-4 — notary, once the client chose cash.
  ///
  /// In en, this message translates to:
  /// **'The next 30 minutes start when you confirm the ₱{amount} cash.'**
  String vidExtCashNotary(int amount);

  /// FLOW-4 — notary's button: the cash is in hand, the block starts. Web's label.
  ///
  /// In en, this message translates to:
  /// **'₱{amount} received'**
  String vidExtCashReceived(int amount);

  /// FLOW-4 — notary, after asking for another block. Web's toast wording.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the client to pay ₱{amount}. The next 30 minutes start after that payment.'**
  String vidExtNotaryWaiting(int amount);

  /// FLOW-4 — client, after choosing to pay the notary directly.
  ///
  /// In en, this message translates to:
  /// **'Send ₱{amount} to your notary\'s account, then send the receipt here.'**
  String vidExtDirectClient(int amount);

  /// FLOW-4 — client's button: opens the account details and the receipt form.
  ///
  /// In en, this message translates to:
  /// **'Send your receipt'**
  String get vidExtSendReceipt;

  /// FLOW-4 — client, once the receipt is sent.
  ///
  /// In en, this message translates to:
  /// **'Receipt sent. Waiting for your notary to check it.'**
  String get vidExtDirectSent;

  /// FLOW-4 — client, after the notary rejected the receipt, with the notary's reason.
  ///
  /// In en, this message translates to:
  /// **'Your notary could not confirm the receipt: {reason}'**
  String vidExtDirectRejected(String reason);

  /// FLOW-4 — client's button after a rejected receipt.
  ///
  /// In en, this message translates to:
  /// **'Send another receipt'**
  String get vidExtSendAnother;

  /// FLOW-4 — notary, while a direct payment has no receipt yet.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the client\'s receipt.'**
  String get vidExtNotaryAwaitingReceipt;

  /// FLOW-4 — notary, once the client's receipt is in.
  ///
  /// In en, this message translates to:
  /// **'The client sent a receipt (reference {reference}).'**
  String vidExtNotaryReceipt(String reference);

  /// FLOW-4 — notary's button: the receipt is good, the block starts.
  ///
  /// In en, this message translates to:
  /// **'Confirm ₱{amount}'**
  String vidExtConfirmReceipt(int amount);

  /// FLOW-4 AC 4 — a notarized document held back because the session fee or the extra 30 minutes is unpaid (server 403 from meeting-payment-gates.ts).
  ///
  /// In en, this message translates to:
  /// **'This session isn\'t fully paid'**
  String get shellErrorSessionFeeTitle;

  /// FLOW-4 AC 4 — what to do about an unpaid session fee or extension before the notarized document opens.
  ///
  /// In en, this message translates to:
  /// **'Pay the session fee, including any extra 30 minutes your notary added, and then you can open the document.'**
  String get shellErrorSessionFeeBody;

  /// FLOW-4 — the notary's prompt when a REN block reaches zero. Web's dialog title.
  ///
  /// In en, this message translates to:
  /// **'Add another 30 minutes?'**
  String get vidExtPromptTitle;

  /// FLOW-4 — the notary's prompt at zero. Web's wording.
  ///
  /// In en, this message translates to:
  /// **'This block has ended. The next 30 minutes start after the client pays ₱{amount}, and 1 Qredit is charged when that payment is received.'**
  String vidExtPromptBody(int amount);

  /// FLOW-4 — the notary's prompt: ask the client for another block.
  ///
  /// In en, this message translates to:
  /// **'Add 30 minutes'**
  String get vidExtPromptAdd;

  /// FLOW-4 — the notary's prompt: close it; the session ends shortly unless a block is added.
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get vidExtPromptNotNow;

  /// FLOW-4 — notary's button: the receipt is refused, with a reason.
  ///
  /// In en, this message translates to:
  /// **'Reject receipt'**
  String get vidExtRejectReceipt;

  /// FLOW-4 walk 10/29 — the receipt screen's opening line for a session extension. The quote's own line ended 'so they can confirm your booking', which is not what a receipt sent from inside a session does.
  ///
  /// In en, this message translates to:
  /// **'Your notary asked to be paid directly. Send the amount below, then upload your receipt so they can add the next 30 minutes.'**
  String get vidExtReceiptIntro;

  /// FLOW-4 (Miguel's call 10/29: the card as a sheet) — lowers the extension sheet so the call controls come back. The card stays in the dock above them.
  ///
  /// In en, this message translates to:
  /// **'Later'**
  String get vidExtLater;

  /// VID-2 — the elapsed timer's accessible form. Annex A-2 draws 00:08:24; a screen reader announcing eight digits is noise, so the label says it in words.
  ///
  /// In en, this message translates to:
  /// **'In session for {duration}'**
  String vidSessionElapsed(String duration);

  /// VID-2 / FR-VID-04 / SF-07 — control label, verbatim from Annex A-2 screen 7. Text, never an icon alone.
  ///
  /// In en, this message translates to:
  /// **'Mute'**
  String get vidControlMute;

  /// VID-2 — the label changes with the state, so it always says what the tap will do rather than what is currently true.
  ///
  /// In en, this message translates to:
  /// **'Unmute'**
  String get vidControlUnmute;

  /// VID-2 / FR-VID-04 — control label, verbatim from Annex A-2 screen 7.
  ///
  /// In en, this message translates to:
  /// **'Camera'**
  String get vidControlCamera;

  /// VID-2 — the state, so a user who cannot see the preview still knows.
  ///
  /// In en, this message translates to:
  /// **'Camera off'**
  String get vidControlCameraOff;

  /// VID-2 / FR-VID-04 — control label. Required by the criterion; Annex A-2 screen 7 does not draw it. See WN-050.
  ///
  /// In en, this message translates to:
  /// **'Speaker'**
  String get vidControlSpeaker;

  /// VID-2 / FR-VID-04 / SF-27 — control label. The criterion's 'help'; Annex A-2 draws 'Chat', which is FND-4's support channel. See WN-050.
  ///
  /// In en, this message translates to:
  /// **'Help'**
  String get vidControlHelp;

  /// VID-2 / FR-VID-04 — control label, verbatim from Annex A-2 screen 7.
  ///
  /// In en, this message translates to:
  /// **'End'**
  String get vidControlEnd;

  /// VID-2 / SF-24 — leaving a notarial session mid-act is destructive, so it is confirmed like one.
  ///
  /// In en, this message translates to:
  /// **'Leave this session?'**
  String get vidLeaveTitle;

  /// VID-2 / SF-24 — names the specific consequence. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'The notarization isn\'t finished. If you leave now you\'ll need to rejoin or book again.'**
  String get vidLeaveConsequence;

  /// VID-2 / SF-24 — the destructive verb, never OK.
  ///
  /// In en, this message translates to:
  /// **'Leave the session'**
  String get vidLeaveConfirm;

  /// VID-2 / SF-24 — the safe option, presented first.
  ///
  /// In en, this message translates to:
  /// **'Stay in the session'**
  String get vidLeaveStay;

  /// VID-2 / FR-VID-07 — a disconnection told plainly while the app fixes it.
  ///
  /// In en, this message translates to:
  /// **'Reconnecting…'**
  String get vidReconnectingTitle;

  /// VID-2 / FR-VID-07 — 'your appointment is safe' is the sentence that stops the user closing the app, which is what actually loses the session.
  ///
  /// In en, this message translates to:
  /// **'Your connection dropped. We\'re getting you back in — stay on this screen. Your appointment is safe.'**
  String get vidReconnectingBody;

  /// VID-2 / FR-VID-07 — progress through the automatic attempts, so waiting has a visible end.
  ///
  /// In en, this message translates to:
  /// **'Attempt {attempt} of {total}'**
  String vidReconnectingAttempt(num attempt, num total);

  /// PAL-83 — shown for the moment between the notary leaving the room and the server saying whether the session ended. Never says the connection dropped.
  ///
  /// In en, this message translates to:
  /// **'Checking whether your notary ended the session'**
  String get vidNotaryCheckingEndTitle;

  /// PAL-83 — the consultation wording of vidNotaryCheckingEndTitle.
  ///
  /// In en, this message translates to:
  /// **'Checking whether your lawyer ended the session'**
  String get vidLawyerCheckingEndTitle;

  /// PAL-83 — under the checking title, while the server is asked.
  ///
  /// In en, this message translates to:
  /// **'One moment, please stay here.'**
  String get vidCheckingEndBody;

  /// VID-2 / FR-VID-07 — the other direction, which the DoD requires drilling. Names whose connection it was, so the user does not blame their own.
  ///
  /// In en, this message translates to:
  /// **'Your notary has left the room'**
  String get vidNotaryDroppedTitle;

  /// VID-2 / FR-VID-07 — 'this happens sometimes' removes the alarm; the rest tells the user to do nothing, which is correct.
  ///
  /// In en, this message translates to:
  /// **'Stay here. They may rejoin. Your appointment is safe.'**
  String get vidNotaryDroppedBody;

  /// VID-2 / FR-VID-07 — automatic attempts exhausted.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t get you back in'**
  String get vidReconnectFailedTitle;

  /// VID-2 / FR-VID-07 — the approved recovery path: the appointment is never lost without one.
  ///
  /// In en, this message translates to:
  /// **'Your appointment hasn\'t been lost. Rejoin when you\'re ready, or we can help you rebook.'**
  String get vidReconnectFailedBody;

  /// VID-2 / FR-VID-07 — the rejoin action.
  ///
  /// In en, this message translates to:
  /// **'Rejoin the session'**
  String get vidRejoin;

  /// VID-2 / FR-VID-09 / SEC-08 — the recording disclosure, shown BEFORE joining.
  ///
  /// In en, this message translates to:
  /// **'This session will be recorded'**
  String get vidRecordingTitle;

  /// VID-2 / FR-VID-09 — says who keeps it and who owns it, because that is what a person actually wants to know. Developer-authored: the exact regulatory wording is DES-32's and belongs to the Client. See WN-050.
  ///
  /// In en, this message translates to:
  /// **'The Rules on Electronic Notarization require the notary to record the session and keep it. The recording belongs to the notary, not to you or to us.'**
  String get vidRecordingBody;

  /// VID-2 / SEC-08 — affirmative acknowledgement, never inferred from joining. The same rule ONB-7 applies to identity consent.
  ///
  /// In en, this message translates to:
  /// **'I understand this session will be recorded'**
  String get vidRecordingAcknowledge;

  /// VID-2 / FR-VID-08 — the in-session battery warning.
  ///
  /// In en, this message translates to:
  /// **'Your battery is getting low'**
  String get vidBatteryLowTitle;

  /// VID-2 / FR-VID-08 — pairs the warning with the reassurance, so it prompts action rather than panic.
  ///
  /// In en, this message translates to:
  /// **'Plug in if you can. If your phone dies you can rejoin — the appointment won\'t be lost.'**
  String get vidBatteryLowBody;

  /// VID-2 — verbatim from Annex A-2 screen 8.
  ///
  /// In en, this message translates to:
  /// **'Review & Sign'**
  String get vidSignTitle;

  /// VID-2 / FR-VID-06 — verbatim from Annex A-2 screen 8.
  ///
  /// In en, this message translates to:
  /// **'Add my signature'**
  String get vidSignAdd;

  /// VID-2 — verbatim from Annex A-2 screen 8. Retrying without penalty starts here: declining now costs nothing.
  ///
  /// In en, this message translates to:
  /// **'I\'ll sign later'**
  String get vidSignLater;

  /// VID-2 / FR-VID-06 — clearable and retryable without penalty. Named for what it does, so nobody fears losing the document.
  ///
  /// In en, this message translates to:
  /// **'Clear and start again'**
  String get vidSignClear;

  /// VID-2 / FR-VID-06 — confirms before final submission.
  ///
  /// In en, this message translates to:
  /// **'Use this signature'**
  String get vidSignConfirm;

  /// MQA-6 — the confirm button once the drawn signature was accepted. Inactive until the person draws again.
  ///
  /// In en, this message translates to:
  /// **'Signature saved'**
  String get vidSignConfirmed;

  /// MQA-6 — under the "Signature saved" button, saying how to change the accepted signature. Announced with it.
  ///
  /// In en, this message translates to:
  /// **'Drawing again replaces it.'**
  String get vidSignConfirmedNote;

  /// VID-2 / SF-08 — why the confirm control is unavailable.
  ///
  /// In en, this message translates to:
  /// **'Draw your signature above, then we\'ll save it.'**
  String get vidSignEmptyReason;

  /// VID-2 / FR-VID-06 / SF-18 — one instruction, and the second sentence is what makes retrying feel free.
  ///
  /// In en, this message translates to:
  /// **'Sign inside the box with your finger. Take your time — you can clear it and start again as often as you like.'**
  String get vidSignInstruction;

  /// VID-2 / SF-30 — the signature pad's accessible name.
  ///
  /// In en, this message translates to:
  /// **'Signature area. Draw with your finger.'**
  String get vidSignSemantics;

  /// VID-2 / SF-14 / SF-35 — a drawn signature has no tap equivalent, so the alternative is a person. Offered from the start, not after a failure.
  ///
  /// In en, this message translates to:
  /// **'If drawing is difficult, ask the notary and they\'ll help you another way.'**
  String get vidSignTapAlternative;

  /// VID-2 / FR-VID-10 — the definite outcome the criterion requires.
  ///
  /// In en, this message translates to:
  /// **'Your session is finished'**
  String get vidEndedTitle;

  /// PAL-86 — the lawyer's status line in a consultation, in place of every signing stage. The client sees vidSignConsultationViewOnly.
  ///
  /// In en, this message translates to:
  /// **'This is a consultation. Your client\'s documents are view only here, and there\'s nothing to sign.'**
  String get vidSignConsultationViewOnlyLawyer;

  /// CON-9 — the live session's status line for a consultation, in place of every signing stage. The server refuses signing, the book entry and the attestation for a consultation.
  ///
  /// In en, this message translates to:
  /// **'This is a consultation. Your lawyer goes through your documents with you, and there\'s nothing to sign.'**
  String get vidSignConsultationViewOnly;

  /// CON-9 / CON-10 — heads the list of documents attached to a consultation, and labels the button that opens it. No longer says view only: the booking client can share a document during the session, and a consultation still signs nothing.
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get vidConsultationDocumentsTitle;

  /// CON-9 — opens one attached document in the in-app reader. {name} is the document's own name, so each button says which file it opens.
  ///
  /// In en, this message translates to:
  /// **'Open {name}'**
  String vidConsultationDocumentOpen(String name);

  /// CON-9 — an attached file that is not a PDF; the in-app reader opens PDFs only.
  ///
  /// In en, this message translates to:
  /// **'{name} can\'t be opened here. You\'ll find it in My requests.'**
  String vidConsultationDocumentNotViewable(String name);

  /// CON-9 — the live session's header for a consultation; vidSessionTitle says Notary Session.
  ///
  /// In en, this message translates to:
  /// **'Consultation'**
  String get vidSessionTitleConsultation;

  /// CON-9 — vidNotaryNotJoinedTitle for a consultation, where the other party is a lawyer.
  ///
  /// In en, this message translates to:
  /// **'Waiting for your lawyer to join'**
  String get vidLawyerNotJoinedTitle;

  /// CON-9 — vidNotaryDroppedTitle for a consultation.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer has left the room'**
  String get vidLawyerDroppedTitle;

  /// CON-9 — vidScreenShareNotice for a consultation.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer is sharing their screen'**
  String get vidLawyerScreenShareNotice;

  /// CON-9 — vidLeaveConsequence for a consultation, which has no notarization to finish; a consultation can be rejoined until its window ends (computeCanStart).
  ///
  /// In en, this message translates to:
  /// **'The consultation isn\'t finished. If you leave now, you can rejoin while its time lasts.'**
  String get vidLeaveConsequenceConsultation;

  /// CON-10 — the client's consultation documents sheet. The booking client can share one document during the session (POST /appointments/{id}/meeting-documents/principal-upload, the route web uses); the formats are what the server stores or converts to PDF and the size is SIGNABLE_DOCUMENT_MAX_BYTES (docs/integrations/con-10-consultation-mutual-upload.md).
  ///
  /// In en, this message translates to:
  /// **'Share a document with your lawyer while you talk. You can send a PDF, a Word (.docx) file or a photo (JPG or PNG), up to 25 MB.'**
  String get vidConsultationDocumentsHint;

  /// CON-10 — the lawyer's consultation documents sheet. Only the booking client can share during the session, so the lawyer is told where the client's documents arrive.
  ///
  /// In en, this message translates to:
  /// **'Documents your client shares during the consultation appear here.'**
  String get vidConsultationDocumentsHintLawyer;

  /// CON-10 — the client's button, in the consultation documents sheet, that picks a file or photo and sends it into the session. Never shown to the lawyer or on a notarisation.
  ///
  /// In en, this message translates to:
  /// **'Share a document'**
  String get vidConsultationShareAction;

  /// CON-10 — shown with a progress bar while the shared document uploads.
  ///
  /// In en, this message translates to:
  /// **'Sending your document'**
  String get vidConsultationShareSending;

  /// CON-10 — confirmation after the server linked the document to the session. {name} is the document's own name.
  ///
  /// In en, this message translates to:
  /// **'{name} is shared. Your lawyer can see it now.'**
  String vidConsultationShareDone(String name);

  /// CON-10 — heads the choice shown when the consultation was booked with document types. The server then requires each upload to name which booked type it is for (resolveBookedDocumentTypeForUpload).
  ///
  /// In en, this message translates to:
  /// **'What is this document?'**
  String get vidConsultationShareTypeTitle;

  /// CON-10 — explains why the type choice appears; shown under vidConsultationShareTypeTitle.
  ///
  /// In en, this message translates to:
  /// **'Pick the type you booked this consultation for.'**
  String get vidConsultationShareTypeHint;

  /// CON-10 — drops the picked file when the client decides not to name a booked type.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get vidConsultationShareTypeCancel;

  /// CON-10 — the server refused the upload because the appointment is not in_session ("Documents can only be uploaded while the meeting is in session").
  ///
  /// In en, this message translates to:
  /// **'Documents can only be shared while the consultation is in progress.'**
  String get vidConsultationShareNotInSession;

  /// CON-10 — the file is over SIGNABLE_DOCUMENT_MAX_BYTES (25 MB). Checked on the phone before sending, and shown again if the server answers 413.
  ///
  /// In en, this message translates to:
  /// **'That file is bigger than 25 MB. Compress it or choose a smaller one.'**
  String get vidConsultationShareTooLarge;

  /// CON-10 — the server found the same file (same sha256) already attached ("This document is already attached to the session").
  ///
  /// In en, this message translates to:
  /// **'That document is already in this consultation.'**
  String get vidConsultationShareDuplicate;

  /// CON-10 — the server's file-upload rate limit (HTTP 429).
  ///
  /// In en, this message translates to:
  /// **'You\'re sharing too quickly. Wait a minute, then try again.'**
  String get vidConsultationShareRateLimit;

  /// CON-10 — the file type is one the server cannot store or convert to PDF.
  ///
  /// In en, this message translates to:
  /// **'Share a PDF, a Word (.docx) file or a JPG or PNG photo.'**
  String get vidConsultationShareUnsupported;

  /// CON-10 — a .doc file; the converter route accepts .docx only.
  ///
  /// In en, this message translates to:
  /// **'Old Word (.doc) files can\'t be shared. Save it as .docx or PDF and try again.'**
  String get vidConsultationShareLegacyWord;

  /// CON-10 — a zero-byte file, refused before sending.
  ///
  /// In en, this message translates to:
  /// **'That file is empty. Choose another one.'**
  String get vidConsultationShareEmpty;

  /// CON-10 — any failure with no more specific sentence. The server's own message is never shown: some carry SQL or internal detail.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t share that document. Check your connection and try again.'**
  String get vidConsultationShareFailed;

  /// CON-12 / FR-VID-10 — the ended panel for a consultation. A consultation produces no notarised document, so vidEndedTitle's promise does not apply. Same first line as web's sessionEndedPanelContent.
  ///
  /// In en, this message translates to:
  /// **'This consultation session is complete.'**
  String get vidEndedConsultationTitle;

  /// CON-12 / FR-VID-10 — what is left after a consultation and where it is; Continue goes to My documents. No document is being prepared, so nothing here may say one is.
  ///
  /// In en, this message translates to:
  /// **'Your receipt and the session details stay available. You\'ll find this consultation in My requests.'**
  String get vidEndedConsultationBody;

  /// VID-2 / FR-VID-10 — states what happens next and where the document arrives. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'The notary is completing your document now. We\'ll notify you the moment it\'s ready, and you\'ll find it in your documents.'**
  String get vidEndedBody;

  /// MQA-6 — replaces vidEndedBody once the sealed PDF is on the phone, so the panel stops saying the notary is still completing a document the client can already open.
  ///
  /// In en, this message translates to:
  /// **'Your document is notarised. Read or download it below. You\'ll also find it in your documents.'**
  String get vidEndedReadyBody;

  /// MQA-6 — first row of the ended checklist once the sealed PDF is on the phone. vidSignAllDone goes on to say the notary is completing it, which is no longer true by then.
  ///
  /// In en, this message translates to:
  /// **'Everyone has signed.'**
  String get vidEndedAllSigned;

  /// MQA-6 — second row of the ended checklist once the sealed PDF is on the phone. Replaces vidDocumentPreparing and its spinner, which otherwise ran for as long as the screen was open.
  ///
  /// In en, this message translates to:
  /// **'Your notarised document is ready.'**
  String get vidEndedDocumentReady;

  /// FLOW-4 — the ended panel when this signer's part was still owed, as when a REN time block runs out and the system ends the meeting. Replaces vidEndedBody and the signed checklist, which would be false.
  ///
  /// In en, this message translates to:
  /// **'Signing wasn\'t finished before the session ended, so there\'s no notarised document from it. If you still need it notarised, ask your notary or get help.'**
  String get vidEndedUnfinishedBody;

  /// FLOW-4 — the ended panel when a party declined the document. vidSignDeclinedByParty says the notary is still here, which is no longer true once the session has ended.
  ///
  /// In en, this message translates to:
  /// **'Someone declined this document, so it couldn\'t be notarised.'**
  String get vidEndedDeclinedBody;

  /// FLOW-4 — the ended panel when the signing state is not known yet (never read, or still being read after the end). Claims nothing about signing; Continue goes to the documents list.
  ///
  /// In en, this message translates to:
  /// **'Check your documents for how your request stands.'**
  String get vidEndedUnknownBody;

  /// VID-2 / FR-VID-10 — when the document arrives. Client-owned like ONB-10's review window and REQ-1's on-demand wait: omitted entirely until supplied.
  ///
  /// In en, this message translates to:
  /// **'This usually takes {window}.'**
  String vidEndedWhen(String window);

  /// VID-2 — the session could not be opened. The old wording said running a session in the app was not finished yet, which stopped being true when INT-04 was wired (WN-192): the app can run a session, and this is one that did not start.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t start this session'**
  String get vidSessionUnavailableTitle;

  /// VID-2 / SF-26 — names the retry first and a person second, because a failed connection is usually worth one more try. Never blames the user's device.
  ///
  /// In en, this message translates to:
  /// **'The video wouldn\'t open. Go back to your document and join again — if it keeps happening, get in touch and we\'ll sort it out with you.'**
  String get vidSessionUnavailableBody;

  /// NOT-1 — the letterspaced line above the notification centre's heading, verbatim from the approved reference. Rendered in caps by the screen.
  ///
  /// In en, this message translates to:
  /// **'Stay informed'**
  String get notCentreEyebrow;

  /// NOT-1 — the line beneath the notification centre's heading, verbatim from the approved reference. Names what arrives here, so an empty list reads as nothing having happened rather than as something being broken.
  ///
  /// In en, this message translates to:
  /// **'Updates on your documents, sessions, payments and more.'**
  String get notCentreSubtitle;

  /// NOT-1 — the notification centre heading, verbatim from Annex A-2 screen 11.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get notCentreTitle;

  /// NOT-1 / FR-NOT-04 — verbatim from Annex A-2 screen 11.
  ///
  /// In en, this message translates to:
  /// **'Mark all as read'**
  String get notMarkAllRead;

  /// NOT-1 — section heading, verbatim from Annex A-2 screen 11.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get notSectionToday;

  /// NOT-1 — section heading, verbatim from Annex A-2 screen 11.
  ///
  /// In en, this message translates to:
  /// **'Earlier'**
  String get notSectionEarlier;

  /// NOT-1 / FR-NOT-04 / SF-07 — read state in words. Annex A-2 draws a dot and a tint; a dot alone tells a screen-reader user nothing and a tint alone fails a greyscale render.
  ///
  /// In en, this message translates to:
  /// **'Unread'**
  String get notUnread;

  /// NOT-1 / FR-NOT-04 — the other half of the read state, so both are stated rather than one being the absence of the other.
  ///
  /// In en, this message translates to:
  /// **'Read'**
  String get notRead;

  /// NOT-1 / FR-GEN-09 — the empty state. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Nothing to catch up on'**
  String get notEmptyTitle;

  /// NOT-1 — names exactly the two things the user story asks to be told about, and nothing else.
  ///
  /// In en, this message translates to:
  /// **'When your notary is ready or your document arrives, we\'ll tell you here.'**
  String get notEmptyBody;

  /// NTF empty state while the permission card is on screen: says something other than the card's own promise, so the two do not repeat each other.
  ///
  /// In en, this message translates to:
  /// **'New updates will show up here.'**
  String get notEmptyBodyWhileAsking;

  /// UI pass 1014 finding 8: the notification centre's empty state on a lawyer account.
  ///
  /// In en, this message translates to:
  /// **'When a client sends a request or books a session, we\'ll tell you here.'**
  String get notEmptyBodyLawyer;

  /// NTF-8: shown as a snackbar when pull-to-refresh fails. The list already on screen stays; this only says the check did not go through.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t check for new notifications. Pull down to try again.'**
  String get notRefreshFailed;

  /// NTF-7: the Unread filter's empty state when the inbox has notifications but none are unread. Distinct from notEmptyTitle, which says nothing has ever arrived.
  ///
  /// In en, this message translates to:
  /// **'You\'re all caught up'**
  String get notNoUnreadTitle;

  /// NTF-7: points the user to the All filter chip, which is still on screen, so read notifications do not look lost.
  ///
  /// In en, this message translates to:
  /// **'Everything here has been read. Tap All to see them.'**
  String get notNoUnreadBody;

  /// NOT-1 / FR-NOT-02 / SEC-10 — the plain pre-prompt, asked at a meaningful moment and never on first launch. A question, because the answer is the user's.
  ///
  /// In en, this message translates to:
  /// **'Shall we let you know?'**
  String get notPrePromptTitle;

  /// NOT-1 / FR-NOT-02 — says what will be sent AND what will not, because the reason people decline notifications is the fear of the second. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'We\'ll send you a message when your notary is ready and when your document arrives. Nothing else, no offers, no reminders you didn\'t ask for.'**
  String get notPrePromptBody;

  /// CON-DEV-16 — the notification pre-prompt body after a consultation request is sent. The notarisation body promised a notary and a document.
  ///
  /// In en, this message translates to:
  /// **'We\'ll send you a message when your lawyer is ready. Nothing else, no offers, no reminders you didn\'t ask for.'**
  String get notPrePromptBodyConsultation;

  /// UI pass 1014 finding 8: pre-prompt body for a lawyer (ENP) account. Lists only what the app really notifies a lawyer about (new or direct requests, a client paid and booked, messages).
  ///
  /// In en, this message translates to:
  /// **'We\'ll send you a message when a client sends you a request, when a client books and pays, and when someone writes to you. Nothing else, no offers, no reminders you didn\'t ask for.'**
  String get notPrePromptBodyLawyer;

  /// CON-DEV-16 — the pre-prompt's category label after a consultation request ('Your notary session' was shown).
  ///
  /// In en, this message translates to:
  /// **'Your consultation'**
  String get notCategoryConsultation;

  /// UI pass 1014 finding 8: the pre-prompt's category label on a lawyer account; the default says 'Your documents'.
  ///
  /// In en, this message translates to:
  /// **'Your appointments'**
  String get notCategoryLawyer;

  /// NOT-1 / FR-NOT-02 — proceeds to the OS prompt. Named as the answer to the question rather than as 'Allow', which is the OS dialog's word.
  ///
  /// In en, this message translates to:
  /// **'Yes, tell me'**
  String get notPrePromptAllow;

  /// NOT-1 / FR-NOT-02 / SEC-10 — declining the PRE-prompt never reaches the OS dialog, which preserves the one chance the OS gives to ask.
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get notPrePromptDecline;

  /// NOT-1 / FR-NOT-05 — a notification category the user can control.
  ///
  /// In en, this message translates to:
  /// **'Your notary session'**
  String get notCategorySession;

  /// NOT-1 / FR-NOT-05 — a notification category.
  ///
  /// In en, this message translates to:
  /// **'Your documents'**
  String get notCategoryDocument;

  /// NOT-1 / FR-NOT-05 — a notification category.
  ///
  /// In en, this message translates to:
  /// **'Invitations to sign'**
  String get notCategoryInvitation;

  /// NOT-1 / FR-NOT-05 — a notification category, for direct messages from the NotarioPH team.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get notCategoryMessage;

  /// NOT-1 / FR-NOT-05 — a notification category, for security and sign-in notices.
  ///
  /// In en, this message translates to:
  /// **'Your account'**
  String get notCategoryAccount;

  /// NOT-1 / FR-NOT-05 — the quiet-hours setting, consumed by SET-1.
  ///
  /// In en, this message translates to:
  /// **'Quiet hours'**
  String get notQuietHours;

  /// NOT-1 / FR-NOT-05 — states the window in the user's own time (Asia/Manila, 12-hour) so there is nothing to work out.
  ///
  /// In en, this message translates to:
  /// **'No messages between {from} and {to}.'**
  String notQuietHoursRange(String from, String to);

  /// NTF-6 / FR-NOT-05: the row that sets when quiet hours start. Tapping it opens a time picker; the chosen time is shown beside it.
  ///
  /// In en, this message translates to:
  /// **'From'**
  String get notQuietHoursFrom;

  /// NTF-6 / FR-NOT-05: the row that sets when quiet hours end. Tapping it opens a time picker; the chosen time is shown beside it.
  ///
  /// In en, this message translates to:
  /// **'To'**
  String get notQuietHoursTo;

  /// NTF-6: shown when the user picks the same start and end time. A zero-length window silences nothing, so the choice is refused rather than saved as something the user would read as 'silence everything'.
  ///
  /// In en, this message translates to:
  /// **'Start and end can\'t be the same time. Choose a different time.'**
  String get notQuietHoursSameTime;

  /// NTF-16: the short label of the quiet-hours override switch. notQuietHoursOverride, the sentence it used to be labelled with, is now the switch's subtitle.
  ///
  /// In en, this message translates to:
  /// **'Let urgent session alerts through'**
  String get notQuietHoursOverrideLabel;

  /// NOT-1 / FR-NOT-05 — the only override, stated where quiet hours are set rather than discovered at 10pm. The criterion permits time-critical notices to override only where consented.
  ///
  /// In en, this message translates to:
  /// **'We\'ll still tell you when your notary is ready — that one can\'t wait.'**
  String get notQuietHoursOverride;

  /// NOT-1 — the notification-centre entry when a direct message arrives. The banner itself uses the redacted lock-screen copy (FR-NOT-06).
  ///
  /// In en, this message translates to:
  /// **'New message'**
  String get notMessageArrivedTitle;

  /// NOT-1 — the notification-centre entry's body. Names no document and quotes no message.
  ///
  /// In en, this message translates to:
  /// **'The NotarioPH team sent you a message.'**
  String get notMessageArrivedBody;

  /// NOT-1 / FR-NOT-06 — the lock-screen title when previews are hidden. The app's name and nothing else.
  ///
  /// In en, this message translates to:
  /// **'NotarioPH'**
  String get notLockScreenTitle;

  /// NOT-1 / FR-NOT-06 — the redacted lock-screen body. No document name, no party, no status: a lock screen is visible to whoever picks the phone up.
  ///
  /// In en, this message translates to:
  /// **'You have a new message. Open NotarioPH to read it.'**
  String get notLockScreenBody;

  /// Redacted lock-screen body for a session, document or account alert. Names nothing: a lock screen is visible to whoever picks the phone up.
  ///
  /// In en, this message translates to:
  /// **'You have an update. Open NotarioPH to see it.'**
  String get notLockScreenUpdateBody;

  /// Client alert: payment confirmed and the session is booked.
  ///
  /// In en, this message translates to:
  /// **'Your session is booked'**
  String get notAlertBookedTitle;

  /// Body for notAlertBookedTitle.
  ///
  /// In en, this message translates to:
  /// **'Open it to see when it is and how to join.'**
  String get notAlertBookedBody;

  /// Lawyer alert: a client paid and their session is booked.
  ///
  /// In en, this message translates to:
  /// **'A session is booked'**
  String get notAlertClientPaidTitle;

  /// Body for notAlertClientPaidTitle.
  ///
  /// In en, this message translates to:
  /// **'Your client has paid. See it in your appointments.'**
  String get notAlertClientPaidBody;

  /// Client alert: the lawyer or notary opened the session room. Time-critical.
  ///
  /// In en, this message translates to:
  /// **'Your session is ready'**
  String get notAlertRoomOpenTitle;

  /// Body for notAlertRoomOpenTitle.
  ///
  /// In en, this message translates to:
  /// **'The room is open. Join when you\'re ready.'**
  String get notAlertRoomOpenBody;

  /// Client alert: the session ended.
  ///
  /// In en, this message translates to:
  /// **'Your session is complete'**
  String get notAlertSessionDoneTitle;

  /// Body for notAlertSessionDoneTitle.
  ///
  /// In en, this message translates to:
  /// **'See what happens next in Documents.'**
  String get notAlertSessionDoneBody;

  /// Signer alert: the multi-signer session is ready for this signer.
  ///
  /// In en, this message translates to:
  /// **'It\'s your turn to sign'**
  String get notAlertYourTurnTitle;

  /// Body for notAlertYourTurnTitle.
  ///
  /// In en, this message translates to:
  /// **'Join the session now.'**
  String get notAlertYourTurnBody;

  /// Client alert: a lawyer or notary took the request.
  ///
  /// In en, this message translates to:
  /// **'Your request was accepted'**
  String get notAlertAcceptedTitle;

  /// Body for notAlertAcceptedTitle.
  ///
  /// In en, this message translates to:
  /// **'It\'s being reviewed. We\'ll tell you when your quote is ready.'**
  String get notAlertAcceptedBody;

  /// Client alert: the quote was sent.
  ///
  /// In en, this message translates to:
  /// **'Your quote is ready'**
  String get notAlertQuoteReadyTitle;

  /// Body for notAlertQuoteReadyTitle.
  ///
  /// In en, this message translates to:
  /// **'Review it and choose what to do next.'**
  String get notAlertQuoteReadyBody;

  /// Lawyer alert: a new request entered the open pool.
  ///
  /// In en, this message translates to:
  /// **'A new request is waiting'**
  String get notAlertNewRequestTitle;

  /// Lawyer alert: a client sent a request to this lawyer directly.
  ///
  /// In en, this message translates to:
  /// **'A request was sent to you'**
  String get notAlertDirectRequestTitle;

  /// Body for both lawyer request alerts.
  ///
  /// In en, this message translates to:
  /// **'Open your appointments to review it.'**
  String get notAlertNewRequestBody;

  /// Account alert: the identity verification result returned.
  ///
  /// In en, this message translates to:
  /// **'Your identity check is back'**
  String get notAlertIdentityTitle;

  /// Body for notAlertIdentityTitle.
  ///
  /// In en, this message translates to:
  /// **'Open the app to see the result.'**
  String get notAlertIdentityBody;

  /// NOT-1 / INT-08 — push is a named backend gap and the FCM/APNS configuration is Client-supplied. Says the app cannot, never that the user's settings are wrong.
  ///
  /// In en, this message translates to:
  /// **'We can\'t send you messages yet'**
  String get notUnavailableTitle;

  /// NOT-1 / SF-26 — names the place the same information is available meanwhile, rather than leaving the user with nothing.
  ///
  /// In en, this message translates to:
  /// **'Sending notifications isn\'t switched on yet. Keep an eye on your documents list — everything shows up there too.'**
  String get notUnavailableBody;

  /// NTF-4 / FR-NOT-02 — the OS permission was refused. The user's setting, not ours: distinct from notUnavailableTitle, which says the app cannot send.
  ///
  /// In en, this message translates to:
  /// **'Notifications are turned off'**
  String get notBlockedTitle;

  /// NTF-4 — the only way back from a refused OS prompt is the system settings screen; this says so plainly (SF-15).
  ///
  /// In en, this message translates to:
  /// **'Your phone is blocking notifications from this app. To get them, turn them on in your phone\'s settings.'**
  String get notBlockedBody;

  /// NTF-4 — opens this app's page in the phone's settings (NotificationPermission.openSettings).
  ///
  /// In en, this message translates to:
  /// **'Open settings'**
  String get notOpenSystemSettings;

  /// DEL-1 — adapted from Annex A-2 screen 9 with the legacy emoji removed.
  ///
  /// In en, this message translates to:
  /// **'Your document has been notarized!'**
  String get delCompletedTitle;

  /// DEL-1 / FR-DEL-01 — verbatim from Annex A-2 screen 9.
  ///
  /// In en, this message translates to:
  /// **'A copy has been saved to your documents.'**
  String get delCompletedBody;

  /// DEL-1 — the primary action, verbatim from Annex A-2 screen 9.
  ///
  /// In en, this message translates to:
  /// **'View document'**
  String get delViewDocument;

  /// DEL-1 / FR-DEL-03 — verbatim from Annex A-2 screen 9.
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get delDownload;

  /// DEL-1 / FR-DEL-03 — verbatim from Annex A-2 screen 9. Opens the OS share sheet.
  ///
  /// In en, this message translates to:
  /// **'Share'**
  String get delShare;

  /// DEL-1 — reads the notarized document inside the app, and now the only way to read it. It used to sit beside an "Open document" control that handed the file to whatever PDF app the phone had: the two named the same act twice and left the user guessing which one kept the instrument behind the app's screenshot protection. That one is gone.
  ///
  /// In en, this message translates to:
  /// **'Read here'**
  String get delView;

  /// DEL-1 / `WN-262` — the View wait. It covers the 425 retry, so it can run for tens of seconds and must not read as a hang.
  ///
  /// In en, this message translates to:
  /// **'Opening your document…'**
  String get delViewOpening;

  /// DEL-1 / FR-DEL-03 — the Download wait, same 425 retry behind it.
  ///
  /// In en, this message translates to:
  /// **'Saving to this device…'**
  String get delDownloadSaving;

  /// DEL-1 — the reader rejected a file that was already fetched and checked. Rare, and never a fetch failure.
  ///
  /// In en, this message translates to:
  /// **'This copy could not be opened'**
  String get delViewerUnreadableTitle;

  /// DEL-1 — names the two ways out, so the viewer is not a dead end (SF-26).
  ///
  /// In en, this message translates to:
  /// **'The file is saved on this device but could not be displayed. Download it again, or open it from the share sheet.'**
  String get delViewerUnreadableBody;

  /// MQA-6 F3 — shown under the title when the viewer opens the file as uploaded because no sealed copy exists yet (a session that ended without one, or a saved original opened offline). Says what the user is looking at so they never mistake it for the notarized instrument.
  ///
  /// In en, this message translates to:
  /// **'This is the document as uploaded, not the notarized copy.'**
  String get delViewerOriginalNotice;

  /// DEL-1 / `WN-262` — the 425 case. Nothing has failed; the vault has not published the seal yet.
  ///
  /// In en, this message translates to:
  /// **'Your sealed copy is still being prepared'**
  String get delNotReadyTitle;

  /// DEL-1 / `WN-262` — says the act succeeded, so a user does not read a wait as a loss.
  ///
  /// In en, this message translates to:
  /// **'The notarization is finished. Publishing the sealed PDF usually takes a few moments — try again shortly.'**
  String get delNotReadyBody;

  /// DEL-1 / FR-DEL-03 — confirms the download wrote a file the user can find: Files on iOS, the Downloads folder on Android. It briefly read "saved in the app", which was the honest wording while neither was true.
  ///
  /// In en, this message translates to:
  /// **'Saved to this phone.'**
  String get delSavedConfirmation;

  /// DEL-1 / NFR-OFF-04 — says what having saved it is good for, since the file itself is not browsable on the device.
  ///
  /// In en, this message translates to:
  /// **'You can open it without a connection, or use Share to send a copy.'**
  String get delSavedBody;

  /// DEL-1 — verbatim from Annex A-2 screen 9.
  ///
  /// In en, this message translates to:
  /// **'Back to Home'**
  String get delBackToHome;

  /// Completion screen title when the notary opens their own sealed session (MQA-10). The client wording (delCompletedTitle) speaks to the signer.
  ///
  /// In en, this message translates to:
  /// **'This document has been notarized'**
  String get delCompletedTitleNotary;

  /// Completion screen body for the notary (MQA-10), in place of the client's 'A copy has been saved to your documents.'
  ///
  /// In en, this message translates to:
  /// **'You can read, download or share the sealed copy here.'**
  String get delCompletedBodyNotary;

  /// Completion screen: the notary's way back, to the appointments they opened the session from (MQA-10).
  ///
  /// In en, this message translates to:
  /// **'Back to appointments'**
  String get delBackToAppointments;

  /// DEL-1 / FR-DEL-02 — the document view heading. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your notarized document'**
  String get delDocumentTitle;

  /// DEL-1 / FR-DEL-02 — the section holding what was notarized, by whom and when.
  ///
  /// In en, this message translates to:
  /// **'Notarial details'**
  String get delDetailsHeading;

  /// DEL-1 / FR-DEL-02 — the Electronic Notary Public who performed the act.
  ///
  /// In en, this message translates to:
  /// **'Notarized by'**
  String get delDetailNotary;

  /// DEL-1 / FR-DEL-02 — when the act was performed, in Manila time.
  ///
  /// In en, this message translates to:
  /// **'Date notarized'**
  String get delDetailDate;

  /// DEL-1 / FR-DEL-02 — the registry act number the server returns.
  ///
  /// In en, this message translates to:
  /// **'Act number'**
  String get delDetailActNumber;

  /// DEL-1 / FR-DEL-02 — the Doc./Page/Book/Series block the notarial seal carries. Named as the register entry because that is what a Philippine notary calls it.
  ///
  /// In en, this message translates to:
  /// **'Notarial register entry'**
  String get delRegisterHeading;

  /// DEL-1 — notarial register field, abbreviated exactly as it appears on the seal.
  ///
  /// In en, this message translates to:
  /// **'Doc. No.'**
  String get delRegisterDoc;

  /// DEL-1 — notarial register field.
  ///
  /// In en, this message translates to:
  /// **'Page No.'**
  String get delRegisterPage;

  /// DEL-1 — notarial register field.
  ///
  /// In en, this message translates to:
  /// **'Book No.'**
  String get delRegisterBook;

  /// DEL-1 — notarial register field, e.g. 'Series of 2026'.
  ///
  /// In en, this message translates to:
  /// **'Series of'**
  String get delRegisterSeries;

  /// DEL-1 / FR-DEL-04 — the verification section. Named for what the user wants from it rather than 'Verification reference', which is a phrase about our system.
  ///
  /// In en, this message translates to:
  /// **'Proof this is real'**
  String get delVerificationHeading;

  /// DEL-1 / FR-DEL-04 — the copyable reference.
  ///
  /// In en, this message translates to:
  /// **'Verification code'**
  String get delVerificationReference;

  /// MQA-6 F2 (PAL-181) — the Verify screen's 'what this proves'. That screen shows an empty reference field (WN-246: there is no code to prefill), so delVerificationExplainer's 'this code' pointed at nothing; the document card, which does show the code, keeps it.
  ///
  /// In en, this message translates to:
  /// **'Enter the reference printed on a notarized document to confirm it was notarized. Anyone can check it, without opening the document.'**
  String get delVerifyScreenExplainer;

  /// DEL-1 / FR-DEL-04 — the required one-line 'what this proves'. Says what it proves AND what it does not disclose, because the second is what makes it safe to share.
  ///
  /// In en, this message translates to:
  /// **'Anyone can enter this code on the NotarioPH website to confirm this document was notarized — without opening the document itself.'**
  String get delVerificationExplainer;

  /// DEL-1 / FR-DEL-04 — copies the verification code to the clipboard.
  ///
  /// In en, this message translates to:
  /// **'Copy code'**
  String get delCopyReference;

  /// DEL-1 / SF-25 — the confirmation that the copy happened. A silent copy leaves the user tapping twice.
  ///
  /// In en, this message translates to:
  /// **'Code copied.'**
  String get delCopiedConfirmation;

  /// DEL-1 / FR-DEL-04 — verifies the code against the registry from inside the app.
  ///
  /// In en, this message translates to:
  /// **'Check it now'**
  String get delCheckNow;

  /// DEL-1 / FR-DEL-04 — the verified outcome.
  ///
  /// In en, this message translates to:
  /// **'Confirmed notarized'**
  String get delVerifiedTitle;

  /// DEL-1 / FR-DEL-04 — states exactly what was confirmed, naming the notary and date rather than a bare tick.
  ///
  /// In en, this message translates to:
  /// **'The registry confirms this document was notarized by {notary} on {date}.'**
  String delVerifiedBody(String notary, String date);

  /// MQA-6 — the verified outcome when the server sends no notary or no date. Without it the field labels were read out as the values: 'notarized by Notarized by on Date notarized' (stg-qlegal 2026-11-02).
  ///
  /// In en, this message translates to:
  /// **'The registry confirms this document was notarized.'**
  String get delVerifiedBodyPlain;

  /// DEL-1 / FR-DEL-04 — the genuine negative. Says what was found, not that the user did something wrong.
  ///
  /// In en, this message translates to:
  /// **'This does not match the registry'**
  String get delNotVerifiedTitle;

  /// DEL-1 / FR-DEL-04, SF-26 — names both explanations, because the app cannot tell them apart, and gives the one safe next step.
  ///
  /// In en, this message translates to:
  /// **'The registry has no record matching this code, or the document has changed since it was notarized. Contact us before relying on it.'**
  String get delNotVerifiedBody;

  /// DEL-1 / FR-DEL-04 — the could-not-check outcome. **Not** the same as not verified: telling someone their notarized deed failed verification when the truth is the registry was unreachable is a serious harm. See WN-054.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t check just now'**
  String get delUncheckedTitle;

  /// DEL-1 — says explicitly that the document is not implicated, because that is the conclusion a worried user would otherwise draw.
  ///
  /// In en, this message translates to:
  /// **'This doesn\'t mean anything is wrong with your document — the verification service didn\'t answer. Try again in a moment.'**
  String get delUncheckedBody;

  /// DEL-1 / SF-08 / SF-30 — why the check control is briefly unavailable, and what it announces while busy. The ladder had no branch for the check already running, so tapping it disabled the control with nothing to say (WN-235).
  ///
  /// In en, this message translates to:
  /// **'Checking this code against the registry…'**
  String get delChecking;

  /// DEL-1 / NFR-OFF-04 — separates what still works offline from what does not, rather than one blanket 'no connection' message.
  ///
  /// In en, this message translates to:
  /// **'You\'re offline. You can still read this document; checking the code needs a connection.'**
  String get delOfflineNotice;

  /// DEL-1 / NFR-OFF-04 — tells the user the copy is local, so they know it will open without a connection.
  ///
  /// In en, this message translates to:
  /// **'Saved to this phone on {date}'**
  String delDownloadedAt(String date);

  /// DEL-1 / R-01 — the download needs an authenticated file stream, which no native client can hold today. Says the app cannot.
  ///
  /// In en, this message translates to:
  /// **'We can\'t save it to your phone yet'**
  String get delDownloadUnavailableTitle;

  /// DEL-1 / SF-26 — names the route the user still has. Email delivery is the server's, and FR-DEL-01 already requires it.
  ///
  /// In en, this message translates to:
  /// **'Downloading isn\'t switched on yet. Your document stays here and we\'ll email you a copy.'**
  String get delDownloadUnavailableBody;

  /// DEL-1 — sharing needs a downloaded file; without the download there is nothing to share.
  ///
  /// In en, this message translates to:
  /// **'We can\'t open the share sheet yet'**
  String get delShareUnavailableTitle;

  /// DEL-1 / SF-26 — offers the thing that does work, which is the code, not the file.
  ///
  /// In en, this message translates to:
  /// **'Sharing needs a saved copy of the document, and saving isn\'t switched on yet. You can copy the verification code and send that instead.'**
  String get delShareUnavailableBody;

  /// DEL-1 — SGN-1 is blocked on Annex E open item #24, so the signing branch of this shared surface is named rather than guessed at. See WN-055.
  ///
  /// In en, this message translates to:
  /// **'Signed documents arrive here too'**
  String get delSignedPending;

  /// DEL-1 — states the dependency plainly rather than drawing a signing view on an unmade decision.
  ///
  /// In en, this message translates to:
  /// **'When signing is available, a signed document will appear on this screen in the same way. What it shows will depend on the service chosen.'**
  String get delSignedPendingBody;

  /// SET-2 — the client's profile screen, reached from the account card at the top of Settings. The app had no profile surface at all: a name and an email on that card were everything a user could see about themselves, and the phone and address the notarial record uses were invisible on a phone.
  ///
  /// In en, this message translates to:
  /// **'Your profile'**
  String get proTitle;

  /// SET-2 — the profile screen's one-line lead. Says whose record it is without promising where it appears; the address and legal name do travel into notarial documents, and naming that here would need legal sign-off.
  ///
  /// In en, this message translates to:
  /// **'This is what NotarioPH holds about you.'**
  String get proLead;

  /// SET-2 — the heading over the three name parts. 'Legal', because this is the name a notary matches against an ID, not a display name.
  ///
  /// In en, this message translates to:
  /// **'Legal name'**
  String get proSectionName;

  /// SET-2 — the heading over the email address and mobile number.
  ///
  /// In en, this message translates to:
  /// **'Contact details'**
  String get proSectionContact;

  /// SET-2 — the heading over the client principal's address: street, barangay, city or province.
  ///
  /// In en, this message translates to:
  /// **'Home address'**
  String get proSectionAddress;

  /// SET-2 — the heading over the account type and identity state.
  ///
  /// In en, this message translates to:
  /// **'Account'**
  String get proSectionAccount;

  /// SET-2 — a profile field label, matching the words registration used for the same part of the name.
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get proFieldFirstName;

  /// SET-2 — a profile field label. Kept separate because a Philippine middle name is part of the legal name and splitting it back out of a display name is guesswork.
  ///
  /// In en, this message translates to:
  /// **'Middle name'**
  String get proFieldMiddleName;

  /// SET-2 — a profile field label.
  ///
  /// In en, this message translates to:
  /// **'Last name'**
  String get proFieldLastName;

  /// SET-2 — a profile field label. Read-only on this screen: the address is how you sign in, and changing it is an account change rather than a detail edit.
  ///
  /// In en, this message translates to:
  /// **'Email address'**
  String get proFieldEmail;

  /// SET-2 — a profile field label. 'Mobile', because the server only accepts a Philippine mobile number here.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get proFieldPhone;

  /// SET-2 — a profile field label for the house number and street.
  ///
  /// In en, this message translates to:
  /// **'Street address'**
  String get proFieldStreet;

  /// SET-2 — a profile field label. A Philippine address has one, and the notarial record keeps it as its own field.
  ///
  /// In en, this message translates to:
  /// **'Barangay'**
  String get proFieldBarangay;

  /// SET-2 — a profile field label.
  ///
  /// In en, this message translates to:
  /// **'City or province'**
  String get proFieldCityProvince;

  /// SET-2 — the row that names what kind of account this is. The words come from the role vocabulary the rest of the app already uses.
  ///
  /// In en, this message translates to:
  /// **'Account type'**
  String get proFieldAccountType;

  /// SET-2 — what stands in for a detail the account does not have. Said in words rather than left blank: an empty row reads as something the app lost.
  ///
  /// In en, this message translates to:
  /// **'Not set'**
  String get proNotSet;

  /// SET-2 — the email address has been verified by code.
  ///
  /// In en, this message translates to:
  /// **'Confirmed'**
  String get proEmailConfirmed;

  /// SET-2 — the email address has not been verified yet. 'Yet', because it is a step not taken rather than something wrong.
  ///
  /// In en, this message translates to:
  /// **'Not confirmed yet'**
  String get proEmailUnconfirmed;

  /// SET-2 — what the account card at the top of Settings now does. The card used to be a label; it is the door to the profile screen. MQA-9: no longer says edit, because the profile screen is read-only.
  ///
  /// In en, this message translates to:
  /// **'See your details'**
  String get proOpenFromSettings;

  /// SET-1 — the Settings heading, from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get setTitle;

  /// SET-1 / FR-SET-01 — groups text size and language. Named for what it does rather than 'Display', which is a word about screens.
  ///
  /// In en, this message translates to:
  /// **'How the app looks'**
  String get setSectionDisplay;

  /// SET-1 / FR-SET-03 / SF-32 — groups the haptic and sound toggles.
  ///
  /// In en, this message translates to:
  /// **'Sounds and vibration'**
  String get setSectionFeedback;

  /// SET-1 / FR-SET-04 — verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Privacy and my data'**
  String get setSectionPrivacy;

  /// NPH-UI-4 — groups Notifications and Privacy and my data on Settings. Not "Your account": that is already the profile card's title when no name is on file (setProfileNameUnavailable), and the screen would say it twice.
  ///
  /// In en, this message translates to:
  /// **'Notifications and privacy'**
  String get setSectionAccount;

  /// SET-1 — groups the controls that decide what happens when the user signs in. Plain language, like every other heading in this screen: web calls the equivalent tab "Security", which is the word a security team uses rather than the one a client would.
  ///
  /// In en, this message translates to:
  /// **'Signing in'**
  String get setSectionSignIn;

  /// SET-1 / FR-AU-03 — the email-MFA switch. Named for what the user experiences rather than for the mechanism; "MFA" appears nowhere a client can read it.
  ///
  /// In en, this message translates to:
  /// **'Email code at sign-in'**
  String get setMfaTitle;

  /// SET-1 / FR-AU-03 — the switch's subtitle when email MFA is on. States the consequence, matching web's "You will be asked for a code on each new sign-in."
  ///
  /// In en, this message translates to:
  /// **'You\'ll be asked for a code by email each time you sign in.'**
  String get setMfaOn;

  /// SET-1 / FR-AU-03 — the subtitle when it is off. Says plainly what is no longer happening, so turning it off is an informed choice rather than a silent weakening.
  ///
  /// In en, this message translates to:
  /// **'Signing in won\'t ask for an email code.'**
  String get setMfaOff;

  /// SET-1 / FR-AU-03 — shown while the server is being asked. Not "off": an unanswered question is not a setting, and drawing it as off would invite a user to turn on something already on.
  ///
  /// In en, this message translates to:
  /// **'Checking this setting…'**
  String get setMfaChecking;

  /// SET-1 / FR-AU-03 — the read failed. The switch is not drawn at all in this state: a control that cannot report its own position is one whose next tap does something the user did not predict.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t read this setting just now.'**
  String get setMfaUnavailable;

  /// SET-1 / FR-AU-03 — this session has already passed its code check. Mirrors web's "Verified this session" badge.
  ///
  /// In en, this message translates to:
  /// **'Verified for this sign-in.'**
  String get setMfaVerifiedNow;

  /// SET-1 / FR-AU-03 — MFA is on and this session has not passed it. Mobile raises the challenge from the interceptor, so there is nothing to tap here; the next request sends the user to the code screen on its own.
  ///
  /// In en, this message translates to:
  /// **'A code is still needed for this sign-in.'**
  String get setMfaVerifyNeeded;

  /// SET-1 / FR-AU-03 — confirmation after enabling. Matches web's toast.
  ///
  /// In en, this message translates to:
  /// **'Email codes are on.'**
  String get setMfaTurnedOn;

  /// SET-1 / FR-AU-03 — confirmation after disabling. Said as plainly as the opposite, rather than softened: the user has reduced their own protection and the app should not be coy about it.
  ///
  /// In en, this message translates to:
  /// **'Email codes are off.'**
  String get setMfaTurnedOff;

  /// SET-1 / FR-AU-03 — the write was refused. The switch returns to the position the server still holds, so the message explains a control that visibly moved back.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t change that setting. Please try again.'**
  String get setMfaChangeFailed;

  /// SET-1 / FR-SET-05 — groups legal documents, version and contact.
  ///
  /// In en, this message translates to:
  /// **'About this app'**
  String get setSectionAbout;

  /// SET-1 — the light/dark appearance row in the Display section.
  ///
  /// In en, this message translates to:
  /// **'Appearance'**
  String get setAppearance;

  /// SET-1 — what the appearance row offers, so the choice is clear before opening it.
  ///
  /// In en, this message translates to:
  /// **'Light appearance'**
  String get setAppearanceSubtitle;

  /// SET-1 — heading of the appearance screen.
  ///
  /// In en, this message translates to:
  /// **'Appearance'**
  String get setAppearanceChoose;

  /// SET-1 — mirrors setLanguageApplies: says the change is immediate and app-wide.
  ///
  /// In en, this message translates to:
  /// **'NotarioPH uses the approved light appearance.'**
  String get setAppearanceApplies;

  /// SET-1 — ThemeMode.system. Named for what it does rather than the word 'system', which is jargon.
  ///
  /// In en, this message translates to:
  /// **'Match my device'**
  String get setAppearanceSystem;

  /// SET-1 — ThemeMode.light.
  ///
  /// In en, this message translates to:
  /// **'Light'**
  String get setAppearanceLight;

  /// SET-1 — ThemeMode.dark.
  ///
  /// In en, this message translates to:
  /// **'Dark'**
  String get setAppearanceDark;

  /// SET-1 / FR-SET-02 — verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get setLanguage;

  /// SET-1 / FR-SET-02 / SF-16 — the language screen heading.
  ///
  /// In en, this message translates to:
  /// **'Choose your language'**
  String get setLanguageChoose;

  /// SET-1 — says the change is immediate and reversible, because the fear of an irreversible setting is why people do not touch settings.
  ///
  /// In en, this message translates to:
  /// **'The app changes language straight away. You can change it back any time.'**
  String get setLanguageApplies;

  /// SET-1 / FR-SET-03 — verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get setNotifications;

  /// NTF-16 / NTF-1: the notification preferences screen's description. Its own words, not the pre-prompt's (which asks for consent). The second sentence is NTF-1's decision stated plainly: until push is set up (DEV-02), alerts reach the user only while the app is open. Change it when push lands.
  ///
  /// In en, this message translates to:
  /// **'Choose what we tell you about. For now, alerts only arrive while the app is open.'**
  String get setNotificationsIntro;

  /// NTF-14: the spoken label and tooltip of the settings control in the notification centre's header, which opens the notification preferences screen.
  ///
  /// In en, this message translates to:
  /// **'Notification settings'**
  String get notOpenPreferences;

  /// SET-1 — verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Manage what we send you'**
  String get setNotificationsSubtitle;

  /// SET-1 / FR-SET-03 / SF-32 — the haptic feedback toggle. 'Vibration' rather than 'Haptics', which is a word from a spec sheet.
  ///
  /// In en, this message translates to:
  /// **'Vibration'**
  String get setHaptics;

  /// SET-1 — says what the setting does in terms of what the user will feel.
  ///
  /// In en, this message translates to:
  /// **'A short buzz when something finishes.'**
  String get setHapticsSubtitle;

  /// SET-1 / FR-SET-03 / SF-32 — the sound toggle.
  ///
  /// In en, this message translates to:
  /// **'Sounds'**
  String get setSounds;

  /// SET-1 — the sound half of the same pair.
  ///
  /// In en, this message translates to:
  /// **'A short tone when something finishes.'**
  String get setSoundsSubtitle;

  /// SET-1 / FR-SET-04 — verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Consents, my data, delete account'**
  String get setPrivacySubtitle;

  /// SET-1 / FR-SET-05 — the legal documents row.
  ///
  /// In en, this message translates to:
  /// **'Terms and Privacy Notice'**
  String get setLegal;

  /// SET-1 / FR-SET-05 — says what the row leads to, now that it leads somewhere.
  ///
  /// In en, this message translates to:
  /// **'The documents you agreed to'**
  String get setLegalSubtitle;

  /// SET-1 / FR-SET-05 — the app shows the Client's approved wording unchanged, not a mobile summary. Says so, because a shortened policy is a different policy.
  ///
  /// In en, this message translates to:
  /// **'The same documents published on the website, word for word.'**
  String get legalIndexNote;

  /// SET-1 / FR-SET-05 / SEC-08 — which version of the document this is. Consent is recorded against the wording shown, so the date is on the screen rather than behind it.
  ///
  /// In en, this message translates to:
  /// **'Effective {date}'**
  String legalEffective(String date);

  /// SET-1 / FR-SET-05 — the introduction runs to several paragraphs before the first part; the rest is one tap away rather than in the way.
  ///
  /// In en, this message translates to:
  /// **'Show the full introduction'**
  String get legalIntroMore;

  /// SET-1 — the same control, once it is open. A disclosure that cannot be closed traps the reader below it.
  ///
  /// In en, this message translates to:
  /// **'Hide the full introduction'**
  String get legalIntroLess;

  /// SET-1 / FR-SET-05 — heads the collapsed parts, which are a table of contents until one is opened.
  ///
  /// In en, this message translates to:
  /// **'What\'s in this document'**
  String get legalSectionsHeading;

  /// SET-1 / SF-30 — a screen reader announces what happens on tap; a collapsed heading alone does not say it can be opened.
  ///
  /// In en, this message translates to:
  /// **'Tap to read this part'**
  String get legalSectionHint;

  /// SET-1 / SF-30 — the same control once the part is open, so the announcement matches what the tap will do.
  ///
  /// In en, this message translates to:
  /// **'Tap to close this part'**
  String get legalSectionHintOpen;

  /// SET-1 — a link naming a document that does not exist. Says so and points at the list, rather than guessing which policy the reader meant.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t find that document. Both are listed here.'**
  String get legalDocumentUnknown;

  /// FR-AU-05 / SEC-05 — the purge reports a partial failure. Says what is true (signed out) and what is not (fully cleared), and why it matters (WN-099).
  ///
  /// In en, this message translates to:
  /// **'You\'re signed out, but some information couldn\'t be removed from this device. Please get in touch if you\'re using a shared phone.'**
  String get setSignOutPartial;

  /// SET-1 / FR-SET-05 — the version and build, which support asks for first.
  ///
  /// In en, this message translates to:
  /// **'Version {version} ({build})'**
  String setVersion(String version, String build);

  /// SET-1 / FR-SET-05 — routes to FND-4's support channel rather than a second one.
  ///
  /// In en, this message translates to:
  /// **'Contact us'**
  String get setContact;

  /// SET-1 — verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get setSignOut;

  /// SET-1 / SF-24 — signing out clears everything on this device, so it is confirmed.
  ///
  /// In en, this message translates to:
  /// **'Sign out of NotarioPH?'**
  String get setSignOutConfirmTitle;

  /// SET-1 / SF-24 — states the consequence AND that it is not a loss, because 'everything will be removed' reads as deletion.
  ///
  /// In en, this message translates to:
  /// **'Your documents and messages will be removed from this phone. They stay safe in your account, and you\'ll see them again when you sign back in.'**
  String get setSignOutConfirmBody;

  /// SET-1 — the verification state, which the app genuinely knows.
  ///
  /// In en, this message translates to:
  /// **'Identity verified'**
  String get setProfileVerified;

  /// SET-1 / FR-NAV-05 — the browse-only state. States the fact without scolding.
  ///
  /// In en, this message translates to:
  /// **'Identity not verified yet'**
  String get setProfileUnverified;

  /// PAL-92 — the Settings card's state line while a person reviews the identity check (identityStatus pending).
  ///
  /// In en, this message translates to:
  /// **'ID being checked. We\'ll notify you.'**
  String get setProfileUnderReview;

  /// SET-1 — resumes verification from Settings, the same destination Home offers.
  ///
  /// In en, this message translates to:
  /// **'Verify my identity'**
  String get setProfileVerify;

  /// SET-1 — the profile card's heading when the name cannot be read. The app never invents a name; see WN-057.
  ///
  /// In en, this message translates to:
  /// **'Your account'**
  String get setProfileNameUnavailable;

  /// SET-1 / FR-SET-06 — the legal-name edit.
  ///
  /// In en, this message translates to:
  /// **'Change my legal name'**
  String get setLegalNameEdit;

  /// SET-1 / FR-SET-06 — the plain warning, with the reason. 'May' because whether re-verification is required is the Client's rule, not ours to state as certain.
  ///
  /// In en, this message translates to:
  /// **'Changing your legal name may mean verifying your identity again, because the name on your documents has to match your ID.'**
  String get setLegalNameWarning;

  /// SET-1 / FR-SET-04 / SEC-12 — the Data Privacy Act rights section.
  ///
  /// In en, this message translates to:
  /// **'Your rights over your data'**
  String get setRightsHeading;

  /// SET-1 / FR-SET-04 — viewing the consents ONB-7 recorded.
  ///
  /// In en, this message translates to:
  /// **'See what I agreed to'**
  String get setRightConsents;

  /// SET-1 / FR-SET-04 — the required plain consequence statement. Says explicitly that looking is safe, because people avoid privacy screens for fear of triggering something.
  ///
  /// In en, this message translates to:
  /// **'Shows the date you agreed and what each agreement covers. Nothing changes by looking.'**
  String get setRightConsentsConsequence;

  /// SET-1 / FR-SET-04 — withdrawing consent where lawful.
  ///
  /// In en, this message translates to:
  /// **'Withdraw an agreement'**
  String get setRightWithdraw;

  /// SET-1 / FR-SET-04 — 'where lawful' stated as a plain consequence rather than a legal caveat.
  ///
  /// In en, this message translates to:
  /// **'Some agreements can\'t be withdrawn while a notarization is in progress, because the law requires us to keep the record. We\'ll tell you which before anything changes.'**
  String get setRightWithdrawConsequence;

  /// SET-1 / FR-SET-04 / SEC-12 — the data-portability right.
  ///
  /// In en, this message translates to:
  /// **'Get a copy of my data'**
  String get setRightCopy;

  /// SET-1 / FR-SET-04 — the consequence, including the reassurance that a copy request is not a deletion request.
  ///
  /// In en, this message translates to:
  /// **'We\'ll prepare a file with the information we hold about you and tell you when it\'s ready. Nothing is deleted.'**
  String get setRightCopyConsequence;

  /// SET-1 / FR-SET-04 / SF-24 — named for the action it performs, not 'Continue'.
  ///
  /// In en, this message translates to:
  /// **'Delete my account'**
  String get setRightDelete;

  /// SET-1 / FR-SET-04 / SF-24 — the consequence, including the two things a person would be wrong to assume: that their notarized deeds stop being valid, and that everything disappears.
  ///
  /// In en, this message translates to:
  /// **'Your account and everything in it are removed. Notarized documents already issued stay valid, and we may have to keep the notarial record — the law requires it. This can\'t be undone.'**
  String get setRightDeleteConsequence;

  /// SHIP-5 — under 'Delete my account' in Settings. 'Ask us' because the app files a request; it does not erase on the spot.
  ///
  /// In en, this message translates to:
  /// **'Ask us to remove your account and its data'**
  String get setDeleteAccountSubtitle;

  /// SHIP-5 / SF-24 — confirmation title; the body is setRightDeleteConsequence.
  ///
  /// In en, this message translates to:
  /// **'Delete your NotarioPH account?'**
  String get setDeleteConfirmTitle;

  /// SHIP-5 — the deletion request failed; nothing changed.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t send your request. You\'re still signed in. Try again, or contact us.'**
  String get setDeleteFailed;

  /// SHIP-5 — closes the deletion receipt.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get setReceiptDone;

  /// SET-1 — no data-subject-rights endpoint exists (Sec. 3.5 gap). Says the app cannot, never that the user cannot ask.
  ///
  /// In en, this message translates to:
  /// **'These requests aren\'t switched on yet'**
  String get setRightsUnavailableTitle;

  /// SET-1 / SEC-12 / SF-26 — the right exists whether or not the button does, and the support channel is a real route that takes the request today. See WN-058.
  ///
  /// In en, this message translates to:
  /// **'Your rights still apply. Contact us and we\'ll take your request and send you a receipt.'**
  String get setRightsUnavailableBody;

  /// SET-1 / FR-SET-04 — the confirmed submission receipt.
  ///
  /// In en, this message translates to:
  /// **'We\'ve got your request'**
  String get setReceiptTitle;

  /// SET-1 / FR-SET-04 — the receipt carries a reference, because 'we got it' with nothing to quote is not a receipt.
  ///
  /// In en, this message translates to:
  /// **'Reference {reference}. Keep this — it\'s how you can ask us about your request.'**
  String setReceiptBody(String reference);

  /// SET-1 / SEC-08 — when a consent was given.
  ///
  /// In en, this message translates to:
  /// **'Agreed on {date}'**
  String setConsentRecordedOn(String date);

  /// SET-1 — the backend keeps one acceptance timestamp, not per-purpose consent records, so there is nothing granular to list. See WN-058.
  ///
  /// In en, this message translates to:
  /// **'We can\'t show your agreements here yet. Contact us and we\'ll send you what we hold.'**
  String get setConsentsUnavailable;

  /// SET-1 / SF-07 / SF-30 — announces the chosen item in a list of options. A tick alone tells a screen-reader user nothing about which of five languages is in use. Shared, because SET-1 will not be the last list of choices.
  ///
  /// In en, this message translates to:
  /// **'Selected'**
  String get commonSelected;

  /// SUP-1 — the help screen heading, verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Help Centre'**
  String get helpTitle;

  /// SUP-1 / FND-4 — verbatim from the proposed design. FND-4 owns the channel; SUP-1 only places the entry point.
  ///
  /// In en, this message translates to:
  /// **'Chat with support'**
  String get helpChat;

  /// SUP-1 — verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Get real-time help from our team.'**
  String get helpChatSubtitle;

  /// SUP-1 / FND-4 — verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Call us'**
  String get helpCall;

  /// SUP-1 — the line directly beneath the Help Centre heading, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'We\'re here to help.'**
  String get helpLead;

  /// SUP-1 — the paragraph beneath helpLead, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Get support, find answers, and make the most of your NotarioPH experience.'**
  String get helpIntro;

  /// SUP-1 — the line beneath the call row's heading, verbatim from the approved reference. The number and the hours sit below it, from FND-4's configuration rather than from this string.
  ///
  /// In en, this message translates to:
  /// **'Speak with a support specialist.'**
  String get helpCallSubtitle;

  /// SUP-1 / WIR-19 — shown beside the chat row when the support roster has someone on it. The reference also prints an average response time; nothing in the app measures one, so it is not claimed.
  ///
  /// In en, this message translates to:
  /// **'Online now'**
  String get helpChatOnline;

  /// WN-297 — the sheet that stands in front of the user while a support conversation is being opened. The wait used to be a line of text above the Help menu, which read as nothing happening and invited the repeated tapping that opened a conversation per tap.
  ///
  /// In en, this message translates to:
  /// **'Connecting you with support'**
  String get helpChatOpeningTitle;

  /// WN-297 — what is happening during the wait, said plainly. No promise about how long: the roster and the conversation are two requests and neither is timed anywhere.
  ///
  /// In en, this message translates to:
  /// **'We\'re finding someone to help you. This takes a moment.'**
  String get helpChatOpeningBody;

  /// WN-297 — leaves the wait (SF-34: a modal always has an obvious way out). Not 'Cancel': nothing the user did is being undone, they are stepping away from the wait.
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get helpChatOpeningCancel;

  /// WN-297 / FR-SUP-01 — an empty support roster is a real state, not an error. The sheet says so and offers the hotline, which is the channel that still works (SF-26).
  ///
  /// In en, this message translates to:
  /// **'No one is on chat right now'**
  String get helpChatUnavailableTitle;

  /// WN-297 / SF-26 — what to do when nobody is on chat and a hotline is configured. Replaced `supChatUnavailable`, which repeated its own heading and then named the channel — the sheet's title already says no one is on chat, so the body is only the way forward.
  ///
  /// In en, this message translates to:
  /// **'Call us instead and someone will pick up during support hours.'**
  String get helpChatUnavailableCallBody;

  /// WN-297 — the same ending where no hotline is configured, which is a real environment (staging has none). Names the path that does work rather than offering a call that cannot be made.
  ///
  /// In en, this message translates to:
  /// **'Try again in a little while. You can also leave us a message from the Help screen.'**
  String get helpChatUnavailableMessageBody;

  /// WN-297 — the open did not go through. Said in the sheet with a retry and the hotline beside it, rather than as a snackbar that disappears before it can be acted on.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t start the chat'**
  String get helpChatFailedTitle;

  /// WN-297 — reassurance first, then the two ways forward. DSG-1's voice: the app takes the blame for its own failures.
  ///
  /// In en, this message translates to:
  /// **'Nothing you did caused this. Try again, or call us and we\'ll pick it up from there.'**
  String get helpChatFailedBody;

  /// SUP-1 — the card at the foot of the Help Centre, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Support Hours'**
  String get helpSupportHoursTitle;

  /// SUP-1 — the line beneath the support hours, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'We aim to respond to all inquiries within 1 business day.'**
  String get helpSupportHoursResponse;

  /// SUP-1 / FR-SUP-05 — the FAQ section heading, verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Common questions'**
  String get helpCommonQuestions;

  /// SUP-1 / FR-SUP-05 — opens the questions the NotarioPH website publishes, and heads that screen. The five above answer what a person getting a document notarised asks; these answer enrolment, fees and policy.
  ///
  /// In en, this message translates to:
  /// **'More questions'**
  String get helpFaqBrowse;

  /// SUP-1 — says where the answers come from, so a caller knows they are the same ones they read online.
  ///
  /// In en, this message translates to:
  /// **'The full list from the NotarioPH website'**
  String get helpFaqBrowseSubtitle;

  /// SUP-1 / DES-32 — the copy is the Client's and is shown unchanged. Says so, because an app that re-words a published answer is giving a second answer.
  ///
  /// In en, this message translates to:
  /// **'The same answers the website publishes, word for word.'**
  String get helpFaqBrowseIntro;

  /// SUP-1 / FR-SUP-05 — heads a link the published answer makes to another one, which the website renders inline.
  ///
  /// In en, this message translates to:
  /// **'Related answer'**
  String get helpFaqRelated;

  /// SUP-1 / FR-SUP-04 — the contextual-help heading. Names what the help is about, so a user who opened it by accident knows why it is there.
  ///
  /// In en, this message translates to:
  /// **'About this screen'**
  String get helpAboutThisScreen;

  /// SUP-1 / FR-SUP-05 — the How-it-works refresher. Opens ONB-2's screen rather than a second copy of it.
  ///
  /// In en, this message translates to:
  /// **'How NotarioPH works'**
  String get helpRefresher;

  /// SUP-1 / FR-SUP-04 — the escalation heading on a help topic, so chat and call are always one tap away.
  ///
  /// In en, this message translates to:
  /// **'Still stuck?'**
  String get helpStillStuck;

  /// SUP-1 / FR-SUP-07 / NFR-OFF-04 — help ships with the app, so it reads offline including on a first launch. Says what still works rather than what does not.
  ///
  /// In en, this message translates to:
  /// **'You\'re offline. You can still read the help below.'**
  String get helpOfflineNotice;

  /// SUP-1 / FR-SUP-04 — contextual help for the `getting_started` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Getting started'**
  String get helpTopicGettingStartedTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `getting_started` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'NotarioPH lets you get a document notarized without going anywhere. You take photos of it, we check who you are, and a notary meets you by video. Each step tells you what to do next.'**
  String get helpTopicGettingStartedBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `signing_in` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Signing in'**
  String get helpTopicSigningInTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `signing_in` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Use the email address you signed up with. We send a code to that address instead of asking for a password. If the code does not arrive, wait a minute and ask for a new one.'**
  String get helpTopicSigningInBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `your_details` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your name and email'**
  String get helpTopicYourDetailsTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `your_details` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Use your full legal name, spelled the way it is on your ID. The notary has to match them. You can fix a spelling later, but a new name may mean checking your ID again.'**
  String get helpTopicYourDetailsBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `email_verification` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Checking your email'**
  String get helpTopicEmailVerificationTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `email_verification` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'We send you a six-digit code. Type it in to show the address is yours. The code lasts a few minutes. Look in your spam folder if you cannot find it.'**
  String get helpTopicEmailVerificationBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `identity_verification` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Proving who you are'**
  String get helpTopicIdentityVerificationTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `identity_verification` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'The law says a notary must know who signed. You take a photo of your ID and a short video of your face. We compare the two. Your photos are stored safely and are not shared.'**
  String get helpTopicIdentityVerificationBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `account_recovery` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Getting back in'**
  String get helpTopicAccountRecoveryTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `account_recovery` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'If you cannot get in, we email you a link to set a new password. The link only works for a short time. Ask for a new one if it has run out.'**
  String get helpTopicAccountRecoveryBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `home` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your home screen'**
  String get helpTopicHomeTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `home` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Home shows what you have going on. Start a new notarization from the button at the top. Anything you have sent us appears below it.'**
  String get helpTopicHomeBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `documents` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your documents'**
  String get helpTopicDocumentsTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `documents` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Every document you send us is here, with what is happening to it. Tap one to read it, rename it or remove it. A document being checked cannot be opened yet.'**
  String get helpTopicDocumentsBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `notarization_request` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Asking for a notary'**
  String get helpTopicNotarizationRequestTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `notarization_request` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Tell us what kind of notarial act you need and when you are free. We show the fee before you pay. A notary is then matched to you.'**
  String get helpTopicNotarizationRequestBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `payment` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Paying'**
  String get helpTopicPaymentTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `payment` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'You pay before the session. The screen shows the fee and any charges. If a payment fails, nothing is taken and you can try again.'**
  String get helpTopicPaymentBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `video_session` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your video session'**
  String get helpTopicVideoSessionTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `video_session` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'You meet the notary by video. Make sure your face is lit and your phone is charged. The session is recorded because the law requires it. You sign on screen at the end.'**
  String get helpTopicVideoSessionBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `signing` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Signing a document'**
  String get helpTopicSigningTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `signing` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Signing without a notary is not ready yet. If your document needs a notary, you can ask for one now. Contact us if you are not sure which you need.'**
  String get helpTopicSigningBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `invitations` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Being asked to sign'**
  String get helpTopicInvitationsTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `invitations` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Someone can invite you to sign their document. Open the link they sent you. If it has run out or was cancelled, ask them to send a new one.'**
  String get helpTopicInvitationsBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `delivery` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your finished document'**
  String get helpTopicDeliveryTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `delivery` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'When it is done you can read it, save it and send it on. It carries a code anyone can check to see the notarization is real. The code does not show them the document.'**
  String get helpTopicDeliveryBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `notifications` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Messages from us'**
  String get helpTopicNotificationsTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `notifications` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'We tell you when your notary is ready and when your document is done. You choose what we send you in Settings. We never send offers.'**
  String get helpTopicNotificationsBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `settings` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get helpTopicSettingsTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `settings` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Make the text bigger, choose your language, and pick what we tell you about. Every change happens straight away and is remembered.'**
  String get helpTopicSettingsBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `privacy` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Your data'**
  String get helpTopicPrivacyTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `privacy` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'You can see what you agreed to, ask for a copy of what we hold, and ask us to delete your account. We explain what each one does before you choose.'**
  String get helpTopicPrivacyBody;

  /// SUP-1 / FR-SUP-04 — contextual help for the `help` registry topic. Developer-authored at Grade 5-6 (SF-15) pending the DSG-1 Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Help'**
  String get helpTopicHelpTitle;

  /// SUP-1 / FR-SUP-04 — answers the questions that arise on the `help` screens. Short sentences and common words, checked by the readability gate.
  ///
  /// In en, this message translates to:
  /// **'Chat or call us any time during opening hours. The questions below cover what people ask most. Each screen also has help for that step.'**
  String get helpTopicHelpBody;

  /// SUP-1 / FR-SUP-05 — an FAQ question, verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'What is a jurat?'**
  String get helpFaqJuratQuestion;

  /// SUP-1 / FR-SUP-05 — the answer, Developer-authored at Grade 5-6 pending the DSG-1 Copy Deck (DES-32).
  ///
  /// In en, this message translates to:
  /// **'A jurat is a notarial act where you swear that what your document says is true. You sign it in front of the notary. It is used for affidavits and sworn statements.'**
  String get helpFaqJuratAnswer;

  /// SUP-1 / FR-SUP-05 — an FAQ question, verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'How much does notarization cost?'**
  String get helpFaqCostQuestion;

  /// SUP-1 / FR-SUP-05 — the answer, Developer-authored at Grade 5-6 pending the DSG-1 Copy Deck (DES-32).
  ///
  /// In en, this message translates to:
  /// **'The fee depends on the act. We show you the exact amount before you pay, and nothing is charged until you agree to it.'**
  String get helpFaqCostAnswer;

  /// SUP-1 / FR-SUP-05 — an FAQ question, verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Is online notarization legal?'**
  String get helpFaqLegalQuestion;

  /// SUP-1 / FR-SUP-05 — the answer, Developer-authored at Grade 5-6 pending the DSG-1 Copy Deck (DES-32).
  ///
  /// In en, this message translates to:
  /// **'Yes. The Supreme Court allows notarization by video in the Philippines. The notary must see you, check your ID and keep a record of the session.'**
  String get helpFaqLegalAnswer;

  /// SUP-1 / FR-SUP-05 — an FAQ question, verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'What IDs can I use?'**
  String get helpFaqIdsQuestion;

  /// SUP-1 / FR-SUP-05 — the answer, Developer-authored at Grade 5-6 pending the DSG-1 Copy Deck (DES-32).
  ///
  /// In en, this message translates to:
  /// **'Any current government ID with your photo and signature works. A passport, driver\'s licence, PhilID or UMID are all fine. It must not be expired.'**
  String get helpFaqIdsAnswer;

  /// SUP-1 / FR-SUP-05 — an FAQ question, verbatim from the proposed design.
  ///
  /// In en, this message translates to:
  /// **'Can someone help me on the phone?'**
  String get helpFaqPhoneQuestion;

  /// SUP-1 / FR-SUP-05 — the answer, Developer-authored at Grade 5-6 pending the DSG-1 Copy Deck (DES-32).
  ///
  /// In en, this message translates to:
  /// **'Yes. Call us and a person will walk you through it. You can also ask a family member to sit with you while you use the app.'**
  String get helpFaqPhoneAnswer;

  /// MQA-8 (10/29): the phone answer while no hotline is configured (Annex E #9 open), so it does not tell the user to call a number the app cannot show.
  ///
  /// In en, this message translates to:
  /// **'Not by phone yet. Chat with our support team and a person will walk you through it. You can also ask a family member to sit with you while you use the app.'**
  String get helpFaqPhoneAnswerNoLine;

  /// OPS-1 / FR-GEN-10 — the maintenance screen heading, verbatim from the proposed design. Non-alarming: it says we are coming back, not that something broke.
  ///
  /// In en, this message translates to:
  /// **'We\'ll be right back'**
  String get opsMaintenanceTitle;

  /// OPS-1 / FR-GEN-10 — verbatim from the proposed design. The middle sentence is the load-bearing one: the first thing a person fears when an app goes down is that their documents went with it.
  ///
  /// In en, this message translates to:
  /// **'We\'re making some quick improvements. Your documents and appointments are safe. Please try again in a little while.'**
  String get opsMaintenanceBody;

  /// OPS-1 / FR-GEN-10 — the support card heading, verbatim from the proposed design. The criterion requires support contact details on this screen.
  ///
  /// In en, this message translates to:
  /// **'Need something urgently?'**
  String get opsMaintenanceUrgent;

  /// Client home redesign: closes the specialization filter sheet.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get directoryFilterDone;

  /// ENP appointments: switches to the calendar view.
  ///
  /// In en, this message translates to:
  /// **'Calendar'**
  String get enpApptsViewCalendar;

  /// ENP appointments: switches to the list view.
  ///
  /// In en, this message translates to:
  /// **'List'**
  String get enpApptsViewList;

  /// ENP available documents page title.
  ///
  /// In en, this message translates to:
  /// **'Available documents'**
  String get enpAvailableDocumentsTitle;

  /// ENP billing account detail page title.
  ///
  /// In en, this message translates to:
  /// **'Billing account'**
  String get enpBillingAccountTitle;

  /// ENP create fan: upload a document on behalf of a client.
  ///
  /// In en, this message translates to:
  /// **'Upload for client'**
  String get enpFanUploadForClient;

  /// ENP create fan: upload the notary's own document.
  ///
  /// In en, this message translates to:
  /// **'Upload for yourself'**
  String get enpFanUploadForYourself;

  /// ENP Home header: tooltip of the QChat button.
  ///
  /// In en, this message translates to:
  /// **'QChat'**
  String get enpHeaderQchat;

  /// ENP Home header: what a screen reader says for the QChat button while it has unread conversations.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{QChat, 1 unread} other{QChat, {count} unread}}'**
  String enpHeaderQchatUnread(num count);

  /// ENP invite QR page title.
  ///
  /// In en, this message translates to:
  /// **'My client invite QR'**
  String get enpInviteQrTitle;

  /// ENP More row: client billing accounts.
  ///
  /// In en, this message translates to:
  /// **'Billing accounts'**
  String get enpMoreBilling;

  /// ENP More row subtitle for billing accounts.
  ///
  /// In en, this message translates to:
  /// **'Companies, retainers, statements'**
  String get enpMoreBillingSub;

  /// ENP More → Support → Help centre (mockup 08b).
  ///
  /// In en, this message translates to:
  /// **'Help centre'**
  String get enpMoreHelp;

  /// ENP More row: the notary's client invite QR code.
  ///
  /// In en, this message translates to:
  /// **'My client invite QR'**
  String get enpMoreInviteQr;

  /// ENP More row: the electronic notarial book.
  ///
  /// In en, this message translates to:
  /// **'Notarial Book (ENB)'**
  String get enpMoreNotarialBook;

  /// ENP More row subtitle for the notarial book.
  ///
  /// In en, this message translates to:
  /// **'Entries, SC sync, monthly submission'**
  String get enpMoreNotarialBookSub;

  /// ENP More row: the notary's own notarized documents.
  ///
  /// In en, this message translates to:
  /// **'Notarized'**
  String get enpMoreNotarized;

  /// ENP More row subtitle for notarized.
  ///
  /// In en, this message translates to:
  /// **'Your notarized documents'**
  String get enpMoreNotarizedSub;

  /// ENP More row: the notification centre.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get enpMoreNotifications;

  /// ENP More profile card: shown when the notarial commission is active.
  ///
  /// In en, this message translates to:
  /// **'Commission active'**
  String get enpMorePillCommissionActive;

  /// ENP More profile card: the account type pill.
  ///
  /// In en, this message translates to:
  /// **'ENP'**
  String get enpMorePillEnp;

  /// ENP More row: messages.
  ///
  /// In en, this message translates to:
  /// **'QChat'**
  String get enpMoreQchat;

  /// ENP More row: Qredit balance and vouchers.
  ///
  /// In en, this message translates to:
  /// **'Qredits & vouchers'**
  String get enpMoreQredits;

  /// ENP More row subtitle for Qredits, with the balance.
  ///
  /// In en, this message translates to:
  /// **'Balance {balance}'**
  String enpMoreQreditsBalance(String balance);

  /// ENP More row: notarial record inspection and reproduction requests.
  ///
  /// In en, this message translates to:
  /// **'Record requests'**
  String get enpMoreRecordRequests;

  /// ENP More row subtitle for record requests.
  ///
  /// In en, this message translates to:
  /// **'Inspection and reproduction'**
  String get enpMoreRecordRequestsSub;

  /// ENP More row: session recordings.
  ///
  /// In en, this message translates to:
  /// **'Recordings'**
  String get enpMoreRecordings;

  /// ENP More row subtitle for recordings.
  ///
  /// In en, this message translates to:
  /// **'Session videos and access'**
  String get enpMoreRecordingsSub;

  /// ENP More screen: group header.
  ///
  /// In en, this message translates to:
  /// **'Account & tools'**
  String get enpMoreSectionAccountTools;

  /// ENP More screen: group header.
  ///
  /// In en, this message translates to:
  /// **'My documents'**
  String get enpMoreSectionMyDocuments;

  /// ENP More screen: group header.
  ///
  /// In en, this message translates to:
  /// **'Notary work'**
  String get enpMoreSectionNotaryWork;

  /// ENP More screen: group header.
  ///
  /// In en, this message translates to:
  /// **'Support'**
  String get enpMoreSectionSupport;

  /// ENP More screen: Money group label (clean layout §2.18).
  ///
  /// In en, this message translates to:
  /// **'Money'**
  String get enpMoreSectionMoney;

  /// ENP More screen: Practice group label (clean layout §2.18).
  ///
  /// In en, this message translates to:
  /// **'Practice'**
  String get enpMoreSectionPractice;

  /// ENP More → Practice → Activity & stats row.
  ///
  /// In en, this message translates to:
  /// **'Activity & stats'**
  String get enpMoreActivityStats;

  /// Trailing hint on the Activity & stats More row.
  ///
  /// In en, this message translates to:
  /// **'Charts'**
  String get enpMoreActivityStatsHint;

  /// ENP More → Account & tools → What's new row.
  ///
  /// In en, this message translates to:
  /// **'What\'s new'**
  String get enpMoreWhatsNew;

  /// ENP More → Account & tools → Profile row.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get enpMoreProfile;

  /// Trailing text on Notarial Book More row when sync is pending.
  ///
  /// In en, this message translates to:
  /// **'{count} to sync'**
  String enpMoreToSync(num count);

  /// ENP More row: settings.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get enpMoreSettings;

  /// ENP More row: signs the notary out, after a confirmation.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get enpMoreSignOut;

  /// ENP More row: legal document templates.
  ///
  /// In en, this message translates to:
  /// **'Templates'**
  String get enpMoreTemplates;

  /// ENP More row subtitle for templates.
  ///
  /// In en, this message translates to:
  /// **'Legal document templates'**
  String get enpMoreTemplatesSub;

  /// ENP More screen: the page title.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get enpMoreTitle;

  /// ENP More row: the notary's own notarization requests.
  ///
  /// In en, this message translates to:
  /// **'Transactions'**
  String get enpMoreTransactions;

  /// ENP More row subtitle for transactions.
  ///
  /// In en, this message translates to:
  /// **'Your own notarization requests'**
  String get enpMoreTransactionsSub;

  /// ENP More → Account & tools → Verify a document (mockup 08b).
  ///
  /// In en, this message translates to:
  /// **'Verify a document'**
  String get enpMoreVerifier;

  /// ENP More QChat trailing unread count (mockup 08/08b).
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 unread} other{{count} unread}}'**
  String enpMoreQchatUnread(num count);

  /// ENP More: shown when the web verifier cannot be opened.
  ///
  /// In en, this message translates to:
  /// **'Could not open the document verifier.'**
  String get enpMoreVerifierFailed;

  /// ENP bottom bar: the Documents tab, which opens the available documents page.
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get enpNavDocuments;

  /// ENP record request detail page title.
  ///
  /// In en, this message translates to:
  /// **'Record request'**
  String get enpRecordRequestTitle;

  /// Placeholder body of an ENP page that is being built.
  ///
  /// In en, this message translates to:
  /// **'Coming in this release'**
  String get enpStubComingSoon;

  /// ENP upload-for-client page title.
  ///
  /// In en, this message translates to:
  /// **'Upload for client'**
  String get enpUploadForClientTitle;

  /// Shared filter sheet: applies the filters.
  ///
  /// In en, this message translates to:
  /// **'Apply'**
  String get qFilterApply;

  /// Shared filter chips: removes every active filter.
  ///
  /// In en, this message translates to:
  /// **'Clear all'**
  String get qFilterClearAll;

  /// Shared filter sheet: clears the filters.
  ///
  /// In en, this message translates to:
  /// **'Reset'**
  String get qFilterReset;

  /// Shared filter button label and filter sheet title.
  ///
  /// In en, this message translates to:
  /// **'Filters'**
  String get qFilterTitle;

  /// Shared form field: spoken after the label of a required field.
  ///
  /// In en, this message translates to:
  /// **'required'**
  String get qFormRequired;

  /// OPS-1 / FR-GEN-10 — the hotline and its hours, read from FND-4's SupportContact rather than restated.
  ///
  /// In en, this message translates to:
  /// **'Call us: {hotline} · {hours}'**
  String opsMaintenanceCall(String hotline, String hours);

  /// OPS-1 / FR-GEN-10 — re-checks the switch, verbatim from the proposed design. The app resumes normally the moment it clears.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get opsTryAgain;

  /// OPS-1 / SF-30 — the busy label while the re-check runs, so the control announces what it is doing.
  ///
  /// In en, this message translates to:
  /// **'Checking…'**
  String get opsMaintenanceChecking;

  /// OPS-1 / NFR-REL-02 — the forced-update heading. States the need without blaming the user for not updating.
  ///
  /// In en, this message translates to:
  /// **'Time for an update'**
  String get opsUpdateTitle;

  /// OPS-1 / NFR-REL-02 — says plainly that the app is unusable and how long the fix takes, because 'please update' without either is what people ignore.
  ///
  /// In en, this message translates to:
  /// **'This version of NotarioPH can\'t be used any more. The new one is ready in the app store and takes a minute to install.'**
  String get opsUpdateBody;

  /// OPS-1 / NFR-REL-02 — opens the store listing.
  ///
  /// In en, this message translates to:
  /// **'Get the update'**
  String get opsUpdateAction;

  /// OPS-1 / SF-26 — the store link can fail on a device with no store app. Names two ways forward rather than leaving a dead button.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open the app store. Search for NotarioPH there, or call us and we\'ll walk you through it.'**
  String get opsUpdateStoreUnavailable;

  /// OPS-1 / NFR-REL-02 — the criterion requires help to remain reachable below the minimum version. Stated as a heading so it is not missed.
  ///
  /// In en, this message translates to:
  /// **'You can still reach us'**
  String get opsUpdateHelpStillHere;

  /// OPS-1 / NFR-REL-05 — a risk-bearing feature switched off remotely. Says the feature is unavailable, never that the user did something wrong.
  ///
  /// In en, this message translates to:
  /// **'This isn\'t available right now'**
  String get opsFeatureOffTitle;

  /// OPS-1 / NFR-REL-05 — degradation for the notarize module. Names what still works, which is the difference between a pause and a broken app.
  ///
  /// In en, this message translates to:
  /// **'Starting a new notarization is paused for a short time. Anything already in progress is safe, and you can still open your documents.'**
  String get opsFeatureOffNotarize;

  /// OPS-1 / NFR-REL-05 — degradation for the payments module, naming the part of the flow that still works.
  ///
  /// In en, this message translates to:
  /// **'Payments are paused for a short time. You can finish setting up your request and pay when they\'re back on.'**
  String get opsFeatureOffPayments;

  /// OPS-1 / NFR-REL-05 — degradation for the appointments module. Reassures that the booking survives the outage.
  ///
  /// In en, this message translates to:
  /// **'Video sessions are paused for a short time. Your appointment is still booked and we\'ll let you know when it\'s back.'**
  String get opsFeatureOffSessions;

  /// OPS-1 / INT-05 — the advance notice of a scheduled window, so a user does not start a notarization ten minutes before it closes.
  ///
  /// In en, this message translates to:
  /// **'NotarioPH will be down for maintenance from {from} to {to}.'**
  String opsBannerScheduled(String from, String to);

  /// WIR-2 / NFR-OFF-01 — shown when the device is connected and the service is not answering. Says whose fault it is in the heading, because the first thing a person does on seeing a connection warning is go and check their own connection.
  ///
  /// In en, this message translates to:
  /// **'It\'s us, not you'**
  String get shellServiceOutageTitle;

  /// WIR-2 — denies the wrong conclusion explicitly ('your connection is fine') rather than leaving the user to infer it, and keeps the reassurance about saved work that the offline banner carries.
  ///
  /// In en, this message translates to:
  /// **'Your connection is fine — NotarioPH isn\'t answering right now. We saved your work. Try again in a moment.'**
  String get shellServiceOutageBody;

  /// WIR-2 / SF-30 — the screen-reader announcement for the service-outage banner, distinct from the offline one so a screen-reader user is not told to check a connection that is working.
  ///
  /// In en, this message translates to:
  /// **'NotarioPH is not answering. Your connection is fine and your work is saved.'**
  String get shellServiceOutageIndicatorSemantics;

  /// The support row that opens support.notario.ph in the browser. Written-to support lives on the help centre rather than an in-app ticket form.
  ///
  /// In en, this message translates to:
  /// **'Visit our help centre'**
  String get supSiteTitle;

  /// Says where the help-centre row goes and what is there. Names the address so the user knows a browser will open.
  ///
  /// In en, this message translates to:
  /// **'Guides, answers and a way to write to our team, at support.notario.ph.'**
  String get supSiteBody;

  /// WIR-5 / FR-REQ-03 — the heading when a notary's booking link is opened.
  ///
  /// In en, this message translates to:
  /// **'Your booking link is ready'**
  String get bookInviteTitle;

  /// WIR-5 — names who shared the link and where they practise, so the user knows whose link they followed.
  ///
  /// In en, this message translates to:
  /// **'{notary} in {place} shared this link so you can book with them.'**
  String bookInviteBody(String notary, String place);

  /// WIR-5 — the letterspaced line above the booking-link heading, verbatim from the approved reference. Rendered in caps by the screen.
  ///
  /// In en, this message translates to:
  /// **'Notary appointment'**
  String get bookInviteEyebrow;

  /// WIR-5 — the line beneath the booking-link heading, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'You\'ve been invited to continue with a notary.'**
  String get bookInviteSubtitle;

  /// WIR-5 — heads the explanation on the notary card. The reference says "Online appointment"; the session mode is chosen in the request wizard and is not known when a link is opened, so the heading names what the link does instead.
  ///
  /// In en, this message translates to:
  /// **'Booking with this notary'**
  String get bookInviteHowTitle;

  /// WIR-5 — the line beneath bookInviteHowTitle, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'This link will start your booking and connect you with this notary.'**
  String get bookInviteHowDetail;

  /// WIR-5 — the preparation notice above the continuing action, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'Please have a valid government ID and your original document ready for the appointment.'**
  String get bookInvitePrepare;

  /// WIR-5 — names the action and its outcome, never a generic Continue.
  ///
  /// In en, this message translates to:
  /// **'Continue with this notary'**
  String get bookInviteContinue;

  /// WIR-5 — the letterspaced line above the heading when a link cannot be used. The reference says "BOOKING LINK EXPIRED"; the server returns one error for an expired token and an invalid one alike (WN-070), so the eyebrow names the subject rather than asserting which of the two happened.
  ///
  /// In en, this message translates to:
  /// **'Booking link'**
  String get bookInviteProblemEyebrow;

  /// WIR-5 / SF-26 — the other way forward when a link cannot be used, verbatim from the approved reference. The directory below it is the one that needs no link at all.
  ///
  /// In en, this message translates to:
  /// **'If this link was sent to you by someone, ask them to issue a new booking link.'**
  String get bookInviteAskSender;

  /// WIR-5 / SF-26 — the failure. The server cannot tell an invalid token from an expired one, so the copy covers both without guessing. See WN-070.
  ///
  /// In en, this message translates to:
  /// **'This link no longer works'**
  String get bookInviteExpiredTitle;

  /// WIR-5 — states both possibilities honestly because the server returns one error for both, and offers two ways forward rather than a dead end.
  ///
  /// In en, this message translates to:
  /// **'It may have run out, or it may never have been right. Ask the notary for a new link, or find them yourself below.'**
  String get bookInviteExpiredBody;

  /// WIR-5 / SF-26 — the way forward from a dead link: the WIR-1 directory, which works without any link at all.
  ///
  /// In en, this message translates to:
  /// **'Find a notary'**
  String get bookInviteFindNotary;

  /// WIR-5 — heads the panel on the could-not-check outcome, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'We\'re having trouble connecting'**
  String get bookInviteCheckingPanelTitle;

  /// WIR-5 — the line beneath bookInviteCheckingPanelTitle, verbatim from the approved reference. Names both causes, because the client cannot tell them apart.
  ///
  /// In en, this message translates to:
  /// **'Our system can\'t verify this booking link right now. This may be due to a temporary network issue or a service interruption.'**
  String get bookInviteCheckingPanelBody;

  /// WIR-5 / SF-26 — heads the ways forward on the could-not-check outcome, verbatim from the approved reference.
  ///
  /// In en, this message translates to:
  /// **'What you can do'**
  String get bookInviteCheckingDoTitle;

  /// WIR-5 / SF-26 — the ways forward, verbatim from the approved reference minus its "return to the app" clause, which needs a route this deep-link landing does not have. The last sentence is the important one: a user who cannot tell whether a tap did something will tap again.
  ///
  /// In en, this message translates to:
  /// **'You can try again in a few moments, or find another notary if needed. No action has been taken on your behalf.'**
  String get bookInviteCheckingDoBody;

  /// WIR-5 — the could-not-check outcome. Distinct from a dead link: the link may be perfectly good and we could not reach the server, and saying otherwise would be a guess.
  ///
  /// In en, this message translates to:
  /// **'We can\'t verify this booking link right now'**
  String get bookInviteCheckingTitle;

  /// WIR-5 — denies the wrong conclusion explicitly, the same shape as DEL-1's unverified-document copy.
  ///
  /// In en, this message translates to:
  /// **'We\'re temporarily unable to validate this booking link due to a connection or service issue, so the status is uncertain. This doesn\'t mean the link is wrong.'**
  String get bookInviteCheckingBody;

  /// NPR-2 — code change_of_plans, in a client's words rather than the console's.
  ///
  /// In en, this message translates to:
  /// **'I changed my mind'**
  String get apptCancelReasonChangedMind;

  /// NPR-2 — code documents_not_ready.
  ///
  /// In en, this message translates to:
  /// **'My documents aren\'t ready'**
  String get apptCancelReasonDocuments;

  /// NPR-2 — code personal_emergency.
  ///
  /// In en, this message translates to:
  /// **'Personal emergency'**
  String get apptCancelReasonEmergency;

  /// NPR-2 — code other, which is also the server's default when no code is sent.
  ///
  /// In en, this message translates to:
  /// **'Something else'**
  String get apptCancelReasonOther;

  /// NPR-2 — code found_another_notary.
  ///
  /// In en, this message translates to:
  /// **'I found another notary'**
  String get apptCancelReasonOtherNotary;

  /// CON-16 — code found_another_notary, worded for a consultation. The code sent to the server is unchanged; only the client's words differ, since a consultation is with a lawyer.
  ///
  /// In en, this message translates to:
  /// **'I found another lawyer'**
  String get apptCancelReasonOtherLawyer;

  /// NPR-2 — CLIENT_CANCEL_REASON_OPTIONS code schedule_conflict.
  ///
  /// In en, this message translates to:
  /// **'Schedule conflict'**
  String get apptCancelReasonSchedule;

  /// NPR-6 — no CTC request exists and the server permits one. Offered only where it does.
  ///
  /// In en, this message translates to:
  /// **'You can ask your notary for a certified true copy.'**
  String get ctcStageAvailable;

  /// NPR-6 — submitted, not yet priced. Distinct from payment due: nothing is owed yet and the client can do nothing.
  ///
  /// In en, this message translates to:
  /// **'Your notary is working out the fee for your certified copy.'**
  String get ctcStageAwaitingQuote;

  /// NPR-6 — granted; the authorised certified content is available with no mislabelled fallback.
  ///
  /// In en, this message translates to:
  /// **'Your certified copy is ready.'**
  String get ctcStageGranted;

  /// NPR-6 — paid is not granted. A second payment is refused by the server's partial unique index and is not offered.
  ///
  /// In en, this message translates to:
  /// **'Paid. Your notary is preparing the certified copy.'**
  String get ctcStagePaidAwaitingGrant;

  /// NPR-6 — priced and unpaid, with the wallet covering it. The figure is the server's quotedFeePhp; nothing is computed here.
  ///
  /// In en, this message translates to:
  /// **'Your certified copy costs {amount}. Pay from your wallet to continue.'**
  String ctcStagePaymentDue(String amount);

  /// NPR-6 — refused. The ENP's own reason is shown beside this, verbatim rather than paraphrased.
  ///
  /// In en, this message translates to:
  /// **'Your notary couldn\'t issue a certified copy.'**
  String get ctcStageRefused;

  /// NPR-6 — an unrecognised outcome. Never treated as granted or paid.
  ///
  /// In en, this message translates to:
  /// **'We can\'t tell where your certified copy request has got to. Pull to refresh.'**
  String get ctcStageUnknown;

  /// NPR-5 — the one label that must never borrow the word notarised. An unsealed source presented as notarised is a client taking an unnotarised PDF to a bank.
  ///
  /// In en, this message translates to:
  /// **'This is the document you uploaded. It has not been notarised.'**
  String get delStateOriginalOnly;

  /// NPR-5 — the session ended and no seal is published yet. Progress, not readiness: the client re-reads rather than being told the document is ready.
  ///
  /// In en, this message translates to:
  /// **'Your notary is finalising the document. This usually takes a few minutes.'**
  String get delStateProcessing;

  /// NPR-5 — provider refusal, an unpublished document, or a scan block. Its own remedy: support, with the reference, rather than a retry that cannot help.
  ///
  /// In en, this message translates to:
  /// **'Your notary couldn\'t publish this document. Please contact support with your reference.'**
  String get delStateRefused;

  /// NPR-5 — a published sealed PDF this client is authorised to read. The only state where export is offered.
  ///
  /// In en, this message translates to:
  /// **'Your notarised document is ready.'**
  String get delStateSealedReady;

  /// NPR-5 — a different account, a revoked grant or an expired link. Distinct from 'not ready', which is what it used to look like.
  ///
  /// In en, this message translates to:
  /// **'This document belongs to a different account.'**
  String get delStateUnauthorized;

  /// NPR-5 — an unrecognised delivery state. Never resolved to ready: showing a document as notarised on a state this build does not understand is the worst outcome here.
  ///
  /// In en, this message translates to:
  /// **'We can\'t tell whether this document is ready yet. Pull to refresh and try again.'**
  String get delStateUnknown;

  /// NPR-5 — RegistryCompletionStatusEnum void. The sealed artefact still exists and is no longer a valid output, which is why it is never offered for export.
  ///
  /// In en, this message translates to:
  /// **'This notarial entry was voided, so the document is no longer valid.'**
  String get delStateVoided;

  /// DOC-2 — an open-pool request that notaries have bid on, where the count is not available. The row form with the count is docStatusOffersReadyCount; this one is used by the filter chips, which stand over many documents and so cannot name one document's offers.
  ///
  /// In en, this message translates to:
  /// **'Notaries have quoted'**
  String get docStatusOffersReady;

  /// DOC-2 — the row label for an open-pool request with standing offers. **The count is the point**: it tells the user there is a choice to make, which "Your quote is ready" would hide. The request itself stays `open` throughout, so this number cannot be read off the status and comes from the offers.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 notary has quoted} other{{count} notaries have quoted}}'**
  String docStatusOffersReadyCount(num count);

  /// DOC-2 — says what the user will do on the next screen, and that arriving there costs nothing. Mirrors docStatusQuoteReadyDetail's promise for the same reason: the row has to be safe to tap.
  ///
  /// In en, this message translates to:
  /// **'Compare their prices and times, then choose one. Nothing is charged until you agree a price.'**
  String get docStatusOffersReadyDetail;

  /// FND-6 — the same failure when no field-level message came back, so there is nothing marked to point at. The backend names the offending field inside its message ('[body.email] Invalid email address') rather than in a details object, which readFieldErrors does not read, so this is the common case rather than the rare one. Promising marks that do not exist leaves the user hunting. Developer-authored pending the Copy Deck.
  ///
  /// In en, this message translates to:
  /// **'Please check the details you entered.'**
  String get shellErrorValidationBodyUnmarked;

  /// WN-276 — replaces the generic 400 copy, which asked the user to check details they never entered. Names the act and where it happens.
  ///
  /// In en, this message translates to:
  /// **'Stand near your notary and complete the presence check. The document opens once that is done.'**
  String get signingPresenceRequired;

  /// WN-276 — the server refuses signing until the in-person presence check is done. Not an error heading: the user has something to do, and it is the next thing.
  ///
  /// In en, this message translates to:
  /// **'One step first'**
  String get signingPresenceRequiredTitle;

  /// WN-276 — the server's own sentence names the exact time, and FR-GEN-05 keeps server prose out, so this says the shape of the answer without it.
  ///
  /// In en, this message translates to:
  /// **'Your signing window hasn\'t opened yet. Try again closer to your appointment time.'**
  String get signingScheduleNotOpen;

  /// WN-276 — the signing window has not opened. A time, not a fault.
  ///
  /// In en, this message translates to:
  /// **'Not open yet'**
  String get signingScheduleNotOpenTitle;

  /// WN-275 — replaces the generic 400 copy "Please check the details you entered", which was shown to a user who entered nothing and whose remedy is to wait.
  ///
  /// In en, this message translates to:
  /// **'You can sign once your notary starts the session. The link stays valid until then.'**
  String get signingSessionNotActive;

  /// WN-275 — the server refuses signing outside an active session. A heading that is not an error, because waiting for your notary is not a fault.
  ///
  /// In en, this message translates to:
  /// **'Not yet'**
  String get signingSessionNotActiveTitle;

  /// VID-1 / SF-08 — why the audio-only action is unavailable. Deliberately not vidReadinessPending, which asks the user to confirm they can be SEEN as well; on this path there is nothing to see.
  ///
  /// In en, this message translates to:
  /// **'Confirm you can be heard before joining.'**
  String get vidAudioOnlyConfirmAudio;

  /// VID-2 / WN-232 — the CTC exists but its online fee has not settled (code: certified_true_copy_payment_required).
  ///
  /// In en, this message translates to:
  /// **'Your certified true copy is approved — it opens once its fee is paid.'**
  String get vidDocCtcPaymentRequired;

  /// VID-2 / WN-232 — the server refuses post-session viewing until a certified true copy request is granted (its code: certified_true_copy_required). Names the remedy, and reassures: the refusal is about viewing, never about whether the act happened.
  ///
  /// In en, this message translates to:
  /// **'To view your notarized document, ask your notary to approve a certified true copy. Your signature is recorded either way.'**
  String get vidDocCtcRequired;

  /// VID-2 / WN-232 — the session fee has no succeeded payment yet (code: session_fee_payment_required).
  ///
  /// In en, this message translates to:
  /// **'Your notarized document opens once the session fee is settled.'**
  String get vidDocSessionFeeRequired;

  /// VID-1 / NFR-OFF-05 / QA-SESS-1 AC2 — the second sentence is the load-bearing one: a client mid-notarisation will refuse the fallback unless told the session is still valid without video.
  ///
  /// In en, this message translates to:
  /// **'You can join with audio only. The notary can still verify you and the session still counts.'**
  String get vidNoCameraBody;

  /// VID-1 / NFR-OFF-05 / QA-SESS-1 AC2 — the audio-only offer when the camera check failed. Says nothing about why the camera failed, because the check's own row directly above it already does and offers the settings link.
  ///
  /// In en, this message translates to:
  /// **'No camera available'**
  String get vidNoCameraTitle;

  /// VID-1 / SF-08 — why the Join action is unavailable when a readiness check has FAILED, as opposed to the confirmations being outstanding. Names the check rather than repeating its fix line, which is already on screen in that check's own row (PAL-17 F2).
  ///
  /// In en, this message translates to:
  /// **'Fix the {check} check above before joining.'**
  String vidReadinessBlockedBy(Object check);

  /// NPR-6 — no void request exists and the server permits one.
  ///
  /// In en, this message translates to:
  /// **'You can ask your notary to void this entry.'**
  String get voidStageAvailable;

  /// NPR-6 — SignedDocumentVoidRequestStatusEnum pending. The action is not offered again; a duplicate is refused.
  ///
  /// In en, this message translates to:
  /// **'Your notary is reviewing your request to void this entry.'**
  String get voidStagePending;

  /// NPR-6 — an unrecognised status is not "no request": re-offering the action would submit a duplicate.
  ///
  /// In en, this message translates to:
  /// **'We can\'t tell where your void request has got to. Pull to refresh.'**
  String get voidStageUnknown;

  /// NPR-6 — voided, shown beside the ENP's recorded reason.
  ///
  /// In en, this message translates to:
  /// **'This entry has been voided.'**
  String get voidStageVoided;

  /// WN-247 — the heading over a notarized document whose file is withheld until the certified-copy request is granted. Distinct from docPreviewUnavailable, which means the file could not be fetched at all.
  ///
  /// In en, this message translates to:
  /// **'Certified true copy needed'**
  String get ctcAccessLockedTitle;

  /// DOC-3 / NFR-OFF-04 — the download control once it has run. True on both platforms now: Files → On My iPhone → NotarioPH, or the phone’s Downloads folder on Android. `delDownloadedAt` says the same with a date on the delivery screen.
  ///
  /// In en, this message translates to:
  /// **'Saved to this phone'**
  String get docPreviewDownloaded;

  /// Why the download control is unavailable once the file is saved (SF-08: a disabled control says why). Found by MUL-5's test: the saved state had no reason and failed QButton's assertion.
  ///
  /// In en, this message translates to:
  /// **'Already saved. You can read it here any time, even without a connection.'**
  String get docPreviewDownloadedReason;

  /// DOC-3 / FR-DEL-03 — the download control while it runs. Says saving, not downloading, because the file is being kept on this phone rather than sent anywhere.
  ///
  /// In en, this message translates to:
  /// **'Saving…'**
  String get docPreviewDownloading;

  /// Body of the sealed-document password panel. True on both surfaces that show it: the preview, where the document is read in the app, and the live session, where the file can be shared out.
  ///
  /// In en, this message translates to:
  /// **'Your document is locked. A saved or shared copy will ask for this password; reading it here does not.'**
  String get docPreviewPasswordBody;

  /// DOC-3 / SF-08 — confirms the copy and names the next step, rather than a bare 'Copied'.
  ///
  /// In en, this message translates to:
  /// **'Copied. Paste it when your phone asks for a password.'**
  String get docPreviewPasswordCopied;

  /// DOC-3 / FR-DEL-04 — the copy control on the password panel.
  ///
  /// In en, this message translates to:
  /// **'Copy password'**
  String get docPreviewPasswordCopy;

  /// DOC-3 / FR-DEL-02 — the sealed PDF is locked by DocOnChain and the system viewer asks for this. It was only ever visible in the notary's web registry, which a client cannot reach.
  ///
  /// In en, this message translates to:
  /// **'Document password'**
  String get docPreviewPasswordHeading;

  /// NPR-2 — announced after the action, because a screen changing is not the same as being told what happened.
  ///
  /// In en, this message translates to:
  /// **'Your appointment is cancelled.'**
  String get apptCancelDone;

  /// NPR-3 — the IEN sign URL is withheld until the acknowledgement is recorded. Says why there is no link rather than reporting a failure.
  ///
  /// In en, this message translates to:
  /// **'Your notary will ask you to confirm a statement before you can sign.'**
  String get apptEntryAcknowledgementFirst;

  /// NPR-3 — a split multi-signer REN whose parent is a billing shell with no resolved child meeting. Joining the parent would join a record, not a room.
  ///
  /// In en, this message translates to:
  /// **'We\'re still working out which session is yours. Pull to refresh and try again.'**
  String get apptEntryChildMissing;

  /// NPR-3 — the IEN link resolved but the phone refused to open it.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open your signing page. Please try again.'**
  String get apptEntryCouldNotOpen;

  /// NPR-3 — in-person signing needs the booked document; an appointment carrying none is a session with nothing to sign rather than an error.
  ///
  /// In en, this message translates to:
  /// **'There\'s no document booked for this session yet. Your notary will add it.'**
  String get apptEntryNoDocument;

  /// NPR-3 / SF-30 — a busy control announces what it is doing while the IEN link is resolved.
  ///
  /// In en, this message translates to:
  /// **'Opening your signing page…'**
  String get apptEntryOpening;

  /// NPR-3 — the server sent no sessionMode, so neither the video lobby nor in-person signing may be opened. Honest refusal rather than a guess that lands the client in a room that was never created.
  ///
  /// In en, this message translates to:
  /// **'We can\'t tell how this session runs yet. Pull to refresh and try again.'**
  String get apptEntryUnknown;

  /// WN-247 / SF-08 — why Open and Download are not on screen, and what makes them appear. The card below names which step the request is on.
  ///
  /// In en, this message translates to:
  /// **'You can open and download this document once your notary grants your certified true copy.'**
  String get ctcAccessLocked;

  /// DOC-3 / `WN-264` — the only state that withholds a notarized document from its own client. A voided entry is the one case web hides View and Download for.
  ///
  /// In en, this message translates to:
  /// **'This entry has been voided, so its notarized copy is no longer available.'**
  String get docFileVoided;

  /// WN-246 / SF-08 — why the send control is unavailable, naming the next thing to do.
  ///
  /// In en, this message translates to:
  /// **'Draw your signature, then choose \"Use this signature\".'**
  String get ctcFormSignatureMissing;

  /// WN-246 — confirmation after the form is submitted. Names the person it went to, because it goes to a notary rather than into a queue.
  ///
  /// In en, this message translates to:
  /// **'Request sent to {enp}.'**
  String ctcRequestSent(String enp);

  /// QA-DOC-2 F4 — the cancel endpoint refuses a request that has moved past open, pending or quote_sent, and the connection can fail like any other. Saying so beats a control that appears to have done nothing.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t withdraw that just now. Please try again.'**
  String get docWithdrawFailed;

  /// WN-259 — a single unread message, naming who wrote it. Web's own wording; the card used to say 'the Q-Legal team' whoever had actually written, which filed a notary's message as customer support.
  ///
  /// In en, this message translates to:
  /// **'New message from {peer}'**
  String notMessageFrom(String peer);

  /// WN-259 — the fallback when the server named no participant. Says less rather than attributing the message to someone who may not have sent it.
  ///
  /// In en, this message translates to:
  /// **'New message'**
  String get notMessageFromUnknown;

  /// WN-259 — several unread messages in one conversation, as web counts them. One card per conversation, never one per message.
  ///
  /// In en, this message translates to:
  /// **'{count} unread messages from {peer}'**
  String notMessagesFrom(num count, String peer);

  /// UI pass 1014 finding 8: several unread messages in one conversation when the other party's name is not known, so the card never names the reader as the sender.
  ///
  /// In en, this message translates to:
  /// **'{count} unread messages'**
  String notMessagesUnread(num count);

  /// A select-offer that the server refused. Names the likeliest cause, which is a race the user cannot see, and gives the one action that resolves it.
  ///
  /// In en, this message translates to:
  /// **'We could not choose that notary. Their offer may have just been withdrawn — pull to refresh and try again.'**
  String get reqOffersChooseFailed;

  /// NPR-2 — confirmation after a cash acceptance. Matches web's wording so the two clients describe one outcome the same way.
  ///
  /// In en, this message translates to:
  /// **'Booked. Pay your notary in person at the session.'**
  String get reqQuoteCashAccepted;

  /// BEN-3 — the per-consent withdraw button, and the confirm label in the dialog it opens. Replaces the old top-level 'Withdraw an agreement' right, which withdrew nothing because it never named a real consent.
  ///
  /// In en, this message translates to:
  /// **'Withdraw'**
  String get setConsentWithdraw;

  /// BEN-3 / SF-24 — names the specific agreement being withdrawn, not a generic 'this agreement'. {purpose} is the consent's own purpose text, already shown as the card's heading.
  ///
  /// In en, this message translates to:
  /// **'Withdraw {purpose}?'**
  String setConsentWithdrawConfirmTitle(String purpose);

  /// BEN-3 / FR-SET-04 / SF-24 — the plain consequence for the per-consent withdraw confirmation. Not destructive: the request is reported back before it takes effect, same as the other non-erasure rights.
  ///
  /// In en, this message translates to:
  /// **'We\'ll stop relying on this agreement right away. If we need it again later, we\'ll ask you to agree once more.'**
  String get setConsentWithdrawConsequence;

  /// WN-246 — announced after submission, because the row's own wording changes only on the next refresh.
  ///
  /// In en, this message translates to:
  /// **'Void request sent to your notary.'**
  String get voidRequestSent;

  /// Annex A-2 screen 10 — spoken label for the avatar in the header, which shows the user's initials. The initials are not readable as words, so the control needs a name of its own (SF-30).
  ///
  /// In en, this message translates to:
  /// **'Your profile'**
  String get docListOpenProfile;

  /// DOC-1 / QA-DOC-1 AC5 — the camera permission was refused, so photographing pages cannot start. Names the cause; the route used to report this into a ScaffoldMessenger with no Scaffold on the page, so the user saw nothing at all. Says "this app" rather than a product name on purpose: CFBundleDisplayName is still the scaffolded "Mobile", so iOS Settings lists it under a name no copy in the app uses, and sending the user to look for "QLegal" would send them looking for something that is not there.
  ///
  /// In en, this message translates to:
  /// **'The camera is switched off for this app'**
  String get docCameraDeniedTitle;

  /// DOC-1 / QA-DOC-1 AC5 — the recovery. Names the one-tap route to Settings and the two routes that need no camera, so the state is never a dead end (SF-26).
  ///
  /// In en, this message translates to:
  /// **'Turn the camera on in Settings to photograph your pages. You can also choose a file already on this phone, or from Google Drive or iCloud.'**
  String get docCameraDeniedBody;

  /// DOC-1 / QA-DOC-1 AC5 — opens the OS settings page for the app. Its own key rather than reusing onbCameraOpenSettings: the onboarding copy belongs to identity verification and must stay free to change without moving this one.
  ///
  /// In en, this message translates to:
  /// **'Open Settings'**
  String get docCameraOpenSettings;

  /// NPR-1 — the create route caps a request's documents in aggregate, not per file. States both numbers because the remedy depends on the gap: drop a file, or buy a larger tier.
  ///
  /// In en, this message translates to:
  /// **'These files come to {total} together, and a request can carry {limit}.'**
  String docRejectAggregateTooLarge(String total, String limit);

  /// WN-246 — which document is being asked about, restated on the form so it cannot be mistaken.
  ///
  /// In en, this message translates to:
  /// **'Document: {title}'**
  String ctcFormDocument(String title);

  /// WN-246 — where to find the code, said before it is asked for.
  ///
  /// In en, this message translates to:
  /// **'The reference printed on your notarized document.'**
  String get verifyReferenceHelper;

  /// WN-246 — the DocOnChain code POST /verify/document takes. Typed, because the document screen holds no code of its own.
  ///
  /// In en, this message translates to:
  /// **'Verification reference'**
  String get verifyReferenceLabel;

  /// WN-246 / SF-08 — why the check control is unavailable.
  ///
  /// In en, this message translates to:
  /// **'Enter the reference from your document.'**
  String get verifyReferenceMissing;

  /// WN-254 — opens the camera on the verification screen. The QR on the sealed PDF is the intended way to verify; typing the code is the fallback beneath it.
  ///
  /// In en, this message translates to:
  /// **'Scan the QR code'**
  String get verifyScanAction;

  /// WN-254 — what to do, said before the camera opens rather than left to be worked out.
  ///
  /// In en, this message translates to:
  /// **'Point your camera at the QR code on the notarized document.'**
  String get verifyScanInstruction;

  /// MQA-13 (iOS walk, 2026-11-09) — Scan after the camera permission was denied. iOS will not ask again, so the way back is Settings.
  ///
  /// In en, this message translates to:
  /// **'Camera access is off for NotarioPH. Turn it on in Settings, or type the reference instead.'**
  String get verifyScanCameraOff;

  /// MQA-13 — opens this app's page in the phone's Settings from Scan after a camera denial.
  ///
  /// In en, this message translates to:
  /// **'Open Settings'**
  String get verifyScanOpenSettings;

  /// WN-254 / SF-08 — the camera was refused or is unavailable, and the alternative is named in the same breath.
  ///
  /// In en, this message translates to:
  /// **'We can\'t open the camera. Type the reference instead.'**
  String get verifyScanNoCamera;

  /// WN-254 — the scanner screen's heading.
  ///
  /// In en, this message translates to:
  /// **'Scan the document\'s QR code'**
  String get verifyScanTitle;

  /// Opens the camera for any QLegal QR — a notary's invite, the seal on a notarized document, or the commission in that seal. Until now the scanner existed but was reachable only from inside a finished document.
  ///
  /// In en, this message translates to:
  /// **'Scan a QR code'**
  String get homeScanAction;

  /// Heading of the general scanner.
  ///
  /// In en, this message translates to:
  /// **'Scan a QR code'**
  String get scanTitle;

  /// What the camera is for, said before it is aimed.
  ///
  /// In en, this message translates to:
  /// **'Point the camera at your notary\'s signing code, an invite, or a document seal.'**
  String get scanInstruction;

  /// Web's /join/enp/<token>, scanned. The QR an independent ENP hands out so clients can send documents straight to them.
  ///
  /// In en, this message translates to:
  /// **'Invite from a notary'**
  String get enpInviteEyebrow;

  /// Web's own promise for this link — "upload to your notary" — in a sentence.
  ///
  /// In en, this message translates to:
  /// **'Send your documents to this notary'**
  String get enpInviteReadyTitle;

  /// Labels whose invite this is, so the name is never a bare string on a card.
  ///
  /// In en, this message translates to:
  /// **'Electronic Notary Public'**
  String get enpInviteNotaryLabel;

  /// Starts a request already pointed at them — the same draft field the directory writes.
  ///
  /// In en, this message translates to:
  /// **'Continue with this notary'**
  String get enpInviteContinue;

  /// SF-26 — a dead link must never be a dead end, and the directory needs no QR at all.
  ///
  /// In en, this message translates to:
  /// **'Find another notary'**
  String get enpInviteFindNotary;

  /// The server collapses "no such token" and "revoked" into one NOT_FOUND, so the copy claims neither.
  ///
  /// In en, this message translates to:
  /// **'This invite isn\'t active'**
  String get enpInviteDeadTitle;

  /// States both possibilities, because the server does not distinguish them.
  ///
  /// In en, this message translates to:
  /// **'This QR is no longer valid, or it was never one of ours.'**
  String get enpInviteDeadBody;

  /// Both ways forward: the sender can issue another, and the directory needs no link.
  ///
  /// In en, this message translates to:
  /// **'Ask the notary for a new QR, or choose a notary below.'**
  String get enpInviteAskNotary;

  /// Never rendered as a dead link: the QR may be perfectly good and the request never arrived.
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t check this invite'**
  String get enpInviteUncheckedTitle;

  /// Says explicitly that no verdict was reached, so nobody goes back to a notary for a replacement QR that was never the problem.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t reach the server to look this invite up. The QR may be fine — try again in a moment.'**
  String get enpInviteUncheckedBody;

  /// The mobile half of web's /verify/enp-commission page. Reached by scanning the QR in a document's seal, or typed.
  ///
  /// In en, this message translates to:
  /// **'Check the notary\'s commission'**
  String get verifyCommissionHeading;

  /// FR-DEL-04's one-line "what this proves", for the person rather than the document.
  ///
  /// In en, this message translates to:
  /// **'This shows whether the Electronic Notary Public who notarized a document holds a current commission.'**
  String get verifyCommissionExplainer;

  /// Shown when the two numbers came from a scan rather than the keyboard, so the user knows the app did not invent them.
  ///
  /// In en, this message translates to:
  /// **'Read from the QR in the document\'s seal.'**
  String get verifyCommissionScannedNotice;

  /// The `commission` query parameter the registry reads.
  ///
  /// In en, this message translates to:
  /// **'Commission number'**
  String get verifyCommissionNumberLabel;

  /// Where to find it, said before there is anything to correct (SF-30).
  ///
  /// In en, this message translates to:
  /// **'Printed in the seal on the notarized document.'**
  String get verifyCommissionNumberHelper;

  /// The `roll` query parameter. The registry refuses a lookup without both.
  ///
  /// In en, this message translates to:
  /// **'Roll number'**
  String get verifyCommissionRollLabel;

  /// Where to find it.
  ///
  /// In en, this message translates to:
  /// **'The notary\'s roll of attorneys number, also in the seal.'**
  String get verifyCommissionRollHelper;

  /// Runs the registry lookup.
  ///
  /// In en, this message translates to:
  /// **'Check commission'**
  String get verifyCommissionCheckAction;

  /// SF-08 — why the action is unavailable. The endpoint refuses either alone, so asking would spend a rate-limited request to be told so.
  ///
  /// In en, this message translates to:
  /// **'Enter both the commission number and the roll number'**
  String get verifyCommissionNeedBoth;

  /// SF-30 — the busy control says what it is doing.
  ///
  /// In en, this message translates to:
  /// **'Checking the registry'**
  String get verifyCommissionChecking;

  /// The registry holds this commission. The badge beside it says whether it is current.
  ///
  /// In en, this message translates to:
  /// **'Commission on record'**
  String get verifyCommissionFoundTitle;

  /// The registry answered and has no such commission. Never shown for a failed request.
  ///
  /// In en, this message translates to:
  /// **'No matching commission'**
  String get verifyCommissionNotFoundTitle;

  /// Web's own sentence for this case, with the advice that follows it. Used when the server sends no message of its own.
  ///
  /// In en, this message translates to:
  /// **'No Electronic Notary Public matches that commission and roll number. Check both against the document.'**
  String get verifyCommissionNotFoundBody;

  /// WN-054 applied to the notary: a request that did not arrive is not a verdict. Must never read as a negative one.
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t check right now'**
  String get verifyCommissionUncheckedTitle;

  /// Says explicitly that no verdict was reached, because the alternative is a user concluding the worst about a professional.
  ///
  /// In en, this message translates to:
  /// **'The registry didn\'t answer. This says nothing about the notary or the document — try again in a moment.'**
  String get verifyCommissionUncheckedBody;

  /// Row label for the name the registry returned.
  ///
  /// In en, this message translates to:
  /// **'Electronic Notary Public'**
  String get verifyCommissionNameLabel;

  /// Row label for `commissionValidUntil`, passed through as the server rendered it.
  ///
  /// In en, this message translates to:
  /// **'Valid until'**
  String get verifyCommissionValidUntilLabel;

  /// Row label for `scCommissionStatus` — the Court's own wording, shown verbatim.
  ///
  /// In en, this message translates to:
  /// **'Supreme Court status'**
  String get verifyCommissionScStatusLabel;

  /// `commissionRecordStatus: active`.
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get verifyCommissionStatusActive;

  /// `commissionRecordStatus: expired`.
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get verifyCommissionStatusExpired;

  /// `commissionRecordStatus: suspended`.
  ///
  /// In en, this message translates to:
  /// **'Suspended'**
  String get verifyCommissionStatusSuspended;

  /// Leaves the document check for the commission check. The equal typed path for a user whose camera is refused (SF-14).
  ///
  /// In en, this message translates to:
  /// **'Check the notary\'s commission'**
  String get verifyCommissionOpenAction;

  /// WN-254 / SF-14 / SF-30 — the non-visual alternative to a camera. A scan cannot be performed by someone who cannot aim a phone, and the typed field is the equivalent path rather than a lesser one.
  ///
  /// In en, this message translates to:
  /// **'Type the reference instead'**
  String get verifyScanTypeInstead;

  /// WN-254 — a QR that carries no document code. Deliberately not phrased as a failed verification: the document may be perfectly good and the wrong square was scanned.
  ///
  /// In en, this message translates to:
  /// **'That QR code isn\'t a NotarioPH document. Try the reference printed beside it.'**
  String get verifyScanUnreadable;

  /// WN-246 — who sees the reason, said before it is written.
  ///
  /// In en, this message translates to:
  /// **'Your notary reads this.'**
  String get voidReasonHelper;

  /// WN-246 — the reason the contract bounds at 1 to 2000 characters.
  ///
  /// In en, this message translates to:
  /// **'Why should this entry be voided?'**
  String get voidReasonLabel;

  /// WN-246 — an empty or over-long reason, refused in the app rather than by the server.
  ///
  /// In en, this message translates to:
  /// **'Please say why this entry should be voided.'**
  String get voidReasonMissing;

  /// WN-246 — what a void request does and does not do. A client who expects the file to disappear is owed this before they ask.
  ///
  /// In en, this message translates to:
  /// **'Your notary reads your reason and decides. The document itself is not deleted.'**
  String get voidRequestBody;

  /// WN-246 — the reason form's heading. A question, because the notary decides.
  ///
  /// In en, this message translates to:
  /// **'Ask your notary to void this entry?'**
  String get voidRequestTitle;

  /// WN-246 / SF-24 — the control names the action it performs.
  ///
  /// In en, this message translates to:
  /// **'Send void request'**
  String get voidSubmitAction;

  /// WN-246 — the void request is in flight.
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get voidSubmitting;

  /// NPR-2 / SF-24 — the destructive confirmation, named for what it does rather than 'Yes'.
  ///
  /// In en, this message translates to:
  /// **'Cancel the appointment'**
  String get apptCancelConfirm;

  /// NPR-2 — creditToTokenPhp. Names what the money becomes, because 'refunded' would be the wrong word and the wrong expectation.
  ///
  /// In en, this message translates to:
  /// **'{amount} you have already paid becomes wallet credit, not a refund to your card.'**
  String apptCancelCredit(String amount);

  /// NPR-2 — deferFeeToNextQuotePhp. Says WHEN, which is the part a client plans around; 'you will be charged' would be wrong about the timing.
  ///
  /// In en, this message translates to:
  /// **'A {amount} cancellation fee will be added to your next paid quote. It is not charged today.'**
  String apptCancelFeeDeferred(String amount);

  /// NPR-2 — isFirstFreeCancellation, or a preview with no fee at all. Stated plainly so a free cancellation does not read as a risky one.
  ///
  /// In en, this message translates to:
  /// **'Cancelling this one costs you nothing.'**
  String get apptCancelFree;

  /// NPR-2 / SF-24 — the safe option, offered first.
  ///
  /// In en, this message translates to:
  /// **'Keep it'**
  String get apptCancelKeep;

  /// NPR-2 / SF-24 — a preview that fails to load blocks the action rather than letting someone cancel without seeing the consequence.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t check what cancelling would cost. Please try again.'**
  String get apptCancelPreviewFailed;

  /// NPR-2 — the required reason. CancelAppointmentSchema needs `reason`; `reasonCode` carries the preset for analytics.
  ///
  /// In en, this message translates to:
  /// **'Why are you cancelling?'**
  String get apptCancelReasonPrompt;

  /// NPR-2 / SF-24 — the booked-appointment cancellation. Asks, because the consequence is shown before the answer is taken.
  ///
  /// In en, this message translates to:
  /// **'Cancel this appointment?'**
  String get apptCancelTitle;

  /// WN-246 — notarialActDate. Free text, because the client may only know it as it is written on the document.
  ///
  /// In en, this message translates to:
  /// **'Date of the notarial act'**
  String get ctcFieldActDate;

  /// WN-246 — requesterAddress on the contract. Goes on the notarial record.
  ///
  /// In en, this message translates to:
  /// **'Your address'**
  String get ctcFieldAddress;

  /// WN-246 — why the address is asked for, said before it is typed.
  ///
  /// In en, this message translates to:
  /// **'This goes on the record of your request.'**
  String get ctcFieldAddressHelper;

  /// WN-246 — lawEnforcementCourtOrderAttached. Stated in the first person because it is the requester's own declaration.
  ///
  /// In en, this message translates to:
  /// **'I am law enforcement and a court order is attached'**
  String get ctcFieldCourtOrder;

  /// WN-246 — lawEnforcementNotes. Required by the contract's own refine once the box is ticked.
  ///
  /// In en, this message translates to:
  /// **'Describe the court order'**
  String get ctcFieldCourtOrderNotes;

  /// WN-246 — documentType on the compliance form.
  ///
  /// In en, this message translates to:
  /// **'Type of notarial document'**
  String get ctcFieldDocumentType;

  /// WN-246 — entryRequested. Locked to the server's hint where there is one.
  ///
  /// In en, this message translates to:
  /// **'Entry requested'**
  String get ctcFieldEntry;

  /// WN-246 — an example entry label, shown only where the server named none.
  ///
  /// In en, this message translates to:
  /// **'Book 6 / Entry 103'**
  String get ctcFieldEntryHint;

  /// WN-246 / SF-08 — why the field cannot be edited: a client must not name an entry other than the one they opened.
  ///
  /// In en, this message translates to:
  /// **'Taken from the registry entry for this document.'**
  String get ctcFieldEntryLocked;

  /// WN-246 — requestingPartyIdentityCheck. Prefilled with the app's own check and editable.
  ///
  /// In en, this message translates to:
  /// **'How your identity was checked'**
  String get ctcFieldIdentityCheck;

  /// WN-246 — paymentMethod on the compliance form. The fee itself is quoted later, by the notary.
  ///
  /// In en, this message translates to:
  /// **'How you will pay'**
  String get ctcFieldPayment;

  /// WN-246 — principalNames on the compliance form.
  ///
  /// In en, this message translates to:
  /// **'Name of principals'**
  String get ctcFieldPrincipals;

  /// WN-246 — purposeOfRequest. The lawful purpose the rule requires.
  ///
  /// In en, this message translates to:
  /// **'Purpose of the request'**
  String get ctcFieldPurpose;

  /// WN-246 — who is asking. Prefilled from the signed-in account.
  ///
  /// In en, this message translates to:
  /// **'Requesting party'**
  String get ctcFieldRequester;

  /// WN-246 — witnessNames. Optional on the contract, and left blank rather than sent empty.
  ///
  /// In en, this message translates to:
  /// **'Name of witnesses (if any)'**
  String get ctcFieldWitnesses;

  /// WN-246 / FR-GEN-05 — refused in the app, in words the person reading the form can act on.
  ///
  /// In en, this message translates to:
  /// **'Please give your address.'**
  String get ctcFormAddressMissing;

  /// WN-246 — the contract's one cross-field rule, named as the field a person can find.
  ///
  /// In en, this message translates to:
  /// **'Please describe the court order you attached.'**
  String get ctcFormCourtOrderMissing;

  /// WN-246 — the notarial book entry the request names, from the server's own registryEntryHint.
  ///
  /// In en, this message translates to:
  /// **'Registry entry: {entry}'**
  String ctcFormEntry(String entry);

  /// MQA-6 — the required answers still blank, named by their labels and joined with commas, so the person knows which to fill. Rechecked as they type.
  ///
  /// In en, this message translates to:
  /// **'Please answer: {fields}.'**
  String ctcFormMissingFields(String fields);

  /// WN-246 — a blank required answer. Caught here so the server's field names never reach the user.
  ///
  /// In en, this message translates to:
  /// **'Please answer every question above.'**
  String get ctcFormIncomplete;

  /// WN-246 — what the form is and who reads it.
  ///
  /// In en, this message translates to:
  /// **'{enp} reviews this request. Answer every question below, then sign as the requesting party.'**
  String ctcFormIntro(String enp);

  /// WN-246 — submits the compliance form and the signature together.
  ///
  /// In en, this message translates to:
  /// **'Send request'**
  String get ctcFormSubmit;

  /// WN-246 — the request is in flight.
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get ctcFormSubmitting;

  /// WN-246 — the ENB compliance form screen's heading.
  ///
  /// In en, this message translates to:
  /// **'Request certified true copy'**
  String get ctcFormTitle;

  /// WN-246 — settles the quoted fee. Offered only when the wallet covers it; see ctcStageInsufficientBalance.
  ///
  /// In en, this message translates to:
  /// **'Pay from wallet'**
  String get ctcPayAction;

  /// WN-246 — the wallet debit is in flight. SF-30: a busy control says what it is doing.
  ///
  /// In en, this message translates to:
  /// **'Paying…'**
  String get ctcPaying;

  /// WN-246 — CtcPaymentMethodEnum cash. Settled with the notary directly.
  ///
  /// In en, this message translates to:
  /// **'Cash'**
  String get ctcPaymentCash;

  /// WN-246 — what choosing cash means, said before it is chosen.
  ///
  /// In en, this message translates to:
  /// **'You settle the fee with your notary.'**
  String get ctcPaymentCashDetail;

  /// WN-246 — CtcPaymentMethodEnum online. Paid from the QLegal wallet once the notary sends a quote.
  ///
  /// In en, this message translates to:
  /// **'Online'**
  String get ctcPaymentOnline;

  /// WN-246 — what choosing online means. The fee is the notary's to set; nothing is owed yet.
  ///
  /// In en, this message translates to:
  /// **'Pay from your wallet once your notary sends the fee.'**
  String get ctcPaymentOnlineDetail;

  /// WN-249 / SF-30 — the certified-copy state is being re-read from the server. A busy control says what it is doing.
  ///
  /// In en, this message translates to:
  /// **'Checking…'**
  String get ctcRefreshing;

  /// WN-246 — the ENP's own words, verbatim rather than paraphrased.
  ///
  /// In en, this message translates to:
  /// **'Your notary\'s reason: {reason}'**
  String ctcRefusalReason(String reason);

  /// WN-246 — opens the ENB compliance form. Offered only where the server permits a request.
  ///
  /// In en, this message translates to:
  /// **'Request certified true copy'**
  String get ctcRequestAction;

  /// WN-246 — after a refusal. A refusal with a fixable reason otherwise leaves the client with no way back.
  ///
  /// In en, this message translates to:
  /// **'Submit a new request'**
  String get ctcRequestAgainAction;

  /// WN-246 — the post-notarization section on DOC-3's document screen. The same lifecycle web's Signed page offers.
  ///
  /// In en, this message translates to:
  /// **'Certified true copy'**
  String get ctcSectionHeading;

  /// WN-246 / SF-14 / SF-35 — the signature pad's tap alternative on the certified-copy form. Not the session's copy: there is no notary on a call here to ask, so it goes to support.
  ///
  /// In en, this message translates to:
  /// **'If drawing is hard, tap here to get help.'**
  String get ctcSignTapAlternative;

  /// WN-246 — the signature step of the form. The mark is filed with the request.
  ///
  /// In en, this message translates to:
  /// **'Sign as the requesting party'**
  String get ctcSignatureHeading;

  /// WN-260 — what would put something on this screen, said plainly so an empty list does not read as a fault.
  ///
  /// In en, this message translates to:
  /// **'When your notary or the NotarioPH team writes to you, the conversation appears here.'**
  String get msgEmptyBody;

  /// WN-260 — nobody has written and the user has started nothing. A real state, not an error.
  ///
  /// In en, this message translates to:
  /// **'No messages yet'**
  String get msgEmptyTitle;

  /// WN-260 — a conversation that exists with nothing said in it. Distinct from a preview the server withheld.
  ///
  /// In en, this message translates to:
  /// **'No messages yet'**
  String get msgNoPreview;

  /// WN-260 — the Messages screen, mobile's equivalent of web's /messages page. Reached from a notification and from Help.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get msgTitle;

  /// MQA-13 — Home's Messages card: how many conversations have unread messages. Counts conversations, as the Notifications badge does.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{New messages in 1 conversation} other{New messages in {count} conversations}}'**
  String homeMessagesUnreadConversations(int count);

  /// WN-260 — how many messages in one conversation are unread. Announced in words, never as a bare dot (SF-07).
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 unread} other{{count} unread}}'**
  String msgUnreadBadge(num count);

  /// The per-offer action. Names the consequence — a notary is assigned — rather than "Select", because this is the tap that ends the bidding.
  ///
  /// In en, this message translates to:
  /// **'Choose this notary'**
  String get reqOffersChoose;

  /// The disabled reason on every other card while one selection is in flight, so SF-08 is satisfied and a second tap cannot start a second assignment.
  ///
  /// In en, this message translates to:
  /// **'Assigning your notary…'**
  String get reqOffersChoosing;

  /// The pool's own deadline, shown because an unchosen pool stops growing when it passes. Omitted where the server sent no window rather than guessing one.
  ///
  /// In en, this message translates to:
  /// **'Offers close {date}.'**
  String reqOffersClosesAt(String date);

  /// How long this notary expects the session to take, beside their proposed time.
  ///
  /// In en, this message translates to:
  /// **'{minutes} min'**
  String reqOffersDuration(num minutes);

  /// Says the request is still working, so the user does not withdraw it thinking it died.
  ///
  /// In en, this message translates to:
  /// **'Nobody has a standing offer on this request. We will tell you as soon as one arrives.'**
  String get reqOffersEmptyBody;

  /// Every offer was withdrawn, or the last one was taken while this screen was open. Not an error — the request is still live and notaries can still bid.
  ///
  /// In en, this message translates to:
  /// **'No offers right now'**
  String get reqOffersEmptyTitle;

  /// Sits under the offers screen's title and names the size of the choice. Separate from docStatusOffersReadyCount because that one labels a row in a list of documents and this one is a sentence about the request already open.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 notary has quoted your request.} other{{count} notaries have quoted your request.}}'**
  String reqOffersSubtitle(num count);

  /// Shown for an offer that proposed no times. **Not an omission the user has to notice**: a card that simply had no time line would read as an oversight beside one that has three.
  ///
  /// In en, this message translates to:
  /// **'This notary will confirm the time with you.'**
  String get reqOffersTimeToBeConfirmed;

  /// The open-pool offers screen. **An instruction, not a state**, for the same reason docStatusSessionLive is: the whole screen exists because nothing moves until the user picks one.
  ///
  /// In en, this message translates to:
  /// **'Choose your notary'**
  String get reqOffersTitle;

  /// WN-246 — opens the registry check from the document screen, the same control web puts beside a signed document.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get verifyOpenAction;

  /// WN-246 — the ENP's recorded reason once the entry is void.
  ///
  /// In en, this message translates to:
  /// **'Your notary\'s reason: {reason}'**
  String voidEnpReason(String reason);

  /// WN-246 — opens the reason form. The same control web puts on the Signed row.
  ///
  /// In en, this message translates to:
  /// **'Void request'**
  String get voidRequestAction;

  /// WN-246 — the void half of the post-notarization section. Offered only where a registry entry exists to void.
  ///
  /// In en, this message translates to:
  /// **'Void this entry'**
  String get voidSectionHeading;

  /// WN-246 — the client's own reason, echoed back so a pending request shows what was asked.
  ///
  /// In en, this message translates to:
  /// **'Your reason: {reason}'**
  String voidYourReason(String reason);

  /// session end fix — the ended lobby's forward action for a document that is not yet sealed. Names the destination in the same words as navDocuments, since it is the same tab.
  ///
  /// In en, this message translates to:
  /// **'Go to Documents'**
  String get vidLobbyGoToDocuments;

  /// session end fix — an appointment opened from the list after the notary already ended it. Distinct from vidLobbyGateBlockedTitle ("We can't let you into this session"), which reads as a fault; nothing here is wrong, the session is simply over.
  ///
  /// In en, this message translates to:
  /// **'This session has ended'**
  String get vidLobbyEndedTitle;

  /// session end fix — states the fact plainly and names the one place a status update will show up, so the screen is a destination rather than a dead end.
  ///
  /// In en, this message translates to:
  /// **'Your notary already finished this session. If your document is still being prepared, you\'ll find it in Documents once it\'s ready.'**
  String get vidLobbyEndedBody;

  /// The brand eyebrow above an entry-screen headline, from the web app's hero. Stored in sentence case and capitalised by the screen, the same way the reach line it replaces was.
  ///
  /// In en, this message translates to:
  /// **'Digital. Secure. Trusted.'**
  String get brandEyebrowTrusted;

  /// The word inside onbWelcomeHeadline that the hero draws in the accent red under a hand-drawn swoosh, as the web hero does. A substring of the headline, not a fragment to concatenate — the screen finds it and styles that run. A translation whose headline does not contain this exact word simply renders without the accent.
  ///
  /// In en, this message translates to:
  /// **'Online'**
  String get onbWelcomeHeadlineAccent;

  /// Hero trust tile 1 title, from the web hero's trust grid.
  ///
  /// In en, this message translates to:
  /// **'Supreme Court-accredited ENP'**
  String get trustCourtTitle;

  /// Hero trust tile 1 subtitle.
  ///
  /// In en, this message translates to:
  /// **'Compliant electronic notarization'**
  String get trustCourtBody;

  /// Hero trust tile 2 title, from the web hero's trust grid.
  ///
  /// In en, this message translates to:
  /// **'Verified ENPs'**
  String get trustVerifiedTitle;

  /// Hero trust tile 2 subtitle.
  ///
  /// In en, this message translates to:
  /// **'Licensed and commissioned'**
  String get trustVerifiedBody;

  /// Hero trust tile 3 title, from the web hero's trust grid.
  ///
  /// In en, this message translates to:
  /// **'Secure identity verification'**
  String get trustIdentityTitle;

  /// Hero trust tile 3 subtitle.
  ///
  /// In en, this message translates to:
  /// **'Your identity, our priority'**
  String get trustIdentityBody;

  /// Hero trust tile 4 title, from the web hero's trust grid. The web writes this with an ampersand; spelled out here because the tile is read aloud as often as it is read.
  ///
  /// In en, this message translates to:
  /// **'Digital records and verification'**
  String get trustRecordsTitle;

  /// Hero trust tile 4 subtitle.
  ///
  /// In en, this message translates to:
  /// **'Tamper-evident and secure'**
  String get trustRecordsBody;

  /// Hero orbit chip, from the web hero's rotating ring.
  ///
  /// In en, this message translates to:
  /// **'Compliant'**
  String get orbitChipCompliant;

  /// Hero orbit chip.
  ///
  /// In en, this message translates to:
  /// **'E-sign'**
  String get orbitChipESign;

  /// Hero orbit chip. The web's full label is “Official workflows”, shortened here because the chip sits on a ring rather than in a row and has no room to wrap.
  ///
  /// In en, this message translates to:
  /// **'Workflows'**
  String get orbitChipWorkflows;

  /// Hero orbit chip.
  ///
  /// In en, this message translates to:
  /// **'Registry'**
  String get orbitChipRegistry;

  /// Hero orbit chip.
  ///
  /// In en, this message translates to:
  /// **'Sessions'**
  String get orbitChipSessions;

  /// Screen-reader label for the Supreme Court seal in the trust band. The artwork's rim lettering is not legible at band size, so this is where the seal actually says what it is.
  ///
  /// In en, this message translates to:
  /// **'Seal of the Supreme Court of the Philippines'**
  String get sealSupremeCourtLabel;

  /// Screen-reader label for the ENS seal in the trust band.
  ///
  /// In en, this message translates to:
  /// **'Supreme Court Electronic Notary Services seal'**
  String get sealEnsLabel;

  /// AUTH-1/AUTH-2 — the letterspaced line above the heading on the auth screens, verbatim from the approved references. Rendered in caps by the screen, so the catalogue keeps it in sentence case for locales with no case.
  ///
  /// In en, this message translates to:
  /// **'Anywhere in the Philippines'**
  String get authEyebrow;

  /// Third line of the readable-document panel, naming the one other thing that can be done with the file now that it is read in the app rather than handed to another one.
  ///
  /// In en, this message translates to:
  /// **'You can also save a copy to this device.'**
  String get docPreviewInlineAlso;

  /// The REN recording preference on the session-mode step (NPR-1). Web's `RenRecordingPreferenceCheckbox` label, and shown under the same rule: only for a mode that is a video meeting. Separate from the notary's own legally required recording, which vidRecordingTitle covers.
  ///
  /// In en, this message translates to:
  /// **'Record this video session'**
  String get reqModeRecordingLabel;

  /// Explains what checking the box commits the client to, and distances it from the notary's own recording so an unchecked box does not read as an unrecorded session.
  ///
  /// In en, this message translates to:
  /// **'If you choose this, you\'ll be asked to share your screen during the call so it can be recorded. Your notary records the session either way — the law requires it.'**
  String get reqModeRecordingBody;

  /// Why Send request is unavailable. It used to show reqInstrumentIntro, the copy for a step this wizard no longer has, so the one message that could have explained a permanently disabled button named a question the client was never asked. {step} is the first incomplete step's own label.
  ///
  /// In en, this message translates to:
  /// **'Finish “{step}” first — use Edit on that line.'**
  String reqReviewIncomplete(String step);

  /// Stands in for the escalation controls on a help answer when neither chat nor the hotline can be reached (FR-SUP-04). The screen used to draw a Call button with no handler in this case, which tripped SF-08's assertion and crashed the screen. {action} is supSiteTitle, so the two cannot drift.
  ///
  /// In en, this message translates to:
  /// **'No one is on chat and we can\'t take calls right now. Go back and choose “{action}” to reach us there.'**
  String helpNoEscalation(String action);

  /// REQ-1 / NPR-2 — the wizard's first step, named for the question it asks. The step counter reads 'Step 1 of 4' from here.
  ///
  /// In en, this message translates to:
  /// **'What you need'**
  String get reqStepPurpose;

  /// REQ-1 / NPR-2 — the eyebrow on the steps that run before the purpose is known, and on a consultation. `reqEyebrow` says 'New notarization request', which is a claim about an answer the user has not given yet.
  ///
  /// In en, this message translates to:
  /// **'New request'**
  String get reqEyebrowNeutral;

  /// REQ-1 / NPR-2 / SF-08 — why Continue is unavailable on the first step. Repeating the heading there said nothing the user had not just read.
  ///
  /// In en, this message translates to:
  /// **'Choose one to continue.'**
  String get reqPurposeChoose;

  /// REQ-1 / NPR-2 — the mode step's line for a consultation. `reqModeIntro` talks about the notarization and the document type, neither of which is what this booking is.
  ///
  /// In en, this message translates to:
  /// **'Consultations happen on video. Choose how long you need with the lawyer.'**
  String get reqModeIntroConsultation;

  /// REQ-1 / NPR-2 / CON-1 — the review line for a consultation. Says what happens next: the request goes to the open pool and a lawyer takes it, so nothing on this screen may imply the client chose a lawyer (docs/integrations/con-1-consultation-booking-shape.md).
  ///
  /// In en, this message translates to:
  /// **'Confirm the details below. We\'ll send your request to available lawyers, and one of them will send you a quote.'**
  String get reqReviewIntroConsultation;

  /// REQ-1 / NPR-2 — heads the notarisation-or-consultation choice, the first thing the request asks now that both exist.
  ///
  /// In en, this message translates to:
  /// **'What do you need?'**
  String get reqPurposeTitle;

  /// REQ-1 / NPR-2 — `appointmentPurpose: notarization`, labelled as the web client labels it.
  ///
  /// In en, this message translates to:
  /// **'Notarization'**
  String get reqPurposeNotarization;

  /// REQ-1 / NPR-2 — says what the choice leads to, in the user's terms.
  ///
  /// In en, this message translates to:
  /// **'A notary checks your document and notarizes it.'**
  String get reqPurposeNotarizationBody;

  /// REQ-1 / NPR-2 — `appointmentPurpose: consultation`.
  ///
  /// In en, this message translates to:
  /// **'Consultation'**
  String get reqPurposeConsultation;

  /// REQ-1 / `WN-288` — the consultation time question. The create contract refuses a consultation without exactly one future requested time, and the lawyer may propose another at quote time.
  ///
  /// In en, this message translates to:
  /// **'When would you like it?'**
  String get reqConsultationWhenLabel;

  /// REQ-1 / `WN-288` — the control that opens the date and time pickers, before anything is chosen.
  ///
  /// In en, this message translates to:
  /// **'Choose a date and time'**
  String get reqConsultationChooseTime;

  /// REQ-1 / `WN-288` — what the client is agreeing to: a request, not a booking. Says it before they choose rather than after the lawyer moves it.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer may propose a different time when they quote.'**
  String get reqConsultationTimeHint;

  /// REQ-1 / `WN-288` — the chosen time has passed while the wizard was open. The server refuses it; this says so first, in the same words the lawyer’s quote sheet uses.
  ///
  /// In en, this message translates to:
  /// **'Choose a time in the future.'**
  String get reqConsultationTimePast;

  /// REQ-1 / NPR-2 — names the two things that differ from a notarization: it is a conversation, and the document is optional.
  ///
  /// In en, this message translates to:
  /// **'Talk to a lawyer on video. Bring a document to go through, or none at all.'**
  String get reqPurposeConsultationBody;

  /// REQ-1 / NPR-2 — the document step for a consultation. The create contract allows a consultation with no files, and a step that still demanded one would block a booking the server accepts.
  ///
  /// In en, this message translates to:
  /// **'Optional. Attach a document if you want the lawyer to read it first.'**
  String get reqPurposeConsultationDocumentOptional;

  /// REQ-1 / NPR-2 — why the mode step offers only Online for a consultation: `reviewSessionModesForPurpose` allows remote alone, and an in-person booking would be one no lawyer can accept.
  ///
  /// In en, this message translates to:
  /// **'Consultations are online video sessions.'**
  String get reqPurposeConsultationRemoteOnly;

  /// REQ-1 / NPR-2 — heads the length picker, same question the web client asks.
  ///
  /// In en, this message translates to:
  /// **'How long do you need?'**
  String get reqConsultationLengthTitle;

  /// CON-2 — labels the figure on the review step. It is the lawyer's fee for the chosen length, which is all the client pays apart from payment processing and VAT, so it must not be called a total.
  ///
  /// In en, this message translates to:
  /// **'Lawyer\'s fee'**
  String get reqConsultationLawyerFee;

  /// CON-2 — says what is added on top of the lawyer's fee and when the client pays, so the figure above it cannot read as the amount charged (FR-REQ-05).
  ///
  /// In en, this message translates to:
  /// **'Payment processing and VAT are added at checkout. You pay only after the lawyer accepts.'**
  String get reqConsultationFeeNote;

  /// REQ-1 / NPR-2 — exactly one hour, which many languages decline differently from the plural.
  ///
  /// In en, this message translates to:
  /// **'1 hour'**
  String get reqConsultationLengthHour;

  /// REQ-1 / NPR-2 / WN-244 — exactly one hour and a remainder. Its own entry because the plural form read "1 hours 30 minutes": the hours word cannot be shared between one and many, which is the reason reqConsultationLengthHour exists one line above.
  ///
  /// In en, this message translates to:
  /// **'1 hour {minutes} minutes'**
  String reqConsultationLengthHourMinutes(Object minutes);

  /// REQ-1 / NPR-2 — the product rate behind the price, so the total is explicable rather than asserted.
  ///
  /// In en, this message translates to:
  /// **'The lawyer\'s fee is {amount} per 30 minutes. You can book up to 3 hours.'**
  String reqConsultationLengthRate(String amount);

  /// REQ-1 / NPR-2 — a length under an hour. Its own entry rather than a fragment joined to a number, so the order is the translator's to choose.
  ///
  /// In en, this message translates to:
  /// **'{minutes} minutes'**
  String reqConsultationLengthMinutes(int minutes);

  /// REQ-1 / NPR-2 — a whole number of hours above one.
  ///
  /// In en, this message translates to:
  /// **'{hours} hours'**
  String reqConsultationLengthHours(int hours);

  /// REQ-1 / NPR-2 — hours and a remainder, e.g. 1 hour 30 minutes.
  ///
  /// In en, this message translates to:
  /// **'{hours} hours {minutes} minutes'**
  String reqConsultationLengthHoursMinutes(int hours, int minutes);

  /// No description provided for @vidLobbyStart.
  ///
  /// In en, this message translates to:
  /// **'Start session'**
  String get vidLobbyStart;

  /// No description provided for @vidLobbyEntering.
  ///
  /// In en, this message translates to:
  /// **'Opening session…'**
  String get vidLobbyEntering;

  /// No description provided for @vidLobbyStartWindow.
  ///
  /// In en, this message translates to:
  /// **'This session is outside its scheduled start window. Check the appointment schedule.'**
  String get vidLobbyStartWindow;

  /// No description provided for @vidLobbyStartAudioOnly.
  ///
  /// In en, this message translates to:
  /// **'Start with audio only'**
  String get vidLobbyStartAudioOnly;

  /// No description provided for @vidEnpDocuments.
  ///
  /// In en, this message translates to:
  /// **'Session documents & plotting'**
  String get vidEnpDocuments;

  /// No description provided for @vidEnpAwaitingPlot.
  ///
  /// In en, this message translates to:
  /// **'Open Session documents & plotting to prepare the signature fields.'**
  String get vidEnpAwaitingPlot;

  /// No description provided for @vidEnpWaitingParticipants.
  ///
  /// In en, this message translates to:
  /// **'Waiting for participants'**
  String get vidEnpWaitingParticipants;

  /// No description provided for @vidMediaUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Camera and microphone did not start. You can still receive the call. Retry media access to try again.'**
  String get vidMediaUnavailable;

  /// No description provided for @vidMicrophoneUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Microphone did not start. Other participants cannot hear you. Retry media access to try again.'**
  String get vidMicrophoneUnavailable;

  /// No description provided for @vidCameraUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Camera did not start. Other participants cannot see you. Retry media access to try again.'**
  String get vidCameraUnavailable;

  /// No description provided for @vidRetryMedia.
  ///
  /// In en, this message translates to:
  /// **'Retry media access'**
  String get vidRetryMedia;

  /// No description provided for @vidMediaSettings.
  ///
  /// In en, this message translates to:
  /// **'App settings'**
  String get vidMediaSettings;

  /// No description provided for @vidMediaRetryFailed.
  ///
  /// In en, this message translates to:
  /// **'Media could not start. Check Camera and Microphone in App settings, then return and retry. A simulator may not support these devices.'**
  String get vidMediaRetryFailed;

  /// No description provided for @vidPlotFit.
  ///
  /// In en, this message translates to:
  /// **'Fit'**
  String get vidPlotFit;

  /// No description provided for @vidPlotPlaceHint.
  ///
  /// In en, this message translates to:
  /// **'Use Standard Fields in the editor to place fields for each recipient. Pinch to zoom; rotate for more space.'**
  String get vidPlotPlaceHint;

  /// NPR-1 — heading for the aggregate upload-limit choice. Asks rather than announces: staying on the included cap is a normal answer.
  ///
  /// In en, this message translates to:
  /// **'Need more room?'**
  String get docUploadLimitChoiceTitle;

  /// NPR-1 — what the larger cap costs. The charge lands on the ENP's quote in Qredits, not on the client's wallet in pesos, so no price is stated.
  ///
  /// In en, this message translates to:
  /// **'{included} is included. {max} adds {qredits} Qredit to your notary\'s quote.'**
  String docUploadLimitChoiceBody(String included, String max, int qredits);

  /// NPR-1 — records the larger cap on the request. One control because from the included cap there is only one larger choice.
  ///
  /// In en, this message translates to:
  /// **'Raise the limit to {limit}'**
  String docUploadLimitChoiceAction(String limit);

  /// NPR-1 — after the choice is recorded and the refused set would now fit. Says to re-add, because the refused files were discarded with the refusal.
  ///
  /// In en, this message translates to:
  /// **'Upload limit for this request is now {limit}. Add your files again.'**
  String docUploadLimitChosen(String limit);

  /// NPR-1 — the larger cap was recorded but does not admit this set. Keeps the refusal rather than inviting a second attempt that would fail the same way.
  ///
  /// In en, this message translates to:
  /// **'Those files total {total}, which is still over {limit}. Send fewer at a time.'**
  String docUploadLimitStillTooLarge(String total, String limit);

  /// NPR-6 — the AltPayNet checkout could not be opened, or the server issued no checkout URL. Replaces the wallet debit's failure copy.
  ///
  /// In en, this message translates to:
  /// **'We could not open the payment page. Try again in a moment.'**
  String get ctcPayCouldNotOpen;

  /// NPR-6 — the CTC fee is billed through an e-Snapped e-invoice, so there is no control to pay with here.
  ///
  /// In en, this message translates to:
  /// **'Invoice {reference} has been issued for this fee. Settling it is handled outside the app.'**
  String ctcEinvoiceIssued(String reference);

  /// NPR-6 — the e-invoice exists but has no number yet (still being created or sent).
  ///
  /// In en, this message translates to:
  /// **'An invoice is being prepared for this fee. Settling it is handled outside the app.'**
  String get ctcEinvoicePending;

  /// REQ-2 — the quote is billed by e-Snapped e-invoice, so there is no checkout page to open. Names the invoice and what to do next, rather than reporting a failure to open a page that was never issued.
  ///
  /// In en, this message translates to:
  /// **'Invoice {reference} has been emailed to you. Once you\'ve paid it, come back and we\'ll confirm your booking.'**
  String reqQuoteEinvoiceIssued(String reference);

  /// REQ-2 — same as reqQuoteEinvoiceIssued but the invoice has no number yet (still being created or sent).
  ///
  /// In en, this message translates to:
  /// **'We\'re emailing you an invoice for this price. Once you\'ve paid it, come back and we\'ll confirm your booking.'**
  String get reqQuoteEinvoicePending;

  /// No description provided for @vidEnpExitTitle.
  ///
  /// In en, this message translates to:
  /// **'Leave or end this session?'**
  String get vidEnpExitTitle;

  /// No description provided for @vidEnpExitBody.
  ///
  /// In en, this message translates to:
  /// **'Leave to exit this call, or end the session for everyone once notarization is finished.'**
  String get vidEnpExitBody;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `vidEnpExitBody`. A consultation has no notarization to finish (CON-9).
  ///
  /// In en, this message translates to:
  /// **'Leave to exit this call, or end the consultation for everyone when you are done.'**
  String get vidEnpExitBodyConsultation;

  /// No description provided for @vidEndSession.
  ///
  /// In en, this message translates to:
  /// **'End session'**
  String get vidEndSession;

  /// No description provided for @vidEndSessionTitle.
  ///
  /// In en, this message translates to:
  /// **'End this session for everyone?'**
  String get vidEndSessionTitle;

  /// No description provided for @vidEndSessionWarning.
  ///
  /// In en, this message translates to:
  /// **'This closes the session for everyone. You and the participants will no longer be able to add or redo signatures in this session. Finish all document and notarial book signing before ending. Ending the session does not apply a client no-show fee.'**
  String get vidEndSessionWarning;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `vidEndSessionWarning`. A consultation has no signatures or notarial book entry to finish (CON-9).
  ///
  /// In en, this message translates to:
  /// **'This closes the consultation for everyone. Ending it does not apply a client no-show fee.'**
  String get vidEndSessionWarningConsultation;

  /// No description provided for @vidEndSessionBusy.
  ///
  /// In en, this message translates to:
  /// **'Ending session…'**
  String get vidEndSessionBusy;

  /// No description provided for @vidEndSessionFailed.
  ///
  /// In en, this message translates to:
  /// **'Could not end the session. Check that payment and all required signing are complete, then try again.'**
  String get vidEndSessionFailed;

  /// CON copy sweep (PAL-72 device pass, 2026-10-07) — the consultation counterpart of `vidEndSessionFailed`. A consultation has no signing to complete, so the notarization advice does not apply.
  ///
  /// In en, this message translates to:
  /// **'Could not end the consultation. Try again in a moment.'**
  String get vidEndSessionFailedConsultation;

  /// CON-22 (PAL-75) — Request wizard step name: choosing who the consultation goes to.
  ///
  /// In en, this message translates to:
  /// **'Lawyer'**
  String get reqStepLawyer;

  /// CON-22 (PAL-75) — Request wizard step name: the consultation's length and start time.
  ///
  /// In en, this message translates to:
  /// **'Time'**
  String get reqStepTime;

  /// CON-22 (PAL-75) — Lawyer step title.
  ///
  /// In en, this message translates to:
  /// **'Who would you like to talk to?'**
  String get reqLawyerTitle;

  /// CON-22 (PAL-75) — Lawyer step introduction.
  ///
  /// In en, this message translates to:
  /// **'Send your request to any available lawyer, or choose one yourself.'**
  String get reqLawyerIntro;

  /// CON-22 (PAL-75) — Lawyer step option: the open pool, the default.
  ///
  /// In en, this message translates to:
  /// **'Any available lawyer'**
  String get reqLawyerAny;

  /// CON-22 (PAL-75) — Detail under Any available lawyer. Says the pool path's promise; the chosen-lawyer path does not make it.
  ///
  /// In en, this message translates to:
  /// **'We\'ll send your request to lawyers who are available, and one of them will send you a quote.'**
  String get reqLawyerAnyDetail;

  /// CON-22 (PAL-75) — Lawyer step option: pick a named lawyer, then one of their open times.
  ///
  /// In en, this message translates to:
  /// **'Choose a lawyer'**
  String get reqLawyerChoose;

  /// CON-22 (PAL-75) — Detail under Choose a lawyer.
  ///
  /// In en, this message translates to:
  /// **'Pick a lawyer, then one of their open times.'**
  String get reqLawyerChooseDetail;

  /// CON-22 (PAL-75) — Heading over the lawyer list (directory listing=lawyers).
  ///
  /// In en, this message translates to:
  /// **'Lawyers who take consultations'**
  String get reqLawyerListTitle;

  /// CON-22 (PAL-75) — The lawyer list could not be read.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load the lawyers. Check your connection and try again.'**
  String get reqLawyerListFailed;

  /// CON-22 (PAL-75) — The lawyer list is empty.
  ///
  /// In en, this message translates to:
  /// **'No lawyers are taking consultations right now. You can still send your request to any available lawyer.'**
  String get reqLawyerListEmpty;

  /// CON-22 (PAL-75) — A lawyer's name as the list and review show it.
  ///
  /// In en, this message translates to:
  /// **'Atty. {name}'**
  String reqLawyerName(String name);

  /// CON-22 (PAL-75) — A lawyer's rating, shown only when they have reviews.
  ///
  /// In en, this message translates to:
  /// **'{rating} rating from {count, plural, =1{1 review} other{{count} reviews}}'**
  String reqLawyerRating(String rating, int count);

  /// CON-22 (PAL-75) — Why Continue is unavailable on the lawyer step.
  ///
  /// In en, this message translates to:
  /// **'Choose any available lawyer, or pick one from the list.'**
  String get reqLawyerNeeded;

  /// CON-22 (PAL-75) — Time step title.
  ///
  /// In en, this message translates to:
  /// **'How long, and when?'**
  String get reqTimeTitle;

  /// CON-22 (PAL-75) — Time step introduction for a chosen lawyer.
  ///
  /// In en, this message translates to:
  /// **'Only times when {name} is free for the whole length are shown.'**
  String reqTimeIntroChosen(String name);

  /// CON-22 (PAL-75) — Time step introduction for any available lawyer.
  ///
  /// In en, this message translates to:
  /// **'Choose how long you need and when you\'d like it. The lawyer who takes your request may suggest another time.'**
  String get reqTimeIntroAny;

  /// CON-22 (PAL-75) — The chosen lawyer's open times could not be read.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load this lawyer\'s open times. Check your connection and try again.'**
  String get reqTimeSlotsFailed;

  /// CON-22 (PAL-75) — Label over the 14-day strip, for screen readers.
  ///
  /// In en, this message translates to:
  /// **'Day'**
  String get reqTimeDaysLabel;

  /// CON-22 (PAL-75) — What a day in the strip announces.
  ///
  /// In en, this message translates to:
  /// **'{day}, {count, plural, =0{no open times} =1{1 open time} other{{count} open times}}'**
  String reqTimeDaySpoken(String day, int count);

  /// CON-22 (PAL-75) — The selected day has no start where the whole length fits.
  ///
  /// In en, this message translates to:
  /// **'No open times on this day for {length}.'**
  String reqTimeDayNone(String length);

  /// CON-22 (PAL-75) — Jumps to the next day that has open times.
  ///
  /// In en, this message translates to:
  /// **'Show {day}'**
  String reqTimeNextDay(String day);

  /// CON-22 (PAL-75) — No day in the next two weeks fits the chosen length.
  ///
  /// In en, this message translates to:
  /// **'No open times in the next two weeks for {length}. Choose a shorter length, or go back and send your request to any available lawyer.'**
  String reqTimeNoneInTwoWeeks(String length);

  /// CON-22 (PAL-75) — Label over the start-time choices. Names the day, because the selected day can sit off-screen in the strip.
  ///
  /// In en, this message translates to:
  /// **'Start time on {day}'**
  String reqTimeStartsLabel(String day);

  /// CON-22 (PAL-75) — Under the start times.
  ///
  /// In en, this message translates to:
  /// **'Times are in Philippine time.'**
  String get reqTimeZoneNote;

  /// CON-22 (PAL-75) — Why Continue is unavailable on the time step.
  ///
  /// In en, this message translates to:
  /// **'Choose a start time.'**
  String get reqTimeNeeded;

  /// CON-22 (PAL-75) — Review: when a consultation starts and ends.
  ///
  /// In en, this message translates to:
  /// **'{date}, {start} to {end}'**
  String reqReviewWhenRange(String date, String start, String end);

  /// CON-22 (PAL-75) — Review introduction when the client chose a lawyer; the pool sentence stays on the pool path only.
  ///
  /// In en, this message translates to:
  /// **'Confirm the details below. We\'ll send your request to {name}, who will send you a quote.'**
  String reqReviewIntroConsultationChosen(String name);

  /// CON-22 (PAL-75) — The server refused the chosen time (409). Not the generic 'already went through' conflict copy, which would be wrong here.
  ///
  /// In en, this message translates to:
  /// **'That time is no longer free'**
  String get reqTimeTakenTitle;

  /// CON-22 (PAL-75) — Body for reqTimeTakenTitle. Names both causes because the server cannot tell them apart.
  ///
  /// In en, this message translates to:
  /// **'It may have just been booked, by someone else or by a request you already sent. Check your requests, or choose another time.'**
  String get reqTimeTakenBody;

  /// QC-1 (PAL-112): the control on the Messages list that starts a conversation, and the heading of the screen it opens.
  ///
  /// In en, this message translates to:
  /// **'New message'**
  String get msgNewMessage;

  /// QC-1 (PAL-112): the section of support contacts on the New message screen.
  ///
  /// In en, this message translates to:
  /// **'Support'**
  String get msgPickerSupportHeading;

  /// QC-1 (PAL-112): the section listing the notaries and lawyers on the user's own requests. Not a directory: D-1 ruled out searching for people.
  ///
  /// In en, this message translates to:
  /// **'Your notaries and lawyers'**
  String get msgPickerNotariesHeading;

  /// QC-1 (PAL-112): the user has no request with a notary or lawyer on it yet. A real state, worded so it does not read as a fault.
  ///
  /// In en, this message translates to:
  /// **'No one yet. A notary or lawyer appears here once they take on one of your requests.'**
  String get msgPickerNotariesEmpty;

  /// QC-1 (PAL-112): the server answered with no support contacts. Distinct from msgPickerSupportFailed, which is a failed request.
  ///
  /// In en, this message translates to:
  /// **'No support contact is available right now. The hotline on the Help screen still works.'**
  String get msgPickerSupportEmpty;

  /// QC-1 (PAL-112): the request for support contacts failed. Must not read the same as msgPickerSupportEmpty.
  ///
  /// In en, this message translates to:
  /// **'We could not load the support contacts. Check your connection and try again.'**
  String get msgPickerSupportFailed;

  /// QC-1 (PAL-112): said while a conversation with the chosen person is being opened (SF-30).
  ///
  /// In en, this message translates to:
  /// **'Opening the conversation'**
  String get msgPickerOpening;

  /// QC-3 (PAL-114): the control beside Send that attaches a photo or a file to the conversation.
  ///
  /// In en, this message translates to:
  /// **'Attach a file'**
  String get msgAttach;

  /// QC-3 (PAL-114): said while an attachment uploads (SF-30).
  ///
  /// In en, this message translates to:
  /// **'Sending your file'**
  String get msgAttachSending;

  /// QC-3 (PAL-114): the upload or the send of an attachment failed. The typed text is never cleared by an attachment.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t send the file. Check your connection and try again. Anything you typed is still here.'**
  String get msgAttachFailed;

  /// QC-3 (PAL-114): refused before upload; the file is outside the chat's types (web's list). Worded like docRejectUnsupported.
  ///
  /// In en, this message translates to:
  /// **'We can\'t send that kind of file in a message. Try a PDF, a Word document, or a JPG or PNG photo.'**
  String get msgAttachUnsupported;

  /// QC-3 (PAL-114): refused before upload; over the chat's size limit. Worded like docRejectTooLarge.
  ///
  /// In en, this message translates to:
  /// **'That file is bigger than {limit}, the most a message can carry.'**
  String msgAttachTooLarge(String limit);

  /// QC-3 (PAL-114): the name shown for an attachment that arrived without one (the server's 'Shared a file'). Web's word.
  ///
  /// In en, this message translates to:
  /// **'Attachment'**
  String get msgAttachmentUnnamed;

  /// QC-3 (PAL-114): what a screen reader says for an attachment in a message.
  ///
  /// In en, this message translates to:
  /// **'Attachment: {name}'**
  String msgAttachmentLabel(String name);

  /// QC-3 (PAL-114): fetching an attachment to view it failed.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open that attachment. Try again in a moment.'**
  String get msgAttachmentOpenFailed;

  /// QC-4 (PAL-115): said while an older page of the conversation loads at the top of the thread (SF-30).
  ///
  /// In en, this message translates to:
  /// **'Loading earlier messages'**
  String get msgOlderLoading;

  /// QC-4 (PAL-115): an older page failed to load. Shown at the top of the thread with a retry; nothing already shown is removed.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load earlier messages. The ones below are still here.'**
  String get msgOlderFailed;

  /// QC-6 (PAL-117): under the newest of the user's own messages that the other person has read. One per thread, never on an incoming message.
  ///
  /// In en, this message translates to:
  /// **'Seen'**
  String get msgSeen;

  /// QC-7 (PAL-118): beside the other person's name in the conversation list, the thread heading and the profile sheet, when their identity is verified. Shown with an icon, never colour alone. An unverified person gets no badge at all, never an 'unverified' one.
  ///
  /// In en, this message translates to:
  /// **'Verified'**
  String get msgPeerVerified;

  /// QC-7 (PAL-118): under the other person's name at the top of a thread. Opens their profile sheet.
  ///
  /// In en, this message translates to:
  /// **'See profile'**
  String get msgProfileOpen;

  /// QC-7 (PAL-118): spoken while the profile sheet fetches.
  ///
  /// In en, this message translates to:
  /// **'Loading their profile'**
  String get msgProfileLoading;

  /// QC-7 (PAL-118): the profile fetch failed. Shown in the sheet with a retry, never a blank sheet.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load this profile. Check your connection and try again.'**
  String get msgProfileFailed;

  /// QC-7 (PAL-118): the server answered with no profile (the person no longer exists, or is not someone this user may message).
  ///
  /// In en, this message translates to:
  /// **'This profile isn\'t available.'**
  String get msgProfileUnavailable;

  /// QC-7 (PAL-118): label in the profile sheet. The value is the support team's label for support contacts, otherwise the person's role.
  ///
  /// In en, this message translates to:
  /// **'Role'**
  String get msgProfileRole;

  /// QC-7 (PAL-118): label in the profile sheet; the value is a date.
  ///
  /// In en, this message translates to:
  /// **'Joined'**
  String get msgProfileJoined;

  /// QC-7 (PAL-118): label in the profile sheet for the person's bio. Left out when there is none.
  ///
  /// In en, this message translates to:
  /// **'About'**
  String get msgProfileAbout;

  /// QC-7 (PAL-118): closes the profile sheet. The sheet can also be swiped away; this is the visible way out (SF-26).
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get msgProfileClose;

  /// QC-7 (PAL-118): the server role ENP, as the profile sheet names it. Same words as enpInviteNotaryLabel.
  ///
  /// In en, this message translates to:
  /// **'Electronic Notary Public'**
  String get msgRoleNotary;

  /// QC-7 (PAL-118): the server role Client.
  ///
  /// In en, this message translates to:
  /// **'Client'**
  String get msgRoleClient;

  /// QC-7 (PAL-118): the server role Admin, when the person carries no support team label.
  ///
  /// In en, this message translates to:
  /// **'Notarial admin'**
  String get msgRoleAdmin;

  /// QC-7 (PAL-118): the server roles Sales, Accounting and Warehouse, when the person carries no support team label.
  ///
  /// In en, this message translates to:
  /// **'Support'**
  String get msgRoleSupport;

  /// QC-7 (PAL-118): the platform's own system account, which sends document passwords and notices.
  ///
  /// In en, this message translates to:
  /// **'Platform notices'**
  String get msgRoleSystem;

  /// QC-7 (PAL-118): any other server role.
  ///
  /// In en, this message translates to:
  /// **'Member'**
  String get msgRoleOther;

  /// QC-10 (PAL-121): under a message of the user's that is on its way.
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get msgPendingSending;

  /// QC-10 (PAL-121): under a message written while offline. It is held, not failed, and goes by itself when the connection returns.
  ///
  /// In en, this message translates to:
  /// **'Waiting for a connection. It will send when you\'re back online.'**
  String get msgPendingWaiting;

  /// QC-10 (PAL-121): under a message whose send failed with a connection. The text stays in the thread, with Try again beside this.
  ///
  /// In en, this message translates to:
  /// **'Not sent.'**
  String get msgPendingFailed;

  /// QC-10 (PAL-121): sends a failed message again, once.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get msgPendingRetry;

  /// QC-9 (PAL-120): under "Messages" on the Home entry that opens QChat. D-4 (Miguel, 2026-10-11): QChat's home is this entry, not a fifth tab, so the binding Annex A-2 bar is unchanged.
  ///
  /// In en, this message translates to:
  /// **'Chat with your notary or our support team.'**
  String get homeMessagesBody;

  /// QC-8 (PAL-119): on a message the support team linked to a ticket. {code} is the server's ticket code, shown as it arrives (for example TECH-0012). Never shown when the server sent no code.
  ///
  /// In en, this message translates to:
  /// **'Ticket {code}'**
  String msgTicketReference(String code);

  /// QC-5 (PAL-116): warned while typing, before Send, and given as Send's reason for being unavailable (SF-08). The terms are listed in quotes.
  ///
  /// In en, this message translates to:
  /// **'Your message contains {terms}, which can\'t be used in messages. Edit it to send.'**
  String msgBlockedDraft(String terms);

  /// QC-5 (PAL-116): the server refused the message for its content. The typed text is kept.
  ///
  /// In en, this message translates to:
  /// **'This message wasn\'t sent because it contains {terms}, which can\'t be used in messages. Your text is still here to edit.'**
  String msgBlockedSent(String terms);

  /// QC-5 (PAL-116): the server refused the message for its content without naming the terms.
  ///
  /// In en, this message translates to:
  /// **'This message wasn\'t sent because it contains words that can\'t be used in messages. Your text is still here to edit.'**
  String get msgBlockedSentUnnamed;

  /// ENP appointments screen: label of the reason field in the reject and cancel dialogs.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get enpApptsReason;

  /// ENP appointments screen: dismisses the reject/cancel-quote dialog without acting.
  ///
  /// In en, this message translates to:
  /// **'Keep request'**
  String get enpApptsKeepRequest;

  /// ENP appointments screen: confirm button in the reason and confirm-appointment dialogs.
  ///
  /// In en, this message translates to:
  /// **'Confirm'**
  String get enpApptsConfirm;

  /// ENP appointments screen: title of the dialog confirming a pending appointment.
  ///
  /// In en, this message translates to:
  /// **'Confirm appointment?'**
  String get enpApptsConfirmTitle;

  /// ENP appointments screen: body of the confirm-appointment dialog, client name then schedule on two lines.
  ///
  /// In en, this message translates to:
  /// **'{client}\n{date}'**
  String enpApptsConfirmBody(String client, String date);

  /// ENP appointments screen: title and confirm button of the cancel-appointment dialog.
  ///
  /// In en, this message translates to:
  /// **'Cancel appointment'**
  String get enpApptsCancelAppointment;

  /// ENP appointments screen: explains what cancelling does, including that online payment becomes credit and is not refunded.
  ///
  /// In en, this message translates to:
  /// **'You are about to cancel {client} · {title}. Choose a reason for cancelling this appointment. If the client already paid online, that payment is saved as a credit toward their next quote — it is not refunded as cash.'**
  String enpApptsCancelBody(String client, String title);

  /// ENP appointments screen: dismisses the cancel-appointment dialog without cancelling.
  ///
  /// In en, this message translates to:
  /// **'Keep appointment'**
  String get enpApptsKeepAppointment;

  /// ENP appointments screen: label of the free-text field shown when the cancel reason is Other.
  ///
  /// In en, this message translates to:
  /// **'Tell us more'**
  String get enpApptsTellUsMore;

  /// ENP appointments screen: app bar title of the plain details page for a row.
  ///
  /// In en, this message translates to:
  /// **'Appointment details'**
  String get enpApptsDetailsTitle;

  /// ENP appointments screen: details page line naming the client.
  ///
  /// In en, this message translates to:
  /// **'Client: {name}'**
  String enpApptsDetailClient(String name);

  /// ENP appointments screen: details page line naming the session mode.
  ///
  /// In en, this message translates to:
  /// **'Session: {mode}'**
  String enpApptsDetailSession(String mode);

  /// ENP appointments screen: details page line with the quoted total in pesos.
  ///
  /// In en, this message translates to:
  /// **'Quoted total: ₱{amount}'**
  String enpApptsDetailQuotedTotal(String amount);

  /// ENP appointments screen: heading above the signatory list on the in-person session details page.
  ///
  /// In en, this message translates to:
  /// **'Signing progress'**
  String get enpApptsSigningProgress;

  /// ENP appointments screen: one signatory row subtitle, the signer's role and whether they have signed.
  ///
  /// In en, this message translates to:
  /// **'{role} · {status}'**
  String enpApptsSignerRoleStatus(String role, String status);

  /// ENP appointments screen: signatory status when the person has not signed yet.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get enpApptsPending;

  /// ENP appointments screen: opens the session's document from the details page.
  ///
  /// In en, this message translates to:
  /// **'Review document'**
  String get enpApptsReviewDocument;

  /// ENP appointments screen: opens the signing screen for an in-person session.
  ///
  /// In en, this message translates to:
  /// **'Open signing'**
  String get enpApptsOpenSigning;

  /// ENP appointments screen: shown when an in-person session has no appointment to sign yet.
  ///
  /// In en, this message translates to:
  /// **'This session is still being prepared. Complete document plotting in the web portal before opening signing here.'**
  String get enpApptsSessionPreparing;

  /// ENP appointments screen: label before the upload-period filter chips (All time, Today, ...).
  ///
  /// In en, this message translates to:
  /// **'Uploaded'**
  String get enpApptsUploaded;

  /// ENP appointments screen: title of the guide bottom sheet.
  ///
  /// In en, this message translates to:
  /// **'Appointments guide'**
  String get enpApptsGuideTitle;

  /// ENP appointments screen: three-step guide shown in the guide bottom sheet.
  ///
  /// In en, this message translates to:
  /// **'1. Review a client upload and check the Qredit estimate.\n\n2. Approve an available upload to claim it, then send a quote.\n\n3. Use Sessions to manage booked meetings, or In-person sessions to continue signing.'**
  String get enpApptsGuideBody;

  /// ENP appointments screen: closes the guide bottom sheet.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get enpApptsClose;

  /// ENP appointments screen: file size under an uploaded document's name.
  ///
  /// In en, this message translates to:
  /// **'{size} KB'**
  String enpApptsFileSizeKb(String size);

  /// ENP appointments screen: opens an uploaded document for review.
  ///
  /// In en, this message translates to:
  /// **'Review'**
  String get enpApptsReview;

  /// ENP appointments screen: tooltip of the download icon next to an uploaded document.
  ///
  /// In en, this message translates to:
  /// **'Download or share document'**
  String get enpApptsDownloadShare;

  /// ENP appointments screen: screen-reader label of an uploaded document shown as an image in the full-screen viewer.
  ///
  /// In en, this message translates to:
  /// **'Document image: {name}'**
  String enpApptsDocumentImageLabel(String name);

  /// ENP appointments screen: heading of the Qredit cost estimate on an upload card.
  ///
  /// In en, this message translates to:
  /// **'Estimated session Qredits'**
  String get enpApptsEstimateTitle;

  /// ENP appointments screen: shown when the Qredit estimate failed to load.
  ///
  /// In en, this message translates to:
  /// **'Estimate unavailable. Try again.'**
  String get enpApptsEstimateUnavailable;

  /// ENP appointments screen: shown while the Qredit estimate loads.
  ///
  /// In en, this message translates to:
  /// **'Loading estimate…'**
  String get enpApptsEstimateLoading;

  /// ENP appointments screen: label of the total row in the Qredit estimate.
  ///
  /// In en, this message translates to:
  /// **'Total'**
  String get enpApptsTotal;

  /// ENP appointments screen: the estimate's total, in Qredits.
  ///
  /// In en, this message translates to:
  /// **'{amount} Qredits'**
  String enpApptsQreditsAmount(String amount);

  /// ENP appointments screen: the notary's available Qredits under the estimate.
  ///
  /// In en, this message translates to:
  /// **'Your balance: {amount} Qredits'**
  String enpApptsBalance(String amount);

  /// ENP appointments screen: Qredit debt owed, shown in the error colour under the estimate.
  ///
  /// In en, this message translates to:
  /// **'Outstanding: {amount} Qredits'**
  String enpApptsOutstanding(String amount);

  /// ENP appointments screen: one-line summary under an upload card; pool and quoted are optional suffixes or empty.
  ///
  /// In en, this message translates to:
  /// **'From {client}{pool} · {created} · {mode}{quoted}'**
  String enpApptsReviewMeta(
    String client,
    String pool,
    String created,
    String mode,
    String quoted,
  );

  /// ENP appointments screen: suffix on the upload summary when the upload is still open to every notary.
  ///
  /// In en, this message translates to:
  /// **' · shared pool'**
  String get enpApptsSharedPoolSuffix;

  /// ENP appointments screen: suffix on the upload summary once a quote was sent.
  ///
  /// In en, this message translates to:
  /// **' · ₱{amount} quoted'**
  String enpApptsQuotedSuffix(String amount);

  /// ENP appointments screen: opens a chat with the client.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get enpApptsMessages;

  /// ENP appointments screen: opens the details for an upload or session card.
  ///
  /// In en, this message translates to:
  /// **'View details'**
  String get enpApptsViewDetails;

  /// ENP appointments screen: opens the quote sheet for an upload or session.
  ///
  /// In en, this message translates to:
  /// **'Send quote'**
  String get enpApptsSendQuote;

  /// ENP appointments screen: opens the session lobby for an approved meeting.
  ///
  /// In en, this message translates to:
  /// **'Open session'**
  String get enpApptsOpenSession;

  /// ENP appointments screen: on a sealed review's card, opens the session, which shows the notarized document.
  ///
  /// In en, this message translates to:
  /// **'View notarized document'**
  String get enpApptsViewNotarizedDocument;

  /// ENP appointments screen: jumps to the in-person sessions tab from an approved upload.
  ///
  /// In en, this message translates to:
  /// **'In-person sessions'**
  String get enpApptsInPersonSessions;

  /// ENP appointments screen: heading of the notice on an upload nobody has claimed.
  ///
  /// In en, this message translates to:
  /// **'New client upload'**
  String get enpApptsNewUploadTitle;

  /// ENP appointments screen: explains that approving claims the upload exclusively.
  ///
  /// In en, this message translates to:
  /// **'Approve this upload to claim it exclusively, then send a quote.'**
  String get enpApptsNewUploadBody;

  /// ENP appointments screen: shown when the notary approved this upload before and cannot approve again.
  ///
  /// In en, this message translates to:
  /// **'You have already approved this upload once.'**
  String get enpApptsAlreadyApproved;

  /// ENP appointments screen: shown when the notary already holds an exclusive upload.
  ///
  /// In en, this message translates to:
  /// **'Finish or release an active approval before claiming another upload.'**
  String get enpApptsFinishActiveApproval;

  /// ENP appointments screen: session card line with the start time and length in minutes.
  ///
  /// In en, this message translates to:
  /// **'{date} · {minutes} min'**
  String enpApptsSessionTimeAndDuration(String date, int minutes);

  /// ENP appointments screen: signatory status on a session card when the person has not signed yet.
  ///
  /// In en, this message translates to:
  /// **'Pending signature'**
  String get enpApptsPendingSignature;

  /// ENP appointments screen: one signatory line on a session card, name and signing status.
  ///
  /// In en, this message translates to:
  /// **'{name} · {status}'**
  String enpApptsSignatoryLine(String name, String status);

  /// ENP appointments screen: shown to accounts that are not ENPs.
  ///
  /// In en, this message translates to:
  /// **'Appointments are available to ENP accounts.'**
  String get enpApptsNotEnp;

  /// ENP appointments screen: shown when the appointments module is switched off.
  ///
  /// In en, this message translates to:
  /// **'Appointments are temporarily paused on this platform.'**
  String get enpApptsPaused;

  /// ENP appointments screen: page heading.
  ///
  /// In en, this message translates to:
  /// **'Appointments'**
  String get enpApptsTitle;

  /// ENP appointments screen: one-sentence intro under the page heading.
  ///
  /// In en, this message translates to:
  /// **'Manage your schedule in one place. View upcoming sessions, track appointments, and manage requests with ease.'**
  String get enpApptsSubtitle;

  /// ENP appointments screen: opens the guide bottom sheet.
  ///
  /// In en, this message translates to:
  /// **'Guides'**
  String get enpApptsGuides;

  /// ENP appointments screen: filter button showing the current status filter.
  ///
  /// In en, this message translates to:
  /// **'Filter: {status}'**
  String enpApptsFilterLabel(String status);

  /// ENP appointments screen: intro line on the in-person sessions tab.
  ///
  /// In en, this message translates to:
  /// **'Track in-person sessions and each participant’s signing progress.'**
  String get enpApptsInPersonHint;

  /// ENP appointments screen: second line of the empty state.
  ///
  /// In en, this message translates to:
  /// **'Try another filter or pull down to refresh.'**
  String get enpApptsTryAnotherFilter;

  /// ENP appointments screen: previous page of sessions.
  ///
  /// In en, this message translates to:
  /// **'Previous'**
  String get enpApptsPrevious;

  /// ENP appointments screen: next page of sessions.
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get enpApptsNext;

  /// ENP appointments screen: pager position between Previous and Next.
  ///
  /// In en, this message translates to:
  /// **'{page} of {pages}'**
  String enpApptsPageOf(int page, int pages);

  /// ENP appointments screen: tooltip of the close button on the filter sheet.
  ///
  /// In en, this message translates to:
  /// **'Close filters'**
  String get enpApptsCloseFilters;

  /// ENP quote document type picker: label above the picker button.
  ///
  /// In en, this message translates to:
  /// **'Document type'**
  String get enpQuoteDocTypeLabel;

  /// ENP quote document type picker: placeholder on the picker button and title of the picker dialog.
  ///
  /// In en, this message translates to:
  /// **'Select document type'**
  String get enpQuoteDocTypeSelect;

  /// ENP quote document type picker: tooltip of the close icon in the picker dialog.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get enpQuoteDocTypeClose;

  /// ENP quote document type picker: hint text in the picker's search field.
  ///
  /// In en, this message translates to:
  /// **'Search document types…'**
  String get enpQuoteDocTypeSearchHint;

  /// ENP quote document type picker: shown when the search matches nothing.
  ///
  /// In en, this message translates to:
  /// **'No document type found.'**
  String get enpQuoteDocTypeNoMatch;

  /// ENP dashboard charts: caption under the number in the centre of the donut chart.
  ///
  /// In en, this message translates to:
  /// **'TOTAL'**
  String get enpChartsTotal;

  /// ENP dashboard charts: legend row on the donut, count then share of the total.
  ///
  /// In en, this message translates to:
  /// **'{value} / {percent}%'**
  String enpChartsValueShare(String value, int percent);

  /// ENP dashboard charts: tooltip on a monthly earnings bar.
  ///
  /// In en, this message translates to:
  /// **'{month}: ₱{amount}'**
  String enpChartsBarTooltip(String month, String amount);

  /// ENP shell — bottom-navigation label for the notary or lawyer's home dashboard tab.
  ///
  /// In en, this message translates to:
  /// **'Dashboard'**
  String get enpShellDashboard;

  /// ENP shell — bottom-navigation label for the notary or lawyer's appointments tab.
  ///
  /// In en, this message translates to:
  /// **'Appointments'**
  String get enpShellAppointments;

  /// ENP shell — shown in place of the appointments screen when no signed-in profile is available.
  ///
  /// In en, this message translates to:
  /// **'Sign in to view appointments.'**
  String get enpShellSignInToView;

  /// ENP shell — shown in place of the appointments screen when the signed-in profile fails to load.
  ///
  /// In en, this message translates to:
  /// **'Unable to load your profile.'**
  String get enpShellProfileError;

  /// ENP appointment detail — button a notary taps to approve (claim) an open request.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get enpDetailApprove;

  /// ENP appointment detail — button that sends the price quote to the client.
  ///
  /// In en, this message translates to:
  /// **'Send quote'**
  String get enpDetailSendQuote;

  /// ENP appointment detail — button that cancels the appointment.
  ///
  /// In en, this message translates to:
  /// **'Cancel appointment'**
  String get enpDetailCancelAppointment;

  /// ENP appointment detail — button that opens the session lobby so the meeting can start.
  ///
  /// In en, this message translates to:
  /// **'Start meeting'**
  String get enpDetailStartMeeting;

  /// ENP appointment detail — button that opens the session lobby before the meeting is ready to start.
  ///
  /// In en, this message translates to:
  /// **'Prepare lobby'**
  String get enpDetailPrepareLobby;

  /// ENP appointment detail — button that rejoins a meeting already in session.
  ///
  /// In en, this message translates to:
  /// **'Join meeting'**
  String get enpDetailJoinMeeting;

  /// ENP appointment detail — button that opens the in-person (IEN) signing session.
  ///
  /// In en, this message translates to:
  /// **'Open IEN session'**
  String get enpDetailOpenIenSession;

  /// ENP appointment detail — button and dialog title for viewing the quote the client has been sent.
  ///
  /// In en, this message translates to:
  /// **'Review quote'**
  String get enpDetailReviewQuote;

  /// ENP appointment detail — heading for the list of each signer's meeting time, and the title of the reschedule dialog.
  ///
  /// In en, this message translates to:
  /// **'Signer schedules'**
  String get enpDetailSignerSchedules;

  /// ENP appointment detail — small note under the signer schedules explaining the notary signs after the signers.
  ///
  /// In en, this message translates to:
  /// **'You sign last in each signer meeting.'**
  String get enpDetailSignLastNote;

  /// ENP appointment detail — button that opens the dialog to change signer meeting times.
  ///
  /// In en, this message translates to:
  /// **'Edit schedules'**
  String get enpDetailEditSchedules;

  /// ENP appointment detail — warning in the reschedule dialog when the meeting is already live.
  ///
  /// In en, this message translates to:
  /// **'Updating schedules closes the live meeting and charges 1 Qredit.'**
  String get enpDetailRescheduleChargeWarning;

  /// ENP appointment detail — confirm button in the reschedule dialog.
  ///
  /// In en, this message translates to:
  /// **'Save schedules'**
  String get enpDetailSaveSchedules;

  /// ENP appointment detail — button and dialog title for choosing in-person or remote appearance for each signer.
  ///
  /// In en, this message translates to:
  /// **'Signer setup'**
  String get enpDetailSignerSetup;

  /// ENP appointment detail — note under the Recording row explaining who can access the recording.
  ///
  /// In en, this message translates to:
  /// **'Only parties who opted in can access the session recording after the meeting.'**
  String get enpDetailRecordingAccessNote;

  /// ENP appointment detail — shown in the Documents card when the request has no files.
  ///
  /// In en, this message translates to:
  /// **'No documents attached.'**
  String get enpDetailNoDocuments;

  /// ENP appointment detail — subtitle of the Documents card on an upload request.
  ///
  /// In en, this message translates to:
  /// **'Files attached to this upload.'**
  String get enpDetailFilesAttachedUpload;

  /// ENP appointment detail — button that opens the dialog to invite an extra signer.
  ///
  /// In en, this message translates to:
  /// **'Invite Witness / Principal'**
  String get enpDetailInviteWitnessPrincipalButton;

  /// ENP appointment detail — label shown when a previously saved payment credit was used for this appointment.
  ///
  /// In en, this message translates to:
  /// **'Saved payment applied'**
  String get enpDetailSavedPaymentApplied;

  /// ENP appointment detail — button and dialog title for viewing the payment breakdown of an ended appointment.
  ///
  /// In en, this message translates to:
  /// **'Payment receipt'**
  String get enpDetailPaymentReceipt;

  /// ENP appointment detail — shown in the Payment and changes card when nothing has changed.
  ///
  /// In en, this message translates to:
  /// **'No payment changes are recorded for this appointment yet.'**
  String get enpDetailNoPaymentChanges;

  /// ENP appointment detail — line in the quote dialog saying the notary is waiting on the client.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the client to review and pay.'**
  String get enpDetailWaitingClientPay;

  /// ENP appointment detail — title of the invite dialog.
  ///
  /// In en, this message translates to:
  /// **'Invite Witness or Principal'**
  String get enpDetailInviteDialogTitle;

  /// ENP appointment detail — label of the email field in the invite and signer setup dialogs.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get enpDetailEmail;

  /// ENP appointment detail — label of the role dropdown (Witness or Principal) in the invite dialog.
  ///
  /// In en, this message translates to:
  /// **'Role'**
  String get enpDetailRole;

  /// ENP appointment detail — label of the dropdown choosing remote or in-person appearance for a signer. Not the app theme setting.
  ///
  /// In en, this message translates to:
  /// **'Appearance'**
  String get enpDetailAppearance;

  /// ENP appointment detail — label of the dropdown choosing the notary's own remote or in-person appearance.
  ///
  /// In en, this message translates to:
  /// **'ENP appearance'**
  String get enpDetailEnpAppearance;

  /// ENP appointment detail — appearance option: the signer joins remotely (REN, remote electronic notarization) through a meeting link.
  ///
  /// In en, this message translates to:
  /// **'REN — meeting link'**
  String get enpDetailRenMeetingLink;

  /// ENP appointment detail — appearance option: the signer is physically present (IEN, in-person electronic notarization) and uses a signing link.
  ///
  /// In en, this message translates to:
  /// **'IEN — signing link'**
  String get enpDetailIenSigningLink;

  /// ENP appointment detail — notary appearance option: remote electronic notarization.
  ///
  /// In en, this message translates to:
  /// **'REN — remote'**
  String get enpDetailRenRemote;

  /// ENP appointment detail — notary appearance option: in-person electronic notarization.
  ///
  /// In en, this message translates to:
  /// **'IEN — in person'**
  String get enpDetailIenInPerson;

  /// ENP appointment detail — invite dialog button that copies the join link instead of emailing it.
  ///
  /// In en, this message translates to:
  /// **'Copy invite link'**
  String get enpDetailCopyInviteLink;

  /// ENP appointment detail — invite dialog button that emails the invitation.
  ///
  /// In en, this message translates to:
  /// **'Send invite'**
  String get enpDetailSendInvite;

  /// ENP appointment detail — intro text in the signer setup dialog.
  ///
  /// In en, this message translates to:
  /// **'Choose IEN or REN for each signer. Saving may send invite emails to new signers.'**
  String get enpDetailSignerSetupIntro;

  /// ENP appointment detail — confirm button in the signer setup dialog.
  ///
  /// In en, this message translates to:
  /// **'Save signer setup'**
  String get enpDetailSaveSignerSetup;

  /// ENP appointment detail — button at the top that returns to the appointments list.
  ///
  /// In en, this message translates to:
  /// **'Back to appointments'**
  String get enpDetailBackToAppointments;

  /// ENP appointment detail — button that reloads the appointment after a load error.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpDetailRetry;

  /// ENP appointment detail — timeline step title for the quote having been sent.
  ///
  /// In en, this message translates to:
  /// **'Quotation sent'**
  String get enpDetailQuotationSent;

  /// ENP appointment detail — timeline step title for the quote being accepted and paid.
  ///
  /// In en, this message translates to:
  /// **'Payment received'**
  String get enpDetailPaymentReceived;

  /// ENP appointment detail — timeline step title for the session room having opened.
  ///
  /// In en, this message translates to:
  /// **'Session started'**
  String get enpDetailSessionStarted;

  /// ENP appointment detail — first timeline step description: who submitted how many documents.
  ///
  /// In en, this message translates to:
  /// **'{name} submitted {count, plural, =1{1 document} other{{count} documents}}.'**
  String enpDetailSubmittedDocs(String name, int count);

  /// ENP appointment detail — card subtitle: when the request was created and its session mode (for example Remote).
  ///
  /// In en, this message translates to:
  /// **'{date} · {mode}'**
  String enpDetailCreatedMode(String date, String mode);

  /// ENP appointment detail — small line above the timeline history: when the record last changed.
  ///
  /// In en, this message translates to:
  /// **'Updated {date}'**
  String enpDetailUpdatedAt(String date);

  /// ENP appointment detail — progress summary above the progress bar.
  ///
  /// In en, this message translates to:
  /// **'Progress · {completed} of {total} steps'**
  String enpDetailProgress(int completed, int total);

  /// ENP appointment detail — the next step in the timeline, under the progress bar.
  ///
  /// In en, this message translates to:
  /// **'Next: {step}'**
  String enpDetailNextStep(String step);

  /// ENP appointment detail — number of documents attached to the appointment.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 document} other{{count} documents}}'**
  String enpDetailDocCount(int count);

  /// ENP appointment detail — body of the Documents card; docLabel is the already-formatted document count.
  ///
  /// In en, this message translates to:
  /// **'{docLabel} currently attached for this appointment.'**
  String enpDetailDocsCurrentlyAttached(String docLabel);

  /// ENP appointment detail — subtitle of the Documents card; docLabel is the already-formatted document count.
  ///
  /// In en, this message translates to:
  /// **'{docLabel} attached to this appointment.'**
  String enpDetailDocsAttached(String docLabel);

  /// ENP appointment detail — button inviting a named signer role for a scheduled time.
  ///
  /// In en, this message translates to:
  /// **'Invite {role} · {date}'**
  String enpDetailInviteRoleDate(String role, String date);

  /// ENP appointment detail — fallback name for a signer slot that has no role.
  ///
  /// In en, this message translates to:
  /// **'Signer {number}'**
  String enpDetailSignerNumber(int number);

  /// ENP appointment detail — button that rejoins one signer's separate meeting.
  ///
  /// In en, this message translates to:
  /// **'Join {signer} meeting'**
  String enpDetailJoinSignerMeeting(String signer);

  /// ENP appointment detail — button that starts one signer's separate meeting.
  ///
  /// In en, this message translates to:
  /// **'Start {signer} meeting'**
  String enpDetailStartSignerMeeting(String signer);

  /// ENP dashboard — title of the in-app PDF viewer that opens the ENP's QLearn certificate.
  ///
  /// In en, this message translates to:
  /// **'ENP Certificate'**
  String get enpDashCertificateTitle;

  /// ENP dashboard — button on a dashboard card that failed to load; reloads the dashboard data.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get enpDashTryAgain;

  /// ENP dashboard — label of the button and the bottom-sheet heading that explain how to use the ENP dashboard.
  ///
  /// In en, this message translates to:
  /// **'Portal guide'**
  String get enpDashPortalGuide;

  /// ENP dashboard — button that dismisses the portal guide bottom sheet.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get enpDashClose;

  /// ENP dashboard — shown instead of the dashboard when the signed-in account is not an Electronic Notary Public.
  ///
  /// In en, this message translates to:
  /// **'Dashboard is available to ENP accounts.'**
  String get enpDashNotEnpAccount;

  /// ENP dashboard — tooltip on the app-bar account icon that opens Settings.
  ///
  /// In en, this message translates to:
  /// **'Account settings'**
  String get enpDashAccountSettings;

  /// ENP dashboard — heading above the list of notarial credential fields the ENP has not filled in yet.
  ///
  /// In en, this message translates to:
  /// **'Missing fields:'**
  String get enpDashMissingFields;

  /// ENP dashboard — button that opens the web profile so the ENP can add the missing notarial credentials.
  ///
  /// In en, this message translates to:
  /// **'Complete ENP Profile'**
  String get enpDashCompleteProfile;

  /// ENP dashboard — button on the certificate card that loads the ENP certificate PDF for viewing.
  ///
  /// In en, this message translates to:
  /// **'View'**
  String get enpDashCertView;

  /// ENP dashboard — button on the certificate card that shares or saves the ENP certificate PDF.
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get enpDashCertDownload;

  /// ENP dashboard — button on the certificate card that opens the QLearn certificates page in the browser.
  ///
  /// In en, this message translates to:
  /// **'NotarioPH ENP Course'**
  String get enpDashCertCourse;

  /// ENP dashboard — button on the certificate card that opens the certificate's public verification page.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get enpDashCertVerify;

  /// ENP dashboard — line on the identity card shown once the ENP's face has been enrolled for duplicate-identity checks.
  ///
  /// In en, this message translates to:
  /// **'Face authentication enabled'**
  String get enpDashFaceAuthEnabled;

  /// ENP dashboard — single-letter glyph drawn inside the circular badge beside the Qredit balance.
  ///
  /// In en, this message translates to:
  /// **'Q'**
  String get enpDashQreditSymbol;

  /// ENP dashboard — small caption above the ENP's spendable Qredit balance.
  ///
  /// In en, this message translates to:
  /// **'AVAILABLE QREDITS'**
  String get enpDashAvailableQredits;

  /// ENP dashboard — notice under the Qredit balance while buying Qredits is not yet enabled.
  ///
  /// In en, this message translates to:
  /// **'Coming soon. Qredit purchases will be available soon. Thanks for your patience — we’ll open buying shortly.'**
  String get enpDashQreditsComingSoon;

  /// ENP dashboard — button on the commission summary hearing card that opens the hearing lobby in the browser.
  ///
  /// In en, this message translates to:
  /// **'Open hearing lobby'**
  String get enpDashOpenHearingLobby;

  /// Send quote form — snackbar shown when the offered consultation time is not later than now.
  ///
  /// In en, this message translates to:
  /// **'Choose a consultation time in the future.'**
  String get enpQuoteTimeInFuture;

  /// Send quote form — snackbar shown when the form has validation errors on submit; the sheet scrolls to the first one. Names no fields: the eDST amount and ATC code can be the ones in error (FLOW-8).
  ///
  /// In en, this message translates to:
  /// **'Check the highlighted fields.'**
  String get enpQuoteCheckFields;

  /// Send quote form — label of the dropdown that picks how many people sign a document.
  ///
  /// In en, this message translates to:
  /// **'Number of signers'**
  String get enpQuoteSignerCountLabel;

  /// Quote sheet Signers & payment summary count
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 signer} other{{count} signers}}'**
  String enpQuoteSignerCount(int count);

  /// Send quote form — heading above the per-signer role and schedule controls.
  ///
  /// In en, this message translates to:
  /// **'Signer roles & schedules'**
  String get enpQuoteSignerRolesTitle;

  /// Send quote form — explains how signer schedules map to signing sessions.
  ///
  /// In en, this message translates to:
  /// **'Same time = one session. Different times = separate signing sessions. You sign last — set schedules for other signers.'**
  String get enpQuoteSignerRolesHelp;

  /// Send quote form — fixed first row: the notary (the person sending the quote) is always signer 1.
  ///
  /// In en, this message translates to:
  /// **'Signer 1 · ENP (you)'**
  String get enpQuoteSignerOneEnp;

  /// Send quote form — label of the role dropdown for the signer at this position (2 or higher).
  ///
  /// In en, this message translates to:
  /// **'Signer {number}'**
  String enpQuoteSignerN(int number);

  /// Send quote form — role option for the client who signs as principal.
  ///
  /// In en, this message translates to:
  /// **'Client (principal)'**
  String get enpQuoteRolePrincipal;

  /// Send quote form — role option for a witness signer.
  ///
  /// In en, this message translates to:
  /// **'Witness'**
  String get enpQuoteRoleWitness;

  /// Send quote form — button showing when this signer's session is scheduled; {when} is a formatted date and time.
  ///
  /// In en, this message translates to:
  /// **'Schedule · {when}'**
  String enpQuoteScheduleAt(String when);

  /// Send quote form — label of the stepper that sets how many electronic documentary stamp tax stamps are attached.
  ///
  /// In en, this message translates to:
  /// **'eDST stamps'**
  String get enpQuoteEdstStamps;

  /// Send quote form — tooltip of the minus button on the eDST stamp stepper.
  ///
  /// In en, this message translates to:
  /// **'Remove eDST stamp'**
  String get enpQuoteRemoveStamp;

  /// Send quote form — tooltip of the plus button on the eDST stamp stepper.
  ///
  /// In en, this message translates to:
  /// **'Add eDST stamp'**
  String get enpQuoteAddStamp;

  /// Send quote form — app-bar title of the quote form screen.
  ///
  /// In en, this message translates to:
  /// **'Send quote'**
  String get enpQuoteTitle;

  /// Send quote form — subtitle naming the client the quote is for and the appointment mode.
  ///
  /// In en, this message translates to:
  /// **'For {client} · {mode}'**
  String enpQuoteForClient(String client, String mode);

  /// Send quote form — label of the dropdown that picks the consultation length.
  ///
  /// In en, this message translates to:
  /// **'Consultation duration'**
  String get enpQuoteDurationLabel;

  /// Send quote form — button showing the offered consultation time; {when} is a formatted date and time.
  ///
  /// In en, this message translates to:
  /// **'Time · {when}'**
  String enpQuoteTimeAt(String when);

  /// Send quote form — label of the consultation fee field, in Philippine pesos.
  ///
  /// In en, this message translates to:
  /// **'Consultation fee (PHP)'**
  String get enpQuoteConsultFeeLabel;

  /// Send quote form — error shown when the document type list failed to load; {error} is the failure detail.
  ///
  /// In en, this message translates to:
  /// **'Could not load document types. {error}'**
  String enpQuoteTypesLoadFailed(String error);

  /// Send quote form — button that reloads the document type list after a failure.
  ///
  /// In en, this message translates to:
  /// **'Retry document types'**
  String get enpQuoteRetryTypes;

  /// Send quote form — label of the free-text document description field (also its validation message is separate).
  ///
  /// In en, this message translates to:
  /// **'Describe your document'**
  String get enpQuoteDescribeLabel;

  /// Send quote form — label of the dropdown that picks the type of notarial act.
  ///
  /// In en, this message translates to:
  /// **'Notarial act'**
  String get enpQuoteNotarialActLabel;

  /// Send quote form — label of the per-document fee field, in Philippine pesos.
  ///
  /// In en, this message translates to:
  /// **'Document fee (PHP)'**
  String get enpQuoteDocFeeLabel;

  /// Send quote form — label of the dropdown that chooses live or pre-signed signing.
  ///
  /// In en, this message translates to:
  /// **'Signing mode'**
  String get enpQuoteSigningModeLabel;

  /// Send quote form — signing mode option where signers sign during a live session.
  ///
  /// In en, this message translates to:
  /// **'Live signing'**
  String get enpQuoteModeLive;

  /// Send quote form — signing mode option where the document is signed ahead of the session.
  ///
  /// In en, this message translates to:
  /// **'Pre-signed'**
  String get enpQuoteModePreSigned;

  /// Send quote form — title of the switch that turns session recording on.
  ///
  /// In en, this message translates to:
  /// **'Record session'**
  String get enpQuoteRecordTitle;

  /// Send quote form — hint under the record switch warning about the extra Qredit cost.
  ///
  /// In en, this message translates to:
  /// **'Recording may add Qredits to the session cost.'**
  String get enpQuoteRecordSubtitle;

  /// Send quote form — label of the optional notes field.
  ///
  /// In en, this message translates to:
  /// **'Notes to client (optional)'**
  String get enpQuoteNotesLabel;

  /// Send quote form — running total of the quote in Philippine pesos.
  ///
  /// In en, this message translates to:
  /// **'Total quote: ₱{amount}'**
  String enpQuoteTotal(int amount);

  /// Send quote form — tick under each document's type picker; the notary confirms the type shown (SHIP-14). Same words as the web.
  ///
  /// In en, this message translates to:
  /// **'I confirm this is the correct document type.'**
  String get enpQuoteConfirmTypeLabel;

  /// Send quote form — tick under each document's signing mode; the notary confirms the signing status shown (SHIP-14). Same words as the web.
  ///
  /// In en, this message translates to:
  /// **'I confirm this signing status is correct.'**
  String get enpQuoteConfirmSigningLabel;

  /// Send quote form — hint above the disabled Send button while a document's type is not confirmed. The server's own sentence.
  ///
  /// In en, this message translates to:
  /// **'Confirm the document type before sending the quote.'**
  String get enpQuoteConfirmTypeFirst;

  /// Send quote form — hint above the disabled Send button while a document's signing status is not confirmed. The server's own sentence.
  ///
  /// In en, this message translates to:
  /// **'Confirm the signing status before sending the quote.'**
  String get enpQuoteConfirmSigningFirst;

  /// Send quote form — label of the address field on an in-person quote (SHIP-15). Same word as the web.
  ///
  /// In en, this message translates to:
  /// **'Meeting address'**
  String get enpQuoteMeetingAddressLabel;

  /// Send quote form — helper under the meeting address field (SHIP-15). Same words as the web.
  ///
  /// In en, this message translates to:
  /// **'Where you and the client will meet for this in-person session.'**
  String get enpQuoteMeetingAddressHelp;

  /// Send quote form — error and send-blocker while the meeting address is under 5 characters. The contracts' own message (MeetingAddressSchema).
  ///
  /// In en, this message translates to:
  /// **'Enter the full meeting address'**
  String get enpQuoteMeetingAddressShort;

  /// Send quote form — label of the rate-or-reason field on each notarization fee. Same words as the web.
  ///
  /// In en, this message translates to:
  /// **'Rate or reason'**
  String get enpQuoteFeeRemarksLabel;

  /// Send quote form — helper above the rate-or-reason field.
  ///
  /// In en, this message translates to:
  /// **'The notarial book records a rate or reason for every notarization fee. Choose one, or type your own.'**
  String get enpQuoteFeeRemarksHelp;

  /// Send quote form — error and send-blocker while a notarization line has no rate or reason. The server's own sentence.
  ///
  /// In en, this message translates to:
  /// **'Choose a rate or reason.'**
  String get enpQuoteFeeRemarksRequired;

  /// Send quote form — send-blocker on a hybrid session quoted with fewer than 3 signers (SHIP-17). The server's own sentence (hybridQuoteSignerError).
  ///
  /// In en, this message translates to:
  /// **'Hybrid sessions need at least 3 signers (the notary, the client, and at least one more). Add a witness or another principal, or use a remote or in-person session.'**
  String get enpQuoteHybridNeedsThree;

  /// ENP session documents panel — title of the plotting screen and label of the button that opens it.
  ///
  /// In en, this message translates to:
  /// **'Plot signature fields'**
  String get enpSessionDocsPlotFields;

  /// QSIGN — the in-person preparation card before the session is prepared: QSIGN's plotting page needs the appointment, which does not exist yet.
  ///
  /// In en, this message translates to:
  /// **'Place the signature fields on the Notario.PH website for now. Once the session is prepared you can place them here.'**
  String get enpIenPlotOnWeb;

  /// ENP session documents panel — title of the dialog asking whether the notary finished placing signature fields.
  ///
  /// In en, this message translates to:
  /// **'Confirm signature plotting'**
  String get enpSessionDocsConfirmPlotTitle;

  /// ENP session documents panel — body of the confirm-plotting dialog.
  ///
  /// In en, this message translates to:
  /// **'Did you finish placing the fields and choose Send or Send & Sign Later in the plotter? Confirming will make signing available to the assigned signers.'**
  String get enpSessionDocsConfirmPlotBody;

  /// ENP session documents panel — dialog button meaning plotting is not finished.
  ///
  /// In en, this message translates to:
  /// **'Not yet'**
  String get enpSessionDocsNotYet;

  /// ENP session documents panel — dialog button confirming the plotted document was sent.
  ///
  /// In en, this message translates to:
  /// **'Yes, I sent it'**
  String get enpSessionDocsYesSent;

  /// ENP session documents panel — heading of the bottom sheet listing the session's documents.
  ///
  /// In en, this message translates to:
  /// **'Session documents'**
  String get enpSessionDocsTitle;

  /// ENP session documents panel — tooltip of the button that closes the documents sheet.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get enpSessionDocsClose;

  /// ENP session documents panel — empty state when the session has no documents.
  ///
  /// In en, this message translates to:
  /// **'No session documents found.'**
  String get enpSessionDocsEmpty;

  /// ENP session documents panel — button that reloads the document list.
  ///
  /// In en, this message translates to:
  /// **'Refresh documents'**
  String get enpSessionDocsRefresh;

  /// ENP session documents panel — button that creates the signing project for a document.
  ///
  /// In en, this message translates to:
  /// **'Create signing project'**
  String get enpSessionDocsCreateProject;

  /// ENP session documents panel — button on a document card and heading of the sheet where signers are picked.
  ///
  /// In en, this message translates to:
  /// **'Assign signers'**
  String get enpSessionDocsAssignSigners;

  /// ENP session documents panel — button that opens the signing status view for a document.
  ///
  /// In en, this message translates to:
  /// **'Open signing status'**
  String get enpSessionDocsOpenStatus;

  /// ENP session documents panel — instructions under the assign-signers heading.
  ///
  /// In en, this message translates to:
  /// **'Select the principal first, then any witnesses. The notary is always included and signs last. Use the arrows to reorder signers with the same role.'**
  String get enpSessionDocsAssignHelp;

  /// Session documents — a signer who has signed, after their name and role. Web's word for the same state.
  ///
  /// In en, this message translates to:
  /// **'Signed'**
  String get enpSessionDocsTurnSigned;

  /// Session documents — the signer whose turn it is. Web's word for the same state.
  ///
  /// In en, this message translates to:
  /// **'Current'**
  String get enpSessionDocsTurnCurrent;

  /// Session documents — a signer whose turn has not come. Web's word (the phone said 'pending').
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get enpSessionDocsTurnWaiting;

  /// ENP session documents panel — validation hint shown until a principal and the notary are selected.
  ///
  /// In en, this message translates to:
  /// **'Select at least one principal and include the notary to continue.'**
  String get enpSessionDocsSelectRequired;

  /// ENP session documents panel — button that saves the chosen signers and their order.
  ///
  /// In en, this message translates to:
  /// **'Save signer assignments'**
  String get enpSessionDocsSaveAssignments;

  /// ENP session documents panel — one row in the chosen-signers list: signing order number then the person's name.
  ///
  /// In en, this message translates to:
  /// **'{position}. {name}'**
  String enpSessionDocsSignerPosition(int position, String name);

  /// ENP session documents panel — tooltip of the arrow that moves a signer earlier in the signing order.
  ///
  /// In en, this message translates to:
  /// **'Move earlier'**
  String get enpSessionDocsMoveEarlier;

  /// ENP session documents panel — tooltip of the arrow that moves a signer later in the signing order.
  ///
  /// In en, this message translates to:
  /// **'Move later'**
  String get enpSessionDocsMoveLater;

  /// PAL-111 — a 403 "Email verification required" from the server, mapped to FailureKind.emailUnconfirmed. The user can fix it themselves, so the words say how rather than sending them to support.
  ///
  /// In en, this message translates to:
  /// **'Confirm your email first'**
  String get shellErrorEmailTitle;

  /// PAL-111 — body of the email-not-confirmed failure.
  ///
  /// In en, this message translates to:
  /// **'This needs a confirmed email address. Enter the code we email you, then try again.'**
  String get shellErrorEmailBody;

  /// PAL-111 — Verify email screen, sign-up only: leaves the address unconfirmed and goes to a limited Home. Same state as choosing "I'm just exploring".
  ///
  /// In en, this message translates to:
  /// **'Verify later'**
  String get onbVerifyLater;

  /// PAL-111 — title of the card on a limited Home, shown while the account's email address is not confirmed.
  ///
  /// In en, this message translates to:
  /// **'Confirm your email'**
  String get homeConfirmEmailTitle;

  /// PAL-111 — body of the Home card for an account whose email is not confirmed.
  ///
  /// In en, this message translates to:
  /// **'Enter the code we email you to open your documents, messages and requests.'**
  String get homeConfirmEmailBody;

  /// PAL-111 — the action that opens the email code step. Used on the Home card, the Documents and Messages locked state and the Profile email row.
  ///
  /// In en, this message translates to:
  /// **'Confirm email'**
  String get homeConfirmEmailAction;

  /// PAL-111 — heading of the locked state shown on Documents and Messages while the email address is not confirmed.
  ///
  /// In en, this message translates to:
  /// **'Confirm your email first'**
  String get gateEmailTitle;

  /// PAL-111 — body of the Documents and Messages locked state.
  ///
  /// In en, this message translates to:
  /// **'These open once your email is confirmed. It takes a minute.'**
  String get gateEmailBody;

  /// ENP appointment detail screen (PAL-131): Not yet
  ///
  /// In en, this message translates to:
  /// **'Not yet'**
  String get enpDetailNotYet;

  /// ENP appointment detail screen (PAL-131): Not set
  ///
  /// In en, this message translates to:
  /// **'Not set'**
  String get enpDetailNotSet;

  /// ENP appointment detail screen (PAL-131): Awaiting review
  ///
  /// In en, this message translates to:
  /// **'Awaiting review'**
  String get enpDetailAwaitingReview;

  /// ENP appointment detail screen (PAL-131): Quote sent
  ///
  /// In en, this message translates to:
  /// **'Quote sent'**
  String get enpDetailQuoteSent;

  /// ENP appointment detail screen (PAL-131): Completed
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get enpDetailCompleted;

  /// ENP appointment detail screen (PAL-131): Scheduled
  ///
  /// In en, this message translates to:
  /// **'Scheduled'**
  String get enpDetailScheduled;

  /// ENP appointment detail screen (PAL-131): Approved
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get enpDetailApproved;

  /// ENP appointment detail screen (PAL-131): Quote declined
  ///
  /// In en, this message translates to:
  /// **'Quote declined'**
  String get enpDetailQuoteDeclined;

  /// ENP appointment detail screen (PAL-131): Approve this upload to review it exclusively, then send a quote.
  ///
  /// In en, this message translates to:
  /// **'Approve this upload to review it exclusively, then send a quote.'**
  String get enpDetailApproveThisUploadTo;

  /// ENP appointment detail screen (PAL-131): The ENP is reviewing this upload.
  ///
  /// In en, this message translates to:
  /// **'The ENP is reviewing this upload.'**
  String get enpDetailTheEnpIsReviewing;

  /// ENP appointment detail screen (PAL-131): Waiting for the client to review and pay.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the client to review and pay.'**
  String get enpDetailWaitingForTheClient;

  /// ENP appointment detail screen (PAL-131): The quote has been accepted.
  ///
  /// In en, this message translates to:
  /// **'The quote has been accepted.'**
  String get enpDetailTheQuoteHasBeen;

  /// ENP appointment detail screen (PAL-131): No further action is needed.
  ///
  /// In en, this message translates to:
  /// **'No further action is needed.'**
  String get enpDetailNoFurtherActionIs;

  /// ENP appointment detail screen (PAL-131): Quote ready
  ///
  /// In en, this message translates to:
  /// **'Quote ready'**
  String get enpDetailQuoteReady;

  /// ENP appointment detail screen (PAL-131): … is ready for review.
  ///
  /// In en, this message translates to:
  /// **'{quoteTotalPhp} is ready for review.'**
  String enpDetailIsReadyForReview(Object quoteTotalPhp);

  /// ENP appointment detail screen (PAL-131): Review the quote.
  ///
  /// In en, this message translates to:
  /// **'Review the quote.'**
  String get enpDetailReviewTheQuote;

  /// ENP appointment detail screen (PAL-131): Review the notary quote.
  ///
  /// In en, this message translates to:
  /// **'Review the notary quote.'**
  String get enpDetailReviewTheNotaryQuote;

  /// ENP appointment detail screen (PAL-131): Appointment confirmed
  ///
  /// In en, this message translates to:
  /// **'Appointment confirmed'**
  String get enpDetailAppointmentConfirmed;

  /// ENP appointment detail screen (PAL-131): Your appointment is confirmed.
  ///
  /// In en, this message translates to:
  /// **'Your appointment is confirmed.'**
  String get enpDetailYourAppointmentIsConfirmed;

  /// ENP appointment detail screen (PAL-131): Session in progress
  ///
  /// In en, this message translates to:
  /// **'Session in progress'**
  String get enpDetailSessionInProgress;

  /// ENP appointment detail screen (PAL-131): Return to the lobby when the meeting is active.
  ///
  /// In en, this message translates to:
  /// **'Return to the lobby when the meeting is active.'**
  String get enpDetailReturnToTheLobby;

  /// ENP appointment detail screen (PAL-131): Appointment complete
  ///
  /// In en, this message translates to:
  /// **'Appointment complete'**
  String get enpDetailAppointmentComplete;

  /// ENP appointment detail screen (PAL-131): Receipts and completed payment details are available here.
  ///
  /// In en, this message translates to:
  /// **'Receipts and completed payment details are available here.'**
  String get enpDetailReceiptsAndCompletedPayment;

  /// ENP appointment detail screen (PAL-131): Appointment cancelled
  ///
  /// In en, this message translates to:
  /// **'Appointment cancelled'**
  String get enpDetailAppointmentCancelled;

  /// ENP appointment detail screen (PAL-131): This appointment is no longer active.
  ///
  /// In en, this message translates to:
  /// **'This appointment is no longer active.'**
  String get enpDetailThisAppointmentIsNo;

  /// ENP appointment detail screen (PAL-131): Request declined
  ///
  /// In en, this message translates to:
  /// **'Request declined'**
  String get enpDetailRequestDeclined;

  /// ENP appointment detail screen (PAL-131): The lawyer declined this consultation request.
  ///
  /// In en, this message translates to:
  /// **'The lawyer declined this consultation request.'**
  String get enpDetailTheLawyerDeclinedThis;

  /// ENP appointment detail screen (PAL-131): The notary declined this appointment request.
  ///
  /// In en, this message translates to:
  /// **'The notary declined this appointment request.'**
  String get enpDetailTheNotaryDeclinedThis;

  /// ENP appointment detail screen (PAL-131): Waiting for lawyer review
  ///
  /// In en, this message translates to:
  /// **'Waiting for lawyer review'**
  String get enpDetailWaitingForLawyerReview;

  /// ENP appointment detail screen (PAL-131): Your lawyer will review the consultation and send the next step.
  ///
  /// In en, this message translates to:
  /// **'Your lawyer will review the consultation and send the next step.'**
  String get enpDetailYourLawyerWillReview;

  /// ENP appointment detail screen (PAL-131): Waiting for notary review
  ///
  /// In en, this message translates to:
  /// **'Waiting for notary review'**
  String get enpDetailWaitingForNotaryReview;

  /// ENP appointment detail screen (PAL-131): Your notary will review the appointment and send the next step.
  ///
  /// In en, this message translates to:
  /// **'Your notary will review the appointment and send the next step.'**
  String get enpDetailYourNotaryWillReview;

  /// ENP appointment detail screen (PAL-131): Request received
  ///
  /// In en, this message translates to:
  /// **'Request received'**
  String get enpDetailRequestReceived;

  /// ENP appointment detail screen (PAL-131): Upload received
  ///
  /// In en, this message translates to:
  /// **'Upload received'**
  String get enpDetailUploadReceived;

  /// ENP appointment detail screen (PAL-131): Waiting for the lawyer to issue a quote.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the lawyer to issue a quote.'**
  String get enpDetailWaitingForTheLawyer;

  /// ENP appointment detail screen (PAL-131): Waiting for the ENP to issue a quote.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the ENP to issue a quote.'**
  String get enpDetailWaitingForTheEnp;

  /// ENP appointment detail screen (PAL-131): Waiting for the client to accept and pay the quote.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the client to accept and pay the quote.'**
  String get enpDetailWaitingForTheClient2;

  /// ENP appointment detail screen (PAL-131): Waiting for the principal to accept and pay the quote.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the principal to accept and pay the quote.'**
  String get enpDetailWaitingForThePrincipal;

  /// ENP appointment detail screen (PAL-131): Consultation room opened.
  ///
  /// In en, this message translates to:
  /// **'Consultation room opened.'**
  String get enpDetailConsultationRoomOpened;

  /// ENP appointment detail screen (PAL-131): Remote online notarization room opened.
  ///
  /// In en, this message translates to:
  /// **'Remote online notarization room opened.'**
  String get enpDetailRemoteOnlineNotarizationRoom;

  /// ENP appointment detail screen (PAL-131): Waiting for the lawyer to open the room.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the lawyer to open the room.'**
  String get enpDetailWaitingForTheLawyer2;

  /// ENP appointment detail screen (PAL-131): Waiting for the ENP to open the room.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the ENP to open the room.'**
  String get enpDetailWaitingForTheEnp2;

  /// ENP appointment detail screen (PAL-131): Approve the request, then send a quote.
  ///
  /// In en, this message translates to:
  /// **'Approve the request, then send a quote.'**
  String get enpDetailApproveTheRequestThen;

  /// ENP appointment detail screen (PAL-131): Approve the upload, then send a quote.
  ///
  /// In en, this message translates to:
  /// **'Approve the upload, then send a quote.'**
  String get enpDetailApproveTheUploadThen;

  /// ENP appointment detail screen (PAL-131): Send the quote to the client.
  ///
  /// In en, this message translates to:
  /// **'Send the quote to the client.'**
  String get enpDetailSendTheQuoteTo;

  /// ENP appointment detail screen (PAL-131): Send the quote to the principal.
  ///
  /// In en, this message translates to:
  /// **'Send the quote to the principal.'**
  String get enpDetailSendTheQuoteTo2;

  /// ENP appointment detail screen (PAL-131): Wait for the lawyer to send a quote.
  ///
  /// In en, this message translates to:
  /// **'Wait for the lawyer to send a quote.'**
  String get enpDetailWaitForTheLawyer;

  /// ENP appointment detail screen (PAL-131): Wait for the ENP to send a quote.
  ///
  /// In en, this message translates to:
  /// **'Wait for the ENP to send a quote.'**
  String get enpDetailWaitForTheEnp;

  /// ENP appointment detail screen (PAL-131): Wait for the client to pay.
  ///
  /// In en, this message translates to:
  /// **'Wait for the client to pay.'**
  String get enpDetailWaitForTheClient;

  /// ENP appointment detail screen (PAL-131): Wait for the principal to pay.
  ///
  /// In en, this message translates to:
  /// **'Wait for the principal to pay.'**
  String get enpDetailWaitForThePrincipal;

  /// ENP appointment detail screen (PAL-131): Join the consultation.
  ///
  /// In en, this message translates to:
  /// **'Join the consultation.'**
  String get enpDetailJoinTheConsultation;

  /// ENP appointment detail screen (PAL-131): Join the live notarial session.
  ///
  /// In en, this message translates to:
  /// **'Join the live notarial session.'**
  String get enpDetailJoinTheLiveNotarial;

  /// ENP appointment detail screen (PAL-131): Start the consultation.
  ///
  /// In en, this message translates to:
  /// **'Start the consultation.'**
  String get enpDetailStartTheConsultation;

  /// ENP appointment detail screen (PAL-131): Start the live notarial session.
  ///
  /// In en, this message translates to:
  /// **'Start the live notarial session.'**
  String get enpDetailStartTheLiveNotarial;

  /// ENP appointment detail screen (PAL-131): No further action is available.
  ///
  /// In en, this message translates to:
  /// **'No further action is available.'**
  String get enpDetailNoFurtherActionIs2;

  /// ENP appointment detail screen (PAL-131): Wait for the appointment to become available.
  ///
  /// In en, this message translates to:
  /// **'Wait for the appointment to become available.'**
  String get enpDetailWaitForTheAppointment;

  /// ENP appointment detail screen (PAL-131): Open the IEN session.
  ///
  /// In en, this message translates to:
  /// **'Open the IEN session.'**
  String get enpDetailOpenTheIenSession;

  /// ENP appointment detail screen (PAL-131): Your commission is not active. Notarial actions are unavailable.
  ///
  /// In en, this message translates to:
  /// **'Your commission is not active. Notarial actions are unavailable.'**
  String get enpDetailYourCommissionIsNot;

  /// ENP appointment detail screen (PAL-131): Verify identity on Profile to join
  ///
  /// In en, this message translates to:
  /// **'Verify identity on Profile to join'**
  String get enpDetailVerifyIdentityOnProfile;

  /// ENP appointment detail screen (PAL-131): Client
  ///
  /// In en, this message translates to:
  /// **'Client'**
  String get enpDetailClient;

  /// ENP appointment detail screen (PAL-131): Witness
  ///
  /// In en, this message translates to:
  /// **'Witness'**
  String get enpDetailWitness;

  /// ENP appointment detail screen (PAL-131): Credible witness
  ///
  /// In en, this message translates to:
  /// **'Credible witness'**
  String get enpDetailCredibleWitness;

  /// ENP appointment detail screen (PAL-131): Schedule
  ///
  /// In en, this message translates to:
  /// **'Schedule'**
  String get enpDetailSchedule;

  /// ENP appointment detail screen (PAL-131): Status
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get enpDetailStatus;

  /// ENP appointment detail screen (PAL-131): Request details
  ///
  /// In en, this message translates to:
  /// **'Request details'**
  String get enpDetailRequestDetails;

  /// ENP appointment detail screen (PAL-131): Upload details
  ///
  /// In en, this message translates to:
  /// **'Upload details'**
  String get enpDetailUploadDetails;

  /// ENP appointment detail screen (PAL-131): Lawyer
  ///
  /// In en, this message translates to:
  /// **'Lawyer'**
  String get enpDetailLawyer;

  /// ENP appointment detail screen (PAL-131): Not assigned
  ///
  /// In en, this message translates to:
  /// **'Not assigned'**
  String get enpDetailNotAssigned;

  /// ENP appointment detail screen (PAL-131): Quote
  ///
  /// In en, this message translates to:
  /// **'Quote'**
  String get enpDetailQuote;

  /// ENP appointment detail screen (PAL-131): Not quoted yet
  ///
  /// In en, this message translates to:
  /// **'Not quoted yet'**
  String get enpDetailNotQuotedYet;

  /// ENP appointment detail screen (PAL-131): Documents
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get enpDetailDocuments;

  /// ENP appointment detail screen (PAL-131): Duration
  ///
  /// In en, this message translates to:
  /// **'Duration'**
  String get enpDetailDuration;

  /// ENP appointment detail screen (PAL-131): Recording
  ///
  /// In en, this message translates to:
  /// **'Recording'**
  String get enpDetailRecording;

  /// ENP appointment detail screen (PAL-131): Yes — client and ENP
  ///
  /// In en, this message translates to:
  /// **'Yes — client and ENP'**
  String get enpDetailYesClientAndEnp;

  /// ENP appointment detail screen (PAL-131): Yes — client only
  ///
  /// In en, this message translates to:
  /// **'Yes — client only'**
  String get enpDetailYesClientOnly;

  /// ENP appointment detail screen (PAL-131): Yes — ENP only
  ///
  /// In en, this message translates to:
  /// **'Yes — ENP only'**
  String get enpDetailYesEnpOnly;

  /// ENP appointment detail screen (PAL-131): No
  ///
  /// In en, this message translates to:
  /// **'No'**
  String get enpDetailNo;

  /// ENP appointment detail screen (PAL-131): Timeline history
  ///
  /// In en, this message translates to:
  /// **'Timeline history'**
  String get enpDetailTimelineHistory;

  /// ENP appointment detail screen (PAL-131): In progress
  ///
  /// In en, this message translates to:
  /// **'In progress'**
  String get enpDetailInProgress;

  /// ENP appointment detail screen (PAL-131): Pending
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get enpDetailPending;

  /// ENP appointment detail screen (PAL-131): Every step of this consultation, in order.
  ///
  /// In en, this message translates to:
  /// **'Every step of this consultation, in order.'**
  String get enpDetailEveryStepOfThis;

  /// ENP appointment detail screen (PAL-131): Every step of this notarization, in order.
  ///
  /// In en, this message translates to:
  /// **'Every step of this notarization, in order.'**
  String get enpDetailEveryStepOfThis2;

  /// ENP appointment detail screen (PAL-131): Quote notes
  ///
  /// In en, this message translates to:
  /// **'Quote notes'**
  String get enpDetailQuoteNotes;

  /// ENP appointment detail screen (PAL-131): Notary
  ///
  /// In en, this message translates to:
  /// **'Notary'**
  String get enpDetailNotary;

  /// ENP appointment detail screen (PAL-131): Session
  ///
  /// In en, this message translates to:
  /// **'Session'**
  String get enpDetailSession;

  /// ENP appointment detail screen (PAL-131): Service
  ///
  /// In en, this message translates to:
  /// **'Service'**
  String get enpDetailService;

  /// ENP appointment detail screen (PAL-131): Consultation
  ///
  /// In en, this message translates to:
  /// **'Consultation'**
  String get enpDetailConsultation;

  /// ENP appointment detail screen (PAL-131): Notarization
  ///
  /// In en, this message translates to:
  /// **'Notarization'**
  String get enpDetailNotarization;

  /// ENP appointment detail screen (PAL-131): Acknowledgment
  ///
  /// In en, this message translates to:
  /// **'Acknowledgment'**
  String get enpDetailAcknowledgment;

  /// ENP appointment detail screen (PAL-131): Jurat
  ///
  /// In en, this message translates to:
  /// **'Jurat'**
  String get enpDetailJurat;

  /// ENP appointment detail screen (PAL-131): Copy Certification
  ///
  /// In en, this message translates to:
  /// **'Copy Certification'**
  String get enpDetailCopyCertification;

  /// ENP appointment detail screen (PAL-131): Signature Witnessing
  ///
  /// In en, this message translates to:
  /// **'Signature Witnessing'**
  String get enpDetailSignatureWitnessing;

  /// ENP appointment detail screen (PAL-131): Payment and changes
  ///
  /// In en, this message translates to:
  /// **'Payment and changes'**
  String get enpDetailPaymentAndChanges;

  /// ENP appointment detail screen (PAL-131): Refund status: …
  ///
  /// In en, this message translates to:
  /// **'Refund status: {text}'**
  String enpDetailRefundStatus(Object text);

  /// ENP appointment detail screen (PAL-131): Current payment, receipt, and lawyer change status.
  ///
  /// In en, this message translates to:
  /// **'Current payment, receipt, and lawyer change status.'**
  String get enpDetailCurrentPaymentReceiptAnd;

  /// ENP appointment detail screen (PAL-131): Current payment, receipt, and notary change status.
  ///
  /// In en, this message translates to:
  /// **'Current payment, receipt, and notary change status.'**
  String get enpDetailCurrentPaymentReceiptAnd2;

  /// ENP appointment detail screen (PAL-131): Proposed meeting
  ///
  /// In en, this message translates to:
  /// **'Proposed meeting'**
  String get enpDetailProposedMeeting;

  /// ENP appointment detail screen (PAL-131): Quoted total
  ///
  /// In en, this message translates to:
  /// **'Quoted total'**
  String get enpDetailQuotedTotal;

  /// ENP appointment detail screen (PAL-131): Notes
  ///
  /// In en, this message translates to:
  /// **'Notes'**
  String get enpDetailNotes;

  /// ENP appointment detail screen (PAL-131): Lawyer's fee
  ///
  /// In en, this message translates to:
  /// **'Lawyer\'s fee'**
  String get enpDetailLawyerSFee;

  /// ENP appointment detail screen (PAL-131): Notarial fee
  ///
  /// In en, this message translates to:
  /// **'Notarial fee'**
  String get enpDetailNotarialFee;

  /// ENP appointment detail screen (PAL-131): Session Qredits
  ///
  /// In en, this message translates to:
  /// **'Session Qredits'**
  String get enpDetailSessionQredits;

  /// ENP appointment detail screen (PAL-131): Convenience fee
  ///
  /// In en, this message translates to:
  /// **'Convenience fee'**
  String get enpDetailConvenienceFee;

  /// ENP appointment detail screen (PAL-131): Processing fee
  ///
  /// In en, this message translates to:
  /// **'Processing fee'**
  String get enpDetailProcessingFee;

  /// ENP appointment detail screen (PAL-131): Total
  ///
  /// In en, this message translates to:
  /// **'Total'**
  String get enpDetailTotal;

  /// ENP appointment detail screen (PAL-131): Payment status
  ///
  /// In en, this message translates to:
  /// **'Payment status'**
  String get enpDetailPaymentStatus;

  /// ENP appointment detail screen (PAL-131): Paid
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get enpDetailPaid;

  /// ENP appointment detail screen (PAL-131): Payment method
  ///
  /// In en, this message translates to:
  /// **'Payment method'**
  String get enpDetailPaymentMethod;

  /// ENP appointment detail screen (PAL-131): Reference number
  ///
  /// In en, this message translates to:
  /// **'Reference number'**
  String get enpDetailReferenceNumber;

  /// ENP appointment detail screen (PAL-131): Enter a valid email
  ///
  /// In en, this message translates to:
  /// **'Enter a valid email'**
  String get enpDetailEnterAValidEmail;

  /// ENP appointment detail screen (PAL-131): Invite email sent.
  ///
  /// In en, this message translates to:
  /// **'Invite email sent.'**
  String get enpDetailInviteEmailSent;

  /// ENP appointment detail screen (PAL-131): Invite link copied.
  ///
  /// In en, this message translates to:
  /// **'Invite link copied.'**
  String get enpDetailInviteLinkCopied;

  /// ENP appointment detail screen (PAL-131): Client (principal)
  ///
  /// In en, this message translates to:
  /// **'Client (principal)'**
  String get enpDetailClientPrincipal;

  /// ENP appointment detail screen (PAL-131): Waiting for ENP assignment
  ///
  /// In en, this message translates to:
  /// **'Waiting for ENP assignment'**
  String get enpDetailWaitingForEnpAssignment;

  /// ENP appointment detail screen (PAL-131): Shared pool — waiting for a lawyer to approve
  ///
  /// In en, this message translates to:
  /// **'Shared pool — waiting for a lawyer to approve'**
  String get enpDetailSharedPoolWaitingFor;

  /// ENP appointment detail screen (PAL-131): Shared pool — waiting for a notary to approve
  ///
  /// In en, this message translates to:
  /// **'Shared pool — waiting for a notary to approve'**
  String get enpDetailSharedPoolWaitingFor2;

  /// ENP dashboard screen (PAL-131): Review your Qredit balance and activity statistics. Check certificatio
  ///
  /// In en, this message translates to:
  /// **'Review your Qredit balance and activity statistics. Check certification, KYC, and your Supreme Court commission under Account status. Complete any missing notarial credentials, then use Notarization services to manage appointments and IEN sessions.'**
  String get enpDashReviewYourQreditBalance;

  /// ENP dashboard screen (PAL-131): Welcome back
  ///
  /// In en, this message translates to:
  /// **'Welcome back'**
  String get enpDashWelcomeBack;

  /// ENP dashboard screen (PAL-131): Welcome back, Atty $name
  ///
  /// In en, this message translates to:
  /// **'Welcome back, Atty {name}'**
  String enpDashWelcomeBackAttyName(Object name);

  /// ENP dashboard screen (PAL-131): Certification, KYC, Supreme Court commission status, and shortcuts to
  ///
  /// In en, this message translates to:
  /// **'Certification, KYC, Supreme Court commission status, and shortcuts to appointments and IEN sessions.'**
  String get enpDashCertificationKycSupremeCourt;

  /// ENP dashboard screen (PAL-131): Dashboard
  ///
  /// In en, this message translates to:
  /// **'Dashboard'**
  String get enpDashDashboard;

  /// ENP dashboard screen (PAL-131): Blocked
  ///
  /// In en, this message translates to:
  /// **'Blocked'**
  String get enpDashBlocked;

  /// ENP dashboard screen (PAL-131): …-day notice
  ///
  /// In en, this message translates to:
  /// **'{warningTier}-day notice'**
  String enpDashDayNotice(Object warningTier);

  /// ENP dashboard screen (PAL-131): Pending
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get enpDashPending;

  /// ENP dashboard screen (PAL-131): Active
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get enpDashActive;

  /// ENP dashboard screen (PAL-131): Complete certification first
  ///
  /// In en, this message translates to:
  /// **'Complete certification first'**
  String get enpDashCompleteCertificationFirst;

  /// ENP dashboard screen (PAL-131): Commission expires in … days — renew before expiry
  ///
  /// In en, this message translates to:
  /// **'Commission expires in {daysRemaining} days — renew before expiry'**
  String enpDashCommissionExpiresInDays(Object daysRemaining);

  /// ENP dashboard screen (PAL-131): Awaiting SC activation
  ///
  /// In en, this message translates to:
  /// **'Awaiting SC activation'**
  String get enpDashAwaitingScActivation;

  /// ENP dashboard screen (PAL-131): Commission on file with the Supreme Court
  ///
  /// In en, this message translates to:
  /// **'Commission on file with the Supreme Court'**
  String get enpDashCommissionOnFileWith;

  /// ENP dashboard screen (PAL-131): Certified — use View to load PDF from QLearn
  ///
  /// In en, this message translates to:
  /// **'Certified — use View to load PDF from QLearn'**
  String get enpDashCertifiedUseViewTo;

  /// ENP dashboard screen (PAL-131): Not issued by QLearn yet
  ///
  /// In en, this message translates to:
  /// **'Not issued by QLearn yet'**
  String get enpDashNotIssuedByQlearn;

  /// ENP dashboard screen (PAL-131): Upcoming Maintenance Windows
  ///
  /// In en, this message translates to:
  /// **'Upcoming Maintenance Windows'**
  String get enpDashUpcomingMaintenanceWindows;

  /// ENP dashboard screen (PAL-131): Activity statistics
  ///
  /// In en, this message translates to:
  /// **'Activity statistics'**
  String get enpDashActivityStatistics;

  /// ENP dashboard screen (PAL-131): Total appointments
  ///
  /// In en, this message translates to:
  /// **'Total appointments'**
  String get enpDashTotalAppointments;

  /// ENP dashboard screen (PAL-131): All appointment requests
  ///
  /// In en, this message translates to:
  /// **'All appointment requests'**
  String get enpDashAllAppointmentRequests;

  /// ENP dashboard screen (PAL-131): Active sessions
  ///
  /// In en, this message translates to:
  /// **'Active sessions'**
  String get enpDashActiveSessions;

  /// ENP dashboard screen (PAL-131): Confirmed or currently in session
  ///
  /// In en, this message translates to:
  /// **'Confirmed or currently in session'**
  String get enpDashConfirmedOrCurrentlyIn;

  /// ENP dashboard screen (PAL-131): Total earnings
  ///
  /// In en, this message translates to:
  /// **'Total earnings'**
  String get enpDashTotalEarnings;

  /// ENP dashboard screen (PAL-131): Quoted earnings from loaded appointments
  ///
  /// In en, this message translates to:
  /// **'Quoted earnings from loaded appointments'**
  String get enpDashQuotedEarningsFromLoaded;

  /// ENP dashboard screen (PAL-131): Upcoming sessions
  ///
  /// In en, this message translates to:
  /// **'Upcoming sessions'**
  String get enpDashUpcomingSessions;

  /// ENP dashboard screen (PAL-131): Upcoming active requests
  ///
  /// In en, this message translates to:
  /// **'Upcoming active requests'**
  String get enpDashUpcomingActiveRequests;

  /// ENP dashboard screen (PAL-131): Document type overview
  ///
  /// In en, this message translates to:
  /// **'Document type overview'**
  String get enpDashDocumentTypeOverview;

  /// ENP dashboard screen (PAL-131): Monthly earnings
  ///
  /// In en, this message translates to:
  /// **'Monthly earnings'**
  String get enpDashMonthlyEarnings;

  /// ENP dashboard screen (PAL-131): No upcoming sessions
  ///
  /// In en, this message translates to:
  /// **'No upcoming sessions'**
  String get enpDashNoUpcomingSessions;

  /// ENP dashboard screen (PAL-131): Account status
  ///
  /// In en, this message translates to:
  /// **'Account status'**
  String get enpDashAccountStatus;

  /// ENP dashboard screen (PAL-131): Certification
  ///
  /// In en, this message translates to:
  /// **'Certification'**
  String get enpDashCertification;

  /// ENP dashboard screen (PAL-131): ENP Certified
  ///
  /// In en, this message translates to:
  /// **'ENP Certified'**
  String get enpDashEnpCertified;

  /// ENP dashboard screen (PAL-131): Exam passed
  ///
  /// In en, this message translates to:
  /// **'Exam passed'**
  String get enpDashExamPassed;

  /// ENP dashboard screen (PAL-131): Not certified
  ///
  /// In en, this message translates to:
  /// **'Not certified'**
  String get enpDashNotCertified;

  /// ENP dashboard screen (PAL-131): Finalize certificate
  ///
  /// In en, this message translates to:
  /// **'Finalize certificate'**
  String get enpDashFinalizeCertificate;

  /// ENP dashboard screen (PAL-131): Complete certification
  ///
  /// In en, this message translates to:
  /// **'Complete certification'**
  String get enpDashCompleteCertification;

  /// ENP dashboard screen (PAL-131): Onboarding
  ///
  /// In en, this message translates to:
  /// **'Onboarding'**
  String get enpDashOnboarding;

  /// ENP dashboard screen (PAL-131): Complete
  ///
  /// In en, this message translates to:
  /// **'Complete'**
  String get enpDashComplete;

  /// ENP dashboard screen (PAL-131): Get started
  ///
  /// In en, this message translates to:
  /// **'Get started'**
  String get enpDashGetStarted;

  /// ENP dashboard screen (PAL-131): Client profile
  ///
  /// In en, this message translates to:
  /// **'Client profile'**
  String get enpDashClientProfile;

  /// ENP dashboard screen (PAL-131): In progress
  ///
  /// In en, this message translates to:
  /// **'In progress'**
  String get enpDashInProgress;

  /// ENP dashboard screen (PAL-131): All steps complete
  ///
  /// In en, this message translates to:
  /// **'All steps complete'**
  String get enpDashAllStepsComplete;

  /// ENP dashboard screen (PAL-131): Account setup
  ///
  /// In en, this message translates to:
  /// **'Account setup'**
  String get enpDashAccountSetup;

  /// ENP dashboard screen (PAL-131): Optional organization details
  ///
  /// In en, this message translates to:
  /// **'Optional organization details'**
  String get enpDashOptionalOrganizationDetails;

  /// ENP dashboard screen (PAL-131): Finish remaining onboarding steps
  ///
  /// In en, this message translates to:
  /// **'Finish remaining onboarding steps'**
  String get enpDashFinishRemainingOnboardingSteps;

  /// ENP dashboard screen (PAL-131): Account role
  ///
  /// In en, this message translates to:
  /// **'Account role'**
  String get enpDashAccountRole;

  /// ENP dashboard screen (PAL-131): Lawyer
  ///
  /// In en, this message translates to:
  /// **'Lawyer'**
  String get enpDashLawyer;

  /// ENP dashboard screen (PAL-131): Client
  ///
  /// In en, this message translates to:
  /// **'Client'**
  String get enpDashClient;

  /// ENP dashboard screen (PAL-131): Platform access level
  ///
  /// In en, this message translates to:
  /// **'Platform access level'**
  String get enpDashPlatformAccessLevel;

  /// ENP dashboard screen (PAL-131): Member of …
  ///
  /// In en, this message translates to:
  /// **'Member of {subOrgName}'**
  String enpDashMemberOf(Object subOrgName);

  /// ENP dashboard screen (PAL-131): KYC status
  ///
  /// In en, this message translates to:
  /// **'KYC status'**
  String get enpDashKycStatus;

  /// ENP dashboard screen (PAL-131): Verified
  ///
  /// In en, this message translates to:
  /// **'Verified'**
  String get enpDashVerified;

  /// ENP dashboard screen (PAL-131): Not done
  ///
  /// In en, this message translates to:
  /// **'Not done'**
  String get enpDashNotDone;

  /// ENP dashboard screen (PAL-131): KYC complete
  ///
  /// In en, this message translates to:
  /// **'KYC complete'**
  String get enpDashKycComplete;

  /// ENP dashboard screen (PAL-131): Verification under review
  ///
  /// In en, this message translates to:
  /// **'Verification under review'**
  String get enpDashVerificationUnderReview;

  /// ENP dashboard screen (PAL-131): Complete KYC verification
  ///
  /// In en, this message translates to:
  /// **'Complete KYC verification'**
  String get enpDashCompleteKycVerification;

  /// ENP dashboard screen (PAL-131): SC Commission
  ///
  /// In en, this message translates to:
  /// **'SC Commission'**
  String get enpDashScCommission;

  /// ENP dashboard screen (PAL-131): ENP Profile already set up
  ///
  /// In en, this message translates to:
  /// **'ENP Profile already set up'**
  String get enpDashEnpProfileAlreadySet;

  /// ENP dashboard screen (PAL-131): Complete your ENP Profile for SC sync
  ///
  /// In en, this message translates to:
  /// **'Complete your ENP Profile for SC sync'**
  String get enpDashCompleteYourEnpProfile;

  /// ENP dashboard screen (PAL-131): Your notarial credentials are on file and ready for Supreme Court sync
  ///
  /// In en, this message translates to:
  /// **'Your notarial credentials are on file and ready for Supreme Court sync of notarial acts.'**
  String get enpDashYourNotarialCredentialsAre;

  /// ENP dashboard screen (PAL-131): Complete these fields for your electronic notarial seal on signed docu
  ///
  /// In en, this message translates to:
  /// **'Complete these fields for your electronic notarial seal on signed documents and for Supreme Court eNotarization registry sync.'**
  String get enpDashCompleteTheseFieldsFor;

  /// ENP dashboard screen (PAL-131): Electronic Notarial Commission
  ///
  /// In en, this message translates to:
  /// **'Electronic Notarial Commission'**
  String get enpDashElectronicNotarialCommission;

  /// ENP dashboard screen (PAL-131): Submit your personal qualifications, supporting documents, and underta
  ///
  /// In en, this message translates to:
  /// **'Submit your personal qualifications, supporting documents, and undertakings to the Electronic Notary Administrator (ENA) for commission processing.'**
  String get enpDashSubmitYourPersonalQualifications;

  /// ENP dashboard screen (PAL-131): Your NotarioPH ENP Certificate
  ///
  /// In en, this message translates to:
  /// **'Your NotarioPH ENP Certificate'**
  String get enpDashYourNotariophEnpCertificate;

  /// ENP dashboard screen (PAL-131): Your Certificate
  ///
  /// In en, this message translates to:
  /// **'Your Certificate'**
  String get enpDashYourCertificate;

  /// ENP dashboard screen (PAL-131): QLearn metadata unavailable — try View or Refresh
  ///
  /// In en, this message translates to:
  /// **'QLearn metadata unavailable — try View or Refresh'**
  String get enpDashQlearnMetadataUnavailableTry;

  /// ENP dashboard screen (PAL-131): Click View to load the PDF from QLearn, or Refresh to sync metadata.
  ///
  /// In en, this message translates to:
  /// **'Click View to load the PDF from QLearn, or Refresh to sync metadata.'**
  String get enpDashClickViewToLoad;

  /// ENP dashboard screen (PAL-131): Refreshing
  ///
  /// In en, this message translates to:
  /// **'Refreshing'**
  String get enpDashRefreshing;

  /// ENP dashboard screen (PAL-131): Refresh
  ///
  /// In en, this message translates to:
  /// **'Refresh'**
  String get enpDashRefresh;

  /// ENP dashboard screen (PAL-131): Identity verification
  ///
  /// In en, this message translates to:
  /// **'Identity verification'**
  String get enpDashIdentityVerification;

  /// ENP dashboard screen (PAL-131): Under review
  ///
  /// In en, this message translates to:
  /// **'Under review'**
  String get enpDashUnderReview;

  /// ENP dashboard screen (PAL-131): Declined
  ///
  /// In en, this message translates to:
  /// **'Declined'**
  String get enpDashDeclined;

  /// ENP dashboard screen (PAL-131): Expired
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get enpDashExpired;

  /// ENP dashboard screen (PAL-131): Not verified
  ///
  /// In en, this message translates to:
  /// **'Not verified'**
  String get enpDashNotVerified;

  /// ENP dashboard screen (PAL-131): This identity is already registered to another NotarioPH account. Each
  ///
  /// In en, this message translates to:
  /// **'This identity is already registered to another NotarioPH account. Each person can verify only one account. You can try again, or contact support if you believe this is a mistake.'**
  String get enpDashThisIdentityIsAlready;

  /// ENP dashboard screen (PAL-131): Your identity is verified. You can perform electronic notarization and
  ///
  /// In en, this message translates to:
  /// **'Your identity is verified. You can perform electronic notarization and manage your ENP practice on NotarioPH.'**
  String get enpDashYourIdentityIsVerified;

  /// ENP dashboard screen (PAL-131): Complete liveness check and upload a valid government ID to unlock not
  ///
  /// In en, this message translates to:
  /// **'Complete liveness check and upload a valid government ID to unlock notarization and registry features.'**
  String get enpDashCompleteLivenessCheckAnd;

  /// ENP dashboard screen (PAL-131): Reference: …
  ///
  /// In en, this message translates to:
  /// **'Reference: {identityBlockedReference}'**
  String enpDashReference(Object identityBlockedReference);

  /// ENP dashboard screen (PAL-131): Liveness check
  ///
  /// In en, this message translates to:
  /// **'Liveness check'**
  String get enpDashLivenessCheck;

  /// ENP dashboard screen (PAL-131): Government ID upload
  ///
  /// In en, this message translates to:
  /// **'Government ID upload'**
  String get enpDashGovernmentIdUpload;

  /// ENP dashboard screen (PAL-131): Notarization services
  ///
  /// In en, this message translates to:
  /// **'Notarization services'**
  String get enpDashNotarizationServices;

  /// ENP dashboard screen (PAL-131): Manage appointments
  ///
  /// In en, this message translates to:
  /// **'Manage appointments'**
  String get enpDashManageAppointments;

  /// ENP dashboard screen (PAL-131): No pending requests
  ///
  /// In en, this message translates to:
  /// **'No pending requests'**
  String get enpDashNoPendingRequests;

  /// ENP dashboard screen (PAL-131): … pending requests
  ///
  /// In en, this message translates to:
  /// **'{pending} pending requests'**
  String enpDashPendingRequests(Object pending);

  /// ENP dashboard screen (PAL-131): IEN Session
  ///
  /// In en, this message translates to:
  /// **'IEN Session'**
  String get enpDashIenSession;

  /// ENP dashboard screen (PAL-131): Resume in-person electronic notarization sessions.
  ///
  /// In en, this message translates to:
  /// **'Resume in-person electronic notarization sessions.'**
  String get enpDashResumeInPersonElectronic;

  /// ENP dashboard screen (PAL-131): Document verifier
  ///
  /// In en, this message translates to:
  /// **'Document verifier'**
  String get enpDashDocumentVerifier;

  /// ENP dashboard screen (PAL-131): Confirm a notarized PDF is authentic.
  ///
  /// In en, this message translates to:
  /// **'Confirm a notarized PDF is authentic.'**
  String get enpDashConfirmANotarizedPdf;

  /// ENP dashboard screen (PAL-131): Outstanding debt: … Qredits — clear before starting a session.
  ///
  /// In en, this message translates to:
  /// **'Outstanding debt: {tokenDebt} Qredits — clear before starting a session.'**
  String enpDashOutstandingDebtQreditsClear(Object tokenDebt);

  /// ENP dashboard screen (PAL-131): … Qredits paid and waiting for approval — not spendable yet.
  ///
  /// In en, this message translates to:
  /// **'{pendingApprovalTokens} Qredits paid and waiting for approval — not spendable yet.'**
  String enpDashQreditsPaidAndWaiting(Object pendingApprovalTokens);

  /// ENP dashboard screen (PAL-131): … from cancelled bookings
  ///
  /// In en, this message translates to:
  /// **'{fromCancellationTokens} from cancelled bookings'**
  String enpDashFromCancelledBookings(Object fromCancellationTokens);

  /// ENP dashboard screen (PAL-131): Request Qredits
  ///
  /// In en, this message translates to:
  /// **'Request Qredits'**
  String get enpDashRequestQredits;

  /// ENP dashboard screen (PAL-131): Purchase Qredits
  ///
  /// In en, this message translates to:
  /// **'Purchase Qredits'**
  String get enpDashPurchaseQredits;

  /// ENP dashboard screen (PAL-131): Available soon
  ///
  /// In en, this message translates to:
  /// **'Available soon'**
  String get enpDashAvailableSoon;

  /// ENP dashboard screen (PAL-131): Submit requirements
  ///
  /// In en, this message translates to:
  /// **'Submit requirements'**
  String get enpDashSubmitRequirements;

  /// ENP dashboard screen (PAL-131): View hearing outcome
  ///
  /// In en, this message translates to:
  /// **'View hearing outcome'**
  String get enpDashViewHearingOutcome;

  /// ENP dashboard screen (PAL-131): Open hearing lobby
  ///
  /// In en, this message translates to:
  /// **'Open hearing lobby'**
  String get enpDashOpenHearingLobby2;

  /// ENP dashboard screen (PAL-131): Review application
  ///
  /// In en, this message translates to:
  /// **'Review application'**
  String get enpDashReviewApplication;

  /// ENP dashboard screen (PAL-131): View submitted requirements
  ///
  /// In en, this message translates to:
  /// **'View submitted requirements'**
  String get enpDashViewSubmittedRequirements;

  /// ENP dashboard screen (PAL-131): Commission summary hearing
  ///
  /// In en, this message translates to:
  /// **'Commission summary hearing'**
  String get enpDashCommissionSummaryHearing;

  /// ENP dashboard screen (PAL-131): Scheduled …
  ///
  /// In en, this message translates to:
  /// **'Scheduled {scheduledAt}'**
  String enpDashScheduled(Object scheduledAt);

  /// ENP appointments screen (PAL-131): This upload is no longer available for approval.
  ///
  /// In en, this message translates to:
  /// **'This upload is no longer available for approval.'**
  String get enpApptsThisUploadIsNo;

  /// ENP appointments screen (PAL-131): You need more Qredits before approving this upload.
  ///
  /// In en, this message translates to:
  /// **'You need more Qredits before approving this upload.'**
  String get enpApptsYouNeedMoreQredits;

  /// ENP appointments screen (PAL-131): Upload approved. Send your quote next.
  ///
  /// In en, this message translates to:
  /// **'Upload approved. Send your quote next.'**
  String get enpApptsUploadApprovedSendYour;

  /// ENP appointments screen (PAL-131): Enter a reason
  ///
  /// In en, this message translates to:
  /// **'Enter a reason'**
  String get enpApptsEnterAReason;

  /// ENP appointments screen (PAL-131): Cancel this quote?
  ///
  /// In en, this message translates to:
  /// **'Cancel this quote?'**
  String get enpApptsCancelThisQuote;

  /// ENP appointments screen (PAL-131): Reject this request?
  ///
  /// In en, this message translates to:
  /// **'Reject this request?'**
  String get enpApptsRejectThisRequest;

  /// ENP appointments screen (PAL-131): Request released back to the pool.
  ///
  /// In en, this message translates to:
  /// **'Request released back to the pool.'**
  String get enpApptsRequestReleasedBackTo;

  /// ENP appointments screen (PAL-131): Document
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get enpApptsDocument;

  /// ENP appointments screen (PAL-131): Appointment confirmed.
  ///
  /// In en, this message translates to:
  /// **'Appointment confirmed.'**
  String get enpApptsAppointmentConfirmed;

  /// ENP appointments screen (PAL-131): Schedule conflict
  ///
  /// In en, this message translates to:
  /// **'Schedule conflict'**
  String get enpApptsScheduleConflict;

  /// ENP appointments screen (PAL-131): Client unresponsive
  ///
  /// In en, this message translates to:
  /// **'Client unresponsive'**
  String get enpApptsClientUnresponsive;

  /// ENP appointments screen (PAL-131): Incomplete documents
  ///
  /// In en, this message translates to:
  /// **'Incomplete documents'**
  String get enpApptsIncompleteDocuments;

  /// ENP appointments screen (PAL-131): Cannot notarize this instrument
  ///
  /// In en, this message translates to:
  /// **'Cannot notarize this instrument'**
  String get enpApptsCannotNotarizeThisInstrument;

  /// ENP appointments screen (PAL-131): Personal emergency
  ///
  /// In en, this message translates to:
  /// **'Personal emergency'**
  String get enpApptsPersonalEmergency;

  /// ENP appointments screen (PAL-131): Other
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get enpApptsOther;

  /// ENP appointments screen (PAL-131): Select a reason
  ///
  /// In en, this message translates to:
  /// **'Select a reason'**
  String get enpApptsSelectAReason;

  /// ENP appointments screen (PAL-131): Appointment cancelled.
  ///
  /// In en, this message translates to:
  /// **'Appointment cancelled.'**
  String get enpApptsAppointmentCancelled;

  /// ENP appointments screen (PAL-131): Signer
  ///
  /// In en, this message translates to:
  /// **'Signer'**
  String get enpApptsSigner;

  /// ENP appointments screen (PAL-131): Filter uploads
  ///
  /// In en, this message translates to:
  /// **'Filter uploads'**
  String get enpApptsFilterUploads;

  /// ENP appointments screen (PAL-131): Filter sessions
  ///
  /// In en, this message translates to:
  /// **'Filter sessions'**
  String get enpApptsFilterSessions;

  /// ENP appointments screen (PAL-131): Sessions
  ///
  /// In en, this message translates to:
  /// **'Sessions'**
  String get enpApptsSessions;

  /// ENP appointments screen (PAL-131): Document reviews
  ///
  /// In en, this message translates to:
  /// **'Document reviews'**
  String get enpApptsDocumentReviews;

  /// ENP appointments screen (PAL-131): tab label for in-person sessions, plural like the Sessions and Document reviews tabs beside it.
  ///
  /// In en, this message translates to:
  /// **'In-person sessions'**
  String get enpApptsInPersonSession;

  /// ENP appointments screen (PAL-131): All time
  ///
  /// In en, this message translates to:
  /// **'All time'**
  String get enpApptsAllTime;

  /// ENP appointments screen (PAL-131): Today
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get enpApptsToday;

  /// ENP appointments screen (PAL-131): Yesterday
  ///
  /// In en, this message translates to:
  /// **'Yesterday'**
  String get enpApptsYesterday;

  /// ENP appointments screen (PAL-131): Past week
  ///
  /// In en, this message translates to:
  /// **'Past week'**
  String get enpApptsPastWeek;

  /// ENP appointments screen (PAL-131): Consultation
  ///
  /// In en, this message translates to:
  /// **'Consultation'**
  String get enpApptsConsultation;

  /// ENP appointments screen (PAL-131): Approving…
  ///
  /// In en, this message translates to:
  /// **'Approving…'**
  String get enpApptsApproving;

  /// ENP appointments screen (PAL-131): Approve
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get enpApptsApprove;

  /// ENP appointments screen (PAL-131): This request has changed.
  ///
  /// In en, this message translates to:
  /// **'This request has changed.'**
  String get enpApptsThisRequestHasChanged;

  /// ENP appointments screen (PAL-131): Cancel quote
  ///
  /// In en, this message translates to:
  /// **'Cancel quote'**
  String get enpApptsCancelQuote;

  /// ENP appointments screen (PAL-131): Reject
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get enpApptsReject;

  /// ENP appointments screen (PAL-131): Updated …
  ///
  /// In en, this message translates to:
  /// **'Updated {date}'**
  String enpApptsUpdated(Object date);

  /// ENP appointments screen (PAL-131): Send quote
  ///
  /// In en, this message translates to:
  /// **'Send quote'**
  String get enpApptsSendQuote2;

  /// ENP appointments screen (PAL-131): Confirm
  ///
  /// In en, this message translates to:
  /// **'Confirm'**
  String get enpApptsConfirm2;

  /// ENP appointments screen (PAL-131): Rejoin session
  ///
  /// In en, this message translates to:
  /// **'Rejoin session'**
  String get enpApptsRejoinSession;

  /// ENP appointments screen (PAL-131): Start session
  ///
  /// In en, this message translates to:
  /// **'Start session'**
  String get enpApptsStartSession;

  /// ENP appointments screen (PAL-131): Your commission is not active. Notarial actions are unavailable. You c
  ///
  /// In en, this message translates to:
  /// **'Your commission is not active. Notarial actions are unavailable. You can still take consultations.'**
  String get enpApptsYourCommissionIsNot;

  /// ENP appointments screen (PAL-131): No document reviews found
  ///
  /// In en, this message translates to:
  /// **'No document reviews found'**
  String get enpApptsNoDocumentReviewsFound;

  /// ENP appointments screen (PAL-131): No sessions found
  ///
  /// In en, this message translates to:
  /// **'No sessions found'**
  String get enpApptsNoSessionsFound;

  /// ENP quote sheet (PAL-131): Acknowledgment
  ///
  /// In en, this message translates to:
  /// **'Acknowledgment'**
  String get enpQuoteAcknowledgment;

  /// ENP quote sheet (PAL-131): Jurat
  ///
  /// In en, this message translates to:
  /// **'Jurat'**
  String get enpQuoteJurat;

  /// ENP quote sheet (PAL-131): Copy Certification
  ///
  /// In en, this message translates to:
  /// **'Copy Certification'**
  String get enpQuoteCopyCertification;

  /// ENP quote sheet (PAL-131): Signature Witnessing
  ///
  /// In en, this message translates to:
  /// **'Signature Witnessing'**
  String get enpQuoteSignatureWitnessing;

  /// ENP quote sheet (PAL-131): Enter a whole peso amount, 0 or more
  ///
  /// In en, this message translates to:
  /// **'Enter a whole peso amount, 0 or more'**
  String get enpQuoteEnterAWholePeso;

  /// ENP quote sheet (PAL-131): This request cannot be quoted with its current number of documents.
  ///
  /// In en, this message translates to:
  /// **'This request cannot be quoted with its current number of documents.'**
  String get enpQuoteThisRequestCannotBe;

  /// ENP quote sheet (PAL-131): Signer schedules cannot be in the past. Update the schedule and try ag
  ///
  /// In en, this message translates to:
  /// **'Signer schedules cannot be in the past. Update the schedule and try again.'**
  String get enpQuoteSignerSchedulesCannotBe;

  /// ENP quote sheet (PAL-131): How many people will sign during this session?
  ///
  /// In en, this message translates to:
  /// **'How many people will sign during this session?'**
  String get enpQuoteHowManyPeopleWill;

  /// ENP quote sheet (PAL-131): How many people will sign this document, including you and the princip
  ///
  /// In en, this message translates to:
  /// **'How many people will sign this document, including you and the principal?'**
  String get enpQuoteHowManyPeopleWill2;

  /// ENP quote sheet (PAL-131): At least one client (principal) is required.
  ///
  /// In en, this message translates to:
  /// **'At least one client (principal) is required.'**
  String get enpQuoteAtLeastOneClient;

  /// ENP quote sheet (PAL-131): Attached stamps stay on the document. The quoted fee is ₱0.
  ///
  /// In en, this message translates to:
  /// **'Attached stamps stay on the document. The quoted fee is ₱0.'**
  String get enpQuoteAttachedStampsStayOn;

  /// ENP quote sheet (PAL-131): Document
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get enpQuoteDocument;

  /// ENP quote sheet (PAL-131): Other
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get enpQuoteOther;

  /// ENP quote sheet (PAL-131): Describe your document
  ///
  /// In en, this message translates to:
  /// **'Describe your document'**
  String get enpQuoteDescribeYourDocument;

  /// ENP quote sheet (PAL-131): Sending…
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get enpQuoteSending;

  /// ENP quote sheet (PAL-131): Send quote to client
  ///
  /// In en, this message translates to:
  /// **'Send quote to client'**
  String get enpQuoteSendQuoteToClient;

  /// ENP dashboard charts (PAL-131): No notarization data yet
  ///
  /// In en, this message translates to:
  /// **'No notarization data yet'**
  String get enpDashChartsNoNotarizationDataYet;

  /// ENP dashboard charts (PAL-131): No quoted earnings yet
  ///
  /// In en, this message translates to:
  /// **'No quoted earnings yet'**
  String get enpDashChartsNoQuotedEarningsYet;

  /// IEN-8 (PAL-140) — On a completed in-person session: back to the notary's in-person appointments.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get enpIenCompletedDone;

  /// IEN-6 (PAL-138) — The plotter cannot reopen because the fields were already sent (from the web, or before the app heard back). Not an error: the step is done.
  ///
  /// In en, this message translates to:
  /// **'These fields are already sent to the signing provider, so they can\'t be moved now.'**
  String get enpIenPlotAlreadySent;

  /// IEN-6 (PAL-138) — The signing provider refused to open the field placement page. Replaces the raw provider reply.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open the field placement page. Try again in a moment.'**
  String get enpIenPlotOpenFailed;

  /// ENP session documents panel (PAL-131): Plotting closed without sending. Open Plot signature fields to continu
  ///
  /// In en, this message translates to:
  /// **'Plotting closed without sending. Open Plot signature fields to continue.'**
  String get enpSessionDocsPlottingClosedWithoutSending;

  /// ENP session documents panel (PAL-131): Document
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get enpSessionDocsDocument;

  /// ENP session documents panel (PAL-131): Signing complete
  ///
  /// In en, this message translates to:
  /// **'Signing complete'**
  String get enpSessionDocsSigningComplete;

  /// ENP session documents panel (PAL-131): Signature fields saved
  ///
  /// In en, this message translates to:
  /// **'Signature fields saved'**
  String get enpSessionDocsSignatureFieldsSaved;

  /// ENP session documents panel (PAL-131): Prepare signature fields for this document.
  ///
  /// In en, this message translates to:
  /// **'Prepare signature fields for this document.'**
  String get enpSessionDocsPrepareSignatureFieldsFor;

  /// ENP session documents panel (PAL-131): Notary · always signs last
  ///
  /// In en, this message translates to:
  /// **'Notary · always signs last'**
  String get enpSessionDocsNotaryAlwaysSignsLast;

  /// ENP session documents panel (PAL-131): Waiting for this participant to join
  ///
  /// In en, this message translates to:
  /// **'Waiting for this participant to join'**
  String get enpSessionDocsWaitingForThisParticipant;

  /// ENP quote sheet (PAL-131): the label of the Affidavit of Loss document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Loss'**
  String get enpQuoteInstrAffidavitOfLoss;

  /// ENP quote sheet (PAL-131): the label of the Affidavit of Discrepancy document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Discrepancy'**
  String get enpQuoteInstrAffidavitOfDiscrepancy;

  /// ENP quote sheet (PAL-131): the label of the Affidavit of Name Discrepancy (Stocks) document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Name Discrepancy (Stocks)'**
  String get enpQuoteInstrAffidavitOfNameDiscrepancyStocks;

  /// ENP quote sheet (PAL-131): the label of the Judicial Affidavit (Affirmation or Oath) document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Judicial Affidavit (Affirmation or Oath)'**
  String get enpQuoteInstrJudicialAffidavitAffirmationOrOath;

  /// ENP quote sheet (PAL-131): the label of the Affidavit of Undertaking (LUC Form No. 2) document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Undertaking (LUC Form No. 2)'**
  String get enpQuoteInstrAffidavitOfUndertakingLucForm;

  /// ENP quote sheet (PAL-131): the label of the Affidavit of Undertaking with Minor document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Undertaking with Minor'**
  String get enpQuoteInstrAffidavitOfUndertakingWithMinor;

  /// ENP quote sheet (PAL-131): the label of the Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate'**
  String get enpQuoteInstrAffidavitOfUndertakingToSubmit;

  /// ENP quote sheet (PAL-131): the label of the Omnibus Sworn Statement document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Omnibus Sworn Statement'**
  String get enpQuoteInstrOmnibusSwornStatement;

  /// ENP quote sheet (PAL-131): the label of the Copy Certification document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Copy Certification'**
  String get enpQuoteInstrCopyCertification;

  /// ENP quote sheet (PAL-131): the label of the Verification and Certification Against Forum Shopping document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Verification and Certification Against Forum Shopping'**
  String get enpQuoteInstrVerificationAndCertificationAgainstForum;

  /// ENP quote sheet (PAL-131): the label of the Petition for Voluntary Confinement for Treatment document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Petition for Voluntary Confinement for Treatment'**
  String get enpQuoteInstrPetitionForVoluntaryConfinementFor;

  /// ENP quote sheet (PAL-131): the label of the GSIS Board of Trustees Petition document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'GSIS Board of Trustees Petition'**
  String get enpQuoteInstrGsisBoardOfTrusteesPetition;

  /// ENP quote sheet (PAL-131): the label of the Sworn Statement of Assets, Liabilities and Net Worth document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Sworn Statement of Assets, Liabilities and Net Worth'**
  String get enpQuoteInstrSwornStatementOfAssetsLiabilities;

  /// ENP quote sheet (PAL-131): the label of the Affidavit of Desistance document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Desistance'**
  String get enpQuoteInstrAffidavitOfDesistance;

  /// ENP quote sheet (PAL-131): the label of the Deed of Absolute Sale document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Deed of Absolute Sale'**
  String get enpQuoteInstrDeedOfAbsoluteSale;

  /// ENP quote sheet (PAL-131): the label of the Special Power of Attorney document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Special Power of Attorney'**
  String get enpQuoteInstrSpecialPowerOfAttorney;

  /// ENP quote sheet (PAL-131): the label of the Deed of Donation document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Deed of Donation'**
  String get enpQuoteInstrDeedOfDonation;

  /// ENP quote sheet (PAL-131): the label of the Contract of Lease document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Contract of Lease'**
  String get enpQuoteInstrContractOfLease;

  /// ENP quote sheet (PAL-131): the label of the Real Estate Mortgage document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Real Estate Mortgage'**
  String get enpQuoteInstrRealEstateMortgage;

  /// ENP quote sheet (PAL-131): the label of the Contract of Services document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'Contract of Services'**
  String get enpQuoteInstrContractOfServices;

  /// ENP quote sheet (PAL-131): the label of the General Power of Attorney document type in the picker. The English name is also the value sent to the server and stays unchanged.
  ///
  /// In en, this message translates to:
  /// **'General Power of Attorney'**
  String get enpQuoteInstrGeneralPowerOfAttorney;

  /// ENP quote sheet (PAL-131): the Oath / Affirmation entry of the notarial-act dropdown.
  ///
  /// In en, this message translates to:
  /// **'Oath / Affirmation'**
  String get enpQuoteOathAffirmation;

  /// ENP quote sheet (PAL-131): validation message when no document type is chosen in the picker.
  ///
  /// In en, this message translates to:
  /// **'Select a document type'**
  String get enpQuoteSelectDocumentType;

  /// ENP appointment detail screen (PAL-131): Oath / Affirmation
  ///
  /// In en, this message translates to:
  /// **'Oath / Affirmation'**
  String get enpDetailOathAffirmation;

  /// ENP dashboard screen (PAL-131): View / Download are unavailable until a QLearn certificate (QLRN-…) is
  ///
  /// In en, this message translates to:
  /// **'View / Download are unavailable until a QLearn certificate (QLRN-…) is issued.'**
  String get enpDashViewDownloadAreUnavailable;

  /// ENP appointment detail screen (PAL-131): fallback name for the lawyer in the timeline when the record has none.
  ///
  /// In en, this message translates to:
  /// **'The lawyer'**
  String get enpDetailTheLawyer;

  /// ENP appointment detail screen (PAL-131): fallback name for the ENP in the timeline when the record has none.
  ///
  /// In en, this message translates to:
  /// **'The ENP'**
  String get enpDetailTheEnp;

  /// ENP appointment detail screen (PAL-131): timeline line once a consultation quote is sent; name is the lawyer.
  ///
  /// In en, this message translates to:
  /// **'{name} issued a quote for this consultation.'**
  String enpDetailQuoteIssuedConsultation(Object name);

  /// ENP appointment detail screen (PAL-131): timeline line once an upload quote is sent; name is the ENP.
  ///
  /// In en, this message translates to:
  /// **'{name} issued a quote for this upload.'**
  String enpDetailQuoteIssuedUpload(Object name);

  /// ENP appointment detail screen (PAL-131): timeline line when the quote is accepted and the payment time is not recorded.
  ///
  /// In en, this message translates to:
  /// **'Quote accepted.'**
  String get enpDetailQuoteAccepted;

  /// ENP appointment detail screen (PAL-131): timeline line when the quote is accepted and the payment is confirmed.
  ///
  /// In en, this message translates to:
  /// **'Quote accepted and payment confirmed.'**
  String get enpDetailQuoteAcceptedPaid;

  /// ENP appointment detail screen (PAL-131): fallback name for a file with no name in the fee list.
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get enpDetailDocument;

  /// ENP appointments screen (PAL-131): label of the scheduled date on the details page.
  ///
  /// In en, this message translates to:
  /// **'Scheduled'**
  String get enpApptsDateLabelScheduled;

  /// ENP appointments screen (PAL-131): label of the upload date on the details page.
  ///
  /// In en, this message translates to:
  /// **'Uploaded'**
  String get enpApptsDateLabelUploaded;

  /// ENP appointments screen (PAL-131): label of the last-updated date on the details page.
  ///
  /// In en, this message translates to:
  /// **'Updated'**
  String get enpApptsDateLabelUpdated;

  /// ENP dashboard screen (PAL-131): fallback explanation when the commission is blocked and the server gave no reason.
  ///
  /// In en, this message translates to:
  /// **'Commission not active for notarial acts'**
  String get enpDashCommissionNotActive;

  /// IEN-2 (PAL-134) — Title of the in-person sign page.
  ///
  /// In en, this message translates to:
  /// **'Sign in person'**
  String get ienSignTitle;

  /// IEN-2 (PAL-134) — Shown while the page reads the appointment and the statement.
  ///
  /// In en, this message translates to:
  /// **'Getting your signing details'**
  String get ienSignLoading;

  /// IEN-2 (PAL-134) — The page could not read the appointment or the statement.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load your signing details. Check your connection and try again.'**
  String get ienSignLoadFailed;

  /// IEN-2 (PAL-134) — The appointment carries no document for this signer.
  ///
  /// In en, this message translates to:
  /// **'No document is assigned to you yet. Your notary will assign one, then you can come back here.'**
  String get ienSignNoDocument;

  /// IEN-2 (PAL-134) — Heading of the locked state, before slot minus 15 minutes.
  ///
  /// In en, this message translates to:
  /// **'Signing opens soon'**
  String get ienSignLockedTitle;

  /// IEN-2 (PAL-134) — Says when the page unlocks; {time} is a Manila date and time.
  ///
  /// In en, this message translates to:
  /// **'Signing opens at {time}, 15 minutes before your slot. Come back then.'**
  String ienSignLockedBody(String time);

  /// IEN-2 (PAL-134) — Heading of the witness wait state.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the principal'**
  String get ienSignWitnessTitle;

  /// IEN-2 (PAL-134) — Witness wait body; the page keeps checking by itself.
  ///
  /// In en, this message translates to:
  /// **'The principal signs first. When they finish, you can check in and sign.'**
  String get ienSignWitnessBody;

  /// IEN-2 (PAL-134) — Lead sentence above the three steps.
  ///
  /// In en, this message translates to:
  /// **'Check in before you sign. Tick the statement, then confirm today\'s identity check and where you are.'**
  String get ienSignIntro;

  /// IEN-2 (PAL-134) — Heading of the statement step.
  ///
  /// In en, this message translates to:
  /// **'Your statement'**
  String get ienSignStatementTitle;

  /// IEN-2 (PAL-134) — Shown when the server already holds the acknowledgement.
  ///
  /// In en, this message translates to:
  /// **'You already acknowledged this statement.'**
  String get ienSignStatementRecorded;

  /// IEN-2 (PAL-134) — Shown when the server says this signer owes no statement.
  ///
  /// In en, this message translates to:
  /// **'No statement is needed for you on this document.'**
  String get ienSignStatementNotNeeded;

  /// IEN-2 (PAL-134) — Why the identity and location steps are disabled until the statement is ticked.
  ///
  /// In en, this message translates to:
  /// **'Tick the statement first.'**
  String get ienSignStatementFirst;

  /// IEN-2 (PAL-134) — Heading of the daily liveness step.
  ///
  /// In en, this message translates to:
  /// **'Today\'s identity check'**
  String get ienSignLivenessTitle;

  /// IEN-2 (PAL-134) — Liveness status is being read.
  ///
  /// In en, this message translates to:
  /// **'Checking your identity check'**
  String get ienSignLivenessChecking;

  /// IEN-2 (PAL-134) — Daily liveness passed.
  ///
  /// In en, this message translates to:
  /// **'Done for today.'**
  String get ienSignLivenessDone;

  /// IEN-2 (PAL-134) — Daily liveness not done; says what the button does.
  ///
  /// In en, this message translates to:
  /// **'Not done yet today. It opens in your browser, then brings you back here.'**
  String get ienSignLivenessMissing;

  /// IEN-2 (PAL-134) — Daily liveness was run and refused.
  ///
  /// In en, this message translates to:
  /// **'Your last identity check did not pass. Try it again.'**
  String get ienSignLivenessRefused;

  /// IEN-2 (PAL-134) — Button that starts the daily liveness flow.
  ///
  /// In en, this message translates to:
  /// **'Start identity check'**
  String get ienSignLivenessStart;

  /// IEN-2 (PAL-134) — The hosted liveness page did not open.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open the identity check. Please try again.'**
  String get ienSignLivenessCouldNotOpen;

  /// IEN-2 (PAL-134) — Heading of the location step.
  ///
  /// In en, this message translates to:
  /// **'Your location'**
  String get ienSignLocationTitle;

  /// IEN-2 (PAL-134) — Location step before it has run.
  ///
  /// In en, this message translates to:
  /// **'We check that you are in the Philippines, then that you are near your notary.'**
  String get ienSignLocationIdle;

  /// IEN-2 (PAL-134) — Location is being read.
  ///
  /// In en, this message translates to:
  /// **'Checking where you are'**
  String get ienSignLocationChecking;

  /// IEN-2 (PAL-134) — Server accepted the fix as inside the Philippines.
  ///
  /// In en, this message translates to:
  /// **'Location confirmed.'**
  String get ienSignLocationVerified;

  /// IEN-2 (PAL-134) — Location permission was refused.
  ///
  /// In en, this message translates to:
  /// **'Let the app see where you are. A notary may only act while you are in the Philippines. Turn Location on for NotarioPH in Settings, then check again.'**
  String get ienSignLocationDenied;

  /// IEN-2 (PAL-134) — The server did not answer the location check.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t check your location just now. Please try again.'**
  String get ienSignLocationUnknown;

  /// IEN-2 (PAL-134) — Button that runs the location check.
  ///
  /// In en, this message translates to:
  /// **'Check my location'**
  String get ienSignLocationStart;

  /// IEN-2 (PAL-134) — Retry button for location and presence.
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get ienSignCheckAgain;

  /// IEN-3 (PAL-140 review) — Asked when the signing page closed and the server has no signature yet. Nothing is recorded until the signer answers.
  ///
  /// In en, this message translates to:
  /// **'Did you finish signing?'**
  String get ienSignAskSigned;

  /// IEN-3 (PAL-140 review) — Records this signer's signature on the server (the web's 'Confirm notary signing').
  ///
  /// In en, this message translates to:
  /// **'Yes, I signed'**
  String get ienSignConfirmSigned;

  /// IEN-3 (PAL-140 review) — Returns to the open gate without recording a signature.
  ///
  /// In en, this message translates to:
  /// **'No, I closed it'**
  String get ienSignNotSigned;

  /// IEN-2 (PAL-134) — Heading of the presence step.
  ///
  /// In en, this message translates to:
  /// **'Near your notary'**
  String get ienSignPresenceTitle;

  /// IEN-8 (PAL-140) — Heading of the presence step when the notary is the one checking in.
  ///
  /// In en, this message translates to:
  /// **'At your signing location'**
  String get ienSignPresenceTitleNotary;

  /// IEN-2 (PAL-134) — Capture request is in flight.
  ///
  /// In en, this message translates to:
  /// **'Recording your presence'**
  String get ienSignPresenceRecording;

  /// IEN-2 (PAL-134) — Gate blocked: too far; {distance} and {radius} are metres from the server.
  ///
  /// In en, this message translates to:
  /// **'You are {distance} m from your notary\'s signing location. Move within {radius} m and check again.'**
  String ienSignBlockedTooFar(int distance, int radius);

  /// IEN-2 (PAL-134) — Gate blocked: too far, with no distance reported.
  ///
  /// In en, this message translates to:
  /// **'You are too far from your notary\'s signing location. Move within {radius} m and check again.'**
  String ienSignBlockedTooFarNoDistance(int radius);

  /// IEN-2 (PAL-134) — Gate blocked: counterpart absent.
  ///
  /// In en, this message translates to:
  /// **'Your notary has not set the signing location yet. We keep checking.'**
  String get ienSignBlockedNotaryAbsent;

  /// IEN-2 (PAL-134) — Gate blocked: counterpart stale.
  ///
  /// In en, this message translates to:
  /// **'Your notary\'s signing location has expired. Ask your notary to set it again. We keep checking.'**
  String get ienSignBlockedNotaryStale;

  /// IEN-2 (PAL-134) — Gate blocked: this party's capture is stale.
  ///
  /// In en, this message translates to:
  /// **'Your location check expired. Check again.'**
  String get ienSignBlockedSelfStale;

  /// IEN-2 (PAL-134) — Gate blocked: liveness missing.
  ///
  /// In en, this message translates to:
  /// **'Today\'s identity check is missing. Finish it, then check again.'**
  String get ienSignBlockedLiveness;

  /// IEN-2 (PAL-134) — Gate blocked: location missing or not captured.
  ///
  /// In en, this message translates to:
  /// **'Your location is not confirmed yet. Check again.'**
  String get ienSignBlockedLocation;

  /// IEN-2 (PAL-134) — Gate blocked: GPS accuracy too low.
  ///
  /// In en, this message translates to:
  /// **'Your location is not precise enough. Move near a window and check again.'**
  String get ienSignBlockedAccuracy;

  /// IEN-2 (PAL-134) — Gate blocked for a reason this build does not know.
  ///
  /// In en, this message translates to:
  /// **'Your presence is not confirmed yet. Check again.'**
  String get ienSignBlockedOther;

  /// IEN-2 (PAL-134) — Heading of the ready state once the gate is open.
  ///
  /// In en, this message translates to:
  /// **'You are checked in'**
  String get ienSignReadyTitle;

  /// IEN-2 (PAL-134) — Ready state body.
  ///
  /// In en, this message translates to:
  /// **'Your notary can see you are here. You can sign now.'**
  String get ienSignReadyBody;

  /// IEN-8 (PAL-140) — Ready state body when the notary is the one checking in.
  ///
  /// In en, this message translates to:
  /// **'You are at your signing location. You can sign and seal now.'**
  String get ienSignReadyBodyNotary;

  /// IEN-2 (PAL-134) — Primary action once the gate is open.
  ///
  /// In en, this message translates to:
  /// **'Continue to signing'**
  String get ienSignContinue;

  /// IEN-2 (PAL-134) — Shown while the statement is recorded and the signing link is fetched.
  ///
  /// In en, this message translates to:
  /// **'Opening your document'**
  String get ienSignOpening;

  /// IEN-2 (PAL-134) — Why Continue is disabled before the gate opens.
  ///
  /// In en, this message translates to:
  /// **'Finish the steps above first.'**
  String get ienSignContinueDisabled;

  /// IEN-3 (PAL-135) — Primary action that finishes the in-person sign page (pre-signed mode, and the signed end state).
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get ienSignDone;

  /// IEN-3 (PAL-135) — Ready state body when the document was signed before the session.
  ///
  /// In en, this message translates to:
  /// **'Your notary signs this document. Confirm your statement and tap Done.'**
  String get ienSignPreSignedReadyBody;

  /// IEN-3 (PAL-135) — End state heading in pre-signed mode.
  ///
  /// In en, this message translates to:
  /// **'Your statement is recorded'**
  String get ienSignAttestedTitle;

  /// IEN-3 (PAL-135) — End state body in pre-signed mode.
  ///
  /// In en, this message translates to:
  /// **'Thank you. Your notary can sign and seal the document once every party has confirmed. You will get the notarial book link by email and in Messages.'**
  String get ienSignAttestedBody;

  /// IEN-3 (PAL-135) — Heading while the page checks that this signer's signature was recorded.
  ///
  /// In en, this message translates to:
  /// **'Confirming your signature'**
  String get ienSignConfirmingTitle;

  /// IEN-3 (PAL-135) — Body while the page checks the signer list.
  ///
  /// In en, this message translates to:
  /// **'We are checking that your signature was recorded. This takes a moment.'**
  String get ienSignConfirmingBody;

  /// MQA-13 O (iOS walk, 2026-11-09) — heading when the signing page closed and the server has no signature for this signer; the question below asks whether they finished. Replaces 'Confirming your signature', which assumed one.
  ///
  /// In en, this message translates to:
  /// **'Your signature isn\'t showing yet'**
  String get ienSignNotShowingTitle;

  /// MQA-13 O — body under ienSignNotShowingTitle.
  ///
  /// In en, this message translates to:
  /// **'The signing page closed, and we can\'t see your signature on the document.'**
  String get ienSignNotShowingBody;

  /// IEN-3 (PAL-135) — End state heading once this signer's row reads signed.
  ///
  /// In en, this message translates to:
  /// **'You signed'**
  String get ienSignSignedTitle;

  /// IEN-3 (PAL-135) — End state body once signed.
  ///
  /// In en, this message translates to:
  /// **'Your signature is recorded. Your notary completes the notarisation next.'**
  String get ienSignSignedBody;

  /// IEN-3 (PAL-135) — Heading of the signer list.
  ///
  /// In en, this message translates to:
  /// **'Who has signed'**
  String get ienSignRosterTitle;

  /// IEN-3 (PAL-135) — Status of a signer who has signed.
  ///
  /// In en, this message translates to:
  /// **'Signed'**
  String get ienSignRosterSigned;

  /// IEN-3 (PAL-135) — Status of a signer who has not signed yet.
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get ienSignRosterWaiting;

  /// IEN-3 (PAL-135) — Capacity label for the notary in the signer list.
  ///
  /// In en, this message translates to:
  /// **'Notary'**
  String get ienSignRoleNotary;

  /// ENP in-person session (PAL-138) — screen title.
  ///
  /// In en, this message translates to:
  /// **'In-person session'**
  String get enpIenTitle;

  /// ENP in-person session (PAL-138) — retry button after a load failure.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get enpIenRetry;

  /// ENP in-person session (PAL-138) — empty state when the request has no signing projects.
  ///
  /// In en, this message translates to:
  /// **'No documents are ready to prepare yet.'**
  String get enpIenNoDocuments;

  /// ENP in-person session (PAL-138) — fallback name for a document without a display name.
  ///
  /// In en, this message translates to:
  /// **'Document {number}'**
  String enpIenDocumentFallback(int number);

  /// ENP in-person session (PAL-138) — heading of the signers step.
  ///
  /// In en, this message translates to:
  /// **'1. Signers'**
  String get enpIenStepSigners;

  /// ENP in-person session (PAL-138) — heading of the field-placing step.
  ///
  /// In en, this message translates to:
  /// **'2. Signature fields'**
  String get enpIenStepPlot;

  /// ENP in-person session (PAL-138) — heading of the finalise step.
  ///
  /// In en, this message translates to:
  /// **'3. Prepare session'**
  String get enpIenStepFinalise;

  /// ENP in-person session (PAL-138) — step status: finished.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get enpIenStatusDone;

  /// ENP in-person session (PAL-138) — step status: this is the step to do now.
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get enpIenStatusNext;

  /// ENP in-person session (PAL-138) — step status: an earlier step is not finished.
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get enpIenStatusWaiting;

  /// ENP in-person session (PAL-138) — signers step when the quote needs none.
  ///
  /// In en, this message translates to:
  /// **'This quote has no extra signers.'**
  String get enpIenSignersNone;

  /// ENP in-person session (PAL-138) — signers step instruction.
  ///
  /// In en, this message translates to:
  /// **'Add the extra signers from your quote. Each needs a first name, last name and email.'**
  String get enpIenSignersIntro;

  /// ENP in-person session (PAL-138) — label of an additional client form.
  ///
  /// In en, this message translates to:
  /// **'Client {number}'**
  String enpIenGroupClient(int number);

  /// ENP in-person session (PAL-138) — label of a witness form.
  ///
  /// In en, this message translates to:
  /// **'Witness {number}'**
  String enpIenGroupWitness(int number);

  /// ENP in-person session (PAL-138) — label of an additional notary form.
  ///
  /// In en, this message translates to:
  /// **'ENP {number}'**
  String enpIenGroupEnp(int number);

  /// ENP in-person session (PAL-138) — signer form field label.
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get enpIenFirstName;

  /// ENP in-person session (PAL-138) — signer form field label.
  ///
  /// In en, this message translates to:
  /// **'Last name'**
  String get enpIenLastName;

  /// ENP in-person session (PAL-138) — signer form field label.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get enpIenEmail;

  /// ENP in-person session (PAL-138) — button that saves the signers.
  ///
  /// In en, this message translates to:
  /// **'Save signers'**
  String get enpIenSaveSigners;

  /// ENP in-person session (PAL-138) — button that reopens the signer forms.
  ///
  /// In en, this message translates to:
  /// **'Edit signers'**
  String get enpIenEditSigners;

  /// ENP in-person session (PAL-138) — confirmation after saving signers.
  ///
  /// In en, this message translates to:
  /// **'Signers saved.'**
  String get enpIenSignersSaved;

  /// ENP in-person session (PAL-138) — signers step when a signer has already signed.
  ///
  /// In en, this message translates to:
  /// **'Signers cannot change once someone has signed.'**
  String get enpIenSignersLocked;

  /// ENP in-person session (PAL-138) — one saved signer in the summary.
  ///
  /// In en, this message translates to:
  /// **'{label}: {name}'**
  String enpIenSignerSummary(String label, String name);

  /// ENP in-person session (PAL-138) — plot step when the provider project does not exist.
  ///
  /// In en, this message translates to:
  /// **'The signing project is not ready yet.'**
  String get enpIenPlotNotReady;

  /// ENP in-person session (PAL-138) — plot step before signers are saved.
  ///
  /// In en, this message translates to:
  /// **'Save the signers first.'**
  String get enpIenPlotSaveFirst;

  /// ENP in-person session (PAL-138) — plot step instruction.
  ///
  /// In en, this message translates to:
  /// **'Place the signature fields on the document.'**
  String get enpIenPlotIntro;

  /// IEN — plot step for an in-house (QSign) document, before the button that opens the web session page.
  ///
  /// In en, this message translates to:
  /// **'The IEN session page opens. Tap Plot signature fields, place them, tap Complete plotting, then close the page.'**
  String get enpIenPlotQsignIntro;

  /// IEN — why Open IEN session is disabled. Web copy.
  ///
  /// In en, this message translates to:
  /// **'Review details and EDST in View Details first. Save the eDST details below to enable the session.'**
  String get enpIenEdstRequired;

  /// IEN — opens the BIR eDST receipt sheet while a receipt is unsaved.
  ///
  /// In en, this message translates to:
  /// **'Add eDST details'**
  String get enpIenEdstAdd;

  /// IEN — opens the BIR eDST receipt sheet once saved.
  ///
  /// In en, this message translates to:
  /// **'Edit eDST details'**
  String get enpIenEdstEdit;

  /// IEN — the eDST list could not be read; a retry button follows.
  ///
  /// In en, this message translates to:
  /// **'Could not load the eDST details.'**
  String get enpIenEdstLoadFailed;

  /// ENP in-person session (PAL-138) — button that opens the plotter.
  ///
  /// In en, this message translates to:
  /// **'Place signature fields'**
  String get enpIenPlotButton;

  /// ENP in-person session (PAL-138) — button that opens the plotter again.
  ///
  /// In en, this message translates to:
  /// **'Re-open plotter'**
  String get enpIenPlotReopen;

  /// ENP in-person session (PAL-138) — plot step once plot-complete is recorded.
  ///
  /// In en, this message translates to:
  /// **'Signature fields placed.'**
  String get enpIenPlotDone;

  /// ENP in-person session (PAL-138) — plot step after finalise.
  ///
  /// In en, this message translates to:
  /// **'Fields cannot change once the session is prepared.'**
  String get enpIenPlotLocked;

  /// ENP in-person session (PAL-138) — finalise step instruction.
  ///
  /// In en, this message translates to:
  /// **'Prepare the session. Signing links go out in a later step.'**
  String get enpIenFinalisePrompt;

  /// ENP in-person session (PAL-138) — finalise step before plotting.
  ///
  /// In en, this message translates to:
  /// **'Place the signature fields first.'**
  String get enpIenFinaliseNeedsPlot;

  /// ENP in-person session (PAL-138) — button that finalises the document.
  ///
  /// In en, this message translates to:
  /// **'Prepare signing session'**
  String get enpIenFinaliseButton;

  /// ENP in-person session (PAL-138) — finalise step once done, and the confirmation message.
  ///
  /// In en, this message translates to:
  /// **'Session prepared.'**
  String get enpIenFinalised;

  /// ENP in-person session (PAL-138) — error when the server rejects an unknown signer email.
  ///
  /// In en, this message translates to:
  /// **'A signer email must match a registered account.'**
  String get enpIenSignerNotRegistered;

  /// ENP in-person session (PAL-138) — In-person sessions tab — button that opens the preparation screen.
  ///
  /// In en, this message translates to:
  /// **'Prepare session'**
  String get enpApptsPrepareSession;

  /// ENP in-person session (PAL-138) — heading of the step that creates the signing projects.
  ///
  /// In en, this message translates to:
  /// **'Prepare documents'**
  String get enpIenPrepareTitle;

  /// ENP in-person session (PAL-138) — instruction in the prepare step.
  ///
  /// In en, this message translates to:
  /// **'Create the signing project for each document before placing fields.'**
  String get enpIenPrepareBody;

  /// ENP in-person session (PAL-138) — button that creates the signing projects.
  ///
  /// In en, this message translates to:
  /// **'Prepare documents'**
  String get enpIenPrepareButton;

  /// ENP in-person session (PAL-138) — confirmation after the signing projects are prepared.
  ///
  /// In en, this message translates to:
  /// **'Documents are ready for plotting.'**
  String get enpIenPrepareDone;

  /// ENP in-person session (PAL-138) — busy label of the save signers button.
  ///
  /// In en, this message translates to:
  /// **'Saving signers…'**
  String get enpIenSavingSigners;

  /// ENP in-person session (PAL-138) — busy label of the plot button.
  ///
  /// In en, this message translates to:
  /// **'Opening the plotter…'**
  String get enpIenOpeningPlotter;

  /// ENP in-person session (PAL-138) — busy label of the prepare session button.
  ///
  /// In en, this message translates to:
  /// **'Preparing the session…'**
  String get enpIenPreparingSession;

  /// ENP in-person session (PAL-138) — busy label of the prepare documents button.
  ///
  /// In en, this message translates to:
  /// **'Preparing documents…'**
  String get enpIenPreparingDocuments;

  /// ENP in-person session (IEN-7, PAL-139) — step heading of the location anchor.
  ///
  /// In en, this message translates to:
  /// **'Signing location'**
  String get enpIenStepAnchor;

  /// ENP in-person session (IEN-7, PAL-139) — step heading of the send step.
  ///
  /// In en, this message translates to:
  /// **'Send sign links'**
  String get enpIenStepSend;

  /// ENP in-person session (IEN-7, PAL-139) — anchor explanation, radius is the server value.
  ///
  /// In en, this message translates to:
  /// **'Stand where the signing happens. Signers must be within {radius} m of this point.'**
  String enpIenAnchorIntro(int radius);

  /// ENP in-person session (IEN-7, PAL-139) — anchor explanation before the server radius is known.
  ///
  /// In en, this message translates to:
  /// **'Stand where the signing happens. Signers must be close to this point.'**
  String get enpIenAnchorIntroNoRadius;

  /// ENP in-person session (IEN-7, PAL-139) — liveness passed.
  ///
  /// In en, this message translates to:
  /// **'Today\'s liveness check is done.'**
  String get enpIenAnchorLivenessDone;

  /// ENP in-person session (IEN-7, PAL-139) — liveness outstanding.
  ///
  /// In en, this message translates to:
  /// **'Complete today\'s liveness check first.'**
  String get enpIenAnchorLivenessNeeded;

  /// ENP in-person session (IEN-7, PAL-139) — liveness refused.
  ///
  /// In en, this message translates to:
  /// **'Today\'s liveness check was refused. Try it again.'**
  String get enpIenAnchorLivenessRefused;

  /// ENP in-person session (IEN-7, PAL-139) — liveness status read failed.
  ///
  /// In en, this message translates to:
  /// **'Could not read today\'s liveness check.'**
  String get enpIenAnchorLivenessUnknown;

  /// ENP in-person session (IEN-7, PAL-139) — button that opens the hosted liveness check.
  ///
  /// In en, this message translates to:
  /// **'Start today\'s check'**
  String get enpIenAnchorLivenessStart;

  /// ENP in-person session (IEN-7, PAL-139) — button that re-reads the liveness status.
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get enpIenAnchorLivenessRecheck;

  /// ENP in-person session (IEN-7, PAL-139) — after the hosted check opened.
  ///
  /// In en, this message translates to:
  /// **'Finish the check in the browser, then return here and tap Check again.'**
  String get enpIenAnchorLivenessOpened;

  /// ENP in-person session (IEN-7, PAL-139) — hosted check could not open.
  ///
  /// In en, this message translates to:
  /// **'Could not open the check. Try again.'**
  String get enpIenAnchorLivenessCouldNotOpen;

  /// ENP in-person session (IEN-7, PAL-139) — button that sets the anchor.
  ///
  /// In en, this message translates to:
  /// **'Capture my location'**
  String get enpIenAnchorCapture;

  /// ENP in-person session (IEN-7, PAL-139) — button that sets the anchor again.
  ///
  /// In en, this message translates to:
  /// **'Capture again'**
  String get enpIenAnchorRecapture;

  /// ENP in-person session (IEN-7, PAL-139) — busy label of the capture button.
  ///
  /// In en, this message translates to:
  /// **'Checking and saving your location'**
  String get enpIenAnchorCapturing;

  /// ENP in-person session (IEN-7, PAL-139) — nothing captured.
  ///
  /// In en, this message translates to:
  /// **'No location set yet.'**
  String get enpIenAnchorNone;

  /// ENP in-person session (IEN-7, PAL-139) — captured time.
  ///
  /// In en, this message translates to:
  /// **'Location set at {time}.'**
  String enpIenAnchorSet(String time);

  /// ENP in-person session (IEN-7, PAL-139) — accuracy of the fix just captured.
  ///
  /// In en, this message translates to:
  /// **'Accuracy: within {meters} m.'**
  String enpIenAnchorAccuracy(int meters);

  /// ENP in-person session (IEN-7, PAL-139) — fresh anchor, minutes is the server value.
  ///
  /// In en, this message translates to:
  /// **'Valid for {minutes} minutes after it is set.'**
  String enpIenAnchorFresh(int minutes);

  /// ENP in-person session (IEN-7, PAL-139) — stale anchor, minutes is the server value.
  ///
  /// In en, this message translates to:
  /// **'This location is older than {minutes} minutes. Capture it again.'**
  String enpIenAnchorStale(int minutes);

  /// ENP in-person session (IEN-7, PAL-139) — status read failed.
  ///
  /// In en, this message translates to:
  /// **'Could not read the signing location.'**
  String get enpIenAnchorStatusError;

  /// ENP in-person session (IEN-7, PAL-139) — capture blocked by VPN.
  ///
  /// In en, this message translates to:
  /// **'A VPN or proxy is on. Turn it off and try again.'**
  String get enpIenAnchorVpn;

  /// ENP in-person session (IEN-7, PAL-139) — capture blocked, outside the country.
  ///
  /// In en, this message translates to:
  /// **'This location is not allowed. You must be in the Philippines.'**
  String get enpIenAnchorOutside;

  /// ENP in-person session (IEN-7, PAL-139) — location permission refused.
  ///
  /// In en, this message translates to:
  /// **'Allow location access for this app, then try again.'**
  String get enpIenAnchorPermissionDenied;

  /// ENP in-person session (IEN-7, PAL-139) — location services off.
  ///
  /// In en, this message translates to:
  /// **'Turn on location services, then try again.'**
  String get enpIenAnchorLocationOff;

  /// ENP in-person session (IEN-7, PAL-139) — no GPS fix.
  ///
  /// In en, this message translates to:
  /// **'Could not get your position. Move near a window and try again.'**
  String get enpIenAnchorUnavailable;

  /// ENP in-person session (IEN-7, PAL-139) — GPS fix too inaccurate.
  ///
  /// In en, this message translates to:
  /// **'The GPS fix is too loose. Move outside or near a window and try again.'**
  String get enpIenAnchorAccuracyLow;

  /// ENP in-person session (IEN-7, PAL-139) — verification gave no answer.
  ///
  /// In en, this message translates to:
  /// **'Your location could not be checked. Try again.'**
  String get enpIenAnchorNotVerified;

  /// ENP in-person session (IEN-7, PAL-139) — send step instruction.
  ///
  /// In en, this message translates to:
  /// **'Email and message each signer a link. Then show each client their QR code.'**
  String get enpIenSendPrompt;

  /// ENP in-person session (IEN-7, PAL-139) — send step before the anchor exists.
  ///
  /// In en, this message translates to:
  /// **'Set the signing location first.'**
  String get enpIenSendNeedsAnchor;

  /// ENP in-person session (IEN-7, PAL-139) — button that sends the links.
  ///
  /// In en, this message translates to:
  /// **'Send sign links'**
  String get enpIenSendButton;

  /// ENP in-person session (IEN-7, PAL-139) — busy label of the send button.
  ///
  /// In en, this message translates to:
  /// **'Sending sign links'**
  String get enpIenSending;

  /// ENP in-person session (IEN-7, PAL-139) — links sent confirmation.
  ///
  /// In en, this message translates to:
  /// **'Sign links sent. Each signer also got an email and a message.'**
  String get enpIenLinksSent;

  /// ENP in-person session (IEN-7, PAL-139) — handoff heading.
  ///
  /// In en, this message translates to:
  /// **'Hand over the sign link'**
  String get enpIenHandoffTitle;

  /// ENP in-person session (IEN-7, PAL-139) — position in the handoff.
  ///
  /// In en, this message translates to:
  /// **'Signer {number} of {total}'**
  String enpIenHandoffCount(int number, int total);

  /// ENP in-person session (IEN-7, PAL-139) — role label.
  ///
  /// In en, this message translates to:
  /// **'Client'**
  String get enpIenHandoffRoleClient;

  /// ENP in-person session (IEN-7, PAL-139) — role label.
  ///
  /// In en, this message translates to:
  /// **'Witness'**
  String get enpIenHandoffRoleWitness;

  /// ENP in-person session (IEN-7, PAL-139) — role label.
  ///
  /// In en, this message translates to:
  /// **'Notary'**
  String get enpIenHandoffRoleNotary;

  /// ENP in-person session (IEN-7, PAL-139) — semantics label of the QR.
  ///
  /// In en, this message translates to:
  /// **'QR code for {name}, {role}. Scan it in the app to open their signing page.'**
  String enpIenHandoffQrLabel(String name, String role);

  /// ENP in-person session (IEN-7, PAL-139) — previous button.
  ///
  /// In en, this message translates to:
  /// **'Previous signer'**
  String get enpIenHandoffPrevious;

  /// ENP in-person session (IEN-7, PAL-139) — next button.
  ///
  /// In en, this message translates to:
  /// **'Next signer'**
  String get enpIenHandoffNext;

  /// ENP in-person session (IEN-7, PAL-139) — signer already signed.
  ///
  /// In en, this message translates to:
  /// **'{name} has signed.'**
  String enpIenHandoffSigned(String name);

  /// ENP in-person session (IEN-7, PAL-139) — witness not yet unlocked.
  ///
  /// In en, this message translates to:
  /// **'Unlocks after every client has signed.'**
  String get enpIenHandoffLocked;

  /// ENP in-person session (IEN-7, PAL-139) — label above the link.
  ///
  /// In en, this message translates to:
  /// **'Backup link'**
  String get enpIenHandoffBackup;

  /// ENP in-person session (IEN-7, PAL-139) — copy button.
  ///
  /// In en, this message translates to:
  /// **'Copy link'**
  String get enpIenHandoffCopy;

  /// ENP in-person session (IEN-7, PAL-139) — share button.
  ///
  /// In en, this message translates to:
  /// **'Share link'**
  String get enpIenHandoffShare;

  /// ENP in-person session (IEN-7, PAL-139) — copy confirmation.
  ///
  /// In en, this message translates to:
  /// **'Link copied.'**
  String get enpIenHandoffCopied;

  /// ENP in-person session (IEN-7, PAL-139) — empty handoff.
  ///
  /// In en, this message translates to:
  /// **'No signers to show yet.'**
  String get enpIenHandoffNone;

  /// IEN-5 (PAL-137) - heading of the list of in-person signings waiting for this user, on Home.
  ///
  /// In en, this message translates to:
  /// **'Ready to sign'**
  String get ienPendingTitle;

  /// IEN-5 - the notary and the capacity the user signs in, under the document title.
  ///
  /// In en, this message translates to:
  /// **'{notary} · {role}'**
  String ienPendingNotaryRole(Object notary, Object role);

  /// IEN-5 - capacity: the user signs as the principal.
  ///
  /// In en, this message translates to:
  /// **'Signing as principal'**
  String get ienPendingRolePrincipal;

  /// IEN-5 - capacity: the user signs as a witness.
  ///
  /// In en, this message translates to:
  /// **'Signing as witness'**
  String get ienPendingRoleWitness;

  /// IEN-5 - opens the in-person sign page. Shown only when the server says it is this signer's turn and the link is sent (`canSignNow`).
  ///
  /// In en, this message translates to:
  /// **'Sign now'**
  String get ienPendingSignNow;

  /// IEN-5 - the signing window has a start time still ahead (`availableAt`).
  ///
  /// In en, this message translates to:
  /// **'Opens at {time}'**
  String ienPendingOpensAt(Object time);

  /// IEN-5 - `signingLinksSent` is false: nothing to open yet.
  ///
  /// In en, this message translates to:
  /// **'Your notary has not sent the signing link yet.'**
  String get ienPendingWaitingNotary;

  /// IEN-5 - the link is sent but an earlier signer has not finished (`canSignNow` false, no start time).
  ///
  /// In en, this message translates to:
  /// **'Another signer goes first. Check back soon.'**
  String get ienPendingWaitingTurn;

  /// IEN-5 - badge for a booked or live in-person appointment. No video wording: there is no room to join.
  ///
  /// In en, this message translates to:
  /// **'In person'**
  String get docStatusInPerson;

  /// IEN-5 - detail line on a booked in-person row.
  ///
  /// In en, this message translates to:
  /// **'Meet your notary at {time}.'**
  String docStatusInPersonBookedDetail(Object time);

  /// IEN-5 - booked in-person row when the server sent no time.
  ///
  /// In en, this message translates to:
  /// **'Meet your notary in person.'**
  String get docStatusInPersonBookedDetailNoTime;

  /// IEN-5 - live in-person row. The tap opens the sign page, not a video room.
  ///
  /// In en, this message translates to:
  /// **'Your notary is ready for you. Tap to sign.'**
  String get docStatusInPersonLiveDetail;

  /// IEN-5 - on an in-person row: opens the scanner for the QR on the notary's screen.
  ///
  /// In en, this message translates to:
  /// **'Scan your notary\'s code'**
  String get docInPersonScanAction;

  /// IEN-5 - a signing-shaped link from a host this app does not belong to, or one it cannot read.
  ///
  /// In en, this message translates to:
  /// **'That is not a signing code from your notary. Ask them to show it again.'**
  String get scanSigningRefused;

  /// IEN-4 (PAL-136) — Heading of the page opened from the notarial book link.
  ///
  /// In en, this message translates to:
  /// **'Notarial book'**
  String get ienBookPageTitle;

  /// IEN-4 (PAL-136) — Shown while the book phase is first read.
  ///
  /// In en, this message translates to:
  /// **'Checking the notarial book'**
  String get ienBookLoading;

  /// IEN-4 (PAL-136) — The first read of the book phase failed.
  ///
  /// In en, this message translates to:
  /// **'We could not read the notarial book. Check your connection and try again.'**
  String get ienBookLoadFailed;

  /// IEN-4 (PAL-136) — Heading while the notary has not opened the book.
  ///
  /// In en, this message translates to:
  /// **'Notarial book not open yet'**
  String get ienBookWaitingTitle;

  /// IEN-4 (PAL-136) — Body while the notary has not opened the book.
  ///
  /// In en, this message translates to:
  /// **'Your notary opens it after the notarisation. This page updates by itself.'**
  String get ienBookWaitingBody;

  /// IEN-4 (PAL-136) — Heading while no book entry is pending for this signer.
  ///
  /// In en, this message translates to:
  /// **'Waiting for your turn'**
  String get ienBookTurnTitle;

  /// IEN-4 (PAL-136) — Body while no book entry is pending for this signer.
  ///
  /// In en, this message translates to:
  /// **'Another party signs first. This page updates by itself.'**
  String get ienBookTurnBody;

  /// IEN-4 (PAL-136) — Live mode heading: the book uses the signature given on the document.
  ///
  /// In en, this message translates to:
  /// **'Nothing to sign for the notarial book'**
  String get ienBookLiveTitle;

  /// IEN-4 (PAL-136) — Live mode body.
  ///
  /// In en, this message translates to:
  /// **'Your notary completes it with the signature you already gave. You can close this page.'**
  String get ienBookLiveBody;

  /// IEN-4 (PAL-136) — Heading of the second presence check before the book pad.
  ///
  /// In en, this message translates to:
  /// **'Check in again for the notarial book'**
  String get ienBookGateTitle;

  /// IEN-4 (PAL-136) — Body of the second presence check.
  ///
  /// In en, this message translates to:
  /// **'Stand near your notary. This check is needed again before you sign the book.'**
  String get ienBookGateBody;

  /// IEN-4 (PAL-136) — Heading when the book entry is ready to sign.
  ///
  /// In en, this message translates to:
  /// **'Sign the notarial book'**
  String get ienBookSignTitle;

  /// IEN-4 (PAL-136) — Body when the book entry is ready to sign.
  ///
  /// In en, this message translates to:
  /// **'Your notary has opened the book. Read the entry and sign it.'**
  String get ienBookSignBody;

  /// IEN-4 (PAL-136) — Action that reopens the book signing sheet after it was closed.
  ///
  /// In en, this message translates to:
  /// **'Open the notarial book'**
  String get ienBookOpenSheet;

  /// IEN-4 (PAL-136) — Heading once this signer's book entries are signed.
  ///
  /// In en, this message translates to:
  /// **'Your book signature is recorded'**
  String get ienBookRecordedTitle;

  /// IEN-4 (PAL-136) — Body once this signer's book entries are signed.
  ///
  /// In en, this message translates to:
  /// **'Your notary finishes the notarisation next. This page updates by itself.'**
  String get ienBookRecordedBody;

  /// IEN-4 (PAL-136) — Heading once the appointment has ended or the sealed PDF exists.
  ///
  /// In en, this message translates to:
  /// **'Notarised'**
  String get ienBookNotarisedTitle;

  /// IEN-4 (PAL-136) — Body once the document is notarised.
  ///
  /// In en, this message translates to:
  /// **'Your document is notarised and sealed.'**
  String get ienBookNotarisedBody;

  /// IEN-4 (PAL-136) — Shown when the appointment ended but the sealed PDF is not ready yet.
  ///
  /// In en, this message translates to:
  /// **'Your sealed PDF is being prepared. This page updates by itself.'**
  String get ienBookSealPending;

  /// IEN-4 (PAL-136) — Action that opens the sealed PDF in the app.
  ///
  /// In en, this message translates to:
  /// **'Open sealed PDF'**
  String get ienBookOpenPdf;

  /// IEN-4 (PAL-136) — Loading label of the open-PDF action.
  ///
  /// In en, this message translates to:
  /// **'Opening the sealed PDF'**
  String get ienBookOpeningPdf;

  /// ENP in-person session (IEN-8, PAL-140) — heading of the step after the links are sent.
  ///
  /// In en, this message translates to:
  /// **'Sign and seal'**
  String get enpIenStepSeal;

  /// ENP in-person session (IEN-8, PAL-140) — shown once the notary's row reads signed.
  ///
  /// In en, this message translates to:
  /// **'You signed and sealed this document.'**
  String get enpIenSealSigned;

  /// ENP in-person session (IEN-8, PAL-140) — opens the in-app signing page as the notary.
  ///
  /// In en, this message translates to:
  /// **'Sign and seal'**
  String get enpIenSealButton;

  /// ENP in-person session (IEN-8, PAL-140) — lock reason while the roster is being read.
  ///
  /// In en, this message translates to:
  /// **'Checking who has signed.'**
  String get enpIenSealChecking;

  /// ENP in-person session (IEN-8, PAL-140) — lock reason before the links are out.
  ///
  /// In en, this message translates to:
  /// **'Send the sign links first.'**
  String get enpIenSealLockLinks;

  /// ENP in-person session (IEN-8, PAL-140) — lock reason in live mode while a client has not signed.
  ///
  /// In en, this message translates to:
  /// **'Waiting for every client to finish signing this document.'**
  String get enpIenSealLockParties;

  /// ENP in-person session (IEN-8, PAL-140) — lock reason in live mode while a witness has not signed.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the witnesses to finish signing this document.'**
  String get enpIenSealLockWitnesses;

  /// ENP in-person session (IEN-8, PAL-140) — pre-signed lock reason naming who has not attested.
  ///
  /// In en, this message translates to:
  /// **'Waiting for {names} to confirm the notarial statement.'**
  String enpIenSealLockAttest(String names);

  /// ENP in-person session (IEN-8, PAL-140) — pre-signed lock reason without names.
  ///
  /// In en, this message translates to:
  /// **'Waiting for every client and witness to confirm the notarial statement.'**
  String get enpIenSealLockAttestAny;

  /// ENP in-person session (IEN-8, PAL-140) — live: the action is open.
  ///
  /// In en, this message translates to:
  /// **'Everyone has finished signing. Apply your signature and seal.'**
  String get enpIenSealReady;

  /// ENP in-person session (IEN-8, PAL-140) — pre-signed: the action is open.
  ///
  /// In en, this message translates to:
  /// **'Everyone has confirmed the notarial statement. You can sign and seal now.'**
  String get enpIenSealReadyPre;

  /// ENP in-person session (IEN-8, PAL-140) — pre-signed: asks the server for the seal viewer.
  ///
  /// In en, this message translates to:
  /// **'Apply seal'**
  String get enpIenApplySealButton;

  /// ENP in-person session (IEN-8, PAL-140) — pre-signed: loading label while the seal is prepared.
  ///
  /// In en, this message translates to:
  /// **'Applying the seal'**
  String get enpIenApplyingSeal;

  /// ENP in-person session (IEN-8, PAL-140) — heading of the book section.
  ///
  /// In en, this message translates to:
  /// **'Notarial book'**
  String get enpIenBookTitle;

  /// ENP in-person session (IEN-8, PAL-140) — book section before the document is finished.
  ///
  /// In en, this message translates to:
  /// **'Opens after you have signed and sealed this document.'**
  String get enpIenBookAfterSeal;

  /// ENP in-person session (IEN-8, PAL-140) — book status is being read.
  ///
  /// In en, this message translates to:
  /// **'Reading the notarial book.'**
  String get enpIenBookLoading;

  /// ENP in-person session (IEN-8, PAL-140) — book status read failed.
  ///
  /// In en, this message translates to:
  /// **'The notarial book could not be read. Pull down to try again.'**
  String get enpIenBookUnavailable;

  /// ENP in-person session (IEN-8, PAL-140) — live mode, provider signatures.
  ///
  /// In en, this message translates to:
  /// **'The parties\' signatures are recorded on the notarial book when you seal. There is nothing to hand over.'**
  String get enpIenBookAuto;

  /// ENP in-person session (IEN-8, PAL-140) — prompt above the start action.
  ///
  /// In en, this message translates to:
  /// **'Open the notarial book so each party can sign their entry.'**
  String get enpIenBookStartPrompt;

  /// ENP in-person session (IEN-8, PAL-140) — start action locked reason.
  ///
  /// In en, this message translates to:
  /// **'Waiting for a client to finish signing the document.'**
  String get enpIenBookWaiting;

  /// ENP in-person session (IEN-8, PAL-140) — starts book signing.
  ///
  /// In en, this message translates to:
  /// **'Start notarial book'**
  String get enpIenBookStartButton;

  /// ENP in-person session (IEN-8, PAL-140) — loading label of the start action.
  ///
  /// In en, this message translates to:
  /// **'Opening the notarial book'**
  String get enpIenBookStarting;

  /// ENP in-person session (IEN-8, PAL-140) — progress once the book is open.
  ///
  /// In en, this message translates to:
  /// **'{signed} of {total} signed on the notarial book.'**
  String enpIenBookProgress(int signed, int total);

  /// ENP in-person session (IEN-8, PAL-140) — no party has book entries yet.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the next signer to finish the document.'**
  String get enpIenBookNone;

  /// ENP in-person session (IEN-8, PAL-140) — book finished.
  ///
  /// In en, this message translates to:
  /// **'The notarial book is complete.'**
  String get enpIenBookComplete;

  /// ENP in-person session (IEN-8, PAL-140) — heading of the book QR handoff.
  ///
  /// In en, this message translates to:
  /// **'Hand over the notarial book link'**
  String get enpIenBookHandoffTitle;

  /// ENP in-person session (IEN-8, PAL-140) — semantics label of the book QR.
  ///
  /// In en, this message translates to:
  /// **'QR code for {name}, {role}. Scan it in the app to sign the notarial book.'**
  String enpIenBookQrLabel(String name, String role);

  /// ENP in-person session (IEN-8, PAL-140) — witness waits for the clients.
  ///
  /// In en, this message translates to:
  /// **'Unlocks after every client has signed the notarial book.'**
  String get enpIenBookHandoffLocked;

  /// ENP in-person session (IEN-8, PAL-140) — shown when the appointment has ended.
  ///
  /// In en, this message translates to:
  /// **'Notarisation complete'**
  String get enpIenCompletedTitle;

  /// ENP in-person session (IEN-8, PAL-140) — completed card body.
  ///
  /// In en, this message translates to:
  /// **'This appointment has ended. The sealed document goes to the client.'**
  String get enpIenCompletedBody;

  /// ENP in-person session (IEN-8, PAL-140) — sign page body once the notary has signed.
  ///
  /// In en, this message translates to:
  /// **'Your signature and seal are recorded. Go back to the session card to open the notarial book.'**
  String get ienSignSealedBody;

  /// Heading of the client disclaimer on the consultation review step. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Online Consultation Disclaimer'**
  String get consultDisclaimerTitle;

  /// Lead-in to the four points. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I understand and acknowledge that:'**
  String get consultDisclaimerIntro;

  /// Bold heading of point 1. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'No automatic attorney-client relationship'**
  String get consultDisclaimerPoint1Title;

  /// Body of point 1. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Using Quanby Legal or its online consultation service does not, by itself, establish an attorney-client relationship with Quanby Legal or Quanby Solutions, Inc. Any attorney-client relationship arising from the consultation is solely between me and the consulting lawyer, subject to our separate engagement, applicable laws, and professional rules.'**
  String get consultDisclaimerPoint1Body;

  /// Bold heading of point 2. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Independent legal professionals'**
  String get consultDisclaimerPoint2Title;

  /// Body of point 2. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'The consulting lawyer acts in their independent professional capacity and exercises their own professional judgment. Any legal advice, opinion, or recommendation provided is solely that of the consulting lawyer and does not represent the views or position of Quanby Legal or Quanby Solutions, Inc.'**
  String get consultDisclaimerPoint2Body;

  /// Bold heading of point 3. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'No employment or agency relationship'**
  String get consultDisclaimerPoint3Title;

  /// Body of point 3. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'A lawyer’s participation in or use of the platform does not, by itself, create an employer-employee, principal-agent, partnership, joint venture, or similar relationship between the lawyer and Quanby Legal or Quanby Solutions, Inc.'**
  String get consultDisclaimerPoint3Body;

  /// Bold heading of point 4. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Independent legal advice'**
  String get consultDisclaimerPoint4Title;

  /// Body of point 4. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Quanby Legal and Quanby Solutions, Inc. do not direct, control, supervise, adopt, or guarantee the legal advice or professional judgment of any consulting lawyer.'**
  String get consultDisclaimerPoint4Body;

  /// Closing sentence above the checkbox. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'By checking this box, I confirm that I have read, understood, and agreed to this disclaimer before proceeding with the online consultation.'**
  String get consultDisclaimerClosing;

  /// Checkbox label. Web: apps/web/features/consultation/components/consultation-disclaimer.tsx (Sean fc6fa8bae, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I have read and agree to the Online Consultation Disclaimer.'**
  String get consultDisclaimerAgree;

  /// Why Send is off on the consultation review step until the disclaimer is ticked.
  ///
  /// In en, this message translates to:
  /// **'Tick the Online Consultation Disclaimer to send your request.'**
  String get consultDisclaimerRequired;

  /// Heading of the lawyer acknowledgment on a consultation quote. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Online Consultation Disclaimer and Professional Acknowledgment for Lawyers'**
  String get consultLawyerAckTitle;

  /// Lead-in to the eight points. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'As a consulting lawyer using Quanby Legal, I acknowledge and agree that:'**
  String get consultLawyerAckIntro;

  /// Bold heading of point 1. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Independent Professional Practice'**
  String get consultLawyerAckPoint1Title;

  /// Body of point 1. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I provide legal advice and services in my independent professional capacity, exercising my own professional judgment and complying with applicable laws, the Code of Professional Responsibility and Accountability, and other relevant rules governing the legal profession.'**
  String get consultLawyerAckPoint1Body;

  /// Bold heading of point 2. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Attorney-Client Relationship'**
  String get consultLawyerAckPoint2Title;

  /// Body of point 2. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Any attorney-client relationship arising from a consultation is between me and the client, subject to applicable law and professional rules. I am responsible for clarifying the scope and terms of any professional engagement.'**
  String get consultLawyerAckPoint2Body;

  /// Bold heading of point 3. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Professional Responsibility'**
  String get consultLawyerAckPoint3Title;

  /// Body of point 3. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I am solely responsible for the legal advice, opinions, recommendations, and representations I provide during the consultation. My participation in the platform does not make Quanby Legal or Quanby Solutions, Inc. the provider of my legal advice or a guarantor of my professional judgment.'**
  String get consultLawyerAckPoint3Body;

  /// Bold heading of point 4. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Confidentiality and Data Privacy'**
  String get consultLawyerAckPoint4Title;

  /// Body of point 4. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I shall protect the confidentiality of client communications and personal information and comply with applicable legal, ethical, and data privacy obligations. I shall use client information only for authorized and legitimate purposes.'**
  String get consultLawyerAckPoint4Body;

  /// Bold heading of point 5. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'No Unauthorized Recording or Disclosure'**
  String get consultLawyerAckPoint5Title;

  /// Body of point 5. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I shall not record, capture, reproduce, distribute, or disclose the consultation, including its audio, video, screenshots, or related communications, except with the required prior consent of the affected participants and where permitted by applicable law and professional rules. I shall respect the privacy and confidentiality rights of all participants.'**
  String get consultLawyerAckPoint5Body;

  /// Bold heading of point 6. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Recording and Platform Security'**
  String get consultLawyerAckPoint6Title;

  /// Body of point 6. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I shall use the platform responsibly and shall not circumvent its security features or make unauthorized copies of consultation recordings, documents, or other platform materials.'**
  String get consultLawyerAckPoint6Body;

  /// Bold heading of point 7. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Independent Relationship with the Platform'**
  String get consultLawyerAckPoint7Title;

  /// Body of point 7. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'My participation in Quanby Legal does not, by itself, create an employer-employee, partnership, joint venture, or agency relationship between me and Quanby Legal or Quanby Solutions, Inc.'**
  String get consultLawyerAckPoint7Body;

  /// Bold heading of point 8. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'Legal Consequences'**
  String get consultLawyerAckPoint8Title;

  /// Body of point 8. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I understand that violations of applicable laws, professional obligations, confidentiality requirements, or the platform’s lawful terms may result in appropriate platform measures and, where warranted, civil, administrative, or other legal consequences.'**
  String get consultLawyerAckPoint8Body;

  /// Closing sentence above the checkbox. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'By checking this box, I confirm that I have read, understood, and agreed to these terms and undertake to observe my professional and legal obligations when conducting consultations through Quanby Legal.'**
  String get consultLawyerAckClosing;

  /// Checkbox label. Web: apps/web/features/consultation/components/consultation-lawyer-disclaimer.tsx (Sean dc4097343, brand pinned to Quanby Legal by icebell f996e1706). Legal text: keep verbatim with the web.
  ///
  /// In en, this message translates to:
  /// **'I have read, understood, and agree to the Online Consultation Disclaimer and Professional Acknowledgment.'**
  String get consultLawyerAckAgree;

  /// Why Send is off on a consultation quote until the acknowledgment is ticked.
  ///
  /// In en, this message translates to:
  /// **'Tick the Professional Acknowledgment to send the quote.'**
  String get consultLawyerAckRequired;

  /// Step 4 of a consultation booking: fields of law and an optional document.
  ///
  /// In en, this message translates to:
  /// **'Details'**
  String get reqStepDetails;

  /// Heading of the fields-of-law choice on a consultation booking. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Select Fields of Legal Expertise'**
  String get reqLegalFieldsTitle;

  /// Helper under the fields-of-law heading. The web reads "Select the field that your concern falls:"; reworded for grammar and to say it is optional.
  ///
  /// In en, this message translates to:
  /// **'Choose the fields your concern falls under, so the lawyer knows what to expect. Optional.'**
  String get reqLegalFieldsIntro;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Civil & Family Law'**
  String get reqLegalFieldCivilFamily;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Corporate & Commercial Law'**
  String get reqLegalFieldCorporateCommercial;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Criminal Law'**
  String get reqLegalFieldCriminal;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Labor & Employment Law'**
  String get reqLegalFieldLaborEmployment;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Real Estate & Construction'**
  String get reqLegalFieldRealEstateConstruction;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Taxation & Regulatory Compliance'**
  String get reqLegalFieldTaxationRegulatory;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Government & Administrative Law'**
  String get reqLegalFieldGovernmentAdministrative;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Immigration & Nationality'**
  String get reqLegalFieldImmigrationNationality;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Intellectual Property & Creative Industries'**
  String get reqLegalFieldIntellectualProperty;

  /// One field of law a client can pick. The wire value is fixed in LegalField; this is only the label. Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Special Legal Services'**
  String get reqLegalFieldSpecialLegalServices;

  /// Optional free-text box under the fields of law (LEGAL_EXPERTISE_OTHER_LABELS.practiceAreas). Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Other Practice Areas'**
  String get reqLegalFieldOtherPractice;

  /// Optional free-text box under the fields of law (LEGAL_EXPERTISE_OTHER_LABELS.expertise). Mirrors the web consultation form (legal-expertise-fields-picker.tsx, Sean 1d7d150fb).
  ///
  /// In en, this message translates to:
  /// **'Other Legal Expertise'**
  String get reqLegalFieldOtherExpertise;

  /// Review row naming the fields of law the client picked for a consultation.
  ///
  /// In en, this message translates to:
  /// **'Fields of law'**
  String get reqReviewLegalFields;

  /// Line on a lawyer's consultation request card listing the client's picks, comma-separated.
  ///
  /// In en, this message translates to:
  /// **'Fields of law: {fields}'**
  String enpApptsLegalFields(String fields);

  /// Send quote form, direct payment: heading of the choice between AltPayNet e-invoice and paying the lawyer directly. Web copy.
  ///
  /// In en, this message translates to:
  /// **'How will the client pay?'**
  String get enpExtPayChannel;

  /// Send quote form: first payment channel option. Web copy.
  ///
  /// In en, this message translates to:
  /// **'AltPayNet e-invoice'**
  String get enpExtPayAltPayNetTitle;

  /// Send quote form: explains the AltPayNet e-invoice channel. Web copy.
  ///
  /// In en, this message translates to:
  /// **'The client gets an e-Snapped invoice and payment is confirmed automatically.'**
  String get enpExtPayAltPayNetBody;

  /// Send quote form: second payment channel option, the client pays the lawyer directly. Web copy.
  ///
  /// In en, this message translates to:
  /// **'External (GCash, Maya, bank transfer)'**
  String get enpExtPayExternalTitle;

  /// Send quote form: explains the external payment channel. Web copy.
  ///
  /// In en, this message translates to:
  /// **'The client pays you directly and uploads proof. You confirm the payment.'**
  String get enpExtPayExternalBody;

  /// Send quote form, external payment: label of the method dropdown.
  ///
  /// In en, this message translates to:
  /// **'Payment method'**
  String get enpExtPayMethodLabel;

  /// Send quote form, external payment: GCash method. Brand name.
  ///
  /// In en, this message translates to:
  /// **'GCash'**
  String get enpExtPayMethodGcash;

  /// Send quote form, external payment: Maya method. Brand name.
  ///
  /// In en, this message translates to:
  /// **'Maya'**
  String get enpExtPayMethodMaya;

  /// Send quote form, external payment: bank transfer method.
  ///
  /// In en, this message translates to:
  /// **'Bank transfer'**
  String get enpExtPayMethodBank;

  /// Send quote form, external payment: label of the bank name field (bank transfer only).
  ///
  /// In en, this message translates to:
  /// **'Bank name'**
  String get enpExtPayBankNameLabel;

  /// Send quote form, external payment: example in the bank name field.
  ///
  /// In en, this message translates to:
  /// **'e.g. BDO'**
  String get enpExtPayBankNameHint;

  /// Send quote form, external payment: label of the account holder name field.
  ///
  /// In en, this message translates to:
  /// **'Account name'**
  String get enpExtPayAccountNameLabel;

  /// Send quote form, external payment: label of the bank account number field.
  ///
  /// In en, this message translates to:
  /// **'Account number'**
  String get enpExtPayAccountNumberLabel;

  /// Send quote form, external payment: example in the bank account number field.
  ///
  /// In en, this message translates to:
  /// **'e.g. 0012-3456-7890'**
  String get enpExtPayAccountNumberHint;

  /// Send quote form, external payment: label of the number field for GCash or Maya.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get enpExtPayMobileNumberLabel;

  /// Send quote form, external payment: example in the GCash or Maya mobile number field.
  ///
  /// In en, this message translates to:
  /// **'09XXXXXXXXX'**
  String get enpExtPayMobileNumberHint;

  /// Send quote form, external payment: label of the free-text instructions field.
  ///
  /// In en, this message translates to:
  /// **'Instructions for the client (optional)'**
  String get enpExtPayInstructionsLabel;

  /// Send quote form, external payment: example in the instructions field.
  ///
  /// In en, this message translates to:
  /// **'e.g. Put your booking name in the reference'**
  String get enpExtPayInstructionsHint;

  /// Send quote form, external payment: footer note. Web copy.
  ///
  /// In en, this message translates to:
  /// **'These details are saved for your next quote.'**
  String get enpExtPaySavedNote;

  /// Send quote form, external payment: snackbar when the payment details are invalid. Web copy.
  ///
  /// In en, this message translates to:
  /// **'Check the payment details before sending'**
  String get enpExtPayCheckDetails;

  /// Send quote form, external payment: account name empty. Server rule, web words.
  ///
  /// In en, this message translates to:
  /// **'Account name is required'**
  String get enpExtPayErrAccountName;

  /// Send quote form, external payment: account name over 120 characters.
  ///
  /// In en, this message translates to:
  /// **'Account name must be 120 characters or fewer'**
  String get enpExtPayErrAccountNameLong;

  /// Send quote form, external payment: number empty. Server rule, web words.
  ///
  /// In en, this message translates to:
  /// **'Account number is required'**
  String get enpExtPayErrAccountNumber;

  /// Send quote form, external payment: bank account number fails the server rule. Web words.
  ///
  /// In en, this message translates to:
  /// **'Account number must be 4 to 30 digits (dashes allowed)'**
  String get enpExtPayErrBankNumber;

  /// Send quote form, external payment: GCash or Maya number fails the server rule. Web words.
  ///
  /// In en, this message translates to:
  /// **'Mobile number must be in 09XXXXXXXXX format'**
  String get enpExtPayErrMobileNumber;

  /// Send quote form, external payment: bank name empty on a bank transfer. Web words.
  ///
  /// In en, this message translates to:
  /// **'Bank name is required for bank transfer'**
  String get enpExtPayErrBankName;

  /// Send quote form, external payment: bank name over 120 characters.
  ///
  /// In en, this message translates to:
  /// **'Bank name must be 120 characters or fewer'**
  String get enpExtPayErrBankNameLong;

  /// Send quote form, external payment: instructions over 500 characters.
  ///
  /// In en, this message translates to:
  /// **'Instructions must be 500 characters or fewer'**
  String get enpExtPayErrInstructionsLong;

  /// Direct payment card on an ENP's quoted record: title. Web copy.
  ///
  /// In en, this message translates to:
  /// **'Direct payment'**
  String get enpExtPayCardTitle;

  /// Direct payment card: badge when the client sent proof.
  ///
  /// In en, this message translates to:
  /// **'Proof submitted'**
  String get enpExtPayBadgeSubmitted;

  /// Direct payment card: badge after the lawyer rejected the last proof.
  ///
  /// In en, this message translates to:
  /// **'Waiting for new proof'**
  String get enpExtPayBadgeRejected;

  /// Direct payment card: badge before any proof.
  ///
  /// In en, this message translates to:
  /// **'Waiting for payment'**
  String get enpExtPayBadgeWaiting;

  /// Direct payment card: label of the payment reference the client typed.
  ///
  /// In en, this message translates to:
  /// **'Reference no.'**
  String get enpExtPayReferenceNo;

  /// Direct payment card: label of the date the proof was sent.
  ///
  /// In en, this message translates to:
  /// **'Submitted'**
  String get enpExtPaySubmittedAt;

  /// Direct payment card: reminder above Confirm payment. Web copy.
  ///
  /// In en, this message translates to:
  /// **'Check that the amount arrived in your account before confirming.'**
  String get enpExtPayCheckAmount;

  /// Direct payment card: button that opens the client's receipt.
  ///
  /// In en, this message translates to:
  /// **'View proof'**
  String get enpExtPayViewProof;

  /// Direct payment card: button that confirms the client paid.
  ///
  /// In en, this message translates to:
  /// **'Confirm payment'**
  String get enpExtPayConfirmPayment;

  /// Direct payment card: button that opens the reject dialog.
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get enpExtPayReject;

  /// Direct payment card: snackbar after Confirm payment. Web copy without the dash.
  ///
  /// In en, this message translates to:
  /// **'Payment confirmed, the appointment is booked'**
  String get enpExtPayConfirmed;

  /// Direct payment card: snackbar when Confirm or Reject payment got no reply in time. The action may still have gone through, so it says to refresh rather than that it failed.
  ///
  /// In en, this message translates to:
  /// **'We could not confirm this yet. Pull to refresh before trying again.'**
  String get enpExtPayUnconfirmed;

  /// Reject dialog: title. Web copy.
  ///
  /// In en, this message translates to:
  /// **'Reject proof of payment'**
  String get enpExtPayRejectTitle;

  /// Reject dialog: explains why a reason is needed. Web copy.
  ///
  /// In en, this message translates to:
  /// **'Tell the client what\'s wrong so they can send a new proof.'**
  String get enpExtPayRejectBody;

  /// Reject dialog: label of the reason field.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get enpExtPayReasonLabel;

  /// Reject dialog: reason empty.
  ///
  /// In en, this message translates to:
  /// **'Tell the client what is wrong.'**
  String get enpExtPayReasonRequired;

  /// Reject dialog: reason over 500 characters.
  ///
  /// In en, this message translates to:
  /// **'Keep the reason to 500 characters or fewer.'**
  String get enpExtPayReasonTooLong;

  /// Reject dialog: button that sends the rejection. Web copy.
  ///
  /// In en, this message translates to:
  /// **'Reject proof'**
  String get enpExtPayRejectConfirm;

  /// Direct payment card: snackbar after a rejection. Web copy.
  ///
  /// In en, this message translates to:
  /// **'The client was asked to upload a new proof of payment'**
  String get enpExtPayRejected;

  /// Reject dialog: dismisses without rejecting.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get enpExtPayCancel;

  /// Direct payment card: line while waiting for a new proof. Web copy.
  ///
  /// In en, this message translates to:
  /// **'You rejected the last proof. The client can upload a new one.'**
  String get enpExtPayWaitingRejected;

  /// Direct payment card: line before any proof. Web copy.
  ///
  /// In en, this message translates to:
  /// **'The client hasn\'t uploaded proof of payment yet.'**
  String get enpExtPayWaitingNone;

  /// Proof viewer: title of the screen showing the client's receipt image.
  ///
  /// In en, this message translates to:
  /// **'Proof of payment'**
  String get enpExtPayProofTitle;

  /// Proof viewer: accessible label of the receipt image.
  ///
  /// In en, this message translates to:
  /// **'The client\'s proof of payment'**
  String get enpExtPayProofImageLabel;

  /// Proof viewer: shown when the receipt image fails to load.
  ///
  /// In en, this message translates to:
  /// **'The proof could not be loaded.'**
  String get enpExtPayProofUnavailable;

  /// Heading of the direct-payment screen, where the client pays the notary outside the app and uploads proof.
  ///
  /// In en, this message translates to:
  /// **'Pay your notary directly'**
  String get payExtTitle;

  /// Intro line above the payment details. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Your notary asked to be paid directly. Send the amount below, then upload your receipt so they can confirm your booking.'**
  String get payExtIntro;

  /// Label of the row naming the payment method (GCash, Maya or Bank transfer).
  ///
  /// In en, this message translates to:
  /// **'Pay via'**
  String get payExtRowPayVia;

  /// Label of the row naming the bank, shown for a bank transfer only.
  ///
  /// In en, this message translates to:
  /// **'Bank'**
  String get payExtRowBank;

  /// Label of the row with the name the client should send money to.
  ///
  /// In en, this message translates to:
  /// **'Account name'**
  String get payExtRowAccountName;

  /// Label of the account row for GCash or Maya, where the account is a mobile number.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get payExtRowMobile;

  /// Label of the account row for a bank transfer.
  ///
  /// In en, this message translates to:
  /// **'Account number'**
  String get payExtRowAccountNumber;

  /// Label of the row stating how much to send.
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get payExtRowAmount;

  /// Label above the notary's optional free-text instructions to the client.
  ///
  /// In en, this message translates to:
  /// **'Instructions from your notary'**
  String get payExtInstructionsLabel;

  /// Accessible label and tooltip of the copy button beside a mobile number.
  ///
  /// In en, this message translates to:
  /// **'Copy mobile number'**
  String get payExtCopyMobile;

  /// Accessible label and tooltip of the copy button beside a bank account number.
  ///
  /// In en, this message translates to:
  /// **'Copy account number'**
  String get payExtCopyAccount;

  /// Snackbar shown after the client copies the notary's account number.
  ///
  /// In en, this message translates to:
  /// **'Copied'**
  String get payExtCopied;

  /// Heading of the card shown once the client's proof is in and the notary has not confirmed it. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Waiting for your notary to confirm'**
  String get payExtSubmittedTitle;

  /// Body of the submitted card. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Proof sent (reference {reference}). Your booking is confirmed once your notary checks the payment.'**
  String payExtSubmittedBody(String reference);

  /// Heading of the card shown when the notary rejected the proof. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Your notary couldn\'t confirm the payment'**
  String get payExtRejectedTitle;

  /// Body of the rejected card when the notary gave no reason. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Please check the payment and upload a new proof.'**
  String get payExtRejectedFallback;

  /// Heading of the card shown once the notary has confirmed the direct payment. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Payment complete'**
  String get payExtPaidTitle;

  /// Body of the paid card. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Your notary confirmed your direct payment (reference {reference}).'**
  String payExtPaidBody(String reference);

  /// Body of the paid card when the server holds no reference number.
  ///
  /// In en, this message translates to:
  /// **'Your notary confirmed your direct payment.'**
  String get payExtPaidBodyNoReference;

  /// Label of the field where the client types the payment's reference number. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Reference number'**
  String get payExtReferenceLabel;

  /// Example shown inside the reference number field. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'e.g. 1234 567 890123'**
  String get payExtReferenceHint;

  /// Label of the receipt picker. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Receipt or screenshot'**
  String get payExtReceiptLabel;

  /// Helper under the receipt picker naming the accepted types and size. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'PDF, PNG, JPG, or WEBP up to 10MB.'**
  String get payExtReceiptHelper;

  /// Button that opens the phone's file picker to attach the receipt.
  ///
  /// In en, this message translates to:
  /// **'Choose a file'**
  String get payExtChooseFile;

  /// Button that opens the camera to photograph a paper receipt.
  ///
  /// In en, this message translates to:
  /// **'Take a photo'**
  String get payExtTakePhoto;

  /// Line naming the receipt the client attached.
  ///
  /// In en, this message translates to:
  /// **'Attached: {name}'**
  String payExtFileChosen(String name);

  /// Line shown instead of the file name when the attached receipt is a photo whose name is the picker's temporary one.
  ///
  /// In en, this message translates to:
  /// **'Photo attached'**
  String get payExtPhotoChosen;

  /// Primary button that sends the receipt and reference to the notary. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Submit proof of payment'**
  String get payExtSubmit;

  /// Label of the submit button while the receipt uploads. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Uploading…'**
  String get payExtUploading;

  /// Label of the submit button while the proof is sent to the notary. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get payExtSending;

  /// Validation message when no receipt is attached. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Attach a screenshot or receipt of your payment.'**
  String get payExtErrorFile;

  /// Validation message when the reference number is empty. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Enter the reference number from your payment.'**
  String get payExtErrorReference;

  /// Validation message when the attached receipt is larger than the upload limit.
  ///
  /// In en, this message translates to:
  /// **'That file is over 10MB. Choose a smaller one.'**
  String get payExtErrorFileTooLarge;

  /// Validation message when the attached receipt is of a type the server refuses.
  ///
  /// In en, this message translates to:
  /// **'Choose a PDF, PNG, JPG, or WEBP file.'**
  String get payExtErrorFileType;

  /// Shown under the receipt picker when the phone's picker could not run.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t open your files. Try again, or add your receipt another way.'**
  String get payExtErrorPicker;

  /// Snackbar shown after the proof is sent. Web: apps/web direct-payment client panel (merged backend); copy verbatim.
  ///
  /// In en, this message translates to:
  /// **'Proof of payment sent to your notary'**
  String get payExtSent;

  /// Secondary button that re-reads whether the notary has confirmed the payment.
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get payExtCheckAgain;

  /// Primary button on the direct-payment screen once there is nothing left for the client to send.
  ///
  /// In en, this message translates to:
  /// **'Back to my quote'**
  String get payExtBack;

  /// Reason the quote's pay control is unavailable when the payments module is switched off.
  ///
  /// In en, this message translates to:
  /// **'Payments are paused right now. Your notary\'s quote is still waiting, so please check back soon.'**
  String get payExtPaused;

  /// Name of the GCash payment method, as the server labels it.
  ///
  /// In en, this message translates to:
  /// **'GCash'**
  String get payExtMethodGcash;

  /// Name of the Maya payment method, as the server labels it.
  ///
  /// In en, this message translates to:
  /// **'Maya'**
  String get payExtMethodMaya;

  /// Name of the bank transfer payment method, as the server labels it.
  ///
  /// In en, this message translates to:
  /// **'Bank transfer'**
  String get payExtMethodBank;

  /// Direct-payment receipt: pick a screenshot from the photo library (the usual case for GCash, Maya or bank app receipts).
  ///
  /// In en, this message translates to:
  /// **'Choose from photos'**
  String get payExtChoosePhoto;

  /// SHIP-13 — a 403 "Terms acceptance required" from the server, mapped to FailureKind.termsRequired. The user can fix it themselves, so the words say how.
  ///
  /// In en, this message translates to:
  /// **'Accept the terms first'**
  String get shellErrorTermsTitle;

  /// SHIP-13 — body of the terms-not-accepted failure.
  ///
  /// In en, this message translates to:
  /// **'This needs your agreement to the Terms of Use and the Privacy Policy. Accept them, then try again.'**
  String get shellErrorTermsBody;

  /// SHIP-13 — heading of the step that asks a signed-in account to accept the Terms of Use and the Privacy Policy.
  ///
  /// In en, this message translates to:
  /// **'Before you continue'**
  String get termsGateTitle;

  /// SHIP-13 — explanation under the heading of the terms acceptance step.
  ///
  /// In en, this message translates to:
  /// **'NotarioPH needs your agreement to its Terms of Use and Privacy Policy before you can use the app. Read them first, then accept to continue.'**
  String get termsGateBody;

  /// SHIP-13 — opens the Terms of Use from the terms acceptance step.
  ///
  /// In en, this message translates to:
  /// **'Read the Terms of Use'**
  String get termsGateReadTerms;

  /// SHIP-13 — opens the Privacy Policy from the terms acceptance step.
  ///
  /// In en, this message translates to:
  /// **'Read the Privacy Policy'**
  String get termsGateReadPrivacy;

  /// SHIP-13 — label of the consent checkbox on the terms acceptance step.
  ///
  /// In en, this message translates to:
  /// **'I have read and agree to the Terms of Use and the Privacy Policy.'**
  String get termsGateAgree;

  /// MQA-13 AG — the terms step for an account that already ticked the box on this phone; the server records the acceptance only after identity verification.
  ///
  /// In en, this message translates to:
  /// **'You agreed to the Terms of Use and the Privacy Policy on {date}. We record it once your identity is verified, so that comes next.'**
  String termsGateAgreedBody(String date);

  /// MQA-13 AG — the terms step's button once the user has already agreed: what is left is the identity check.
  ///
  /// In en, this message translates to:
  /// **'Verify my identity'**
  String get termsGateVerifyIdentity;

  /// SHIP-13 — the button that records the acceptance.
  ///
  /// In en, this message translates to:
  /// **'Accept and continue'**
  String get termsGateAccept;

  /// SHIP-13 — why the Accept and continue button is unavailable until the consent box is ticked (SF-08).
  ///
  /// In en, this message translates to:
  /// **'Tick the box above to continue.'**
  String get termsGateAcceptDisabled;

  /// SHIP-13 — a 403 "Complete identity verification before entering the platform." from the server, mapped to FailureKind.identityUnverified. The user can fix it themselves, so the words say how.
  ///
  /// In en, this message translates to:
  /// **'Verify your identity first'**
  String get shellErrorIdentityTitle;

  /// SHIP-13 — body of the identity-not-verified failure.
  ///
  /// In en, this message translates to:
  /// **'This needs your identity to be verified. Complete the identity check, then try again.'**
  String get shellErrorIdentityBody;

  /// Send quote form — error when the rate-or-reason field holds only the word Other.
  ///
  /// In en, this message translates to:
  /// **'Enter the reason. “Other” alone is not enough.'**
  String get enpQuoteFeeRemarksOther;

  /// Send quote form — error when a document arrives with an act this form cannot quote, such as a certified true copy.
  ///
  /// In en, this message translates to:
  /// **'Choose a notarial act.'**
  String get enpQuoteActRequired;

  /// Send quote form — payment channel: PayMongo hosted checkout.
  ///
  /// In en, this message translates to:
  /// **'Card or QR Ph (PayMongo)'**
  String get enpQuoteChannelPaymongoTitle;

  /// Send quote form — hint under the PayMongo channel.
  ///
  /// In en, this message translates to:
  /// **'Client pays by card or QR Ph on PayMongo Hosted Checkout.'**
  String get enpQuoteChannelPaymongoBody;

  /// Send quote form — payment channel: the client picks among the notary's methods.
  ///
  /// In en, this message translates to:
  /// **'Client chooses'**
  String get enpQuoteChannelClientTitle;

  /// Send quote form — hint under the client-chooses channel.
  ///
  /// In en, this message translates to:
  /// **'The client picks how to pay. Add your GCash, Maya or bank details below if you also take direct payment.'**
  String get enpQuoteChannelClientBody;

  /// Send quote form — payment channel: cash.
  ///
  /// In en, this message translates to:
  /// **'Cash'**
  String get enpQuoteChannelCashTitle;

  /// Send quote form — hint under the cash channel.
  ///
  /// In en, this message translates to:
  /// **'The client pays you in cash. No e-invoice and no proof upload.'**
  String get enpQuoteChannelCashBody;

  /// Send quote form — payment channel: company retainer billing.
  ///
  /// In en, this message translates to:
  /// **'Billing arrangement (paid outside NotarioPH)'**
  String get enpQuoteChannelBillingTitle;

  /// Send quote form — hint under the billing channel.
  ///
  /// In en, this message translates to:
  /// **'A company’s monthly retainer covers this quote.'**
  String get enpQuoteChannelBillingBody;

  /// Send quote form — label of the retainer company picker.
  ///
  /// In en, this message translates to:
  /// **'Billing company'**
  String get enpQuoteBillingCompanyLabel;

  /// Send quote form — retainer company option with what is left this month.
  ///
  /// In en, this message translates to:
  /// **'{company} · ₱{remaining} left'**
  String enpQuoteBillingCompanyOption(String company, int remaining);

  /// Send quote form — shown when billing is chosen but no retainer exists.
  ///
  /// In en, this message translates to:
  /// **'No company with a monthly retainer yet. Set one up on the web, then send the quote.'**
  String get enpQuoteBillingNone;

  /// Send quote form — load failure for retainer companies.
  ///
  /// In en, this message translates to:
  /// **'Billing companies could not be loaded.'**
  String get enpQuoteBillingLoadFailed;

  /// Send quote form — send-blocker when the quote is above what is left on the retainer.
  ///
  /// In en, this message translates to:
  /// **'Document fees exceed the retainer remaining this month.'**
  String get enpQuoteBillingExceeds;

  /// Send quote form — shown instead of payment channels on a ₱0 notarization quote.
  ///
  /// In en, this message translates to:
  /// **'₱0 quote: the notarial fee is waived and nothing is collected.'**
  String get enpQuoteWaivedNote;

  /// Send quote form — heading of the signer editor.
  ///
  /// In en, this message translates to:
  /// **'Signers ({count})'**
  String enpQuoteSignersTitle(int count);

  /// Send quote form — helper of the signer editor.
  ///
  /// In en, this message translates to:
  /// **'From the client’s upload. Check each name and email; add or remove signers if needed. Invitations go out only after the client accepts and pays this quote.'**
  String get enpQuoteSignersHelp;

  /// Send quote form — helper when the notary must fill in the signers.
  ///
  /// In en, this message translates to:
  /// **'The client gave only the number of signers. Ask the client in the chat for each signer’s full legal name and email, then fill them in here.'**
  String get enpQuoteSignersAwaiting;

  /// Send quote form — badge on the client's own signer row.
  ///
  /// In en, this message translates to:
  /// **'Uploader'**
  String get enpQuoteSignerUploader;

  /// Send quote form — badge on a client who is not a signer.
  ///
  /// In en, this message translates to:
  /// **'Uploader · not signing'**
  String get enpQuoteSignerUploaderNotSigning;

  /// Send quote form — signer name field.
  ///
  /// In en, this message translates to:
  /// **'Full legal name'**
  String get enpQuoteSignerNameLabel;

  /// Send quote form — signer email field.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get enpQuoteSignerEmailLabel;

  /// Send quote form — signer role dropdown.
  ///
  /// In en, this message translates to:
  /// **'Role'**
  String get enpQuoteSignerRoleLabel;

  /// Send quote form — signer role: client.
  ///
  /// In en, this message translates to:
  /// **'Client'**
  String get enpQuoteSignerRoleClient;

  /// Send quote form — signer role: witness.
  ///
  /// In en, this message translates to:
  /// **'Witness'**
  String get enpQuoteSignerRoleWitness;

  /// Send quote form — per-signer status on a pre-signed document.
  ///
  /// In en, this message translates to:
  /// **'Signing status'**
  String get enpQuoteSignerStatusLabel;

  /// Send quote form — signer already signed.
  ///
  /// In en, this message translates to:
  /// **'Pre-signed'**
  String get enpQuoteSignerStatusSigned;

  /// Send quote form — signer signs during the session.
  ///
  /// In en, this message translates to:
  /// **'Unsigned'**
  String get enpQuoteSignerStatusToSign;

  /// Send quote form — adds a signer row.
  ///
  /// In en, this message translates to:
  /// **'Add signer'**
  String get enpQuoteAddSigner;

  /// Send quote form — removes a signer row.
  ///
  /// In en, this message translates to:
  /// **'Remove signer'**
  String get enpQuoteRemoveSigner;

  /// Send quote form — signer list error.
  ///
  /// In en, this message translates to:
  /// **'Add at least one signer for this document.'**
  String get enpQuoteSignerErrorNone;

  /// Send quote form — signer list error.
  ///
  /// In en, this message translates to:
  /// **'Signer {number}: enter the full name.'**
  String enpQuoteSignerErrorName(int number);

  /// Send quote form — signer list error.
  ///
  /// In en, this message translates to:
  /// **'Signer {number}: enter a valid email address.'**
  String enpQuoteSignerErrorEmail(int number);

  /// Send quote form — signer list error.
  ///
  /// In en, this message translates to:
  /// **'Signer {number}: use the signer’s own email, not the client’s.'**
  String enpQuoteSignerErrorOwnEmail(int number);

  /// Send quote form — signer list error.
  ///
  /// In en, this message translates to:
  /// **'Signer {number}: that email is already used for another signer.'**
  String enpQuoteSignerErrorDuplicate(int number);

  /// Request wizard — helper under the signer count heading.
  ///
  /// In en, this message translates to:
  /// **'Count everyone who signs. Your notary adds their names on the quote.'**
  String get reqSignersHelp;

  /// Request wizard — the chosen signer count.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, one{{count} signer} other{{count} signers}}'**
  String reqSignersCount(int count);

  /// Request wizard — tooltip of the minus button.
  ///
  /// In en, this message translates to:
  /// **'One signer fewer'**
  String get reqSignersFewer;

  /// Request wizard — tooltip of the plus button.
  ///
  /// In en, this message translates to:
  /// **'One signer more'**
  String get reqSignersMore;

  /// Request wizard — the client only requests the notarization.
  ///
  /// In en, this message translates to:
  /// **'I am not a signer'**
  String get reqSignersNotMe;

  /// Request wizard — heading of the video session length choice.
  ///
  /// In en, this message translates to:
  /// **'Session length'**
  String get reqSessionLengthTitle;

  /// Request wizard — a session length choice.
  ///
  /// In en, this message translates to:
  /// **'{minutes} minutes'**
  String reqSessionLengthOption(int minutes);

  /// Upload — notice after a signed PDF is stored.
  ///
  /// In en, this message translates to:
  /// **'This PDF already has digital signatures. They were kept as they are.'**
  String get docPriorSignaturesNotice;

  /// Upload — the server refused an encrypted PDF.
  ///
  /// In en, this message translates to:
  /// **'This PDF is password-protected. Remove the password, then upload it again.'**
  String get docRejectEncryptedPdf;

  /// App header — tooltip of the menu button that opens the drawer.
  ///
  /// In en, this message translates to:
  /// **'Open menu'**
  String get navDrawerOpen;

  /// Menu drawer — label under the logo for a client.
  ///
  /// In en, this message translates to:
  /// **'Client Portal'**
  String get navDrawerClientPortal;

  /// Menu drawer — label under the logo for a notary.
  ///
  /// In en, this message translates to:
  /// **'ENP Portal'**
  String get navDrawerEnpPortal;

  /// Menu drawer — section heading.
  ///
  /// In en, this message translates to:
  /// **'Overview'**
  String get navDrawerOverview;

  /// Menu drawer — section heading for a client.
  ///
  /// In en, this message translates to:
  /// **'Notarization'**
  String get navDrawerNotarization;

  /// Menu drawer — section heading for a notary.
  ///
  /// In en, this message translates to:
  /// **'Notary work'**
  String get navDrawerNotaryWork;

  /// Menu drawer — section heading for a notary's own documents.
  ///
  /// In en, this message translates to:
  /// **'My documents'**
  String get navDrawerMyDocuments;

  /// Menu drawer — section heading.
  ///
  /// In en, this message translates to:
  /// **'Account and tools'**
  String get navDrawerTools;

  /// Menu drawer — the messages destination.
  ///
  /// In en, this message translates to:
  /// **'QChat'**
  String get navDrawerMessages;

  /// Menu drawer — the settings destination.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get navDrawerSettings;

  /// Add document screen — heading of the dashed upload area.
  ///
  /// In en, this message translates to:
  /// **'Attach documents'**
  String get docAttachTitle;

  /// Add document screen — accepted file types under the upload heading.
  ///
  /// In en, this message translates to:
  /// **'PDF, Office documents or images'**
  String get docAttachHelp;

  /// Client requests list: the button that starts a new request by adding a document, as on web.
  ///
  /// In en, this message translates to:
  /// **'Upload a document'**
  String get docListUploadAction;

  /// Documents tab, notary account: the button that sends the notary's own document to another notary, as on web.
  ///
  /// In en, this message translates to:
  /// **'Upload for yourself'**
  String get docListUploadForYourselfAction;

  /// VD-26: the QChat tab in the client bottom bar.
  ///
  /// In en, this message translates to:
  /// **'QChat'**
  String get navQchat;

  /// VD-26: the Others tab in the client bottom bar.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get navOthers;

  /// VD-26: what a screen reader says for the centre + button, which starts a new notarisation request.
  ///
  /// In en, this message translates to:
  /// **'New request'**
  String get navCreateRequest;

  /// VD-26: the title of the Others screen.
  ///
  /// In en, this message translates to:
  /// **'Others'**
  String get othersTitle;

  /// VD-26: the small chip beside the name on the Others account card, shown only when the identity is verified.
  ///
  /// In en, this message translates to:
  /// **'Verified'**
  String get othersVerified;

  /// VD-26: category header on the Others screen.
  ///
  /// In en, this message translates to:
  /// **'Appearance'**
  String get othersSectionAppearance;

  /// VD-26: category header on the Others screen.
  ///
  /// In en, this message translates to:
  /// **'Sounds and vibration'**
  String get othersSectionSounds;

  /// VD-26: category header on the Others screen.
  ///
  /// In en, this message translates to:
  /// **'Notifications and privacy'**
  String get othersSectionNotifications;

  /// VD-26: category header on the Others screen.
  ///
  /// In en, this message translates to:
  /// **'About us'**
  String get othersSectionAbout;

  /// VD-26: the Others row that opens the sign-in security (email code) setting.
  ///
  /// In en, this message translates to:
  /// **'MFA'**
  String get othersMfa;

  /// VD-26: the Others row that opens Help.
  ///
  /// In en, this message translates to:
  /// **'Help me'**
  String get othersHelpMe;

  /// VD-29 — accessible label of the X that closes the client service sheet.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get serviceSelectClose;

  /// VD-29 — first line of the heading on the notarization documents step in the top sheet.
  ///
  /// In en, this message translates to:
  /// **'Add your'**
  String get addDocumentsTitleLine1;

  /// VD-29 — second line of the heading on the notarization documents step in the top sheet.
  ///
  /// In en, this message translates to:
  /// **'documents'**
  String get addDocumentsTitleLine2;

  /// VD-29 — accepted types and the per-request upload limit, from the draft's uploadLimitMb.
  ///
  /// In en, this message translates to:
  /// **'PDF, Word or photos. Up to {limit} MB each.'**
  String addDocumentsSubline(int limit);

  /// VD-29 — the dashed tile that opens the upload options when no document is attached yet.
  ///
  /// In en, this message translates to:
  /// **'Upload document'**
  String get addDocumentsUpload;

  /// VD-29 — the dashed tile under the attached documents.
  ///
  /// In en, this message translates to:
  /// **'Upload another document'**
  String get addDocumentsUploadAnother;

  /// VD-29 — page count on a document card.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 page} other{{count} pages}}'**
  String addDocumentsPages(int count);

  /// VD-29 — shown on a document card when the stored file is a PDF.
  ///
  /// In en, this message translates to:
  /// **'Converted to PDF'**
  String get addDocumentsConverted;

  /// VD-29 — opens the camera in the upload options sheet.
  ///
  /// In en, this message translates to:
  /// **'Take a photo'**
  String get uploadOptionTakePhoto;

  /// VD-29 — opens the file picker in the upload options sheet.
  ///
  /// In en, this message translates to:
  /// **'Choose from files'**
  String get uploadOptionChooseFiles;

  /// VD-29 v6 — label in the notch of the optional purpose field on a document card.
  ///
  /// In en, this message translates to:
  /// **'Purpose of notarization (optional)'**
  String get addDocumentsPurposeOptional;

  /// VD-29 v6 — hint in the optional purpose field.
  ///
  /// In en, this message translates to:
  /// **'e.g. Bank requirement'**
  String get addDocumentsPurposeExample;

  /// VD-29 v6 — the eye button on a document card.
  ///
  /// In en, this message translates to:
  /// **'View document'**
  String get addDocumentsView;

  /// VD-29 v6 — status on a card whose Word file or photo is being uploaded and converted.
  ///
  /// In en, this message translates to:
  /// **'Converting to PDF'**
  String get addDocumentsConverting;

  /// VD-29 v6 — status on a card whose PDF is being uploaded.
  ///
  /// In en, this message translates to:
  /// **'Uploading'**
  String get addDocumentsUploading;

  /// VD-29 v6 — shown on the preview page when the file cannot be read.
  ///
  /// In en, this message translates to:
  /// **'This document couldn\'t be opened.'**
  String get documentPreviewUnavailable;

  /// VD-29 v6 — shown on the preview page when no purpose was entered.
  ///
  /// In en, this message translates to:
  /// **'Not given'**
  String get documentPreviewNoPurpose;

  /// VD-29 v6 — progress line on a card still uploading.
  ///
  /// In en, this message translates to:
  /// **'{percent}% · {status}'**
  String addDocumentsProgress(int percent, String status);

  /// VD-29 — title of the session mode bottom sheet opened after Notarization.
  ///
  /// In en, this message translates to:
  /// **'Choose your session mode'**
  String get sessionModeTitle;

  /// VD-29 B — subtitle of the Online card.
  ///
  /// In en, this message translates to:
  /// **'Video call with your notary'**
  String get sessionModeOnlineSubtitle;

  /// VD-29 B — subtitle of the In person card.
  ///
  /// In en, this message translates to:
  /// **'Visit your notary\'s office'**
  String get sessionModeInPersonSubtitle;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Document details'**
  String get documentDetailsTitle;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Number of signers'**
  String get documentDetailsSignersTitle;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Count yourself and everyone else who signs this document.'**
  String get documentDetailsSignersHelper;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Fewer signers'**
  String get documentDetailsFewerSigners;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'More signers'**
  String get documentDetailsMoreSigners;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'I am not a signer'**
  String get documentDetailsNotSignerTitle;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Tick this if you won\'t sign. You won\'t need to join the session.'**
  String get documentDetailsNotSignerHelper;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Document {index} of {total}'**
  String documentDetailsPosition(int index, int total);

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get documentDetailsDocuments;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'{set} of {total} set'**
  String documentDetailsSetCount(int set, int total);

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 signer} other{{count} signers}} · Set'**
  String documentDetailsSignersSet(int count);

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Not set yet'**
  String get documentDetailsNotSet;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Next document'**
  String get documentDetailsNextDocument;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Send request'**
  String get documentDetailsSendRequest;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Delete this document?'**
  String get documentDetailsDeleteTitle;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'It will be removed from this request.'**
  String get documentDetailsDeleteBody;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get documentDetailsDelete;

  /// VD-29 step 4 — Document details.
  ///
  /// In en, this message translates to:
  /// **'Your request could not be sent. Please try again.'**
  String get documentDetailsSendFailed;

  /// VD-29 preferred appointment sheet on step 2.
  ///
  /// In en, this message translates to:
  /// **'Set preferred appointment'**
  String get preferredAppointmentButton;

  /// VD-29 preferred appointment sheet on step 2.
  ///
  /// In en, this message translates to:
  /// **'Preferred appointment'**
  String get preferredAppointmentTitle;

  /// VD-29 preferred appointment sheet on step 2.
  ///
  /// In en, this message translates to:
  /// **'Time'**
  String get preferredAppointmentTime;

  /// VD-29 preferred appointment sheet on step 2.
  ///
  /// In en, this message translates to:
  /// **'Pick a time'**
  String get preferredAppointmentPickTime;

  /// VD-29 preferred appointment sheet on step 2.
  ///
  /// In en, this message translates to:
  /// **'Choose an appointment time that hasn\'t passed yet.'**
  String get preferredAppointmentPast;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'Waiting for notary to accept'**
  String get requestDetailWaitingTitle;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'hours left to find a notary'**
  String get requestDetailHoursLeft;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'We\'ll notify you once a notary is ready.'**
  String get requestDetailWaitingBody;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'Approved by notary'**
  String get requestDetailApprovedChip;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'Review quote unlocks once the notary sends a quote.'**
  String get requestDetailQuoteLocked;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'Review quote'**
  String get requestDetailReviewQuote;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'Saved to your phone.'**
  String get requestDetailDownloaded;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t save that document just now. Please try again.'**
  String get requestDetailDownloadFailed;

  /// VD-29 request detail page.
  ///
  /// In en, this message translates to:
  /// **'Request sent {when}'**
  String requestDetailSentAt(String when);

  /// ENP appointments — badge on a Certified True Copy request.
  ///
  /// In en, this message translates to:
  /// **'Certified copy request'**
  String get enpCtcBadge;

  /// ENP appointments — shown where a CTC request's actions would be.
  ///
  /// In en, this message translates to:
  /// **'CTC requests are handled on the web for now.'**
  String get enpCtcHandledOnWeb;

  /// Button in the Submit proof of payment sheet that opens the upload options (take a photo or choose a file).
  ///
  /// In en, this message translates to:
  /// **'Attach receipt or screenshot'**
  String get proofSheetAttach;

  /// Button in the Submit proof of payment sheet once a receipt is attached.
  ///
  /// In en, this message translates to:
  /// **'Replace receipt'**
  String get proofSheetReplace;

  /// Sticky submit button of the Submit proof of payment sheet. Web mobile sheet footer: Submit.
  ///
  /// In en, this message translates to:
  /// **'Submit'**
  String get proofSheetSubmit;

  /// Status on the quote screen after the client submitted proof of a direct payment.
  ///
  /// In en, this message translates to:
  /// **'Proof submitted, waiting for notary to confirm'**
  String get proofSheetWaiting;

  /// Sticky button on the quote screen after the notary rejected the client's proof.
  ///
  /// In en, this message translates to:
  /// **'Submit new proof of payment'**
  String get proofSheetResubmit;

  /// VD-29: the assigned notary's commission validity on the approved request detail page, from the public profile.
  ///
  /// In en, this message translates to:
  /// **'Commission valid until {date}'**
  String requestDetailEnpCommissionUntil(String date);

  /// VD-29 review quote redesign.
  ///
  /// In en, this message translates to:
  /// **'Payment method'**
  String get reqQuoteMethodTitle;

  /// VD-29 review quote redesign.
  ///
  /// In en, this message translates to:
  /// **'Card'**
  String get reqQuoteMethodCard;

  /// VD-29 review quote redesign.
  ///
  /// In en, this message translates to:
  /// **'QR Ph'**
  String get reqQuoteMethodQrPh;

  /// VD-29 review quote redesign.
  ///
  /// In en, this message translates to:
  /// **'Direct payment'**
  String get reqQuoteMethodDirect;

  /// VD-29 review quote redesign.
  ///
  /// In en, this message translates to:
  /// **'Pay your notary directly, then upload proof'**
  String get reqQuoteMethodDirectCaption;

  /// VD-29 review quote redesign.
  ///
  /// In en, this message translates to:
  /// **'Not available for this notary'**
  String get reqQuoteMethodUnavailable;

  /// VD-29 request detail documents sheet: replaces one document after the notary approved.
  ///
  /// In en, this message translates to:
  /// **'Replace'**
  String get requestDetailReplace;

  /// VD-29 request detail page: the top bar title.
  ///
  /// In en, this message translates to:
  /// **'Request'**
  String get requestDetailTopTitle;

  /// VD-29 approved request: label of the assigned notary card.
  ///
  /// In en, this message translates to:
  /// **'Your notary'**
  String get requestDetailYourNotary;

  /// VD-29 Review quote sheet: the bold total row of the fee summary.
  ///
  /// In en, this message translates to:
  /// **'Total'**
  String get reqQuoteSummaryTotal;

  /// VD-29: card at the top of the quote sheet once the notary confirmed the direct payment.
  ///
  /// In en, this message translates to:
  /// **'Payment confirmed'**
  String get reqQuotePaymentConfirmed;

  /// VD-29: guide card under Payment confirmed.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the notary to start the session'**
  String get reqQuoteWaitingForSession;

  /// VD-29: replaces Check again once the notary started the REN.
  ///
  /// In en, this message translates to:
  /// **'Join session'**
  String get reqQuoteJoinSession;

  /// VD-29: replaces the Approved by notary card once the REN started.
  ///
  /// In en, this message translates to:
  /// **'ENP is waiting for you'**
  String get requestDetailEnpWaiting;

  /// VD-29 mockup v3: left card of the + fan.
  ///
  /// In en, this message translates to:
  /// **'Notarize'**
  String get serviceFanNotarize;

  /// VD-29 mockup v3: right card of the + fan, disabled.
  ///
  /// In en, this message translates to:
  /// **'Notarial request'**
  String get serviceFanNotarialRequest;

  /// VD-29 mockup v3: caption under Notarial request.
  ///
  /// In en, this message translates to:
  /// **'Coming soon'**
  String get serviceFanComingSoon;

  /// VD-29 mockup v3: the nav centre button while the + fan is open.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get serviceFanClose;

  /// VD-29: card on the quote sheet after the proof is in, before the notary confirms it.
  ///
  /// In en, this message translates to:
  /// **'Waiting for your notary to confirm your payment'**
  String get reqQuoteWaitingForConfirmation;

  /// Client home redesign: heading of the ENP and lawyer section, and the View all page title.
  ///
  /// In en, this message translates to:
  /// **'Our ENPs'**
  String get clientHomeOurEnps;

  /// Client home redesign: link to the full list.
  ///
  /// In en, this message translates to:
  /// **'View all'**
  String get clientHomeViewAll;

  /// Client home redesign: heading of the recent requests list.
  ///
  /// In en, this message translates to:
  /// **'Recent transactions'**
  String get clientHomeRecentTransactions;

  /// Client home redesign: heading of the scheduled sessions list.
  ///
  /// In en, this message translates to:
  /// **'Upcoming sessions'**
  String get clientHomeUpcomingSessions;

  /// Client home redesign: Recent transactions when the list is empty.
  ///
  /// In en, this message translates to:
  /// **'No transactions yet.'**
  String get clientHomeNoTransactions;

  /// Client home redesign: tooltip of the QR scanner button in the top bar.
  ///
  /// In en, this message translates to:
  /// **'Scan a QR code'**
  String get clientHomeScanQr;

  /// Client home redesign: Our ENPs when the directory is empty.
  ///
  /// In en, this message translates to:
  /// **'No ENPs to show yet.'**
  String get clientHomeDirectoryEmpty;

  /// Client home redesign: Our ENPs when the directory could not be read.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load the ENPs.'**
  String get clientHomeDirectoryFailed;

  /// Client home redesign: retry after a failed load.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get clientHomeRetry;

  /// Client home redesign: role chip for a commissioned notary.
  ///
  /// In en, this message translates to:
  /// **'ENP'**
  String get directoryRoleEnp;

  /// Client home redesign: role chip for a lawyer.
  ///
  /// In en, this message translates to:
  /// **'Lawyer'**
  String get directoryRoleLawyer;

  /// Client home redesign: the Book button on an ENP or lawyer card.
  ///
  /// In en, this message translates to:
  /// **'Book'**
  String get directoryBook;

  /// Client home redesign: spoken label of the green online dot.
  ///
  /// In en, this message translates to:
  /// **'Online now'**
  String get directoryOnline;

  /// Client home redesign: how many more specializations are not shown.
  ///
  /// In en, this message translates to:
  /// **'+{count}'**
  String directoryMoreCount(int count);

  /// Client home redesign: View all and Book sheet tab.
  ///
  /// In en, this message translates to:
  /// **'Notarization'**
  String get directoryTabNotarization;

  /// Client home redesign: View all and Book sheet tab.
  ///
  /// In en, this message translates to:
  /// **'Consultation'**
  String get directoryTabConsultation;

  /// Client home redesign: View all search field.
  ///
  /// In en, this message translates to:
  /// **'Search by name or city'**
  String get directorySearchHint;

  /// Client home redesign: tooltip of the filter button left of the search field.
  ///
  /// In en, this message translates to:
  /// **'Filter by specialization'**
  String get directoryFilter;

  /// Client home redesign: title of the specialization filter sheet.
  ///
  /// In en, this message translates to:
  /// **'Specializations'**
  String get directoryFilterTitle;

  /// Client home redesign: first chip once specializations are selected.
  ///
  /// In en, this message translates to:
  /// **'{count} selected'**
  String directorySelectedCount(int count);

  /// Client home redesign: title of the bubble listing the selected chips.
  ///
  /// In en, this message translates to:
  /// **'Selected specializations'**
  String get directorySelectedTitle;

  /// Client home redesign: clears every selected specialization.
  ///
  /// In en, this message translates to:
  /// **'Clear all'**
  String get directoryClearAll;

  /// Client home redesign: spoken label of a selected chip's x.
  ///
  /// In en, this message translates to:
  /// **'Remove {name}'**
  String directoryRemoveChip(String name);

  /// Client home redesign: View all when the search and filters match nobody.
  ///
  /// In en, this message translates to:
  /// **'No one matches your search.'**
  String get directoryNoResults;

  /// Client home redesign: Book sheet appointment card title.
  ///
  /// In en, this message translates to:
  /// **'Select an appointment'**
  String get bookSheetSelectAppointment;

  /// Client home redesign: Book sheet time zone line.
  ///
  /// In en, this message translates to:
  /// **'Asia/Manila (GMT+8)'**
  String get bookSheetTimeZone;

  /// Client home redesign: a date card with open times.
  ///
  /// In en, this message translates to:
  /// **'Available'**
  String get bookSheetAvailable;

  /// Client home redesign: a date card with no open times.
  ///
  /// In en, this message translates to:
  /// **'Unavailable'**
  String get bookSheetUnavailable;

  /// Client home redesign: heading of the time grid.
  ///
  /// In en, this message translates to:
  /// **'Available times'**
  String get bookSheetAvailableTimes;

  /// Client home redesign: the selected date has no open times.
  ///
  /// In en, this message translates to:
  /// **'No open times on this day.'**
  String get bookSheetNoTimes;

  /// Client home redesign: the open times could not be read.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load the open times.'**
  String get bookSheetSlotsFailed;

  /// Client home redesign: previous arrow of the date strip.
  ///
  /// In en, this message translates to:
  /// **'Earlier dates'**
  String get bookSheetEarlierDates;

  /// Client home redesign: next arrow of the date strip.
  ///
  /// In en, this message translates to:
  /// **'Later dates'**
  String get bookSheetLaterDates;

  /// Client home redesign: disabled Continue before a time is picked.
  ///
  /// In en, this message translates to:
  /// **'Select a time to continue'**
  String get bookSheetSelectTime;

  /// Client home redesign: Continue once a time is picked.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get bookSheetContinue;

  /// Client home redesign: helper under Continue.
  ///
  /// In en, this message translates to:
  /// **'You\'ll confirm your details on the next step.'**
  String get bookSheetConfirmNext;

  /// Client home redesign: spoken label of the profile QR.
  ///
  /// In en, this message translates to:
  /// **'Profile QR code'**
  String get bookSheetProfileQr;

  /// Book sheet: shown beside the profile QR when the person has no bionote.
  ///
  /// In en, this message translates to:
  /// **'No bionote'**
  String get bookSheetNoBionote;

  /// Client home redesign: title of the page that shows a non notario.ph QR.
  ///
  /// In en, this message translates to:
  /// **'Scanned QR code'**
  String get qrContentTitle;

  /// Client home redesign: intro on the scanned content page.
  ///
  /// In en, this message translates to:
  /// **'This code doesn\'t open anything in the app. Here\'s what it says:'**
  String get qrContentBody;

  /// Client home redesign: copies the scanned content.
  ///
  /// In en, this message translates to:
  /// **'Copy'**
  String get qrContentCopy;

  /// Client home redesign: after copying the scanned content.
  ///
  /// In en, this message translates to:
  /// **'Copied'**
  String get qrContentCopied;

  /// Client redesign filter sheet: centred title.
  ///
  /// In en, this message translates to:
  /// **'Filter'**
  String get clientFilterTitle;

  /// Client redesign filter sheet: spoken label of the X at the top left.
  ///
  /// In en, this message translates to:
  /// **'Close filters'**
  String get clientFilterClose;

  /// Client redesign filter sheet: clears every selection in the sheet.
  ///
  /// In en, this message translates to:
  /// **'Clear'**
  String get clientFilterClear;

  /// Client redesign: Our ENPs filter section for ENP or lawyer.
  ///
  /// In en, this message translates to:
  /// **'Role'**
  String get directoryFilterRole;

  /// Client redesign: Our ENPs filter section for who is online now.
  ///
  /// In en, this message translates to:
  /// **'Availability'**
  String get directoryFilterAvailability;

  /// Client Requests page title.
  ///
  /// In en, this message translates to:
  /// **'Requests'**
  String get requestsTitle;

  /// Client Requests page: spoken label of the filter button left of the search field.
  ///
  /// In en, this message translates to:
  /// **'Filter requests'**
  String get requestsFilter;

  /// Client Requests filter section: request status.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get requestsFilterStatus;

  /// Client Requests filter section: when the request is scheduled.
  ///
  /// In en, this message translates to:
  /// **'Date'**
  String get requestsFilterDate;

  /// Client Requests date filter: today in Philippine time.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get requestsDateToday;

  /// Client Requests date filter: Monday to Sunday of this week.
  ///
  /// In en, this message translates to:
  /// **'This week'**
  String get requestsDateThisWeek;

  /// Client Requests filter section: online or in person.
  ///
  /// In en, this message translates to:
  /// **'Session mode'**
  String get requestsFilterSessionMode;

  /// Client Requests session mode filter: a video session.
  ///
  /// In en, this message translates to:
  /// **'Online'**
  String get requestsModeOnline;

  /// Client Requests session mode filter: signing in person.
  ///
  /// In en, this message translates to:
  /// **'In person'**
  String get requestsModeInPerson;

  /// Client Requests page when the filters match nothing.
  ///
  /// In en, this message translates to:
  /// **'No requests match these filters.'**
  String get requestsNoFilterMatches;

  /// Client Requests card when no notary or lawyer has taken the request yet.
  ///
  /// In en, this message translates to:
  /// **'Not assigned yet'**
  String get requestsNotAssigned;

  /// Client redesign filter sheet: applies the selection and closes the sheet.
  ///
  /// In en, this message translates to:
  /// **'Search'**
  String get clientFilterSearch;

  /// Client Requests status filter group: waiting for a notary or lawyer, or being checked.
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get requestsStatusGroupWaiting;

  /// Client Requests status filter group: a quote was sent.
  ///
  /// In en, this message translates to:
  /// **'Quote'**
  String get requestsStatusGroupQuote;

  /// Client Requests status filter group: booked, or invited to sign.
  ///
  /// In en, this message translates to:
  /// **'Booked'**
  String get requestsStatusGroupBooked;

  /// Client Requests status filter group: in session, or ready to sign.
  ///
  /// In en, this message translates to:
  /// **'Ready'**
  String get requestsStatusGroupReady;

  /// Client Requests status filter group: notarized or consultation complete.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get requestsStatusGroupCompleted;

  /// Client Requests status filter group: session ended, time passed, or expired.
  ///
  /// In en, this message translates to:
  /// **'Ended'**
  String get requestsStatusGroupEnded;

  /// Client Requests status filter group: cancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get requestsStatusGroupCancelled;

  /// Client Home greeting card, first line, before noon (local time). The first name is on the line below.
  ///
  /// In en, this message translates to:
  /// **'Good morning,'**
  String get clientHomeGreetingMorning;

  /// Client Home greeting card, first line, from noon to 18:00 (local time). The first name is on the line below.
  ///
  /// In en, this message translates to:
  /// **'Good afternoon,'**
  String get clientHomeGreetingAfternoon;

  /// Client Home greeting card, first line, from 18:00 (local time). The first name is on the line below.
  ///
  /// In en, this message translates to:
  /// **'Good evening,'**
  String get clientHomeGreetingEvening;

  /// Client Home Our ENPs carousel: plain text under an ENP's name. The whole card opens the Book sheet.
  ///
  /// In en, this message translates to:
  /// **'Book now ›'**
  String get clientHomeBookNow;

  /// Screen reader label of an Our ENPs card on client Home. role is ENP or Lawyer; online is appended when the person is online.
  ///
  /// In en, this message translates to:
  /// **'Book {name}, {role}'**
  String clientHomeBookPerson(String name, String role);

  /// ENP native UI — TemplatesStrings.title
  ///
  /// In en, this message translates to:
  /// **'Templates'**
  String get enpTplTitle;

  /// ENP native UI — TemplatesStrings.tabTemplates
  ///
  /// In en, this message translates to:
  /// **'Templates'**
  String get enpTplTabTemplates;

  /// ENP native UI — TemplatesStrings.tabMine
  ///
  /// In en, this message translates to:
  /// **'My templates'**
  String get enpTplTabMine;

  /// ENP native UI — TemplatesStrings.tabSaved
  ///
  /// In en, this message translates to:
  /// **'Saved'**
  String get enpTplTabSaved;

  /// ENP native UI — TemplatesStrings.uploadAction
  ///
  /// In en, this message translates to:
  /// **'Upload Word template'**
  String get enpTplUploadAction;

  /// ENP native UI — TemplatesStrings.searchHint
  ///
  /// In en, this message translates to:
  /// **'Search templates'**
  String get enpTplSearchHint;

  /// ENP native UI — TemplatesStrings.filterTitle
  ///
  /// In en, this message translates to:
  /// **'Filter templates'**
  String get enpTplFilterTitle;

  /// ENP native UI — TemplatesStrings.filterAct
  ///
  /// In en, this message translates to:
  /// **'Notarial act'**
  String get enpTplFilterAct;

  /// ENP native UI — TemplatesStrings.filterSort
  ///
  /// In en, this message translates to:
  /// **'Sort'**
  String get enpTplFilterSort;

  /// ENP native UI — TemplatesStrings.actAll
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get enpTplActAll;

  /// ENP native UI — TemplatesStrings.sortDefault
  ///
  /// In en, this message translates to:
  /// **'Default order'**
  String get enpTplSortDefault;

  /// ENP native UI — TemplatesStrings.sortName
  ///
  /// In en, this message translates to:
  /// **'Name A–Z'**
  String get enpTplSortName;

  /// ENP native UI — TemplatesStrings.noMatch
  ///
  /// In en, this message translates to:
  /// **'No templates match'**
  String get enpTplNoMatch;

  /// ENP native UI — TemplatesStrings.noMatchBody
  ///
  /// In en, this message translates to:
  /// **'Try a different word or clear the filters.'**
  String get enpTplNoMatchBody;

  /// ENP native UI — TemplatesStrings.clearFilters
  ///
  /// In en, this message translates to:
  /// **'Clear filters'**
  String get enpTplClearFilters;

  /// ENP native UI — TemplatesStrings.showAll
  ///
  /// In en, this message translates to:
  /// **'Show all'**
  String get enpTplShowAll;

  /// ENP native UI — TemplatesStrings.showLess
  ///
  /// In en, this message translates to:
  /// **'Show less'**
  String get enpTplShowLess;

  /// ENP native UI — TemplatesStrings.draftPill
  ///
  /// In en, this message translates to:
  /// **'Draft'**
  String get enpTplDraftPill;

  /// ENP native UI — TemplatesStrings.continuePrefix
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get enpTplContinuePrefix;

  /// ENP native UI — TemplatesStrings.retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpTplRetry;

  /// ENP native UI — TemplatesStrings.needTitle
  ///
  /// In en, this message translates to:
  /// **'What you\'ll need'**
  String get enpTplNeedTitle;

  /// ENP native UI — TemplatesStrings.startFilling
  ///
  /// In en, this message translates to:
  /// **'Start filling'**
  String get enpTplStartFilling;

  /// ENP native UI — TemplatesStrings.resumeDraft
  ///
  /// In en, this message translates to:
  /// **'Resume draft'**
  String get enpTplResumeDraft;

  /// ENP native UI — TemplatesStrings.startOver
  ///
  /// In en, this message translates to:
  /// **'Start over'**
  String get enpTplStartOver;

  /// ENP native UI — TemplatesStrings.previewSample
  ///
  /// In en, this message translates to:
  /// **'Preview sample'**
  String get enpTplPreviewSample;

  /// ENP native UI — TemplatesStrings.startOverTitle
  ///
  /// In en, this message translates to:
  /// **'Start over?'**
  String get enpTplStartOverTitle;

  /// ENP native UI — TemplatesStrings.startOverBody
  ///
  /// In en, this message translates to:
  /// **'This clears the draft saved on this phone and opens a blank form.'**
  String get enpTplStartOverBody;

  /// ENP native UI — TemplatesStrings.webOnlyTitle
  ///
  /// In en, this message translates to:
  /// **'Fill-in is on the web for this template'**
  String get enpTplWebOnlyTitle;

  /// ENP native UI — TemplatesStrings.webOnlyBody
  ///
  /// In en, this message translates to:
  /// **'This template cannot be filled in on the phone yet. Open Templates on the web to fill it in.'**
  String get enpTplWebOnlyBody;

  /// ENP native UI — TemplatesStrings.savedOnPhone
  ///
  /// In en, this message translates to:
  /// **'Saved on this phone'**
  String get enpTplSavedOnPhone;

  /// ENP native UI — TemplatesStrings.savedDocUnsaved
  ///
  /// In en, this message translates to:
  /// **'Unsaved changes'**
  String get enpTplSavedDocUnsaved;

  /// ENP native UI — TemplatesStrings.savedDocSaved
  ///
  /// In en, this message translates to:
  /// **'All changes saved'**
  String get enpTplSavedDocSaved;

  /// ENP native UI — TemplatesStrings.saving
  ///
  /// In en, this message translates to:
  /// **'Saving…'**
  String get enpTplSaving;

  /// ENP native UI — TemplatesStrings.notSaved
  ///
  /// In en, this message translates to:
  /// **'Not saved — storage full'**
  String get enpTplNotSaved;

  /// ENP native UI — TemplatesStrings.back
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get enpTplBack;

  /// ENP native UI — TemplatesStrings.previewLabel
  ///
  /// In en, this message translates to:
  /// **'Preview'**
  String get enpTplPreviewLabel;

  /// ENP native UI — TemplatesStrings.previewTooltip
  ///
  /// In en, this message translates to:
  /// **'Preview document'**
  String get enpTplPreviewTooltip;

  /// ENP native UI — TemplatesStrings.moreTooltip
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get enpTplMoreTooltip;

  /// ENP native UI — TemplatesStrings.menuSaveAs
  ///
  /// In en, this message translates to:
  /// **'Save as…'**
  String get enpTplMenuSaveAs;

  /// ENP native UI — TemplatesStrings.menuSaveChanges
  ///
  /// In en, this message translates to:
  /// **'Save changes'**
  String get enpTplMenuSaveChanges;

  /// ENP native UI — TemplatesStrings.menuClear
  ///
  /// In en, this message translates to:
  /// **'Clear all fields'**
  String get enpTplMenuClear;

  /// ENP native UI — TemplatesStrings.menuExport
  ///
  /// In en, this message translates to:
  /// **'Export'**
  String get enpTplMenuExport;

  /// ENP native UI — TemplatesStrings.clearTitle
  ///
  /// In en, this message translates to:
  /// **'Clear all fields?'**
  String get enpTplClearTitle;

  /// ENP native UI — TemplatesStrings.clearBody
  ///
  /// In en, this message translates to:
  /// **'Every answer in this document is removed. This cannot be undone.'**
  String get enpTplClearBody;

  /// ENP native UI — TemplatesStrings.clearConfirm
  ///
  /// In en, this message translates to:
  /// **'Clear all'**
  String get enpTplClearConfirm;

  /// ENP native UI — TemplatesStrings.cancel
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get enpTplCancel;

  /// ENP native UI — TemplatesStrings.draftRestored
  ///
  /// In en, this message translates to:
  /// **'Draft restored'**
  String get enpTplDraftRestored;

  /// ENP native UI — TemplatesStrings.undo
  ///
  /// In en, this message translates to:
  /// **'Undo'**
  String get enpTplUndo;

  /// ENP native UI — TemplatesStrings.leaveTitle
  ///
  /// In en, this message translates to:
  /// **'Leave this document?'**
  String get enpTplLeaveTitle;

  /// ENP native UI — TemplatesStrings.leaveBody
  ///
  /// In en, this message translates to:
  /// **'Your draft stays on this phone.'**
  String get enpTplLeaveBody;

  /// ENP native UI — TemplatesStrings.keepEditing
  ///
  /// In en, this message translates to:
  /// **'Keep editing'**
  String get enpTplKeepEditing;

  /// ENP native UI — TemplatesStrings.leave
  ///
  /// In en, this message translates to:
  /// **'Leave'**
  String get enpTplLeave;

  /// ENP native UI — TemplatesStrings.saveBeforeLeavingTitle
  ///
  /// In en, this message translates to:
  /// **'Save changes before leaving?'**
  String get enpTplSaveBeforeLeavingTitle;

  /// ENP native UI — TemplatesStrings.saveChanges
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get enpTplSaveChanges;

  /// ENP native UI — TemplatesStrings.dontSave
  ///
  /// In en, this message translates to:
  /// **'Don\'t save'**
  String get enpTplDontSave;

  /// ENP native UI — TemplatesStrings.required
  ///
  /// In en, this message translates to:
  /// **'This field is required.'**
  String get enpTplRequired;

  /// ENP native UI — TemplatesStrings.invalidDate
  ///
  /// In en, this message translates to:
  /// **'Enter a valid date.'**
  String get enpTplInvalidDate;

  /// ENP native UI — TemplatesStrings.pickDate
  ///
  /// In en, this message translates to:
  /// **'Pick a date'**
  String get enpTplPickDate;

  /// ENP native UI — TemplatesStrings.pickOption
  ///
  /// In en, this message translates to:
  /// **'Choose one'**
  String get enpTplPickOption;

  /// ENP native UI — TemplatesStrings.typeCustom
  ///
  /// In en, this message translates to:
  /// **'Or type custom'**
  String get enpTplTypeCustom;

  /// ENP native UI — TemplatesStrings.customHint
  ///
  /// In en, this message translates to:
  /// **'Type your own'**
  String get enpTplCustomHint;

  /// ENP native UI — TemplatesStrings.useCustom
  ///
  /// In en, this message translates to:
  /// **'Use this'**
  String get enpTplUseCustom;

  /// ENP native UI — TemplatesStrings.searchOptions
  ///
  /// In en, this message translates to:
  /// **'Search'**
  String get enpTplSearchOptions;

  /// ENP native UI — TemplatesStrings.removeTitle
  ///
  /// In en, this message translates to:
  /// **'Remove this entry?'**
  String get enpTplRemoveTitle;

  /// ENP native UI — TemplatesStrings.remove
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get enpTplRemove;

  /// ENP native UI — TemplatesStrings.notarizationRen
  ///
  /// In en, this message translates to:
  /// **'REN — Remote Electronic Notarization'**
  String get enpTplNotarizationRen;

  /// ENP native UI — TemplatesStrings.notarizationIen
  ///
  /// In en, this message translates to:
  /// **'IEN — In-person Electronic Notarization'**
  String get enpTplNotarizationIen;

  /// ENP native UI — TemplatesStrings.previewTitle
  ///
  /// In en, this message translates to:
  /// **'Preview'**
  String get enpTplPreviewTitle;

  /// ENP native UI — TemplatesStrings.previewHeader
  ///
  /// In en, this message translates to:
  /// **'Preview'**
  String get enpTplPreviewHeader;

  /// ENP native UI — TemplatesStrings.emptyFieldsHint
  ///
  /// In en, this message translates to:
  /// **' Tap a highlighted blank to fill it.'**
  String get enpTplEmptyFieldsHint;

  /// ENP native UI — TemplatesStrings.showFullPage
  ///
  /// In en, this message translates to:
  /// **'Show full page'**
  String get enpTplShowFullPage;

  /// ENP native UI — TemplatesStrings.fitWidth
  ///
  /// In en, this message translates to:
  /// **'Fit width'**
  String get enpTplFitWidth;

  /// ENP native UI — TemplatesStrings.saveAndUse
  ///
  /// In en, this message translates to:
  /// **'Save and use'**
  String get enpTplSaveAndUse;

  /// ENP native UI — TemplatesStrings.previewAlt
  ///
  /// In en, this message translates to:
  /// **'Document text'**
  String get enpTplPreviewAlt;

  /// ENP native UI — TemplatesStrings.saveToSaved
  ///
  /// In en, this message translates to:
  /// **'Save to Saved documents'**
  String get enpTplSaveToSaved;

  /// ENP native UI — TemplatesStrings.saveToSavedSub
  ///
  /// In en, this message translates to:
  /// **'Name it; uses one saved slot'**
  String get enpTplSaveToSavedSub;

  /// ENP native UI — TemplatesStrings.saveToSavedEnpOnly
  ///
  /// In en, this message translates to:
  /// **'Saving is for ENP accounts.'**
  String get enpTplSaveToSavedEnpOnly;

  /// ENP native UI — TemplatesStrings.exportPdf
  ///
  /// In en, this message translates to:
  /// **'Export PDF'**
  String get enpTplExportPdf;

  /// ENP native UI — TemplatesStrings.exportPdfSub
  ///
  /// In en, this message translates to:
  /// **'Print-ready. Share or keep'**
  String get enpTplExportPdfSub;

  /// ENP native UI — TemplatesStrings.exportDocx
  ///
  /// In en, this message translates to:
  /// **'Export DOCX'**
  String get enpTplExportDocx;

  /// ENP native UI — TemplatesStrings.exportDocxSub
  ///
  /// In en, this message translates to:
  /// **'Editable Word document'**
  String get enpTplExportDocxSub;

  /// ENP native UI — TemplatesStrings.exportPdfDone
  ///
  /// In en, this message translates to:
  /// **'PDF ready to share.'**
  String get enpTplExportPdfDone;

  /// ENP native UI — TemplatesStrings.exportDocxDone
  ///
  /// In en, this message translates to:
  /// **'DOCX ready to share.'**
  String get enpTplExportDocxDone;

  /// ENP native UI — TemplatesStrings.exportFailed
  ///
  /// In en, this message translates to:
  /// **'Could not export.'**
  String get enpTplExportFailed;

  /// ENP native UI — TemplatesStrings.useInUpload
  ///
  /// In en, this message translates to:
  /// **'Use in Upload for client'**
  String get enpTplUseInUpload;

  /// ENP native UI — TemplatesStrings.useInUploadSub
  ///
  /// In en, this message translates to:
  /// **'Attaches the filled PDF and opens Upload for client'**
  String get enpTplUseInUploadSub;

  /// ENP native UI — TemplatesStrings.useInUploadFailed
  ///
  /// In en, this message translates to:
  /// **'Could not prepare the filled document for upload.'**
  String get enpTplUseInUploadFailed;

  /// ENP native UI — TemplatesStrings.nameDialogTitle
  ///
  /// In en, this message translates to:
  /// **'Name this document'**
  String get enpTplNameDialogTitle;

  /// ENP native UI — TemplatesStrings.nameDialogBody
  ///
  /// In en, this message translates to:
  /// **'Give it a title you\'ll recognise'**
  String get enpTplNameDialogBody;

  /// ENP native UI — TemplatesStrings.nameLabel
  ///
  /// In en, this message translates to:
  /// **'Title'**
  String get enpTplNameLabel;

  /// ENP native UI — TemplatesStrings.nameRequired
  ///
  /// In en, this message translates to:
  /// **'Enter a title.'**
  String get enpTplNameRequired;

  /// ENP native UI — TemplatesStrings.saveButton
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get enpTplSaveButton;

  /// ENP native UI — TemplatesStrings.savedToast
  ///
  /// In en, this message translates to:
  /// **'Saved to Saved documents.'**
  String get enpTplSavedToast;

  /// ENP native UI — TemplatesStrings.changesSavedToast
  ///
  /// In en, this message translates to:
  /// **'Changes saved.'**
  String get enpTplChangesSavedToast;

  /// ENP native UI — TemplatesStrings.saveFailed
  ///
  /// In en, this message translates to:
  /// **'Could not save. Your draft is still on this phone.'**
  String get enpTplSaveFailed;

  /// ENP native UI — TemplatesStrings.uploadTitle
  ///
  /// In en, this message translates to:
  /// **'Upload Word template'**
  String get enpTplUploadTitle;

  /// ENP native UI — TemplatesStrings.uploadWordDoc
  ///
  /// In en, this message translates to:
  /// **'Upload Word document'**
  String get enpTplUploadWordDoc;

  /// ENP native UI — TemplatesStrings.blankDoc
  ///
  /// In en, this message translates to:
  /// **'Blank document'**
  String get enpTplBlankDoc;

  /// ENP native UI — TemplatesStrings.mineEmpty
  ///
  /// In en, this message translates to:
  /// **'No templates yet. Upload a Word document or start a blank one.'**
  String get enpTplMineEmpty;

  /// ENP native UI — TemplatesStrings.savedEmpty
  ///
  /// In en, this message translates to:
  /// **'Nothing saved yet. Fill in a template and use Save to Saved documents.'**
  String get enpTplSavedEmpty;

  /// ENP native UI — TemplatesStrings.rename
  ///
  /// In en, this message translates to:
  /// **'Rename'**
  String get enpTplRename;

  /// ENP native UI — TemplatesStrings.delete
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get enpTplDelete;

  /// ENP native UI — TemplatesStrings.renameTitle
  ///
  /// In en, this message translates to:
  /// **'Rename'**
  String get enpTplRenameTitle;

  /// ENP native UI — TemplatesStrings.deleteBody
  ///
  /// In en, this message translates to:
  /// **'This can\'t be undone.'**
  String get enpTplDeleteBody;

  /// ENP native UI — TemplatesStrings.renamedToast
  ///
  /// In en, this message translates to:
  /// **'Renamed.'**
  String get enpTplRenamedToast;

  /// ENP native UI — TemplatesStrings.savedByEnpOnly
  ///
  /// In en, this message translates to:
  /// **'My templates and Saved documents are for ENP accounts.'**
  String get enpTplSavedByEnpOnly;

  /// ENP native UI — TemplatesStrings.loadFailed
  ///
  /// In en, this message translates to:
  /// **'Could not load this list.'**
  String get enpTplLoadFailed;

  /// ENP native UI — TemplatesStrings.updatedPrefix
  ///
  /// In en, this message translates to:
  /// **'Updated'**
  String get enpTplUpdatedPrefix;

  /// ENP native UI — TemplatesStrings.openSaved
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get enpTplOpenSaved;

  /// ENP native UI — TemplatesStrings.chooseDocx
  ///
  /// In en, this message translates to:
  /// **'Choose a .docx file'**
  String get enpTplChooseDocx;

  /// ENP native UI — TemplatesStrings.changeFile
  ///
  /// In en, this message translates to:
  /// **'Change file'**
  String get enpTplChangeFile;

  /// ENP native UI — TemplatesStrings.fileLabel
  ///
  /// In en, this message translates to:
  /// **'Word document'**
  String get enpTplFileLabel;

  /// ENP native UI — TemplatesStrings.titleLabel
  ///
  /// In en, this message translates to:
  /// **'Title'**
  String get enpTplTitleLabel;

  /// ENP native UI — TemplatesStrings.descriptionLabel
  ///
  /// In en, this message translates to:
  /// **'Description'**
  String get enpTplDescriptionLabel;

  /// ENP native UI — TemplatesStrings.optional
  ///
  /// In en, this message translates to:
  /// **'optional'**
  String get enpTplOptional;

  /// ENP native UI — TemplatesStrings.uploadButton
  ///
  /// In en, this message translates to:
  /// **'Upload'**
  String get enpTplUploadButton;

  /// ENP native UI — TemplatesStrings.uploading
  ///
  /// In en, this message translates to:
  /// **'Uploading…'**
  String get enpTplUploading;

  /// ENP native UI — TemplatesStrings.docxOnly
  ///
  /// In en, this message translates to:
  /// **'Choose a Word document (.docx).'**
  String get enpTplDocxOnly;

  /// ENP native UI — TemplatesStrings.docOld
  ///
  /// In en, this message translates to:
  /// **'Old .doc files aren\'t supported. Open it in Word and save as .docx.'**
  String get enpTplDocOld;

  /// ENP native UI — TemplatesStrings.tooBig
  ///
  /// In en, this message translates to:
  /// **'That file is over 15 MB.'**
  String get enpTplTooBig;

  /// ENP native UI — TemplatesStrings.chooseFirst
  ///
  /// In en, this message translates to:
  /// **'Choose a Word document first.'**
  String get enpTplChooseFirst;

  /// ENP native UI — TemplatesStrings.limitReached
  ///
  /// In en, this message translates to:
  /// **'You already have the maximum number of templates. Delete one first.'**
  String get enpTplLimitReached;

  /// ENP native UI — TemplatesStrings.createdToast
  ///
  /// In en, this message translates to:
  /// **'Template added.'**
  String get enpTplCreatedToast;

  /// ENP native UI — TemplatesStrings.uploadFailed
  ///
  /// In en, this message translates to:
  /// **'Upload failed. Check the file and try again.'**
  String get enpTplUploadFailed;

  /// ENP native UI — TemplatesStrings.blankDialogTitle
  ///
  /// In en, this message translates to:
  /// **'Name the new document'**
  String get enpTplBlankDialogTitle;

  /// ENP native UI — TemplatesStrings.viewerTitle
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get enpTplViewerTitle;

  /// ENP native UI — TemplatesStrings.viewerEmpty
  ///
  /// In en, this message translates to:
  /// **'This document is empty.'**
  String get enpTplViewerEmpty;

  /// ENP native UI — TemplatesStrings.editorBodyLabel
  ///
  /// In en, this message translates to:
  /// **'Document text'**
  String get enpTplEditorBodyLabel;

  /// ENP native UI — TemplatesStrings.editorBodyHelper
  ///
  /// In en, this message translates to:
  /// **'Plain text edits save as HTML. Tables, images and rich formatting stay on the web.'**
  String get enpTplEditorBodyHelper;

  /// ENP native UI — TemplatesStrings.editorSaved
  ///
  /// In en, this message translates to:
  /// **'All changes saved'**
  String get enpTplEditorSaved;

  /// ENP native UI — TemplatesStrings.editorSaving
  ///
  /// In en, this message translates to:
  /// **'Saving…'**
  String get enpTplEditorSaving;

  /// ENP native UI — TemplatesStrings.editorDirty
  ///
  /// In en, this message translates to:
  /// **'Unsaved changes'**
  String get enpTplEditorDirty;

  /// ENP native UI — TemplatesStrings.editorSaveFailed
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t save — retry on next change'**
  String get enpTplEditorSaveFailed;

  /// ENP native UI — TemplatesStrings.prepareOnWeb
  ///
  /// In en, this message translates to:
  /// **'Prepare on the web'**
  String get enpTplPrepareOnWeb;

  /// ENP native UI — TemplatesStrings.openFailed
  ///
  /// In en, this message translates to:
  /// **'This document could not be opened.'**
  String get enpTplOpenFailed;

  /// ENP native UI — TemplatesStrings.draftSavedLine
  ///
  /// In en, this message translates to:
  /// **'Draft saved on this phone · {time} · step {step} of {steps}'**
  String enpTplDraftSavedLine(String time, int step, int steps);

  /// ENP native UI — TemplatesStrings.pagesLine
  ///
  /// In en, this message translates to:
  /// **'{pages, plural, =1{1 page} other{{pages} pages}}'**
  String enpTplPagesLine(num pages);

  /// ENP native UI — TemplatesStrings.stepLine
  ///
  /// In en, this message translates to:
  /// **'Step {n} of {m} · {section}'**
  String enpTplStepLine(int n, int m, String section);

  /// ENP native UI — TemplatesStrings.next
  ///
  /// In en, this message translates to:
  /// **'Next: {section}'**
  String enpTplNext(String section);

  /// ENP native UI — TemplatesStrings.needAttention
  ///
  /// In en, this message translates to:
  /// **'{n, plural, =1{1 field needs attention} other{{n} fields need attention}}'**
  String enpTplNeedAttention(num n);

  /// ENP native UI — TemplatesStrings.itemLabel
  ///
  /// In en, this message translates to:
  /// **'{label} {n}'**
  String enpTplItemLabel(String label, int n);

  /// ENP native UI — TemplatesStrings.emptyFields
  ///
  /// In en, this message translates to:
  /// **'{n, plural, =0{Every field is filled in.} =1{1 field is still empty.} other{{n} fields are still empty.}}'**
  String enpTplEmptyFields(num n);

  /// ENP native UI — TemplatesStrings.saveToSavedFull
  ///
  /// In en, this message translates to:
  /// **'All {max} saved slots are used. Delete one to save another.'**
  String enpTplSaveToSavedFull(int max);

  /// ENP native UI — TemplatesStrings.slotsUsed
  ///
  /// In en, this message translates to:
  /// **'{n} of {max} used'**
  String enpTplSlotsUsed(int n, int max);

  /// ENP native UI — TemplatesStrings.deleteTitle
  ///
  /// In en, this message translates to:
  /// **'Delete \"{name}\"?'**
  String enpTplDeleteTitle(String name);

  /// ENP native UI — TemplatesStrings.deletedToast
  ///
  /// In en, this message translates to:
  /// **'Deleted \"{name}\".'**
  String enpTplDeletedToast(String name);

  /// ENP native UI — DailyStrings.practiceReady
  ///
  /// In en, this message translates to:
  /// **'Ready to notarize'**
  String get enpDailyPracticeReady;

  /// ENP native UI — DailyStrings.practiceReadyDetail
  ///
  /// In en, this message translates to:
  /// **'Commission active · ID verified'**
  String get enpDailyPracticeReadyDetail;

  /// ENP native UI — DailyStrings.nextSession
  ///
  /// In en, this message translates to:
  /// **'Next session'**
  String get enpDailyNextSession;

  /// ENP native UI — DailyStrings.nextSessionNow
  ///
  /// In en, this message translates to:
  /// **'Happening now'**
  String get enpDailyNextSessionNow;

  /// ENP native UI — DailyStrings.openLobby
  ///
  /// In en, this message translates to:
  /// **'Open lobby'**
  String get enpDailyOpenLobby;

  /// ENP native UI — DailyStrings.rejoin
  ///
  /// In en, this message translates to:
  /// **'Rejoin session'**
  String get enpDailyRejoin;

  /// ENP native UI — DailyStrings.details
  ///
  /// In en, this message translates to:
  /// **'Details'**
  String get enpDailyDetails;

  /// ENP native UI — DailyStrings.kpiAwaiting
  ///
  /// In en, this message translates to:
  /// **'Awaiting action'**
  String get enpDailyKpiAwaiting;

  /// ENP native UI — DailyStrings.kpiUpcoming
  ///
  /// In en, this message translates to:
  /// **'Upcoming'**
  String get enpDailyKpiUpcoming;

  /// ENP native UI — DailyStrings.kpiQredits
  ///
  /// In en, this message translates to:
  /// **'Qredits'**
  String get enpDailyKpiQredits;

  /// ENP native UI — DailyStrings.kpiQuoted
  ///
  /// In en, this message translates to:
  /// **'Quoted'**
  String get enpDailyKpiQuoted;

  /// ENP native UI — DailyStrings.availableDocuments
  ///
  /// In en, this message translates to:
  /// **'Available documents'**
  String get enpDailyAvailableDocuments;

  /// ENP native UI — DailyStrings.upcomingSessions
  ///
  /// In en, this message translates to:
  /// **'Upcoming sessions'**
  String get enpDailyUpcomingSessions;

  /// ENP native UI — DailyStrings.viewAll
  ///
  /// In en, this message translates to:
  /// **'View all'**
  String get enpDailyViewAll;

  /// ENP native UI — DailyStrings.open
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get enpDailyOpen;

  /// ENP native UI — DailyStrings.notarialBook
  ///
  /// In en, this message translates to:
  /// **'Notarial book'**
  String get enpDailyNotarialBook;

  /// ENP native UI — DailyStrings.notarialBookRow
  ///
  /// In en, this message translates to:
  /// **'Monthly book and SC sync'**
  String get enpDailyNotarialBookRow;

  /// ENP native UI — DailyStrings.practiceSection
  ///
  /// In en, this message translates to:
  /// **'Practice'**
  String get enpDailyPracticeSection;

  /// ENP native UI — DailyStrings.noAvailable
  ///
  /// In en, this message translates to:
  /// **'No uploads open for quotes right now.'**
  String get enpDailyNoAvailable;

  /// ENP native UI — DailyStrings.sectionUnavailable
  ///
  /// In en, this message translates to:
  /// **'This section could not load.'**
  String get enpDailySectionUnavailable;

  /// ENP native UI — DailyStrings.searchHint
  ///
  /// In en, this message translates to:
  /// **'Search client or document'**
  String get enpDailySearchHint;

  /// ENP native UI — DailyStrings.statTotal
  ///
  /// In en, this message translates to:
  /// **'Total'**
  String get enpDailyStatTotal;

  /// ENP native UI — DailyStrings.statAwaiting
  ///
  /// In en, this message translates to:
  /// **'Awaiting'**
  String get enpDailyStatAwaiting;

  /// ENP native UI — DailyStrings.statBooked
  ///
  /// In en, this message translates to:
  /// **'Booked'**
  String get enpDailyStatBooked;

  /// ENP native UI — DailyStrings.today
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get enpDailyToday;

  /// ENP native UI — DailyStrings.tomorrow
  ///
  /// In en, this message translates to:
  /// **'Tomorrow'**
  String get enpDailyTomorrow;

  /// ENP native UI — DailyStrings.loadMore
  ///
  /// In en, this message translates to:
  /// **'Load more'**
  String get enpDailyLoadMore;

  /// ENP native UI — DailyStrings.loading
  ///
  /// In en, this message translates to:
  /// **'Loading…'**
  String get enpDailyLoading;

  /// ENP native UI — DailyStrings.refresh
  ///
  /// In en, this message translates to:
  /// **'Refresh'**
  String get enpDailyRefresh;

  /// ENP native UI — DailyStrings.moreActions
  ///
  /// In en, this message translates to:
  /// **'More actions'**
  String get enpDailyMoreActions;

  /// ENP native UI — DailyStrings.filtersTitle
  ///
  /// In en, this message translates to:
  /// **'Filters'**
  String get enpDailyFiltersTitle;

  /// ENP native UI — DailyStrings.statusSection
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get enpDailyStatusSection;

  /// ENP native UI — DailyStrings.noMatch
  ///
  /// In en, this message translates to:
  /// **'No results for these filters.'**
  String get enpDailyNoMatch;

  /// ENP native UI — DailyStrings.clearFilters
  ///
  /// In en, this message translates to:
  /// **'Clear filters'**
  String get enpDailyClearFilters;

  /// ENP native UI — DailyStrings.download
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get enpDailyDownload;

  /// ENP native UI — DailyStrings.share
  ///
  /// In en, this message translates to:
  /// **'Share'**
  String get enpDailyShare;

  /// ENP native UI — DailyStrings.reschedule
  ///
  /// In en, this message translates to:
  /// **'Reschedule'**
  String get enpDailyReschedule;

  /// ENP native UI — DailyStrings.reschedulePolicy
  ///
  /// In en, this message translates to:
  /// **'Rescheduling debits 1 Qredit (PHP 50) from your Qredit wallet. That Qredit is non-refundable. The client pays nothing.'**
  String get enpDailyReschedulePolicy;

  /// ENP native UI — DailyStrings.rescheduleTitle
  ///
  /// In en, this message translates to:
  /// **'Reschedule meeting'**
  String get enpDailyRescheduleTitle;

  /// ENP native UI — DailyStrings.qchatClient
  ///
  /// In en, this message translates to:
  /// **'Message client'**
  String get enpDailyQchatClient;

  /// ENP native UI — DailyStrings.rescheduleFailedParent
  ///
  /// In en, this message translates to:
  /// **'Could not load the parent appointment for rescheduling.'**
  String get enpDailyRescheduleFailedParent;

  /// ENP native UI — DailyStrings.saveSchedules
  ///
  /// In en, this message translates to:
  /// **'Save schedules'**
  String get enpDailySaveSchedules;

  /// ENP native UI — DailyStrings.cancel
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get enpDailyCancel;

  /// ENP native UI — DailyStrings.pastTime
  ///
  /// In en, this message translates to:
  /// **'Choose a time that has not passed.'**
  String get enpDailyPastTime;

  /// ENP native UI — DailyStrings.date
  ///
  /// In en, this message translates to:
  /// **'Date'**
  String get enpDailyDate;

  /// ENP native UI — DailyStrings.time
  ///
  /// In en, this message translates to:
  /// **'Time'**
  String get enpDailyTime;

  /// ENP native UI — DailyStrings.pickDate
  ///
  /// In en, this message translates to:
  /// **'Select date'**
  String get enpDailyPickDate;

  /// ENP native UI — DailyStrings.pickTime
  ///
  /// In en, this message translates to:
  /// **'Select time'**
  String get enpDailyPickTime;

  /// ENP native UI — DailyStrings.consultationReschedule
  ///
  /// In en, this message translates to:
  /// **'Reschedule consultation'**
  String get enpDailyConsultationReschedule;

  /// ENP native UI — DailyStrings.availableSubtitle
  ///
  /// In en, this message translates to:
  /// **'Uploads open for quotes. Approve to claim one, then send your quote.'**
  String get enpDailyAvailableSubtitle;

  /// ENP native UI — DailyStrings.availableSearchHint
  ///
  /// In en, this message translates to:
  /// **'Search name, client, ref.'**
  String get enpDailyAvailableSearchHint;

  /// ENP native UI — DailyStrings.allDates
  ///
  /// In en, this message translates to:
  /// **'All dates'**
  String get enpDailyAllDates;

  /// ENP native UI — DailyStrings.pastWeek
  ///
  /// In en, this message translates to:
  /// **'Past week'**
  String get enpDailyPastWeek;

  /// ENP native UI — DailyStrings.yesterday
  ///
  /// In en, this message translates to:
  /// **'Yesterday'**
  String get enpDailyYesterday;

  /// ENP native UI — DailyStrings.documentType
  ///
  /// In en, this message translates to:
  /// **'Document type'**
  String get enpDailyDocumentType;

  /// ENP native UI — DailyStrings.allTypes
  ///
  /// In en, this message translates to:
  /// **'All types'**
  String get enpDailyAllTypes;

  /// ENP native UI — DailyStrings.dateSection
  ///
  /// In en, this message translates to:
  /// **'Date'**
  String get enpDailyDateSection;

  /// ENP native UI — DailyStrings.increaseQredits
  ///
  /// In en, this message translates to:
  /// **'Increase Qredits'**
  String get enpDailyIncreaseQredits;

  /// ENP native UI — DailyStrings.balanceShort
  ///
  /// In en, this message translates to:
  /// **'Your Qredit balance may not cover an approval.'**
  String get enpDailyBalanceShort;

  /// ENP native UI — DailyStrings.review
  ///
  /// In en, this message translates to:
  /// **'Review'**
  String get enpDailyReview;

  /// ENP native UI — DailyStrings.approve
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get enpDailyApprove;

  /// ENP native UI — DailyStrings.approving
  ///
  /// In en, this message translates to:
  /// **'Approving'**
  String get enpDailyApproving;

  /// ENP native UI — DailyStrings.openForQuotes
  ///
  /// In en, this message translates to:
  /// **'Open for quotes'**
  String get enpDailyOpenForQuotes;

  /// ENP native UI — DailyStrings.approvedOnce
  ///
  /// In en, this message translates to:
  /// **'Approved once'**
  String get enpDailyApprovedOnce;

  /// ENP native UI — DailyStrings.messageClient
  ///
  /// In en, this message translates to:
  /// **'Message client'**
  String get enpDailyMessageClient;

  /// ENP native UI — DailyStrings.guide
  ///
  /// In en, this message translates to:
  /// **'Guide'**
  String get enpDailyGuide;

  /// ENP native UI — DailyStrings.alreadyApproved
  ///
  /// In en, this message translates to:
  /// **'You have already approved this upload once.'**
  String get enpDailyAlreadyApproved;

  /// ENP native UI — DailyStrings.finishActive
  ///
  /// In en, this message translates to:
  /// **'Finish or release an active approval before approving another.'**
  String get enpDailyFinishActive;

  /// ENP native UI — DailyStrings.commissionBlocked
  ///
  /// In en, this message translates to:
  /// **'Your commission is not active, so you cannot approve uploads.'**
  String get enpDailyCommissionBlocked;

  /// ENP native UI — DailyStrings.retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpDailyRetry;

  /// ENP native UI — DailyStrings.pendingScSync
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No pending SC sync} =1{1 pending SC sync} other{{count} pending SC sync}}'**
  String enpDailyPendingScSync(num count);

  /// ENP native UI — DailyStrings.statusChip
  ///
  /// In en, this message translates to:
  /// **'Status: {label}'**
  String enpDailyStatusChip(String label);

  /// ENP native UI — DailyStrings.signed
  ///
  /// In en, this message translates to:
  /// **'{done} of {total} signed'**
  String enpDailySigned(int done, int total);

  /// ENP native UI — DailyStrings.balanceBanner
  ///
  /// In en, this message translates to:
  /// **'Approving uses Qredits. Balance {balance}'**
  String enpDailyBalanceBanner(String balance);

  /// ENP native UI — DailyStrings.estimateSuffix
  ///
  /// In en, this message translates to:
  /// **' · est. {estimate} per session'**
  String enpDailyEstimateSuffix(String estimate);

  /// ENP native UI — DailyStrings.reviewFile
  ///
  /// In en, this message translates to:
  /// **'Review {name}'**
  String enpDailyReviewFile(String name);

  /// ENP native UI — DailyStrings.pages
  ///
  /// In en, this message translates to:
  /// **'{n, plural, =1{1 page} other{{n} pages}}'**
  String enpDailyPages(num n);

  /// ENP native UI — IenStrings.entryReady
  ///
  /// In en, this message translates to:
  /// **'Ready'**
  String get enpIenUiEntryReady;

  /// ENP native UI — IenStrings.beforeYouStart
  ///
  /// In en, this message translates to:
  /// **'Before you start'**
  String get enpIenUiBeforeYouStart;

  /// ENP native UI — IenStrings.edstSaved
  ///
  /// In en, this message translates to:
  /// **'eDST details saved'**
  String get enpIenUiEdstSaved;

  /// ENP native UI — IenStrings.edstPending
  ///
  /// In en, this message translates to:
  /// **'eDST details needed'**
  String get enpIenUiEdstPending;

  /// ENP native UI — IenStrings.edstUnknown
  ///
  /// In en, this message translates to:
  /// **'eDST details'**
  String get enpIenUiEdstUnknown;

  /// ENP native UI — IenStrings.edstNone
  ///
  /// In en, this message translates to:
  /// **'No stamped documents need eDST details.'**
  String get enpIenUiEdstNone;

  /// ENP native UI — IenStrings.livenessTitle
  ///
  /// In en, this message translates to:
  /// **'Today\'s liveness check'**
  String get enpIenUiLivenessTitle;

  /// ENP native UI — IenStrings.livenessDone
  ///
  /// In en, this message translates to:
  /// **'Done today'**
  String get enpIenUiLivenessDone;

  /// ENP native UI — IenStrings.livenessPending
  ///
  /// In en, this message translates to:
  /// **'Not done yet'**
  String get enpIenUiLivenessPending;

  /// ENP native UI — IenStrings.locationTitle
  ///
  /// In en, this message translates to:
  /// **'Signing location'**
  String get enpIenUiLocationTitle;

  /// ENP native UI — IenStrings.locationSet
  ///
  /// In en, this message translates to:
  /// **'Set and still valid'**
  String get enpIenUiLocationSet;

  /// ENP native UI — IenStrings.locationPending
  ///
  /// In en, this message translates to:
  /// **'Set it where the signing happens, once a document is prepared.'**
  String get enpIenUiLocationPending;

  /// ENP native UI — IenStrings.locationNeedsPrepare
  ///
  /// In en, this message translates to:
  /// **'Available once a document is prepared.'**
  String get enpIenUiLocationNeedsPrepare;

  /// ENP native UI — IenStrings.actionSet
  ///
  /// In en, this message translates to:
  /// **'Set'**
  String get enpIenUiActionSet;

  /// ENP native UI — IenStrings.actionStart
  ///
  /// In en, this message translates to:
  /// **'Start'**
  String get enpIenUiActionStart;

  /// ENP native UI — IenStrings.actionAdd
  ///
  /// In en, this message translates to:
  /// **'Add'**
  String get enpIenUiActionAdd;

  /// ENP native UI — IenStrings.hubFootnote
  ///
  /// In en, this message translates to:
  /// **'Each document walks 7 steps. The app resumes where the server says you are.'**
  String get enpIenUiHubFootnote;

  /// ENP native UI — IenStrings.hubHelp
  ///
  /// In en, this message translates to:
  /// **'About this session'**
  String get enpIenUiHubHelp;

  /// ENP native UI — IenStrings.hubLoading
  ///
  /// In en, this message translates to:
  /// **'Loading the session'**
  String get enpIenUiHubLoading;

  /// ENP native UI — IenStrings.continueDone
  ///
  /// In en, this message translates to:
  /// **'Review documents'**
  String get enpIenUiContinueDone;

  /// ENP native UI — IenStrings.prepareFirst
  ///
  /// In en, this message translates to:
  /// **'Prepare the session first.'**
  String get enpIenUiPrepareFirst;

  /// ENP native UI — IenStrings.stepSigners
  ///
  /// In en, this message translates to:
  /// **'Signers'**
  String get enpIenUiStepSigners;

  /// ENP native UI — IenStrings.stepPlot
  ///
  /// In en, this message translates to:
  /// **'Signature fields'**
  String get enpIenUiStepPlot;

  /// ENP native UI — IenStrings.stepPrepare
  ///
  /// In en, this message translates to:
  /// **'Prepare session'**
  String get enpIenUiStepPrepare;

  /// ENP native UI — IenStrings.stepLocation
  ///
  /// In en, this message translates to:
  /// **'Signing location'**
  String get enpIenUiStepLocation;

  /// ENP native UI — IenStrings.stepSend
  ///
  /// In en, this message translates to:
  /// **'Send sign links'**
  String get enpIenUiStepSend;

  /// ENP native UI — IenStrings.stepSeal
  ///
  /// In en, this message translates to:
  /// **'Sign and seal'**
  String get enpIenUiStepSeal;

  /// ENP native UI — IenStrings.stepBook
  ///
  /// In en, this message translates to:
  /// **'Notarial book'**
  String get enpIenUiStepBook;

  /// ENP native UI — IenStrings.stepsAllDone
  ///
  /// In en, this message translates to:
  /// **'All steps done'**
  String get enpIenUiStepsAllDone;

  /// ENP native UI — IenStrings.signersSummaryNone
  ///
  /// In en, this message translates to:
  /// **'No extra signers on this quote.'**
  String get enpIenUiSignersSummaryNone;

  /// ENP native UI — IenStrings.plotSummary
  ///
  /// In en, this message translates to:
  /// **'Signature fields placed'**
  String get enpIenUiPlotSummary;

  /// ENP native UI — IenStrings.prepareSummary
  ///
  /// In en, this message translates to:
  /// **'Session prepared'**
  String get enpIenUiPrepareSummary;

  /// ENP native UI — IenStrings.locationSummary
  ///
  /// In en, this message translates to:
  /// **'Location captured'**
  String get enpIenUiLocationSummary;

  /// ENP native UI — IenStrings.sendSummary
  ///
  /// In en, this message translates to:
  /// **'Sign links sent'**
  String get enpIenUiSendSummary;

  /// ENP native UI — IenStrings.sealSummary
  ///
  /// In en, this message translates to:
  /// **'Signed and sealed'**
  String get enpIenUiSealSummary;

  /// ENP native UI — IenStrings.bookSummary
  ///
  /// In en, this message translates to:
  /// **'Notarial book complete'**
  String get enpIenUiBookSummary;

  /// ENP native UI — IenStrings.plotWebHint
  ///
  /// In en, this message translates to:
  /// **'Opens the QSign placement page (web view). Tap Plot signature fields, place them, then Complete.'**
  String get enpIenUiPlotWebHint;

  /// ENP native UI — IenStrings.plotChecking
  ///
  /// In en, this message translates to:
  /// **'Checking the fields…'**
  String get enpIenUiPlotChecking;

  /// ENP native UI — IenStrings.plotFinished
  ///
  /// In en, this message translates to:
  /// **'Signature fields placed. Checking the server.'**
  String get enpIenUiPlotFinished;

  /// ENP native UI — IenStrings.plotKept
  ///
  /// In en, this message translates to:
  /// **'Fields saved so far are kept. Re-open plotter to finish.'**
  String get enpIenUiPlotKept;

  /// ENP native UI — IenStrings.plotLoadFailed
  ///
  /// In en, this message translates to:
  /// **'The placement page didn\'t load. Check your connection and try again.'**
  String get enpIenUiPlotLoadFailed;

  /// ENP native UI — IenStrings.sealChecking
  ///
  /// In en, this message translates to:
  /// **'Checking who has signed…'**
  String get enpIenUiSealChecking;

  /// ENP native UI — IenStrings.handoffScan
  ///
  /// In en, this message translates to:
  /// **'Ask the client to scan this in the NotarioPH app.'**
  String get enpIenUiHandoffScan;

  /// ENP native UI — IenStrings.handoffWhoSigned
  ///
  /// In en, this message translates to:
  /// **'Who has signed'**
  String get enpIenUiHandoffWhoSigned;

  /// ENP native UI — IenStrings.handoffWaitingToSign
  ///
  /// In en, this message translates to:
  /// **'Waiting to sign'**
  String get enpIenUiHandoffWaitingToSign;

  /// ENP native UI — IenStrings.handoffSignedPill
  ///
  /// In en, this message translates to:
  /// **'Signed'**
  String get enpIenUiHandoffSignedPill;

  /// ENP native UI — IenStrings.handoffWaiting
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get enpIenUiHandoffWaiting;

  /// ENP native UI — IenStrings.handoffOpen
  ///
  /// In en, this message translates to:
  /// **'Hand over the sign links'**
  String get enpIenUiHandoffOpen;

  /// ENP native UI — IenStrings.handoffBookOpen
  ///
  /// In en, this message translates to:
  /// **'Show book QR'**
  String get enpIenUiHandoffBookOpen;

  /// ENP native UI — IenStrings.handoffClose
  ///
  /// In en, this message translates to:
  /// **'Done handing over'**
  String get enpIenUiHandoffClose;

  /// ENP native UI — IenStrings.completedSealed
  ///
  /// In en, this message translates to:
  /// **'Sealed'**
  String get enpIenUiCompletedSealed;

  /// ENP native UI — IenStrings.documentsHeading
  ///
  /// In en, this message translates to:
  /// **'Documents · {n}'**
  String enpIenUiDocumentsHeading(int n);

  /// ENP native UI — IenStrings.stepOf
  ///
  /// In en, this message translates to:
  /// **'Step {step} of {total} · {label}'**
  String enpIenUiStepOf(int step, int total, String label);

  /// ENP native UI — IenStrings.continueWith
  ///
  /// In en, this message translates to:
  /// **'Continue: {title}'**
  String enpIenUiContinueWith(String title);

  /// ENP native UI — IenStrings.stepsHeader
  ///
  /// In en, this message translates to:
  /// **'{when} · Step {step} of {total}'**
  String enpIenUiStepsHeader(String when, int step, int total);

  /// ENP native UI — IenStrings.signersSummary
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 extra signer saved} other{{count} extra signers saved}}'**
  String enpIenUiSignersSummary(num count);

  /// ENP native UI — IenStrings.handoffCopyTip
  ///
  /// In en, this message translates to:
  /// **'Copy {what}'**
  String enpIenUiHandoffCopyTip(String what);

  /// ENP native UI — NbStrings.title
  ///
  /// In en, this message translates to:
  /// **'Notarial Book'**
  String get enpNbTitle;

  /// ENP native UI — NbStrings.menuTooltip
  ///
  /// In en, this message translates to:
  /// **'More actions'**
  String get enpNbMenuTooltip;

  /// ENP native UI — NbStrings.menuExportCsv
  ///
  /// In en, this message translates to:
  /// **'Export CSV'**
  String get enpNbMenuExportCsv;

  /// ENP native UI — NbStrings.menuExportPdf
  ///
  /// In en, this message translates to:
  /// **'Export PDF'**
  String get enpNbMenuExportPdf;

  /// ENP native UI — NbStrings.menuSignature
  ///
  /// In en, this message translates to:
  /// **'ENB signature'**
  String get enpNbMenuSignature;

  /// ENP native UI — NbStrings.menuIncomplete
  ///
  /// In en, this message translates to:
  /// **'Record incomplete act'**
  String get enpNbMenuIncomplete;

  /// ENP native UI — NbStrings.menuBulkSync
  ///
  /// In en, this message translates to:
  /// **'Bulk SC sync'**
  String get enpNbMenuBulkSync;

  /// ENP native UI — NbStrings.menuSubmit
  ///
  /// In en, this message translates to:
  /// **'Submit book'**
  String get enpNbMenuSubmit;

  /// ENP native UI — NbStrings.menuTour
  ///
  /// In en, this message translates to:
  /// **'Tour'**
  String get enpNbMenuTour;

  /// ENP native UI — NbStrings.back
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get enpNbBack;

  /// ENP native UI — NbStrings.viewOnlyTitle
  ///
  /// In en, this message translates to:
  /// **'View only.'**
  String get enpNbViewOnlyTitle;

  /// ENP native UI — NbStrings.tourSkip
  ///
  /// In en, this message translates to:
  /// **'Skip'**
  String get enpNbTourSkip;

  /// ENP native UI — NbStrings.tourBack
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get enpNbTourBack;

  /// ENP native UI — NbStrings.tourNext
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get enpNbTourNext;

  /// ENP native UI — NbStrings.tourDone
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get enpNbTourDone;

  /// ENP native UI — NbStrings.tourClose
  ///
  /// In en, this message translates to:
  /// **'Close tour'**
  String get enpNbTourClose;

  /// ENP native UI — NbStrings.noSignatureSnack
  ///
  /// In en, this message translates to:
  /// **'No ENP signature on file — add one with ENB signature.'**
  String get enpNbNoSignatureSnack;

  /// ENP native UI — NbStrings.kpiTotal
  ///
  /// In en, this message translates to:
  /// **'Total acts'**
  String get enpNbKpiTotal;

  /// ENP native UI — NbStrings.kpiPending
  ///
  /// In en, this message translates to:
  /// **'Pending SC sync'**
  String get enpNbKpiPending;

  /// ENP native UI — NbStrings.kpiIncomplete
  ///
  /// In en, this message translates to:
  /// **'Incomplete'**
  String get enpNbKpiIncomplete;

  /// ENP native UI — NbStrings.kpiVoid
  ///
  /// In en, this message translates to:
  /// **'Void'**
  String get enpNbKpiVoid;

  /// ENP native UI — NbStrings.prevMonth
  ///
  /// In en, this message translates to:
  /// **'Previous month'**
  String get enpNbPrevMonth;

  /// ENP native UI — NbStrings.nextMonth
  ///
  /// In en, this message translates to:
  /// **'Next month'**
  String get enpNbNextMonth;

  /// ENP native UI — NbStrings.allBooksLine
  ///
  /// In en, this message translates to:
  /// **'All monthly books'**
  String get enpNbAllBooksLine;

  /// ENP native UI — NbStrings.monthlyBookOpen
  ///
  /// In en, this message translates to:
  /// **'Monthly book · open'**
  String get enpNbMonthlyBookOpen;

  /// ENP native UI — NbStrings.monthlyBookClosed
  ///
  /// In en, this message translates to:
  /// **'Monthly book'**
  String get enpNbMonthlyBookClosed;

  /// ENP native UI — NbStrings.searchHint
  ///
  /// In en, this message translates to:
  /// **'Doc no., entry no., NRID'**
  String get enpNbSearchHint;

  /// ENP native UI — NbStrings.filterTitle
  ///
  /// In en, this message translates to:
  /// **'Filter and sort'**
  String get enpNbFilterTitle;

  /// ENP native UI — NbStrings.filterMonthlyBook
  ///
  /// In en, this message translates to:
  /// **'Monthly book'**
  String get enpNbFilterMonthlyBook;

  /// ENP native UI — NbStrings.filterAllBooks
  ///
  /// In en, this message translates to:
  /// **'All monthly books'**
  String get enpNbFilterAllBooks;

  /// ENP native UI — NbStrings.filterActType
  ///
  /// In en, this message translates to:
  /// **'Act type'**
  String get enpNbFilterActType;

  /// ENP native UI — NbStrings.filterAllActs
  ///
  /// In en, this message translates to:
  /// **'All act types'**
  String get enpNbFilterAllActs;

  /// ENP native UI — NbStrings.filterSort
  ///
  /// In en, this message translates to:
  /// **'Sort'**
  String get enpNbFilterSort;

  /// ENP native UI — NbStrings.sortBook
  ///
  /// In en, this message translates to:
  /// **'Latest page first'**
  String get enpNbSortBook;

  /// ENP native UI — NbStrings.sortNewest
  ///
  /// In en, this message translates to:
  /// **'Newest day first'**
  String get enpNbSortNewest;

  /// ENP native UI — NbStrings.syncPending
  ///
  /// In en, this message translates to:
  /// **'Pending sync'**
  String get enpNbSyncPending;

  /// ENP native UI — NbStrings.syncSynced
  ///
  /// In en, this message translates to:
  /// **'Synced'**
  String get enpNbSyncSynced;

  /// ENP native UI — NbStrings.syncFailed
  ///
  /// In en, this message translates to:
  /// **'Failed sync'**
  String get enpNbSyncFailed;

  /// ENP native UI — NbStrings.syncNotStarted
  ///
  /// In en, this message translates to:
  /// **'Not started'**
  String get enpNbSyncNotStarted;

  /// ENP native UI — NbStrings.pillVoid
  ///
  /// In en, this message translates to:
  /// **'Void'**
  String get enpNbPillVoid;

  /// ENP native UI — NbStrings.pillIncomplete
  ///
  /// In en, this message translates to:
  /// **'Incomplete'**
  String get enpNbPillIncomplete;

  /// ENP native UI — NbStrings.pillCancelled
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get enpNbPillCancelled;

  /// ENP native UI — NbStrings.pillPreSigned
  ///
  /// In en, this message translates to:
  /// **'Pre-signed'**
  String get enpNbPillPreSigned;

  /// ENP native UI — NbStrings.pillVoidRequest
  ///
  /// In en, this message translates to:
  /// **'Void request'**
  String get enpNbPillVoidRequest;

  /// ENP native UI — NbStrings.entry
  ///
  /// In en, this message translates to:
  /// **'ENTRY'**
  String get enpNbEntry;

  /// ENP native UI — NbStrings.doc
  ///
  /// In en, this message translates to:
  /// **'Doc'**
  String get enpNbDoc;

  /// ENP native UI — NbStrings.page
  ///
  /// In en, this message translates to:
  /// **'Page'**
  String get enpNbPage;

  /// ENP native UI — NbStrings.book
  ///
  /// In en, this message translates to:
  /// **'Book'**
  String get enpNbBook;

  /// ENP native UI — NbStrings.loadMore
  ///
  /// In en, this message translates to:
  /// **'Load more'**
  String get enpNbLoadMore;

  /// ENP native UI — NbStrings.loadFailed
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t load your notarial book. Pull down to retry.'**
  String get enpNbLoadFailed;

  /// ENP native UI — NbStrings.retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpNbRetry;

  /// ENP native UI — NbStrings.emptyBook
  ///
  /// In en, this message translates to:
  /// **'No registry entries yet. Acts are added when you end a meeting, after the document is completed.'**
  String get enpNbEmptyBook;

  /// ENP native UI — NbStrings.emptyFiltered
  ///
  /// In en, this message translates to:
  /// **'No entries match your search or filters.'**
  String get enpNbEmptyFiltered;

  /// ENP native UI — NbStrings.emptyMonth
  ///
  /// In en, this message translates to:
  /// **'No entries notarized in this monthly book yet.'**
  String get enpNbEmptyMonth;

  /// ENP native UI — NbStrings.loading
  ///
  /// In en, this message translates to:
  /// **'Loading notarial book…'**
  String get enpNbLoading;

  /// ENP native UI — NbStrings.syncAction
  ///
  /// In en, this message translates to:
  /// **'Sync'**
  String get enpNbSyncAction;

  /// ENP native UI — NbStrings.syncRetry
  ///
  /// In en, this message translates to:
  /// **'Retry sync'**
  String get enpNbSyncRetry;

  /// ENP native UI — NbStrings.syncSubmitted
  ///
  /// In en, this message translates to:
  /// **'Sync submitted.'**
  String get enpNbSyncSubmitted;

  /// ENP native UI — NbStrings.syncFailedSnack
  ///
  /// In en, this message translates to:
  /// **'SC sync failed.'**
  String get enpNbSyncFailedSnack;

  /// ENP native UI — NbStrings.syncNoneToDo
  ///
  /// In en, this message translates to:
  /// **'Nothing to sync.'**
  String get enpNbSyncNoneToDo;

  /// ENP native UI — NbStrings.syncStorageExpired
  ///
  /// In en, this message translates to:
  /// **'Storage expired. Upgrade storage before Supreme Court sync.'**
  String get enpNbSyncStorageExpired;

  /// ENP native UI — NbStrings.syncNeedsPdf
  ///
  /// In en, this message translates to:
  /// **'Link a meeting document to this act before Supreme Court sync.'**
  String get enpNbSyncNeedsPdf;

  /// ENP native UI — NbStrings.submitBook
  ///
  /// In en, this message translates to:
  /// **'Submit book'**
  String get enpNbSubmitBook;

  /// ENP native UI — NbStrings.storageExpiredBanner
  ///
  /// In en, this message translates to:
  /// **'documents have expired free storage'**
  String get enpNbStorageExpiredBanner;

  /// ENP native UI — NbStrings.storageExpiringBanner
  ///
  /// In en, this message translates to:
  /// **'documents expire within 14 days'**
  String get enpNbStorageExpiringBanner;

  /// ENP native UI — NbStrings.storageCost
  ///
  /// In en, this message translates to:
  /// **'Upgrade Storage Period costs 1 token per document for 1 year.'**
  String get enpNbStorageCost;

  /// ENP native UI — NbStrings.dueLead
  ///
  /// In en, this message translates to:
  /// **'Submit your'**
  String get enpNbDueLead;

  /// ENP native UI — NbStrings.dueBook
  ///
  /// In en, this message translates to:
  /// **'book by'**
  String get enpNbDueBook;

  /// ENP native UI — NbStrings.dueRule
  ///
  /// In en, this message translates to:
  /// **'Due within 10 days after month-end, even with no acts.'**
  String get enpNbDueRule;

  /// ENP native UI — NbStrings.overdueLead
  ///
  /// In en, this message translates to:
  /// **'Overdue:'**
  String get enpNbOverdueLead;

  /// ENP native UI — NbStrings.overdueRule
  ///
  /// In en, this message translates to:
  /// **'The book was due 10 days after month-end, even with no acts.'**
  String get enpNbOverdueRule;

  /// ENP native UI — NbStrings.submitTitle
  ///
  /// In en, this message translates to:
  /// **'Submit notarial book'**
  String get enpNbSubmitTitle;

  /// ENP native UI — NbStrings.submitIntro
  ///
  /// In en, this message translates to:
  /// **'This emails the monthly book to ENF accreditation and uploads it to the Supreme Court.'**
  String get enpNbSubmitIntro;

  /// ENP native UI — NbStrings.submitTo
  ///
  /// In en, this message translates to:
  /// **'Send to'**
  String get enpNbSubmitTo;

  /// ENP native UI — NbStrings.submitSubject
  ///
  /// In en, this message translates to:
  /// **'Subject'**
  String get enpNbSubmitSubject;

  /// Default subject when submitting a monthly notarial book by email
  ///
  /// In en, this message translates to:
  /// **'Electronic Notarial Book — {label}'**
  String enpNbSubmitEmailSubject(String label);

  /// ENP native UI — NbStrings.submitBody
  ///
  /// In en, this message translates to:
  /// **'Body'**
  String get enpNbSubmitBody;

  /// ENP native UI — NbStrings.submitAttachment
  ///
  /// In en, this message translates to:
  /// **'Attachment'**
  String get enpNbSubmitAttachment;

  /// ENP native UI — NbStrings.submitSend
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get enpNbSubmitSend;

  /// ENP native UI — NbStrings.submitSending
  ///
  /// In en, this message translates to:
  /// **'Submitting…'**
  String get enpNbSubmitSending;

  /// ENP native UI — NbStrings.submitNeedText
  ///
  /// In en, this message translates to:
  /// **'Add a subject and a message before sending.'**
  String get enpNbSubmitNeedText;

  /// ENP native UI — NbStrings.submitFailed
  ///
  /// In en, this message translates to:
  /// **'Could not email the monthly notarial book.'**
  String get enpNbSubmitFailed;

  /// ENP native UI — NbStrings.enfEmail
  ///
  /// In en, this message translates to:
  /// **'ens.enfaccreditation@judiciary.gov.ph'**
  String get enpNbEnfEmail;

  /// ENP native UI — NbStrings.bulkTitle
  ///
  /// In en, this message translates to:
  /// **'Bulk SC sync'**
  String get enpNbBulkTitle;

  /// ENP native UI — NbStrings.bulkIntro
  ///
  /// In en, this message translates to:
  /// **'Submit every pending entry in your book to the Supreme Court.'**
  String get enpNbBulkIntro;

  /// ENP native UI — NbStrings.bulkNone
  ///
  /// In en, this message translates to:
  /// **'No pending entries. Everything is synced.'**
  String get enpNbBulkNone;

  /// ENP native UI — NbStrings.bulkAction
  ///
  /// In en, this message translates to:
  /// **'Sync'**
  String get enpNbBulkAction;

  /// ENP native UI — NbStrings.bulkRunning
  ///
  /// In en, this message translates to:
  /// **'Syncing…'**
  String get enpNbBulkRunning;

  /// ENP native UI — NbStrings.incTitle
  ///
  /// In en, this message translates to:
  /// **'Record incomplete notarial act'**
  String get enpNbIncTitle;

  /// ENP native UI — NbStrings.incIntro
  ///
  /// In en, this message translates to:
  /// **'Log the reasons and circumstances when an electronic notarial act was not completed (ENB rule b).'**
  String get enpNbIncIntro;

  /// ENP native UI — NbStrings.incDocTitle
  ///
  /// In en, this message translates to:
  /// **'Document / session title'**
  String get enpNbIncDocTitle;

  /// ENP native UI — NbStrings.incDocHint
  ///
  /// In en, this message translates to:
  /// **'e.g. Deed of Sale, session aborted'**
  String get enpNbIncDocHint;

  /// ENP native UI — NbStrings.incActType
  ///
  /// In en, this message translates to:
  /// **'Intended notarial act type'**
  String get enpNbIncActType;

  /// ENP native UI — NbStrings.incPrincipal
  ///
  /// In en, this message translates to:
  /// **'Principal name'**
  String get enpNbIncPrincipal;

  /// ENP native UI — NbStrings.incPrincipalHint
  ///
  /// In en, this message translates to:
  /// **'e.g. Juan Dela Cruz'**
  String get enpNbIncPrincipalHint;

  /// ENP native UI — NbStrings.incReason
  ///
  /// In en, this message translates to:
  /// **'Reason not completed'**
  String get enpNbIncReason;

  /// ENP native UI — NbStrings.incCircumstances
  ///
  /// In en, this message translates to:
  /// **'Circumstances'**
  String get enpNbIncCircumstances;

  /// ENP native UI — NbStrings.incRequired
  ///
  /// In en, this message translates to:
  /// **'Title, principal name, reason and circumstances are required.'**
  String get enpNbIncRequired;

  /// ENP native UI — NbStrings.incSave
  ///
  /// In en, this message translates to:
  /// **'Record in ENB'**
  String get enpNbIncSave;

  /// ENP native UI — NbStrings.incSaving
  ///
  /// In en, this message translates to:
  /// **'Saving…'**
  String get enpNbIncSaving;

  /// ENP native UI — NbStrings.incDone
  ///
  /// In en, this message translates to:
  /// **'Incomplete act recorded in the Electronic Notarial Book.'**
  String get enpNbIncDone;

  /// ENP native UI — NbStrings.incFailed
  ///
  /// In en, this message translates to:
  /// **'Could not record the incomplete act.'**
  String get enpNbIncFailed;

  /// ENP native UI — NbStrings.sigTitle
  ///
  /// In en, this message translates to:
  /// **'ENB signature'**
  String get enpNbSigTitle;

  /// ENP native UI — NbStrings.sigIntro
  ///
  /// In en, this message translates to:
  /// **'This is the signature printed on your notarial register certification.'**
  String get enpNbSigIntro;

  /// ENP native UI — NbStrings.sigNone
  ///
  /// In en, this message translates to:
  /// **'No signature on file. Draw one below.'**
  String get enpNbSigNone;

  /// ENP native UI — NbStrings.sigCurrent
  ///
  /// In en, this message translates to:
  /// **'Current signature'**
  String get enpNbSigCurrent;

  /// ENP native UI — NbStrings.sigDraw
  ///
  /// In en, this message translates to:
  /// **'Draw your signature'**
  String get enpNbSigDraw;

  /// ENP native UI — NbStrings.sigClear
  ///
  /// In en, this message translates to:
  /// **'Clear'**
  String get enpNbSigClear;

  /// ENP native UI — NbStrings.sigSave
  ///
  /// In en, this message translates to:
  /// **'Save signature'**
  String get enpNbSigSave;

  /// ENP native UI — NbStrings.sigRemove
  ///
  /// In en, this message translates to:
  /// **'Remove saved signature'**
  String get enpNbSigRemove;

  /// ENP native UI — NbStrings.sigEmpty
  ///
  /// In en, this message translates to:
  /// **'Draw your signature before saving.'**
  String get enpNbSigEmpty;

  /// ENP native UI — NbStrings.sigSaved
  ///
  /// In en, this message translates to:
  /// **'Signature saved.'**
  String get enpNbSigSaved;

  /// ENP native UI — NbStrings.sigRemoved
  ///
  /// In en, this message translates to:
  /// **'Signature removed.'**
  String get enpNbSigRemoved;

  /// ENP native UI — NbStrings.sigFailed
  ///
  /// In en, this message translates to:
  /// **'Could not save the signature.'**
  String get enpNbSigFailed;

  /// ENP native UI — NbStrings.exportDone
  ///
  /// In en, this message translates to:
  /// **'Book exported.'**
  String get enpNbExportDone;

  /// ENP native UI — NbStrings.exportPdfDone
  ///
  /// In en, this message translates to:
  /// **'Notarial register PDF ready to share.'**
  String get enpNbExportPdfDone;

  /// ENP native UI — NbStrings.exportEmpty
  ///
  /// In en, this message translates to:
  /// **'There are no entries to export.'**
  String get enpNbExportEmpty;

  /// ENP native UI — NbStrings.exportFailed
  ///
  /// In en, this message translates to:
  /// **'Could not export the book.'**
  String get enpNbExportFailed;

  /// ENP native UI — NbStrings.detailTitle
  ///
  /// In en, this message translates to:
  /// **'Entry'**
  String get enpNbDetailTitle;

  /// ENP native UI — NbStrings.detailNotarialAct
  ///
  /// In en, this message translates to:
  /// **'Notarial act'**
  String get enpNbDetailNotarialAct;

  /// ENP native UI — NbStrings.detailPrincipals
  ///
  /// In en, this message translates to:
  /// **'Principals and witnesses'**
  String get enpNbDetailPrincipals;

  /// ENP native UI — NbStrings.detailLocation
  ///
  /// In en, this message translates to:
  /// **'Location'**
  String get enpNbDetailLocation;

  /// ENP native UI — NbStrings.detailPurpose
  ///
  /// In en, this message translates to:
  /// **'Purpose'**
  String get enpNbDetailPurpose;

  /// ENP native UI — NbStrings.detailFee
  ///
  /// In en, this message translates to:
  /// **'Fee'**
  String get enpNbDetailFee;

  /// ENP native UI — NbStrings.detailRemarks
  ///
  /// In en, this message translates to:
  /// **'Remarks'**
  String get enpNbDetailRemarks;

  /// ENP native UI — NbStrings.detailNrid
  ///
  /// In en, this message translates to:
  /// **'Supreme Court registry'**
  String get enpNbDetailNrid;

  /// ENP native UI — NbStrings.detailDocument
  ///
  /// In en, this message translates to:
  /// **'Notarized document'**
  String get enpNbDetailDocument;

  /// ENP native UI — NbStrings.detailTrail
  ///
  /// In en, this message translates to:
  /// **'Verification trail'**
  String get enpNbDetailTrail;

  /// ENP native UI — NbStrings.detailSignatures
  ///
  /// In en, this message translates to:
  /// **'ENB electronic signatures'**
  String get enpNbDetailSignatures;

  /// ENP native UI — NbStrings.detailAttestations
  ///
  /// In en, this message translates to:
  /// **'Notarial acknowledgments'**
  String get enpNbDetailAttestations;

  /// ENP native UI — NbStrings.detailAccess
  ///
  /// In en, this message translates to:
  /// **'ENB access requests'**
  String get enpNbDetailAccess;

  /// ENP native UI — NbStrings.detailPrincipalsLabel
  ///
  /// In en, this message translates to:
  /// **'Principal(s)'**
  String get enpNbDetailPrincipalsLabel;

  /// ENP native UI — NbStrings.detailWitnessesLabel
  ///
  /// In en, this message translates to:
  /// **'Witnesses'**
  String get enpNbDetailWitnessesLabel;

  /// ENP native UI — NbStrings.detailNone
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get enpNbDetailNone;

  /// ENP native UI — NbStrings.detailDateTime
  ///
  /// In en, this message translates to:
  /// **'Date and time'**
  String get enpNbDetailDateTime;

  /// ENP native UI — NbStrings.detailDocPageBook
  ///
  /// In en, this message translates to:
  /// **'Doc / page / book'**
  String get enpNbDetailDocPageBook;

  /// ENP native UI — NbStrings.detailMode
  ///
  /// In en, this message translates to:
  /// **'Mode'**
  String get enpNbDetailMode;

  /// ENP native UI — NbStrings.detailPurposeNotarization
  ///
  /// In en, this message translates to:
  /// **'Purpose of notarization'**
  String get enpNbDetailPurposeNotarization;

  /// ENP native UI — NbStrings.detailPurposeRequest
  ///
  /// In en, this message translates to:
  /// **'Purpose of request'**
  String get enpNbDetailPurposeRequest;

  /// ENP native UI — NbStrings.detailSigningMode
  ///
  /// In en, this message translates to:
  /// **'Signing mode'**
  String get enpNbDetailSigningMode;

  /// ENP native UI — NbStrings.detailPreSigned
  ///
  /// In en, this message translates to:
  /// **'Pre-signed: the principal signed the uploaded PDF before the session; the ENP applied the notarial seal during the session.'**
  String get enpNbDetailPreSigned;

  /// ENP native UI — NbStrings.detailPrincipalId
  ///
  /// In en, this message translates to:
  /// **'Principal ID'**
  String get enpNbDetailPrincipalId;

  /// ENP native UI — NbStrings.detailWitnessId
  ///
  /// In en, this message translates to:
  /// **'Witness ID'**
  String get enpNbDetailWitnessId;

  /// ENP native UI — NbStrings.detailNridLabel
  ///
  /// In en, this message translates to:
  /// **'NRID'**
  String get enpNbDetailNridLabel;

  /// ENP native UI — NbStrings.detailNrnLabel
  ///
  /// In en, this message translates to:
  /// **'Registry entry (NRN)'**
  String get enpNbDetailNrnLabel;

  /// ENP native UI — NbStrings.detailEnvironment
  ///
  /// In en, this message translates to:
  /// **'SC environment'**
  String get enpNbDetailEnvironment;

  /// ENP native UI — NbStrings.detailProjectUuid
  ///
  /// In en, this message translates to:
  /// **'Project UUID'**
  String get enpNbDetailProjectUuid;

  /// ENP native UI — NbStrings.detailPassword
  ///
  /// In en, this message translates to:
  /// **'Document password'**
  String get enpNbDetailPassword;

  /// ENP native UI — NbStrings.detailVerification
  ///
  /// In en, this message translates to:
  /// **'Verification code'**
  String get enpNbDetailVerification;

  /// ENP native UI — NbStrings.detailCopy
  ///
  /// In en, this message translates to:
  /// **'Copy'**
  String get enpNbDetailCopy;

  /// ENP native UI — NbStrings.detailCopied
  ///
  /// In en, this message translates to:
  /// **'Copied'**
  String get enpNbDetailCopied;

  /// ENP native UI — NbStrings.detailLoadCode
  ///
  /// In en, this message translates to:
  /// **'Load verification code'**
  String get enpNbDetailLoadCode;

  /// ENP native UI — NbStrings.detailCopyCode
  ///
  /// In en, this message translates to:
  /// **'Copy verification code'**
  String get enpNbDetailCopyCode;

  /// ENP native UI — NbStrings.detailCodeLoaded
  ///
  /// In en, this message translates to:
  /// **'Verification code loaded.'**
  String get enpNbDetailCodeLoaded;

  /// ENP native UI — NbStrings.detailNoCode
  ///
  /// In en, this message translates to:
  /// **'No verification code is available for this document yet.'**
  String get enpNbDetailNoCode;

  /// ENP native UI — NbStrings.detailView
  ///
  /// In en, this message translates to:
  /// **'View'**
  String get enpNbDetailView;

  /// ENP native UI — NbStrings.detailDownload
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get enpNbDetailDownload;

  /// ENP native UI — NbStrings.detailVerify
  ///
  /// In en, this message translates to:
  /// **'Verify document'**
  String get enpNbDetailVerify;

  /// ENP native UI — NbStrings.detailRevised
  ///
  /// In en, this message translates to:
  /// **'A corrected copy was issued; this is the current code.'**
  String get enpNbDetailRevised;

  /// ENP native UI — NbStrings.detailOpening
  ///
  /// In en, this message translates to:
  /// **'Opening…'**
  String get enpNbDetailOpening;

  /// ENP native UI — NbStrings.detailPdfNotReady
  ///
  /// In en, this message translates to:
  /// **'The notarized copy is still being prepared. Try again in a moment.'**
  String get enpNbDetailPdfNotReady;

  /// ENP native UI — NbStrings.detailPdfFailed
  ///
  /// In en, this message translates to:
  /// **'Could not open the notarized document.'**
  String get enpNbDetailPdfFailed;

  /// ENP native UI — NbStrings.detailNoSignatures
  ///
  /// In en, this message translates to:
  /// **'No electronic signatures recorded for this entry yet.'**
  String get enpNbDetailNoSignatures;

  /// ENP native UI — NbStrings.detailSignaturesRule
  ///
  /// In en, this message translates to:
  /// **'Rule 4 · live session · principal and witness e-signatures.'**
  String get enpNbDetailSignaturesRule;

  /// ENP native UI — NbStrings.detailTrailShow
  ///
  /// In en, this message translates to:
  /// **'Show'**
  String get enpNbDetailTrailShow;

  /// ENP native UI — NbStrings.detailTrailHide
  ///
  /// In en, this message translates to:
  /// **'Hide'**
  String get enpNbDetailTrailHide;

  /// ENP native UI — NbStrings.detailTrailEmpty
  ///
  /// In en, this message translates to:
  /// **'No activity recorded yet.'**
  String get enpNbDetailTrailEmpty;

  /// ENP native UI — NbStrings.detailTrailFailed
  ///
  /// In en, this message translates to:
  /// **'We could not load the verification trail.'**
  String get enpNbDetailTrailFailed;

  /// ENP native UI — NbStrings.detailCancelled
  ///
  /// In en, this message translates to:
  /// **'This booking was cancelled.'**
  String get enpNbDetailCancelled;

  /// ENP native UI — NbStrings.detailReason
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get enpNbDetailReason;

  /// ENP native UI — NbStrings.detailCircumstances
  ///
  /// In en, this message translates to:
  /// **'Circumstances'**
  String get enpNbDetailCircumstances;

  /// ENP native UI — NbStrings.detailIsVoid
  ///
  /// In en, this message translates to:
  /// **'This notarial book entry is void.'**
  String get enpNbDetailIsVoid;

  /// ENP native UI — NbStrings.detailClientRequest
  ///
  /// In en, this message translates to:
  /// **'Client request'**
  String get enpNbDetailClientRequest;

  /// ENP native UI — NbStrings.detailSyncFailedTitle
  ///
  /// In en, this message translates to:
  /// **'SC sync failed'**
  String get enpNbDetailSyncFailedTitle;

  /// ENP native UI — NbStrings.detailAccessRequested
  ///
  /// In en, this message translates to:
  /// **'Requested'**
  String get enpNbDetailAccessRequested;

  /// ENP native UI — NbStrings.detailReview
  ///
  /// In en, this message translates to:
  /// **'Review request'**
  String get enpNbDetailReview;

  /// ENP native UI — NbStrings.detailUpgrade
  ///
  /// In en, this message translates to:
  /// **'Upgrade storage'**
  String get enpNbDetailUpgrade;

  /// ENP native UI — NbStrings.detailUpgradeTitle
  ///
  /// In en, this message translates to:
  /// **'Upgrade storage period'**
  String get enpNbDetailUpgradeTitle;

  /// ENP native UI — NbStrings.detailUpgradeBody
  ///
  /// In en, this message translates to:
  /// **'This keeps the notarized document for 1 more year and uses 1 token. Buy tokens on the web portal if you have none.'**
  String get enpNbDetailUpgradeBody;

  /// ENP native UI — NbStrings.detailUpgradeConfirm
  ///
  /// In en, this message translates to:
  /// **'Use 1 token'**
  String get enpNbDetailUpgradeConfirm;

  /// ENP native UI — NbStrings.detailUpgraded
  ///
  /// In en, this message translates to:
  /// **'Storage extended by 1 year.'**
  String get enpNbDetailUpgraded;

  /// ENP native UI — NbStrings.detailStorageExpired
  ///
  /// In en, this message translates to:
  /// **'Storage expired'**
  String get enpNbDetailStorageExpired;

  /// ENP native UI — NbStrings.detailStorageExpiring
  ///
  /// In en, this message translates to:
  /// **'Storage expiring'**
  String get enpNbDetailStorageExpiring;

  /// ENP native UI — NbStrings.detailMarkVoid
  ///
  /// In en, this message translates to:
  /// **'Mark as void'**
  String get enpNbDetailMarkVoid;

  /// ENP native UI — NbStrings.detailReviewVoid
  ///
  /// In en, this message translates to:
  /// **'Review and mark void'**
  String get enpNbDetailReviewVoid;

  /// ENP native UI — NbStrings.detailMore
  ///
  /// In en, this message translates to:
  /// **'More actions'**
  String get enpNbDetailMore;

  /// ENP native UI — NbStrings.detailLoadFailed
  ///
  /// In en, this message translates to:
  /// **'Could not load this entry.'**
  String get enpNbDetailLoadFailed;

  /// ENP native UI — NbStrings.voidTitle
  ///
  /// In en, this message translates to:
  /// **'Mark this entry as void?'**
  String get enpNbVoidTitle;

  /// ENP native UI — NbStrings.voidBody
  ///
  /// In en, this message translates to:
  /// **'This marks the notarial book entry as void. Enter the void reason. You cannot undo this from the book list.'**
  String get enpNbVoidBody;

  /// ENP native UI — NbStrings.voidClientReason
  ///
  /// In en, this message translates to:
  /// **'Client reason'**
  String get enpNbVoidClientReason;

  /// ENP native UI — NbStrings.voidReasonLabel
  ///
  /// In en, this message translates to:
  /// **'Void reason'**
  String get enpNbVoidReasonLabel;

  /// ENP native UI — NbStrings.voidReasonHint
  ///
  /// In en, this message translates to:
  /// **'Enter the void reason…'**
  String get enpNbVoidReasonHint;

  /// ENP native UI — NbStrings.voidConfirm
  ///
  /// In en, this message translates to:
  /// **'Mark as void'**
  String get enpNbVoidConfirm;

  /// ENP native UI — NbStrings.voidWorking
  ///
  /// In en, this message translates to:
  /// **'Voiding…'**
  String get enpNbVoidWorking;

  /// ENP native UI — NbStrings.voidDone
  ///
  /// In en, this message translates to:
  /// **'Entry marked as void.'**
  String get enpNbVoidDone;

  /// ENP native UI — NbStrings.voidFailed
  ///
  /// In en, this message translates to:
  /// **'Could not void this entry.'**
  String get enpNbVoidFailed;

  /// ENP native UI — NbStrings.voidNeedReason
  ///
  /// In en, this message translates to:
  /// **'Enter a void reason.'**
  String get enpNbVoidNeedReason;

  /// ENP native UI — NbStrings.decideTitle
  ///
  /// In en, this message translates to:
  /// **'ENB access request'**
  String get enpNbDecideTitle;

  /// ENP native UI — NbStrings.decideGrant
  ///
  /// In en, this message translates to:
  /// **'Grant'**
  String get enpNbDecideGrant;

  /// ENP native UI — NbStrings.decideRefuse
  ///
  /// In en, this message translates to:
  /// **'Refuse'**
  String get enpNbDecideRefuse;

  /// ENP native UI — NbStrings.decideRefusalLabel
  ///
  /// In en, this message translates to:
  /// **'Reason for refusing'**
  String get enpNbDecideRefusalLabel;

  /// ENP native UI — NbStrings.decideRefusalNeed
  ///
  /// In en, this message translates to:
  /// **'Enter a reason for refusing.'**
  String get enpNbDecideRefusalNeed;

  /// ENP native UI — NbStrings.decideSignatureNeed
  ///
  /// In en, this message translates to:
  /// **'Your ENP signature is required to grant access. Add one under ENB signature.'**
  String get enpNbDecideSignatureNeed;

  /// ENP native UI — NbStrings.decideGranted
  ///
  /// In en, this message translates to:
  /// **'Access granted.'**
  String get enpNbDecideGranted;

  /// ENP native UI — NbStrings.decideRefused
  ///
  /// In en, this message translates to:
  /// **'Access refused.'**
  String get enpNbDecideRefused;

  /// ENP native UI — NbStrings.decideFailed
  ///
  /// In en, this message translates to:
  /// **'Could not record the decision.'**
  String get enpNbDecideFailed;

  /// ENP native UI — NbStrings.decideCtc
  ///
  /// In en, this message translates to:
  /// **'Certified true copy requests are handled on the web portal.'**
  String get enpNbDecideCtc;

  /// ENP native UI — NbStrings.requestInspect
  ///
  /// In en, this message translates to:
  /// **'Inspect'**
  String get enpNbRequestInspect;

  /// ENP native UI — NbStrings.requestCopy
  ///
  /// In en, this message translates to:
  /// **'Copy'**
  String get enpNbRequestCopy;

  /// ENP native UI — NbStrings.requestDisposal
  ///
  /// In en, this message translates to:
  /// **'Disposal'**
  String get enpNbRequestDisposal;

  /// ENP native UI — NbStrings.outcomePending
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get enpNbOutcomePending;

  /// ENP native UI — NbStrings.outcomeGranted
  ///
  /// In en, this message translates to:
  /// **'Granted'**
  String get enpNbOutcomeGranted;

  /// ENP native UI — NbStrings.outcomeRefused
  ///
  /// In en, this message translates to:
  /// **'Refused'**
  String get enpNbOutcomeRefused;

  /// ENP native UI — NbStrings.cancel
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get enpNbCancel;

  /// ENP native UI — NbStrings.close
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get enpNbClose;

  /// ENP native UI — NbStrings.done
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get enpNbDone;

  /// ENP native UI — EnpToolsStrings.retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpToolsRetry;

  /// ENP native UI — EnpToolsStrings.cancel
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get enpToolsCancel;

  /// ENP native UI — EnpToolsStrings.close
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get enpToolsClose;

  /// ENP native UI — EnpToolsStrings.loadFailed
  ///
  /// In en, this message translates to:
  /// **'Could not load this page.'**
  String get enpToolsLoadFailed;

  /// ENP native UI — EnpToolsStrings.noMatch
  ///
  /// In en, this message translates to:
  /// **'No results for these filters'**
  String get enpToolsNoMatch;

  /// ENP native UI — EnpToolsStrings.clearFilters
  ///
  /// In en, this message translates to:
  /// **'Clear filters'**
  String get enpToolsClearFilters;

  /// ENP native UI — EnpToolsStrings.all
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get enpToolsAll;

  /// ENP native UI — EnpToolsStrings.recSearchHint
  ///
  /// In en, this message translates to:
  /// **'Search by document name, ENP or date'**
  String get enpToolsRecSearchHint;

  /// ENP native UI — EnpToolsStrings.recFilterAvailable
  ///
  /// In en, this message translates to:
  /// **'Available'**
  String get enpToolsRecFilterAvailable;

  /// ENP native UI — EnpToolsStrings.recFilterExpiring
  ///
  /// In en, this message translates to:
  /// **'Expiring soon'**
  String get enpToolsRecFilterExpiring;

  /// ENP native UI — EnpToolsStrings.recFilterExpired
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get enpToolsRecFilterExpired;

  /// ENP native UI — EnpToolsStrings.recEmpty
  ///
  /// In en, this message translates to:
  /// **'No recordings yet'**
  String get enpToolsRecEmpty;

  /// ENP native UI — EnpToolsStrings.recEmptyHint
  ///
  /// In en, this message translates to:
  /// **'Recordings of your sessions appear here for 90 days.'**
  String get enpToolsRecEmptyHint;

  /// ENP native UI — EnpToolsStrings.recLatest
  ///
  /// In en, this message translates to:
  /// **'Latest'**
  String get enpToolsRecLatest;

  /// ENP native UI — EnpToolsStrings.recAccessInfo
  ///
  /// In en, this message translates to:
  /// **'Online access lasts 90 days from the session date. Extend an appointment’s recordings to 1 year for ₱50; one payment covers all of its recordings.'**
  String get enpToolsRecAccessInfo;

  /// ENP native UI — EnpToolsStrings.recChargesTitle
  ///
  /// In en, this message translates to:
  /// **'Qredit charges'**
  String get enpToolsRecChargesTitle;

  /// ENP native UI — EnpToolsStrings.recChargesBody
  ///
  /// In en, this message translates to:
  /// **'+1 Qredit if the client opts in to recording\n+1 Qredit if the ENP opts in to recording\nRecording fees are fixed and do not depend on the length of the recording.'**
  String get enpToolsRecChargesBody;

  /// ENP native UI — EnpToolsStrings.recExtensionsTitle
  ///
  /// In en, this message translates to:
  /// **'Extension requests'**
  String get enpToolsRecExtensionsTitle;

  /// ENP native UI — EnpToolsStrings.recExtensionsEmpty
  ///
  /// In en, this message translates to:
  /// **'No extension requests'**
  String get enpToolsRecExtensionsEmpty;

  /// ENP native UI — EnpToolsStrings.recPlay
  ///
  /// In en, this message translates to:
  /// **'Play'**
  String get enpToolsRecPlay;

  /// ENP native UI — EnpToolsStrings.recPlayAll
  ///
  /// In en, this message translates to:
  /// **'Play all'**
  String get enpToolsRecPlayAll;

  /// ENP native UI — EnpToolsStrings.recDownload
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get enpToolsRecDownload;

  /// ENP native UI — EnpToolsStrings.recExtend
  ///
  /// In en, this message translates to:
  /// **'Extend access (1 year)'**
  String get enpToolsRecExtend;

  /// ENP native UI — EnpToolsStrings.recDelete
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get enpToolsRecDelete;

  /// ENP native UI — EnpToolsStrings.recDeleteTitle
  ///
  /// In en, this message translates to:
  /// **'Delete this recording?'**
  String get enpToolsRecDeleteTitle;

  /// ENP native UI — EnpToolsStrings.recDeleteBody
  ///
  /// In en, this message translates to:
  /// **'This cannot be undone.'**
  String get enpToolsRecDeleteBody;

  /// ENP native UI — EnpToolsStrings.recDeleted
  ///
  /// In en, this message translates to:
  /// **'Recording deleted'**
  String get enpToolsRecDeleted;

  /// ENP native UI — EnpToolsStrings.recOpenFailed
  ///
  /// In en, this message translates to:
  /// **'Could not open the recording.'**
  String get enpToolsRecOpenFailed;

  /// ENP native UI — EnpToolsStrings.recPrevious
  ///
  /// In en, this message translates to:
  /// **'Previous'**
  String get enpToolsRecPrevious;

  /// ENP native UI — EnpToolsStrings.recNext
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get enpToolsRecNext;

  /// ENP native UI — EnpToolsStrings.recExtendTitle
  ///
  /// In en, this message translates to:
  /// **'Extend recording access'**
  String get enpToolsRecExtendTitle;

  /// ENP native UI — EnpToolsStrings.recStep1
  ///
  /// In en, this message translates to:
  /// **'Pay ₱50 by bank transfer'**
  String get enpToolsRecStep1;

  /// ENP native UI — EnpToolsStrings.recStep2
  ///
  /// In en, this message translates to:
  /// **'Upload your payment proof'**
  String get enpToolsRecStep2;

  /// ENP native UI — EnpToolsStrings.recStep3
  ///
  /// In en, this message translates to:
  /// **'Wait for confirmation'**
  String get enpToolsRecStep3;

  /// ENP native UI — EnpToolsStrings.recRefLabel
  ///
  /// In en, this message translates to:
  /// **'Reference number'**
  String get enpToolsRecRefLabel;

  /// ENP native UI — EnpToolsStrings.recRefHint
  ///
  /// In en, this message translates to:
  /// **'From your bank transfer'**
  String get enpToolsRecRefHint;

  /// ENP native UI — EnpToolsStrings.recRefMissing
  ///
  /// In en, this message translates to:
  /// **'Enter the reference number from your bank transfer.'**
  String get enpToolsRecRefMissing;

  /// ENP native UI — EnpToolsStrings.recProofLabel
  ///
  /// In en, this message translates to:
  /// **'Proof of payment'**
  String get enpToolsRecProofLabel;

  /// ENP native UI — EnpToolsStrings.recProofPick
  ///
  /// In en, this message translates to:
  /// **'Choose a file'**
  String get enpToolsRecProofPick;

  /// ENP native UI — EnpToolsStrings.recProofMissing
  ///
  /// In en, this message translates to:
  /// **'Attach a screenshot or receipt of your bank transfer.'**
  String get enpToolsRecProofMissing;

  /// ENP native UI — EnpToolsStrings.recProofSend
  ///
  /// In en, this message translates to:
  /// **'Send proof'**
  String get enpToolsRecProofSend;

  /// ENP native UI — EnpToolsStrings.recProofSent
  ///
  /// In en, this message translates to:
  /// **'Proof of payment sent to Quanby'**
  String get enpToolsRecProofSent;

  /// ENP native UI — EnpToolsStrings.recCancelRequest
  ///
  /// In en, this message translates to:
  /// **'Cancel request'**
  String get enpToolsRecCancelRequest;

  /// ENP native UI — EnpToolsStrings.recStartFailed
  ///
  /// In en, this message translates to:
  /// **'Could not start the extension request.'**
  String get enpToolsRecStartFailed;

  /// ENP native UI — EnpToolsStrings.recExpired
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get enpToolsRecExpired;

  /// ENP native UI — EnpToolsStrings.billSearchHint
  ///
  /// In en, this message translates to:
  /// **'Search companies'**
  String get enpToolsBillSearchHint;

  /// ENP native UI — EnpToolsStrings.billGrant
  ///
  /// In en, this message translates to:
  /// **'Grant company'**
  String get enpToolsBillGrant;

  /// ENP native UI — EnpToolsStrings.billGrantTitle
  ///
  /// In en, this message translates to:
  /// **'Grant a billing company'**
  String get enpToolsBillGrantTitle;

  /// ENP native UI — EnpToolsStrings.billCompanyName
  ///
  /// In en, this message translates to:
  /// **'Company name'**
  String get enpToolsBillCompanyName;

  /// ENP native UI — EnpToolsStrings.billNotes
  ///
  /// In en, this message translates to:
  /// **'Notes'**
  String get enpToolsBillNotes;

  /// ENP native UI — EnpToolsStrings.billNotesHint
  ///
  /// In en, this message translates to:
  /// **'Optional'**
  String get enpToolsBillNotesHint;

  /// ENP native UI — EnpToolsStrings.billCompanyMissing
  ///
  /// In en, this message translates to:
  /// **'Enter the company name.'**
  String get enpToolsBillCompanyMissing;

  /// ENP native UI — EnpToolsStrings.billGranted
  ///
  /// In en, this message translates to:
  /// **'Company added'**
  String get enpToolsBillGranted;

  /// ENP native UI — EnpToolsStrings.billEmpty
  ///
  /// In en, this message translates to:
  /// **'No billing accounts yet'**
  String get enpToolsBillEmpty;

  /// ENP native UI — EnpToolsStrings.billEmptyHint
  ///
  /// In en, this message translates to:
  /// **'Grant a company so its fees can be billed on a monthly retainer.'**
  String get enpToolsBillEmptyHint;

  /// ENP native UI — EnpToolsStrings.billFirmReadonly
  ///
  /// In en, this message translates to:
  /// **'View firm billing companies and remaining retainer. Your firm admin sets retainers; you can use them when quoting.'**
  String get enpToolsBillFirmReadonly;

  /// ENP native UI — EnpToolsStrings.billFirmEmptyHint
  ///
  /// In en, this message translates to:
  /// **'Your firm admin grants billing companies. You can select them when quoting.'**
  String get enpToolsBillFirmEmptyHint;

  /// ENP native UI — EnpToolsStrings.billUnbilled
  ///
  /// In en, this message translates to:
  /// **'Unbilled fees'**
  String get enpToolsBillUnbilled;

  /// ENP native UI — EnpToolsStrings.billFilterTitle
  ///
  /// In en, this message translates to:
  /// **'Filter accounts'**
  String get enpToolsBillFilterTitle;

  /// ENP native UI — EnpToolsStrings.billStatus
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get enpToolsBillStatus;

  /// ENP native UI — EnpToolsStrings.billRetainer
  ///
  /// In en, this message translates to:
  /// **'Retainer'**
  String get enpToolsBillRetainer;

  /// ENP native UI — EnpToolsStrings.billSort
  ///
  /// In en, this message translates to:
  /// **'Sort'**
  String get enpToolsBillSort;

  /// ENP native UI — EnpToolsStrings.billSortName
  ///
  /// In en, this message translates to:
  /// **'Name A–Z'**
  String get enpToolsBillSortName;

  /// ENP native UI — EnpToolsStrings.billSortUnbilled
  ///
  /// In en, this message translates to:
  /// **'Most unbilled'**
  String get enpToolsBillSortUnbilled;

  /// ENP native UI — EnpToolsStrings.billRetWith
  ///
  /// In en, this message translates to:
  /// **'With retainer'**
  String get enpToolsBillRetWith;

  /// ENP native UI — EnpToolsStrings.billRetWithout
  ///
  /// In en, this message translates to:
  /// **'No retainer'**
  String get enpToolsBillRetWithout;

  /// ENP native UI — EnpToolsStrings.billNoRetainer
  ///
  /// In en, this message translates to:
  /// **'No retainer'**
  String get enpToolsBillNoRetainer;

  /// ENP native UI — EnpToolsStrings.billRetainerCard
  ///
  /// In en, this message translates to:
  /// **'Monthly retainer'**
  String get enpToolsBillRetainerCard;

  /// ENP native UI — EnpToolsStrings.billRemaining
  ///
  /// In en, this message translates to:
  /// **'remaining'**
  String get enpToolsBillRemaining;

  /// ENP native UI — EnpToolsStrings.billMonthly
  ///
  /// In en, this message translates to:
  /// **'Monthly amount'**
  String get enpToolsBillMonthly;

  /// ENP native UI — EnpToolsStrings.billPeriod
  ///
  /// In en, this message translates to:
  /// **'Period'**
  String get enpToolsBillPeriod;

  /// ENP native UI — EnpToolsStrings.billCoverage
  ///
  /// In en, this message translates to:
  /// **'Coverage'**
  String get enpToolsBillCoverage;

  /// ENP native UI — EnpToolsStrings.billSaveCoverage
  ///
  /// In en, this message translates to:
  /// **'Save coverage'**
  String get enpToolsBillSaveCoverage;

  /// ENP native UI — EnpToolsStrings.billCoverageSaved
  ///
  /// In en, this message translates to:
  /// **'Coverage saved'**
  String get enpToolsBillCoverageSaved;

  /// ENP native UI — EnpToolsStrings.billEndRetainer
  ///
  /// In en, this message translates to:
  /// **'End retainer'**
  String get enpToolsBillEndRetainer;

  /// ENP native UI — EnpToolsStrings.billEndTitle
  ///
  /// In en, this message translates to:
  /// **'End this retainer?'**
  String get enpToolsBillEndTitle;

  /// ENP native UI — EnpToolsStrings.billEndBody
  ///
  /// In en, this message translates to:
  /// **'The company stays, but no more fees are drawn against a retainer.'**
  String get enpToolsBillEndBody;

  /// ENP native UI — EnpToolsStrings.billEnded
  ///
  /// In en, this message translates to:
  /// **'Retainer ended'**
  String get enpToolsBillEnded;

  /// ENP native UI — EnpToolsStrings.billSetRetainer
  ///
  /// In en, this message translates to:
  /// **'Set retainer'**
  String get enpToolsBillSetRetainer;

  /// ENP native UI — EnpToolsStrings.billSetTitle
  ///
  /// In en, this message translates to:
  /// **'Set monthly retainer'**
  String get enpToolsBillSetTitle;

  /// ENP native UI — EnpToolsStrings.billAmount
  ///
  /// In en, this message translates to:
  /// **'Monthly amount (PHP)'**
  String get enpToolsBillAmount;

  /// ENP native UI — EnpToolsStrings.billAmountInvalid
  ///
  /// In en, this message translates to:
  /// **'Enter a whole amount above zero.'**
  String get enpToolsBillAmountInvalid;

  /// ENP native UI — EnpToolsStrings.billCoverageMissing
  ///
  /// In en, this message translates to:
  /// **'Describe what the retainer covers.'**
  String get enpToolsBillCoverageMissing;

  /// ENP native UI — EnpToolsStrings.billRetainerSaved
  ///
  /// In en, this message translates to:
  /// **'Retainer saved'**
  String get enpToolsBillRetainerSaved;

  /// ENP native UI — EnpToolsStrings.billUsage
  ///
  /// In en, this message translates to:
  /// **'Retainer usage'**
  String get enpToolsBillUsage;

  /// ENP native UI — EnpToolsStrings.billUsageEmpty
  ///
  /// In en, this message translates to:
  /// **'No usage yet'**
  String get enpToolsBillUsageEmpty;

  /// ENP native UI — EnpToolsStrings.billStatements
  ///
  /// In en, this message translates to:
  /// **'Statements'**
  String get enpToolsBillStatements;

  /// ENP native UI — EnpToolsStrings.billStatementsEmpty
  ///
  /// In en, this message translates to:
  /// **'No statements yet'**
  String get enpToolsBillStatementsEmpty;

  /// ENP native UI — EnpToolsStrings.billTerms
  ///
  /// In en, this message translates to:
  /// **'Payment terms'**
  String get enpToolsBillTerms;

  /// ENP native UI — EnpToolsStrings.qrAvailable
  ///
  /// In en, this message translates to:
  /// **'Available Qredits'**
  String get enpToolsQrAvailable;

  /// ENP native UI — EnpToolsStrings.qrPending
  ///
  /// In en, this message translates to:
  /// **'Pending approval'**
  String get enpToolsQrPending;

  /// ENP native UI — EnpToolsStrings.qrDebt
  ///
  /// In en, this message translates to:
  /// **'Outstanding debt'**
  String get enpToolsQrDebt;

  /// ENP native UI — EnpToolsStrings.qrPendingNote
  ///
  /// In en, this message translates to:
  /// **'Paid and waiting for approval — not spendable yet.'**
  String get enpToolsQrPendingNote;

  /// ENP native UI — EnpToolsStrings.qrDebtNote
  ///
  /// In en, this message translates to:
  /// **'Clear this debt before starting a session.'**
  String get enpToolsQrDebtNote;

  /// ENP native UI — EnpToolsStrings.qrBuy
  ///
  /// In en, this message translates to:
  /// **'Buy / Request Qredits'**
  String get enpToolsQrBuy;

  /// ENP native UI — EnpToolsStrings.qrAvailableSoon
  ///
  /// In en, this message translates to:
  /// **'Available soon'**
  String get enpToolsQrAvailableSoon;

  /// ENP native UI — EnpToolsStrings.qrRedeem
  ///
  /// In en, this message translates to:
  /// **'Redeem voucher'**
  String get enpToolsQrRedeem;

  /// ENP native UI — EnpToolsStrings.qrRedeemSub
  ///
  /// In en, this message translates to:
  /// **'Enter a 6-character voucher code'**
  String get enpToolsQrRedeemSub;

  /// ENP native UI — EnpToolsStrings.qrCodeLabel
  ///
  /// In en, this message translates to:
  /// **'Voucher code'**
  String get enpToolsQrCodeLabel;

  /// ENP native UI — EnpToolsStrings.qrCodeHint
  ///
  /// In en, this message translates to:
  /// **'ABC123'**
  String get enpToolsQrCodeHint;

  /// ENP native UI — EnpToolsStrings.qrCodeInvalid
  ///
  /// In en, this message translates to:
  /// **'Voucher codes are 6 letters and numbers.'**
  String get enpToolsQrCodeInvalid;

  /// ENP native UI — EnpToolsStrings.qrRedeemAction
  ///
  /// In en, this message translates to:
  /// **'Redeem'**
  String get enpToolsQrRedeemAction;

  /// ENP native UI — EnpToolsStrings.inviteIntro
  ///
  /// In en, this message translates to:
  /// **'Clients scan this QR to upload documents straight to you.'**
  String get enpToolsInviteIntro;

  /// ENP native UI — EnpToolsStrings.inviteShare
  ///
  /// In en, this message translates to:
  /// **'Share link'**
  String get enpToolsInviteShare;

  /// ENP native UI — EnpToolsStrings.inviteCopy
  ///
  /// In en, this message translates to:
  /// **'Copy link'**
  String get enpToolsInviteCopy;

  /// ENP native UI — EnpToolsStrings.inviteCopied
  ///
  /// In en, this message translates to:
  /// **'Link copied'**
  String get enpToolsInviteCopied;

  /// ENP native UI — EnpToolsStrings.inviteLoadFailed
  ///
  /// In en, this message translates to:
  /// **'Could not load your invite QR.'**
  String get enpToolsInviteLoadFailed;

  /// ENP native UI — EnpToolsStrings.recParts
  ///
  /// In en, this message translates to:
  /// **'{n, plural, =1{1 part} other{{n} parts}}'**
  String enpToolsRecParts(num n);

  /// ENP native UI — EnpToolsStrings.recPartOf
  ///
  /// In en, this message translates to:
  /// **'Part {i} of {n}'**
  String enpToolsRecPartOf(int i, int n);

  /// ENP native UI — EnpToolsStrings.recDaysLeft
  ///
  /// In en, this message translates to:
  /// **'{d, plural, =1{1 day left} other{{d} days left}}'**
  String enpToolsRecDaysLeft(num d);

  /// ENP native UI — EnpToolsStrings.billTermsDays
  ///
  /// In en, this message translates to:
  /// **'{d} days'**
  String enpToolsBillTermsDays(int d);

  /// ENP native UI — EnpToolsStrings.qrRedeemed
  ///
  /// In en, this message translates to:
  /// **'{n, plural, =1{1 Qredit added} other{{n} Qredits added}}'**
  String enpToolsQrRedeemed(num n);

  /// ENP native UI — EnpToolsStrings.qrDebtRepaid
  ///
  /// In en, this message translates to:
  /// **'{n} applied to your debt'**
  String enpToolsQrDebtRepaid(int n);

  /// ENP native UI — EnpToolsStrings.inviteQrLabel
  ///
  /// In en, this message translates to:
  /// **'Client upload QR for {name}'**
  String enpToolsInviteQrLabel(String name);

  /// ENP native UI — EnpToolsStrings.inviteShareText
  ///
  /// In en, this message translates to:
  /// **'Upload your documents to {name} for notarization: {url}'**
  String enpToolsInviteShareText(String name, String url);

  /// ENP native UI — UploadForClientStrings.stepClient
  ///
  /// In en, this message translates to:
  /// **'Client and documents'**
  String get enpUpClientStepClient;

  /// ENP native UI — UploadForClientStrings.stepDetails
  ///
  /// In en, this message translates to:
  /// **'Document details'**
  String get enpUpClientStepDetails;

  /// ENP native UI — UploadForClientStrings.stepQuote
  ///
  /// In en, this message translates to:
  /// **'Set quote and send'**
  String get enpUpClientStepQuote;

  /// ENP native UI — UploadForClientStrings.intro
  ///
  /// In en, this message translates to:
  /// **'Already have the correct document? Upload it for your client, fill in the document details, then send the quote. The client receives it ready to pay.'**
  String get enpUpClientIntro;

  /// ENP native UI — UploadForClientStrings.clientLabel
  ///
  /// In en, this message translates to:
  /// **'Client'**
  String get enpUpClientClientLabel;

  /// ENP native UI — UploadForClientStrings.clientPlaceholder
  ///
  /// In en, this message translates to:
  /// **'Choose a client'**
  String get enpUpClientClientPlaceholder;

  /// ENP native UI — UploadForClientStrings.clientChange
  ///
  /// In en, this message translates to:
  /// **'Change'**
  String get enpUpClientClientChange;

  /// ENP native UI — UploadForClientStrings.clientSearchHint
  ///
  /// In en, this message translates to:
  /// **'Search clients by name or email'**
  String get enpUpClientClientSearchHint;

  /// ENP native UI — UploadForClientStrings.clientSearchPrompt
  ///
  /// In en, this message translates to:
  /// **'Type a client name or email to search registered clients.'**
  String get enpUpClientClientSearchPrompt;

  /// ENP native UI — UploadForClientStrings.clientNoMatch
  ///
  /// In en, this message translates to:
  /// **'No clients match that search.'**
  String get enpUpClientClientNoMatch;

  /// ENP native UI — UploadForClientStrings.clientLoading
  ///
  /// In en, this message translates to:
  /// **'Loading clients'**
  String get enpUpClientClientLoading;

  /// ENP native UI — UploadForClientStrings.clientLoadFailed
  ///
  /// In en, this message translates to:
  /// **'Could not load clients.'**
  String get enpUpClientClientLoadFailed;

  /// ENP native UI — UploadForClientStrings.clientSheetTitle
  ///
  /// In en, this message translates to:
  /// **'Choose a client'**
  String get enpUpClientClientSheetTitle;

  /// ENP native UI — UploadForClientStrings.sessionModeLabel
  ///
  /// In en, this message translates to:
  /// **'Session mode'**
  String get enpUpClientSessionModeLabel;

  /// ENP native UI — UploadForClientStrings.modeRemote
  ///
  /// In en, this message translates to:
  /// **'Remote (online)'**
  String get enpUpClientModeRemote;

  /// ENP native UI — UploadForClientStrings.modeInPerson
  ///
  /// In en, this message translates to:
  /// **'In person'**
  String get enpUpClientModeInPerson;

  /// ENP native UI — UploadForClientStrings.modeHybrid
  ///
  /// In en, this message translates to:
  /// **'Hybrid'**
  String get enpUpClientModeHybrid;

  /// ENP native UI — UploadForClientStrings.appearanceLabel
  ///
  /// In en, this message translates to:
  /// **'Client appearance'**
  String get enpUpClientAppearanceLabel;

  /// ENP native UI — UploadForClientStrings.appearanceInPerson
  ///
  /// In en, this message translates to:
  /// **'In person'**
  String get enpUpClientAppearanceInPerson;

  /// ENP native UI — UploadForClientStrings.appearanceRemote
  ///
  /// In en, this message translates to:
  /// **'Online'**
  String get enpUpClientAppearanceRemote;

  /// ENP native UI — UploadForClientStrings.titleLabel
  ///
  /// In en, this message translates to:
  /// **'Title'**
  String get enpUpClientTitleLabel;

  /// ENP native UI — UploadForClientStrings.titleHint
  ///
  /// In en, this message translates to:
  /// **'Defaults from file name'**
  String get enpUpClientTitleHint;

  /// ENP native UI — UploadForClientStrings.noteLabel
  ///
  /// In en, this message translates to:
  /// **'Note'**
  String get enpUpClientNoteLabel;

  /// ENP native UI — UploadForClientStrings.noteHint
  ///
  /// In en, this message translates to:
  /// **'Context for the client'**
  String get enpUpClientNoteHint;

  /// ENP native UI — UploadForClientStrings.optional
  ///
  /// In en, this message translates to:
  /// **'optional'**
  String get enpUpClientOptional;

  /// ENP native UI — UploadForClientStrings.documentsHeading
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get enpUpClientDocumentsHeading;

  /// ENP native UI — UploadForClientStrings.documentsSelectClientFirst
  ///
  /// In en, this message translates to:
  /// **'Select a client before attaching documents.'**
  String get enpUpClientDocumentsSelectClientFirst;

  /// ENP native UI — UploadForClientStrings.addDocuments
  ///
  /// In en, this message translates to:
  /// **'Add documents'**
  String get enpUpClientAddDocuments;

  /// ENP native UI — UploadForClientStrings.addMore
  ///
  /// In en, this message translates to:
  /// **'Add more'**
  String get enpUpClientAddMore;

  /// ENP native UI — UploadForClientStrings.uploading
  ///
  /// In en, this message translates to:
  /// **'Uploading'**
  String get enpUpClientUploading;

  /// ENP native UI — UploadForClientStrings.uploadFailed
  ///
  /// In en, this message translates to:
  /// **'Upload failed'**
  String get enpUpClientUploadFailed;

  /// ENP native UI — UploadForClientStrings.retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpUpClientRetry;

  /// ENP native UI — UploadForClientStrings.remove
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get enpUpClientRemove;

  /// ENP native UI — UploadForClientStrings.uploaded
  ///
  /// In en, this message translates to:
  /// **'Uploaded'**
  String get enpUpClientUploaded;

  /// ENP native UI — UploadForClientStrings.docTypeLabel
  ///
  /// In en, this message translates to:
  /// **'Document type'**
  String get enpUpClientDocTypeLabel;

  /// ENP native UI — UploadForClientStrings.docTypeOtherLabel
  ///
  /// In en, this message translates to:
  /// **'Name of the document type'**
  String get enpUpClientDocTypeOtherLabel;

  /// ENP native UI — UploadForClientStrings.actLabel
  ///
  /// In en, this message translates to:
  /// **'Notarial act'**
  String get enpUpClientActLabel;

  /// ENP native UI — UploadForClientStrings.purposeLabel
  ///
  /// In en, this message translates to:
  /// **'Purpose of notarization'**
  String get enpUpClientPurposeLabel;

  /// ENP native UI — UploadForClientStrings.purposeHint
  ///
  /// In en, this message translates to:
  /// **'Why the client needs this notarized'**
  String get enpUpClientPurposeHint;

  /// ENP native UI — UploadForClientStrings.clientSignsLabel
  ///
  /// In en, this message translates to:
  /// **'The client signs this document'**
  String get enpUpClientClientSignsLabel;

  /// ENP native UI — UploadForClientStrings.clientNotSigner
  ///
  /// In en, this message translates to:
  /// **'The client is only the requester and does not sign'**
  String get enpUpClientClientNotSigner;

  /// ENP native UI — UploadForClientStrings.signerCountLabel
  ///
  /// In en, this message translates to:
  /// **'Number of signers'**
  String get enpUpClientSignerCountLabel;

  /// ENP native UI — UploadForClientStrings.signerCountHelper
  ///
  /// In en, this message translates to:
  /// **'You add each signer\'s name and email on the quote.'**
  String get enpUpClientSignerCountHelper;

  /// ENP native UI — UploadForClientStrings.back
  ///
  /// In en, this message translates to:
  /// **'Back'**
  String get enpUpClientBack;

  /// ENP native UI — UploadForClientStrings.next
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get enpUpClientNext;

  /// ENP native UI — UploadForClientStrings.cancel
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get enpUpClientCancel;

  /// ENP native UI — UploadForClientStrings.leaveTitle
  ///
  /// In en, this message translates to:
  /// **'Discard this upload?'**
  String get enpUpClientLeaveTitle;

  /// ENP native UI — UploadForClientStrings.leaveBody
  ///
  /// In en, this message translates to:
  /// **'The documents you attached stay with the client\'s account, but this request is not sent.'**
  String get enpUpClientLeaveBody;

  /// ENP native UI — UploadForClientStrings.leaveKeep
  ///
  /// In en, this message translates to:
  /// **'Keep editing'**
  String get enpUpClientLeaveKeep;

  /// ENP native UI — UploadForClientStrings.leaveDiscard
  ///
  /// In en, this message translates to:
  /// **'Discard'**
  String get enpUpClientLeaveDiscard;

  /// ENP native UI — UploadForClientStrings.errSelectClient
  ///
  /// In en, this message translates to:
  /// **'Select a client to continue.'**
  String get enpUpClientErrSelectClient;

  /// ENP native UI — UploadForClientStrings.errAttach
  ///
  /// In en, this message translates to:
  /// **'Attach at least one document to continue.'**
  String get enpUpClientErrAttach;

  /// ENP native UI — UploadForClientStrings.errUploading
  ///
  /// In en, this message translates to:
  /// **'Wait for the uploads to finish.'**
  String get enpUpClientErrUploading;

  /// ENP native UI — UploadForClientStrings.errSigners
  ///
  /// In en, this message translates to:
  /// **'Set the number of signers (1 to 20).'**
  String get enpUpClientErrSigners;

  /// ENP native UI — UploadForClientStrings.errType
  ///
  /// In en, this message translates to:
  /// **'Choose the document type.'**
  String get enpUpClientErrType;

  /// ENP native UI — UploadForClientStrings.errTypeOther
  ///
  /// In en, this message translates to:
  /// **'Enter the name of the document type.'**
  String get enpUpClientErrTypeOther;

  /// ENP native UI — UploadForClientStrings.errAct
  ///
  /// In en, this message translates to:
  /// **'Choose the notarial act.'**
  String get enpUpClientErrAct;

  /// ENP native UI — UploadForClientStrings.errPurpose
  ///
  /// In en, this message translates to:
  /// **'Enter the purpose of notarization.'**
  String get enpUpClientErrPurpose;

  /// ENP native UI — UploadForClientStrings.errNotEnp
  ///
  /// In en, this message translates to:
  /// **'This form is available to notaries.'**
  String get enpUpClientErrNotEnp;

  /// ENP native UI — UploadForClientStrings.errNoProfile
  ///
  /// In en, this message translates to:
  /// **'Your profile is still loading. Try again.'**
  String get enpUpClientErrNoProfile;

  /// ENP native UI — UploadForClientStrings.quoteTitle
  ///
  /// In en, this message translates to:
  /// **'Set quote and send'**
  String get enpUpClientQuoteTitle;

  /// ENP native UI — UploadForClientStrings.stepOf
  ///
  /// In en, this message translates to:
  /// **'Step {n} of 3'**
  String enpUpClientStepOf(int n);

  /// ENP native UI — UploadForClientStrings.uploadedCount
  ///
  /// In en, this message translates to:
  /// **'{n, plural, =1{1 document attached} other{{n} documents attached}}'**
  String enpUpClientUploadedCount(num n);

  /// ENP native UI — UploadForClientStrings.sentTo
  ///
  /// In en, this message translates to:
  /// **'Sent to {name}. They can pay the quote right away.'**
  String enpUpClientSentTo(String name);

  /// ENP native UI — UploadForClientStrings.quoteDescription
  ///
  /// In en, this message translates to:
  /// **'{name} receives the document with this quote and can pay right away.'**
  String enpUpClientQuoteDescription(String name);

  /// ENP native UI — QChatStrings.searchHint
  ///
  /// In en, this message translates to:
  /// **'Search conversations'**
  String get qchatSearchHint;

  /// ENP native UI — QChatStrings.segmentAll
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get qchatSegmentAll;

  /// ENP native UI — QChatStrings.segmentArchived
  ///
  /// In en, this message translates to:
  /// **'Archived'**
  String get qchatSegmentArchived;

  /// ENP native UI — QChatStrings.noMatch
  ///
  /// In en, this message translates to:
  /// **'No conversations match'**
  String get qchatNoMatch;

  /// ENP native UI — QChatStrings.noArchived
  ///
  /// In en, this message translates to:
  /// **'No archived conversations'**
  String get qchatNoArchived;

  /// ENP native UI — QChatStrings.clearFilters
  ///
  /// In en, this message translates to:
  /// **'Clear filters'**
  String get qchatClearFilters;

  /// ENP native UI — QChatStrings.newMessageSearchHint
  ///
  /// In en, this message translates to:
  /// **'Search people'**
  String get qchatNewMessageSearchHint;

  /// ENP native UI — QChatStrings.newMessageTitle
  ///
  /// In en, this message translates to:
  /// **'New message'**
  String get qchatNewMessageTitle;

  /// ENP Home greeting before noon when name is empty
  ///
  /// In en, this message translates to:
  /// **'Good morning'**
  String get enpDailyGreetingMorning;

  /// ENP Home greeting noon–18:00 when name is empty
  ///
  /// In en, this message translates to:
  /// **'Good afternoon'**
  String get enpDailyGreetingAfternoon;

  /// ENP Home greeting after 18:00 when name is empty
  ///
  /// In en, this message translates to:
  /// **'Good evening'**
  String get enpDailyGreetingEvening;

  /// ENP Home greeting before noon with attorney name
  ///
  /// In en, this message translates to:
  /// **'Good morning, Atty. {name}'**
  String enpDailyGreetingMorningNamed(String name);

  /// ENP Home greeting noon–18:00 with attorney name
  ///
  /// In en, this message translates to:
  /// **'Good afternoon, Atty. {name}'**
  String enpDailyGreetingAfternoonNamed(String name);

  /// ENP Home greeting after 18:00 with attorney name
  ///
  /// In en, this message translates to:
  /// **'Good evening, Atty. {name}'**
  String enpDailyGreetingEveningNamed(String name);

  /// ENP Home next-session countdown under 60 minutes
  ///
  /// In en, this message translates to:
  /// **'in {minutes} min'**
  String enpDailyInMinutes(int minutes);

  /// ENP Home next-session countdown under 24 hours
  ///
  /// In en, this message translates to:
  /// **'in {hours} h'**
  String enpDailyInHours(int hours);

  /// ENP Home next-session countdown in days
  ///
  /// In en, this message translates to:
  /// **'in {days} d'**
  String enpDailyInDays(int days);

  /// IEN hub summary: document count
  ///
  /// In en, this message translates to:
  /// **'{documents, plural, =1{1 document} other{{documents} documents}}'**
  String enpIenUiSummaryDocs(num documents);

  /// IEN hub summary: one witness suffix
  ///
  /// In en, this message translates to:
  /// **' · 1 witness'**
  String get enpIenUiSummaryWitnessOne;

  /// IEN hub summary: witness count suffix
  ///
  /// In en, this message translates to:
  /// **' · {witnesses} witnesses'**
  String enpIenUiSummaryWitnessMany(int witnesses);

  /// IEN hub summary: mode suffix
  ///
  /// In en, this message translates to:
  /// **' · In-person'**
  String get enpIenUiSummaryInPerson;

  /// IEN completed row without entry number
  ///
  /// In en, this message translates to:
  /// **'{title} · sealed'**
  String enpIenUiCompletedRowSealed(String title);

  /// IEN completed row with entry number
  ///
  /// In en, this message translates to:
  /// **'{title} · sealed · Entry {entry}'**
  String enpIenUiCompletedSealedEntry(String title, String entry);

  /// ENP native UI — NbStrings.viewOnlyBody
  ///
  /// In en, this message translates to:
  /// **'You can view, search and export this notary\'s notarial book and open its documents. Only the notary can submit, sync, record, void or change entries.'**
  String get enpNbViewOnlyBody;

  /// Recording extension status default
  ///
  /// In en, this message translates to:
  /// **'Awaiting proof'**
  String get enpToolsExtAwaitingProof;

  /// Recording extension status submitted
  ///
  /// In en, this message translates to:
  /// **'Under review'**
  String get enpToolsExtUnderReview;

  /// Recording extension status rejected
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get enpToolsExtRejected;

  /// Recording extension status confirmed
  ///
  /// In en, this message translates to:
  /// **'Confirmed'**
  String get enpToolsExtConfirmed;

  /// Billing account status active
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get enpToolsBillStatusActive;

  /// Billing account status suspended
  ///
  /// In en, this message translates to:
  /// **'Suspended'**
  String get enpToolsBillStatusSuspended;

  /// Billing account status closed
  ///
  /// In en, this message translates to:
  /// **'Closed'**
  String get enpToolsBillStatusClosed;

  /// Template fill-in: add repeating group item
  ///
  /// In en, this message translates to:
  /// **'Add {label}'**
  String enpTplAddItem(String label);

  /// Template fill-in: remove repeating group item
  ///
  /// In en, this message translates to:
  /// **'Remove {label} {n}'**
  String enpTplRemoveItem(String label, int n);

  /// Upload for client: document heading with name
  ///
  /// In en, this message translates to:
  /// **'Document {index} of {name}'**
  String enpUpClientDocumentNumber(int index, String name);

  /// Upload for client: document heading without name
  ///
  /// In en, this message translates to:
  /// **'Document {index} of'**
  String enpUpClientDocumentNumberOnly(int index);

  /// Calendar appointment opener download tooltip
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get enpCalDownload;

  /// Calendar load failure retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpCalRetry;

  /// Calendar previous month tooltip
  ///
  /// In en, this message translates to:
  /// **'Previous month'**
  String get enpCalPrevMonth;

  /// Calendar next month tooltip
  ///
  /// In en, this message translates to:
  /// **'Next month'**
  String get enpCalNextMonth;

  /// Calendar empty day message
  ///
  /// In en, this message translates to:
  /// **'No sessions on this day.'**
  String get enpCalEmptyDay;

  /// Calendar day semantic singular
  ///
  /// In en, this message translates to:
  /// **'{count} session'**
  String enpCalSessionOne(int count);

  /// Calendar day semantic plural
  ///
  /// In en, this message translates to:
  /// **'{count} sessions'**
  String enpCalSessionOther(int count);

  /// Upload details fewer signers tooltip
  ///
  /// In en, this message translates to:
  /// **'Fewer signers'**
  String get enpUpFewerSigners;

  /// Upload details more signers tooltip
  ///
  /// In en, this message translates to:
  /// **'More signers'**
  String get enpUpMoreSigners;

  /// System Downloads snackbar Android (create + daily)
  ///
  /// In en, this message translates to:
  /// **'Saved to Downloads: {path}'**
  String enpUpSavedToDownloads(String path);

  /// iOS Files app path hint (create + daily)
  ///
  /// In en, this message translates to:
  /// **'Files → On My iPhone → NotarioPH'**
  String get enpUpIosFilesPath;

  /// System Downloads snackbar local (create + daily)
  ///
  /// In en, this message translates to:
  /// **'Saved to your phone: {where}'**
  String enpUpSavedToPhone(String where);

  /// Upload attach notice
  ///
  /// In en, this message translates to:
  /// **'Attached — choose a client to upload'**
  String get enpUpAttachedChooseClient;

  /// PH document type Affidavit
  ///
  /// In en, this message translates to:
  /// **'Affidavit'**
  String get enpUpDocTypeAffidavit;

  /// PH document type PowerOfAttorney
  ///
  /// In en, this message translates to:
  /// **'Special/General Power of Attorney'**
  String get enpUpDocTypePowerOfAttorney;

  /// PH document type Deed
  ///
  /// In en, this message translates to:
  /// **'Deed (Sale, Donation, Assignment, Extrajudicial Settlement)'**
  String get enpUpDocTypeDeed;

  /// PH document type Contract
  ///
  /// In en, this message translates to:
  /// **'Contract/Agreement (Lease, Loan, Employment, MOA/MOU)'**
  String get enpUpDocTypeContract;

  /// PH document type Mortgage
  ///
  /// In en, this message translates to:
  /// **'Mortgage/Security document (and releases)'**
  String get enpUpDocTypeMortgage;

  /// PH document type Waiver
  ///
  /// In en, this message translates to:
  /// **'Waiver/Release/Quitclaim'**
  String get enpUpDocTypeWaiver;

  /// PH document type Consent
  ///
  /// In en, this message translates to:
  /// **'Consent/Authorization (e.g. parental travel consent)'**
  String get enpUpDocTypeConsent;

  /// PH document type Certification
  ///
  /// In en, this message translates to:
  /// **'Certification/Sworn declaration'**
  String get enpUpDocTypeCertification;

  /// PH document type Promissory
  ///
  /// In en, this message translates to:
  /// **'Promissory note/Acknowledgment of debt'**
  String get enpUpDocTypePromissory;

  /// PH document type NotarialWill
  ///
  /// In en, this message translates to:
  /// **'Notarial will'**
  String get enpUpDocTypeNotarialWill;

  /// PH document type Other
  ///
  /// In en, this message translates to:
  /// **'Other (free text)'**
  String get enpUpDocTypeOther;

  /// Upload notarial act Acknowledgment
  ///
  /// In en, this message translates to:
  /// **'Acknowledgment'**
  String get enpUpActAcknowledgment;

  /// Upload notarial act Jurat
  ///
  /// In en, this message translates to:
  /// **'Jurat'**
  String get enpUpActJurat;

  /// Upload notarial act OathAffirmation
  ///
  /// In en, this message translates to:
  /// **'Oath or affirmation'**
  String get enpUpActOathAffirmation;

  /// Upload notarial act CopyCertification
  ///
  /// In en, this message translates to:
  /// **'Copy certification'**
  String get enpUpActCopyCertification;

  /// Upload notarial act SignatureWitnessing
  ///
  /// In en, this message translates to:
  /// **'Signature witnessing'**
  String get enpUpActSignatureWitnessing;

  /// Upload party name fallback
  ///
  /// In en, this message translates to:
  /// **'Client'**
  String get enpUpClientFallback;

  /// Upload title fallback singular
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get enpUpDocumentFallback;

  /// Upload title fallback multi
  ///
  /// In en, this message translates to:
  /// **'Document upload ({count} files)'**
  String enpUpDocumentUploadTitle(int count);

  /// Notarized list View action
  ///
  /// In en, this message translates to:
  /// **'View'**
  String get enpNotarizedView;

  /// Notarized list Download action
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get enpNotarizedDownload;

  /// Notarized list Share action
  ///
  /// In en, this message translates to:
  /// **'Share'**
  String get enpNotarizedShare;

  /// Notarized list Verify action
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get enpNotarizedVerify;

  /// Notarized list Request void action
  ///
  /// In en, this message translates to:
  /// **'Request void'**
  String get enpNotarizedRequestVoid;

  /// Notarized list search hint
  ///
  /// In en, this message translates to:
  /// **'Search notarized documents'**
  String get enpNotarizedSearchHint;

  /// Notarized list empty
  ///
  /// In en, this message translates to:
  /// **'No notarized documents yet.'**
  String get enpNotarizedEmpty;

  /// Notarized list no match
  ///
  /// In en, this message translates to:
  /// **'No documents match your search.'**
  String get enpNotarizedNoMatch;

  /// Notarized status voided
  ///
  /// In en, this message translates to:
  /// **'Voided'**
  String get enpNotarizedStatusVoided;

  /// Notarized status void requested
  ///
  /// In en, this message translates to:
  /// **'Void requested'**
  String get enpNotarizedStatusVoidRequested;

  /// Notarized status default
  ///
  /// In en, this message translates to:
  /// **'Notarized'**
  String get enpNotarizedStatusNotarized;

  /// Notarized row semantic
  ///
  /// In en, this message translates to:
  /// **'{title}, actions'**
  String enpNotarizedActionsSemantic(String title);

  /// Notarial book tour TotalActs title
  ///
  /// In en, this message translates to:
  /// **'Total acts'**
  String get enpNbTourTotalActsTitle;

  /// Notarial book tour TotalActs body
  ///
  /// In en, this message translates to:
  /// **'A running count of every notarial act recorded in your electronic notarial book across all monthly books.'**
  String get enpNbTourTotalActsBody;

  /// Notarial book tour PendingSc title
  ///
  /// In en, this message translates to:
  /// **'Pending SC sync'**
  String get enpNbTourPendingScTitle;

  /// Notarial book tour PendingSc body
  ///
  /// In en, this message translates to:
  /// **'How many acts still need to be synced to the Supreme Court registry. Aim to keep this at zero.'**
  String get enpNbTourPendingScBody;

  /// Notarial book tour MonthNav title
  ///
  /// In en, this message translates to:
  /// **'Monthly book navigator'**
  String get enpNbTourMonthNavTitle;

  /// Notarial book tour MonthNav body
  ///
  /// In en, this message translates to:
  /// **'Move between monthly books with Previous / Next month, and see how many entries each book holds.'**
  String get enpNbTourMonthNavBody;

  /// Notarial book tour Submit title
  ///
  /// In en, this message translates to:
  /// **'Submit book to SCP / ENA'**
  String get enpNbTourSubmitTitle;

  /// Notarial book tour Submit body
  ///
  /// In en, this message translates to:
  /// **'When a monthly book is complete, submit it to the Supreme Court Portal / Electronic Notarial Archive for filing.'**
  String get enpNbTourSubmitBody;

  /// Notarial book tour Search title
  ///
  /// In en, this message translates to:
  /// **'Search'**
  String get enpNbTourSearchTitle;

  /// Notarial book tour Search body
  ///
  /// In en, this message translates to:
  /// **'Quickly find an act by document title, document number, entry number, or NRID.'**
  String get enpNbTourSearchBody;

  /// Notarial book tour Filter title
  ///
  /// In en, this message translates to:
  /// **'Filter and sort'**
  String get enpNbTourFilterTitle;

  /// Notarial book tour Filter body
  ///
  /// In en, this message translates to:
  /// **'Jump to a specific monthly book, narrow by act type, and order by latest page first or newest day first.'**
  String get enpNbTourFilterBody;

  /// Notarial book tour Incomplete title
  ///
  /// In en, this message translates to:
  /// **'Record incomplete act'**
  String get enpNbTourIncompleteTitle;

  /// Notarial book tour Incomplete body
  ///
  /// In en, this message translates to:
  /// **'Manually log an act that couldn\'t be completed in-app, so your register stays accurate and complete. Open it from the ··· menu.'**
  String get enpNbTourIncompleteBody;

  /// Notarial book tour ExportCsv title
  ///
  /// In en, this message translates to:
  /// **'Export CSV'**
  String get enpNbTourExportCsvTitle;

  /// Notarial book tour ExportCsv body
  ///
  /// In en, this message translates to:
  /// **'Download the currently filtered entries as a spreadsheet for your own records. Open it from the ··· menu.'**
  String get enpNbTourExportCsvBody;

  /// Notarial book tour ExportPdf title
  ///
  /// In en, this message translates to:
  /// **'Export PDF'**
  String get enpNbTourExportPdfTitle;

  /// Notarial book tour ExportPdf body
  ///
  /// In en, this message translates to:
  /// **'Generate a printable notarial register PDF (same columns as the web Export PDF). Open it from the ··· menu.'**
  String get enpNbTourExportPdfBody;

  /// Notarial book tour ActDetails title
  ///
  /// In en, this message translates to:
  /// **'Act details'**
  String get enpNbTourActDetailsTitle;

  /// Notarial book tour ActDetails body
  ///
  /// In en, this message translates to:
  /// **'Tap any row to open the full details of that act, including signers, acknowledgments, and access requests.'**
  String get enpNbTourActDetailsBody;

  /// Notarial book tour Sync title
  ///
  /// In en, this message translates to:
  /// **'Sync'**
  String get enpNbTourSyncTitle;

  /// Notarial book tour Sync body
  ///
  /// In en, this message translates to:
  /// **'If an act isn\'t synced yet, use Sync pending to push it to the Supreme Court registry (or retry a failed sync).'**
  String get enpNbTourSyncBody;

  /// Submit email who fallback
  ///
  /// In en, this message translates to:
  /// **'the electronic notary public'**
  String get enpNbSubmitWhoFallback;

  /// Notarial book one entry
  ///
  /// In en, this message translates to:
  /// **'1 entry'**
  String get enpNbEntryOne;

  /// Notarial book many entries
  ///
  /// In en, this message translates to:
  /// **'{count} entries'**
  String enpNbEntryMany(int count);

  /// Submit email body template
  ///
  /// In en, this message translates to:
  /// **'Good day,\n\nAttached is the Electronic Notarial Book of {who} for {label}, containing {entries}.\n\nRespectfully,'**
  String enpNbSubmitBodyTemplate(String who, String label, String entries);

  /// Submit attachment meta
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{{count} entry in this monthly book} other{{count} entries in this monthly book}}'**
  String enpNbSubmitAttachmentMeta(num count);

  /// Sync pending button with count
  ///
  /// In en, this message translates to:
  /// **'Sync {count} pending'**
  String enpNbSyncPendingCount(int count);

  /// Singular entry word
  ///
  /// In en, this message translates to:
  /// **'entry'**
  String get enpNbEntryWord;

  /// Plural entries word
  ///
  /// In en, this message translates to:
  /// **'entries'**
  String get enpNbEntriesWord;

  /// Singular ACT word
  ///
  /// In en, this message translates to:
  /// **'ACT'**
  String get enpNbActWord;

  /// Plural ACTS word
  ///
  /// In en, this message translates to:
  /// **'ACTS'**
  String get enpNbActsWord;

  /// Principal prefix label
  ///
  /// In en, this message translates to:
  /// **'Principal {name}'**
  String enpNbPrincipalPrefix(String name);

  /// Fee status completed
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get enpNbFeeCompleted;

  /// SC env production
  ///
  /// In en, this message translates to:
  /// **'SC Production'**
  String get enpNbEnvProduction;

  /// SC env staging
  ///
  /// In en, this message translates to:
  /// **'SC Staging'**
  String get enpNbEnvStaging;

  /// SC env legacy
  ///
  /// In en, this message translates to:
  /// **'SC Legacy test'**
  String get enpNbEnvLegacy;

  /// SC env stub
  ///
  /// In en, this message translates to:
  /// **'Stub (not sent)'**
  String get enpNbEnvStub;

  /// Parties location in PH
  ///
  /// In en, this message translates to:
  /// **'All parties are within the Philippines'**
  String get enpNbPartiesInPh;

  /// Address missing fallback
  ///
  /// In en, this message translates to:
  /// **'Address not on file'**
  String get enpNbAddressMissing;

  /// ID type missing fallback
  ///
  /// In en, this message translates to:
  /// **'ID type not recorded'**
  String get enpNbIdTypeMissing;

  /// Month full name January
  ///
  /// In en, this message translates to:
  /// **'January'**
  String get enpNbMonthFullJanuary;

  /// Month short name Jan
  ///
  /// In en, this message translates to:
  /// **'Jan'**
  String get enpNbMonthShortJan;

  /// Month full name February
  ///
  /// In en, this message translates to:
  /// **'February'**
  String get enpNbMonthFullFebruary;

  /// Month short name Feb
  ///
  /// In en, this message translates to:
  /// **'Feb'**
  String get enpNbMonthShortFeb;

  /// Month full name March
  ///
  /// In en, this message translates to:
  /// **'March'**
  String get enpNbMonthFullMarch;

  /// Month short name Mar
  ///
  /// In en, this message translates to:
  /// **'Mar'**
  String get enpNbMonthShortMar;

  /// Month full name April
  ///
  /// In en, this message translates to:
  /// **'April'**
  String get enpNbMonthFullApril;

  /// Month short name Apr
  ///
  /// In en, this message translates to:
  /// **'Apr'**
  String get enpNbMonthShortApr;

  /// Month full name May
  ///
  /// In en, this message translates to:
  /// **'May'**
  String get enpNbMonthFullMay;

  /// Month short name May
  ///
  /// In en, this message translates to:
  /// **'May'**
  String get enpNbMonthShortMay;

  /// Month full name June
  ///
  /// In en, this message translates to:
  /// **'June'**
  String get enpNbMonthFullJune;

  /// Month short name Jun
  ///
  /// In en, this message translates to:
  /// **'Jun'**
  String get enpNbMonthShortJun;

  /// Month full name July
  ///
  /// In en, this message translates to:
  /// **'July'**
  String get enpNbMonthFullJuly;

  /// Month short name Jul
  ///
  /// In en, this message translates to:
  /// **'Jul'**
  String get enpNbMonthShortJul;

  /// Month full name August
  ///
  /// In en, this message translates to:
  /// **'August'**
  String get enpNbMonthFullAugust;

  /// Month short name Aug
  ///
  /// In en, this message translates to:
  /// **'Aug'**
  String get enpNbMonthShortAug;

  /// Month full name September
  ///
  /// In en, this message translates to:
  /// **'September'**
  String get enpNbMonthFullSeptember;

  /// Month short name Sep
  ///
  /// In en, this message translates to:
  /// **'Sep'**
  String get enpNbMonthShortSep;

  /// Month full name October
  ///
  /// In en, this message translates to:
  /// **'October'**
  String get enpNbMonthFullOctober;

  /// Month short name Oct
  ///
  /// In en, this message translates to:
  /// **'Oct'**
  String get enpNbMonthShortOct;

  /// Month full name November
  ///
  /// In en, this message translates to:
  /// **'November'**
  String get enpNbMonthFullNovember;

  /// Month short name Nov
  ///
  /// In en, this message translates to:
  /// **'Nov'**
  String get enpNbMonthShortNov;

  /// Month full name December
  ///
  /// In en, this message translates to:
  /// **'December'**
  String get enpNbMonthFullDecember;

  /// Month short name Dec
  ///
  /// In en, this message translates to:
  /// **'Dec'**
  String get enpNbMonthShortDec;

  /// SC act type Jurat
  ///
  /// In en, this message translates to:
  /// **'Jurat'**
  String get enpNbScActJurat;

  /// SC act type Affirmation
  ///
  /// In en, this message translates to:
  /// **'Affirmation or Oath'**
  String get enpNbScActAffirmation;

  /// SC act type Copy Certification
  ///
  /// In en, this message translates to:
  /// **'Copy Certification'**
  String get enpNbScActCopyCert;

  /// SC act type Acknowledgment
  ///
  /// In en, this message translates to:
  /// **'Acknowledgment'**
  String get enpNbScActAcknowledgment;

  /// Notarial book act type DeedOfSale
  ///
  /// In en, this message translates to:
  /// **'Deed of Sale'**
  String get enpNbActTypeDeedOfSale;

  /// Notarial book act type Affidavit
  ///
  /// In en, this message translates to:
  /// **'Affidavit'**
  String get enpNbActTypeAffidavit;

  /// Notarial book act type SpecialPowerOfAttorney
  ///
  /// In en, this message translates to:
  /// **'Special Power of Attorney'**
  String get enpNbActTypeSpecialPowerOfAttorney;

  /// Notarial book act type GeneralPowerOfAttorney
  ///
  /// In en, this message translates to:
  /// **'General Power of Attorney'**
  String get enpNbActTypeGeneralPowerOfAttorney;

  /// Notarial book act type Acknowledgment
  ///
  /// In en, this message translates to:
  /// **'Acknowledgment'**
  String get enpNbActTypeAcknowledgment;

  /// Notarial book act type Jurat
  ///
  /// In en, this message translates to:
  /// **'Jurat'**
  String get enpNbActTypeJurat;

  /// Notarial book act type Oath
  ///
  /// In en, this message translates to:
  /// **'Oath / Affirmation'**
  String get enpNbActTypeOath;

  /// Notarial book act type CopyCertification
  ///
  /// In en, this message translates to:
  /// **'Copy Certification'**
  String get enpNbActTypeCopyCertification;

  /// Notarial book act type Protest
  ///
  /// In en, this message translates to:
  /// **'Protest'**
  String get enpNbActTypeProtest;

  /// Notarial book act type Deposition
  ///
  /// In en, this message translates to:
  /// **'Deposition'**
  String get enpNbActTypeDeposition;

  /// Notarial book act type Other
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get enpNbActTypeOther;

  /// Notarial mode IEN
  ///
  /// In en, this message translates to:
  /// **'IEN'**
  String get enpNbModeIen;

  /// Notarial mode Hybrid
  ///
  /// In en, this message translates to:
  /// **'Hybrid'**
  String get enpNbModeHybrid;

  /// Notarial mode REN
  ///
  /// In en, this message translates to:
  /// **'REN'**
  String get enpNbModeRen;

  /// Record requests filter sheet title
  ///
  /// In en, this message translates to:
  /// **'Filter requests'**
  String get enpRrFilterTitle;

  /// Record requests filter type
  ///
  /// In en, this message translates to:
  /// **'Type'**
  String get enpRrFilterType;

  /// Record requests all types
  ///
  /// In en, this message translates to:
  /// **'All types'**
  String get enpRrAllTypes;

  /// Record requests filter status
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get enpRrFilterStatus;

  /// Record requests all statuses
  ///
  /// In en, this message translates to:
  /// **'All statuses'**
  String get enpRrAllStatuses;

  /// Record requests retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpRrRetry;

  /// Record request detail retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpRrDetailRetry;

  /// Record requests KPI total
  ///
  /// In en, this message translates to:
  /// **'Total'**
  String get enpRrKpiTotal;

  /// Record requests KPI open
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get enpRrKpiOpen;

  /// Record requests KPI closed
  ///
  /// In en, this message translates to:
  /// **'Closed'**
  String get enpRrKpiClosed;

  /// Record requests search hint
  ///
  /// In en, this message translates to:
  /// **'Search by title, reference or requester'**
  String get enpRrSearchHint;

  /// Record requests empty
  ///
  /// In en, this message translates to:
  /// **'No record requests yet. Inspection and reproduction requests about your notarial book appear here.'**
  String get enpRrEmpty;

  /// Record requests no match
  ///
  /// In en, this message translates to:
  /// **'No requests match your search.'**
  String get enpRrNoMatch;

  /// Join video inspection button
  ///
  /// In en, this message translates to:
  /// **'Join video inspection'**
  String get enpRrJoinVideo;

  /// Detail heading details
  ///
  /// In en, this message translates to:
  /// **'Request details'**
  String get enpRrHeadingDetails;

  /// Detail heading fee
  ///
  /// In en, this message translates to:
  /// **'Fee'**
  String get enpRrHeadingFee;

  /// Fee amount label
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get enpRrFeeAmount;

  /// How to pay label
  ///
  /// In en, this message translates to:
  /// **'How to pay'**
  String get enpRrHowToPay;

  /// Payment reference label
  ///
  /// In en, this message translates to:
  /// **'Payment reference'**
  String get enpRrPaymentRef;

  /// Payment confirmed label
  ///
  /// In en, this message translates to:
  /// **'Payment confirmed'**
  String get enpRrPaymentConfirmed;

  /// Documents heading
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get enpRrHeadingDocs;

  /// Document fallback title
  ///
  /// In en, this message translates to:
  /// **'Document'**
  String get enpRrDocumentFallback;

  /// Open document semantic
  ///
  /// In en, this message translates to:
  /// **'Open document'**
  String get enpRrOpenDocument;

  /// Document download tooltip
  ///
  /// In en, this message translates to:
  /// **'Download'**
  String get enpRrDownload;

  /// Other actions heading
  ///
  /// In en, this message translates to:
  /// **'Other actions'**
  String get enpRrOtherActions;

  /// History heading
  ///
  /// In en, this message translates to:
  /// **'History'**
  String get enpRrHistory;

  /// Inspection meeting title
  ///
  /// In en, this message translates to:
  /// **'Virtual inspection'**
  String get enpRrVirtualInspection;

  /// Inspection role ENP
  ///
  /// In en, this message translates to:
  /// **'ENP'**
  String get enpRrRoleEnp;

  /// Inspection role requester
  ///
  /// In en, this message translates to:
  /// **'Requesting party'**
  String get enpRrRoleRequester;

  /// Leave inspection
  ///
  /// In en, this message translates to:
  /// **'Leave'**
  String get enpRrLeave;

  /// Mute mic
  ///
  /// In en, this message translates to:
  /// **'Mute microphone'**
  String get enpRrMute;

  /// Unmute mic
  ///
  /// In en, this message translates to:
  /// **'Unmute microphone'**
  String get enpRrUnmute;

  /// Camera off
  ///
  /// In en, this message translates to:
  /// **'Turn camera off'**
  String get enpRrCameraOff;

  /// Camera on
  ///
  /// In en, this message translates to:
  /// **'Turn camera on'**
  String get enpRrCameraOn;

  /// Joining inspection
  ///
  /// In en, this message translates to:
  /// **'Joining the inspection room…'**
  String get enpRrJoining;

  /// Meeting retry
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get enpRrMeetingRetry;

  /// Back to request
  ///
  /// In en, this message translates to:
  /// **'Back to the request'**
  String get enpRrBackToRequest;

  /// Connecting status
  ///
  /// In en, this message translates to:
  /// **'Connecting…'**
  String get enpRrConnecting;

  /// Participant you
  ///
  /// In en, this message translates to:
  /// **'You'**
  String get enpRrYou;

  /// Participant guest
  ///
  /// In en, this message translates to:
  /// **'Guest'**
  String get enpRrGuest;

  /// Participant default
  ///
  /// In en, this message translates to:
  /// **'Participant'**
  String get enpRrParticipant;

  /// Action field required
  ///
  /// In en, this message translates to:
  /// **'Required'**
  String get enpRrFieldRequired;

  /// Peso range validation
  ///
  /// In en, this message translates to:
  /// **'Enter a whole peso amount from 1 to 1,000,000'**
  String get enpRrPesoRange;

  /// Choice required
  ///
  /// In en, this message translates to:
  /// **'Choose one'**
  String get enpRrChooseOne;

  /// Checks required
  ///
  /// In en, this message translates to:
  /// **'Tick at least one'**
  String get enpRrTickOne;

  /// Action sheet cancel
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get enpRrCancel;

  /// Fallback request title
  ///
  /// In en, this message translates to:
  /// **'Record request'**
  String get enpRrFallbackTitle;

  /// Record status received
  ///
  /// In en, this message translates to:
  /// **'Received'**
  String get enpRrStatusReceived;

  /// Record status cancelled
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get enpRrStatusCancelled;

  /// Record status under_review
  ///
  /// In en, this message translates to:
  /// **'Under Review'**
  String get enpRrStatusUnderReview;

  /// Record status pending_requirements
  ///
  /// In en, this message translates to:
  /// **'Pending Additional Requirements'**
  String get enpRrStatusPendingRequirements;

  /// Record status approved_scheduled
  ///
  /// In en, this message translates to:
  /// **'Approved – Scheduled'**
  String get enpRrStatusApprovedScheduled;

  /// Record status declined
  ///
  /// In en, this message translates to:
  /// **'Declined'**
  String get enpRrStatusDeclined;

  /// Record status completed
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get enpRrStatusCompleted;

  /// Record status no_show
  ///
  /// In en, this message translates to:
  /// **'No-show'**
  String get enpRrStatusNoShow;

  /// Record status accepted
  ///
  /// In en, this message translates to:
  /// **'Accepted'**
  String get enpRrStatusAccepted;

  /// Record status awaiting_payment
  ///
  /// In en, this message translates to:
  /// **'Awaiting Payment'**
  String get enpRrStatusAwaitingPayment;

  /// Record status paid
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get enpRrStatusPaid;

  /// Record status under_verification
  ///
  /// In en, this message translates to:
  /// **'Under Verification'**
  String get enpRrStatusUnderVerification;

  /// Record status approved
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get enpRrStatusApproved;

  /// Record status released
  ///
  /// In en, this message translates to:
  /// **'Released'**
  String get enpRrStatusReleased;

  /// Record status unable_to_verify
  ///
  /// In en, this message translates to:
  /// **'Unable to Verify'**
  String get enpRrStatusUnableToVerify;

  /// Record kind inspection
  ///
  /// In en, this message translates to:
  /// **'Inspection'**
  String get enpRrKindInspection;

  /// Record kind reproduction
  ///
  /// In en, this message translates to:
  /// **'Reproduction'**
  String get enpRrKindReproduction;

  /// Inspection nature physical
  ///
  /// In en, this message translates to:
  /// **'Physical inspection of the specified ENB entry'**
  String get enpRrNaturePhysical;

  /// Inspection nature physical+repro
  ///
  /// In en, this message translates to:
  /// **'Physical inspection and reproduction (a copy of the entry)'**
  String get enpRrNaturePhysicalRepro;

  /// Inspection nature virtual
  ///
  /// In en, this message translates to:
  /// **'Virtual inspection of the specified ENB entry'**
  String get enpRrNatureVirtual;

  /// Inspection nature virtual+repro
  ///
  /// In en, this message translates to:
  /// **'Virtual inspection and reproduction (a copy of the entry)'**
  String get enpRrNatureVirtualRepro;

  /// Inspection nature CTC
  ///
  /// In en, this message translates to:
  /// **'Certified true copy of the notarial record or a part of it'**
  String get enpRrNatureCtc;

  /// Arrangement physical
  ///
  /// In en, this message translates to:
  /// **'Physical, before the ENP'**
  String get enpRrArrangePhysical;

  /// Arrangement virtual
  ///
  /// In en, this message translates to:
  /// **'Virtual, through the ENF'**
  String get enpRrArrangeVirtual;

  /// Denial reason
  ///
  /// In en, this message translates to:
  /// **'Insufficient proof of identity'**
  String get enpRrDenyInsufficientIdentity;

  /// Denial reason
  ///
  /// In en, this message translates to:
  /// **'Insufficient proof of authority'**
  String get enpRrDenyInsufficientAuthority;

  /// Denial reason
  ///
  /// In en, this message translates to:
  /// **'Lawful purpose not established'**
  String get enpRrDenyLawfulPurpose;

  /// Denial reason
  ///
  /// In en, this message translates to:
  /// **'Requested entries not sufficiently identified'**
  String get enpRrDenyEntriesNotIdentified;

  /// Denial reason
  ///
  /// In en, this message translates to:
  /// **'Request is overly broad'**
  String get enpRrDenyOverlyBroad;

  /// Denial reason
  ///
  /// In en, this message translates to:
  /// **'Access is restricted under the applicable rules or data privacy laws'**
  String get enpRrDenyAccessRestricted;

  /// Denial reason
  ///
  /// In en, this message translates to:
  /// **'Reasonable grounds to believe the request is for an unlawful or improper purpose'**
  String get enpRrDenyImproperPurpose;

  /// Denial reason
  ///
  /// In en, this message translates to:
  /// **'Required supporting documents were not submitted'**
  String get enpRrDenySupportingDocsMissing;

  /// Denial reason other
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get enpRrDenyOther;

  /// Identity verified
  ///
  /// In en, this message translates to:
  /// **'Verified'**
  String get enpRrIdVerified;

  /// Identity pending
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get enpRrIdPending;

  /// Identity insufficient
  ///
  /// In en, this message translates to:
  /// **'Insufficient'**
  String get enpRrIdInsufficient;

  /// Assessment approved
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get enpRrAssessApproved;

  /// Assessment pending
  ///
  /// In en, this message translates to:
  /// **'Pending Additional Requirements'**
  String get enpRrAssessPendingRequirements;

  /// Assessment declined
  ///
  /// In en, this message translates to:
  /// **'Declined'**
  String get enpRrAssessDeclined;

  /// Outcome completed
  ///
  /// In en, this message translates to:
  /// **'Inspection Completed'**
  String get enpRrOutcomeCompleted;

  /// Outcome copy
  ///
  /// In en, this message translates to:
  /// **'Copy Provided'**
  String get enpRrOutcomeCopyProvided;

  /// Outcome CTC
  ///
  /// In en, this message translates to:
  /// **'CTC Issued if authorized'**
  String get enpRrOutcomeCtcIssued;

  /// Outcome declined
  ///
  /// In en, this message translates to:
  /// **'Inspection Declined'**
  String get enpRrOutcomeDeclined;

  /// Outcome rescheduled
  ///
  /// In en, this message translates to:
  /// **'Rescheduled'**
  String get enpRrOutcomeRescheduled;

  /// Repro item ENB
  ///
  /// In en, this message translates to:
  /// **'Reproduction of the ENB entry'**
  String get enpRrReproEnbEntry;

  /// Repro item record
  ///
  /// In en, this message translates to:
  /// **'Copy of the electronic notarial record'**
  String get enpRrReproNotarialRecord;

  /// Repro item verification
  ///
  /// In en, this message translates to:
  /// **'Verification of the notarization'**
  String get enpRrReproVerification;

  /// Release electronic
  ///
  /// In en, this message translates to:
  /// **'Delivered electronically'**
  String get enpRrReleaseElectronic;

  /// Release inspection
  ///
  /// In en, this message translates to:
  /// **'Made available for inspection'**
  String get enpRrReleaseInspection;

  /// Release other
  ///
  /// In en, this message translates to:
  /// **'Other arrangement'**
  String get enpRrReleaseOther;

  /// Unable reason
  ///
  /// In en, this message translates to:
  /// **'No matching ENB entry was found'**
  String get enpRrUnableNoMatch;

  /// Unable reason
  ///
  /// In en, this message translates to:
  /// **'The details provided are incomplete or inaccurate'**
  String get enpRrUnableIncomplete;

  /// Unable reason
  ///
  /// In en, this message translates to:
  /// **'The ENB entry number or date of notarization is missing'**
  String get enpRrUnableMissingEntry;

  /// Unable reason
  ///
  /// In en, this message translates to:
  /// **'The records are unavailable or inaccessible'**
  String get enpRrUnableUnavailable;

  /// Unable reason
  ///
  /// In en, this message translates to:
  /// **'Additional supporting documents are required'**
  String get enpRrUnableAdditionalDocs;

  /// Unable reason
  ///
  /// In en, this message translates to:
  /// **'The commission details need confirmation from the appropriate authority'**
  String get enpRrUnableCommission;

  /// Unable reason other
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get enpRrUnableOther;

  /// Record request next step RequesterSigned
  ///
  /// In en, this message translates to:
  /// **'The requester signed the inspection entry. Record the outcome.'**
  String get enpRrNextRequesterSigned;

  /// Record request next step RequesterAttended
  ///
  /// In en, this message translates to:
  /// **'The requester confirmed attendance. Hold the inspection, then record the outcome.'**
  String get enpRrNextRequesterAttended;

  /// Record request next step InspectionScheduled
  ///
  /// In en, this message translates to:
  /// **'Inspection is scheduled. Waiting for the requester to confirm attendance.'**
  String get enpRrNextInspectionScheduled;

  /// Record request next step OpenReview
  ///
  /// In en, this message translates to:
  /// **'Open the request to start the review.'**
  String get enpRrNextOpenReview;

  /// Record request next step ApproveDeclineRequirements
  ///
  /// In en, this message translates to:
  /// **'Approve, decline, or ask for additional requirements.'**
  String get enpRrNextApproveDeclineRequirements;

  /// Record request next step WaitingRequirements
  ///
  /// In en, this message translates to:
  /// **'Waiting for the principal to submit the missing requirements.'**
  String get enpRrNextWaitingRequirements;

  /// Record request next step PaymentSubmittedInspect
  ///
  /// In en, this message translates to:
  /// **'The principal sent a payment for the inspection fee. Check it and confirm.'**
  String get enpRrNextPaymentSubmittedInspect;

  /// Record request next step WaitingInspectionFee
  ///
  /// In en, this message translates to:
  /// **'Waiting for the principal to pay the inspection fee.'**
  String get enpRrNextWaitingInspectionFee;

  /// Record request next step FeePaidSchedule
  ///
  /// In en, this message translates to:
  /// **'Inspection fee paid. Approve and schedule the inspection, or decline.'**
  String get enpRrNextFeePaidSchedule;

  /// Record request next step AcceptOrReturn
  ///
  /// In en, this message translates to:
  /// **'Accept the request (1 Qredit is charged to you) or return it.'**
  String get enpRrNextAcceptOrReturn;

  /// Record request next step SendReproductionFee
  ///
  /// In en, this message translates to:
  /// **'Send the reproduction fee and payment instructions.'**
  String get enpRrNextSendReproductionFee;

  /// Record request next step PaymentSubmitted
  ///
  /// In en, this message translates to:
  /// **'The principal sent a payment. Check it and confirm.'**
  String get enpRrNextPaymentSubmitted;

  /// Record request next step WaitingPay
  ///
  /// In en, this message translates to:
  /// **'Waiting for the principal to pay.'**
  String get enpRrNextWaitingPay;

  /// Record request next step StartVerifying
  ///
  /// In en, this message translates to:
  /// **'Payment confirmed. Start verifying the record.'**
  String get enpRrNextStartVerifying;

  /// Record request next step ApproveOrUnable
  ///
  /// In en, this message translates to:
  /// **'Approve the reproduction or send a Notice of Unable to Verify.'**
  String get enpRrNextApproveOrUnable;

  /// Record request next step WaitingAdditionalInfo
  ///
  /// In en, this message translates to:
  /// **'Waiting for the principal to send the additional information.'**
  String get enpRrNextWaitingAdditionalInfo;

  /// Record request next step ApprovedScheduleInspection
  ///
  /// In en, this message translates to:
  /// **'Approved and made available for inspection. Schedule the inspection.'**
  String get enpRrNextApprovedScheduleInspection;

  /// Record request next step ApprovedRelease
  ///
  /// In en, this message translates to:
  /// **'Approved. Release the reproduction to the principal.'**
  String get enpRrNextApprovedRelease;

  /// Action fee quote
  ///
  /// In en, this message translates to:
  /// **'Send fee quote'**
  String get enpRrActionFeeQuote;

  /// Action reschedule
  ///
  /// In en, this message translates to:
  /// **'Reschedule'**
  String get enpRrActionReschedule;

  /// Action schedule
  ///
  /// In en, this message translates to:
  /// **'Schedule inspection'**
  String get enpRrActionSchedule;

  /// Action approve schedule
  ///
  /// In en, this message translates to:
  /// **'Approve and schedule'**
  String get enpRrActionApproveSchedule;

  /// Action decline
  ///
  /// In en, this message translates to:
  /// **'Decline'**
  String get enpRrActionDecline;

  /// Action requirements
  ///
  /// In en, this message translates to:
  /// **'Request requirements'**
  String get enpRrActionRequestRequirements;

  /// Action save notes
  ///
  /// In en, this message translates to:
  /// **'Save ENP-use-only notes'**
  String get enpRrActionSaveNotes;

  /// Action accept
  ///
  /// In en, this message translates to:
  /// **'Accept request'**
  String get enpRrActionAccept;

  /// Action return
  ///
  /// In en, this message translates to:
  /// **'Return request'**
  String get enpRrActionReturn;

  /// Action confirm payment
  ///
  /// In en, this message translates to:
  /// **'Confirm payment'**
  String get enpRrActionConfirmPayment;

  /// Action start verification
  ///
  /// In en, this message translates to:
  /// **'Start verification'**
  String get enpRrActionStartVerification;

  /// Action approve repro
  ///
  /// In en, this message translates to:
  /// **'Approve reproduction'**
  String get enpRrActionApproveReproduction;

  /// Action unable
  ///
  /// In en, this message translates to:
  /// **'Unable to verify'**
  String get enpRrActionUnableToVerify;

  /// Action record release
  ///
  /// In en, this message translates to:
  /// **'Record release'**
  String get enpRrActionRecordRelease;

  /// Action record outcome
  ///
  /// In en, this message translates to:
  /// **'Record outcome'**
  String get enpRrActionRecordOutcome;

  /// Action no-show
  ///
  /// In en, this message translates to:
  /// **'Mark no-show'**
  String get enpRrActionMarkNoShow;

  /// Action description fee quote
  ///
  /// In en, this message translates to:
  /// **'The principal pays directly. Give the fee and how to pay (account or e-wallet details and the reference to use).'**
  String get enpRrActionDescFeeQuote;

  /// Action description reschedule
  ///
  /// In en, this message translates to:
  /// **'Sets a new inspection and re-issues the Notice of Approval.'**
  String get enpRrActionDescReschedule;

  /// Action description approve schedule
  ///
  /// In en, this message translates to:
  /// **'Issues the Notice of Approval to the requester.'**
  String get enpRrActionDescApproveSchedule;

  /// Action description decline
  ///
  /// In en, this message translates to:
  /// **'Issues the Notice of Denial to the requester.'**
  String get enpRrActionDescDecline;

  /// Action description request requirements
  ///
  /// In en, this message translates to:
  /// **'Tells the principal what is still missing.'**
  String get enpRrActionDescRequestRequirements;

  /// Action description accept
  ///
  /// In en, this message translates to:
  /// **'Accepting charges 1 Qredit to you and lets you send the fee.'**
  String get enpRrActionDescAccept;

  /// Action description return
  ///
  /// In en, this message translates to:
  /// **'Returns the request without a charge. The principal is told by email.'**
  String get enpRrActionDescReturn;

  /// Action description confirm payment
  ///
  /// In en, this message translates to:
  /// **'Confirm only once the payment reached you. The request moves to Paid.'**
  String get enpRrActionDescConfirmPayment;

  /// Action description start verification
  ///
  /// In en, this message translates to:
  /// **'Moves the request to Under Verification.'**
  String get enpRrActionDescStartVerification;

  /// Action description unable to verify
  ///
  /// In en, this message translates to:
  /// **'Sends the Notice of Unable to Verify.'**
  String get enpRrActionDescUnableToVerify;

  /// Action description release electronic
  ///
  /// In en, this message translates to:
  /// **'The copy is delivered electronically.'**
  String get enpRrActionDescReleaseElectronic;

  /// Action description release other
  ///
  /// In en, this message translates to:
  /// **'Say how the copy was released.'**
  String get enpRrActionDescReleaseOther;

  /// Action description mark no-show
  ///
  /// In en, this message translates to:
  /// **'Closes the request as a no-show.'**
  String get enpRrActionDescMarkNoShow;

  /// Field method
  ///
  /// In en, this message translates to:
  /// **'Inspection method'**
  String get enpRrFieldMethod;

  /// Field date
  ///
  /// In en, this message translates to:
  /// **'Inspection date'**
  String get enpRrFieldDate;

  /// Field time
  ///
  /// In en, this message translates to:
  /// **'Inspection time'**
  String get enpRrFieldTime;

  /// Field venue
  ///
  /// In en, this message translates to:
  /// **'Venue or virtual meeting details'**
  String get enpRrFieldVenue;

  /// Field authorized rep
  ///
  /// In en, this message translates to:
  /// **'Authorized representative'**
  String get enpRrFieldAuthorizedRep;

  /// Field approved items
  ///
  /// In en, this message translates to:
  /// **'Approved items'**
  String get enpRrFieldApprovedItems;

  /// Field copy authorized
  ///
  /// In en, this message translates to:
  /// **'Copy authorized'**
  String get enpRrFieldCopyAuthorized;

  /// Field additional docs
  ///
  /// In en, this message translates to:
  /// **'Additional documents to bring'**
  String get enpRrFieldAdditionalDocs;

  /// Field fee PHP
  ///
  /// In en, this message translates to:
  /// **'Fee (PHP, whole pesos)'**
  String get enpRrFieldFeePhp;

  /// Field notes
  ///
  /// In en, this message translates to:
  /// **'Notes'**
  String get enpRrFieldNotes;

  /// Field payment instructions
  ///
  /// In en, this message translates to:
  /// **'How to pay'**
  String get enpRrFieldPaymentInstructions;

  /// Field reasons
  ///
  /// In en, this message translates to:
  /// **'Reasons'**
  String get enpRrFieldReasons;

  /// Field other reason
  ///
  /// In en, this message translates to:
  /// **'Other reason'**
  String get enpRrFieldOtherReason;

  /// Field explanation of the decision
  ///
  /// In en, this message translates to:
  /// **'Explanation of the decision'**
  String get enpRrFieldExplanation;

  /// Field reconsideration
  ///
  /// In en, this message translates to:
  /// **'Reconsideration'**
  String get enpRrFieldReconsideration;

  /// Field what missing
  ///
  /// In en, this message translates to:
  /// **'What is missing'**
  String get enpRrFieldWhatMissing;

  /// Field identity
  ///
  /// In en, this message translates to:
  /// **'Identity verification'**
  String get enpRrFieldIdentity;

  /// Field assessment
  ///
  /// In en, this message translates to:
  /// **'Request assessment'**
  String get enpRrFieldAssessment;

  /// Field remarks
  ///
  /// In en, this message translates to:
  /// **'Remarks'**
  String get enpRrFieldRemarks;

  /// Field reason
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get enpRrFieldReason;

  /// Field release
  ///
  /// In en, this message translates to:
  /// **'Release instructions'**
  String get enpRrFieldReleaseInstructions;

  /// Field other arrangement
  ///
  /// In en, this message translates to:
  /// **'Other arrangement'**
  String get enpRrFieldOtherArrangement;

  /// Field additional info
  ///
  /// In en, this message translates to:
  /// **'Additional information required'**
  String get enpRrFieldAdditionalInfo;

  /// Field outcome
  ///
  /// In en, this message translates to:
  /// **'Inspection outcome'**
  String get enpRrFieldOutcome;

  /// Field ENP signature
  ///
  /// In en, this message translates to:
  /// **'Your name as the ENP signature'**
  String get enpRrFieldEnpSignature;

  /// Field note
  ///
  /// In en, this message translates to:
  /// **'Note'**
  String get enpRrFieldNote;

  /// Template catalog affidavit-of-loss title
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Loss'**
  String get enpTplCatAffidavitOfLossTitle;

  /// Template catalog affidavit-of-loss description
  ///
  /// In en, this message translates to:
  /// **'Used to declare the loss of an important document or item and to report it to the appropriate authority.'**
  String get enpTplCatAffidavitOfLossDesc;

  /// Template catalog affidavit-of-discrepancy title
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Discrepancy'**
  String get enpTplCatAffidavitOfDiscrepancyTitle;

  /// Template catalog affidavit-of-discrepancy description
  ///
  /// In en, this message translates to:
  /// **'Declares that two documents with discrepant information pertain to one and the same person.'**
  String get enpTplCatAffidavitOfDiscrepancyDesc;

  /// Template catalog sworn-affidavit-name-discrepancy title
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Name Discrepancy (Stocks)'**
  String get enpTplCatSwornAffidavitNameDiscrepancyTitle;

  /// Template catalog sworn-affidavit-name-discrepancy description
  ///
  /// In en, this message translates to:
  /// **'Attests that different name variations in records and stock documents refer to one and the same person.'**
  String get enpTplCatSwornAffidavitNameDiscrepancyDesc;

  /// Template catalog judicial-affidavit title
  ///
  /// In en, this message translates to:
  /// **'Judicial Affidavit (Affirmation or Oath)'**
  String get enpTplCatJudicialAffidavitTitle;

  /// Template catalog judicial-affidavit description
  ///
  /// In en, this message translates to:
  /// **'Judicial affidavit format with witness attestation, lawyer attestation, and oath section for court submission.'**
  String get enpTplCatJudicialAffidavitDesc;

  /// Template catalog affidavit-of-undertaking title
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Undertaking (LUC Form No. 2)'**
  String get enpTplCatAffidavitOfUndertakingTitle;

  /// Template catalog affidavit-of-undertaking description
  ///
  /// In en, this message translates to:
  /// **'Template for land conversion undertaking with dynamic occupant lines and compensation schedule rows.'**
  String get enpTplCatAffidavitOfUndertakingDesc;

  /// Template catalog affidavit-of-undertaking-with-minor title
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Undertaking with Minor'**
  String get enpTplCatAffidavitOfUndertakingWithMinorTitle;

  /// Template catalog affidavit-of-undertaking-with-minor description
  ///
  /// In en, this message translates to:
  /// **'Affidavit for a companion undertaking responsibility for a minor during travel.'**
  String get enpTplCatAffidavitOfUndertakingWithMinorDesc;

  /// Template catalog affidavit-of-undertaking-psa-birth-marriage-certificate title
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate'**
  String get enpTplCatAffidavitOfUndertakingPsaBirthMarriageCertificateTitle;

  /// Template catalog affidavit-of-undertaking-psa-birth-marriage-certificate description
  ///
  /// In en, this message translates to:
  /// **'Affidavit for bar examinees who need to explain PSA birth or marriage certificate deficiencies and commit to submit corrected documents.'**
  String get enpTplCatAffidavitOfUndertakingPsaBirthMarriageCertificateDesc;

  /// Template catalog omnibus-sworn-statement title
  ///
  /// In en, this message translates to:
  /// **'Omnibus Sworn Statement'**
  String get enpTplCatOmnibusSwornStatementTitle;

  /// Template catalog omnibus-sworn-statement description
  ///
  /// In en, this message translates to:
  /// **'Procurement omnibus sworn statement template with bidder declarations and authorized signatory section.'**
  String get enpTplCatOmnibusSwornStatementDesc;

  /// Template catalog copy-certification title
  ///
  /// In en, this message translates to:
  /// **'Copy Certification'**
  String get enpTplCatCopyCertificationTitle;

  /// Template catalog copy-certification description
  ///
  /// In en, this message translates to:
  /// **'Standard copy certification template for notarial attestation of conformity with an original document.'**
  String get enpTplCatCopyCertificationDesc;

  /// Template catalog copy-request-verification title
  ///
  /// In en, this message translates to:
  /// **'Copy Request'**
  String get enpTplCatCopyRequestVerificationTitle;

  /// Template catalog copy-request-verification description
  ///
  /// In en, this message translates to:
  /// **'Request letter to the Office of the Electronic Notary Administrator for verification of an electronic notarial commission and/or electronic notarization.'**
  String get enpTplCatCopyRequestVerificationDesc;

  /// Template catalog verification-and-certification-against-forum-shopping title
  ///
  /// In en, this message translates to:
  /// **'Verification and Certification Against Forum Shopping'**
  String get enpTplCatVerificationAndCertificationAgainstForumShoppingTitle;

  /// Template catalog verification-and-certification-against-forum-shopping description
  ///
  /// In en, this message translates to:
  /// **'Verification and certification for administrative complaints confirming truthfulness and non-forum shopping.'**
  String get enpTplCatVerificationAndCertificationAgainstForumShoppingDesc;

  /// Template catalog petition-for-voluntary-confinement-treatment title
  ///
  /// In en, this message translates to:
  /// **'Petition for Voluntary Confinement for Treatment'**
  String get enpTplCatPetitionForVoluntaryConfinementTreatmentTitle;

  /// Template catalog petition-for-voluntary-confinement-treatment description
  ///
  /// In en, this message translates to:
  /// **'Annex D petition for voluntary submission of a drug dependent to confinement, treatment, and rehabilitation with verification page.'**
  String get enpTplCatPetitionForVoluntaryConfinementTreatmentDesc;

  /// Template catalog gsis-board-of-trustees-petition title
  ///
  /// In en, this message translates to:
  /// **'GSIS Board of Trustees Petition'**
  String get enpTplCatGsisBoardOfTrusteesPetitionTitle;

  /// Template catalog gsis-board-of-trustees-petition description
  ///
  /// In en, this message translates to:
  /// **'Petition template for GSIS Board of Trustees review with statement of facts, arguments, prayer, and verification/certification page.'**
  String get enpTplCatGsisBoardOfTrusteesPetitionDesc;

  /// Template catalog sworn-statement-assets-liabilities-net-worth title
  ///
  /// In en, this message translates to:
  /// **'Sworn Statement of Assets, Liabilities and Net Worth'**
  String get enpTplCatSwornStatementAssetsLiabilitiesNetWorthTitle;

  /// Template catalog sworn-statement-assets-liabilities-net-worth description
  ///
  /// In en, this message translates to:
  /// **'Required statement of assets, liabilities, net worth, business interests, and relatives in government service.'**
  String get enpTplCatSwornStatementAssetsLiabilitiesNetWorthDesc;

  /// Template catalog affidavit-of-desistance title
  ///
  /// In en, this message translates to:
  /// **'Affidavit of Desistance'**
  String get enpTplCatAffidavitOfDesistanceTitle;

  /// Template catalog affidavit-of-desistance description
  ///
  /// In en, this message translates to:
  /// **'Affidavit for voluntary withdrawal of a criminal complaint and request for dismissal.'**
  String get enpTplCatAffidavitOfDesistanceDesc;

  /// Template catalog deed-of-absolute-sale title
  ///
  /// In en, this message translates to:
  /// **'Deed of Absolute Sale'**
  String get enpTplCatDeedOfAbsoluteSaleTitle;

  /// Template catalog deed-of-absolute-sale description
  ///
  /// In en, this message translates to:
  /// **'Deed for the absolute sale and transfer of land covered by a TCT, with seller and buyer details, technical description, marital consent, and witnesses.'**
  String get enpTplCatDeedOfAbsoluteSaleDesc;

  /// Template catalog deed-of-absolute-sale-land title
  ///
  /// In en, this message translates to:
  /// **'Deed of Absolute Sale (Contract Affecting Land)'**
  String get enpTplCatDeedOfAbsoluteSaleLandTitle;

  /// Template catalog deed-of-absolute-sale-land description
  ///
  /// In en, this message translates to:
  /// **'Deed of absolute sale for a contract affecting land, with seller, buyer and spouse details, technical description, and every party signing the left margin of each page.'**
  String get enpTplCatDeedOfAbsoluteSaleLandDesc;

  /// Template catalog deed-of-absolute-sale-motor-vehicle title
  ///
  /// In en, this message translates to:
  /// **'Deed of Absolute Sale of Motor Vehicle'**
  String get enpTplCatDeedOfAbsoluteSaleMotorVehicleTitle;

  /// Template catalog deed-of-absolute-sale-motor-vehicle description
  ///
  /// In en, this message translates to:
  /// **'Deed for the absolute sale and transfer of a motor vehicle with seller and buyer details, vehicle particulars, and witnesses.'**
  String get enpTplCatDeedOfAbsoluteSaleMotorVehicleDesc;

  /// Template catalog special-power-of-attorney title
  ///
  /// In en, this message translates to:
  /// **'Special Power of Attorney'**
  String get enpTplCatSpecialPowerOfAttorneyTitle;

  /// Template catalog special-power-of-attorney description
  ///
  /// In en, this message translates to:
  /// **'SPA document granting specific powers to an agent/attorney-in-fact to act on behalf of the principal for designated purposes.'**
  String get enpTplCatSpecialPowerOfAttorneyDesc;

  /// Template catalog deed-of-donation title
  ///
  /// In en, this message translates to:
  /// **'Deed of Donation'**
  String get enpTplCatDeedOfDonationTitle;

  /// Template catalog deed-of-donation description
  ///
  /// In en, this message translates to:
  /// **'Deed for the donation of real property with donor and donee information, property details, love and affection consideration, and notarial acknowledgment.'**
  String get enpTplCatDeedOfDonationDesc;

  /// Template catalog contract-of-lease title
  ///
  /// In en, this message translates to:
  /// **'Contract of Lease'**
  String get enpTplCatContractOfLeaseTitle;

  /// Template catalog contract-of-lease description
  ///
  /// In en, this message translates to:
  /// **'Lease agreement for residential property with lessor/lessee details, rental terms, conditions, and acknowledgment.'**
  String get enpTplCatContractOfLeaseDesc;

  /// Template catalog real-estate-mortgage title
  ///
  /// In en, this message translates to:
  /// **'Real Estate Mortgage'**
  String get enpTplCatRealEstateMortgageTitle;

  /// Template catalog real-estate-mortgage description
  ///
  /// In en, this message translates to:
  /// **'Mortgage agreement template covering mortgagor/mortgagee details, loan terms, collateral property description, and acknowledgment.'**
  String get enpTplCatRealEstateMortgageDesc;

  /// Template catalog contract-of-services title
  ///
  /// In en, this message translates to:
  /// **'Contract of Services'**
  String get enpTplCatContractOfServicesTitle;

  /// Template catalog contract-of-services description
  ///
  /// In en, this message translates to:
  /// **'Service contract template for client-provider engagements with scope, billing terms, compliance clauses, and acknowledgment.'**
  String get enpTplCatContractOfServicesDesc;

  /// Template act Jurat
  ///
  /// In en, this message translates to:
  /// **'Jurat'**
  String get enpTplActJurat;

  /// Template act Acknowledgment
  ///
  /// In en, this message translates to:
  /// **'Acknowledgment'**
  String get enpTplActAcknowledgment;

  /// Template act Oath and Affirmation
  ///
  /// In en, this message translates to:
  /// **'Oath and Affirmation'**
  String get enpTplActOathAffirmation;

  /// Template act Copy Certification
  ///
  /// In en, this message translates to:
  /// **'Copy Certification'**
  String get enpTplActCopyCertification;

  /// Templates offline banner
  ///
  /// In en, this message translates to:
  /// **'You are offline. Templates still work; saving and uploading need a connection.'**
  String get enpTplOfflineBanner;

  /// Recording reference label
  ///
  /// In en, this message translates to:
  /// **'Ref {ref}'**
  String enpToolsRecRef(String ref);

  /// Recording first part
  ///
  /// In en, this message translates to:
  /// **'This is the first part'**
  String get enpToolsRecFirstPart;

  /// Recording last part
  ///
  /// In en, this message translates to:
  /// **'This is the last part'**
  String get enpToolsRecLastPart;

  /// Recording proof helper
  ///
  /// In en, this message translates to:
  /// **'PDF, PNG, JPG or WEBP, up to 10MB'**
  String get enpToolsRecProofHelper;

  /// Recording request not ready
  ///
  /// In en, this message translates to:
  /// **'The request is not ready yet'**
  String get enpToolsRecNotReady;

  /// Billing account fallback title
  ///
  /// In en, this message translates to:
  /// **'Billing account'**
  String get enpToolsBillAccountFallback;

  /// Proof upload type error
  ///
  /// In en, this message translates to:
  /// **'Upload a PDF, PNG, JPG, or WEBP file.'**
  String get enpToolsProofType;

  /// Proof upload empty
  ///
  /// In en, this message translates to:
  /// **'File is empty.'**
  String get enpToolsProofEmpty;

  /// Proof upload too large
  ///
  /// In en, this message translates to:
  /// **'File must be 10MB or smaller.'**
  String get enpToolsProofTooLarge;

  /// Appointment detail confirmed line
  ///
  /// In en, this message translates to:
  /// **'Confirmed {date}.'**
  String enpApptDetailConfirmedAt(String date);

  /// Appointment mode REN
  ///
  /// In en, this message translates to:
  /// **'REN'**
  String get enpApptModeRen;

  /// Appointment mode hybrid
  ///
  /// In en, this message translates to:
  /// **'REN · IEN'**
  String get enpApptModeHybrid;

  /// Appointment mode IEN
  ///
  /// In en, this message translates to:
  /// **'IEN'**
  String get enpApptModeIen;

  /// Quote duration minutes
  ///
  /// In en, this message translates to:
  /// **'{count} minutes'**
  String enpQuoteDurationMinutes(int count);

  /// Dashboard open portal failed
  ///
  /// In en, this message translates to:
  /// **'Could not open the web portal.'**
  String get enpDashOpenPortalFailed;

  /// Dashboard commission ID
  ///
  /// In en, this message translates to:
  /// **'ID: {id}'**
  String enpDashCommissionId(String id);

  /// Dashboard cert issued line
  ///
  /// In en, this message translates to:
  /// **'Issued {date} · {certNo}'**
  String enpDashCertIssued(String date, String certNo);

  /// ENP Home book notice — pending SC sync scoped to all books (R-08)
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No pending SC sync across all books} =1{1 pending SC sync across all books} other{{count} pending SC sync across all books}}'**
  String enpDailyPendingScSyncAcrossBooks(num count);

  /// ENP Home / Notarial Book failed SC sync count (R-08)
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No failed SC sync} =1{1 failed SC sync} other{{count} failed SC sync}}'**
  String enpDailyFailedScSync(num count);

  /// ENP Home book due line (R-08)
  ///
  /// In en, this message translates to:
  /// **'{month} book due {date}'**
  String enpDailyBookDue(String month, String date);

  /// Template fill error state title (R-01)
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t open this template'**
  String get enpTplCouldntOpen;

  /// Pool-open remaining time on Available Documents / incoming card (replaces deck Your turn countdown)
  ///
  /// In en, this message translates to:
  /// **'Open for {time}'**
  String enpDeckOpenFor(String time);

  /// Documents tab root title — Available uploads only (clean layout §2.8)
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get enpDocsTabTitle;

  /// Documents tab one-line subtitle (mockup 04 / 15)
  ///
  /// In en, this message translates to:
  /// **'Uploads open for quotes. First to approve gets the request.'**
  String get enpDocsTabSubtitle;

  /// Documents tab empty-state hint (mockup 10a)
  ///
  /// In en, this message translates to:
  /// **'New uploads appear here and as a pop-up while you\'re available. Pull down to refresh.'**
  String get enpDocsTabEmptyHint;

  /// Documents tab Qredit callout when estimate is known (mockup 04)
  ///
  /// In en, this message translates to:
  /// **'{balance} Qredits · Approving uses about {estimate} per document.'**
  String enpDocsTabQreditLine(String balance, String estimate);

  /// Documents tab Qredit callout before estimate loads
  ///
  /// In en, this message translates to:
  /// **'{balance} Qredits · Approving uses Qredits per document.'**
  String enpDocsTabQreditBalanceOnly(String balance);

  /// Documents card session mode chip — video / remote
  ///
  /// In en, this message translates to:
  /// **'Video'**
  String get enpDocsTabModeVideo;

  /// Documents card session mode chip — in-person
  ///
  /// In en, this message translates to:
  /// **'In-person'**
  String get enpDocsTabModeInPerson;

  /// Documents card upload time prefix
  ///
  /// In en, this message translates to:
  /// **'uploaded {time}'**
  String enpDocsTabUploaded(String time);

  /// Incoming-request card pill
  ///
  /// In en, this message translates to:
  /// **'New request'**
  String get enpIncomingNewRequest;

  /// Incoming-request card source pill for open-pool uploads
  ///
  /// In en, this message translates to:
  /// **'Shared pool'**
  String get enpIncomingSharedPool;

  /// Incoming-request card client line (first name + last initial)
  ///
  /// In en, this message translates to:
  /// **'From {name}'**
  String enpIncomingFromClient(String name);

  /// Incoming-request card page count
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 page} other{{count} pages}}'**
  String enpIncomingPages(int count);

  /// Incoming-request card upload time
  ///
  /// In en, this message translates to:
  /// **'uploaded {time}'**
  String enpIncomingUploadedAt(String time);

  /// Incoming-request card session mode — video
  ///
  /// In en, this message translates to:
  /// **'Video'**
  String get enpIncomingModeVideo;

  /// Incoming-request card session mode — in-person
  ///
  /// In en, this message translates to:
  /// **'In-person'**
  String get enpIncomingModeInPerson;

  /// Incoming-request card signer count
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 signer} other{{count} signers}}'**
  String enpIncomingSigners(int count);

  /// Incoming-request card Qredit estimate
  ///
  /// In en, this message translates to:
  /// **'Uses Est. {count} Qredits'**
  String enpIncomingUsesQredits(int count);

  /// Incoming-request card Qredit line before estimate loads
  ///
  /// In en, this message translates to:
  /// **'Uses Est. Qredits'**
  String get enpIncomingUsesQreditsEst;

  /// Incoming-request card fee line
  ///
  /// In en, this message translates to:
  /// **'Fee to client: You set it in your quote'**
  String get enpIncomingFeeToClient;

  /// Incoming-request card fairness explanation for shared-pool uploads while Available (spec §9.3 / §9.4)
  ///
  /// In en, this message translates to:
  /// **'Why you see this: you\'re Available for new requests, a certified notary, and this upload is open to all. First to approve gets it.'**
  String get enpIncomingWhyYouSeeThis;

  /// Incoming-request card fairness explanation for a direct booking (spec §9.3)
  ///
  /// In en, this message translates to:
  /// **'Why you see this: the client chose you.'**
  String get enpIncomingWhyDirect;

  /// Incoming-request card — local dismiss (no server call)
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get enpIncomingNotNow;

  /// Incoming-request card primary — claim the upload
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get enpIncomingApprove;

  /// Incoming-request card link to open the file
  ///
  /// In en, this message translates to:
  /// **'Review document first'**
  String get enpIncomingReviewFirst;

  /// Incoming-request card — other open uploads count
  ///
  /// In en, this message translates to:
  /// **'{count} more open'**
  String enpIncomingMoreOpen(int count);

  /// Snack after Not now on the incoming card
  ///
  /// In en, this message translates to:
  /// **'Hidden. Still in Documents.'**
  String get enpIncomingHiddenSnackbar;

  /// Screen-reader announcement when the incoming card arrives
  ///
  /// In en, this message translates to:
  /// **'New request: {title}, shared pool'**
  String enpIncomingAnnouncement(String title);

  /// Incoming card conflict state title
  ///
  /// In en, this message translates to:
  /// **'Taken by another notary'**
  String get enpIncomingTakenTitle;

  /// Incoming card conflict state body
  ///
  /// In en, this message translates to:
  /// **'{title} · {client} was approved by another notary first.'**
  String enpIncomingTakenBody(String title, String client);

  /// Incoming card conflict — no Qredit charge
  ///
  /// In en, this message translates to:
  /// **'Nothing was charged to you.'**
  String get enpIncomingNothingCharged;

  /// Incoming taken state — link to other open uploads
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 more upload open for quotes} other{{count} more uploads open for quotes}}'**
  String enpIncomingMoreUploadsOpen(int count);

  /// Incoming taken state — Documents tab link label
  ///
  /// In en, this message translates to:
  /// **'Available documents'**
  String get enpIncomingAvailableDocumentsLink;

  /// Incoming taken state dismiss
  ///
  /// In en, this message translates to:
  /// **'OK'**
  String get enpIncomingOk;

  /// Incoming card after successful claim
  ///
  /// In en, this message translates to:
  /// **'Approved. Send your quote within 30 min.'**
  String get enpIncomingApprovedTitle;

  /// Incoming card approved helper
  ///
  /// In en, this message translates to:
  /// **'The request moved to Appointments → Reviews.'**
  String get enpIncomingApprovedBody;

  /// Incoming approved — open quote sheet
  ///
  /// In en, this message translates to:
  /// **'Send quote'**
  String get enpIncomingSendQuote;

  /// Incoming approved — dismiss without quoting now
  ///
  /// In en, this message translates to:
  /// **'Later'**
  String get enpIncomingLater;

  /// Pager counter in the incoming-request card stack
  ///
  /// In en, this message translates to:
  /// **'{current} of {total}'**
  String enpIncomingPagerCount(int current, int total);

  /// Accessibility label for the incoming-request stack pager
  ///
  /// In en, this message translates to:
  /// **'Request {current} of {total}'**
  String enpIncomingPagerSemantics(int current, int total);

  /// Semantics label for the previous card arrow in the incoming-request stack
  ///
  /// In en, this message translates to:
  /// **'Previous request'**
  String get enpIncomingPreviousRequest;

  /// Semantics label for the next card arrow in the incoming-request stack
  ///
  /// In en, this message translates to:
  /// **'Next request'**
  String get enpIncomingNextRequest;

  /// Link shown in the stack pager when more than 3 incoming requests are waiting
  ///
  /// In en, this message translates to:
  /// **'+{count} more · View all'**
  String enpIncomingMoreViewAll(int count);

  /// Collapsible disclosure row heading on the incoming-request card
  ///
  /// In en, this message translates to:
  /// **'Why am I seeing this?'**
  String get enpIncomingWhyHeading;

  /// Remaining display seconds on the incoming-request card
  ///
  /// In en, this message translates to:
  /// **'{seconds} s'**
  String enpIncomingTimerSeconds(int seconds);

  /// Urgent remaining display seconds label in the final 10 seconds
  ///
  /// In en, this message translates to:
  /// **'{seconds} s · closing soon'**
  String enpIncomingTimerClosingSoon(int seconds);

  /// One-time screen reader announcement when 10 seconds remain on the front card
  ///
  /// In en, this message translates to:
  /// **'10 seconds left'**
  String get enpIncomingTenSecondsLeft;

  /// Snackbar message shown when an incoming-request card times out
  ///
  /// In en, this message translates to:
  /// **'Still open in Available uploads'**
  String get enpIncomingTimedOutSnackbar;

  /// Action button on the timeout snackbar to open Available uploads
  ///
  /// In en, this message translates to:
  /// **'View'**
  String get enpIncomingTimedOutView;

  /// Message shown when a request leaves the stack because another notary approved it
  ///
  /// In en, this message translates to:
  /// **'This upload was already approved by another notary'**
  String get enpIncomingClaimedElsewhere;

  /// Screen reader announcement when a card comes to the front of a multi-card stack
  ///
  /// In en, this message translates to:
  /// **'New request {current} of {total} from {client}'**
  String enpIncomingStackAnnouncement(int current, int total, String client);

  /// Screen reader announcement when a single incoming-request card comes to the front
  ///
  /// In en, this message translates to:
  /// **'New request from {client}'**
  String enpIncomingSingleAnnouncement(String client);

  /// Label for the estimated Qredits row in the incoming-request fee panel
  ///
  /// In en, this message translates to:
  /// **'Uses'**
  String get enpIncomingUsesLabel;

  /// Estimated Qredits count in the incoming-request fee panel
  ///
  /// In en, this message translates to:
  /// **'Est. {count} Qredits'**
  String enpIncomingUsesQreditsValue(int count);

  /// Fallback estimated Qredits text when the exact count is unavailable
  ///
  /// In en, this message translates to:
  /// **'Est. Qredits'**
  String get enpIncomingUsesQreditsUnknown;

  /// Label for the client fee row in the incoming-request fee panel
  ///
  /// In en, this message translates to:
  /// **'Fee to client'**
  String get enpIncomingFeeLabel;

  /// Value for the client fee row in the incoming-request fee panel
  ///
  /// In en, this message translates to:
  /// **'You set it in your quote'**
  String get enpIncomingFeeValue;

  /// ENP Home availability pill when Available (clean layout §2.1).
  ///
  /// In en, this message translates to:
  /// **'Available for new requests'**
  String get enpHomeAvailableForRequests;

  /// ENP Home availability pill when Do not disturb.
  ///
  /// In en, this message translates to:
  /// **'Do not disturb'**
  String get enpHomeDoNotDisturb;

  /// ENP Home availability pill when Pause for 1 hour is active.
  ///
  /// In en, this message translates to:
  /// **'Paused until {time}'**
  String enpHomePausedUntil(String time);

  /// ENP Home availability pill Change action.
  ///
  /// In en, this message translates to:
  /// **'Change'**
  String get enpHomeAvailabilityChange;

  /// ENP availability sheet title (mockup 20).
  ///
  /// In en, this message translates to:
  /// **'Request alerts'**
  String get enpHomeRequestAlertsTitle;

  /// ENP availability sheet body copy.
  ///
  /// In en, this message translates to:
  /// **'Choose when new client uploads pop up. Your sessions and messages are not affected.'**
  String get enpHomeRequestAlertsBody;

  /// ENP availability option: Available.
  ///
  /// In en, this message translates to:
  /// **'Available'**
  String get enpHomeAvailOptionAvailable;

  /// ENP availability option Available subtitle.
  ///
  /// In en, this message translates to:
  /// **'Pop up new requests on Home and Appointments'**
  String get enpHomeAvailOptionAvailableSub;

  /// ENP availability option: Do not disturb.
  ///
  /// In en, this message translates to:
  /// **'Do not disturb'**
  String get enpHomeAvailOptionDnd;

  /// ENP availability option Do not disturb subtitle.
  ///
  /// In en, this message translates to:
  /// **'No pop-ups. Requests still appear in Documents'**
  String get enpHomeAvailOptionDndSub;

  /// ENP availability option: Pause for 1 hour.
  ///
  /// In en, this message translates to:
  /// **'Pause for 1 hour'**
  String get enpHomeAvailOptionPause;

  /// ENP availability option Pause subtitle.
  ///
  /// In en, this message translates to:
  /// **'Back to Available at {time}'**
  String enpHomeAvailOptionPauseSub(String time);

  /// ENP availability sheet Alert style kicker.
  ///
  /// In en, this message translates to:
  /// **'Alert style'**
  String get enpHomeAlertStyle;

  /// ENP availability sheet Sound switch.
  ///
  /// In en, this message translates to:
  /// **'Sound'**
  String get enpHomeAlertSound;

  /// ENP availability sheet Vibrate switch.
  ///
  /// In en, this message translates to:
  /// **'Vibrate'**
  String get enpHomeAlertVibrate;

  /// ENP availability sheet Save button.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get enpHomeAvailabilitySave;

  /// ENP Home readiness row detail when ready to notarize.
  ///
  /// In en, this message translates to:
  /// **'Commission, ID and liveness all set'**
  String get enpHomeReadyDetail;

  /// ENP Home KPI section title.
  ///
  /// In en, this message translates to:
  /// **'Overview'**
  String get enpHomeOverview;

  /// ENP Home Notarial Book pending sync row title.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 entry pending SC sync} other{{count} entries pending SC sync}}'**
  String enpHomePendingScSync(num count);

  /// ENP Home Notarial Book Sync button.
  ///
  /// In en, this message translates to:
  /// **'Sync'**
  String get enpHomeSync;

  /// ENP Home link to Activity & stats page.
  ///
  /// In en, this message translates to:
  /// **'View activity & stats'**
  String get enpHomeViewActivityStats;

  /// ENP Home Activity & stats link subtitle.
  ///
  /// In en, this message translates to:
  /// **'Charts, earnings and document types'**
  String get enpHomeViewActivityStatsSub;

  /// ENP Activity & stats pushed page title.
  ///
  /// In en, this message translates to:
  /// **'Activity & stats'**
  String get enpStatsTitle;

  /// ENP What's new screen title.
  ///
  /// In en, this message translates to:
  /// **'What\'s new'**
  String get enpWhatsNewTitle;

  /// ENP What's new release date kicker.
  ///
  /// In en, this message translates to:
  /// **'Release · {date}'**
  String enpWhatsNewReleaseLabel(String date);

  /// ENP What's new default link label.
  ///
  /// In en, this message translates to:
  /// **'Take a look'**
  String get enpWhatsNewTakeALook;

  /// ENP What's new when a deep link fails.
  ///
  /// In en, this message translates to:
  /// **'Could not open that link.'**
  String get enpWhatsNewOpenFailed;

  /// ENP What's new empty state hint.
  ///
  /// In en, this message translates to:
  /// **'No release notes yet.'**
  String get enpWhatsNewEmptyHint;

  /// Notarial Book tour — end of Part 1, open Part 2 (⋯ menu steps).
  ///
  /// In en, this message translates to:
  /// **'Next: More actions'**
  String get enpBookTourNextMoreActions;

  /// Notarial Book tour progress within Part 1 or Part 2.
  ///
  /// In en, this message translates to:
  /// **'Part {part} · {current} of {total}'**
  String enpBookTourPartLabel(int part, int current, int total);

  /// Notarial Book empty-state hint under the title.
  ///
  /// In en, this message translates to:
  /// **'Acts appear here when you finish a notarisation.'**
  String get enpBookEmptyHint;

  /// Notarial Book filtered-empty hint.
  ///
  /// In en, this message translates to:
  /// **'Try another search or clear filters.'**
  String get enpBookEmptyFilteredHint;

  /// IEN hub Guide sheet title.
  ///
  /// In en, this message translates to:
  /// **'In-person session guide'**
  String get enpIenGuideTitle;

  /// IEN hub Guide sheet body.
  ///
  /// In en, this message translates to:
  /// **'1. Complete eDST, liveness and signing location before you start.\n\n2. Open each document and follow the seven steps in order.\n\n3. Place signature fields, prepare the session, confirm location, then sign and seal.\n\n4. When every document is done, a Notarial Book entry is created.'**
  String get enpIenGuideBody;

  /// IEN hub empty-state hint.
  ///
  /// In en, this message translates to:
  /// **'Open this session again once the client documents are ready.'**
  String get enpIenEmptyHint;

  /// IEN hub summary card — client name with IEN mode tag (mockup 06).
  ///
  /// In en, this message translates to:
  /// **'{name} · IEN'**
  String enpIenSummaryClientIen(String name);

  /// IEN hub checklist kicker when some checks are done.
  ///
  /// In en, this message translates to:
  /// **'Before you start · {done} of {total} done'**
  String enpIenBeforeDone(int done, int total);

  /// Billing accounts empty-state hint.
  ///
  /// In en, this message translates to:
  /// **'Billing accounts appear after a company is linked to your practice.'**
  String get enpBillEmptyHint;

  /// Recordings empty-state hint.
  ///
  /// In en, this message translates to:
  /// **'Recordings appear after video sessions.'**
  String get enpRecEmptyHint;

  /// QChat header pencil tooltip (ENP clean layout).
  ///
  /// In en, this message translates to:
  /// **'New message'**
  String get enpChatNewMessageTooltip;

  /// Notifications header text action (clean layout).
  ///
  /// In en, this message translates to:
  /// **'Mark all read'**
  String get enpPagesMarkAllRead;

  /// ENP Settings row that opens the availability sheet (clean layout §2.19).
  ///
  /// In en, this message translates to:
  /// **'Alerts for new requests'**
  String get enpPagesAlertsNewRequests;

  /// Subtitle for Alerts for new requests Settings row.
  ///
  /// In en, this message translates to:
  /// **'Available, pause, or sounds for incoming requests'**
  String get enpPagesAlertsNewRequestsSubtitle;

  /// Appointments header ⋯ → Counts sheet (Reviews / In-person)
  ///
  /// In en, this message translates to:
  /// **'Counts'**
  String get enpApptsCounts;

  /// Title of the Counts bottom sheet on Appointments
  ///
  /// In en, this message translates to:
  /// **'Appointment counts'**
  String get enpApptsCountsTitle;

  /// Appointments list error state message
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t load appointments. Check your connection.'**
  String get enpApptsLoadFailed;

  /// Appointment detail ⋯ → copy reference id
  ///
  /// In en, this message translates to:
  /// **'Copy reference'**
  String get enpDetailCopyReference;

  /// Snack after copying appointment reference
  ///
  /// In en, this message translates to:
  /// **'Reference copied'**
  String get enpDetailReferenceCopied;

  /// Appointment detail white section heading
  ///
  /// In en, this message translates to:
  /// **'Documents'**
  String get enpDetailDocumentsSection;

  /// Appointment detail white section heading
  ///
  /// In en, this message translates to:
  /// **'Signers & progress'**
  String get enpDetailSignersSection;

  /// Appointment detail white section heading
  ///
  /// In en, this message translates to:
  /// **'Payment'**
  String get enpDetailPaymentSection;

  /// Appointment detail white section heading
  ///
  /// In en, this message translates to:
  /// **'eDST receipt'**
  String get enpDetailEdstSection;

  /// Appointment detail white section heading
  ///
  /// In en, this message translates to:
  /// **'Recording'**
  String get enpDetailRecordingSection;

  /// Appointment detail white section heading
  ///
  /// In en, this message translates to:
  /// **'Signer schedules'**
  String get enpDetailSchedulesSection;

  /// Sticky footer label when the session can no longer be started
  ///
  /// In en, this message translates to:
  /// **'Session ended'**
  String get enpDetailSessionEnded;

  /// Quote sheet Fees section heading
  ///
  /// In en, this message translates to:
  /// **'Fees'**
  String get enpQuoteFeesSection;

  /// Quote sheet grey summary row
  ///
  /// In en, this message translates to:
  /// **'Total to client'**
  String get enpQuoteTotalToClient;

  /// Quote sheet grey summary row
  ///
  /// In en, this message translates to:
  /// **'Qredits used'**
  String get enpQuoteQreditsUsed;

  /// Quote sheet section heading
  ///
  /// In en, this message translates to:
  /// **'Signers & payment'**
  String get enpQuoteSignersPaymentSection;

  /// H3 title for Upload for client flow
  ///
  /// In en, this message translates to:
  /// **'Upload for client'**
  String get enpCreateUploadForClient;

  /// Generic list/detail error line for clean-layout pages
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t load. Check your connection.'**
  String get enpSharedCouldntLoad;

  /// Quote sheet Fees section — primary fee field label (mockup 05)
  ///
  /// In en, this message translates to:
  /// **'Notarial fee'**
  String get enpQuoteNotarialFeeLabel;

  /// Quote sheet 30-minute send window callout
  ///
  /// In en, this message translates to:
  /// **'Send within 30 min of approving (by {time}), or the upload returns to the pool.'**
  String enpQuoteWindowBanner(String time);

  /// Appointment detail summary reference line
  ///
  /// In en, this message translates to:
  /// **'Ref. {ref}'**
  String enpDetailRefLabel(String ref);

  /// Appointment detail eDST receipt empty state
  ///
  /// In en, this message translates to:
  /// **'Not yet issued. Issued after the session.'**
  String get enpDetailEdstNotIssued;

  /// Appointment detail summary schedule line label
  ///
  /// In en, this message translates to:
  /// **'Schedule'**
  String get enpDetailScheduleLabel;

  /// Appointment detail summary mode/duration line label
  ///
  /// In en, this message translates to:
  /// **'Mode · duration'**
  String get enpDetailModeDurationLabel;

  /// Appointment detail summary quoted total line label
  ///
  /// In en, this message translates to:
  /// **'Quoted total'**
  String get enpDetailQuotedTotalLabel;

  /// Appointment detail Payment row paid-at fragment
  ///
  /// In en, this message translates to:
  /// **'paid {when}'**
  String enpDetailPaidOn(String when);

  /// Client ENP invite: the light grey pill on the notary card that opens the session mode sheet with this notary already chosen.
  ///
  /// In en, this message translates to:
  /// **'Upload'**
  String get enpInviteUpload;

  /// Session mode sheet: grey label before the ENP's name when a notary is already chosen (from an invite QR).
  ///
  /// In en, this message translates to:
  /// **'Booking with'**
  String get sessionModeBookingWith;

  /// Client ENP invite: title of the action sheet shown when the session mode sheet is dismissed.
  ///
  /// In en, this message translates to:
  /// **'Cancel this upload?'**
  String get enpInviteCancelTitle;

  /// Client ENP invite: message of the cancel action sheet. name is the notary's display name.
  ///
  /// In en, this message translates to:
  /// **'{name} will be removed. You\'ll need to scan their QR code again to send them documents.'**
  String enpInviteCancelMessage(String name);

  /// Client ENP invite cancel sheet: returns to the session mode sheet.
  ///
  /// In en, this message translates to:
  /// **'Keep going'**
  String get enpInviteKeepGoing;

  /// Client ENP invite cancel sheet: removes the notary and closes the upload.
  ///
  /// In en, this message translates to:
  /// **'Cancel upload'**
  String get enpInviteCancelUpload;

  /// Scan QR screen: reads a QR code from a photo in the gallery instead of the camera.
  ///
  /// In en, this message translates to:
  /// **'Upload from gallery'**
  String get scanUploadFromGallery;

  /// Scan QR screen: inline error when a gallery photo has no QR code.
  ///
  /// In en, this message translates to:
  /// **'No QR code found in this image.'**
  String get scanGalleryNoQr;

  /// No description provided for @authLoginHeroLineOne.
  ///
  /// In en, this message translates to:
  /// **'Sign in to get your'**
  String get authLoginHeroLineOne;

  /// No description provided for @authLoginHeroLineTwo.
  ///
  /// In en, this message translates to:
  /// **'documents notarized'**
  String get authLoginHeroLineTwo;

  /// No description provided for @authLoginHeroHighlight.
  ///
  /// In en, this message translates to:
  /// **'documents'**
  String get authLoginHeroHighlight;

  /// No description provided for @authLoginTitle.
  ///
  /// In en, this message translates to:
  /// **'Login'**
  String get authLoginTitle;

  /// No description provided for @authNoAccountPrompt.
  ///
  /// In en, this message translates to:
  /// **'Don\'t have an account?'**
  String get authNoAccountPrompt;

  /// No description provided for @authSignUpLink.
  ///
  /// In en, this message translates to:
  /// **'Sign up'**
  String get authSignUpLink;

  /// No description provided for @authEmailHint.
  ///
  /// In en, this message translates to:
  /// **'Email address'**
  String get authEmailHint;

  /// No description provided for @authPasswordHint.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get authPasswordHint;

  /// No description provided for @authRememberMe.
  ///
  /// In en, this message translates to:
  /// **'Remember me'**
  String get authRememberMe;

  /// No description provided for @authForgotPassword.
  ///
  /// In en, this message translates to:
  /// **'Forgot password?'**
  String get authForgotPassword;

  /// No description provided for @authLoginAction.
  ///
  /// In en, this message translates to:
  /// **'Login'**
  String get authLoginAction;

  /// No description provided for @authOrContinueWith.
  ///
  /// In en, this message translates to:
  /// **'Or continue with'**
  String get authOrContinueWith;

  /// No description provided for @authContinueWithGoogle.
  ///
  /// In en, this message translates to:
  /// **'Continue with Google'**
  String get authContinueWithGoogle;

  /// No description provided for @authSignUpHeroLineOne.
  ///
  /// In en, this message translates to:
  /// **'Create your'**
  String get authSignUpHeroLineOne;

  /// No description provided for @authSignUpHeroLineTwo.
  ///
  /// In en, this message translates to:
  /// **'account'**
  String get authSignUpHeroLineTwo;

  /// No description provided for @authSignUpHeroHighlight.
  ///
  /// In en, this message translates to:
  /// **'account'**
  String get authSignUpHeroHighlight;

  /// No description provided for @authSignUpTitle.
  ///
  /// In en, this message translates to:
  /// **'Sign up'**
  String get authSignUpTitle;

  /// No description provided for @authHaveAccountPrompt.
  ///
  /// In en, this message translates to:
  /// **'Already have an account?'**
  String get authHaveAccountPrompt;

  /// No description provided for @authLoginLink.
  ///
  /// In en, this message translates to:
  /// **'Login'**
  String get authLoginLink;

  /// No description provided for @authFirstNameHint.
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get authFirstNameHint;

  /// No description provided for @authMiddleNameHint.
  ///
  /// In en, this message translates to:
  /// **'Middle name'**
  String get authMiddleNameHint;

  /// No description provided for @authLastNameHint.
  ///
  /// In en, this message translates to:
  /// **'Last name'**
  String get authLastNameHint;

  /// No description provided for @authConfirmPasswordHint.
  ///
  /// In en, this message translates to:
  /// **'Confirm password'**
  String get authConfirmPasswordHint;

  /// No description provided for @authTermsPrefix.
  ///
  /// In en, this message translates to:
  /// **'I agree to the'**
  String get authTermsPrefix;

  /// No description provided for @authTermsLink.
  ///
  /// In en, this message translates to:
  /// **'Terms'**
  String get authTermsLink;

  /// No description provided for @authTermsJoiner.
  ///
  /// In en, this message translates to:
  /// **'and'**
  String get authTermsJoiner;

  /// No description provided for @authPrivacyLink.
  ///
  /// In en, this message translates to:
  /// **'Privacy Policy'**
  String get authPrivacyLink;

  /// No description provided for @authCreateAccountAction.
  ///
  /// In en, this message translates to:
  /// **'Create account'**
  String get authCreateAccountAction;

  /// No description provided for @authFirstNameRequired.
  ///
  /// In en, this message translates to:
  /// **'First name is required'**
  String get authFirstNameRequired;

  /// No description provided for @authLastNameRequired.
  ///
  /// In en, this message translates to:
  /// **'Last name is required'**
  String get authLastNameRequired;

  /// No description provided for @authEmailRequired.
  ///
  /// In en, this message translates to:
  /// **'Email is required'**
  String get authEmailRequired;

  /// No description provided for @authPasswordRequired.
  ///
  /// In en, this message translates to:
  /// **'Password is required'**
  String get authPasswordRequired;

  /// No description provided for @authConfirmPasswordRequired.
  ///
  /// In en, this message translates to:
  /// **'Confirm your password'**
  String get authConfirmPasswordRequired;

  /// No description provided for @authEmailInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid email address'**
  String get authEmailInvalid;

  /// No description provided for @authPasswordMinLength.
  ///
  /// In en, this message translates to:
  /// **'Use at least {count} characters'**
  String authPasswordMinLength(int count);

  /// No description provided for @authPasswordAddLowercase.
  ///
  /// In en, this message translates to:
  /// **'Add a lowercase letter'**
  String get authPasswordAddLowercase;

  /// No description provided for @authPasswordAddUppercase.
  ///
  /// In en, this message translates to:
  /// **'Add an uppercase letter'**
  String get authPasswordAddUppercase;

  /// No description provided for @authPasswordAddNumber.
  ///
  /// In en, this message translates to:
  /// **'Add a number'**
  String get authPasswordAddNumber;

  /// No description provided for @authPasswordAddSpecial.
  ///
  /// In en, this message translates to:
  /// **'Add a special character'**
  String get authPasswordAddSpecial;

  /// No description provided for @authPasswordsDontMatch.
  ///
  /// In en, this message translates to:
  /// **'Passwords don\'t match'**
  String get authPasswordsDontMatch;

  /// No description provided for @authTermsRequiredAnnouncement.
  ///
  /// In en, this message translates to:
  /// **'Agree to the Terms and Privacy Policy to continue'**
  String get authTermsRequiredAnnouncement;

  /// No description provided for @authSignOutTitle.
  ///
  /// In en, this message translates to:
  /// **'Sign out of Notario?'**
  String get authSignOutTitle;

  /// No description provided for @authSignOutMessage.
  ///
  /// In en, this message translates to:
  /// **'You\'ll need to log in again to see your requests.'**
  String get authSignOutMessage;

  /// No description provided for @authStaySignedIn.
  ///
  /// In en, this message translates to:
  /// **'Stay signed in'**
  String get authStaySignedIn;

  /// No description provided for @authSignOutAction.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get authSignOutAction;

  /// VD-29 step 4 — Document details redesign.
  ///
  /// In en, this message translates to:
  /// **'I\'m not a signer of this document'**
  String get documentDetailsNotSignerCardTitle;

  /// VD-29 step 4 — Document details redesign.
  ///
  /// In en, this message translates to:
  /// **'Select this if you are not one of the signers.'**
  String get documentDetailsNotSignerCardHelper;

  /// VD-29 step 4 — Document details redesign.
  ///
  /// In en, this message translates to:
  /// **'About not being a signer'**
  String get documentDetailsNotSignerInfoTooltip;

  /// Upload flow: the Leave upload? sheet shown by X when documents are uploaded.
  ///
  /// In en, this message translates to:
  /// **'Leave upload?'**
  String get uploadLeaveTitle;

  /// Upload flow: message of the Leave upload? sheet shown by X when documents are uploaded.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{Your uploaded document will be removed if you leave.} other{Your uploaded documents will be removed if you leave.}}'**
  String uploadLeaveMessage(int count);

  /// Upload flow: the Leave upload? sheet shown by X when documents are uploaded.
  ///
  /// In en, this message translates to:
  /// **'Keep uploading'**
  String get uploadLeaveKeep;

  /// Upload flow: the Leave upload? sheet shown by X when documents are uploaded.
  ///
  /// In en, this message translates to:
  /// **'Remove & leave'**
  String get uploadLeaveRemove;

  /// Request detail: cancelling an uploaded document request.
  ///
  /// In en, this message translates to:
  /// **'Cancel this request?'**
  String get reqCancelPoolTitle;

  /// Request detail: cancelling an uploaded document request.
  ///
  /// In en, this message translates to:
  /// **'You can cancel it for the current notary and let other notaries review it, or cancel it completely.'**
  String get reqCancelPoolMessage;

  /// Request detail: cancelling an uploaded document request.
  ///
  /// In en, this message translates to:
  /// **'Keep request'**
  String get reqCancelKeepRequest;

  /// Request detail: cancelling an uploaded document request.
  ///
  /// In en, this message translates to:
  /// **'Cancel for current ENP'**
  String get reqCancelForCurrentEnp;

  /// Request detail: cancelling an uploaded document request.
  ///
  /// In en, this message translates to:
  /// **'Cancel completely'**
  String get reqCancelCompletely;

  /// Request detail: cancelling an uploaded document request.
  ///
  /// In en, this message translates to:
  /// **'Cancel request'**
  String get reqCancelRequest;

  /// Request detail: cancelling an uploaded document request.
  ///
  /// In en, this message translates to:
  /// **'Cancelled for the current notary. Your request is waiting for another notary.'**
  String get reqCancelReturnedToPool;

  /// Requests History: the title of the History page and the spoken label of the History button beside the search field.
  ///
  /// In en, this message translates to:
  /// **'History'**
  String get requestsHistory;

  /// Requests History: placeholder of the History search field.
  ///
  /// In en, this message translates to:
  /// **'Search history'**
  String get requestsHistorySearchHint;

  /// Requests History: the chip showing every finished request.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get requestsHistoryAll;

  /// Requests History: empty state when there is no finished request.
  ///
  /// In en, this message translates to:
  /// **'No finished requests yet.'**
  String get requestsHistoryEmpty;
}

class _AppL10nDelegate extends LocalizationsDelegate<AppL10n> {
  const _AppL10nDelegate();

  @override
  Future<AppL10n> load(Locale locale) {
    return SynchronousFuture<AppL10n>(lookupAppL10n(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppL10nDelegate old) => false;
}

AppL10n lookupAppL10n(Locale locale) {
  // Lookup logic when language+country codes are specified.
  switch (locale.languageCode) {
    case 'en':
      {
        switch (locale.countryCode) {
          case 'XA':
            return AppL10nEnXa();
        }
        break;
      }
  }

  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppL10nEn();
  }

  throw FlutterError(
    'AppL10n.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
