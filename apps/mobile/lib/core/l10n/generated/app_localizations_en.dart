// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppL10nEn extends AppL10n {
  AppL10nEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'NotarioPH';

  @override
  String get appTagline => 'Your electronic notarization guide';

  @override
  String get commonContinue => 'Continue';

  @override
  String get commonRefresh => 'Refresh';

  @override
  String get commonCancel => 'Cancel';

  @override
  String get commonBack => 'Back';

  @override
  String commonStepOf(int current, int total) {
    return 'Step $current of $total';
  }

  @override
  String routeNotFound(String location) {
    return 'Page not found: $location';
  }

  @override
  String get onbWelcomeHeadline => 'Get Your Document Notarized Online.';

  @override
  String get onbWelcomeBody =>
      'Connect with a Supreme Court–accredited Electronic Notary Public (ENP) through secure online or in-person electronic notarization, anywhere in the Philippines.';

  @override
  String get onbStepUploadTitle => 'Upload your document';

  @override
  String get onbStepVerifyTitle => 'Verify your identity';

  @override
  String get onbStepNotaryTitle => 'Meet with your notary';

  @override
  String get onbStepReceiveTitle => 'Receive your document';

  @override
  String get onbWelcomeAction => 'Get started';

  @override
  String get onbHowItWorksHeadline => 'How online notarization works';

  @override
  String get onbHowItWorksBody =>
      'A simple 4-step process to complete your notarization securely, wherever you are in the Philippines.';

  @override
  String get onbHowStepUploadLine =>
      'Choose a PDF, a Word document or a photo.';

  @override
  String get onbHowStepVerifyLine => 'A quick ID and face check.';

  @override
  String get onbHowStepNotaryLine => 'Join at your scheduled time.';

  @override
  String get onbHowStepReceiveLine => 'Download it safely online.';

  @override
  String get onbHowItWorksContinue => 'Continue';

  @override
  String get onbHowItWorksTitle => 'Let\'s make notarization simple.';

  @override
  String get onbHowItWorksSubtitle =>
      'Notarize your documents online in just a few simple steps.';

  @override
  String get onbHowItWorksStepUpload => 'Upload your document';

  @override
  String get onbHowItWorksStepVerify => 'Verify your identity';

  @override
  String get onbHowItWorksStepMeet => 'Meet with a notary';

  @override
  String get onbHowItWorksStepReceive => 'Receive your notarized document';

  @override
  String get onbIntentTitle => 'What would you like to do today?';

  @override
  String get onbIntentSubtitle => 'This helps us personalize your experience.';

  @override
  String get onbIntentNotarize => 'Notarize a document';

  @override
  String get onbIntentSign => 'Sign a document';

  @override
  String get onbIntentInvited => 'I was invited to sign';

  @override
  String get onbIntentExploring => 'I\'m just exploring';

  @override
  String get onbNameTitle => 'What\'s your name?';

  @override
  String get onbNameSubtitle => 'Let\'s start with the basics.';

  @override
  String get onbNameFirstLabel => 'First name';

  @override
  String get onbNameFirstHint => 'Enter your first name';

  @override
  String get onbNameLastLabel => 'Last name';

  @override
  String get onbNameLastHint => 'Enter your last name';

  @override
  String get onbEmailTitle => 'What\'s your email?';

  @override
  String get onbEmailSubtitle =>
      'We\'ll use your email to secure your account and send important updates.';

  @override
  String get onbPasswordLabel => 'Create a password';

  @override
  String get onbPasswordHint => 'Letters, a number and a symbol';

  @override
  String get onbPasswordRequired => 'Please choose a password.';

  @override
  String get onbPasswordRulesUnmet =>
      'That password does not meet every rule yet. The list below shows what is still needed.';

  @override
  String onbPasswordTooLong(int count) {
    return 'That password is too long. It can be at most $count characters.';
  }

  @override
  String get onbPasswordShow => 'Show password';

  @override
  String get onbPasswordHide => 'Hide password';

  @override
  String get onbEmailLabel => 'Email address';

  @override
  String get onbEmailHint => 'Enter your email address';

  @override
  String get onbVerifyEmailTitle => 'Let\'s verify your email';

  @override
  String onbVerifyEmailSentTo(String email) {
    return 'We sent a verification link to $email';
  }

  @override
  String get onbVerifyEmailInstruction =>
      'Open your email and tap Verify my email to continue.';

  @override
  String get onbVerifyEmailOpenAction => 'Open Email';

  @override
  String get onbVerifyEmailNotReceived => 'Didn\'t receive the email?';

  @override
  String get onbVerifyEmailResend => 'Resend email';

  @override
  String get onbVerifyEmailChange => 'Change email';

  @override
  String get onbConsentTitle => 'Let\'s verify your identity';

  @override
  String get onbConsentExplanation =>
      'Because notarization is a legal process, we need to confirm that you are really you.';

  @override
  String get onbConsentAssuranceSecure => 'Secure & private';

  @override
  String get onbConsentAssuranceQuick => 'Quick & easy';

  @override
  String get onbConsentAssuranceCompliant => 'Legally compliant';

  @override
  String get onbIdCaptureTitle => 'Capture your ID';

  @override
  String get onbIdCaptureInstruction => 'Place your ID inside the frame.';

  @override
  String get onbIdCaptureTipCorners => 'Make sure all corners are visible';

  @override
  String get onbIdCaptureTipGlare => 'Avoid glare and shadows';

  @override
  String get onbIdCaptureTipReadable => 'Make sure text is readable';

  @override
  String get onbLivenessTitle => 'Get ready to verify your face.';

  @override
  String get onbLivenessSubtitle =>
      'Look at the camera and follow the instructions.';

  @override
  String get onbLivenessPromptTurnRight =>
      'Great! Now turn your head slightly to the right.';

  @override
  String get onbSuccessTitle => 'You\'re all set';

  @override
  String get onbSuccessSubtitle =>
      'Your identity has been successfully verified.';

  @override
  String get onbSuccessNextSteps =>
      'You can now start notarizing or signing documents with NotarioPH.';

  @override
  String get onbSuccessAction => 'Go to NotarioPH';

  @override
  String get textSizeTitle => 'Text size';

  @override
  String get textSizeDescription =>
      'Choose the size that is easiest for you to read. It applies everywhere in the app.';

  @override
  String get textSizePreview => 'Your notarized document is ready to download.';

  @override
  String get textSizeStepNormal => 'Normal';

  @override
  String get textSizeStepLarge => 'Large';

  @override
  String get textSizeStepLarger => 'Larger';

  @override
  String get textSizeStepLargest => 'Largest';

  @override
  String get textSizeStepMaximum => 'Biggest';

  @override
  String textSizeStepSemantics(
    String label,
    int percent,
    int index,
    int total,
  ) {
    return '$label, $percent percent, $index of $total';
  }

  @override
  String get navHome => 'Home';

  @override
  String get navDocuments => 'Requests';

  @override
  String get navNotifications => 'Notifications';

  @override
  String navNotificationsUnread(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Notifications, $count unread',
      one: 'Notifications, 1 unread',
    );
    return '$_temp0';
  }

  @override
  String get navHelp => 'Help';

  @override
  String get supportTitle => 'Need help?';

  @override
  String get supportSubtitle => 'We\'re here for you!';

  @override
  String get supportBody =>
      'Our support team is ready to assist you at any step of the way.';

  @override
  String get supportChatTitle => 'Chat with us';

  @override
  String get supportChatSubtitle => 'We usually reply within minutes.';

  @override
  String get supportCallTitle => 'Call us';

  @override
  String supportCallNumber(String number) {
    return '$number';
  }

  @override
  String supportCallHours(String hours) {
    return '$hours';
  }

  @override
  String get supportOpenLabel => 'Get help';

  @override
  String get supportCloseLabel => 'Close help';

  @override
  String get supportCallUnavailable =>
      'Our phone line isn\'t set up in this version yet. Chat with us instead — we\'re here for you.';

  @override
  String get supportCallAndChatUnavailable =>
      'Our phone line isn\'t set up in this version yet. Once you\'re signed in, you can chat with our team.';

  @override
  String get supportCallbackTitle => 'Request a call back';

  @override
  String get supportCallbackBody =>
      'We\'re closed right now. Leave your number and we\'ll call you when we open.';

  @override
  String get supportProactiveTitle => 'Having trouble? Let us help.';

  @override
  String get supportProactiveDismiss => 'No thanks, I\'ll keep trying';

  @override
  String get supportOfflineNote =>
      'You\'re offline, but you can still call us.';

  @override
  String get securityNoticeTitle => 'Your data is safe with us.';

  @override
  String get securityNoticeBody =>
      'We use industry-standard security to protect your information and documents.';

  @override
  String get securityNoticeAction => 'Learn more about security';

  @override
  String get securityExplainerTitle => 'How we protect your data';

  @override
  String get securityExplainerUnavailable =>
      'The full details aren\'t in this version of the app yet. If you have a question about your data right now, we can answer it.';

  @override
  String securityExplainerVersion(String version) {
    return 'Version $version';
  }

  @override
  String get localeNameEnglish => 'English';

  @override
  String get shellOfflineTitle => 'No connection right now';

  @override
  String get shellOfflineBody => 'Don\'t worry — we saved your work.';

  @override
  String get shellRetryAction => 'Try again';

  @override
  String get shellDraftSafeTitle => 'Everything you typed is safe.';

  @override
  String get shellDraftSafeBody => 'We\'ll pick up right where you left off.';

  @override
  String get shellConnectionRequiredTitle =>
      'You\'ll need a connection for this';

  @override
  String get shellConnectionRequiredBody =>
      'This step needs to reach our service. We\'ll start it as soon as you\'re back online.';

  @override
  String get shellLoadingLabel => 'Just a moment';

  @override
  String get shellLoadingBody => 'We\'re getting this ready for you.';

  @override
  String shellSupportCode(String code) {
    return 'Support reference: $code';
  }

  @override
  String get shellErrorOfflineTitle => 'This needs a connection';

  @override
  String get shellErrorOfflineBody => 'Try again once you\'re back online.';

  @override
  String get shellErrorTimeoutTitle => 'That took longer than expected';

  @override
  String get shellErrorTimeoutBody =>
      'The connection is slow at the moment. Trying again usually works.';

  @override
  String get shellErrorServerTitle => 'Something went wrong on our side';

  @override
  String get shellErrorServerBody =>
      'This isn\'t anything you did. Please try again in a moment.';

  @override
  String get shellErrorSessionTitle => 'Please sign in again';

  @override
  String get shellErrorSessionBody =>
      'For your security, we signed you out after a while away. Your progress is saved.';

  @override
  String get shellErrorForbiddenTitle => 'This isn\'t available to you';

  @override
  String get shellErrorForbiddenBody =>
      'Your account doesn\'t have access to this. Our team can tell you why.';

  @override
  String get shellErrorNotFoundTitle => 'We couldn\'t find that';

  @override
  String get shellErrorNotFoundBody =>
      'It may have been moved or removed. Going back should help.';

  @override
  String get shellErrorConflictTitle =>
      'This looks like it already went through';

  @override
  String get shellErrorConflictBody =>
      'We didn\'t send it twice. Please check before trying again.';

  @override
  String get shellErrorValidationTitle => 'Some details need another look';

  @override
  String get shellErrorValidationBody => 'We\'ve marked the ones to check.';

  @override
  String get shellErrorUnknownTitle => 'Something unexpected happened';

  @override
  String get shellErrorNotReadyTitle => 'This isn\'t ready just yet';

  @override
  String get shellErrorNotReadyBody =>
      'It\'s still being prepared. Try again in a few moments.';

  @override
  String get shellErrorUnknownBody =>
      'We\'re not sure what went wrong. Our team can help you from here.';

  @override
  String get shellTimeoutWarningTitle => 'Do you need more time?';

  @override
  String get shellTimeoutWarningBody =>
      'We\'ll close this shortly to keep your details secure. Everything you\'ve entered is saved either way.';

  @override
  String get shellTimeoutExtendAction => 'I need more time';

  @override
  String get shellTimeoutContinueAction => 'I\'m still here';

  @override
  String get shellTimeoutExpiredTitle => 'We closed this to keep it secure';

  @override
  String get shellTimeoutExpiredBody =>
      'Everything you entered is still here. Pick up where you left off.';

  @override
  String get shellOfflineIndicatorSemantics =>
      'You are offline. Your work is saved.';

  @override
  String get onbHaveAccountPrompt => 'Already have an account?';

  @override
  String get onbWelcomeSignInAction => 'Sign in';

  @override
  String get onbStepWelcome => 'Welcome';

  @override
  String get onbHowItWorksIntro => 'A few quick steps and you\'re on your way.';

  @override
  String get onbHowStepUploadTitle => 'Upload';

  @override
  String get onbHowStepUploadDetail => 'your document';

  @override
  String get onbHowStepVerifyTitle => 'Verify';

  @override
  String get onbHowStepVerifyDetail => 'your identity';

  @override
  String get onbHowStepNotaryTitle => 'Meet with';

  @override
  String get onbHowStepNotaryDetail => 'a notary';

  @override
  String get onbHowStepReceiveTitle => 'Receive your';

  @override
  String get onbHowStepReceiveDetail => 'notarized document';

  @override
  String get onbHowItWorksStepsLabel => 'How notarizing works, in four steps';

  @override
  String get onbContinueAction => 'Continue';

  @override
  String get onbHowItWorksAction => 'Get started';

  @override
  String get onbStepHowItWorks => 'How it works';

  @override
  String get onbChooseOptionTitle => 'What would you like to do today?';

  @override
  String get onbChooseOptionHeadline => 'Choose an option.';

  @override
  String get onbChooseOptionBody =>
      'Tell us what you need today so we can guide you to the right next step.';

  @override
  String get onbIntentNotarizeDetail =>
      'Start a new online notarization request.';

  @override
  String get onbIntentSignDetail => 'Sign a document that is ready for you.';

  @override
  String get onbIntentInvitedDetail => 'Open a signing invitation sent to you.';

  @override
  String get onbIntentExploreDetail => 'Look around first. No ID needed yet.';

  @override
  String get onbChooseOptionContinue => 'Continue';

  @override
  String get onbChooseOptionNoChoiceYet =>
      'Choose an option above to continue.';

  @override
  String get onbChooseOptionIntro =>
      'This helps us personalize your experience.';

  @override
  String get onbIntentExplore => 'I\'m just exploring';

  @override
  String get onbChooseOptionListLabel =>
      'What would you like to do? Three options';

  @override
  String onbIntentSelected(String option) {
    return '$option selected';
  }

  @override
  String get onbStepChooseOption => 'Choose an option';

  @override
  String get onbUseGoogleAction => 'Sign in with Google';

  @override
  String get onbUseGoogleHint =>
      'We\'ll use your Google name and email, so you can skip these steps.';

  @override
  String get onbYourNameTitle => 'What\'s your name?';

  @override
  String get onbCreateAccountEyebrow => 'Create your account';

  @override
  String get onbYourNameHeadline => 'Your name.';

  @override
  String get onbYourNameBody =>
      'We\'ll use your name for your NotarioPH account and to personalize your experience.';

  @override
  String onbAccountPhase(int current, int total) {
    return 'Step $current of $total';
  }

  @override
  String onbAccountPhaseSpoken(int current, int total) {
    return 'Step $current of $total, creating your account';
  }

  @override
  String reqStepSpoken(int current, int total, String name) {
    return 'Step $current of $total, $name';
  }

  @override
  String get onbYourNameReady => 'Required fields completed';

  @override
  String get onbYourNameIntro => 'Let\'s start with the basics.';

  @override
  String get onbFirstNameLabel => 'First name';

  @override
  String get onbFirstNameHint => 'Enter your first name';

  @override
  String get onbMiddleNameLabel => 'Middle name (optional)';

  @override
  String get onbMiddleNameHint => 'e.g. Santos';

  @override
  String get onbLastNameLabel => 'Last name';

  @override
  String get onbLastNameHint => 'Enter your last name';

  @override
  String get onbNameLegalNote =>
      'Use the name exactly as it appears on your government-issued ID. It will appear on your notarial record.';

  @override
  String get onbNameErrorEmptyFirst =>
      'Please enter your first name. We need it to match your ID later.';

  @override
  String get onbNameErrorEmptyLast =>
      'Please enter your last name. We need it to match your ID later.';

  @override
  String get onbNameErrorCharacters =>
      'Names can use letters, spaces, hyphens and apostrophes. Please remove anything else.';

  @override
  String get onbNameErrorTooLong =>
      'That name is longer than we can store. Please shorten it.';

  @override
  String get onbStepYourName => 'Your name';

  @override
  String get onbYourEmailTitle => 'What\'s your email?';

  @override
  String get onbYourEmailHeadline => 'Your email.';

  @override
  String get onbYourEmailBody =>
      'We\'ll use your email for account access and important updates. Create a secure password to keep your account safe.';

  @override
  String get onbConfirmPasswordLabel => 'Confirm password';

  @override
  String get onbConfirmPasswordHint => 'Type your password again';

  @override
  String get onbPasswordMismatch =>
      'Those two passwords are different. Please check both.';

  @override
  String onbPasswordRuleMetSpoken(String rule) {
    return 'Done: $rule';
  }

  @override
  String onbPasswordRuleUnmetSpoken(String rule) {
    return 'Still needed: $rule';
  }

  @override
  String get onbPasswordRulesTitle => 'Your password must have:';

  @override
  String onbPasswordRuleLength(int count) {
    return 'At least $count characters';
  }

  @override
  String get onbPasswordRuleNumber => 'At least one number';

  @override
  String get onbPasswordRuleSymbol => 'At least one symbol (e.g. ! @ # \$)';

  @override
  String get onbPasswordRuleUppercase => 'One uppercase letter';

  @override
  String get onbPasswordRuleLowercase => 'One lowercase letter';

  @override
  String get onbPasswordRuleMatch => 'The same in both boxes';

  @override
  String get onbAccountValidTitle => 'Your account details are valid!';

  @override
  String get onbAccountValidBody => 'You\'re all set to continue.';

  @override
  String get onbYourEmailIntro =>
      'We\'ll use your email to secure your account and send important updates.';

  @override
  String get onbEmailErrorEmpty =>
      'Please enter your email address. We\'ll send your verification message there.';

  @override
  String get onbEmailErrorIncomplete =>
      'That email address doesn\'t look complete. It should look like juan@email.com.';

  @override
  String get onbEmailAlreadyRegisteredTitle => 'You already have an account';

  @override
  String get onbEmailAlreadyRegisteredBody =>
      'This email is already registered. Sign in instead and we\'ll pick up where you left off.';

  @override
  String get onbEmailSignInInstead => 'Sign in instead';

  @override
  String get onbStepYourEmail => 'Your email';

  @override
  String get onbVerifySentTo => 'We sent a verification code to';

  @override
  String get onbVerifyInstruction =>
      'Open your email and enter the 6-digit code to continue.';

  @override
  String get onbVerifySpamReminder =>
      'Can\'t find it? Have a look in your spam or junk folder.';

  @override
  String get onbVerifyCodeLabel => '6-digit code';

  @override
  String get onbVerifyCodeHint => 'Enter the code';

  @override
  String get onbVerifyOpenEmail => 'Open Email';

  @override
  String get onbVerifySubmitCode => 'Verify my email';

  @override
  String get onbVerifyNotReceived => 'Didn\'t receive the email?';

  @override
  String get onbVerifyResend => 'Resend email';

  @override
  String onbVerifyResendWait(String countdown) {
    return 'You can ask for a new code in $countdown.';
  }

  @override
  String onbVerifyResendIn(int seconds) {
    return 'Resend email in ${seconds}s';
  }

  @override
  String get onbVerifyHeadline => 'Verify your email.';

  @override
  String onbVerifySentToEmail(String email) {
    return 'We\'ve sent a verification email to $email.';
  }

  @override
  String get onbVerifyCodeInstruction =>
      'Enter the 6-digit code from the email to confirm your email address.';

  @override
  String get onbVerifyOpenAppTitle => 'Open your email app';

  @override
  String get onbVerifyOpenAppDetail =>
      'Tap Open Email below to find the verification message.';

  @override
  String get onbVerifyContinue => 'Continue';

  @override
  String get onbVerifyCodeIncomplete => 'Enter all 6 digits to continue.';

  @override
  String get onbVerifyChangeEmail => 'Change email';

  @override
  String get onbVerifyExpiredTitle => 'That code has expired';

  @override
  String get onbVerifyExpiredBody =>
      'Codes last a few minutes for your security. We can send you a new one now.';

  @override
  String get onbVerifySendNewCode => 'Send me a new code';

  @override
  String get onbVerifyCodeWrong =>
      'That code didn\'t match. Please check it and try again, or ask for a new one.';

  @override
  String get onbVerifyCodeMalformed =>
      'The code is 6 digits. Please enter all of them.';

  @override
  String get onbVerifyResendAnnouncement => 'A new code is on its way.';

  @override
  String get onbStepVerifyEmail => 'Verify email';

  @override
  String get onbIdentityIntroTitle => 'Let\'s verify your identity';

  @override
  String get onbAssuranceSecure => 'Secure & private';

  @override
  String get onbAssuranceQuick => 'Quick & easy';

  @override
  String get onbAssuranceCompliant => 'Legally compliant';

  @override
  String get onbAssuranceListLabel => 'What this means for you';

  @override
  String get onbIdentityEyebrow => 'Almost there';

  @override
  String get onbIdentityHeadline => 'Verify your identity.';

  @override
  String get onbIdentityBody =>
      'Identity verification keeps your notarization secure and legally compliant. It helps us confirm you are you, protects against fraud, and meets regulatory requirements in the Philippines.';

  @override
  String get onbAcceptedIdsSubtitle =>
      'You may use any of the following valid and unexpired IDs:';

  @override
  String get onbProtectionHeading => 'Your information is protected';

  @override
  String get onbProtectionEncryptedTitle => 'Secure & encrypted';

  @override
  String get onbProtectionEncryptedDetail =>
      'Your data is protected with industry-standard encryption and stored securely.';

  @override
  String get onbProtectionPurposeTitle => 'Used only for verification';

  @override
  String get onbProtectionPurposeDetail =>
      'Your information is used solely to verify your identity and will not be used for other purposes.';

  @override
  String get onbProtectionSafeguardsTitle =>
      'Reviewed under privacy safeguards';

  @override
  String get onbProtectionSafeguardsDetail =>
      'Handled by licensed notaries and in compliance with applicable data privacy laws in the Philippines.';

  @override
  String get onbWhatNextHeading => 'What happens next?';

  @override
  String get onbWhatNextCaptureTitle => 'Capture your ID';

  @override
  String get onbWhatNextCaptureDetail => 'Take a clear photo of your valid ID.';

  @override
  String get onbWhatNextLivenessTitle => 'Take a liveness check';

  @override
  String get onbWhatNextLivenessDetail =>
      'A quick selfie to confirm you\'re a real person.';

  @override
  String get onbWhatNextReviewTitle => 'Finish review';

  @override
  String get onbWhatNextReviewDetail =>
      'We\'ll verify your information and notify you shortly.';

  @override
  String get onbAcceptedIdsHeading => 'Supported Government IDs';

  @override
  String get onbAcceptedIdsUnavailable =>
      'We\'ll show the full list of accepted IDs here. In the meantime, our team can tell you whether yours will work.';

  @override
  String get onbAcceptedIdDriversLicense => 'Driver\'s License';

  @override
  String get onbAcceptedIdPassport => 'Passport';

  @override
  String get onbAcceptedIdPhilsys => 'PhilSys ID (National ID)';

  @override
  String get onbAcceptedIdUmid => 'UMID';

  @override
  String get onbAcceptedIdTin => 'TIN ID';

  @override
  String get onbAcceptedIdEphil => 'ePhil ID';

  @override
  String get onbAcceptedIdPhilhealth => 'PhilHealth ID';

  @override
  String get onbAcceptedIdPostal => 'Postal ID';

  @override
  String get onbAcceptedIdSss => 'SSS ID';

  @override
  String get onbAcceptedIdNbi => 'NBI Clearance';

  @override
  String get onbConsentLabel =>
      'I agree to NotarioPH verifying my identity using my government ID and a photo of my face.';

  @override
  String get onbConsentRequired =>
      'Please agree above so we can verify your identity.';

  @override
  String get onbConsentVersionUnavailable => 'Privacy Notice version pending';

  @override
  String get onbCameraPrePermissionTitle => 'Next, we\'ll need your camera';

  @override
  String get onbCameraPrePermissionBody =>
      'Your phone will ask for permission. For this check, the camera takes a photo of your ID and a short video of your face.';

  @override
  String get onbCameraPrePermissionAction => 'Continue';

  @override
  String get onbCameraDeniedTitle => 'We can\'t verify without the camera';

  @override
  String get onbCameraDeniedBody =>
      'Identity verification needs a photo of your ID and of you. You can turn the camera on in Settings, or talk to us and we\'ll find another way.';

  @override
  String get onbCameraOpenSettings => 'Open Settings';

  @override
  String get onbStepIdentityIntro => 'Identity intro';

  @override
  String get onbIdCaptureIntro =>
      'Place the front of your ID inside the frame.';

  @override
  String get onbIdCaptureBackIntro =>
      'Place the back of your ID inside the frame.';

  @override
  String get onbIdCaptureBackTitle => 'Now the back of your ID';

  @override
  String get onbIdTipCorners => 'Full ID visible';

  @override
  String get onbIdTipCornersDetail =>
      'Make sure all corners are inside the frame.';

  @override
  String get onbIdTipGlare => 'Avoid glare and shadows';

  @override
  String get onbIdTipGlareDetail => 'Use good lighting for a clear photo.';

  @override
  String get onbIdTipReadable => 'Text must be readable';

  @override
  String get onbIdTipReadableDetail =>
      'Ensure the details are clear and in focus.';

  @override
  String get onbIdFlash => 'Flash';

  @override
  String get onbIdSampleLabel =>
      'Example: a government ID placed inside the capture frame';

  @override
  String get onbIdTipsLabel => 'Tips for a good photo';

  @override
  String get onbIdTakePhoto => 'Take photo';

  @override
  String get onbIdChooseFromGallery => 'Upload from gallery';

  @override
  String get onbIdReviewTitle => 'Does this look right?';

  @override
  String get onbIdRetake => 'Retake';

  @override
  String get onbIdUsePhoto => 'Use this photo';

  @override
  String get onbIdRejectBlurry =>
      'The photo was a bit blurry. Let\'s take it again — hold the phone steady and tap the button once.';

  @override
  String get onbIdRejectGlare =>
      'There\'s a reflection across your ID. Let\'s take it again — tilt the card slightly away from the light.';

  @override
  String get onbIdRejectCorners =>
      'A corner was outside the frame. Let\'s take it again — move the phone back a little so the whole card fits.';

  @override
  String get onbIdRejectTooDark =>
      'It was too dark to read. Let\'s take it again — move somewhere brighter.';

  @override
  String get onbIdRejectWrongDocument =>
      'That doesn\'t look like a government ID. Let\'s try again with one from the accepted list.';

  @override
  String get onbIdRejectUnclear =>
      'That one didn\'t come through. Let\'s take it again in good light.';

  @override
  String get onbIdNeedsReviewTitle => 'We\'re checking your ID';

  @override
  String get onbIdNeedsReviewBody =>
      'Someone from our team is taking a look. We\'ll let you know as soon as it\'s done — you don\'t need to wait here.';

  @override
  String get onbIdCameraBlockedTitle => 'We can\'t open the camera';

  @override
  String get onbIdCameraBlockedBody =>
      'The ID check needs your camera. Check that camera access is allowed for NotarioPH in your device settings, then try again.';

  @override
  String get onbIdUnavailableTitle => 'We can\'t open the ID check yet';

  @override
  String get onbIdUnavailableBody =>
      'This part of verification isn\'t ready on this version of the app. Our team can tell you what to do next.';

  @override
  String get onbStepIdVerification => 'ID verification';

  @override
  String get onbLivenessIntro =>
      'We\'ll check that you\'re a real person to keep your documents and identity safe.';

  @override
  String get onbLivenessEyebrow => 'Liveness check';

  @override
  String get onbLivenessPrepCentreTitle => 'Center your face';

  @override
  String get onbLivenessPrepCentreDetail =>
      'Position your face within the frame.';

  @override
  String get onbLivenessPrepCameraTitle => 'Look at the camera';

  @override
  String get onbLivenessPrepCameraDetail =>
      'Keep a neutral, natural expression.';

  @override
  String get onbLivenessPrepTurnTitle => 'Turn your head when prompted';

  @override
  String get onbLivenessPrepTurnDetail =>
      'We\'ll ask you to look left and right.';

  @override
  String get onbLivenessDurationTitle => 'This only takes a few seconds.';

  @override
  String get onbLivenessDurationBody =>
      'It helps us prevent fraud and keep your notarization secure.';

  @override
  String get onbLivenessStepCentre => 'Look straight at the camera.';

  @override
  String get onbLivenessStepTurnRight =>
      'Great! Now turn your head slightly to the right.';

  @override
  String get onbLivenessStepTurnLeft =>
      'Nearly done. Now turn your head slightly to the left.';

  @override
  String onbLivenessProgress(int current, int total) {
    return 'Step $current of $total';
  }

  @override
  String get onbLivenessReadyTitle => 'Get comfortable';

  @override
  String get onbLivenessReadyBody =>
      'Hold your phone at eye level. We\'ll start in a moment — there\'s no rush.';

  @override
  String onbLivenessCountdown(int seconds) {
    return 'Starting in $seconds';
  }

  @override
  String get onbLivenessStart => 'I\'m ready';

  @override
  String get onbLivenessFailFaceNotFound =>
      'We lost sight of your face. Let\'s try again — hold the phone at eye level.';

  @override
  String get onbLivenessFailTooFast =>
      'That was a little quick for us. Let\'s try again — move slowly.';

  @override
  String get onbLivenessFailTooDark =>
      'It was too dark to see clearly. Let\'s try again somewhere brighter.';

  @override
  String get onbLivenessFailUnclear =>
      'That check didn\'t complete. Let\'s try again in good light.';

  @override
  String get onbLivenessAssistedTitle => 'We can do this with you instead';

  @override
  String get onbLivenessAssistedBody =>
      'Takes a few minutes and works the same way.';

  @override
  String get onbLivenessAssistedAction => 'I need human assistance';

  @override
  String get onbLivenessAssistedRequested =>
      'We\'ve asked our team to help. They\'ll be in touch shortly, and you don\'t need to wait here.';

  @override
  String get onbStepLiveness => 'Liveness check';

  @override
  String get onbSuccessActionNotarize => 'Start my notarization';

  @override
  String get onbSuccessActionSign => 'Start signing my document';

  @override
  String get onbSuccessActionInvited => 'Open my invitation';

  @override
  String get onbSuccessActionExplore => 'Take a look around';

  @override
  String get onbPendingTitle => 'We\'re checking your details';

  @override
  String get onbPendingBody =>
      'Someone from our team is reviewing your ID. We\'ll notify you as soon as it\'s done — you don\'t need to stay on this screen.';

  @override
  String onbPendingWindow(String window) {
    return 'Most reviews finish within $window.';
  }

  @override
  String get onbStepCompleted => 'Completed';

  @override
  String get mfaTitle => 'Verify it\'s you.';

  @override
  String mfaSentTo(String email) {
    return 'We sent a 6-digit code to $email.';
  }

  @override
  String get mfaSentToUnknown =>
      'We sent a 6-digit code to your email address.';

  @override
  String get mfaCodeFieldLabel => '6-digit code';

  @override
  String mfaResendIn(String countdown) {
    return 'Didn\'t get it? Resend in $countdown';
  }

  @override
  String get mfaResendNow => 'Didn\'t get it? Send a new code';

  @override
  String get mfaResendAnnouncement => 'A new code is on its way.';

  @override
  String get mfaVerifyAction => 'Verify';

  @override
  String get mfaTryAnotherMethod => 'Try another method';

  @override
  String mfaCodeExpiresIn(String countdown) {
    return 'Code expires in $countdown';
  }

  @override
  String get mfaProtectedTitle => 'Your account is protected';

  @override
  String get mfaProtectedDetail =>
      'We use multi-factor authentication to keep your information secure.';

  @override
  String get mfaErrorWrongCodeTitle => 'That code isn\'t working.';

  @override
  String get mfaErrorWrongCode =>
      'That code doesn\'t match. Check the six digits in your email and enter them again.';

  @override
  String get mfaErrorExpired =>
      'That code has expired. Codes last 5 minutes — send a new one and we\'ll email it straight away.';

  @override
  String get mfaErrorNoChallenge =>
      'We don\'t have a code waiting for you. Send a new one to continue.';

  @override
  String get mfaCodeIncomplete => 'Please enter all 6 digits.';

  @override
  String get mfaSubmitting => 'Checking your code';

  @override
  String get mfaUnavailableTitle => 'We can\'t check your code yet';

  @override
  String get mfaUnavailableBody =>
      'Signing in on this app isn\'t finished yet, so we can\'t send or check codes here. Get help and we\'ll sort it out with you.';

  @override
  String get signInTitle => 'Welcome back.';

  @override
  String get signInSubtitle => 'Sign in to continue with NotarioPH.';

  @override
  String get signInAction => 'Sign in';

  @override
  String get signInForgotPassword => 'Forgot password?';

  @override
  String get signInPasswordLabel => 'Password';

  @override
  String get signInPasswordRequired => 'Please enter your password.';

  @override
  String signInPasswordTooShort(int count) {
    return 'Passwords are at least $count characters.';
  }

  @override
  String get signInSuccessTitle => 'Welcome back!';

  @override
  String get signInSuccessBody => 'You have signed in successfully.';

  @override
  String get signInNoAccountPrompt => 'New here?';

  @override
  String get signInCreateAccountAction => 'Create an account';

  @override
  String get signInOrDivider => 'or';

  @override
  String get signInWithGoogle => 'Sign in with Google';

  @override
  String get signInWithGoogleUnavailable =>
      'We couldn\'t sign you in with Google just then. Please try again, or use your email.';

  @override
  String get signInWithApple => 'Sign in with Apple';

  @override
  String get signInWithAppleUnavailable =>
      'We couldn\'t sign you in with Apple just then. Please try again, or use your email.';

  @override
  String get signInThrottledTitle => 'Too many attempts';

  @override
  String get signInThrottledBody =>
      'For your security we\'ve paused sign-in for a moment. Wait a minute and try again.';

  @override
  String get signInWrongCredentialsTitle => 'That didn\'t match';

  @override
  String get signInWrongCredentialsBody =>
      'That email and password don\'t match an account. Check them and try again, or reset your password.';

  @override
  String get signInCodeNeedsEmailTitle => 'Check your email address';

  @override
  String get signInWithCodeEntry => 'Email me a sign-in code';

  @override
  String get recoveryEntry => 'Can\'t get in?';

  @override
  String get recoveryTitle => 'Recover your account';

  @override
  String get recoveryIntro =>
      'Regain access to your NotarioPH account through any of the available recovery methods.';

  @override
  String get recoveryEmailTitle => 'Reset password by email';

  @override
  String get recoveryEmailSubtitle =>
      'We\'ll send a secure link to your registered email address.';

  @override
  String get recoveryCallTitle => 'Call us and we\'ll help';

  @override
  String recoveryCallSubtitle(String hotline, String hours) {
    return '$hotline · $hours';
  }

  @override
  String get recoveryCallUnavailable =>
      'Our phone line isn\'t set up in the app yet';

  @override
  String get recoveryChatTitle => 'Chat with support';

  @override
  String get recoveryChatSubtitle => 'We usually reply within minutes';

  @override
  String get recoveryChatUnavailable =>
      'Chat isn\'t switched on in the app yet';

  @override
  String get recoveryRecommended => 'Recommended';

  @override
  String get recoveryNoAccessTitle =>
      'No longer have access to your usual recovery method?';

  @override
  String get recoveryNoAccessDetail =>
      'You can contact our support team for further assistance and account verification.';

  @override
  String get recoveryUnavailableHint =>
      'Use one of the other options above and we\'ll help you from there.';

  @override
  String get recoveryEmailPromptTitle => 'Reset your password';

  @override
  String get recoveryEmailPromptBody =>
      'Enter your email address and we\'ll send you a password reset link if it\'s associated with a NotarioPH account.';

  @override
  String get recoveryEmailFieldLabel => 'Email address';

  @override
  String get recoveryEmailAction => 'Send reset link';

  @override
  String get recoveryEmailSending => 'Sending your link';

  @override
  String get recoverySignOutWarning =>
      'Setting a new password signs you out on your other devices. You\'ll just sign in again there.';

  @override
  String get recoverySentTitle => 'Check your email';

  @override
  String recoverySentBody(String email) {
    return 'If $email has a NotarioPH account, a link is on its way. It works for the next hour.';
  }

  @override
  String get recoverySentNotArrived => 'Nothing arrived?';

  @override
  String get recoverySentResend => 'Send it again';

  @override
  String get recoverySentOtherWays => 'Try another way in';

  @override
  String get recoveryErrorThrottled =>
      'We\'ve just sent one. Give it a minute, then check your email — including your spam folder.';

  @override
  String get recoveryErrorFailed =>
      'We couldn\'t send the link just now. Try again, or use one of the other ways in.';

  @override
  String get recoveryPrivacyNotice =>
      'For your security, we don\'t reveal whether an account exists with this email address.';

  @override
  String get recoveryAnotherMethod => 'I need another recovery method';

  @override
  String get recoveryEmailInvalid =>
      'That doesn\'t look like an email address. It should look like juan@example.com.';

  @override
  String get navSelectedSuffix => 'selected';

  @override
  String homeGreetingMorning(String name) {
    return 'Good morning, $name!';
  }

  @override
  String homeGreetingAfternoon(String name) {
    return 'Good afternoon, $name!';
  }

  @override
  String homeGreetingEvening(String name) {
    return 'Good evening, $name!';
  }

  @override
  String get homeGreetingNoName => 'Welcome back!';

  @override
  String get homeGreetingSubtitle =>
      'Need something notarized, or a lawyer\'s advice? We\'re here to make it simple.';

  @override
  String get homePrimaryTitle => 'What do you need?';

  @override
  String get homePrimaryAction => 'Get started';

  @override
  String get homeDocumentsTitle => 'Your notarizations';

  @override
  String get homeDocumentsSeeAll => 'View all';

  @override
  String get homePrimaryBody =>
      'Get a document notarized, or talk to a lawyer on video, anywhere in the Philippines.';

  @override
  String get homeSectionInProgress => 'In Progress';

  @override
  String get homeSectionCompleted => 'Completed';

  @override
  String get homeFirstTitle => 'Start your first request.';

  @override
  String get homeFirstBody =>
      'Get a document notarized or talk to a lawyer on video. Verify your identity once, and everything happens in one place.';

  @override
  String get homeAssuranceSafeTitle => 'Safe and secure';

  @override
  String get homeAssuranceSafeDetail => 'Your information is protected.';

  @override
  String get homeAssuranceFastTitle => 'Fast and convenient';

  @override
  String get homeAssuranceFastDetail => 'Everything happens online.';

  @override
  String get homeEmptyDocumentsTitle => 'You don\'t have any requests yet.';

  @override
  String get homeEmptyDocumentsBody =>
      'Your notarizations and consultations will appear here, with their progress in plain words.';

  @override
  String get verifyNeededTitle => 'We need to check who you are first';

  @override
  String get verifyNeededBody =>
      'Notarization is a legal process, so we have to confirm your identity before you can start. It takes a few minutes and you\'ll come straight back here afterwards.';

  @override
  String get verifyNeededAction => 'Verify my identity';

  @override
  String get verifyNeededLater => 'Not right now';

  @override
  String get identityReviewTitle => 'We\'re checking your ID';

  @override
  String get identityReviewBody =>
      'Someone from our team is looking at it. We\'ll send you a notification when it\'s done, and you can check again here any time.';

  @override
  String get identityReviewCheckAgain => 'Check again';

  @override
  String get identityReviewChecking => 'Checking…';

  @override
  String get identityReviewStill =>
      'Still being checked. We\'ll notify you when it\'s done.';

  @override
  String get livenessDailyTitle => 'Today\'s liveness';

  @override
  String get livenessDailyBody =>
      'A quick selfie, once per day. Every meeting you join today uses that one check.';

  @override
  String get livenessDailyBadgeRequired => 'Required';

  @override
  String get livenessDailyBadgeComplete => 'Complete';

  @override
  String get livenessDailyBadgeChecking => 'Checking…';

  @override
  String get livenessDailyDone => 'You\'re verified for today.';

  @override
  String livenessDailyDoneOn(Object date) {
    return 'You\'re verified for $date.';
  }

  @override
  String get livenessDailyStart => 'Start today\'s check';

  @override
  String get livenessDailyStarting => 'Starting…';

  @override
  String get livenessDailyRefused =>
      'Today\'s check didn\'t pass. Try again somewhere brighter, with your face fully in frame.';

  @override
  String get livenessDailyPassed => 'Today\'s check is complete.';

  @override
  String get livenessDailyNeedsIdentity =>
      'Verify your identity first, then take today\'s check.';

  @override
  String get livenessPromptEyebrow => 'Daily liveness';

  @override
  String get livenessPromptTitle => 'Complete today\'s liveness check';

  @override
  String get livenessPromptBody =>
      'Notaries and principals take a quick selfie once per day. You won\'t be able to join a meeting until today\'s check passes.';

  @override
  String get livenessPromptLater => 'Remind me later';

  @override
  String get livenessPromptLaterNote =>
      'This hides the reminder for 24 hours. Joining a meeting still needs today\'s check.';

  @override
  String get livenessPromptOpenSettings => 'Open Settings';

  @override
  String get statusInProgress => 'In Progress';

  @override
  String get statusCompleted => 'Completed';

  @override
  String get statusWaitingForNotary => 'Waiting for notary';

  @override
  String get docAddTitle => 'Add document';

  @override
  String get docAddIntro =>
      'Choose how you\'d like to provide your document. Make sure it\'s clear, complete, and easy to read.';

  @override
  String get docSourcePhotosTitle => 'Take a photo';

  @override
  String get docSourcePhotosSubtitle => 'We\'ll guide you page by page';

  @override
  String get docSourceFileTitle => 'Choose from files';

  @override
  String get docSourceFileSubtitle => 'On this phone, Drive or iCloud';

  @override
  String get docSourceFileSubtitleAndroid => 'On this phone or Google Drive';

  @override
  String get docFactsFormatsTitle => 'Supported formats';

  @override
  String get docFactsFormatsDetail =>
      'PDF, Office documents (Word, Excel, PowerPoint, OpenDocument, RTF, text), and photos.';

  @override
  String get docFactsSizeTitle => 'Maximum file size';

  @override
  String docFactsSizeDetail(String limit) {
    return 'Up to $limit per document.';
  }

  @override
  String get docFactsClearTitle => 'Make sure it\'s clear';

  @override
  String get docFactsClearDetail =>
      'The document should be complete, in focus, and all information should be visible and readable.';

  @override
  String get docFactsSafetyTitle => 'Checked before your notary sees it';

  @override
  String get docFactsSafetyTitleConsultation =>
      'Checked before your lawyer sees it';

  @override
  String get docFactsSafetyDetail =>
      'We check every file for safety before your notary sees it.';

  @override
  String get docFactsSafetyDetailConsultation =>
      'We check every file for safety before your lawyer sees it.';

  @override
  String get docLimitsTypesOnly =>
      'You can add a PDF, an Office document (Word, Excel, PowerPoint and others), or photos. We\'ll check every file for safety before your notary sees it.';

  @override
  String docLimitsWithSize(String limit) {
    return 'You can add a PDF, an Office document (Word, Excel, PowerPoint and others), or photos, up to $limit. We\'ll check every file for safety before your notary sees it.';
  }

  @override
  String get helpTopicAddDocumentTitle => 'Adding your document';

  @override
  String get helpTopicAddDocumentBody =>
      'You can photograph paper pages one at a time, choose a file already on this phone, or pick one from Google Drive or iCloud. We accept PDFs, Office documents (Word, Excel, PowerPoint and others) and photos. If a page comes out blurry you can retake just that page — you won\'t have to start again.';

  @override
  String get docSourceUnavailable =>
      'We couldn\'t open that just now. Try one of the other ways to add your document.';

  @override
  String get docPickerNoAnswer =>
      'The file chooser closed without giving us anything. Tap to try again.';

  @override
  String get docRejectUnsupported =>
      'We can\'t use that kind of file. Try a PDF, an Office document (Word, Excel, PowerPoint and others), or a photo instead.';

  @override
  String docRejectTooLarge(String limit) {
    return 'That file is bigger than $limit. Try photographing the pages instead — we\'ll keep them small for you.';
  }

  @override
  String get docRejectLegacyWord =>
      'That\'s an older Word file (.doc). Open it in Word and choose Save As, then pick Word Document (.docx) or PDF — either will work.';

  @override
  String get docRejectEmpty =>
      'That file seems to be empty. Open it to check it saved properly, then try again.';

  @override
  String get docCaptureTitle => 'Review captured pages';

  @override
  String get docCaptureEyebrow => 'Upload document';

  @override
  String get docCaptureSubtitle =>
      'Make sure the pages are in the correct order and all information is clear and readable.';

  @override
  String get docCaptureAddAnother => 'Add another page';

  @override
  String get docCaptureAddAnotherDetail => 'Capture more pages if needed.';

  @override
  String get docCaptureConfirm =>
      'Please confirm the pages are in the correct order and all details are clear and readable.';

  @override
  String docCapturePageCount(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString pages',
      one: '1 page',
      zero: 'No pages yet',
    );
    return '$_temp0';
  }

  @override
  String get docCaptureAddPage => 'Take a photo';

  @override
  String get docCaptureRetake => 'Retake';

  @override
  String get reqDocumentsTitle => 'Your documents';

  @override
  String get reqDocumentAddAnother => 'Add another document';

  @override
  String get reqDocumentChange => 'Change';

  @override
  String get reqDocumentRename => 'Rename';

  @override
  String get reqDocumentRenamePrompt => 'Name this document';

  @override
  String get reqDocumentMoveUp => 'Move up';

  @override
  String get reqDocumentMoveDown => 'Move down';

  @override
  String get reqDocumentRemove => 'Remove document';

  @override
  String reqDocumentRemoved(String title) {
    return '$title removed';
  }

  @override
  String reqDocumentLimitReached(int max) {
    return 'This request already carries $max files, the most one request can hold.';
  }

  @override
  String get reqDocumentRenameSave => 'Save';

  @override
  String get reqReviewDocuments => 'Documents';

  @override
  String reqReviewFeeBooks(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other:
          'This books $countString documents, and your notary sets a fee for each. You\'ll see each fee and the total before you pay.',
    );
    return '$_temp0';
  }

  @override
  String reqReviewDocumentFiles(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString files, each booked separately',
    );
    return '$_temp0';
  }

  @override
  String get docCaptureRemove => 'Remove';

  @override
  String get docCaptureMoveUp => 'Move earlier';

  @override
  String get docCaptureMoveDown => 'Move later';

  @override
  String docCapturePageLabel(num position, num total) {
    return 'Page $position of $total';
  }

  @override
  String get docCaptureEmpty =>
      'No pages yet. Take a photo of the first page and we\'ll go from there.';

  @override
  String get docCaptureDone => 'Use these pages';

  @override
  String get docCaptureNameLabel => 'Document name';

  @override
  String get docCaptureNameHint => 'Deed of Sale';

  @override
  String get docCaptureNameHelper =>
      'This is what the notary sees. Change it to something you\'ll recognise.';

  @override
  String get docCaptureNameDefault => 'Scanned document';

  @override
  String get docCaptureNameLocked =>
      'The name is on its way up with the first page, so it can\'t be changed now.';

  @override
  String get docCaptureSending => 'Sending your pages…';

  @override
  String get docCaptureUnavailable =>
      'The camera isn\'t switched on in the app yet';

  @override
  String get docUploadQueuedLabel => 'Waiting to send';

  @override
  String docUploadSendingLabel(num percent) {
    return 'Sending — $percent%';
  }

  @override
  String get docUploadWaitingLabel =>
      'Paused — we\'ll carry on when you\'re back online';

  @override
  String get docUploadRefusedTooLarge => 'Too large to send';

  @override
  String get docRejectTooLargeServer =>
      'This document is too large to send. Compress the PDF, or split it into separate documents, then add it again.';

  @override
  String get docUploadFailedLabel => 'That didn\'t send';

  @override
  String get docUploadRetry => 'Try again';

  @override
  String get docUploadCompletedLabel => 'Sent';

  @override
  String get docUploadRestartsWarning =>
      'If the connection drops we\'ll start this file again from the beginning — we can\'t pick up part-way yet.';

  @override
  String docUploadPagesKept(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Your $count pages are saved and won\'t need retaking.',
      one: 'Your page is saved and won\'t need retaking.',
    );
    return '$_temp0';
  }

  @override
  String get docTypePdf => 'PDF';

  @override
  String get docTypeWord => 'Word document';

  @override
  String get docTypePhoto => 'Photo';

  @override
  String get docListTitle => 'My requests';

  @override
  String docAppointmentDocumentsTitle(int count) {
    return 'This request has $count documents';
  }

  @override
  String get docAppointmentDocumentsBody => 'Choose one to read or download.';

  @override
  String get docListSearchHint => 'Search requests';

  @override
  String get docListSubtitle =>
      'Manage your notarization requests in one place.';

  @override
  String get docListSubtitleWithConsultations =>
      'Manage your notarizations and consultations in one place.';

  @override
  String get docListFilterAll => 'All';

  @override
  String docListFilterCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count of them',
      one: '1 of them',
    );
    return '$_temp0';
  }

  @override
  String docListFilterSelected(String status, String count) {
    return 'Showing $status. $count.';
  }

  @override
  String get docListSectionInProgress => 'In Progress';

  @override
  String get docListSectionCompleted => 'Finished';

  @override
  String docListReference(String reference) {
    return 'Ref No. $reference';
  }

  @override
  String get docStatusBeingChecked => 'Being checked';

  @override
  String get docStatusBeingCheckedDetail =>
      'We check every file for safety. This usually takes a moment.';

  @override
  String get docStatusNeedsAnotherCopy => 'Needs another copy';

  @override
  String get docStatusNeedsAnotherCopyDetail =>
      'We couldn\'t open this file safely. Adding it again usually fixes it — or we can help.';

  @override
  String get reqQuoteConsultationTitle => 'Your consultation';

  @override
  String reqQuoteConsultationLength(String length) {
    return 'Length: $length';
  }

  @override
  String reqQuoteConsultationBookedFor(String time) {
    return 'Booked for $time';
  }

  @override
  String get reqQuoteConsultationInstant =>
      'No set time. Your lawyer can start the consultation as soon as you have paid.';

  @override
  String get reqQuoteConsultationPickTime =>
      'Choose one of the times your lawyer offered, below.';

  @override
  String get reqQuoteSlotsIntroConsultation =>
      'Your lawyer is free at these times. Pick the one that suits you.';

  @override
  String get reqQuoteNotesTitleConsultation => 'From your lawyer';

  @override
  String get reqQuoteFeesTitleConsultation => 'Fees';

  @override
  String get reqQuoteSlotsTitle => 'Choose a time';

  @override
  String get reqQuoteSlotsIntro =>
      'Your notary is free at these times. Pick the one that suits you.';

  @override
  String get reqQuoteSlotRequired => 'Choose one of the times above first.';

  @override
  String get reqQuoteNotesTitle => 'From your notary';

  @override
  String get reqQuoteMeetingAddressTitle => 'Meeting address';

  @override
  String get reqQuoteHybridTitle => 'Signing setup';

  @override
  String get reqQuoteHybridHelp =>
      'Check who signs and how each person appears before you pay. Your notary set this up.';

  @override
  String reqQuoteHybridPerson(String role, String email) {
    return '$role · $email';
  }

  @override
  String get reqQuoteHybridInPerson => 'Appears in person';

  @override
  String get reqQuoteHybridRemote => 'Appears on video';

  @override
  String get reqQuoteHybridConfirm => 'I confirm the signing setup';

  @override
  String get reqQuoteHybridConfirmFirst =>
      'Confirm your signing setup before accepting or paying the quote.';

  @override
  String reqQuotePayAction(Object amount) {
    return 'Pay $amount and accept';
  }

  @override
  String get reqQuotePayOpening => 'Opening a secure payment page…';

  @override
  String get reqQuotePayChecking => 'Checking your payment…';

  @override
  String get reqQuoteReadingAmount => 'Checking the final amount…';

  @override
  String get reqQuotePayReturned =>
      'Finished paying? Tap below and we\'ll check.';

  @override
  String get reqQuotePayCheck => 'I\'ve paid — check now';

  @override
  String get reqQuotePayNotYet =>
      'We can\'t see your payment yet. If you\'ve just paid, give it a moment and check again.';

  @override
  String get reqQuotePayCouldNotOpen =>
      'We couldn\'t open the payment page. Please try again, or ask us for help.';

  @override
  String get reqQuotePaymentNotInApp =>
      'This price has to be paid before your notary can start. Paying isn\'t in this version of the app yet — you can accept it on the NotarioPH website, or ask us and we\'ll help.';

  @override
  String get reqQuoteAcceptedAlready => 'You\'ve already accepted this price.';

  @override
  String get reqQuoteAcceptWorking => 'Confirming your booking…';

  @override
  String get reqQuoteAcceptedVideo =>
      'Accepted. Your online meeting will be ready at the time you chose — we\'ll tell you when to join.';

  @override
  String reqQuoteAcceptedConsultation(String time) {
    return 'Accepted. Your consultation is booked for $time. We\'ll tell you when your lawyer opens the room.';
  }

  @override
  String get reqQuoteAcceptedConsultationNoTime =>
      'Accepted. We\'ll tell you when your lawyer opens the room.';

  @override
  String get reqQuoteAcceptedInPerson =>
      'Accepted. Please visit your notary at the agreed time to sign in person.';

  @override
  String get reqQuoteNothingDue => 'Nothing is due for this request.';

  @override
  String reqQuoteWhenLine(String time) {
    return 'Scheduled for $time';
  }

  @override
  String reqQuoteAcceptedVideoAt(String time) {
    return 'Accepted. Your online meeting is set for $time. We\'ll tell you when to join.';
  }

  @override
  String reqQuoteAcceptedInPersonAt(String time) {
    return 'Accepted. Please visit your notary on $time to sign in person.';
  }

  @override
  String get reqQuoteDeclineTitle => 'Decline this quote?';

  @override
  String get reqQuoteDeclineConsequence =>
      'Your notary will be told and this request will close. Nothing is charged, and you can send the document again to another notary.';

  @override
  String get reqDocumentJuratUnsigned =>
      'If your document is a jurat (a sworn statement), upload it unsigned. You sign it during the session with your notary.';

  @override
  String get enpQuoteJuratLiveOnly =>
      'A jurat is signed during the session, so it cannot be pre-signed.';

  @override
  String get reqQuoteTimeLeft => 'Time left to pay';

  @override
  String get reqQuoteTimeLeftBody =>
      'If it is not paid in time, the quote is cancelled and your notary is told.';

  @override
  String reqQuoteTimeLeftSpoken(int minutes) {
    String _temp0 = intl.Intl.pluralLogic(
      minutes,
      locale: localeName,
      other: 'About $minutes minutes left to pay this quote.',
      one: 'Less than a minute left to pay this quote.',
    );
    return '$_temp0';
  }

  @override
  String reqQuoteTimeLeftSpokenHours(int hours) {
    String _temp0 = intl.Intl.pluralLogic(
      hours,
      locale: localeName,
      other: 'About $hours hours left to pay this quote.',
      one: 'About an hour left to pay this quote.',
    );
    return '$_temp0';
  }

  @override
  String get reqQuoteExpiredTitle => 'This quote has expired';

  @override
  String get reqQuoteExpiredBody =>
      'It was not paid in time, so it was cancelled. You can find the request in Requests.';

  @override
  String get reqQuoteExpired =>
      'This quote expired before it was paid, so it was cancelled.';

  @override
  String reqQuoteSecretaryContact(String contact) {
    return 'After you pay, contact your notary\'s secretary at $contact, or message your notary, to confirm your booking.';
  }

  @override
  String get enpQuoteSecretaryName => 'Secretary name (optional)';

  @override
  String get enpQuoteSecretaryPhone => 'Secretary phone (optional)';

  @override
  String get reqDocumentPurposeLabel => 'Purpose of notarization';

  @override
  String get reqDocumentPurposeHint => 'Why do you need this notarized?';

  @override
  String get reqDocumentPurposeHelper =>
      'A short reason is enough, like a bank requirement or a property transfer.';

  @override
  String get reqDocumentPurposeNeeded =>
      'Add the purpose of each document to continue.';

  @override
  String enpQuotePurpose(String purpose) {
    return 'Purpose: $purpose';
  }

  @override
  String enpQuoteIncludesDst(int amount) {
    return 'Includes ₱$amount DST in the notarial fee.';
  }

  @override
  String get enpQuoteEdstAmountLabel => 'eDST amount paid (₱)';

  @override
  String get enpQuoteEdstAmountNeeded => 'Enter the eDST amount paid.';

  @override
  String get enpQuoteEdstAtcLabel => 'eDST ATC code';

  @override
  String get enpQuoteEdstAtcNeeded => 'Enter the eDST ATC code.';

  @override
  String get kycNameTitle => 'Confirm your name';

  @override
  String get kycNameBody =>
      'This is the name we read from your ID. Correct anything that\'s wrong: it\'s the name on your notarized documents.';

  @override
  String get kycNameReadingTitle => 'Reading your ID';

  @override
  String get kycNameReadingBody =>
      'We\'re reading the name on your ID. This usually takes a moment.';

  @override
  String get kycNameCheckAgain => 'Check again';

  @override
  String get kycNameFirstLabel => 'First name';

  @override
  String get kycNameMiddleLabel => 'Middle name (optional)';

  @override
  String get kycNameLastLabel => 'Last name';

  @override
  String get kycNameFirstNeeded => 'Enter your first name.';

  @override
  String get kycNameLastNeeded => 'Enter your last name.';

  @override
  String get kycNameConfirm => 'This is my name';

  @override
  String get reqPhoneTitle => 'Add your mobile number';

  @override
  String get reqPhoneBody =>
      'We need a Philippine mobile number before you send a request. It is saved to your profile.';

  @override
  String get reqPhoneLabel => 'Mobile number';

  @override
  String get reqPhoneHint => '0917 123 4567';

  @override
  String get reqPhoneRequired => 'Enter your mobile number.';

  @override
  String get reqPhoneInvalid =>
      'Enter a Philippine mobile number, like 0917 123 4567 or +63 917 123 4567.';

  @override
  String get reqPhoneSave => 'Save and continue';

  @override
  String get reqQuoteDeclineConsequenceToPool =>
      'Your notary will be told, and your request goes back to the open list so another notary can quote it. Nothing is charged.';

  @override
  String get reqQuoteDeclineConfirm => 'Decline quote';

  @override
  String get reqQuoteDeclineReasonPrompt =>
      'Anything you\'d like your notary to know? (optional)';

  @override
  String get reqQuoteDeclineDefaultReason => 'The client declined the quote.';

  @override
  String get reqQuoteDeclineDone => 'Your notary has been told.';

  @override
  String get docStatusQuoteReady => 'Your quote is ready';

  @override
  String get docStatusQuoteReadyDetail =>
      'Your notary has sent a price. Open it to accept or decline — nothing is charged until you agree.';

  @override
  String get docStatusSessionLive => 'Join now';

  @override
  String get docStatusSessionLiveDetail =>
      'Your notary is waiting for you. Tap to join.';

  @override
  String get docStatusWaitingForNotary => 'Waiting for notary';

  @override
  String get docStatusWaitingForNotaryDetail =>
      'We\'ll notify you once a notary is ready.';

  @override
  String get docStatusReadyToSign => 'Ready to sign';

  @override
  String get docStatusInvitedToSign => 'You are invited to sign';

  @override
  String get docStatusNotarized => 'Notarized';

  @override
  String get docStatusExpired => 'No longer available';

  @override
  String get docStatusConsultationBooked => 'Consultation booked';

  @override
  String get docStatusConsultationComplete => 'Consultation complete';

  @override
  String get docStatusWaitingForLawyer => 'Waiting for a lawyer';

  @override
  String get docStatusWaitingForLawyerDetail =>
      'We\'ll notify you once a lawyer is ready.';

  @override
  String get docStatusProofSentDetail =>
      'Proof sent. Waiting for your notary to confirm it.';

  @override
  String get docStatusQuoteReadyDetailConsultation =>
      'Your lawyer has sent a price. Open it to accept or decline — nothing is charged until you agree.';

  @override
  String get docStatusSessionLiveDetailConsultation =>
      'Your lawyer is waiting for you. Tap to join.';

  @override
  String get docStatusOffersReadyConsultation => 'Lawyers have quoted';

  @override
  String docStatusOffersReadyCountConsultation(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count lawyers have quoted',
      one: '1 lawyer has quoted',
    );
    return '$_temp0';
  }

  @override
  String docSessionFacts(Object who, Object when) {
    return '$who · $when';
  }

  @override
  String docSessionFactsNoName(Object when) {
    return '$when';
  }

  @override
  String get docListSectionHappeningNow => 'Happening now';

  @override
  String get docListSectionUpcoming => 'Upcoming';

  @override
  String docConsultationFacts(String lawyer, String when, String length) {
    return '$lawyer · $when · $length';
  }

  @override
  String docConsultationFactsNoLawyer(String when, String length) {
    return '$when · $length';
  }

  @override
  String get docStatusCancelled => 'Cancelled';

  @override
  String get docListNotActionable =>
      'You\'ll be able to open this once the check finishes.';

  @override
  String get docListGetHelp => 'Get help with this';

  @override
  String get docListOfflineTitle => 'You\'re offline.';

  @override
  String get docListOfflineBody =>
      'You may be viewing cached information. Some details may be outdated.';

  @override
  String docListLastUpdated(String when) {
    return 'Last updated: $when';
  }

  @override
  String get docListLastUpdatedUnknown =>
      'We don\'t know when this list was last updated.';

  @override
  String get docListLastUpdatedBody =>
      'Connect to the internet to see the latest documents and updates.';

  @override
  String docListOfflineNotice(String when) {
    return 'You\'re offline. This list was last updated $when and may not be current.';
  }

  @override
  String get docListOfflineNoticeUnknown =>
      'You\'re offline. This list may not be current.';

  @override
  String get docListEmptyTitle => 'Nothing here yet';

  @override
  String get docListEmptyBody =>
      'Send a document for notarization, or book a consultation, and it will appear here with its progress in plain words.';

  @override
  String docListNoMatches(String query) {
    return 'Nothing matched \"$query\". Try part of the name or the reference number.';
  }

  @override
  String get docListRelativeJustNow => 'just now';

  @override
  String docListRelativeMinutes(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count minutes ago',
      one: '1 minute ago',
    );
    return '$_temp0';
  }

  @override
  String docListRelativeHours(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count hours ago',
      one: '1 hour ago',
    );
    return '$_temp0';
  }

  @override
  String docListRelativeDays(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count days ago',
      one: 'yesterday',
    );
    return '$_temp0';
  }

  @override
  String docPreviewPageOf(num position, num total) {
    return 'Page $position of $total';
  }

  @override
  String get docPreviewPreviousPage => 'Previous page';

  @override
  String get docPreviewNextPage => 'Next page';

  @override
  String get docPreviewZoomIn => 'Zoom in';

  @override
  String get docPreviewZoomOut => 'Zoom out';

  @override
  String get docPreviewZoomReset => 'Fit to screen';

  @override
  String docPreviewZoomLevel(num percent) {
    return 'Zoom $percent%';
  }

  @override
  String get docPreviewInlineTitle => 'Read it here';

  @override
  String get docPreviewInlineBody =>
      'Open this document full screen without leaving the app.';

  @override
  String get docPreviewOpening => 'Getting your document…';

  @override
  String get docPreviewUnavailableTitle => 'Preview unavailable';

  @override
  String get docPreviewUnavailableReassurance =>
      'You can still proceed with your notarization. The document will be securely processed during your session.';

  @override
  String docPreviewLastUpdated(String when) {
    return 'Last updated: $when';
  }

  @override
  String get docPreviewUnavailable => 'We can\'t show this document yet';

  @override
  String get docPreviewClosedBody =>
      'This request is closed, so there is no document to view or download.';

  @override
  String get docPreviewConsultationBody =>
      'A consultation does not produce a document to download.';

  @override
  String get docPreviewUnavailableBody =>
      'There\'s no notarized copy of this one yet. Once your notary finishes it, you can view and download it here.';

  @override
  String get docDeleteAction => 'Delete';

  @override
  String get docDeleteTitle => 'Delete this document?';

  @override
  String docDeleteConsequence(String title) {
    return '\"$title\" will be removed. This cannot be undone.';
  }

  @override
  String get docDeleteConfirm => 'Delete document';

  @override
  String get docDeleteKeep => 'Keep it';

  @override
  String docDeleteDone(String title) {
    return '\"$title\" was deleted.';
  }

  @override
  String get reqInstrumentTitle => 'What kind of document is this?';

  @override
  String get reqInstrumentIntro =>
      'Choose the closest one, so your notary knows what they\'re being asked to do.';

  @override
  String get reqInstrumentOther => 'Something else';

  @override
  String get reqInstrumentPrompt => 'What is your document called?';

  @override
  String get reqStepDocument => 'Document';

  @override
  String get reqStepAct => 'What\'s needed';

  @override
  String get reqStepMode => 'How to meet';

  @override
  String get reqStepNotary => 'Your notary';

  @override
  String get reqStepSigners => 'Other signers';

  @override
  String get reqStepSchedule => 'When';

  @override
  String get reqStepReview => 'Check and confirm';

  @override
  String get reqActTitle => 'Choose the notarial act';

  @override
  String get reqActIntro =>
      'Select the type of notarial act you need. If you\'re not sure, we can help you.';

  @override
  String get reqEyebrow => 'New notarization request';

  @override
  String get reqActCompare => 'What\'s the difference?';

  @override
  String get reqActAcknowledgmentLabel => 'Acknowledgment';

  @override
  String get reqActAcknowledgmentExplain =>
      'You confirm the signature is yours and you signed freely.';

  @override
  String get reqActAcknowledgmentDifference =>
      'Use this when someone asks for a document to be \"notarized\" without saying more. You do not swear to the contents.';

  @override
  String get reqActJuratLabel => 'Jurat';

  @override
  String get reqActJuratExplain =>
      'You swear the contents are true, and sign in front of the notary.';

  @override
  String get reqActJuratDifference =>
      'Use this for affidavits and sworn statements. You must sign during the session, not before.';

  @override
  String get reqActOathLabel => 'Oath or affirmation';

  @override
  String get reqActOathExplain =>
      'You promise out loud that what you are saying is true.';

  @override
  String get reqActOathDifference =>
      'Use this when you are being sworn in, rather than having a document notarized.';

  @override
  String get reqActCopyLabel => 'Certified copy';

  @override
  String get reqActCopyExplain =>
      'The notary confirms your copy matches the original.';

  @override
  String get reqActCopyDifference =>
      'Use this when you need a copy accepted in place of the original. You will need the original with you.';

  @override
  String get reqActWitnessLabel => 'Signature witnessing';

  @override
  String get reqActWitnessExplain =>
      'The notary watches you sign and records that they did.';

  @override
  String get reqActWitnessDifference =>
      'Use this when the person receiving the document asked for a witness rather than a notarization.';

  @override
  String get reqModeTitle => 'Choose your session mode';

  @override
  String get reqModeIntro =>
      'Select how you want the notarization to happen. Availability may depend on your document type and the notary\'s schedule.';

  @override
  String get reqDocumentNeeded => 'Add a document to continue.';

  @override
  String get reqInstrumentNeeded => 'Choose the type of document to continue.';

  @override
  String get reqActNeeded => 'Choose a type of notarial act to continue.';

  @override
  String get reqModeNeeded => 'Choose a session mode to continue.';

  @override
  String get reqModeNeededConsultation =>
      'Choose how you\'ll meet to continue.';

  @override
  String get reqModeNextStep =>
      'Your notary proposes a time when they send your quote.';

  @override
  String get reqModeNextStepConsultation =>
      'You\'ll check your request before sending it in the next step.';

  @override
  String get reqModeRemoteLabel => 'Online';

  @override
  String get reqModeRemoteExplain => 'A video call from wherever you are.';

  @override
  String get reqModeInPersonLabel => 'In person';

  @override
  String get reqModeInPersonExplain => 'You visit the notary in their office.';

  @override
  String get reqModeHybridLabel => 'Either';

  @override
  String get reqModeHybridExplain =>
      'Some people join online and some in person.';

  @override
  String get reqNotaryTitle => 'Choose your notary';

  @override
  String get reqNotaryAssignedTitle => 'We\'ll assign your notary';

  @override
  String get reqLawyerAssignedTitle => 'We\'ll assign your lawyer';

  @override
  String get reqNotaryAssignedBody =>
      'A commissioned Electronic Notary Public will be assigned to your session. We\'ll tell you who it is before you meet.';

  @override
  String reqNotaryFee(String fee) {
    return 'From $fee';
  }

  @override
  String reqNotaryRating(String rating, num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count reviews',
      one: '1 review',
    );
    return '$rating out of 5, $_temp0';
  }

  @override
  String get reqNotaryNone => 'No notaries match what you\'ve chosen';

  @override
  String get reqNotaryNoneBody =>
      'Try a different way of meeting, and we\'ll look again.';

  @override
  String get reqSignersTitle => 'Who is signing?';

  @override
  String get reqSignersIntro =>
      'Add them one at a time. We\'ll email each person an invitation.';

  @override
  String reqSignersWhatHappens(String name) {
    return '$name will get an email with a link. They\'ll verify who they are, then sign the document — the same way you did.';
  }

  @override
  String get reqSignersNameLabel => 'Their full name';

  @override
  String get reqSignersEmailLabel => 'Their email address';

  @override
  String get reqSignersAdd => 'Add this signer';

  @override
  String reqSignersRemove(String name) {
    return 'Remove $name';
  }

  @override
  String get reqSignersNone => 'No one else — just me';

  @override
  String reqSignersDuplicate(String email) {
    return '$email is already on the list.';
  }

  @override
  String get reqSignersSelf =>
      'That\'s your own address. You\'re already signing.';

  @override
  String get reqScheduleTitle => 'When would you like to meet?';

  @override
  String get reqScheduleDateLabel => 'Pick a day';

  @override
  String get reqScheduleTimeLabel => 'Pick a time';

  @override
  String get reqScheduleTimezone => 'All times are Philippine time.';

  @override
  String get reqScheduleNoSlots => 'No times left on that day';

  @override
  String get reqScheduleNoSlotsBody =>
      'Choose another day and we\'ll show you what\'s free.';

  @override
  String get reqScheduleOnDemand => 'As soon as a notary is free';

  @override
  String reqScheduleOnDemandWait(String window) {
    return 'Most sessions start within $window.';
  }

  @override
  String get reqReviewTitle => 'Review your request';

  @override
  String get reqReviewIntro =>
      'Confirm the details below before submitting your notarization request.';

  @override
  String get reqReviewEdit => 'Edit';

  @override
  String reqReviewEditHint(String field) {
    return 'Change $field';
  }

  @override
  String get reqReviewNoChargeYet =>
      'You won\'t be charged yet. Fees are only charged after you accept a notary quote.';

  @override
  String get reqReviewNoChargeYetConsultation =>
      'You won\'t be charged yet. Fees are only charged after you accept your lawyer\'s quote.';

  @override
  String get reqReviewDocument => 'Document';

  @override
  String get reqReviewAct => 'What\'s needed';

  @override
  String get reqReviewMode => 'How you\'ll meet';

  @override
  String get reqReviewNotary => 'Your notary';

  @override
  String get reqReviewNotaryConsultation => 'Your lawyer';

  @override
  String get reqReviewWhen => 'When';

  @override
  String get reqReviewParties => 'Who is signing';

  @override
  String get reqReviewPartiesConsultation => 'Who is attending';

  @override
  String get reqReviewYou => 'You';

  @override
  String get reqReviewTotal => 'Total to pay';

  @override
  String get reqReviewTotalInclusive =>
      'Everything is included. There is nothing to add at the end.';

  @override
  String get reqReviewFeeNotarial => 'Notarial fee';

  @override
  String get reqReviewFeePlatform => 'Platform fee';

  @override
  String get reqReviewFeeConvenience => 'Service fee';

  @override
  String get reqReviewFeeProcessing => 'Payment processing';

  @override
  String get reqReviewFeeVat => 'VAT';

  @override
  String get reqReviewFeeUnavailable =>
      'We\'ll show the full price before you pay.';

  @override
  String get reqReviewConfirm => 'Continue to payment';

  @override
  String get reqTypesTitle => 'What do you need notarised?';

  @override
  String get reqTypesBody => 'Pick each one. Your notary sets these prices.';

  @override
  String reqTypesPrice(String amount) {
    return '$amount';
  }

  @override
  String get reqTypesNone =>
      'This notary has not listed anything yet. Please pick another, or ask us and we will help.';

  @override
  String get reqTypesRequired => 'Pick at least one thing to notarise';

  @override
  String get reqReviewSend => 'Send request';

  @override
  String get reqSentTitle => 'Request sent';

  @override
  String reqSentReference(String reference) {
    return 'Your reference: $reference';
  }

  @override
  String get reqSentBody =>
      'Our notary or service team will review your request and send you a quote or next step notification soon.';

  @override
  String get reqSentBodyConsultation =>
      'A lawyer will review your request and send you a quote soon.';

  @override
  String get reqSentSubtitle =>
      'Your notarization request has been submitted successfully.';

  @override
  String get reqSentSubtitleConsultation =>
      'Your consultation request has been submitted successfully.';

  @override
  String get reqSentReferenceLabel => 'Request reference';

  @override
  String get reqSentNoChargeTitle => 'No charge has been made yet';

  @override
  String get reqSentNoChargeBody =>
      'You will only be charged once you accept a quote from our notary, or when applicable based on the selected service.';

  @override
  String get reqSentNoChargeBodyConsultation =>
      'You will only be charged once you accept a quote from your lawyer.';

  @override
  String get reqSentNextTitle => 'What happens next?';

  @override
  String get reqSentNextReviewTitle => 'Request review';

  @override
  String get reqSentNextReviewDetail =>
      'Our notary or service team will review your document and details.';

  @override
  String get reqSentNextReviewDetailConsultation =>
      'A lawyer will review your request and any documents you attached.';

  @override
  String get reqSentNextQuoteTitle => 'Receive quote or schedule';

  @override
  String get reqSentNextQuoteDetail =>
      'You\'ll get a notification with a quote or proposed schedule, if needed.';

  @override
  String get reqSentNextProceedTitle => 'Proceed when ready';

  @override
  String get reqSentNextProceedDetail =>
      'Once you accept the quote (if applicable), we\'ll guide you through the next steps.';

  @override
  String get reqSentContinue => 'Continue to dashboard';

  @override
  String get reqSentAlready =>
      'You had already sent this one, so we did not send it twice.';

  @override
  String get reqQuoteTitle => 'Review notary quote';

  @override
  String get reqQuoteTitleAccepted => 'Quote accepted';

  @override
  String get reqQuoteFeesTitle => 'Notarial fees';

  @override
  String get reqQuoteWaiting =>
      'Your notary has not sent a price yet. We will let you know when they do.';

  @override
  String get reqQuoteAccept => 'Accept quote';

  @override
  String get reqQuoteAccepted =>
      'Price accepted. We will take you to payment next.';

  @override
  String get reqQuoteCancel => 'Decline';

  @override
  String get reqQuoteDeclining => 'Declining this price…';

  @override
  String get reqQuoteAcceptCash => 'Pay in cash at the session';

  @override
  String get reqQuoteChannelPaymongoHint =>
      'Pay by card or QR Ph on PayMongo\'s secure page.';

  @override
  String get reqQuoteChannelAltpaynet => 'Online payment';

  @override
  String get reqQuoteChannelAltpaynetHint =>
      'Pay online through the AltPayNet checkout.';

  @override
  String get reqQuoteChannelCash => 'Cash';

  @override
  String get reqQuoteChannelCashHint =>
      'Pay your notary in cash. No online payment is needed now.';

  @override
  String get reqQuoteChannelWorking => 'Saving your choice…';

  @override
  String get reqQuoteChannelPickFirst => 'Choose how you\'ll pay first.';

  @override
  String get reqQuoteCancelBooking => 'Cancel this booking';

  @override
  String get reqQuoteCancelBookingWorking => 'Cancelling your booking…';

  @override
  String get reqCancelTitle => 'Cancel this request?';

  @override
  String get reqCancelFree =>
      'This one is free to cancel. Anything you have paid comes back as credit you can use on your next booking.';

  @override
  String reqCancelFee(String amount) {
    return 'Cancelling costs $amount. You are not charged now — it is added to your next price.';
  }

  @override
  String reqCancelCredit(String amount) {
    return '$amount of what you have paid comes back as credit for your next booking.';
  }

  @override
  String get reqCancelConfirm => 'Yes, cancel it';

  @override
  String get reqCancelDone => 'Your request is cancelled.';

  @override
  String get reqCancelReason => 'Cancelled by the client from the app';

  @override
  String get vidCheckLocation => 'Where you are';

  @override
  String get vidFixLocationDenied =>
      'Let the app see where you are. A notary may only act while you are in the Philippines, so the session cannot start without it — turn Location on for NotarioPH in Settings, then check again.';

  @override
  String get vidFixLocationOff =>
      'Location is switched off on this phone. Turn it on in your phone\'s settings, then check again.';

  @override
  String get vidFixLocationUnavailable =>
      'We couldn\'t work out where you are. Move near a window or step outside, then check again.';

  @override
  String get vidLocationNotVerified =>
      'We couldn\'t confirm you are in the Philippines, which a notary has to know before the session starts. Check again, then join.';

  @override
  String get vidFixOutsideJurisdiction =>
      'A notary here can only act while you are in the Philippines. Ask us and we will tell you what your options are.';

  @override
  String get vidFixBehindVpn =>
      'Turn off your VPN and check again — it hides where you really are, and a notary has to know.';

  @override
  String get supChatTitle => 'Support chat';

  @override
  String get supChatEmpty =>
      'Say what is going wrong and someone will reply here.';

  @override
  String get supChatField => 'Your message';

  @override
  String get supChatSend => 'Send';

  @override
  String get supChatSending => 'Sending…';

  @override
  String get supChatFailed =>
      'That did not send. Check your connection and try again — your words are still here.';

  @override
  String get msgOpenSigningPage => 'Open signing page';

  @override
  String get msgOpenLobby => 'Go to the lobby';

  @override
  String get supChatNoteFrom => 'Note';

  @override
  String get opsPlannedTitle => 'Planned maintenance';

  @override
  String opsPlannedWindow(String start, String end) {
    return 'The app will be unavailable from $start to $end.';
  }

  @override
  String get payHandoffTitle => 'Continue to payment';

  @override
  String get payHandoffBody =>
      'You\'ll now be redirected to our secure payment provider to complete your payment. You may leave the app or continue in a provider-controlled payment flow.';

  @override
  String get payHandoffAction => 'Continue to payment';

  @override
  String get payAmountDue => 'Total amount due';

  @override
  String get payNotCompleteTitle => 'Your payment is not yet complete.';

  @override
  String get payNotCompleteBody =>
      'Please wait for the confirmation page and return to the app after a successful payment.';

  @override
  String get payCancel => 'Cancel';

  @override
  String payAmount(String amount) {
    return 'You\'re paying $amount';
  }

  @override
  String get paySuccessTitle => 'Paid — thank you';

  @override
  String get paySuccessBody =>
      'Your payment went through. We\'ve told your notary and your session is confirmed.';

  @override
  String payReference(String reference) {
    return 'Reference number $reference';
  }

  @override
  String get payReferencePending =>
      'Your reference number is on its way — it will appear on your receipt.';

  @override
  String get payReceiptAction => 'View receipt';

  @override
  String get payRefunded => 'This payment was refunded.';

  @override
  String get payFailedTitle => 'That payment didn\'t go through';

  @override
  String get payFailedBody =>
      'Nothing has been charged. You can try again, or use a different payment method.';

  @override
  String get payRetryAction => 'Try paying again';

  @override
  String get payCancelledTitle => 'You didn\'t complete the payment';

  @override
  String get payCancelledBody =>
      'Nothing has been charged. Your request is saved — you can pay whenever you\'re ready.';

  @override
  String get payPendingTitle => 'We\'re confirming your payment';

  @override
  String get payPendingBody =>
      'Your bank is still processing this. It usually takes a few moments — you can stay here and we\'ll update this screen.';

  @override
  String get payTimeoutTitle => 'We don\'t have an answer yet';

  @override
  String get payTimeoutBody =>
      'Your bank hasn\'t told us either way. Don\'t pay again — check your messages from your bank, and we\'ll email you as soon as we know.';

  @override
  String get payTimeoutCheck => 'Check again';

  @override
  String get payBackToRequest => 'Back to my request';

  @override
  String get payPolicyTitle => 'If you need to cancel or move this';

  @override
  String get payPolicyUnavailable =>
      'We\'ll show the cancellation and reschedule terms here before you pay.';

  @override
  String get payPolicyAcknowledge => 'I understand the cancellation terms';

  @override
  String get payUnavailableTitle => 'We can\'t take payments in the app yet';

  @override
  String get payUnavailableBody =>
      'Payment isn\'t switched on here yet. Get help and we\'ll take you through it.';

  @override
  String get payAlreadyPaid =>
      'You\'ve already paid for this. There\'s nothing more to do.';

  @override
  String get paySubmitting => 'Setting up your payment';

  @override
  String get signHoldingTitle => 'Signing is coming soon';

  @override
  String get signHoldingBody =>
      'You chose to sign a document rather than have one notarized. We\'re still setting that part up — it isn\'t ready yet, and we didn\'t want to send you somewhere that doesn\'t work.';

  @override
  String get signHoldingNotarize => 'Have a document notarized instead';

  @override
  String get signHoldingHelp => 'Talk to us about signing';

  @override
  String get invOpeningTitle => 'Opening your invitation';

  @override
  String get invInvalidTitle => 'We couldn\'t open that invitation';

  @override
  String get invInvalidBody =>
      'The link may have been copied incompletely. Try opening it again from the email, or we can look it up for you.';

  @override
  String get invExpiredTitle => 'That invitation has expired';

  @override
  String get invExpiredBody =>
      'Invitations don\'t last forever. Ask the person who sent it to send a new one — it only takes them a moment.';

  @override
  String get invCompletedTitle => 'You\'ve already signed this';

  @override
  String get invCompletedBody =>
      'Nothing more is needed from you. You\'ll find the document in your list.';

  @override
  String get invRevokedTitle => 'That invitation was withdrawn';

  @override
  String get invRevokedBody =>
      'The person who sent it has cancelled it. If you were expecting to sign something, they\'ll know why.';

  @override
  String get invMismatchTitle => 'This invitation is for a different email';

  @override
  String invMismatchBody(String invited, String current) {
    return 'It was sent to $invited, and you\'re signed in as $current. Sign out and sign in with $invited to continue, or ask for a new invitation to this address.';
  }

  @override
  String invMismatchSwitch(String invited) {
    return 'Sign in as $invited';
  }

  @override
  String get invUnavailableTitle => 'We can\'t open invitations yet';

  @override
  String get invUnavailableBody =>
      'Opening invitations from a link isn\'t finished in the app yet. Get in touch and we\'ll find the document for you.';

  @override
  String get invPendingTitle => 'Someone asked you to sign';

  @override
  String invPendingBody(String sender, String document) {
    return '$sender sent you $document to sign.';
  }

  @override
  String get invOpenAction => 'Open the document';

  @override
  String get invGetHelp => 'Get help with this invitation';

  @override
  String get vidLobbyTitle => 'Your notary session is ready!';

  @override
  String get vidLobbySubtitle => 'Your notary is now available.';

  @override
  String get vidLobbyHostTitle => 'Your session is ready';

  @override
  String get vidLobbyHostSubtitle => 'Check your setup, then join your client.';

  @override
  String get vidLobbyConsultationTitle => 'Your consultation';

  @override
  String vidLobbyConsultationOpen(String time) {
    return 'Your lawyer can start it any time until $time.';
  }

  @override
  String get vidLobbyConsultationStarted => 'Your lawyer is waiting for you.';

  @override
  String vidLobbyConsultationLength(String length) {
    return 'Booked for $length.';
  }

  @override
  String get vidLobbyConsultationClosedTitle =>
      'The time for this consultation has passed';

  @override
  String vidLobbyConsultationClosedBody(String time) {
    return 'It was booked until $time. A consultation can\'t be moved to a new time, but you can book a new one or message your lawyer.';
  }

  @override
  String get vidLobbyConsultationBookNew => 'Book a new consultation';

  @override
  String get vidLobbyConsultationMessage => 'Message your lawyer';

  @override
  String get vidLobbyConsultationClosedEnp =>
      'This consultation\'s time has passed, so it can\'t be started. The client can book a new one.';

  @override
  String get vidLobbyDuration => 'The session usually takes 10-15 minutes.';

  @override
  String vidLobbyBookedFor(Object duration) {
    return 'This session is booked for $duration.';
  }

  @override
  String get vidLobbyJoin => 'Join session';

  @override
  String get vidLobbyReschedule => 'Reschedule';

  @override
  String get vidLobbyChecksTitle => 'Let\'s check everything works';

  @override
  String get vidCheckCamera => 'Camera';

  @override
  String get vidCheckMicrophone => 'Microphone';

  @override
  String get vidConnectionReachable => 'Connected';

  @override
  String get vidCheckConnection => 'Connection';

  @override
  String get vidCheckBattery => 'Battery';

  @override
  String get vidCheckPassed => 'Ready';

  @override
  String get vidCheckFailed => 'Needs attention';

  @override
  String get vidCheckUnknown => 'We couldn\'t check this';

  @override
  String get vidCheckChecking => 'Checking';

  @override
  String get vidFixCameraDenied =>
      'Turn on camera access for NotarioPH in Settings, then come back.';

  @override
  String get vidFixMicrophoneDenied =>
      'Turn on microphone access for NotarioPH in Settings, then come back.';

  @override
  String get vidFixCameraUnavailable =>
      'Close any other app that might be using your camera, then check again.';

  @override
  String get vidFixMicrophoneUnavailable =>
      'Unplug any headset and check again, or use the audio-only option below.';

  @override
  String get vidFixConnectionWeak =>
      'Move closer to your wifi router, or switch to mobile data.';

  @override
  String get vidFixConnectionOffline =>
      'You\'re not connected right now. Reconnect and we\'ll check again.';

  @override
  String get vidFixBatteryLow =>
      'Plug your phone in before you start — video calls use a lot of battery.';

  @override
  String get vidFixUnknown =>
      'We couldn\'t check this one. You can still join, and we\'ll help if anything goes wrong.';

  @override
  String get vidOpenSettings => 'Open Settings';

  @override
  String get vidCheckAgain => 'Check again';

  @override
  String get vidSelfViewTitle => 'Can you see yourself?';

  @override
  String get vidSelfViewConfirm => 'Yes, I can see myself';

  @override
  String notShowingCount(int shown, int total) {
    return 'Showing $shown of $total notifications.';
  }

  @override
  String get notShowMore => 'Show more notifications';

  @override
  String get docChipChecking => 'Checking';

  @override
  String get docChipNeedsCopy => 'Needs a copy';

  @override
  String get docChipWaiting => 'Waiting';

  @override
  String get docChipOffers => 'Offers';

  @override
  String get docChipQuote => 'Quote';

  @override
  String get docChipBooked => 'Booked';

  @override
  String get docStatusSessionEnded => 'Session time has passed';

  @override
  String get docChipSessionEnded => 'Time passed';

  @override
  String get docStatusSessionEndedUnnotarized => 'Session ended';

  @override
  String get docChipSessionEndedUnnotarized => 'Session ended';

  @override
  String get docChipJoinNow => 'Join now';

  @override
  String get docChipToSign => 'To sign';

  @override
  String get docChipInvited => 'Invited';

  @override
  String get docChipNotarized => 'Notarized';

  @override
  String get docChipCompleted => 'Completed';

  @override
  String get docChipExpired => 'Expired';

  @override
  String get docChipCancelled => 'Cancelled';

  @override
  String get docListEmptyNotarizations =>
      'No notarizations yet. Send a document and a notary will quote for it.';

  @override
  String get docListEmptyConsultations =>
      'No consultations yet. Book one to talk a document through with a lawyer before it is signed.';

  @override
  String get docListKindNotarizations => 'Notarizations';

  @override
  String get docListKindConsultations => 'Consultations';

  @override
  String docListShowingCount(int shown, int total) {
    return 'Showing $shown of $total.';
  }

  @override
  String get docListShowMore => 'Show more';

  @override
  String get vidSelfViewLabel =>
      'Your camera — this is how your notary will see you.';

  @override
  String get vidSelfViewLabelConsultation =>
      'Your camera — this is how your lawyer will see you.';

  @override
  String get vidSelfViewLabelHost =>
      'Your camera. This is how your client will see you.';

  @override
  String get vidSelfViewStarting => 'Opening your camera…';

  @override
  String get vidSelfViewUnavailable =>
      'Your camera preview could not start. You can still join — your notary will tell you if they cannot see you.';

  @override
  String get vidSelfViewUnavailableHost =>
      'Your camera preview could not start. You can still join — your client will tell you if they cannot see you.';

  @override
  String get vidAudioTestTitle => 'Say something — can we hear you?';

  @override
  String get vidAudioTestConfirm => 'Yes, I can be heard';

  @override
  String get vidAudioTestSpeak => 'The bars move while you speak.';

  @override
  String get vidAudioTestHeard => 'We can hear you.';

  @override
  String get vidAudioTestUnavailable =>
      'The microphone test could not start. You can still join — check the microphone row above if your notary cannot hear you.';

  @override
  String get vidAudioTestUnavailableHost =>
      'The microphone test could not start. You can still join — check the microphone row above if your client cannot hear you.';

  @override
  String get vidReadinessPending =>
      'Confirm you can be seen and heard before joining.';

  @override
  String get vidPoorConnectionTitle => 'Your connection looks weak';

  @override
  String get vidPoorConnectionBody =>
      'Video may freeze. You can join with audio only — the notary can still verify you and the session still counts.';

  @override
  String get vidAudioOnlyJoin => 'Join with audio only';

  @override
  String get vidLobbyGoogleRequiredTitle =>
      'You\'ll need to sign in with Google first';

  @override
  String get vidLobbyGoogleRequiredBody =>
      'To join as a guest, your account needs to be connected to Google. Get in touch and we\'ll help you set that up before your session.';

  @override
  String get vidCheckLiveness => 'Identity check';

  @override
  String get vidFixLivenessRequired =>
      'A quick selfie confirms you\'re the account holder. Your notary can\'t start without it.';

  @override
  String get vidFixLivenessRefused =>
      'That check didn\'t pass. Try again somewhere brighter, with your face fully in frame.';

  @override
  String get vidLivenessVerify => 'Verify my identity';

  @override
  String get vidLivenessOpening => 'Opening…';

  @override
  String get vidLivenessCouldNotOpen =>
      'We couldn\'t open the identity check. Get in touch and we\'ll help you through it.';

  @override
  String get vidLivenessPassed => 'Identity confirmed. You can join now.';

  @override
  String get vidLobbyGateBlockedTitle => 'We can\'t let you into this session';

  @override
  String get vidLobbyGateBlockedBody =>
      'Something about this session means we can\'t let you in right now. Get in touch and we\'ll sort it out with you.';

  @override
  String get vidLobbyUnavailableTitle => 'We couldn\'t start your session';

  @override
  String get vidLobbyUnavailableBody =>
      'Something stopped us opening the video. Try again in a moment — if it keeps happening, get in touch and we\'ll sort it out with you.';

  @override
  String get vidControlCameraUnavailable => 'No camera';

  @override
  String get vidAudioOnlyNotice =>
      'Audio only — this device has no camera we can use. Your notary can still hear you, and the session still counts.';

  @override
  String get vidControlMicUnavailable => 'No microphone';

  @override
  String get vidNoMediaNotice =>
      'This device can\'t send audio or video. You\'re in the session and can see and hear your notary — get in touch if you need to speak to them.';

  @override
  String get vidNotaryNotJoinedTitle => 'Waiting for your notary to join';

  @override
  String get vidNotaryNotJoinedBody =>
      'You\'re connected and in the right place. They\'ll appear here as soon as they join — please stay on this screen.';

  @override
  String get vidShareServiceTitle => 'Sharing your screen';

  @override
  String get vidShareServiceBody =>
      'Your notarial session can see your screen. Tap Stop sharing in the session to end it.';

  @override
  String get vidControlShare => 'Share screen';

  @override
  String get vidControlStopShare => 'Stop sharing';

  @override
  String get vidOwnScreenShareNotice => 'You are sharing your screen';

  @override
  String get vidScreenShareNotice => 'Your notary is sharing their screen';

  @override
  String get vidSwapToCamera => 'Show your notary instead';

  @override
  String get vidSwapToScreen => 'Show the shared screen instead';

  @override
  String get vidChatOpen => 'Messages';

  @override
  String vidChatUnread(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count unread messages',
      one: '1 unread message',
    );
    return '$_temp0';
  }

  @override
  String get vidChatEmpty =>
      'No messages yet. Anything your notary types during the session appears here.';

  @override
  String get vidChatHint => 'Type a message';

  @override
  String get vidChatSend => 'Send';

  @override
  String get vidChatClose => 'Close messages';

  @override
  String get vidChatFailed =>
      'That message didn\'t send. Check your connection and try again — nothing you typed has been lost.';

  @override
  String get vidSignNow => 'Sign now';

  @override
  String vidDocsQueueTitle(int position, int total) {
    return 'Document $position of $total';
  }

  @override
  String vidDocsUnnamed(int position) {
    return 'Document $position';
  }

  @override
  String get vidDocsStateYourTurn => 'Your turn';

  @override
  String get vidDocsStateAwaitingNotary => 'Notary preparing';

  @override
  String get vidDocsStateWaitingOthers => 'Waiting for others';

  @override
  String get vidDocsStateSigned => 'Signed';

  @override
  String get vidDocsStateDeclined => 'Declined';

  @override
  String get vidDocsStateNotYours => 'Not yours to sign';

  @override
  String get vidDocsSwitchHint => 'Tap a document to open it';

  @override
  String get vidSignRefusedUnknown =>
      'We couldn\'t open your signing link just yet. Your notary is still here — ask them, and they can start it from their side.';

  @override
  String get vidSignSheetTitle => 'Sign this document';

  @override
  String get vidSignAcknowledgeTitle => 'Before you sign';

  @override
  String get vidSignAcknowledgeClose => 'Close this statement';

  @override
  String get vidSignAcknowledgeConfirm => 'I acknowledge this';

  @override
  String get vidSignAcknowledgeMissing =>
      'We couldn\'t load the statement you need to acknowledge. Get in touch — your notary can continue this with you.';

  @override
  String get vidSignAcknowledging => 'Recording your acknowledgement…';

  @override
  String get vidSignOpening => 'Opening the signing page…';

  @override
  String get vidSignFailed =>
      'We couldn\'t open the signing page. Your notary is still here — get in touch and they\'ll continue with you.';

  @override
  String get vidSignSignInRequired =>
      'The signing page asked you to sign in again. Close it, sign out and back in, then try again.';

  @override
  String get vidSignClose => 'Close signing';

  @override
  String get vidSignNotReady =>
      'Your notary hasn\'t started signing yet. They\'ll ask when the document is ready.';

  @override
  String vidSignWaitingTurn(String name) {
    return 'Waiting for $name to sign first. We\'ll tell you the moment it\'s your turn.';
  }

  @override
  String get vidSignWaitingTurnUnknown =>
      'Another signer is going first. We\'ll tell you the moment it\'s your turn.';

  @override
  String vidSignProgress(num signed, num total) {
    return '$signed of $total signatures done';
  }

  @override
  String get vidSignRecording => 'Recording your signature…';

  @override
  String get vidSignRecorded =>
      'Your signature is recorded. The next signer can go ahead.';

  @override
  String get vidSignRecordedLast =>
      'Your signature is recorded. Everyone has signed.';

  @override
  String get vidSignNotRecorded =>
      'The signing page closed without recording a signature. Nothing is lost — you can open it and sign again.';

  @override
  String get vidSignDeclinedByParty =>
      'Someone declined this document, so it can\'t be notarised. Your notary is still here and will explain what happens next.';

  @override
  String get vidSignWaitingNotary =>
      'Your signature is recorded. Your notary is signing now, and the notarial book opens straight after.';

  @override
  String get vidDocumentPreparing => 'Getting your notarised document…';

  @override
  String get vidDocumentReady =>
      'Your notarised document is ready to save or share.';

  @override
  String get vidSignAllDone =>
      'Everyone has signed. Your notary is completing the notarisation now.';

  @override
  String get vidSignAwaitingPlot =>
      'The notary is still setting up where the signatures go. Your button appears here the moment it\'s ready.';

  @override
  String get vidSignNotAssigned =>
      'You\'re not one of the signers on this document, so there\'s nothing for you to sign. You can stay in the session.';

  @override
  String get enbTitle => 'Notarial book entry';

  @override
  String get enbClose => 'Close notarial book entry';

  @override
  String enbEntryOf(String entryNumber, String documentTitle) {
    return 'Entry $entryNumber — $documentTitle';
  }

  @override
  String get enbRolePrincipal => 'Principal';

  @override
  String get enbRoleWitness => 'Witness';

  @override
  String enbCoversAll(int count) {
    return 'Signing here records all $count of your entries in this session at once.';
  }

  @override
  String get enbAcknowledge =>
      'I have read and acknowledge the foregoing statement.';

  @override
  String get enbUsesDocumentSignature =>
      'The signature you made on the document is used for this entry too. You don\'t need to draw it again.';

  @override
  String get enbSubmit => 'Sign the book entry';

  @override
  String get enbSubmitting => 'Recording your signature…';

  @override
  String get enbNeedsAcknowledgement =>
      'Tick the box above to confirm you\'ve read the statement.';

  @override
  String get enbNeedsSignature =>
      'Draw your signature above, then choose \"Use this signature\".';

  @override
  String get enbNothingPending =>
      'There\'s nothing waiting for your signature in the notarial book.';

  @override
  String get enbNextStep =>
      'Your document signature is recorded. One step left: the notarial book entry.';

  @override
  String get enbOpen => 'Sign the notarial book';

  @override
  String get enbSignatureLost =>
      'We couldn\'t save the signature you drew. Clear it and draw it once more.';

  @override
  String get enbSigned =>
      'Your notarial book entry is signed. That\'s everything you needed to do.';

  @override
  String get vidSessionTitle => 'Notary Session';

  @override
  String get vidSessionSecure => 'Secure';

  @override
  String vidTimeLeft(String time) {
    return '$time left';
  }

  @override
  String vidTimeLeftSpoken(int minutes) {
    String _temp0 = intl.Intl.pluralLogic(
      minutes,
      locale: localeName,
      other: '$minutes minutes left in this session',
      one: '1 minute left in this session',
      zero: 'Less than a minute left in this session',
    );
    return '$_temp0';
  }

  @override
  String vidTimeWarning(int minutes) {
    String _temp0 = intl.Intl.pluralLogic(
      minutes,
      locale: localeName,
      other: '$minutes minutes left.',
      one: '1 minute left.',
      zero: 'Less than a minute left.',
    );
    return '$_temp0 Finish signing: the session ends on its own when time is up.';
  }

  @override
  String get vidTimeUpSpoken => 'Time is up in this session';

  @override
  String get vidTimeUp =>
      'Time is up. Your notary can add 30 minutes, or the session ends shortly.';

  @override
  String vidExtTitle(int amount) {
    return 'Add 30 minutes for ₱$amount';
  }

  @override
  String vidExtBody(int amount) {
    return 'The next 30 minutes start after the ₱$amount is paid.';
  }

  @override
  String get vidExtPayOnline => 'Pay online';

  @override
  String get vidExtPayDirect => 'Pay the notary directly';

  @override
  String get vidExtPayCash => 'Pay cash';

  @override
  String vidExtCashClient(int amount) {
    return 'The next 30 minutes start after your notary confirms the ₱$amount cash.';
  }

  @override
  String vidExtCashNotary(int amount) {
    return 'The next 30 minutes start when you confirm the ₱$amount cash.';
  }

  @override
  String vidExtCashReceived(int amount) {
    return '₱$amount received';
  }

  @override
  String vidExtNotaryWaiting(int amount) {
    return 'Waiting for the client to pay ₱$amount. The next 30 minutes start after that payment.';
  }

  @override
  String vidExtDirectClient(int amount) {
    return 'Send ₱$amount to your notary\'s account, then send the receipt here.';
  }

  @override
  String get vidExtSendReceipt => 'Send your receipt';

  @override
  String get vidExtDirectSent =>
      'Receipt sent. Waiting for your notary to check it.';

  @override
  String vidExtDirectRejected(String reason) {
    return 'Your notary could not confirm the receipt: $reason';
  }

  @override
  String get vidExtSendAnother => 'Send another receipt';

  @override
  String get vidExtNotaryAwaitingReceipt =>
      'Waiting for the client\'s receipt.';

  @override
  String vidExtNotaryReceipt(String reference) {
    return 'The client sent a receipt (reference $reference).';
  }

  @override
  String vidExtConfirmReceipt(int amount) {
    return 'Confirm ₱$amount';
  }

  @override
  String get shellErrorSessionFeeTitle => 'This session isn\'t fully paid';

  @override
  String get shellErrorSessionFeeBody =>
      'Pay the session fee, including any extra 30 minutes your notary added, and then you can open the document.';

  @override
  String get vidExtPromptTitle => 'Add another 30 minutes?';

  @override
  String vidExtPromptBody(int amount) {
    return 'This block has ended. The next 30 minutes start after the client pays ₱$amount, and 1 Qredit is charged when that payment is received.';
  }

  @override
  String get vidExtPromptAdd => 'Add 30 minutes';

  @override
  String get vidExtPromptNotNow => 'Not now';

  @override
  String get vidExtRejectReceipt => 'Reject receipt';

  @override
  String get vidExtReceiptIntro =>
      'Your notary asked to be paid directly. Send the amount below, then upload your receipt so they can add the next 30 minutes.';

  @override
  String get vidExtLater => 'Later';

  @override
  String vidSessionElapsed(String duration) {
    return 'In session for $duration';
  }

  @override
  String get vidControlMute => 'Mute';

  @override
  String get vidControlUnmute => 'Unmute';

  @override
  String get vidControlCamera => 'Camera';

  @override
  String get vidControlCameraOff => 'Camera off';

  @override
  String get vidControlSpeaker => 'Speaker';

  @override
  String get vidControlHelp => 'Help';

  @override
  String get vidControlEnd => 'End';

  @override
  String get vidLeaveTitle => 'Leave this session?';

  @override
  String get vidLeaveConsequence =>
      'The notarization isn\'t finished. If you leave now you\'ll need to rejoin or book again.';

  @override
  String get vidLeaveConfirm => 'Leave the session';

  @override
  String get vidLeaveStay => 'Stay in the session';

  @override
  String get vidReconnectingTitle => 'Reconnecting…';

  @override
  String get vidReconnectingBody =>
      'Your connection dropped. We\'re getting you back in — stay on this screen. Your appointment is safe.';

  @override
  String vidReconnectingAttempt(num attempt, num total) {
    return 'Attempt $attempt of $total';
  }

  @override
  String get vidNotaryCheckingEndTitle =>
      'Checking whether your notary ended the session';

  @override
  String get vidLawyerCheckingEndTitle =>
      'Checking whether your lawyer ended the session';

  @override
  String get vidCheckingEndBody => 'One moment, please stay here.';

  @override
  String get vidNotaryDroppedTitle => 'Your notary has left the room';

  @override
  String get vidNotaryDroppedBody =>
      'Stay here. They may rejoin. Your appointment is safe.';

  @override
  String get vidReconnectFailedTitle => 'We couldn\'t get you back in';

  @override
  String get vidReconnectFailedBody =>
      'Your appointment hasn\'t been lost. Rejoin when you\'re ready, or we can help you rebook.';

  @override
  String get vidRejoin => 'Rejoin the session';

  @override
  String get vidRecordingTitle => 'This session will be recorded';

  @override
  String get vidRecordingBody =>
      'The Rules on Electronic Notarization require the notary to record the session and keep it. The recording belongs to the notary, not to you or to us.';

  @override
  String get vidRecordingAcknowledge =>
      'I understand this session will be recorded';

  @override
  String get vidBatteryLowTitle => 'Your battery is getting low';

  @override
  String get vidBatteryLowBody =>
      'Plug in if you can. If your phone dies you can rejoin — the appointment won\'t be lost.';

  @override
  String get vidSignTitle => 'Review & Sign';

  @override
  String get vidSignAdd => 'Add my signature';

  @override
  String get vidSignLater => 'I\'ll sign later';

  @override
  String get vidSignClear => 'Clear and start again';

  @override
  String get vidSignConfirm => 'Use this signature';

  @override
  String get vidSignConfirmed => 'Signature saved';

  @override
  String get vidSignConfirmedNote => 'Drawing again replaces it.';

  @override
  String get vidSignEmptyReason =>
      'Draw your signature above, then we\'ll save it.';

  @override
  String get vidSignInstruction =>
      'Sign inside the box with your finger. Take your time — you can clear it and start again as often as you like.';

  @override
  String get vidSignSemantics => 'Signature area. Draw with your finger.';

  @override
  String get vidSignTapAlternative =>
      'If drawing is difficult, ask the notary and they\'ll help you another way.';

  @override
  String get vidEndedTitle => 'Your session is finished';

  @override
  String get vidSignConsultationViewOnlyLawyer =>
      'This is a consultation. Your client\'s documents are view only here, and there\'s nothing to sign.';

  @override
  String get vidSignConsultationViewOnly =>
      'This is a consultation. Your lawyer goes through your documents with you, and there\'s nothing to sign.';

  @override
  String get vidConsultationDocumentsTitle => 'Documents';

  @override
  String vidConsultationDocumentOpen(String name) {
    return 'Open $name';
  }

  @override
  String vidConsultationDocumentNotViewable(String name) {
    return '$name can\'t be opened here. You\'ll find it in My requests.';
  }

  @override
  String get vidSessionTitleConsultation => 'Consultation';

  @override
  String get vidLawyerNotJoinedTitle => 'Waiting for your lawyer to join';

  @override
  String get vidLawyerDroppedTitle => 'Your lawyer has left the room';

  @override
  String get vidLawyerScreenShareNotice =>
      'Your lawyer is sharing their screen';

  @override
  String get vidLeaveConsequenceConsultation =>
      'The consultation isn\'t finished. If you leave now, you can rejoin while its time lasts.';

  @override
  String get vidConsultationDocumentsHint =>
      'Share a document with your lawyer while you talk. You can send a PDF, a Word (.docx) file or a photo (JPG or PNG), up to 25 MB.';

  @override
  String get vidConsultationDocumentsHintLawyer =>
      'Documents your client shares during the consultation appear here.';

  @override
  String get vidConsultationShareAction => 'Share a document';

  @override
  String get vidConsultationShareSending => 'Sending your document';

  @override
  String vidConsultationShareDone(String name) {
    return '$name is shared. Your lawyer can see it now.';
  }

  @override
  String get vidConsultationShareTypeTitle => 'What is this document?';

  @override
  String get vidConsultationShareTypeHint =>
      'Pick the type you booked this consultation for.';

  @override
  String get vidConsultationShareTypeCancel => 'Cancel';

  @override
  String get vidConsultationShareNotInSession =>
      'Documents can only be shared while the consultation is in progress.';

  @override
  String get vidConsultationShareTooLarge =>
      'That file is bigger than 25 MB. Compress it or choose a smaller one.';

  @override
  String get vidConsultationShareDuplicate =>
      'That document is already in this consultation.';

  @override
  String get vidConsultationShareRateLimit =>
      'You\'re sharing too quickly. Wait a minute, then try again.';

  @override
  String get vidConsultationShareUnsupported =>
      'Share a PDF, a Word (.docx) file or a JPG or PNG photo.';

  @override
  String get vidConsultationShareLegacyWord =>
      'Old Word (.doc) files can\'t be shared. Save it as .docx or PDF and try again.';

  @override
  String get vidConsultationShareEmpty =>
      'That file is empty. Choose another one.';

  @override
  String get vidConsultationShareFailed =>
      'We couldn\'t share that document. Check your connection and try again.';

  @override
  String get vidEndedConsultationTitle =>
      'This consultation session is complete.';

  @override
  String get vidEndedConsultationBody =>
      'Your receipt and the session details stay available. You\'ll find this consultation in My requests.';

  @override
  String get vidEndedBody =>
      'The notary is completing your document now. We\'ll notify you the moment it\'s ready, and you\'ll find it in your documents.';

  @override
  String get vidEndedReadyBody =>
      'Your document is notarised. Read or download it below. You\'ll also find it in your documents.';

  @override
  String get vidEndedAllSigned => 'Everyone has signed.';

  @override
  String get vidEndedDocumentReady => 'Your notarised document is ready.';

  @override
  String get vidEndedUnfinishedBody =>
      'Signing wasn\'t finished before the session ended, so there\'s no notarised document from it. If you still need it notarised, ask your notary or get help.';

  @override
  String get vidEndedDeclinedBody =>
      'Someone declined this document, so it couldn\'t be notarised.';

  @override
  String get vidEndedUnknownBody =>
      'Check your documents for how your request stands.';

  @override
  String vidEndedWhen(String window) {
    return 'This usually takes $window.';
  }

  @override
  String get vidSessionUnavailableTitle => 'We couldn\'t start this session';

  @override
  String get vidSessionUnavailableBody =>
      'The video wouldn\'t open. Go back to your document and join again — if it keeps happening, get in touch and we\'ll sort it out with you.';

  @override
  String get notCentreEyebrow => 'Stay informed';

  @override
  String get notCentreSubtitle =>
      'Updates on your documents, sessions, payments and more.';

  @override
  String get notCentreTitle => 'Notifications';

  @override
  String get notMarkAllRead => 'Mark all as read';

  @override
  String get notSectionToday => 'Today';

  @override
  String get notSectionEarlier => 'Earlier';

  @override
  String get notUnread => 'Unread';

  @override
  String get notRead => 'Read';

  @override
  String get notEmptyTitle => 'Nothing to catch up on';

  @override
  String get notEmptyBody =>
      'When your notary is ready or your document arrives, we\'ll tell you here.';

  @override
  String get notEmptyBodyWhileAsking => 'New updates will show up here.';

  @override
  String get notEmptyBodyLawyer =>
      'When a client sends a request or books a session, we\'ll tell you here.';

  @override
  String get notRefreshFailed =>
      'We couldn\'t check for new notifications. Pull down to try again.';

  @override
  String get notNoUnreadTitle => 'You\'re all caught up';

  @override
  String get notNoUnreadBody =>
      'Everything here has been read. Tap All to see them.';

  @override
  String get notPrePromptTitle => 'Shall we let you know?';

  @override
  String get notPrePromptBody =>
      'We\'ll send you a message when your notary is ready and when your document arrives. Nothing else, no offers, no reminders you didn\'t ask for.';

  @override
  String get notPrePromptBodyConsultation =>
      'We\'ll send you a message when your lawyer is ready. Nothing else, no offers, no reminders you didn\'t ask for.';

  @override
  String get notPrePromptBodyLawyer =>
      'We\'ll send you a message when a client sends you a request, when a client books and pays, and when someone writes to you. Nothing else, no offers, no reminders you didn\'t ask for.';

  @override
  String get notCategoryConsultation => 'Your consultation';

  @override
  String get notCategoryLawyer => 'Your appointments';

  @override
  String get notPrePromptAllow => 'Yes, tell me';

  @override
  String get notPrePromptDecline => 'Not now';

  @override
  String get notCategorySession => 'Your notary session';

  @override
  String get notCategoryDocument => 'Your documents';

  @override
  String get notCategoryInvitation => 'Invitations to sign';

  @override
  String get notCategoryMessage => 'Messages';

  @override
  String get notCategoryAccount => 'Your account';

  @override
  String get notQuietHours => 'Quiet hours';

  @override
  String notQuietHoursRange(String from, String to) {
    return 'No messages between $from and $to.';
  }

  @override
  String get notQuietHoursFrom => 'From';

  @override
  String get notQuietHoursTo => 'To';

  @override
  String get notQuietHoursSameTime =>
      'Start and end can\'t be the same time. Choose a different time.';

  @override
  String get notQuietHoursOverrideLabel => 'Let urgent session alerts through';

  @override
  String get notQuietHoursOverride =>
      'We\'ll still tell you when your notary is ready — that one can\'t wait.';

  @override
  String get notMessageArrivedTitle => 'New message';

  @override
  String get notMessageArrivedBody => 'The NotarioPH team sent you a message.';

  @override
  String get notLockScreenTitle => 'NotarioPH';

  @override
  String get notLockScreenBody =>
      'You have a new message. Open NotarioPH to read it.';

  @override
  String get notLockScreenUpdateBody =>
      'You have an update. Open NotarioPH to see it.';

  @override
  String get notAlertBookedTitle => 'Your session is booked';

  @override
  String get notAlertBookedBody => 'Open it to see when it is and how to join.';

  @override
  String get notAlertClientPaidTitle => 'A session is booked';

  @override
  String get notAlertClientPaidBody =>
      'Your client has paid. See it in your appointments.';

  @override
  String get notAlertRoomOpenTitle => 'Your session is ready';

  @override
  String get notAlertRoomOpenBody =>
      'The room is open. Join when you\'re ready.';

  @override
  String get notAlertSessionDoneTitle => 'Your session is complete';

  @override
  String get notAlertSessionDoneBody => 'See what happens next in Documents.';

  @override
  String get notAlertYourTurnTitle => 'It\'s your turn to sign';

  @override
  String get notAlertYourTurnBody => 'Join the session now.';

  @override
  String get notAlertAcceptedTitle => 'Your request was accepted';

  @override
  String get notAlertAcceptedBody =>
      'It\'s being reviewed. We\'ll tell you when your quote is ready.';

  @override
  String get notAlertQuoteReadyTitle => 'Your quote is ready';

  @override
  String get notAlertQuoteReadyBody => 'Review it and choose what to do next.';

  @override
  String get notAlertNewRequestTitle => 'A new request is waiting';

  @override
  String get notAlertDirectRequestTitle => 'A request was sent to you';

  @override
  String get notAlertNewRequestBody => 'Open your appointments to review it.';

  @override
  String get notAlertIdentityTitle => 'Your identity check is back';

  @override
  String get notAlertIdentityBody => 'Open the app to see the result.';

  @override
  String get notUnavailableTitle => 'We can\'t send you messages yet';

  @override
  String get notUnavailableBody =>
      'Sending notifications isn\'t switched on yet. Keep an eye on your documents list — everything shows up there too.';

  @override
  String get notBlockedTitle => 'Notifications are turned off';

  @override
  String get notBlockedBody =>
      'Your phone is blocking notifications from this app. To get them, turn them on in your phone\'s settings.';

  @override
  String get notOpenSystemSettings => 'Open settings';

  @override
  String get delCompletedTitle => 'Your document has been notarized!';

  @override
  String get delCompletedBody => 'A copy has been saved to your documents.';

  @override
  String get delViewDocument => 'View document';

  @override
  String get delDownload => 'Download';

  @override
  String get delShare => 'Share';

  @override
  String get delView => 'Read here';

  @override
  String get delViewOpening => 'Opening your document…';

  @override
  String get delDownloadSaving => 'Saving to this device…';

  @override
  String get delViewerUnreadableTitle => 'This copy could not be opened';

  @override
  String get delViewerUnreadableBody =>
      'The file is saved on this device but could not be displayed. Download it again, or open it from the share sheet.';

  @override
  String get delViewerOriginalNotice =>
      'This is the document as uploaded, not the notarized copy.';

  @override
  String get delNotReadyTitle => 'Your sealed copy is still being prepared';

  @override
  String get delNotReadyBody =>
      'The notarization is finished. Publishing the sealed PDF usually takes a few moments — try again shortly.';

  @override
  String get delSavedConfirmation => 'Saved to this phone.';

  @override
  String get delSavedBody =>
      'You can open it without a connection, or use Share to send a copy.';

  @override
  String get delBackToHome => 'Back to Home';

  @override
  String get delCompletedTitleNotary => 'This document has been notarized';

  @override
  String get delCompletedBodyNotary =>
      'You can read, download or share the sealed copy here.';

  @override
  String get delBackToAppointments => 'Back to appointments';

  @override
  String get delDocumentTitle => 'Your notarized document';

  @override
  String get delDetailsHeading => 'Notarial details';

  @override
  String get delDetailNotary => 'Notarized by';

  @override
  String get delDetailDate => 'Date notarized';

  @override
  String get delDetailActNumber => 'Act number';

  @override
  String get delRegisterHeading => 'Notarial register entry';

  @override
  String get delRegisterDoc => 'Doc. No.';

  @override
  String get delRegisterPage => 'Page No.';

  @override
  String get delRegisterBook => 'Book No.';

  @override
  String get delRegisterSeries => 'Series of';

  @override
  String get delVerificationHeading => 'Proof this is real';

  @override
  String get delVerificationReference => 'Verification code';

  @override
  String get delVerifyScreenExplainer =>
      'Enter the reference printed on a notarized document to confirm it was notarized. Anyone can check it, without opening the document.';

  @override
  String get delVerificationExplainer =>
      'Anyone can enter this code on the NotarioPH website to confirm this document was notarized — without opening the document itself.';

  @override
  String get delCopyReference => 'Copy code';

  @override
  String get delCopiedConfirmation => 'Code copied.';

  @override
  String get delCheckNow => 'Check it now';

  @override
  String get delVerifiedTitle => 'Confirmed notarized';

  @override
  String delVerifiedBody(String notary, String date) {
    return 'The registry confirms this document was notarized by $notary on $date.';
  }

  @override
  String get delVerifiedBodyPlain =>
      'The registry confirms this document was notarized.';

  @override
  String get delNotVerifiedTitle => 'This does not match the registry';

  @override
  String get delNotVerifiedBody =>
      'The registry has no record matching this code, or the document has changed since it was notarized. Contact us before relying on it.';

  @override
  String get delUncheckedTitle => 'We couldn\'t check just now';

  @override
  String get delUncheckedBody =>
      'This doesn\'t mean anything is wrong with your document — the verification service didn\'t answer. Try again in a moment.';

  @override
  String get delChecking => 'Checking this code against the registry…';

  @override
  String get delOfflineNotice =>
      'You\'re offline. You can still read this document; checking the code needs a connection.';

  @override
  String delDownloadedAt(String date) {
    return 'Saved to this phone on $date';
  }

  @override
  String get delDownloadUnavailableTitle =>
      'We can\'t save it to your phone yet';

  @override
  String get delDownloadUnavailableBody =>
      'Downloading isn\'t switched on yet. Your document stays here and we\'ll email you a copy.';

  @override
  String get delShareUnavailableTitle => 'We can\'t open the share sheet yet';

  @override
  String get delShareUnavailableBody =>
      'Sharing needs a saved copy of the document, and saving isn\'t switched on yet. You can copy the verification code and send that instead.';

  @override
  String get delSignedPending => 'Signed documents arrive here too';

  @override
  String get delSignedPendingBody =>
      'When signing is available, a signed document will appear on this screen in the same way. What it shows will depend on the service chosen.';

  @override
  String get proTitle => 'Your profile';

  @override
  String get proLead => 'This is what NotarioPH holds about you.';

  @override
  String get proSectionName => 'Legal name';

  @override
  String get proSectionContact => 'Contact details';

  @override
  String get proSectionAddress => 'Home address';

  @override
  String get proSectionAccount => 'Account';

  @override
  String get proFieldFirstName => 'First name';

  @override
  String get proFieldMiddleName => 'Middle name';

  @override
  String get proFieldLastName => 'Last name';

  @override
  String get proFieldEmail => 'Email address';

  @override
  String get proFieldPhone => 'Mobile number';

  @override
  String get proFieldStreet => 'Street address';

  @override
  String get proFieldBarangay => 'Barangay';

  @override
  String get proFieldCityProvince => 'City or province';

  @override
  String get proFieldAccountType => 'Account type';

  @override
  String get proNotSet => 'Not set';

  @override
  String get proEmailConfirmed => 'Confirmed';

  @override
  String get proEmailUnconfirmed => 'Not confirmed yet';

  @override
  String get proOpenFromSettings => 'See your details';

  @override
  String get setTitle => 'Settings';

  @override
  String get setSectionDisplay => 'How the app looks';

  @override
  String get setSectionFeedback => 'Sounds and vibration';

  @override
  String get setSectionPrivacy => 'Privacy and my data';

  @override
  String get setSectionAccount => 'Notifications and privacy';

  @override
  String get setSectionSignIn => 'Signing in';

  @override
  String get setMfaTitle => 'Email code at sign-in';

  @override
  String get setMfaOn =>
      'You\'ll be asked for a code by email each time you sign in.';

  @override
  String get setMfaOff => 'Signing in won\'t ask for an email code.';

  @override
  String get setMfaChecking => 'Checking this setting…';

  @override
  String get setMfaUnavailable => 'We couldn\'t read this setting just now.';

  @override
  String get setMfaVerifiedNow => 'Verified for this sign-in.';

  @override
  String get setMfaVerifyNeeded => 'A code is still needed for this sign-in.';

  @override
  String get setMfaTurnedOn => 'Email codes are on.';

  @override
  String get setMfaTurnedOff => 'Email codes are off.';

  @override
  String get setMfaChangeFailed =>
      'We couldn\'t change that setting. Please try again.';

  @override
  String get setSectionAbout => 'About this app';

  @override
  String get setAppearance => 'Appearance';

  @override
  String get setAppearanceSubtitle => 'Light appearance';

  @override
  String get setAppearanceChoose => 'Appearance';

  @override
  String get setAppearanceApplies =>
      'NotarioPH uses the approved light appearance.';

  @override
  String get setAppearanceSystem => 'Match my device';

  @override
  String get setAppearanceLight => 'Light';

  @override
  String get setAppearanceDark => 'Dark';

  @override
  String get setLanguage => 'Language';

  @override
  String get setLanguageChoose => 'Choose your language';

  @override
  String get setLanguageApplies =>
      'The app changes language straight away. You can change it back any time.';

  @override
  String get setNotifications => 'Notifications';

  @override
  String get setNotificationsIntro =>
      'Choose what we tell you about. For now, alerts only arrive while the app is open.';

  @override
  String get notOpenPreferences => 'Notification settings';

  @override
  String get setNotificationsSubtitle => 'Manage what we send you';

  @override
  String get setHaptics => 'Vibration';

  @override
  String get setHapticsSubtitle => 'A short buzz when something finishes.';

  @override
  String get setSounds => 'Sounds';

  @override
  String get setSoundsSubtitle => 'A short tone when something finishes.';

  @override
  String get setPrivacySubtitle => 'Consents, my data, delete account';

  @override
  String get setLegal => 'Terms and Privacy Notice';

  @override
  String get setLegalSubtitle => 'The documents you agreed to';

  @override
  String get legalIndexNote =>
      'The same documents published on the website, word for word.';

  @override
  String legalEffective(String date) {
    return 'Effective $date';
  }

  @override
  String get legalIntroMore => 'Show the full introduction';

  @override
  String get legalIntroLess => 'Hide the full introduction';

  @override
  String get legalSectionsHeading => 'What\'s in this document';

  @override
  String get legalSectionHint => 'Tap to read this part';

  @override
  String get legalSectionHintOpen => 'Tap to close this part';

  @override
  String get legalDocumentUnknown =>
      'We couldn\'t find that document. Both are listed here.';

  @override
  String get setSignOutPartial =>
      'You\'re signed out, but some information couldn\'t be removed from this device. Please get in touch if you\'re using a shared phone.';

  @override
  String setVersion(String version, String build) {
    return 'Version $version ($build)';
  }

  @override
  String get setContact => 'Contact us';

  @override
  String get setSignOut => 'Sign out';

  @override
  String get setSignOutConfirmTitle => 'Sign out of NotarioPH?';

  @override
  String get setSignOutConfirmBody =>
      'Your documents and messages will be removed from this phone. They stay safe in your account, and you\'ll see them again when you sign back in.';

  @override
  String get setProfileVerified => 'Identity verified';

  @override
  String get setProfileUnverified => 'Identity not verified yet';

  @override
  String get setProfileUnderReview => 'ID being checked. We\'ll notify you.';

  @override
  String get setProfileVerify => 'Verify my identity';

  @override
  String get setProfileNameUnavailable => 'Your account';

  @override
  String get setLegalNameEdit => 'Change my legal name';

  @override
  String get setLegalNameWarning =>
      'Changing your legal name may mean verifying your identity again, because the name on your documents has to match your ID.';

  @override
  String get setRightsHeading => 'Your rights over your data';

  @override
  String get setRightConsents => 'See what I agreed to';

  @override
  String get setRightConsentsConsequence =>
      'Shows the date you agreed and what each agreement covers. Nothing changes by looking.';

  @override
  String get setRightWithdraw => 'Withdraw an agreement';

  @override
  String get setRightWithdrawConsequence =>
      'Some agreements can\'t be withdrawn while a notarization is in progress, because the law requires us to keep the record. We\'ll tell you which before anything changes.';

  @override
  String get setRightCopy => 'Get a copy of my data';

  @override
  String get setRightCopyConsequence =>
      'We\'ll prepare a file with the information we hold about you and tell you when it\'s ready. Nothing is deleted.';

  @override
  String get setRightDelete => 'Delete my account';

  @override
  String get setRightDeleteConsequence =>
      'Your account and everything in it are removed. Notarized documents already issued stay valid, and we may have to keep the notarial record — the law requires it. This can\'t be undone.';

  @override
  String get setDeleteAccountSubtitle =>
      'Ask us to remove your account and its data';

  @override
  String get setDeleteConfirmTitle => 'Delete your NotarioPH account?';

  @override
  String get setDeleteFailed =>
      'We couldn\'t send your request. You\'re still signed in. Try again, or contact us.';

  @override
  String get setReceiptDone => 'Done';

  @override
  String get setRightsUnavailableTitle =>
      'These requests aren\'t switched on yet';

  @override
  String get setRightsUnavailableBody =>
      'Your rights still apply. Contact us and we\'ll take your request and send you a receipt.';

  @override
  String get setReceiptTitle => 'We\'ve got your request';

  @override
  String setReceiptBody(String reference) {
    return 'Reference $reference. Keep this — it\'s how you can ask us about your request.';
  }

  @override
  String setConsentRecordedOn(String date) {
    return 'Agreed on $date';
  }

  @override
  String get setConsentsUnavailable =>
      'We can\'t show your agreements here yet. Contact us and we\'ll send you what we hold.';

  @override
  String get commonSelected => 'Selected';

  @override
  String get helpTitle => 'Help Centre';

  @override
  String get helpChat => 'Chat with support';

  @override
  String get helpChatSubtitle => 'Get real-time help from our team.';

  @override
  String get helpCall => 'Call us';

  @override
  String get helpLead => 'We\'re here to help.';

  @override
  String get helpIntro =>
      'Get support, find answers, and make the most of your NotarioPH experience.';

  @override
  String get helpCallSubtitle => 'Speak with a support specialist.';

  @override
  String get helpChatOnline => 'Online now';

  @override
  String get helpChatOpeningTitle => 'Connecting you with support';

  @override
  String get helpChatOpeningBody =>
      'We\'re finding someone to help you. This takes a moment.';

  @override
  String get helpChatOpeningCancel => 'Not now';

  @override
  String get helpChatUnavailableTitle => 'No one is on chat right now';

  @override
  String get helpChatUnavailableCallBody =>
      'Call us instead and someone will pick up during support hours.';

  @override
  String get helpChatUnavailableMessageBody =>
      'Try again in a little while. You can also leave us a message from the Help screen.';

  @override
  String get helpChatFailedTitle => 'We couldn\'t start the chat';

  @override
  String get helpChatFailedBody =>
      'Nothing you did caused this. Try again, or call us and we\'ll pick it up from there.';

  @override
  String get helpSupportHoursTitle => 'Support Hours';

  @override
  String get helpSupportHoursResponse =>
      'We aim to respond to all inquiries within 1 business day.';

  @override
  String get helpCommonQuestions => 'Common questions';

  @override
  String get helpFaqBrowse => 'More questions';

  @override
  String get helpFaqBrowseSubtitle =>
      'The full list from the NotarioPH website';

  @override
  String get helpFaqBrowseIntro =>
      'The same answers the website publishes, word for word.';

  @override
  String get helpFaqRelated => 'Related answer';

  @override
  String get helpAboutThisScreen => 'About this screen';

  @override
  String get helpRefresher => 'How NotarioPH works';

  @override
  String get helpStillStuck => 'Still stuck?';

  @override
  String get helpOfflineNotice =>
      'You\'re offline. You can still read the help below.';

  @override
  String get helpTopicGettingStartedTitle => 'Getting started';

  @override
  String get helpTopicGettingStartedBody =>
      'NotarioPH lets you get a document notarized without going anywhere. You take photos of it, we check who you are, and a notary meets you by video. Each step tells you what to do next.';

  @override
  String get helpTopicSigningInTitle => 'Signing in';

  @override
  String get helpTopicSigningInBody =>
      'Use the email address you signed up with. We send a code to that address instead of asking for a password. If the code does not arrive, wait a minute and ask for a new one.';

  @override
  String get helpTopicYourDetailsTitle => 'Your name and email';

  @override
  String get helpTopicYourDetailsBody =>
      'Use your full legal name, spelled the way it is on your ID. The notary has to match them. You can fix a spelling later, but a new name may mean checking your ID again.';

  @override
  String get helpTopicEmailVerificationTitle => 'Checking your email';

  @override
  String get helpTopicEmailVerificationBody =>
      'We send you a six-digit code. Type it in to show the address is yours. The code lasts a few minutes. Look in your spam folder if you cannot find it.';

  @override
  String get helpTopicIdentityVerificationTitle => 'Proving who you are';

  @override
  String get helpTopicIdentityVerificationBody =>
      'The law says a notary must know who signed. You take a photo of your ID and a short video of your face. We compare the two. Your photos are stored safely and are not shared.';

  @override
  String get helpTopicAccountRecoveryTitle => 'Getting back in';

  @override
  String get helpTopicAccountRecoveryBody =>
      'If you cannot get in, we email you a link to set a new password. The link only works for a short time. Ask for a new one if it has run out.';

  @override
  String get helpTopicHomeTitle => 'Your home screen';

  @override
  String get helpTopicHomeBody =>
      'Home shows what you have going on. Start a new notarization from the button at the top. Anything you have sent us appears below it.';

  @override
  String get helpTopicDocumentsTitle => 'Your documents';

  @override
  String get helpTopicDocumentsBody =>
      'Every document you send us is here, with what is happening to it. Tap one to read it, rename it or remove it. A document being checked cannot be opened yet.';

  @override
  String get helpTopicNotarizationRequestTitle => 'Asking for a notary';

  @override
  String get helpTopicNotarizationRequestBody =>
      'Tell us what kind of notarial act you need and when you are free. We show the fee before you pay. A notary is then matched to you.';

  @override
  String get helpTopicPaymentTitle => 'Paying';

  @override
  String get helpTopicPaymentBody =>
      'You pay before the session. The screen shows the fee and any charges. If a payment fails, nothing is taken and you can try again.';

  @override
  String get helpTopicVideoSessionTitle => 'Your video session';

  @override
  String get helpTopicVideoSessionBody =>
      'You meet the notary by video. Make sure your face is lit and your phone is charged. The session is recorded because the law requires it. You sign on screen at the end.';

  @override
  String get helpTopicSigningTitle => 'Signing a document';

  @override
  String get helpTopicSigningBody =>
      'Signing without a notary is not ready yet. If your document needs a notary, you can ask for one now. Contact us if you are not sure which you need.';

  @override
  String get helpTopicInvitationsTitle => 'Being asked to sign';

  @override
  String get helpTopicInvitationsBody =>
      'Someone can invite you to sign their document. Open the link they sent you. If it has run out or was cancelled, ask them to send a new one.';

  @override
  String get helpTopicDeliveryTitle => 'Your finished document';

  @override
  String get helpTopicDeliveryBody =>
      'When it is done you can read it, save it and send it on. It carries a code anyone can check to see the notarization is real. The code does not show them the document.';

  @override
  String get helpTopicNotificationsTitle => 'Messages from us';

  @override
  String get helpTopicNotificationsBody =>
      'We tell you when your notary is ready and when your document is done. You choose what we send you in Settings. We never send offers.';

  @override
  String get helpTopicSettingsTitle => 'Settings';

  @override
  String get helpTopicSettingsBody =>
      'Make the text bigger, choose your language, and pick what we tell you about. Every change happens straight away and is remembered.';

  @override
  String get helpTopicPrivacyTitle => 'Your data';

  @override
  String get helpTopicPrivacyBody =>
      'You can see what you agreed to, ask for a copy of what we hold, and ask us to delete your account. We explain what each one does before you choose.';

  @override
  String get helpTopicHelpTitle => 'Help';

  @override
  String get helpTopicHelpBody =>
      'Chat or call us any time during opening hours. The questions below cover what people ask most. Each screen also has help for that step.';

  @override
  String get helpFaqJuratQuestion => 'What is a jurat?';

  @override
  String get helpFaqJuratAnswer =>
      'A jurat is a notarial act where you swear that what your document says is true. You sign it in front of the notary. It is used for affidavits and sworn statements.';

  @override
  String get helpFaqCostQuestion => 'How much does notarization cost?';

  @override
  String get helpFaqCostAnswer =>
      'The fee depends on the act. We show you the exact amount before you pay, and nothing is charged until you agree to it.';

  @override
  String get helpFaqLegalQuestion => 'Is online notarization legal?';

  @override
  String get helpFaqLegalAnswer =>
      'Yes. The Supreme Court allows notarization by video in the Philippines. The notary must see you, check your ID and keep a record of the session.';

  @override
  String get helpFaqIdsQuestion => 'What IDs can I use?';

  @override
  String get helpFaqIdsAnswer =>
      'Any current government ID with your photo and signature works. A passport, driver\'s licence, PhilID or UMID are all fine. It must not be expired.';

  @override
  String get helpFaqPhoneQuestion => 'Can someone help me on the phone?';

  @override
  String get helpFaqPhoneAnswer =>
      'Yes. Call us and a person will walk you through it. You can also ask a family member to sit with you while you use the app.';

  @override
  String get helpFaqPhoneAnswerNoLine =>
      'Not by phone yet. Chat with our support team and a person will walk you through it. You can also ask a family member to sit with you while you use the app.';

  @override
  String get opsMaintenanceTitle => 'We\'ll be right back';

  @override
  String get opsMaintenanceBody =>
      'We\'re making some quick improvements. Your documents and appointments are safe. Please try again in a little while.';

  @override
  String get opsMaintenanceUrgent => 'Need something urgently?';

  @override
  String get directoryFilterDone => 'Done';

  @override
  String get enpApptsViewCalendar => 'Calendar';

  @override
  String get enpApptsViewList => 'List';

  @override
  String get enpAvailableDocumentsTitle => 'Available documents';

  @override
  String get enpBillingAccountTitle => 'Billing account';

  @override
  String get enpFanUploadForClient => 'Upload for client';

  @override
  String get enpFanUploadForYourself => 'Upload for yourself';

  @override
  String get enpHeaderQchat => 'QChat';

  @override
  String enpHeaderQchatUnread(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'QChat, $count unread',
      one: 'QChat, 1 unread',
    );
    return '$_temp0';
  }

  @override
  String get enpInviteQrTitle => 'My client invite QR';

  @override
  String get enpMoreBilling => 'Billing accounts';

  @override
  String get enpMoreBillingSub => 'Companies, retainers, statements';

  @override
  String get enpMoreHelp => 'Help centre';

  @override
  String get enpMoreInviteQr => 'My client invite QR';

  @override
  String get enpMoreNotarialBook => 'Notarial Book (ENB)';

  @override
  String get enpMoreNotarialBookSub => 'Entries, SC sync, monthly submission';

  @override
  String get enpMoreNotarized => 'Notarized';

  @override
  String get enpMoreNotarizedSub => 'Your notarized documents';

  @override
  String get enpMoreNotifications => 'Notifications';

  @override
  String get enpMorePillCommissionActive => 'Commission active';

  @override
  String get enpMorePillEnp => 'ENP';

  @override
  String get enpMoreQchat => 'QChat';

  @override
  String get enpMoreQredits => 'Qredits & vouchers';

  @override
  String enpMoreQreditsBalance(String balance) {
    return 'Balance $balance';
  }

  @override
  String get enpMoreRecordRequests => 'Record requests';

  @override
  String get enpMoreRecordRequestsSub => 'Inspection and reproduction';

  @override
  String get enpMoreRecordings => 'Recordings';

  @override
  String get enpMoreRecordingsSub => 'Session videos and access';

  @override
  String get enpMoreSectionAccountTools => 'Account & tools';

  @override
  String get enpMoreSectionMyDocuments => 'My documents';

  @override
  String get enpMoreSectionNotaryWork => 'Notary work';

  @override
  String get enpMoreSectionSupport => 'Support';

  @override
  String get enpMoreSectionMoney => 'Money';

  @override
  String get enpMoreSectionPractice => 'Practice';

  @override
  String get enpMoreActivityStats => 'Activity & stats';

  @override
  String get enpMoreActivityStatsHint => 'Charts';

  @override
  String get enpMoreWhatsNew => 'What\'s new';

  @override
  String get enpMoreProfile => 'Profile';

  @override
  String enpMoreToSync(num count) {
    return '$count to sync';
  }

  @override
  String get enpMoreSettings => 'Settings';

  @override
  String get enpMoreSignOut => 'Sign out';

  @override
  String get enpMoreTemplates => 'Templates';

  @override
  String get enpMoreTemplatesSub => 'Legal document templates';

  @override
  String get enpMoreTitle => 'More';

  @override
  String get enpMoreTransactions => 'Transactions';

  @override
  String get enpMoreTransactionsSub => 'Your own notarization requests';

  @override
  String get enpMoreVerifier => 'Verify a document';

  @override
  String enpMoreQchatUnread(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count unread',
      one: '1 unread',
    );
    return '$_temp0';
  }

  @override
  String get enpMoreVerifierFailed => 'Could not open the document verifier.';

  @override
  String get enpNavDocuments => 'Documents';

  @override
  String get enpRecordRequestTitle => 'Record request';

  @override
  String get enpStubComingSoon => 'Coming in this release';

  @override
  String get enpUploadForClientTitle => 'Upload for client';

  @override
  String get qFilterApply => 'Apply';

  @override
  String get qFilterClearAll => 'Clear all';

  @override
  String get qFilterReset => 'Reset';

  @override
  String get qFilterTitle => 'Filters';

  @override
  String get qFormRequired => 'required';

  @override
  String opsMaintenanceCall(String hotline, String hours) {
    return 'Call us: $hotline · $hours';
  }

  @override
  String get opsTryAgain => 'Try again';

  @override
  String get opsMaintenanceChecking => 'Checking…';

  @override
  String get opsUpdateTitle => 'Time for an update';

  @override
  String get opsUpdateBody =>
      'This version of NotarioPH can\'t be used any more. The new one is ready in the app store and takes a minute to install.';

  @override
  String get opsUpdateAction => 'Get the update';

  @override
  String get opsUpdateStoreUnavailable =>
      'We couldn\'t open the app store. Search for NotarioPH there, or call us and we\'ll walk you through it.';

  @override
  String get opsUpdateHelpStillHere => 'You can still reach us';

  @override
  String get opsFeatureOffTitle => 'This isn\'t available right now';

  @override
  String get opsFeatureOffNotarize =>
      'Starting a new notarization is paused for a short time. Anything already in progress is safe, and you can still open your documents.';

  @override
  String get opsFeatureOffPayments =>
      'Payments are paused for a short time. You can finish setting up your request and pay when they\'re back on.';

  @override
  String get opsFeatureOffSessions =>
      'Video sessions are paused for a short time. Your appointment is still booked and we\'ll let you know when it\'s back.';

  @override
  String opsBannerScheduled(String from, String to) {
    return 'NotarioPH will be down for maintenance from $from to $to.';
  }

  @override
  String get shellServiceOutageTitle => 'It\'s us, not you';

  @override
  String get shellServiceOutageBody =>
      'Your connection is fine — NotarioPH isn\'t answering right now. We saved your work. Try again in a moment.';

  @override
  String get shellServiceOutageIndicatorSemantics =>
      'NotarioPH is not answering. Your connection is fine and your work is saved.';

  @override
  String get supSiteTitle => 'Visit our help centre';

  @override
  String get supSiteBody =>
      'Guides, answers and a way to write to our team, at support.notario.ph.';

  @override
  String get bookInviteTitle => 'Your booking link is ready';

  @override
  String bookInviteBody(String notary, String place) {
    return '$notary in $place shared this link so you can book with them.';
  }

  @override
  String get bookInviteEyebrow => 'Notary appointment';

  @override
  String get bookInviteSubtitle =>
      'You\'ve been invited to continue with a notary.';

  @override
  String get bookInviteHowTitle => 'Booking with this notary';

  @override
  String get bookInviteHowDetail =>
      'This link will start your booking and connect you with this notary.';

  @override
  String get bookInvitePrepare =>
      'Please have a valid government ID and your original document ready for the appointment.';

  @override
  String get bookInviteContinue => 'Continue with this notary';

  @override
  String get bookInviteProblemEyebrow => 'Booking link';

  @override
  String get bookInviteAskSender =>
      'If this link was sent to you by someone, ask them to issue a new booking link.';

  @override
  String get bookInviteExpiredTitle => 'This link no longer works';

  @override
  String get bookInviteExpiredBody =>
      'It may have run out, or it may never have been right. Ask the notary for a new link, or find them yourself below.';

  @override
  String get bookInviteFindNotary => 'Find a notary';

  @override
  String get bookInviteCheckingPanelTitle => 'We\'re having trouble connecting';

  @override
  String get bookInviteCheckingPanelBody =>
      'Our system can\'t verify this booking link right now. This may be due to a temporary network issue or a service interruption.';

  @override
  String get bookInviteCheckingDoTitle => 'What you can do';

  @override
  String get bookInviteCheckingDoBody =>
      'You can try again in a few moments, or find another notary if needed. No action has been taken on your behalf.';

  @override
  String get bookInviteCheckingTitle =>
      'We can\'t verify this booking link right now';

  @override
  String get bookInviteCheckingBody =>
      'We\'re temporarily unable to validate this booking link due to a connection or service issue, so the status is uncertain. This doesn\'t mean the link is wrong.';

  @override
  String get apptCancelReasonChangedMind => 'I changed my mind';

  @override
  String get apptCancelReasonDocuments => 'My documents aren\'t ready';

  @override
  String get apptCancelReasonEmergency => 'Personal emergency';

  @override
  String get apptCancelReasonOther => 'Something else';

  @override
  String get apptCancelReasonOtherNotary => 'I found another notary';

  @override
  String get apptCancelReasonOtherLawyer => 'I found another lawyer';

  @override
  String get apptCancelReasonSchedule => 'Schedule conflict';

  @override
  String get ctcStageAvailable =>
      'You can ask your notary for a certified true copy.';

  @override
  String get ctcStageAwaitingQuote =>
      'Your notary is working out the fee for your certified copy.';

  @override
  String get ctcStageGranted => 'Your certified copy is ready.';

  @override
  String get ctcStagePaidAwaitingGrant =>
      'Paid. Your notary is preparing the certified copy.';

  @override
  String ctcStagePaymentDue(String amount) {
    return 'Your certified copy costs $amount. Pay from your wallet to continue.';
  }

  @override
  String get ctcStageRefused => 'Your notary couldn\'t issue a certified copy.';

  @override
  String get ctcStageUnknown =>
      'We can\'t tell where your certified copy request has got to. Pull to refresh.';

  @override
  String get delStateOriginalOnly =>
      'This is the document you uploaded. It has not been notarised.';

  @override
  String get delStateProcessing =>
      'Your notary is finalising the document. This usually takes a few minutes.';

  @override
  String get delStateRefused =>
      'Your notary couldn\'t publish this document. Please contact support with your reference.';

  @override
  String get delStateSealedReady => 'Your notarised document is ready.';

  @override
  String get delStateUnauthorized =>
      'This document belongs to a different account.';

  @override
  String get delStateUnknown =>
      'We can\'t tell whether this document is ready yet. Pull to refresh and try again.';

  @override
  String get delStateVoided =>
      'This notarial entry was voided, so the document is no longer valid.';

  @override
  String get docStatusOffersReady => 'Notaries have quoted';

  @override
  String docStatusOffersReadyCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count notaries have quoted',
      one: '1 notary has quoted',
    );
    return '$_temp0';
  }

  @override
  String get docStatusOffersReadyDetail =>
      'Compare their prices and times, then choose one. Nothing is charged until you agree a price.';

  @override
  String get shellErrorValidationBodyUnmarked =>
      'Please check the details you entered.';

  @override
  String get signingPresenceRequired =>
      'Stand near your notary and complete the presence check. The document opens once that is done.';

  @override
  String get signingPresenceRequiredTitle => 'One step first';

  @override
  String get signingScheduleNotOpen =>
      'Your signing window hasn\'t opened yet. Try again closer to your appointment time.';

  @override
  String get signingScheduleNotOpenTitle => 'Not open yet';

  @override
  String get signingSessionNotActive =>
      'You can sign once your notary starts the session. The link stays valid until then.';

  @override
  String get signingSessionNotActiveTitle => 'Not yet';

  @override
  String get vidAudioOnlyConfirmAudio =>
      'Confirm you can be heard before joining.';

  @override
  String get vidDocCtcPaymentRequired =>
      'Your certified true copy is approved — it opens once its fee is paid.';

  @override
  String get vidDocCtcRequired =>
      'To view your notarized document, ask your notary to approve a certified true copy. Your signature is recorded either way.';

  @override
  String get vidDocSessionFeeRequired =>
      'Your notarized document opens once the session fee is settled.';

  @override
  String get vidNoCameraBody =>
      'You can join with audio only. The notary can still verify you and the session still counts.';

  @override
  String get vidNoCameraTitle => 'No camera available';

  @override
  String vidReadinessBlockedBy(Object check) {
    return 'Fix the $check check above before joining.';
  }

  @override
  String get voidStageAvailable =>
      'You can ask your notary to void this entry.';

  @override
  String get voidStagePending =>
      'Your notary is reviewing your request to void this entry.';

  @override
  String get voidStageUnknown =>
      'We can\'t tell where your void request has got to. Pull to refresh.';

  @override
  String get voidStageVoided => 'This entry has been voided.';

  @override
  String get ctcAccessLockedTitle => 'Certified true copy needed';

  @override
  String get docPreviewDownloaded => 'Saved to this phone';

  @override
  String get docPreviewDownloadedReason =>
      'Already saved. You can read it here any time, even without a connection.';

  @override
  String get docPreviewDownloading => 'Saving…';

  @override
  String get docPreviewPasswordBody =>
      'Your document is locked. A saved or shared copy will ask for this password; reading it here does not.';

  @override
  String get docPreviewPasswordCopied =>
      'Copied. Paste it when your phone asks for a password.';

  @override
  String get docPreviewPasswordCopy => 'Copy password';

  @override
  String get docPreviewPasswordHeading => 'Document password';

  @override
  String get apptCancelDone => 'Your appointment is cancelled.';

  @override
  String get apptEntryAcknowledgementFirst =>
      'Your notary will ask you to confirm a statement before you can sign.';

  @override
  String get apptEntryChildMissing =>
      'We\'re still working out which session is yours. Pull to refresh and try again.';

  @override
  String get apptEntryCouldNotOpen =>
      'We couldn\'t open your signing page. Please try again.';

  @override
  String get apptEntryNoDocument =>
      'There\'s no document booked for this session yet. Your notary will add it.';

  @override
  String get apptEntryOpening => 'Opening your signing page…';

  @override
  String get apptEntryUnknown =>
      'We can\'t tell how this session runs yet. Pull to refresh and try again.';

  @override
  String get ctcAccessLocked =>
      'You can open and download this document once your notary grants your certified true copy.';

  @override
  String get docFileVoided =>
      'This entry has been voided, so its notarized copy is no longer available.';

  @override
  String get ctcFormSignatureMissing =>
      'Draw your signature, then choose \"Use this signature\".';

  @override
  String ctcRequestSent(String enp) {
    return 'Request sent to $enp.';
  }

  @override
  String get docWithdrawFailed =>
      'We couldn\'t withdraw that just now. Please try again.';

  @override
  String notMessageFrom(String peer) {
    return 'New message from $peer';
  }

  @override
  String get notMessageFromUnknown => 'New message';

  @override
  String notMessagesFrom(num count, String peer) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    return '$countString unread messages from $peer';
  }

  @override
  String notMessagesUnread(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    return '$countString unread messages';
  }

  @override
  String get reqOffersChooseFailed =>
      'We could not choose that notary. Their offer may have just been withdrawn — pull to refresh and try again.';

  @override
  String get reqQuoteCashAccepted =>
      'Booked. Pay your notary in person at the session.';

  @override
  String get setConsentWithdraw => 'Withdraw';

  @override
  String setConsentWithdrawConfirmTitle(String purpose) {
    return 'Withdraw $purpose?';
  }

  @override
  String get setConsentWithdrawConsequence =>
      'We\'ll stop relying on this agreement right away. If we need it again later, we\'ll ask you to agree once more.';

  @override
  String get voidRequestSent => 'Void request sent to your notary.';

  @override
  String get docListOpenProfile => 'Your profile';

  @override
  String get docCameraDeniedTitle => 'The camera is switched off for this app';

  @override
  String get docCameraDeniedBody =>
      'Turn the camera on in Settings to photograph your pages. You can also choose a file already on this phone, or from Google Drive or iCloud.';

  @override
  String get docCameraOpenSettings => 'Open Settings';

  @override
  String docRejectAggregateTooLarge(String total, String limit) {
    return 'These files come to $total together, and a request can carry $limit.';
  }

  @override
  String ctcFormDocument(String title) {
    return 'Document: $title';
  }

  @override
  String get verifyReferenceHelper =>
      'The reference printed on your notarized document.';

  @override
  String get verifyReferenceLabel => 'Verification reference';

  @override
  String get verifyReferenceMissing =>
      'Enter the reference from your document.';

  @override
  String get verifyScanAction => 'Scan the QR code';

  @override
  String get verifyScanInstruction =>
      'Point your camera at the QR code on the notarized document.';

  @override
  String get verifyScanCameraOff =>
      'Camera access is off for NotarioPH. Turn it on in Settings, or type the reference instead.';

  @override
  String get verifyScanOpenSettings => 'Open Settings';

  @override
  String get verifyScanNoCamera =>
      'We can\'t open the camera. Type the reference instead.';

  @override
  String get verifyScanTitle => 'Scan the document\'s QR code';

  @override
  String get homeScanAction => 'Scan a QR code';

  @override
  String get scanTitle => 'Scan a QR code';

  @override
  String get scanInstruction =>
      'Point the camera at your notary\'s signing code, an invite, or a document seal.';

  @override
  String get enpInviteEyebrow => 'Invite from a notary';

  @override
  String get enpInviteReadyTitle => 'Send your documents to this notary';

  @override
  String get enpInviteNotaryLabel => 'Electronic Notary Public';

  @override
  String get enpInviteContinue => 'Continue with this notary';

  @override
  String get enpInviteFindNotary => 'Find another notary';

  @override
  String get enpInviteDeadTitle => 'This invite isn\'t active';

  @override
  String get enpInviteDeadBody =>
      'This QR is no longer valid, or it was never one of ours.';

  @override
  String get enpInviteAskNotary =>
      'Ask the notary for a new QR, or choose a notary below.';

  @override
  String get enpInviteUncheckedTitle => 'Couldn\'t check this invite';

  @override
  String get enpInviteUncheckedBody =>
      'We couldn\'t reach the server to look this invite up. The QR may be fine — try again in a moment.';

  @override
  String get verifyCommissionHeading => 'Check the notary\'s commission';

  @override
  String get verifyCommissionExplainer =>
      'This shows whether the Electronic Notary Public who notarized a document holds a current commission.';

  @override
  String get verifyCommissionScannedNotice =>
      'Read from the QR in the document\'s seal.';

  @override
  String get verifyCommissionNumberLabel => 'Commission number';

  @override
  String get verifyCommissionNumberHelper =>
      'Printed in the seal on the notarized document.';

  @override
  String get verifyCommissionRollLabel => 'Roll number';

  @override
  String get verifyCommissionRollHelper =>
      'The notary\'s roll of attorneys number, also in the seal.';

  @override
  String get verifyCommissionCheckAction => 'Check commission';

  @override
  String get verifyCommissionNeedBoth =>
      'Enter both the commission number and the roll number';

  @override
  String get verifyCommissionChecking => 'Checking the registry';

  @override
  String get verifyCommissionFoundTitle => 'Commission on record';

  @override
  String get verifyCommissionNotFoundTitle => 'No matching commission';

  @override
  String get verifyCommissionNotFoundBody =>
      'No Electronic Notary Public matches that commission and roll number. Check both against the document.';

  @override
  String get verifyCommissionUncheckedTitle => 'Couldn\'t check right now';

  @override
  String get verifyCommissionUncheckedBody =>
      'The registry didn\'t answer. This says nothing about the notary or the document — try again in a moment.';

  @override
  String get verifyCommissionNameLabel => 'Electronic Notary Public';

  @override
  String get verifyCommissionValidUntilLabel => 'Valid until';

  @override
  String get verifyCommissionScStatusLabel => 'Supreme Court status';

  @override
  String get verifyCommissionStatusActive => 'Active';

  @override
  String get verifyCommissionStatusExpired => 'Expired';

  @override
  String get verifyCommissionStatusSuspended => 'Suspended';

  @override
  String get verifyCommissionOpenAction => 'Check the notary\'s commission';

  @override
  String get verifyScanTypeInstead => 'Type the reference instead';

  @override
  String get verifyScanUnreadable =>
      'That QR code isn\'t a NotarioPH document. Try the reference printed beside it.';

  @override
  String get voidReasonHelper => 'Your notary reads this.';

  @override
  String get voidReasonLabel => 'Why should this entry be voided?';

  @override
  String get voidReasonMissing => 'Please say why this entry should be voided.';

  @override
  String get voidRequestBody =>
      'Your notary reads your reason and decides. The document itself is not deleted.';

  @override
  String get voidRequestTitle => 'Ask your notary to void this entry?';

  @override
  String get voidSubmitAction => 'Send void request';

  @override
  String get voidSubmitting => 'Sending…';

  @override
  String get apptCancelConfirm => 'Cancel the appointment';

  @override
  String apptCancelCredit(String amount) {
    return '$amount you have already paid becomes wallet credit, not a refund to your card.';
  }

  @override
  String apptCancelFeeDeferred(String amount) {
    return 'A $amount cancellation fee will be added to your next paid quote. It is not charged today.';
  }

  @override
  String get apptCancelFree => 'Cancelling this one costs you nothing.';

  @override
  String get apptCancelKeep => 'Keep it';

  @override
  String get apptCancelPreviewFailed =>
      'We couldn\'t check what cancelling would cost. Please try again.';

  @override
  String get apptCancelReasonPrompt => 'Why are you cancelling?';

  @override
  String get apptCancelTitle => 'Cancel this appointment?';

  @override
  String get ctcFieldActDate => 'Date of the notarial act';

  @override
  String get ctcFieldAddress => 'Your address';

  @override
  String get ctcFieldAddressHelper =>
      'This goes on the record of your request.';

  @override
  String get ctcFieldCourtOrder =>
      'I am law enforcement and a court order is attached';

  @override
  String get ctcFieldCourtOrderNotes => 'Describe the court order';

  @override
  String get ctcFieldDocumentType => 'Type of notarial document';

  @override
  String get ctcFieldEntry => 'Entry requested';

  @override
  String get ctcFieldEntryHint => 'Book 6 / Entry 103';

  @override
  String get ctcFieldEntryLocked =>
      'Taken from the registry entry for this document.';

  @override
  String get ctcFieldIdentityCheck => 'How your identity was checked';

  @override
  String get ctcFieldPayment => 'How you will pay';

  @override
  String get ctcFieldPrincipals => 'Name of principals';

  @override
  String get ctcFieldPurpose => 'Purpose of the request';

  @override
  String get ctcFieldRequester => 'Requesting party';

  @override
  String get ctcFieldWitnesses => 'Name of witnesses (if any)';

  @override
  String get ctcFormAddressMissing => 'Please give your address.';

  @override
  String get ctcFormCourtOrderMissing =>
      'Please describe the court order you attached.';

  @override
  String ctcFormEntry(String entry) {
    return 'Registry entry: $entry';
  }

  @override
  String ctcFormMissingFields(String fields) {
    return 'Please answer: $fields.';
  }

  @override
  String get ctcFormIncomplete => 'Please answer every question above.';

  @override
  String ctcFormIntro(String enp) {
    return '$enp reviews this request. Answer every question below, then sign as the requesting party.';
  }

  @override
  String get ctcFormSubmit => 'Send request';

  @override
  String get ctcFormSubmitting => 'Sending…';

  @override
  String get ctcFormTitle => 'Request certified true copy';

  @override
  String get ctcPayAction => 'Pay from wallet';

  @override
  String get ctcPaying => 'Paying…';

  @override
  String get ctcPaymentCash => 'Cash';

  @override
  String get ctcPaymentCashDetail => 'You settle the fee with your notary.';

  @override
  String get ctcPaymentOnline => 'Online';

  @override
  String get ctcPaymentOnlineDetail =>
      'Pay from your wallet once your notary sends the fee.';

  @override
  String get ctcRefreshing => 'Checking…';

  @override
  String ctcRefusalReason(String reason) {
    return 'Your notary\'s reason: $reason';
  }

  @override
  String get ctcRequestAction => 'Request certified true copy';

  @override
  String get ctcRequestAgainAction => 'Submit a new request';

  @override
  String get ctcSectionHeading => 'Certified true copy';

  @override
  String get ctcSignTapAlternative =>
      'If drawing is hard, tap here to get help.';

  @override
  String get ctcSignatureHeading => 'Sign as the requesting party';

  @override
  String get msgEmptyBody =>
      'When your notary or the NotarioPH team writes to you, the conversation appears here.';

  @override
  String get msgEmptyTitle => 'No messages yet';

  @override
  String get msgNoPreview => 'No messages yet';

  @override
  String get msgTitle => 'Messages';

  @override
  String homeMessagesUnreadConversations(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'New messages in $count conversations',
      one: 'New messages in 1 conversation',
    );
    return '$_temp0';
  }

  @override
  String msgUnreadBadge(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString unread',
      one: '1 unread',
    );
    return '$_temp0';
  }

  @override
  String get reqOffersChoose => 'Choose this notary';

  @override
  String get reqOffersChoosing => 'Assigning your notary…';

  @override
  String reqOffersClosesAt(String date) {
    return 'Offers close $date.';
  }

  @override
  String reqOffersDuration(num minutes) {
    return '$minutes min';
  }

  @override
  String get reqOffersEmptyBody =>
      'Nobody has a standing offer on this request. We will tell you as soon as one arrives.';

  @override
  String get reqOffersEmptyTitle => 'No offers right now';

  @override
  String reqOffersSubtitle(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count notaries have quoted your request.',
      one: '1 notary has quoted your request.',
    );
    return '$_temp0';
  }

  @override
  String get reqOffersTimeToBeConfirmed =>
      'This notary will confirm the time with you.';

  @override
  String get reqOffersTitle => 'Choose your notary';

  @override
  String get verifyOpenAction => 'Verify';

  @override
  String voidEnpReason(String reason) {
    return 'Your notary\'s reason: $reason';
  }

  @override
  String get voidRequestAction => 'Void request';

  @override
  String get voidSectionHeading => 'Void this entry';

  @override
  String voidYourReason(String reason) {
    return 'Your reason: $reason';
  }

  @override
  String get vidLobbyGoToDocuments => 'Go to Documents';

  @override
  String get vidLobbyEndedTitle => 'This session has ended';

  @override
  String get vidLobbyEndedBody =>
      'Your notary already finished this session. If your document is still being prepared, you\'ll find it in Documents once it\'s ready.';

  @override
  String get brandEyebrowTrusted => 'Digital. Secure. Trusted.';

  @override
  String get onbWelcomeHeadlineAccent => 'Online';

  @override
  String get trustCourtTitle => 'Supreme Court-accredited ENP';

  @override
  String get trustCourtBody => 'Compliant electronic notarization';

  @override
  String get trustVerifiedTitle => 'Verified ENPs';

  @override
  String get trustVerifiedBody => 'Licensed and commissioned';

  @override
  String get trustIdentityTitle => 'Secure identity verification';

  @override
  String get trustIdentityBody => 'Your identity, our priority';

  @override
  String get trustRecordsTitle => 'Digital records and verification';

  @override
  String get trustRecordsBody => 'Tamper-evident and secure';

  @override
  String get orbitChipCompliant => 'Compliant';

  @override
  String get orbitChipESign => 'E-sign';

  @override
  String get orbitChipWorkflows => 'Workflows';

  @override
  String get orbitChipRegistry => 'Registry';

  @override
  String get orbitChipSessions => 'Sessions';

  @override
  String get sealSupremeCourtLabel =>
      'Seal of the Supreme Court of the Philippines';

  @override
  String get sealEnsLabel => 'Supreme Court Electronic Notary Services seal';

  @override
  String get authEyebrow => 'Anywhere in the Philippines';

  @override
  String get docPreviewInlineAlso => 'You can also save a copy to this device.';

  @override
  String get reqModeRecordingLabel => 'Record this video session';

  @override
  String get reqModeRecordingBody =>
      'If you choose this, you\'ll be asked to share your screen during the call so it can be recorded. Your notary records the session either way — the law requires it.';

  @override
  String reqReviewIncomplete(String step) {
    return 'Finish “$step” first — use Edit on that line.';
  }

  @override
  String helpNoEscalation(String action) {
    return 'No one is on chat and we can\'t take calls right now. Go back and choose “$action” to reach us there.';
  }

  @override
  String get reqStepPurpose => 'What you need';

  @override
  String get reqEyebrowNeutral => 'New request';

  @override
  String get reqPurposeChoose => 'Choose one to continue.';

  @override
  String get reqModeIntroConsultation =>
      'Consultations happen on video. Choose how long you need with the lawyer.';

  @override
  String get reqReviewIntroConsultation =>
      'Confirm the details below. We\'ll send your request to available lawyers, and one of them will send you a quote.';

  @override
  String get reqPurposeTitle => 'What do you need?';

  @override
  String get reqPurposeNotarization => 'Notarization';

  @override
  String get reqPurposeNotarizationBody =>
      'A notary checks your document and notarizes it.';

  @override
  String get reqPurposeConsultation => 'Consultation';

  @override
  String get reqConsultationWhenLabel => 'When would you like it?';

  @override
  String get reqConsultationChooseTime => 'Choose a date and time';

  @override
  String get reqConsultationTimeHint =>
      'Your lawyer may propose a different time when they quote.';

  @override
  String get reqConsultationTimePast => 'Choose a time in the future.';

  @override
  String get reqPurposeConsultationBody =>
      'Talk to a lawyer on video. Bring a document to go through, or none at all.';

  @override
  String get reqPurposeConsultationDocumentOptional =>
      'Optional. Attach a document if you want the lawyer to read it first.';

  @override
  String get reqPurposeConsultationRemoteOnly =>
      'Consultations are online video sessions.';

  @override
  String get reqConsultationLengthTitle => 'How long do you need?';

  @override
  String get reqConsultationLawyerFee => 'Lawyer\'s fee';

  @override
  String get reqConsultationFeeNote =>
      'Payment processing and VAT are added at checkout. You pay only after the lawyer accepts.';

  @override
  String get reqConsultationLengthHour => '1 hour';

  @override
  String reqConsultationLengthHourMinutes(Object minutes) {
    return '1 hour $minutes minutes';
  }

  @override
  String reqConsultationLengthRate(String amount) {
    return 'The lawyer\'s fee is $amount per 30 minutes. You can book up to 3 hours.';
  }

  @override
  String reqConsultationLengthMinutes(int minutes) {
    return '$minutes minutes';
  }

  @override
  String reqConsultationLengthHours(int hours) {
    return '$hours hours';
  }

  @override
  String reqConsultationLengthHoursMinutes(int hours, int minutes) {
    return '$hours hours $minutes minutes';
  }

  @override
  String get vidLobbyStart => 'Start session';

  @override
  String get vidLobbyEntering => 'Opening session…';

  @override
  String get vidLobbyStartWindow =>
      'This session is outside its scheduled start window. Check the appointment schedule.';

  @override
  String get vidLobbyStartAudioOnly => 'Start with audio only';

  @override
  String get vidEnpDocuments => 'Session documents & plotting';

  @override
  String get vidEnpAwaitingPlot =>
      'Open Session documents & plotting to prepare the signature fields.';

  @override
  String get vidEnpWaitingParticipants => 'Waiting for participants';

  @override
  String get vidMediaUnavailable =>
      'Camera and microphone did not start. You can still receive the call. Retry media access to try again.';

  @override
  String get vidMicrophoneUnavailable =>
      'Microphone did not start. Other participants cannot hear you. Retry media access to try again.';

  @override
  String get vidCameraUnavailable =>
      'Camera did not start. Other participants cannot see you. Retry media access to try again.';

  @override
  String get vidRetryMedia => 'Retry media access';

  @override
  String get vidMediaSettings => 'App settings';

  @override
  String get vidMediaRetryFailed =>
      'Media could not start. Check Camera and Microphone in App settings, then return and retry. A simulator may not support these devices.';

  @override
  String get vidPlotFit => 'Fit';

  @override
  String get vidPlotPlaceHint =>
      'Use Standard Fields in the editor to place fields for each recipient. Pinch to zoom; rotate for more space.';

  @override
  String get docUploadLimitChoiceTitle => 'Need more room?';

  @override
  String docUploadLimitChoiceBody(String included, String max, int qredits) {
    return '$included is included. $max adds $qredits Qredit to your notary\'s quote.';
  }

  @override
  String docUploadLimitChoiceAction(String limit) {
    return 'Raise the limit to $limit';
  }

  @override
  String docUploadLimitChosen(String limit) {
    return 'Upload limit for this request is now $limit. Add your files again.';
  }

  @override
  String docUploadLimitStillTooLarge(String total, String limit) {
    return 'Those files total $total, which is still over $limit. Send fewer at a time.';
  }

  @override
  String get ctcPayCouldNotOpen =>
      'We could not open the payment page. Try again in a moment.';

  @override
  String ctcEinvoiceIssued(String reference) {
    return 'Invoice $reference has been issued for this fee. Settling it is handled outside the app.';
  }

  @override
  String get ctcEinvoicePending =>
      'An invoice is being prepared for this fee. Settling it is handled outside the app.';

  @override
  String reqQuoteEinvoiceIssued(String reference) {
    return 'Invoice $reference has been emailed to you. Once you\'ve paid it, come back and we\'ll confirm your booking.';
  }

  @override
  String get reqQuoteEinvoicePending =>
      'We\'re emailing you an invoice for this price. Once you\'ve paid it, come back and we\'ll confirm your booking.';

  @override
  String get vidEnpExitTitle => 'Leave or end this session?';

  @override
  String get vidEnpExitBody =>
      'Leave to exit this call, or end the session for everyone once notarization is finished.';

  @override
  String get vidEnpExitBodyConsultation =>
      'Leave to exit this call, or end the consultation for everyone when you are done.';

  @override
  String get vidEndSession => 'End session';

  @override
  String get vidEndSessionTitle => 'End this session for everyone?';

  @override
  String get vidEndSessionWarning =>
      'This closes the session for everyone. You and the participants will no longer be able to add or redo signatures in this session. Finish all document and notarial book signing before ending. Ending the session does not apply a client no-show fee.';

  @override
  String get vidEndSessionWarningConsultation =>
      'This closes the consultation for everyone. Ending it does not apply a client no-show fee.';

  @override
  String get vidEndSessionBusy => 'Ending session…';

  @override
  String get vidEndSessionFailed =>
      'Could not end the session. Check that payment and all required signing are complete, then try again.';

  @override
  String get vidEndSessionFailedConsultation =>
      'Could not end the consultation. Try again in a moment.';

  @override
  String get reqStepLawyer => 'Lawyer';

  @override
  String get reqStepTime => 'Time';

  @override
  String get reqLawyerTitle => 'Who would you like to talk to?';

  @override
  String get reqLawyerIntro =>
      'Send your request to any available lawyer, or choose one yourself.';

  @override
  String get reqLawyerAny => 'Any available lawyer';

  @override
  String get reqLawyerAnyDetail =>
      'We\'ll send your request to lawyers who are available, and one of them will send you a quote.';

  @override
  String get reqLawyerChoose => 'Choose a lawyer';

  @override
  String get reqLawyerChooseDetail =>
      'Pick a lawyer, then one of their open times.';

  @override
  String get reqLawyerListTitle => 'Lawyers who take consultations';

  @override
  String get reqLawyerListFailed =>
      'We couldn\'t load the lawyers. Check your connection and try again.';

  @override
  String get reqLawyerListEmpty =>
      'No lawyers are taking consultations right now. You can still send your request to any available lawyer.';

  @override
  String reqLawyerName(String name) {
    return 'Atty. $name';
  }

  @override
  String reqLawyerRating(String rating, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count reviews',
      one: '1 review',
    );
    return '$rating rating from $_temp0';
  }

  @override
  String get reqLawyerNeeded =>
      'Choose any available lawyer, or pick one from the list.';

  @override
  String get reqTimeTitle => 'How long, and when?';

  @override
  String reqTimeIntroChosen(String name) {
    return 'Only times when $name is free for the whole length are shown.';
  }

  @override
  String get reqTimeIntroAny =>
      'Choose how long you need and when you\'d like it. The lawyer who takes your request may suggest another time.';

  @override
  String get reqTimeSlotsFailed =>
      'We couldn\'t load this lawyer\'s open times. Check your connection and try again.';

  @override
  String get reqTimeDaysLabel => 'Day';

  @override
  String reqTimeDaySpoken(String day, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count open times',
      one: '1 open time',
      zero: 'no open times',
    );
    return '$day, $_temp0';
  }

  @override
  String reqTimeDayNone(String length) {
    return 'No open times on this day for $length.';
  }

  @override
  String reqTimeNextDay(String day) {
    return 'Show $day';
  }

  @override
  String reqTimeNoneInTwoWeeks(String length) {
    return 'No open times in the next two weeks for $length. Choose a shorter length, or go back and send your request to any available lawyer.';
  }

  @override
  String reqTimeStartsLabel(String day) {
    return 'Start time on $day';
  }

  @override
  String get reqTimeZoneNote => 'Times are in Philippine time.';

  @override
  String get reqTimeNeeded => 'Choose a start time.';

  @override
  String reqReviewWhenRange(String date, String start, String end) {
    return '$date, $start to $end';
  }

  @override
  String reqReviewIntroConsultationChosen(String name) {
    return 'Confirm the details below. We\'ll send your request to $name, who will send you a quote.';
  }

  @override
  String get reqTimeTakenTitle => 'That time is no longer free';

  @override
  String get reqTimeTakenBody =>
      'It may have just been booked, by someone else or by a request you already sent. Check your requests, or choose another time.';

  @override
  String get msgNewMessage => 'New message';

  @override
  String get msgPickerSupportHeading => 'Support';

  @override
  String get msgPickerNotariesHeading => 'Your notaries and lawyers';

  @override
  String get msgPickerNotariesEmpty =>
      'No one yet. A notary or lawyer appears here once they take on one of your requests.';

  @override
  String get msgPickerSupportEmpty =>
      'No support contact is available right now. The hotline on the Help screen still works.';

  @override
  String get msgPickerSupportFailed =>
      'We could not load the support contacts. Check your connection and try again.';

  @override
  String get msgPickerOpening => 'Opening the conversation';

  @override
  String get msgAttach => 'Attach a file';

  @override
  String get msgAttachSending => 'Sending your file';

  @override
  String get msgAttachFailed =>
      'We couldn\'t send the file. Check your connection and try again. Anything you typed is still here.';

  @override
  String get msgAttachUnsupported =>
      'We can\'t send that kind of file in a message. Try a PDF, a Word document, or a JPG or PNG photo.';

  @override
  String msgAttachTooLarge(String limit) {
    return 'That file is bigger than $limit, the most a message can carry.';
  }

  @override
  String get msgAttachmentUnnamed => 'Attachment';

  @override
  String msgAttachmentLabel(String name) {
    return 'Attachment: $name';
  }

  @override
  String get msgAttachmentOpenFailed =>
      'We couldn\'t open that attachment. Try again in a moment.';

  @override
  String get msgOlderLoading => 'Loading earlier messages';

  @override
  String get msgOlderFailed =>
      'We couldn\'t load earlier messages. The ones below are still here.';

  @override
  String get msgSeen => 'Seen';

  @override
  String get msgPeerVerified => 'Verified';

  @override
  String get msgProfileOpen => 'See profile';

  @override
  String get msgProfileLoading => 'Loading their profile';

  @override
  String get msgProfileFailed =>
      'We couldn\'t load this profile. Check your connection and try again.';

  @override
  String get msgProfileUnavailable => 'This profile isn\'t available.';

  @override
  String get msgProfileRole => 'Role';

  @override
  String get msgProfileJoined => 'Joined';

  @override
  String get msgProfileAbout => 'About';

  @override
  String get msgProfileClose => 'Close';

  @override
  String get msgRoleNotary => 'Electronic Notary Public';

  @override
  String get msgRoleClient => 'Client';

  @override
  String get msgRoleAdmin => 'Notarial admin';

  @override
  String get msgRoleSupport => 'Support';

  @override
  String get msgRoleSystem => 'Platform notices';

  @override
  String get msgRoleOther => 'Member';

  @override
  String get msgPendingSending => 'Sending…';

  @override
  String get msgPendingWaiting =>
      'Waiting for a connection. It will send when you\'re back online.';

  @override
  String get msgPendingFailed => 'Not sent.';

  @override
  String get msgPendingRetry => 'Try again';

  @override
  String get homeMessagesBody => 'Chat with your notary or our support team.';

  @override
  String msgTicketReference(String code) {
    return 'Ticket $code';
  }

  @override
  String msgBlockedDraft(String terms) {
    return 'Your message contains $terms, which can\'t be used in messages. Edit it to send.';
  }

  @override
  String msgBlockedSent(String terms) {
    return 'This message wasn\'t sent because it contains $terms, which can\'t be used in messages. Your text is still here to edit.';
  }

  @override
  String get msgBlockedSentUnnamed =>
      'This message wasn\'t sent because it contains words that can\'t be used in messages. Your text is still here to edit.';

  @override
  String get enpApptsReason => 'Reason';

  @override
  String get enpApptsKeepRequest => 'Keep request';

  @override
  String get enpApptsConfirm => 'Confirm';

  @override
  String get enpApptsConfirmTitle => 'Confirm appointment?';

  @override
  String enpApptsConfirmBody(String client, String date) {
    return '$client\n$date';
  }

  @override
  String get enpApptsCancelAppointment => 'Cancel appointment';

  @override
  String enpApptsCancelBody(String client, String title) {
    return 'You are about to cancel $client · $title. Choose a reason for cancelling this appointment. If the client already paid online, that payment is saved as a credit toward their next quote — it is not refunded as cash.';
  }

  @override
  String get enpApptsKeepAppointment => 'Keep appointment';

  @override
  String get enpApptsTellUsMore => 'Tell us more';

  @override
  String get enpApptsDetailsTitle => 'Appointment details';

  @override
  String enpApptsDetailClient(String name) {
    return 'Client: $name';
  }

  @override
  String enpApptsDetailSession(String mode) {
    return 'Session: $mode';
  }

  @override
  String enpApptsDetailQuotedTotal(String amount) {
    return 'Quoted total: ₱$amount';
  }

  @override
  String get enpApptsSigningProgress => 'Signing progress';

  @override
  String enpApptsSignerRoleStatus(String role, String status) {
    return '$role · $status';
  }

  @override
  String get enpApptsPending => 'Pending';

  @override
  String get enpApptsReviewDocument => 'Review document';

  @override
  String get enpApptsOpenSigning => 'Open signing';

  @override
  String get enpApptsSessionPreparing =>
      'This session is still being prepared. Complete document plotting in the web portal before opening signing here.';

  @override
  String get enpApptsUploaded => 'Uploaded';

  @override
  String get enpApptsGuideTitle => 'Appointments guide';

  @override
  String get enpApptsGuideBody =>
      '1. Review a client upload and check the Qredit estimate.\n\n2. Approve an available upload to claim it, then send a quote.\n\n3. Use Sessions to manage booked meetings, or In-person sessions to continue signing.';

  @override
  String get enpApptsClose => 'Close';

  @override
  String enpApptsFileSizeKb(String size) {
    return '$size KB';
  }

  @override
  String get enpApptsReview => 'Review';

  @override
  String get enpApptsDownloadShare => 'Download or share document';

  @override
  String enpApptsDocumentImageLabel(String name) {
    return 'Document image: $name';
  }

  @override
  String get enpApptsEstimateTitle => 'Estimated session Qredits';

  @override
  String get enpApptsEstimateUnavailable => 'Estimate unavailable. Try again.';

  @override
  String get enpApptsEstimateLoading => 'Loading estimate…';

  @override
  String get enpApptsTotal => 'Total';

  @override
  String enpApptsQreditsAmount(String amount) {
    return '$amount Qredits';
  }

  @override
  String enpApptsBalance(String amount) {
    return 'Your balance: $amount Qredits';
  }

  @override
  String enpApptsOutstanding(String amount) {
    return 'Outstanding: $amount Qredits';
  }

  @override
  String enpApptsReviewMeta(
    String client,
    String pool,
    String created,
    String mode,
    String quoted,
  ) {
    return 'From $client$pool · $created · $mode$quoted';
  }

  @override
  String get enpApptsSharedPoolSuffix => ' · shared pool';

  @override
  String enpApptsQuotedSuffix(String amount) {
    return ' · ₱$amount quoted';
  }

  @override
  String get enpApptsMessages => 'Messages';

  @override
  String get enpApptsViewDetails => 'View details';

  @override
  String get enpApptsSendQuote => 'Send quote';

  @override
  String get enpApptsOpenSession => 'Open session';

  @override
  String get enpApptsViewNotarizedDocument => 'View notarized document';

  @override
  String get enpApptsInPersonSessions => 'In-person sessions';

  @override
  String get enpApptsNewUploadTitle => 'New client upload';

  @override
  String get enpApptsNewUploadBody =>
      'Approve this upload to claim it exclusively, then send a quote.';

  @override
  String get enpApptsAlreadyApproved =>
      'You have already approved this upload once.';

  @override
  String get enpApptsFinishActiveApproval =>
      'Finish or release an active approval before claiming another upload.';

  @override
  String enpApptsSessionTimeAndDuration(String date, int minutes) {
    return '$date · $minutes min';
  }

  @override
  String get enpApptsPendingSignature => 'Pending signature';

  @override
  String enpApptsSignatoryLine(String name, String status) {
    return '$name · $status';
  }

  @override
  String get enpApptsNotEnp => 'Appointments are available to ENP accounts.';

  @override
  String get enpApptsPaused =>
      'Appointments are temporarily paused on this platform.';

  @override
  String get enpApptsTitle => 'Appointments';

  @override
  String get enpApptsSubtitle =>
      'Manage your schedule in one place. View upcoming sessions, track appointments, and manage requests with ease.';

  @override
  String get enpApptsGuides => 'Guides';

  @override
  String enpApptsFilterLabel(String status) {
    return 'Filter: $status';
  }

  @override
  String get enpApptsInPersonHint =>
      'Track in-person sessions and each participant’s signing progress.';

  @override
  String get enpApptsTryAnotherFilter =>
      'Try another filter or pull down to refresh.';

  @override
  String get enpApptsPrevious => 'Previous';

  @override
  String get enpApptsNext => 'Next';

  @override
  String enpApptsPageOf(int page, int pages) {
    return '$page of $pages';
  }

  @override
  String get enpApptsCloseFilters => 'Close filters';

  @override
  String get enpQuoteDocTypeLabel => 'Document type';

  @override
  String get enpQuoteDocTypeSelect => 'Select document type';

  @override
  String get enpQuoteDocTypeClose => 'Close';

  @override
  String get enpQuoteDocTypeSearchHint => 'Search document types…';

  @override
  String get enpQuoteDocTypeNoMatch => 'No document type found.';

  @override
  String get enpChartsTotal => 'TOTAL';

  @override
  String enpChartsValueShare(String value, int percent) {
    return '$value / $percent%';
  }

  @override
  String enpChartsBarTooltip(String month, String amount) {
    return '$month: ₱$amount';
  }

  @override
  String get enpShellDashboard => 'Dashboard';

  @override
  String get enpShellAppointments => 'Appointments';

  @override
  String get enpShellSignInToView => 'Sign in to view appointments.';

  @override
  String get enpShellProfileError => 'Unable to load your profile.';

  @override
  String get enpDetailApprove => 'Approve';

  @override
  String get enpDetailSendQuote => 'Send quote';

  @override
  String get enpDetailCancelAppointment => 'Cancel appointment';

  @override
  String get enpDetailStartMeeting => 'Start meeting';

  @override
  String get enpDetailPrepareLobby => 'Prepare lobby';

  @override
  String get enpDetailJoinMeeting => 'Join meeting';

  @override
  String get enpDetailOpenIenSession => 'Open IEN session';

  @override
  String get enpDetailReviewQuote => 'Review quote';

  @override
  String get enpDetailSignerSchedules => 'Signer schedules';

  @override
  String get enpDetailSignLastNote => 'You sign last in each signer meeting.';

  @override
  String get enpDetailEditSchedules => 'Edit schedules';

  @override
  String get enpDetailRescheduleChargeWarning =>
      'Updating schedules closes the live meeting and charges 1 Qredit.';

  @override
  String get enpDetailSaveSchedules => 'Save schedules';

  @override
  String get enpDetailSignerSetup => 'Signer setup';

  @override
  String get enpDetailRecordingAccessNote =>
      'Only parties who opted in can access the session recording after the meeting.';

  @override
  String get enpDetailNoDocuments => 'No documents attached.';

  @override
  String get enpDetailFilesAttachedUpload => 'Files attached to this upload.';

  @override
  String get enpDetailInviteWitnessPrincipalButton =>
      'Invite Witness / Principal';

  @override
  String get enpDetailSavedPaymentApplied => 'Saved payment applied';

  @override
  String get enpDetailPaymentReceipt => 'Payment receipt';

  @override
  String get enpDetailNoPaymentChanges =>
      'No payment changes are recorded for this appointment yet.';

  @override
  String get enpDetailWaitingClientPay =>
      'Waiting for the client to review and pay.';

  @override
  String get enpDetailInviteDialogTitle => 'Invite Witness or Principal';

  @override
  String get enpDetailEmail => 'Email';

  @override
  String get enpDetailRole => 'Role';

  @override
  String get enpDetailAppearance => 'Appearance';

  @override
  String get enpDetailEnpAppearance => 'ENP appearance';

  @override
  String get enpDetailRenMeetingLink => 'REN — meeting link';

  @override
  String get enpDetailIenSigningLink => 'IEN — signing link';

  @override
  String get enpDetailRenRemote => 'REN — remote';

  @override
  String get enpDetailIenInPerson => 'IEN — in person';

  @override
  String get enpDetailCopyInviteLink => 'Copy invite link';

  @override
  String get enpDetailSendInvite => 'Send invite';

  @override
  String get enpDetailSignerSetupIntro =>
      'Choose IEN or REN for each signer. Saving may send invite emails to new signers.';

  @override
  String get enpDetailSaveSignerSetup => 'Save signer setup';

  @override
  String get enpDetailBackToAppointments => 'Back to appointments';

  @override
  String get enpDetailRetry => 'Retry';

  @override
  String get enpDetailQuotationSent => 'Quotation sent';

  @override
  String get enpDetailPaymentReceived => 'Payment received';

  @override
  String get enpDetailSessionStarted => 'Session started';

  @override
  String enpDetailSubmittedDocs(String name, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count documents',
      one: '1 document',
    );
    return '$name submitted $_temp0.';
  }

  @override
  String enpDetailCreatedMode(String date, String mode) {
    return '$date · $mode';
  }

  @override
  String enpDetailUpdatedAt(String date) {
    return 'Updated $date';
  }

  @override
  String enpDetailProgress(int completed, int total) {
    return 'Progress · $completed of $total steps';
  }

  @override
  String enpDetailNextStep(String step) {
    return 'Next: $step';
  }

  @override
  String enpDetailDocCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count documents',
      one: '1 document',
    );
    return '$_temp0';
  }

  @override
  String enpDetailDocsCurrentlyAttached(String docLabel) {
    return '$docLabel currently attached for this appointment.';
  }

  @override
  String enpDetailDocsAttached(String docLabel) {
    return '$docLabel attached to this appointment.';
  }

  @override
  String enpDetailInviteRoleDate(String role, String date) {
    return 'Invite $role · $date';
  }

  @override
  String enpDetailSignerNumber(int number) {
    return 'Signer $number';
  }

  @override
  String enpDetailJoinSignerMeeting(String signer) {
    return 'Join $signer meeting';
  }

  @override
  String enpDetailStartSignerMeeting(String signer) {
    return 'Start $signer meeting';
  }

  @override
  String get enpDashCertificateTitle => 'ENP Certificate';

  @override
  String get enpDashTryAgain => 'Try again';

  @override
  String get enpDashPortalGuide => 'Portal guide';

  @override
  String get enpDashClose => 'Close';

  @override
  String get enpDashNotEnpAccount => 'Dashboard is available to ENP accounts.';

  @override
  String get enpDashAccountSettings => 'Account settings';

  @override
  String get enpDashMissingFields => 'Missing fields:';

  @override
  String get enpDashCompleteProfile => 'Complete ENP Profile';

  @override
  String get enpDashCertView => 'View';

  @override
  String get enpDashCertDownload => 'Download';

  @override
  String get enpDashCertCourse => 'NotarioPH ENP Course';

  @override
  String get enpDashCertVerify => 'Verify';

  @override
  String get enpDashFaceAuthEnabled => 'Face authentication enabled';

  @override
  String get enpDashQreditSymbol => 'Q';

  @override
  String get enpDashAvailableQredits => 'AVAILABLE QREDITS';

  @override
  String get enpDashQreditsComingSoon =>
      'Coming soon. Qredit purchases will be available soon. Thanks for your patience — we’ll open buying shortly.';

  @override
  String get enpDashOpenHearingLobby => 'Open hearing lobby';

  @override
  String get enpQuoteTimeInFuture =>
      'Choose a consultation time in the future.';

  @override
  String get enpQuoteCheckFields => 'Check the highlighted fields.';

  @override
  String get enpQuoteSignerCountLabel => 'Number of signers';

  @override
  String enpQuoteSignerCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count signers',
      one: '1 signer',
    );
    return '$_temp0';
  }

  @override
  String get enpQuoteSignerRolesTitle => 'Signer roles & schedules';

  @override
  String get enpQuoteSignerRolesHelp =>
      'Same time = one session. Different times = separate signing sessions. You sign last — set schedules for other signers.';

  @override
  String get enpQuoteSignerOneEnp => 'Signer 1 · ENP (you)';

  @override
  String enpQuoteSignerN(int number) {
    return 'Signer $number';
  }

  @override
  String get enpQuoteRolePrincipal => 'Client (principal)';

  @override
  String get enpQuoteRoleWitness => 'Witness';

  @override
  String enpQuoteScheduleAt(String when) {
    return 'Schedule · $when';
  }

  @override
  String get enpQuoteEdstStamps => 'eDST stamps';

  @override
  String get enpQuoteRemoveStamp => 'Remove eDST stamp';

  @override
  String get enpQuoteAddStamp => 'Add eDST stamp';

  @override
  String get enpQuoteTitle => 'Send quote';

  @override
  String enpQuoteForClient(String client, String mode) {
    return 'For $client · $mode';
  }

  @override
  String get enpQuoteDurationLabel => 'Consultation duration';

  @override
  String enpQuoteTimeAt(String when) {
    return 'Time · $when';
  }

  @override
  String get enpQuoteConsultFeeLabel => 'Consultation fee (PHP)';

  @override
  String enpQuoteTypesLoadFailed(String error) {
    return 'Could not load document types. $error';
  }

  @override
  String get enpQuoteRetryTypes => 'Retry document types';

  @override
  String get enpQuoteDescribeLabel => 'Describe your document';

  @override
  String get enpQuoteNotarialActLabel => 'Notarial act';

  @override
  String get enpQuoteDocFeeLabel => 'Document fee (PHP)';

  @override
  String get enpQuoteSigningModeLabel => 'Signing mode';

  @override
  String get enpQuoteModeLive => 'Live signing';

  @override
  String get enpQuoteModePreSigned => 'Pre-signed';

  @override
  String get enpQuoteRecordTitle => 'Record session';

  @override
  String get enpQuoteRecordSubtitle =>
      'Recording may add Qredits to the session cost.';

  @override
  String get enpQuoteNotesLabel => 'Notes to client (optional)';

  @override
  String enpQuoteTotal(int amount) {
    return 'Total quote: ₱$amount';
  }

  @override
  String get enpQuoteConfirmTypeLabel =>
      'I confirm this is the correct document type.';

  @override
  String get enpQuoteConfirmSigningLabel =>
      'I confirm this signing status is correct.';

  @override
  String get enpQuoteConfirmTypeFirst =>
      'Confirm the document type before sending the quote.';

  @override
  String get enpQuoteConfirmSigningFirst =>
      'Confirm the signing status before sending the quote.';

  @override
  String get enpQuoteMeetingAddressLabel => 'Meeting address';

  @override
  String get enpQuoteMeetingAddressHelp =>
      'Where you and the client will meet for this in-person session.';

  @override
  String get enpQuoteMeetingAddressShort => 'Enter the full meeting address';

  @override
  String get enpQuoteFeeRemarksLabel => 'Rate or reason';

  @override
  String get enpQuoteFeeRemarksHelp =>
      'The notarial book records a rate or reason for every notarization fee. Choose one, or type your own.';

  @override
  String get enpQuoteFeeRemarksRequired => 'Choose a rate or reason.';

  @override
  String get enpQuoteHybridNeedsThree =>
      'Hybrid sessions need at least 3 signers (the notary, the client, and at least one more). Add a witness or another principal, or use a remote or in-person session.';

  @override
  String get enpSessionDocsPlotFields => 'Plot signature fields';

  @override
  String get enpIenPlotOnWeb =>
      'Place the signature fields on the Notario.PH website for now. Once the session is prepared you can place them here.';

  @override
  String get enpSessionDocsConfirmPlotTitle => 'Confirm signature plotting';

  @override
  String get enpSessionDocsConfirmPlotBody =>
      'Did you finish placing the fields and choose Send or Send & Sign Later in the plotter? Confirming will make signing available to the assigned signers.';

  @override
  String get enpSessionDocsNotYet => 'Not yet';

  @override
  String get enpSessionDocsYesSent => 'Yes, I sent it';

  @override
  String get enpSessionDocsTitle => 'Session documents';

  @override
  String get enpSessionDocsClose => 'Close';

  @override
  String get enpSessionDocsEmpty => 'No session documents found.';

  @override
  String get enpSessionDocsRefresh => 'Refresh documents';

  @override
  String get enpSessionDocsCreateProject => 'Create signing project';

  @override
  String get enpSessionDocsAssignSigners => 'Assign signers';

  @override
  String get enpSessionDocsOpenStatus => 'Open signing status';

  @override
  String get enpSessionDocsAssignHelp =>
      'Select the principal first, then any witnesses. The notary is always included and signs last. Use the arrows to reorder signers with the same role.';

  @override
  String get enpSessionDocsTurnSigned => 'Signed';

  @override
  String get enpSessionDocsTurnCurrent => 'Current';

  @override
  String get enpSessionDocsTurnWaiting => 'Waiting';

  @override
  String get enpSessionDocsSelectRequired =>
      'Select at least one principal and include the notary to continue.';

  @override
  String get enpSessionDocsSaveAssignments => 'Save signer assignments';

  @override
  String enpSessionDocsSignerPosition(int position, String name) {
    return '$position. $name';
  }

  @override
  String get enpSessionDocsMoveEarlier => 'Move earlier';

  @override
  String get enpSessionDocsMoveLater => 'Move later';

  @override
  String get shellErrorEmailTitle => 'Confirm your email first';

  @override
  String get shellErrorEmailBody =>
      'This needs a confirmed email address. Enter the code we email you, then try again.';

  @override
  String get onbVerifyLater => 'Verify later';

  @override
  String get homeConfirmEmailTitle => 'Confirm your email';

  @override
  String get homeConfirmEmailBody =>
      'Enter the code we email you to open your documents, messages and requests.';

  @override
  String get homeConfirmEmailAction => 'Confirm email';

  @override
  String get gateEmailTitle => 'Confirm your email first';

  @override
  String get gateEmailBody =>
      'These open once your email is confirmed. It takes a minute.';

  @override
  String get enpDetailNotYet => 'Not yet';

  @override
  String get enpDetailNotSet => 'Not set';

  @override
  String get enpDetailAwaitingReview => 'Awaiting review';

  @override
  String get enpDetailQuoteSent => 'Quote sent';

  @override
  String get enpDetailCompleted => 'Completed';

  @override
  String get enpDetailScheduled => 'Scheduled';

  @override
  String get enpDetailApproved => 'Approved';

  @override
  String get enpDetailQuoteDeclined => 'Quote declined';

  @override
  String get enpDetailApproveThisUploadTo =>
      'Approve this upload to review it exclusively, then send a quote.';

  @override
  String get enpDetailTheEnpIsReviewing => 'The ENP is reviewing this upload.';

  @override
  String get enpDetailWaitingForTheClient =>
      'Waiting for the client to review and pay.';

  @override
  String get enpDetailTheQuoteHasBeen => 'The quote has been accepted.';

  @override
  String get enpDetailNoFurtherActionIs => 'No further action is needed.';

  @override
  String get enpDetailQuoteReady => 'Quote ready';

  @override
  String enpDetailIsReadyForReview(Object quoteTotalPhp) {
    return '$quoteTotalPhp is ready for review.';
  }

  @override
  String get enpDetailReviewTheQuote => 'Review the quote.';

  @override
  String get enpDetailReviewTheNotaryQuote => 'Review the notary quote.';

  @override
  String get enpDetailAppointmentConfirmed => 'Appointment confirmed';

  @override
  String get enpDetailYourAppointmentIsConfirmed =>
      'Your appointment is confirmed.';

  @override
  String get enpDetailSessionInProgress => 'Session in progress';

  @override
  String get enpDetailReturnToTheLobby =>
      'Return to the lobby when the meeting is active.';

  @override
  String get enpDetailAppointmentComplete => 'Appointment complete';

  @override
  String get enpDetailReceiptsAndCompletedPayment =>
      'Receipts and completed payment details are available here.';

  @override
  String get enpDetailAppointmentCancelled => 'Appointment cancelled';

  @override
  String get enpDetailThisAppointmentIsNo =>
      'This appointment is no longer active.';

  @override
  String get enpDetailRequestDeclined => 'Request declined';

  @override
  String get enpDetailTheLawyerDeclinedThis =>
      'The lawyer declined this consultation request.';

  @override
  String get enpDetailTheNotaryDeclinedThis =>
      'The notary declined this appointment request.';

  @override
  String get enpDetailWaitingForLawyerReview => 'Waiting for lawyer review';

  @override
  String get enpDetailYourLawyerWillReview =>
      'Your lawyer will review the consultation and send the next step.';

  @override
  String get enpDetailWaitingForNotaryReview => 'Waiting for notary review';

  @override
  String get enpDetailYourNotaryWillReview =>
      'Your notary will review the appointment and send the next step.';

  @override
  String get enpDetailRequestReceived => 'Request received';

  @override
  String get enpDetailUploadReceived => 'Upload received';

  @override
  String get enpDetailWaitingForTheLawyer =>
      'Waiting for the lawyer to issue a quote.';

  @override
  String get enpDetailWaitingForTheEnp =>
      'Waiting for the ENP to issue a quote.';

  @override
  String get enpDetailWaitingForTheClient2 =>
      'Waiting for the client to accept and pay the quote.';

  @override
  String get enpDetailWaitingForThePrincipal =>
      'Waiting for the principal to accept and pay the quote.';

  @override
  String get enpDetailConsultationRoomOpened => 'Consultation room opened.';

  @override
  String get enpDetailRemoteOnlineNotarizationRoom =>
      'Remote online notarization room opened.';

  @override
  String get enpDetailWaitingForTheLawyer2 =>
      'Waiting for the lawyer to open the room.';

  @override
  String get enpDetailWaitingForTheEnp2 =>
      'Waiting for the ENP to open the room.';

  @override
  String get enpDetailApproveTheRequestThen =>
      'Approve the request, then send a quote.';

  @override
  String get enpDetailApproveTheUploadThen =>
      'Approve the upload, then send a quote.';

  @override
  String get enpDetailSendTheQuoteTo => 'Send the quote to the client.';

  @override
  String get enpDetailSendTheQuoteTo2 => 'Send the quote to the principal.';

  @override
  String get enpDetailWaitForTheLawyer =>
      'Wait for the lawyer to send a quote.';

  @override
  String get enpDetailWaitForTheEnp => 'Wait for the ENP to send a quote.';

  @override
  String get enpDetailWaitForTheClient => 'Wait for the client to pay.';

  @override
  String get enpDetailWaitForThePrincipal => 'Wait for the principal to pay.';

  @override
  String get enpDetailJoinTheConsultation => 'Join the consultation.';

  @override
  String get enpDetailJoinTheLiveNotarial => 'Join the live notarial session.';

  @override
  String get enpDetailStartTheConsultation => 'Start the consultation.';

  @override
  String get enpDetailStartTheLiveNotarial =>
      'Start the live notarial session.';

  @override
  String get enpDetailNoFurtherActionIs2 => 'No further action is available.';

  @override
  String get enpDetailWaitForTheAppointment =>
      'Wait for the appointment to become available.';

  @override
  String get enpDetailOpenTheIenSession => 'Open the IEN session.';

  @override
  String get enpDetailYourCommissionIsNot =>
      'Your commission is not active. Notarial actions are unavailable.';

  @override
  String get enpDetailVerifyIdentityOnProfile =>
      'Verify identity on Profile to join';

  @override
  String get enpDetailClient => 'Client';

  @override
  String get enpDetailWitness => 'Witness';

  @override
  String get enpDetailCredibleWitness => 'Credible witness';

  @override
  String get enpDetailSchedule => 'Schedule';

  @override
  String get enpDetailStatus => 'Status';

  @override
  String get enpDetailRequestDetails => 'Request details';

  @override
  String get enpDetailUploadDetails => 'Upload details';

  @override
  String get enpDetailLawyer => 'Lawyer';

  @override
  String get enpDetailNotAssigned => 'Not assigned';

  @override
  String get enpDetailQuote => 'Quote';

  @override
  String get enpDetailNotQuotedYet => 'Not quoted yet';

  @override
  String get enpDetailDocuments => 'Documents';

  @override
  String get enpDetailDuration => 'Duration';

  @override
  String get enpDetailRecording => 'Recording';

  @override
  String get enpDetailYesClientAndEnp => 'Yes — client and ENP';

  @override
  String get enpDetailYesClientOnly => 'Yes — client only';

  @override
  String get enpDetailYesEnpOnly => 'Yes — ENP only';

  @override
  String get enpDetailNo => 'No';

  @override
  String get enpDetailTimelineHistory => 'Timeline history';

  @override
  String get enpDetailInProgress => 'In progress';

  @override
  String get enpDetailPending => 'Pending';

  @override
  String get enpDetailEveryStepOfThis =>
      'Every step of this consultation, in order.';

  @override
  String get enpDetailEveryStepOfThis2 =>
      'Every step of this notarization, in order.';

  @override
  String get enpDetailQuoteNotes => 'Quote notes';

  @override
  String get enpDetailNotary => 'Notary';

  @override
  String get enpDetailSession => 'Session';

  @override
  String get enpDetailService => 'Service';

  @override
  String get enpDetailConsultation => 'Consultation';

  @override
  String get enpDetailNotarization => 'Notarization';

  @override
  String get enpDetailAcknowledgment => 'Acknowledgment';

  @override
  String get enpDetailJurat => 'Jurat';

  @override
  String get enpDetailCopyCertification => 'Copy Certification';

  @override
  String get enpDetailSignatureWitnessing => 'Signature Witnessing';

  @override
  String get enpDetailPaymentAndChanges => 'Payment and changes';

  @override
  String enpDetailRefundStatus(Object text) {
    return 'Refund status: $text';
  }

  @override
  String get enpDetailCurrentPaymentReceiptAnd =>
      'Current payment, receipt, and lawyer change status.';

  @override
  String get enpDetailCurrentPaymentReceiptAnd2 =>
      'Current payment, receipt, and notary change status.';

  @override
  String get enpDetailProposedMeeting => 'Proposed meeting';

  @override
  String get enpDetailQuotedTotal => 'Quoted total';

  @override
  String get enpDetailNotes => 'Notes';

  @override
  String get enpDetailLawyerSFee => 'Lawyer\'s fee';

  @override
  String get enpDetailNotarialFee => 'Notarial fee';

  @override
  String get enpDetailSessionQredits => 'Session Qredits';

  @override
  String get enpDetailConvenienceFee => 'Convenience fee';

  @override
  String get enpDetailProcessingFee => 'Processing fee';

  @override
  String get enpDetailTotal => 'Total';

  @override
  String get enpDetailPaymentStatus => 'Payment status';

  @override
  String get enpDetailPaid => 'Paid';

  @override
  String get enpDetailPaymentMethod => 'Payment method';

  @override
  String get enpDetailReferenceNumber => 'Reference number';

  @override
  String get enpDetailEnterAValidEmail => 'Enter a valid email';

  @override
  String get enpDetailInviteEmailSent => 'Invite email sent.';

  @override
  String get enpDetailInviteLinkCopied => 'Invite link copied.';

  @override
  String get enpDetailClientPrincipal => 'Client (principal)';

  @override
  String get enpDetailWaitingForEnpAssignment => 'Waiting for ENP assignment';

  @override
  String get enpDetailSharedPoolWaitingFor =>
      'Shared pool — waiting for a lawyer to approve';

  @override
  String get enpDetailSharedPoolWaitingFor2 =>
      'Shared pool — waiting for a notary to approve';

  @override
  String get enpDashReviewYourQreditBalance =>
      'Review your Qredit balance and activity statistics. Check certification, KYC, and your Supreme Court commission under Account status. Complete any missing notarial credentials, then use Notarization services to manage appointments and IEN sessions.';

  @override
  String get enpDashWelcomeBack => 'Welcome back';

  @override
  String enpDashWelcomeBackAttyName(Object name) {
    return 'Welcome back, Atty $name';
  }

  @override
  String get enpDashCertificationKycSupremeCourt =>
      'Certification, KYC, Supreme Court commission status, and shortcuts to appointments and IEN sessions.';

  @override
  String get enpDashDashboard => 'Dashboard';

  @override
  String get enpDashBlocked => 'Blocked';

  @override
  String enpDashDayNotice(Object warningTier) {
    return '$warningTier-day notice';
  }

  @override
  String get enpDashPending => 'Pending';

  @override
  String get enpDashActive => 'Active';

  @override
  String get enpDashCompleteCertificationFirst =>
      'Complete certification first';

  @override
  String enpDashCommissionExpiresInDays(Object daysRemaining) {
    return 'Commission expires in $daysRemaining days — renew before expiry';
  }

  @override
  String get enpDashAwaitingScActivation => 'Awaiting SC activation';

  @override
  String get enpDashCommissionOnFileWith =>
      'Commission on file with the Supreme Court';

  @override
  String get enpDashCertifiedUseViewTo =>
      'Certified — use View to load PDF from QLearn';

  @override
  String get enpDashNotIssuedByQlearn => 'Not issued by QLearn yet';

  @override
  String get enpDashUpcomingMaintenanceWindows =>
      'Upcoming Maintenance Windows';

  @override
  String get enpDashActivityStatistics => 'Activity statistics';

  @override
  String get enpDashTotalAppointments => 'Total appointments';

  @override
  String get enpDashAllAppointmentRequests => 'All appointment requests';

  @override
  String get enpDashActiveSessions => 'Active sessions';

  @override
  String get enpDashConfirmedOrCurrentlyIn =>
      'Confirmed or currently in session';

  @override
  String get enpDashTotalEarnings => 'Total earnings';

  @override
  String get enpDashQuotedEarningsFromLoaded =>
      'Quoted earnings from loaded appointments';

  @override
  String get enpDashUpcomingSessions => 'Upcoming sessions';

  @override
  String get enpDashUpcomingActiveRequests => 'Upcoming active requests';

  @override
  String get enpDashDocumentTypeOverview => 'Document type overview';

  @override
  String get enpDashMonthlyEarnings => 'Monthly earnings';

  @override
  String get enpDashNoUpcomingSessions => 'No upcoming sessions';

  @override
  String get enpDashAccountStatus => 'Account status';

  @override
  String get enpDashCertification => 'Certification';

  @override
  String get enpDashEnpCertified => 'ENP Certified';

  @override
  String get enpDashExamPassed => 'Exam passed';

  @override
  String get enpDashNotCertified => 'Not certified';

  @override
  String get enpDashFinalizeCertificate => 'Finalize certificate';

  @override
  String get enpDashCompleteCertification => 'Complete certification';

  @override
  String get enpDashOnboarding => 'Onboarding';

  @override
  String get enpDashComplete => 'Complete';

  @override
  String get enpDashGetStarted => 'Get started';

  @override
  String get enpDashClientProfile => 'Client profile';

  @override
  String get enpDashInProgress => 'In progress';

  @override
  String get enpDashAllStepsComplete => 'All steps complete';

  @override
  String get enpDashAccountSetup => 'Account setup';

  @override
  String get enpDashOptionalOrganizationDetails =>
      'Optional organization details';

  @override
  String get enpDashFinishRemainingOnboardingSteps =>
      'Finish remaining onboarding steps';

  @override
  String get enpDashAccountRole => 'Account role';

  @override
  String get enpDashLawyer => 'Lawyer';

  @override
  String get enpDashClient => 'Client';

  @override
  String get enpDashPlatformAccessLevel => 'Platform access level';

  @override
  String enpDashMemberOf(Object subOrgName) {
    return 'Member of $subOrgName';
  }

  @override
  String get enpDashKycStatus => 'KYC status';

  @override
  String get enpDashVerified => 'Verified';

  @override
  String get enpDashNotDone => 'Not done';

  @override
  String get enpDashKycComplete => 'KYC complete';

  @override
  String get enpDashVerificationUnderReview => 'Verification under review';

  @override
  String get enpDashCompleteKycVerification => 'Complete KYC verification';

  @override
  String get enpDashScCommission => 'SC Commission';

  @override
  String get enpDashEnpProfileAlreadySet => 'ENP Profile already set up';

  @override
  String get enpDashCompleteYourEnpProfile =>
      'Complete your ENP Profile for SC sync';

  @override
  String get enpDashYourNotarialCredentialsAre =>
      'Your notarial credentials are on file and ready for Supreme Court sync of notarial acts.';

  @override
  String get enpDashCompleteTheseFieldsFor =>
      'Complete these fields for your electronic notarial seal on signed documents and for Supreme Court eNotarization registry sync.';

  @override
  String get enpDashElectronicNotarialCommission =>
      'Electronic Notarial Commission';

  @override
  String get enpDashSubmitYourPersonalQualifications =>
      'Submit your personal qualifications, supporting documents, and undertakings to the Electronic Notary Administrator (ENA) for commission processing.';

  @override
  String get enpDashYourNotariophEnpCertificate =>
      'Your NotarioPH ENP Certificate';

  @override
  String get enpDashYourCertificate => 'Your Certificate';

  @override
  String get enpDashQlearnMetadataUnavailableTry =>
      'QLearn metadata unavailable — try View or Refresh';

  @override
  String get enpDashClickViewToLoad =>
      'Click View to load the PDF from QLearn, or Refresh to sync metadata.';

  @override
  String get enpDashRefreshing => 'Refreshing';

  @override
  String get enpDashRefresh => 'Refresh';

  @override
  String get enpDashIdentityVerification => 'Identity verification';

  @override
  String get enpDashUnderReview => 'Under review';

  @override
  String get enpDashDeclined => 'Declined';

  @override
  String get enpDashExpired => 'Expired';

  @override
  String get enpDashNotVerified => 'Not verified';

  @override
  String get enpDashThisIdentityIsAlready =>
      'This identity is already registered to another NotarioPH account. Each person can verify only one account. You can try again, or contact support if you believe this is a mistake.';

  @override
  String get enpDashYourIdentityIsVerified =>
      'Your identity is verified. You can perform electronic notarization and manage your ENP practice on NotarioPH.';

  @override
  String get enpDashCompleteLivenessCheckAnd =>
      'Complete liveness check and upload a valid government ID to unlock notarization and registry features.';

  @override
  String enpDashReference(Object identityBlockedReference) {
    return 'Reference: $identityBlockedReference';
  }

  @override
  String get enpDashLivenessCheck => 'Liveness check';

  @override
  String get enpDashGovernmentIdUpload => 'Government ID upload';

  @override
  String get enpDashNotarizationServices => 'Notarization services';

  @override
  String get enpDashManageAppointments => 'Manage appointments';

  @override
  String get enpDashNoPendingRequests => 'No pending requests';

  @override
  String enpDashPendingRequests(Object pending) {
    return '$pending pending requests';
  }

  @override
  String get enpDashIenSession => 'IEN Session';

  @override
  String get enpDashResumeInPersonElectronic =>
      'Resume in-person electronic notarization sessions.';

  @override
  String get enpDashDocumentVerifier => 'Document verifier';

  @override
  String get enpDashConfirmANotarizedPdf =>
      'Confirm a notarized PDF is authentic.';

  @override
  String enpDashOutstandingDebtQreditsClear(Object tokenDebt) {
    return 'Outstanding debt: $tokenDebt Qredits — clear before starting a session.';
  }

  @override
  String enpDashQreditsPaidAndWaiting(Object pendingApprovalTokens) {
    return '$pendingApprovalTokens Qredits paid and waiting for approval — not spendable yet.';
  }

  @override
  String enpDashFromCancelledBookings(Object fromCancellationTokens) {
    return '$fromCancellationTokens from cancelled bookings';
  }

  @override
  String get enpDashRequestQredits => 'Request Qredits';

  @override
  String get enpDashPurchaseQredits => 'Purchase Qredits';

  @override
  String get enpDashAvailableSoon => 'Available soon';

  @override
  String get enpDashSubmitRequirements => 'Submit requirements';

  @override
  String get enpDashViewHearingOutcome => 'View hearing outcome';

  @override
  String get enpDashOpenHearingLobby2 => 'Open hearing lobby';

  @override
  String get enpDashReviewApplication => 'Review application';

  @override
  String get enpDashViewSubmittedRequirements => 'View submitted requirements';

  @override
  String get enpDashCommissionSummaryHearing => 'Commission summary hearing';

  @override
  String enpDashScheduled(Object scheduledAt) {
    return 'Scheduled $scheduledAt';
  }

  @override
  String get enpApptsThisUploadIsNo =>
      'This upload is no longer available for approval.';

  @override
  String get enpApptsYouNeedMoreQredits =>
      'You need more Qredits before approving this upload.';

  @override
  String get enpApptsUploadApprovedSendYour =>
      'Upload approved. Send your quote next.';

  @override
  String get enpApptsEnterAReason => 'Enter a reason';

  @override
  String get enpApptsCancelThisQuote => 'Cancel this quote?';

  @override
  String get enpApptsRejectThisRequest => 'Reject this request?';

  @override
  String get enpApptsRequestReleasedBackTo =>
      'Request released back to the pool.';

  @override
  String get enpApptsDocument => 'Document';

  @override
  String get enpApptsAppointmentConfirmed => 'Appointment confirmed.';

  @override
  String get enpApptsScheduleConflict => 'Schedule conflict';

  @override
  String get enpApptsClientUnresponsive => 'Client unresponsive';

  @override
  String get enpApptsIncompleteDocuments => 'Incomplete documents';

  @override
  String get enpApptsCannotNotarizeThisInstrument =>
      'Cannot notarize this instrument';

  @override
  String get enpApptsPersonalEmergency => 'Personal emergency';

  @override
  String get enpApptsOther => 'Other';

  @override
  String get enpApptsSelectAReason => 'Select a reason';

  @override
  String get enpApptsAppointmentCancelled => 'Appointment cancelled.';

  @override
  String get enpApptsSigner => 'Signer';

  @override
  String get enpApptsFilterUploads => 'Filter uploads';

  @override
  String get enpApptsFilterSessions => 'Filter sessions';

  @override
  String get enpApptsSessions => 'Sessions';

  @override
  String get enpApptsDocumentReviews => 'Document reviews';

  @override
  String get enpApptsInPersonSession => 'In-person sessions';

  @override
  String get enpApptsAllTime => 'All time';

  @override
  String get enpApptsToday => 'Today';

  @override
  String get enpApptsYesterday => 'Yesterday';

  @override
  String get enpApptsPastWeek => 'Past week';

  @override
  String get enpApptsConsultation => 'Consultation';

  @override
  String get enpApptsApproving => 'Approving…';

  @override
  String get enpApptsApprove => 'Approve';

  @override
  String get enpApptsThisRequestHasChanged => 'This request has changed.';

  @override
  String get enpApptsCancelQuote => 'Cancel quote';

  @override
  String get enpApptsReject => 'Reject';

  @override
  String enpApptsUpdated(Object date) {
    return 'Updated $date';
  }

  @override
  String get enpApptsSendQuote2 => 'Send quote';

  @override
  String get enpApptsConfirm2 => 'Confirm';

  @override
  String get enpApptsRejoinSession => 'Rejoin session';

  @override
  String get enpApptsStartSession => 'Start session';

  @override
  String get enpApptsYourCommissionIsNot =>
      'Your commission is not active. Notarial actions are unavailable. You can still take consultations.';

  @override
  String get enpApptsNoDocumentReviewsFound => 'No document reviews found';

  @override
  String get enpApptsNoSessionsFound => 'No sessions found';

  @override
  String get enpQuoteAcknowledgment => 'Acknowledgment';

  @override
  String get enpQuoteJurat => 'Jurat';

  @override
  String get enpQuoteCopyCertification => 'Copy Certification';

  @override
  String get enpQuoteSignatureWitnessing => 'Signature Witnessing';

  @override
  String get enpQuoteEnterAWholePeso => 'Enter a whole peso amount, 0 or more';

  @override
  String get enpQuoteThisRequestCannotBe =>
      'This request cannot be quoted with its current number of documents.';

  @override
  String get enpQuoteSignerSchedulesCannotBe =>
      'Signer schedules cannot be in the past. Update the schedule and try again.';

  @override
  String get enpQuoteHowManyPeopleWill =>
      'How many people will sign during this session?';

  @override
  String get enpQuoteHowManyPeopleWill2 =>
      'How many people will sign this document, including you and the principal?';

  @override
  String get enpQuoteAtLeastOneClient =>
      'At least one client (principal) is required.';

  @override
  String get enpQuoteAttachedStampsStayOn =>
      'Attached stamps stay on the document. The quoted fee is ₱0.';

  @override
  String get enpQuoteDocument => 'Document';

  @override
  String get enpQuoteOther => 'Other';

  @override
  String get enpQuoteDescribeYourDocument => 'Describe your document';

  @override
  String get enpQuoteSending => 'Sending…';

  @override
  String get enpQuoteSendQuoteToClient => 'Send quote to client';

  @override
  String get enpDashChartsNoNotarizationDataYet => 'No notarization data yet';

  @override
  String get enpDashChartsNoQuotedEarningsYet => 'No quoted earnings yet';

  @override
  String get enpIenCompletedDone => 'Done';

  @override
  String get enpIenPlotAlreadySent =>
      'These fields are already sent to the signing provider, so they can\'t be moved now.';

  @override
  String get enpIenPlotOpenFailed =>
      'We couldn\'t open the field placement page. Try again in a moment.';

  @override
  String get enpSessionDocsPlottingClosedWithoutSending =>
      'Plotting closed without sending. Open Plot signature fields to continue.';

  @override
  String get enpSessionDocsDocument => 'Document';

  @override
  String get enpSessionDocsSigningComplete => 'Signing complete';

  @override
  String get enpSessionDocsSignatureFieldsSaved => 'Signature fields saved';

  @override
  String get enpSessionDocsPrepareSignatureFieldsFor =>
      'Prepare signature fields for this document.';

  @override
  String get enpSessionDocsNotaryAlwaysSignsLast =>
      'Notary · always signs last';

  @override
  String get enpSessionDocsWaitingForThisParticipant =>
      'Waiting for this participant to join';

  @override
  String get enpQuoteInstrAffidavitOfLoss => 'Affidavit of Loss';

  @override
  String get enpQuoteInstrAffidavitOfDiscrepancy => 'Affidavit of Discrepancy';

  @override
  String get enpQuoteInstrAffidavitOfNameDiscrepancyStocks =>
      'Affidavit of Name Discrepancy (Stocks)';

  @override
  String get enpQuoteInstrJudicialAffidavitAffirmationOrOath =>
      'Judicial Affidavit (Affirmation or Oath)';

  @override
  String get enpQuoteInstrAffidavitOfUndertakingLucForm =>
      'Affidavit of Undertaking (LUC Form No. 2)';

  @override
  String get enpQuoteInstrAffidavitOfUndertakingWithMinor =>
      'Affidavit of Undertaking with Minor';

  @override
  String get enpQuoteInstrAffidavitOfUndertakingToSubmit =>
      'Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate';

  @override
  String get enpQuoteInstrOmnibusSwornStatement => 'Omnibus Sworn Statement';

  @override
  String get enpQuoteInstrCopyCertification => 'Copy Certification';

  @override
  String get enpQuoteInstrVerificationAndCertificationAgainstForum =>
      'Verification and Certification Against Forum Shopping';

  @override
  String get enpQuoteInstrPetitionForVoluntaryConfinementFor =>
      'Petition for Voluntary Confinement for Treatment';

  @override
  String get enpQuoteInstrGsisBoardOfTrusteesPetition =>
      'GSIS Board of Trustees Petition';

  @override
  String get enpQuoteInstrSwornStatementOfAssetsLiabilities =>
      'Sworn Statement of Assets, Liabilities and Net Worth';

  @override
  String get enpQuoteInstrAffidavitOfDesistance => 'Affidavit of Desistance';

  @override
  String get enpQuoteInstrDeedOfAbsoluteSale => 'Deed of Absolute Sale';

  @override
  String get enpQuoteInstrSpecialPowerOfAttorney => 'Special Power of Attorney';

  @override
  String get enpQuoteInstrDeedOfDonation => 'Deed of Donation';

  @override
  String get enpQuoteInstrContractOfLease => 'Contract of Lease';

  @override
  String get enpQuoteInstrRealEstateMortgage => 'Real Estate Mortgage';

  @override
  String get enpQuoteInstrContractOfServices => 'Contract of Services';

  @override
  String get enpQuoteInstrGeneralPowerOfAttorney => 'General Power of Attorney';

  @override
  String get enpQuoteOathAffirmation => 'Oath / Affirmation';

  @override
  String get enpQuoteSelectDocumentType => 'Select a document type';

  @override
  String get enpDetailOathAffirmation => 'Oath / Affirmation';

  @override
  String get enpDashViewDownloadAreUnavailable =>
      'View / Download are unavailable until a QLearn certificate (QLRN-…) is issued.';

  @override
  String get enpDetailTheLawyer => 'The lawyer';

  @override
  String get enpDetailTheEnp => 'The ENP';

  @override
  String enpDetailQuoteIssuedConsultation(Object name) {
    return '$name issued a quote for this consultation.';
  }

  @override
  String enpDetailQuoteIssuedUpload(Object name) {
    return '$name issued a quote for this upload.';
  }

  @override
  String get enpDetailQuoteAccepted => 'Quote accepted.';

  @override
  String get enpDetailQuoteAcceptedPaid =>
      'Quote accepted and payment confirmed.';

  @override
  String get enpDetailDocument => 'Document';

  @override
  String get enpApptsDateLabelScheduled => 'Scheduled';

  @override
  String get enpApptsDateLabelUploaded => 'Uploaded';

  @override
  String get enpApptsDateLabelUpdated => 'Updated';

  @override
  String get enpDashCommissionNotActive =>
      'Commission not active for notarial acts';

  @override
  String get ienSignTitle => 'Sign in person';

  @override
  String get ienSignLoading => 'Getting your signing details';

  @override
  String get ienSignLoadFailed =>
      'We couldn\'t load your signing details. Check your connection and try again.';

  @override
  String get ienSignNoDocument =>
      'No document is assigned to you yet. Your notary will assign one, then you can come back here.';

  @override
  String get ienSignLockedTitle => 'Signing opens soon';

  @override
  String ienSignLockedBody(String time) {
    return 'Signing opens at $time, 15 minutes before your slot. Come back then.';
  }

  @override
  String get ienSignWitnessTitle => 'Waiting for the principal';

  @override
  String get ienSignWitnessBody =>
      'The principal signs first. When they finish, you can check in and sign.';

  @override
  String get ienSignIntro =>
      'Check in before you sign. Tick the statement, then confirm today\'s identity check and where you are.';

  @override
  String get ienSignStatementTitle => 'Your statement';

  @override
  String get ienSignStatementRecorded =>
      'You already acknowledged this statement.';

  @override
  String get ienSignStatementNotNeeded =>
      'No statement is needed for you on this document.';

  @override
  String get ienSignStatementFirst => 'Tick the statement first.';

  @override
  String get ienSignLivenessTitle => 'Today\'s identity check';

  @override
  String get ienSignLivenessChecking => 'Checking your identity check';

  @override
  String get ienSignLivenessDone => 'Done for today.';

  @override
  String get ienSignLivenessMissing =>
      'Not done yet today. It opens in your browser, then brings you back here.';

  @override
  String get ienSignLivenessRefused =>
      'Your last identity check did not pass. Try it again.';

  @override
  String get ienSignLivenessStart => 'Start identity check';

  @override
  String get ienSignLivenessCouldNotOpen =>
      'We couldn\'t open the identity check. Please try again.';

  @override
  String get ienSignLocationTitle => 'Your location';

  @override
  String get ienSignLocationIdle =>
      'We check that you are in the Philippines, then that you are near your notary.';

  @override
  String get ienSignLocationChecking => 'Checking where you are';

  @override
  String get ienSignLocationVerified => 'Location confirmed.';

  @override
  String get ienSignLocationDenied =>
      'Let the app see where you are. A notary may only act while you are in the Philippines. Turn Location on for NotarioPH in Settings, then check again.';

  @override
  String get ienSignLocationUnknown =>
      'We couldn\'t check your location just now. Please try again.';

  @override
  String get ienSignLocationStart => 'Check my location';

  @override
  String get ienSignCheckAgain => 'Check again';

  @override
  String get ienSignAskSigned => 'Did you finish signing?';

  @override
  String get ienSignConfirmSigned => 'Yes, I signed';

  @override
  String get ienSignNotSigned => 'No, I closed it';

  @override
  String get ienSignPresenceTitle => 'Near your notary';

  @override
  String get ienSignPresenceTitleNotary => 'At your signing location';

  @override
  String get ienSignPresenceRecording => 'Recording your presence';

  @override
  String ienSignBlockedTooFar(int distance, int radius) {
    return 'You are $distance m from your notary\'s signing location. Move within $radius m and check again.';
  }

  @override
  String ienSignBlockedTooFarNoDistance(int radius) {
    return 'You are too far from your notary\'s signing location. Move within $radius m and check again.';
  }

  @override
  String get ienSignBlockedNotaryAbsent =>
      'Your notary has not set the signing location yet. We keep checking.';

  @override
  String get ienSignBlockedNotaryStale =>
      'Your notary\'s signing location has expired. Ask your notary to set it again. We keep checking.';

  @override
  String get ienSignBlockedSelfStale =>
      'Your location check expired. Check again.';

  @override
  String get ienSignBlockedLiveness =>
      'Today\'s identity check is missing. Finish it, then check again.';

  @override
  String get ienSignBlockedLocation =>
      'Your location is not confirmed yet. Check again.';

  @override
  String get ienSignBlockedAccuracy =>
      'Your location is not precise enough. Move near a window and check again.';

  @override
  String get ienSignBlockedOther =>
      'Your presence is not confirmed yet. Check again.';

  @override
  String get ienSignReadyTitle => 'You are checked in';

  @override
  String get ienSignReadyBody =>
      'Your notary can see you are here. You can sign now.';

  @override
  String get ienSignReadyBodyNotary =>
      'You are at your signing location. You can sign and seal now.';

  @override
  String get ienSignContinue => 'Continue to signing';

  @override
  String get ienSignOpening => 'Opening your document';

  @override
  String get ienSignContinueDisabled => 'Finish the steps above first.';

  @override
  String get ienSignDone => 'Done';

  @override
  String get ienSignPreSignedReadyBody =>
      'Your notary signs this document. Confirm your statement and tap Done.';

  @override
  String get ienSignAttestedTitle => 'Your statement is recorded';

  @override
  String get ienSignAttestedBody =>
      'Thank you. Your notary can sign and seal the document once every party has confirmed. You will get the notarial book link by email and in Messages.';

  @override
  String get ienSignConfirmingTitle => 'Confirming your signature';

  @override
  String get ienSignConfirmingBody =>
      'We are checking that your signature was recorded. This takes a moment.';

  @override
  String get ienSignNotShowingTitle => 'Your signature isn\'t showing yet';

  @override
  String get ienSignNotShowingBody =>
      'The signing page closed, and we can\'t see your signature on the document.';

  @override
  String get ienSignSignedTitle => 'You signed';

  @override
  String get ienSignSignedBody =>
      'Your signature is recorded. Your notary completes the notarisation next.';

  @override
  String get ienSignRosterTitle => 'Who has signed';

  @override
  String get ienSignRosterSigned => 'Signed';

  @override
  String get ienSignRosterWaiting => 'Waiting';

  @override
  String get ienSignRoleNotary => 'Notary';

  @override
  String get enpIenTitle => 'In-person session';

  @override
  String get enpIenRetry => 'Try again';

  @override
  String get enpIenNoDocuments => 'No documents are ready to prepare yet.';

  @override
  String enpIenDocumentFallback(int number) {
    return 'Document $number';
  }

  @override
  String get enpIenStepSigners => '1. Signers';

  @override
  String get enpIenStepPlot => '2. Signature fields';

  @override
  String get enpIenStepFinalise => '3. Prepare session';

  @override
  String get enpIenStatusDone => 'Done';

  @override
  String get enpIenStatusNext => 'Next';

  @override
  String get enpIenStatusWaiting => 'Waiting';

  @override
  String get enpIenSignersNone => 'This quote has no extra signers.';

  @override
  String get enpIenSignersIntro =>
      'Add the extra signers from your quote. Each needs a first name, last name and email.';

  @override
  String enpIenGroupClient(int number) {
    return 'Client $number';
  }

  @override
  String enpIenGroupWitness(int number) {
    return 'Witness $number';
  }

  @override
  String enpIenGroupEnp(int number) {
    return 'ENP $number';
  }

  @override
  String get enpIenFirstName => 'First name';

  @override
  String get enpIenLastName => 'Last name';

  @override
  String get enpIenEmail => 'Email';

  @override
  String get enpIenSaveSigners => 'Save signers';

  @override
  String get enpIenEditSigners => 'Edit signers';

  @override
  String get enpIenSignersSaved => 'Signers saved.';

  @override
  String get enpIenSignersLocked =>
      'Signers cannot change once someone has signed.';

  @override
  String enpIenSignerSummary(String label, String name) {
    return '$label: $name';
  }

  @override
  String get enpIenPlotNotReady => 'The signing project is not ready yet.';

  @override
  String get enpIenPlotSaveFirst => 'Save the signers first.';

  @override
  String get enpIenPlotIntro => 'Place the signature fields on the document.';

  @override
  String get enpIenPlotQsignIntro =>
      'The IEN session page opens. Tap Plot signature fields, place them, tap Complete plotting, then close the page.';

  @override
  String get enpIenEdstRequired =>
      'Review details and EDST in View Details first. Save the eDST details below to enable the session.';

  @override
  String get enpIenEdstAdd => 'Add eDST details';

  @override
  String get enpIenEdstEdit => 'Edit eDST details';

  @override
  String get enpIenEdstLoadFailed => 'Could not load the eDST details.';

  @override
  String get enpIenPlotButton => 'Place signature fields';

  @override
  String get enpIenPlotReopen => 'Re-open plotter';

  @override
  String get enpIenPlotDone => 'Signature fields placed.';

  @override
  String get enpIenPlotLocked =>
      'Fields cannot change once the session is prepared.';

  @override
  String get enpIenFinalisePrompt =>
      'Prepare the session. Signing links go out in a later step.';

  @override
  String get enpIenFinaliseNeedsPlot => 'Place the signature fields first.';

  @override
  String get enpIenFinaliseButton => 'Prepare signing session';

  @override
  String get enpIenFinalised => 'Session prepared.';

  @override
  String get enpIenSignerNotRegistered =>
      'A signer email must match a registered account.';

  @override
  String get enpApptsPrepareSession => 'Prepare session';

  @override
  String get enpIenPrepareTitle => 'Prepare documents';

  @override
  String get enpIenPrepareBody =>
      'Create the signing project for each document before placing fields.';

  @override
  String get enpIenPrepareButton => 'Prepare documents';

  @override
  String get enpIenPrepareDone => 'Documents are ready for plotting.';

  @override
  String get enpIenSavingSigners => 'Saving signers…';

  @override
  String get enpIenOpeningPlotter => 'Opening the plotter…';

  @override
  String get enpIenPreparingSession => 'Preparing the session…';

  @override
  String get enpIenPreparingDocuments => 'Preparing documents…';

  @override
  String get enpIenStepAnchor => 'Signing location';

  @override
  String get enpIenStepSend => 'Send sign links';

  @override
  String enpIenAnchorIntro(int radius) {
    return 'Stand where the signing happens. Signers must be within $radius m of this point.';
  }

  @override
  String get enpIenAnchorIntroNoRadius =>
      'Stand where the signing happens. Signers must be close to this point.';

  @override
  String get enpIenAnchorLivenessDone => 'Today\'s liveness check is done.';

  @override
  String get enpIenAnchorLivenessNeeded =>
      'Complete today\'s liveness check first.';

  @override
  String get enpIenAnchorLivenessRefused =>
      'Today\'s liveness check was refused. Try it again.';

  @override
  String get enpIenAnchorLivenessUnknown =>
      'Could not read today\'s liveness check.';

  @override
  String get enpIenAnchorLivenessStart => 'Start today\'s check';

  @override
  String get enpIenAnchorLivenessRecheck => 'Check again';

  @override
  String get enpIenAnchorLivenessOpened =>
      'Finish the check in the browser, then return here and tap Check again.';

  @override
  String get enpIenAnchorLivenessCouldNotOpen =>
      'Could not open the check. Try again.';

  @override
  String get enpIenAnchorCapture => 'Capture my location';

  @override
  String get enpIenAnchorRecapture => 'Capture again';

  @override
  String get enpIenAnchorCapturing => 'Checking and saving your location';

  @override
  String get enpIenAnchorNone => 'No location set yet.';

  @override
  String enpIenAnchorSet(String time) {
    return 'Location set at $time.';
  }

  @override
  String enpIenAnchorAccuracy(int meters) {
    return 'Accuracy: within $meters m.';
  }

  @override
  String enpIenAnchorFresh(int minutes) {
    return 'Valid for $minutes minutes after it is set.';
  }

  @override
  String enpIenAnchorStale(int minutes) {
    return 'This location is older than $minutes minutes. Capture it again.';
  }

  @override
  String get enpIenAnchorStatusError => 'Could not read the signing location.';

  @override
  String get enpIenAnchorVpn =>
      'A VPN or proxy is on. Turn it off and try again.';

  @override
  String get enpIenAnchorOutside =>
      'This location is not allowed. You must be in the Philippines.';

  @override
  String get enpIenAnchorPermissionDenied =>
      'Allow location access for this app, then try again.';

  @override
  String get enpIenAnchorLocationOff =>
      'Turn on location services, then try again.';

  @override
  String get enpIenAnchorUnavailable =>
      'Could not get your position. Move near a window and try again.';

  @override
  String get enpIenAnchorAccuracyLow =>
      'The GPS fix is too loose. Move outside or near a window and try again.';

  @override
  String get enpIenAnchorNotVerified =>
      'Your location could not be checked. Try again.';

  @override
  String get enpIenSendPrompt =>
      'Email and message each signer a link. Then show each client their QR code.';

  @override
  String get enpIenSendNeedsAnchor => 'Set the signing location first.';

  @override
  String get enpIenSendButton => 'Send sign links';

  @override
  String get enpIenSending => 'Sending sign links';

  @override
  String get enpIenLinksSent =>
      'Sign links sent. Each signer also got an email and a message.';

  @override
  String get enpIenHandoffTitle => 'Hand over the sign link';

  @override
  String enpIenHandoffCount(int number, int total) {
    return 'Signer $number of $total';
  }

  @override
  String get enpIenHandoffRoleClient => 'Client';

  @override
  String get enpIenHandoffRoleWitness => 'Witness';

  @override
  String get enpIenHandoffRoleNotary => 'Notary';

  @override
  String enpIenHandoffQrLabel(String name, String role) {
    return 'QR code for $name, $role. Scan it in the app to open their signing page.';
  }

  @override
  String get enpIenHandoffPrevious => 'Previous signer';

  @override
  String get enpIenHandoffNext => 'Next signer';

  @override
  String enpIenHandoffSigned(String name) {
    return '$name has signed.';
  }

  @override
  String get enpIenHandoffLocked => 'Unlocks after every client has signed.';

  @override
  String get enpIenHandoffBackup => 'Backup link';

  @override
  String get enpIenHandoffCopy => 'Copy link';

  @override
  String get enpIenHandoffShare => 'Share link';

  @override
  String get enpIenHandoffCopied => 'Link copied.';

  @override
  String get enpIenHandoffNone => 'No signers to show yet.';

  @override
  String get ienPendingTitle => 'Ready to sign';

  @override
  String ienPendingNotaryRole(Object notary, Object role) {
    return '$notary · $role';
  }

  @override
  String get ienPendingRolePrincipal => 'Signing as principal';

  @override
  String get ienPendingRoleWitness => 'Signing as witness';

  @override
  String get ienPendingSignNow => 'Sign now';

  @override
  String ienPendingOpensAt(Object time) {
    return 'Opens at $time';
  }

  @override
  String get ienPendingWaitingNotary =>
      'Your notary has not sent the signing link yet.';

  @override
  String get ienPendingWaitingTurn =>
      'Another signer goes first. Check back soon.';

  @override
  String get docStatusInPerson => 'In person';

  @override
  String docStatusInPersonBookedDetail(Object time) {
    return 'Meet your notary at $time.';
  }

  @override
  String get docStatusInPersonBookedDetailNoTime =>
      'Meet your notary in person.';

  @override
  String get docStatusInPersonLiveDetail =>
      'Your notary is ready for you. Tap to sign.';

  @override
  String get docInPersonScanAction => 'Scan your notary\'s code';

  @override
  String get scanSigningRefused =>
      'That is not a signing code from your notary. Ask them to show it again.';

  @override
  String get ienBookPageTitle => 'Notarial book';

  @override
  String get ienBookLoading => 'Checking the notarial book';

  @override
  String get ienBookLoadFailed =>
      'We could not read the notarial book. Check your connection and try again.';

  @override
  String get ienBookWaitingTitle => 'Notarial book not open yet';

  @override
  String get ienBookWaitingBody =>
      'Your notary opens it after the notarisation. This page updates by itself.';

  @override
  String get ienBookTurnTitle => 'Waiting for your turn';

  @override
  String get ienBookTurnBody =>
      'Another party signs first. This page updates by itself.';

  @override
  String get ienBookLiveTitle => 'Nothing to sign for the notarial book';

  @override
  String get ienBookLiveBody =>
      'Your notary completes it with the signature you already gave. You can close this page.';

  @override
  String get ienBookGateTitle => 'Check in again for the notarial book';

  @override
  String get ienBookGateBody =>
      'Stand near your notary. This check is needed again before you sign the book.';

  @override
  String get ienBookSignTitle => 'Sign the notarial book';

  @override
  String get ienBookSignBody =>
      'Your notary has opened the book. Read the entry and sign it.';

  @override
  String get ienBookOpenSheet => 'Open the notarial book';

  @override
  String get ienBookRecordedTitle => 'Your book signature is recorded';

  @override
  String get ienBookRecordedBody =>
      'Your notary finishes the notarisation next. This page updates by itself.';

  @override
  String get ienBookNotarisedTitle => 'Notarised';

  @override
  String get ienBookNotarisedBody => 'Your document is notarised and sealed.';

  @override
  String get ienBookSealPending =>
      'Your sealed PDF is being prepared. This page updates by itself.';

  @override
  String get ienBookOpenPdf => 'Open sealed PDF';

  @override
  String get ienBookOpeningPdf => 'Opening the sealed PDF';

  @override
  String get enpIenStepSeal => 'Sign and seal';

  @override
  String get enpIenSealSigned => 'You signed and sealed this document.';

  @override
  String get enpIenSealButton => 'Sign and seal';

  @override
  String get enpIenSealChecking => 'Checking who has signed.';

  @override
  String get enpIenSealLockLinks => 'Send the sign links first.';

  @override
  String get enpIenSealLockParties =>
      'Waiting for every client to finish signing this document.';

  @override
  String get enpIenSealLockWitnesses =>
      'Waiting for the witnesses to finish signing this document.';

  @override
  String enpIenSealLockAttest(String names) {
    return 'Waiting for $names to confirm the notarial statement.';
  }

  @override
  String get enpIenSealLockAttestAny =>
      'Waiting for every client and witness to confirm the notarial statement.';

  @override
  String get enpIenSealReady =>
      'Everyone has finished signing. Apply your signature and seal.';

  @override
  String get enpIenSealReadyPre =>
      'Everyone has confirmed the notarial statement. You can sign and seal now.';

  @override
  String get enpIenApplySealButton => 'Apply seal';

  @override
  String get enpIenApplyingSeal => 'Applying the seal';

  @override
  String get enpIenBookTitle => 'Notarial book';

  @override
  String get enpIenBookAfterSeal =>
      'Opens after you have signed and sealed this document.';

  @override
  String get enpIenBookLoading => 'Reading the notarial book.';

  @override
  String get enpIenBookUnavailable =>
      'The notarial book could not be read. Pull down to try again.';

  @override
  String get enpIenBookAuto =>
      'The parties\' signatures are recorded on the notarial book when you seal. There is nothing to hand over.';

  @override
  String get enpIenBookStartPrompt =>
      'Open the notarial book so each party can sign their entry.';

  @override
  String get enpIenBookWaiting =>
      'Waiting for a client to finish signing the document.';

  @override
  String get enpIenBookStartButton => 'Start notarial book';

  @override
  String get enpIenBookStarting => 'Opening the notarial book';

  @override
  String enpIenBookProgress(int signed, int total) {
    return '$signed of $total signed on the notarial book.';
  }

  @override
  String get enpIenBookNone =>
      'Waiting for the next signer to finish the document.';

  @override
  String get enpIenBookComplete => 'The notarial book is complete.';

  @override
  String get enpIenBookHandoffTitle => 'Hand over the notarial book link';

  @override
  String enpIenBookQrLabel(String name, String role) {
    return 'QR code for $name, $role. Scan it in the app to sign the notarial book.';
  }

  @override
  String get enpIenBookHandoffLocked =>
      'Unlocks after every client has signed the notarial book.';

  @override
  String get enpIenCompletedTitle => 'Notarisation complete';

  @override
  String get enpIenCompletedBody =>
      'This appointment has ended. The sealed document goes to the client.';

  @override
  String get ienSignSealedBody =>
      'Your signature and seal are recorded. Go back to the session card to open the notarial book.';

  @override
  String get consultDisclaimerTitle => 'Online Consultation Disclaimer';

  @override
  String get consultDisclaimerIntro => 'I understand and acknowledge that:';

  @override
  String get consultDisclaimerPoint1Title =>
      'No automatic attorney-client relationship';

  @override
  String get consultDisclaimerPoint1Body =>
      'Using Quanby Legal or its online consultation service does not, by itself, establish an attorney-client relationship with Quanby Legal or Quanby Solutions, Inc. Any attorney-client relationship arising from the consultation is solely between me and the consulting lawyer, subject to our separate engagement, applicable laws, and professional rules.';

  @override
  String get consultDisclaimerPoint2Title => 'Independent legal professionals';

  @override
  String get consultDisclaimerPoint2Body =>
      'The consulting lawyer acts in their independent professional capacity and exercises their own professional judgment. Any legal advice, opinion, or recommendation provided is solely that of the consulting lawyer and does not represent the views or position of Quanby Legal or Quanby Solutions, Inc.';

  @override
  String get consultDisclaimerPoint3Title =>
      'No employment or agency relationship';

  @override
  String get consultDisclaimerPoint3Body =>
      'A lawyer’s participation in or use of the platform does not, by itself, create an employer-employee, principal-agent, partnership, joint venture, or similar relationship between the lawyer and Quanby Legal or Quanby Solutions, Inc.';

  @override
  String get consultDisclaimerPoint4Title => 'Independent legal advice';

  @override
  String get consultDisclaimerPoint4Body =>
      'Quanby Legal and Quanby Solutions, Inc. do not direct, control, supervise, adopt, or guarantee the legal advice or professional judgment of any consulting lawyer.';

  @override
  String get consultDisclaimerClosing =>
      'By checking this box, I confirm that I have read, understood, and agreed to this disclaimer before proceeding with the online consultation.';

  @override
  String get consultDisclaimerAgree =>
      'I have read and agree to the Online Consultation Disclaimer.';

  @override
  String get consultDisclaimerRequired =>
      'Tick the Online Consultation Disclaimer to send your request.';

  @override
  String get consultLawyerAckTitle =>
      'Online Consultation Disclaimer and Professional Acknowledgment for Lawyers';

  @override
  String get consultLawyerAckIntro =>
      'As a consulting lawyer using Quanby Legal, I acknowledge and agree that:';

  @override
  String get consultLawyerAckPoint1Title => 'Independent Professional Practice';

  @override
  String get consultLawyerAckPoint1Body =>
      'I provide legal advice and services in my independent professional capacity, exercising my own professional judgment and complying with applicable laws, the Code of Professional Responsibility and Accountability, and other relevant rules governing the legal profession.';

  @override
  String get consultLawyerAckPoint2Title => 'Attorney-Client Relationship';

  @override
  String get consultLawyerAckPoint2Body =>
      'Any attorney-client relationship arising from a consultation is between me and the client, subject to applicable law and professional rules. I am responsible for clarifying the scope and terms of any professional engagement.';

  @override
  String get consultLawyerAckPoint3Title => 'Professional Responsibility';

  @override
  String get consultLawyerAckPoint3Body =>
      'I am solely responsible for the legal advice, opinions, recommendations, and representations I provide during the consultation. My participation in the platform does not make Quanby Legal or Quanby Solutions, Inc. the provider of my legal advice or a guarantor of my professional judgment.';

  @override
  String get consultLawyerAckPoint4Title => 'Confidentiality and Data Privacy';

  @override
  String get consultLawyerAckPoint4Body =>
      'I shall protect the confidentiality of client communications and personal information and comply with applicable legal, ethical, and data privacy obligations. I shall use client information only for authorized and legitimate purposes.';

  @override
  String get consultLawyerAckPoint5Title =>
      'No Unauthorized Recording or Disclosure';

  @override
  String get consultLawyerAckPoint5Body =>
      'I shall not record, capture, reproduce, distribute, or disclose the consultation, including its audio, video, screenshots, or related communications, except with the required prior consent of the affected participants and where permitted by applicable law and professional rules. I shall respect the privacy and confidentiality rights of all participants.';

  @override
  String get consultLawyerAckPoint6Title => 'Recording and Platform Security';

  @override
  String get consultLawyerAckPoint6Body =>
      'I shall use the platform responsibly and shall not circumvent its security features or make unauthorized copies of consultation recordings, documents, or other platform materials.';

  @override
  String get consultLawyerAckPoint7Title =>
      'Independent Relationship with the Platform';

  @override
  String get consultLawyerAckPoint7Body =>
      'My participation in Quanby Legal does not, by itself, create an employer-employee, partnership, joint venture, or agency relationship between me and Quanby Legal or Quanby Solutions, Inc.';

  @override
  String get consultLawyerAckPoint8Title => 'Legal Consequences';

  @override
  String get consultLawyerAckPoint8Body =>
      'I understand that violations of applicable laws, professional obligations, confidentiality requirements, or the platform’s lawful terms may result in appropriate platform measures and, where warranted, civil, administrative, or other legal consequences.';

  @override
  String get consultLawyerAckClosing =>
      'By checking this box, I confirm that I have read, understood, and agreed to these terms and undertake to observe my professional and legal obligations when conducting consultations through Quanby Legal.';

  @override
  String get consultLawyerAckAgree =>
      'I have read, understood, and agree to the Online Consultation Disclaimer and Professional Acknowledgment.';

  @override
  String get consultLawyerAckRequired =>
      'Tick the Professional Acknowledgment to send the quote.';

  @override
  String get reqStepDetails => 'Details';

  @override
  String get reqLegalFieldsTitle => 'Select Fields of Legal Expertise';

  @override
  String get reqLegalFieldsIntro =>
      'Choose the fields your concern falls under, so the lawyer knows what to expect. Optional.';

  @override
  String get reqLegalFieldCivilFamily => 'Civil & Family Law';

  @override
  String get reqLegalFieldCorporateCommercial => 'Corporate & Commercial Law';

  @override
  String get reqLegalFieldCriminal => 'Criminal Law';

  @override
  String get reqLegalFieldLaborEmployment => 'Labor & Employment Law';

  @override
  String get reqLegalFieldRealEstateConstruction =>
      'Real Estate & Construction';

  @override
  String get reqLegalFieldTaxationRegulatory =>
      'Taxation & Regulatory Compliance';

  @override
  String get reqLegalFieldGovernmentAdministrative =>
      'Government & Administrative Law';

  @override
  String get reqLegalFieldImmigrationNationality => 'Immigration & Nationality';

  @override
  String get reqLegalFieldIntellectualProperty =>
      'Intellectual Property & Creative Industries';

  @override
  String get reqLegalFieldSpecialLegalServices => 'Special Legal Services';

  @override
  String get reqLegalFieldOtherPractice => 'Other Practice Areas';

  @override
  String get reqLegalFieldOtherExpertise => 'Other Legal Expertise';

  @override
  String get reqReviewLegalFields => 'Fields of law';

  @override
  String enpApptsLegalFields(String fields) {
    return 'Fields of law: $fields';
  }

  @override
  String get enpExtPayChannel => 'How will the client pay?';

  @override
  String get enpExtPayAltPayNetTitle => 'AltPayNet e-invoice';

  @override
  String get enpExtPayAltPayNetBody =>
      'The client gets an e-Snapped invoice and payment is confirmed automatically.';

  @override
  String get enpExtPayExternalTitle => 'External (GCash, Maya, bank transfer)';

  @override
  String get enpExtPayExternalBody =>
      'The client pays you directly and uploads proof. You confirm the payment.';

  @override
  String get enpExtPayMethodLabel => 'Payment method';

  @override
  String get enpExtPayMethodGcash => 'GCash';

  @override
  String get enpExtPayMethodMaya => 'Maya';

  @override
  String get enpExtPayMethodBank => 'Bank transfer';

  @override
  String get enpExtPayBankNameLabel => 'Bank name';

  @override
  String get enpExtPayBankNameHint => 'e.g. BDO';

  @override
  String get enpExtPayAccountNameLabel => 'Account name';

  @override
  String get enpExtPayAccountNumberLabel => 'Account number';

  @override
  String get enpExtPayAccountNumberHint => 'e.g. 0012-3456-7890';

  @override
  String get enpExtPayMobileNumberLabel => 'Mobile number';

  @override
  String get enpExtPayMobileNumberHint => '09XXXXXXXXX';

  @override
  String get enpExtPayInstructionsLabel =>
      'Instructions for the client (optional)';

  @override
  String get enpExtPayInstructionsHint =>
      'e.g. Put your booking name in the reference';

  @override
  String get enpExtPaySavedNote =>
      'These details are saved for your next quote.';

  @override
  String get enpExtPayCheckDetails =>
      'Check the payment details before sending';

  @override
  String get enpExtPayErrAccountName => 'Account name is required';

  @override
  String get enpExtPayErrAccountNameLong =>
      'Account name must be 120 characters or fewer';

  @override
  String get enpExtPayErrAccountNumber => 'Account number is required';

  @override
  String get enpExtPayErrBankNumber =>
      'Account number must be 4 to 30 digits (dashes allowed)';

  @override
  String get enpExtPayErrMobileNumber =>
      'Mobile number must be in 09XXXXXXXXX format';

  @override
  String get enpExtPayErrBankName => 'Bank name is required for bank transfer';

  @override
  String get enpExtPayErrBankNameLong =>
      'Bank name must be 120 characters or fewer';

  @override
  String get enpExtPayErrInstructionsLong =>
      'Instructions must be 500 characters or fewer';

  @override
  String get enpExtPayCardTitle => 'Direct payment';

  @override
  String get enpExtPayBadgeSubmitted => 'Proof submitted';

  @override
  String get enpExtPayBadgeRejected => 'Waiting for new proof';

  @override
  String get enpExtPayBadgeWaiting => 'Waiting for payment';

  @override
  String get enpExtPayReferenceNo => 'Reference no.';

  @override
  String get enpExtPaySubmittedAt => 'Submitted';

  @override
  String get enpExtPayCheckAmount =>
      'Check that the amount arrived in your account before confirming.';

  @override
  String get enpExtPayViewProof => 'View proof';

  @override
  String get enpExtPayConfirmPayment => 'Confirm payment';

  @override
  String get enpExtPayReject => 'Reject';

  @override
  String get enpExtPayConfirmed =>
      'Payment confirmed, the appointment is booked';

  @override
  String get enpExtPayUnconfirmed =>
      'We could not confirm this yet. Pull to refresh before trying again.';

  @override
  String get enpExtPayRejectTitle => 'Reject proof of payment';

  @override
  String get enpExtPayRejectBody =>
      'Tell the client what\'s wrong so they can send a new proof.';

  @override
  String get enpExtPayReasonLabel => 'Reason';

  @override
  String get enpExtPayReasonRequired => 'Tell the client what is wrong.';

  @override
  String get enpExtPayReasonTooLong =>
      'Keep the reason to 500 characters or fewer.';

  @override
  String get enpExtPayRejectConfirm => 'Reject proof';

  @override
  String get enpExtPayRejected =>
      'The client was asked to upload a new proof of payment';

  @override
  String get enpExtPayCancel => 'Cancel';

  @override
  String get enpExtPayWaitingRejected =>
      'You rejected the last proof. The client can upload a new one.';

  @override
  String get enpExtPayWaitingNone =>
      'The client hasn\'t uploaded proof of payment yet.';

  @override
  String get enpExtPayProofTitle => 'Proof of payment';

  @override
  String get enpExtPayProofImageLabel => 'The client\'s proof of payment';

  @override
  String get enpExtPayProofUnavailable => 'The proof could not be loaded.';

  @override
  String get payExtTitle => 'Pay your notary directly';

  @override
  String get payExtIntro =>
      'Your notary asked to be paid directly. Send the amount below, then upload your receipt so they can confirm your booking.';

  @override
  String get payExtRowPayVia => 'Pay via';

  @override
  String get payExtRowBank => 'Bank';

  @override
  String get payExtRowAccountName => 'Account name';

  @override
  String get payExtRowMobile => 'Mobile number';

  @override
  String get payExtRowAccountNumber => 'Account number';

  @override
  String get payExtRowAmount => 'Amount';

  @override
  String get payExtInstructionsLabel => 'Instructions from your notary';

  @override
  String get payExtCopyMobile => 'Copy mobile number';

  @override
  String get payExtCopyAccount => 'Copy account number';

  @override
  String get payExtCopied => 'Copied';

  @override
  String get payExtSubmittedTitle => 'Waiting for your notary to confirm';

  @override
  String payExtSubmittedBody(String reference) {
    return 'Proof sent (reference $reference). Your booking is confirmed once your notary checks the payment.';
  }

  @override
  String get payExtRejectedTitle => 'Your notary couldn\'t confirm the payment';

  @override
  String get payExtRejectedFallback =>
      'Please check the payment and upload a new proof.';

  @override
  String get payExtPaidTitle => 'Payment complete';

  @override
  String payExtPaidBody(String reference) {
    return 'Your notary confirmed your direct payment (reference $reference).';
  }

  @override
  String get payExtPaidBodyNoReference =>
      'Your notary confirmed your direct payment.';

  @override
  String get payExtReferenceLabel => 'Reference number';

  @override
  String get payExtReferenceHint => 'e.g. 1234 567 890123';

  @override
  String get payExtReceiptLabel => 'Receipt or screenshot';

  @override
  String get payExtReceiptHelper => 'PDF, PNG, JPG, or WEBP up to 10MB.';

  @override
  String get payExtChooseFile => 'Choose a file';

  @override
  String get payExtTakePhoto => 'Take a photo';

  @override
  String payExtFileChosen(String name) {
    return 'Attached: $name';
  }

  @override
  String get payExtPhotoChosen => 'Photo attached';

  @override
  String get payExtSubmit => 'Submit proof of payment';

  @override
  String get payExtUploading => 'Uploading…';

  @override
  String get payExtSending => 'Sending…';

  @override
  String get payExtErrorFile =>
      'Attach a screenshot or receipt of your payment.';

  @override
  String get payExtErrorReference =>
      'Enter the reference number from your payment.';

  @override
  String get payExtErrorFileTooLarge =>
      'That file is over 10MB. Choose a smaller one.';

  @override
  String get payExtErrorFileType => 'Choose a PDF, PNG, JPG, or WEBP file.';

  @override
  String get payExtErrorPicker =>
      'We couldn\'t open your files. Try again, or add your receipt another way.';

  @override
  String get payExtSent => 'Proof of payment sent to your notary';

  @override
  String get payExtCheckAgain => 'Check again';

  @override
  String get payExtBack => 'Back to my quote';

  @override
  String get payExtPaused =>
      'Payments are paused right now. Your notary\'s quote is still waiting, so please check back soon.';

  @override
  String get payExtMethodGcash => 'GCash';

  @override
  String get payExtMethodMaya => 'Maya';

  @override
  String get payExtMethodBank => 'Bank transfer';

  @override
  String get payExtChoosePhoto => 'Choose from photos';

  @override
  String get shellErrorTermsTitle => 'Accept the terms first';

  @override
  String get shellErrorTermsBody =>
      'This needs your agreement to the Terms of Use and the Privacy Policy. Accept them, then try again.';

  @override
  String get termsGateTitle => 'Before you continue';

  @override
  String get termsGateBody =>
      'NotarioPH needs your agreement to its Terms of Use and Privacy Policy before you can use the app. Read them first, then accept to continue.';

  @override
  String get termsGateReadTerms => 'Read the Terms of Use';

  @override
  String get termsGateReadPrivacy => 'Read the Privacy Policy';

  @override
  String get termsGateAgree =>
      'I have read and agree to the Terms of Use and the Privacy Policy.';

  @override
  String termsGateAgreedBody(String date) {
    return 'You agreed to the Terms of Use and the Privacy Policy on $date. We record it once your identity is verified, so that comes next.';
  }

  @override
  String get termsGateVerifyIdentity => 'Verify my identity';

  @override
  String get termsGateAccept => 'Accept and continue';

  @override
  String get termsGateAcceptDisabled => 'Tick the box above to continue.';

  @override
  String get shellErrorIdentityTitle => 'Verify your identity first';

  @override
  String get shellErrorIdentityBody =>
      'This needs your identity to be verified. Complete the identity check, then try again.';

  @override
  String get enpQuoteFeeRemarksOther =>
      'Enter the reason. “Other” alone is not enough.';

  @override
  String get enpQuoteActRequired => 'Choose a notarial act.';

  @override
  String get enpQuoteChannelPaymongoTitle => 'Card or QR Ph (PayMongo)';

  @override
  String get enpQuoteChannelPaymongoBody =>
      'Client pays by card or QR Ph on PayMongo Hosted Checkout.';

  @override
  String get enpQuoteChannelClientTitle => 'Client chooses';

  @override
  String get enpQuoteChannelClientBody =>
      'The client picks how to pay. Add your GCash, Maya or bank details below if you also take direct payment.';

  @override
  String get enpQuoteChannelCashTitle => 'Cash';

  @override
  String get enpQuoteChannelCashBody =>
      'The client pays you in cash. No e-invoice and no proof upload.';

  @override
  String get enpQuoteChannelBillingTitle =>
      'Billing arrangement (paid outside NotarioPH)';

  @override
  String get enpQuoteChannelBillingBody =>
      'A company’s monthly retainer covers this quote.';

  @override
  String get enpQuoteBillingCompanyLabel => 'Billing company';

  @override
  String enpQuoteBillingCompanyOption(String company, int remaining) {
    return '$company · ₱$remaining left';
  }

  @override
  String get enpQuoteBillingNone =>
      'No company with a monthly retainer yet. Set one up on the web, then send the quote.';

  @override
  String get enpQuoteBillingLoadFailed =>
      'Billing companies could not be loaded.';

  @override
  String get enpQuoteBillingExceeds =>
      'Document fees exceed the retainer remaining this month.';

  @override
  String get enpQuoteWaivedNote =>
      '₱0 quote: the notarial fee is waived and nothing is collected.';

  @override
  String enpQuoteSignersTitle(int count) {
    return 'Signers ($count)';
  }

  @override
  String get enpQuoteSignersHelp =>
      'From the client’s upload. Check each name and email; add or remove signers if needed. Invitations go out only after the client accepts and pays this quote.';

  @override
  String get enpQuoteSignersAwaiting =>
      'The client gave only the number of signers. Ask the client in the chat for each signer’s full legal name and email, then fill them in here.';

  @override
  String get enpQuoteSignerUploader => 'Uploader';

  @override
  String get enpQuoteSignerUploaderNotSigning => 'Uploader · not signing';

  @override
  String get enpQuoteSignerNameLabel => 'Full legal name';

  @override
  String get enpQuoteSignerEmailLabel => 'Email';

  @override
  String get enpQuoteSignerRoleLabel => 'Role';

  @override
  String get enpQuoteSignerRoleClient => 'Client';

  @override
  String get enpQuoteSignerRoleWitness => 'Witness';

  @override
  String get enpQuoteSignerStatusLabel => 'Signing status';

  @override
  String get enpQuoteSignerStatusSigned => 'Pre-signed';

  @override
  String get enpQuoteSignerStatusToSign => 'Unsigned';

  @override
  String get enpQuoteAddSigner => 'Add signer';

  @override
  String get enpQuoteRemoveSigner => 'Remove signer';

  @override
  String get enpQuoteSignerErrorNone =>
      'Add at least one signer for this document.';

  @override
  String enpQuoteSignerErrorName(int number) {
    return 'Signer $number: enter the full name.';
  }

  @override
  String enpQuoteSignerErrorEmail(int number) {
    return 'Signer $number: enter a valid email address.';
  }

  @override
  String enpQuoteSignerErrorOwnEmail(int number) {
    return 'Signer $number: use the signer’s own email, not the client’s.';
  }

  @override
  String enpQuoteSignerErrorDuplicate(int number) {
    return 'Signer $number: that email is already used for another signer.';
  }

  @override
  String get reqSignersHelp =>
      'Count everyone who signs. Your notary adds their names on the quote.';

  @override
  String reqSignersCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count signers',
      one: '$count signer',
    );
    return '$_temp0';
  }

  @override
  String get reqSignersFewer => 'One signer fewer';

  @override
  String get reqSignersMore => 'One signer more';

  @override
  String get reqSignersNotMe => 'I am not a signer';

  @override
  String get reqSessionLengthTitle => 'Session length';

  @override
  String reqSessionLengthOption(int minutes) {
    return '$minutes minutes';
  }

  @override
  String get docPriorSignaturesNotice =>
      'This PDF already has digital signatures. They were kept as they are.';

  @override
  String get docRejectEncryptedPdf =>
      'This PDF is password-protected. Remove the password, then upload it again.';

  @override
  String get navDrawerOpen => 'Open menu';

  @override
  String get navDrawerClientPortal => 'Client Portal';

  @override
  String get navDrawerEnpPortal => 'ENP Portal';

  @override
  String get navDrawerOverview => 'Overview';

  @override
  String get navDrawerNotarization => 'Notarization';

  @override
  String get navDrawerNotaryWork => 'Notary work';

  @override
  String get navDrawerMyDocuments => 'My documents';

  @override
  String get navDrawerTools => 'Account and tools';

  @override
  String get navDrawerMessages => 'QChat';

  @override
  String get navDrawerSettings => 'Settings';

  @override
  String get docAttachTitle => 'Attach documents';

  @override
  String get docAttachHelp => 'PDF, Office documents or images';

  @override
  String get docListUploadAction => 'Upload a document';

  @override
  String get docListUploadForYourselfAction => 'Upload for yourself';

  @override
  String get navQchat => 'QChat';

  @override
  String get navOthers => 'More';

  @override
  String get navCreateRequest => 'New request';

  @override
  String get othersTitle => 'Others';

  @override
  String get othersVerified => 'Verified';

  @override
  String get othersSectionAppearance => 'Appearance';

  @override
  String get othersSectionSounds => 'Sounds and vibration';

  @override
  String get othersSectionNotifications => 'Notifications and privacy';

  @override
  String get othersSectionAbout => 'About us';

  @override
  String get othersMfa => 'MFA';

  @override
  String get othersHelpMe => 'Help me';

  @override
  String get serviceSelectClose => 'Close';

  @override
  String get addDocumentsTitleLine1 => 'Add your';

  @override
  String get addDocumentsTitleLine2 => 'documents';

  @override
  String addDocumentsSubline(int limit) {
    return 'PDF, Word or photos. Up to $limit MB each.';
  }

  @override
  String get addDocumentsUpload => 'Upload document';

  @override
  String get addDocumentsUploadAnother => 'Upload another document';

  @override
  String addDocumentsPages(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count pages',
      one: '1 page',
    );
    return '$_temp0';
  }

  @override
  String get addDocumentsConverted => 'Converted to PDF';

  @override
  String get uploadOptionTakePhoto => 'Take a photo';

  @override
  String get uploadOptionChooseFiles => 'Choose from files';

  @override
  String get addDocumentsPurposeOptional =>
      'Purpose of notarization (optional)';

  @override
  String get addDocumentsPurposeExample => 'e.g. Bank requirement';

  @override
  String get addDocumentsView => 'View document';

  @override
  String get addDocumentsConverting => 'Converting to PDF';

  @override
  String get addDocumentsUploading => 'Uploading';

  @override
  String get documentPreviewUnavailable => 'This document couldn\'t be opened.';

  @override
  String get documentPreviewNoPurpose => 'Not given';

  @override
  String addDocumentsProgress(int percent, String status) {
    return '$percent% · $status';
  }

  @override
  String get sessionModeTitle => 'Choose your session mode';

  @override
  String get sessionModeOnlineSubtitle => 'Video call with your notary';

  @override
  String get sessionModeInPersonSubtitle => 'Visit your notary\'s office';

  @override
  String get documentDetailsTitle => 'Document details';

  @override
  String get documentDetailsSignersTitle => 'Number of signers';

  @override
  String get documentDetailsSignersHelper =>
      'Count yourself and everyone else who signs this document.';

  @override
  String get documentDetailsFewerSigners => 'Fewer signers';

  @override
  String get documentDetailsMoreSigners => 'More signers';

  @override
  String get documentDetailsNotSignerTitle => 'I am not a signer';

  @override
  String get documentDetailsNotSignerHelper =>
      'Tick this if you won\'t sign. You won\'t need to join the session.';

  @override
  String documentDetailsPosition(int index, int total) {
    return 'Document $index of $total';
  }

  @override
  String get documentDetailsDocuments => 'Documents';

  @override
  String documentDetailsSetCount(int set, int total) {
    return '$set of $total set';
  }

  @override
  String documentDetailsSignersSet(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count signers',
      one: '1 signer',
    );
    return '$_temp0 · Set';
  }

  @override
  String get documentDetailsNotSet => 'Not set yet';

  @override
  String get documentDetailsNextDocument => 'Next document';

  @override
  String get documentDetailsSendRequest => 'Send request';

  @override
  String get documentDetailsDeleteTitle => 'Delete this document?';

  @override
  String get documentDetailsDeleteBody =>
      'It will be removed from this request.';

  @override
  String get documentDetailsDelete => 'Delete';

  @override
  String get documentDetailsSendFailed =>
      'Your request could not be sent. Please try again.';

  @override
  String get preferredAppointmentButton => 'Set preferred appointment';

  @override
  String get preferredAppointmentTitle => 'Preferred appointment';

  @override
  String get preferredAppointmentTime => 'Time';

  @override
  String get preferredAppointmentPickTime => 'Pick a time';

  @override
  String get preferredAppointmentPast =>
      'Choose an appointment time that hasn\'t passed yet.';

  @override
  String get requestDetailWaitingTitle => 'Waiting for notary to accept';

  @override
  String get requestDetailHoursLeft => 'hours left to find a notary';

  @override
  String get requestDetailWaitingBody =>
      'We\'ll notify you once a notary is ready.';

  @override
  String get requestDetailApprovedChip => 'Approved by notary';

  @override
  String get requestDetailQuoteLocked =>
      'Review quote unlocks once the notary sends a quote.';

  @override
  String get requestDetailReviewQuote => 'Review quote';

  @override
  String get requestDetailDownloaded => 'Saved to your phone.';

  @override
  String get requestDetailDownloadFailed =>
      'We couldn\'t save that document just now. Please try again.';

  @override
  String requestDetailSentAt(String when) {
    return 'Request sent $when';
  }

  @override
  String get enpCtcBadge => 'Certified copy request';

  @override
  String get enpCtcHandledOnWeb =>
      'CTC requests are handled on the web for now.';

  @override
  String get proofSheetAttach => 'Attach receipt or screenshot';

  @override
  String get proofSheetReplace => 'Replace receipt';

  @override
  String get proofSheetSubmit => 'Submit';

  @override
  String get proofSheetWaiting =>
      'Proof submitted, waiting for notary to confirm';

  @override
  String get proofSheetResubmit => 'Submit new proof of payment';

  @override
  String requestDetailEnpCommissionUntil(String date) {
    return 'Commission valid until $date';
  }

  @override
  String get reqQuoteMethodTitle => 'Payment method';

  @override
  String get reqQuoteMethodCard => 'Card';

  @override
  String get reqQuoteMethodQrPh => 'QR Ph';

  @override
  String get reqQuoteMethodDirect => 'Direct payment';

  @override
  String get reqQuoteMethodDirectCaption =>
      'Pay your notary directly, then upload proof';

  @override
  String get reqQuoteMethodUnavailable => 'Not available for this notary';

  @override
  String get requestDetailReplace => 'Replace';

  @override
  String get requestDetailTopTitle => 'Request';

  @override
  String get requestDetailYourNotary => 'Your notary';

  @override
  String get reqQuoteSummaryTotal => 'Total';

  @override
  String get reqQuotePaymentConfirmed => 'Payment confirmed';

  @override
  String get reqQuoteWaitingForSession =>
      'Waiting for the notary to start the session';

  @override
  String get reqQuoteJoinSession => 'Join session';

  @override
  String get requestDetailEnpWaiting => 'ENP is waiting for you';

  @override
  String get serviceFanNotarize => 'Notarize';

  @override
  String get serviceFanNotarialRequest => 'Notarial request';

  @override
  String get serviceFanComingSoon => 'Coming soon';

  @override
  String get serviceFanClose => 'Close';

  @override
  String get reqQuoteWaitingForConfirmation =>
      'Waiting for your notary to confirm your payment';

  @override
  String get clientHomeOurEnps => 'Our ENPs';

  @override
  String get clientHomeViewAll => 'View all';

  @override
  String get clientHomeRecentTransactions => 'Recent transactions';

  @override
  String get clientHomeUpcomingSessions => 'Upcoming sessions';

  @override
  String get clientHomeNoTransactions => 'No transactions yet.';

  @override
  String get clientHomeScanQr => 'Scan a QR code';

  @override
  String get clientHomeDirectoryEmpty => 'No ENPs to show yet.';

  @override
  String get clientHomeDirectoryFailed => 'We couldn\'t load the ENPs.';

  @override
  String get clientHomeRetry => 'Try again';

  @override
  String get directoryRoleEnp => 'ENP';

  @override
  String get directoryRoleLawyer => 'Lawyer';

  @override
  String get directoryBook => 'Book';

  @override
  String get directoryOnline => 'Online now';

  @override
  String directoryMoreCount(int count) {
    return '+$count';
  }

  @override
  String get directoryTabNotarization => 'Notarization';

  @override
  String get directoryTabConsultation => 'Consultation';

  @override
  String get directorySearchHint => 'Search by name or city';

  @override
  String get directoryFilter => 'Filter by specialization';

  @override
  String get directoryFilterTitle => 'Specializations';

  @override
  String directorySelectedCount(int count) {
    return '$count selected';
  }

  @override
  String get directorySelectedTitle => 'Selected specializations';

  @override
  String get directoryClearAll => 'Clear all';

  @override
  String directoryRemoveChip(String name) {
    return 'Remove $name';
  }

  @override
  String get directoryNoResults => 'No one matches your search.';

  @override
  String get bookSheetSelectAppointment => 'Select an appointment';

  @override
  String get bookSheetTimeZone => 'Asia/Manila (GMT+8)';

  @override
  String get bookSheetAvailable => 'Available';

  @override
  String get bookSheetUnavailable => 'Unavailable';

  @override
  String get bookSheetAvailableTimes => 'Available times';

  @override
  String get bookSheetNoTimes => 'No open times on this day.';

  @override
  String get bookSheetSlotsFailed => 'We couldn\'t load the open times.';

  @override
  String get bookSheetEarlierDates => 'Earlier dates';

  @override
  String get bookSheetLaterDates => 'Later dates';

  @override
  String get bookSheetSelectTime => 'Select a time to continue';

  @override
  String get bookSheetContinue => 'Continue';

  @override
  String get bookSheetConfirmNext =>
      'You\'ll confirm your details on the next step.';

  @override
  String get bookSheetProfileQr => 'Profile QR code';

  @override
  String get bookSheetNoBionote => 'No bionote';

  @override
  String get qrContentTitle => 'Scanned QR code';

  @override
  String get qrContentBody =>
      'This code doesn\'t open anything in the app. Here\'s what it says:';

  @override
  String get qrContentCopy => 'Copy';

  @override
  String get qrContentCopied => 'Copied';

  @override
  String get clientFilterTitle => 'Filter';

  @override
  String get clientFilterClose => 'Close filters';

  @override
  String get clientFilterClear => 'Clear';

  @override
  String get directoryFilterRole => 'Role';

  @override
  String get directoryFilterAvailability => 'Availability';

  @override
  String get requestsTitle => 'Requests';

  @override
  String get requestsFilter => 'Filter requests';

  @override
  String get requestsFilterStatus => 'Status';

  @override
  String get requestsFilterDate => 'Date';

  @override
  String get requestsDateToday => 'Today';

  @override
  String get requestsDateThisWeek => 'This week';

  @override
  String get requestsFilterSessionMode => 'Session mode';

  @override
  String get requestsModeOnline => 'Online';

  @override
  String get requestsModeInPerson => 'In person';

  @override
  String get requestsNoFilterMatches => 'No requests match these filters.';

  @override
  String get requestsNotAssigned => 'Not assigned yet';

  @override
  String get clientFilterSearch => 'Search';

  @override
  String get requestsStatusGroupWaiting => 'Waiting';

  @override
  String get requestsStatusGroupQuote => 'Quote';

  @override
  String get requestsStatusGroupBooked => 'Booked';

  @override
  String get requestsStatusGroupReady => 'Ready';

  @override
  String get requestsStatusGroupCompleted => 'Completed';

  @override
  String get requestsStatusGroupEnded => 'Ended';

  @override
  String get requestsStatusGroupCancelled => 'Cancelled';

  @override
  String get clientHomeGreetingMorning => 'Good morning,';

  @override
  String get clientHomeGreetingAfternoon => 'Good afternoon,';

  @override
  String get clientHomeGreetingEvening => 'Good evening,';

  @override
  String get clientHomeBookNow => 'Book now ›';

  @override
  String clientHomeBookPerson(String name, String role) {
    return 'Book $name, $role';
  }

  @override
  String get enpTplTitle => 'Templates';

  @override
  String get enpTplTabTemplates => 'Templates';

  @override
  String get enpTplTabMine => 'My templates';

  @override
  String get enpTplTabSaved => 'Saved';

  @override
  String get enpTplUploadAction => 'Upload Word template';

  @override
  String get enpTplSearchHint => 'Search templates';

  @override
  String get enpTplFilterTitle => 'Filter templates';

  @override
  String get enpTplFilterAct => 'Notarial act';

  @override
  String get enpTplFilterSort => 'Sort';

  @override
  String get enpTplActAll => 'All';

  @override
  String get enpTplSortDefault => 'Default order';

  @override
  String get enpTplSortName => 'Name A–Z';

  @override
  String get enpTplNoMatch => 'No templates match';

  @override
  String get enpTplNoMatchBody => 'Try a different word or clear the filters.';

  @override
  String get enpTplClearFilters => 'Clear filters';

  @override
  String get enpTplShowAll => 'Show all';

  @override
  String get enpTplShowLess => 'Show less';

  @override
  String get enpTplDraftPill => 'Draft';

  @override
  String get enpTplContinuePrefix => 'Continue';

  @override
  String get enpTplRetry => 'Retry';

  @override
  String get enpTplNeedTitle => 'What you\'ll need';

  @override
  String get enpTplStartFilling => 'Start filling';

  @override
  String get enpTplResumeDraft => 'Resume draft';

  @override
  String get enpTplStartOver => 'Start over';

  @override
  String get enpTplPreviewSample => 'Preview sample';

  @override
  String get enpTplStartOverTitle => 'Start over?';

  @override
  String get enpTplStartOverBody =>
      'This clears the draft saved on this phone and opens a blank form.';

  @override
  String get enpTplWebOnlyTitle => 'Fill-in is on the web for this template';

  @override
  String get enpTplWebOnlyBody =>
      'This template cannot be filled in on the phone yet. Open Templates on the web to fill it in.';

  @override
  String get enpTplSavedOnPhone => 'Saved on this phone';

  @override
  String get enpTplSavedDocUnsaved => 'Unsaved changes';

  @override
  String get enpTplSavedDocSaved => 'All changes saved';

  @override
  String get enpTplSaving => 'Saving…';

  @override
  String get enpTplNotSaved => 'Not saved — storage full';

  @override
  String get enpTplBack => 'Back';

  @override
  String get enpTplPreviewLabel => 'Preview';

  @override
  String get enpTplPreviewTooltip => 'Preview document';

  @override
  String get enpTplMoreTooltip => 'More';

  @override
  String get enpTplMenuSaveAs => 'Save as…';

  @override
  String get enpTplMenuSaveChanges => 'Save changes';

  @override
  String get enpTplMenuClear => 'Clear all fields';

  @override
  String get enpTplMenuExport => 'Export';

  @override
  String get enpTplClearTitle => 'Clear all fields?';

  @override
  String get enpTplClearBody =>
      'Every answer in this document is removed. This cannot be undone.';

  @override
  String get enpTplClearConfirm => 'Clear all';

  @override
  String get enpTplCancel => 'Cancel';

  @override
  String get enpTplDraftRestored => 'Draft restored';

  @override
  String get enpTplUndo => 'Undo';

  @override
  String get enpTplLeaveTitle => 'Leave this document?';

  @override
  String get enpTplLeaveBody => 'Your draft stays on this phone.';

  @override
  String get enpTplKeepEditing => 'Keep editing';

  @override
  String get enpTplLeave => 'Leave';

  @override
  String get enpTplSaveBeforeLeavingTitle => 'Save changes before leaving?';

  @override
  String get enpTplSaveChanges => 'Save';

  @override
  String get enpTplDontSave => 'Don\'t save';

  @override
  String get enpTplRequired => 'This field is required.';

  @override
  String get enpTplInvalidDate => 'Enter a valid date.';

  @override
  String get enpTplPickDate => 'Pick a date';

  @override
  String get enpTplPickOption => 'Choose one';

  @override
  String get enpTplTypeCustom => 'Or type custom';

  @override
  String get enpTplCustomHint => 'Type your own';

  @override
  String get enpTplUseCustom => 'Use this';

  @override
  String get enpTplSearchOptions => 'Search';

  @override
  String get enpTplRemoveTitle => 'Remove this entry?';

  @override
  String get enpTplRemove => 'Remove';

  @override
  String get enpTplNotarizationRen => 'REN — Remote Electronic Notarization';

  @override
  String get enpTplNotarizationIen => 'IEN — In-person Electronic Notarization';

  @override
  String get enpTplPreviewTitle => 'Preview';

  @override
  String get enpTplPreviewHeader => 'Preview';

  @override
  String get enpTplEmptyFieldsHint => ' Tap a highlighted blank to fill it.';

  @override
  String get enpTplShowFullPage => 'Show full page';

  @override
  String get enpTplFitWidth => 'Fit width';

  @override
  String get enpTplSaveAndUse => 'Save and use';

  @override
  String get enpTplPreviewAlt => 'Document text';

  @override
  String get enpTplSaveToSaved => 'Save to Saved documents';

  @override
  String get enpTplSaveToSavedSub => 'Name it; uses one saved slot';

  @override
  String get enpTplSaveToSavedEnpOnly => 'Saving is for ENP accounts.';

  @override
  String get enpTplExportPdf => 'Export PDF';

  @override
  String get enpTplExportPdfSub => 'Print-ready. Share or keep';

  @override
  String get enpTplExportDocx => 'Export DOCX';

  @override
  String get enpTplExportDocxSub => 'Editable Word document';

  @override
  String get enpTplExportPdfDone => 'PDF ready to share.';

  @override
  String get enpTplExportDocxDone => 'DOCX ready to share.';

  @override
  String get enpTplExportFailed => 'Could not export.';

  @override
  String get enpTplUseInUpload => 'Use in Upload for client';

  @override
  String get enpTplUseInUploadSub =>
      'Attaches the filled PDF and opens Upload for client';

  @override
  String get enpTplUseInUploadFailed =>
      'Could not prepare the filled document for upload.';

  @override
  String get enpTplNameDialogTitle => 'Name this document';

  @override
  String get enpTplNameDialogBody => 'Give it a title you\'ll recognise';

  @override
  String get enpTplNameLabel => 'Title';

  @override
  String get enpTplNameRequired => 'Enter a title.';

  @override
  String get enpTplSaveButton => 'Save';

  @override
  String get enpTplSavedToast => 'Saved to Saved documents.';

  @override
  String get enpTplChangesSavedToast => 'Changes saved.';

  @override
  String get enpTplSaveFailed =>
      'Could not save. Your draft is still on this phone.';

  @override
  String get enpTplUploadTitle => 'Upload Word template';

  @override
  String get enpTplUploadWordDoc => 'Upload Word document';

  @override
  String get enpTplBlankDoc => 'Blank document';

  @override
  String get enpTplMineEmpty =>
      'No templates yet. Upload a Word document or start a blank one.';

  @override
  String get enpTplSavedEmpty =>
      'Nothing saved yet. Fill in a template and use Save to Saved documents.';

  @override
  String get enpTplRename => 'Rename';

  @override
  String get enpTplDelete => 'Delete';

  @override
  String get enpTplRenameTitle => 'Rename';

  @override
  String get enpTplDeleteBody => 'This can\'t be undone.';

  @override
  String get enpTplRenamedToast => 'Renamed.';

  @override
  String get enpTplSavedByEnpOnly =>
      'My templates and Saved documents are for ENP accounts.';

  @override
  String get enpTplLoadFailed => 'Could not load this list.';

  @override
  String get enpTplUpdatedPrefix => 'Updated';

  @override
  String get enpTplOpenSaved => 'Open';

  @override
  String get enpTplChooseDocx => 'Choose a .docx file';

  @override
  String get enpTplChangeFile => 'Change file';

  @override
  String get enpTplFileLabel => 'Word document';

  @override
  String get enpTplTitleLabel => 'Title';

  @override
  String get enpTplDescriptionLabel => 'Description';

  @override
  String get enpTplOptional => 'optional';

  @override
  String get enpTplUploadButton => 'Upload';

  @override
  String get enpTplUploading => 'Uploading…';

  @override
  String get enpTplDocxOnly => 'Choose a Word document (.docx).';

  @override
  String get enpTplDocOld =>
      'Old .doc files aren\'t supported. Open it in Word and save as .docx.';

  @override
  String get enpTplTooBig => 'That file is over 15 MB.';

  @override
  String get enpTplChooseFirst => 'Choose a Word document first.';

  @override
  String get enpTplLimitReached =>
      'You already have the maximum number of templates. Delete one first.';

  @override
  String get enpTplCreatedToast => 'Template added.';

  @override
  String get enpTplUploadFailed =>
      'Upload failed. Check the file and try again.';

  @override
  String get enpTplBlankDialogTitle => 'Name the new document';

  @override
  String get enpTplViewerTitle => 'Document';

  @override
  String get enpTplViewerEmpty => 'This document is empty.';

  @override
  String get enpTplEditorBodyLabel => 'Document text';

  @override
  String get enpTplEditorBodyHelper =>
      'Plain text edits save as HTML. Tables, images and rich formatting stay on the web.';

  @override
  String get enpTplEditorSaved => 'All changes saved';

  @override
  String get enpTplEditorSaving => 'Saving…';

  @override
  String get enpTplEditorDirty => 'Unsaved changes';

  @override
  String get enpTplEditorSaveFailed => 'Couldn\'t save — retry on next change';

  @override
  String get enpTplPrepareOnWeb => 'Prepare on the web';

  @override
  String get enpTplOpenFailed => 'This document could not be opened.';

  @override
  String enpTplDraftSavedLine(String time, int step, int steps) {
    return 'Draft saved on this phone · $time · step $step of $steps';
  }

  @override
  String enpTplPagesLine(num pages) {
    String _temp0 = intl.Intl.pluralLogic(
      pages,
      locale: localeName,
      other: '$pages pages',
      one: '1 page',
    );
    return '$_temp0';
  }

  @override
  String enpTplStepLine(int n, int m, String section) {
    return 'Step $n of $m · $section';
  }

  @override
  String enpTplNext(String section) {
    return 'Next: $section';
  }

  @override
  String enpTplNeedAttention(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n fields need attention',
      one: '1 field needs attention',
    );
    return '$_temp0';
  }

  @override
  String enpTplItemLabel(String label, int n) {
    return '$label $n';
  }

  @override
  String enpTplEmptyFields(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n fields are still empty.',
      one: '1 field is still empty.',
      zero: 'Every field is filled in.',
    );
    return '$_temp0';
  }

  @override
  String enpTplSaveToSavedFull(int max) {
    return 'All $max saved slots are used. Delete one to save another.';
  }

  @override
  String enpTplSlotsUsed(int n, int max) {
    return '$n of $max used';
  }

  @override
  String enpTplDeleteTitle(String name) {
    return 'Delete \"$name\"?';
  }

  @override
  String enpTplDeletedToast(String name) {
    return 'Deleted \"$name\".';
  }

  @override
  String get enpDailyPracticeReady => 'Ready to notarize';

  @override
  String get enpDailyPracticeReadyDetail => 'Commission active · ID verified';

  @override
  String get enpDailyNextSession => 'Next session';

  @override
  String get enpDailyNextSessionNow => 'Happening now';

  @override
  String get enpDailyOpenLobby => 'Open lobby';

  @override
  String get enpDailyRejoin => 'Rejoin session';

  @override
  String get enpDailyDetails => 'Details';

  @override
  String get enpDailyKpiAwaiting => 'Awaiting action';

  @override
  String get enpDailyKpiUpcoming => 'Upcoming';

  @override
  String get enpDailyKpiQredits => 'Qredits';

  @override
  String get enpDailyKpiQuoted => 'Quoted';

  @override
  String get enpDailyAvailableDocuments => 'Available documents';

  @override
  String get enpDailyUpcomingSessions => 'Upcoming sessions';

  @override
  String get enpDailyViewAll => 'View all';

  @override
  String get enpDailyOpen => 'Open';

  @override
  String get enpDailyNotarialBook => 'Notarial book';

  @override
  String get enpDailyNotarialBookRow => 'Monthly book and SC sync';

  @override
  String get enpDailyPracticeSection => 'Practice';

  @override
  String get enpDailyNoAvailable => 'No uploads open for quotes right now.';

  @override
  String get enpDailySectionUnavailable => 'This section could not load.';

  @override
  String get enpDailySearchHint => 'Search client or document';

  @override
  String get enpDailyStatTotal => 'Total';

  @override
  String get enpDailyStatAwaiting => 'Awaiting';

  @override
  String get enpDailyStatBooked => 'Booked';

  @override
  String get enpDailyToday => 'Today';

  @override
  String get enpDailyTomorrow => 'Tomorrow';

  @override
  String get enpDailyLoadMore => 'Load more';

  @override
  String get enpDailyLoading => 'Loading…';

  @override
  String get enpDailyRefresh => 'Refresh';

  @override
  String get enpDailyMoreActions => 'More actions';

  @override
  String get enpDailyFiltersTitle => 'Filters';

  @override
  String get enpDailyStatusSection => 'Status';

  @override
  String get enpDailyNoMatch => 'No results for these filters.';

  @override
  String get enpDailyClearFilters => 'Clear filters';

  @override
  String get enpDailyDownload => 'Download';

  @override
  String get enpDailyShare => 'Share';

  @override
  String get enpDailyReschedule => 'Reschedule';

  @override
  String get enpDailyReschedulePolicy =>
      'Rescheduling debits 1 Qredit (PHP 50) from your Qredit wallet. That Qredit is non-refundable. The client pays nothing.';

  @override
  String get enpDailyRescheduleTitle => 'Reschedule meeting';

  @override
  String get enpDailyQchatClient => 'Message client';

  @override
  String get enpDailyRescheduleFailedParent =>
      'Could not load the parent appointment for rescheduling.';

  @override
  String get enpDailySaveSchedules => 'Save schedules';

  @override
  String get enpDailyCancel => 'Cancel';

  @override
  String get enpDailyPastTime => 'Choose a time that has not passed.';

  @override
  String get enpDailyDate => 'Date';

  @override
  String get enpDailyTime => 'Time';

  @override
  String get enpDailyPickDate => 'Select date';

  @override
  String get enpDailyPickTime => 'Select time';

  @override
  String get enpDailyConsultationReschedule => 'Reschedule consultation';

  @override
  String get enpDailyAvailableSubtitle =>
      'Uploads open for quotes. Approve to claim one, then send your quote.';

  @override
  String get enpDailyAvailableSearchHint => 'Search name, client, ref.';

  @override
  String get enpDailyAllDates => 'All dates';

  @override
  String get enpDailyPastWeek => 'Past week';

  @override
  String get enpDailyYesterday => 'Yesterday';

  @override
  String get enpDailyDocumentType => 'Document type';

  @override
  String get enpDailyAllTypes => 'All types';

  @override
  String get enpDailyDateSection => 'Date';

  @override
  String get enpDailyIncreaseQredits => 'Increase Qredits';

  @override
  String get enpDailyBalanceShort =>
      'Your Qredit balance may not cover an approval.';

  @override
  String get enpDailyReview => 'Review';

  @override
  String get enpDailyApprove => 'Approve';

  @override
  String get enpDailyApproving => 'Approving';

  @override
  String get enpDailyOpenForQuotes => 'Open for quotes';

  @override
  String get enpDailyApprovedOnce => 'Approved once';

  @override
  String get enpDailyMessageClient => 'Message client';

  @override
  String get enpDailyGuide => 'Guide';

  @override
  String get enpDailyAlreadyApproved =>
      'You have already approved this upload once.';

  @override
  String get enpDailyFinishActive =>
      'Finish or release an active approval before approving another.';

  @override
  String get enpDailyCommissionBlocked =>
      'Your commission is not active, so you cannot approve uploads.';

  @override
  String get enpDailyRetry => 'Retry';

  @override
  String enpDailyPendingScSync(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count pending SC sync',
      one: '1 pending SC sync',
      zero: 'No pending SC sync',
    );
    return '$_temp0';
  }

  @override
  String enpDailyStatusChip(String label) {
    return 'Status: $label';
  }

  @override
  String enpDailySigned(int done, int total) {
    return '$done of $total signed';
  }

  @override
  String enpDailyBalanceBanner(String balance) {
    return 'Approving uses Qredits. Balance $balance';
  }

  @override
  String enpDailyEstimateSuffix(String estimate) {
    return ' · est. $estimate per session';
  }

  @override
  String enpDailyReviewFile(String name) {
    return 'Review $name';
  }

  @override
  String enpDailyPages(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n pages',
      one: '1 page',
    );
    return '$_temp0';
  }

  @override
  String get enpIenUiEntryReady => 'Ready';

  @override
  String get enpIenUiBeforeYouStart => 'Before you start';

  @override
  String get enpIenUiEdstSaved => 'eDST details saved';

  @override
  String get enpIenUiEdstPending => 'eDST details needed';

  @override
  String get enpIenUiEdstUnknown => 'eDST details';

  @override
  String get enpIenUiEdstNone => 'No stamped documents need eDST details.';

  @override
  String get enpIenUiLivenessTitle => 'Today\'s liveness check';

  @override
  String get enpIenUiLivenessDone => 'Done today';

  @override
  String get enpIenUiLivenessPending => 'Not done yet';

  @override
  String get enpIenUiLocationTitle => 'Signing location';

  @override
  String get enpIenUiLocationSet => 'Set and still valid';

  @override
  String get enpIenUiLocationPending =>
      'Set it where the signing happens, once a document is prepared.';

  @override
  String get enpIenUiLocationNeedsPrepare =>
      'Available once a document is prepared.';

  @override
  String get enpIenUiActionSet => 'Set';

  @override
  String get enpIenUiActionStart => 'Start';

  @override
  String get enpIenUiActionAdd => 'Add';

  @override
  String get enpIenUiHubFootnote =>
      'Each document walks 7 steps. The app resumes where the server says you are.';

  @override
  String get enpIenUiHubHelp => 'About this session';

  @override
  String get enpIenUiHubLoading => 'Loading the session';

  @override
  String get enpIenUiContinueDone => 'Review documents';

  @override
  String get enpIenUiPrepareFirst => 'Prepare the session first.';

  @override
  String get enpIenUiStepSigners => 'Signers';

  @override
  String get enpIenUiStepPlot => 'Signature fields';

  @override
  String get enpIenUiStepPrepare => 'Prepare session';

  @override
  String get enpIenUiStepLocation => 'Signing location';

  @override
  String get enpIenUiStepSend => 'Send sign links';

  @override
  String get enpIenUiStepSeal => 'Sign and seal';

  @override
  String get enpIenUiStepBook => 'Notarial book';

  @override
  String get enpIenUiStepsAllDone => 'All steps done';

  @override
  String get enpIenUiSignersSummaryNone => 'No extra signers on this quote.';

  @override
  String get enpIenUiPlotSummary => 'Signature fields placed';

  @override
  String get enpIenUiPrepareSummary => 'Session prepared';

  @override
  String get enpIenUiLocationSummary => 'Location captured';

  @override
  String get enpIenUiSendSummary => 'Sign links sent';

  @override
  String get enpIenUiSealSummary => 'Signed and sealed';

  @override
  String get enpIenUiBookSummary => 'Notarial book complete';

  @override
  String get enpIenUiPlotWebHint =>
      'Opens the QSign placement page (web view). Tap Plot signature fields, place them, then Complete.';

  @override
  String get enpIenUiPlotChecking => 'Checking the fields…';

  @override
  String get enpIenUiPlotFinished =>
      'Signature fields placed. Checking the server.';

  @override
  String get enpIenUiPlotKept =>
      'Fields saved so far are kept. Re-open plotter to finish.';

  @override
  String get enpIenUiPlotLoadFailed =>
      'The placement page didn\'t load. Check your connection and try again.';

  @override
  String get enpIenUiSealChecking => 'Checking who has signed…';

  @override
  String get enpIenUiHandoffScan =>
      'Ask the client to scan this in the NotarioPH app.';

  @override
  String get enpIenUiHandoffWhoSigned => 'Who has signed';

  @override
  String get enpIenUiHandoffWaitingToSign => 'Waiting to sign';

  @override
  String get enpIenUiHandoffSignedPill => 'Signed';

  @override
  String get enpIenUiHandoffWaiting => 'Waiting';

  @override
  String get enpIenUiHandoffOpen => 'Hand over the sign links';

  @override
  String get enpIenUiHandoffBookOpen => 'Show book QR';

  @override
  String get enpIenUiHandoffClose => 'Done handing over';

  @override
  String get enpIenUiCompletedSealed => 'Sealed';

  @override
  String enpIenUiDocumentsHeading(int n) {
    return 'Documents · $n';
  }

  @override
  String enpIenUiStepOf(int step, int total, String label) {
    return 'Step $step of $total · $label';
  }

  @override
  String enpIenUiContinueWith(String title) {
    return 'Continue: $title';
  }

  @override
  String enpIenUiStepsHeader(String when, int step, int total) {
    return '$when · Step $step of $total';
  }

  @override
  String enpIenUiSignersSummary(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count extra signers saved',
      one: '1 extra signer saved',
    );
    return '$_temp0';
  }

  @override
  String enpIenUiHandoffCopyTip(String what) {
    return 'Copy $what';
  }

  @override
  String get enpNbTitle => 'Notarial Book';

  @override
  String get enpNbMenuTooltip => 'More actions';

  @override
  String get enpNbMenuExportCsv => 'Export CSV';

  @override
  String get enpNbMenuExportPdf => 'Export PDF';

  @override
  String get enpNbMenuSignature => 'ENB signature';

  @override
  String get enpNbMenuIncomplete => 'Record incomplete act';

  @override
  String get enpNbMenuBulkSync => 'Bulk SC sync';

  @override
  String get enpNbMenuSubmit => 'Submit book';

  @override
  String get enpNbMenuTour => 'Tour';

  @override
  String get enpNbBack => 'Back';

  @override
  String get enpNbViewOnlyTitle => 'View only.';

  @override
  String get enpNbTourSkip => 'Skip';

  @override
  String get enpNbTourBack => 'Back';

  @override
  String get enpNbTourNext => 'Next';

  @override
  String get enpNbTourDone => 'Done';

  @override
  String get enpNbTourClose => 'Close tour';

  @override
  String get enpNbNoSignatureSnack =>
      'No ENP signature on file — add one with ENB signature.';

  @override
  String get enpNbKpiTotal => 'Total acts';

  @override
  String get enpNbKpiPending => 'Pending SC sync';

  @override
  String get enpNbKpiIncomplete => 'Incomplete';

  @override
  String get enpNbKpiVoid => 'Void';

  @override
  String get enpNbPrevMonth => 'Previous month';

  @override
  String get enpNbNextMonth => 'Next month';

  @override
  String get enpNbAllBooksLine => 'All monthly books';

  @override
  String get enpNbMonthlyBookOpen => 'Monthly book · open';

  @override
  String get enpNbMonthlyBookClosed => 'Monthly book';

  @override
  String get enpNbSearchHint => 'Doc no., entry no., NRID';

  @override
  String get enpNbFilterTitle => 'Filter and sort';

  @override
  String get enpNbFilterMonthlyBook => 'Monthly book';

  @override
  String get enpNbFilterAllBooks => 'All monthly books';

  @override
  String get enpNbFilterActType => 'Act type';

  @override
  String get enpNbFilterAllActs => 'All act types';

  @override
  String get enpNbFilterSort => 'Sort';

  @override
  String get enpNbSortBook => 'Latest page first';

  @override
  String get enpNbSortNewest => 'Newest day first';

  @override
  String get enpNbSyncPending => 'Pending sync';

  @override
  String get enpNbSyncSynced => 'Synced';

  @override
  String get enpNbSyncFailed => 'Failed sync';

  @override
  String get enpNbSyncNotStarted => 'Not started';

  @override
  String get enpNbPillVoid => 'Void';

  @override
  String get enpNbPillIncomplete => 'Incomplete';

  @override
  String get enpNbPillCancelled => 'Cancelled';

  @override
  String get enpNbPillPreSigned => 'Pre-signed';

  @override
  String get enpNbPillVoidRequest => 'Void request';

  @override
  String get enpNbEntry => 'ENTRY';

  @override
  String get enpNbDoc => 'Doc';

  @override
  String get enpNbPage => 'Page';

  @override
  String get enpNbBook => 'Book';

  @override
  String get enpNbLoadMore => 'Load more';

  @override
  String get enpNbLoadFailed =>
      'We couldn\'t load your notarial book. Pull down to retry.';

  @override
  String get enpNbRetry => 'Retry';

  @override
  String get enpNbEmptyBook =>
      'No registry entries yet. Acts are added when you end a meeting, after the document is completed.';

  @override
  String get enpNbEmptyFiltered => 'No entries match your search or filters.';

  @override
  String get enpNbEmptyMonth =>
      'No entries notarized in this monthly book yet.';

  @override
  String get enpNbLoading => 'Loading notarial book…';

  @override
  String get enpNbSyncAction => 'Sync';

  @override
  String get enpNbSyncRetry => 'Retry sync';

  @override
  String get enpNbSyncSubmitted => 'Sync submitted.';

  @override
  String get enpNbSyncFailedSnack => 'SC sync failed.';

  @override
  String get enpNbSyncNoneToDo => 'Nothing to sync.';

  @override
  String get enpNbSyncStorageExpired =>
      'Storage expired. Upgrade storage before Supreme Court sync.';

  @override
  String get enpNbSyncNeedsPdf =>
      'Link a meeting document to this act before Supreme Court sync.';

  @override
  String get enpNbSubmitBook => 'Submit book';

  @override
  String get enpNbStorageExpiredBanner => 'documents have expired free storage';

  @override
  String get enpNbStorageExpiringBanner => 'documents expire within 14 days';

  @override
  String get enpNbStorageCost =>
      'Upgrade Storage Period costs 1 token per document for 1 year.';

  @override
  String get enpNbDueLead => 'Submit your';

  @override
  String get enpNbDueBook => 'book by';

  @override
  String get enpNbDueRule =>
      'Due within 10 days after month-end, even with no acts.';

  @override
  String get enpNbOverdueLead => 'Overdue:';

  @override
  String get enpNbOverdueRule =>
      'The book was due 10 days after month-end, even with no acts.';

  @override
  String get enpNbSubmitTitle => 'Submit notarial book';

  @override
  String get enpNbSubmitIntro =>
      'This emails the monthly book to ENF accreditation and uploads it to the Supreme Court.';

  @override
  String get enpNbSubmitTo => 'Send to';

  @override
  String get enpNbSubmitSubject => 'Subject';

  @override
  String enpNbSubmitEmailSubject(String label) {
    return 'Electronic Notarial Book — $label';
  }

  @override
  String get enpNbSubmitBody => 'Body';

  @override
  String get enpNbSubmitAttachment => 'Attachment';

  @override
  String get enpNbSubmitSend => 'Send';

  @override
  String get enpNbSubmitSending => 'Submitting…';

  @override
  String get enpNbSubmitNeedText =>
      'Add a subject and a message before sending.';

  @override
  String get enpNbSubmitFailed => 'Could not email the monthly notarial book.';

  @override
  String get enpNbEnfEmail => 'ens.enfaccreditation@judiciary.gov.ph';

  @override
  String get enpNbBulkTitle => 'Bulk SC sync';

  @override
  String get enpNbBulkIntro =>
      'Submit every pending entry in your book to the Supreme Court.';

  @override
  String get enpNbBulkNone => 'No pending entries. Everything is synced.';

  @override
  String get enpNbBulkAction => 'Sync';

  @override
  String get enpNbBulkRunning => 'Syncing…';

  @override
  String get enpNbIncTitle => 'Record incomplete notarial act';

  @override
  String get enpNbIncIntro =>
      'Log the reasons and circumstances when an electronic notarial act was not completed (ENB rule b).';

  @override
  String get enpNbIncDocTitle => 'Document / session title';

  @override
  String get enpNbIncDocHint => 'e.g. Deed of Sale, session aborted';

  @override
  String get enpNbIncActType => 'Intended notarial act type';

  @override
  String get enpNbIncPrincipal => 'Principal name';

  @override
  String get enpNbIncPrincipalHint => 'e.g. Juan Dela Cruz';

  @override
  String get enpNbIncReason => 'Reason not completed';

  @override
  String get enpNbIncCircumstances => 'Circumstances';

  @override
  String get enpNbIncRequired =>
      'Title, principal name, reason and circumstances are required.';

  @override
  String get enpNbIncSave => 'Record in ENB';

  @override
  String get enpNbIncSaving => 'Saving…';

  @override
  String get enpNbIncDone =>
      'Incomplete act recorded in the Electronic Notarial Book.';

  @override
  String get enpNbIncFailed => 'Could not record the incomplete act.';

  @override
  String get enpNbSigTitle => 'ENB signature';

  @override
  String get enpNbSigIntro =>
      'This is the signature printed on your notarial register certification.';

  @override
  String get enpNbSigNone => 'No signature on file. Draw one below.';

  @override
  String get enpNbSigCurrent => 'Current signature';

  @override
  String get enpNbSigDraw => 'Draw your signature';

  @override
  String get enpNbSigClear => 'Clear';

  @override
  String get enpNbSigSave => 'Save signature';

  @override
  String get enpNbSigRemove => 'Remove saved signature';

  @override
  String get enpNbSigEmpty => 'Draw your signature before saving.';

  @override
  String get enpNbSigSaved => 'Signature saved.';

  @override
  String get enpNbSigRemoved => 'Signature removed.';

  @override
  String get enpNbSigFailed => 'Could not save the signature.';

  @override
  String get enpNbExportDone => 'Book exported.';

  @override
  String get enpNbExportPdfDone => 'Notarial register PDF ready to share.';

  @override
  String get enpNbExportEmpty => 'There are no entries to export.';

  @override
  String get enpNbExportFailed => 'Could not export the book.';

  @override
  String get enpNbDetailTitle => 'Entry';

  @override
  String get enpNbDetailNotarialAct => 'Notarial act';

  @override
  String get enpNbDetailPrincipals => 'Principals and witnesses';

  @override
  String get enpNbDetailLocation => 'Location';

  @override
  String get enpNbDetailPurpose => 'Purpose';

  @override
  String get enpNbDetailFee => 'Fee';

  @override
  String get enpNbDetailRemarks => 'Remarks';

  @override
  String get enpNbDetailNrid => 'Supreme Court registry';

  @override
  String get enpNbDetailDocument => 'Notarized document';

  @override
  String get enpNbDetailTrail => 'Verification trail';

  @override
  String get enpNbDetailSignatures => 'ENB electronic signatures';

  @override
  String get enpNbDetailAttestations => 'Notarial acknowledgments';

  @override
  String get enpNbDetailAccess => 'ENB access requests';

  @override
  String get enpNbDetailPrincipalsLabel => 'Principal(s)';

  @override
  String get enpNbDetailWitnessesLabel => 'Witnesses';

  @override
  String get enpNbDetailNone => 'None';

  @override
  String get enpNbDetailDateTime => 'Date and time';

  @override
  String get enpNbDetailDocPageBook => 'Doc / page / book';

  @override
  String get enpNbDetailMode => 'Mode';

  @override
  String get enpNbDetailPurposeNotarization => 'Purpose of notarization';

  @override
  String get enpNbDetailPurposeRequest => 'Purpose of request';

  @override
  String get enpNbDetailSigningMode => 'Signing mode';

  @override
  String get enpNbDetailPreSigned =>
      'Pre-signed: the principal signed the uploaded PDF before the session; the ENP applied the notarial seal during the session.';

  @override
  String get enpNbDetailPrincipalId => 'Principal ID';

  @override
  String get enpNbDetailWitnessId => 'Witness ID';

  @override
  String get enpNbDetailNridLabel => 'NRID';

  @override
  String get enpNbDetailNrnLabel => 'Registry entry (NRN)';

  @override
  String get enpNbDetailEnvironment => 'SC environment';

  @override
  String get enpNbDetailProjectUuid => 'Project UUID';

  @override
  String get enpNbDetailPassword => 'Document password';

  @override
  String get enpNbDetailVerification => 'Verification code';

  @override
  String get enpNbDetailCopy => 'Copy';

  @override
  String get enpNbDetailCopied => 'Copied';

  @override
  String get enpNbDetailLoadCode => 'Load verification code';

  @override
  String get enpNbDetailCopyCode => 'Copy verification code';

  @override
  String get enpNbDetailCodeLoaded => 'Verification code loaded.';

  @override
  String get enpNbDetailNoCode =>
      'No verification code is available for this document yet.';

  @override
  String get enpNbDetailView => 'View';

  @override
  String get enpNbDetailDownload => 'Download';

  @override
  String get enpNbDetailVerify => 'Verify document';

  @override
  String get enpNbDetailRevised =>
      'A corrected copy was issued; this is the current code.';

  @override
  String get enpNbDetailOpening => 'Opening…';

  @override
  String get enpNbDetailPdfNotReady =>
      'The notarized copy is still being prepared. Try again in a moment.';

  @override
  String get enpNbDetailPdfFailed => 'Could not open the notarized document.';

  @override
  String get enpNbDetailNoSignatures =>
      'No electronic signatures recorded for this entry yet.';

  @override
  String get enpNbDetailSignaturesRule =>
      'Rule 4 · live session · principal and witness e-signatures.';

  @override
  String get enpNbDetailTrailShow => 'Show';

  @override
  String get enpNbDetailTrailHide => 'Hide';

  @override
  String get enpNbDetailTrailEmpty => 'No activity recorded yet.';

  @override
  String get enpNbDetailTrailFailed =>
      'We could not load the verification trail.';

  @override
  String get enpNbDetailCancelled => 'This booking was cancelled.';

  @override
  String get enpNbDetailReason => 'Reason';

  @override
  String get enpNbDetailCircumstances => 'Circumstances';

  @override
  String get enpNbDetailIsVoid => 'This notarial book entry is void.';

  @override
  String get enpNbDetailClientRequest => 'Client request';

  @override
  String get enpNbDetailSyncFailedTitle => 'SC sync failed';

  @override
  String get enpNbDetailAccessRequested => 'Requested';

  @override
  String get enpNbDetailReview => 'Review request';

  @override
  String get enpNbDetailUpgrade => 'Upgrade storage';

  @override
  String get enpNbDetailUpgradeTitle => 'Upgrade storage period';

  @override
  String get enpNbDetailUpgradeBody =>
      'This keeps the notarized document for 1 more year and uses 1 token. Buy tokens on the web portal if you have none.';

  @override
  String get enpNbDetailUpgradeConfirm => 'Use 1 token';

  @override
  String get enpNbDetailUpgraded => 'Storage extended by 1 year.';

  @override
  String get enpNbDetailStorageExpired => 'Storage expired';

  @override
  String get enpNbDetailStorageExpiring => 'Storage expiring';

  @override
  String get enpNbDetailMarkVoid => 'Mark as void';

  @override
  String get enpNbDetailReviewVoid => 'Review and mark void';

  @override
  String get enpNbDetailMore => 'More actions';

  @override
  String get enpNbDetailLoadFailed => 'Could not load this entry.';

  @override
  String get enpNbVoidTitle => 'Mark this entry as void?';

  @override
  String get enpNbVoidBody =>
      'This marks the notarial book entry as void. Enter the void reason. You cannot undo this from the book list.';

  @override
  String get enpNbVoidClientReason => 'Client reason';

  @override
  String get enpNbVoidReasonLabel => 'Void reason';

  @override
  String get enpNbVoidReasonHint => 'Enter the void reason…';

  @override
  String get enpNbVoidConfirm => 'Mark as void';

  @override
  String get enpNbVoidWorking => 'Voiding…';

  @override
  String get enpNbVoidDone => 'Entry marked as void.';

  @override
  String get enpNbVoidFailed => 'Could not void this entry.';

  @override
  String get enpNbVoidNeedReason => 'Enter a void reason.';

  @override
  String get enpNbDecideTitle => 'ENB access request';

  @override
  String get enpNbDecideGrant => 'Grant';

  @override
  String get enpNbDecideRefuse => 'Refuse';

  @override
  String get enpNbDecideRefusalLabel => 'Reason for refusing';

  @override
  String get enpNbDecideRefusalNeed => 'Enter a reason for refusing.';

  @override
  String get enpNbDecideSignatureNeed =>
      'Your ENP signature is required to grant access. Add one under ENB signature.';

  @override
  String get enpNbDecideGranted => 'Access granted.';

  @override
  String get enpNbDecideRefused => 'Access refused.';

  @override
  String get enpNbDecideFailed => 'Could not record the decision.';

  @override
  String get enpNbDecideCtc =>
      'Certified true copy requests are handled on the web portal.';

  @override
  String get enpNbRequestInspect => 'Inspect';

  @override
  String get enpNbRequestCopy => 'Copy';

  @override
  String get enpNbRequestDisposal => 'Disposal';

  @override
  String get enpNbOutcomePending => 'Pending';

  @override
  String get enpNbOutcomeGranted => 'Granted';

  @override
  String get enpNbOutcomeRefused => 'Refused';

  @override
  String get enpNbCancel => 'Cancel';

  @override
  String get enpNbClose => 'Close';

  @override
  String get enpNbDone => 'Done';

  @override
  String get enpToolsRetry => 'Retry';

  @override
  String get enpToolsCancel => 'Cancel';

  @override
  String get enpToolsClose => 'Close';

  @override
  String get enpToolsLoadFailed => 'Could not load this page.';

  @override
  String get enpToolsNoMatch => 'No results for these filters';

  @override
  String get enpToolsClearFilters => 'Clear filters';

  @override
  String get enpToolsAll => 'All';

  @override
  String get enpToolsRecSearchHint => 'Search by document name, ENP or date';

  @override
  String get enpToolsRecFilterAvailable => 'Available';

  @override
  String get enpToolsRecFilterExpiring => 'Expiring soon';

  @override
  String get enpToolsRecFilterExpired => 'Expired';

  @override
  String get enpToolsRecEmpty => 'No recordings yet';

  @override
  String get enpToolsRecEmptyHint =>
      'Recordings of your sessions appear here for 90 days.';

  @override
  String get enpToolsRecLatest => 'Latest';

  @override
  String get enpToolsRecAccessInfo =>
      'Online access lasts 90 days from the session date. Extend an appointment’s recordings to 1 year for ₱50; one payment covers all of its recordings.';

  @override
  String get enpToolsRecChargesTitle => 'Qredit charges';

  @override
  String get enpToolsRecChargesBody =>
      '+1 Qredit if the client opts in to recording\n+1 Qredit if the ENP opts in to recording\nRecording fees are fixed and do not depend on the length of the recording.';

  @override
  String get enpToolsRecExtensionsTitle => 'Extension requests';

  @override
  String get enpToolsRecExtensionsEmpty => 'No extension requests';

  @override
  String get enpToolsRecPlay => 'Play';

  @override
  String get enpToolsRecPlayAll => 'Play all';

  @override
  String get enpToolsRecDownload => 'Download';

  @override
  String get enpToolsRecExtend => 'Extend access (1 year)';

  @override
  String get enpToolsRecDelete => 'Delete';

  @override
  String get enpToolsRecDeleteTitle => 'Delete this recording?';

  @override
  String get enpToolsRecDeleteBody => 'This cannot be undone.';

  @override
  String get enpToolsRecDeleted => 'Recording deleted';

  @override
  String get enpToolsRecOpenFailed => 'Could not open the recording.';

  @override
  String get enpToolsRecPrevious => 'Previous';

  @override
  String get enpToolsRecNext => 'Next';

  @override
  String get enpToolsRecExtendTitle => 'Extend recording access';

  @override
  String get enpToolsRecStep1 => 'Pay ₱50 by bank transfer';

  @override
  String get enpToolsRecStep2 => 'Upload your payment proof';

  @override
  String get enpToolsRecStep3 => 'Wait for confirmation';

  @override
  String get enpToolsRecRefLabel => 'Reference number';

  @override
  String get enpToolsRecRefHint => 'From your bank transfer';

  @override
  String get enpToolsRecRefMissing =>
      'Enter the reference number from your bank transfer.';

  @override
  String get enpToolsRecProofLabel => 'Proof of payment';

  @override
  String get enpToolsRecProofPick => 'Choose a file';

  @override
  String get enpToolsRecProofMissing =>
      'Attach a screenshot or receipt of your bank transfer.';

  @override
  String get enpToolsRecProofSend => 'Send proof';

  @override
  String get enpToolsRecProofSent => 'Proof of payment sent to Quanby';

  @override
  String get enpToolsRecCancelRequest => 'Cancel request';

  @override
  String get enpToolsRecStartFailed => 'Could not start the extension request.';

  @override
  String get enpToolsRecExpired => 'Expired';

  @override
  String get enpToolsBillSearchHint => 'Search companies';

  @override
  String get enpToolsBillGrant => 'Grant company';

  @override
  String get enpToolsBillGrantTitle => 'Grant a billing company';

  @override
  String get enpToolsBillCompanyName => 'Company name';

  @override
  String get enpToolsBillNotes => 'Notes';

  @override
  String get enpToolsBillNotesHint => 'Optional';

  @override
  String get enpToolsBillCompanyMissing => 'Enter the company name.';

  @override
  String get enpToolsBillGranted => 'Company added';

  @override
  String get enpToolsBillEmpty => 'No billing accounts yet';

  @override
  String get enpToolsBillEmptyHint =>
      'Grant a company so its fees can be billed on a monthly retainer.';

  @override
  String get enpToolsBillFirmReadonly =>
      'View firm billing companies and remaining retainer. Your firm admin sets retainers; you can use them when quoting.';

  @override
  String get enpToolsBillFirmEmptyHint =>
      'Your firm admin grants billing companies. You can select them when quoting.';

  @override
  String get enpToolsBillUnbilled => 'Unbilled fees';

  @override
  String get enpToolsBillFilterTitle => 'Filter accounts';

  @override
  String get enpToolsBillStatus => 'Status';

  @override
  String get enpToolsBillRetainer => 'Retainer';

  @override
  String get enpToolsBillSort => 'Sort';

  @override
  String get enpToolsBillSortName => 'Name A–Z';

  @override
  String get enpToolsBillSortUnbilled => 'Most unbilled';

  @override
  String get enpToolsBillRetWith => 'With retainer';

  @override
  String get enpToolsBillRetWithout => 'No retainer';

  @override
  String get enpToolsBillNoRetainer => 'No retainer';

  @override
  String get enpToolsBillRetainerCard => 'Monthly retainer';

  @override
  String get enpToolsBillRemaining => 'remaining';

  @override
  String get enpToolsBillMonthly => 'Monthly amount';

  @override
  String get enpToolsBillPeriod => 'Period';

  @override
  String get enpToolsBillCoverage => 'Coverage';

  @override
  String get enpToolsBillSaveCoverage => 'Save coverage';

  @override
  String get enpToolsBillCoverageSaved => 'Coverage saved';

  @override
  String get enpToolsBillEndRetainer => 'End retainer';

  @override
  String get enpToolsBillEndTitle => 'End this retainer?';

  @override
  String get enpToolsBillEndBody =>
      'The company stays, but no more fees are drawn against a retainer.';

  @override
  String get enpToolsBillEnded => 'Retainer ended';

  @override
  String get enpToolsBillSetRetainer => 'Set retainer';

  @override
  String get enpToolsBillSetTitle => 'Set monthly retainer';

  @override
  String get enpToolsBillAmount => 'Monthly amount (PHP)';

  @override
  String get enpToolsBillAmountInvalid => 'Enter a whole amount above zero.';

  @override
  String get enpToolsBillCoverageMissing =>
      'Describe what the retainer covers.';

  @override
  String get enpToolsBillRetainerSaved => 'Retainer saved';

  @override
  String get enpToolsBillUsage => 'Retainer usage';

  @override
  String get enpToolsBillUsageEmpty => 'No usage yet';

  @override
  String get enpToolsBillStatements => 'Statements';

  @override
  String get enpToolsBillStatementsEmpty => 'No statements yet';

  @override
  String get enpToolsBillTerms => 'Payment terms';

  @override
  String get enpToolsQrAvailable => 'Available Qredits';

  @override
  String get enpToolsQrPending => 'Pending approval';

  @override
  String get enpToolsQrDebt => 'Outstanding debt';

  @override
  String get enpToolsQrPendingNote =>
      'Paid and waiting for approval — not spendable yet.';

  @override
  String get enpToolsQrDebtNote => 'Clear this debt before starting a session.';

  @override
  String get enpToolsQrBuy => 'Buy / Request Qredits';

  @override
  String get enpToolsQrAvailableSoon => 'Available soon';

  @override
  String get enpToolsQrRedeem => 'Redeem voucher';

  @override
  String get enpToolsQrRedeemSub => 'Enter a 6-character voucher code';

  @override
  String get enpToolsQrCodeLabel => 'Voucher code';

  @override
  String get enpToolsQrCodeHint => 'ABC123';

  @override
  String get enpToolsQrCodeInvalid =>
      'Voucher codes are 6 letters and numbers.';

  @override
  String get enpToolsQrRedeemAction => 'Redeem';

  @override
  String get enpToolsInviteIntro =>
      'Clients scan this QR to upload documents straight to you.';

  @override
  String get enpToolsInviteShare => 'Share link';

  @override
  String get enpToolsInviteCopy => 'Copy link';

  @override
  String get enpToolsInviteCopied => 'Link copied';

  @override
  String get enpToolsInviteLoadFailed => 'Could not load your invite QR.';

  @override
  String enpToolsRecParts(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n parts',
      one: '1 part',
    );
    return '$_temp0';
  }

  @override
  String enpToolsRecPartOf(int i, int n) {
    return 'Part $i of $n';
  }

  @override
  String enpToolsRecDaysLeft(num d) {
    String _temp0 = intl.Intl.pluralLogic(
      d,
      locale: localeName,
      other: '$d days left',
      one: '1 day left',
    );
    return '$_temp0';
  }

  @override
  String enpToolsBillTermsDays(int d) {
    return '$d days';
  }

  @override
  String enpToolsQrRedeemed(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n Qredits added',
      one: '1 Qredit added',
    );
    return '$_temp0';
  }

  @override
  String enpToolsQrDebtRepaid(int n) {
    return '$n applied to your debt';
  }

  @override
  String enpToolsInviteQrLabel(String name) {
    return 'Client upload QR for $name';
  }

  @override
  String enpToolsInviteShareText(String name, String url) {
    return 'Upload your documents to $name for notarization: $url';
  }

  @override
  String get enpUpClientStepClient => 'Client and documents';

  @override
  String get enpUpClientStepDetails => 'Document details';

  @override
  String get enpUpClientStepQuote => 'Set quote and send';

  @override
  String get enpUpClientIntro =>
      'Already have the correct document? Upload it for your client, fill in the document details, then send the quote. The client receives it ready to pay.';

  @override
  String get enpUpClientClientLabel => 'Client';

  @override
  String get enpUpClientClientPlaceholder => 'Choose a client';

  @override
  String get enpUpClientClientChange => 'Change';

  @override
  String get enpUpClientClientSearchHint => 'Search clients by name or email';

  @override
  String get enpUpClientClientSearchPrompt =>
      'Type a client name or email to search registered clients.';

  @override
  String get enpUpClientClientNoMatch => 'No clients match that search.';

  @override
  String get enpUpClientClientLoading => 'Loading clients';

  @override
  String get enpUpClientClientLoadFailed => 'Could not load clients.';

  @override
  String get enpUpClientClientSheetTitle => 'Choose a client';

  @override
  String get enpUpClientSessionModeLabel => 'Session mode';

  @override
  String get enpUpClientModeRemote => 'Remote (online)';

  @override
  String get enpUpClientModeInPerson => 'In person';

  @override
  String get enpUpClientModeHybrid => 'Hybrid';

  @override
  String get enpUpClientAppearanceLabel => 'Client appearance';

  @override
  String get enpUpClientAppearanceInPerson => 'In person';

  @override
  String get enpUpClientAppearanceRemote => 'Online';

  @override
  String get enpUpClientTitleLabel => 'Title';

  @override
  String get enpUpClientTitleHint => 'Defaults from file name';

  @override
  String get enpUpClientNoteLabel => 'Note';

  @override
  String get enpUpClientNoteHint => 'Context for the client';

  @override
  String get enpUpClientOptional => 'optional';

  @override
  String get enpUpClientDocumentsHeading => 'Documents';

  @override
  String get enpUpClientDocumentsSelectClientFirst =>
      'Select a client before attaching documents.';

  @override
  String get enpUpClientAddDocuments => 'Add documents';

  @override
  String get enpUpClientAddMore => 'Add more';

  @override
  String get enpUpClientUploading => 'Uploading';

  @override
  String get enpUpClientUploadFailed => 'Upload failed';

  @override
  String get enpUpClientRetry => 'Retry';

  @override
  String get enpUpClientRemove => 'Remove';

  @override
  String get enpUpClientUploaded => 'Uploaded';

  @override
  String get enpUpClientDocTypeLabel => 'Document type';

  @override
  String get enpUpClientDocTypeOtherLabel => 'Name of the document type';

  @override
  String get enpUpClientActLabel => 'Notarial act';

  @override
  String get enpUpClientPurposeLabel => 'Purpose of notarization';

  @override
  String get enpUpClientPurposeHint => 'Why the client needs this notarized';

  @override
  String get enpUpClientClientSignsLabel => 'The client signs this document';

  @override
  String get enpUpClientClientNotSigner =>
      'The client is only the requester and does not sign';

  @override
  String get enpUpClientSignerCountLabel => 'Number of signers';

  @override
  String get enpUpClientSignerCountHelper =>
      'You add each signer\'s name and email on the quote.';

  @override
  String get enpUpClientBack => 'Back';

  @override
  String get enpUpClientNext => 'Next';

  @override
  String get enpUpClientCancel => 'Cancel';

  @override
  String get enpUpClientLeaveTitle => 'Discard this upload?';

  @override
  String get enpUpClientLeaveBody =>
      'The documents you attached stay with the client\'s account, but this request is not sent.';

  @override
  String get enpUpClientLeaveKeep => 'Keep editing';

  @override
  String get enpUpClientLeaveDiscard => 'Discard';

  @override
  String get enpUpClientErrSelectClient => 'Select a client to continue.';

  @override
  String get enpUpClientErrAttach =>
      'Attach at least one document to continue.';

  @override
  String get enpUpClientErrUploading => 'Wait for the uploads to finish.';

  @override
  String get enpUpClientErrSigners => 'Set the number of signers (1 to 20).';

  @override
  String get enpUpClientErrType => 'Choose the document type.';

  @override
  String get enpUpClientErrTypeOther => 'Enter the name of the document type.';

  @override
  String get enpUpClientErrAct => 'Choose the notarial act.';

  @override
  String get enpUpClientErrPurpose => 'Enter the purpose of notarization.';

  @override
  String get enpUpClientErrNotEnp => 'This form is available to notaries.';

  @override
  String get enpUpClientErrNoProfile =>
      'Your profile is still loading. Try again.';

  @override
  String get enpUpClientQuoteTitle => 'Set quote and send';

  @override
  String enpUpClientStepOf(int n) {
    return 'Step $n of 3';
  }

  @override
  String enpUpClientUploadedCount(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n documents attached',
      one: '1 document attached',
    );
    return '$_temp0';
  }

  @override
  String enpUpClientSentTo(String name) {
    return 'Sent to $name. They can pay the quote right away.';
  }

  @override
  String enpUpClientQuoteDescription(String name) {
    return '$name receives the document with this quote and can pay right away.';
  }

  @override
  String get qchatSearchHint => 'Search conversations';

  @override
  String get qchatSegmentAll => 'All';

  @override
  String get qchatSegmentArchived => 'Archived';

  @override
  String get qchatNoMatch => 'No conversations match';

  @override
  String get qchatNoArchived => 'No archived conversations';

  @override
  String get qchatClearFilters => 'Clear filters';

  @override
  String get qchatNewMessageSearchHint => 'Search people';

  @override
  String get qchatNewMessageTitle => 'New message';

  @override
  String get enpDailyGreetingMorning => 'Good morning';

  @override
  String get enpDailyGreetingAfternoon => 'Good afternoon';

  @override
  String get enpDailyGreetingEvening => 'Good evening';

  @override
  String enpDailyGreetingMorningNamed(String name) {
    return 'Good morning, Atty. $name';
  }

  @override
  String enpDailyGreetingAfternoonNamed(String name) {
    return 'Good afternoon, Atty. $name';
  }

  @override
  String enpDailyGreetingEveningNamed(String name) {
    return 'Good evening, Atty. $name';
  }

  @override
  String enpDailyInMinutes(int minutes) {
    return 'in $minutes min';
  }

  @override
  String enpDailyInHours(int hours) {
    return 'in $hours h';
  }

  @override
  String enpDailyInDays(int days) {
    return 'in $days d';
  }

  @override
  String enpIenUiSummaryDocs(num documents) {
    String _temp0 = intl.Intl.pluralLogic(
      documents,
      locale: localeName,
      other: '$documents documents',
      one: '1 document',
    );
    return '$_temp0';
  }

  @override
  String get enpIenUiSummaryWitnessOne => ' · 1 witness';

  @override
  String enpIenUiSummaryWitnessMany(int witnesses) {
    return ' · $witnesses witnesses';
  }

  @override
  String get enpIenUiSummaryInPerson => ' · In-person';

  @override
  String enpIenUiCompletedRowSealed(String title) {
    return '$title · sealed';
  }

  @override
  String enpIenUiCompletedSealedEntry(String title, String entry) {
    return '$title · sealed · Entry $entry';
  }

  @override
  String get enpNbViewOnlyBody =>
      'You can view, search and export this notary\'s notarial book and open its documents. Only the notary can submit, sync, record, void or change entries.';

  @override
  String get enpToolsExtAwaitingProof => 'Awaiting proof';

  @override
  String get enpToolsExtUnderReview => 'Under review';

  @override
  String get enpToolsExtRejected => 'Rejected';

  @override
  String get enpToolsExtConfirmed => 'Confirmed';

  @override
  String get enpToolsBillStatusActive => 'Active';

  @override
  String get enpToolsBillStatusSuspended => 'Suspended';

  @override
  String get enpToolsBillStatusClosed => 'Closed';

  @override
  String enpTplAddItem(String label) {
    return 'Add $label';
  }

  @override
  String enpTplRemoveItem(String label, int n) {
    return 'Remove $label $n';
  }

  @override
  String enpUpClientDocumentNumber(int index, String name) {
    return 'Document $index of $name';
  }

  @override
  String enpUpClientDocumentNumberOnly(int index) {
    return 'Document $index of';
  }

  @override
  String get enpCalDownload => 'Download';

  @override
  String get enpCalRetry => 'Retry';

  @override
  String get enpCalPrevMonth => 'Previous month';

  @override
  String get enpCalNextMonth => 'Next month';

  @override
  String get enpCalEmptyDay => 'No sessions on this day.';

  @override
  String enpCalSessionOne(int count) {
    return '$count session';
  }

  @override
  String enpCalSessionOther(int count) {
    return '$count sessions';
  }

  @override
  String get enpUpFewerSigners => 'Fewer signers';

  @override
  String get enpUpMoreSigners => 'More signers';

  @override
  String enpUpSavedToDownloads(String path) {
    return 'Saved to Downloads: $path';
  }

  @override
  String get enpUpIosFilesPath => 'Files → On My iPhone → NotarioPH';

  @override
  String enpUpSavedToPhone(String where) {
    return 'Saved to your phone: $where';
  }

  @override
  String get enpUpAttachedChooseClient =>
      'Attached — choose a client to upload';

  @override
  String get enpUpDocTypeAffidavit => 'Affidavit';

  @override
  String get enpUpDocTypePowerOfAttorney => 'Special/General Power of Attorney';

  @override
  String get enpUpDocTypeDeed =>
      'Deed (Sale, Donation, Assignment, Extrajudicial Settlement)';

  @override
  String get enpUpDocTypeContract =>
      'Contract/Agreement (Lease, Loan, Employment, MOA/MOU)';

  @override
  String get enpUpDocTypeMortgage =>
      'Mortgage/Security document (and releases)';

  @override
  String get enpUpDocTypeWaiver => 'Waiver/Release/Quitclaim';

  @override
  String get enpUpDocTypeConsent =>
      'Consent/Authorization (e.g. parental travel consent)';

  @override
  String get enpUpDocTypeCertification => 'Certification/Sworn declaration';

  @override
  String get enpUpDocTypePromissory => 'Promissory note/Acknowledgment of debt';

  @override
  String get enpUpDocTypeNotarialWill => 'Notarial will';

  @override
  String get enpUpDocTypeOther => 'Other (free text)';

  @override
  String get enpUpActAcknowledgment => 'Acknowledgment';

  @override
  String get enpUpActJurat => 'Jurat';

  @override
  String get enpUpActOathAffirmation => 'Oath or affirmation';

  @override
  String get enpUpActCopyCertification => 'Copy certification';

  @override
  String get enpUpActSignatureWitnessing => 'Signature witnessing';

  @override
  String get enpUpClientFallback => 'Client';

  @override
  String get enpUpDocumentFallback => 'Document';

  @override
  String enpUpDocumentUploadTitle(int count) {
    return 'Document upload ($count files)';
  }

  @override
  String get enpNotarizedView => 'View';

  @override
  String get enpNotarizedDownload => 'Download';

  @override
  String get enpNotarizedShare => 'Share';

  @override
  String get enpNotarizedVerify => 'Verify';

  @override
  String get enpNotarizedRequestVoid => 'Request void';

  @override
  String get enpNotarizedSearchHint => 'Search notarized documents';

  @override
  String get enpNotarizedEmpty => 'No notarized documents yet.';

  @override
  String get enpNotarizedNoMatch => 'No documents match your search.';

  @override
  String get enpNotarizedStatusVoided => 'Voided';

  @override
  String get enpNotarizedStatusVoidRequested => 'Void requested';

  @override
  String get enpNotarizedStatusNotarized => 'Notarized';

  @override
  String enpNotarizedActionsSemantic(String title) {
    return '$title, actions';
  }

  @override
  String get enpNbTourTotalActsTitle => 'Total acts';

  @override
  String get enpNbTourTotalActsBody =>
      'A running count of every notarial act recorded in your electronic notarial book across all monthly books.';

  @override
  String get enpNbTourPendingScTitle => 'Pending SC sync';

  @override
  String get enpNbTourPendingScBody =>
      'How many acts still need to be synced to the Supreme Court registry. Aim to keep this at zero.';

  @override
  String get enpNbTourMonthNavTitle => 'Monthly book navigator';

  @override
  String get enpNbTourMonthNavBody =>
      'Move between monthly books with Previous / Next month, and see how many entries each book holds.';

  @override
  String get enpNbTourSubmitTitle => 'Submit book to SCP / ENA';

  @override
  String get enpNbTourSubmitBody =>
      'When a monthly book is complete, submit it to the Supreme Court Portal / Electronic Notarial Archive for filing.';

  @override
  String get enpNbTourSearchTitle => 'Search';

  @override
  String get enpNbTourSearchBody =>
      'Quickly find an act by document title, document number, entry number, or NRID.';

  @override
  String get enpNbTourFilterTitle => 'Filter and sort';

  @override
  String get enpNbTourFilterBody =>
      'Jump to a specific monthly book, narrow by act type, and order by latest page first or newest day first.';

  @override
  String get enpNbTourIncompleteTitle => 'Record incomplete act';

  @override
  String get enpNbTourIncompleteBody =>
      'Manually log an act that couldn\'t be completed in-app, so your register stays accurate and complete. Open it from the ··· menu.';

  @override
  String get enpNbTourExportCsvTitle => 'Export CSV';

  @override
  String get enpNbTourExportCsvBody =>
      'Download the currently filtered entries as a spreadsheet for your own records. Open it from the ··· menu.';

  @override
  String get enpNbTourExportPdfTitle => 'Export PDF';

  @override
  String get enpNbTourExportPdfBody =>
      'Generate a printable notarial register PDF (same columns as the web Export PDF). Open it from the ··· menu.';

  @override
  String get enpNbTourActDetailsTitle => 'Act details';

  @override
  String get enpNbTourActDetailsBody =>
      'Tap any row to open the full details of that act, including signers, acknowledgments, and access requests.';

  @override
  String get enpNbTourSyncTitle => 'Sync';

  @override
  String get enpNbTourSyncBody =>
      'If an act isn\'t synced yet, use Sync pending to push it to the Supreme Court registry (or retry a failed sync).';

  @override
  String get enpNbSubmitWhoFallback => 'the electronic notary public';

  @override
  String get enpNbEntryOne => '1 entry';

  @override
  String enpNbEntryMany(int count) {
    return '$count entries';
  }

  @override
  String enpNbSubmitBodyTemplate(String who, String label, String entries) {
    return 'Good day,\n\nAttached is the Electronic Notarial Book of $who for $label, containing $entries.\n\nRespectfully,';
  }

  @override
  String enpNbSubmitAttachmentMeta(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count entries in this monthly book',
      one: '$count entry in this monthly book',
    );
    return '$_temp0';
  }

  @override
  String enpNbSyncPendingCount(int count) {
    return 'Sync $count pending';
  }

  @override
  String get enpNbEntryWord => 'entry';

  @override
  String get enpNbEntriesWord => 'entries';

  @override
  String get enpNbActWord => 'ACT';

  @override
  String get enpNbActsWord => 'ACTS';

  @override
  String enpNbPrincipalPrefix(String name) {
    return 'Principal $name';
  }

  @override
  String get enpNbFeeCompleted => 'Completed';

  @override
  String get enpNbEnvProduction => 'SC Production';

  @override
  String get enpNbEnvStaging => 'SC Staging';

  @override
  String get enpNbEnvLegacy => 'SC Legacy test';

  @override
  String get enpNbEnvStub => 'Stub (not sent)';

  @override
  String get enpNbPartiesInPh => 'All parties are within the Philippines';

  @override
  String get enpNbAddressMissing => 'Address not on file';

  @override
  String get enpNbIdTypeMissing => 'ID type not recorded';

  @override
  String get enpNbMonthFullJanuary => 'January';

  @override
  String get enpNbMonthShortJan => 'Jan';

  @override
  String get enpNbMonthFullFebruary => 'February';

  @override
  String get enpNbMonthShortFeb => 'Feb';

  @override
  String get enpNbMonthFullMarch => 'March';

  @override
  String get enpNbMonthShortMar => 'Mar';

  @override
  String get enpNbMonthFullApril => 'April';

  @override
  String get enpNbMonthShortApr => 'Apr';

  @override
  String get enpNbMonthFullMay => 'May';

  @override
  String get enpNbMonthShortMay => 'May';

  @override
  String get enpNbMonthFullJune => 'June';

  @override
  String get enpNbMonthShortJun => 'Jun';

  @override
  String get enpNbMonthFullJuly => 'July';

  @override
  String get enpNbMonthShortJul => 'Jul';

  @override
  String get enpNbMonthFullAugust => 'August';

  @override
  String get enpNbMonthShortAug => 'Aug';

  @override
  String get enpNbMonthFullSeptember => 'September';

  @override
  String get enpNbMonthShortSep => 'Sep';

  @override
  String get enpNbMonthFullOctober => 'October';

  @override
  String get enpNbMonthShortOct => 'Oct';

  @override
  String get enpNbMonthFullNovember => 'November';

  @override
  String get enpNbMonthShortNov => 'Nov';

  @override
  String get enpNbMonthFullDecember => 'December';

  @override
  String get enpNbMonthShortDec => 'Dec';

  @override
  String get enpNbScActJurat => 'Jurat';

  @override
  String get enpNbScActAffirmation => 'Affirmation or Oath';

  @override
  String get enpNbScActCopyCert => 'Copy Certification';

  @override
  String get enpNbScActAcknowledgment => 'Acknowledgment';

  @override
  String get enpNbActTypeDeedOfSale => 'Deed of Sale';

  @override
  String get enpNbActTypeAffidavit => 'Affidavit';

  @override
  String get enpNbActTypeSpecialPowerOfAttorney => 'Special Power of Attorney';

  @override
  String get enpNbActTypeGeneralPowerOfAttorney => 'General Power of Attorney';

  @override
  String get enpNbActTypeAcknowledgment => 'Acknowledgment';

  @override
  String get enpNbActTypeJurat => 'Jurat';

  @override
  String get enpNbActTypeOath => 'Oath / Affirmation';

  @override
  String get enpNbActTypeCopyCertification => 'Copy Certification';

  @override
  String get enpNbActTypeProtest => 'Protest';

  @override
  String get enpNbActTypeDeposition => 'Deposition';

  @override
  String get enpNbActTypeOther => 'Other';

  @override
  String get enpNbModeIen => 'IEN';

  @override
  String get enpNbModeHybrid => 'Hybrid';

  @override
  String get enpNbModeRen => 'REN';

  @override
  String get enpRrFilterTitle => 'Filter requests';

  @override
  String get enpRrFilterType => 'Type';

  @override
  String get enpRrAllTypes => 'All types';

  @override
  String get enpRrFilterStatus => 'Status';

  @override
  String get enpRrAllStatuses => 'All statuses';

  @override
  String get enpRrRetry => 'Retry';

  @override
  String get enpRrDetailRetry => 'Retry';

  @override
  String get enpRrKpiTotal => 'Total';

  @override
  String get enpRrKpiOpen => 'Open';

  @override
  String get enpRrKpiClosed => 'Closed';

  @override
  String get enpRrSearchHint => 'Search by title, reference or requester';

  @override
  String get enpRrEmpty =>
      'No record requests yet. Inspection and reproduction requests about your notarial book appear here.';

  @override
  String get enpRrNoMatch => 'No requests match your search.';

  @override
  String get enpRrJoinVideo => 'Join video inspection';

  @override
  String get enpRrHeadingDetails => 'Request details';

  @override
  String get enpRrHeadingFee => 'Fee';

  @override
  String get enpRrFeeAmount => 'Amount';

  @override
  String get enpRrHowToPay => 'How to pay';

  @override
  String get enpRrPaymentRef => 'Payment reference';

  @override
  String get enpRrPaymentConfirmed => 'Payment confirmed';

  @override
  String get enpRrHeadingDocs => 'Documents';

  @override
  String get enpRrDocumentFallback => 'Document';

  @override
  String get enpRrOpenDocument => 'Open document';

  @override
  String get enpRrDownload => 'Download';

  @override
  String get enpRrOtherActions => 'Other actions';

  @override
  String get enpRrHistory => 'History';

  @override
  String get enpRrVirtualInspection => 'Virtual inspection';

  @override
  String get enpRrRoleEnp => 'ENP';

  @override
  String get enpRrRoleRequester => 'Requesting party';

  @override
  String get enpRrLeave => 'Leave';

  @override
  String get enpRrMute => 'Mute microphone';

  @override
  String get enpRrUnmute => 'Unmute microphone';

  @override
  String get enpRrCameraOff => 'Turn camera off';

  @override
  String get enpRrCameraOn => 'Turn camera on';

  @override
  String get enpRrJoining => 'Joining the inspection room…';

  @override
  String get enpRrMeetingRetry => 'Retry';

  @override
  String get enpRrBackToRequest => 'Back to the request';

  @override
  String get enpRrConnecting => 'Connecting…';

  @override
  String get enpRrYou => 'You';

  @override
  String get enpRrGuest => 'Guest';

  @override
  String get enpRrParticipant => 'Participant';

  @override
  String get enpRrFieldRequired => 'Required';

  @override
  String get enpRrPesoRange => 'Enter a whole peso amount from 1 to 1,000,000';

  @override
  String get enpRrChooseOne => 'Choose one';

  @override
  String get enpRrTickOne => 'Tick at least one';

  @override
  String get enpRrCancel => 'Cancel';

  @override
  String get enpRrFallbackTitle => 'Record request';

  @override
  String get enpRrStatusReceived => 'Received';

  @override
  String get enpRrStatusCancelled => 'Cancelled';

  @override
  String get enpRrStatusUnderReview => 'Under Review';

  @override
  String get enpRrStatusPendingRequirements =>
      'Pending Additional Requirements';

  @override
  String get enpRrStatusApprovedScheduled => 'Approved – Scheduled';

  @override
  String get enpRrStatusDeclined => 'Declined';

  @override
  String get enpRrStatusCompleted => 'Completed';

  @override
  String get enpRrStatusNoShow => 'No-show';

  @override
  String get enpRrStatusAccepted => 'Accepted';

  @override
  String get enpRrStatusAwaitingPayment => 'Awaiting Payment';

  @override
  String get enpRrStatusPaid => 'Paid';

  @override
  String get enpRrStatusUnderVerification => 'Under Verification';

  @override
  String get enpRrStatusApproved => 'Approved';

  @override
  String get enpRrStatusReleased => 'Released';

  @override
  String get enpRrStatusUnableToVerify => 'Unable to Verify';

  @override
  String get enpRrKindInspection => 'Inspection';

  @override
  String get enpRrKindReproduction => 'Reproduction';

  @override
  String get enpRrNaturePhysical =>
      'Physical inspection of the specified ENB entry';

  @override
  String get enpRrNaturePhysicalRepro =>
      'Physical inspection and reproduction (a copy of the entry)';

  @override
  String get enpRrNatureVirtual =>
      'Virtual inspection of the specified ENB entry';

  @override
  String get enpRrNatureVirtualRepro =>
      'Virtual inspection and reproduction (a copy of the entry)';

  @override
  String get enpRrNatureCtc =>
      'Certified true copy of the notarial record or a part of it';

  @override
  String get enpRrArrangePhysical => 'Physical, before the ENP';

  @override
  String get enpRrArrangeVirtual => 'Virtual, through the ENF';

  @override
  String get enpRrDenyInsufficientIdentity => 'Insufficient proof of identity';

  @override
  String get enpRrDenyInsufficientAuthority =>
      'Insufficient proof of authority';

  @override
  String get enpRrDenyLawfulPurpose => 'Lawful purpose not established';

  @override
  String get enpRrDenyEntriesNotIdentified =>
      'Requested entries not sufficiently identified';

  @override
  String get enpRrDenyOverlyBroad => 'Request is overly broad';

  @override
  String get enpRrDenyAccessRestricted =>
      'Access is restricted under the applicable rules or data privacy laws';

  @override
  String get enpRrDenyImproperPurpose =>
      'Reasonable grounds to believe the request is for an unlawful or improper purpose';

  @override
  String get enpRrDenySupportingDocsMissing =>
      'Required supporting documents were not submitted';

  @override
  String get enpRrDenyOther => 'Other';

  @override
  String get enpRrIdVerified => 'Verified';

  @override
  String get enpRrIdPending => 'Pending';

  @override
  String get enpRrIdInsufficient => 'Insufficient';

  @override
  String get enpRrAssessApproved => 'Approved';

  @override
  String get enpRrAssessPendingRequirements =>
      'Pending Additional Requirements';

  @override
  String get enpRrAssessDeclined => 'Declined';

  @override
  String get enpRrOutcomeCompleted => 'Inspection Completed';

  @override
  String get enpRrOutcomeCopyProvided => 'Copy Provided';

  @override
  String get enpRrOutcomeCtcIssued => 'CTC Issued if authorized';

  @override
  String get enpRrOutcomeDeclined => 'Inspection Declined';

  @override
  String get enpRrOutcomeRescheduled => 'Rescheduled';

  @override
  String get enpRrReproEnbEntry => 'Reproduction of the ENB entry';

  @override
  String get enpRrReproNotarialRecord =>
      'Copy of the electronic notarial record';

  @override
  String get enpRrReproVerification => 'Verification of the notarization';

  @override
  String get enpRrReleaseElectronic => 'Delivered electronically';

  @override
  String get enpRrReleaseInspection => 'Made available for inspection';

  @override
  String get enpRrReleaseOther => 'Other arrangement';

  @override
  String get enpRrUnableNoMatch => 'No matching ENB entry was found';

  @override
  String get enpRrUnableIncomplete =>
      'The details provided are incomplete or inaccurate';

  @override
  String get enpRrUnableMissingEntry =>
      'The ENB entry number or date of notarization is missing';

  @override
  String get enpRrUnableUnavailable =>
      'The records are unavailable or inaccessible';

  @override
  String get enpRrUnableAdditionalDocs =>
      'Additional supporting documents are required';

  @override
  String get enpRrUnableCommission =>
      'The commission details need confirmation from the appropriate authority';

  @override
  String get enpRrUnableOther => 'Other';

  @override
  String get enpRrNextRequesterSigned =>
      'The requester signed the inspection entry. Record the outcome.';

  @override
  String get enpRrNextRequesterAttended =>
      'The requester confirmed attendance. Hold the inspection, then record the outcome.';

  @override
  String get enpRrNextInspectionScheduled =>
      'Inspection is scheduled. Waiting for the requester to confirm attendance.';

  @override
  String get enpRrNextOpenReview => 'Open the request to start the review.';

  @override
  String get enpRrNextApproveDeclineRequirements =>
      'Approve, decline, or ask for additional requirements.';

  @override
  String get enpRrNextWaitingRequirements =>
      'Waiting for the principal to submit the missing requirements.';

  @override
  String get enpRrNextPaymentSubmittedInspect =>
      'The principal sent a payment for the inspection fee. Check it and confirm.';

  @override
  String get enpRrNextWaitingInspectionFee =>
      'Waiting for the principal to pay the inspection fee.';

  @override
  String get enpRrNextFeePaidSchedule =>
      'Inspection fee paid. Approve and schedule the inspection, or decline.';

  @override
  String get enpRrNextAcceptOrReturn =>
      'Accept the request (1 Qredit is charged to you) or return it.';

  @override
  String get enpRrNextSendReproductionFee =>
      'Send the reproduction fee and payment instructions.';

  @override
  String get enpRrNextPaymentSubmitted =>
      'The principal sent a payment. Check it and confirm.';

  @override
  String get enpRrNextWaitingPay => 'Waiting for the principal to pay.';

  @override
  String get enpRrNextStartVerifying =>
      'Payment confirmed. Start verifying the record.';

  @override
  String get enpRrNextApproveOrUnable =>
      'Approve the reproduction or send a Notice of Unable to Verify.';

  @override
  String get enpRrNextWaitingAdditionalInfo =>
      'Waiting for the principal to send the additional information.';

  @override
  String get enpRrNextApprovedScheduleInspection =>
      'Approved and made available for inspection. Schedule the inspection.';

  @override
  String get enpRrNextApprovedRelease =>
      'Approved. Release the reproduction to the principal.';

  @override
  String get enpRrActionFeeQuote => 'Send fee quote';

  @override
  String get enpRrActionReschedule => 'Reschedule';

  @override
  String get enpRrActionSchedule => 'Schedule inspection';

  @override
  String get enpRrActionApproveSchedule => 'Approve and schedule';

  @override
  String get enpRrActionDecline => 'Decline';

  @override
  String get enpRrActionRequestRequirements => 'Request requirements';

  @override
  String get enpRrActionSaveNotes => 'Save ENP-use-only notes';

  @override
  String get enpRrActionAccept => 'Accept request';

  @override
  String get enpRrActionReturn => 'Return request';

  @override
  String get enpRrActionConfirmPayment => 'Confirm payment';

  @override
  String get enpRrActionStartVerification => 'Start verification';

  @override
  String get enpRrActionApproveReproduction => 'Approve reproduction';

  @override
  String get enpRrActionUnableToVerify => 'Unable to verify';

  @override
  String get enpRrActionRecordRelease => 'Record release';

  @override
  String get enpRrActionRecordOutcome => 'Record outcome';

  @override
  String get enpRrActionMarkNoShow => 'Mark no-show';

  @override
  String get enpRrActionDescFeeQuote =>
      'The principal pays directly. Give the fee and how to pay (account or e-wallet details and the reference to use).';

  @override
  String get enpRrActionDescReschedule =>
      'Sets a new inspection and re-issues the Notice of Approval.';

  @override
  String get enpRrActionDescApproveSchedule =>
      'Issues the Notice of Approval to the requester.';

  @override
  String get enpRrActionDescDecline =>
      'Issues the Notice of Denial to the requester.';

  @override
  String get enpRrActionDescRequestRequirements =>
      'Tells the principal what is still missing.';

  @override
  String get enpRrActionDescAccept =>
      'Accepting charges 1 Qredit to you and lets you send the fee.';

  @override
  String get enpRrActionDescReturn =>
      'Returns the request without a charge. The principal is told by email.';

  @override
  String get enpRrActionDescConfirmPayment =>
      'Confirm only once the payment reached you. The request moves to Paid.';

  @override
  String get enpRrActionDescStartVerification =>
      'Moves the request to Under Verification.';

  @override
  String get enpRrActionDescUnableToVerify =>
      'Sends the Notice of Unable to Verify.';

  @override
  String get enpRrActionDescReleaseElectronic =>
      'The copy is delivered electronically.';

  @override
  String get enpRrActionDescReleaseOther => 'Say how the copy was released.';

  @override
  String get enpRrActionDescMarkNoShow => 'Closes the request as a no-show.';

  @override
  String get enpRrFieldMethod => 'Inspection method';

  @override
  String get enpRrFieldDate => 'Inspection date';

  @override
  String get enpRrFieldTime => 'Inspection time';

  @override
  String get enpRrFieldVenue => 'Venue or virtual meeting details';

  @override
  String get enpRrFieldAuthorizedRep => 'Authorized representative';

  @override
  String get enpRrFieldApprovedItems => 'Approved items';

  @override
  String get enpRrFieldCopyAuthorized => 'Copy authorized';

  @override
  String get enpRrFieldAdditionalDocs => 'Additional documents to bring';

  @override
  String get enpRrFieldFeePhp => 'Fee (PHP, whole pesos)';

  @override
  String get enpRrFieldNotes => 'Notes';

  @override
  String get enpRrFieldPaymentInstructions => 'How to pay';

  @override
  String get enpRrFieldReasons => 'Reasons';

  @override
  String get enpRrFieldOtherReason => 'Other reason';

  @override
  String get enpRrFieldExplanation => 'Explanation of the decision';

  @override
  String get enpRrFieldReconsideration => 'Reconsideration';

  @override
  String get enpRrFieldWhatMissing => 'What is missing';

  @override
  String get enpRrFieldIdentity => 'Identity verification';

  @override
  String get enpRrFieldAssessment => 'Request assessment';

  @override
  String get enpRrFieldRemarks => 'Remarks';

  @override
  String get enpRrFieldReason => 'Reason';

  @override
  String get enpRrFieldReleaseInstructions => 'Release instructions';

  @override
  String get enpRrFieldOtherArrangement => 'Other arrangement';

  @override
  String get enpRrFieldAdditionalInfo => 'Additional information required';

  @override
  String get enpRrFieldOutcome => 'Inspection outcome';

  @override
  String get enpRrFieldEnpSignature => 'Your name as the ENP signature';

  @override
  String get enpRrFieldNote => 'Note';

  @override
  String get enpTplCatAffidavitOfLossTitle => 'Affidavit of Loss';

  @override
  String get enpTplCatAffidavitOfLossDesc =>
      'Used to declare the loss of an important document or item and to report it to the appropriate authority.';

  @override
  String get enpTplCatAffidavitOfDiscrepancyTitle => 'Affidavit of Discrepancy';

  @override
  String get enpTplCatAffidavitOfDiscrepancyDesc =>
      'Declares that two documents with discrepant information pertain to one and the same person.';

  @override
  String get enpTplCatSwornAffidavitNameDiscrepancyTitle =>
      'Affidavit of Name Discrepancy (Stocks)';

  @override
  String get enpTplCatSwornAffidavitNameDiscrepancyDesc =>
      'Attests that different name variations in records and stock documents refer to one and the same person.';

  @override
  String get enpTplCatJudicialAffidavitTitle =>
      'Judicial Affidavit (Affirmation or Oath)';

  @override
  String get enpTplCatJudicialAffidavitDesc =>
      'Judicial affidavit format with witness attestation, lawyer attestation, and oath section for court submission.';

  @override
  String get enpTplCatAffidavitOfUndertakingTitle =>
      'Affidavit of Undertaking (LUC Form No. 2)';

  @override
  String get enpTplCatAffidavitOfUndertakingDesc =>
      'Template for land conversion undertaking with dynamic occupant lines and compensation schedule rows.';

  @override
  String get enpTplCatAffidavitOfUndertakingWithMinorTitle =>
      'Affidavit of Undertaking with Minor';

  @override
  String get enpTplCatAffidavitOfUndertakingWithMinorDesc =>
      'Affidavit for a companion undertaking responsibility for a minor during travel.';

  @override
  String get enpTplCatAffidavitOfUndertakingPsaBirthMarriageCertificateTitle =>
      'Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate';

  @override
  String get enpTplCatAffidavitOfUndertakingPsaBirthMarriageCertificateDesc =>
      'Affidavit for bar examinees who need to explain PSA birth or marriage certificate deficiencies and commit to submit corrected documents.';

  @override
  String get enpTplCatOmnibusSwornStatementTitle => 'Omnibus Sworn Statement';

  @override
  String get enpTplCatOmnibusSwornStatementDesc =>
      'Procurement omnibus sworn statement template with bidder declarations and authorized signatory section.';

  @override
  String get enpTplCatCopyCertificationTitle => 'Copy Certification';

  @override
  String get enpTplCatCopyCertificationDesc =>
      'Standard copy certification template for notarial attestation of conformity with an original document.';

  @override
  String get enpTplCatCopyRequestVerificationTitle => 'Copy Request';

  @override
  String get enpTplCatCopyRequestVerificationDesc =>
      'Request letter to the Office of the Electronic Notary Administrator for verification of an electronic notarial commission and/or electronic notarization.';

  @override
  String get enpTplCatVerificationAndCertificationAgainstForumShoppingTitle =>
      'Verification and Certification Against Forum Shopping';

  @override
  String get enpTplCatVerificationAndCertificationAgainstForumShoppingDesc =>
      'Verification and certification for administrative complaints confirming truthfulness and non-forum shopping.';

  @override
  String get enpTplCatPetitionForVoluntaryConfinementTreatmentTitle =>
      'Petition for Voluntary Confinement for Treatment';

  @override
  String get enpTplCatPetitionForVoluntaryConfinementTreatmentDesc =>
      'Annex D petition for voluntary submission of a drug dependent to confinement, treatment, and rehabilitation with verification page.';

  @override
  String get enpTplCatGsisBoardOfTrusteesPetitionTitle =>
      'GSIS Board of Trustees Petition';

  @override
  String get enpTplCatGsisBoardOfTrusteesPetitionDesc =>
      'Petition template for GSIS Board of Trustees review with statement of facts, arguments, prayer, and verification/certification page.';

  @override
  String get enpTplCatSwornStatementAssetsLiabilitiesNetWorthTitle =>
      'Sworn Statement of Assets, Liabilities and Net Worth';

  @override
  String get enpTplCatSwornStatementAssetsLiabilitiesNetWorthDesc =>
      'Required statement of assets, liabilities, net worth, business interests, and relatives in government service.';

  @override
  String get enpTplCatAffidavitOfDesistanceTitle => 'Affidavit of Desistance';

  @override
  String get enpTplCatAffidavitOfDesistanceDesc =>
      'Affidavit for voluntary withdrawal of a criminal complaint and request for dismissal.';

  @override
  String get enpTplCatDeedOfAbsoluteSaleTitle => 'Deed of Absolute Sale';

  @override
  String get enpTplCatDeedOfAbsoluteSaleDesc =>
      'Deed for the absolute sale and transfer of land covered by a TCT, with seller and buyer details, technical description, marital consent, and witnesses.';

  @override
  String get enpTplCatDeedOfAbsoluteSaleLandTitle =>
      'Deed of Absolute Sale (Contract Affecting Land)';

  @override
  String get enpTplCatDeedOfAbsoluteSaleLandDesc =>
      'Deed of absolute sale for a contract affecting land, with seller, buyer and spouse details, technical description, and every party signing the left margin of each page.';

  @override
  String get enpTplCatDeedOfAbsoluteSaleMotorVehicleTitle =>
      'Deed of Absolute Sale of Motor Vehicle';

  @override
  String get enpTplCatDeedOfAbsoluteSaleMotorVehicleDesc =>
      'Deed for the absolute sale and transfer of a motor vehicle with seller and buyer details, vehicle particulars, and witnesses.';

  @override
  String get enpTplCatSpecialPowerOfAttorneyTitle =>
      'Special Power of Attorney';

  @override
  String get enpTplCatSpecialPowerOfAttorneyDesc =>
      'SPA document granting specific powers to an agent/attorney-in-fact to act on behalf of the principal for designated purposes.';

  @override
  String get enpTplCatDeedOfDonationTitle => 'Deed of Donation';

  @override
  String get enpTplCatDeedOfDonationDesc =>
      'Deed for the donation of real property with donor and donee information, property details, love and affection consideration, and notarial acknowledgment.';

  @override
  String get enpTplCatContractOfLeaseTitle => 'Contract of Lease';

  @override
  String get enpTplCatContractOfLeaseDesc =>
      'Lease agreement for residential property with lessor/lessee details, rental terms, conditions, and acknowledgment.';

  @override
  String get enpTplCatRealEstateMortgageTitle => 'Real Estate Mortgage';

  @override
  String get enpTplCatRealEstateMortgageDesc =>
      'Mortgage agreement template covering mortgagor/mortgagee details, loan terms, collateral property description, and acknowledgment.';

  @override
  String get enpTplCatContractOfServicesTitle => 'Contract of Services';

  @override
  String get enpTplCatContractOfServicesDesc =>
      'Service contract template for client-provider engagements with scope, billing terms, compliance clauses, and acknowledgment.';

  @override
  String get enpTplActJurat => 'Jurat';

  @override
  String get enpTplActAcknowledgment => 'Acknowledgment';

  @override
  String get enpTplActOathAffirmation => 'Oath and Affirmation';

  @override
  String get enpTplActCopyCertification => 'Copy Certification';

  @override
  String get enpTplOfflineBanner =>
      'You are offline. Templates still work; saving and uploading need a connection.';

  @override
  String enpToolsRecRef(String ref) {
    return 'Ref $ref';
  }

  @override
  String get enpToolsRecFirstPart => 'This is the first part';

  @override
  String get enpToolsRecLastPart => 'This is the last part';

  @override
  String get enpToolsRecProofHelper => 'PDF, PNG, JPG or WEBP, up to 10MB';

  @override
  String get enpToolsRecNotReady => 'The request is not ready yet';

  @override
  String get enpToolsBillAccountFallback => 'Billing account';

  @override
  String get enpToolsProofType => 'Upload a PDF, PNG, JPG, or WEBP file.';

  @override
  String get enpToolsProofEmpty => 'File is empty.';

  @override
  String get enpToolsProofTooLarge => 'File must be 10MB or smaller.';

  @override
  String enpApptDetailConfirmedAt(String date) {
    return 'Confirmed $date.';
  }

  @override
  String get enpApptModeRen => 'REN';

  @override
  String get enpApptModeHybrid => 'REN · IEN';

  @override
  String get enpApptModeIen => 'IEN';

  @override
  String enpQuoteDurationMinutes(int count) {
    return '$count minutes';
  }

  @override
  String get enpDashOpenPortalFailed => 'Could not open the web portal.';

  @override
  String enpDashCommissionId(String id) {
    return 'ID: $id';
  }

  @override
  String enpDashCertIssued(String date, String certNo) {
    return 'Issued $date · $certNo';
  }

  @override
  String enpDailyPendingScSyncAcrossBooks(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count pending SC sync across all books',
      one: '1 pending SC sync across all books',
      zero: 'No pending SC sync across all books',
    );
    return '$_temp0';
  }

  @override
  String enpDailyFailedScSync(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count failed SC sync',
      one: '1 failed SC sync',
      zero: 'No failed SC sync',
    );
    return '$_temp0';
  }

  @override
  String enpDailyBookDue(String month, String date) {
    return '$month book due $date';
  }

  @override
  String get enpTplCouldntOpen => 'Couldn\'t open this template';

  @override
  String enpDeckOpenFor(String time) {
    return 'Open for $time';
  }

  @override
  String get enpDocsTabTitle => 'Documents';

  @override
  String get enpDocsTabSubtitle =>
      'Uploads open for quotes. First to approve gets the request.';

  @override
  String get enpDocsTabEmptyHint =>
      'New uploads appear here and as a pop-up while you\'re available. Pull down to refresh.';

  @override
  String enpDocsTabQreditLine(String balance, String estimate) {
    return '$balance Qredits · Approving uses about $estimate per document.';
  }

  @override
  String enpDocsTabQreditBalanceOnly(String balance) {
    return '$balance Qredits · Approving uses Qredits per document.';
  }

  @override
  String get enpDocsTabModeVideo => 'Video';

  @override
  String get enpDocsTabModeInPerson => 'In-person';

  @override
  String enpDocsTabUploaded(String time) {
    return 'uploaded $time';
  }

  @override
  String get enpIncomingNewRequest => 'New request';

  @override
  String get enpIncomingSharedPool => 'Shared pool';

  @override
  String enpIncomingFromClient(String name) {
    return 'From $name';
  }

  @override
  String enpIncomingPages(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count pages',
      one: '1 page',
    );
    return '$_temp0';
  }

  @override
  String enpIncomingUploadedAt(String time) {
    return 'uploaded $time';
  }

  @override
  String get enpIncomingModeVideo => 'Video';

  @override
  String get enpIncomingModeInPerson => 'In-person';

  @override
  String enpIncomingSigners(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count signers',
      one: '1 signer',
    );
    return '$_temp0';
  }

  @override
  String enpIncomingUsesQredits(int count) {
    return 'Uses Est. $count Qredits';
  }

  @override
  String get enpIncomingUsesQreditsEst => 'Uses Est. Qredits';

  @override
  String get enpIncomingFeeToClient =>
      'Fee to client: You set it in your quote';

  @override
  String get enpIncomingWhyYouSeeThis =>
      'Why you see this: you\'re Available for new requests, a certified notary, and this upload is open to all. First to approve gets it.';

  @override
  String get enpIncomingWhyDirect => 'Why you see this: the client chose you.';

  @override
  String get enpIncomingNotNow => 'Not now';

  @override
  String get enpIncomingApprove => 'Approve';

  @override
  String get enpIncomingReviewFirst => 'Review document first';

  @override
  String enpIncomingMoreOpen(int count) {
    return '$count more open';
  }

  @override
  String get enpIncomingHiddenSnackbar => 'Hidden. Still in Documents.';

  @override
  String enpIncomingAnnouncement(String title) {
    return 'New request: $title, shared pool';
  }

  @override
  String get enpIncomingTakenTitle => 'Taken by another notary';

  @override
  String enpIncomingTakenBody(String title, String client) {
    return '$title · $client was approved by another notary first.';
  }

  @override
  String get enpIncomingNothingCharged => 'Nothing was charged to you.';

  @override
  String enpIncomingMoreUploadsOpen(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count more uploads open for quotes',
      one: '1 more upload open for quotes',
    );
    return '$_temp0';
  }

  @override
  String get enpIncomingAvailableDocumentsLink => 'Available documents';

  @override
  String get enpIncomingOk => 'OK';

  @override
  String get enpIncomingApprovedTitle =>
      'Approved. Send your quote within 30 min.';

  @override
  String get enpIncomingApprovedBody =>
      'The request moved to Appointments → Reviews.';

  @override
  String get enpIncomingSendQuote => 'Send quote';

  @override
  String get enpIncomingLater => 'Later';

  @override
  String enpIncomingPagerCount(int current, int total) {
    return '$current of $total';
  }

  @override
  String enpIncomingPagerSemantics(int current, int total) {
    return 'Request $current of $total';
  }

  @override
  String get enpIncomingPreviousRequest => 'Previous request';

  @override
  String get enpIncomingNextRequest => 'Next request';

  @override
  String enpIncomingMoreViewAll(int count) {
    return '+$count more · View all';
  }

  @override
  String get enpIncomingWhyHeading => 'Why am I seeing this?';

  @override
  String enpIncomingTimerSeconds(int seconds) {
    return '$seconds s';
  }

  @override
  String enpIncomingTimerClosingSoon(int seconds) {
    return '$seconds s · closing soon';
  }

  @override
  String get enpIncomingTenSecondsLeft => '10 seconds left';

  @override
  String get enpIncomingTimedOutSnackbar => 'Still open in Available uploads';

  @override
  String get enpIncomingTimedOutView => 'View';

  @override
  String get enpIncomingClaimedElsewhere =>
      'This upload was already approved by another notary';

  @override
  String enpIncomingStackAnnouncement(int current, int total, String client) {
    return 'New request $current of $total from $client';
  }

  @override
  String enpIncomingSingleAnnouncement(String client) {
    return 'New request from $client';
  }

  @override
  String get enpIncomingUsesLabel => 'Uses';

  @override
  String enpIncomingUsesQreditsValue(int count) {
    return 'Est. $count Qredits';
  }

  @override
  String get enpIncomingUsesQreditsUnknown => 'Est. Qredits';

  @override
  String get enpIncomingFeeLabel => 'Fee to client';

  @override
  String get enpIncomingFeeValue => 'You set it in your quote';

  @override
  String get enpHomeAvailableForRequests => 'Available for new requests';

  @override
  String get enpHomeDoNotDisturb => 'Do not disturb';

  @override
  String enpHomePausedUntil(String time) {
    return 'Paused until $time';
  }

  @override
  String get enpHomeAvailabilityChange => 'Change';

  @override
  String get enpHomeRequestAlertsTitle => 'Request alerts';

  @override
  String get enpHomeRequestAlertsBody =>
      'Choose when new client uploads pop up. Your sessions and messages are not affected.';

  @override
  String get enpHomeAvailOptionAvailable => 'Available';

  @override
  String get enpHomeAvailOptionAvailableSub =>
      'Pop up new requests on Home and Appointments';

  @override
  String get enpHomeAvailOptionDnd => 'Do not disturb';

  @override
  String get enpHomeAvailOptionDndSub =>
      'No pop-ups. Requests still appear in Documents';

  @override
  String get enpHomeAvailOptionPause => 'Pause for 1 hour';

  @override
  String enpHomeAvailOptionPauseSub(String time) {
    return 'Back to Available at $time';
  }

  @override
  String get enpHomeAlertStyle => 'Alert style';

  @override
  String get enpHomeAlertSound => 'Sound';

  @override
  String get enpHomeAlertVibrate => 'Vibrate';

  @override
  String get enpHomeAvailabilitySave => 'Save';

  @override
  String get enpHomeReadyDetail => 'Commission, ID and liveness all set';

  @override
  String get enpHomeOverview => 'Overview';

  @override
  String enpHomePendingScSync(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count entries pending SC sync',
      one: '1 entry pending SC sync',
    );
    return '$_temp0';
  }

  @override
  String get enpHomeSync => 'Sync';

  @override
  String get enpHomeViewActivityStats => 'View activity & stats';

  @override
  String get enpHomeViewActivityStatsSub =>
      'Charts, earnings and document types';

  @override
  String get enpStatsTitle => 'Activity & stats';

  @override
  String get enpWhatsNewTitle => 'What\'s new';

  @override
  String enpWhatsNewReleaseLabel(String date) {
    return 'Release · $date';
  }

  @override
  String get enpWhatsNewTakeALook => 'Take a look';

  @override
  String get enpWhatsNewOpenFailed => 'Could not open that link.';

  @override
  String get enpWhatsNewEmptyHint => 'No release notes yet.';

  @override
  String get enpBookTourNextMoreActions => 'Next: More actions';

  @override
  String enpBookTourPartLabel(int part, int current, int total) {
    return 'Part $part · $current of $total';
  }

  @override
  String get enpBookEmptyHint =>
      'Acts appear here when you finish a notarisation.';

  @override
  String get enpBookEmptyFilteredHint => 'Try another search or clear filters.';

  @override
  String get enpIenGuideTitle => 'In-person session guide';

  @override
  String get enpIenGuideBody =>
      '1. Complete eDST, liveness and signing location before you start.\n\n2. Open each document and follow the seven steps in order.\n\n3. Place signature fields, prepare the session, confirm location, then sign and seal.\n\n4. When every document is done, a Notarial Book entry is created.';

  @override
  String get enpIenEmptyHint =>
      'Open this session again once the client documents are ready.';

  @override
  String enpIenSummaryClientIen(String name) {
    return '$name · IEN';
  }

  @override
  String enpIenBeforeDone(int done, int total) {
    return 'Before you start · $done of $total done';
  }

  @override
  String get enpBillEmptyHint =>
      'Billing accounts appear after a company is linked to your practice.';

  @override
  String get enpRecEmptyHint => 'Recordings appear after video sessions.';

  @override
  String get enpChatNewMessageTooltip => 'New message';

  @override
  String get enpPagesMarkAllRead => 'Mark all read';

  @override
  String get enpPagesAlertsNewRequests => 'Alerts for new requests';

  @override
  String get enpPagesAlertsNewRequestsSubtitle =>
      'Available, pause, or sounds for incoming requests';

  @override
  String get enpApptsCounts => 'Counts';

  @override
  String get enpApptsCountsTitle => 'Appointment counts';

  @override
  String get enpApptsLoadFailed =>
      'Couldn\'t load appointments. Check your connection.';

  @override
  String get enpDetailCopyReference => 'Copy reference';

  @override
  String get enpDetailReferenceCopied => 'Reference copied';

  @override
  String get enpDetailDocumentsSection => 'Documents';

  @override
  String get enpDetailSignersSection => 'Signers & progress';

  @override
  String get enpDetailPaymentSection => 'Payment';

  @override
  String get enpDetailEdstSection => 'eDST receipt';

  @override
  String get enpDetailRecordingSection => 'Recording';

  @override
  String get enpDetailSchedulesSection => 'Signer schedules';

  @override
  String get enpDetailSessionEnded => 'Session ended';

  @override
  String get enpQuoteFeesSection => 'Fees';

  @override
  String get enpQuoteTotalToClient => 'Total to client';

  @override
  String get enpQuoteQreditsUsed => 'Qredits used';

  @override
  String get enpQuoteSignersPaymentSection => 'Signers & payment';

  @override
  String get enpCreateUploadForClient => 'Upload for client';

  @override
  String get enpSharedCouldntLoad => 'Couldn\'t load. Check your connection.';

  @override
  String get enpQuoteNotarialFeeLabel => 'Notarial fee';

  @override
  String enpQuoteWindowBanner(String time) {
    return 'Send within 30 min of approving (by $time), or the upload returns to the pool.';
  }

  @override
  String enpDetailRefLabel(String ref) {
    return 'Ref. $ref';
  }

  @override
  String get enpDetailEdstNotIssued =>
      'Not yet issued. Issued after the session.';

  @override
  String get enpDetailScheduleLabel => 'Schedule';

  @override
  String get enpDetailModeDurationLabel => 'Mode · duration';

  @override
  String get enpDetailQuotedTotalLabel => 'Quoted total';

  @override
  String enpDetailPaidOn(String when) {
    return 'paid $when';
  }

  @override
  String get enpInviteUpload => 'Upload';

  @override
  String get sessionModeBookingWith => 'Booking with';

  @override
  String get enpInviteCancelTitle => 'Cancel this upload?';

  @override
  String enpInviteCancelMessage(String name) {
    return '$name will be removed. You\'ll need to scan their QR code again to send them documents.';
  }

  @override
  String get enpInviteKeepGoing => 'Keep going';

  @override
  String get enpInviteCancelUpload => 'Cancel upload';

  @override
  String get scanUploadFromGallery => 'Upload from gallery';

  @override
  String get scanGalleryNoQr => 'No QR code found in this image.';

  @override
  String get authLoginHeroLineOne => 'Sign in to get your';

  @override
  String get authLoginHeroLineTwo => 'documents notarized';

  @override
  String get authLoginHeroHighlight => 'documents';

  @override
  String get authLoginTitle => 'Login';

  @override
  String get authNoAccountPrompt => 'Don\'t have an account?';

  @override
  String get authSignUpLink => 'Sign up';

  @override
  String get authEmailHint => 'Email address';

  @override
  String get authPasswordHint => 'Password';

  @override
  String get authRememberMe => 'Remember me';

  @override
  String get authForgotPassword => 'Forgot password?';

  @override
  String get authLoginAction => 'Login';

  @override
  String get authOrContinueWith => 'Or continue with';

  @override
  String get authContinueWithGoogle => 'Continue with Google';

  @override
  String get authSignUpHeroLineOne => 'Create your';

  @override
  String get authSignUpHeroLineTwo => 'account';

  @override
  String get authSignUpHeroHighlight => 'account';

  @override
  String get authSignUpTitle => 'Sign up';

  @override
  String get authHaveAccountPrompt => 'Already have an account?';

  @override
  String get authLoginLink => 'Login';

  @override
  String get authFirstNameHint => 'First name';

  @override
  String get authMiddleNameHint => 'Middle name';

  @override
  String get authLastNameHint => 'Last name';

  @override
  String get authConfirmPasswordHint => 'Confirm password';

  @override
  String get authTermsPrefix => 'I agree to the';

  @override
  String get authTermsLink => 'Terms';

  @override
  String get authTermsJoiner => 'and';

  @override
  String get authPrivacyLink => 'Privacy Policy';

  @override
  String get authCreateAccountAction => 'Create account';

  @override
  String get authFirstNameRequired => 'First name is required';

  @override
  String get authLastNameRequired => 'Last name is required';

  @override
  String get authEmailRequired => 'Email is required';

  @override
  String get authPasswordRequired => 'Password is required';

  @override
  String get authConfirmPasswordRequired => 'Confirm your password';

  @override
  String get authEmailInvalid => 'Enter a valid email address';

  @override
  String authPasswordMinLength(int count) {
    return 'Use at least $count characters';
  }

  @override
  String get authPasswordAddLowercase => 'Add a lowercase letter';

  @override
  String get authPasswordAddUppercase => 'Add an uppercase letter';

  @override
  String get authPasswordAddNumber => 'Add a number';

  @override
  String get authPasswordAddSpecial => 'Add a special character';

  @override
  String get authPasswordsDontMatch => 'Passwords don\'t match';

  @override
  String get authTermsRequiredAnnouncement =>
      'Agree to the Terms and Privacy Policy to continue';

  @override
  String get authSignOutTitle => 'Sign out of Notario?';

  @override
  String get authSignOutMessage =>
      'You\'ll need to log in again to see your requests.';

  @override
  String get authStaySignedIn => 'Stay signed in';

  @override
  String get authSignOutAction => 'Sign out';

  @override
  String get documentDetailsNotSignerCardTitle =>
      'I\'m not a signer of this document';

  @override
  String get documentDetailsNotSignerCardHelper =>
      'Select this if you are not one of the signers.';

  @override
  String get documentDetailsNotSignerInfoTooltip => 'About not being a signer';

  @override
  String get uploadLeaveTitle => 'Leave upload?';

  @override
  String uploadLeaveMessage(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Your uploaded documents will be removed if you leave.',
      one: 'Your uploaded document will be removed if you leave.',
    );
    return '$_temp0';
  }

  @override
  String get uploadLeaveKeep => 'Keep uploading';

  @override
  String get uploadLeaveRemove => 'Remove & leave';

  @override
  String get reqCancelPoolTitle => 'Cancel this request?';

  @override
  String get reqCancelPoolMessage =>
      'You can cancel it for the current notary and let other notaries review it, or cancel it completely.';

  @override
  String get reqCancelKeepRequest => 'Keep request';

  @override
  String get reqCancelForCurrentEnp => 'Cancel for current ENP';

  @override
  String get reqCancelCompletely => 'Cancel completely';

  @override
  String get reqCancelRequest => 'Cancel request';

  @override
  String get reqCancelReturnedToPool =>
      'Cancelled for the current notary. Your request is waiting for another notary.';

  @override
  String get requestsHistory => 'History';

  @override
  String get requestsHistorySearchHint => 'Search history';

  @override
  String get requestsHistoryAll => 'All';

  @override
  String get requestsHistoryEmpty => 'No finished requests yet.';
}

/// The translations for English (`en_XA`).
class AppL10nEnXa extends AppL10nEn {
  AppL10nEnXa() : super('en_XA');

  @override
  String get appTitle => '«ÑôţářîôPĤ ng ang»';

  @override
  String get appTagline => '«Ÿôûř éļéçţřôñîç ñôţářîžáţîôñ ğûîðé ng ang mga sa»';

  @override
  String get commonContinue => '«Çôñţîñûé ng ang»';

  @override
  String get commonRefresh => '«Řéfřéšĥ ng»';

  @override
  String get commonCancel => '«Çáñçéļ ng»';

  @override
  String get commonBack => '«Báçķ ng»';

  @override
  String commonStepOf(int current, int total) {
    return '«Šţép $current ôf $total ng ang»';
  }

  @override
  String routeNotFound(String location) {
    return '«Páğé ñôţ fôûñð: $location ng ang»';
  }

  @override
  String get onbWelcomeHeadline =>
      '«Ğéţ Ÿôûř Ðôçûméñţ Ñôţářîžéð Ôñļîñé. ng ang mga sa»';

  @override
  String get onbWelcomeBody =>
      '«Çôññéçţ ŵîţĥ á Šûpřémé Çôûřţ–áççřéðîţéð Éļéçţřôñîç Ñôţářÿ Pûbļîç (ÉÑP) ţĥřôûğĥ šéçûřé ôñļîñé ôř îñ-péřšôñ éļéçţřôñîç ñôţářîžáţîôñ, áñÿŵĥéřé îñ ţĥé Pĥîļîppîñéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbStepUploadTitle => '«Ûpļôáð ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get onbStepVerifyTitle => '«Véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbStepNotaryTitle => '«Mééţ ŵîţĥ ÿôûř ñôţářÿ ng ang mga»';

  @override
  String get onbStepReceiveTitle => '«Řéçéîvé ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get onbWelcomeAction => '«Ğéţ šţářţéð ng ang»';

  @override
  String get onbHowItWorksHeadline =>
      '«Ĥôŵ ôñļîñé ñôţářîžáţîôñ ŵôřķš ng ang mga sa»';

  @override
  String get onbHowItWorksBody =>
      '«Á šîmpļé 4-šţép přôçéšš ţô çômpļéţé ÿôûř ñôţářîžáţîôñ šéçûřéļÿ, ŵĥéřévéř ÿôû ářé îñ ţĥé Pĥîļîppîñéš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get onbHowStepUploadLine =>
      '«Çĥôôšé á PÐF, á Ŵôřð ðôçûméñţ ôř á pĥôţô. ng ang mga sa ay»';

  @override
  String get onbHowStepVerifyLine => '«Á qûîçķ ÎÐ áñð fáçé çĥéçķ. ng ang mga»';

  @override
  String get onbHowStepNotaryLine =>
      '«Ĵôîñ áţ ÿôûř šçĥéðûļéð ţîmé. ng ang mga sa»';

  @override
  String get onbHowStepReceiveLine => '«Ðôŵñļôáð îţ šáféļÿ ôñļîñé. ng ang mga»';

  @override
  String get onbHowItWorksContinue => '«Çôñţîñûé ng ang»';

  @override
  String get onbHowItWorksTitle =>
      '«Ļéţ\'š máķé ñôţářîžáţîôñ šîmpļé. ng ang mga sa»';

  @override
  String get onbHowItWorksSubtitle =>
      '«Ñôţářîžé ÿôûř ðôçûméñţš ôñļîñé îñ ĵûšţ á féŵ šîmpļé šţépš. ng ang mga sa ay at ito»';

  @override
  String get onbHowItWorksStepUpload => '«Ûpļôáð ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get onbHowItWorksStepVerify => '«Véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbHowItWorksStepMeet => '«Mééţ ŵîţĥ á ñôţářÿ ng ang mga»';

  @override
  String get onbHowItWorksStepReceive =>
      '«Řéçéîvé ÿôûř ñôţářîžéð ðôçûméñţ ng ang mga sa»';

  @override
  String get onbIntentTitle =>
      '«Ŵĥáţ ŵôûļð ÿôû ļîķé ţô ðô ţôðáÿ? ng ang mga sa»';

  @override
  String get onbIntentSubtitle =>
      '«Ţĥîš ĥéļpš ûš péřšôñáļîžé ÿôûř éxpéřîéñçé. ng ang mga sa ay»';

  @override
  String get onbIntentNotarize => '«Ñôţářîžé á ðôçûméñţ ng ang mga»';

  @override
  String get onbIntentSign => '«Šîğñ á ðôçûméñţ ng ang»';

  @override
  String get onbIntentInvited => '«Î ŵáš îñvîţéð ţô šîğñ ng ang mga»';

  @override
  String get onbIntentExploring => '«Î\'m ĵûšţ éxpļôřîñğ ng ang mga»';

  @override
  String get onbNameTitle => '«Ŵĥáţ\'š ÿôûř ñámé? ng ang»';

  @override
  String get onbNameSubtitle => '«Ļéţ\'š šţářţ ŵîţĥ ţĥé bášîçš. ng ang mga sa»';

  @override
  String get onbNameFirstLabel => '«Fîřšţ ñámé ng ang»';

  @override
  String get onbNameFirstHint => '«Éñţéř ÿôûř fîřšţ ñámé ng ang mga»';

  @override
  String get onbNameLastLabel => '«Ļášţ ñámé ng ang»';

  @override
  String get onbNameLastHint => '«Éñţéř ÿôûř ļášţ ñámé ng ang mga»';

  @override
  String get onbEmailTitle => '«Ŵĥáţ\'š ÿôûř émáîļ? ng ang mga»';

  @override
  String get onbEmailSubtitle =>
      '«Ŵé\'ļļ ûšé ÿôûř émáîļ ţô šéçûřé ÿôûř áççôûñţ áñð šéñð împôřţáñţ ûpðáţéš. ng ang mga sa ay at ito para»';

  @override
  String get onbPasswordLabel => '«Çřéáţé á páššŵôřð ng ang»';

  @override
  String get onbPasswordHint =>
      '«Ļéţţéřš, á ñûmbéř áñð á šÿmbôļ ng ang mga sa»';

  @override
  String get onbPasswordRequired => '«Pļéášé çĥôôšé á páššŵôřð. ng ang mga»';

  @override
  String get onbPasswordRulesUnmet =>
      '«Ţĥáţ páššŵôřð ðôéš ñôţ mééţ évéřÿ řûļé ÿéţ. Ţĥé ļîšţ béļôŵ šĥôŵš ŵĥáţ îš šţîļļ ñééðéð. ng ang mga sa ay at ito para ng ang»';

  @override
  String onbPasswordTooLong(int count) {
    return '«Ţĥáţ páššŵôřð îš ţôô ļôñğ. Îţ çáñ bé áţ môšţ $count çĥářáçţéřš. ng ang mga sa ay at ito»';
  }

  @override
  String get onbPasswordShow => '«Šĥôŵ páššŵôřð ng ang»';

  @override
  String get onbPasswordHide => '«Ĥîðé páššŵôřð ng ang»';

  @override
  String get onbEmailLabel => '«Émáîļ áððřéšš ng ang»';

  @override
  String get onbEmailHint => '«Éñţéř ÿôûř émáîļ áððřéšš ng ang mga»';

  @override
  String get onbVerifyEmailTitle => '«Ļéţ\'š véřîfÿ ÿôûř émáîļ ng ang mga»';

  @override
  String onbVerifyEmailSentTo(String email) {
    return '«Ŵé šéñţ á véřîfîçáţîôñ ļîñķ ţô $email ng ang mga sa»';
  }

  @override
  String get onbVerifyEmailInstruction =>
      '«Ôpéñ ÿôûř émáîļ áñð ţáp Véřîfÿ mÿ émáîļ ţô çôñţîñûé. ng ang mga sa ay at ito»';

  @override
  String get onbVerifyEmailOpenAction => '«Ôpéñ Émáîļ ng ang»';

  @override
  String get onbVerifyEmailNotReceived =>
      '«Ðîðñ\'ţ řéçéîvé ţĥé émáîļ? ng ang mga»';

  @override
  String get onbVerifyEmailResend => '«Řéšéñð émáîļ ng ang»';

  @override
  String get onbVerifyEmailChange => '«Çĥáñğé émáîļ ng ang»';

  @override
  String get onbConsentTitle => '«Ļéţ\'š véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbConsentExplanation =>
      '«Béçáûšé ñôţářîžáţîôñ îš á ļéğáļ přôçéšš, ŵé ñééð ţô çôñfîřm ţĥáţ ÿôû ářé řéáļļÿ ÿôû. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbConsentAssuranceSecure => '«Šéçûřé & přîváţé ng ang»';

  @override
  String get onbConsentAssuranceQuick => '«Qûîçķ & éášÿ ng ang»';

  @override
  String get onbConsentAssuranceCompliant => '«Ļéğáļļÿ çômpļîáñţ ng ang»';

  @override
  String get onbIdCaptureTitle => '«Çápţûřé ÿôûř ÎÐ ng ang»';

  @override
  String get onbIdCaptureInstruction =>
      '«Pļáçé ÿôûř ÎÐ îñšîðé ţĥé fřámé. ng ang mga sa»';

  @override
  String get onbIdCaptureTipCorners =>
      '«Máķé šûřé áļļ çôřñéřš ářé vîšîbļé ng ang mga sa»';

  @override
  String get onbIdCaptureTipGlare => '«Ávôîð ğļářé áñð šĥáðôŵš ng ang mga»';

  @override
  String get onbIdCaptureTipReadable =>
      '«Máķé šûřé ţéxţ îš řéáðábļé ng ang mga»';

  @override
  String get onbLivenessTitle =>
      '«Ğéţ řéáðÿ ţô véřîfÿ ÿôûř fáçé. ng ang mga sa»';

  @override
  String get onbLivenessSubtitle =>
      '«Ļôôķ áţ ţĥé çáméřá áñð fôļļôŵ ţĥé îñšţřûçţîôñš. ng ang mga sa ay at»';

  @override
  String get onbLivenessPromptTurnRight =>
      '«Ğřéáţ! Ñôŵ ţûřñ ÿôûř ĥéáð šļîğĥţļÿ ţô ţĥé řîğĥţ. ng ang mga sa ay at»';

  @override
  String get onbSuccessTitle => '«Ÿôû\'řé áļļ šéţ ng ang»';

  @override
  String get onbSuccessSubtitle =>
      '«Ÿôûř îðéñţîţÿ ĥáš bééñ šûççéššfûļļÿ véřîfîéð. ng ang mga sa ay at»';

  @override
  String get onbSuccessNextSteps =>
      '«Ÿôû çáñ ñôŵ šţářţ ñôţářîžîñğ ôř šîğñîñğ ðôçûméñţš ŵîţĥ ÑôţářîôPĤ. ng ang mga sa ay at ito para»';

  @override
  String get onbSuccessAction => '«Ğô ţô ÑôţářîôPĤ ng ang»';

  @override
  String get textSizeTitle => '«Ţéxţ šîžé ng ang»';

  @override
  String get textSizeDescription =>
      '«Çĥôôšé ţĥé šîžé ţĥáţ îš éášîéšţ fôř ÿôû ţô řéáð. Îţ áppļîéš évéřÿŵĥéřé îñ ţĥé ápp. ng ang mga sa ay at ito para ng ang»';

  @override
  String get textSizePreview =>
      '«Ÿôûř ñôţářîžéð ðôçûméñţ îš řéáðÿ ţô ðôŵñļôáð. ng ang mga sa ay at»';

  @override
  String get textSizeStepNormal => '«Ñôřmáļ ng»';

  @override
  String get textSizeStepLarge => '«Ļářğé ng»';

  @override
  String get textSizeStepLarger => '«Ļářğéř ng»';

  @override
  String get textSizeStepLargest => '«Ļářğéšţ ng»';

  @override
  String get textSizeStepMaximum => '«Bîğğéšţ ng»';

  @override
  String textSizeStepSemantics(
    String label,
    int percent,
    int index,
    int total,
  ) {
    return '«$label, $percent péřçéñţ, $index ôf $total ng ang»';
  }

  @override
  String get navHome => '«Ĥômé ng»';

  @override
  String get navDocuments => '«Řéqûéšţš ng ang»';

  @override
  String get navNotifications => '«Ñôţîfîçáţîôñš ng ang»';

  @override
  String navNotificationsUnread(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Ñôţîfîçáţîôñš, $count ûñřéáð',
      one: 'Ñôţîfîçáţîôñš, 1 ûñřéáð',
    );
    return '«$_temp0 ng ang mga sa ay at»';
  }

  @override
  String get navHelp => '«Ĥéļp ng»';

  @override
  String get supportTitle => '«Ñééð ĥéļp? ng ang»';

  @override
  String get supportSubtitle => '«Ŵé\'řé ĥéřé fôř ÿôû! ng ang mga»';

  @override
  String get supportBody =>
      '«Ôûř šûppôřţ ţéám îš řéáðÿ ţô áššîšţ ÿôû áţ áñÿ šţép ôf ţĥé ŵáÿ. ng ang mga sa ay at ito para»';

  @override
  String get supportChatTitle => '«Çĥáţ ŵîţĥ ûš ng ang»';

  @override
  String get supportChatSubtitle =>
      '«Ŵé ûšûáļļÿ řépļÿ ŵîţĥîñ mîñûţéš. ng ang mga sa»';

  @override
  String get supportCallTitle => '«Çáļļ ûš ng»';

  @override
  String supportCallNumber(String number) {
    return '$number';
  }

  @override
  String supportCallHours(String hours) {
    return '$hours';
  }

  @override
  String get supportOpenLabel => '«Ğéţ ĥéļp ng ang»';

  @override
  String get supportCloseLabel => '«Çļôšé ĥéļp ng ang»';

  @override
  String get supportCallUnavailable =>
      '«Ôûř pĥôñé ļîñé îšñ\'ţ šéţ ûp îñ ţĥîš véřšîôñ ÿéţ. Çĥáţ ŵîţĥ ûš îñšţéáð — ŵé\'řé ĥéřé fôř ÿôû. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get supportCallAndChatUnavailable =>
      '«Ôûř pĥôñé ļîñé îšñ\'ţ šéţ ûp îñ ţĥîš véřšîôñ ÿéţ. Ôñçé ÿôû\'řé šîğñéð îñ, ÿôû çáñ çĥáţ ŵîţĥ ôûř ţéám. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get supportCallbackTitle => '«Řéqûéšţ á çáļļ báçķ ng ang mga»';

  @override
  String get supportCallbackBody =>
      '«Ŵé\'řé çļôšéð řîğĥţ ñôŵ. Ļéávé ÿôûř ñûmbéř áñð ŵé\'ļļ çáļļ ÿôû ŵĥéñ ŵé ôpéñ. ng ang mga sa ay at ito para ng»';

  @override
  String get supportProactiveTitle =>
      '«Ĥávîñğ ţřôûbļé? Ļéţ ûš ĥéļp. ng ang mga sa»';

  @override
  String get supportProactiveDismiss =>
      '«Ñô ţĥáñķš, Î\'ļļ ķéép ţřÿîñğ ng ang mga»';

  @override
  String get supportOfflineNote =>
      '«Ÿôû\'řé ôffļîñé, bûţ ÿôû çáñ šţîļļ çáļļ ûš. ng ang mga sa ay»';

  @override
  String get securityNoticeTitle => '«Ÿôûř ðáţá îš šáfé ŵîţĥ ûš. ng ang mga»';

  @override
  String get securityNoticeBody =>
      '«Ŵé ûšé îñðûšţřÿ-šţáñðářð šéçûřîţÿ ţô přôţéçţ ÿôûř îñfôřmáţîôñ áñð ðôçûméñţš. ng ang mga sa ay at ito para ng»';

  @override
  String get securityNoticeAction => '«Ļéářñ môřé ábôûţ šéçûřîţÿ ng ang mga»';

  @override
  String get securityExplainerTitle => '«Ĥôŵ ŵé přôţéçţ ÿôûř ðáţá ng ang mga»';

  @override
  String get securityExplainerUnavailable =>
      '«Ţĥé fûļļ ðéţáîļš ářéñ\'ţ îñ ţĥîš véřšîôñ ôf ţĥé ápp ÿéţ. Îf ÿôû ĥávé á qûéšţîôñ ábôûţ ÿôûř ðáţá řîğĥţ ñôŵ, ŵé çáñ áñšŵéř îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String securityExplainerVersion(String version) {
    return '«Véřšîôñ $version ng ang»';
  }

  @override
  String get localeNameEnglish => '«Éñğļîšĥ ng»';

  @override
  String get shellOfflineTitle => '«Ñô çôññéçţîôñ řîğĥţ ñôŵ ng ang mga»';

  @override
  String get shellOfflineBody =>
      '«Ðôñ\'ţ ŵôřřÿ — ŵé šávéð ÿôûř ŵôřķ. ng ang mga sa»';

  @override
  String get shellRetryAction => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get shellDraftSafeTitle =>
      '«Évéřÿţĥîñğ ÿôû ţÿpéð îš šáfé. ng ang mga sa»';

  @override
  String get shellDraftSafeBody =>
      '«Ŵé\'ļļ pîçķ ûp řîğĥţ ŵĥéřé ÿôû ļéfţ ôff. ng ang mga sa ay»';

  @override
  String get shellConnectionRequiredTitle =>
      '«Ÿôû\'ļļ ñééð á çôññéçţîôñ fôř ţĥîš ng ang mga sa»';

  @override
  String get shellConnectionRequiredBody =>
      '«Ţĥîš šţép ñééðš ţô řéáçĥ ôûř šéřvîçé. Ŵé\'ļļ šţářţ îţ áš šôôñ áš ÿôû\'řé báçķ ôñļîñé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get shellLoadingLabel => '«Ĵûšţ á môméñţ ng ang»';

  @override
  String get shellLoadingBody =>
      '«Ŵé\'řé ğéţţîñğ ţĥîš řéáðÿ fôř ÿôû. ng ang mga sa»';

  @override
  String shellSupportCode(String code) {
    return '«Šûppôřţ řéféřéñçé: $code ng ang mga»';
  }

  @override
  String get shellErrorOfflineTitle => '«Ţĥîš ñééðš á çôññéçţîôñ ng ang mga»';

  @override
  String get shellErrorOfflineBody =>
      '«Ţřÿ áğáîñ ôñçé ÿôû\'řé báçķ ôñļîñé. ng ang mga sa»';

  @override
  String get shellErrorTimeoutTitle =>
      '«Ţĥáţ ţôôķ ļôñğéř ţĥáñ éxpéçţéð ng ang mga sa»';

  @override
  String get shellErrorTimeoutBody =>
      '«Ţĥé çôññéçţîôñ îš šļôŵ áţ ţĥé môméñţ. Ţřÿîñğ áğáîñ ûšûáļļÿ ŵôřķš. ng ang mga sa ay at ito para»';

  @override
  String get shellErrorServerTitle =>
      '«Šôméţĥîñğ ŵéñţ ŵřôñğ ôñ ôûř šîðé ng ang mga sa»';

  @override
  String get shellErrorServerBody =>
      '«Ţĥîš îšñ\'ţ áñÿţĥîñğ ÿôû ðîð. Pļéášé ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito»';

  @override
  String get shellErrorSessionTitle => '«Pļéášé šîğñ îñ áğáîñ ng ang mga»';

  @override
  String get shellErrorSessionBody =>
      '«Fôř ÿôûř šéçûřîţÿ, ŵé šîğñéð ÿôû ôûţ áfţéř á ŵĥîļé áŵáÿ. Ÿôûř přôğřéšš îš šávéð. ng ang mga sa ay at ito para ng»';

  @override
  String get shellErrorForbiddenTitle =>
      '«Ţĥîš îšñ\'ţ áváîļábļé ţô ÿôû ng ang mga»';

  @override
  String get shellErrorForbiddenBody =>
      '«Ÿôûř áççôûñţ ðôéšñ\'ţ ĥávé áççéšš ţô ţĥîš. Ôûř ţéám çáñ ţéļļ ÿôû ŵĥÿ. ng ang mga sa ay at ito para»';

  @override
  String get shellErrorNotFoundTitle => '«Ŵé çôûļðñ\'ţ fîñð ţĥáţ ng ang mga»';

  @override
  String get shellErrorNotFoundBody =>
      '«Îţ máÿ ĥávé bééñ môvéð ôř řémôvéð. Ğôîñğ báçķ šĥôûļð ĥéļp. ng ang mga sa ay at ito»';

  @override
  String get shellErrorConflictTitle =>
      '«Ţĥîš ļôôķš ļîķé îţ áļřéáðÿ ŵéñţ ţĥřôûğĥ ng ang mga sa ay»';

  @override
  String get shellErrorConflictBody =>
      '«Ŵé ðîðñ\'ţ šéñð îţ ţŵîçé. Pļéášé çĥéçķ béfôřé ţřÿîñğ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get shellErrorValidationTitle =>
      '«Šômé ðéţáîļš ñééð áñôţĥéř ļôôķ ng ang mga sa»';

  @override
  String get shellErrorValidationBody =>
      '«Ŵé\'vé mářķéð ţĥé ôñéš ţô çĥéçķ. ng ang mga sa»';

  @override
  String get shellErrorUnknownTitle =>
      '«Šôméţĥîñğ ûñéxpéçţéð ĥáppéñéð ng ang mga sa»';

  @override
  String get shellErrorNotReadyTitle =>
      '«Ţĥîš îšñ\'ţ řéáðÿ ĵûšţ ÿéţ ng ang mga»';

  @override
  String get shellErrorNotReadyBody =>
      '«Îţ\'š šţîļļ béîñğ přépářéð. Ţřÿ áğáîñ îñ á féŵ môméñţš. ng ang mga sa ay at ito»';

  @override
  String get shellErrorUnknownBody =>
      '«Ŵé\'řé ñôţ šûřé ŵĥáţ ŵéñţ ŵřôñğ. Ôûř ţéám çáñ ĥéļp ÿôû fřôm ĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get shellTimeoutWarningTitle => '«Ðô ÿôû ñééð môřé ţîmé? ng ang mga»';

  @override
  String get shellTimeoutWarningBody =>
      '«Ŵé\'ļļ çļôšé ţĥîš šĥôřţļÿ ţô ķéép ÿôûř ðéţáîļš šéçûřé. Évéřÿţĥîñğ ÿôû\'vé éñţéřéð îš šávéð éîţĥéř ŵáÿ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get shellTimeoutExtendAction => '«Î ñééð môřé ţîmé ng ang»';

  @override
  String get shellTimeoutContinueAction => '«Î\'m šţîļļ ĥéřé ng ang»';

  @override
  String get shellTimeoutExpiredTitle =>
      '«Ŵé çļôšéð ţĥîš ţô ķéép îţ šéçûřé ng ang mga sa»';

  @override
  String get shellTimeoutExpiredBody =>
      '«Évéřÿţĥîñğ ÿôû éñţéřéð îš šţîļļ ĥéřé. Pîçķ ûp ŵĥéřé ÿôû ļéfţ ôff. ng ang mga sa ay at ito para»';

  @override
  String get shellOfflineIndicatorSemantics =>
      '«Ÿôû ářé ôffļîñé. Ÿôûř ŵôřķ îš šávéð. ng ang mga sa ay»';

  @override
  String get onbHaveAccountPrompt => '«Áļřéáðÿ ĥávé áñ áççôûñţ? ng ang mga»';

  @override
  String get onbWelcomeSignInAction => '«Šîğñ îñ ng»';

  @override
  String get onbStepWelcome => '«Ŵéļçômé ng»';

  @override
  String get onbHowItWorksIntro =>
      '«Á féŵ qûîçķ šţépš áñð ÿôû\'řé ôñ ÿôûř ŵáÿ. ng ang mga sa ay»';

  @override
  String get onbHowStepUploadTitle => '«Ûpļôáð ng»';

  @override
  String get onbHowStepUploadDetail => '«ÿôûř ðôçûméñţ ng ang»';

  @override
  String get onbHowStepVerifyTitle => '«Véřîfÿ ng»';

  @override
  String get onbHowStepVerifyDetail => '«ÿôûř îðéñţîţÿ ng ang»';

  @override
  String get onbHowStepNotaryTitle => '«Mééţ ŵîţĥ ng ang»';

  @override
  String get onbHowStepNotaryDetail => '«á ñôţářÿ ng ang»';

  @override
  String get onbHowStepReceiveTitle => '«Řéçéîvé ÿôûř ng ang»';

  @override
  String get onbHowStepReceiveDetail => '«ñôţářîžéð ðôçûméñţ ng ang mga»';

  @override
  String get onbHowItWorksStepsLabel =>
      '«Ĥôŵ ñôţářîžîñğ ŵôřķš, îñ fôûř šţépš ng ang mga sa»';

  @override
  String get onbContinueAction => '«Çôñţîñûé ng ang»';

  @override
  String get onbHowItWorksAction => '«Ğéţ šţářţéð ng ang»';

  @override
  String get onbStepHowItWorks => '«Ĥôŵ îţ ŵôřķš ng ang»';

  @override
  String get onbChooseOptionTitle =>
      '«Ŵĥáţ ŵôûļð ÿôû ļîķé ţô ðô ţôðáÿ? ng ang mga sa»';

  @override
  String get onbChooseOptionHeadline => '«Çĥôôšé áñ ôpţîôñ. ng ang»';

  @override
  String get onbChooseOptionBody =>
      '«Ţéļļ ûš ŵĥáţ ÿôû ñééð ţôðáÿ šô ŵé çáñ ğûîðé ÿôû ţô ţĥé řîğĥţ ñéxţ šţép. ng ang mga sa ay at ito para»';

  @override
  String get onbIntentNotarizeDetail =>
      '«Šţářţ á ñéŵ ôñļîñé ñôţářîžáţîôñ řéqûéšţ. ng ang mga sa ay»';

  @override
  String get onbIntentSignDetail =>
      '«Šîğñ á ðôçûméñţ ţĥáţ îš řéáðÿ fôř ÿôû. ng ang mga sa ay»';

  @override
  String get onbIntentInvitedDetail =>
      '«Ôpéñ á šîğñîñğ îñvîţáţîôñ šéñţ ţô ÿôû. ng ang mga sa ay»';

  @override
  String get onbIntentExploreDetail =>
      '«Ļôôķ ářôûñð fîřšţ. Ñô ÎÐ ñééðéð ÿéţ. ng ang mga sa ay»';

  @override
  String get onbChooseOptionContinue => '«Çôñţîñûé ng ang»';

  @override
  String get onbChooseOptionNoChoiceYet =>
      '«Çĥôôšé áñ ôpţîôñ ábôvé ţô çôñţîñûé. ng ang mga sa»';

  @override
  String get onbChooseOptionIntro =>
      '«Ţĥîš ĥéļpš ûš péřšôñáļîžé ÿôûř éxpéřîéñçé. ng ang mga sa ay»';

  @override
  String get onbIntentExplore => '«Î\'m ĵûšţ éxpļôřîñğ ng ang mga»';

  @override
  String get onbChooseOptionListLabel =>
      '«Ŵĥáţ ŵôûļð ÿôû ļîķé ţô ðô? Ţĥřéé ôpţîôñš ng ang mga sa ay»';

  @override
  String onbIntentSelected(String option) {
    return '«$option šéļéçţéð ng ang»';
  }

  @override
  String get onbStepChooseOption => '«Çĥôôšé áñ ôpţîôñ ng ang»';

  @override
  String get onbUseGoogleAction => '«Šîğñ îñ ŵîţĥ Ğôôğļé ng ang mga»';

  @override
  String get onbUseGoogleHint =>
      '«Ŵé\'ļļ ûšé ÿôûř Ğôôğļé ñámé áñð émáîļ, šô ÿôû çáñ šķîp ţĥéšé šţépš. ng ang mga sa ay at ito para»';

  @override
  String get onbYourNameTitle => '«Ŵĥáţ\'š ÿôûř ñámé? ng ang»';

  @override
  String get onbCreateAccountEyebrow => '«Çřéáţé ÿôûř áççôûñţ ng ang mga»';

  @override
  String get onbYourNameHeadline => '«Ÿôûř ñámé. ng ang»';

  @override
  String get onbYourNameBody =>
      '«Ŵé\'ļļ ûšé ÿôûř ñámé fôř ÿôûř ÑôţářîôPĤ áççôûñţ áñð ţô péřšôñáļîžé ÿôûř éxpéřîéñçé. ng ang mga sa ay at ito para ng ang»';

  @override
  String onbAccountPhase(int current, int total) {
    return '«Šţép $current ôf $total ng ang»';
  }

  @override
  String onbAccountPhaseSpoken(int current, int total) {
    return '«Šţép $current ôf $total, çřéáţîñğ ÿôûř áççôûñţ ng ang mga sa»';
  }

  @override
  String reqStepSpoken(int current, int total, String name) {
    return '«Šţép $current ôf $total, $name ng ang»';
  }

  @override
  String get onbYourNameReady => '«Řéqûîřéð fîéļðš çômpļéţéð ng ang mga»';

  @override
  String get onbYourNameIntro =>
      '«Ļéţ\'š šţářţ ŵîţĥ ţĥé bášîçš. ng ang mga sa»';

  @override
  String get onbFirstNameLabel => '«Fîřšţ ñámé ng ang»';

  @override
  String get onbFirstNameHint => '«Éñţéř ÿôûř fîřšţ ñámé ng ang mga»';

  @override
  String get onbMiddleNameLabel => '«Mîððļé ñámé (ôpţîôñáļ) ng ang mga»';

  @override
  String get onbMiddleNameHint => '«é.ğ. Šáñţôš ng ang»';

  @override
  String get onbLastNameLabel => '«Ļášţ ñámé ng ang»';

  @override
  String get onbLastNameHint => '«Éñţéř ÿôûř ļášţ ñámé ng ang mga»';

  @override
  String get onbNameLegalNote =>
      '«Ûšé ţĥé ñámé éxáçţļÿ áš îţ áppéářš ôñ ÿôûř ğôvéřñméñţ-îššûéð ÎÐ. Îţ ŵîļļ áppéář ôñ ÿôûř ñôţářîáļ řéçôřð. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get onbNameErrorEmptyFirst =>
      '«Pļéášé éñţéř ÿôûř fîřšţ ñámé. Ŵé ñééð îţ ţô máţçĥ ÿôûř ÎÐ ļáţéř. ng ang mga sa ay at ito para»';

  @override
  String get onbNameErrorEmptyLast =>
      '«Pļéášé éñţéř ÿôûř ļášţ ñámé. Ŵé ñééð îţ ţô máţçĥ ÿôûř ÎÐ ļáţéř. ng ang mga sa ay at ito para»';

  @override
  String get onbNameErrorCharacters =>
      '«Ñáméš çáñ ûšé ļéţţéřš, špáçéš, ĥÿpĥéñš áñð ápôšţřôpĥéš. Pļéášé řémôvé áñÿţĥîñğ éļšé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbNameErrorTooLong =>
      '«Ţĥáţ ñámé îš ļôñğéř ţĥáñ ŵé çáñ šţôřé. Pļéášé šĥôřţéñ îţ. ng ang mga sa ay at ito»';

  @override
  String get onbStepYourName => '«Ÿôûř ñámé ng ang»';

  @override
  String get onbYourEmailTitle => '«Ŵĥáţ\'š ÿôûř émáîļ? ng ang mga»';

  @override
  String get onbYourEmailHeadline => '«Ÿôûř émáîļ. ng ang»';

  @override
  String get onbYourEmailBody =>
      '«Ŵé\'ļļ ûšé ÿôûř émáîļ fôř áççôûñţ áççéšš áñð împôřţáñţ ûpðáţéš. Çřéáţé á šéçûřé páššŵôřð ţô ķéép ÿôûř áççôûñţ šáfé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get onbConfirmPasswordLabel => '«Çôñfîřm páššŵôřð ng ang»';

  @override
  String get onbConfirmPasswordHint => '«Ţÿpé ÿôûř páššŵôřð áğáîñ ng ang mga»';

  @override
  String get onbPasswordMismatch =>
      '«Ţĥôšé ţŵô páššŵôřðš ářé ðîfféřéñţ. Pļéášé çĥéçķ bôţĥ. ng ang mga sa ay at ito»';

  @override
  String onbPasswordRuleMetSpoken(String rule) {
    return '«Ðôñé: $rule ng»';
  }

  @override
  String onbPasswordRuleUnmetSpoken(String rule) {
    return '«Šţîļļ ñééðéð: $rule ng ang»';
  }

  @override
  String get onbPasswordRulesTitle => '«Ÿôûř páššŵôřð mûšţ ĥávé: ng ang mga»';

  @override
  String onbPasswordRuleLength(int count) {
    return '«Áţ ļéášţ $count çĥářáçţéřš ng ang mga»';
  }

  @override
  String get onbPasswordRuleNumber => '«Áţ ļéášţ ôñé ñûmbéř ng ang mga»';

  @override
  String get onbPasswordRuleSymbol =>
      '«Áţ ļéášţ ôñé šÿmbôļ (é.ğ. ! @ # \$) ng ang mga sa»';

  @override
  String get onbPasswordRuleUppercase => '«Ôñé ûppéřçášé ļéţţéř ng ang mga»';

  @override
  String get onbPasswordRuleLowercase => '«Ôñé ļôŵéřçášé ļéţţéř ng ang mga»';

  @override
  String get onbPasswordRuleMatch => '«Ţĥé šámé îñ bôţĥ bôxéš ng ang mga»';

  @override
  String get onbAccountValidTitle =>
      '«Ÿôûř áççôûñţ ðéţáîļš ářé váļîð! ng ang mga sa»';

  @override
  String get onbAccountValidBody => '«Ÿôû\'řé áļļ šéţ ţô çôñţîñûé. ng ang mga»';

  @override
  String get onbYourEmailIntro =>
      '«Ŵé\'ļļ ûšé ÿôûř émáîļ ţô šéçûřé ÿôûř áççôûñţ áñð šéñð împôřţáñţ ûpðáţéš. ng ang mga sa ay at ito para»';

  @override
  String get onbEmailErrorEmpty =>
      '«Pļéášé éñţéř ÿôûř émáîļ áððřéšš. Ŵé\'ļļ šéñð ÿôûř véřîfîçáţîôñ méššáğé ţĥéřé. ng ang mga sa ay at ito para ng»';

  @override
  String get onbEmailErrorIncomplete =>
      '«Ţĥáţ émáîļ áððřéšš ðôéšñ\'ţ ļôôķ çômpļéţé. Îţ šĥôûļð ļôôķ ļîķé ĵûáñ@émáîļ.çôm. ng ang mga sa ay at ito para ng»';

  @override
  String get onbEmailAlreadyRegisteredTitle =>
      '«Ÿôû áļřéáðÿ ĥávé áñ áççôûñţ ng ang mga»';

  @override
  String get onbEmailAlreadyRegisteredBody =>
      '«Ţĥîš émáîļ îš áļřéáðÿ řéğîšţéřéð. Šîğñ îñ îñšţéáð áñð ŵé\'ļļ pîçķ ûp ŵĥéřé ÿôû ļéfţ ôff. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbEmailSignInInstead => '«Šîğñ îñ îñšţéáð ng ang»';

  @override
  String get onbStepYourEmail => '«Ÿôûř émáîļ ng ang»';

  @override
  String get onbVerifySentTo =>
      '«Ŵé šéñţ á véřîfîçáţîôñ çôðé ţô ng ang mga sa»';

  @override
  String get onbVerifyInstruction =>
      '«Ôpéñ ÿôûř émáîļ áñð éñţéř ţĥé 6-ðîğîţ çôðé ţô çôñţîñûé. ng ang mga sa ay at ito»';

  @override
  String get onbVerifySpamReminder =>
      '«Çáñ\'ţ fîñð îţ? Ĥávé á ļôôķ îñ ÿôûř špám ôř ĵûñķ fôļðéř. ng ang mga sa ay at ito»';

  @override
  String get onbVerifyCodeLabel => '«6-ðîğîţ çôðé ng ang»';

  @override
  String get onbVerifyCodeHint => '«Éñţéř ţĥé çôðé ng ang»';

  @override
  String get onbVerifyOpenEmail => '«Ôpéñ Émáîļ ng ang»';

  @override
  String get onbVerifySubmitCode => '«Véřîfÿ mÿ émáîļ ng ang»';

  @override
  String get onbVerifyNotReceived => '«Ðîðñ\'ţ řéçéîvé ţĥé émáîļ? ng ang mga»';

  @override
  String get onbVerifyResend => '«Řéšéñð émáîļ ng ang»';

  @override
  String onbVerifyResendWait(String countdown) {
    return '«Ÿôû çáñ ášķ fôř á ñéŵ çôðé îñ $countdown. ng ang mga sa»';
  }

  @override
  String onbVerifyResendIn(int seconds) {
    return '«Řéšéñð émáîļ îñ $secondsš ng ang»';
  }

  @override
  String get onbVerifyHeadline => '«Véřîfÿ ÿôûř émáîļ. ng ang mga»';

  @override
  String onbVerifySentToEmail(String email) {
    return '«Ŵé\'vé šéñţ á véřîfîçáţîôñ émáîļ ţô $email. ng ang mga sa ay»';
  }

  @override
  String get onbVerifyCodeInstruction =>
      '«Éñţéř ţĥé 6-ðîğîţ çôðé fřôm ţĥé émáîļ ţô çôñfîřm ÿôûř émáîļ áððřéšš. ng ang mga sa ay at ito para»';

  @override
  String get onbVerifyOpenAppTitle => '«Ôpéñ ÿôûř émáîļ ápp ng ang mga»';

  @override
  String get onbVerifyOpenAppDetail =>
      '«Ţáp Ôpéñ Émáîļ béļôŵ ţô fîñð ţĥé véřîfîçáţîôñ méššáğé. ng ang mga sa ay at ito»';

  @override
  String get onbVerifyContinue => '«Çôñţîñûé ng ang»';

  @override
  String get onbVerifyCodeIncomplete =>
      '«Éñţéř áļļ 6 ðîğîţš ţô çôñţîñûé. ng ang mga sa»';

  @override
  String get onbVerifyChangeEmail => '«Çĥáñğé émáîļ ng ang»';

  @override
  String get onbVerifyExpiredTitle => '«Ţĥáţ çôðé ĥáš éxpîřéð ng ang mga»';

  @override
  String get onbVerifyExpiredBody =>
      '«Çôðéš ļášţ á féŵ mîñûţéš fôř ÿôûř šéçûřîţÿ. Ŵé çáñ šéñð ÿôû á ñéŵ ôñé ñôŵ. ng ang mga sa ay at ito para ng»';

  @override
  String get onbVerifySendNewCode => '«Šéñð mé á ñéŵ çôðé ng ang mga»';

  @override
  String get onbVerifyCodeWrong =>
      '«Ţĥáţ çôðé ðîðñ\'ţ máţçĥ. Pļéášé çĥéçķ îţ áñð ţřÿ áğáîñ, ôř ášķ fôř á ñéŵ ôñé. ng ang mga sa ay at ito para ng»';

  @override
  String get onbVerifyCodeMalformed =>
      '«Ţĥé çôðé îš 6 ðîğîţš. Pļéášé éñţéř áļļ ôf ţĥém. ng ang mga sa ay at»';

  @override
  String get onbVerifyResendAnnouncement =>
      '«Á ñéŵ çôðé îš ôñ îţš ŵáÿ. ng ang mga»';

  @override
  String get onbStepVerifyEmail => '«Véřîfÿ émáîļ ng ang»';

  @override
  String get onbIdentityIntroTitle =>
      '«Ļéţ\'š véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbAssuranceSecure => '«Šéçûřé & přîváţé ng ang»';

  @override
  String get onbAssuranceQuick => '«Qûîçķ & éášÿ ng ang»';

  @override
  String get onbAssuranceCompliant => '«Ļéğáļļÿ çômpļîáñţ ng ang»';

  @override
  String get onbAssuranceListLabel => '«Ŵĥáţ ţĥîš méáñš fôř ÿôû ng ang mga»';

  @override
  String get onbIdentityEyebrow => '«Áļmôšţ ţĥéřé ng ang»';

  @override
  String get onbIdentityHeadline => '«Véřîfÿ ÿôûř îðéñţîţÿ. ng ang mga»';

  @override
  String get onbIdentityBody =>
      '«Îðéñţîţÿ véřîfîçáţîôñ ķéépš ÿôûř ñôţářîžáţîôñ šéçûřé áñð ļéğáļļÿ çômpļîáñţ. Îţ ĥéļpš ûš çôñfîřm ÿôû ářé ÿôû, přôţéçţš áğáîñšţ fřáûð, áñð mééţš řéğûļáţôřÿ řéqûîřéméñţš îñ ţĥé Pĥîļîppîñéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get onbAcceptedIdsSubtitle =>
      '«Ÿôû máÿ ûšé áñÿ ôf ţĥé fôļļôŵîñğ váļîð áñð ûñéxpîřéð ÎÐš: ng ang mga sa ay at ito»';

  @override
  String get onbProtectionHeading =>
      '«Ÿôûř îñfôřmáţîôñ îš přôţéçţéð ng ang mga sa»';

  @override
  String get onbProtectionEncryptedTitle => '«Šéçûřé & éñçřÿpţéð ng ang mga»';

  @override
  String get onbProtectionEncryptedDetail =>
      '«Ÿôûř ðáţá îš přôţéçţéð ŵîţĥ îñðûšţřÿ-šţáñðářð éñçřÿpţîôñ áñð šţôřéð šéçûřéļÿ. ng ang mga sa ay at ito para ng»';

  @override
  String get onbProtectionPurposeTitle =>
      '«Ûšéð ôñļÿ fôř véřîfîçáţîôñ ng ang mga»';

  @override
  String get onbProtectionPurposeDetail =>
      '«Ÿôûř îñfôřmáţîôñ îš ûšéð šôļéļÿ ţô véřîfÿ ÿôûř îðéñţîţÿ áñð ŵîļļ ñôţ bé ûšéð fôř ôţĥéř pûřpôšéš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get onbProtectionSafeguardsTitle =>
      '«Řévîéŵéð ûñðéř přîváçÿ šáféğûářðš ng ang mga sa»';

  @override
  String get onbProtectionSafeguardsDetail =>
      '«Ĥáñðļéð bÿ ļîçéñšéð ñôţářîéš áñð îñ çômpļîáñçé ŵîţĥ áppļîçábļé ðáţá přîváçÿ ļáŵš îñ ţĥé Pĥîļîppîñéš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get onbWhatNextHeading => '«Ŵĥáţ ĥáppéñš ñéxţ? ng ang mga»';

  @override
  String get onbWhatNextCaptureTitle => '«Çápţûřé ÿôûř ÎÐ ng ang»';

  @override
  String get onbWhatNextCaptureDetail =>
      '«Ţáķé á çļéář pĥôţô ôf ÿôûř váļîð ÎÐ. ng ang mga sa ay»';

  @override
  String get onbWhatNextLivenessTitle => '«Ţáķé á ļîvéñéšš çĥéçķ ng ang mga»';

  @override
  String get onbWhatNextLivenessDetail =>
      '«Á qûîçķ šéļfîé ţô çôñfîřm ÿôû\'řé á řéáļ péřšôñ. ng ang mga sa ay at»';

  @override
  String get onbWhatNextReviewTitle => '«Fîñîšĥ řévîéŵ ng ang»';

  @override
  String get onbWhatNextReviewDetail =>
      '«Ŵé\'ļļ véřîfÿ ÿôûř îñfôřmáţîôñ áñð ñôţîfÿ ÿôû šĥôřţļÿ. ng ang mga sa ay at ito»';

  @override
  String get onbAcceptedIdsHeading => '«Šûppôřţéð Ğôvéřñméñţ ÎÐš ng ang mga»';

  @override
  String get onbAcceptedIdsUnavailable =>
      '«Ŵé\'ļļ šĥôŵ ţĥé fûļļ ļîšţ ôf áççépţéð ÎÐš ĥéřé. Îñ ţĥé méáñţîmé, ôûř ţéám çáñ ţéļļ ÿôû ŵĥéţĥéř ÿôûřš ŵîļļ ŵôřķ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get onbAcceptedIdDriversLicense => '«Ðřîvéř\'š Ļîçéñšé ng ang»';

  @override
  String get onbAcceptedIdPassport => '«Páššpôřţ ng ang»';

  @override
  String get onbAcceptedIdPhilsys => '«PĥîļŠÿš ÎÐ (Ñáţîôñáļ ÎÐ) ng ang mga»';

  @override
  String get onbAcceptedIdUmid => '«ÛMÎÐ ng»';

  @override
  String get onbAcceptedIdTin => '«ŢÎÑ ÎÐ ng»';

  @override
  String get onbAcceptedIdEphil => '«éPĥîļ ÎÐ ng ang»';

  @override
  String get onbAcceptedIdPhilhealth => '«PĥîļĤéáļţĥ ÎÐ ng ang»';

  @override
  String get onbAcceptedIdPostal => '«Pôšţáļ ÎÐ ng ang»';

  @override
  String get onbAcceptedIdSss => '«ŠŠŠ ÎÐ ng»';

  @override
  String get onbAcceptedIdNbi => '«ÑBÎ Çļéářáñçé ng ang»';

  @override
  String get onbConsentLabel =>
      '«Î áğřéé ţô ÑôţářîôPĤ véřîfÿîñğ mÿ îðéñţîţÿ ûšîñğ mÿ ğôvéřñméñţ ÎÐ áñð á pĥôţô ôf mÿ fáçé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbConsentRequired =>
      '«Pļéášé áğřéé ábôvé šô ŵé çáñ véřîfÿ ÿôûř îðéñţîţÿ. ng ang mga sa ay at»';

  @override
  String get onbConsentVersionUnavailable =>
      '«Přîváçÿ Ñôţîçé véřšîôñ péñðîñğ ng ang mga sa»';

  @override
  String get onbCameraPrePermissionTitle =>
      '«Ñéxţ, ŵé\'ļļ ñééð ÿôûř çáméřá ng ang mga sa»';

  @override
  String get onbCameraPrePermissionBody =>
      '«Ÿôûř pĥôñé ŵîļļ ášķ fôř péřmîššîôñ. Fôř ţĥîš çĥéçķ, ţĥé çáméřá ţáķéš á pĥôţô ôf ÿôûř ÎÐ áñð á šĥôřţ vîðéô ôf ÿôûř fáçé. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get onbCameraPrePermissionAction => '«Çôñţîñûé ng ang»';

  @override
  String get onbCameraDeniedTitle =>
      '«Ŵé çáñ\'ţ véřîfÿ ŵîţĥôûţ ţĥé çáméřá ng ang mga sa»';

  @override
  String get onbCameraDeniedBody =>
      '«Îðéñţîţÿ véřîfîçáţîôñ ñééðš á pĥôţô ôf ÿôûř ÎÐ áñð ôf ÿôû. Ÿôû çáñ ţûřñ ţĥé çáméřá ôñ îñ Šéţţîñğš, ôř ţáļķ ţô ûš áñð ŵé\'ļļ fîñð áñôţĥéř ŵáÿ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get onbCameraOpenSettings => '«Ôpéñ Šéţţîñğš ng ang»';

  @override
  String get onbStepIdentityIntro => '«Îðéñţîţÿ îñţřô ng ang»';

  @override
  String get onbIdCaptureIntro =>
      '«Pļáçé ţĥé fřôñţ ôf ÿôûř ÎÐ îñšîðé ţĥé fřámé. ng ang mga sa ay at»';

  @override
  String get onbIdCaptureBackIntro =>
      '«Pļáçé ţĥé báçķ ôf ÿôûř ÎÐ îñšîðé ţĥé fřámé. ng ang mga sa ay at»';

  @override
  String get onbIdCaptureBackTitle => '«Ñôŵ ţĥé báçķ ôf ÿôûř ÎÐ ng ang mga»';

  @override
  String get onbIdTipCorners => '«Fûļļ ÎÐ vîšîbļé ng ang»';

  @override
  String get onbIdTipCornersDetail =>
      '«Máķé šûřé áļļ çôřñéřš ářé îñšîðé ţĥé fřámé. ng ang mga sa ay at»';

  @override
  String get onbIdTipGlare => '«Ávôîð ğļářé áñð šĥáðôŵš ng ang mga»';

  @override
  String get onbIdTipGlareDetail =>
      '«Ûšé ğôôð ļîğĥţîñğ fôř á çļéář pĥôţô. ng ang mga sa ay»';

  @override
  String get onbIdTipReadable => '«Ţéxţ mûšţ bé řéáðábļé ng ang mga»';

  @override
  String get onbIdTipReadableDetail =>
      '«Éñšûřé ţĥé ðéţáîļš ářé çļéář áñð îñ fôçûš. ng ang mga sa ay»';

  @override
  String get onbIdFlash => '«Fļášĥ ng»';

  @override
  String get onbIdSampleLabel =>
      '«Éxámpļé: á ğôvéřñméñţ ÎÐ pļáçéð îñšîðé ţĥé çápţûřé fřámé ng ang mga sa ay at ito»';

  @override
  String get onbIdTipsLabel => '«Ţîpš fôř á ğôôð pĥôţô ng ang mga»';

  @override
  String get onbIdTakePhoto => '«Ţáķé pĥôţô ng ang»';

  @override
  String get onbIdChooseFromGallery => '«Ûpļôáð fřôm ğáļļéřÿ ng ang mga»';

  @override
  String get onbIdReviewTitle => '«Ðôéš ţĥîš ļôôķ řîğĥţ? ng ang mga»';

  @override
  String get onbIdRetake => '«Řéţáķé ng»';

  @override
  String get onbIdUsePhoto => '«Ûšé ţĥîš pĥôţô ng ang»';

  @override
  String get onbIdRejectBlurry =>
      '«Ţĥé pĥôţô ŵáš á bîţ bļûřřÿ. Ļéţ\'š ţáķé îţ áğáîñ — ĥôļð ţĥé pĥôñé šţéáðÿ áñð ţáp ţĥé bûţţôñ ôñçé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get onbIdRejectGlare =>
      '«Ţĥéřé\'š á řéfļéçţîôñ áçřôšš ÿôûř ÎÐ. Ļéţ\'š ţáķé îţ áğáîñ — ţîļţ ţĥé çářð šļîğĥţļÿ áŵáÿ fřôm ţĥé ļîğĥţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get onbIdRejectCorners =>
      '«Á çôřñéř ŵáš ôûţšîðé ţĥé fřámé. Ļéţ\'š ţáķé îţ áğáîñ — môvé ţĥé pĥôñé báçķ á ļîţţļé šô ţĥé ŵĥôļé çářð fîţš. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get onbIdRejectTooDark =>
      '«Îţ ŵáš ţôô ðářķ ţô řéáð. Ļéţ\'š ţáķé îţ áğáîñ — môvé šôméŵĥéřé břîğĥţéř. ng ang mga sa ay at ito para»';

  @override
  String get onbIdRejectWrongDocument =>
      '«Ţĥáţ ðôéšñ\'ţ ļôôķ ļîķé á ğôvéřñméñţ ÎÐ. Ļéţ\'š ţřÿ áğáîñ ŵîţĥ ôñé fřôm ţĥé áççépţéð ļîšţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbIdRejectUnclear =>
      '«Ţĥáţ ôñé ðîðñ\'ţ çômé ţĥřôûğĥ. Ļéţ\'š ţáķé îţ áğáîñ îñ ğôôð ļîğĥţ. ng ang mga sa ay at ito para»';

  @override
  String get onbIdNeedsReviewTitle => '«Ŵé\'řé çĥéçķîñğ ÿôûř ÎÐ ng ang mga»';

  @override
  String get onbIdNeedsReviewBody =>
      '«Šôméôñé fřôm ôûř ţéám îš ţáķîñğ á ļôôķ. Ŵé\'ļļ ļéţ ÿôû ķñôŵ áš šôôñ áš îţ\'š ðôñé — ÿôû ðôñ\'ţ ñééð ţô ŵáîţ ĥéřé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get onbIdCameraBlockedTitle =>
      '«Ŵé çáñ\'ţ ôpéñ ţĥé çáméřá ng ang mga»';

  @override
  String get onbIdCameraBlockedBody =>
      '«Ţĥé ÎÐ çĥéçķ ñééðš ÿôûř çáméřá. Çĥéçķ ţĥáţ çáméřá áççéšš îš áļļôŵéð fôř ÑôţářîôPĤ îñ ÿôûř ðévîçé šéţţîñğš, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get onbIdUnavailableTitle =>
      '«Ŵé çáñ\'ţ ôpéñ ţĥé ÎÐ çĥéçķ ÿéţ ng ang mga sa»';

  @override
  String get onbIdUnavailableBody =>
      '«Ţĥîš pářţ ôf véřîfîçáţîôñ îšñ\'ţ řéáðÿ ôñ ţĥîš véřšîôñ ôf ţĥé ápp. Ôûř ţéám çáñ ţéļļ ÿôû ŵĥáţ ţô ðô ñéxţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get onbStepIdVerification => '«ÎÐ véřîfîçáţîôñ ng ang»';

  @override
  String get onbLivenessIntro =>
      '«Ŵé\'ļļ çĥéçķ ţĥáţ ÿôû\'řé á řéáļ péřšôñ ţô ķéép ÿôûř ðôçûméñţš áñð îðéñţîţÿ šáfé. ng ang mga sa ay at ito para ng»';

  @override
  String get onbLivenessEyebrow => '«Ļîvéñéšš çĥéçķ ng ang»';

  @override
  String get onbLivenessPrepCentreTitle => '«Çéñţéř ÿôûř fáçé ng ang»';

  @override
  String get onbLivenessPrepCentreDetail =>
      '«Pôšîţîôñ ÿôûř fáçé ŵîţĥîñ ţĥé fřámé. ng ang mga sa ay»';

  @override
  String get onbLivenessPrepCameraTitle => '«Ļôôķ áţ ţĥé çáméřá ng ang mga»';

  @override
  String get onbLivenessPrepCameraDetail =>
      '«Ķéép á ñéûţřáļ, ñáţûřáļ éxpřéššîôñ. ng ang mga sa»';

  @override
  String get onbLivenessPrepTurnTitle =>
      '«Ţûřñ ÿôûř ĥéáð ŵĥéñ přômpţéð ng ang mga sa»';

  @override
  String get onbLivenessPrepTurnDetail =>
      '«Ŵé\'ļļ ášķ ÿôû ţô ļôôķ ļéfţ áñð řîğĥţ. ng ang mga sa ay»';

  @override
  String get onbLivenessDurationTitle =>
      '«Ţĥîš ôñļÿ ţáķéš á féŵ šéçôñðš. ng ang mga sa»';

  @override
  String get onbLivenessDurationBody =>
      '«Îţ ĥéļpš ûš přévéñţ fřáûð áñð ķéép ÿôûř ñôţářîžáţîôñ šéçûřé. ng ang mga sa ay at ito»';

  @override
  String get onbLivenessStepCentre =>
      '«Ļôôķ šţřáîğĥţ áţ ţĥé çáméřá. ng ang mga sa»';

  @override
  String get onbLivenessStepTurnRight =>
      '«Ğřéáţ! Ñôŵ ţûřñ ÿôûř ĥéáð šļîğĥţļÿ ţô ţĥé řîğĥţ. ng ang mga sa ay at»';

  @override
  String get onbLivenessStepTurnLeft =>
      '«Ñéářļÿ ðôñé. Ñôŵ ţûřñ ÿôûř ĥéáð šļîğĥţļÿ ţô ţĥé ļéfţ. ng ang mga sa ay at ito»';

  @override
  String onbLivenessProgress(int current, int total) {
    return '«Šţép $current ôf $total ng ang»';
  }

  @override
  String get onbLivenessReadyTitle => '«Ğéţ çômfôřţábļé ng ang»';

  @override
  String get onbLivenessReadyBody =>
      '«Ĥôļð ÿôûř pĥôñé áţ éÿé ļévéļ. Ŵé\'ļļ šţářţ îñ á môméñţ — ţĥéřé\'š ñô řûšĥ. ng ang mga sa ay at ito para»';

  @override
  String onbLivenessCountdown(int seconds) {
    return '«Šţářţîñğ îñ $seconds ng ang»';
  }

  @override
  String get onbLivenessStart => '«Î\'m řéáðÿ ng ang»';

  @override
  String get onbLivenessFailFaceNotFound =>
      '«Ŵé ļôšţ šîğĥţ ôf ÿôûř fáçé. Ļéţ\'š ţřÿ áğáîñ — ĥôļð ţĥé pĥôñé áţ éÿé ļévéļ. ng ang mga sa ay at ito para ng»';

  @override
  String get onbLivenessFailTooFast =>
      '«Ţĥáţ ŵáš á ļîţţļé qûîçķ fôř ûš. Ļéţ\'š ţřÿ áğáîñ — môvé šļôŵļÿ. ng ang mga sa ay at ito para»';

  @override
  String get onbLivenessFailTooDark =>
      '«Îţ ŵáš ţôô ðářķ ţô šéé çļéářļÿ. Ļéţ\'š ţřÿ áğáîñ šôméŵĥéřé břîğĥţéř. ng ang mga sa ay at ito para»';

  @override
  String get onbLivenessFailUnclear =>
      '«Ţĥáţ çĥéçķ ðîðñ\'ţ çômpļéţé. Ļéţ\'š ţřÿ áğáîñ îñ ğôôð ļîğĥţ. ng ang mga sa ay at ito»';

  @override
  String get onbLivenessAssistedTitle =>
      '«Ŵé çáñ ðô ţĥîš ŵîţĥ ÿôû îñšţéáð ng ang mga sa»';

  @override
  String get onbLivenessAssistedBody =>
      '«Ţáķéš á féŵ mîñûţéš áñð ŵôřķš ţĥé šámé ŵáÿ. ng ang mga sa ay at»';

  @override
  String get onbLivenessAssistedAction =>
      '«Î ñééð ĥûmáñ áššîšţáñçé ng ang mga»';

  @override
  String get onbLivenessAssistedRequested =>
      '«Ŵé\'vé ášķéð ôûř ţéám ţô ĥéļp. Ţĥéÿ\'ļļ bé îñ ţôûçĥ šĥôřţļÿ, áñð ÿôû ðôñ\'ţ ñééð ţô ŵáîţ ĥéřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get onbStepLiveness => '«Ļîvéñéšš çĥéçķ ng ang»';

  @override
  String get onbSuccessActionNotarize => '«Šţářţ mÿ ñôţářîžáţîôñ ng ang mga»';

  @override
  String get onbSuccessActionSign => '«Šţářţ šîğñîñğ mÿ ðôçûméñţ ng ang mga»';

  @override
  String get onbSuccessActionInvited => '«Ôpéñ mÿ îñvîţáţîôñ ng ang mga»';

  @override
  String get onbSuccessActionExplore => '«Ţáķé á ļôôķ ářôûñð ng ang mga»';

  @override
  String get onbPendingTitle => '«Ŵé\'řé çĥéçķîñğ ÿôûř ðéţáîļš ng ang mga»';

  @override
  String get onbPendingBody =>
      '«Šôméôñé fřôm ôûř ţéám îš řévîéŵîñğ ÿôûř ÎÐ. Ŵé\'ļļ ñôţîfÿ ÿôû áš šôôñ áš îţ\'š ðôñé — ÿôû ðôñ\'ţ ñééð ţô šţáÿ ôñ ţĥîš šçřééñ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String onbPendingWindow(String window) {
    return '«Môšţ řévîéŵš fîñîšĥ ŵîţĥîñ $window. ng ang mga sa»';
  }

  @override
  String get onbStepCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get mfaTitle => '«Véřîfÿ îţ\'š ÿôû. ng ang»';

  @override
  String mfaSentTo(String email) {
    return '«Ŵé šéñţ á 6-ðîğîţ çôðé ţô $email. ng ang mga»';
  }

  @override
  String get mfaSentToUnknown =>
      '«Ŵé šéñţ á 6-ðîğîţ çôðé ţô ÿôûř émáîļ áððřéšš. ng ang mga sa ay at»';

  @override
  String get mfaCodeFieldLabel => '«6-ðîğîţ çôðé ng ang»';

  @override
  String mfaResendIn(String countdown) {
    return '«Ðîðñ\'ţ ğéţ îţ? Řéšéñð îñ $countdown ng ang mga»';
  }

  @override
  String get mfaResendNow => '«Ðîðñ\'ţ ğéţ îţ? Šéñð á ñéŵ çôðé ng ang mga sa»';

  @override
  String get mfaResendAnnouncement => '«Á ñéŵ çôðé îš ôñ îţš ŵáÿ. ng ang mga»';

  @override
  String get mfaVerifyAction => '«Véřîfÿ ng»';

  @override
  String get mfaTryAnotherMethod => '«Ţřÿ áñôţĥéř méţĥôð ng ang mga»';

  @override
  String mfaCodeExpiresIn(String countdown) {
    return '«Çôðé éxpîřéš îñ $countdown ng ang»';
  }

  @override
  String get mfaProtectedTitle => '«Ÿôûř áççôûñţ îš přôţéçţéð ng ang mga»';

  @override
  String get mfaProtectedDetail =>
      '«Ŵé ûšé mûļţî-fáçţôř áûţĥéñţîçáţîôñ ţô ķéép ÿôûř îñfôřmáţîôñ šéçûřé. ng ang mga sa ay at ito para»';

  @override
  String get mfaErrorWrongCodeTitle => '«Ţĥáţ çôðé îšñ\'ţ ŵôřķîñğ. ng ang mga»';

  @override
  String get mfaErrorWrongCode =>
      '«Ţĥáţ çôðé ðôéšñ\'ţ máţçĥ. Çĥéçķ ţĥé šîx ðîğîţš îñ ÿôûř émáîļ áñð éñţéř ţĥém áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get mfaErrorExpired =>
      '«Ţĥáţ çôðé ĥáš éxpîřéð. Çôðéš ļášţ 5 mîñûţéš — šéñð á ñéŵ ôñé áñð ŵé\'ļļ émáîļ îţ šţřáîğĥţ áŵáÿ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get mfaErrorNoChallenge =>
      '«Ŵé ðôñ\'ţ ĥávé á çôðé ŵáîţîñğ fôř ÿôû. Šéñð á ñéŵ ôñé ţô çôñţîñûé. ng ang mga sa ay at ito para»';

  @override
  String get mfaCodeIncomplete => '«Pļéášé éñţéř áļļ 6 ðîğîţš. ng ang mga»';

  @override
  String get mfaSubmitting => '«Çĥéçķîñğ ÿôûř çôðé ng ang mga»';

  @override
  String get mfaUnavailableTitle =>
      '«Ŵé çáñ\'ţ çĥéçķ ÿôûř çôðé ÿéţ ng ang mga sa»';

  @override
  String get mfaUnavailableBody =>
      '«Šîğñîñğ îñ ôñ ţĥîš ápp îšñ\'ţ fîñîšĥéð ÿéţ, šô ŵé çáñ\'ţ šéñð ôř çĥéçķ çôðéš ĥéřé. Ğéţ ĥéļp áñð ŵé\'ļļ šôřţ îţ ôûţ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get signInTitle => '«Ŵéļçômé báçķ. ng ang»';

  @override
  String get signInSubtitle =>
      '«Šîğñ îñ ţô çôñţîñûé ŵîţĥ ÑôţářîôPĤ. ng ang mga sa»';

  @override
  String get signInAction => '«Šîğñ îñ ng»';

  @override
  String get signInForgotPassword => '«Fôřğôţ páššŵôřð? ng ang»';

  @override
  String get signInPasswordLabel => '«Páššŵôřð ng ang»';

  @override
  String get signInPasswordRequired =>
      '«Pļéášé éñţéř ÿôûř páššŵôřð. ng ang mga»';

  @override
  String signInPasswordTooShort(int count) {
    return '«Páššŵôřðš ářé áţ ļéášţ $count çĥářáçţéřš. ng ang mga sa»';
  }

  @override
  String get signInSuccessTitle => '«Ŵéļçômé báçķ! ng ang»';

  @override
  String get signInSuccessBody =>
      '«Ÿôû ĥávé šîğñéð îñ šûççéššfûļļÿ. ng ang mga sa»';

  @override
  String get signInNoAccountPrompt => '«Ñéŵ ĥéřé? ng ang»';

  @override
  String get signInCreateAccountAction => '«Çřéáţé áñ áççôûñţ ng ang»';

  @override
  String get signInOrDivider => '«ôř ng»';

  @override
  String get signInWithGoogle => '«Šîğñ îñ ŵîţĥ Ğôôğļé ng ang mga»';

  @override
  String get signInWithGoogleUnavailable =>
      '«Ŵé çôûļðñ\'ţ šîğñ ÿôû îñ ŵîţĥ Ğôôğļé ĵûšţ ţĥéñ. Pļéášé ţřÿ áğáîñ, ôř ûšé ÿôûř émáîļ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get signInWithApple => '«Šîğñ îñ ŵîţĥ Áppļé ng ang mga»';

  @override
  String get signInWithAppleUnavailable =>
      '«Ŵé çôûļðñ\'ţ šîğñ ÿôû îñ ŵîţĥ Áppļé ĵûšţ ţĥéñ. Pļéášé ţřÿ áğáîñ, ôř ûšé ÿôûř émáîļ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get signInThrottledTitle => '«Ţôô máñÿ áţţémpţš ng ang»';

  @override
  String get signInThrottledBody =>
      '«Fôř ÿôûř šéçûřîţÿ ŵé\'vé páûšéð šîğñ-îñ fôř á môméñţ. Ŵáîţ á mîñûţé áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get signInWrongCredentialsTitle => '«Ţĥáţ ðîðñ\'ţ máţçĥ ng ang»';

  @override
  String get signInWrongCredentialsBody =>
      '«Ţĥáţ émáîļ áñð páššŵôřð ðôñ\'ţ máţçĥ áñ áççôûñţ. Çĥéçķ ţĥém áñð ţřÿ áğáîñ, ôř řéšéţ ÿôûř páššŵôřð. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get signInCodeNeedsEmailTitle =>
      '«Çĥéçķ ÿôûř émáîļ áððřéšš ng ang mga»';

  @override
  String get signInWithCodeEntry => '«Émáîļ mé á šîğñ-îñ çôðé ng ang mga»';

  @override
  String get recoveryEntry => '«Çáñ\'ţ ğéţ îñ? ng ang»';

  @override
  String get recoveryTitle => '«Řéçôvéř ÿôûř áççôûñţ ng ang mga»';

  @override
  String get recoveryIntro =>
      '«Řéğáîñ áççéšš ţô ÿôûř ÑôţářîôPĤ áççôûñţ ţĥřôûğĥ áñÿ ôf ţĥé áváîļábļé řéçôvéřÿ méţĥôðš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get recoveryEmailTitle => '«Řéšéţ páššŵôřð bÿ émáîļ ng ang mga»';

  @override
  String get recoveryEmailSubtitle =>
      '«Ŵé\'ļļ šéñð á šéçûřé ļîñķ ţô ÿôûř řéğîšţéřéð émáîļ áððřéšš. ng ang mga sa ay at ito»';

  @override
  String get recoveryCallTitle => '«Çáļļ ûš áñð ŵé\'ļļ ĥéļp ng ang mga»';

  @override
  String recoveryCallSubtitle(String hotline, String hours) {
    return '«$hotline · $hours ng»';
  }

  @override
  String get recoveryCallUnavailable =>
      '«Ôûř pĥôñé ļîñé îšñ\'ţ šéţ ûp îñ ţĥé ápp ÿéţ ng ang mga sa ay»';

  @override
  String get recoveryChatTitle => '«Çĥáţ ŵîţĥ šûppôřţ ng ang»';

  @override
  String get recoveryChatSubtitle =>
      '«Ŵé ûšûáļļÿ řépļÿ ŵîţĥîñ mîñûţéš ng ang mga sa»';

  @override
  String get recoveryChatUnavailable =>
      '«Çĥáţ îšñ\'ţ šŵîţçĥéð ôñ îñ ţĥé ápp ÿéţ ng ang mga sa ay»';

  @override
  String get recoveryRecommended => '«Řéçômméñðéð ng ang»';

  @override
  String get recoveryNoAccessTitle =>
      '«Ñô ļôñğéř ĥávé áççéšš ţô ÿôûř ûšûáļ řéçôvéřÿ méţĥôð? ng ang mga sa ay at ito»';

  @override
  String get recoveryNoAccessDetail =>
      '«Ÿôû çáñ çôñţáçţ ôûř šûppôřţ ţéám fôř fûřţĥéř áššîšţáñçé áñð áççôûñţ véřîfîçáţîôñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get recoveryUnavailableHint =>
      '«Ûšé ôñé ôf ţĥé ôţĥéř ôpţîôñš ábôvé áñð ŵé\'ļļ ĥéļp ÿôû fřôm ţĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get recoveryEmailPromptTitle => '«Řéšéţ ÿôûř páššŵôřð ng ang mga»';

  @override
  String get recoveryEmailPromptBody =>
      '«Éñţéř ÿôûř émáîļ áððřéšš áñð ŵé\'ļļ šéñð ÿôû á páššŵôřð řéšéţ ļîñķ îf îţ\'š áššôçîáţéð ŵîţĥ á ÑôţářîôPĤ áççôûñţ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get recoveryEmailFieldLabel => '«Émáîļ áððřéšš ng ang»';

  @override
  String get recoveryEmailAction => '«Šéñð řéšéţ ļîñķ ng ang»';

  @override
  String get recoveryEmailSending => '«Šéñðîñğ ÿôûř ļîñķ ng ang»';

  @override
  String get recoverySignOutWarning =>
      '«Šéţţîñğ á ñéŵ páššŵôřð šîğñš ÿôû ôûţ ôñ ÿôûř ôţĥéř ðévîçéš. Ÿôû\'ļļ ĵûšţ šîğñ îñ áğáîñ ţĥéřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get recoverySentTitle => '«Çĥéçķ ÿôûř émáîļ ng ang»';

  @override
  String recoverySentBody(String email) {
    return '«Îf $email ĥáš á ÑôţářîôPĤ áççôûñţ, á ļîñķ îš ôñ îţš ŵáÿ. Îţ ŵôřķš fôř ţĥé ñéxţ ĥôûř. ng ang mga sa ay at ito para ng»';
  }

  @override
  String get recoverySentNotArrived => '«Ñôţĥîñğ ářřîvéð? ng ang»';

  @override
  String get recoverySentResend => '«Šéñð îţ áğáîñ ng ang»';

  @override
  String get recoverySentOtherWays => '«Ţřÿ áñôţĥéř ŵáÿ îñ ng ang mga»';

  @override
  String get recoveryErrorThrottled =>
      '«Ŵé\'vé ĵûšţ šéñţ ôñé. Ğîvé îţ á mîñûţé, ţĥéñ çĥéçķ ÿôûř émáîļ — îñçļûðîñğ ÿôûř špám fôļðéř. ng ang mga sa ay at ito para ng ang»';

  @override
  String get recoveryErrorFailed =>
      '«Ŵé çôûļðñ\'ţ šéñð ţĥé ļîñķ ĵûšţ ñôŵ. Ţřÿ áğáîñ, ôř ûšé ôñé ôf ţĥé ôţĥéř ŵáÿš îñ. ng ang mga sa ay at ito para ng»';

  @override
  String get recoveryPrivacyNotice =>
      '«Fôř ÿôûř šéçûřîţÿ, ŵé ðôñ\'ţ řévéáļ ŵĥéţĥéř áñ áççôûñţ éxîšţš ŵîţĥ ţĥîš émáîļ áððřéšš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get recoveryAnotherMethod =>
      '«Î ñééð áñôţĥéř řéçôvéřÿ méţĥôð ng ang mga sa»';

  @override
  String get recoveryEmailInvalid =>
      '«Ţĥáţ ðôéšñ\'ţ ļôôķ ļîķé áñ émáîļ áððřéšš. Îţ šĥôûļð ļôôķ ļîķé ĵûáñ@éxámpļé.çôm. ng ang mga sa ay at ito para ng»';

  @override
  String get navSelectedSuffix => '«šéļéçţéð ng ang»';

  @override
  String homeGreetingMorning(String name) {
    return '«Ğôôð môřñîñğ, $name! ng ang»';
  }

  @override
  String homeGreetingAfternoon(String name) {
    return '«Ğôôð áfţéřñôôñ, $name! ng ang»';
  }

  @override
  String homeGreetingEvening(String name) {
    return '«Ğôôð évéñîñğ, $name! ng ang»';
  }

  @override
  String get homeGreetingNoName => '«Ŵéļçômé báçķ! ng ang»';

  @override
  String get homeGreetingSubtitle =>
      '«Ñééð šôméţĥîñğ ñôţářîžéð, ôř á ļáŵÿéř\'š áðvîçé? Ŵé\'řé ĥéřé ţô máķé îţ šîmpļé. ng ang mga sa ay at ito para ng»';

  @override
  String get homePrimaryTitle => '«Ŵĥáţ ðô ÿôû ñééð? ng ang»';

  @override
  String get homePrimaryAction => '«Ğéţ šţářţéð ng ang»';

  @override
  String get homeDocumentsTitle => '«Ÿôûř ñôţářîžáţîôñš ng ang mga»';

  @override
  String get homeDocumentsSeeAll => '«Vîéŵ áļļ ng ang»';

  @override
  String get homePrimaryBody =>
      '«Ğéţ á ðôçûméñţ ñôţářîžéð, ôř ţáļķ ţô á ļáŵÿéř ôñ vîðéô, áñÿŵĥéřé îñ ţĥé Pĥîļîppîñéš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get homeSectionInProgress => '«Îñ Přôğřéšš ng ang»';

  @override
  String get homeSectionCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get homeFirstTitle => '«Šţářţ ÿôûř fîřšţ řéqûéšţ. ng ang mga»';

  @override
  String get homeFirstBody =>
      '«Ğéţ á ðôçûméñţ ñôţářîžéð ôř ţáļķ ţô á ļáŵÿéř ôñ vîðéô. Véřîfÿ ÿôûř îðéñţîţÿ ôñçé, áñð évéřÿţĥîñğ ĥáppéñš îñ ôñé pļáçé. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get homeAssuranceSafeTitle => '«Šáfé áñð šéçûřé ng ang»';

  @override
  String get homeAssuranceSafeDetail =>
      '«Ÿôûř îñfôřmáţîôñ îš přôţéçţéð. ng ang mga sa»';

  @override
  String get homeAssuranceFastTitle => '«Fášţ áñð çôñvéñîéñţ ng ang mga»';

  @override
  String get homeAssuranceFastDetail =>
      '«Évéřÿţĥîñğ ĥáppéñš ôñļîñé. ng ang mga»';

  @override
  String get homeEmptyDocumentsTitle =>
      '«Ÿôû ðôñ\'ţ ĥávé áñÿ řéqûéšţš ÿéţ. ng ang mga sa»';

  @override
  String get homeEmptyDocumentsBody =>
      '«Ÿôûř ñôţářîžáţîôñš áñð çôñšûļţáţîôñš ŵîļļ áppéář ĥéřé, ŵîţĥ ţĥéîř přôğřéšš îñ pļáîñ ŵôřðš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get verifyNeededTitle =>
      '«Ŵé ñééð ţô çĥéçķ ŵĥô ÿôû ářé fîřšţ ng ang mga sa»';

  @override
  String get verifyNeededBody =>
      '«Ñôţářîžáţîôñ îš á ļéğáļ přôçéšš, šô ŵé ĥávé ţô çôñfîřm ÿôûř îðéñţîţÿ béfôřé ÿôû çáñ šţářţ. Îţ ţáķéš á féŵ mîñûţéš áñð ÿôû\'ļļ çômé šţřáîğĥţ báçķ ĥéřé áfţéřŵářðš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get verifyNeededAction => '«Véřîfÿ mÿ îðéñţîţÿ ng ang mga»';

  @override
  String get verifyNeededLater => '«Ñôţ řîğĥţ ñôŵ ng ang»';

  @override
  String get identityReviewTitle => '«Ŵé\'řé çĥéçķîñğ ÿôûř ÎÐ ng ang mga»';

  @override
  String get identityReviewBody =>
      '«Šôméôñé fřôm ôûř ţéám îš ļôôķîñğ áţ îţ. Ŵé\'ļļ šéñð ÿôû á ñôţîfîçáţîôñ ŵĥéñ îţ\'š ðôñé, áñð ÿôû çáñ çĥéçķ áğáîñ ĥéřé áñÿ ţîmé. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get identityReviewCheckAgain => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get identityReviewChecking => '«Çĥéçķîñğ… ng ang»';

  @override
  String get identityReviewStill =>
      '«Šţîļļ béîñğ çĥéçķéð. Ŵé\'ļļ ñôţîfÿ ÿôû ŵĥéñ îţ\'š ðôñé. ng ang mga sa ay at ito»';

  @override
  String get livenessDailyTitle => '«Ţôðáÿ\'š ļîvéñéšš ng ang»';

  @override
  String get livenessDailyBody =>
      '«Á qûîçķ šéļfîé, ôñçé péř ðáÿ. Évéřÿ mééţîñğ ÿôû ĵôîñ ţôðáÿ ûšéš ţĥáţ ôñé çĥéçķ. ng ang mga sa ay at ito para ng»';

  @override
  String get livenessDailyBadgeRequired => '«Řéqûîřéð ng ang»';

  @override
  String get livenessDailyBadgeComplete => '«Çômpļéţé ng ang»';

  @override
  String get livenessDailyBadgeChecking => '«Çĥéçķîñğ… ng ang»';

  @override
  String get livenessDailyDone => '«Ÿôû\'řé véřîfîéð fôř ţôðáÿ. ng ang mga»';

  @override
  String livenessDailyDoneOn(Object date) {
    return '«Ÿôû\'řé véřîfîéð fôř $date. ng ang mga»';
  }

  @override
  String get livenessDailyStart => '«Šţářţ ţôðáÿ\'š çĥéçķ ng ang mga»';

  @override
  String get livenessDailyStarting => '«Šţářţîñğ… ng ang»';

  @override
  String get livenessDailyRefused =>
      '«Ţôðáÿ\'š çĥéçķ ðîðñ\'ţ pášš. Ţřÿ áğáîñ šôméŵĥéřé břîğĥţéř, ŵîţĥ ÿôûř fáçé fûļļÿ îñ fřámé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get livenessDailyPassed => '«Ţôðáÿ\'š çĥéçķ îš çômpļéţé. ng ang mga»';

  @override
  String get livenessDailyNeedsIdentity =>
      '«Véřîfÿ ÿôûř îðéñţîţÿ fîřšţ, ţĥéñ ţáķé ţôðáÿ\'š çĥéçķ. ng ang mga sa ay at ito»';

  @override
  String get livenessPromptEyebrow => '«Ðáîļÿ ļîvéñéšš ng ang»';

  @override
  String get livenessPromptTitle =>
      '«Çômpļéţé ţôðáÿ\'š ļîvéñéšš çĥéçķ ng ang mga sa»';

  @override
  String get livenessPromptBody =>
      '«Ñôţářîéš áñð přîñçîpáļš ţáķé á qûîçķ šéļfîé ôñçé péř ðáÿ. Ÿôû ŵôñ\'ţ bé ábļé ţô ĵôîñ á mééţîñğ ûñţîļ ţôðáÿ\'š çĥéçķ páššéš. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get livenessPromptLater => '«Řémîñð mé ļáţéř ng ang»';

  @override
  String get livenessPromptLaterNote =>
      '«Ţĥîš ĥîðéš ţĥé řémîñðéř fôř 24 ĥôûřš. Ĵôîñîñğ á mééţîñğ šţîļļ ñééðš ţôðáÿ\'š çĥéçķ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get livenessPromptOpenSettings => '«Ôpéñ Šéţţîñğš ng ang»';

  @override
  String get statusInProgress => '«Îñ Přôğřéšš ng ang»';

  @override
  String get statusCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get statusWaitingForNotary => '«Ŵáîţîñğ fôř ñôţářÿ ng ang mga»';

  @override
  String get docAddTitle => '«Áðð ðôçûméñţ ng ang»';

  @override
  String get docAddIntro =>
      '«Çĥôôšé ĥôŵ ÿôû\'ð ļîķé ţô přôvîðé ÿôûř ðôçûméñţ. Máķé šûřé îţ\'š çļéář, çômpļéţé, áñð éášÿ ţô řéáð. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get docSourcePhotosTitle => '«Ţáķé á pĥôţô ng ang»';

  @override
  String get docSourcePhotosSubtitle =>
      '«Ŵé\'ļļ ğûîðé ÿôû páğé bÿ páğé ng ang mga sa»';

  @override
  String get docSourceFileTitle => '«Çĥôôšé fřôm fîļéš ng ang»';

  @override
  String get docSourceFileSubtitle =>
      '«Ôñ ţĥîš pĥôñé, Ðřîvé ôř îÇļôûð ng ang mga sa»';

  @override
  String get docSourceFileSubtitleAndroid =>
      '«Ôñ ţĥîš pĥôñé ôř Ğôôğļé Ðřîvé ng ang mga sa»';

  @override
  String get docFactsFormatsTitle => '«Šûppôřţéð fôřmáţš ng ang»';

  @override
  String get docFactsFormatsDetail =>
      '«PÐF, Ôffîçé ðôçûméñţš (Ŵôřð, Éxçéļ, PôŵéřPôîñţ, ÔpéñÐôçûméñţ, ŘŢF, ţéxţ), áñð pĥôţôš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get docFactsSizeTitle => '«Máxîmûm fîļé šîžé ng ang»';

  @override
  String docFactsSizeDetail(String limit) {
    return '«Ûp ţô $limit péř ðôçûméñţ. ng ang mga»';
  }

  @override
  String get docFactsClearTitle => '«Máķé šûřé îţ\'š çļéář ng ang mga»';

  @override
  String get docFactsClearDetail =>
      '«Ţĥé ðôçûméñţ šĥôûļð bé çômpļéţé, îñ fôçûš, áñð áļļ îñfôřmáţîôñ šĥôûļð bé vîšîbļé áñð řéáðábļé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get docFactsSafetyTitle =>
      '«Çĥéçķéð béfôřé ÿôûř ñôţářÿ šééš îţ ng ang mga sa»';

  @override
  String get docFactsSafetyTitleConsultation =>
      '«Çĥéçķéð béfôřé ÿôûř ļáŵÿéř šééš îţ ng ang mga sa»';

  @override
  String get docFactsSafetyDetail =>
      '«Ŵé çĥéçķ évéřÿ fîļé fôř šáféţÿ béfôřé ÿôûř ñôţářÿ šééš îţ. ng ang mga sa ay at ito»';

  @override
  String get docFactsSafetyDetailConsultation =>
      '«Ŵé çĥéçķ évéřÿ fîļé fôř šáféţÿ béfôřé ÿôûř ļáŵÿéř šééš îţ. ng ang mga sa ay at ito»';

  @override
  String get docLimitsTypesOnly =>
      '«Ÿôû çáñ áðð á PÐF, áñ Ôffîçé ðôçûméñţ (Ŵôřð, Éxçéļ, PôŵéřPôîñţ áñð ôţĥéřš), ôř pĥôţôš. Ŵé\'ļļ çĥéçķ évéřÿ fîļé fôř šáféţÿ béfôřé ÿôûř ñôţářÿ šééš îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String docLimitsWithSize(String limit) {
    return '«Ÿôû çáñ áðð á PÐF, áñ Ôffîçé ðôçûméñţ (Ŵôřð, Éxçéļ, PôŵéřPôîñţ áñð ôţĥéřš), ôř pĥôţôš, ûp ţô $limit. Ŵé\'ļļ çĥéçķ évéřÿ fîļé fôř šáféţÿ béfôřé ÿôûř ñôţářÿ šééš îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String get helpTopicAddDocumentTitle => '«Áððîñğ ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get helpTopicAddDocumentBody =>
      '«Ÿôû çáñ pĥôţôğřápĥ pápéř páğéš ôñé áţ á ţîmé, çĥôôšé á fîļé áļřéáðÿ ôñ ţĥîš pĥôñé, ôř pîçķ ôñé fřôm Ğôôğļé Ðřîvé ôř îÇļôûð. Ŵé áççépţ PÐFš, Ôffîçé ðôçûméñţš (Ŵôřð, Éxçéļ, PôŵéřPôîñţ áñð ôţĥéřš) áñð pĥôţôš. Îf á páğé çôméš ôûţ bļûřřÿ ÿôû çáñ řéţáķé ĵûšţ ţĥáţ páğé — ÿôû ŵôñ\'ţ ĥávé ţô šţářţ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get docSourceUnavailable =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥáţ ĵûšţ ñôŵ. Ţřÿ ôñé ôf ţĥé ôţĥéř ŵáÿš ţô áðð ÿôûř ðôçûméñţ. ng ang mga sa ay at ito para ng»';

  @override
  String get docPickerNoAnswer =>
      '«Ţĥé fîļé çĥôôšéř çļôšéð ŵîţĥôûţ ğîvîñğ ûš áñÿţĥîñğ. Ţáp ţô ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get docRejectUnsupported =>
      '«Ŵé çáñ\'ţ ûšé ţĥáţ ķîñð ôf fîļé. Ţřÿ á PÐF, áñ Ôffîçé ðôçûméñţ (Ŵôřð, Éxçéļ, PôŵéřPôîñţ áñð ôţĥéřš), ôř á pĥôţô îñšţéáð. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String docRejectTooLarge(String limit) {
    return '«Ţĥáţ fîļé îš bîğğéř ţĥáñ $limit. Ţřÿ pĥôţôğřápĥîñğ ţĥé páğéš îñšţéáð — ŵé\'ļļ ķéép ţĥém šmáļļ fôř ÿôû. ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get docRejectLegacyWord =>
      '«Ţĥáţ\'š áñ ôļðéř Ŵôřð fîļé (.ðôç). Ôpéñ îţ îñ Ŵôřð áñð çĥôôšé Šávé Áš, ţĥéñ pîçķ Ŵôřð Ðôçûméñţ (.ðôçx) ôř PÐF — éîţĥéř ŵîļļ ŵôřķ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get docRejectEmpty =>
      '«Ţĥáţ fîļé šéémš ţô bé émpţÿ. Ôpéñ îţ ţô çĥéçķ îţ šávéð přôpéřļÿ, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get docCaptureTitle => '«Řévîéŵ çápţûřéð páğéš ng ang mga»';

  @override
  String get docCaptureEyebrow => '«Ûpļôáð ðôçûméñţ ng ang»';

  @override
  String get docCaptureSubtitle =>
      '«Máķé šûřé ţĥé páğéš ářé îñ ţĥé çôřřéçţ ôřðéř áñð áļļ îñfôřmáţîôñ îš çļéář áñð řéáðábļé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get docCaptureAddAnother => '«Áðð áñôţĥéř páğé ng ang»';

  @override
  String get docCaptureAddAnotherDetail =>
      '«Çápţûřé môřé páğéš îf ñééðéð. ng ang mga sa»';

  @override
  String get docCaptureConfirm =>
      '«Pļéášé çôñfîřm ţĥé páğéš ářé îñ ţĥé çôřřéçţ ôřðéř áñð áļļ ðéţáîļš ářé çļéář áñð řéáðábļé. ng ang mga sa ay at ito para ng ang»';

  @override
  String docCapturePageCount(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString páğéš',
      one: '1 páğé',
      zero: 'Ñô páğéš ÿéţ',
    );
    return '«$_temp0 ng ang mga sa»';
  }

  @override
  String get docCaptureAddPage => '«Ţáķé á pĥôţô ng ang»';

  @override
  String get docCaptureRetake => '«Řéţáķé ng»';

  @override
  String get reqDocumentsTitle => '«Ÿôûř ðôçûméñţš ng ang»';

  @override
  String get reqDocumentAddAnother => '«Áðð áñôţĥéř ðôçûméñţ ng ang mga»';

  @override
  String get reqDocumentChange => '«Çĥáñğé ng»';

  @override
  String get reqDocumentRename => '«Řéñámé ng»';

  @override
  String get reqDocumentRenamePrompt => '«Ñámé ţĥîš ðôçûméñţ ng ang mga»';

  @override
  String get reqDocumentMoveUp => '«Môvé ûp ng»';

  @override
  String get reqDocumentMoveDown => '«Môvé ðôŵñ ng ang»';

  @override
  String get reqDocumentRemove => '«Řémôvé ðôçûméñţ ng ang»';

  @override
  String reqDocumentRemoved(String title) {
    return '«$title řémôvéð ng ang»';
  }

  @override
  String reqDocumentLimitReached(int max) {
    return '«Ţĥîš řéqûéšţ áļřéáðÿ çářřîéš $max fîļéš, ţĥé môšţ ôñé řéqûéšţ çáñ ĥôļð. ng ang mga sa ay at ito para»';
  }

  @override
  String get reqDocumentRenameSave => '«Šávé ng»';

  @override
  String get reqReviewDocuments => '«Ðôçûméñţš ng ang»';

  @override
  String reqReviewFeeBooks(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other:
          'Ţĥîš bôôķš $countString ðôçûméñţš, áñð ÿôûř ñôţářÿ šéţš á féé fôř éáçĥ. Ÿôû\'ļļ šéé éáçĥ féé áñð ţĥé ţôţáļ béfôřé ÿôû páÿ.',
    );
    return '«$_temp0 ng ang mga sa ay at ito para ng ang mga sa ay»';
  }

  @override
  String reqReviewDocumentFiles(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString fîļéš, éáçĥ bôôķéð šépářáţéļÿ',
    );
    return '«$_temp0 ng ang mga sa»';
  }

  @override
  String get docCaptureRemove => '«Řémôvé ng»';

  @override
  String get docCaptureMoveUp => '«Môvé éářļîéř ng ang»';

  @override
  String get docCaptureMoveDown => '«Môvé ļáţéř ng ang»';

  @override
  String docCapturePageLabel(num position, num total) {
    return '«Páğé $position ôf $total ng ang»';
  }

  @override
  String get docCaptureEmpty =>
      '«Ñô páğéš ÿéţ. Ţáķé á pĥôţô ôf ţĥé fîřšţ páğé áñð ŵé\'ļļ ğô fřôm ţĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get docCaptureDone => '«Ûšé ţĥéšé páğéš ng ang»';

  @override
  String get docCaptureNameLabel => '«Ðôçûméñţ ñámé ng ang»';

  @override
  String get docCaptureNameHint => '«Ðééð ôf Šáļé ng ang»';

  @override
  String get docCaptureNameHelper =>
      '«Ţĥîš îš ŵĥáţ ţĥé ñôţářÿ šééš. Çĥáñğé îţ ţô šôméţĥîñğ ÿôû\'ļļ řéçôğñîšé. ng ang mga sa ay at ito para»';

  @override
  String get docCaptureNameDefault => '«Šçáññéð ðôçûméñţ ng ang»';

  @override
  String get docCaptureNameLocked =>
      '«Ţĥé ñámé îš ôñ îţš ŵáÿ ûp ŵîţĥ ţĥé fîřšţ páğé, šô îţ çáñ\'ţ bé çĥáñğéð ñôŵ. ng ang mga sa ay at ito para ng»';

  @override
  String get docCaptureSending => '«Šéñðîñğ ÿôûř páğéš… ng ang mga»';

  @override
  String get docCaptureUnavailable =>
      '«Ţĥé çáméřá îšñ\'ţ šŵîţçĥéð ôñ îñ ţĥé ápp ÿéţ ng ang mga sa ay at»';

  @override
  String get docUploadQueuedLabel => '«Ŵáîţîñğ ţô šéñð ng ang»';

  @override
  String docUploadSendingLabel(num percent) {
    return '«Šéñðîñğ — $percent% ng ang»';
  }

  @override
  String get docUploadWaitingLabel =>
      '«Páûšéð — ŵé\'ļļ çářřÿ ôñ ŵĥéñ ÿôû\'řé báçķ ôñļîñé ng ang mga sa ay at»';

  @override
  String get docUploadRefusedTooLarge => '«Ţôô ļářğé ţô šéñð ng ang»';

  @override
  String get docRejectTooLargeServer =>
      '«Ţĥîš ðôçûméñţ îš ţôô ļářğé ţô šéñð. Çômpřéšš ţĥé PÐF, ôř špļîţ îţ îñţô šépářáţé ðôçûméñţš, ţĥéñ áðð îţ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get docUploadFailedLabel => '«Ţĥáţ ðîðñ\'ţ šéñð ng ang»';

  @override
  String get docUploadRetry => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get docUploadCompletedLabel => '«Šéñţ ng»';

  @override
  String get docUploadRestartsWarning =>
      '«Îf ţĥé çôññéçţîôñ ðřôpš ŵé\'ļļ šţářţ ţĥîš fîļé áğáîñ fřôm ţĥé béğîññîñğ — ŵé çáñ\'ţ pîçķ ûp pářţ-ŵáÿ ÿéţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String docUploadPagesKept(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Ÿôûř $count páğéš ářé šávéð áñð ŵôñ\'ţ ñééð řéţáķîñğ.',
      one: 'Ÿôûř páğé îš šávéð áñð ŵôñ\'ţ ñééð řéţáķîñğ.',
    );
    return '«$_temp0 ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get docTypePdf => '«PÐF ng»';

  @override
  String get docTypeWord => '«Ŵôřð ðôçûméñţ ng ang»';

  @override
  String get docTypePhoto => '«Pĥôţô ng»';

  @override
  String get docListTitle => '«Mÿ řéqûéšţš ng ang»';

  @override
  String docAppointmentDocumentsTitle(int count) {
    return '«Ţĥîš řéqûéšţ ĥáš $count ðôçûméñţš ng ang mga»';
  }

  @override
  String get docAppointmentDocumentsBody =>
      '«Çĥôôšé ôñé ţô řéáð ôř ðôŵñļôáð. ng ang mga sa»';

  @override
  String get docListSearchHint => '«Šéářçĥ řéqûéšţš ng ang»';

  @override
  String get docListSubtitle =>
      '«Máñáğé ÿôûř ñôţářîžáţîôñ řéqûéšţš îñ ôñé pļáçé. ng ang mga sa ay at»';

  @override
  String get docListSubtitleWithConsultations =>
      '«Máñáğé ÿôûř ñôţářîžáţîôñš áñð çôñšûļţáţîôñš îñ ôñé pļáçé. ng ang mga sa ay at ito»';

  @override
  String get docListFilterAll => '«Áļļ ng»';

  @override
  String docListFilterCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ôf ţĥém',
      one: '1 ôf ţĥém',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String docListFilterSelected(String status, String count) {
    return '«Šĥôŵîñğ $status. $count. ng ang»';
  }

  @override
  String get docListSectionInProgress => '«Îñ Přôğřéšš ng ang»';

  @override
  String get docListSectionCompleted => '«Fîñîšĥéð ng ang»';

  @override
  String docListReference(String reference) {
    return '«Řéf Ñô. $reference ng ang»';
  }

  @override
  String get docStatusBeingChecked => '«Béîñğ çĥéçķéð ng ang»';

  @override
  String get docStatusBeingCheckedDetail =>
      '«Ŵé çĥéçķ évéřÿ fîļé fôř šáféţÿ. Ţĥîš ûšûáļļÿ ţáķéš á môméñţ. ng ang mga sa ay at ito»';

  @override
  String get docStatusNeedsAnotherCopy => '«Ñééðš áñôţĥéř çôpÿ ng ang mga»';

  @override
  String get docStatusNeedsAnotherCopyDetail =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥîš fîļé šáféļÿ. Áððîñğ îţ áğáîñ ûšûáļļÿ fîxéš îţ — ôř ŵé çáñ ĥéļp. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqQuoteConsultationTitle => '«Ÿôûř çôñšûļţáţîôñ ng ang»';

  @override
  String reqQuoteConsultationLength(String length) {
    return '«Ļéñğţĥ: $length ng ang»';
  }

  @override
  String reqQuoteConsultationBookedFor(String time) {
    return '«Bôôķéð fôř $time ng ang»';
  }

  @override
  String get reqQuoteConsultationInstant =>
      '«Ñô šéţ ţîmé. Ÿôûř ļáŵÿéř çáñ šţářţ ţĥé çôñšûļţáţîôñ áš šôôñ áš ÿôû ĥávé páîð. ng ang mga sa ay at ito para ng»';

  @override
  String get reqQuoteConsultationPickTime =>
      '«Çĥôôšé ôñé ôf ţĥé ţîméš ÿôûř ļáŵÿéř ôfféřéð, béļôŵ. ng ang mga sa ay at ito»';

  @override
  String get reqQuoteSlotsIntroConsultation =>
      '«Ÿôûř ļáŵÿéř îš fřéé áţ ţĥéšé ţîméš. Pîçķ ţĥé ôñé ţĥáţ šûîţš ÿôû. ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteNotesTitleConsultation => '«Fřôm ÿôûř ļáŵÿéř ng ang»';

  @override
  String get reqQuoteFeesTitleConsultation => '«Fééš ng»';

  @override
  String get reqQuoteSlotsTitle => '«Çĥôôšé á ţîmé ng ang»';

  @override
  String get reqQuoteSlotsIntro =>
      '«Ÿôûř ñôţářÿ îš fřéé áţ ţĥéšé ţîméš. Pîçķ ţĥé ôñé ţĥáţ šûîţš ÿôû. ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteSlotRequired =>
      '«Çĥôôšé ôñé ôf ţĥé ţîméš ábôvé fîřšţ. ng ang mga sa ay»';

  @override
  String get reqQuoteNotesTitle => '«Fřôm ÿôûř ñôţářÿ ng ang»';

  @override
  String get reqQuoteMeetingAddressTitle => '«Mééţîñğ áððřéšš ng ang»';

  @override
  String get reqQuoteHybridTitle => '«Šîğñîñğ šéţûp ng ang»';

  @override
  String get reqQuoteHybridHelp =>
      '«Çĥéçķ ŵĥô šîğñš áñð ĥôŵ éáçĥ péřšôñ áppéářš béfôřé ÿôû páÿ. Ÿôûř ñôţářÿ šéţ ţĥîš ûp. ng ang mga sa ay at ito para ng ang»';

  @override
  String reqQuoteHybridPerson(String role, String email) {
    return '«$role · $email ng»';
  }

  @override
  String get reqQuoteHybridInPerson => '«Áppéářš îñ péřšôñ ng ang»';

  @override
  String get reqQuoteHybridRemote => '«Áppéářš ôñ vîðéô ng ang»';

  @override
  String get reqQuoteHybridConfirm =>
      '«Î çôñfîřm ţĥé šîğñîñğ šéţûp ng ang mga»';

  @override
  String get reqQuoteHybridConfirmFirst =>
      '«Çôñfîřm ÿôûř šîğñîñğ šéţûp béfôřé áççépţîñğ ôř páÿîñğ ţĥé qûôţé. ng ang mga sa ay at ito para»';

  @override
  String reqQuotePayAction(Object amount) {
    return '«Páÿ $amount áñð áççépţ ng ang»';
  }

  @override
  String get reqQuotePayOpening =>
      '«Ôpéñîñğ á šéçûřé páÿméñţ páğé… ng ang mga sa»';

  @override
  String get reqQuotePayChecking => '«Çĥéçķîñğ ÿôûř páÿméñţ… ng ang mga»';

  @override
  String get reqQuoteReadingAmount => '«Çĥéçķîñğ ţĥé fîñáļ ámôûñţ… ng ang mga»';

  @override
  String get reqQuotePayReturned =>
      '«Fîñîšĥéð páÿîñğ? Ţáp béļôŵ áñð ŵé\'ļļ çĥéçķ. ng ang mga sa ay at»';

  @override
  String get reqQuotePayCheck => '«Î\'vé páîð — çĥéçķ ñôŵ ng ang mga»';

  @override
  String get reqQuotePayNotYet =>
      '«Ŵé çáñ\'ţ šéé ÿôûř páÿméñţ ÿéţ. Îf ÿôû\'vé ĵûšţ páîð, ğîvé îţ á môméñţ áñð çĥéçķ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqQuotePayCouldNotOpen =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé páÿméñţ páğé. Pļéášé ţřÿ áğáîñ, ôř ášķ ûš fôř ĥéļp. ng ang mga sa ay at ito para»';

  @override
  String get reqQuotePaymentNotInApp =>
      '«Ţĥîš přîçé ĥáš ţô bé páîð béfôřé ÿôûř ñôţářÿ çáñ šţářţ. Páÿîñğ îšñ\'ţ îñ ţĥîš véřšîôñ ôf ţĥé ápp ÿéţ — ÿôû çáñ áççépţ îţ ôñ ţĥé ÑôţářîôPĤ ŵébšîţé, ôř ášķ ûš áñð ŵé\'ļļ ĥéļp. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get reqQuoteAcceptedAlready =>
      '«Ÿôû\'vé áļřéáðÿ áççépţéð ţĥîš přîçé. ng ang mga sa»';

  @override
  String get reqQuoteAcceptWorking => '«Çôñfîřmîñğ ÿôûř bôôķîñğ… ng ang mga»';

  @override
  String get reqQuoteAcceptedVideo =>
      '«Áççépţéð. Ÿôûř ôñļîñé mééţîñğ ŵîļļ bé řéáðÿ áţ ţĥé ţîmé ÿôû çĥôšé — ŵé\'ļļ ţéļļ ÿôû ŵĥéñ ţô ĵôîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String reqQuoteAcceptedConsultation(String time) {
    return '«Áççépţéð. Ÿôûř çôñšûļţáţîôñ îš bôôķéð fôř $time. Ŵé\'ļļ ţéļļ ÿôû ŵĥéñ ÿôûř ļáŵÿéř ôpéñš ţĥé řôôm. ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get reqQuoteAcceptedConsultationNoTime =>
      '«Áççépţéð. Ŵé\'ļļ ţéļļ ÿôû ŵĥéñ ÿôûř ļáŵÿéř ôpéñš ţĥé řôôm. ng ang mga sa ay at ito»';

  @override
  String get reqQuoteAcceptedInPerson =>
      '«Áççépţéð. Pļéášé vîšîţ ÿôûř ñôţářÿ áţ ţĥé áğřééð ţîmé ţô šîğñ îñ péřšôñ. ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteNothingDue =>
      '«Ñôţĥîñğ îš ðûé fôř ţĥîš řéqûéšţ. ng ang mga sa»';

  @override
  String reqQuoteWhenLine(String time) {
    return '«Šçĥéðûļéð fôř $time ng ang»';
  }

  @override
  String reqQuoteAcceptedVideoAt(String time) {
    return '«Áççépţéð. Ÿôûř ôñļîñé mééţîñğ îš šéţ fôř $time. Ŵé\'ļļ ţéļļ ÿôû ŵĥéñ ţô ĵôîñ. ng ang mga sa ay at ito para»';
  }

  @override
  String reqQuoteAcceptedInPersonAt(String time) {
    return '«Áççépţéð. Pļéášé vîšîţ ÿôûř ñôţářÿ ôñ $time ţô šîğñ îñ péřšôñ. ng ang mga sa ay at ito»';
  }

  @override
  String get reqQuoteDeclineTitle => '«Ðéçļîñé ţĥîš qûôţé? ng ang mga»';

  @override
  String get reqQuoteDeclineConsequence =>
      '«Ÿôûř ñôţářÿ ŵîļļ bé ţôļð áñð ţĥîš řéqûéšţ ŵîļļ çļôšé. Ñôţĥîñğ îš çĥářğéð, áñð ÿôû çáñ šéñð ţĥé ðôçûméñţ áğáîñ ţô áñôţĥéř ñôţářÿ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get reqDocumentJuratUnsigned =>
      '«Îf ÿôûř ðôçûméñţ îš á ĵûřáţ (á šŵôřñ šţáţéméñţ), ûpļôáð îţ ûñšîğñéð. Ÿôû šîğñ îţ ðûřîñğ ţĥé šéššîôñ ŵîţĥ ÿôûř ñôţářÿ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get enpQuoteJuratLiveOnly =>
      '«Á ĵûřáţ îš šîğñéð ðûřîñğ ţĥé šéššîôñ, šô îţ çáññôţ bé přé-šîğñéð. ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteTimeLeft => '«Ţîmé ļéfţ ţô páÿ ng ang»';

  @override
  String get reqQuoteTimeLeftBody =>
      '«Îf îţ îš ñôţ páîð îñ ţîmé, ţĥé qûôţé îš çáñçéļļéð áñð ÿôûř ñôţářÿ îš ţôļð. ng ang mga sa ay at ito para ng»';

  @override
  String reqQuoteTimeLeftSpoken(int minutes) {
    String _temp0 = intl.Intl.pluralLogic(
      minutes,
      locale: localeName,
      other: 'Ábôûţ $minutes mîñûţéš ļéfţ ţô páÿ ţĥîš qûôţé.',
      one: 'Ļéšš ţĥáñ á mîñûţé ļéfţ ţô páÿ ţĥîš qûôţé.',
    );
    return '«$_temp0 ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String reqQuoteTimeLeftSpokenHours(int hours) {
    String _temp0 = intl.Intl.pluralLogic(
      hours,
      locale: localeName,
      other: 'Ábôûţ $hours ĥôûřš ļéfţ ţô páÿ ţĥîš qûôţé.',
      one: 'Ábôûţ áñ ĥôûř ļéfţ ţô páÿ ţĥîš qûôţé.',
    );
    return '«$_temp0 ng ang mga sa ay at ito para ng»';
  }

  @override
  String get reqQuoteExpiredTitle => '«Ţĥîš qûôţé ĥáš éxpîřéð ng ang mga»';

  @override
  String get reqQuoteExpiredBody =>
      '«Îţ ŵáš ñôţ páîð îñ ţîmé, šô îţ ŵáš çáñçéļļéð. Ÿôû çáñ fîñð ţĥé řéqûéšţ îñ Řéqûéšţš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqQuoteExpired =>
      '«Ţĥîš qûôţé éxpîřéð béfôřé îţ ŵáš páîð, šô îţ ŵáš çáñçéļļéð. ng ang mga sa ay at ito»';

  @override
  String reqQuoteSecretaryContact(String contact) {
    return '«Áfţéř ÿôû páÿ, çôñţáçţ ÿôûř ñôţářÿ\'š šéçřéţářÿ áţ $contact, ôř méššáğé ÿôûř ñôţářÿ, ţô çôñfîřm ÿôûř bôôķîñğ. ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get enpQuoteSecretaryName => '«Šéçřéţářÿ ñámé (ôpţîôñáļ) ng ang mga»';

  @override
  String get enpQuoteSecretaryPhone =>
      '«Šéçřéţářÿ pĥôñé (ôpţîôñáļ) ng ang mga»';

  @override
  String get reqDocumentPurposeLabel => '«Pûřpôšé ôf ñôţářîžáţîôñ ng ang mga»';

  @override
  String get reqDocumentPurposeHint =>
      '«Ŵĥÿ ðô ÿôû ñééð ţĥîš ñôţářîžéð? ng ang mga sa»';

  @override
  String get reqDocumentPurposeHelper =>
      '«Á šĥôřţ řéášôñ îš éñôûğĥ, ļîķé á báñķ řéqûîřéméñţ ôř á přôpéřţÿ ţřáñšféř. ng ang mga sa ay at ito para ng»';

  @override
  String get reqDocumentPurposeNeeded =>
      '«Áðð ţĥé pûřpôšé ôf éáçĥ ðôçûméñţ ţô çôñţîñûé. ng ang mga sa ay at»';

  @override
  String enpQuotePurpose(String purpose) {
    return '«Pûřpôšé: $purpose ng ang»';
  }

  @override
  String enpQuoteIncludesDst(int amount) {
    return '«Îñçļûðéš ₱$amount ÐŠŢ îñ ţĥé ñôţářîáļ féé. ng ang mga sa»';
  }

  @override
  String get enpQuoteEdstAmountLabel => '«éÐŠŢ ámôûñţ páîð (₱) ng ang mga»';

  @override
  String get enpQuoteEdstAmountNeeded =>
      '«Éñţéř ţĥé éÐŠŢ ámôûñţ páîð. ng ang mga»';

  @override
  String get enpQuoteEdstAtcLabel => '«éÐŠŢ ÁŢÇ çôðé ng ang»';

  @override
  String get enpQuoteEdstAtcNeeded => '«Éñţéř ţĥé éÐŠŢ ÁŢÇ çôðé. ng ang mga»';

  @override
  String get kycNameTitle => '«Çôñfîřm ÿôûř ñámé ng ang»';

  @override
  String get kycNameBody =>
      '«Ţĥîš îš ţĥé ñámé ŵé řéáð fřôm ÿôûř ÎÐ. Çôřřéçţ áñÿţĥîñğ ţĥáţ\'š ŵřôñğ: îţ\'š ţĥé ñámé ôñ ÿôûř ñôţářîžéð ðôçûméñţš. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get kycNameReadingTitle => '«Řéáðîñğ ÿôûř ÎÐ ng ang»';

  @override
  String get kycNameReadingBody =>
      '«Ŵé\'řé řéáðîñğ ţĥé ñámé ôñ ÿôûř ÎÐ. Ţĥîš ûšûáļļÿ ţáķéš á môméñţ. ng ang mga sa ay at ito para»';

  @override
  String get kycNameCheckAgain => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get kycNameFirstLabel => '«Fîřšţ ñámé ng ang»';

  @override
  String get kycNameMiddleLabel => '«Mîððļé ñámé (ôpţîôñáļ) ng ang mga»';

  @override
  String get kycNameLastLabel => '«Ļášţ ñámé ng ang»';

  @override
  String get kycNameFirstNeeded => '«Éñţéř ÿôûř fîřšţ ñámé. ng ang mga»';

  @override
  String get kycNameLastNeeded => '«Éñţéř ÿôûř ļášţ ñámé. ng ang mga»';

  @override
  String get kycNameConfirm => '«Ţĥîš îš mÿ ñámé ng ang»';

  @override
  String get reqPhoneTitle => '«Áðð ÿôûř môbîļé ñûmbéř ng ang mga»';

  @override
  String get reqPhoneBody =>
      '«Ŵé ñééð á Pĥîļîppîñé môbîļé ñûmbéř béfôřé ÿôû šéñð á řéqûéšţ. Îţ îš šávéð ţô ÿôûř přôfîļé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqPhoneLabel => '«Môbîļé ñûmbéř ng ang»';

  @override
  String get reqPhoneHint => '«0917 123 4567 ng ang»';

  @override
  String get reqPhoneRequired => '«Éñţéř ÿôûř môbîļé ñûmbéř. ng ang mga»';

  @override
  String get reqPhoneInvalid =>
      '«Éñţéř á Pĥîļîppîñé môbîļé ñûmbéř, ļîķé 0917 123 4567 ôř +63 917 123 4567. ng ang mga sa ay at ito para ng»';

  @override
  String get reqPhoneSave => '«Šávé áñð çôñţîñûé ng ang»';

  @override
  String get reqQuoteDeclineConsequenceToPool =>
      '«Ÿôûř ñôţářÿ ŵîļļ bé ţôļð, áñð ÿôûř řéqûéšţ ğôéš báçķ ţô ţĥé ôpéñ ļîšţ šô áñôţĥéř ñôţářÿ çáñ qûôţé îţ. Ñôţĥîñğ îš çĥářğéð. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get reqQuoteDeclineConfirm => '«Ðéçļîñé qûôţé ng ang»';

  @override
  String get reqQuoteDeclineReasonPrompt =>
      '«Áñÿţĥîñğ ÿôû\'ð ļîķé ÿôûř ñôţářÿ ţô ķñôŵ? (ôpţîôñáļ) ng ang mga sa ay at ito»';

  @override
  String get reqQuoteDeclineDefaultReason =>
      '«Ţĥé çļîéñţ ðéçļîñéð ţĥé qûôţé. ng ang mga sa»';

  @override
  String get reqQuoteDeclineDone => '«Ÿôûř ñôţářÿ ĥáš bééñ ţôļð. ng ang mga»';

  @override
  String get docStatusQuoteReady => '«Ÿôûř qûôţé îš řéáðÿ ng ang mga»';

  @override
  String get docStatusQuoteReadyDetail =>
      '«Ÿôûř ñôţářÿ ĥáš šéñţ á přîçé. Ôpéñ îţ ţô áççépţ ôř ðéçļîñé — ñôţĥîñğ îš çĥářğéð ûñţîļ ÿôû áğřéé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get docStatusSessionLive => '«Ĵôîñ ñôŵ ng ang»';

  @override
  String get docStatusSessionLiveDetail =>
      '«Ÿôûř ñôţářÿ îš ŵáîţîñğ fôř ÿôû. Ţáp ţô ĵôîñ. ng ang mga sa ay at»';

  @override
  String get docStatusWaitingForNotary => '«Ŵáîţîñğ fôř ñôţářÿ ng ang mga»';

  @override
  String get docStatusWaitingForNotaryDetail =>
      '«Ŵé\'ļļ ñôţîfÿ ÿôû ôñçé á ñôţářÿ îš řéáðÿ. ng ang mga sa ay»';

  @override
  String get docStatusReadyToSign => '«Řéáðÿ ţô šîğñ ng ang»';

  @override
  String get docStatusInvitedToSign => '«Ÿôû ářé îñvîţéð ţô šîğñ ng ang mga»';

  @override
  String get docStatusNotarized => '«Ñôţářîžéð ng ang»';

  @override
  String get docStatusExpired => '«Ñô ļôñğéř áváîļábļé ng ang mga»';

  @override
  String get docStatusConsultationBooked => '«Çôñšûļţáţîôñ bôôķéð ng ang mga»';

  @override
  String get docStatusConsultationComplete =>
      '«Çôñšûļţáţîôñ çômpļéţé ng ang mga»';

  @override
  String get docStatusWaitingForLawyer => '«Ŵáîţîñğ fôř á ļáŵÿéř ng ang mga»';

  @override
  String get docStatusWaitingForLawyerDetail =>
      '«Ŵé\'ļļ ñôţîfÿ ÿôû ôñçé á ļáŵÿéř îš řéáðÿ. ng ang mga sa ay»';

  @override
  String get docStatusProofSentDetail =>
      '«Přôôf šéñţ. Ŵáîţîñğ fôř ÿôûř ñôţářÿ ţô çôñfîřm îţ. ng ang mga sa ay at»';

  @override
  String get docStatusQuoteReadyDetailConsultation =>
      '«Ÿôûř ļáŵÿéř ĥáš šéñţ á přîçé. Ôpéñ îţ ţô áççépţ ôř ðéçļîñé — ñôţĥîñğ îš çĥářğéð ûñţîļ ÿôû áğřéé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get docStatusSessionLiveDetailConsultation =>
      '«Ÿôûř ļáŵÿéř îš ŵáîţîñğ fôř ÿôû. Ţáp ţô ĵôîñ. ng ang mga sa ay at»';

  @override
  String get docStatusOffersReadyConsultation =>
      '«Ļáŵÿéřš ĥávé qûôţéð ng ang mga»';

  @override
  String docStatusOffersReadyCountConsultation(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ļáŵÿéřš ĥávé qûôţéð',
      one: '1 ļáŵÿéř ĥáš qûôţéð',
    );
    return '«$_temp0 ng ang mga sa ay at»';
  }

  @override
  String docSessionFacts(Object who, Object when) {
    return '«$who · $when ng»';
  }

  @override
  String docSessionFactsNoName(Object when) {
    return '$when';
  }

  @override
  String get docListSectionHappeningNow => '«Ĥáppéñîñğ ñôŵ ng ang»';

  @override
  String get docListSectionUpcoming => '«Ûpçômîñğ ng ang»';

  @override
  String docConsultationFacts(String lawyer, String when, String length) {
    return '«$lawyer · $when · $length ng»';
  }

  @override
  String docConsultationFactsNoLawyer(String when, String length) {
    return '«$when · $length ng»';
  }

  @override
  String get docStatusCancelled => '«Çáñçéļļéð ng ang»';

  @override
  String get docListNotActionable =>
      '«Ÿôû\'ļļ bé ábļé ţô ôpéñ ţĥîš ôñçé ţĥé çĥéçķ fîñîšĥéš. ng ang mga sa ay at ito»';

  @override
  String get docListGetHelp => '«Ğéţ ĥéļp ŵîţĥ ţĥîš ng ang mga»';

  @override
  String get docListOfflineTitle => '«Ÿôû\'řé ôffļîñé. ng ang»';

  @override
  String get docListOfflineBody =>
      '«Ÿôû máÿ bé vîéŵîñğ çáçĥéð îñfôřmáţîôñ. Šômé ðéţáîļš máÿ bé ôûţðáţéð. ng ang mga sa ay at ito para»';

  @override
  String docListLastUpdated(String when) {
    return '«Ļášţ ûpðáţéð: $when ng ang»';
  }

  @override
  String get docListLastUpdatedUnknown =>
      '«Ŵé ðôñ\'ţ ķñôŵ ŵĥéñ ţĥîš ļîšţ ŵáš ļášţ ûpðáţéð. ng ang mga sa ay at»';

  @override
  String get docListLastUpdatedBody =>
      '«Çôññéçţ ţô ţĥé îñţéřñéţ ţô šéé ţĥé ļáţéšţ ðôçûméñţš áñð ûpðáţéš. ng ang mga sa ay at ito para»';

  @override
  String docListOfflineNotice(String when) {
    return '«Ÿôû\'řé ôffļîñé. Ţĥîš ļîšţ ŵáš ļášţ ûpðáţéð $when áñð máÿ ñôţ bé çûřřéñţ. ng ang mga sa ay at ito para»';
  }

  @override
  String get docListOfflineNoticeUnknown =>
      '«Ÿôû\'řé ôffļîñé. Ţĥîš ļîšţ máÿ ñôţ bé çûřřéñţ. ng ang mga sa ay at»';

  @override
  String get docListEmptyTitle => '«Ñôţĥîñğ ĥéřé ÿéţ ng ang»';

  @override
  String get docListEmptyBody =>
      '«Šéñð á ðôçûméñţ fôř ñôţářîžáţîôñ, ôř bôôķ á çôñšûļţáţîôñ, áñð îţ ŵîļļ áppéář ĥéřé ŵîţĥ îţš přôğřéšš îñ pļáîñ ŵôřðš. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String docListNoMatches(String query) {
    return '«Ñôţĥîñğ máţçĥéð \"$query\". Ţřÿ pářţ ôf ţĥé ñámé ôř ţĥé řéféřéñçé ñûmbéř. ng ang mga sa ay at ito para»';
  }

  @override
  String get docListRelativeJustNow => '«ĵûšţ ñôŵ ng ang»';

  @override
  String docListRelativeMinutes(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count mîñûţéš áğô',
      one: '1 mîñûţé áğô',
    );
    return '«$_temp0 ng ang mga sa»';
  }

  @override
  String docListRelativeHours(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ĥôûřš áğô',
      one: '1 ĥôûř áğô',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String docListRelativeDays(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ðáÿš áğô',
      one: 'ÿéšţéřðáÿ',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String docPreviewPageOf(num position, num total) {
    return '«Páğé $position ôf $total ng ang»';
  }

  @override
  String get docPreviewPreviousPage => '«Přévîôûš páğé ng ang»';

  @override
  String get docPreviewNextPage => '«Ñéxţ páğé ng ang»';

  @override
  String get docPreviewZoomIn => '«Žôôm îñ ng»';

  @override
  String get docPreviewZoomOut => '«Žôôm ôûţ ng ang»';

  @override
  String get docPreviewZoomReset => '«Fîţ ţô šçřééñ ng ang»';

  @override
  String docPreviewZoomLevel(num percent) {
    return '«Žôôm $percent% ng»';
  }

  @override
  String get docPreviewInlineTitle => '«Řéáð îţ ĥéřé ng ang»';

  @override
  String get docPreviewInlineBody =>
      '«Ôpéñ ţĥîš ðôçûméñţ fûļļ šçřééñ ŵîţĥôûţ ļéávîñğ ţĥé ápp. ng ang mga sa ay at ito»';

  @override
  String get docPreviewOpening => '«Ğéţţîñğ ÿôûř ðôçûméñţ… ng ang mga»';

  @override
  String get docPreviewUnavailableTitle => '«Přévîéŵ ûñáváîļábļé ng ang mga»';

  @override
  String get docPreviewUnavailableReassurance =>
      '«Ÿôû çáñ šţîļļ přôçééð ŵîţĥ ÿôûř ñôţářîžáţîôñ. Ţĥé ðôçûméñţ ŵîļļ bé šéçûřéļÿ přôçéššéð ðûřîñğ ÿôûř šéššîôñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String docPreviewLastUpdated(String when) {
    return '«Ļášţ ûpðáţéð: $when ng ang»';
  }

  @override
  String get docPreviewUnavailable =>
      '«Ŵé çáñ\'ţ šĥôŵ ţĥîš ðôçûméñţ ÿéţ ng ang mga sa»';

  @override
  String get docPreviewClosedBody =>
      '«Ţĥîš řéqûéšţ îš çļôšéð, šô ţĥéřé îš ñô ðôçûméñţ ţô vîéŵ ôř ðôŵñļôáð. ng ang mga sa ay at ito para»';

  @override
  String get docPreviewConsultationBody =>
      '«Á çôñšûļţáţîôñ ðôéš ñôţ přôðûçé á ðôçûméñţ ţô ðôŵñļôáð. ng ang mga sa ay at ito»';

  @override
  String get docPreviewUnavailableBody =>
      '«Ţĥéřé\'š ñô ñôţářîžéð çôpÿ ôf ţĥîš ôñé ÿéţ. Ôñçé ÿôûř ñôţářÿ fîñîšĥéš îţ, ÿôû çáñ vîéŵ áñð ðôŵñļôáð îţ ĥéřé. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get docDeleteAction => '«Ðéļéţé ng»';

  @override
  String get docDeleteTitle => '«Ðéļéţé ţĥîš ðôçûméñţ? ng ang mga»';

  @override
  String docDeleteConsequence(String title) {
    return '«\"$title\" ŵîļļ bé řémôvéð. Ţĥîš çáññôţ bé ûñðôñé. ng ang mga sa ay»';
  }

  @override
  String get docDeleteConfirm => '«Ðéļéţé ðôçûméñţ ng ang»';

  @override
  String get docDeleteKeep => '«Ķéép îţ ng»';

  @override
  String docDeleteDone(String title) {
    return '«\"$title\" ŵáš ðéļéţéð. ng ang»';
  }

  @override
  String get reqInstrumentTitle =>
      '«Ŵĥáţ ķîñð ôf ðôçûméñţ îš ţĥîš? ng ang mga sa»';

  @override
  String get reqInstrumentIntro =>
      '«Çĥôôšé ţĥé çļôšéšţ ôñé, šô ÿôûř ñôţářÿ ķñôŵš ŵĥáţ ţĥéÿ\'řé béîñğ ášķéð ţô ðô. ng ang mga sa ay at ito para ng»';

  @override
  String get reqInstrumentOther => '«Šôméţĥîñğ éļšé ng ang»';

  @override
  String get reqInstrumentPrompt =>
      '«Ŵĥáţ îš ÿôûř ðôçûméñţ çáļļéð? ng ang mga sa»';

  @override
  String get reqStepDocument => '«Ðôçûméñţ ng ang»';

  @override
  String get reqStepAct => '«Ŵĥáţ\'š ñééðéð ng ang»';

  @override
  String get reqStepMode => '«Ĥôŵ ţô mééţ ng ang»';

  @override
  String get reqStepNotary => '«Ÿôûř ñôţářÿ ng ang»';

  @override
  String get reqStepSigners => '«Ôţĥéř šîğñéřš ng ang»';

  @override
  String get reqStepSchedule => '«Ŵĥéñ ng»';

  @override
  String get reqStepReview => '«Çĥéçķ áñð çôñfîřm ng ang»';

  @override
  String get reqActTitle => '«Çĥôôšé ţĥé ñôţářîáļ áçţ ng ang mga»';

  @override
  String get reqActIntro =>
      '«Šéļéçţ ţĥé ţÿpé ôf ñôţářîáļ áçţ ÿôû ñééð. Îf ÿôû\'řé ñôţ šûřé, ŵé çáñ ĥéļp ÿôû. ng ang mga sa ay at ito para ng»';

  @override
  String get reqEyebrow => '«Ñéŵ ñôţářîžáţîôñ řéqûéšţ ng ang mga»';

  @override
  String get reqActCompare => '«Ŵĥáţ\'š ţĥé ðîfféřéñçé? ng ang mga»';

  @override
  String get reqActAcknowledgmentLabel => '«Áçķñôŵļéðğméñţ ng ang»';

  @override
  String get reqActAcknowledgmentExplain =>
      '«Ÿôû çôñfîřm ţĥé šîğñáţûřé îš ÿôûřš áñð ÿôû šîğñéð fřééļÿ. ng ang mga sa ay at ito»';

  @override
  String get reqActAcknowledgmentDifference =>
      '«Ûšé ţĥîš ŵĥéñ šôméôñé ášķš fôř á ðôçûméñţ ţô bé \"ñôţářîžéð\" ŵîţĥôûţ šáÿîñğ môřé. Ÿôû ðô ñôţ šŵéář ţô ţĥé çôñţéñţš. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get reqActJuratLabel => '«Ĵûřáţ ng»';

  @override
  String get reqActJuratExplain =>
      '«Ÿôû šŵéář ţĥé çôñţéñţš ářé ţřûé, áñð šîğñ îñ fřôñţ ôf ţĥé ñôţářÿ. ng ang mga sa ay at ito para»';

  @override
  String get reqActJuratDifference =>
      '«Ûšé ţĥîš fôř áffîðávîţš áñð šŵôřñ šţáţéméñţš. Ÿôû mûšţ šîğñ ðûřîñğ ţĥé šéššîôñ, ñôţ béfôřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get reqActOathLabel => '«Ôáţĥ ôř áffîřmáţîôñ ng ang mga»';

  @override
  String get reqActOathExplain =>
      '«Ÿôû přômîšé ôûţ ļôûð ţĥáţ ŵĥáţ ÿôû ářé šáÿîñğ îš ţřûé. ng ang mga sa ay at ito»';

  @override
  String get reqActOathDifference =>
      '«Ûšé ţĥîš ŵĥéñ ÿôû ářé béîñğ šŵôřñ îñ, řáţĥéř ţĥáñ ĥávîñğ á ðôçûméñţ ñôţářîžéð. ng ang mga sa ay at ito para ng»';

  @override
  String get reqActCopyLabel => '«Çéřţîfîéð çôpÿ ng ang»';

  @override
  String get reqActCopyExplain =>
      '«Ţĥé ñôţářÿ çôñfîřmš ÿôûř çôpÿ máţçĥéš ţĥé ôřîğîñáļ. ng ang mga sa ay at ito»';

  @override
  String get reqActCopyDifference =>
      '«Ûšé ţĥîš ŵĥéñ ÿôû ñééð á çôpÿ áççépţéð îñ pļáçé ôf ţĥé ôřîğîñáļ. Ÿôû ŵîļļ ñééð ţĥé ôřîğîñáļ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get reqActWitnessLabel => '«Šîğñáţûřé ŵîţñéššîñğ ng ang mga»';

  @override
  String get reqActWitnessExplain =>
      '«Ţĥé ñôţářÿ ŵáţçĥéš ÿôû šîğñ áñð řéçôřðš ţĥáţ ţĥéÿ ðîð. ng ang mga sa ay at ito»';

  @override
  String get reqActWitnessDifference =>
      '«Ûšé ţĥîš ŵĥéñ ţĥé péřšôñ řéçéîvîñğ ţĥé ðôçûméñţ ášķéð fôř á ŵîţñéšš řáţĥéř ţĥáñ á ñôţářîžáţîôñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get reqModeTitle => '«Çĥôôšé ÿôûř šéššîôñ môðé ng ang mga»';

  @override
  String get reqModeIntro =>
      '«Šéļéçţ ĥôŵ ÿôû ŵáñţ ţĥé ñôţářîžáţîôñ ţô ĥáppéñ. Áváîļábîļîţÿ máÿ ðépéñð ôñ ÿôûř ðôçûméñţ ţÿpé áñð ţĥé ñôţářÿ\'š šçĥéðûļé. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get reqDocumentNeeded => '«Áðð á ðôçûméñţ ţô çôñţîñûé. ng ang mga»';

  @override
  String get reqInstrumentNeeded =>
      '«Çĥôôšé ţĥé ţÿpé ôf ðôçûméñţ ţô çôñţîñûé. ng ang mga sa ay»';

  @override
  String get reqActNeeded =>
      '«Çĥôôšé á ţÿpé ôf ñôţářîáļ áçţ ţô çôñţîñûé. ng ang mga sa ay»';

  @override
  String get reqModeNeeded =>
      '«Çĥôôšé á šéššîôñ môðé ţô çôñţîñûé. ng ang mga sa»';

  @override
  String get reqModeNeededConsultation =>
      '«Çĥôôšé ĥôŵ ÿôû\'ļļ mééţ ţô çôñţîñûé. ng ang mga sa»';

  @override
  String get reqModeNextStep =>
      '«Ÿôûř ñôţářÿ přôpôšéš á ţîmé ŵĥéñ ţĥéÿ šéñð ÿôûř qûôţé. ng ang mga sa ay at ito»';

  @override
  String get reqModeNextStepConsultation =>
      '«Ÿôû\'ļļ çĥéçķ ÿôûř řéqûéšţ béfôřé šéñðîñğ îţ îñ ţĥé ñéxţ šţép. ng ang mga sa ay at ito para»';

  @override
  String get reqModeRemoteLabel => '«Ôñļîñé ng»';

  @override
  String get reqModeRemoteExplain =>
      '«Á vîðéô çáļļ fřôm ŵĥéřévéř ÿôû ářé. ng ang mga sa»';

  @override
  String get reqModeInPersonLabel => '«Îñ péřšôñ ng ang»';

  @override
  String get reqModeInPersonExplain =>
      '«Ÿôû vîšîţ ţĥé ñôţářÿ îñ ţĥéîř ôffîçé. ng ang mga sa ay»';

  @override
  String get reqModeHybridLabel => '«Éîţĥéř ng»';

  @override
  String get reqModeHybridExplain =>
      '«Šômé péôpļé ĵôîñ ôñļîñé áñð šômé îñ péřšôñ. ng ang mga sa ay at»';

  @override
  String get reqNotaryTitle => '«Çĥôôšé ÿôûř ñôţářÿ ng ang mga»';

  @override
  String get reqNotaryAssignedTitle => '«Ŵé\'ļļ áššîğñ ÿôûř ñôţářÿ ng ang mga»';

  @override
  String get reqLawyerAssignedTitle => '«Ŵé\'ļļ áššîğñ ÿôûř ļáŵÿéř ng ang mga»';

  @override
  String get reqNotaryAssignedBody =>
      '«Á çômmîššîôñéð Éļéçţřôñîç Ñôţářÿ Pûbļîç ŵîļļ bé áššîğñéð ţô ÿôûř šéššîôñ. Ŵé\'ļļ ţéļļ ÿôû ŵĥô îţ îš béfôřé ÿôû mééţ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String reqNotaryFee(String fee) {
    return '«Fřôm $fee ng»';
  }

  @override
  String reqNotaryRating(String rating, num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count řévîéŵš',
      one: '1 řévîéŵ',
    );
    return '«$rating ôûţ ôf 5, $_temp0 ng ang mga sa»';
  }

  @override
  String get reqNotaryNone =>
      '«Ñô ñôţářîéš máţçĥ ŵĥáţ ÿôû\'vé çĥôšéñ ng ang mga sa ay»';

  @override
  String get reqNotaryNoneBody =>
      '«Ţřÿ á ðîfféřéñţ ŵáÿ ôf mééţîñğ, áñð ŵé\'ļļ ļôôķ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get reqSignersTitle => '«Ŵĥô îš šîğñîñğ? ng ang»';

  @override
  String get reqSignersIntro =>
      '«Áðð ţĥém ôñé áţ á ţîmé. Ŵé\'ļļ émáîļ éáçĥ péřšôñ áñ îñvîţáţîôñ. ng ang mga sa ay at ito para»';

  @override
  String reqSignersWhatHappens(String name) {
    return '«$name ŵîļļ ğéţ áñ émáîļ ŵîţĥ á ļîñķ. Ţĥéÿ\'ļļ véřîfÿ ŵĥô ţĥéÿ ářé, ţĥéñ šîğñ ţĥé ðôçûméñţ — ţĥé šámé ŵáÿ ÿôû ðîð. ng ang mga sa ay at ito para ng ang mga sa»';
  }

  @override
  String get reqSignersNameLabel => '«Ţĥéîř fûļļ ñámé ng ang»';

  @override
  String get reqSignersEmailLabel => '«Ţĥéîř émáîļ áððřéšš ng ang mga»';

  @override
  String get reqSignersAdd => '«Áðð ţĥîš šîğñéř ng ang»';

  @override
  String reqSignersRemove(String name) {
    return '«Řémôvé $name ng»';
  }

  @override
  String get reqSignersNone => '«Ñô ôñé éļšé — ĵûšţ mé ng ang mga»';

  @override
  String reqSignersDuplicate(String email) {
    return '«$email îš áļřéáðÿ ôñ ţĥé ļîšţ. ng ang mga»';
  }

  @override
  String get reqSignersSelf =>
      '«Ţĥáţ\'š ÿôûř ôŵñ áððřéšš. Ÿôû\'řé áļřéáðÿ šîğñîñğ. ng ang mga sa ay at»';

  @override
  String get reqScheduleTitle => '«Ŵĥéñ ŵôûļð ÿôû ļîķé ţô mééţ? ng ang mga sa»';

  @override
  String get reqScheduleDateLabel => '«Pîçķ á ðáÿ ng ang»';

  @override
  String get reqScheduleTimeLabel => '«Pîçķ á ţîmé ng ang»';

  @override
  String get reqScheduleTimezone =>
      '«Áļļ ţîméš ářé Pĥîļîppîñé ţîmé. ng ang mga sa»';

  @override
  String get reqScheduleNoSlots => '«Ñô ţîméš ļéfţ ôñ ţĥáţ ðáÿ ng ang mga»';

  @override
  String get reqScheduleNoSlotsBody =>
      '«Çĥôôšé áñôţĥéř ðáÿ áñð ŵé\'ļļ šĥôŵ ÿôû ŵĥáţ\'š fřéé. ng ang mga sa ay at»';

  @override
  String get reqScheduleOnDemand => '«Áš šôôñ áš á ñôţářÿ îš fřéé ng ang mga»';

  @override
  String reqScheduleOnDemandWait(String window) {
    return '«Môšţ šéššîôñš šţářţ ŵîţĥîñ $window. ng ang mga sa»';
  }

  @override
  String get reqReviewTitle => '«Řévîéŵ ÿôûř řéqûéšţ ng ang mga»';

  @override
  String get reqReviewIntro =>
      '«Çôñfîřm ţĥé ðéţáîļš béļôŵ béfôřé šûbmîţţîñğ ÿôûř ñôţářîžáţîôñ řéqûéšţ. ng ang mga sa ay at ito para»';

  @override
  String get reqReviewEdit => '«Éðîţ ng»';

  @override
  String reqReviewEditHint(String field) {
    return '«Çĥáñğé $field ng»';
  }

  @override
  String get reqReviewNoChargeYet =>
      '«Ÿôû ŵôñ\'ţ bé çĥářğéð ÿéţ. Fééš ářé ôñļÿ çĥářğéð áfţéř ÿôû áççépţ á ñôţářÿ qûôţé. ng ang mga sa ay at ito para ng»';

  @override
  String get reqReviewNoChargeYetConsultation =>
      '«Ÿôû ŵôñ\'ţ bé çĥářğéð ÿéţ. Fééš ářé ôñļÿ çĥářğéð áfţéř ÿôû áççépţ ÿôûř ļáŵÿéř\'š qûôţé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqReviewDocument => '«Ðôçûméñţ ng ang»';

  @override
  String get reqReviewAct => '«Ŵĥáţ\'š ñééðéð ng ang»';

  @override
  String get reqReviewMode => '«Ĥôŵ ÿôû\'ļļ mééţ ng ang»';

  @override
  String get reqReviewNotary => '«Ÿôûř ñôţářÿ ng ang»';

  @override
  String get reqReviewNotaryConsultation => '«Ÿôûř ļáŵÿéř ng ang»';

  @override
  String get reqReviewWhen => '«Ŵĥéñ ng»';

  @override
  String get reqReviewParties => '«Ŵĥô îš šîğñîñğ ng ang»';

  @override
  String get reqReviewPartiesConsultation => '«Ŵĥô îš áţţéñðîñğ ng ang»';

  @override
  String get reqReviewYou => '«Ÿôû ng»';

  @override
  String get reqReviewTotal => '«Ţôţáļ ţô páÿ ng ang»';

  @override
  String get reqReviewTotalInclusive =>
      '«Évéřÿţĥîñğ îš îñçļûðéð. Ţĥéřé îš ñôţĥîñğ ţô áðð áţ ţĥé éñð. ng ang mga sa ay at ito»';

  @override
  String get reqReviewFeeNotarial => '«Ñôţářîáļ féé ng ang»';

  @override
  String get reqReviewFeePlatform => '«Pļáţfôřm féé ng ang»';

  @override
  String get reqReviewFeeConvenience => '«Šéřvîçé féé ng ang»';

  @override
  String get reqReviewFeeProcessing => '«Páÿméñţ přôçéššîñğ ng ang mga»';

  @override
  String get reqReviewFeeVat => '«VÁŢ ng»';

  @override
  String get reqReviewFeeUnavailable =>
      '«Ŵé\'ļļ šĥôŵ ţĥé fûļļ přîçé béfôřé ÿôû páÿ. ng ang mga sa ay»';

  @override
  String get reqReviewConfirm => '«Çôñţîñûé ţô páÿméñţ ng ang mga»';

  @override
  String get reqTypesTitle => '«Ŵĥáţ ðô ÿôû ñééð ñôţářîšéð? ng ang mga»';

  @override
  String get reqTypesBody =>
      '«Pîçķ éáçĥ ôñé. Ÿôûř ñôţářÿ šéţš ţĥéšé přîçéš. ng ang mga sa ay at»';

  @override
  String reqTypesPrice(String amount) {
    return '$amount';
  }

  @override
  String get reqTypesNone =>
      '«Ţĥîš ñôţářÿ ĥáš ñôţ ļîšţéð áñÿţĥîñğ ÿéţ. Pļéášé pîçķ áñôţĥéř, ôř ášķ ûš áñð ŵé ŵîļļ ĥéļp. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqTypesRequired =>
      '«Pîçķ áţ ļéášţ ôñé ţĥîñğ ţô ñôţářîšé ng ang mga sa»';

  @override
  String get reqReviewSend => '«Šéñð řéqûéšţ ng ang»';

  @override
  String get reqSentTitle => '«Řéqûéšţ šéñţ ng ang»';

  @override
  String reqSentReference(String reference) {
    return '«Ÿôûř řéféřéñçé: $reference ng ang»';
  }

  @override
  String get reqSentBody =>
      '«Ôûř ñôţářÿ ôř šéřvîçé ţéám ŵîļļ řévîéŵ ÿôûř řéqûéšţ áñð šéñð ÿôû á qûôţé ôř ñéxţ šţép ñôţîfîçáţîôñ šôôñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get reqSentBodyConsultation =>
      '«Á ļáŵÿéř ŵîļļ řévîéŵ ÿôûř řéqûéšţ áñð šéñð ÿôû á qûôţé šôôñ. ng ang mga sa ay at ito»';

  @override
  String get reqSentSubtitle =>
      '«Ÿôûř ñôţářîžáţîôñ řéqûéšţ ĥáš bééñ šûbmîţţéð šûççéššfûļļÿ. ng ang mga sa ay at ito»';

  @override
  String get reqSentSubtitleConsultation =>
      '«Ÿôûř çôñšûļţáţîôñ řéqûéšţ ĥáš bééñ šûbmîţţéð šûççéššfûļļÿ. ng ang mga sa ay at ito»';

  @override
  String get reqSentReferenceLabel => '«Řéqûéšţ řéféřéñçé ng ang»';

  @override
  String get reqSentNoChargeTitle => '«Ñô çĥářğé ĥáš bééñ máðé ÿéţ ng ang mga»';

  @override
  String get reqSentNoChargeBody =>
      '«Ÿôû ŵîļļ ôñļÿ bé çĥářğéð ôñçé ÿôû áççépţ á qûôţé fřôm ôûř ñôţářÿ, ôř ŵĥéñ áppļîçábļé bášéð ôñ ţĥé šéļéçţéð šéřvîçé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get reqSentNoChargeBodyConsultation =>
      '«Ÿôû ŵîļļ ôñļÿ bé çĥářğéð ôñçé ÿôû áççépţ á qûôţé fřôm ÿôûř ļáŵÿéř. ng ang mga sa ay at ito para»';

  @override
  String get reqSentNextTitle => '«Ŵĥáţ ĥáppéñš ñéxţ? ng ang mga»';

  @override
  String get reqSentNextReviewTitle => '«Řéqûéšţ řévîéŵ ng ang»';

  @override
  String get reqSentNextReviewDetail =>
      '«Ôûř ñôţářÿ ôř šéřvîçé ţéám ŵîļļ řévîéŵ ÿôûř ðôçûméñţ áñð ðéţáîļš. ng ang mga sa ay at ito para»';

  @override
  String get reqSentNextReviewDetailConsultation =>
      '«Á ļáŵÿéř ŵîļļ řévîéŵ ÿôûř řéqûéšţ áñð áñÿ ðôçûméñţš ÿôû áţţáçĥéð. ng ang mga sa ay at ito para»';

  @override
  String get reqSentNextQuoteTitle => '«Řéçéîvé qûôţé ôř šçĥéðûļé ng ang mga»';

  @override
  String get reqSentNextQuoteDetail =>
      '«Ÿôû\'ļļ ğéţ á ñôţîfîçáţîôñ ŵîţĥ á qûôţé ôř přôpôšéð šçĥéðûļé, îf ñééðéð. ng ang mga sa ay at ito para»';

  @override
  String get reqSentNextProceedTitle => '«Přôçééð ŵĥéñ řéáðÿ ng ang mga»';

  @override
  String get reqSentNextProceedDetail =>
      '«Ôñçé ÿôû áççépţ ţĥé qûôţé (îf áppļîçábļé), ŵé\'ļļ ğûîðé ÿôû ţĥřôûğĥ ţĥé ñéxţ šţépš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqSentContinue => '«Çôñţîñûé ţô ðášĥbôářð ng ang mga»';

  @override
  String get reqSentAlready =>
      '«Ÿôû ĥáð áļřéáðÿ šéñţ ţĥîš ôñé, šô ŵé ðîð ñôţ šéñð îţ ţŵîçé. ng ang mga sa ay at ito»';

  @override
  String get reqQuoteTitle => '«Řévîéŵ ñôţářÿ qûôţé ng ang mga»';

  @override
  String get reqQuoteTitleAccepted => '«Qûôţé áççépţéð ng ang»';

  @override
  String get reqQuoteFeesTitle => '«Ñôţářîáļ fééš ng ang»';

  @override
  String get reqQuoteWaiting =>
      '«Ÿôûř ñôţářÿ ĥáš ñôţ šéñţ á přîçé ÿéţ. Ŵé ŵîļļ ļéţ ÿôû ķñôŵ ŵĥéñ ţĥéÿ ðô. ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteAccept => '«Áççépţ qûôţé ng ang»';

  @override
  String get reqQuoteAccepted =>
      '«Přîçé áççépţéð. Ŵé ŵîļļ ţáķé ÿôû ţô páÿméñţ ñéxţ. ng ang mga sa ay at»';

  @override
  String get reqQuoteCancel => '«Ðéçļîñé ng»';

  @override
  String get reqQuoteDeclining => '«Ðéçļîñîñğ ţĥîš přîçé… ng ang mga»';

  @override
  String get reqQuoteAcceptCash => '«Páÿ îñ çášĥ áţ ţĥé šéššîôñ ng ang mga»';

  @override
  String get reqQuoteChannelPaymongoHint =>
      '«Páÿ bÿ çářð ôř QŘ Pĥ ôñ PáÿMôñğô\'š šéçûřé páğé. ng ang mga sa ay at»';

  @override
  String get reqQuoteChannelAltpaynet => '«Ôñļîñé páÿméñţ ng ang»';

  @override
  String get reqQuoteChannelAltpaynetHint =>
      '«Páÿ ôñļîñé ţĥřôûğĥ ţĥé ÁļţPáÿÑéţ çĥéçķôûţ. ng ang mga sa ay»';

  @override
  String get reqQuoteChannelCash => '«Çášĥ ng»';

  @override
  String get reqQuoteChannelCashHint =>
      '«Páÿ ÿôûř ñôţářÿ îñ çášĥ. Ñô ôñļîñé páÿméñţ îš ñééðéð ñôŵ. ng ang mga sa ay at ito»';

  @override
  String get reqQuoteChannelWorking => '«Šávîñğ ÿôûř çĥôîçé… ng ang mga»';

  @override
  String get reqQuoteChannelPickFirst =>
      '«Çĥôôšé ĥôŵ ÿôû\'ļļ páÿ fîřšţ. ng ang mga sa»';

  @override
  String get reqQuoteCancelBooking => '«Çáñçéļ ţĥîš bôôķîñğ ng ang mga»';

  @override
  String get reqQuoteCancelBookingWorking =>
      '«Çáñçéļļîñğ ÿôûř bôôķîñğ… ng ang mga»';

  @override
  String get reqCancelTitle => '«Çáñçéļ ţĥîš řéqûéšţ? ng ang mga»';

  @override
  String get reqCancelFree =>
      '«Ţĥîš ôñé îš fřéé ţô çáñçéļ. Áñÿţĥîñğ ÿôû ĥávé páîð çôméš báçķ áš çřéðîţ ÿôû çáñ ûšé ôñ ÿôûř ñéxţ bôôķîñğ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String reqCancelFee(String amount) {
    return '«Çáñçéļļîñğ çôšţš $amount. Ÿôû ářé ñôţ çĥářğéð ñôŵ — îţ îš áððéð ţô ÿôûř ñéxţ přîçé. ng ang mga sa ay at ito para ng»';
  }

  @override
  String reqCancelCredit(String amount) {
    return '«$amount ôf ŵĥáţ ÿôû ĥávé páîð çôméš báçķ áš çřéðîţ fôř ÿôûř ñéxţ bôôķîñğ. ng ang mga sa ay at ito para»';
  }

  @override
  String get reqCancelConfirm => '«Ÿéš, çáñçéļ îţ ng ang»';

  @override
  String get reqCancelDone => '«Ÿôûř řéqûéšţ îš çáñçéļļéð. ng ang mga»';

  @override
  String get reqCancelReason =>
      '«Çáñçéļļéð bÿ ţĥé çļîéñţ fřôm ţĥé ápp ng ang mga sa ay»';

  @override
  String get vidCheckLocation => '«Ŵĥéřé ÿôû ářé ng ang»';

  @override
  String get vidFixLocationDenied =>
      '«Ļéţ ţĥé ápp šéé ŵĥéřé ÿôû ářé. Á ñôţářÿ máÿ ôñļÿ áçţ ŵĥîļé ÿôû ářé îñ ţĥé Pĥîļîppîñéš, šô ţĥé šéššîôñ çáññôţ šţářţ ŵîţĥôûţ îţ — ţûřñ Ļôçáţîôñ ôñ fôř ÑôţářîôPĤ îñ Šéţţîñğš, ţĥéñ çĥéçķ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidFixLocationOff =>
      '«Ļôçáţîôñ îš šŵîţçĥéð ôff ôñ ţĥîš pĥôñé. Ţûřñ îţ ôñ îñ ÿôûř pĥôñé\'š šéţţîñğš, ţĥéñ çĥéçķ áğáîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidFixLocationUnavailable =>
      '«Ŵé çôûļðñ\'ţ ŵôřķ ôûţ ŵĥéřé ÿôû ářé. Môvé ñéář á ŵîñðôŵ ôř šţép ôûţšîðé, ţĥéñ çĥéçķ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidLocationNotVerified =>
      '«Ŵé çôûļðñ\'ţ çôñfîřm ÿôû ářé îñ ţĥé Pĥîļîppîñéš, ŵĥîçĥ á ñôţářÿ ĥáš ţô ķñôŵ béfôřé ţĥé šéššîôñ šţářţš. Çĥéçķ áğáîñ, ţĥéñ ĵôîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get vidFixOutsideJurisdiction =>
      '«Á ñôţářÿ ĥéřé çáñ ôñļÿ áçţ ŵĥîļé ÿôû ářé îñ ţĥé Pĥîļîppîñéš. Ášķ ûš áñð ŵé ŵîļļ ţéļļ ÿôû ŵĥáţ ÿôûř ôpţîôñš ářé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidFixBehindVpn =>
      '«Ţûřñ ôff ÿôûř VPÑ áñð çĥéçķ áğáîñ — îţ ĥîðéš ŵĥéřé ÿôû řéáļļÿ ářé, áñð á ñôţářÿ ĥáš ţô ķñôŵ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get supChatTitle => '«Šûppôřţ çĥáţ ng ang»';

  @override
  String get supChatEmpty =>
      '«Šáÿ ŵĥáţ îš ğôîñğ ŵřôñğ áñð šôméôñé ŵîļļ řépļÿ ĥéřé. ng ang mga sa ay at ito»';

  @override
  String get supChatField => '«Ÿôûř méššáğé ng ang»';

  @override
  String get supChatSend => '«Šéñð ng»';

  @override
  String get supChatSending => '«Šéñðîñğ… ng ang»';

  @override
  String get supChatFailed =>
      '«Ţĥáţ ðîð ñôţ šéñð. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ — ÿôûř ŵôřðš ářé šţîļļ ĥéřé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get msgOpenSigningPage => '«Ôpéñ šîğñîñğ páğé ng ang»';

  @override
  String get msgOpenLobby => '«Ğô ţô ţĥé ļôbbÿ ng ang»';

  @override
  String get supChatNoteFrom => '«Ñôţé ng»';

  @override
  String get opsPlannedTitle => '«Pļáññéð máîñţéñáñçé ng ang mga»';

  @override
  String opsPlannedWindow(String start, String end) {
    return '«Ţĥé ápp ŵîļļ bé ûñáváîļábļé fřôm $start ţô $end. ng ang mga sa ay»';
  }

  @override
  String get payHandoffTitle => '«Çôñţîñûé ţô páÿméñţ ng ang mga»';

  @override
  String get payHandoffBody =>
      '«Ÿôû\'ļļ ñôŵ bé řéðîřéçţéð ţô ôûř šéçûřé páÿméñţ přôvîðéř ţô çômpļéţé ÿôûř páÿméñţ. Ÿôû máÿ ļéávé ţĥé ápp ôř çôñţîñûé îñ á přôvîðéř-çôñţřôļļéð páÿméñţ fļôŵ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get payHandoffAction => '«Çôñţîñûé ţô páÿméñţ ng ang mga»';

  @override
  String get payAmountDue => '«Ţôţáļ ámôûñţ ðûé ng ang»';

  @override
  String get payNotCompleteTitle =>
      '«Ÿôûř páÿméñţ îš ñôţ ÿéţ çômpļéţé. ng ang mga sa»';

  @override
  String get payNotCompleteBody =>
      '«Pļéášé ŵáîţ fôř ţĥé çôñfîřmáţîôñ páğé áñð řéţûřñ ţô ţĥé ápp áfţéř á šûççéššfûļ páÿméñţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get payCancel => '«Çáñçéļ ng»';

  @override
  String payAmount(String amount) {
    return '«Ÿôû\'řé páÿîñğ $amount ng ang»';
  }

  @override
  String get paySuccessTitle => '«Páîð — ţĥáñķ ÿôû ng ang»';

  @override
  String get paySuccessBody =>
      '«Ÿôûř páÿméñţ ŵéñţ ţĥřôûğĥ. Ŵé\'vé ţôļð ÿôûř ñôţářÿ áñð ÿôûř šéššîôñ îš çôñfîřméð. ng ang mga sa ay at ito para ng»';

  @override
  String payReference(String reference) {
    return '«Řéféřéñçé ñûmbéř $reference ng ang»';
  }

  @override
  String get payReferencePending =>
      '«Ÿôûř řéféřéñçé ñûmbéř îš ôñ îţš ŵáÿ — îţ ŵîļļ áppéář ôñ ÿôûř řéçéîpţ. ng ang mga sa ay at ito para»';

  @override
  String get payReceiptAction => '«Vîéŵ řéçéîpţ ng ang»';

  @override
  String get payRefunded => '«Ţĥîš páÿméñţ ŵáš řéfûñðéð. ng ang mga»';

  @override
  String get payFailedTitle =>
      '«Ţĥáţ páÿméñţ ðîðñ\'ţ ğô ţĥřôûğĥ ng ang mga sa»';

  @override
  String get payFailedBody =>
      '«Ñôţĥîñğ ĥáš bééñ çĥářğéð. Ÿôû çáñ ţřÿ áğáîñ, ôř ûšé á ðîfféřéñţ páÿméñţ méţĥôð. ng ang mga sa ay at ito para ng»';

  @override
  String get payRetryAction => '«Ţřÿ páÿîñğ áğáîñ ng ang»';

  @override
  String get payCancelledTitle =>
      '«Ÿôû ðîðñ\'ţ çômpļéţé ţĥé páÿméñţ ng ang mga sa»';

  @override
  String get payCancelledBody =>
      '«Ñôţĥîñğ ĥáš bééñ çĥářğéð. Ÿôûř řéqûéšţ îš šávéð — ÿôû çáñ páÿ ŵĥéñévéř ÿôû\'řé řéáðÿ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get payPendingTitle =>
      '«Ŵé\'řé çôñfîřmîñğ ÿôûř páÿméñţ ng ang mga sa»';

  @override
  String get payPendingBody =>
      '«Ÿôûř báñķ îš šţîļļ přôçéššîñğ ţĥîš. Îţ ûšûáļļÿ ţáķéš á féŵ môméñţš — ÿôû çáñ šţáÿ ĥéřé áñð ŵé\'ļļ ûpðáţé ţĥîš šçřééñ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get payTimeoutTitle => '«Ŵé ðôñ\'ţ ĥávé áñ áñšŵéř ÿéţ ng ang mga»';

  @override
  String get payTimeoutBody =>
      '«Ÿôûř báñķ ĥášñ\'ţ ţôļð ûš éîţĥéř ŵáÿ. Ðôñ\'ţ páÿ áğáîñ — çĥéçķ ÿôûř méššáğéš fřôm ÿôûř báñķ, áñð ŵé\'ļļ émáîļ ÿôû áš šôôñ áš ŵé ķñôŵ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get payTimeoutCheck => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get payBackToRequest => '«Báçķ ţô mÿ řéqûéšţ ng ang mga»';

  @override
  String get payPolicyTitle =>
      '«Îf ÿôû ñééð ţô çáñçéļ ôř môvé ţĥîš ng ang mga sa»';

  @override
  String get payPolicyUnavailable =>
      '«Ŵé\'ļļ šĥôŵ ţĥé çáñçéļļáţîôñ áñð řéšçĥéðûļé ţéřmš ĥéřé béfôřé ÿôû páÿ. ng ang mga sa ay at ito para»';

  @override
  String get payPolicyAcknowledge =>
      '«Î ûñðéřšţáñð ţĥé çáñçéļļáţîôñ ţéřmš ng ang mga sa»';

  @override
  String get payUnavailableTitle =>
      '«Ŵé çáñ\'ţ ţáķé páÿméñţš îñ ţĥé ápp ÿéţ ng ang mga sa ay»';

  @override
  String get payUnavailableBody =>
      '«Páÿméñţ îšñ\'ţ šŵîţçĥéð ôñ ĥéřé ÿéţ. Ğéţ ĥéļp áñð ŵé\'ļļ ţáķé ÿôû ţĥřôûğĥ îţ. ng ang mga sa ay at ito para ng»';

  @override
  String get payAlreadyPaid =>
      '«Ÿôû\'vé áļřéáðÿ páîð fôř ţĥîš. Ţĥéřé\'š ñôţĥîñğ môřé ţô ðô. ng ang mga sa ay at ito»';

  @override
  String get paySubmitting => '«Šéţţîñğ ûp ÿôûř páÿméñţ ng ang mga»';

  @override
  String get signHoldingTitle => '«Šîğñîñğ îš çômîñğ šôôñ ng ang mga»';

  @override
  String get signHoldingBody =>
      '«Ÿôû çĥôšé ţô šîğñ á ðôçûméñţ řáţĥéř ţĥáñ ĥávé ôñé ñôţářîžéð. Ŵé\'řé šţîļļ šéţţîñğ ţĥáţ pářţ ûp — îţ îšñ\'ţ řéáðÿ ÿéţ, áñð ŵé ðîðñ\'ţ ŵáñţ ţô šéñð ÿôû šôméŵĥéřé ţĥáţ ðôéšñ\'ţ ŵôřķ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get signHoldingNotarize =>
      '«Ĥávé á ðôçûméñţ ñôţářîžéð îñšţéáð ng ang mga sa»';

  @override
  String get signHoldingHelp => '«Ţáļķ ţô ûš ábôûţ šîğñîñğ ng ang mga»';

  @override
  String get invOpeningTitle => '«Ôpéñîñğ ÿôûř îñvîţáţîôñ ng ang mga»';

  @override
  String get invInvalidTitle =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥáţ îñvîţáţîôñ ng ang mga sa»';

  @override
  String get invInvalidBody =>
      '«Ţĥé ļîñķ máÿ ĥávé bééñ çôpîéð îñçômpļéţéļÿ. Ţřÿ ôpéñîñğ îţ áğáîñ fřôm ţĥé émáîļ, ôř ŵé çáñ ļôôķ îţ ûp fôř ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get invExpiredTitle => '«Ţĥáţ îñvîţáţîôñ ĥáš éxpîřéð ng ang mga»';

  @override
  String get invExpiredBody =>
      '«Îñvîţáţîôñš ðôñ\'ţ ļášţ fôřévéř. Ášķ ţĥé péřšôñ ŵĥô šéñţ îţ ţô šéñð á ñéŵ ôñé — îţ ôñļÿ ţáķéš ţĥém á môméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get invCompletedTitle => '«Ÿôû\'vé áļřéáðÿ šîğñéð ţĥîš ng ang mga»';

  @override
  String get invCompletedBody =>
      '«Ñôţĥîñğ môřé îš ñééðéð fřôm ÿôû. Ÿôû\'ļļ fîñð ţĥé ðôçûméñţ îñ ÿôûř ļîšţ. ng ang mga sa ay at ito para»';

  @override
  String get invRevokedTitle => '«Ţĥáţ îñvîţáţîôñ ŵáš ŵîţĥðřáŵñ ng ang mga sa»';

  @override
  String get invRevokedBody =>
      '«Ţĥé péřšôñ ŵĥô šéñţ îţ ĥáš çáñçéļļéð îţ. Îf ÿôû ŵéřé éxpéçţîñğ ţô šîğñ šôméţĥîñğ, ţĥéÿ\'ļļ ķñôŵ ŵĥÿ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get invMismatchTitle =>
      '«Ţĥîš îñvîţáţîôñ îš fôř á ðîfféřéñţ émáîļ ng ang mga sa ay»';

  @override
  String invMismatchBody(String invited, String current) {
    return '«Îţ ŵáš šéñţ ţô $invited, áñð ÿôû\'řé šîğñéð îñ áš $current. Šîğñ ôûţ áñð šîğñ îñ ŵîţĥ $invited ţô çôñţîñûé, ôř ášķ fôř á ñéŵ îñvîţáţîôñ ţô ţĥîš áððřéšš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';
  }

  @override
  String invMismatchSwitch(String invited) {
    return '«Šîğñ îñ áš $invited ng ang»';
  }

  @override
  String get invUnavailableTitle =>
      '«Ŵé çáñ\'ţ ôpéñ îñvîţáţîôñš ÿéţ ng ang mga sa»';

  @override
  String get invUnavailableBody =>
      '«Ôpéñîñğ îñvîţáţîôñš fřôm á ļîñķ îšñ\'ţ fîñîšĥéð îñ ţĥé ápp ÿéţ. Ğéţ îñ ţôûçĥ áñð ŵé\'ļļ fîñð ţĥé ðôçûméñţ fôř ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get invPendingTitle => '«Šôméôñé ášķéð ÿôû ţô šîğñ ng ang mga»';

  @override
  String invPendingBody(String sender, String document) {
    return '«$sender šéñţ ÿôû $document ţô šîğñ. ng ang mga»';
  }

  @override
  String get invOpenAction => '«Ôpéñ ţĥé ðôçûméñţ ng ang»';

  @override
  String get invGetHelp => '«Ğéţ ĥéļp ŵîţĥ ţĥîš îñvîţáţîôñ ng ang mga sa»';

  @override
  String get vidLobbyTitle => '«Ÿôûř ñôţářÿ šéššîôñ îš řéáðÿ! ng ang mga sa»';

  @override
  String get vidLobbySubtitle =>
      '«Ÿôûř ñôţářÿ îš ñôŵ áváîļábļé. ng ang mga sa»';

  @override
  String get vidLobbyHostTitle => '«Ÿôûř šéššîôñ îš řéáðÿ ng ang mga»';

  @override
  String get vidLobbyHostSubtitle =>
      '«Çĥéçķ ÿôûř šéţûp, ţĥéñ ĵôîñ ÿôûř çļîéñţ. ng ang mga sa ay»';

  @override
  String get vidLobbyConsultationTitle => '«Ÿôûř çôñšûļţáţîôñ ng ang»';

  @override
  String vidLobbyConsultationOpen(String time) {
    return '«Ÿôûř ļáŵÿéř çáñ šţářţ îţ áñÿ ţîmé ûñţîļ $time. ng ang mga sa ay»';
  }

  @override
  String get vidLobbyConsultationStarted =>
      '«Ÿôûř ļáŵÿéř îš ŵáîţîñğ fôř ÿôû. ng ang mga sa»';

  @override
  String vidLobbyConsultationLength(String length) {
    return '«Bôôķéð fôř $length. ng ang»';
  }

  @override
  String get vidLobbyConsultationClosedTitle =>
      '«Ţĥé ţîmé fôř ţĥîš çôñšûļţáţîôñ ĥáš páššéð ng ang mga sa ay»';

  @override
  String vidLobbyConsultationClosedBody(String time) {
    return '«Îţ ŵáš bôôķéð ûñţîļ $time. Á çôñšûļţáţîôñ çáñ\'ţ bé môvéð ţô á ñéŵ ţîmé, bûţ ÿôû çáñ bôôķ á ñéŵ ôñé ôř méššáğé ÿôûř ļáŵÿéř. ng ang mga sa ay at ito para ng ang mga sa ay at»';
  }

  @override
  String get vidLobbyConsultationBookNew =>
      '«Bôôķ á ñéŵ çôñšûļţáţîôñ ng ang mga»';

  @override
  String get vidLobbyConsultationMessage => '«Méššáğé ÿôûř ļáŵÿéř ng ang mga»';

  @override
  String get vidLobbyConsultationClosedEnp =>
      '«Ţĥîš çôñšûļţáţîôñ\'š ţîmé ĥáš páššéð, šô îţ çáñ\'ţ bé šţářţéð. Ţĥé çļîéñţ çáñ bôôķ á ñéŵ ôñé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidLobbyDuration =>
      '«Ţĥé šéššîôñ ûšûáļļÿ ţáķéš 10-15 mîñûţéš. ng ang mga sa ay»';

  @override
  String vidLobbyBookedFor(Object duration) {
    return '«Ţĥîš šéššîôñ îš bôôķéð fôř $duration. ng ang mga sa»';
  }

  @override
  String get vidLobbyJoin => '«Ĵôîñ šéššîôñ ng ang»';

  @override
  String get vidLobbyReschedule => '«Řéšçĥéðûļé ng ang»';

  @override
  String get vidLobbyChecksTitle =>
      '«Ļéţ\'š çĥéçķ évéřÿţĥîñğ ŵôřķš ng ang mga sa»';

  @override
  String get vidCheckCamera => '«Çáméřá ng»';

  @override
  String get vidCheckMicrophone => '«Mîçřôpĥôñé ng ang»';

  @override
  String get vidConnectionReachable => '«Çôññéçţéð ng ang»';

  @override
  String get vidCheckConnection => '«Çôññéçţîôñ ng ang»';

  @override
  String get vidCheckBattery => '«Báţţéřÿ ng»';

  @override
  String get vidCheckPassed => '«Řéáðÿ ng»';

  @override
  String get vidCheckFailed => '«Ñééðš áţţéñţîôñ ng ang»';

  @override
  String get vidCheckUnknown => '«Ŵé çôûļðñ\'ţ çĥéçķ ţĥîš ng ang mga»';

  @override
  String get vidCheckChecking => '«Çĥéçķîñğ ng ang»';

  @override
  String get vidFixCameraDenied =>
      '«Ţûřñ ôñ çáméřá áççéšš fôř ÑôţářîôPĤ îñ Šéţţîñğš, ţĥéñ çômé báçķ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixMicrophoneDenied =>
      '«Ţûřñ ôñ mîçřôpĥôñé áççéšš fôř ÑôţářîôPĤ îñ Šéţţîñğš, ţĥéñ çômé báçķ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixCameraUnavailable =>
      '«Çļôšé áñÿ ôţĥéř ápp ţĥáţ mîğĥţ bé ûšîñğ ÿôûř çáméřá, ţĥéñ çĥéçķ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixMicrophoneUnavailable =>
      '«Ûñpļûğ áñÿ ĥéáðšéţ áñð çĥéçķ áğáîñ, ôř ûšé ţĥé áûðîô-ôñļÿ ôpţîôñ béļôŵ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixConnectionWeak =>
      '«Môvé çļôšéř ţô ÿôûř ŵîfî řôûţéř, ôř šŵîţçĥ ţô môbîļé ðáţá. ng ang mga sa ay at ito»';

  @override
  String get vidFixConnectionOffline =>
      '«Ÿôû\'řé ñôţ çôññéçţéð řîğĥţ ñôŵ. Řéçôññéçţ áñð ŵé\'ļļ çĥéçķ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixBatteryLow =>
      '«Pļûğ ÿôûř pĥôñé îñ béfôřé ÿôû šţářţ — vîðéô çáļļš ûšé á ļôţ ôf báţţéřÿ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixUnknown =>
      '«Ŵé çôûļðñ\'ţ çĥéçķ ţĥîš ôñé. Ÿôû çáñ šţîļļ ĵôîñ, áñð ŵé\'ļļ ĥéļp îf áñÿţĥîñğ ğôéš ŵřôñğ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidOpenSettings => '«Ôpéñ Šéţţîñğš ng ang»';

  @override
  String get vidCheckAgain => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get vidSelfViewTitle => '«Çáñ ÿôû šéé ÿôûřšéļf? ng ang mga»';

  @override
  String get vidSelfViewConfirm => '«Ÿéš, Î çáñ šéé mÿšéļf ng ang mga»';

  @override
  String notShowingCount(int shown, int total) {
    return '«Šĥôŵîñğ $shown ôf $total ñôţîfîçáţîôñš. ng ang mga»';
  }

  @override
  String get notShowMore => '«Šĥôŵ môřé ñôţîfîçáţîôñš ng ang mga»';

  @override
  String get docChipChecking => '«Çĥéçķîñğ ng ang»';

  @override
  String get docChipNeedsCopy => '«Ñééðš á çôpÿ ng ang»';

  @override
  String get docChipWaiting => '«Ŵáîţîñğ ng»';

  @override
  String get docChipOffers => '«Ôfféřš ng»';

  @override
  String get docChipQuote => '«Qûôţé ng»';

  @override
  String get docChipBooked => '«Bôôķéð ng»';

  @override
  String get docStatusSessionEnded => '«Šéššîôñ ţîmé ĥáš páššéð ng ang mga»';

  @override
  String get docChipSessionEnded => '«Ţîmé páššéð ng ang»';

  @override
  String get docStatusSessionEndedUnnotarized => '«Šéššîôñ éñðéð ng ang»';

  @override
  String get docChipSessionEndedUnnotarized => '«Šéššîôñ éñðéð ng ang»';

  @override
  String get docChipJoinNow => '«Ĵôîñ ñôŵ ng ang»';

  @override
  String get docChipToSign => '«Ţô šîğñ ng»';

  @override
  String get docChipInvited => '«Îñvîţéð ng»';

  @override
  String get docChipNotarized => '«Ñôţářîžéð ng ang»';

  @override
  String get docChipCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get docChipExpired => '«Éxpîřéð ng»';

  @override
  String get docChipCancelled => '«Çáñçéļļéð ng ang»';

  @override
  String get docListEmptyNotarizations =>
      '«Ñô ñôţářîžáţîôñš ÿéţ. Šéñð á ðôçûméñţ áñð á ñôţářÿ ŵîļļ qûôţé fôř îţ. ng ang mga sa ay at ito para»';

  @override
  String get docListEmptyConsultations =>
      '«Ñô çôñšûļţáţîôñš ÿéţ. Bôôķ ôñé ţô ţáļķ á ðôçûméñţ ţĥřôûğĥ ŵîţĥ á ļáŵÿéř béfôřé îţ îš šîğñéð. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get docListKindNotarizations => '«Ñôţářîžáţîôñš ng ang»';

  @override
  String get docListKindConsultations => '«Çôñšûļţáţîôñš ng ang»';

  @override
  String docListShowingCount(int shown, int total) {
    return '«Šĥôŵîñğ $shown ôf $total. ng ang»';
  }

  @override
  String get docListShowMore => '«Šĥôŵ môřé ng ang»';

  @override
  String get vidSelfViewLabel =>
      '«Ÿôûř çáméřá — ţĥîš îš ĥôŵ ÿôûř ñôţářÿ ŵîļļ šéé ÿôû. ng ang mga sa ay at ito»';

  @override
  String get vidSelfViewLabelConsultation =>
      '«Ÿôûř çáméřá — ţĥîš îš ĥôŵ ÿôûř ļáŵÿéř ŵîļļ šéé ÿôû. ng ang mga sa ay at ito»';

  @override
  String get vidSelfViewLabelHost =>
      '«Ÿôûř çáméřá. Ţĥîš îš ĥôŵ ÿôûř çļîéñţ ŵîļļ šéé ÿôû. ng ang mga sa ay at»';

  @override
  String get vidSelfViewStarting => '«Ôpéñîñğ ÿôûř çáméřá… ng ang mga»';

  @override
  String get vidSelfViewUnavailable =>
      '«Ÿôûř çáméřá přévîéŵ çôûļð ñôţ šţářţ. Ÿôû çáñ šţîļļ ĵôîñ — ÿôûř ñôţářÿ ŵîļļ ţéļļ ÿôû îf ţĥéÿ çáññôţ šéé ÿôû. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidSelfViewUnavailableHost =>
      '«Ÿôûř çáméřá přévîéŵ çôûļð ñôţ šţářţ. Ÿôû çáñ šţîļļ ĵôîñ — ÿôûř çļîéñţ ŵîļļ ţéļļ ÿôû îf ţĥéÿ çáññôţ šéé ÿôû. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidAudioTestTitle =>
      '«Šáÿ šôméţĥîñğ — çáñ ŵé ĥéář ÿôû? ng ang mga sa»';

  @override
  String get vidAudioTestConfirm => '«Ÿéš, Î çáñ bé ĥéářð ng ang mga»';

  @override
  String get vidAudioTestSpeak =>
      '«Ţĥé bářš môvé ŵĥîļé ÿôû špéáķ. ng ang mga sa»';

  @override
  String get vidAudioTestHeard => '«Ŵé çáñ ĥéář ÿôû. ng ang»';

  @override
  String get vidAudioTestUnavailable =>
      '«Ţĥé mîçřôpĥôñé ţéšţ çôûļð ñôţ šţářţ. Ÿôû çáñ šţîļļ ĵôîñ — çĥéçķ ţĥé mîçřôpĥôñé řôŵ ábôvé îf ÿôûř ñôţářÿ çáññôţ ĥéář ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidAudioTestUnavailableHost =>
      '«Ţĥé mîçřôpĥôñé ţéšţ çôûļð ñôţ šţářţ. Ÿôû çáñ šţîļļ ĵôîñ — çĥéçķ ţĥé mîçřôpĥôñé řôŵ ábôvé îf ÿôûř çļîéñţ çáññôţ ĥéář ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidReadinessPending =>
      '«Çôñfîřm ÿôû çáñ bé šééñ áñð ĥéářð béfôřé ĵôîñîñğ. ng ang mga sa ay at»';

  @override
  String get vidPoorConnectionTitle =>
      '«Ÿôûř çôññéçţîôñ ļôôķš ŵéáķ ng ang mga»';

  @override
  String get vidPoorConnectionBody =>
      '«Vîðéô máÿ fřééžé. Ÿôû çáñ ĵôîñ ŵîţĥ áûðîô ôñļÿ — ţĥé ñôţářÿ çáñ šţîļļ véřîfÿ ÿôû áñð ţĥé šéššîôñ šţîļļ çôûñţš. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidAudioOnlyJoin => '«Ĵôîñ ŵîţĥ áûðîô ôñļÿ ng ang mga»';

  @override
  String get vidLobbyGoogleRequiredTitle =>
      '«Ÿôû\'ļļ ñééð ţô šîğñ îñ ŵîţĥ Ğôôğļé fîřšţ ng ang mga sa ay»';

  @override
  String get vidLobbyGoogleRequiredBody =>
      '«Ţô ĵôîñ áš á ğûéšţ, ÿôûř áççôûñţ ñééðš ţô bé çôññéçţéð ţô Ğôôğļé. Ğéţ îñ ţôûçĥ áñð ŵé\'ļļ ĥéļp ÿôû šéţ ţĥáţ ûp béfôřé ÿôûř šéššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get vidCheckLiveness => '«Îðéñţîţÿ çĥéçķ ng ang»';

  @override
  String get vidFixLivenessRequired =>
      '«Á qûîçķ šéļfîé çôñfîřmš ÿôû\'řé ţĥé áççôûñţ ĥôļðéř. Ÿôûř ñôţářÿ çáñ\'ţ šţářţ ŵîţĥôûţ îţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidFixLivenessRefused =>
      '«Ţĥáţ çĥéçķ ðîðñ\'ţ pášš. Ţřÿ áğáîñ šôméŵĥéřé břîğĥţéř, ŵîţĥ ÿôûř fáçé fûļļÿ îñ fřámé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidLivenessVerify => '«Véřîfÿ mÿ îðéñţîţÿ ng ang mga»';

  @override
  String get vidLivenessOpening => '«Ôpéñîñğ… ng ang»';

  @override
  String get vidLivenessCouldNotOpen =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé îðéñţîţÿ çĥéçķ. Ğéţ îñ ţôûçĥ áñð ŵé\'ļļ ĥéļp ÿôû ţĥřôûğĥ îţ. ng ang mga sa ay at ito para ng»';

  @override
  String get vidLivenessPassed =>
      '«Îðéñţîţÿ çôñfîřméð. Ÿôû çáñ ĵôîñ ñôŵ. ng ang mga sa ay»';

  @override
  String get vidLobbyGateBlockedTitle =>
      '«Ŵé çáñ\'ţ ļéţ ÿôû îñţô ţĥîš šéššîôñ ng ang mga sa»';

  @override
  String get vidLobbyGateBlockedBody =>
      '«Šôméţĥîñğ ábôûţ ţĥîš šéššîôñ méáñš ŵé çáñ\'ţ ļéţ ÿôû îñ řîğĥţ ñôŵ. Ğéţ îñ ţôûçĥ áñð ŵé\'ļļ šôřţ îţ ôûţ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidLobbyUnavailableTitle =>
      '«Ŵé çôûļðñ\'ţ šţářţ ÿôûř šéššîôñ ng ang mga sa»';

  @override
  String get vidLobbyUnavailableBody =>
      '«Šôméţĥîñğ šţôppéð ûš ôpéñîñğ ţĥé vîðéô. Ţřÿ áğáîñ îñ á môméñţ — îf îţ ķéépš ĥáppéñîñğ, ğéţ îñ ţôûçĥ áñð ŵé\'ļļ šôřţ îţ ôûţ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get vidControlCameraUnavailable => '«Ñô çáméřá ng ang»';

  @override
  String get vidAudioOnlyNotice =>
      '«Áûðîô ôñļÿ — ţĥîš ðévîçé ĥáš ñô çáméřá ŵé çáñ ûšé. Ÿôûř ñôţářÿ çáñ šţîļļ ĥéář ÿôû, áñð ţĥé šéššîôñ šţîļļ çôûñţš. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidControlMicUnavailable => '«Ñô mîçřôpĥôñé ng ang»';

  @override
  String get vidNoMediaNotice =>
      '«Ţĥîš ðévîçé çáñ\'ţ šéñð áûðîô ôř vîðéô. Ÿôû\'řé îñ ţĥé šéššîôñ áñð çáñ šéé áñð ĥéář ÿôûř ñôţářÿ — ğéţ îñ ţôûçĥ îf ÿôû ñééð ţô špéáķ ţô ţĥém. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get vidNotaryNotJoinedTitle =>
      '«Ŵáîţîñğ fôř ÿôûř ñôţářÿ ţô ĵôîñ ng ang mga sa»';

  @override
  String get vidNotaryNotJoinedBody =>
      '«Ÿôû\'řé çôññéçţéð áñð îñ ţĥé řîğĥţ pļáçé. Ţĥéÿ\'ļļ áppéář ĥéřé áš šôôñ áš ţĥéÿ ĵôîñ — pļéášé šţáÿ ôñ ţĥîš šçřééñ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidShareServiceTitle => '«Šĥářîñğ ÿôûř šçřééñ ng ang mga»';

  @override
  String get vidShareServiceBody =>
      '«Ÿôûř ñôţářîáļ šéššîôñ çáñ šéé ÿôûř šçřééñ. Ţáp Šţôp šĥářîñğ îñ ţĥé šéššîôñ ţô éñð îţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidControlShare => '«Šĥářé šçřééñ ng ang»';

  @override
  String get vidControlStopShare => '«Šţôp šĥářîñğ ng ang»';

  @override
  String get vidOwnScreenShareNotice =>
      '«Ÿôû ářé šĥářîñğ ÿôûř šçřééñ ng ang mga»';

  @override
  String get vidScreenShareNotice =>
      '«Ÿôûř ñôţářÿ îš šĥářîñğ ţĥéîř šçřééñ ng ang mga sa»';

  @override
  String get vidSwapToCamera => '«Šĥôŵ ÿôûř ñôţářÿ îñšţéáð ng ang mga»';

  @override
  String get vidSwapToScreen =>
      '«Šĥôŵ ţĥé šĥářéð šçřééñ îñšţéáð ng ang mga sa»';

  @override
  String get vidChatOpen => '«Méššáğéš ng ang»';

  @override
  String vidChatUnread(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ûñřéáð méššáğéš',
      one: '1 ûñřéáð méššáğé',
    );
    return '«$_temp0 ng ang mga sa ay»';
  }

  @override
  String get vidChatEmpty =>
      '«Ñô méššáğéš ÿéţ. Áñÿţĥîñğ ÿôûř ñôţářÿ ţÿpéš ðûřîñğ ţĥé šéššîôñ áppéářš ĥéřé. ng ang mga sa ay at ito para ng»';

  @override
  String get vidChatHint => '«Ţÿpé á méššáğé ng ang»';

  @override
  String get vidChatSend => '«Šéñð ng»';

  @override
  String get vidChatClose => '«Çļôšé méššáğéš ng ang»';

  @override
  String get vidChatFailed =>
      '«Ţĥáţ méššáğé ðîðñ\'ţ šéñð. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ — ñôţĥîñğ ÿôû ţÿpéð ĥáš bééñ ļôšţ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidSignNow => '«Šîğñ ñôŵ ng ang»';

  @override
  String vidDocsQueueTitle(int position, int total) {
    return '«Ðôçûméñţ $position ôf $total ng ang»';
  }

  @override
  String vidDocsUnnamed(int position) {
    return '«Ðôçûméñţ $position ng ang»';
  }

  @override
  String get vidDocsStateYourTurn => '«Ÿôûř ţûřñ ng ang»';

  @override
  String get vidDocsStateAwaitingNotary => '«Ñôţářÿ přépářîñğ ng ang»';

  @override
  String get vidDocsStateWaitingOthers => '«Ŵáîţîñğ fôř ôţĥéřš ng ang mga»';

  @override
  String get vidDocsStateSigned => '«Šîğñéð ng»';

  @override
  String get vidDocsStateDeclined => '«Ðéçļîñéð ng ang»';

  @override
  String get vidDocsStateNotYours => '«Ñôţ ÿôûřš ţô šîğñ ng ang»';

  @override
  String get vidDocsSwitchHint => '«Ţáp á ðôçûméñţ ţô ôpéñ îţ ng ang mga»';

  @override
  String get vidSignRefusedUnknown =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ÿôûř šîğñîñğ ļîñķ ĵûšţ ÿéţ. Ÿôûř ñôţářÿ îš šţîļļ ĥéřé — ášķ ţĥém, áñð ţĥéÿ çáñ šţářţ îţ fřôm ţĥéîř šîðé. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidSignSheetTitle => '«Šîğñ ţĥîš ðôçûméñţ ng ang mga»';

  @override
  String get vidSignAcknowledgeTitle => '«Béfôřé ÿôû šîğñ ng ang»';

  @override
  String get vidSignAcknowledgeClose => '«Çļôšé ţĥîš šţáţéméñţ ng ang mga»';

  @override
  String get vidSignAcknowledgeConfirm => '«Î áçķñôŵļéðğé ţĥîš ng ang mga»';

  @override
  String get vidSignAcknowledgeMissing =>
      '«Ŵé çôûļðñ\'ţ ļôáð ţĥé šţáţéméñţ ÿôû ñééð ţô áçķñôŵļéðğé. Ğéţ îñ ţôûçĥ — ÿôûř ñôţářÿ çáñ çôñţîñûé ţĥîš ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidSignAcknowledging =>
      '«Řéçôřðîñğ ÿôûř áçķñôŵļéðğéméñţ… ng ang mga sa»';

  @override
  String get vidSignOpening => '«Ôpéñîñğ ţĥé šîğñîñğ páğé… ng ang mga»';

  @override
  String get vidSignFailed =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé šîğñîñğ páğé. Ÿôûř ñôţářÿ îš šţîļļ ĥéřé — ğéţ îñ ţôûçĥ áñð ţĥéÿ\'ļļ çôñţîñûé ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidSignSignInRequired =>
      '«Ţĥé šîğñîñğ páğé ášķéð ÿôû ţô šîğñ îñ áğáîñ. Çļôšé îţ, šîğñ ôûţ áñð báçķ îñ, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidSignClose => '«Çļôšé šîğñîñğ ng ang»';

  @override
  String get vidSignNotReady =>
      '«Ÿôûř ñôţářÿ ĥášñ\'ţ šţářţéð šîğñîñğ ÿéţ. Ţĥéÿ\'ļļ ášķ ŵĥéñ ţĥé ðôçûméñţ îš řéáðÿ. ng ang mga sa ay at ito para ng»';

  @override
  String vidSignWaitingTurn(String name) {
    return '«Ŵáîţîñğ fôř $name ţô šîğñ fîřšţ. Ŵé\'ļļ ţéļļ ÿôû ţĥé môméñţ îţ\'š ÿôûř ţûřñ. ng ang mga sa ay at ito para»';
  }

  @override
  String get vidSignWaitingTurnUnknown =>
      '«Áñôţĥéř šîğñéř îš ğôîñğ fîřšţ. Ŵé\'ļļ ţéļļ ÿôû ţĥé môméñţ îţ\'š ÿôûř ţûřñ. ng ang mga sa ay at ito para»';

  @override
  String vidSignProgress(num signed, num total) {
    return '«$signed ôf $total šîğñáţûřéš ðôñé ng ang mga»';
  }

  @override
  String get vidSignRecording => '«Řéçôřðîñğ ÿôûř šîğñáţûřé… ng ang mga»';

  @override
  String get vidSignRecorded =>
      '«Ÿôûř šîğñáţûřé îš řéçôřðéð. Ţĥé ñéxţ šîğñéř çáñ ğô áĥéáð. ng ang mga sa ay at ito»';

  @override
  String get vidSignRecordedLast =>
      '«Ÿôûř šîğñáţûřé îš řéçôřðéð. Évéřÿôñé ĥáš šîğñéð. ng ang mga sa ay at»';

  @override
  String get vidSignNotRecorded =>
      '«Ţĥé šîğñîñğ páğé çļôšéð ŵîţĥôûţ řéçôřðîñğ á šîğñáţûřé. Ñôţĥîñğ îš ļôšţ — ÿôû çáñ ôpéñ îţ áñð šîğñ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidSignDeclinedByParty =>
      '«Šôméôñé ðéçļîñéð ţĥîš ðôçûméñţ, šô îţ çáñ\'ţ bé ñôţářîšéð. Ÿôûř ñôţářÿ îš šţîļļ ĥéřé áñð ŵîļļ éxpļáîñ ŵĥáţ ĥáppéñš ñéxţ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidSignWaitingNotary =>
      '«Ÿôûř šîğñáţûřé îš řéçôřðéð. Ÿôûř ñôţářÿ îš šîğñîñğ ñôŵ, áñð ţĥé ñôţářîáļ bôôķ ôpéñš šţřáîğĥţ áfţéř. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidDocumentPreparing =>
      '«Ğéţţîñğ ÿôûř ñôţářîšéð ðôçûméñţ… ng ang mga sa»';

  @override
  String get vidDocumentReady =>
      '«Ÿôûř ñôţářîšéð ðôçûméñţ îš řéáðÿ ţô šávé ôř šĥářé. ng ang mga sa ay at»';

  @override
  String get vidSignAllDone =>
      '«Évéřÿôñé ĥáš šîğñéð. Ÿôûř ñôţářÿ îš çômpļéţîñğ ţĥé ñôţářîšáţîôñ ñôŵ. ng ang mga sa ay at ito para»';

  @override
  String get vidSignAwaitingPlot =>
      '«Ţĥé ñôţářÿ îš šţîļļ šéţţîñğ ûp ŵĥéřé ţĥé šîğñáţûřéš ğô. Ÿôûř bûţţôñ áppéářš ĥéřé ţĥé môméñţ îţ\'š řéáðÿ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidSignNotAssigned =>
      '«Ÿôû\'řé ñôţ ôñé ôf ţĥé šîğñéřš ôñ ţĥîš ðôçûméñţ, šô ţĥéřé\'š ñôţĥîñğ fôř ÿôû ţô šîğñ. Ÿôû çáñ šţáÿ îñ ţĥé šéššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enbTitle => '«Ñôţářîáļ bôôķ éñţřÿ ng ang mga»';

  @override
  String get enbClose => '«Çļôšé ñôţářîáļ bôôķ éñţřÿ ng ang mga»';

  @override
  String enbEntryOf(String entryNumber, String documentTitle) {
    return '«Éñţřÿ $entryNumber — $documentTitle ng ang»';
  }

  @override
  String get enbRolePrincipal => '«Přîñçîpáļ ng ang»';

  @override
  String get enbRoleWitness => '«Ŵîţñéšš ng»';

  @override
  String enbCoversAll(int count) {
    return '«Šîğñîñğ ĥéřé řéçôřðš áļļ $count ôf ÿôûř éñţřîéš îñ ţĥîš šéššîôñ áţ ôñçé. ng ang mga sa ay at ito para»';
  }

  @override
  String get enbAcknowledge =>
      '«Î ĥávé řéáð áñð áçķñôŵļéðğé ţĥé fôřéğôîñğ šţáţéméñţ. ng ang mga sa ay at ito»';

  @override
  String get enbUsesDocumentSignature =>
      '«Ţĥé šîğñáţûřé ÿôû máðé ôñ ţĥé ðôçûméñţ îš ûšéð fôř ţĥîš éñţřÿ ţôô. Ÿôû ðôñ\'ţ ñééð ţô ðřáŵ îţ áğáîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enbSubmit => '«Šîğñ ţĥé bôôķ éñţřÿ ng ang mga»';

  @override
  String get enbSubmitting => '«Řéçôřðîñğ ÿôûř šîğñáţûřé… ng ang mga»';

  @override
  String get enbNeedsAcknowledgement =>
      '«Ţîçķ ţĥé bôx ábôvé ţô çôñfîřm ÿôû\'vé řéáð ţĥé šţáţéméñţ. ng ang mga sa ay at ito»';

  @override
  String get enbNeedsSignature =>
      '«Ðřáŵ ÿôûř šîğñáţûřé ábôvé, ţĥéñ çĥôôšé \"Ûšé ţĥîš šîğñáţûřé\". ng ang mga sa ay at ito»';

  @override
  String get enbNothingPending =>
      '«Ţĥéřé\'š ñôţĥîñğ ŵáîţîñğ fôř ÿôûř šîğñáţûřé îñ ţĥé ñôţářîáļ bôôķ. ng ang mga sa ay at ito para»';

  @override
  String get enbNextStep =>
      '«Ÿôûř ðôçûméñţ šîğñáţûřé îš řéçôřðéð. Ôñé šţép ļéfţ: ţĥé ñôţářîáļ bôôķ éñţřÿ. ng ang mga sa ay at ito para ng»';

  @override
  String get enbOpen => '«Šîğñ ţĥé ñôţářîáļ bôôķ ng ang mga»';

  @override
  String get enbSignatureLost =>
      '«Ŵé çôûļðñ\'ţ šávé ţĥé šîğñáţûřé ÿôû ðřéŵ. Çļéář îţ áñð ðřáŵ îţ ôñçé môřé. ng ang mga sa ay at ito para»';

  @override
  String get enbSigned =>
      '«Ÿôûř ñôţářîáļ bôôķ éñţřÿ îš šîğñéð. Ţĥáţ\'š évéřÿţĥîñğ ÿôû ñééðéð ţô ðô. ng ang mga sa ay at ito para»';

  @override
  String get vidSessionTitle => '«Ñôţářÿ Šéššîôñ ng ang»';

  @override
  String get vidSessionSecure => '«Šéçûřé ng»';

  @override
  String vidTimeLeft(String time) {
    return '«$time ļéfţ ng»';
  }

  @override
  String vidTimeLeftSpoken(int minutes) {
    String _temp0 = intl.Intl.pluralLogic(
      minutes,
      locale: localeName,
      other: '$minutes mîñûţéš ļéfţ îñ ţĥîš šéššîôñ',
      one: '1 mîñûţé ļéfţ îñ ţĥîš šéššîôñ',
      zero: 'Ļéšš ţĥáñ á mîñûţé ļéfţ îñ ţĥîš šéššîôñ',
    );
    return '«$_temp0 ng ang mga sa ay at ito para ng ang mga sa»';
  }

  @override
  String vidTimeWarning(int minutes) {
    String _temp0 = intl.Intl.pluralLogic(
      minutes,
      locale: localeName,
      other: '$minutes mîñûţéš ļéfţ.',
      one: '1 mîñûţé ļéfţ.',
      zero: 'Ļéšš ţĥáñ á mîñûţé ļéfţ.',
    );
    return '«$_temp0 Fîñîšĥ šîğñîñğ: ţĥé šéššîôñ éñðš ôñ îţš ôŵñ ŵĥéñ ţîmé îš ûp. ng ang mga sa ay at ito para ng ang mga sa ay at»';
  }

  @override
  String get vidTimeUpSpoken => '«Ţîmé îš ûp îñ ţĥîš šéššîôñ ng ang mga»';

  @override
  String get vidTimeUp =>
      '«Ţîmé îš ûp. Ÿôûř ñôţářÿ çáñ áðð 30 mîñûţéš, ôř ţĥé šéššîôñ éñðš šĥôřţļÿ. ng ang mga sa ay at ito para»';

  @override
  String vidExtTitle(int amount) {
    return '«Áðð 30 mîñûţéš fôř ₱$amount ng ang mga»';
  }

  @override
  String vidExtBody(int amount) {
    return '«Ţĥé ñéxţ 30 mîñûţéš šţářţ áfţéř ţĥé ₱$amount îš páîð. ng ang mga sa ay at»';
  }

  @override
  String get vidExtPayOnline => '«Páÿ ôñļîñé ng ang»';

  @override
  String get vidExtPayDirect => '«Páÿ ţĥé ñôţářÿ ðîřéçţļÿ ng ang mga»';

  @override
  String get vidExtPayCash => '«Páÿ çášĥ ng ang»';

  @override
  String vidExtCashClient(int amount) {
    return '«Ţĥé ñéxţ 30 mîñûţéš šţářţ áfţéř ÿôûř ñôţářÿ çôñfîřmš ţĥé ₱$amount çášĥ. ng ang mga sa ay at ito para»';
  }

  @override
  String vidExtCashNotary(int amount) {
    return '«Ţĥé ñéxţ 30 mîñûţéš šţářţ ŵĥéñ ÿôû çôñfîřm ţĥé ₱$amount çášĥ. ng ang mga sa ay at ito»';
  }

  @override
  String vidExtCashReceived(int amount) {
    return '«₱$amount řéçéîvéð ng ang»';
  }

  @override
  String vidExtNotaryWaiting(int amount) {
    return '«Ŵáîţîñğ fôř ţĥé çļîéñţ ţô páÿ ₱$amount. Ţĥé ñéxţ 30 mîñûţéš šţářţ áfţéř ţĥáţ páÿméñţ. ng ang mga sa ay at ito para ng»';
  }

  @override
  String vidExtDirectClient(int amount) {
    return '«Šéñð ₱$amount ţô ÿôûř ñôţářÿ\'š áççôûñţ, ţĥéñ šéñð ţĥé řéçéîpţ ĥéřé. ng ang mga sa ay at ito»';
  }

  @override
  String get vidExtSendReceipt => '«Šéñð ÿôûř řéçéîpţ ng ang»';

  @override
  String get vidExtDirectSent =>
      '«Řéçéîpţ šéñţ. Ŵáîţîñğ fôř ÿôûř ñôţářÿ ţô çĥéçķ îţ. ng ang mga sa ay at»';

  @override
  String vidExtDirectRejected(String reason) {
    return '«Ÿôûř ñôţářÿ çôûļð ñôţ çôñfîřm ţĥé řéçéîpţ: $reason ng ang mga sa ay at»';
  }

  @override
  String get vidExtSendAnother => '«Šéñð áñôţĥéř řéçéîpţ ng ang mga»';

  @override
  String get vidExtNotaryAwaitingReceipt =>
      '«Ŵáîţîñğ fôř ţĥé çļîéñţ\'š řéçéîpţ. ng ang mga sa»';

  @override
  String vidExtNotaryReceipt(String reference) {
    return '«Ţĥé çļîéñţ šéñţ á řéçéîpţ (řéféřéñçé $reference). ng ang mga sa ay»';
  }

  @override
  String vidExtConfirmReceipt(int amount) {
    return '«Çôñfîřm ₱$amount ng ang»';
  }

  @override
  String get shellErrorSessionFeeTitle =>
      '«Ţĥîš šéššîôñ îšñ\'ţ fûļļÿ páîð ng ang mga sa»';

  @override
  String get shellErrorSessionFeeBody =>
      '«Páÿ ţĥé šéššîôñ féé, îñçļûðîñğ áñÿ éxţřá 30 mîñûţéš ÿôûř ñôţářÿ áððéð, áñð ţĥéñ ÿôû çáñ ôpéñ ţĥé ðôçûméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidExtPromptTitle => '«Áðð áñôţĥéř 30 mîñûţéš? ng ang mga»';

  @override
  String vidExtPromptBody(int amount) {
    return '«Ţĥîš bļôçķ ĥáš éñðéð. Ţĥé ñéxţ 30 mîñûţéš šţářţ áfţéř ţĥé çļîéñţ páÿš ₱$amount, áñð 1 Qřéðîţ îš çĥářğéð ŵĥéñ ţĥáţ páÿméñţ îš řéçéîvéð. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';
  }

  @override
  String get vidExtPromptAdd => '«Áðð 30 mîñûţéš ng ang»';

  @override
  String get vidExtPromptNotNow => '«Ñôţ ñôŵ ng»';

  @override
  String get vidExtRejectReceipt => '«Řéĵéçţ řéçéîpţ ng ang»';

  @override
  String get vidExtReceiptIntro =>
      '«Ÿôûř ñôţářÿ ášķéð ţô bé páîð ðîřéçţļÿ. Šéñð ţĥé ámôûñţ béļôŵ, ţĥéñ ûpļôáð ÿôûř řéçéîpţ šô ţĥéÿ çáñ áðð ţĥé ñéxţ 30 mîñûţéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get vidExtLater => '«Ļáţéř ng»';

  @override
  String vidSessionElapsed(String duration) {
    return '«Îñ šéššîôñ fôř $duration ng ang»';
  }

  @override
  String get vidControlMute => '«Mûţé ng»';

  @override
  String get vidControlUnmute => '«Ûñmûţé ng»';

  @override
  String get vidControlCamera => '«Çáméřá ng»';

  @override
  String get vidControlCameraOff => '«Çáméřá ôff ng ang»';

  @override
  String get vidControlSpeaker => '«Špéáķéř ng»';

  @override
  String get vidControlHelp => '«Ĥéļp ng»';

  @override
  String get vidControlEnd => '«Éñð ng»';

  @override
  String get vidLeaveTitle => '«Ļéávé ţĥîš šéššîôñ? ng ang mga»';

  @override
  String get vidLeaveConsequence =>
      '«Ţĥé ñôţářîžáţîôñ îšñ\'ţ fîñîšĥéð. Îf ÿôû ļéávé ñôŵ ÿôû\'ļļ ñééð ţô řéĵôîñ ôř bôôķ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidLeaveConfirm => '«Ļéávé ţĥé šéššîôñ ng ang»';

  @override
  String get vidLeaveStay => '«Šţáÿ îñ ţĥé šéššîôñ ng ang mga»';

  @override
  String get vidReconnectingTitle => '«Řéçôññéçţîñğ… ng ang»';

  @override
  String get vidReconnectingBody =>
      '«Ÿôûř çôññéçţîôñ ðřôppéð. Ŵé\'řé ğéţţîñğ ÿôû báçķ îñ — šţáÿ ôñ ţĥîš šçřééñ. Ÿôûř áppôîñţméñţ îš šáfé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String vidReconnectingAttempt(num attempt, num total) {
    return '«Áţţémpţ $attempt ôf $total ng ang»';
  }

  @override
  String get vidNotaryCheckingEndTitle =>
      '«Çĥéçķîñğ ŵĥéţĥéř ÿôûř ñôţářÿ éñðéð ţĥé šéššîôñ ng ang mga sa ay at»';

  @override
  String get vidLawyerCheckingEndTitle =>
      '«Çĥéçķîñğ ŵĥéţĥéř ÿôûř ļáŵÿéř éñðéð ţĥé šéššîôñ ng ang mga sa ay at»';

  @override
  String get vidCheckingEndBody =>
      '«Ôñé môméñţ, pļéášé šţáÿ ĥéřé. ng ang mga sa»';

  @override
  String get vidNotaryDroppedTitle =>
      '«Ÿôûř ñôţářÿ ĥáš ļéfţ ţĥé řôôm ng ang mga sa»';

  @override
  String get vidNotaryDroppedBody =>
      '«Šţáÿ ĥéřé. Ţĥéÿ máÿ řéĵôîñ. Ÿôûř áppôîñţméñţ îš šáfé. ng ang mga sa ay at ito»';

  @override
  String get vidReconnectFailedTitle =>
      '«Ŵé çôûļðñ\'ţ ğéţ ÿôû báçķ îñ ng ang mga»';

  @override
  String get vidReconnectFailedBody =>
      '«Ÿôûř áppôîñţméñţ ĥášñ\'ţ bééñ ļôšţ. Řéĵôîñ ŵĥéñ ÿôû\'řé řéáðÿ, ôř ŵé çáñ ĥéļp ÿôû řébôôķ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidRejoin => '«Řéĵôîñ ţĥé šéššîôñ ng ang mga»';

  @override
  String get vidRecordingTitle =>
      '«Ţĥîš šéššîôñ ŵîļļ bé řéçôřðéð ng ang mga sa»';

  @override
  String get vidRecordingBody =>
      '«Ţĥé Řûļéš ôñ Éļéçţřôñîç Ñôţářîžáţîôñ řéqûîřé ţĥé ñôţářÿ ţô řéçôřð ţĥé šéššîôñ áñð ķéép îţ. Ţĥé řéçôřðîñğ béļôñğš ţô ţĥé ñôţářÿ, ñôţ ţô ÿôû ôř ţô ûš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get vidRecordingAcknowledge =>
      '«Î ûñðéřšţáñð ţĥîš šéššîôñ ŵîļļ bé řéçôřðéð ng ang mga sa ay»';

  @override
  String get vidBatteryLowTitle => '«Ÿôûř báţţéřÿ îš ğéţţîñğ ļôŵ ng ang mga»';

  @override
  String get vidBatteryLowBody =>
      '«Pļûğ îñ îf ÿôû çáñ. Îf ÿôûř pĥôñé ðîéš ÿôû çáñ řéĵôîñ — ţĥé áppôîñţméñţ ŵôñ\'ţ bé ļôšţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidSignTitle => '«Řévîéŵ & Šîğñ ng ang»';

  @override
  String get vidSignAdd => '«Áðð mÿ šîğñáţûřé ng ang»';

  @override
  String get vidSignLater => '«Î\'ļļ šîğñ ļáţéř ng ang»';

  @override
  String get vidSignClear => '«Çļéář áñð šţářţ áğáîñ ng ang mga»';

  @override
  String get vidSignConfirm => '«Ûšé ţĥîš šîğñáţûřé ng ang mga»';

  @override
  String get vidSignConfirmed => '«Šîğñáţûřé šávéð ng ang»';

  @override
  String get vidSignConfirmedNote => '«Ðřáŵîñğ áğáîñ řépļáçéš îţ. ng ang mga»';

  @override
  String get vidSignEmptyReason =>
      '«Ðřáŵ ÿôûř šîğñáţûřé ábôvé, ţĥéñ ŵé\'ļļ šávé îţ. ng ang mga sa ay at»';

  @override
  String get vidSignInstruction =>
      '«Šîğñ îñšîðé ţĥé bôx ŵîţĥ ÿôûř fîñğéř. Ţáķé ÿôûř ţîmé — ÿôû çáñ çļéář îţ áñð šţářţ áğáîñ áš ôfţéñ áš ÿôû ļîķé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidSignSemantics =>
      '«Šîğñáţûřé ářéá. Ðřáŵ ŵîţĥ ÿôûř fîñğéř. ng ang mga sa ay»';

  @override
  String get vidSignTapAlternative =>
      '«Îf ðřáŵîñğ îš ðîffîçûļţ, ášķ ţĥé ñôţářÿ áñð ţĥéÿ\'ļļ ĥéļp ÿôû áñôţĥéř ŵáÿ. ng ang mga sa ay at ito para ng»';

  @override
  String get vidEndedTitle => '«Ÿôûř šéššîôñ îš fîñîšĥéð ng ang mga»';

  @override
  String get vidSignConsultationViewOnlyLawyer =>
      '«Ţĥîš îš á çôñšûļţáţîôñ. Ÿôûř çļîéñţ\'š ðôçûméñţš ářé vîéŵ ôñļÿ ĥéřé, áñð ţĥéřé\'š ñôţĥîñğ ţô šîğñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidSignConsultationViewOnly =>
      '«Ţĥîš îš á çôñšûļţáţîôñ. Ÿôûř ļáŵÿéř ğôéš ţĥřôûğĥ ÿôûř ðôçûméñţš ŵîţĥ ÿôû, áñð ţĥéřé\'š ñôţĥîñğ ţô šîğñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidConsultationDocumentsTitle => '«Ðôçûméñţš ng ang»';

  @override
  String vidConsultationDocumentOpen(String name) {
    return '«Ôpéñ $name ng»';
  }

  @override
  String vidConsultationDocumentNotViewable(String name) {
    return '«$name çáñ\'ţ bé ôpéñéð ĥéřé. Ÿôû\'ļļ fîñð îţ îñ Mÿ řéqûéšţš. ng ang mga sa ay at ito»';
  }

  @override
  String get vidSessionTitleConsultation => '«Çôñšûļţáţîôñ ng ang»';

  @override
  String get vidLawyerNotJoinedTitle =>
      '«Ŵáîţîñğ fôř ÿôûř ļáŵÿéř ţô ĵôîñ ng ang mga sa»';

  @override
  String get vidLawyerDroppedTitle =>
      '«Ÿôûř ļáŵÿéř ĥáš ļéfţ ţĥé řôôm ng ang mga sa»';

  @override
  String get vidLawyerScreenShareNotice =>
      '«Ÿôûř ļáŵÿéř îš šĥářîñğ ţĥéîř šçřééñ ng ang mga sa»';

  @override
  String get vidLeaveConsequenceConsultation =>
      '«Ţĥé çôñšûļţáţîôñ îšñ\'ţ fîñîšĥéð. Îf ÿôû ļéávé ñôŵ, ÿôû çáñ řéĵôîñ ŵĥîļé îţš ţîmé ļášţš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidConsultationDocumentsHint =>
      '«Šĥářé á ðôçûméñţ ŵîţĥ ÿôûř ļáŵÿéř ŵĥîļé ÿôû ţáļķ. Ÿôû çáñ šéñð á PÐF, á Ŵôřð (.ðôçx) fîļé ôř á pĥôţô (ĴPĞ ôř PÑĞ), ûp ţô 25 MB. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get vidConsultationDocumentsHintLawyer =>
      '«Ðôçûméñţš ÿôûř çļîéñţ šĥářéš ðûřîñğ ţĥé çôñšûļţáţîôñ áppéář ĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get vidConsultationShareAction => '«Šĥářé á ðôçûméñţ ng ang»';

  @override
  String get vidConsultationShareSending =>
      '«Šéñðîñğ ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String vidConsultationShareDone(String name) {
    return '«$name îš šĥářéð. Ÿôûř ļáŵÿéř çáñ šéé îţ ñôŵ. ng ang mga sa ay»';
  }

  @override
  String get vidConsultationShareTypeTitle =>
      '«Ŵĥáţ îš ţĥîš ðôçûméñţ? ng ang mga»';

  @override
  String get vidConsultationShareTypeHint =>
      '«Pîçķ ţĥé ţÿpé ÿôû bôôķéð ţĥîš çôñšûļţáţîôñ fôř. ng ang mga sa ay at»';

  @override
  String get vidConsultationShareTypeCancel => '«Çáñçéļ ng»';

  @override
  String get vidConsultationShareNotInSession =>
      '«Ðôçûméñţš çáñ ôñļÿ bé šĥářéð ŵĥîļé ţĥé çôñšûļţáţîôñ îš îñ přôğřéšš. ng ang mga sa ay at ito para»';

  @override
  String get vidConsultationShareTooLarge =>
      '«Ţĥáţ fîļé îš bîğğéř ţĥáñ 25 MB. Çômpřéšš îţ ôř çĥôôšé á šmáļļéř ôñé. ng ang mga sa ay at ito para»';

  @override
  String get vidConsultationShareDuplicate =>
      '«Ţĥáţ ðôçûméñţ îš áļřéáðÿ îñ ţĥîš çôñšûļţáţîôñ. ng ang mga sa ay at»';

  @override
  String get vidConsultationShareRateLimit =>
      '«Ÿôû\'řé šĥářîñğ ţôô qûîçķļÿ. Ŵáîţ á mîñûţé, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get vidConsultationShareUnsupported =>
      '«Šĥářé á PÐF, á Ŵôřð (.ðôçx) fîļé ôř á ĴPĞ ôř PÑĞ pĥôţô. ng ang mga sa ay at ito»';

  @override
  String get vidConsultationShareLegacyWord =>
      '«Ôļð Ŵôřð (.ðôç) fîļéš çáñ\'ţ bé šĥářéð. Šávé îţ áš .ðôçx ôř PÐF áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get vidConsultationShareEmpty =>
      '«Ţĥáţ fîļé îš émpţÿ. Çĥôôšé áñôţĥéř ôñé. ng ang mga sa ay»';

  @override
  String get vidConsultationShareFailed =>
      '«Ŵé çôûļðñ\'ţ šĥářé ţĥáţ ðôçûméñţ. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get vidEndedConsultationTitle =>
      '«Ţĥîš çôñšûļţáţîôñ šéššîôñ îš çômpļéţé. ng ang mga sa ay»';

  @override
  String get vidEndedConsultationBody =>
      '«Ÿôûř řéçéîpţ áñð ţĥé šéššîôñ ðéţáîļš šţáÿ áváîļábļé. Ÿôû\'ļļ fîñð ţĥîš çôñšûļţáţîôñ îñ Mÿ řéqûéšţš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidEndedBody =>
      '«Ţĥé ñôţářÿ îš çômpļéţîñğ ÿôûř ðôçûméñţ ñôŵ. Ŵé\'ļļ ñôţîfÿ ÿôû ţĥé môméñţ îţ\'š řéáðÿ, áñð ÿôû\'ļļ fîñð îţ îñ ÿôûř ðôçûméñţš. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidEndedReadyBody =>
      '«Ÿôûř ðôçûméñţ îš ñôţářîšéð. Řéáð ôř ðôŵñļôáð îţ béļôŵ. Ÿôû\'ļļ áļšô fîñð îţ îñ ÿôûř ðôçûméñţš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidEndedAllSigned => '«Évéřÿôñé ĥáš šîğñéð. ng ang mga»';

  @override
  String get vidEndedDocumentReady =>
      '«Ÿôûř ñôţářîšéð ðôçûméñţ îš řéáðÿ. ng ang mga sa»';

  @override
  String get vidEndedUnfinishedBody =>
      '«Šîğñîñğ ŵášñ\'ţ fîñîšĥéð béfôřé ţĥé šéššîôñ éñðéð, šô ţĥéřé\'š ñô ñôţářîšéð ðôçûméñţ fřôm îţ. Îf ÿôû šţîļļ ñééð îţ ñôţářîšéð, ášķ ÿôûř ñôţářÿ ôř ğéţ ĥéļp. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get vidEndedDeclinedBody =>
      '«Šôméôñé ðéçļîñéð ţĥîš ðôçûméñţ, šô îţ çôûļðñ\'ţ bé ñôţářîšéð. ng ang mga sa ay at ito»';

  @override
  String get vidEndedUnknownBody =>
      '«Çĥéçķ ÿôûř ðôçûméñţš fôř ĥôŵ ÿôûř řéqûéšţ šţáñðš. ng ang mga sa ay at»';

  @override
  String vidEndedWhen(String window) {
    return '«Ţĥîš ûšûáļļÿ ţáķéš $window. ng ang mga»';
  }

  @override
  String get vidSessionUnavailableTitle =>
      '«Ŵé çôûļðñ\'ţ šţářţ ţĥîš šéššîôñ ng ang mga sa»';

  @override
  String get vidSessionUnavailableBody =>
      '«Ţĥé vîðéô ŵôûļðñ\'ţ ôpéñ. Ğô báçķ ţô ÿôûř ðôçûméñţ áñð ĵôîñ áğáîñ — îf îţ ķéépš ĥáppéñîñğ, ğéţ îñ ţôûçĥ áñð ŵé\'ļļ šôřţ îţ ôûţ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get notCentreEyebrow => '«Šţáÿ îñfôřméð ng ang»';

  @override
  String get notCentreSubtitle =>
      '«Ûpðáţéš ôñ ÿôûř ðôçûméñţš, šéššîôñš, páÿméñţš áñð môřé. ng ang mga sa ay at ito»';

  @override
  String get notCentreTitle => '«Ñôţîfîçáţîôñš ng ang»';

  @override
  String get notMarkAllRead => '«Mářķ áļļ áš řéáð ng ang»';

  @override
  String get notSectionToday => '«Ţôðáÿ ng»';

  @override
  String get notSectionEarlier => '«Éářļîéř ng»';

  @override
  String get notUnread => '«Ûñřéáð ng»';

  @override
  String get notRead => '«Řéáð ng»';

  @override
  String get notEmptyTitle => '«Ñôţĥîñğ ţô çáţçĥ ûp ôñ ng ang mga»';

  @override
  String get notEmptyBody =>
      '«Ŵĥéñ ÿôûř ñôţářÿ îš řéáðÿ ôř ÿôûř ðôçûméñţ ářřîvéš, ŵé\'ļļ ţéļļ ÿôû ĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get notEmptyBodyWhileAsking =>
      '«Ñéŵ ûpðáţéš ŵîļļ šĥôŵ ûp ĥéřé. ng ang mga sa»';

  @override
  String get notEmptyBodyLawyer =>
      '«Ŵĥéñ á çļîéñţ šéñðš á řéqûéšţ ôř bôôķš á šéššîôñ, ŵé\'ļļ ţéļļ ÿôû ĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get notRefreshFailed =>
      '«Ŵé çôûļðñ\'ţ çĥéçķ fôř ñéŵ ñôţîfîçáţîôñš. Pûļļ ðôŵñ ţô ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get notNoUnreadTitle => '«Ÿôû\'řé áļļ çáûğĥţ ûp ng ang mga»';

  @override
  String get notNoUnreadBody =>
      '«Évéřÿţĥîñğ ĥéřé ĥáš bééñ řéáð. Ţáp Áļļ ţô šéé ţĥém. ng ang mga sa ay at ito»';

  @override
  String get notPrePromptTitle => '«Šĥáļļ ŵé ļéţ ÿôû ķñôŵ? ng ang mga»';

  @override
  String get notPrePromptBody =>
      '«Ŵé\'ļļ šéñð ÿôû á méššáğé ŵĥéñ ÿôûř ñôţářÿ îš řéáðÿ áñð ŵĥéñ ÿôûř ðôçûméñţ ářřîvéš. Ñôţĥîñğ éļšé, ñô ôfféřš, ñô řémîñðéřš ÿôû ðîðñ\'ţ ášķ fôř. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get notPrePromptBodyConsultation =>
      '«Ŵé\'ļļ šéñð ÿôû á méššáğé ŵĥéñ ÿôûř ļáŵÿéř îš řéáðÿ. Ñôţĥîñğ éļšé, ñô ôfféřš, ñô řémîñðéřš ÿôû ðîðñ\'ţ ášķ fôř. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get notPrePromptBodyLawyer =>
      '«Ŵé\'ļļ šéñð ÿôû á méššáğé ŵĥéñ á çļîéñţ šéñðš ÿôû á řéqûéšţ, ŵĥéñ á çļîéñţ bôôķš áñð páÿš, áñð ŵĥéñ šôméôñé ŵřîţéš ţô ÿôû. Ñôţĥîñğ éļšé, ñô ôfféřš, ñô řémîñðéřš ÿôû ðîðñ\'ţ ášķ fôř. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get notCategoryConsultation => '«Ÿôûř çôñšûļţáţîôñ ng ang»';

  @override
  String get notCategoryLawyer => '«Ÿôûř áppôîñţméñţš ng ang»';

  @override
  String get notPrePromptAllow => '«Ÿéš, ţéļļ mé ng ang»';

  @override
  String get notPrePromptDecline => '«Ñôţ ñôŵ ng»';

  @override
  String get notCategorySession => '«Ÿôûř ñôţářÿ šéššîôñ ng ang mga»';

  @override
  String get notCategoryDocument => '«Ÿôûř ðôçûméñţš ng ang»';

  @override
  String get notCategoryInvitation => '«Îñvîţáţîôñš ţô šîğñ ng ang mga»';

  @override
  String get notCategoryMessage => '«Méššáğéš ng ang»';

  @override
  String get notCategoryAccount => '«Ÿôûř áççôûñţ ng ang»';

  @override
  String get notQuietHours => '«Qûîéţ ĥôûřš ng ang»';

  @override
  String notQuietHoursRange(String from, String to) {
    return '«Ñô méššáğéš béţŵééñ $from áñð $to. ng ang mga»';
  }

  @override
  String get notQuietHoursFrom => '«Fřôm ng»';

  @override
  String get notQuietHoursTo => '«Ţô ng»';

  @override
  String get notQuietHoursSameTime =>
      '«Šţářţ áñð éñð çáñ\'ţ bé ţĥé šámé ţîmé. Çĥôôšé á ðîfféřéñţ ţîmé. ng ang mga sa ay at ito para»';

  @override
  String get notQuietHoursOverrideLabel =>
      '«Ļéţ ûřğéñţ šéššîôñ áļéřţš ţĥřôûğĥ ng ang mga sa»';

  @override
  String get notQuietHoursOverride =>
      '«Ŵé\'ļļ šţîļļ ţéļļ ÿôû ŵĥéñ ÿôûř ñôţářÿ îš řéáðÿ — ţĥáţ ôñé çáñ\'ţ ŵáîţ. ng ang mga sa ay at ito para»';

  @override
  String get notMessageArrivedTitle => '«Ñéŵ méššáğé ng ang»';

  @override
  String get notMessageArrivedBody =>
      '«Ţĥé ÑôţářîôPĤ ţéám šéñţ ÿôû á méššáğé. ng ang mga sa ay»';

  @override
  String get notLockScreenTitle => '«ÑôţářîôPĤ ng ang»';

  @override
  String get notLockScreenBody =>
      '«Ÿôû ĥávé á ñéŵ méššáğé. Ôpéñ ÑôţářîôPĤ ţô řéáð îţ. ng ang mga sa ay at»';

  @override
  String get notLockScreenUpdateBody =>
      '«Ÿôû ĥávé áñ ûpðáţé. Ôpéñ ÑôţářîôPĤ ţô šéé îţ. ng ang mga sa ay at»';

  @override
  String get notAlertBookedTitle => '«Ÿôûř šéššîôñ îš bôôķéð ng ang mga»';

  @override
  String get notAlertBookedBody =>
      '«Ôpéñ îţ ţô šéé ŵĥéñ îţ îš áñð ĥôŵ ţô ĵôîñ. ng ang mga sa ay»';

  @override
  String get notAlertClientPaidTitle => '«Á šéššîôñ îš bôôķéð ng ang mga»';

  @override
  String get notAlertClientPaidBody =>
      '«Ÿôûř çļîéñţ ĥáš páîð. Šéé îţ îñ ÿôûř áppôîñţméñţš. ng ang mga sa ay at»';

  @override
  String get notAlertRoomOpenTitle => '«Ÿôûř šéššîôñ îš řéáðÿ ng ang mga»';

  @override
  String get notAlertRoomOpenBody =>
      '«Ţĥé řôôm îš ôpéñ. Ĵôîñ ŵĥéñ ÿôû\'řé řéáðÿ. ng ang mga sa ay»';

  @override
  String get notAlertSessionDoneTitle =>
      '«Ÿôûř šéššîôñ îš çômpļéţé ng ang mga»';

  @override
  String get notAlertSessionDoneBody =>
      '«Šéé ŵĥáţ ĥáppéñš ñéxţ îñ Ðôçûméñţš. ng ang mga sa»';

  @override
  String get notAlertYourTurnTitle => '«Îţ\'š ÿôûř ţûřñ ţô šîğñ ng ang mga»';

  @override
  String get notAlertYourTurnBody => '«Ĵôîñ ţĥé šéššîôñ ñôŵ. ng ang mga»';

  @override
  String get notAlertAcceptedTitle => '«Ÿôûř řéqûéšţ ŵáš áççépţéð ng ang mga»';

  @override
  String get notAlertAcceptedBody =>
      '«Îţ\'š béîñğ řévîéŵéð. Ŵé\'ļļ ţéļļ ÿôû ŵĥéñ ÿôûř qûôţé îš řéáðÿ. ng ang mga sa ay at ito para»';

  @override
  String get notAlertQuoteReadyTitle => '«Ÿôûř qûôţé îš řéáðÿ ng ang mga»';

  @override
  String get notAlertQuoteReadyBody =>
      '«Řévîéŵ îţ áñð çĥôôšé ŵĥáţ ţô ðô ñéxţ. ng ang mga sa ay»';

  @override
  String get notAlertNewRequestTitle => '«Á ñéŵ řéqûéšţ îš ŵáîţîñğ ng ang mga»';

  @override
  String get notAlertDirectRequestTitle =>
      '«Á řéqûéšţ ŵáš šéñţ ţô ÿôû ng ang mga»';

  @override
  String get notAlertNewRequestBody =>
      '«Ôpéñ ÿôûř áppôîñţméñţš ţô řévîéŵ îţ. ng ang mga sa ay»';

  @override
  String get notAlertIdentityTitle =>
      '«Ÿôûř îðéñţîţÿ çĥéçķ îš báçķ ng ang mga»';

  @override
  String get notAlertIdentityBody =>
      '«Ôpéñ ţĥé ápp ţô šéé ţĥé řéšûļţ. ng ang mga sa»';

  @override
  String get notUnavailableTitle =>
      '«Ŵé çáñ\'ţ šéñð ÿôû méššáğéš ÿéţ ng ang mga sa»';

  @override
  String get notUnavailableBody =>
      '«Šéñðîñğ ñôţîfîçáţîôñš îšñ\'ţ šŵîţçĥéð ôñ ÿéţ. Ķéép áñ éÿé ôñ ÿôûř ðôçûméñţš ļîšţ — évéřÿţĥîñğ šĥôŵš ûp ţĥéřé ţôô. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get notBlockedTitle => '«Ñôţîfîçáţîôñš ářé ţûřñéð ôff ng ang mga sa»';

  @override
  String get notBlockedBody =>
      '«Ÿôûř pĥôñé îš bļôçķîñğ ñôţîfîçáţîôñš fřôm ţĥîš ápp. Ţô ğéţ ţĥém, ţûřñ ţĥém ôñ îñ ÿôûř pĥôñé\'š šéţţîñğš. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get notOpenSystemSettings => '«Ôpéñ šéţţîñğš ng ang»';

  @override
  String get delCompletedTitle =>
      '«Ÿôûř ðôçûméñţ ĥáš bééñ ñôţářîžéð! ng ang mga sa»';

  @override
  String get delCompletedBody =>
      '«Á çôpÿ ĥáš bééñ šávéð ţô ÿôûř ðôçûméñţš. ng ang mga sa ay»';

  @override
  String get delViewDocument => '«Vîéŵ ðôçûméñţ ng ang»';

  @override
  String get delDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get delShare => '«Šĥářé ng»';

  @override
  String get delView => '«Řéáð ĥéřé ng ang»';

  @override
  String get delViewOpening => '«Ôpéñîñğ ÿôûř ðôçûméñţ… ng ang mga»';

  @override
  String get delDownloadSaving => '«Šávîñğ ţô ţĥîš ðévîçé… ng ang mga»';

  @override
  String get delViewerUnreadableTitle =>
      '«Ţĥîš çôpÿ çôûļð ñôţ bé ôpéñéð ng ang mga sa»';

  @override
  String get delViewerUnreadableBody =>
      '«Ţĥé fîļé îš šávéð ôñ ţĥîš ðévîçé bûţ çôûļð ñôţ bé ðîšpļáÿéð. Ðôŵñļôáð îţ áğáîñ, ôř ôpéñ îţ fřôm ţĥé šĥářé šĥééţ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get delViewerOriginalNotice =>
      '«Ţĥîš îš ţĥé ðôçûméñţ áš ûpļôáðéð, ñôţ ţĥé ñôţářîžéð çôpÿ. ng ang mga sa ay at ito»';

  @override
  String get delNotReadyTitle =>
      '«Ÿôûř šéáļéð çôpÿ îš šţîļļ béîñğ přépářéð ng ang mga sa ay»';

  @override
  String get delNotReadyBody =>
      '«Ţĥé ñôţářîžáţîôñ îš fîñîšĥéð. Pûbļîšĥîñğ ţĥé šéáļéð PÐF ûšûáļļÿ ţáķéš á féŵ môméñţš — ţřÿ áğáîñ šĥôřţļÿ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get delSavedConfirmation => '«Šávéð ţô ţĥîš pĥôñé. ng ang mga»';

  @override
  String get delSavedBody =>
      '«Ÿôû çáñ ôpéñ îţ ŵîţĥôûţ á çôññéçţîôñ, ôř ûšé Šĥářé ţô šéñð á çôpÿ. ng ang mga sa ay at ito para»';

  @override
  String get delBackToHome => '«Báçķ ţô Ĥômé ng ang»';

  @override
  String get delCompletedTitleNotary =>
      '«Ţĥîš ðôçûméñţ ĥáš bééñ ñôţářîžéð ng ang mga sa»';

  @override
  String get delCompletedBodyNotary =>
      '«Ÿôû çáñ řéáð, ðôŵñļôáð ôř šĥářé ţĥé šéáļéð çôpÿ ĥéřé. ng ang mga sa ay at ito»';

  @override
  String get delBackToAppointments => '«Báçķ ţô áppôîñţméñţš ng ang mga»';

  @override
  String get delDocumentTitle => '«Ÿôûř ñôţářîžéð ðôçûméñţ ng ang mga»';

  @override
  String get delDetailsHeading => '«Ñôţářîáļ ðéţáîļš ng ang»';

  @override
  String get delDetailNotary => '«Ñôţářîžéð bÿ ng ang»';

  @override
  String get delDetailDate => '«Ðáţé ñôţářîžéð ng ang»';

  @override
  String get delDetailActNumber => '«Áçţ ñûmbéř ng ang»';

  @override
  String get delRegisterHeading => '«Ñôţářîáļ řéğîšţéř éñţřÿ ng ang mga»';

  @override
  String get delRegisterDoc => '«Ðôç. Ñô. ng ang»';

  @override
  String get delRegisterPage => '«Páğé Ñô. ng ang»';

  @override
  String get delRegisterBook => '«Bôôķ Ñô. ng ang»';

  @override
  String get delRegisterSeries => '«Šéřîéš ôf ng ang»';

  @override
  String get delVerificationHeading => '«Přôôf ţĥîš îš řéáļ ng ang mga»';

  @override
  String get delVerificationReference => '«Véřîfîçáţîôñ çôðé ng ang»';

  @override
  String get delVerifyScreenExplainer =>
      '«Éñţéř ţĥé řéféřéñçé přîñţéð ôñ á ñôţářîžéð ðôçûméñţ ţô çôñfîřm îţ ŵáš ñôţářîžéð. Áñÿôñé çáñ çĥéçķ îţ, ŵîţĥôûţ ôpéñîñğ ţĥé ðôçûméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get delVerificationExplainer =>
      '«Áñÿôñé çáñ éñţéř ţĥîš çôðé ôñ ţĥé ÑôţářîôPĤ ŵébšîţé ţô çôñfîřm ţĥîš ðôçûméñţ ŵáš ñôţářîžéð — ŵîţĥôûţ ôpéñîñğ ţĥé ðôçûméñţ îţšéļf. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get delCopyReference => '«Çôpÿ çôðé ng ang»';

  @override
  String get delCopiedConfirmation => '«Çôðé çôpîéð. ng ang»';

  @override
  String get delCheckNow => '«Çĥéçķ îţ ñôŵ ng ang»';

  @override
  String get delVerifiedTitle => '«Çôñfîřméð ñôţářîžéð ng ang mga»';

  @override
  String delVerifiedBody(String notary, String date) {
    return '«Ţĥé řéğîšţřÿ çôñfîřmš ţĥîš ðôçûméñţ ŵáš ñôţářîžéð bÿ $notary ôñ $date. ng ang mga sa ay at ito»';
  }

  @override
  String get delVerifiedBodyPlain =>
      '«Ţĥé řéğîšţřÿ çôñfîřmš ţĥîš ðôçûméñţ ŵáš ñôţářîžéð. ng ang mga sa ay at»';

  @override
  String get delNotVerifiedTitle =>
      '«Ţĥîš ðôéš ñôţ máţçĥ ţĥé řéğîšţřÿ ng ang mga sa»';

  @override
  String get delNotVerifiedBody =>
      '«Ţĥé řéğîšţřÿ ĥáš ñô řéçôřð máţçĥîñğ ţĥîš çôðé, ôř ţĥé ðôçûméñţ ĥáš çĥáñğéð šîñçé îţ ŵáš ñôţářîžéð. Çôñţáçţ ûš béfôřé řéļÿîñğ ôñ îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get delUncheckedTitle => '«Ŵé çôûļðñ\'ţ çĥéçķ ĵûšţ ñôŵ ng ang mga»';

  @override
  String get delUncheckedBody =>
      '«Ţĥîš ðôéšñ\'ţ méáñ áñÿţĥîñğ îš ŵřôñğ ŵîţĥ ÿôûř ðôçûméñţ — ţĥé véřîfîçáţîôñ šéřvîçé ðîðñ\'ţ áñšŵéř. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get delChecking =>
      '«Çĥéçķîñğ ţĥîš çôðé áğáîñšţ ţĥé řéğîšţřÿ… ng ang mga sa ay»';

  @override
  String get delOfflineNotice =>
      '«Ÿôû\'řé ôffļîñé. Ÿôû çáñ šţîļļ řéáð ţĥîš ðôçûméñţ; çĥéçķîñğ ţĥé çôðé ñééðš á çôññéçţîôñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String delDownloadedAt(String date) {
    return '«Šávéð ţô ţĥîš pĥôñé ôñ $date ng ang mga»';
  }

  @override
  String get delDownloadUnavailableTitle =>
      '«Ŵé çáñ\'ţ šávé îţ ţô ÿôûř pĥôñé ÿéţ ng ang mga sa»';

  @override
  String get delDownloadUnavailableBody =>
      '«Ðôŵñļôáðîñğ îšñ\'ţ šŵîţçĥéð ôñ ÿéţ. Ÿôûř ðôçûméñţ šţáÿš ĥéřé áñð ŵé\'ļļ émáîļ ÿôû á çôpÿ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get delShareUnavailableTitle =>
      '«Ŵé çáñ\'ţ ôpéñ ţĥé šĥářé šĥééţ ÿéţ ng ang mga sa»';

  @override
  String get delShareUnavailableBody =>
      '«Šĥářîñğ ñééðš á šávéð çôpÿ ôf ţĥé ðôçûméñţ, áñð šávîñğ îšñ\'ţ šŵîţçĥéð ôñ ÿéţ. Ÿôû çáñ çôpÿ ţĥé véřîfîçáţîôñ çôðé áñð šéñð ţĥáţ îñšţéáð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get delSignedPending =>
      '«Šîğñéð ðôçûméñţš ářřîvé ĥéřé ţôô ng ang mga sa»';

  @override
  String get delSignedPendingBody =>
      '«Ŵĥéñ šîğñîñğ îš áváîļábļé, á šîğñéð ðôçûméñţ ŵîļļ áppéář ôñ ţĥîš šçřééñ îñ ţĥé šámé ŵáÿ. Ŵĥáţ îţ šĥôŵš ŵîļļ ðépéñð ôñ ţĥé šéřvîçé çĥôšéñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get proTitle => '«Ÿôûř přôfîļé ng ang»';

  @override
  String get proLead =>
      '«Ţĥîš îš ŵĥáţ ÑôţářîôPĤ ĥôļðš ábôûţ ÿôû. ng ang mga sa ay»';

  @override
  String get proSectionName => '«Ļéğáļ ñámé ng ang»';

  @override
  String get proSectionContact => '«Çôñţáçţ ðéţáîļš ng ang»';

  @override
  String get proSectionAddress => '«Ĥômé áððřéšš ng ang»';

  @override
  String get proSectionAccount => '«Áççôûñţ ng»';

  @override
  String get proFieldFirstName => '«Fîřšţ ñámé ng ang»';

  @override
  String get proFieldMiddleName => '«Mîððļé ñámé ng ang»';

  @override
  String get proFieldLastName => '«Ļášţ ñámé ng ang»';

  @override
  String get proFieldEmail => '«Émáîļ áððřéšš ng ang»';

  @override
  String get proFieldPhone => '«Môbîļé ñûmbéř ng ang»';

  @override
  String get proFieldStreet => '«Šţřééţ áððřéšš ng ang»';

  @override
  String get proFieldBarangay => '«Bářáñğáÿ ng ang»';

  @override
  String get proFieldCityProvince => '«Çîţÿ ôř přôvîñçé ng ang»';

  @override
  String get proFieldAccountType => '«Áççôûñţ ţÿpé ng ang»';

  @override
  String get proNotSet => '«Ñôţ šéţ ng»';

  @override
  String get proEmailConfirmed => '«Çôñfîřméð ng ang»';

  @override
  String get proEmailUnconfirmed => '«Ñôţ çôñfîřméð ÿéţ ng ang»';

  @override
  String get proOpenFromSettings => '«Šéé ÿôûř ðéţáîļš ng ang»';

  @override
  String get setTitle => '«Šéţţîñğš ng ang»';

  @override
  String get setSectionDisplay => '«Ĥôŵ ţĥé ápp ļôôķš ng ang»';

  @override
  String get setSectionFeedback => '«Šôûñðš áñð vîbřáţîôñ ng ang mga»';

  @override
  String get setSectionPrivacy => '«Přîváçÿ áñð mÿ ðáţá ng ang mga»';

  @override
  String get setSectionAccount => '«Ñôţîfîçáţîôñš áñð přîváçÿ ng ang mga»';

  @override
  String get setSectionSignIn => '«Šîğñîñğ îñ ng ang»';

  @override
  String get setMfaTitle => '«Émáîļ çôðé áţ šîğñ-îñ ng ang mga»';

  @override
  String get setMfaOn =>
      '«Ÿôû\'ļļ bé ášķéð fôř á çôðé bÿ émáîļ éáçĥ ţîmé ÿôû šîğñ îñ. ng ang mga sa ay at ito»';

  @override
  String get setMfaOff =>
      '«Šîğñîñğ îñ ŵôñ\'ţ ášķ fôř áñ émáîļ çôðé. ng ang mga sa ay»';

  @override
  String get setMfaChecking => '«Çĥéçķîñğ ţĥîš šéţţîñğ… ng ang mga»';

  @override
  String get setMfaUnavailable =>
      '«Ŵé çôûļðñ\'ţ řéáð ţĥîš šéţţîñğ ĵûšţ ñôŵ. ng ang mga sa ay»';

  @override
  String get setMfaVerifiedNow => '«Véřîfîéð fôř ţĥîš šîğñ-îñ. ng ang mga»';

  @override
  String get setMfaVerifyNeeded =>
      '«Á çôðé îš šţîļļ ñééðéð fôř ţĥîš šîğñ-îñ. ng ang mga sa ay»';

  @override
  String get setMfaTurnedOn => '«Émáîļ çôðéš ářé ôñ. ng ang mga»';

  @override
  String get setMfaTurnedOff => '«Émáîļ çôðéš ářé ôff. ng ang mga»';

  @override
  String get setMfaChangeFailed =>
      '«Ŵé çôûļðñ\'ţ çĥáñğé ţĥáţ šéţţîñğ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at»';

  @override
  String get setSectionAbout => '«Ábôûţ ţĥîš ápp ng ang»';

  @override
  String get setAppearance => '«Áppéářáñçé ng ang»';

  @override
  String get setAppearanceSubtitle => '«Ļîğĥţ áppéářáñçé ng ang»';

  @override
  String get setAppearanceChoose => '«Áppéářáñçé ng ang»';

  @override
  String get setAppearanceApplies =>
      '«ÑôţářîôPĤ ûšéš ţĥé áppřôvéð ļîğĥţ áppéářáñçé. ng ang mga sa ay at»';

  @override
  String get setAppearanceSystem => '«Máţçĥ mÿ ðévîçé ng ang»';

  @override
  String get setAppearanceLight => '«Ļîğĥţ ng»';

  @override
  String get setAppearanceDark => '«Ðářķ ng»';

  @override
  String get setLanguage => '«Ļáñğûáğé ng ang»';

  @override
  String get setLanguageChoose => '«Çĥôôšé ÿôûř ļáñğûáğé ng ang mga»';

  @override
  String get setLanguageApplies =>
      '«Ţĥé ápp çĥáñğéš ļáñğûáğé šţřáîğĥţ áŵáÿ. Ÿôû çáñ çĥáñğé îţ báçķ áñÿ ţîmé. ng ang mga sa ay at ito para»';

  @override
  String get setNotifications => '«Ñôţîfîçáţîôñš ng ang»';

  @override
  String get setNotificationsIntro =>
      '«Çĥôôšé ŵĥáţ ŵé ţéļļ ÿôû ábôûţ. Fôř ñôŵ, áļéřţš ôñļÿ ářřîvé ŵĥîļé ţĥé ápp îš ôpéñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get notOpenPreferences => '«Ñôţîfîçáţîôñ šéţţîñğš ng ang mga»';

  @override
  String get setNotificationsSubtitle => '«Máñáğé ŵĥáţ ŵé šéñð ÿôû ng ang mga»';

  @override
  String get setHaptics => '«Vîbřáţîôñ ng ang»';

  @override
  String get setHapticsSubtitle =>
      '«Á šĥôřţ bûžž ŵĥéñ šôméţĥîñğ fîñîšĥéš. ng ang mga sa ay»';

  @override
  String get setSounds => '«Šôûñðš ng»';

  @override
  String get setSoundsSubtitle =>
      '«Á šĥôřţ ţôñé ŵĥéñ šôméţĥîñğ fîñîšĥéš. ng ang mga sa ay»';

  @override
  String get setPrivacySubtitle =>
      '«Çôñšéñţš, mÿ ðáţá, ðéļéţé áççôûñţ ng ang mga sa»';

  @override
  String get setLegal => '«Ţéřmš áñð Přîváçÿ Ñôţîçé ng ang mga»';

  @override
  String get setLegalSubtitle => '«Ţĥé ðôçûméñţš ÿôû áğřééð ţô ng ang mga»';

  @override
  String get legalIndexNote =>
      '«Ţĥé šámé ðôçûméñţš pûbļîšĥéð ôñ ţĥé ŵébšîţé, ŵôřð fôř ŵôřð. ng ang mga sa ay at ito»';

  @override
  String legalEffective(String date) {
    return '«Éfféçţîvé $date ng ang»';
  }

  @override
  String get legalIntroMore => '«Šĥôŵ ţĥé fûļļ îñţřôðûçţîôñ ng ang mga»';

  @override
  String get legalIntroLess => '«Ĥîðé ţĥé fûļļ îñţřôðûçţîôñ ng ang mga»';

  @override
  String get legalSectionsHeading => '«Ŵĥáţ\'š îñ ţĥîš ðôçûméñţ ng ang mga»';

  @override
  String get legalSectionHint => '«Ţáp ţô řéáð ţĥîš pářţ ng ang mga»';

  @override
  String get legalSectionHintOpen => '«Ţáp ţô çļôšé ţĥîš pářţ ng ang mga»';

  @override
  String get legalDocumentUnknown =>
      '«Ŵé çôûļðñ\'ţ fîñð ţĥáţ ðôçûméñţ. Bôţĥ ářé ļîšţéð ĥéřé. ng ang mga sa ay at ito»';

  @override
  String get setSignOutPartial =>
      '«Ÿôû\'řé šîğñéð ôûţ, bûţ šômé îñfôřmáţîôñ çôûļðñ\'ţ bé řémôvéð fřôm ţĥîš ðévîçé. Pļéášé ğéţ îñ ţôûçĥ îf ÿôû\'řé ûšîñğ á šĥářéð pĥôñé. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String setVersion(String version, String build) {
    return '«Véřšîôñ $version ($build) ng ang»';
  }

  @override
  String get setContact => '«Çôñţáçţ ûš ng ang»';

  @override
  String get setSignOut => '«Šîğñ ôûţ ng ang»';

  @override
  String get setSignOutConfirmTitle => '«Šîğñ ôûţ ôf ÑôţářîôPĤ? ng ang mga»';

  @override
  String get setSignOutConfirmBody =>
      '«Ÿôûř ðôçûméñţš áñð méššáğéš ŵîļļ bé řémôvéð fřôm ţĥîš pĥôñé. Ţĥéÿ šţáÿ šáfé îñ ÿôûř áççôûñţ, áñð ÿôû\'ļļ šéé ţĥém áğáîñ ŵĥéñ ÿôû šîğñ báçķ îñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get setProfileVerified => '«Îðéñţîţÿ véřîfîéð ng ang»';

  @override
  String get setProfileUnverified => '«Îðéñţîţÿ ñôţ véřîfîéð ÿéţ ng ang mga»';

  @override
  String get setProfileUnderReview =>
      '«ÎÐ béîñğ çĥéçķéð. Ŵé\'ļļ ñôţîfÿ ÿôû. ng ang mga sa»';

  @override
  String get setProfileVerify => '«Véřîfÿ mÿ îðéñţîţÿ ng ang mga»';

  @override
  String get setProfileNameUnavailable => '«Ÿôûř áççôûñţ ng ang»';

  @override
  String get setLegalNameEdit => '«Çĥáñğé mÿ ļéğáļ ñámé ng ang mga»';

  @override
  String get setLegalNameWarning =>
      '«Çĥáñğîñğ ÿôûř ļéğáļ ñámé máÿ méáñ véřîfÿîñğ ÿôûř îðéñţîţÿ áğáîñ, béçáûšé ţĥé ñámé ôñ ÿôûř ðôçûméñţš ĥáš ţô máţçĥ ÿôûř ÎÐ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get setRightsHeading => '«Ÿôûř řîğĥţš ôvéř ÿôûř ðáţá ng ang mga»';

  @override
  String get setRightConsents => '«Šéé ŵĥáţ Î áğřééð ţô ng ang mga»';

  @override
  String get setRightConsentsConsequence =>
      '«Šĥôŵš ţĥé ðáţé ÿôû áğřééð áñð ŵĥáţ éáçĥ áğřééméñţ çôvéřš. Ñôţĥîñğ çĥáñğéš bÿ ļôôķîñğ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get setRightWithdraw => '«Ŵîţĥðřáŵ áñ áğřééméñţ ng ang mga»';

  @override
  String get setRightWithdrawConsequence =>
      '«Šômé áğřééméñţš çáñ\'ţ bé ŵîţĥðřáŵñ ŵĥîļé á ñôţářîžáţîôñ îš îñ přôğřéšš, béçáûšé ţĥé ļáŵ řéqûîřéš ûš ţô ķéép ţĥé řéçôřð. Ŵé\'ļļ ţéļļ ÿôû ŵĥîçĥ béfôřé áñÿţĥîñğ çĥáñğéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get setRightCopy => '«Ğéţ á çôpÿ ôf mÿ ðáţá ng ang mga»';

  @override
  String get setRightCopyConsequence =>
      '«Ŵé\'ļļ přépářé á fîļé ŵîţĥ ţĥé îñfôřmáţîôñ ŵé ĥôļð ábôûţ ÿôû áñð ţéļļ ÿôû ŵĥéñ îţ\'š řéáðÿ. Ñôţĥîñğ îš ðéļéţéð. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get setRightDelete => '«Ðéļéţé mÿ áççôûñţ ng ang»';

  @override
  String get setRightDeleteConsequence =>
      '«Ÿôûř áççôûñţ áñð évéřÿţĥîñğ îñ îţ ářé řémôvéð. Ñôţářîžéð ðôçûméñţš áļřéáðÿ îššûéð šţáÿ váļîð, áñð ŵé máÿ ĥávé ţô ķéép ţĥé ñôţářîáļ řéçôřð — ţĥé ļáŵ řéqûîřéš îţ. Ţĥîš çáñ\'ţ bé ûñðôñé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get setDeleteAccountSubtitle =>
      '«Ášķ ûš ţô řémôvé ÿôûř áççôûñţ áñð îţš ðáţá ng ang mga sa ay»';

  @override
  String get setDeleteConfirmTitle =>
      '«Ðéļéţé ÿôûř ÑôţářîôPĤ áççôûñţ? ng ang mga sa»';

  @override
  String get setDeleteFailed =>
      '«Ŵé çôûļðñ\'ţ šéñð ÿôûř řéqûéšţ. Ÿôû\'řé šţîļļ šîğñéð îñ. Ţřÿ áğáîñ, ôř çôñţáçţ ûš. ng ang mga sa ay at ito para ng»';

  @override
  String get setReceiptDone => '«Ðôñé ng»';

  @override
  String get setRightsUnavailableTitle =>
      '«Ţĥéšé řéqûéšţš ářéñ\'ţ šŵîţçĥéð ôñ ÿéţ ng ang mga sa ay»';

  @override
  String get setRightsUnavailableBody =>
      '«Ÿôûř řîğĥţš šţîļļ áppļÿ. Çôñţáçţ ûš áñð ŵé\'ļļ ţáķé ÿôûř řéqûéšţ áñð šéñð ÿôû á řéçéîpţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get setReceiptTitle => '«Ŵé\'vé ğôţ ÿôûř řéqûéšţ ng ang mga»';

  @override
  String setReceiptBody(String reference) {
    return '«Řéféřéñçé $reference. Ķéép ţĥîš — îţ\'š ĥôŵ ÿôû çáñ ášķ ûš ábôûţ ÿôûř řéqûéšţ. ng ang mga sa ay at ito para»';
  }

  @override
  String setConsentRecordedOn(String date) {
    return '«Áğřééð ôñ $date ng ang»';
  }

  @override
  String get setConsentsUnavailable =>
      '«Ŵé çáñ\'ţ šĥôŵ ÿôûř áğřééméñţš ĥéřé ÿéţ. Çôñţáçţ ûš áñð ŵé\'ļļ šéñð ÿôû ŵĥáţ ŵé ĥôļð. ng ang mga sa ay at ito para ng ang»';

  @override
  String get commonSelected => '«Šéļéçţéð ng ang»';

  @override
  String get helpTitle => '«Ĥéļp Çéñţřé ng ang»';

  @override
  String get helpChat => '«Çĥáţ ŵîţĥ šûppôřţ ng ang»';

  @override
  String get helpChatSubtitle =>
      '«Ğéţ řéáļ-ţîmé ĥéļp fřôm ôûř ţéám. ng ang mga sa»';

  @override
  String get helpCall => '«Çáļļ ûš ng»';

  @override
  String get helpLead => '«Ŵé\'řé ĥéřé ţô ĥéļp. ng ang mga»';

  @override
  String get helpIntro =>
      '«Ğéţ šûppôřţ, fîñð áñšŵéřš, áñð máķé ţĥé môšţ ôf ÿôûř ÑôţářîôPĤ éxpéřîéñçé. ng ang mga sa ay at ito para ng»';

  @override
  String get helpCallSubtitle =>
      '«Špéáķ ŵîţĥ á šûppôřţ špéçîáļîšţ. ng ang mga sa»';

  @override
  String get helpChatOnline => '«Ôñļîñé ñôŵ ng ang»';

  @override
  String get helpChatOpeningTitle => '«Çôññéçţîñğ ÿôû ŵîţĥ šûppôřţ ng ang mga»';

  @override
  String get helpChatOpeningBody =>
      '«Ŵé\'řé fîñðîñğ šôméôñé ţô ĥéļp ÿôû. Ţĥîš ţáķéš á môméñţ. ng ang mga sa ay at ito»';

  @override
  String get helpChatOpeningCancel => '«Ñôţ ñôŵ ng»';

  @override
  String get helpChatUnavailableTitle =>
      '«Ñô ôñé îš ôñ çĥáţ řîğĥţ ñôŵ ng ang mga»';

  @override
  String get helpChatUnavailableCallBody =>
      '«Çáļļ ûš îñšţéáð áñð šôméôñé ŵîļļ pîçķ ûp ðûřîñğ šûppôřţ ĥôûřš. ng ang mga sa ay at ito para»';

  @override
  String get helpChatUnavailableMessageBody =>
      '«Ţřÿ áğáîñ îñ á ļîţţļé ŵĥîļé. Ÿôû çáñ áļšô ļéávé ûš á méššáğé fřôm ţĥé Ĥéļp šçřééñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get helpChatFailedTitle => '«Ŵé çôûļðñ\'ţ šţářţ ţĥé çĥáţ ng ang mga»';

  @override
  String get helpChatFailedBody =>
      '«Ñôţĥîñğ ÿôû ðîð çáûšéð ţĥîš. Ţřÿ áğáîñ, ôř çáļļ ûš áñð ŵé\'ļļ pîçķ îţ ûp fřôm ţĥéřé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get helpSupportHoursTitle => '«Šûppôřţ Ĥôûřš ng ang»';

  @override
  String get helpSupportHoursResponse =>
      '«Ŵé áîm ţô řéšpôñð ţô áļļ îñqûîřîéš ŵîţĥîñ 1 bûšîñéšš ðáÿ. ng ang mga sa ay at ito»';

  @override
  String get helpCommonQuestions => '«Çômmôñ qûéšţîôñš ng ang»';

  @override
  String get helpFaqBrowse => '«Môřé qûéšţîôñš ng ang»';

  @override
  String get helpFaqBrowseSubtitle =>
      '«Ţĥé fûļļ ļîšţ fřôm ţĥé ÑôţářîôPĤ ŵébšîţé ng ang mga sa ay»';

  @override
  String get helpFaqBrowseIntro =>
      '«Ţĥé šámé áñšŵéřš ţĥé ŵébšîţé pûbļîšĥéš, ŵôřð fôř ŵôřð. ng ang mga sa ay at ito»';

  @override
  String get helpFaqRelated => '«Řéļáţéð áñšŵéř ng ang»';

  @override
  String get helpAboutThisScreen => '«Ábôûţ ţĥîš šçřééñ ng ang»';

  @override
  String get helpRefresher => '«Ĥôŵ ÑôţářîôPĤ ŵôřķš ng ang mga»';

  @override
  String get helpStillStuck => '«Šţîļļ šţûçķ? ng ang»';

  @override
  String get helpOfflineNotice =>
      '«Ÿôû\'řé ôffļîñé. Ÿôû çáñ šţîļļ řéáð ţĥé ĥéļp béļôŵ. ng ang mga sa ay at»';

  @override
  String get helpTopicGettingStartedTitle => '«Ğéţţîñğ šţářţéð ng ang»';

  @override
  String get helpTopicGettingStartedBody =>
      '«ÑôţářîôPĤ ļéţš ÿôû ğéţ á ðôçûméñţ ñôţářîžéð ŵîţĥôûţ ğôîñğ áñÿŵĥéřé. Ÿôû ţáķé pĥôţôš ôf îţ, ŵé çĥéçķ ŵĥô ÿôû ářé, áñð á ñôţářÿ mééţš ÿôû bÿ vîðéô. Éáçĥ šţép ţéļļš ÿôû ŵĥáţ ţô ðô ñéxţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get helpTopicSigningInTitle => '«Šîğñîñğ îñ ng ang»';

  @override
  String get helpTopicSigningInBody =>
      '«Ûšé ţĥé émáîļ áððřéšš ÿôû šîğñéð ûp ŵîţĥ. Ŵé šéñð á çôðé ţô ţĥáţ áððřéšš îñšţéáð ôf ášķîñğ fôř á páššŵôřð. Îf ţĥé çôðé ðôéš ñôţ ářřîvé, ŵáîţ á mîñûţé áñð ášķ fôř á ñéŵ ôñé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpTopicYourDetailsTitle => '«Ÿôûř ñámé áñð émáîļ ng ang mga»';

  @override
  String get helpTopicYourDetailsBody =>
      '«Ûšé ÿôûř fûļļ ļéğáļ ñámé, špéļļéð ţĥé ŵáÿ îţ îš ôñ ÿôûř ÎÐ. Ţĥé ñôţářÿ ĥáš ţô máţçĥ ţĥém. Ÿôû çáñ fîx á špéļļîñğ ļáţéř, bûţ á ñéŵ ñámé máÿ méáñ çĥéçķîñğ ÿôûř ÎÐ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpTopicEmailVerificationTitle =>
      '«Çĥéçķîñğ ÿôûř émáîļ ng ang mga»';

  @override
  String get helpTopicEmailVerificationBody =>
      '«Ŵé šéñð ÿôû á šîx-ðîğîţ çôðé. Ţÿpé îţ îñ ţô šĥôŵ ţĥé áððřéšš îš ÿôûřš. Ţĥé çôðé ļášţš á féŵ mîñûţéš. Ļôôķ îñ ÿôûř špám fôļðéř îf ÿôû çáññôţ fîñð îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get helpTopicIdentityVerificationTitle =>
      '«Přôvîñğ ŵĥô ÿôû ářé ng ang mga»';

  @override
  String get helpTopicIdentityVerificationBody =>
      '«Ţĥé ļáŵ šáÿš á ñôţářÿ mûšţ ķñôŵ ŵĥô šîğñéð. Ÿôû ţáķé á pĥôţô ôf ÿôûř ÎÐ áñð á šĥôřţ vîðéô ôf ÿôûř fáçé. Ŵé çômpářé ţĥé ţŵô. Ÿôûř pĥôţôš ářé šţôřéð šáféļÿ áñð ářé ñôţ šĥářéð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get helpTopicAccountRecoveryTitle => '«Ğéţţîñğ báçķ îñ ng ang»';

  @override
  String get helpTopicAccountRecoveryBody =>
      '«Îf ÿôû çáññôţ ğéţ îñ, ŵé émáîļ ÿôû á ļîñķ ţô šéţ á ñéŵ páššŵôřð. Ţĥé ļîñķ ôñļÿ ŵôřķš fôř á šĥôřţ ţîmé. Ášķ fôř á ñéŵ ôñé îf îţ ĥáš řûñ ôûţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpTopicHomeTitle => '«Ÿôûř ĥômé šçřééñ ng ang»';

  @override
  String get helpTopicHomeBody =>
      '«Ĥômé šĥôŵš ŵĥáţ ÿôû ĥávé ğôîñğ ôñ. Šţářţ á ñéŵ ñôţářîžáţîôñ fřôm ţĥé bûţţôñ áţ ţĥé ţôp. Áñÿţĥîñğ ÿôû ĥávé šéñţ ûš áppéářš béļôŵ îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicDocumentsTitle => '«Ÿôûř ðôçûméñţš ng ang»';

  @override
  String get helpTopicDocumentsBody =>
      '«Évéřÿ ðôçûméñţ ÿôû šéñð ûš îš ĥéřé, ŵîţĥ ŵĥáţ îš ĥáppéñîñğ ţô îţ. Ţáp ôñé ţô řéáð îţ, řéñámé îţ ôř řémôvé îţ. Á ðôçûméñţ béîñğ çĥéçķéð çáññôţ bé ôpéñéð ÿéţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get helpTopicNotarizationRequestTitle =>
      '«Ášķîñğ fôř á ñôţářÿ ng ang mga»';

  @override
  String get helpTopicNotarizationRequestBody =>
      '«Ţéļļ ûš ŵĥáţ ķîñð ôf ñôţářîáļ áçţ ÿôû ñééð áñð ŵĥéñ ÿôû ářé fřéé. Ŵé šĥôŵ ţĥé féé béfôřé ÿôû páÿ. Á ñôţářÿ îš ţĥéñ máţçĥéð ţô ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicPaymentTitle => '«Páÿîñğ ng»';

  @override
  String get helpTopicPaymentBody =>
      '«Ÿôû páÿ béfôřé ţĥé šéššîôñ. Ţĥé šçřééñ šĥôŵš ţĥé féé áñð áñÿ çĥářğéš. Îf á páÿméñţ fáîļš, ñôţĥîñğ îš ţáķéñ áñð ÿôû çáñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicVideoSessionTitle => '«Ÿôûř vîðéô šéššîôñ ng ang mga»';

  @override
  String get helpTopicVideoSessionBody =>
      '«Ÿôû mééţ ţĥé ñôţářÿ bÿ vîðéô. Máķé šûřé ÿôûř fáçé îš ļîţ áñð ÿôûř pĥôñé îš çĥářğéð. Ţĥé šéššîôñ îš řéçôřðéð béçáûšé ţĥé ļáŵ řéqûîřéš îţ. Ÿôû šîğñ ôñ šçřééñ áţ ţĥé éñð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpTopicSigningTitle => '«Šîğñîñğ á ðôçûméñţ ng ang mga»';

  @override
  String get helpTopicSigningBody =>
      '«Šîğñîñğ ŵîţĥôûţ á ñôţářÿ îš ñôţ řéáðÿ ÿéţ. Îf ÿôûř ðôçûméñţ ñééðš á ñôţářÿ, ÿôû çáñ ášķ fôř ôñé ñôŵ. Çôñţáçţ ûš îf ÿôû ářé ñôţ šûřé ŵĥîçĥ ÿôû ñééð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get helpTopicInvitationsTitle => '«Béîñğ ášķéð ţô šîğñ ng ang mga»';

  @override
  String get helpTopicInvitationsBody =>
      '«Šôméôñé çáñ îñvîţé ÿôû ţô šîğñ ţĥéîř ðôçûméñţ. Ôpéñ ţĥé ļîñķ ţĥéÿ šéñţ ÿôû. Îf îţ ĥáš řûñ ôûţ ôř ŵáš çáñçéļļéð, ášķ ţĥém ţô šéñð á ñéŵ ôñé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpTopicDeliveryTitle => '«Ÿôûř fîñîšĥéð ðôçûméñţ ng ang mga»';

  @override
  String get helpTopicDeliveryBody =>
      '«Ŵĥéñ îţ îš ðôñé ÿôû çáñ řéáð îţ, šávé îţ áñð šéñð îţ ôñ. Îţ çářřîéš á çôðé áñÿôñé çáñ çĥéçķ ţô šéé ţĥé ñôţářîžáţîôñ îš řéáļ. Ţĥé çôðé ðôéš ñôţ šĥôŵ ţĥém ţĥé ðôçûméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpTopicNotificationsTitle => '«Méššáğéš fřôm ûš ng ang»';

  @override
  String get helpTopicNotificationsBody =>
      '«Ŵé ţéļļ ÿôû ŵĥéñ ÿôûř ñôţářÿ îš řéáðÿ áñð ŵĥéñ ÿôûř ðôçûméñţ îš ðôñé. Ÿôû çĥôôšé ŵĥáţ ŵé šéñð ÿôû îñ Šéţţîñğš. Ŵé ñévéř šéñð ôfféřš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicSettingsTitle => '«Šéţţîñğš ng ang»';

  @override
  String get helpTopicSettingsBody =>
      '«Máķé ţĥé ţéxţ bîğğéř, çĥôôšé ÿôûř ļáñğûáğé, áñð pîçķ ŵĥáţ ŵé ţéļļ ÿôû ábôûţ. Évéřÿ çĥáñğé ĥáppéñš šţřáîğĥţ áŵáÿ áñð îš řémémbéřéð. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicPrivacyTitle => '«Ÿôûř ðáţá ng ang»';

  @override
  String get helpTopicPrivacyBody =>
      '«Ÿôû çáñ šéé ŵĥáţ ÿôû áğřééð ţô, ášķ fôř á çôpÿ ôf ŵĥáţ ŵé ĥôļð, áñð ášķ ûš ţô ðéļéţé ÿôûř áççôûñţ. Ŵé éxpļáîñ ŵĥáţ éáçĥ ôñé ðôéš béfôřé ÿôû çĥôôšé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get helpTopicHelpTitle => '«Ĥéļp ng»';

  @override
  String get helpTopicHelpBody =>
      '«Çĥáţ ôř çáļļ ûš áñÿ ţîmé ðûřîñğ ôpéñîñğ ĥôûřš. Ţĥé qûéšţîôñš béļôŵ çôvéř ŵĥáţ péôpļé ášķ môšţ. Éáçĥ šçřééñ áļšô ĥáš ĥéļp fôř ţĥáţ šţép. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpFaqJuratQuestion => '«Ŵĥáţ îš á ĵûřáţ? ng ang»';

  @override
  String get helpFaqJuratAnswer =>
      '«Á ĵûřáţ îš á ñôţářîáļ áçţ ŵĥéřé ÿôû šŵéář ţĥáţ ŵĥáţ ÿôûř ðôçûméñţ šáÿš îš ţřûé. Ÿôû šîğñ îţ îñ fřôñţ ôf ţĥé ñôţářÿ. Îţ îš ûšéð fôř áffîðávîţš áñð šŵôřñ šţáţéméñţš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpFaqCostQuestion =>
      '«Ĥôŵ mûçĥ ðôéš ñôţářîžáţîôñ çôšţ? ng ang mga sa»';

  @override
  String get helpFaqCostAnswer =>
      '«Ţĥé féé ðépéñðš ôñ ţĥé áçţ. Ŵé šĥôŵ ÿôû ţĥé éxáçţ ámôûñţ béfôřé ÿôû páÿ, áñð ñôţĥîñğ îš çĥářğéð ûñţîļ ÿôû áğřéé ţô îţ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get helpFaqLegalQuestion =>
      '«Îš ôñļîñé ñôţářîžáţîôñ ļéğáļ? ng ang mga sa»';

  @override
  String get helpFaqLegalAnswer =>
      '«Ÿéš. Ţĥé Šûpřémé Çôûřţ áļļôŵš ñôţářîžáţîôñ bÿ vîðéô îñ ţĥé Pĥîļîppîñéš. Ţĥé ñôţářÿ mûšţ šéé ÿôû, çĥéçķ ÿôûř ÎÐ áñð ķéép á řéçôřð ôf ţĥé šéššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpFaqIdsQuestion => '«Ŵĥáţ ÎÐš çáñ Î ûšé? ng ang mga»';

  @override
  String get helpFaqIdsAnswer =>
      '«Áñÿ çûřřéñţ ğôvéřñméñţ ÎÐ ŵîţĥ ÿôûř pĥôţô áñð šîğñáţûřé ŵôřķš. Á páššpôřţ, ðřîvéř\'š ļîçéñçé, PĥîļÎÐ ôř ÛMÎÐ ářé áļļ fîñé. Îţ mûšţ ñôţ bé éxpîřéð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpFaqPhoneQuestion =>
      '«Çáñ šôméôñé ĥéļp mé ôñ ţĥé pĥôñé? ng ang mga sa»';

  @override
  String get helpFaqPhoneAnswer =>
      '«Ÿéš. Çáļļ ûš áñð á péřšôñ ŵîļļ ŵáļķ ÿôû ţĥřôûğĥ îţ. Ÿôû çáñ áļšô ášķ á fámîļÿ mémbéř ţô šîţ ŵîţĥ ÿôû ŵĥîļé ÿôû ûšé ţĥé ápp. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpFaqPhoneAnswerNoLine =>
      '«Ñôţ bÿ pĥôñé ÿéţ. Çĥáţ ŵîţĥ ôûř šûppôřţ ţéám áñð á péřšôñ ŵîļļ ŵáļķ ÿôû ţĥřôûğĥ îţ. Ÿôû çáñ áļšô ášķ á fámîļÿ mémbéř ţô šîţ ŵîţĥ ÿôû ŵĥîļé ÿôû ûšé ţĥé ápp. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get opsMaintenanceTitle => '«Ŵé\'ļļ bé řîğĥţ báçķ ng ang mga»';

  @override
  String get opsMaintenanceBody =>
      '«Ŵé\'řé máķîñğ šômé qûîçķ împřôvéméñţš. Ÿôûř ðôçûméñţš áñð áppôîñţméñţš ářé šáfé. Pļéášé ţřÿ áğáîñ îñ á ļîţţļé ŵĥîļé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get opsMaintenanceUrgent => '«Ñééð šôméţĥîñğ ûřğéñţļÿ? ng ang mga»';

  @override
  String get directoryFilterDone => '«Ðôñé ng»';

  @override
  String get enpApptsViewCalendar => '«Çáļéñðář ng ang»';

  @override
  String get enpApptsViewList => '«Ļîšţ ng»';

  @override
  String get enpAvailableDocumentsTitle => '«Áváîļábļé ðôçûméñţš ng ang mga»';

  @override
  String get enpBillingAccountTitle => '«Bîļļîñğ áççôûñţ ng ang»';

  @override
  String get enpFanUploadForClient => '«Ûpļôáð fôř çļîéñţ ng ang»';

  @override
  String get enpFanUploadForYourself => '«Ûpļôáð fôř ÿôûřšéļf ng ang mga»';

  @override
  String get enpHeaderQchat => '«QÇĥáţ ng»';

  @override
  String enpHeaderQchatUnread(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'QÇĥáţ, $count ûñřéáð',
      one: 'QÇĥáţ, 1 ûñřéáð',
    );
    return '«$_temp0 ng ang mga sa»';
  }

  @override
  String get enpInviteQrTitle => '«Mÿ çļîéñţ îñvîţé QŘ ng ang mga»';

  @override
  String get enpMoreBilling => '«Bîļļîñğ áççôûñţš ng ang»';

  @override
  String get enpMoreBillingSub =>
      '«Çômpáñîéš, řéţáîñéřš, šţáţéméñţš ng ang mga sa»';

  @override
  String get enpMoreHelp => '«Ĥéļp çéñţřé ng ang»';

  @override
  String get enpMoreInviteQr => '«Mÿ çļîéñţ îñvîţé QŘ ng ang mga»';

  @override
  String get enpMoreNotarialBook => '«Ñôţářîáļ Bôôķ (ÉÑB) ng ang mga»';

  @override
  String get enpMoreNotarialBookSub =>
      '«Éñţřîéš, ŠÇ šÿñç, môñţĥļÿ šûbmîššîôñ ng ang mga sa ay»';

  @override
  String get enpMoreNotarized => '«Ñôţářîžéð ng ang»';

  @override
  String get enpMoreNotarizedSub => '«Ÿôûř ñôţářîžéð ðôçûméñţš ng ang mga»';

  @override
  String get enpMoreNotifications => '«Ñôţîfîçáţîôñš ng ang»';

  @override
  String get enpMorePillCommissionActive => '«Çômmîššîôñ áçţîvé ng ang»';

  @override
  String get enpMorePillEnp => '«ÉÑP ng»';

  @override
  String get enpMoreQchat => '«QÇĥáţ ng»';

  @override
  String get enpMoreQredits => '«Qřéðîţš & vôûçĥéřš ng ang mga»';

  @override
  String enpMoreQreditsBalance(String balance) {
    return '«Báļáñçé $balance ng ang»';
  }

  @override
  String get enpMoreRecordRequests => '«Řéçôřð řéqûéšţš ng ang»';

  @override
  String get enpMoreRecordRequestsSub =>
      '«Îñšpéçţîôñ áñð řépřôðûçţîôñ ng ang mga»';

  @override
  String get enpMoreRecordings => '«Řéçôřðîñğš ng ang»';

  @override
  String get enpMoreRecordingsSub => '«Šéššîôñ vîðéôš áñð áççéšš ng ang mga»';

  @override
  String get enpMoreSectionAccountTools => '«Áççôûñţ & ţôôļš ng ang»';

  @override
  String get enpMoreSectionMyDocuments => '«Mÿ ðôçûméñţš ng ang»';

  @override
  String get enpMoreSectionNotaryWork => '«Ñôţářÿ ŵôřķ ng ang»';

  @override
  String get enpMoreSectionSupport => '«Šûppôřţ ng»';

  @override
  String get enpMoreSectionMoney => '«Môñéÿ ng»';

  @override
  String get enpMoreSectionPractice => '«Přáçţîçé ng ang»';

  @override
  String get enpMoreActivityStats => '«Áçţîvîţÿ & šţáţš ng ang»';

  @override
  String get enpMoreActivityStatsHint => '«Çĥářţš ng»';

  @override
  String get enpMoreWhatsNew => '«Ŵĥáţ\'š ñéŵ ng ang»';

  @override
  String get enpMoreProfile => '«Přôfîļé ng»';

  @override
  String enpMoreToSync(num count) {
    return '«$count ţô šÿñç ng ang»';
  }

  @override
  String get enpMoreSettings => '«Šéţţîñğš ng ang»';

  @override
  String get enpMoreSignOut => '«Šîğñ ôûţ ng ang»';

  @override
  String get enpMoreTemplates => '«Ţémpļáţéš ng ang»';

  @override
  String get enpMoreTemplatesSub => '«Ļéğáļ ðôçûméñţ ţémpļáţéš ng ang mga»';

  @override
  String get enpMoreTitle => '«Môřé ng»';

  @override
  String get enpMoreTransactions => '«Ţřáñšáçţîôñš ng ang»';

  @override
  String get enpMoreTransactionsSub =>
      '«Ÿôûř ôŵñ ñôţářîžáţîôñ řéqûéšţš ng ang mga sa»';

  @override
  String get enpMoreVerifier => '«Véřîfÿ á ðôçûméñţ ng ang»';

  @override
  String enpMoreQchatUnread(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ûñřéáð',
      one: '1 ûñřéáð',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String get enpMoreVerifierFailed =>
      '«Çôûļð ñôţ ôpéñ ţĥé ðôçûméñţ véřîfîéř. ng ang mga sa ay»';

  @override
  String get enpNavDocuments => '«Ðôçûméñţš ng ang»';

  @override
  String get enpRecordRequestTitle => '«Řéçôřð řéqûéšţ ng ang»';

  @override
  String get enpStubComingSoon => '«Çômîñğ îñ ţĥîš řéļéášé ng ang mga»';

  @override
  String get enpUploadForClientTitle => '«Ûpļôáð fôř çļîéñţ ng ang»';

  @override
  String get qFilterApply => '«Áppļÿ ng»';

  @override
  String get qFilterClearAll => '«Çļéář áļļ ng ang»';

  @override
  String get qFilterReset => '«Řéšéţ ng»';

  @override
  String get qFilterTitle => '«Fîļţéřš ng»';

  @override
  String get qFormRequired => '«řéqûîřéð ng ang»';

  @override
  String opsMaintenanceCall(String hotline, String hours) {
    return '«Çáļļ ûš: $hotline · $hours ng ang»';
  }

  @override
  String get opsTryAgain => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get opsMaintenanceChecking => '«Çĥéçķîñğ… ng ang»';

  @override
  String get opsUpdateTitle => '«Ţîmé fôř áñ ûpðáţé ng ang mga»';

  @override
  String get opsUpdateBody =>
      '«Ţĥîš véřšîôñ ôf ÑôţářîôPĤ çáñ\'ţ bé ûšéð áñÿ môřé. Ţĥé ñéŵ ôñé îš řéáðÿ îñ ţĥé ápp šţôřé áñð ţáķéš á mîñûţé ţô îñšţáļļ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get opsUpdateAction => '«Ğéţ ţĥé ûpðáţé ng ang»';

  @override
  String get opsUpdateStoreUnavailable =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé ápp šţôřé. Šéářçĥ fôř ÑôţářîôPĤ ţĥéřé, ôř çáļļ ûš áñð ŵé\'ļļ ŵáļķ ÿôû ţĥřôûğĥ îţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get opsUpdateHelpStillHere => '«Ÿôû çáñ šţîļļ řéáçĥ ûš ng ang mga»';

  @override
  String get opsFeatureOffTitle =>
      '«Ţĥîš îšñ\'ţ áváîļábļé řîğĥţ ñôŵ ng ang mga sa»';

  @override
  String get opsFeatureOffNotarize =>
      '«Šţářţîñğ á ñéŵ ñôţářîžáţîôñ îš páûšéð fôř á šĥôřţ ţîmé. Áñÿţĥîñğ áļřéáðÿ îñ přôğřéšš îš šáfé, áñð ÿôû çáñ šţîļļ ôpéñ ÿôûř ðôçûméñţš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get opsFeatureOffPayments =>
      '«Páÿméñţš ářé páûšéð fôř á šĥôřţ ţîmé. Ÿôû çáñ fîñîšĥ šéţţîñğ ûp ÿôûř řéqûéšţ áñð páÿ ŵĥéñ ţĥéÿ\'řé báçķ ôñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get opsFeatureOffSessions =>
      '«Vîðéô šéššîôñš ářé páûšéð fôř á šĥôřţ ţîmé. Ÿôûř áppôîñţméñţ îš šţîļļ bôôķéð áñð ŵé\'ļļ ļéţ ÿôû ķñôŵ ŵĥéñ îţ\'š báçķ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String opsBannerScheduled(String from, String to) {
    return '«ÑôţářîôPĤ ŵîļļ bé ðôŵñ fôř máîñţéñáñçé fřôm $from ţô $to. ng ang mga sa ay at»';
  }

  @override
  String get shellServiceOutageTitle => '«Îţ\'š ûš, ñôţ ÿôû ng ang»';

  @override
  String get shellServiceOutageBody =>
      '«Ÿôûř çôññéçţîôñ îš fîñé — ÑôţářîôPĤ îšñ\'ţ áñšŵéřîñğ řîğĥţ ñôŵ. Ŵé šávéð ÿôûř ŵôřķ. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get shellServiceOutageIndicatorSemantics =>
      '«ÑôţářîôPĤ îš ñôţ áñšŵéřîñğ. Ÿôûř çôññéçţîôñ îš fîñé áñð ÿôûř ŵôřķ îš šávéð. ng ang mga sa ay at ito para ng»';

  @override
  String get supSiteTitle => '«Vîšîţ ôûř ĥéļp çéñţřé ng ang mga»';

  @override
  String get supSiteBody =>
      '«Ğûîðéš, áñšŵéřš áñð á ŵáÿ ţô ŵřîţé ţô ôûř ţéám, áţ šûppôřţ.ñôţářîô.pĥ. ng ang mga sa ay at ito para»';

  @override
  String get bookInviteTitle => '«Ÿôûř bôôķîñğ ļîñķ îš řéáðÿ ng ang mga»';

  @override
  String bookInviteBody(String notary, String place) {
    return '«$notary îñ $place šĥářéð ţĥîš ļîñķ šô ÿôû çáñ bôôķ ŵîţĥ ţĥém. ng ang mga sa ay at»';
  }

  @override
  String get bookInviteEyebrow => '«Ñôţářÿ áppôîñţméñţ ng ang mga»';

  @override
  String get bookInviteSubtitle =>
      '«Ÿôû\'vé bééñ îñvîţéð ţô çôñţîñûé ŵîţĥ á ñôţářÿ. ng ang mga sa ay at»';

  @override
  String get bookInviteHowTitle => '«Bôôķîñğ ŵîţĥ ţĥîš ñôţářÿ ng ang mga»';

  @override
  String get bookInviteHowDetail =>
      '«Ţĥîš ļîñķ ŵîļļ šţářţ ÿôûř bôôķîñğ áñð çôññéçţ ÿôû ŵîţĥ ţĥîš ñôţářÿ. ng ang mga sa ay at ito para»';

  @override
  String get bookInvitePrepare =>
      '«Pļéášé ĥávé á váļîð ğôvéřñméñţ ÎÐ áñð ÿôûř ôřîğîñáļ ðôçûméñţ řéáðÿ fôř ţĥé áppôîñţméñţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get bookInviteContinue => '«Çôñţîñûé ŵîţĥ ţĥîš ñôţářÿ ng ang mga»';

  @override
  String get bookInviteProblemEyebrow => '«Bôôķîñğ ļîñķ ng ang»';

  @override
  String get bookInviteAskSender =>
      '«Îf ţĥîš ļîñķ ŵáš šéñţ ţô ÿôû bÿ šôméôñé, ášķ ţĥém ţô îššûé á ñéŵ bôôķîñğ ļîñķ. ng ang mga sa ay at ito para ng»';

  @override
  String get bookInviteExpiredTitle => '«Ţĥîš ļîñķ ñô ļôñğéř ŵôřķš ng ang mga»';

  @override
  String get bookInviteExpiredBody =>
      '«Îţ máÿ ĥávé řûñ ôûţ, ôř îţ máÿ ñévéř ĥávé bééñ řîğĥţ. Ášķ ţĥé ñôţářÿ fôř á ñéŵ ļîñķ, ôř fîñð ţĥém ÿôûřšéļf béļôŵ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get bookInviteFindNotary => '«Fîñð á ñôţářÿ ng ang»';

  @override
  String get bookInviteCheckingPanelTitle =>
      '«Ŵé\'řé ĥávîñğ ţřôûbļé çôññéçţîñğ ng ang mga sa»';

  @override
  String get bookInviteCheckingPanelBody =>
      '«Ôûř šÿšţém çáñ\'ţ véřîfÿ ţĥîš bôôķîñğ ļîñķ řîğĥţ ñôŵ. Ţĥîš máÿ bé ðûé ţô á ţémpôřářÿ ñéţŵôřķ îššûé ôř á šéřvîçé îñţéřřûpţîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get bookInviteCheckingDoTitle => '«Ŵĥáţ ÿôû çáñ ðô ng ang»';

  @override
  String get bookInviteCheckingDoBody =>
      '«Ÿôû çáñ ţřÿ áğáîñ îñ á féŵ môméñţš, ôř fîñð áñôţĥéř ñôţářÿ îf ñééðéð. Ñô áçţîôñ ĥáš bééñ ţáķéñ ôñ ÿôûř béĥáļf. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get bookInviteCheckingTitle =>
      '«Ŵé çáñ\'ţ véřîfÿ ţĥîš bôôķîñğ ļîñķ řîğĥţ ñôŵ ng ang mga sa ay at»';

  @override
  String get bookInviteCheckingBody =>
      '«Ŵé\'řé ţémpôřářîļÿ ûñábļé ţô váļîðáţé ţĥîš bôôķîñğ ļîñķ ðûé ţô á çôññéçţîôñ ôř šéřvîçé îššûé, šô ţĥé šţáţûš îš ûñçéřţáîñ. Ţĥîš ðôéšñ\'ţ méáñ ţĥé ļîñķ îš ŵřôñğ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get apptCancelReasonChangedMind => '«Î çĥáñğéð mÿ mîñð ng ang»';

  @override
  String get apptCancelReasonDocuments =>
      '«Mÿ ðôçûméñţš ářéñ\'ţ řéáðÿ ng ang mga»';

  @override
  String get apptCancelReasonEmergency => '«Péřšôñáļ éméřğéñçÿ ng ang mga»';

  @override
  String get apptCancelReasonOther => '«Šôméţĥîñğ éļšé ng ang»';

  @override
  String get apptCancelReasonOtherNotary =>
      '«Î fôûñð áñôţĥéř ñôţářÿ ng ang mga»';

  @override
  String get apptCancelReasonOtherLawyer =>
      '«Î fôûñð áñôţĥéř ļáŵÿéř ng ang mga»';

  @override
  String get apptCancelReasonSchedule => '«Šçĥéðûļé çôñfļîçţ ng ang»';

  @override
  String get ctcStageAvailable =>
      '«Ÿôû çáñ ášķ ÿôûř ñôţářÿ fôř á çéřţîfîéð ţřûé çôpÿ. ng ang mga sa ay at»';

  @override
  String get ctcStageAwaitingQuote =>
      '«Ÿôûř ñôţářÿ îš ŵôřķîñğ ôûţ ţĥé féé fôř ÿôûř çéřţîfîéð çôpÿ. ng ang mga sa ay at ito»';

  @override
  String get ctcStageGranted => '«Ÿôûř çéřţîfîéð çôpÿ îš řéáðÿ. ng ang mga sa»';

  @override
  String get ctcStagePaidAwaitingGrant =>
      '«Páîð. Ÿôûř ñôţářÿ îš přépářîñğ ţĥé çéřţîfîéð çôpÿ. ng ang mga sa ay at»';

  @override
  String ctcStagePaymentDue(String amount) {
    return '«Ÿôûř çéřţîfîéð çôpÿ çôšţš $amount. Páÿ fřôm ÿôûř ŵáļļéţ ţô çôñţîñûé. ng ang mga sa ay at ito para»';
  }

  @override
  String get ctcStageRefused =>
      '«Ÿôûř ñôţářÿ çôûļðñ\'ţ îššûé á çéřţîfîéð çôpÿ. ng ang mga sa ay at»';

  @override
  String get ctcStageUnknown =>
      '«Ŵé çáñ\'ţ ţéļļ ŵĥéřé ÿôûř çéřţîfîéð çôpÿ řéqûéšţ ĥáš ğôţ ţô. Pûļļ ţô řéfřéšĥ. ng ang mga sa ay at ito para ng»';

  @override
  String get delStateOriginalOnly =>
      '«Ţĥîš îš ţĥé ðôçûméñţ ÿôû ûpļôáðéð. Îţ ĥáš ñôţ bééñ ñôţářîšéð. ng ang mga sa ay at ito para»';

  @override
  String get delStateProcessing =>
      '«Ÿôûř ñôţářÿ îš fîñáļîšîñğ ţĥé ðôçûméñţ. Ţĥîš ûšûáļļÿ ţáķéš á féŵ mîñûţéš. ng ang mga sa ay at ito para ng»';

  @override
  String get delStateRefused =>
      '«Ÿôûř ñôţářÿ çôûļðñ\'ţ pûbļîšĥ ţĥîš ðôçûméñţ. Pļéášé çôñţáçţ šûppôřţ ŵîţĥ ÿôûř řéféřéñçé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get delStateSealedReady =>
      '«Ÿôûř ñôţářîšéð ðôçûméñţ îš řéáðÿ. ng ang mga sa»';

  @override
  String get delStateUnauthorized =>
      '«Ţĥîš ðôçûméñţ béļôñğš ţô á ðîfféřéñţ áççôûñţ. ng ang mga sa ay at»';

  @override
  String get delStateUnknown =>
      '«Ŵé çáñ\'ţ ţéļļ ŵĥéţĥéř ţĥîš ðôçûméñţ îš řéáðÿ ÿéţ. Pûļļ ţô řéfřéšĥ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get delStateVoided =>
      '«Ţĥîš ñôţářîáļ éñţřÿ ŵáš vôîðéð, šô ţĥé ðôçûméñţ îš ñô ļôñğéř váļîð. ng ang mga sa ay at ito para»';

  @override
  String get docStatusOffersReady => '«Ñôţářîéš ĥávé qûôţéð ng ang mga»';

  @override
  String docStatusOffersReadyCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ñôţářîéš ĥávé qûôţéð',
      one: '1 ñôţářÿ ĥáš qûôţéð',
    );
    return '«$_temp0 ng ang mga sa ay at»';
  }

  @override
  String get docStatusOffersReadyDetail =>
      '«Çômpářé ţĥéîř přîçéš áñð ţîméš, ţĥéñ çĥôôšé ôñé. Ñôţĥîñğ îš çĥářğéð ûñţîļ ÿôû áğřéé á přîçé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get shellErrorValidationBodyUnmarked =>
      '«Pļéášé çĥéçķ ţĥé ðéţáîļš ÿôû éñţéřéð. ng ang mga sa ay»';

  @override
  String get signingPresenceRequired =>
      '«Šţáñð ñéář ÿôûř ñôţářÿ áñð çômpļéţé ţĥé přéšéñçé çĥéçķ. Ţĥé ðôçûméñţ ôpéñš ôñçé ţĥáţ îš ðôñé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get signingPresenceRequiredTitle => '«Ôñé šţép fîřšţ ng ang»';

  @override
  String get signingScheduleNotOpen =>
      '«Ÿôûř šîğñîñğ ŵîñðôŵ ĥášñ\'ţ ôpéñéð ÿéţ. Ţřÿ áğáîñ çļôšéř ţô ÿôûř áppôîñţméñţ ţîmé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get signingScheduleNotOpenTitle => '«Ñôţ ôpéñ ÿéţ ng ang»';

  @override
  String get signingSessionNotActive =>
      '«Ÿôû çáñ šîğñ ôñçé ÿôûř ñôţářÿ šţářţš ţĥé šéššîôñ. Ţĥé ļîñķ šţáÿš váļîð ûñţîļ ţĥéñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get signingSessionNotActiveTitle => '«Ñôţ ÿéţ ng»';

  @override
  String get vidAudioOnlyConfirmAudio =>
      '«Çôñfîřm ÿôû çáñ bé ĥéářð béfôřé ĵôîñîñğ. ng ang mga sa ay»';

  @override
  String get vidDocCtcPaymentRequired =>
      '«Ÿôûř çéřţîfîéð ţřûé çôpÿ îš áppřôvéð — îţ ôpéñš ôñçé îţš féé îš páîð. ng ang mga sa ay at ito para»';

  @override
  String get vidDocCtcRequired =>
      '«Ţô vîéŵ ÿôûř ñôţářîžéð ðôçûméñţ, ášķ ÿôûř ñôţářÿ ţô áppřôvé á çéřţîfîéð ţřûé çôpÿ. Ÿôûř šîğñáţûřé îš řéçôřðéð éîţĥéř ŵáÿ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidDocSessionFeeRequired =>
      '«Ÿôûř ñôţářîžéð ðôçûméñţ ôpéñš ôñçé ţĥé šéššîôñ féé îš šéţţļéð. ng ang mga sa ay at ito para»';

  @override
  String get vidNoCameraBody =>
      '«Ÿôû çáñ ĵôîñ ŵîţĥ áûðîô ôñļÿ. Ţĥé ñôţářÿ çáñ šţîļļ véřîfÿ ÿôû áñð ţĥé šéššîôñ šţîļļ çôûñţš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidNoCameraTitle => '«Ñô çáméřá áváîļábļé ng ang mga»';

  @override
  String vidReadinessBlockedBy(Object check) {
    return '«Fîx ţĥé $check çĥéçķ ábôvé béfôřé ĵôîñîñğ. ng ang mga sa ay»';
  }

  @override
  String get voidStageAvailable =>
      '«Ÿôû çáñ ášķ ÿôûř ñôţářÿ ţô vôîð ţĥîš éñţřÿ. ng ang mga sa ay at»';

  @override
  String get voidStagePending =>
      '«Ÿôûř ñôţářÿ îš řévîéŵîñğ ÿôûř řéqûéšţ ţô vôîð ţĥîš éñţřÿ. ng ang mga sa ay at ito»';

  @override
  String get voidStageUnknown =>
      '«Ŵé çáñ\'ţ ţéļļ ŵĥéřé ÿôûř vôîð řéqûéšţ ĥáš ğôţ ţô. Pûļļ ţô řéfřéšĥ. ng ang mga sa ay at ito para»';

  @override
  String get voidStageVoided => '«Ţĥîš éñţřÿ ĥáš bééñ vôîðéð. ng ang mga»';

  @override
  String get ctcAccessLockedTitle => '«Çéřţîfîéð ţřûé çôpÿ ñééðéð ng ang mga»';

  @override
  String get docPreviewDownloaded => '«Šávéð ţô ţĥîš pĥôñé ng ang mga»';

  @override
  String get docPreviewDownloadedReason =>
      '«Áļřéáðÿ šávéð. Ÿôû çáñ řéáð îţ ĥéřé áñÿ ţîmé, évéñ ŵîţĥôûţ á çôññéçţîôñ. ng ang mga sa ay at ito para»';

  @override
  String get docPreviewDownloading => '«Šávîñğ… ng»';

  @override
  String get docPreviewPasswordBody =>
      '«Ÿôûř ðôçûméñţ îš ļôçķéð. Á šávéð ôř šĥářéð çôpÿ ŵîļļ ášķ fôř ţĥîš páššŵôřð; řéáðîñğ îţ ĥéřé ðôéš ñôţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get docPreviewPasswordCopied =>
      '«Çôpîéð. Pášţé îţ ŵĥéñ ÿôûř pĥôñé ášķš fôř á páššŵôřð. ng ang mga sa ay at ito»';

  @override
  String get docPreviewPasswordCopy => '«Çôpÿ páššŵôřð ng ang»';

  @override
  String get docPreviewPasswordHeading => '«Ðôçûméñţ páššŵôřð ng ang»';

  @override
  String get apptCancelDone => '«Ÿôûř áppôîñţméñţ îš çáñçéļļéð. ng ang mga sa»';

  @override
  String get apptEntryAcknowledgementFirst =>
      '«Ÿôûř ñôţářÿ ŵîļļ ášķ ÿôû ţô çôñfîřm á šţáţéméñţ béfôřé ÿôû çáñ šîğñ. ng ang mga sa ay at ito para»';

  @override
  String get apptEntryChildMissing =>
      '«Ŵé\'řé šţîļļ ŵôřķîñğ ôûţ ŵĥîçĥ šéššîôñ îš ÿôûřš. Pûļļ ţô řéfřéšĥ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get apptEntryCouldNotOpen =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ÿôûř šîğñîñğ páğé. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get apptEntryNoDocument =>
      '«Ţĥéřé\'š ñô ðôçûméñţ bôôķéð fôř ţĥîš šéššîôñ ÿéţ. Ÿôûř ñôţářÿ ŵîļļ áðð îţ. ng ang mga sa ay at ito para ng»';

  @override
  String get apptEntryOpening => '«Ôpéñîñğ ÿôûř šîğñîñğ páğé… ng ang mga»';

  @override
  String get apptEntryUnknown =>
      '«Ŵé çáñ\'ţ ţéļļ ĥôŵ ţĥîš šéššîôñ řûñš ÿéţ. Pûļļ ţô řéfřéšĥ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get ctcAccessLocked =>
      '«Ÿôû çáñ ôpéñ áñð ðôŵñļôáð ţĥîš ðôçûméñţ ôñçé ÿôûř ñôţářÿ ğřáñţš ÿôûř çéřţîfîéð ţřûé çôpÿ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get docFileVoided =>
      '«Ţĥîš éñţřÿ ĥáš bééñ vôîðéð, šô îţš ñôţářîžéð çôpÿ îš ñô ļôñğéř áváîļábļé. ng ang mga sa ay at ito para ng»';

  @override
  String get ctcFormSignatureMissing =>
      '«Ðřáŵ ÿôûř šîğñáţûřé, ţĥéñ çĥôôšé \"Ûšé ţĥîš šîğñáţûřé\". ng ang mga sa ay at ito»';

  @override
  String ctcRequestSent(String enp) {
    return '«Řéqûéšţ šéñţ ţô $enp. ng ang»';
  }

  @override
  String get docWithdrawFailed =>
      '«Ŵé çôûļðñ\'ţ ŵîţĥðřáŵ ţĥáţ ĵûšţ ñôŵ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String notMessageFrom(String peer) {
    return '«Ñéŵ méššáğé fřôm $peer ng ang»';
  }

  @override
  String get notMessageFromUnknown => '«Ñéŵ méššáğé ng ang»';

  @override
  String notMessagesFrom(num count, String peer) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    return '«$countString ûñřéáð méššáğéš fřôm $peer ng ang mga»';
  }

  @override
  String notMessagesUnread(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    return '«$countString ûñřéáð méššáğéš ng ang»';
  }

  @override
  String get reqOffersChooseFailed =>
      '«Ŵé çôûļð ñôţ çĥôôšé ţĥáţ ñôţářÿ. Ţĥéîř ôfféř máÿ ĥávé ĵûšţ bééñ ŵîţĥðřáŵñ — pûļļ ţô řéfřéšĥ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get reqQuoteCashAccepted =>
      '«Bôôķéð. Páÿ ÿôûř ñôţářÿ îñ péřšôñ áţ ţĥé šéššîôñ. ng ang mga sa ay at»';

  @override
  String get setConsentWithdraw => '«Ŵîţĥðřáŵ ng ang»';

  @override
  String setConsentWithdrawConfirmTitle(String purpose) {
    return '«Ŵîţĥðřáŵ $purpose? ng ang»';
  }

  @override
  String get setConsentWithdrawConsequence =>
      '«Ŵé\'ļļ šţôp řéļÿîñğ ôñ ţĥîš áğřééméñţ řîğĥţ áŵáÿ. Îf ŵé ñééð îţ áğáîñ ļáţéř, ŵé\'ļļ ášķ ÿôû ţô áğřéé ôñçé môřé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get voidRequestSent =>
      '«Vôîð řéqûéšţ šéñţ ţô ÿôûř ñôţářÿ. ng ang mga sa»';

  @override
  String get docListOpenProfile => '«Ÿôûř přôfîļé ng ang»';

  @override
  String get docCameraDeniedTitle =>
      '«Ţĥé çáméřá îš šŵîţçĥéð ôff fôř ţĥîš ápp ng ang mga sa ay»';

  @override
  String get docCameraDeniedBody =>
      '«Ţûřñ ţĥé çáméřá ôñ îñ Šéţţîñğš ţô pĥôţôğřápĥ ÿôûř páğéš. Ÿôû çáñ áļšô çĥôôšé á fîļé áļřéáðÿ ôñ ţĥîš pĥôñé, ôř fřôm Ğôôğļé Ðřîvé ôř îÇļôûð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get docCameraOpenSettings => '«Ôpéñ Šéţţîñğš ng ang»';

  @override
  String docRejectAggregateTooLarge(String total, String limit) {
    return '«Ţĥéšé fîļéš çômé ţô $total ţôğéţĥéř, áñð á řéqûéšţ çáñ çářřÿ $limit. ng ang mga sa ay at ito»';
  }

  @override
  String ctcFormDocument(String title) {
    return '«Ðôçûméñţ: $title ng ang»';
  }

  @override
  String get verifyReferenceHelper =>
      '«Ţĥé řéféřéñçé přîñţéð ôñ ÿôûř ñôţářîžéð ðôçûméñţ. ng ang mga sa ay at»';

  @override
  String get verifyReferenceLabel => '«Véřîfîçáţîôñ řéféřéñçé ng ang mga»';

  @override
  String get verifyReferenceMissing =>
      '«Éñţéř ţĥé řéféřéñçé fřôm ÿôûř ðôçûméñţ. ng ang mga sa ay»';

  @override
  String get verifyScanAction => '«Šçáñ ţĥé QŘ çôðé ng ang»';

  @override
  String get verifyScanInstruction =>
      '«Pôîñţ ÿôûř çáméřá áţ ţĥé QŘ çôðé ôñ ţĥé ñôţářîžéð ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String get verifyScanCameraOff =>
      '«Çáméřá áççéšš îš ôff fôř ÑôţářîôPĤ. Ţûřñ îţ ôñ îñ Šéţţîñğš, ôř ţÿpé ţĥé řéféřéñçé îñšţéáð. ng ang mga sa ay at ito para ng ang»';

  @override
  String get verifyScanOpenSettings => '«Ôpéñ Šéţţîñğš ng ang»';

  @override
  String get verifyScanNoCamera =>
      '«Ŵé çáñ\'ţ ôpéñ ţĥé çáméřá. Ţÿpé ţĥé řéféřéñçé îñšţéáð. ng ang mga sa ay at ito»';

  @override
  String get verifyScanTitle => '«Šçáñ ţĥé ðôçûméñţ\'š QŘ çôðé ng ang mga»';

  @override
  String get homeScanAction => '«Šçáñ á QŘ çôðé ng ang»';

  @override
  String get scanTitle => '«Šçáñ á QŘ çôðé ng ang»';

  @override
  String get scanInstruction =>
      '«Pôîñţ ţĥé çáméřá áţ ÿôûř ñôţářÿ\'š šîğñîñğ çôðé, áñ îñvîţé, ôř á ðôçûméñţ šéáļ. ng ang mga sa ay at ito para ng»';

  @override
  String get enpInviteEyebrow => '«Îñvîţé fřôm á ñôţářÿ ng ang mga»';

  @override
  String get enpInviteReadyTitle =>
      '«Šéñð ÿôûř ðôçûméñţš ţô ţĥîš ñôţářÿ ng ang mga sa»';

  @override
  String get enpInviteNotaryLabel => '«Éļéçţřôñîç Ñôţářÿ Pûbļîç ng ang mga»';

  @override
  String get enpInviteContinue => '«Çôñţîñûé ŵîţĥ ţĥîš ñôţářÿ ng ang mga»';

  @override
  String get enpInviteFindNotary => '«Fîñð áñôţĥéř ñôţářÿ ng ang mga»';

  @override
  String get enpInviteDeadTitle => '«Ţĥîš îñvîţé îšñ\'ţ áçţîvé ng ang mga»';

  @override
  String get enpInviteDeadBody =>
      '«Ţĥîš QŘ îš ñô ļôñğéř váļîð, ôř îţ ŵáš ñévéř ôñé ôf ôûřš. ng ang mga sa ay at ito»';

  @override
  String get enpInviteAskNotary =>
      '«Ášķ ţĥé ñôţářÿ fôř á ñéŵ QŘ, ôř çĥôôšé á ñôţářÿ béļôŵ. ng ang mga sa ay at ito»';

  @override
  String get enpInviteUncheckedTitle =>
      '«Çôûļðñ\'ţ çĥéçķ ţĥîš îñvîţé ng ang mga»';

  @override
  String get enpInviteUncheckedBody =>
      '«Ŵé çôûļðñ\'ţ řéáçĥ ţĥé šéřvéř ţô ļôôķ ţĥîš îñvîţé ûp. Ţĥé QŘ máÿ bé fîñé — ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get verifyCommissionHeading =>
      '«Çĥéçķ ţĥé ñôţářÿ\'š çômmîššîôñ ng ang mga sa»';

  @override
  String get verifyCommissionExplainer =>
      '«Ţĥîš šĥôŵš ŵĥéţĥéř ţĥé Éļéçţřôñîç Ñôţářÿ Pûbļîç ŵĥô ñôţářîžéð á ðôçûméñţ ĥôļðš á çûřřéñţ çômmîššîôñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get verifyCommissionScannedNotice =>
      '«Řéáð fřôm ţĥé QŘ îñ ţĥé ðôçûméñţ\'š šéáļ. ng ang mga sa ay»';

  @override
  String get verifyCommissionNumberLabel => '«Çômmîššîôñ ñûmbéř ng ang»';

  @override
  String get verifyCommissionNumberHelper =>
      '«Přîñţéð îñ ţĥé šéáļ ôñ ţĥé ñôţářîžéð ðôçûméñţ. ng ang mga sa ay at»';

  @override
  String get verifyCommissionRollLabel => '«Řôļļ ñûmbéř ng ang»';

  @override
  String get verifyCommissionRollHelper =>
      '«Ţĥé ñôţářÿ\'š řôļļ ôf áţţôřñéÿš ñûmbéř, áļšô îñ ţĥé šéáļ. ng ang mga sa ay at ito»';

  @override
  String get verifyCommissionCheckAction => '«Çĥéçķ çômmîššîôñ ng ang»';

  @override
  String get verifyCommissionNeedBoth =>
      '«Éñţéř bôţĥ ţĥé çômmîššîôñ ñûmbéř áñð ţĥé řôļļ ñûmbéř ng ang mga sa ay at ito»';

  @override
  String get verifyCommissionChecking => '«Çĥéçķîñğ ţĥé řéğîšţřÿ ng ang mga»';

  @override
  String get verifyCommissionFoundTitle => '«Çômmîššîôñ ôñ řéçôřð ng ang mga»';

  @override
  String get verifyCommissionNotFoundTitle =>
      '«Ñô máţçĥîñğ çômmîššîôñ ng ang mga»';

  @override
  String get verifyCommissionNotFoundBody =>
      '«Ñô Éļéçţřôñîç Ñôţářÿ Pûbļîç máţçĥéš ţĥáţ çômmîššîôñ áñð řôļļ ñûmbéř. Çĥéçķ bôţĥ áğáîñšţ ţĥé ðôçûméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get verifyCommissionUncheckedTitle =>
      '«Çôûļðñ\'ţ çĥéçķ řîğĥţ ñôŵ ng ang mga»';

  @override
  String get verifyCommissionUncheckedBody =>
      '«Ţĥé řéğîšţřÿ ðîðñ\'ţ áñšŵéř. Ţĥîš šáÿš ñôţĥîñğ ábôûţ ţĥé ñôţářÿ ôř ţĥé ðôçûméñţ — ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get verifyCommissionNameLabel =>
      '«Éļéçţřôñîç Ñôţářÿ Pûbļîç ng ang mga»';

  @override
  String get verifyCommissionValidUntilLabel => '«Váļîð ûñţîļ ng ang»';

  @override
  String get verifyCommissionScStatusLabel =>
      '«Šûpřémé Çôûřţ šţáţûš ng ang mga»';

  @override
  String get verifyCommissionStatusActive => '«Áçţîvé ng»';

  @override
  String get verifyCommissionStatusExpired => '«Éxpîřéð ng»';

  @override
  String get verifyCommissionStatusSuspended => '«Šûšpéñðéð ng ang»';

  @override
  String get verifyCommissionOpenAction =>
      '«Çĥéçķ ţĥé ñôţářÿ\'š çômmîššîôñ ng ang mga sa»';

  @override
  String get verifyScanTypeInstead => '«Ţÿpé ţĥé řéféřéñçé îñšţéáð ng ang mga»';

  @override
  String get verifyScanUnreadable =>
      '«Ţĥáţ QŘ çôðé îšñ\'ţ á ÑôţářîôPĤ ðôçûméñţ. Ţřÿ ţĥé řéféřéñçé přîñţéð béšîðé îţ. ng ang mga sa ay at ito para ng»';

  @override
  String get voidReasonHelper => '«Ÿôûř ñôţářÿ řéáðš ţĥîš. ng ang mga»';

  @override
  String get voidReasonLabel =>
      '«Ŵĥÿ šĥôûļð ţĥîš éñţřÿ bé vôîðéð? ng ang mga sa»';

  @override
  String get voidReasonMissing =>
      '«Pļéášé šáÿ ŵĥÿ ţĥîš éñţřÿ šĥôûļð bé vôîðéð. ng ang mga sa ay at»';

  @override
  String get voidRequestBody =>
      '«Ÿôûř ñôţářÿ řéáðš ÿôûř řéášôñ áñð ðéçîðéš. Ţĥé ðôçûméñţ îţšéļf îš ñôţ ðéļéţéð. ng ang mga sa ay at ito para ng»';

  @override
  String get voidRequestTitle =>
      '«Ášķ ÿôûř ñôţářÿ ţô vôîð ţĥîš éñţřÿ? ng ang mga sa»';

  @override
  String get voidSubmitAction => '«Šéñð vôîð řéqûéšţ ng ang»';

  @override
  String get voidSubmitting => '«Šéñðîñğ… ng ang»';

  @override
  String get apptCancelConfirm => '«Çáñçéļ ţĥé áppôîñţméñţ ng ang mga»';

  @override
  String apptCancelCredit(String amount) {
    return '«$amount ÿôû ĥávé áļřéáðÿ páîð béçôméš ŵáļļéţ çřéðîţ, ñôţ á řéfûñð ţô ÿôûř çářð. ng ang mga sa ay at ito para»';
  }

  @override
  String apptCancelFeeDeferred(String amount) {
    return '«Á $amount çáñçéļļáţîôñ féé ŵîļļ bé áððéð ţô ÿôûř ñéxţ páîð qûôţé. Îţ îš ñôţ çĥářğéð ţôðáÿ. ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String get apptCancelFree =>
      '«Çáñçéļļîñğ ţĥîš ôñé çôšţš ÿôû ñôţĥîñğ. ng ang mga sa ay»';

  @override
  String get apptCancelKeep => '«Ķéép îţ ng»';

  @override
  String get apptCancelPreviewFailed =>
      '«Ŵé çôûļðñ\'ţ çĥéçķ ŵĥáţ çáñçéļļîñğ ŵôûļð çôšţ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get apptCancelReasonPrompt => '«Ŵĥÿ ářé ÿôû çáñçéļļîñğ? ng ang mga»';

  @override
  String get apptCancelTitle => '«Çáñçéļ ţĥîš áppôîñţméñţ? ng ang mga»';

  @override
  String get ctcFieldActDate => '«Ðáţé ôf ţĥé ñôţářîáļ áçţ ng ang mga»';

  @override
  String get ctcFieldAddress => '«Ÿôûř áððřéšš ng ang»';

  @override
  String get ctcFieldAddressHelper =>
      '«Ţĥîš ğôéš ôñ ţĥé řéçôřð ôf ÿôûř řéqûéšţ. ng ang mga sa ay»';

  @override
  String get ctcFieldCourtOrder =>
      '«Î ám ļáŵ éñfôřçéméñţ áñð á çôûřţ ôřðéř îš áţţáçĥéð ng ang mga sa ay at»';

  @override
  String get ctcFieldCourtOrderNotes => '«Ðéšçřîbé ţĥé çôûřţ ôřðéř ng ang mga»';

  @override
  String get ctcFieldDocumentType => '«Ţÿpé ôf ñôţářîáļ ðôçûméñţ ng ang mga»';

  @override
  String get ctcFieldEntry => '«Éñţřÿ řéqûéšţéð ng ang»';

  @override
  String get ctcFieldEntryHint => '«Bôôķ 6 / Éñţřÿ 103 ng ang mga»';

  @override
  String get ctcFieldEntryLocked =>
      '«Ţáķéñ fřôm ţĥé řéğîšţřÿ éñţřÿ fôř ţĥîš ðôçûméñţ. ng ang mga sa ay at»';

  @override
  String get ctcFieldIdentityCheck =>
      '«Ĥôŵ ÿôûř îðéñţîţÿ ŵáš çĥéçķéð ng ang mga sa»';

  @override
  String get ctcFieldPayment => '«Ĥôŵ ÿôû ŵîļļ páÿ ng ang»';

  @override
  String get ctcFieldPrincipals => '«Ñámé ôf přîñçîpáļš ng ang mga»';

  @override
  String get ctcFieldPurpose => '«Pûřpôšé ôf ţĥé řéqûéšţ ng ang mga»';

  @override
  String get ctcFieldRequester => '«Řéqûéšţîñğ pářţÿ ng ang»';

  @override
  String get ctcFieldWitnesses => '«Ñámé ôf ŵîţñéššéš (îf áñÿ) ng ang mga»';

  @override
  String get ctcFormAddressMissing => '«Pļéášé ğîvé ÿôûř áððřéšš. ng ang mga»';

  @override
  String get ctcFormCourtOrderMissing =>
      '«Pļéášé ðéšçřîbé ţĥé çôûřţ ôřðéř ÿôû áţţáçĥéð. ng ang mga sa ay at»';

  @override
  String ctcFormEntry(String entry) {
    return '«Řéğîšţřÿ éñţřÿ: $entry ng ang»';
  }

  @override
  String ctcFormMissingFields(String fields) {
    return '«Pļéášé áñšŵéř: $fields. ng ang»';
  }

  @override
  String get ctcFormIncomplete =>
      '«Pļéášé áñšŵéř évéřÿ qûéšţîôñ ábôvé. ng ang mga sa»';

  @override
  String ctcFormIntro(String enp) {
    return '«$enp řévîéŵš ţĥîš řéqûéšţ. Áñšŵéř évéřÿ qûéšţîôñ béļôŵ, ţĥéñ šîğñ áš ţĥé řéqûéšţîñğ pářţÿ. ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String get ctcFormSubmit => '«Šéñð řéqûéšţ ng ang»';

  @override
  String get ctcFormSubmitting => '«Šéñðîñğ… ng ang»';

  @override
  String get ctcFormTitle => '«Řéqûéšţ çéřţîfîéð ţřûé çôpÿ ng ang mga»';

  @override
  String get ctcPayAction => '«Páÿ fřôm ŵáļļéţ ng ang»';

  @override
  String get ctcPaying => '«Páÿîñğ… ng»';

  @override
  String get ctcPaymentCash => '«Çášĥ ng»';

  @override
  String get ctcPaymentCashDetail =>
      '«Ÿôû šéţţļé ţĥé féé ŵîţĥ ÿôûř ñôţářÿ. ng ang mga sa ay»';

  @override
  String get ctcPaymentOnline => '«Ôñļîñé ng»';

  @override
  String get ctcPaymentOnlineDetail =>
      '«Páÿ fřôm ÿôûř ŵáļļéţ ôñçé ÿôûř ñôţářÿ šéñðš ţĥé féé. ng ang mga sa ay at ito»';

  @override
  String get ctcRefreshing => '«Çĥéçķîñğ… ng ang»';

  @override
  String ctcRefusalReason(String reason) {
    return '«Ÿôûř ñôţářÿ\'š řéášôñ: $reason ng ang mga»';
  }

  @override
  String get ctcRequestAction => '«Řéqûéšţ çéřţîfîéð ţřûé çôpÿ ng ang mga»';

  @override
  String get ctcRequestAgainAction => '«Šûbmîţ á ñéŵ řéqûéšţ ng ang mga»';

  @override
  String get ctcSectionHeading => '«Çéřţîfîéð ţřûé çôpÿ ng ang mga»';

  @override
  String get ctcSignTapAlternative =>
      '«Îf ðřáŵîñğ îš ĥářð, ţáp ĥéřé ţô ğéţ ĥéļp. ng ang mga sa ay»';

  @override
  String get ctcSignatureHeading =>
      '«Šîğñ áš ţĥé řéqûéšţîñğ pářţÿ ng ang mga sa»';

  @override
  String get msgEmptyBody =>
      '«Ŵĥéñ ÿôûř ñôţářÿ ôř ţĥé ÑôţářîôPĤ ţéám ŵřîţéš ţô ÿôû, ţĥé çôñvéřšáţîôñ áppéářš ĥéřé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get msgEmptyTitle => '«Ñô méššáğéš ÿéţ ng ang»';

  @override
  String get msgNoPreview => '«Ñô méššáğéš ÿéţ ng ang»';

  @override
  String get msgTitle => '«Méššáğéš ng ang»';

  @override
  String homeMessagesUnreadConversations(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Ñéŵ méššáğéš îñ $count çôñvéřšáţîôñš',
      one: 'Ñéŵ méššáğéš îñ 1 çôñvéřšáţîôñ',
    );
    return '«$_temp0 ng ang mga sa ay at ito para»';
  }

  @override
  String msgUnreadBadge(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString ûñřéáð',
      one: '1 ûñřéáð',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String get reqOffersChoose => '«Çĥôôšé ţĥîš ñôţářÿ ng ang mga»';

  @override
  String get reqOffersChoosing => '«Áššîğñîñğ ÿôûř ñôţářÿ… ng ang mga»';

  @override
  String reqOffersClosesAt(String date) {
    return '«Ôfféřš çļôšé $date. ng ang»';
  }

  @override
  String reqOffersDuration(num minutes) {
    return '«$minutes mîñ ng»';
  }

  @override
  String get reqOffersEmptyBody =>
      '«Ñôbôðÿ ĥáš á šţáñðîñğ ôfféř ôñ ţĥîš řéqûéšţ. Ŵé ŵîļļ ţéļļ ÿôû áš šôôñ áš ôñé ářřîvéš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqOffersEmptyTitle => '«Ñô ôfféřš řîğĥţ ñôŵ ng ang mga»';

  @override
  String reqOffersSubtitle(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ñôţářîéš ĥávé qûôţéð ÿôûř řéqûéšţ.',
      one: '1 ñôţářÿ ĥáš qûôţéð ÿôûř řéqûéšţ.',
    );
    return '«$_temp0 ng ang mga sa ay at ito para»';
  }

  @override
  String get reqOffersTimeToBeConfirmed =>
      '«Ţĥîš ñôţářÿ ŵîļļ çôñfîřm ţĥé ţîmé ŵîţĥ ÿôû. ng ang mga sa ay at»';

  @override
  String get reqOffersTitle => '«Çĥôôšé ÿôûř ñôţářÿ ng ang mga»';

  @override
  String get verifyOpenAction => '«Véřîfÿ ng»';

  @override
  String voidEnpReason(String reason) {
    return '«Ÿôûř ñôţářÿ\'š řéášôñ: $reason ng ang mga»';
  }

  @override
  String get voidRequestAction => '«Vôîð řéqûéšţ ng ang»';

  @override
  String get voidSectionHeading => '«Vôîð ţĥîš éñţřÿ ng ang»';

  @override
  String voidYourReason(String reason) {
    return '«Ÿôûř řéášôñ: $reason ng ang»';
  }

  @override
  String get vidLobbyGoToDocuments => '«Ğô ţô Ðôçûméñţš ng ang»';

  @override
  String get vidLobbyEndedTitle => '«Ţĥîš šéššîôñ ĥáš éñðéð ng ang mga»';

  @override
  String get vidLobbyEndedBody =>
      '«Ÿôûř ñôţářÿ áļřéáðÿ fîñîšĥéð ţĥîš šéššîôñ. Îf ÿôûř ðôçûméñţ îš šţîļļ béîñğ přépářéð, ÿôû\'ļļ fîñð îţ îñ Ðôçûméñţš ôñçé îţ\'š řéáðÿ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get brandEyebrowTrusted => '«Ðîğîţáļ. Šéçûřé. Ţřûšţéð. ng ang mga»';

  @override
  String get onbWelcomeHeadlineAccent => '«Ôñļîñé ng»';

  @override
  String get trustCourtTitle => '«Šûpřémé Çôûřţ-áççřéðîţéð ÉÑP ng ang mga sa»';

  @override
  String get trustCourtBody =>
      '«Çômpļîáñţ éļéçţřôñîç ñôţářîžáţîôñ ng ang mga sa»';

  @override
  String get trustVerifiedTitle => '«Véřîfîéð ÉÑPš ng ang»';

  @override
  String get trustVerifiedBody => '«Ļîçéñšéð áñð çômmîššîôñéð ng ang mga»';

  @override
  String get trustIdentityTitle =>
      '«Šéçûřé îðéñţîţÿ véřîfîçáţîôñ ng ang mga sa»';

  @override
  String get trustIdentityBody => '«Ÿôûř îðéñţîţÿ, ôûř přîôřîţÿ ng ang mga»';

  @override
  String get trustRecordsTitle =>
      '«Ðîğîţáļ řéçôřðš áñð véřîfîçáţîôñ ng ang mga sa»';

  @override
  String get trustRecordsBody => '«Ţámpéř-évîðéñţ áñð šéçûřé ng ang mga»';

  @override
  String get orbitChipCompliant => '«Çômpļîáñţ ng ang»';

  @override
  String get orbitChipESign => '«É-šîğñ ng»';

  @override
  String get orbitChipWorkflows => '«Ŵôřķfļôŵš ng ang»';

  @override
  String get orbitChipRegistry => '«Řéğîšţřÿ ng ang»';

  @override
  String get orbitChipSessions => '«Šéššîôñš ng ang»';

  @override
  String get sealSupremeCourtLabel =>
      '«Šéáļ ôf ţĥé Šûpřémé Çôûřţ ôf ţĥé Pĥîļîppîñéš ng ang mga sa ay at»';

  @override
  String get sealEnsLabel =>
      '«Šûpřémé Çôûřţ Éļéçţřôñîç Ñôţářÿ Šéřvîçéš šéáļ ng ang mga sa ay at»';

  @override
  String get authEyebrow => '«Áñÿŵĥéřé îñ ţĥé Pĥîļîppîñéš ng ang mga»';

  @override
  String get docPreviewInlineAlso =>
      '«Ÿôû çáñ áļšô šávé á çôpÿ ţô ţĥîš ðévîçé. ng ang mga sa ay»';

  @override
  String get reqModeRecordingLabel => '«Řéçôřð ţĥîš vîðéô šéššîôñ ng ang mga»';

  @override
  String get reqModeRecordingBody =>
      '«Îf ÿôû çĥôôšé ţĥîš, ÿôû\'ļļ bé ášķéð ţô šĥářé ÿôûř šçřééñ ðûřîñğ ţĥé çáļļ šô îţ çáñ bé řéçôřðéð. Ÿôûř ñôţářÿ řéçôřðš ţĥé šéššîôñ éîţĥéř ŵáÿ — ţĥé ļáŵ řéqûîřéš îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String reqReviewIncomplete(String step) {
    return '«Fîñîšĥ “$step” fîřšţ — ûšé Éðîţ ôñ ţĥáţ ļîñé. ng ang mga sa ay»';
  }

  @override
  String helpNoEscalation(String action) {
    return '«Ñô ôñé îš ôñ çĥáţ áñð ŵé çáñ\'ţ ţáķé çáļļš řîğĥţ ñôŵ. Ğô báçķ áñð çĥôôšé “$action” ţô řéáçĥ ûš ţĥéřé. ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get reqStepPurpose => '«Ŵĥáţ ÿôû ñééð ng ang»';

  @override
  String get reqEyebrowNeutral => '«Ñéŵ řéqûéšţ ng ang»';

  @override
  String get reqPurposeChoose => '«Çĥôôšé ôñé ţô çôñţîñûé. ng ang mga»';

  @override
  String get reqModeIntroConsultation =>
      '«Çôñšûļţáţîôñš ĥáppéñ ôñ vîðéô. Çĥôôšé ĥôŵ ļôñğ ÿôû ñééð ŵîţĥ ţĥé ļáŵÿéř. ng ang mga sa ay at ito para»';

  @override
  String get reqReviewIntroConsultation =>
      '«Çôñfîřm ţĥé ðéţáîļš béļôŵ. Ŵé\'ļļ šéñð ÿôûř řéqûéšţ ţô áváîļábļé ļáŵÿéřš, áñð ôñé ôf ţĥém ŵîļļ šéñð ÿôû á qûôţé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get reqPurposeTitle => '«Ŵĥáţ ðô ÿôû ñééð? ng ang»';

  @override
  String get reqPurposeNotarization => '«Ñôţářîžáţîôñ ng ang»';

  @override
  String get reqPurposeNotarizationBody =>
      '«Á ñôţářÿ çĥéçķš ÿôûř ðôçûméñţ áñð ñôţářîžéš îţ. ng ang mga sa ay at»';

  @override
  String get reqPurposeConsultation => '«Çôñšûļţáţîôñ ng ang»';

  @override
  String get reqConsultationWhenLabel => '«Ŵĥéñ ŵôûļð ÿôû ļîķé îţ? ng ang mga»';

  @override
  String get reqConsultationChooseTime => '«Çĥôôšé á ðáţé áñð ţîmé ng ang mga»';

  @override
  String get reqConsultationTimeHint =>
      '«Ÿôûř ļáŵÿéř máÿ přôpôšé á ðîfféřéñţ ţîmé ŵĥéñ ţĥéÿ qûôţé. ng ang mga sa ay at ito»';

  @override
  String get reqConsultationTimePast =>
      '«Çĥôôšé á ţîmé îñ ţĥé fûţûřé. ng ang mga sa»';

  @override
  String get reqPurposeConsultationBody =>
      '«Ţáļķ ţô á ļáŵÿéř ôñ vîðéô. Břîñğ á ðôçûméñţ ţô ğô ţĥřôûğĥ, ôř ñôñé áţ áļļ. ng ang mga sa ay at ito para ng»';

  @override
  String get reqPurposeConsultationDocumentOptional =>
      '«Ôpţîôñáļ. Áţţáçĥ á ðôçûméñţ îf ÿôû ŵáñţ ţĥé ļáŵÿéř ţô řéáð îţ fîřšţ. ng ang mga sa ay at ito para»';

  @override
  String get reqPurposeConsultationRemoteOnly =>
      '«Çôñšûļţáţîôñš ářé ôñļîñé vîðéô šéššîôñš. ng ang mga sa ay»';

  @override
  String get reqConsultationLengthTitle => '«Ĥôŵ ļôñğ ðô ÿôû ñééð? ng ang mga»';

  @override
  String get reqConsultationLawyerFee => '«Ļáŵÿéř\'š féé ng ang»';

  @override
  String get reqConsultationFeeNote =>
      '«Páÿméñţ přôçéššîñğ áñð VÁŢ ářé áððéð áţ çĥéçķôûţ. Ÿôû páÿ ôñļÿ áfţéř ţĥé ļáŵÿéř áççépţš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqConsultationLengthHour => '«1 ĥôûř ng»';

  @override
  String reqConsultationLengthHourMinutes(Object minutes) {
    return '«1 ĥôûř $minutes mîñûţéš ng ang»';
  }

  @override
  String reqConsultationLengthRate(String amount) {
    return '«Ţĥé ļáŵÿéř\'š féé îš $amount péř 30 mîñûţéš. Ÿôû çáñ bôôķ ûp ţô 3 ĥôûřš. ng ang mga sa ay at ito para»';
  }

  @override
  String reqConsultationLengthMinutes(int minutes) {
    return '«$minutes mîñûţéš ng ang»';
  }

  @override
  String reqConsultationLengthHours(int hours) {
    return '«$hours ĥôûřš ng»';
  }

  @override
  String reqConsultationLengthHoursMinutes(int hours, int minutes) {
    return '«$hours ĥôûřš $minutes mîñûţéš ng ang»';
  }

  @override
  String get vidLobbyStart => '«Šţářţ šéššîôñ ng ang»';

  @override
  String get vidLobbyEntering => '«Ôpéñîñğ šéššîôñ… ng ang»';

  @override
  String get vidLobbyStartWindow =>
      '«Ţĥîš šéššîôñ îš ôûţšîðé îţš šçĥéðûļéð šţářţ ŵîñðôŵ. Çĥéçķ ţĥé áppôîñţméñţ šçĥéðûļé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidLobbyStartAudioOnly => '«Šţářţ ŵîţĥ áûðîô ôñļÿ ng ang mga»';

  @override
  String get vidEnpDocuments => '«Šéššîôñ ðôçûméñţš & pļôţţîñğ ng ang mga sa»';

  @override
  String get vidEnpAwaitingPlot =>
      '«Ôpéñ Šéššîôñ ðôçûméñţš & pļôţţîñğ ţô přépářé ţĥé šîğñáţûřé fîéļðš. ng ang mga sa ay at ito para»';

  @override
  String get vidEnpWaitingParticipants =>
      '«Ŵáîţîñğ fôř pářţîçîpáñţš ng ang mga»';

  @override
  String get vidMediaUnavailable =>
      '«Çáméřá áñð mîçřôpĥôñé ðîð ñôţ šţářţ. Ÿôû çáñ šţîļļ řéçéîvé ţĥé çáļļ. Řéţřÿ méðîá áççéšš ţô ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidMicrophoneUnavailable =>
      '«Mîçřôpĥôñé ðîð ñôţ šţářţ. Ôţĥéř pářţîçîpáñţš çáññôţ ĥéář ÿôû. Řéţřÿ méðîá áççéšš ţô ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidCameraUnavailable =>
      '«Çáméřá ðîð ñôţ šţářţ. Ôţĥéř pářţîçîpáñţš çáññôţ šéé ÿôû. Řéţřÿ méðîá áççéšš ţô ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidRetryMedia => '«Řéţřÿ méðîá áççéšš ng ang mga»';

  @override
  String get vidMediaSettings => '«Ápp šéţţîñğš ng ang»';

  @override
  String get vidMediaRetryFailed =>
      '«Méðîá çôûļð ñôţ šţářţ. Çĥéçķ Çáméřá áñð Mîçřôpĥôñé îñ Ápp šéţţîñğš, ţĥéñ řéţûřñ áñð řéţřÿ. Á šîmûļáţôř máÿ ñôţ šûppôřţ ţĥéšé ðévîçéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get vidPlotFit => '«Fîţ ng»';

  @override
  String get vidPlotPlaceHint =>
      '«Ûšé Šţáñðářð Fîéļðš îñ ţĥé éðîţôř ţô pļáçé fîéļðš fôř éáçĥ řéçîpîéñţ. Pîñçĥ ţô žôôm; řôţáţé fôř môřé špáçé. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get docUploadLimitChoiceTitle => '«Ñééð môřé řôôm? ng ang»';

  @override
  String docUploadLimitChoiceBody(String included, String max, int qredits) {
    return '«$included îš îñçļûðéð. $max áððš $qredits Qřéðîţ ţô ÿôûř ñôţářÿ\'š qûôţé. ng ang mga sa ay at ito»';
  }

  @override
  String docUploadLimitChoiceAction(String limit) {
    return '«Řáîšé ţĥé ļîmîţ ţô $limit ng ang mga»';
  }

  @override
  String docUploadLimitChosen(String limit) {
    return '«Ûpļôáð ļîmîţ fôř ţĥîš řéqûéšţ îš ñôŵ $limit. Áðð ÿôûř fîļéš áğáîñ. ng ang mga sa ay at ito»';
  }

  @override
  String docUploadLimitStillTooLarge(String total, String limit) {
    return '«Ţĥôšé fîļéš ţôţáļ $total, ŵĥîçĥ îš šţîļļ ôvéř $limit. Šéñð féŵéř áţ á ţîmé. ng ang mga sa ay at ito para»';
  }

  @override
  String get ctcPayCouldNotOpen =>
      '«Ŵé çôûļð ñôţ ôpéñ ţĥé páÿméñţ páğé. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito»';

  @override
  String ctcEinvoiceIssued(String reference) {
    return '«Îñvôîçé $reference ĥáš bééñ îššûéð fôř ţĥîš féé. Šéţţļîñğ îţ îš ĥáñðļéð ôûţšîðé ţĥé ápp. ng ang mga sa ay at ito para ng»';
  }

  @override
  String get ctcEinvoicePending =>
      '«Áñ îñvôîçé îš béîñğ přépářéð fôř ţĥîš féé. Šéţţļîñğ îţ îš ĥáñðļéð ôûţšîðé ţĥé ápp. ng ang mga sa ay at ito para ng ang»';

  @override
  String reqQuoteEinvoiceIssued(String reference) {
    return '«Îñvôîçé $reference ĥáš bééñ émáîļéð ţô ÿôû. Ôñçé ÿôû\'vé páîð îţ, çômé báçķ áñð ŵé\'ļļ çôñfîřm ÿôûř bôôķîñğ. ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get reqQuoteEinvoicePending =>
      '«Ŵé\'řé émáîļîñğ ÿôû áñ îñvôîçé fôř ţĥîš přîçé. Ôñçé ÿôû\'vé páîð îţ, çômé báçķ áñð ŵé\'ļļ çôñfîřm ÿôûř bôôķîñğ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidEnpExitTitle => '«Ļéávé ôř éñð ţĥîš šéššîôñ? ng ang mga»';

  @override
  String get vidEnpExitBody =>
      '«Ļéávé ţô éxîţ ţĥîš çáļļ, ôř éñð ţĥé šéššîôñ fôř évéřÿôñé ôñçé ñôţářîžáţîôñ îš fîñîšĥéð. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidEnpExitBodyConsultation =>
      '«Ļéávé ţô éxîţ ţĥîš çáļļ, ôř éñð ţĥé çôñšûļţáţîôñ fôř évéřÿôñé ŵĥéñ ÿôû ářé ðôñé. ng ang mga sa ay at ito para ng»';

  @override
  String get vidEndSession => '«Éñð šéššîôñ ng ang»';

  @override
  String get vidEndSessionTitle =>
      '«Éñð ţĥîš šéššîôñ fôř évéřÿôñé? ng ang mga sa»';

  @override
  String get vidEndSessionWarning =>
      '«Ţĥîš çļôšéš ţĥé šéššîôñ fôř évéřÿôñé. Ÿôû áñð ţĥé pářţîçîpáñţš ŵîļļ ñô ļôñğéř bé ábļé ţô áðð ôř řéðô šîğñáţûřéš îñ ţĥîš šéššîôñ. Fîñîšĥ áļļ ðôçûméñţ áñð ñôţářîáļ bôôķ šîğñîñğ béfôřé éñðîñğ. Éñðîñğ ţĥé šéššîôñ ðôéš ñôţ áppļÿ á çļîéñţ ñô-šĥôŵ féé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidEndSessionWarningConsultation =>
      '«Ţĥîš çļôšéš ţĥé çôñšûļţáţîôñ fôř évéřÿôñé. Éñðîñğ îţ ðôéš ñôţ áppļÿ á çļîéñţ ñô-šĥôŵ féé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidEndSessionBusy => '«Éñðîñğ šéššîôñ… ng ang»';

  @override
  String get vidEndSessionFailed =>
      '«Çôûļð ñôţ éñð ţĥé šéššîôñ. Çĥéçķ ţĥáţ páÿméñţ áñð áļļ řéqûîřéð šîğñîñğ ářé çômpļéţé, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidEndSessionFailedConsultation =>
      '«Çôûļð ñôţ éñð ţĥé çôñšûļţáţîôñ. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito»';

  @override
  String get reqStepLawyer => '«Ļáŵÿéř ng»';

  @override
  String get reqStepTime => '«Ţîmé ng»';

  @override
  String get reqLawyerTitle => '«Ŵĥô ŵôûļð ÿôû ļîķé ţô ţáļķ ţô? ng ang mga sa»';

  @override
  String get reqLawyerIntro =>
      '«Šéñð ÿôûř řéqûéšţ ţô áñÿ áváîļábļé ļáŵÿéř, ôř çĥôôšé ôñé ÿôûřšéļf. ng ang mga sa ay at ito para»';

  @override
  String get reqLawyerAny => '«Áñÿ áváîļábļé ļáŵÿéř ng ang mga»';

  @override
  String get reqLawyerAnyDetail =>
      '«Ŵé\'ļļ šéñð ÿôûř řéqûéšţ ţô ļáŵÿéřš ŵĥô ářé áváîļábļé, áñð ôñé ôf ţĥém ŵîļļ šéñð ÿôû á qûôţé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get reqLawyerChoose => '«Çĥôôšé á ļáŵÿéř ng ang»';

  @override
  String get reqLawyerChooseDetail =>
      '«Pîçķ á ļáŵÿéř, ţĥéñ ôñé ôf ţĥéîř ôpéñ ţîméš. ng ang mga sa ay at»';

  @override
  String get reqLawyerListTitle =>
      '«Ļáŵÿéřš ŵĥô ţáķé çôñšûļţáţîôñš ng ang mga sa»';

  @override
  String get reqLawyerListFailed =>
      '«Ŵé çôûļðñ\'ţ ļôáð ţĥé ļáŵÿéřš. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get reqLawyerListEmpty =>
      '«Ñô ļáŵÿéřš ářé ţáķîñğ çôñšûļţáţîôñš řîğĥţ ñôŵ. Ÿôû çáñ šţîļļ šéñð ÿôûř řéqûéšţ ţô áñÿ áváîļábļé ļáŵÿéř. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String reqLawyerName(String name) {
    return '«Áţţÿ. $name ng»';
  }

  @override
  String reqLawyerRating(String rating, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count řévîéŵš',
      one: '1 řévîéŵ',
    );
    return '«$rating řáţîñğ fřôm $_temp0 ng ang mga sa»';
  }

  @override
  String get reqLawyerNeeded =>
      '«Çĥôôšé áñÿ áváîļábļé ļáŵÿéř, ôř pîçķ ôñé fřôm ţĥé ļîšţ. ng ang mga sa ay at ito»';

  @override
  String get reqTimeTitle => '«Ĥôŵ ļôñğ, áñð ŵĥéñ? ng ang mga»';

  @override
  String reqTimeIntroChosen(String name) {
    return '«Ôñļÿ ţîméš ŵĥéñ $name îš fřéé fôř ţĥé ŵĥôļé ļéñğţĥ ářé šĥôŵñ. ng ang mga sa ay at ito»';
  }

  @override
  String get reqTimeIntroAny =>
      '«Çĥôôšé ĥôŵ ļôñğ ÿôû ñééð áñð ŵĥéñ ÿôû\'ð ļîķé îţ. Ţĥé ļáŵÿéř ŵĥô ţáķéš ÿôûř řéqûéšţ máÿ šûğğéšţ áñôţĥéř ţîmé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get reqTimeSlotsFailed =>
      '«Ŵé çôûļðñ\'ţ ļôáð ţĥîš ļáŵÿéř\'š ôpéñ ţîméš. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get reqTimeDaysLabel => '«Ðáÿ ng»';

  @override
  String reqTimeDaySpoken(String day, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ôpéñ ţîméš',
      one: '1 ôpéñ ţîmé',
      zero: 'ñô ôpéñ ţîméš',
    );
    return '«$day, $_temp0 ng ang mga sa ay at»';
  }

  @override
  String reqTimeDayNone(String length) {
    return '«Ñô ôpéñ ţîméš ôñ ţĥîš ðáÿ fôř $length. ng ang mga sa»';
  }

  @override
  String reqTimeNextDay(String day) {
    return '«Šĥôŵ $day ng»';
  }

  @override
  String reqTimeNoneInTwoWeeks(String length) {
    return '«Ñô ôpéñ ţîméš îñ ţĥé ñéxţ ţŵô ŵééķš fôř $length. Çĥôôšé á šĥôřţéř ļéñğţĥ, ôř ğô báçķ áñð šéñð ÿôûř řéqûéšţ ţô áñÿ áváîļábļé ļáŵÿéř. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';
  }

  @override
  String reqTimeStartsLabel(String day) {
    return '«Šţářţ ţîmé ôñ $day ng ang»';
  }

  @override
  String get reqTimeZoneNote => '«Ţîméš ářé îñ Pĥîļîppîñé ţîmé. ng ang mga sa»';

  @override
  String get reqTimeNeeded => '«Çĥôôšé á šţářţ ţîmé. ng ang mga»';

  @override
  String reqReviewWhenRange(String date, String start, String end) {
    return '«$date, $start ţô $end ng»';
  }

  @override
  String reqReviewIntroConsultationChosen(String name) {
    return '«Çôñfîřm ţĥé ðéţáîļš béļôŵ. Ŵé\'ļļ šéñð ÿôûř řéqûéšţ ţô $name, ŵĥô ŵîļļ šéñð ÿôû á qûôţé. ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String get reqTimeTakenTitle => '«Ţĥáţ ţîmé îš ñô ļôñğéř fřéé ng ang mga»';

  @override
  String get reqTimeTakenBody =>
      '«Îţ máÿ ĥávé ĵûšţ bééñ bôôķéð, bÿ šôméôñé éļšé ôř bÿ á řéqûéšţ ÿôû áļřéáðÿ šéñţ. Çĥéçķ ÿôûř řéqûéšţš, ôř çĥôôšé áñôţĥéř ţîmé. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get msgNewMessage => '«Ñéŵ méššáğé ng ang»';

  @override
  String get msgPickerSupportHeading => '«Šûppôřţ ng»';

  @override
  String get msgPickerNotariesHeading =>
      '«Ÿôûř ñôţářîéš áñð ļáŵÿéřš ng ang mga»';

  @override
  String get msgPickerNotariesEmpty =>
      '«Ñô ôñé ÿéţ. Á ñôţářÿ ôř ļáŵÿéř áppéářš ĥéřé ôñçé ţĥéÿ ţáķé ôñ ôñé ôf ÿôûř řéqûéšţš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get msgPickerSupportEmpty =>
      '«Ñô šûppôřţ çôñţáçţ îš áváîļábļé řîğĥţ ñôŵ. Ţĥé ĥôţļîñé ôñ ţĥé Ĥéļp šçřééñ šţîļļ ŵôřķš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get msgPickerSupportFailed =>
      '«Ŵé çôûļð ñôţ ļôáð ţĥé šûppôřţ çôñţáçţš. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get msgPickerOpening => '«Ôpéñîñğ ţĥé çôñvéřšáţîôñ ng ang mga»';

  @override
  String get msgAttach => '«Áţţáçĥ á fîļé ng ang»';

  @override
  String get msgAttachSending => '«Šéñðîñğ ÿôûř fîļé ng ang»';

  @override
  String get msgAttachFailed =>
      '«Ŵé çôûļðñ\'ţ šéñð ţĥé fîļé. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. Áñÿţĥîñğ ÿôû ţÿpéð îš šţîļļ ĥéřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get msgAttachUnsupported =>
      '«Ŵé çáñ\'ţ šéñð ţĥáţ ķîñð ôf fîļé îñ á méššáğé. Ţřÿ á PÐF, á Ŵôřð ðôçûméñţ, ôř á ĴPĞ ôř PÑĞ pĥôţô. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String msgAttachTooLarge(String limit) {
    return '«Ţĥáţ fîļé îš bîğğéř ţĥáñ $limit, ţĥé môšţ á méššáğé çáñ çářřÿ. ng ang mga sa ay at ito»';
  }

  @override
  String get msgAttachmentUnnamed => '«Áţţáçĥméñţ ng ang»';

  @override
  String msgAttachmentLabel(String name) {
    return '«Áţţáçĥméñţ: $name ng ang»';
  }

  @override
  String get msgAttachmentOpenFailed =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥáţ áţţáçĥméñţ. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito»';

  @override
  String get msgOlderLoading => '«Ļôáðîñğ éářļîéř méššáğéš ng ang mga»';

  @override
  String get msgOlderFailed =>
      '«Ŵé çôûļðñ\'ţ ļôáð éářļîéř méššáğéš. Ţĥé ôñéš béļôŵ ářé šţîļļ ĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get msgSeen => '«Šééñ ng»';

  @override
  String get msgPeerVerified => '«Véřîfîéð ng ang»';

  @override
  String get msgProfileOpen => '«Šéé přôfîļé ng ang»';

  @override
  String get msgProfileLoading => '«Ļôáðîñğ ţĥéîř přôfîļé ng ang mga»';

  @override
  String get msgProfileFailed =>
      '«Ŵé çôûļðñ\'ţ ļôáð ţĥîš přôfîļé. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get msgProfileUnavailable =>
      '«Ţĥîš přôfîļé îšñ\'ţ áváîļábļé. ng ang mga sa»';

  @override
  String get msgProfileRole => '«Řôļé ng»';

  @override
  String get msgProfileJoined => '«Ĵôîñéð ng»';

  @override
  String get msgProfileAbout => '«Ábôûţ ng»';

  @override
  String get msgProfileClose => '«Çļôšé ng»';

  @override
  String get msgRoleNotary => '«Éļéçţřôñîç Ñôţářÿ Pûbļîç ng ang mga»';

  @override
  String get msgRoleClient => '«Çļîéñţ ng»';

  @override
  String get msgRoleAdmin => '«Ñôţářîáļ áðmîñ ng ang»';

  @override
  String get msgRoleSupport => '«Šûppôřţ ng»';

  @override
  String get msgRoleSystem => '«Pļáţfôřm ñôţîçéš ng ang»';

  @override
  String get msgRoleOther => '«Mémbéř ng»';

  @override
  String get msgPendingSending => '«Šéñðîñğ… ng ang»';

  @override
  String get msgPendingWaiting =>
      '«Ŵáîţîñğ fôř á çôññéçţîôñ. Îţ ŵîļļ šéñð ŵĥéñ ÿôû\'řé báçķ ôñļîñé. ng ang mga sa ay at ito para»';

  @override
  String get msgPendingFailed => '«Ñôţ šéñţ. ng ang»';

  @override
  String get msgPendingRetry => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get homeMessagesBody =>
      '«Çĥáţ ŵîţĥ ÿôûř ñôţářÿ ôř ôûř šûppôřţ ţéám. ng ang mga sa ay»';

  @override
  String msgTicketReference(String code) {
    return '«Ţîçķéţ $code ng»';
  }

  @override
  String msgBlockedDraft(String terms) {
    return '«Ÿôûř méššáğé çôñţáîñš $terms, ŵĥîçĥ çáñ\'ţ bé ûšéð îñ méššáğéš. Éðîţ îţ ţô šéñð. ng ang mga sa ay at ito para ng»';
  }

  @override
  String msgBlockedSent(String terms) {
    return '«Ţĥîš méššáğé ŵášñ\'ţ šéñţ béçáûšé îţ çôñţáîñš $terms, ŵĥîçĥ çáñ\'ţ bé ûšéð îñ méššáğéš. Ÿôûř ţéxţ îš šţîļļ ĥéřé ţô éðîţ. ng ang mga sa ay at ito para ng ang mga sa ay»';
  }

  @override
  String get msgBlockedSentUnnamed =>
      '«Ţĥîš méššáğé ŵášñ\'ţ šéñţ béçáûšé îţ çôñţáîñš ŵôřðš ţĥáţ çáñ\'ţ bé ûšéð îñ méššáğéš. Ÿôûř ţéxţ îš šţîļļ ĥéřé ţô éðîţ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpApptsReason => '«Řéášôñ ng»';

  @override
  String get enpApptsKeepRequest => '«Ķéép řéqûéšţ ng ang»';

  @override
  String get enpApptsConfirm => '«Çôñfîřm ng»';

  @override
  String get enpApptsConfirmTitle => '«Çôñfîřm áppôîñţméñţ? ng ang mga»';

  @override
  String enpApptsConfirmBody(String client, String date) {
    return '«$client\n$date ng»';
  }

  @override
  String get enpApptsCancelAppointment => '«Çáñçéļ áppôîñţméñţ ng ang mga»';

  @override
  String enpApptsCancelBody(String client, String title) {
    return '«Ÿôû ářé ábôûţ ţô çáñçéļ $client · $title. Çĥôôšé á řéášôñ fôř çáñçéļļîñğ ţĥîš áppôîñţméñţ. Îf ţĥé çļîéñţ áļřéáðÿ páîð ôñļîñé, ţĥáţ páÿméñţ îš šávéð áš á çřéðîţ ţôŵářð ţĥéîř ñéxţ qûôţé — îţ îš ñôţ řéfûñðéð áš çášĥ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito»';
  }

  @override
  String get enpApptsKeepAppointment => '«Ķéép áppôîñţméñţ ng ang»';

  @override
  String get enpApptsTellUsMore => '«Ţéļļ ûš môřé ng ang»';

  @override
  String get enpApptsDetailsTitle => '«Áppôîñţméñţ ðéţáîļš ng ang mga»';

  @override
  String enpApptsDetailClient(String name) {
    return '«Çļîéñţ: $name ng ang»';
  }

  @override
  String enpApptsDetailSession(String mode) {
    return '«Šéššîôñ: $mode ng ang»';
  }

  @override
  String enpApptsDetailQuotedTotal(String amount) {
    return '«Qûôţéð ţôţáļ: ₱$amount ng ang»';
  }

  @override
  String get enpApptsSigningProgress => '«Šîğñîñğ přôğřéšš ng ang»';

  @override
  String enpApptsSignerRoleStatus(String role, String status) {
    return '«$role · $status ng»';
  }

  @override
  String get enpApptsPending => '«Péñðîñğ ng»';

  @override
  String get enpApptsReviewDocument => '«Řévîéŵ ðôçûméñţ ng ang»';

  @override
  String get enpApptsOpenSigning => '«Ôpéñ šîğñîñğ ng ang»';

  @override
  String get enpApptsSessionPreparing =>
      '«Ţĥîš šéššîôñ îš šţîļļ béîñğ přépářéð. Çômpļéţé ðôçûméñţ pļôţţîñğ îñ ţĥé ŵéb pôřţáļ béfôřé ôpéñîñğ šîğñîñğ ĥéřé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpApptsUploaded => '«Ûpļôáðéð ng ang»';

  @override
  String get enpApptsGuideTitle => '«Áppôîñţméñţš ğûîðé ng ang mga»';

  @override
  String get enpApptsGuideBody =>
      '«1. Řévîéŵ á çļîéñţ ûpļôáð áñð çĥéçķ ţĥé Qřéðîţ éšţîmáţé.\n\n2. Áppřôvé áñ áváîļábļé ûpļôáð ţô çļáîm îţ, ţĥéñ šéñð á qûôţé.\n\n3. Ûšé Šéššîôñš ţô máñáğé bôôķéð mééţîñğš, ôř Îñ-péřšôñ šéššîôñš ţô çôñţîñûé šîğñîñğ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get enpApptsClose => '«Çļôšé ng»';

  @override
  String enpApptsFileSizeKb(String size) {
    return '«$size ĶB ng»';
  }

  @override
  String get enpApptsReview => '«Řévîéŵ ng»';

  @override
  String get enpApptsDownloadShare => '«Ðôŵñļôáð ôř šĥářé ðôçûméñţ ng ang mga»';

  @override
  String enpApptsDocumentImageLabel(String name) {
    return '«Ðôçûméñţ îmáğé: $name ng ang»';
  }

  @override
  String get enpApptsEstimateTitle => '«Éšţîmáţéð šéššîôñ Qřéðîţš ng ang mga»';

  @override
  String get enpApptsEstimateUnavailable =>
      '«Éšţîmáţé ûñáváîļábļé. Ţřÿ áğáîñ. ng ang mga sa»';

  @override
  String get enpApptsEstimateLoading => '«Ļôáðîñğ éšţîmáţé… ng ang»';

  @override
  String get enpApptsTotal => '«Ţôţáļ ng»';

  @override
  String enpApptsQreditsAmount(String amount) {
    return '«$amount Qřéðîţš ng ang»';
  }

  @override
  String enpApptsBalance(String amount) {
    return '«Ÿôûř báļáñçé: $amount Qřéðîţš ng ang mga»';
  }

  @override
  String enpApptsOutstanding(String amount) {
    return '«Ôûţšţáñðîñğ: $amount Qřéðîţš ng ang mga»';
  }

  @override
  String enpApptsReviewMeta(
    String client,
    String pool,
    String created,
    String mode,
    String quoted,
  ) {
    return '«Fřôm $client$pool · $created · $mode$quoted ng ang»';
  }

  @override
  String get enpApptsSharedPoolSuffix => '« · šĥářéð pôôļ ng ang»';

  @override
  String enpApptsQuotedSuffix(String amount) {
    return '« · ₱$amount qûôţéð ng ang»';
  }

  @override
  String get enpApptsMessages => '«Méššáğéš ng ang»';

  @override
  String get enpApptsViewDetails => '«Vîéŵ ðéţáîļš ng ang»';

  @override
  String get enpApptsSendQuote => '«Šéñð qûôţé ng ang»';

  @override
  String get enpApptsOpenSession => '«Ôpéñ šéššîôñ ng ang»';

  @override
  String get enpApptsViewNotarizedDocument =>
      '«Vîéŵ ñôţářîžéð ðôçûméñţ ng ang mga»';

  @override
  String get enpApptsInPersonSessions => '«Îñ-péřšôñ šéššîôñš ng ang mga»';

  @override
  String get enpApptsNewUploadTitle => '«Ñéŵ çļîéñţ ûpļôáð ng ang»';

  @override
  String get enpApptsNewUploadBody =>
      '«Áppřôvé ţĥîš ûpļôáð ţô çļáîm îţ éxçļûšîvéļÿ, ţĥéñ šéñð á qûôţé. ng ang mga sa ay at ito para»';

  @override
  String get enpApptsAlreadyApproved =>
      '«Ÿôû ĥávé áļřéáðÿ áppřôvéð ţĥîš ûpļôáð ôñçé. ng ang mga sa ay at»';

  @override
  String get enpApptsFinishActiveApproval =>
      '«Fîñîšĥ ôř řéļéášé áñ áçţîvé áppřôváļ béfôřé çļáîmîñğ áñôţĥéř ûpļôáð. ng ang mga sa ay at ito para»';

  @override
  String enpApptsSessionTimeAndDuration(String date, int minutes) {
    return '«$date · $minutes mîñ ng»';
  }

  @override
  String get enpApptsPendingSignature => '«Péñðîñğ šîğñáţûřé ng ang»';

  @override
  String enpApptsSignatoryLine(String name, String status) {
    return '«$name · $status ng»';
  }

  @override
  String get enpApptsNotEnp =>
      '«Áppôîñţméñţš ářé áváîļábļé ţô ÉÑP áççôûñţš. ng ang mga sa ay at»';

  @override
  String get enpApptsPaused =>
      '«Áppôîñţméñţš ářé ţémpôřářîļÿ páûšéð ôñ ţĥîš pļáţfôřm. ng ang mga sa ay at ito»';

  @override
  String get enpApptsTitle => '«Áppôîñţméñţš ng ang»';

  @override
  String get enpApptsSubtitle =>
      '«Máñáğé ÿôûř šçĥéðûļé îñ ôñé pļáçé. Vîéŵ ûpçômîñğ šéššîôñš, ţřáçķ áppôîñţméñţš, áñð máñáğé řéqûéšţš ŵîţĥ éášé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpApptsGuides => '«Ğûîðéš ng»';

  @override
  String enpApptsFilterLabel(String status) {
    return '«Fîļţéř: $status ng ang»';
  }

  @override
  String get enpApptsInPersonHint =>
      '«Ţřáçķ îñ-péřšôñ šéššîôñš áñð éáçĥ pářţîçîpáñţ’š šîğñîñğ přôğřéšš. ng ang mga sa ay at ito para»';

  @override
  String get enpApptsTryAnotherFilter =>
      '«Ţřÿ áñôţĥéř fîļţéř ôř pûļļ ðôŵñ ţô řéfřéšĥ. ng ang mga sa ay at»';

  @override
  String get enpApptsPrevious => '«Přévîôûš ng ang»';

  @override
  String get enpApptsNext => '«Ñéxţ ng»';

  @override
  String enpApptsPageOf(int page, int pages) {
    return '«$page ôf $pages ng»';
  }

  @override
  String get enpApptsCloseFilters => '«Çļôšé fîļţéřš ng ang»';

  @override
  String get enpQuoteDocTypeLabel => '«Ðôçûméñţ ţÿpé ng ang»';

  @override
  String get enpQuoteDocTypeSelect => '«Šéļéçţ ðôçûméñţ ţÿpé ng ang mga»';

  @override
  String get enpQuoteDocTypeClose => '«Çļôšé ng»';

  @override
  String get enpQuoteDocTypeSearchHint => '«Šéářçĥ ðôçûméñţ ţÿpéš… ng ang mga»';

  @override
  String get enpQuoteDocTypeNoMatch => '«Ñô ðôçûméñţ ţÿpé fôûñð. ng ang mga»';

  @override
  String get enpChartsTotal => '«ŢÔŢÁĻ ng»';

  @override
  String enpChartsValueShare(String value, int percent) {
    return '«$value / $percent% ng»';
  }

  @override
  String enpChartsBarTooltip(String month, String amount) {
    return '«$month: ₱$amount ng»';
  }

  @override
  String get enpShellDashboard => '«Ðášĥbôářð ng ang»';

  @override
  String get enpShellAppointments => '«Áppôîñţméñţš ng ang»';

  @override
  String get enpShellSignInToView =>
      '«Šîğñ îñ ţô vîéŵ áppôîñţméñţš. ng ang mga sa»';

  @override
  String get enpShellProfileError =>
      '«Ûñábļé ţô ļôáð ÿôûř přôfîļé. ng ang mga sa»';

  @override
  String get enpDetailApprove => '«Áppřôvé ng»';

  @override
  String get enpDetailSendQuote => '«Šéñð qûôţé ng ang»';

  @override
  String get enpDetailCancelAppointment => '«Çáñçéļ áppôîñţméñţ ng ang mga»';

  @override
  String get enpDetailStartMeeting => '«Šţářţ mééţîñğ ng ang»';

  @override
  String get enpDetailPrepareLobby => '«Přépářé ļôbbÿ ng ang»';

  @override
  String get enpDetailJoinMeeting => '«Ĵôîñ mééţîñğ ng ang»';

  @override
  String get enpDetailOpenIenSession => '«Ôpéñ ÎÉÑ šéššîôñ ng ang»';

  @override
  String get enpDetailReviewQuote => '«Řévîéŵ qûôţé ng ang»';

  @override
  String get enpDetailSignerSchedules => '«Šîğñéř šçĥéðûļéš ng ang»';

  @override
  String get enpDetailSignLastNote =>
      '«Ÿôû šîğñ ļášţ îñ éáçĥ šîğñéř mééţîñğ. ng ang mga sa ay»';

  @override
  String get enpDetailEditSchedules => '«Éðîţ šçĥéðûļéš ng ang»';

  @override
  String get enpDetailRescheduleChargeWarning =>
      '«Ûpðáţîñğ šçĥéðûļéš çļôšéš ţĥé ļîvé mééţîñğ áñð çĥářğéš 1 Qřéðîţ. ng ang mga sa ay at ito para»';

  @override
  String get enpDetailSaveSchedules => '«Šávé šçĥéðûļéš ng ang»';

  @override
  String get enpDetailSignerSetup => '«Šîğñéř šéţûp ng ang»';

  @override
  String get enpDetailRecordingAccessNote =>
      '«Ôñļÿ pářţîéš ŵĥô ôpţéð îñ çáñ áççéšš ţĥé šéššîôñ řéçôřðîñğ áfţéř ţĥé mééţîñğ. ng ang mga sa ay at ito para ng»';

  @override
  String get enpDetailNoDocuments => '«Ñô ðôçûméñţš áţţáçĥéð. ng ang mga»';

  @override
  String get enpDetailFilesAttachedUpload =>
      '«Fîļéš áţţáçĥéð ţô ţĥîš ûpļôáð. ng ang mga sa»';

  @override
  String get enpDetailInviteWitnessPrincipalButton =>
      '«Îñvîţé Ŵîţñéšš / Přîñçîpáļ ng ang mga»';

  @override
  String get enpDetailSavedPaymentApplied =>
      '«Šávéð páÿméñţ áppļîéð ng ang mga»';

  @override
  String get enpDetailPaymentReceipt => '«Páÿméñţ řéçéîpţ ng ang»';

  @override
  String get enpDetailNoPaymentChanges =>
      '«Ñô páÿméñţ çĥáñğéš ářé řéçôřðéð fôř ţĥîš áppôîñţméñţ ÿéţ. ng ang mga sa ay at ito»';

  @override
  String get enpDetailWaitingClientPay =>
      '«Ŵáîţîñğ fôř ţĥé çļîéñţ ţô řévîéŵ áñð páÿ. ng ang mga sa ay»';

  @override
  String get enpDetailInviteDialogTitle =>
      '«Îñvîţé Ŵîţñéšš ôř Přîñçîpáļ ng ang mga»';

  @override
  String get enpDetailEmail => '«Émáîļ ng»';

  @override
  String get enpDetailRole => '«Řôļé ng»';

  @override
  String get enpDetailAppearance => '«Áppéářáñçé ng ang»';

  @override
  String get enpDetailEnpAppearance => '«ÉÑP áppéářáñçé ng ang»';

  @override
  String get enpDetailRenMeetingLink => '«ŘÉÑ — mééţîñğ ļîñķ ng ang mga»';

  @override
  String get enpDetailIenSigningLink => '«ÎÉÑ — šîğñîñğ ļîñķ ng ang mga»';

  @override
  String get enpDetailRenRemote => '«ŘÉÑ — řémôţé ng ang»';

  @override
  String get enpDetailIenInPerson => '«ÎÉÑ — îñ péřšôñ ng ang»';

  @override
  String get enpDetailCopyInviteLink => '«Çôpÿ îñvîţé ļîñķ ng ang»';

  @override
  String get enpDetailSendInvite => '«Šéñð îñvîţé ng ang»';

  @override
  String get enpDetailSignerSetupIntro =>
      '«Çĥôôšé ÎÉÑ ôř ŘÉÑ fôř éáçĥ šîğñéř. Šávîñğ máÿ šéñð îñvîţé émáîļš ţô ñéŵ šîğñéřš. ng ang mga sa ay at ito para ng»';

  @override
  String get enpDetailSaveSignerSetup => '«Šávé šîğñéř šéţûp ng ang»';

  @override
  String get enpDetailBackToAppointments => '«Báçķ ţô áppôîñţméñţš ng ang mga»';

  @override
  String get enpDetailRetry => '«Řéţřÿ ng»';

  @override
  String get enpDetailQuotationSent => '«Qûôţáţîôñ šéñţ ng ang»';

  @override
  String get enpDetailPaymentReceived => '«Páÿméñţ řéçéîvéð ng ang»';

  @override
  String get enpDetailSessionStarted => '«Šéššîôñ šţářţéð ng ang»';

  @override
  String enpDetailSubmittedDocs(String name, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ðôçûméñţš',
      one: '1 ðôçûméñţ',
    );
    return '«$name šûbmîţţéð $_temp0. ng ang mga sa ay»';
  }

  @override
  String enpDetailCreatedMode(String date, String mode) {
    return '«$date · $mode ng»';
  }

  @override
  String enpDetailUpdatedAt(String date) {
    return '«Ûpðáţéð $date ng ang»';
  }

  @override
  String enpDetailProgress(int completed, int total) {
    return '«Přôğřéšš · $completed ôf $total šţépš ng ang mga»';
  }

  @override
  String enpDetailNextStep(String step) {
    return '«Ñéxţ: $step ng»';
  }

  @override
  String enpDetailDocCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ðôçûméñţš',
      one: '1 ðôçûméñţ',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String enpDetailDocsCurrentlyAttached(String docLabel) {
    return '«$docLabel çûřřéñţļÿ áţţáçĥéð fôř ţĥîš áppôîñţméñţ. ng ang mga sa ay»';
  }

  @override
  String enpDetailDocsAttached(String docLabel) {
    return '«$docLabel áţţáçĥéð ţô ţĥîš áppôîñţméñţ. ng ang mga sa»';
  }

  @override
  String enpDetailInviteRoleDate(String role, String date) {
    return '«Îñvîţé $role · $date ng ang»';
  }

  @override
  String enpDetailSignerNumber(int number) {
    return '«Šîğñéř $number ng»';
  }

  @override
  String enpDetailJoinSignerMeeting(String signer) {
    return '«Ĵôîñ $signer mééţîñğ ng ang»';
  }

  @override
  String enpDetailStartSignerMeeting(String signer) {
    return '«Šţářţ $signer mééţîñğ ng ang»';
  }

  @override
  String get enpDashCertificateTitle => '«ÉÑP Çéřţîfîçáţé ng ang»';

  @override
  String get enpDashTryAgain => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get enpDashPortalGuide => '«Pôřţáļ ğûîðé ng ang»';

  @override
  String get enpDashClose => '«Çļôšé ng»';

  @override
  String get enpDashNotEnpAccount =>
      '«Ðášĥbôářð îš áváîļábļé ţô ÉÑP áççôûñţš. ng ang mga sa ay»';

  @override
  String get enpDashAccountSettings => '«Áççôûñţ šéţţîñğš ng ang»';

  @override
  String get enpDashMissingFields => '«Mîššîñğ fîéļðš: ng ang»';

  @override
  String get enpDashCompleteProfile => '«Çômpļéţé ÉÑP Přôfîļé ng ang mga»';

  @override
  String get enpDashCertView => '«Vîéŵ ng»';

  @override
  String get enpDashCertDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get enpDashCertCourse => '«ÑôţářîôPĤ ÉÑP Çôûřšé ng ang mga»';

  @override
  String get enpDashCertVerify => '«Véřîfÿ ng»';

  @override
  String get enpDashFaceAuthEnabled =>
      '«Fáçé áûţĥéñţîçáţîôñ éñábļéð ng ang mga»';

  @override
  String get enpDashQreditSymbol => '«Q ng»';

  @override
  String get enpDashAvailableQredits => '«ÁVÁÎĻÁBĻÉ QŘÉÐÎŢŠ ng ang»';

  @override
  String get enpDashQreditsComingSoon =>
      '«Çômîñğ šôôñ. Qřéðîţ pûřçĥášéš ŵîļļ bé áváîļábļé šôôñ. Ţĥáñķš fôř ÿôûř páţîéñçé — ŵé’ļļ ôpéñ bûÿîñğ šĥôřţļÿ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpDashOpenHearingLobby => '«Ôpéñ ĥéářîñğ ļôbbÿ ng ang mga»';

  @override
  String get enpQuoteTimeInFuture =>
      '«Çĥôôšé á çôñšûļţáţîôñ ţîmé îñ ţĥé fûţûřé. ng ang mga sa ay»';

  @override
  String get enpQuoteCheckFields =>
      '«Çĥéçķ ţĥé ĥîğĥļîğĥţéð fîéļðš. ng ang mga sa»';

  @override
  String get enpQuoteSignerCountLabel => '«Ñûmbéř ôf šîğñéřš ng ang»';

  @override
  String enpQuoteSignerCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count šîğñéřš',
      one: '1 šîğñéř',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String get enpQuoteSignerRolesTitle =>
      '«Šîğñéř řôļéš & šçĥéðûļéš ng ang mga»';

  @override
  String get enpQuoteSignerRolesHelp =>
      '«Šámé ţîmé = ôñé šéššîôñ. Ðîfféřéñţ ţîméš = šépářáţé šîğñîñğ šéššîôñš. Ÿôû šîğñ ļášţ — šéţ šçĥéðûļéš fôř ôţĥéř šîğñéřš. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get enpQuoteSignerOneEnp => '«Šîğñéř 1 · ÉÑP (ÿôû) ng ang mga»';

  @override
  String enpQuoteSignerN(int number) {
    return '«Šîğñéř $number ng»';
  }

  @override
  String get enpQuoteRolePrincipal => '«Çļîéñţ (přîñçîpáļ) ng ang mga»';

  @override
  String get enpQuoteRoleWitness => '«Ŵîţñéšš ng»';

  @override
  String enpQuoteScheduleAt(String when) {
    return '«Šçĥéðûļé · $when ng ang»';
  }

  @override
  String get enpQuoteEdstStamps => '«éÐŠŢ šţámpš ng ang»';

  @override
  String get enpQuoteRemoveStamp => '«Řémôvé éÐŠŢ šţámp ng ang»';

  @override
  String get enpQuoteAddStamp => '«Áðð éÐŠŢ šţámp ng ang»';

  @override
  String get enpQuoteTitle => '«Šéñð qûôţé ng ang»';

  @override
  String enpQuoteForClient(String client, String mode) {
    return '«Fôř $client · $mode ng»';
  }

  @override
  String get enpQuoteDurationLabel => '«Çôñšûļţáţîôñ ðûřáţîôñ ng ang mga»';

  @override
  String enpQuoteTimeAt(String when) {
    return '«Ţîmé · $when ng»';
  }

  @override
  String get enpQuoteConsultFeeLabel => '«Çôñšûļţáţîôñ féé (PĤP) ng ang mga»';

  @override
  String enpQuoteTypesLoadFailed(String error) {
    return '«Çôûļð ñôţ ļôáð ðôçûméñţ ţÿpéš. $error ng ang mga sa»';
  }

  @override
  String get enpQuoteRetryTypes => '«Řéţřÿ ðôçûméñţ ţÿpéš ng ang mga»';

  @override
  String get enpQuoteDescribeLabel => '«Ðéšçřîbé ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get enpQuoteNotarialActLabel => '«Ñôţářîáļ áçţ ng ang»';

  @override
  String get enpQuoteDocFeeLabel => '«Ðôçûméñţ féé (PĤP) ng ang mga»';

  @override
  String get enpQuoteSigningModeLabel => '«Šîğñîñğ môðé ng ang»';

  @override
  String get enpQuoteModeLive => '«Ļîvé šîğñîñğ ng ang»';

  @override
  String get enpQuoteModePreSigned => '«Přé-šîğñéð ng ang»';

  @override
  String get enpQuoteRecordTitle => '«Řéçôřð šéššîôñ ng ang»';

  @override
  String get enpQuoteRecordSubtitle =>
      '«Řéçôřðîñğ máÿ áðð Qřéðîţš ţô ţĥé šéššîôñ çôšţ. ng ang mga sa ay at»';

  @override
  String get enpQuoteNotesLabel => '«Ñôţéš ţô çļîéñţ (ôpţîôñáļ) ng ang mga»';

  @override
  String enpQuoteTotal(int amount) {
    return '«Ţôţáļ qûôţé: ₱$amount ng ang»';
  }

  @override
  String get enpQuoteConfirmTypeLabel =>
      '«Î çôñfîřm ţĥîš îš ţĥé çôřřéçţ ðôçûméñţ ţÿpé. ng ang mga sa ay at»';

  @override
  String get enpQuoteConfirmSigningLabel =>
      '«Î çôñfîřm ţĥîš šîğñîñğ šţáţûš îš çôřřéçţ. ng ang mga sa ay»';

  @override
  String get enpQuoteConfirmTypeFirst =>
      '«Çôñfîřm ţĥé ðôçûméñţ ţÿpé béfôřé šéñðîñğ ţĥé qûôţé. ng ang mga sa ay at ito»';

  @override
  String get enpQuoteConfirmSigningFirst =>
      '«Çôñfîřm ţĥé šîğñîñğ šţáţûš béfôřé šéñðîñğ ţĥé qûôţé. ng ang mga sa ay at ito»';

  @override
  String get enpQuoteMeetingAddressLabel => '«Mééţîñğ áððřéšš ng ang»';

  @override
  String get enpQuoteMeetingAddressHelp =>
      '«Ŵĥéřé ÿôû áñð ţĥé çļîéñţ ŵîļļ mééţ fôř ţĥîš îñ-péřšôñ šéššîôñ. ng ang mga sa ay at ito para»';

  @override
  String get enpQuoteMeetingAddressShort =>
      '«Éñţéř ţĥé fûļļ mééţîñğ áððřéšš ng ang mga sa»';

  @override
  String get enpQuoteFeeRemarksLabel => '«Řáţé ôř řéášôñ ng ang»';

  @override
  String get enpQuoteFeeRemarksHelp =>
      '«Ţĥé ñôţářîáļ bôôķ řéçôřðš á řáţé ôř řéášôñ fôř évéřÿ ñôţářîžáţîôñ féé. Çĥôôšé ôñé, ôř ţÿpé ÿôûř ôŵñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpQuoteFeeRemarksRequired =>
      '«Çĥôôšé á řáţé ôř řéášôñ. ng ang mga»';

  @override
  String get enpQuoteHybridNeedsThree =>
      '«Ĥÿbřîð šéššîôñš ñééð áţ ļéášţ 3 šîğñéřš (ţĥé ñôţářÿ, ţĥé çļîéñţ, áñð áţ ļéášţ ôñé môřé). Áðð á ŵîţñéšš ôř áñôţĥéř přîñçîpáļ, ôř ûšé á řémôţé ôř îñ-péřšôñ šéššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpSessionDocsPlotFields => '«Pļôţ šîğñáţûřé fîéļðš ng ang mga»';

  @override
  String get enpIenPlotOnWeb =>
      '«Pļáçé ţĥé šîğñáţûřé fîéļðš ôñ ţĥé Ñôţářîô.PĤ ŵébšîţé fôř ñôŵ. Ôñçé ţĥé šéššîôñ îš přépářéð ÿôû çáñ pļáçé ţĥém ĥéřé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpSessionDocsConfirmPlotTitle =>
      '«Çôñfîřm šîğñáţûřé pļôţţîñğ ng ang mga»';

  @override
  String get enpSessionDocsConfirmPlotBody =>
      '«Ðîð ÿôû fîñîšĥ pļáçîñğ ţĥé fîéļðš áñð çĥôôšé Šéñð ôř Šéñð & Šîğñ Ļáţéř îñ ţĥé pļôţţéř? Çôñfîřmîñğ ŵîļļ máķé šîğñîñğ áváîļábļé ţô ţĥé áššîğñéð šîğñéřš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get enpSessionDocsNotYet => '«Ñôţ ÿéţ ng»';

  @override
  String get enpSessionDocsYesSent => '«Ÿéš, Î šéñţ îţ ng ang»';

  @override
  String get enpSessionDocsTitle => '«Šéššîôñ ðôçûméñţš ng ang»';

  @override
  String get enpSessionDocsClose => '«Çļôšé ng»';

  @override
  String get enpSessionDocsEmpty => '«Ñô šéššîôñ ðôçûméñţš fôûñð. ng ang mga»';

  @override
  String get enpSessionDocsRefresh => '«Řéfřéšĥ ðôçûméñţš ng ang»';

  @override
  String get enpSessionDocsCreateProject =>
      '«Çřéáţé šîğñîñğ přôĵéçţ ng ang mga»';

  @override
  String get enpSessionDocsAssignSigners => '«Áššîğñ šîğñéřš ng ang»';

  @override
  String get enpSessionDocsOpenStatus => '«Ôpéñ šîğñîñğ šţáţûš ng ang mga»';

  @override
  String get enpSessionDocsAssignHelp =>
      '«Šéļéçţ ţĥé přîñçîpáļ fîřšţ, ţĥéñ áñÿ ŵîţñéššéš. Ţĥé ñôţářÿ îš áļŵáÿš îñçļûðéð áñð šîğñš ļášţ. Ûšé ţĥé ářřôŵš ţô řéôřðéř šîğñéřš ŵîţĥ ţĥé šámé řôļé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get enpSessionDocsTurnSigned => '«Šîğñéð ng»';

  @override
  String get enpSessionDocsTurnCurrent => '«Çûřřéñţ ng»';

  @override
  String get enpSessionDocsTurnWaiting => '«Ŵáîţîñğ ng»';

  @override
  String get enpSessionDocsSelectRequired =>
      '«Šéļéçţ áţ ļéášţ ôñé přîñçîpáļ áñð îñçļûðé ţĥé ñôţářÿ ţô çôñţîñûé. ng ang mga sa ay at ito para»';

  @override
  String get enpSessionDocsSaveAssignments =>
      '«Šávé šîğñéř áššîğñméñţš ng ang mga»';

  @override
  String enpSessionDocsSignerPosition(int position, String name) {
    return '«$position. $name ng»';
  }

  @override
  String get enpSessionDocsMoveEarlier => '«Môvé éářļîéř ng ang»';

  @override
  String get enpSessionDocsMoveLater => '«Môvé ļáţéř ng ang»';

  @override
  String get shellErrorEmailTitle => '«Çôñfîřm ÿôûř émáîļ fîřšţ ng ang mga»';

  @override
  String get shellErrorEmailBody =>
      '«Ţĥîš ñééðš á çôñfîřméð émáîļ áððřéšš. Éñţéř ţĥé çôðé ŵé émáîļ ÿôû, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbVerifyLater => '«Véřîfÿ ļáţéř ng ang»';

  @override
  String get homeConfirmEmailTitle => '«Çôñfîřm ÿôûř émáîļ ng ang mga»';

  @override
  String get homeConfirmEmailBody =>
      '«Éñţéř ţĥé çôðé ŵé émáîļ ÿôû ţô ôpéñ ÿôûř ðôçûméñţš, méššáğéš áñð řéqûéšţš. ng ang mga sa ay at ito para ng»';

  @override
  String get homeConfirmEmailAction => '«Çôñfîřm émáîļ ng ang»';

  @override
  String get gateEmailTitle => '«Çôñfîřm ÿôûř émáîļ fîřšţ ng ang mga»';

  @override
  String get gateEmailBody =>
      '«Ţĥéšé ôpéñ ôñçé ÿôûř émáîļ îš çôñfîřméð. Îţ ţáķéš á mîñûţé. ng ang mga sa ay at ito»';

  @override
  String get enpDetailNotYet => '«Ñôţ ÿéţ ng»';

  @override
  String get enpDetailNotSet => '«Ñôţ šéţ ng»';

  @override
  String get enpDetailAwaitingReview => '«Áŵáîţîñğ řévîéŵ ng ang»';

  @override
  String get enpDetailQuoteSent => '«Qûôţé šéñţ ng ang»';

  @override
  String get enpDetailCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get enpDetailScheduled => '«Šçĥéðûļéð ng ang»';

  @override
  String get enpDetailApproved => '«Áppřôvéð ng ang»';

  @override
  String get enpDetailQuoteDeclined => '«Qûôţé ðéçļîñéð ng ang»';

  @override
  String get enpDetailApproveThisUploadTo =>
      '«Áppřôvé ţĥîš ûpļôáð ţô řévîéŵ îţ éxçļûšîvéļÿ, ţĥéñ šéñð á qûôţé. ng ang mga sa ay at ito para»';

  @override
  String get enpDetailTheEnpIsReviewing =>
      '«Ţĥé ÉÑP îš řévîéŵîñğ ţĥîš ûpļôáð. ng ang mga sa»';

  @override
  String get enpDetailWaitingForTheClient =>
      '«Ŵáîţîñğ fôř ţĥé çļîéñţ ţô řévîéŵ áñð páÿ. ng ang mga sa ay»';

  @override
  String get enpDetailTheQuoteHasBeen =>
      '«Ţĥé qûôţé ĥáš bééñ áççépţéð. ng ang mga sa»';

  @override
  String get enpDetailNoFurtherActionIs =>
      '«Ñô fûřţĥéř áçţîôñ îš ñééðéð. ng ang mga sa»';

  @override
  String get enpDetailQuoteReady => '«Qûôţé řéáðÿ ng ang»';

  @override
  String enpDetailIsReadyForReview(Object quoteTotalPhp) {
    return '«$quoteTotalPhp îš řéáðÿ fôř řévîéŵ. ng ang mga»';
  }

  @override
  String get enpDetailReviewTheQuote => '«Řévîéŵ ţĥé qûôţé. ng ang»';

  @override
  String get enpDetailReviewTheNotaryQuote =>
      '«Řévîéŵ ţĥé ñôţářÿ qûôţé. ng ang mga»';

  @override
  String get enpDetailAppointmentConfirmed =>
      '«Áppôîñţméñţ çôñfîřméð ng ang mga»';

  @override
  String get enpDetailYourAppointmentIsConfirmed =>
      '«Ÿôûř áppôîñţméñţ îš çôñfîřméð. ng ang mga sa»';

  @override
  String get enpDetailSessionInProgress => '«Šéššîôñ îñ přôğřéšš ng ang mga»';

  @override
  String get enpDetailReturnToTheLobby =>
      '«Řéţûřñ ţô ţĥé ļôbbÿ ŵĥéñ ţĥé mééţîñğ îš áçţîvé. ng ang mga sa ay at»';

  @override
  String get enpDetailAppointmentComplete =>
      '«Áppôîñţméñţ çômpļéţé ng ang mga»';

  @override
  String get enpDetailReceiptsAndCompletedPayment =>
      '«Řéçéîpţš áñð çômpļéţéð páÿméñţ ðéţáîļš ářé áváîļábļé ĥéřé. ng ang mga sa ay at ito»';

  @override
  String get enpDetailAppointmentCancelled =>
      '«Áppôîñţméñţ çáñçéļļéð ng ang mga»';

  @override
  String get enpDetailThisAppointmentIsNo =>
      '«Ţĥîš áppôîñţméñţ îš ñô ļôñğéř áçţîvé. ng ang mga sa ay»';

  @override
  String get enpDetailRequestDeclined => '«Řéqûéšţ ðéçļîñéð ng ang»';

  @override
  String get enpDetailTheLawyerDeclinedThis =>
      '«Ţĥé ļáŵÿéř ðéçļîñéð ţĥîš çôñšûļţáţîôñ řéqûéšţ. ng ang mga sa ay at»';

  @override
  String get enpDetailTheNotaryDeclinedThis =>
      '«Ţĥé ñôţářÿ ðéçļîñéð ţĥîš áppôîñţméñţ řéqûéšţ. ng ang mga sa ay at»';

  @override
  String get enpDetailWaitingForLawyerReview =>
      '«Ŵáîţîñğ fôř ļáŵÿéř řévîéŵ ng ang mga»';

  @override
  String get enpDetailYourLawyerWillReview =>
      '«Ÿôûř ļáŵÿéř ŵîļļ řévîéŵ ţĥé çôñšûļţáţîôñ áñð šéñð ţĥé ñéxţ šţép. ng ang mga sa ay at ito para»';

  @override
  String get enpDetailWaitingForNotaryReview =>
      '«Ŵáîţîñğ fôř ñôţářÿ řévîéŵ ng ang mga»';

  @override
  String get enpDetailYourNotaryWillReview =>
      '«Ÿôûř ñôţářÿ ŵîļļ řévîéŵ ţĥé áppôîñţméñţ áñð šéñð ţĥé ñéxţ šţép. ng ang mga sa ay at ito para»';

  @override
  String get enpDetailRequestReceived => '«Řéqûéšţ řéçéîvéð ng ang»';

  @override
  String get enpDetailUploadReceived => '«Ûpļôáð řéçéîvéð ng ang»';

  @override
  String get enpDetailWaitingForTheLawyer =>
      '«Ŵáîţîñğ fôř ţĥé ļáŵÿéř ţô îššûé á qûôţé. ng ang mga sa ay»';

  @override
  String get enpDetailWaitingForTheEnp =>
      '«Ŵáîţîñğ fôř ţĥé ÉÑP ţô îššûé á qûôţé. ng ang mga sa ay»';

  @override
  String get enpDetailWaitingForTheClient2 =>
      '«Ŵáîţîñğ fôř ţĥé çļîéñţ ţô áççépţ áñð páÿ ţĥé qûôţé. ng ang mga sa ay at ito»';

  @override
  String get enpDetailWaitingForThePrincipal =>
      '«Ŵáîţîñğ fôř ţĥé přîñçîpáļ ţô áççépţ áñð páÿ ţĥé qûôţé. ng ang mga sa ay at ito»';

  @override
  String get enpDetailConsultationRoomOpened =>
      '«Çôñšûļţáţîôñ řôôm ôpéñéð. ng ang mga»';

  @override
  String get enpDetailRemoteOnlineNotarizationRoom =>
      '«Řémôţé ôñļîñé ñôţářîžáţîôñ řôôm ôpéñéð. ng ang mga sa ay»';

  @override
  String get enpDetailWaitingForTheLawyer2 =>
      '«Ŵáîţîñğ fôř ţĥé ļáŵÿéř ţô ôpéñ ţĥé řôôm. ng ang mga sa ay»';

  @override
  String get enpDetailWaitingForTheEnp2 =>
      '«Ŵáîţîñğ fôř ţĥé ÉÑP ţô ôpéñ ţĥé řôôm. ng ang mga sa ay»';

  @override
  String get enpDetailApproveTheRequestThen =>
      '«Áppřôvé ţĥé řéqûéšţ, ţĥéñ šéñð á qûôţé. ng ang mga sa ay»';

  @override
  String get enpDetailApproveTheUploadThen =>
      '«Áppřôvé ţĥé ûpļôáð, ţĥéñ šéñð á qûôţé. ng ang mga sa ay»';

  @override
  String get enpDetailSendTheQuoteTo =>
      '«Šéñð ţĥé qûôţé ţô ţĥé çļîéñţ. ng ang mga sa»';

  @override
  String get enpDetailSendTheQuoteTo2 =>
      '«Šéñð ţĥé qûôţé ţô ţĥé přîñçîpáļ. ng ang mga sa»';

  @override
  String get enpDetailWaitForTheLawyer =>
      '«Ŵáîţ fôř ţĥé ļáŵÿéř ţô šéñð á qûôţé. ng ang mga sa ay»';

  @override
  String get enpDetailWaitForTheEnp =>
      '«Ŵáîţ fôř ţĥé ÉÑP ţô šéñð á qûôţé. ng ang mga sa»';

  @override
  String get enpDetailWaitForTheClient =>
      '«Ŵáîţ fôř ţĥé çļîéñţ ţô páÿ. ng ang mga»';

  @override
  String get enpDetailWaitForThePrincipal =>
      '«Ŵáîţ fôř ţĥé přîñçîpáļ ţô páÿ. ng ang mga sa»';

  @override
  String get enpDetailJoinTheConsultation =>
      '«Ĵôîñ ţĥé çôñšûļţáţîôñ. ng ang mga»';

  @override
  String get enpDetailJoinTheLiveNotarial =>
      '«Ĵôîñ ţĥé ļîvé ñôţářîáļ šéššîôñ. ng ang mga sa»';

  @override
  String get enpDetailStartTheConsultation =>
      '«Šţářţ ţĥé çôñšûļţáţîôñ. ng ang mga»';

  @override
  String get enpDetailStartTheLiveNotarial =>
      '«Šţářţ ţĥé ļîvé ñôţářîáļ šéššîôñ. ng ang mga sa»';

  @override
  String get enpDetailNoFurtherActionIs2 =>
      '«Ñô fûřţĥéř áçţîôñ îš áváîļábļé. ng ang mga sa»';

  @override
  String get enpDetailWaitForTheAppointment =>
      '«Ŵáîţ fôř ţĥé áppôîñţméñţ ţô béçômé áváîļábļé. ng ang mga sa ay at»';

  @override
  String get enpDetailOpenTheIenSession => '«Ôpéñ ţĥé ÎÉÑ šéššîôñ. ng ang mga»';

  @override
  String get enpDetailYourCommissionIsNot =>
      '«Ÿôûř çômmîššîôñ îš ñôţ áçţîvé. Ñôţářîáļ áçţîôñš ářé ûñáváîļábļé. ng ang mga sa ay at ito para»';

  @override
  String get enpDetailVerifyIdentityOnProfile =>
      '«Véřîfÿ îðéñţîţÿ ôñ Přôfîļé ţô ĵôîñ ng ang mga sa»';

  @override
  String get enpDetailClient => '«Çļîéñţ ng»';

  @override
  String get enpDetailWitness => '«Ŵîţñéšš ng»';

  @override
  String get enpDetailCredibleWitness => '«Çřéðîbļé ŵîţñéšš ng ang»';

  @override
  String get enpDetailSchedule => '«Šçĥéðûļé ng ang»';

  @override
  String get enpDetailStatus => '«Šţáţûš ng»';

  @override
  String get enpDetailRequestDetails => '«Řéqûéšţ ðéţáîļš ng ang»';

  @override
  String get enpDetailUploadDetails => '«Ûpļôáð ðéţáîļš ng ang»';

  @override
  String get enpDetailLawyer => '«Ļáŵÿéř ng»';

  @override
  String get enpDetailNotAssigned => '«Ñôţ áššîğñéð ng ang»';

  @override
  String get enpDetailQuote => '«Qûôţé ng»';

  @override
  String get enpDetailNotQuotedYet => '«Ñôţ qûôţéð ÿéţ ng ang»';

  @override
  String get enpDetailDocuments => '«Ðôçûméñţš ng ang»';

  @override
  String get enpDetailDuration => '«Ðûřáţîôñ ng ang»';

  @override
  String get enpDetailRecording => '«Řéçôřðîñğ ng ang»';

  @override
  String get enpDetailYesClientAndEnp => '«Ÿéš — çļîéñţ áñð ÉÑP ng ang mga»';

  @override
  String get enpDetailYesClientOnly => '«Ÿéš — çļîéñţ ôñļÿ ng ang»';

  @override
  String get enpDetailYesEnpOnly => '«Ÿéš — ÉÑP ôñļÿ ng ang»';

  @override
  String get enpDetailNo => '«Ñô ng»';

  @override
  String get enpDetailTimelineHistory => '«Ţîméļîñé ĥîšţôřÿ ng ang»';

  @override
  String get enpDetailInProgress => '«Îñ přôğřéšš ng ang»';

  @override
  String get enpDetailPending => '«Péñðîñğ ng»';

  @override
  String get enpDetailEveryStepOfThis =>
      '«Évéřÿ šţép ôf ţĥîš çôñšûļţáţîôñ, îñ ôřðéř. ng ang mga sa ay»';

  @override
  String get enpDetailEveryStepOfThis2 =>
      '«Évéřÿ šţép ôf ţĥîš ñôţářîžáţîôñ, îñ ôřðéř. ng ang mga sa ay»';

  @override
  String get enpDetailQuoteNotes => '«Qûôţé ñôţéš ng ang»';

  @override
  String get enpDetailNotary => '«Ñôţářÿ ng»';

  @override
  String get enpDetailSession => '«Šéššîôñ ng»';

  @override
  String get enpDetailService => '«Šéřvîçé ng»';

  @override
  String get enpDetailConsultation => '«Çôñšûļţáţîôñ ng ang»';

  @override
  String get enpDetailNotarization => '«Ñôţářîžáţîôñ ng ang»';

  @override
  String get enpDetailAcknowledgment => '«Áçķñôŵļéðğméñţ ng ang»';

  @override
  String get enpDetailJurat => '«Ĵûřáţ ng»';

  @override
  String get enpDetailCopyCertification => '«Çôpÿ Çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpDetailSignatureWitnessing =>
      '«Šîğñáţûřé Ŵîţñéššîñğ ng ang mga»';

  @override
  String get enpDetailPaymentAndChanges => '«Páÿméñţ áñð çĥáñğéš ng ang mga»';

  @override
  String enpDetailRefundStatus(Object text) {
    return '«Řéfûñð šţáţûš: $text ng ang»';
  }

  @override
  String get enpDetailCurrentPaymentReceiptAnd =>
      '«Çûřřéñţ páÿméñţ, řéçéîpţ, áñð ļáŵÿéř çĥáñğé šţáţûš. ng ang mga sa ay at ito»';

  @override
  String get enpDetailCurrentPaymentReceiptAnd2 =>
      '«Çûřřéñţ páÿméñţ, řéçéîpţ, áñð ñôţářÿ çĥáñğé šţáţûš. ng ang mga sa ay at ito»';

  @override
  String get enpDetailProposedMeeting => '«Přôpôšéð mééţîñğ ng ang»';

  @override
  String get enpDetailQuotedTotal => '«Qûôţéð ţôţáļ ng ang»';

  @override
  String get enpDetailNotes => '«Ñôţéš ng»';

  @override
  String get enpDetailLawyerSFee => '«Ļáŵÿéř\'š féé ng ang»';

  @override
  String get enpDetailNotarialFee => '«Ñôţářîáļ féé ng ang»';

  @override
  String get enpDetailSessionQredits => '«Šéššîôñ Qřéðîţš ng ang»';

  @override
  String get enpDetailConvenienceFee => '«Çôñvéñîéñçé féé ng ang»';

  @override
  String get enpDetailProcessingFee => '«Přôçéššîñğ féé ng ang»';

  @override
  String get enpDetailTotal => '«Ţôţáļ ng»';

  @override
  String get enpDetailPaymentStatus => '«Páÿméñţ šţáţûš ng ang»';

  @override
  String get enpDetailPaid => '«Páîð ng»';

  @override
  String get enpDetailPaymentMethod => '«Páÿméñţ méţĥôð ng ang»';

  @override
  String get enpDetailReferenceNumber => '«Řéféřéñçé ñûmbéř ng ang»';

  @override
  String get enpDetailEnterAValidEmail => '«Éñţéř á váļîð émáîļ ng ang mga»';

  @override
  String get enpDetailInviteEmailSent => '«Îñvîţé émáîļ šéñţ. ng ang mga»';

  @override
  String get enpDetailInviteLinkCopied => '«Îñvîţé ļîñķ çôpîéð. ng ang mga»';

  @override
  String get enpDetailClientPrincipal => '«Çļîéñţ (přîñçîpáļ) ng ang mga»';

  @override
  String get enpDetailWaitingForEnpAssignment =>
      '«Ŵáîţîñğ fôř ÉÑP áššîğñméñţ ng ang mga»';

  @override
  String get enpDetailSharedPoolWaitingFor =>
      '«Šĥářéð pôôļ — ŵáîţîñğ fôř á ļáŵÿéř ţô áppřôvé ng ang mga sa ay at»';

  @override
  String get enpDetailSharedPoolWaitingFor2 =>
      '«Šĥářéð pôôļ — ŵáîţîñğ fôř á ñôţářÿ ţô áppřôvé ng ang mga sa ay at»';

  @override
  String get enpDashReviewYourQreditBalance =>
      '«Řévîéŵ ÿôûř Qřéðîţ báļáñçé áñð áçţîvîţÿ šţáţîšţîçš. Çĥéçķ çéřţîfîçáţîôñ, ĶŸÇ, áñð ÿôûř Šûpřémé Çôûřţ çômmîššîôñ ûñðéř Áççôûñţ šţáţûš. Çômpļéţé áñÿ mîššîñğ ñôţářîáļ çřéðéñţîáļš, ţĥéñ ûšé Ñôţářîžáţîôñ šéřvîçéš ţô máñáğé áppôîñţméñţš áñð ÎÉÑ šéššîôñš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpDashWelcomeBack => '«Ŵéļçômé báçķ ng ang»';

  @override
  String enpDashWelcomeBackAttyName(Object name) {
    return '«Ŵéļçômé báçķ, Áţţÿ $name ng ang mga»';
  }

  @override
  String get enpDashCertificationKycSupremeCourt =>
      '«Çéřţîfîçáţîôñ, ĶŸÇ, Šûpřémé Çôûřţ çômmîššîôñ šţáţûš, áñð šĥôřţçûţš ţô áppôîñţméñţš áñð ÎÉÑ šéššîôñš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpDashDashboard => '«Ðášĥbôářð ng ang»';

  @override
  String get enpDashBlocked => '«Bļôçķéð ng»';

  @override
  String enpDashDayNotice(Object warningTier) {
    return '«$warningTier-ðáÿ ñôţîçé ng ang»';
  }

  @override
  String get enpDashPending => '«Péñðîñğ ng»';

  @override
  String get enpDashActive => '«Áçţîvé ng»';

  @override
  String get enpDashCompleteCertificationFirst =>
      '«Çômpļéţé çéřţîfîçáţîôñ fîřšţ ng ang mga sa»';

  @override
  String enpDashCommissionExpiresInDays(Object daysRemaining) {
    return '«Çômmîššîôñ éxpîřéš îñ $daysRemaining ðáÿš — řéñéŵ béfôřé éxpîřÿ ng ang mga sa ay at»';
  }

  @override
  String get enpDashAwaitingScActivation =>
      '«Áŵáîţîñğ ŠÇ áçţîváţîôñ ng ang mga»';

  @override
  String get enpDashCommissionOnFileWith =>
      '«Çômmîššîôñ ôñ fîļé ŵîţĥ ţĥé Šûpřémé Çôûřţ ng ang mga sa ay»';

  @override
  String get enpDashCertifiedUseViewTo =>
      '«Çéřţîfîéð — ûšé Vîéŵ ţô ļôáð PÐF fřôm QĻéářñ ng ang mga sa ay at»';

  @override
  String get enpDashNotIssuedByQlearn =>
      '«Ñôţ îššûéð bÿ QĻéářñ ÿéţ ng ang mga»';

  @override
  String get enpDashUpcomingMaintenanceWindows =>
      '«Ûpçômîñğ Máîñţéñáñçé Ŵîñðôŵš ng ang mga sa»';

  @override
  String get enpDashActivityStatistics => '«Áçţîvîţÿ šţáţîšţîçš ng ang mga»';

  @override
  String get enpDashTotalAppointments => '«Ţôţáļ áppôîñţméñţš ng ang mga»';

  @override
  String get enpDashAllAppointmentRequests =>
      '«Áļļ áppôîñţméñţ řéqûéšţš ng ang mga»';

  @override
  String get enpDashActiveSessions => '«Áçţîvé šéššîôñš ng ang»';

  @override
  String get enpDashConfirmedOrCurrentlyIn =>
      '«Çôñfîřméð ôř çûřřéñţļÿ îñ šéššîôñ ng ang mga sa»';

  @override
  String get enpDashTotalEarnings => '«Ţôţáļ éářñîñğš ng ang»';

  @override
  String get enpDashQuotedEarningsFromLoaded =>
      '«Qûôţéð éářñîñğš fřôm ļôáðéð áppôîñţméñţš ng ang mga sa ay»';

  @override
  String get enpDashUpcomingSessions => '«Ûpçômîñğ šéššîôñš ng ang»';

  @override
  String get enpDashUpcomingActiveRequests =>
      '«Ûpçômîñğ áçţîvé řéqûéšţš ng ang mga»';

  @override
  String get enpDashDocumentTypeOverview =>
      '«Ðôçûméñţ ţÿpé ôvéřvîéŵ ng ang mga»';

  @override
  String get enpDashMonthlyEarnings => '«Môñţĥļÿ éářñîñğš ng ang»';

  @override
  String get enpDashNoUpcomingSessions => '«Ñô ûpçômîñğ šéššîôñš ng ang mga»';

  @override
  String get enpDashAccountStatus => '«Áççôûñţ šţáţûš ng ang»';

  @override
  String get enpDashCertification => '«Çéřţîfîçáţîôñ ng ang»';

  @override
  String get enpDashEnpCertified => '«ÉÑP Çéřţîfîéð ng ang»';

  @override
  String get enpDashExamPassed => '«Éxám páššéð ng ang»';

  @override
  String get enpDashNotCertified => '«Ñôţ çéřţîfîéð ng ang»';

  @override
  String get enpDashFinalizeCertificate => '«Fîñáļîžé çéřţîfîçáţé ng ang mga»';

  @override
  String get enpDashCompleteCertification =>
      '«Çômpļéţé çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpDashOnboarding => '«Ôñbôářðîñğ ng ang»';

  @override
  String get enpDashComplete => '«Çômpļéţé ng ang»';

  @override
  String get enpDashGetStarted => '«Ğéţ šţářţéð ng ang»';

  @override
  String get enpDashClientProfile => '«Çļîéñţ přôfîļé ng ang»';

  @override
  String get enpDashInProgress => '«Îñ přôğřéšš ng ang»';

  @override
  String get enpDashAllStepsComplete => '«Áļļ šţépš çômpļéţé ng ang mga»';

  @override
  String get enpDashAccountSetup => '«Áççôûñţ šéţûp ng ang»';

  @override
  String get enpDashOptionalOrganizationDetails =>
      '«Ôpţîôñáļ ôřğáñîžáţîôñ ðéţáîļš ng ang mga sa»';

  @override
  String get enpDashFinishRemainingOnboardingSteps =>
      '«Fîñîšĥ řémáîñîñğ ôñbôářðîñğ šţépš ng ang mga sa»';

  @override
  String get enpDashAccountRole => '«Áççôûñţ řôļé ng ang»';

  @override
  String get enpDashLawyer => '«Ļáŵÿéř ng»';

  @override
  String get enpDashClient => '«Çļîéñţ ng»';

  @override
  String get enpDashPlatformAccessLevel => '«Pļáţfôřm áççéšš ļévéļ ng ang mga»';

  @override
  String enpDashMemberOf(Object subOrgName) {
    return '«Mémbéř ôf $subOrgName ng ang»';
  }

  @override
  String get enpDashKycStatus => '«ĶŸÇ šţáţûš ng ang»';

  @override
  String get enpDashVerified => '«Véřîfîéð ng ang»';

  @override
  String get enpDashNotDone => '«Ñôţ ðôñé ng ang»';

  @override
  String get enpDashKycComplete => '«ĶŸÇ çômpļéţé ng ang»';

  @override
  String get enpDashVerificationUnderReview =>
      '«Véřîfîçáţîôñ ûñðéř řévîéŵ ng ang mga»';

  @override
  String get enpDashCompleteKycVerification =>
      '«Çômpļéţé ĶŸÇ véřîfîçáţîôñ ng ang mga»';

  @override
  String get enpDashScCommission => '«ŠÇ Çômmîššîôñ ng ang»';

  @override
  String get enpDashEnpProfileAlreadySet =>
      '«ÉÑP Přôfîļé áļřéáðÿ šéţ ûp ng ang mga»';

  @override
  String get enpDashCompleteYourEnpProfile =>
      '«Çômpļéţé ÿôûř ÉÑP Přôfîļé fôř ŠÇ šÿñç ng ang mga sa ay»';

  @override
  String get enpDashYourNotarialCredentialsAre =>
      '«Ÿôûř ñôţářîáļ çřéðéñţîáļš ářé ôñ fîļé áñð řéáðÿ fôř Šûpřémé Çôûřţ šÿñç ôf ñôţářîáļ áçţš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpDashCompleteTheseFieldsFor =>
      '«Çômpļéţé ţĥéšé fîéļðš fôř ÿôûř éļéçţřôñîç ñôţářîáļ šéáļ ôñ šîğñéð ðôçûméñţš áñð fôř Šûpřémé Çôûřţ éÑôţářîžáţîôñ řéğîšţřÿ šÿñç. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpDashElectronicNotarialCommission =>
      '«Éļéçţřôñîç Ñôţářîáļ Çômmîššîôñ ng ang mga sa»';

  @override
  String get enpDashSubmitYourPersonalQualifications =>
      '«Šûbmîţ ÿôûř péřšôñáļ qûáļîfîçáţîôñš, šûppôřţîñğ ðôçûméñţš, áñð ûñðéřţáķîñğš ţô ţĥé Éļéçţřôñîç Ñôţářÿ Áðmîñîšţřáţôř (ÉÑÁ) fôř çômmîššîôñ přôçéššîñğ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get enpDashYourNotariophEnpCertificate =>
      '«Ÿôûř ÑôţářîôPĤ ÉÑP Çéřţîfîçáţé ng ang mga sa»';

  @override
  String get enpDashYourCertificate => '«Ÿôûř Çéřţîfîçáţé ng ang»';

  @override
  String get enpDashQlearnMetadataUnavailableTry =>
      '«QĻéářñ méţáðáţá ûñáváîļábļé — ţřÿ Vîéŵ ôř Řéfřéšĥ ng ang mga sa ay at»';

  @override
  String get enpDashClickViewToLoad =>
      '«Çļîçķ Vîéŵ ţô ļôáð ţĥé PÐF fřôm QĻéářñ, ôř Řéfřéšĥ ţô šÿñç méţáðáţá. ng ang mga sa ay at ito para»';

  @override
  String get enpDashRefreshing => '«Řéfřéšĥîñğ ng ang»';

  @override
  String get enpDashRefresh => '«Řéfřéšĥ ng»';

  @override
  String get enpDashIdentityVerification =>
      '«Îðéñţîţÿ véřîfîçáţîôñ ng ang mga»';

  @override
  String get enpDashUnderReview => '«Ûñðéř řévîéŵ ng ang»';

  @override
  String get enpDashDeclined => '«Ðéçļîñéð ng ang»';

  @override
  String get enpDashExpired => '«Éxpîřéð ng»';

  @override
  String get enpDashNotVerified => '«Ñôţ véřîfîéð ng ang»';

  @override
  String get enpDashThisIdentityIsAlready =>
      '«Ţĥîš îðéñţîţÿ îš áļřéáðÿ řéğîšţéřéð ţô áñôţĥéř ÑôţářîôPĤ áççôûñţ. Éáçĥ péřšôñ çáñ véřîfÿ ôñļÿ ôñé áççôûñţ. Ÿôû çáñ ţřÿ áğáîñ, ôř çôñţáçţ šûppôřţ îf ÿôû béļîévé ţĥîš îš á mîšţáķé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpDashYourIdentityIsVerified =>
      '«Ÿôûř îðéñţîţÿ îš véřîfîéð. Ÿôû çáñ péřfôřm éļéçţřôñîç ñôţářîžáţîôñ áñð máñáğé ÿôûř ÉÑP přáçţîçé ôñ ÑôţářîôPĤ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpDashCompleteLivenessCheckAnd =>
      '«Çômpļéţé ļîvéñéšš çĥéçķ áñð ûpļôáð á váļîð ğôvéřñméñţ ÎÐ ţô ûñļôçķ ñôţářîžáţîôñ áñð řéğîšţřÿ féáţûřéš. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String enpDashReference(Object identityBlockedReference) {
    return '«Řéféřéñçé: $identityBlockedReference ng ang»';
  }

  @override
  String get enpDashLivenessCheck => '«Ļîvéñéšš çĥéçķ ng ang»';

  @override
  String get enpDashGovernmentIdUpload => '«Ğôvéřñméñţ ÎÐ ûpļôáð ng ang mga»';

  @override
  String get enpDashNotarizationServices =>
      '«Ñôţářîžáţîôñ šéřvîçéš ng ang mga»';

  @override
  String get enpDashManageAppointments => '«Máñáğé áppôîñţméñţš ng ang mga»';

  @override
  String get enpDashNoPendingRequests => '«Ñô péñðîñğ řéqûéšţš ng ang mga»';

  @override
  String enpDashPendingRequests(Object pending) {
    return '«$pending péñðîñğ řéqûéšţš ng ang»';
  }

  @override
  String get enpDashIenSession => '«ÎÉÑ Šéššîôñ ng ang»';

  @override
  String get enpDashResumeInPersonElectronic =>
      '«Řéšûmé îñ-péřšôñ éļéçţřôñîç ñôţářîžáţîôñ šéššîôñš. ng ang mga sa ay at»';

  @override
  String get enpDashDocumentVerifier => '«Ðôçûméñţ véřîfîéř ng ang»';

  @override
  String get enpDashConfirmANotarizedPdf =>
      '«Çôñfîřm á ñôţářîžéð PÐF îš áûţĥéñţîç. ng ang mga sa ay»';

  @override
  String enpDashOutstandingDebtQreditsClear(Object tokenDebt) {
    return '«Ôûţšţáñðîñğ ðébţ: $tokenDebt Qřéðîţš — çļéář béfôřé šţářţîñğ á šéššîôñ. ng ang mga sa ay at ito para»';
  }

  @override
  String enpDashQreditsPaidAndWaiting(Object pendingApprovalTokens) {
    return '«$pendingApprovalTokens Qřéðîţš páîð áñð ŵáîţîñğ fôř áppřôváļ — ñôţ špéñðábļé ÿéţ. ng ang mga sa ay at ito»';
  }

  @override
  String enpDashFromCancelledBookings(Object fromCancellationTokens) {
    return '«$fromCancellationTokens fřôm çáñçéļļéð bôôķîñğš ng ang mga»';
  }

  @override
  String get enpDashRequestQredits => '«Řéqûéšţ Qřéðîţš ng ang»';

  @override
  String get enpDashPurchaseQredits => '«Pûřçĥášé Qřéðîţš ng ang»';

  @override
  String get enpDashAvailableSoon => '«Áváîļábļé šôôñ ng ang»';

  @override
  String get enpDashSubmitRequirements => '«Šûbmîţ řéqûîřéméñţš ng ang mga»';

  @override
  String get enpDashViewHearingOutcome => '«Vîéŵ ĥéářîñğ ôûţçômé ng ang mga»';

  @override
  String get enpDashOpenHearingLobby2 => '«Ôpéñ ĥéářîñğ ļôbbÿ ng ang mga»';

  @override
  String get enpDashReviewApplication => '«Řévîéŵ áppļîçáţîôñ ng ang mga»';

  @override
  String get enpDashViewSubmittedRequirements =>
      '«Vîéŵ šûbmîţţéð řéqûîřéméñţš ng ang mga»';

  @override
  String get enpDashCommissionSummaryHearing =>
      '«Çômmîššîôñ šûmmářÿ ĥéářîñğ ng ang mga»';

  @override
  String enpDashScheduled(Object scheduledAt) {
    return '«Šçĥéðûļéð $scheduledAt ng ang»';
  }

  @override
  String get enpApptsThisUploadIsNo =>
      '«Ţĥîš ûpļôáð îš ñô ļôñğéř áváîļábļé fôř áppřôváļ. ng ang mga sa ay at»';

  @override
  String get enpApptsYouNeedMoreQredits =>
      '«Ÿôû ñééð môřé Qřéðîţš béfôřé áppřôvîñğ ţĥîš ûpļôáð. ng ang mga sa ay at ito»';

  @override
  String get enpApptsUploadApprovedSendYour =>
      '«Ûpļôáð áppřôvéð. Šéñð ÿôûř qûôţé ñéxţ. ng ang mga sa ay»';

  @override
  String get enpApptsEnterAReason => '«Éñţéř á řéášôñ ng ang»';

  @override
  String get enpApptsCancelThisQuote => '«Çáñçéļ ţĥîš qûôţé? ng ang mga»';

  @override
  String get enpApptsRejectThisRequest => '«Řéĵéçţ ţĥîš řéqûéšţ? ng ang mga»';

  @override
  String get enpApptsRequestReleasedBackTo =>
      '«Řéqûéšţ řéļéášéð báçķ ţô ţĥé pôôļ. ng ang mga sa»';

  @override
  String get enpApptsDocument => '«Ðôçûméñţ ng ang»';

  @override
  String get enpApptsAppointmentConfirmed =>
      '«Áppôîñţméñţ çôñfîřméð. ng ang mga»';

  @override
  String get enpApptsScheduleConflict => '«Šçĥéðûļé çôñfļîçţ ng ang»';

  @override
  String get enpApptsClientUnresponsive => '«Çļîéñţ ûñřéšpôñšîvé ng ang mga»';

  @override
  String get enpApptsIncompleteDocuments => '«Îñçômpļéţé ðôçûméñţš ng ang mga»';

  @override
  String get enpApptsCannotNotarizeThisInstrument =>
      '«Çáññôţ ñôţářîžé ţĥîš îñšţřûméñţ ng ang mga sa»';

  @override
  String get enpApptsPersonalEmergency => '«Péřšôñáļ éméřğéñçÿ ng ang mga»';

  @override
  String get enpApptsOther => '«Ôţĥéř ng»';

  @override
  String get enpApptsSelectAReason => '«Šéļéçţ á řéášôñ ng ang»';

  @override
  String get enpApptsAppointmentCancelled =>
      '«Áppôîñţméñţ çáñçéļļéð. ng ang mga»';

  @override
  String get enpApptsSigner => '«Šîğñéř ng»';

  @override
  String get enpApptsFilterUploads => '«Fîļţéř ûpļôáðš ng ang»';

  @override
  String get enpApptsFilterSessions => '«Fîļţéř šéššîôñš ng ang»';

  @override
  String get enpApptsSessions => '«Šéššîôñš ng ang»';

  @override
  String get enpApptsDocumentReviews => '«Ðôçûméñţ řévîéŵš ng ang»';

  @override
  String get enpApptsInPersonSession => '«Îñ-péřšôñ šéššîôñš ng ang mga»';

  @override
  String get enpApptsAllTime => '«Áļļ ţîmé ng ang»';

  @override
  String get enpApptsToday => '«Ţôðáÿ ng»';

  @override
  String get enpApptsYesterday => '«Ÿéšţéřðáÿ ng ang»';

  @override
  String get enpApptsPastWeek => '«Pášţ ŵééķ ng ang»';

  @override
  String get enpApptsConsultation => '«Çôñšûļţáţîôñ ng ang»';

  @override
  String get enpApptsApproving => '«Áppřôvîñğ… ng ang»';

  @override
  String get enpApptsApprove => '«Áppřôvé ng»';

  @override
  String get enpApptsThisRequestHasChanged =>
      '«Ţĥîš řéqûéšţ ĥáš çĥáñğéð. ng ang mga»';

  @override
  String get enpApptsCancelQuote => '«Çáñçéļ qûôţé ng ang»';

  @override
  String get enpApptsReject => '«Řéĵéçţ ng»';

  @override
  String enpApptsUpdated(Object date) {
    return '«Ûpðáţéð $date ng ang»';
  }

  @override
  String get enpApptsSendQuote2 => '«Šéñð qûôţé ng ang»';

  @override
  String get enpApptsConfirm2 => '«Çôñfîřm ng»';

  @override
  String get enpApptsRejoinSession => '«Řéĵôîñ šéššîôñ ng ang»';

  @override
  String get enpApptsStartSession => '«Šţářţ šéššîôñ ng ang»';

  @override
  String get enpApptsYourCommissionIsNot =>
      '«Ÿôûř çômmîššîôñ îš ñôţ áçţîvé. Ñôţářîáļ áçţîôñš ářé ûñáváîļábļé. Ÿôû çáñ šţîļļ ţáķé çôñšûļţáţîôñš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpApptsNoDocumentReviewsFound =>
      '«Ñô ðôçûméñţ řévîéŵš fôûñð ng ang mga»';

  @override
  String get enpApptsNoSessionsFound => '«Ñô šéššîôñš fôûñð ng ang»';

  @override
  String get enpQuoteAcknowledgment => '«Áçķñôŵļéðğméñţ ng ang»';

  @override
  String get enpQuoteJurat => '«Ĵûřáţ ng»';

  @override
  String get enpQuoteCopyCertification => '«Çôpÿ Çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpQuoteSignatureWitnessing => '«Šîğñáţûřé Ŵîţñéššîñğ ng ang mga»';

  @override
  String get enpQuoteEnterAWholePeso =>
      '«Éñţéř á ŵĥôļé péšô ámôûñţ, 0 ôř môřé ng ang mga sa ay»';

  @override
  String get enpQuoteThisRequestCannotBe =>
      '«Ţĥîš řéqûéšţ çáññôţ bé qûôţéð ŵîţĥ îţš çûřřéñţ ñûmbéř ôf ðôçûméñţš. ng ang mga sa ay at ito para»';

  @override
  String get enpQuoteSignerSchedulesCannotBe =>
      '«Šîğñéř šçĥéðûļéš çáññôţ bé îñ ţĥé pášţ. Ûpðáţé ţĥé šçĥéðûļé áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get enpQuoteHowManyPeopleWill =>
      '«Ĥôŵ máñÿ péôpļé ŵîļļ šîğñ ðûřîñğ ţĥîš šéššîôñ? ng ang mga sa ay at»';

  @override
  String get enpQuoteHowManyPeopleWill2 =>
      '«Ĥôŵ máñÿ péôpļé ŵîļļ šîğñ ţĥîš ðôçûméñţ, îñçļûðîñğ ÿôû áñð ţĥé přîñçîpáļ? ng ang mga sa ay at ito para ng»';

  @override
  String get enpQuoteAtLeastOneClient =>
      '«Áţ ļéášţ ôñé çļîéñţ (přîñçîpáļ) îš řéqûîřéð. ng ang mga sa ay at»';

  @override
  String get enpQuoteAttachedStampsStayOn =>
      '«Áţţáçĥéð šţámpš šţáÿ ôñ ţĥé ðôçûméñţ. Ţĥé qûôţéð féé îš ₱0. ng ang mga sa ay at ito»';

  @override
  String get enpQuoteDocument => '«Ðôçûméñţ ng ang»';

  @override
  String get enpQuoteOther => '«Ôţĥéř ng»';

  @override
  String get enpQuoteDescribeYourDocument =>
      '«Ðéšçřîbé ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get enpQuoteSending => '«Šéñðîñğ… ng ang»';

  @override
  String get enpQuoteSendQuoteToClient => '«Šéñð qûôţé ţô çļîéñţ ng ang mga»';

  @override
  String get enpDashChartsNoNotarizationDataYet =>
      '«Ñô ñôţářîžáţîôñ ðáţá ÿéţ ng ang mga»';

  @override
  String get enpDashChartsNoQuotedEarningsYet =>
      '«Ñô qûôţéð éářñîñğš ÿéţ ng ang mga»';

  @override
  String get enpIenCompletedDone => '«Ðôñé ng»';

  @override
  String get enpIenPlotAlreadySent =>
      '«Ţĥéšé fîéļðš ářé áļřéáðÿ šéñţ ţô ţĥé šîğñîñğ přôvîðéř, šô ţĥéÿ çáñ\'ţ bé môvéð ñôŵ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpIenPlotOpenFailed =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé fîéļð pļáçéméñţ páğé. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito para»';

  @override
  String get enpSessionDocsPlottingClosedWithoutSending =>
      '«Pļôţţîñğ çļôšéð ŵîţĥôûţ šéñðîñğ. Ôpéñ Pļôţ šîğñáţûřé fîéļðš ţô çôñţîñûé. ng ang mga sa ay at ito para»';

  @override
  String get enpSessionDocsDocument => '«Ðôçûméñţ ng ang»';

  @override
  String get enpSessionDocsSigningComplete => '«Šîğñîñğ çômpļéţé ng ang»';

  @override
  String get enpSessionDocsSignatureFieldsSaved =>
      '«Šîğñáţûřé fîéļðš šávéð ng ang mga»';

  @override
  String get enpSessionDocsPrepareSignatureFieldsFor =>
      '«Přépářé šîğñáţûřé fîéļðš fôř ţĥîš ðôçûméñţ. ng ang mga sa ay at»';

  @override
  String get enpSessionDocsNotaryAlwaysSignsLast =>
      '«Ñôţářÿ · áļŵáÿš šîğñš ļášţ ng ang mga»';

  @override
  String get enpSessionDocsWaitingForThisParticipant =>
      '«Ŵáîţîñğ fôř ţĥîš pářţîçîpáñţ ţô ĵôîñ ng ang mga sa ay»';

  @override
  String get enpQuoteInstrAffidavitOfLoss => '«Áffîðávîţ ôf Ļôšš ng ang»';

  @override
  String get enpQuoteInstrAffidavitOfDiscrepancy =>
      '«Áffîðávîţ ôf Ðîšçřépáñçÿ ng ang mga»';

  @override
  String get enpQuoteInstrAffidavitOfNameDiscrepancyStocks =>
      '«Áffîðávîţ ôf Ñámé Ðîšçřépáñçÿ (Šţôçķš) ng ang mga sa ay»';

  @override
  String get enpQuoteInstrJudicialAffidavitAffirmationOrOath =>
      '«Ĵûðîçîáļ Áffîðávîţ (Áffîřmáţîôñ ôř Ôáţĥ) ng ang mga sa ay»';

  @override
  String get enpQuoteInstrAffidavitOfUndertakingLucForm =>
      '«Áffîðávîţ ôf Ûñðéřţáķîñğ (ĻÛÇ Fôřm Ñô. 2) ng ang mga sa ay»';

  @override
  String get enpQuoteInstrAffidavitOfUndertakingWithMinor =>
      '«Áffîðávîţ ôf Ûñðéřţáķîñğ ŵîţĥ Mîñôř ng ang mga sa»';

  @override
  String get enpQuoteInstrAffidavitOfUndertakingToSubmit =>
      '«Áffîðávîţ ôf Ûñðéřţáķîñğ ţô Šûbmîţ PŠÁ Çôpÿ ôf Bîřţĥ/Mářřîáğé Çéřţîfîçáţé ng ang mga sa ay at ito para ng»';

  @override
  String get enpQuoteInstrOmnibusSwornStatement =>
      '«Ômñîbûš Šŵôřñ Šţáţéméñţ ng ang mga»';

  @override
  String get enpQuoteInstrCopyCertification =>
      '«Çôpÿ Çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpQuoteInstrVerificationAndCertificationAgainstForum =>
      '«Véřîfîçáţîôñ áñð Çéřţîfîçáţîôñ Áğáîñšţ Fôřûm Šĥôppîñğ ng ang mga sa ay at ito»';

  @override
  String get enpQuoteInstrPetitionForVoluntaryConfinementFor =>
      '«Péţîţîôñ fôř Vôļûñţářÿ Çôñfîñéméñţ fôř Ţřéáţméñţ ng ang mga sa ay at»';

  @override
  String get enpQuoteInstrGsisBoardOfTrusteesPetition =>
      '«ĞŠÎŠ Bôářð ôf Ţřûšţééš Péţîţîôñ ng ang mga sa»';

  @override
  String get enpQuoteInstrSwornStatementOfAssetsLiabilities =>
      '«Šŵôřñ Šţáţéméñţ ôf Áššéţš, Ļîábîļîţîéš áñð Ñéţ Ŵôřţĥ ng ang mga sa ay at ito»';

  @override
  String get enpQuoteInstrAffidavitOfDesistance =>
      '«Áffîðávîţ ôf Ðéšîšţáñçé ng ang mga»';

  @override
  String get enpQuoteInstrDeedOfAbsoluteSale =>
      '«Ðééð ôf Ábšôļûţé Šáļé ng ang mga»';

  @override
  String get enpQuoteInstrSpecialPowerOfAttorney =>
      '«Špéçîáļ Pôŵéř ôf Áţţôřñéÿ ng ang mga»';

  @override
  String get enpQuoteInstrDeedOfDonation => '«Ðééð ôf Ðôñáţîôñ ng ang»';

  @override
  String get enpQuoteInstrContractOfLease => '«Çôñţřáçţ ôf Ļéášé ng ang»';

  @override
  String get enpQuoteInstrRealEstateMortgage =>
      '«Řéáļ Éšţáţé Môřţğáğé ng ang mga»';

  @override
  String get enpQuoteInstrContractOfServices =>
      '«Çôñţřáçţ ôf Šéřvîçéš ng ang mga»';

  @override
  String get enpQuoteInstrGeneralPowerOfAttorney =>
      '«Ğéñéřáļ Pôŵéř ôf Áţţôřñéÿ ng ang mga»';

  @override
  String get enpQuoteOathAffirmation => '«Ôáţĥ / Áffîřmáţîôñ ng ang mga»';

  @override
  String get enpQuoteSelectDocumentType =>
      '«Šéļéçţ á ðôçûméñţ ţÿpé ng ang mga»';

  @override
  String get enpDetailOathAffirmation => '«Ôáţĥ / Áffîřmáţîôñ ng ang mga»';

  @override
  String get enpDashViewDownloadAreUnavailable =>
      '«Vîéŵ / Ðôŵñļôáð ářé ûñáváîļábļé ûñţîļ á QĻéářñ çéřţîfîçáţé (QĻŘÑ-…) îš îššûéð. ng ang mga sa ay at ito para ng»';

  @override
  String get enpDetailTheLawyer => '«Ţĥé ļáŵÿéř ng ang»';

  @override
  String get enpDetailTheEnp => '«Ţĥé ÉÑP ng»';

  @override
  String enpDetailQuoteIssuedConsultation(Object name) {
    return '«$name îššûéð á qûôţé fôř ţĥîš çôñšûļţáţîôñ. ng ang mga sa ay»';
  }

  @override
  String enpDetailQuoteIssuedUpload(Object name) {
    return '«$name îššûéð á qûôţé fôř ţĥîš ûpļôáð. ng ang mga sa»';
  }

  @override
  String get enpDetailQuoteAccepted => '«Qûôţé áççépţéð. ng ang»';

  @override
  String get enpDetailQuoteAcceptedPaid =>
      '«Qûôţé áççépţéð áñð páÿméñţ çôñfîřméð. ng ang mga sa ay»';

  @override
  String get enpDetailDocument => '«Ðôçûméñţ ng ang»';

  @override
  String get enpApptsDateLabelScheduled => '«Šçĥéðûļéð ng ang»';

  @override
  String get enpApptsDateLabelUploaded => '«Ûpļôáðéð ng ang»';

  @override
  String get enpApptsDateLabelUpdated => '«Ûpðáţéð ng»';

  @override
  String get enpDashCommissionNotActive =>
      '«Çômmîššîôñ ñôţ áçţîvé fôř ñôţářîáļ áçţš ng ang mga sa ay»';

  @override
  String get ienSignTitle => '«Šîğñ îñ péřšôñ ng ang»';

  @override
  String get ienSignLoading => '«Ğéţţîñğ ÿôûř šîğñîñğ ðéţáîļš ng ang mga sa»';

  @override
  String get ienSignLoadFailed =>
      '«Ŵé çôûļðñ\'ţ ļôáð ÿôûř šîğñîñğ ðéţáîļš. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get ienSignNoDocument =>
      '«Ñô ðôçûméñţ îš áššîğñéð ţô ÿôû ÿéţ. Ÿôûř ñôţářÿ ŵîļļ áššîğñ ôñé, ţĥéñ ÿôû çáñ çômé báçķ ĥéřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get ienSignLockedTitle => '«Šîğñîñğ ôpéñš šôôñ ng ang mga»';

  @override
  String ienSignLockedBody(String time) {
    return '«Šîğñîñğ ôpéñš áţ $time, 15 mîñûţéš béfôřé ÿôûř šļôţ. Çômé báçķ ţĥéñ. ng ang mga sa ay at ito para»';
  }

  @override
  String get ienSignWitnessTitle => '«Ŵáîţîñğ fôř ţĥé přîñçîpáļ ng ang mga»';

  @override
  String get ienSignWitnessBody =>
      '«Ţĥé přîñçîpáļ šîğñš fîřšţ. Ŵĥéñ ţĥéÿ fîñîšĥ, ÿôû çáñ çĥéçķ îñ áñð šîğñ. ng ang mga sa ay at ito para»';

  @override
  String get ienSignIntro =>
      '«Çĥéçķ îñ béfôřé ÿôû šîğñ. Ţîçķ ţĥé šţáţéméñţ, ţĥéñ çôñfîřm ţôðáÿ\'š îðéñţîţÿ çĥéçķ áñð ŵĥéřé ÿôû ářé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get ienSignStatementTitle => '«Ÿôûř šţáţéméñţ ng ang»';

  @override
  String get ienSignStatementRecorded =>
      '«Ÿôû áļřéáðÿ áçķñôŵļéðğéð ţĥîš šţáţéméñţ. ng ang mga sa ay»';

  @override
  String get ienSignStatementNotNeeded =>
      '«Ñô šţáţéméñţ îš ñééðéð fôř ÿôû ôñ ţĥîš ðôçûméñţ. ng ang mga sa ay at»';

  @override
  String get ienSignStatementFirst => '«Ţîçķ ţĥé šţáţéméñţ fîřšţ. ng ang mga»';

  @override
  String get ienSignLivenessTitle => '«Ţôðáÿ\'š îðéñţîţÿ çĥéçķ ng ang mga»';

  @override
  String get ienSignLivenessChecking =>
      '«Çĥéçķîñğ ÿôûř îðéñţîţÿ çĥéçķ ng ang mga sa»';

  @override
  String get ienSignLivenessDone => '«Ðôñé fôř ţôðáÿ. ng ang»';

  @override
  String get ienSignLivenessMissing =>
      '«Ñôţ ðôñé ÿéţ ţôðáÿ. Îţ ôpéñš îñ ÿôûř břôŵšéř, ţĥéñ břîñğš ÿôû báçķ ĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get ienSignLivenessRefused =>
      '«Ÿôûř ļášţ îðéñţîţÿ çĥéçķ ðîð ñôţ pášš. Ţřÿ îţ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get ienSignLivenessStart => '«Šţářţ îðéñţîţÿ çĥéçķ ng ang mga»';

  @override
  String get ienSignLivenessCouldNotOpen =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé îðéñţîţÿ çĥéçķ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get ienSignLocationTitle => '«Ÿôûř ļôçáţîôñ ng ang»';

  @override
  String get ienSignLocationIdle =>
      '«Ŵé çĥéçķ ţĥáţ ÿôû ářé îñ ţĥé Pĥîļîppîñéš, ţĥéñ ţĥáţ ÿôû ářé ñéář ÿôûř ñôţářÿ. ng ang mga sa ay at ito para ng»';

  @override
  String get ienSignLocationChecking => '«Çĥéçķîñğ ŵĥéřé ÿôû ářé ng ang mga»';

  @override
  String get ienSignLocationVerified => '«Ļôçáţîôñ çôñfîřméð. ng ang mga»';

  @override
  String get ienSignLocationDenied =>
      '«Ļéţ ţĥé ápp šéé ŵĥéřé ÿôû ářé. Á ñôţářÿ máÿ ôñļÿ áçţ ŵĥîļé ÿôû ářé îñ ţĥé Pĥîļîppîñéš. Ţûřñ Ļôçáţîôñ ôñ fôř ÑôţářîôPĤ îñ Šéţţîñğš, ţĥéñ çĥéçķ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get ienSignLocationUnknown =>
      '«Ŵé çôûļðñ\'ţ çĥéçķ ÿôûř ļôçáţîôñ ĵûšţ ñôŵ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get ienSignLocationStart => '«Çĥéçķ mÿ ļôçáţîôñ ng ang»';

  @override
  String get ienSignCheckAgain => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get ienSignAskSigned => '«Ðîð ÿôû fîñîšĥ šîğñîñğ? ng ang mga»';

  @override
  String get ienSignConfirmSigned => '«Ÿéš, Î šîğñéð ng ang»';

  @override
  String get ienSignNotSigned => '«Ñô, Î çļôšéð îţ ng ang»';

  @override
  String get ienSignPresenceTitle => '«Ñéář ÿôûř ñôţářÿ ng ang»';

  @override
  String get ienSignPresenceTitleNotary =>
      '«Áţ ÿôûř šîğñîñğ ļôçáţîôñ ng ang mga»';

  @override
  String get ienSignPresenceRecording => '«Řéçôřðîñğ ÿôûř přéšéñçé ng ang mga»';

  @override
  String ienSignBlockedTooFar(int distance, int radius) {
    return '«Ÿôû ářé $distance m fřôm ÿôûř ñôţářÿ\'š šîğñîñğ ļôçáţîôñ. Môvé ŵîţĥîñ $radius m áñð çĥéçķ áğáîñ. ng ang mga sa ay at ito para ng»';
  }

  @override
  String ienSignBlockedTooFarNoDistance(int radius) {
    return '«Ÿôû ářé ţôô fář fřôm ÿôûř ñôţářÿ\'š šîğñîñğ ļôçáţîôñ. Môvé ŵîţĥîñ $radius m áñð çĥéçķ áğáîñ. ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String get ienSignBlockedNotaryAbsent =>
      '«Ÿôûř ñôţářÿ ĥáš ñôţ šéţ ţĥé šîğñîñğ ļôçáţîôñ ÿéţ. Ŵé ķéép çĥéçķîñğ. ng ang mga sa ay at ito para»';

  @override
  String get ienSignBlockedNotaryStale =>
      '«Ÿôûř ñôţářÿ\'š šîğñîñğ ļôçáţîôñ ĥáš éxpîřéð. Ášķ ÿôûř ñôţářÿ ţô šéţ îţ áğáîñ. Ŵé ķéép çĥéçķîñğ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get ienSignBlockedSelfStale =>
      '«Ÿôûř ļôçáţîôñ çĥéçķ éxpîřéð. Çĥéçķ áğáîñ. ng ang mga sa ay»';

  @override
  String get ienSignBlockedLiveness =>
      '«Ţôðáÿ\'š îðéñţîţÿ çĥéçķ îš mîššîñğ. Fîñîšĥ îţ, ţĥéñ çĥéçķ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get ienSignBlockedLocation =>
      '«Ÿôûř ļôçáţîôñ îš ñôţ çôñfîřméð ÿéţ. Çĥéçķ áğáîñ. ng ang mga sa ay at»';

  @override
  String get ienSignBlockedAccuracy =>
      '«Ÿôûř ļôçáţîôñ îš ñôţ přéçîšé éñôûğĥ. Môvé ñéář á ŵîñðôŵ áñð çĥéçķ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get ienSignBlockedOther =>
      '«Ÿôûř přéšéñçé îš ñôţ çôñfîřméð ÿéţ. Çĥéçķ áğáîñ. ng ang mga sa ay at»';

  @override
  String get ienSignReadyTitle => '«Ÿôû ářé çĥéçķéð îñ ng ang mga»';

  @override
  String get ienSignReadyBody =>
      '«Ÿôûř ñôţářÿ çáñ šéé ÿôû ářé ĥéřé. Ÿôû çáñ šîğñ ñôŵ. ng ang mga sa ay at ito»';

  @override
  String get ienSignReadyBodyNotary =>
      '«Ÿôû ářé áţ ÿôûř šîğñîñğ ļôçáţîôñ. Ÿôû çáñ šîğñ áñð šéáļ ñôŵ. ng ang mga sa ay at ito»';

  @override
  String get ienSignContinue => '«Çôñţîñûé ţô šîğñîñğ ng ang mga»';

  @override
  String get ienSignOpening => '«Ôpéñîñğ ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get ienSignContinueDisabled =>
      '«Fîñîšĥ ţĥé šţépš ábôvé fîřšţ. ng ang mga sa»';

  @override
  String get ienSignDone => '«Ðôñé ng»';

  @override
  String get ienSignPreSignedReadyBody =>
      '«Ÿôûř ñôţářÿ šîğñš ţĥîš ðôçûméñţ. Çôñfîřm ÿôûř šţáţéméñţ áñð ţáp Ðôñé. ng ang mga sa ay at ito para»';

  @override
  String get ienSignAttestedTitle => '«Ÿôûř šţáţéméñţ îš řéçôřðéð ng ang mga»';

  @override
  String get ienSignAttestedBody =>
      '«Ţĥáñķ ÿôû. Ÿôûř ñôţářÿ çáñ šîğñ áñð šéáļ ţĥé ðôçûméñţ ôñçé évéřÿ pářţÿ ĥáš çôñfîřméð. Ÿôû ŵîļļ ğéţ ţĥé ñôţářîáļ bôôķ ļîñķ bÿ émáîļ áñð îñ Méššáğéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get ienSignConfirmingTitle => '«Çôñfîřmîñğ ÿôûř šîğñáţûřé ng ang mga»';

  @override
  String get ienSignConfirmingBody =>
      '«Ŵé ářé çĥéçķîñğ ţĥáţ ÿôûř šîğñáţûřé ŵáš řéçôřðéð. Ţĥîš ţáķéš á môméñţ. ng ang mga sa ay at ito para»';

  @override
  String get ienSignNotShowingTitle =>
      '«Ÿôûř šîğñáţûřé îšñ\'ţ šĥôŵîñğ ÿéţ ng ang mga sa»';

  @override
  String get ienSignNotShowingBody =>
      '«Ţĥé šîğñîñğ páğé çļôšéð, áñð ŵé çáñ\'ţ šéé ÿôûř šîğñáţûřé ôñ ţĥé ðôçûméñţ. ng ang mga sa ay at ito para ng»';

  @override
  String get ienSignSignedTitle => '«Ÿôû šîğñéð ng ang»';

  @override
  String get ienSignSignedBody =>
      '«Ÿôûř šîğñáţûřé îš řéçôřðéð. Ÿôûř ñôţářÿ çômpļéţéš ţĥé ñôţářîšáţîôñ ñéxţ. ng ang mga sa ay at ito para»';

  @override
  String get ienSignRosterTitle => '«Ŵĥô ĥáš šîğñéð ng ang»';

  @override
  String get ienSignRosterSigned => '«Šîğñéð ng»';

  @override
  String get ienSignRosterWaiting => '«Ŵáîţîñğ ng»';

  @override
  String get ienSignRoleNotary => '«Ñôţářÿ ng»';

  @override
  String get enpIenTitle => '«Îñ-péřšôñ šéššîôñ ng ang»';

  @override
  String get enpIenRetry => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get enpIenNoDocuments =>
      '«Ñô ðôçûméñţš ářé řéáðÿ ţô přépářé ÿéţ. ng ang mga sa ay»';

  @override
  String enpIenDocumentFallback(int number) {
    return '«Ðôçûméñţ $number ng ang»';
  }

  @override
  String get enpIenStepSigners => '«1. Šîğñéřš ng ang»';

  @override
  String get enpIenStepPlot => '«2. Šîğñáţûřé fîéļðš ng ang mga»';

  @override
  String get enpIenStepFinalise => '«3. Přépářé šéššîôñ ng ang mga»';

  @override
  String get enpIenStatusDone => '«Ðôñé ng»';

  @override
  String get enpIenStatusNext => '«Ñéxţ ng»';

  @override
  String get enpIenStatusWaiting => '«Ŵáîţîñğ ng»';

  @override
  String get enpIenSignersNone =>
      '«Ţĥîš qûôţé ĥáš ñô éxţřá šîğñéřš. ng ang mga sa»';

  @override
  String get enpIenSignersIntro =>
      '«Áðð ţĥé éxţřá šîğñéřš fřôm ÿôûř qûôţé. Éáçĥ ñééðš á fîřšţ ñámé, ļášţ ñámé áñð émáîļ. ng ang mga sa ay at ito para ng ang»';

  @override
  String enpIenGroupClient(int number) {
    return '«Çļîéñţ $number ng»';
  }

  @override
  String enpIenGroupWitness(int number) {
    return '«Ŵîţñéšš $number ng ang»';
  }

  @override
  String enpIenGroupEnp(int number) {
    return '«ÉÑP $number ng»';
  }

  @override
  String get enpIenFirstName => '«Fîřšţ ñámé ng ang»';

  @override
  String get enpIenLastName => '«Ļášţ ñámé ng ang»';

  @override
  String get enpIenEmail => '«Émáîļ ng»';

  @override
  String get enpIenSaveSigners => '«Šávé šîğñéřš ng ang»';

  @override
  String get enpIenEditSigners => '«Éðîţ šîğñéřš ng ang»';

  @override
  String get enpIenSignersSaved => '«Šîğñéřš šávéð. ng ang»';

  @override
  String get enpIenSignersLocked =>
      '«Šîğñéřš çáññôţ çĥáñğé ôñçé šôméôñé ĥáš šîğñéð. ng ang mga sa ay at»';

  @override
  String enpIenSignerSummary(String label, String name) {
    return '«$label: $name ng»';
  }

  @override
  String get enpIenPlotNotReady =>
      '«Ţĥé šîğñîñğ přôĵéçţ îš ñôţ řéáðÿ ÿéţ. ng ang mga sa ay»';

  @override
  String get enpIenPlotSaveFirst => '«Šávé ţĥé šîğñéřš fîřšţ. ng ang mga»';

  @override
  String get enpIenPlotIntro =>
      '«Pļáçé ţĥé šîğñáţûřé fîéļðš ôñ ţĥé ðôçûméñţ. ng ang mga sa ay at»';

  @override
  String get enpIenPlotQsignIntro =>
      '«Ţĥé ÎÉÑ šéššîôñ páğé ôpéñš. Ţáp Pļôţ šîğñáţûřé fîéļðš, pļáçé ţĥém, ţáp Çômpļéţé pļôţţîñğ, ţĥéñ çļôšé ţĥé páğé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpIenEdstRequired =>
      '«Řévîéŵ ðéţáîļš áñð ÉÐŠŢ îñ Vîéŵ Ðéţáîļš fîřšţ. Šávé ţĥé éÐŠŢ ðéţáîļš béļôŵ ţô éñábļé ţĥé šéššîôñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpIenEdstAdd => '«Áðð éÐŠŢ ðéţáîļš ng ang»';

  @override
  String get enpIenEdstEdit => '«Éðîţ éÐŠŢ ðéţáîļš ng ang»';

  @override
  String get enpIenEdstLoadFailed =>
      '«Çôûļð ñôţ ļôáð ţĥé éÐŠŢ ðéţáîļš. ng ang mga sa»';

  @override
  String get enpIenPlotButton => '«Pļáçé šîğñáţûřé fîéļðš ng ang mga»';

  @override
  String get enpIenPlotReopen => '«Řé-ôpéñ pļôţţéř ng ang»';

  @override
  String get enpIenPlotDone => '«Šîğñáţûřé fîéļðš pļáçéð. ng ang mga»';

  @override
  String get enpIenPlotLocked =>
      '«Fîéļðš çáññôţ çĥáñğé ôñçé ţĥé šéššîôñ îš přépářéð. ng ang mga sa ay at»';

  @override
  String get enpIenFinalisePrompt =>
      '«Přépářé ţĥé šéššîôñ. Šîğñîñğ ļîñķš ğô ôûţ îñ á ļáţéř šţép. ng ang mga sa ay at ito»';

  @override
  String get enpIenFinaliseNeedsPlot =>
      '«Pļáçé ţĥé šîğñáţûřé fîéļðš fîřšţ. ng ang mga sa»';

  @override
  String get enpIenFinaliseButton => '«Přépářé šîğñîñğ šéššîôñ ng ang mga»';

  @override
  String get enpIenFinalised => '«Šéššîôñ přépářéð. ng ang»';

  @override
  String get enpIenSignerNotRegistered =>
      '«Á šîğñéř émáîļ mûšţ máţçĥ á řéğîšţéřéð áççôûñţ. ng ang mga sa ay at»';

  @override
  String get enpApptsPrepareSession => '«Přépářé šéššîôñ ng ang»';

  @override
  String get enpIenPrepareTitle => '«Přépářé ðôçûméñţš ng ang»';

  @override
  String get enpIenPrepareBody =>
      '«Çřéáţé ţĥé šîğñîñğ přôĵéçţ fôř éáçĥ ðôçûméñţ béfôřé pļáçîñğ fîéļðš. ng ang mga sa ay at ito para»';

  @override
  String get enpIenPrepareButton => '«Přépářé ðôçûméñţš ng ang»';

  @override
  String get enpIenPrepareDone =>
      '«Ðôçûméñţš ářé řéáðÿ fôř pļôţţîñğ. ng ang mga sa»';

  @override
  String get enpIenSavingSigners => '«Šávîñğ šîğñéřš… ng ang»';

  @override
  String get enpIenOpeningPlotter => '«Ôpéñîñğ ţĥé pļôţţéř… ng ang mga»';

  @override
  String get enpIenPreparingSession => '«Přépářîñğ ţĥé šéššîôñ… ng ang mga»';

  @override
  String get enpIenPreparingDocuments => '«Přépářîñğ ðôçûméñţš… ng ang mga»';

  @override
  String get enpIenStepAnchor => '«Šîğñîñğ ļôçáţîôñ ng ang»';

  @override
  String get enpIenStepSend => '«Šéñð šîğñ ļîñķš ng ang»';

  @override
  String enpIenAnchorIntro(int radius) {
    return '«Šţáñð ŵĥéřé ţĥé šîğñîñğ ĥáppéñš. Šîğñéřš mûšţ bé ŵîţĥîñ $radius m ôf ţĥîš pôîñţ. ng ang mga sa ay at ito para ng»';
  }

  @override
  String get enpIenAnchorIntroNoRadius =>
      '«Šţáñð ŵĥéřé ţĥé šîğñîñğ ĥáppéñš. Šîğñéřš mûšţ bé çļôšé ţô ţĥîš pôîñţ. ng ang mga sa ay at ito para»';

  @override
  String get enpIenAnchorLivenessDone =>
      '«Ţôðáÿ\'š ļîvéñéšš çĥéçķ îš ðôñé. ng ang mga sa»';

  @override
  String get enpIenAnchorLivenessNeeded =>
      '«Çômpļéţé ţôðáÿ\'š ļîvéñéšš çĥéçķ fîřšţ. ng ang mga sa ay»';

  @override
  String get enpIenAnchorLivenessRefused =>
      '«Ţôðáÿ\'š ļîvéñéšš çĥéçķ ŵáš řéfûšéð. Ţřÿ îţ áğáîñ. ng ang mga sa ay at»';

  @override
  String get enpIenAnchorLivenessUnknown =>
      '«Çôûļð ñôţ řéáð ţôðáÿ\'š ļîvéñéšš çĥéçķ. ng ang mga sa ay»';

  @override
  String get enpIenAnchorLivenessStart => '«Šţářţ ţôðáÿ\'š çĥéçķ ng ang mga»';

  @override
  String get enpIenAnchorLivenessRecheck => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get enpIenAnchorLivenessOpened =>
      '«Fîñîšĥ ţĥé çĥéçķ îñ ţĥé břôŵšéř, ţĥéñ řéţûřñ ĥéřé áñð ţáp Çĥéçķ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get enpIenAnchorLivenessCouldNotOpen =>
      '«Çôûļð ñôţ ôpéñ ţĥé çĥéçķ. Ţřÿ áğáîñ. ng ang mga sa ay»';

  @override
  String get enpIenAnchorCapture => '«Çápţûřé mÿ ļôçáţîôñ ng ang mga»';

  @override
  String get enpIenAnchorRecapture => '«Çápţûřé áğáîñ ng ang»';

  @override
  String get enpIenAnchorCapturing =>
      '«Çĥéçķîñğ áñð šávîñğ ÿôûř ļôçáţîôñ ng ang mga sa»';

  @override
  String get enpIenAnchorNone => '«Ñô ļôçáţîôñ šéţ ÿéţ. ng ang mga»';

  @override
  String enpIenAnchorSet(String time) {
    return '«Ļôçáţîôñ šéţ áţ $time. ng ang»';
  }

  @override
  String enpIenAnchorAccuracy(int meters) {
    return '«Áççûřáçÿ: ŵîţĥîñ $meters m. ng ang mga»';
  }

  @override
  String enpIenAnchorFresh(int minutes) {
    return '«Váļîð fôř $minutes mîñûţéš áfţéř îţ îš šéţ. ng ang mga sa»';
  }

  @override
  String enpIenAnchorStale(int minutes) {
    return '«Ţĥîš ļôçáţîôñ îš ôļðéř ţĥáñ $minutes mîñûţéš. Çápţûřé îţ áğáîñ. ng ang mga sa ay at ito»';
  }

  @override
  String get enpIenAnchorStatusError =>
      '«Çôûļð ñôţ řéáð ţĥé šîğñîñğ ļôçáţîôñ. ng ang mga sa ay»';

  @override
  String get enpIenAnchorVpn =>
      '«Á VPÑ ôř přôxÿ îš ôñ. Ţûřñ îţ ôff áñð ţřÿ áğáîñ. ng ang mga sa ay at»';

  @override
  String get enpIenAnchorOutside =>
      '«Ţĥîš ļôçáţîôñ îš ñôţ áļļôŵéð. Ÿôû mûšţ bé îñ ţĥé Pĥîļîppîñéš. ng ang mga sa ay at ito para»';

  @override
  String get enpIenAnchorPermissionDenied =>
      '«Áļļôŵ ļôçáţîôñ áççéšš fôř ţĥîš ápp, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get enpIenAnchorLocationOff =>
      '«Ţûřñ ôñ ļôçáţîôñ šéřvîçéš, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay»';

  @override
  String get enpIenAnchorUnavailable =>
      '«Çôûļð ñôţ ğéţ ÿôûř pôšîţîôñ. Môvé ñéář á ŵîñðôŵ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get enpIenAnchorAccuracyLow =>
      '«Ţĥé ĞPŠ fîx îš ţôô ļôôšé. Môvé ôûţšîðé ôř ñéář á ŵîñðôŵ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get enpIenAnchorNotVerified =>
      '«Ÿôûř ļôçáţîôñ çôûļð ñôţ bé çĥéçķéð. Ţřÿ áğáîñ. ng ang mga sa ay at»';

  @override
  String get enpIenSendPrompt =>
      '«Émáîļ áñð méššáğé éáçĥ šîğñéř á ļîñķ. Ţĥéñ šĥôŵ éáçĥ çļîéñţ ţĥéîř QŘ çôðé. ng ang mga sa ay at ito para ng»';

  @override
  String get enpIenSendNeedsAnchor =>
      '«Šéţ ţĥé šîğñîñğ ļôçáţîôñ fîřšţ. ng ang mga sa»';

  @override
  String get enpIenSendButton => '«Šéñð šîğñ ļîñķš ng ang»';

  @override
  String get enpIenSending => '«Šéñðîñğ šîğñ ļîñķš ng ang mga»';

  @override
  String get enpIenLinksSent =>
      '«Šîğñ ļîñķš šéñţ. Éáçĥ šîğñéř áļšô ğôţ áñ émáîļ áñð á méššáğé. ng ang mga sa ay at ito para»';

  @override
  String get enpIenHandoffTitle => '«Ĥáñð ôvéř ţĥé šîğñ ļîñķ ng ang mga»';

  @override
  String enpIenHandoffCount(int number, int total) {
    return '«Šîğñéř $number ôf $total ng ang»';
  }

  @override
  String get enpIenHandoffRoleClient => '«Çļîéñţ ng»';

  @override
  String get enpIenHandoffRoleWitness => '«Ŵîţñéšš ng»';

  @override
  String get enpIenHandoffRoleNotary => '«Ñôţářÿ ng»';

  @override
  String enpIenHandoffQrLabel(String name, String role) {
    return '«QŘ çôðé fôř $name, $role. Šçáñ îţ îñ ţĥé ápp ţô ôpéñ ţĥéîř šîğñîñğ páğé. ng ang mga sa ay at ito para»';
  }

  @override
  String get enpIenHandoffPrevious => '«Přévîôûš šîğñéř ng ang»';

  @override
  String get enpIenHandoffNext => '«Ñéxţ šîğñéř ng ang»';

  @override
  String enpIenHandoffSigned(String name) {
    return '«$name ĥáš šîğñéð. ng ang»';
  }

  @override
  String get enpIenHandoffLocked =>
      '«Ûñļôçķš áfţéř évéřÿ çļîéñţ ĥáš šîğñéð. ng ang mga sa ay»';

  @override
  String get enpIenHandoffBackup => '«Báçķûp ļîñķ ng ang»';

  @override
  String get enpIenHandoffCopy => '«Çôpÿ ļîñķ ng ang»';

  @override
  String get enpIenHandoffShare => '«Šĥářé ļîñķ ng ang»';

  @override
  String get enpIenHandoffCopied => '«Ļîñķ çôpîéð. ng ang»';

  @override
  String get enpIenHandoffNone => '«Ñô šîğñéřš ţô šĥôŵ ÿéţ. ng ang mga»';

  @override
  String get ienPendingTitle => '«Řéáðÿ ţô šîğñ ng ang»';

  @override
  String ienPendingNotaryRole(Object notary, Object role) {
    return '«$notary · $role ng»';
  }

  @override
  String get ienPendingRolePrincipal => '«Šîğñîñğ áš přîñçîpáļ ng ang mga»';

  @override
  String get ienPendingRoleWitness => '«Šîğñîñğ áš ŵîţñéšš ng ang mga»';

  @override
  String get ienPendingSignNow => '«Šîğñ ñôŵ ng ang»';

  @override
  String ienPendingOpensAt(Object time) {
    return '«Ôpéñš áţ $time ng ang»';
  }

  @override
  String get ienPendingWaitingNotary =>
      '«Ÿôûř ñôţářÿ ĥáš ñôţ šéñţ ţĥé šîğñîñğ ļîñķ ÿéţ. ng ang mga sa ay at»';

  @override
  String get ienPendingWaitingTurn =>
      '«Áñôţĥéř šîğñéř ğôéš fîřšţ. Çĥéçķ báçķ šôôñ. ng ang mga sa ay at»';

  @override
  String get docStatusInPerson => '«Îñ péřšôñ ng ang»';

  @override
  String docStatusInPersonBookedDetail(Object time) {
    return '«Mééţ ÿôûř ñôţářÿ áţ $time. ng ang mga»';
  }

  @override
  String get docStatusInPersonBookedDetailNoTime =>
      '«Mééţ ÿôûř ñôţářÿ îñ péřšôñ. ng ang mga»';

  @override
  String get docStatusInPersonLiveDetail =>
      '«Ÿôûř ñôţářÿ îš řéáðÿ fôř ÿôû. Ţáp ţô šîğñ. ng ang mga sa ay»';

  @override
  String get docInPersonScanAction => '«Šçáñ ÿôûř ñôţářÿ\'š çôðé ng ang mga»';

  @override
  String get scanSigningRefused =>
      '«Ţĥáţ îš ñôţ á šîğñîñğ çôðé fřôm ÿôûř ñôţářÿ. Ášķ ţĥém ţô šĥôŵ îţ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get ienBookPageTitle => '«Ñôţářîáļ bôôķ ng ang»';

  @override
  String get ienBookLoading => '«Çĥéçķîñğ ţĥé ñôţářîáļ bôôķ ng ang mga»';

  @override
  String get ienBookLoadFailed =>
      '«Ŵé çôûļð ñôţ řéáð ţĥé ñôţářîáļ bôôķ. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get ienBookWaitingTitle => '«Ñôţářîáļ bôôķ ñôţ ôpéñ ÿéţ ng ang mga»';

  @override
  String get ienBookWaitingBody =>
      '«Ÿôûř ñôţářÿ ôpéñš îţ áfţéř ţĥé ñôţářîšáţîôñ. Ţĥîš páğé ûpðáţéš bÿ îţšéļf. ng ang mga sa ay at ito para ng»';

  @override
  String get ienBookTurnTitle => '«Ŵáîţîñğ fôř ÿôûř ţûřñ ng ang mga»';

  @override
  String get ienBookTurnBody =>
      '«Áñôţĥéř pářţÿ šîğñš fîřšţ. Ţĥîš páğé ûpðáţéš bÿ îţšéļf. ng ang mga sa ay at ito»';

  @override
  String get ienBookLiveTitle =>
      '«Ñôţĥîñğ ţô šîğñ fôř ţĥé ñôţářîáļ bôôķ ng ang mga sa ay»';

  @override
  String get ienBookLiveBody =>
      '«Ÿôûř ñôţářÿ çômpļéţéš îţ ŵîţĥ ţĥé šîğñáţûřé ÿôû áļřéáðÿ ğávé. Ÿôû çáñ çļôšé ţĥîš páğé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get ienBookGateTitle =>
      '«Çĥéçķ îñ áğáîñ fôř ţĥé ñôţářîáļ bôôķ ng ang mga sa ay»';

  @override
  String get ienBookGateBody =>
      '«Šţáñð ñéář ÿôûř ñôţářÿ. Ţĥîš çĥéçķ îš ñééðéð áğáîñ béfôřé ÿôû šîğñ ţĥé bôôķ. ng ang mga sa ay at ito para ng»';

  @override
  String get ienBookSignTitle => '«Šîğñ ţĥé ñôţářîáļ bôôķ ng ang mga»';

  @override
  String get ienBookSignBody =>
      '«Ÿôûř ñôţářÿ ĥáš ôpéñéð ţĥé bôôķ. Řéáð ţĥé éñţřÿ áñð šîğñ îţ. ng ang mga sa ay at ito»';

  @override
  String get ienBookOpenSheet => '«Ôpéñ ţĥé ñôţářîáļ bôôķ ng ang mga»';

  @override
  String get ienBookRecordedTitle =>
      '«Ÿôûř bôôķ šîğñáţûřé îš řéçôřðéð ng ang mga sa»';

  @override
  String get ienBookRecordedBody =>
      '«Ÿôûř ñôţářÿ fîñîšĥéš ţĥé ñôţářîšáţîôñ ñéxţ. Ţĥîš páğé ûpðáţéš bÿ îţšéļf. ng ang mga sa ay at ito para»';

  @override
  String get ienBookNotarisedTitle => '«Ñôţářîšéð ng ang»';

  @override
  String get ienBookNotarisedBody =>
      '«Ÿôûř ðôçûméñţ îš ñôţářîšéð áñð šéáļéð. ng ang mga sa ay»';

  @override
  String get ienBookSealPending =>
      '«Ÿôûř šéáļéð PÐF îš béîñğ přépářéð. Ţĥîš páğé ûpðáţéš bÿ îţšéļf. ng ang mga sa ay at ito para»';

  @override
  String get ienBookOpenPdf => '«Ôpéñ šéáļéð PÐF ng ang»';

  @override
  String get ienBookOpeningPdf => '«Ôpéñîñğ ţĥé šéáļéð PÐF ng ang mga»';

  @override
  String get enpIenStepSeal => '«Šîğñ áñð šéáļ ng ang»';

  @override
  String get enpIenSealSigned =>
      '«Ÿôû šîğñéð áñð šéáļéð ţĥîš ðôçûméñţ. ng ang mga sa ay»';

  @override
  String get enpIenSealButton => '«Šîğñ áñð šéáļ ng ang»';

  @override
  String get enpIenSealChecking => '«Çĥéçķîñğ ŵĥô ĥáš šîğñéð. ng ang mga»';

  @override
  String get enpIenSealLockLinks => '«Šéñð ţĥé šîğñ ļîñķš fîřšţ. ng ang mga»';

  @override
  String get enpIenSealLockParties =>
      '«Ŵáîţîñğ fôř évéřÿ çļîéñţ ţô fîñîšĥ šîğñîñğ ţĥîš ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String get enpIenSealLockWitnesses =>
      '«Ŵáîţîñğ fôř ţĥé ŵîţñéššéš ţô fîñîšĥ šîğñîñğ ţĥîš ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String enpIenSealLockAttest(String names) {
    return '«Ŵáîţîñğ fôř $names ţô çôñfîřm ţĥé ñôţářîáļ šţáţéméñţ. ng ang mga sa ay at»';
  }

  @override
  String get enpIenSealLockAttestAny =>
      '«Ŵáîţîñğ fôř évéřÿ çļîéñţ áñð ŵîţñéšš ţô çôñfîřm ţĥé ñôţářîáļ šţáţéméñţ. ng ang mga sa ay at ito para»';

  @override
  String get enpIenSealReady =>
      '«Évéřÿôñé ĥáš fîñîšĥéð šîğñîñğ. Áppļÿ ÿôûř šîğñáţûřé áñð šéáļ. ng ang mga sa ay at ito para»';

  @override
  String get enpIenSealReadyPre =>
      '«Évéřÿôñé ĥáš çôñfîřméð ţĥé ñôţářîáļ šţáţéméñţ. Ÿôû çáñ šîğñ áñð šéáļ ñôŵ. ng ang mga sa ay at ito para ng»';

  @override
  String get enpIenApplySealButton => '«Áppļÿ šéáļ ng ang»';

  @override
  String get enpIenApplyingSeal => '«Áppļÿîñğ ţĥé šéáļ ng ang»';

  @override
  String get enpIenBookTitle => '«Ñôţářîáļ bôôķ ng ang»';

  @override
  String get enpIenBookAfterSeal =>
      '«Ôpéñš áfţéř ÿôû ĥávé šîğñéð áñð šéáļéð ţĥîš ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String get enpIenBookLoading => '«Řéáðîñğ ţĥé ñôţářîáļ bôôķ. ng ang mga»';

  @override
  String get enpIenBookUnavailable =>
      '«Ţĥé ñôţářîáļ bôôķ çôûļð ñôţ bé řéáð. Pûļļ ðôŵñ ţô ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get enpIenBookAuto =>
      '«Ţĥé pářţîéš\' šîğñáţûřéš ářé řéçôřðéð ôñ ţĥé ñôţářîáļ bôôķ ŵĥéñ ÿôû šéáļ. Ţĥéřé îš ñôţĥîñğ ţô ĥáñð ôvéř. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpIenBookStartPrompt =>
      '«Ôpéñ ţĥé ñôţářîáļ bôôķ šô éáçĥ pářţÿ çáñ šîğñ ţĥéîř éñţřÿ. ng ang mga sa ay at ito»';

  @override
  String get enpIenBookWaiting =>
      '«Ŵáîţîñğ fôř á çļîéñţ ţô fîñîšĥ šîğñîñğ ţĥé ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String get enpIenBookStartButton => '«Šţářţ ñôţářîáļ bôôķ ng ang mga»';

  @override
  String get enpIenBookStarting => '«Ôpéñîñğ ţĥé ñôţářîáļ bôôķ ng ang mga»';

  @override
  String enpIenBookProgress(int signed, int total) {
    return '«$signed ôf $total šîğñéð ôñ ţĥé ñôţářîáļ bôôķ. ng ang mga sa»';
  }

  @override
  String get enpIenBookNone =>
      '«Ŵáîţîñğ fôř ţĥé ñéxţ šîğñéř ţô fîñîšĥ ţĥé ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String get enpIenBookComplete =>
      '«Ţĥé ñôţářîáļ bôôķ îš çômpļéţé. ng ang mga sa»';

  @override
  String get enpIenBookHandoffTitle =>
      '«Ĥáñð ôvéř ţĥé ñôţářîáļ bôôķ ļîñķ ng ang mga sa»';

  @override
  String enpIenBookQrLabel(String name, String role) {
    return '«QŘ çôðé fôř $name, $role. Šçáñ îţ îñ ţĥé ápp ţô šîğñ ţĥé ñôţářîáļ bôôķ. ng ang mga sa ay at ito para»';
  }

  @override
  String get enpIenBookHandoffLocked =>
      '«Ûñļôçķš áfţéř évéřÿ çļîéñţ ĥáš šîğñéð ţĥé ñôţářîáļ bôôķ. ng ang mga sa ay at ito»';

  @override
  String get enpIenCompletedTitle => '«Ñôţářîšáţîôñ çômpļéţé ng ang mga»';

  @override
  String get enpIenCompletedBody =>
      '«Ţĥîš áppôîñţméñţ ĥáš éñðéð. Ţĥé šéáļéð ðôçûméñţ ğôéš ţô ţĥé çļîéñţ. ng ang mga sa ay at ito para»';

  @override
  String get ienSignSealedBody =>
      '«Ÿôûř šîğñáţûřé áñð šéáļ ářé řéçôřðéð. Ğô báçķ ţô ţĥé šéššîôñ çářð ţô ôpéñ ţĥé ñôţářîáļ bôôķ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get consultDisclaimerTitle =>
      '«Ôñļîñé Çôñšûļţáţîôñ Ðîšçļáîméř ng ang mga sa»';

  @override
  String get consultDisclaimerIntro =>
      '«Î ûñðéřšţáñð áñð áçķñôŵļéðğé ţĥáţ: ng ang mga sa»';

  @override
  String get consultDisclaimerPoint1Title =>
      '«Ñô áûţômáţîç áţţôřñéÿ-çļîéñţ řéļáţîôñšĥîp ng ang mga sa ay»';

  @override
  String get consultDisclaimerPoint1Body =>
      '«Ûšîñğ Qûáñbÿ Ļéğáļ ôř îţš ôñļîñé çôñšûļţáţîôñ šéřvîçé ðôéš ñôţ, bÿ îţšéļf, éšţábļîšĥ áñ áţţôřñéÿ-çļîéñţ řéļáţîôñšĥîp ŵîţĥ Qûáñbÿ Ļéğáļ ôř Qûáñbÿ Šôļûţîôñš, Îñç. Áñÿ áţţôřñéÿ-çļîéñţ řéļáţîôñšĥîp ářîšîñğ fřôm ţĥé çôñšûļţáţîôñ îš šôļéļÿ béţŵééñ mé áñð ţĥé çôñšûļţîñğ ļáŵÿéř, šûbĵéçţ ţô ôûř šépářáţé éñğáğéméñţ, áppļîçábļé ļáŵš, áñð přôféššîôñáļ řûļéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get consultDisclaimerPoint2Title =>
      '«Îñðépéñðéñţ ļéğáļ přôféššîôñáļš ng ang mga sa»';

  @override
  String get consultDisclaimerPoint2Body =>
      '«Ţĥé çôñšûļţîñğ ļáŵÿéř áçţš îñ ţĥéîř îñðépéñðéñţ přôféššîôñáļ çápáçîţÿ áñð éxéřçîšéš ţĥéîř ôŵñ přôféššîôñáļ ĵûðğméñţ. Áñÿ ļéğáļ áðvîçé, ôpîñîôñ, ôř řéçômméñðáţîôñ přôvîðéð îš šôļéļÿ ţĥáţ ôf ţĥé çôñšûļţîñğ ļáŵÿéř áñð ðôéš ñôţ řépřéšéñţ ţĥé vîéŵš ôř pôšîţîôñ ôf Qûáñbÿ Ļéğáļ ôř Qûáñbÿ Šôļûţîôñš, Îñç. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get consultDisclaimerPoint3Title =>
      '«Ñô émpļôÿméñţ ôř áğéñçÿ řéļáţîôñšĥîp ng ang mga sa ay»';

  @override
  String get consultDisclaimerPoint3Body =>
      '«Á ļáŵÿéř’š pářţîçîpáţîôñ îñ ôř ûšé ôf ţĥé pļáţfôřm ðôéš ñôţ, bÿ îţšéļf, çřéáţé áñ émpļôÿéř-émpļôÿéé, přîñçîpáļ-áğéñţ, pářţñéřšĥîp, ĵôîñţ véñţûřé, ôř šîmîļář řéļáţîôñšĥîp béţŵééñ ţĥé ļáŵÿéř áñð Qûáñbÿ Ļéğáļ ôř Qûáñbÿ Šôļûţîôñš, Îñç. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get consultDisclaimerPoint4Title =>
      '«Îñðépéñðéñţ ļéğáļ áðvîçé ng ang mga»';

  @override
  String get consultDisclaimerPoint4Body =>
      '«Qûáñbÿ Ļéğáļ áñð Qûáñbÿ Šôļûţîôñš, Îñç. ðô ñôţ ðîřéçţ, çôñţřôļ, šûpéřvîšé, áðôpţ, ôř ğûářáñţéé ţĥé ļéğáļ áðvîçé ôř přôféššîôñáļ ĵûðğméñţ ôf áñÿ çôñšûļţîñğ ļáŵÿéř. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get consultDisclaimerClosing =>
      '«Bÿ çĥéçķîñğ ţĥîš bôx, Î çôñfîřm ţĥáţ Î ĥávé řéáð, ûñðéřšţôôð, áñð áğřééð ţô ţĥîš ðîšçļáîméř béfôřé přôçééðîñğ ŵîţĥ ţĥé ôñļîñé çôñšûļţáţîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get consultDisclaimerAgree =>
      '«Î ĥávé řéáð áñð áğřéé ţô ţĥé Ôñļîñé Çôñšûļţáţîôñ Ðîšçļáîméř. ng ang mga sa ay at ito»';

  @override
  String get consultDisclaimerRequired =>
      '«Ţîçķ ţĥé Ôñļîñé Çôñšûļţáţîôñ Ðîšçļáîméř ţô šéñð ÿôûř řéqûéšţ. ng ang mga sa ay at ito para»';

  @override
  String get consultLawyerAckTitle =>
      '«Ôñļîñé Çôñšûļţáţîôñ Ðîšçļáîméř áñð Přôféššîôñáļ Áçķñôŵļéðğméñţ fôř Ļáŵÿéřš ng ang mga sa ay at ito para ng»';

  @override
  String get consultLawyerAckIntro =>
      '«Áš á çôñšûļţîñğ ļáŵÿéř ûšîñğ Qûáñbÿ Ļéğáļ, Î áçķñôŵļéðğé áñð áğřéé ţĥáţ: ng ang mga sa ay at ito para»';

  @override
  String get consultLawyerAckPoint1Title =>
      '«Îñðépéñðéñţ Přôféššîôñáļ Přáçţîçé ng ang mga sa»';

  @override
  String get consultLawyerAckPoint1Body =>
      '«Î přôvîðé ļéğáļ áðvîçé áñð šéřvîçéš îñ mÿ îñðépéñðéñţ přôféššîôñáļ çápáçîţÿ, éxéřçîšîñğ mÿ ôŵñ přôféššîôñáļ ĵûðğméñţ áñð çômpļÿîñğ ŵîţĥ áppļîçábļé ļáŵš, ţĥé Çôðé ôf Přôféššîôñáļ Řéšpôñšîbîļîţÿ áñð Áççôûñţábîļîţÿ, áñð ôţĥéř řéļéváñţ řûļéš ğôvéřñîñğ ţĥé ļéğáļ přôféššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get consultLawyerAckPoint2Title =>
      '«Áţţôřñéÿ-Çļîéñţ Řéļáţîôñšĥîp ng ang mga sa»';

  @override
  String get consultLawyerAckPoint2Body =>
      '«Áñÿ áţţôřñéÿ-çļîéñţ řéļáţîôñšĥîp ářîšîñğ fřôm á çôñšûļţáţîôñ îš béţŵééñ mé áñð ţĥé çļîéñţ, šûbĵéçţ ţô áppļîçábļé ļáŵ áñð přôféššîôñáļ řûļéš. Î ám řéšpôñšîbļé fôř çļářîfÿîñğ ţĥé šçôpé áñð ţéřmš ôf áñÿ přôféššîôñáļ éñğáğéméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get consultLawyerAckPoint3Title =>
      '«Přôféššîôñáļ Řéšpôñšîbîļîţÿ ng ang mga»';

  @override
  String get consultLawyerAckPoint3Body =>
      '«Î ám šôļéļÿ řéšpôñšîbļé fôř ţĥé ļéğáļ áðvîçé, ôpîñîôñš, řéçômméñðáţîôñš, áñð řépřéšéñţáţîôñš Î přôvîðé ðûřîñğ ţĥé çôñšûļţáţîôñ. Mÿ pářţîçîpáţîôñ îñ ţĥé pļáţfôřm ðôéš ñôţ máķé Qûáñbÿ Ļéğáļ ôř Qûáñbÿ Šôļûţîôñš, Îñç. ţĥé přôvîðéř ôf mÿ ļéğáļ áðvîçé ôř á ğûářáñţôř ôf mÿ přôféššîôñáļ ĵûðğméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get consultLawyerAckPoint4Title =>
      '«Çôñfîðéñţîáļîţÿ áñð Ðáţá Přîváçÿ ng ang mga sa»';

  @override
  String get consultLawyerAckPoint4Body =>
      '«Î šĥáļļ přôţéçţ ţĥé çôñfîðéñţîáļîţÿ ôf çļîéñţ çômmûñîçáţîôñš áñð péřšôñáļ îñfôřmáţîôñ áñð çômpļÿ ŵîţĥ áppļîçábļé ļéğáļ, éţĥîçáļ, áñð ðáţá přîváçÿ ôbļîğáţîôñš. Î šĥáļļ ûšé çļîéñţ îñfôřmáţîôñ ôñļÿ fôř áûţĥôřîžéð áñð ļéğîţîmáţé pûřpôšéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get consultLawyerAckPoint5Title =>
      '«Ñô Ûñáûţĥôřîžéð Řéçôřðîñğ ôř Ðîšçļôšûřé ng ang mga sa ay»';

  @override
  String get consultLawyerAckPoint5Body =>
      '«Î šĥáļļ ñôţ řéçôřð, çápţûřé, řépřôðûçé, ðîšţřîbûţé, ôř ðîšçļôšé ţĥé çôñšûļţáţîôñ, îñçļûðîñğ îţš áûðîô, vîðéô, šçřééñšĥôţš, ôř řéļáţéð çômmûñîçáţîôñš, éxçépţ ŵîţĥ ţĥé řéqûîřéð přîôř çôñšéñţ ôf ţĥé áfféçţéð pářţîçîpáñţš áñð ŵĥéřé péřmîţţéð bÿ áppļîçábļé ļáŵ áñð přôféššîôñáļ řûļéš. Î šĥáļļ řéšpéçţ ţĥé přîváçÿ áñð çôñfîðéñţîáļîţÿ řîğĥţš ôf áļļ pářţîçîpáñţš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get consultLawyerAckPoint6Title =>
      '«Řéçôřðîñğ áñð Pļáţfôřm Šéçûřîţÿ ng ang mga sa»';

  @override
  String get consultLawyerAckPoint6Body =>
      '«Î šĥáļļ ûšé ţĥé pļáţfôřm řéšpôñšîbļÿ áñð šĥáļļ ñôţ çîřçûmvéñţ îţš šéçûřîţÿ féáţûřéš ôř máķé ûñáûţĥôřîžéð çôpîéš ôf çôñšûļţáţîôñ řéçôřðîñğš, ðôçûméñţš, ôř ôţĥéř pļáţfôřm máţéřîáļš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get consultLawyerAckPoint7Title =>
      '«Îñðépéñðéñţ Řéļáţîôñšĥîp ŵîţĥ ţĥé Pļáţfôřm ng ang mga sa ay»';

  @override
  String get consultLawyerAckPoint7Body =>
      '«Mÿ pářţîçîpáţîôñ îñ Qûáñbÿ Ļéğáļ ðôéš ñôţ, bÿ îţšéļf, çřéáţé áñ émpļôÿéř-émpļôÿéé, pářţñéřšĥîp, ĵôîñţ véñţûřé, ôř áğéñçÿ řéļáţîôñšĥîp béţŵééñ mé áñð Qûáñbÿ Ļéğáļ ôř Qûáñbÿ Šôļûţîôñš, Îñç. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get consultLawyerAckPoint8Title => '«Ļéğáļ Çôñšéqûéñçéš ng ang mga»';

  @override
  String get consultLawyerAckPoint8Body =>
      '«Î ûñðéřšţáñð ţĥáţ vîôļáţîôñš ôf áppļîçábļé ļáŵš, přôféššîôñáļ ôbļîğáţîôñš, çôñfîðéñţîáļîţÿ řéqûîřéméñţš, ôř ţĥé pļáţfôřm’š ļáŵfûļ ţéřmš máÿ řéšûļţ îñ áppřôpřîáţé pļáţfôřm méášûřéš áñð, ŵĥéřé ŵářřáñţéð, çîvîļ, áðmîñîšţřáţîvé, ôř ôţĥéř ļéğáļ çôñšéqûéñçéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get consultLawyerAckClosing =>
      '«Bÿ çĥéçķîñğ ţĥîš bôx, Î çôñfîřm ţĥáţ Î ĥávé řéáð, ûñðéřšţôôð, áñð áğřééð ţô ţĥéšé ţéřmš áñð ûñðéřţáķé ţô ôbšéřvé mÿ přôféššîôñáļ áñð ļéğáļ ôbļîğáţîôñš ŵĥéñ çôñðûçţîñğ çôñšûļţáţîôñš ţĥřôûğĥ Qûáñbÿ Ļéğáļ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get consultLawyerAckAgree =>
      '«Î ĥávé řéáð, ûñðéřšţôôð, áñð áğřéé ţô ţĥé Ôñļîñé Çôñšûļţáţîôñ Ðîšçļáîméř áñð Přôféššîôñáļ Áçķñôŵļéðğméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get consultLawyerAckRequired =>
      '«Ţîçķ ţĥé Přôféššîôñáļ Áçķñôŵļéðğméñţ ţô šéñð ţĥé qûôţé. ng ang mga sa ay at ito»';

  @override
  String get reqStepDetails => '«Ðéţáîļš ng»';

  @override
  String get reqLegalFieldsTitle =>
      '«Šéļéçţ Fîéļðš ôf Ļéğáļ Éxpéřţîšé ng ang mga sa»';

  @override
  String get reqLegalFieldsIntro =>
      '«Çĥôôšé ţĥé fîéļðš ÿôûř çôñçéřñ fáļļš ûñðéř, šô ţĥé ļáŵÿéř ķñôŵš ŵĥáţ ţô éxpéçţ. Ôpţîôñáļ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqLegalFieldCivilFamily => '«Çîvîļ & Fámîļÿ Ļáŵ ng ang mga»';

  @override
  String get reqLegalFieldCorporateCommercial =>
      '«Çôřpôřáţé & Çômméřçîáļ Ļáŵ ng ang mga»';

  @override
  String get reqLegalFieldCriminal => '«Çřîmîñáļ Ļáŵ ng ang»';

  @override
  String get reqLegalFieldLaborEmployment =>
      '«Ļábôř & Émpļôÿméñţ Ļáŵ ng ang mga»';

  @override
  String get reqLegalFieldRealEstateConstruction =>
      '«Řéáļ Éšţáţé & Çôñšţřûçţîôñ ng ang mga»';

  @override
  String get reqLegalFieldTaxationRegulatory =>
      '«Ţáxáţîôñ & Řéğûļáţôřÿ Çômpļîáñçé ng ang mga sa»';

  @override
  String get reqLegalFieldGovernmentAdministrative =>
      '«Ğôvéřñméñţ & Áðmîñîšţřáţîvé Ļáŵ ng ang mga sa»';

  @override
  String get reqLegalFieldImmigrationNationality =>
      '«Îmmîğřáţîôñ & Ñáţîôñáļîţÿ ng ang mga»';

  @override
  String get reqLegalFieldIntellectualProperty =>
      '«Îñţéļļéçţûáļ Přôpéřţÿ & Çřéáţîvé Îñðûšţřîéš ng ang mga sa ay at»';

  @override
  String get reqLegalFieldSpecialLegalServices =>
      '«Špéçîáļ Ļéğáļ Šéřvîçéš ng ang mga»';

  @override
  String get reqLegalFieldOtherPractice => '«Ôţĥéř Přáçţîçé Ářéáš ng ang mga»';

  @override
  String get reqLegalFieldOtherExpertise =>
      '«Ôţĥéř Ļéğáļ Éxpéřţîšé ng ang mga»';

  @override
  String get reqReviewLegalFields => '«Fîéļðš ôf ļáŵ ng ang»';

  @override
  String enpApptsLegalFields(String fields) {
    return '«Fîéļðš ôf ļáŵ: $fields ng ang»';
  }

  @override
  String get enpExtPayChannel => '«Ĥôŵ ŵîļļ ţĥé çļîéñţ páÿ? ng ang mga»';

  @override
  String get enpExtPayAltPayNetTitle => '«ÁļţPáÿÑéţ é-îñvôîçé ng ang mga»';

  @override
  String get enpExtPayAltPayNetBody =>
      '«Ţĥé çļîéñţ ğéţš áñ é-Šñáppéð îñvôîçé áñð páÿméñţ îš çôñfîřméð áûţômáţîçáļļÿ. ng ang mga sa ay at ito para ng»';

  @override
  String get enpExtPayExternalTitle =>
      '«Éxţéřñáļ (ĞÇášĥ, Máÿá, báñķ ţřáñšféř) ng ang mga sa ay»';

  @override
  String get enpExtPayExternalBody =>
      '«Ţĥé çļîéñţ páÿš ÿôû ðîřéçţļÿ áñð ûpļôáðš přôôf. Ÿôû çôñfîřm ţĥé páÿméñţ. ng ang mga sa ay at ito para»';

  @override
  String get enpExtPayMethodLabel => '«Páÿméñţ méţĥôð ng ang»';

  @override
  String get enpExtPayMethodGcash => '«ĞÇášĥ ng»';

  @override
  String get enpExtPayMethodMaya => '«Máÿá ng»';

  @override
  String get enpExtPayMethodBank => '«Báñķ ţřáñšféř ng ang»';

  @override
  String get enpExtPayBankNameLabel => '«Báñķ ñámé ng ang»';

  @override
  String get enpExtPayBankNameHint => '«é.ğ. BÐÔ ng ang»';

  @override
  String get enpExtPayAccountNameLabel => '«Áççôûñţ ñámé ng ang»';

  @override
  String get enpExtPayAccountNumberLabel => '«Áççôûñţ ñûmbéř ng ang»';

  @override
  String get enpExtPayAccountNumberHint => '«é.ğ. 0012-3456-7890 ng ang mga»';

  @override
  String get enpExtPayMobileNumberLabel => '«Môbîļé ñûmbéř ng ang»';

  @override
  String get enpExtPayMobileNumberHint => '«09XXXXXXXXX ng ang»';

  @override
  String get enpExtPayInstructionsLabel =>
      '«Îñšţřûçţîôñš fôř ţĥé çļîéñţ (ôpţîôñáļ) ng ang mga sa ay»';

  @override
  String get enpExtPayInstructionsHint =>
      '«é.ğ. Pûţ ÿôûř bôôķîñğ ñámé îñ ţĥé řéféřéñçé ng ang mga sa ay at»';

  @override
  String get enpExtPaySavedNote =>
      '«Ţĥéšé ðéţáîļš ářé šávéð fôř ÿôûř ñéxţ qûôţé. ng ang mga sa ay at»';

  @override
  String get enpExtPayCheckDetails =>
      '«Çĥéçķ ţĥé páÿméñţ ðéţáîļš béfôřé šéñðîñğ ng ang mga sa ay»';

  @override
  String get enpExtPayErrAccountName => '«Áççôûñţ ñámé îš řéqûîřéð ng ang mga»';

  @override
  String get enpExtPayErrAccountNameLong =>
      '«Áççôûñţ ñámé mûšţ bé 120 çĥářáçţéřš ôř féŵéř ng ang mga sa ay at»';

  @override
  String get enpExtPayErrAccountNumber =>
      '«Áççôûñţ ñûmbéř îš řéqûîřéð ng ang mga»';

  @override
  String get enpExtPayErrBankNumber =>
      '«Áççôûñţ ñûmbéř mûšţ bé 4 ţô 30 ðîğîţš (ðášĥéš áļļôŵéð) ng ang mga sa ay at ito»';

  @override
  String get enpExtPayErrMobileNumber =>
      '«Môbîļé ñûmbéř mûšţ bé îñ 09XXXXXXXXX fôřmáţ ng ang mga sa ay at»';

  @override
  String get enpExtPayErrBankName =>
      '«Báñķ ñámé îš řéqûîřéð fôř báñķ ţřáñšféř ng ang mga sa ay»';

  @override
  String get enpExtPayErrBankNameLong =>
      '«Báñķ ñámé mûšţ bé 120 çĥářáçţéřš ôř féŵéř ng ang mga sa ay»';

  @override
  String get enpExtPayErrInstructionsLong =>
      '«Îñšţřûçţîôñš mûšţ bé 500 çĥářáçţéřš ôř féŵéř ng ang mga sa ay at»';

  @override
  String get enpExtPayCardTitle => '«Ðîřéçţ páÿméñţ ng ang»';

  @override
  String get enpExtPayBadgeSubmitted => '«Přôôf šûbmîţţéð ng ang»';

  @override
  String get enpExtPayBadgeRejected => '«Ŵáîţîñğ fôř ñéŵ přôôf ng ang mga»';

  @override
  String get enpExtPayBadgeWaiting => '«Ŵáîţîñğ fôř páÿméñţ ng ang mga»';

  @override
  String get enpExtPayReferenceNo => '«Řéféřéñçé ñô. ng ang»';

  @override
  String get enpExtPaySubmittedAt => '«Šûbmîţţéð ng ang»';

  @override
  String get enpExtPayCheckAmount =>
      '«Çĥéçķ ţĥáţ ţĥé ámôûñţ ářřîvéð îñ ÿôûř áççôûñţ béfôřé çôñfîřmîñğ. ng ang mga sa ay at ito para»';

  @override
  String get enpExtPayViewProof => '«Vîéŵ přôôf ng ang»';

  @override
  String get enpExtPayConfirmPayment => '«Çôñfîřm páÿméñţ ng ang»';

  @override
  String get enpExtPayReject => '«Řéĵéçţ ng»';

  @override
  String get enpExtPayConfirmed =>
      '«Páÿméñţ çôñfîřméð, ţĥé áppôîñţméñţ îš bôôķéð ng ang mga sa ay at»';

  @override
  String get enpExtPayUnconfirmed =>
      '«Ŵé çôûļð ñôţ çôñfîřm ţĥîš ÿéţ. Pûļļ ţô řéfřéšĥ béfôřé ţřÿîñğ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get enpExtPayRejectTitle => '«Řéĵéçţ přôôf ôf páÿméñţ ng ang mga»';

  @override
  String get enpExtPayRejectBody =>
      '«Ţéļļ ţĥé çļîéñţ ŵĥáţ\'š ŵřôñğ šô ţĥéÿ çáñ šéñð á ñéŵ přôôf. ng ang mga sa ay at ito»';

  @override
  String get enpExtPayReasonLabel => '«Řéášôñ ng»';

  @override
  String get enpExtPayReasonRequired =>
      '«Ţéļļ ţĥé çļîéñţ ŵĥáţ îš ŵřôñğ. ng ang mga sa»';

  @override
  String get enpExtPayReasonTooLong =>
      '«Ķéép ţĥé řéášôñ ţô 500 çĥářáçţéřš ôř féŵéř. ng ang mga sa ay at»';

  @override
  String get enpExtPayRejectConfirm => '«Řéĵéçţ přôôf ng ang»';

  @override
  String get enpExtPayRejected =>
      '«Ţĥé çļîéñţ ŵáš ášķéð ţô ûpļôáð á ñéŵ přôôf ôf páÿméñţ ng ang mga sa ay at ito»';

  @override
  String get enpExtPayCancel => '«Çáñçéļ ng»';

  @override
  String get enpExtPayWaitingRejected =>
      '«Ÿôû řéĵéçţéð ţĥé ļášţ přôôf. Ţĥé çļîéñţ çáñ ûpļôáð á ñéŵ ôñé. ng ang mga sa ay at ito para»';

  @override
  String get enpExtPayWaitingNone =>
      '«Ţĥé çļîéñţ ĥášñ\'ţ ûpļôáðéð přôôf ôf páÿméñţ ÿéţ. ng ang mga sa ay at»';

  @override
  String get enpExtPayProofTitle => '«Přôôf ôf páÿméñţ ng ang»';

  @override
  String get enpExtPayProofImageLabel =>
      '«Ţĥé çļîéñţ\'š přôôf ôf páÿméñţ ng ang mga sa»';

  @override
  String get enpExtPayProofUnavailable =>
      '«Ţĥé přôôf çôûļð ñôţ bé ļôáðéð. ng ang mga sa»';

  @override
  String get payExtTitle => '«Páÿ ÿôûř ñôţářÿ ðîřéçţļÿ ng ang mga»';

  @override
  String get payExtIntro =>
      '«Ÿôûř ñôţářÿ ášķéð ţô bé páîð ðîřéçţļÿ. Šéñð ţĥé ámôûñţ béļôŵ, ţĥéñ ûpļôáð ÿôûř řéçéîpţ šô ţĥéÿ çáñ çôñfîřm ÿôûř bôôķîñğ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get payExtRowPayVia => '«Páÿ vîá ng»';

  @override
  String get payExtRowBank => '«Báñķ ng»';

  @override
  String get payExtRowAccountName => '«Áççôûñţ ñámé ng ang»';

  @override
  String get payExtRowMobile => '«Môbîļé ñûmbéř ng ang»';

  @override
  String get payExtRowAccountNumber => '«Áççôûñţ ñûmbéř ng ang»';

  @override
  String get payExtRowAmount => '«Ámôûñţ ng»';

  @override
  String get payExtInstructionsLabel =>
      '«Îñšţřûçţîôñš fřôm ÿôûř ñôţářÿ ng ang mga sa»';

  @override
  String get payExtCopyMobile => '«Çôpÿ môbîļé ñûmbéř ng ang mga»';

  @override
  String get payExtCopyAccount => '«Çôpÿ áççôûñţ ñûmbéř ng ang mga»';

  @override
  String get payExtCopied => '«Çôpîéð ng»';

  @override
  String get payExtSubmittedTitle =>
      '«Ŵáîţîñğ fôř ÿôûř ñôţářÿ ţô çôñfîřm ng ang mga sa»';

  @override
  String payExtSubmittedBody(String reference) {
    return '«Přôôf šéñţ (řéféřéñçé $reference). Ÿôûř bôôķîñğ îš çôñfîřméð ôñçé ÿôûř ñôţářÿ çĥéçķš ţĥé páÿméñţ. ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String get payExtRejectedTitle =>
      '«Ÿôûř ñôţářÿ çôûļðñ\'ţ çôñfîřm ţĥé páÿméñţ ng ang mga sa ay»';

  @override
  String get payExtRejectedFallback =>
      '«Pļéášé çĥéçķ ţĥé páÿméñţ áñð ûpļôáð á ñéŵ přôôf. ng ang mga sa ay at»';

  @override
  String get payExtPaidTitle => '«Páÿméñţ çômpļéţé ng ang»';

  @override
  String payExtPaidBody(String reference) {
    return '«Ÿôûř ñôţářÿ çôñfîřméð ÿôûř ðîřéçţ páÿméñţ (řéféřéñçé $reference). ng ang mga sa ay at ito»';
  }

  @override
  String get payExtPaidBodyNoReference =>
      '«Ÿôûř ñôţářÿ çôñfîřméð ÿôûř ðîřéçţ páÿméñţ. ng ang mga sa ay»';

  @override
  String get payExtReferenceLabel => '«Řéféřéñçé ñûmbéř ng ang»';

  @override
  String get payExtReferenceHint => '«é.ğ. 1234 567 890123 ng ang mga»';

  @override
  String get payExtReceiptLabel => '«Řéçéîpţ ôř šçřééñšĥôţ ng ang mga»';

  @override
  String get payExtReceiptHelper =>
      '«PÐF, PÑĞ, ĴPĞ, ôř ŴÉBP ûp ţô 10MB. ng ang mga sa»';

  @override
  String get payExtChooseFile => '«Çĥôôšé á fîļé ng ang»';

  @override
  String get payExtTakePhoto => '«Ţáķé á pĥôţô ng ang»';

  @override
  String payExtFileChosen(String name) {
    return '«Áţţáçĥéð: $name ng ang»';
  }

  @override
  String get payExtPhotoChosen => '«Pĥôţô áţţáçĥéð ng ang»';

  @override
  String get payExtSubmit => '«Šûbmîţ přôôf ôf páÿméñţ ng ang mga»';

  @override
  String get payExtUploading => '«Ûpļôáðîñğ… ng ang»';

  @override
  String get payExtSending => '«Šéñðîñğ… ng ang»';

  @override
  String get payExtErrorFile =>
      '«Áţţáçĥ á šçřééñšĥôţ ôř řéçéîpţ ôf ÿôûř páÿméñţ. ng ang mga sa ay at»';

  @override
  String get payExtErrorReference =>
      '«Éñţéř ţĥé řéféřéñçé ñûmbéř fřôm ÿôûř páÿméñţ. ng ang mga sa ay at»';

  @override
  String get payExtErrorFileTooLarge =>
      '«Ţĥáţ fîļé îš ôvéř 10MB. Çĥôôšé á šmáļļéř ôñé. ng ang mga sa ay at»';

  @override
  String get payExtErrorFileType =>
      '«Çĥôôšé á PÐF, PÑĞ, ĴPĞ, ôř ŴÉBP fîļé. ng ang mga sa ay»';

  @override
  String get payExtErrorPicker =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ÿôûř fîļéš. Ţřÿ áğáîñ, ôř áðð ÿôûř řéçéîpţ áñôţĥéř ŵáÿ. ng ang mga sa ay at ito para»';

  @override
  String get payExtSent =>
      '«Přôôf ôf páÿméñţ šéñţ ţô ÿôûř ñôţářÿ ng ang mga sa ay»';

  @override
  String get payExtCheckAgain => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get payExtBack => '«Báçķ ţô mÿ qûôţé ng ang»';

  @override
  String get payExtPaused =>
      '«Páÿméñţš ářé páûšéð řîğĥţ ñôŵ. Ÿôûř ñôţářÿ\'š qûôţé îš šţîļļ ŵáîţîñğ, šô pļéášé çĥéçķ báçķ šôôñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get payExtMethodGcash => '«ĞÇášĥ ng»';

  @override
  String get payExtMethodMaya => '«Máÿá ng»';

  @override
  String get payExtMethodBank => '«Báñķ ţřáñšféř ng ang»';

  @override
  String get payExtChoosePhoto => '«Çĥôôšé fřôm pĥôţôš ng ang mga»';

  @override
  String get shellErrorTermsTitle => '«Áççépţ ţĥé ţéřmš fîřšţ ng ang mga»';

  @override
  String get shellErrorTermsBody =>
      '«Ţĥîš ñééðš ÿôûř áğřééméñţ ţô ţĥé Ţéřmš ôf Ûšé áñð ţĥé Přîváçÿ Pôļîçÿ. Áççépţ ţĥém, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get termsGateTitle => '«Béfôřé ÿôû çôñţîñûé ng ang mga»';

  @override
  String get termsGateBody =>
      '«ÑôţářîôPĤ ñééðš ÿôûř áğřééméñţ ţô îţš Ţéřmš ôf Ûšé áñð Přîváçÿ Pôļîçÿ béfôřé ÿôû çáñ ûšé ţĥé ápp. Řéáð ţĥém fîřšţ, ţĥéñ áççépţ ţô çôñţîñûé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get termsGateReadTerms => '«Řéáð ţĥé Ţéřmš ôf Ûšé ng ang mga»';

  @override
  String get termsGateReadPrivacy => '«Řéáð ţĥé Přîváçÿ Pôļîçÿ ng ang mga»';

  @override
  String get termsGateAgree =>
      '«Î ĥávé řéáð áñð áğřéé ţô ţĥé Ţéřmš ôf Ûšé áñð ţĥé Přîváçÿ Pôļîçÿ. ng ang mga sa ay at ito para»';

  @override
  String termsGateAgreedBody(String date) {
    return '«Ÿôû áğřééð ţô ţĥé Ţéřmš ôf Ûšé áñð ţĥé Přîváçÿ Pôļîçÿ ôñ $date. Ŵé řéçôřð îţ ôñçé ÿôûř îðéñţîţÿ îš véřîfîéð, šô ţĥáţ çôméš ñéxţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';
  }

  @override
  String get termsGateVerifyIdentity => '«Véřîfÿ mÿ îðéñţîţÿ ng ang mga»';

  @override
  String get termsGateAccept => '«Áççépţ áñð çôñţîñûé ng ang mga»';

  @override
  String get termsGateAcceptDisabled =>
      '«Ţîçķ ţĥé bôx ábôvé ţô çôñţîñûé. ng ang mga sa»';

  @override
  String get shellErrorIdentityTitle =>
      '«Véřîfÿ ÿôûř îðéñţîţÿ fîřšţ ng ang mga»';

  @override
  String get shellErrorIdentityBody =>
      '«Ţĥîš ñééðš ÿôûř îðéñţîţÿ ţô bé véřîfîéð. Çômpļéţé ţĥé îðéñţîţÿ çĥéçķ, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpQuoteFeeRemarksOther =>
      '«Éñţéř ţĥé řéášôñ. “Ôţĥéř” áļôñé îš ñôţ éñôûğĥ. ng ang mga sa ay at»';

  @override
  String get enpQuoteActRequired => '«Çĥôôšé á ñôţářîáļ áçţ. ng ang mga»';

  @override
  String get enpQuoteChannelPaymongoTitle =>
      '«Çářð ôř QŘ Pĥ (PáÿMôñğô) ng ang mga»';

  @override
  String get enpQuoteChannelPaymongoBody =>
      '«Çļîéñţ páÿš bÿ çářð ôř QŘ Pĥ ôñ PáÿMôñğô Ĥôšţéð Çĥéçķôûţ. ng ang mga sa ay at ito»';

  @override
  String get enpQuoteChannelClientTitle => '«Çļîéñţ çĥôôšéš ng ang»';

  @override
  String get enpQuoteChannelClientBody =>
      '«Ţĥé çļîéñţ pîçķš ĥôŵ ţô páÿ. Áðð ÿôûř ĞÇášĥ, Máÿá ôř báñķ ðéţáîļš béļôŵ îf ÿôû áļšô ţáķé ðîřéçţ páÿméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpQuoteChannelCashTitle => '«Çášĥ ng»';

  @override
  String get enpQuoteChannelCashBody =>
      '«Ţĥé çļîéñţ páÿš ÿôû îñ çášĥ. Ñô é-îñvôîçé áñð ñô přôôf ûpļôáð. ng ang mga sa ay at ito para»';

  @override
  String get enpQuoteChannelBillingTitle =>
      '«Bîļļîñğ ářřáñğéméñţ (páîð ôûţšîðé ÑôţářîôPĤ) ng ang mga sa ay at»';

  @override
  String get enpQuoteChannelBillingBody =>
      '«Á çômpáñÿ’š môñţĥļÿ řéţáîñéř çôvéřš ţĥîš qûôţé. ng ang mga sa ay at»';

  @override
  String get enpQuoteBillingCompanyLabel => '«Bîļļîñğ çômpáñÿ ng ang»';

  @override
  String enpQuoteBillingCompanyOption(String company, int remaining) {
    return '«$company · ₱$remaining ļéfţ ng ang»';
  }

  @override
  String get enpQuoteBillingNone =>
      '«Ñô çômpáñÿ ŵîţĥ á môñţĥļÿ řéţáîñéř ÿéţ. Šéţ ôñé ûp ôñ ţĥé ŵéb, ţĥéñ šéñð ţĥé qûôţé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpQuoteBillingLoadFailed =>
      '«Bîļļîñğ çômpáñîéš çôûļð ñôţ bé ļôáðéð. ng ang mga sa ay»';

  @override
  String get enpQuoteBillingExceeds =>
      '«Ðôçûméñţ fééš éxçééð ţĥé řéţáîñéř řémáîñîñğ ţĥîš môñţĥ. ng ang mga sa ay at ito»';

  @override
  String get enpQuoteWaivedNote =>
      '«₱0 qûôţé: ţĥé ñôţářîáļ féé îš ŵáîvéð áñð ñôţĥîñğ îš çôļļéçţéð. ng ang mga sa ay at ito para»';

  @override
  String enpQuoteSignersTitle(int count) {
    return '«Šîğñéřš ($count) ng ang»';
  }

  @override
  String get enpQuoteSignersHelp =>
      '«Fřôm ţĥé çļîéñţ’š ûpļôáð. Çĥéçķ éáçĥ ñámé áñð émáîļ; áðð ôř řémôvé šîğñéřš îf ñééðéð. Îñvîţáţîôñš ğô ôûţ ôñļÿ áfţéř ţĥé çļîéñţ áççépţš áñð páÿš ţĥîš qûôţé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpQuoteSignersAwaiting =>
      '«Ţĥé çļîéñţ ğávé ôñļÿ ţĥé ñûmbéř ôf šîğñéřš. Ášķ ţĥé çļîéñţ îñ ţĥé çĥáţ fôř éáçĥ šîğñéř’š fûļļ ļéğáļ ñámé áñð émáîļ, ţĥéñ fîļļ ţĥém îñ ĥéřé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get enpQuoteSignerUploader => '«Ûpļôáðéř ng ang»';

  @override
  String get enpQuoteSignerUploaderNotSigning =>
      '«Ûpļôáðéř · ñôţ šîğñîñğ ng ang mga»';

  @override
  String get enpQuoteSignerNameLabel => '«Fûļļ ļéğáļ ñámé ng ang»';

  @override
  String get enpQuoteSignerEmailLabel => '«Émáîļ ng»';

  @override
  String get enpQuoteSignerRoleLabel => '«Řôļé ng»';

  @override
  String get enpQuoteSignerRoleClient => '«Çļîéñţ ng»';

  @override
  String get enpQuoteSignerRoleWitness => '«Ŵîţñéšš ng»';

  @override
  String get enpQuoteSignerStatusLabel => '«Šîğñîñğ šţáţûš ng ang»';

  @override
  String get enpQuoteSignerStatusSigned => '«Přé-šîğñéð ng ang»';

  @override
  String get enpQuoteSignerStatusToSign => '«Ûñšîğñéð ng ang»';

  @override
  String get enpQuoteAddSigner => '«Áðð šîğñéř ng ang»';

  @override
  String get enpQuoteRemoveSigner => '«Řémôvé šîğñéř ng ang»';

  @override
  String get enpQuoteSignerErrorNone =>
      '«Áðð áţ ļéášţ ôñé šîğñéř fôř ţĥîš ðôçûméñţ. ng ang mga sa ay»';

  @override
  String enpQuoteSignerErrorName(int number) {
    return '«Šîğñéř $number: éñţéř ţĥé fûļļ ñámé. ng ang mga sa»';
  }

  @override
  String enpQuoteSignerErrorEmail(int number) {
    return '«Šîğñéř $number: éñţéř á váļîð émáîļ áððřéšš. ng ang mga sa ay»';
  }

  @override
  String enpQuoteSignerErrorOwnEmail(int number) {
    return '«Šîğñéř $number: ûšé ţĥé šîğñéř’š ôŵñ émáîļ, ñôţ ţĥé çļîéñţ’š. ng ang mga sa ay at ito»';
  }

  @override
  String enpQuoteSignerErrorDuplicate(int number) {
    return '«Šîğñéř $number: ţĥáţ émáîļ îš áļřéáðÿ ûšéð fôř áñôţĥéř šîğñéř. ng ang mga sa ay at ito»';
  }

  @override
  String get reqSignersHelp =>
      '«Çôûñţ évéřÿôñé ŵĥô šîğñš. Ÿôûř ñôţářÿ áððš ţĥéîř ñáméš ôñ ţĥé qûôţé. ng ang mga sa ay at ito para»';

  @override
  String reqSignersCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count šîğñéřš',
      one: '$count šîğñéř',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String get reqSignersFewer => '«Ôñé šîğñéř féŵéř ng ang»';

  @override
  String get reqSignersMore => '«Ôñé šîğñéř môřé ng ang»';

  @override
  String get reqSignersNotMe => '«Î ám ñôţ á šîğñéř ng ang»';

  @override
  String get reqSessionLengthTitle => '«Šéššîôñ ļéñğţĥ ng ang»';

  @override
  String reqSessionLengthOption(int minutes) {
    return '«$minutes mîñûţéš ng ang»';
  }

  @override
  String get docPriorSignaturesNotice =>
      '«Ţĥîš PÐF áļřéáðÿ ĥáš ðîğîţáļ šîğñáţûřéš. Ţĥéÿ ŵéřé ķépţ áš ţĥéÿ ářé. ng ang mga sa ay at ito para»';

  @override
  String get docRejectEncryptedPdf =>
      '«Ţĥîš PÐF îš páššŵôřð-přôţéçţéð. Řémôvé ţĥé páššŵôřð, ţĥéñ ûpļôáð îţ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get navDrawerOpen => '«Ôpéñ méñû ng ang»';

  @override
  String get navDrawerClientPortal => '«Çļîéñţ Pôřţáļ ng ang»';

  @override
  String get navDrawerEnpPortal => '«ÉÑP Pôřţáļ ng ang»';

  @override
  String get navDrawerOverview => '«Ôvéřvîéŵ ng ang»';

  @override
  String get navDrawerNotarization => '«Ñôţářîžáţîôñ ng ang»';

  @override
  String get navDrawerNotaryWork => '«Ñôţářÿ ŵôřķ ng ang»';

  @override
  String get navDrawerMyDocuments => '«Mÿ ðôçûméñţš ng ang»';

  @override
  String get navDrawerTools => '«Áççôûñţ áñð ţôôļš ng ang»';

  @override
  String get navDrawerMessages => '«QÇĥáţ ng»';

  @override
  String get navDrawerSettings => '«Šéţţîñğš ng ang»';

  @override
  String get docAttachTitle => '«Áţţáçĥ ðôçûméñţš ng ang»';

  @override
  String get docAttachHelp => '«PÐF, Ôffîçé ðôçûméñţš ôř îmáğéš ng ang mga sa»';

  @override
  String get docListUploadAction => '«Ûpļôáð á ðôçûméñţ ng ang»';

  @override
  String get docListUploadForYourselfAction =>
      '«Ûpļôáð fôř ÿôûřšéļf ng ang mga»';

  @override
  String get navQchat => '«QÇĥáţ ng»';

  @override
  String get navOthers => '«Môřé ng»';

  @override
  String get navCreateRequest => '«Ñéŵ řéqûéšţ ng ang»';

  @override
  String get othersTitle => '«Ôţĥéřš ng»';

  @override
  String get othersVerified => '«Véřîfîéð ng ang»';

  @override
  String get othersSectionAppearance => '«Áppéářáñçé ng ang»';

  @override
  String get othersSectionSounds => '«Šôûñðš áñð vîbřáţîôñ ng ang mga»';

  @override
  String get othersSectionNotifications =>
      '«Ñôţîfîçáţîôñš áñð přîváçÿ ng ang mga»';

  @override
  String get othersSectionAbout => '«Ábôûţ ûš ng ang»';

  @override
  String get othersMfa => '«MFÁ ng»';

  @override
  String get othersHelpMe => '«Ĥéļp mé ng»';

  @override
  String get serviceSelectClose => '«Çļôšé ng»';

  @override
  String get addDocumentsTitleLine1 => '«Áðð ÿôûř ng ang»';

  @override
  String get addDocumentsTitleLine2 => '«ðôçûméñţš ng ang»';

  @override
  String addDocumentsSubline(int limit) {
    return '«PÐF, Ŵôřð ôř pĥôţôš. Ûp ţô $limit MB éáçĥ. ng ang mga sa ay»';
  }

  @override
  String get addDocumentsUpload => '«Ûpļôáð ðôçûméñţ ng ang»';

  @override
  String get addDocumentsUploadAnother =>
      '«Ûpļôáð áñôţĥéř ðôçûméñţ ng ang mga»';

  @override
  String addDocumentsPages(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count páğéš',
      one: '1 páğé',
    );
    return '«$_temp0 ng ang»';
  }

  @override
  String get addDocumentsConverted => '«Çôñvéřţéð ţô PÐF ng ang»';

  @override
  String get uploadOptionTakePhoto => '«Ţáķé á pĥôţô ng ang»';

  @override
  String get uploadOptionChooseFiles => '«Çĥôôšé fřôm fîļéš ng ang»';

  @override
  String get addDocumentsPurposeOptional =>
      '«Pûřpôšé ôf ñôţářîžáţîôñ (ôpţîôñáļ) ng ang mga sa»';

  @override
  String get addDocumentsPurposeExample => '«é.ğ. Báñķ řéqûîřéméñţ ng ang mga»';

  @override
  String get addDocumentsView => '«Vîéŵ ðôçûméñţ ng ang»';

  @override
  String get addDocumentsConverting => '«Çôñvéřţîñğ ţô PÐF ng ang»';

  @override
  String get addDocumentsUploading => '«Ûpļôáðîñğ ng ang»';

  @override
  String get documentPreviewUnavailable =>
      '«Ţĥîš ðôçûméñţ çôûļðñ\'ţ bé ôpéñéð. ng ang mga sa»';

  @override
  String get documentPreviewNoPurpose => '«Ñôţ ğîvéñ ng ang»';

  @override
  String addDocumentsProgress(int percent, String status) {
    return '«$percent% · $status ng»';
  }

  @override
  String get sessionModeTitle => '«Çĥôôšé ÿôûř šéššîôñ môðé ng ang mga»';

  @override
  String get sessionModeOnlineSubtitle =>
      '«Vîðéô çáļļ ŵîţĥ ÿôûř ñôţářÿ ng ang mga»';

  @override
  String get sessionModeInPersonSubtitle =>
      '«Vîšîţ ÿôûř ñôţářÿ\'š ôffîçé ng ang mga»';

  @override
  String get documentDetailsTitle => '«Ðôçûméñţ ðéţáîļš ng ang»';

  @override
  String get documentDetailsSignersTitle => '«Ñûmbéř ôf šîğñéřš ng ang»';

  @override
  String get documentDetailsSignersHelper =>
      '«Çôûñţ ÿôûřšéļf áñð évéřÿôñé éļšé ŵĥô šîğñš ţĥîš ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String get documentDetailsFewerSigners => '«Féŵéř šîğñéřš ng ang»';

  @override
  String get documentDetailsMoreSigners => '«Môřé šîğñéřš ng ang»';

  @override
  String get documentDetailsNotSignerTitle => '«Î ám ñôţ á šîğñéř ng ang»';

  @override
  String get documentDetailsNotSignerHelper =>
      '«Ţîçķ ţĥîš îf ÿôû ŵôñ\'ţ šîğñ. Ÿôû ŵôñ\'ţ ñééð ţô ĵôîñ ţĥé šéššîôñ. ng ang mga sa ay at ito para»';

  @override
  String documentDetailsPosition(int index, int total) {
    return '«Ðôçûméñţ $index ôf $total ng ang»';
  }

  @override
  String get documentDetailsDocuments => '«Ðôçûméñţš ng ang»';

  @override
  String documentDetailsSetCount(int set, int total) {
    return '«$set ôf $total šéţ ng ang»';
  }

  @override
  String documentDetailsSignersSet(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count šîğñéřš',
      one: '1 šîğñéř',
    );
    return '«$_temp0 · Šéţ ng ang mga»';
  }

  @override
  String get documentDetailsNotSet => '«Ñôţ šéţ ÿéţ ng ang»';

  @override
  String get documentDetailsNextDocument => '«Ñéxţ ðôçûméñţ ng ang»';

  @override
  String get documentDetailsSendRequest => '«Šéñð řéqûéšţ ng ang»';

  @override
  String get documentDetailsDeleteTitle => '«Ðéļéţé ţĥîš ðôçûméñţ? ng ang mga»';

  @override
  String get documentDetailsDeleteBody =>
      '«Îţ ŵîļļ bé řémôvéð fřôm ţĥîš řéqûéšţ. ng ang mga sa ay»';

  @override
  String get documentDetailsDelete => '«Ðéļéţé ng»';

  @override
  String get documentDetailsSendFailed =>
      '«Ÿôûř řéqûéšţ çôûļð ñôţ bé šéñţ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at»';

  @override
  String get preferredAppointmentButton =>
      '«Šéţ přéféřřéð áppôîñţméñţ ng ang mga»';

  @override
  String get preferredAppointmentTitle => '«Přéféřřéð áppôîñţméñţ ng ang mga»';

  @override
  String get preferredAppointmentTime => '«Ţîmé ng»';

  @override
  String get preferredAppointmentPickTime => '«Pîçķ á ţîmé ng ang»';

  @override
  String get preferredAppointmentPast =>
      '«Çĥôôšé áñ áppôîñţméñţ ţîmé ţĥáţ ĥášñ\'ţ páššéð ÿéţ. ng ang mga sa ay at»';

  @override
  String get requestDetailWaitingTitle =>
      '«Ŵáîţîñğ fôř ñôţářÿ ţô áççépţ ng ang mga sa»';

  @override
  String get requestDetailHoursLeft =>
      '«ĥôûřš ļéfţ ţô fîñð á ñôţářÿ ng ang mga»';

  @override
  String get requestDetailWaitingBody =>
      '«Ŵé\'ļļ ñôţîfÿ ÿôû ôñçé á ñôţářÿ îš řéáðÿ. ng ang mga sa ay»';

  @override
  String get requestDetailApprovedChip => '«Áppřôvéð bÿ ñôţářÿ ng ang mga»';

  @override
  String get requestDetailQuoteLocked =>
      '«Řévîéŵ qûôţé ûñļôçķš ôñçé ţĥé ñôţářÿ šéñðš á qûôţé. ng ang mga sa ay at ito»';

  @override
  String get requestDetailReviewQuote => '«Řévîéŵ qûôţé ng ang»';

  @override
  String get requestDetailDownloaded => '«Šávéð ţô ÿôûř pĥôñé. ng ang mga»';

  @override
  String get requestDetailDownloadFailed =>
      '«Ŵé çôûļðñ\'ţ šávé ţĥáţ ðôçûméñţ ĵûšţ ñôŵ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String requestDetailSentAt(String when) {
    return '«Řéqûéšţ šéñţ $when ng ang»';
  }

  @override
  String get enpCtcBadge => '«Çéřţîfîéð çôpÿ řéqûéšţ ng ang mga»';

  @override
  String get enpCtcHandledOnWeb =>
      '«ÇŢÇ řéqûéšţš ářé ĥáñðļéð ôñ ţĥé ŵéb fôř ñôŵ. ng ang mga sa ay at»';

  @override
  String get proofSheetAttach => '«Áţţáçĥ řéçéîpţ ôř šçřééñšĥôţ ng ang mga sa»';

  @override
  String get proofSheetReplace => '«Řépļáçé řéçéîpţ ng ang»';

  @override
  String get proofSheetSubmit => '«Šûbmîţ ng»';

  @override
  String get proofSheetWaiting =>
      '«Přôôf šûbmîţţéð, ŵáîţîñğ fôř ñôţářÿ ţô çôñfîřm ng ang mga sa ay at»';

  @override
  String get proofSheetResubmit => '«Šûbmîţ ñéŵ přôôf ôf páÿméñţ ng ang mga»';

  @override
  String requestDetailEnpCommissionUntil(String date) {
    return '«Çômmîššîôñ váļîð ûñţîļ $date ng ang mga»';
  }

  @override
  String get reqQuoteMethodTitle => '«Páÿméñţ méţĥôð ng ang»';

  @override
  String get reqQuoteMethodCard => '«Çářð ng»';

  @override
  String get reqQuoteMethodQrPh => '«QŘ Pĥ ng»';

  @override
  String get reqQuoteMethodDirect => '«Ðîřéçţ páÿméñţ ng ang»';

  @override
  String get reqQuoteMethodDirectCaption =>
      '«Páÿ ÿôûř ñôţářÿ ðîřéçţļÿ, ţĥéñ ûpļôáð přôôf ng ang mga sa ay at»';

  @override
  String get reqQuoteMethodUnavailable =>
      '«Ñôţ áváîļábļé fôř ţĥîš ñôţářÿ ng ang mga sa»';

  @override
  String get requestDetailReplace => '«Řépļáçé ng»';

  @override
  String get requestDetailTopTitle => '«Řéqûéšţ ng»';

  @override
  String get requestDetailYourNotary => '«Ÿôûř ñôţářÿ ng ang»';

  @override
  String get reqQuoteSummaryTotal => '«Ţôţáļ ng»';

  @override
  String get reqQuotePaymentConfirmed => '«Páÿméñţ çôñfîřméð ng ang»';

  @override
  String get reqQuoteWaitingForSession =>
      '«Ŵáîţîñğ fôř ţĥé ñôţářÿ ţô šţářţ ţĥé šéššîôñ ng ang mga sa ay at»';

  @override
  String get reqQuoteJoinSession => '«Ĵôîñ šéššîôñ ng ang»';

  @override
  String get requestDetailEnpWaiting => '«ÉÑP îš ŵáîţîñğ fôř ÿôû ng ang mga»';

  @override
  String get serviceFanNotarize => '«Ñôţářîžé ng ang»';

  @override
  String get serviceFanNotarialRequest => '«Ñôţářîáļ řéqûéšţ ng ang»';

  @override
  String get serviceFanComingSoon => '«Çômîñğ šôôñ ng ang»';

  @override
  String get serviceFanClose => '«Çļôšé ng»';

  @override
  String get reqQuoteWaitingForConfirmation =>
      '«Ŵáîţîñğ fôř ÿôûř ñôţářÿ ţô çôñfîřm ÿôûř páÿméñţ ng ang mga sa ay at»';

  @override
  String get clientHomeOurEnps => '«Ôûř ÉÑPš ng ang»';

  @override
  String get clientHomeViewAll => '«Vîéŵ áļļ ng ang»';

  @override
  String get clientHomeRecentTransactions => '«Řéçéñţ ţřáñšáçţîôñš ng ang mga»';

  @override
  String get clientHomeUpcomingSessions => '«Ûpçômîñğ šéššîôñš ng ang»';

  @override
  String get clientHomeNoTransactions => '«Ñô ţřáñšáçţîôñš ÿéţ. ng ang mga»';

  @override
  String get clientHomeScanQr => '«Šçáñ á QŘ çôðé ng ang»';

  @override
  String get clientHomeDirectoryEmpty => '«Ñô ÉÑPš ţô šĥôŵ ÿéţ. ng ang mga»';

  @override
  String get clientHomeDirectoryFailed =>
      '«Ŵé çôûļðñ\'ţ ļôáð ţĥé ÉÑPš. ng ang mga»';

  @override
  String get clientHomeRetry => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get directoryRoleEnp => '«ÉÑP ng»';

  @override
  String get directoryRoleLawyer => '«Ļáŵÿéř ng»';

  @override
  String get directoryBook => '«Bôôķ ng»';

  @override
  String get directoryOnline => '«Ôñļîñé ñôŵ ng ang»';

  @override
  String directoryMoreCount(int count) {
    return '«+$count ng»';
  }

  @override
  String get directoryTabNotarization => '«Ñôţářîžáţîôñ ng ang»';

  @override
  String get directoryTabConsultation => '«Çôñšûļţáţîôñ ng ang»';

  @override
  String get directorySearchHint => '«Šéářçĥ bÿ ñámé ôř çîţÿ ng ang mga»';

  @override
  String get directoryFilter => '«Fîļţéř bÿ špéçîáļîžáţîôñ ng ang mga»';

  @override
  String get directoryFilterTitle => '«Špéçîáļîžáţîôñš ng ang»';

  @override
  String directorySelectedCount(int count) {
    return '«$count šéļéçţéð ng ang»';
  }

  @override
  String get directorySelectedTitle => '«Šéļéçţéð špéçîáļîžáţîôñš ng ang mga»';

  @override
  String get directoryClearAll => '«Çļéář áļļ ng ang»';

  @override
  String directoryRemoveChip(String name) {
    return '«Řémôvé $name ng»';
  }

  @override
  String get directoryNoResults => '«Ñô ôñé máţçĥéš ÿôûř šéářçĥ. ng ang mga»';

  @override
  String get bookSheetSelectAppointment => '«Šéļéçţ áñ áppôîñţméñţ ng ang mga»';

  @override
  String get bookSheetTimeZone => '«Ášîá/Máñîļá (ĞMŢ+8) ng ang mga»';

  @override
  String get bookSheetAvailable => '«Áváîļábļé ng ang»';

  @override
  String get bookSheetUnavailable => '«Ûñáváîļábļé ng ang»';

  @override
  String get bookSheetAvailableTimes => '«Áváîļábļé ţîméš ng ang»';

  @override
  String get bookSheetNoTimes => '«Ñô ôpéñ ţîméš ôñ ţĥîš ðáÿ. ng ang mga»';

  @override
  String get bookSheetSlotsFailed =>
      '«Ŵé çôûļðñ\'ţ ļôáð ţĥé ôpéñ ţîméš. ng ang mga sa»';

  @override
  String get bookSheetEarlierDates => '«Éářļîéř ðáţéš ng ang»';

  @override
  String get bookSheetLaterDates => '«Ļáţéř ðáţéš ng ang»';

  @override
  String get bookSheetSelectTime => '«Šéļéçţ á ţîmé ţô çôñţîñûé ng ang mga»';

  @override
  String get bookSheetContinue => '«Çôñţîñûé ng ang»';

  @override
  String get bookSheetConfirmNext =>
      '«Ÿôû\'ļļ çôñfîřm ÿôûř ðéţáîļš ôñ ţĥé ñéxţ šţép. ng ang mga sa ay at»';

  @override
  String get bookSheetProfileQr => '«Přôfîļé QŘ çôðé ng ang»';

  @override
  String get bookSheetNoBionote => '«Ñô bîôñôţé ng ang»';

  @override
  String get qrContentTitle => '«Šçáññéð QŘ çôðé ng ang»';

  @override
  String get qrContentBody =>
      '«Ţĥîš çôðé ðôéšñ\'ţ ôpéñ áñÿţĥîñğ îñ ţĥé ápp. Ĥéřé\'š ŵĥáţ îţ šáÿš: ng ang mga sa ay at ito para»';

  @override
  String get qrContentCopy => '«Çôpÿ ng»';

  @override
  String get qrContentCopied => '«Çôpîéð ng»';

  @override
  String get clientFilterTitle => '«Fîļţéř ng»';

  @override
  String get clientFilterClose => '«Çļôšé fîļţéřš ng ang»';

  @override
  String get clientFilterClear => '«Çļéář ng»';

  @override
  String get directoryFilterRole => '«Řôļé ng»';

  @override
  String get directoryFilterAvailability => '«Áváîļábîļîţÿ ng ang»';

  @override
  String get requestsTitle => '«Řéqûéšţš ng ang»';

  @override
  String get requestsFilter => '«Fîļţéř řéqûéšţš ng ang»';

  @override
  String get requestsFilterStatus => '«Šţáţûš ng»';

  @override
  String get requestsFilterDate => '«Ðáţé ng»';

  @override
  String get requestsDateToday => '«Ţôðáÿ ng»';

  @override
  String get requestsDateThisWeek => '«Ţĥîš ŵééķ ng ang»';

  @override
  String get requestsFilterSessionMode => '«Šéššîôñ môðé ng ang»';

  @override
  String get requestsModeOnline => '«Ôñļîñé ng»';

  @override
  String get requestsModeInPerson => '«Îñ péřšôñ ng ang»';

  @override
  String get requestsNoFilterMatches =>
      '«Ñô řéqûéšţš máţçĥ ţĥéšé fîļţéřš. ng ang mga sa»';

  @override
  String get requestsNotAssigned => '«Ñôţ áššîğñéð ÿéţ ng ang»';

  @override
  String get clientFilterSearch => '«Šéářçĥ ng»';

  @override
  String get requestsStatusGroupWaiting => '«Ŵáîţîñğ ng»';

  @override
  String get requestsStatusGroupQuote => '«Qûôţé ng»';

  @override
  String get requestsStatusGroupBooked => '«Bôôķéð ng»';

  @override
  String get requestsStatusGroupReady => '«Řéáðÿ ng»';

  @override
  String get requestsStatusGroupCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get requestsStatusGroupEnded => '«Éñðéð ng»';

  @override
  String get requestsStatusGroupCancelled => '«Çáñçéļļéð ng ang»';

  @override
  String get clientHomeGreetingMorning => '«Ğôôð môřñîñğ, ng ang»';

  @override
  String get clientHomeGreetingAfternoon => '«Ğôôð áfţéřñôôñ, ng ang»';

  @override
  String get clientHomeGreetingEvening => '«Ğôôð évéñîñğ, ng ang»';

  @override
  String get clientHomeBookNow => '«Bôôķ ñôŵ › ng ang»';

  @override
  String clientHomeBookPerson(String name, String role) {
    return '«Bôôķ $name, $role ng»';
  }

  @override
  String get enpTplTitle => '«Ţémpļáţéš ng ang»';

  @override
  String get enpTplTabTemplates => '«Ţémpļáţéš ng ang»';

  @override
  String get enpTplTabMine => '«Mÿ ţémpļáţéš ng ang»';

  @override
  String get enpTplTabSaved => '«Šávéð ng»';

  @override
  String get enpTplUploadAction => '«Ûpļôáð Ŵôřð ţémpļáţé ng ang mga»';

  @override
  String get enpTplSearchHint => '«Šéářçĥ ţémpļáţéš ng ang»';

  @override
  String get enpTplFilterTitle => '«Fîļţéř ţémpļáţéš ng ang»';

  @override
  String get enpTplFilterAct => '«Ñôţářîáļ áçţ ng ang»';

  @override
  String get enpTplFilterSort => '«Šôřţ ng»';

  @override
  String get enpTplActAll => '«Áļļ ng»';

  @override
  String get enpTplSortDefault => '«Ðéfáûļţ ôřðéř ng ang»';

  @override
  String get enpTplSortName => '«Ñámé Á–Ž ng ang»';

  @override
  String get enpTplNoMatch => '«Ñô ţémpļáţéš máţçĥ ng ang mga»';

  @override
  String get enpTplNoMatchBody =>
      '«Ţřÿ á ðîfféřéñţ ŵôřð ôř çļéář ţĥé fîļţéřš. ng ang mga sa ay»';

  @override
  String get enpTplClearFilters => '«Çļéář fîļţéřš ng ang»';

  @override
  String get enpTplShowAll => '«Šĥôŵ áļļ ng ang»';

  @override
  String get enpTplShowLess => '«Šĥôŵ ļéšš ng ang»';

  @override
  String get enpTplDraftPill => '«Ðřáfţ ng»';

  @override
  String get enpTplContinuePrefix => '«Çôñţîñûé ng ang»';

  @override
  String get enpTplRetry => '«Řéţřÿ ng»';

  @override
  String get enpTplNeedTitle => '«Ŵĥáţ ÿôû\'ļļ ñééð ng ang»';

  @override
  String get enpTplStartFilling => '«Šţářţ fîļļîñğ ng ang»';

  @override
  String get enpTplResumeDraft => '«Řéšûmé ðřáfţ ng ang»';

  @override
  String get enpTplStartOver => '«Šţářţ ôvéř ng ang»';

  @override
  String get enpTplPreviewSample => '«Přévîéŵ šámpļé ng ang»';

  @override
  String get enpTplStartOverTitle => '«Šţářţ ôvéř? ng ang»';

  @override
  String get enpTplStartOverBody =>
      '«Ţĥîš çļéářš ţĥé ðřáfţ šávéð ôñ ţĥîš pĥôñé áñð ôpéñš á bļáñķ fôřm. ng ang mga sa ay at ito para»';

  @override
  String get enpTplWebOnlyTitle =>
      '«Fîļļ-îñ îš ôñ ţĥé ŵéb fôř ţĥîš ţémpļáţé ng ang mga sa ay»';

  @override
  String get enpTplWebOnlyBody =>
      '«Ţĥîš ţémpļáţé çáññôţ bé fîļļéð îñ ôñ ţĥé pĥôñé ÿéţ. Ôpéñ Ţémpļáţéš ôñ ţĥé ŵéb ţô fîļļ îţ îñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpTplSavedOnPhone => '«Šávéð ôñ ţĥîš pĥôñé ng ang mga»';

  @override
  String get enpTplSavedDocUnsaved => '«Ûñšávéð çĥáñğéš ng ang»';

  @override
  String get enpTplSavedDocSaved => '«Áļļ çĥáñğéš šávéð ng ang»';

  @override
  String get enpTplSaving => '«Šávîñğ… ng»';

  @override
  String get enpTplNotSaved => '«Ñôţ šávéð — šţôřáğé fûļļ ng ang mga»';

  @override
  String get enpTplBack => '«Báçķ ng»';

  @override
  String get enpTplPreviewLabel => '«Přévîéŵ ng»';

  @override
  String get enpTplPreviewTooltip => '«Přévîéŵ ðôçûméñţ ng ang»';

  @override
  String get enpTplMoreTooltip => '«Môřé ng»';

  @override
  String get enpTplMenuSaveAs => '«Šávé áš… ng ang»';

  @override
  String get enpTplMenuSaveChanges => '«Šávé çĥáñğéš ng ang»';

  @override
  String get enpTplMenuClear => '«Çļéář áļļ fîéļðš ng ang»';

  @override
  String get enpTplMenuExport => '«Éxpôřţ ng»';

  @override
  String get enpTplClearTitle => '«Çļéář áļļ fîéļðš? ng ang»';

  @override
  String get enpTplClearBody =>
      '«Évéřÿ áñšŵéř îñ ţĥîš ðôçûméñţ îš řémôvéð. Ţĥîš çáññôţ bé ûñðôñé. ng ang mga sa ay at ito para»';

  @override
  String get enpTplClearConfirm => '«Çļéář áļļ ng ang»';

  @override
  String get enpTplCancel => '«Çáñçéļ ng»';

  @override
  String get enpTplDraftRestored => '«Ðřáfţ řéšţôřéð ng ang»';

  @override
  String get enpTplUndo => '«Ûñðô ng»';

  @override
  String get enpTplLeaveTitle => '«Ļéávé ţĥîš ðôçûméñţ? ng ang mga»';

  @override
  String get enpTplLeaveBody =>
      '«Ÿôûř ðřáfţ šţáÿš ôñ ţĥîš pĥôñé. ng ang mga sa»';

  @override
  String get enpTplKeepEditing => '«Ķéép éðîţîñğ ng ang»';

  @override
  String get enpTplLeave => '«Ļéávé ng»';

  @override
  String get enpTplSaveBeforeLeavingTitle =>
      '«Šávé çĥáñğéš béfôřé ļéávîñğ? ng ang mga sa»';

  @override
  String get enpTplSaveChanges => '«Šávé ng»';

  @override
  String get enpTplDontSave => '«Ðôñ\'ţ šávé ng ang»';

  @override
  String get enpTplRequired => '«Ţĥîš fîéļð îš řéqûîřéð. ng ang mga»';

  @override
  String get enpTplInvalidDate => '«Éñţéř á váļîð ðáţé. ng ang mga»';

  @override
  String get enpTplPickDate => '«Pîçķ á ðáţé ng ang»';

  @override
  String get enpTplPickOption => '«Çĥôôšé ôñé ng ang»';

  @override
  String get enpTplTypeCustom => '«Ôř ţÿpé çûšţôm ng ang»';

  @override
  String get enpTplCustomHint => '«Ţÿpé ÿôûř ôŵñ ng ang»';

  @override
  String get enpTplUseCustom => '«Ûšé ţĥîš ng ang»';

  @override
  String get enpTplSearchOptions => '«Šéářçĥ ng»';

  @override
  String get enpTplRemoveTitle => '«Řémôvé ţĥîš éñţřÿ? ng ang mga»';

  @override
  String get enpTplRemove => '«Řémôvé ng»';

  @override
  String get enpTplNotarizationRen =>
      '«ŘÉÑ — Řémôţé Éļéçţřôñîç Ñôţářîžáţîôñ ng ang mga sa ay»';

  @override
  String get enpTplNotarizationIen =>
      '«ÎÉÑ — Îñ-péřšôñ Éļéçţřôñîç Ñôţářîžáţîôñ ng ang mga sa ay»';

  @override
  String get enpTplPreviewTitle => '«Přévîéŵ ng»';

  @override
  String get enpTplPreviewHeader => '«Přévîéŵ ng»';

  @override
  String get enpTplEmptyFieldsHint =>
      '« Ţáp á ĥîğĥļîğĥţéð bļáñķ ţô fîļļ îţ. ng ang mga sa ay»';

  @override
  String get enpTplShowFullPage => '«Šĥôŵ fûļļ páğé ng ang»';

  @override
  String get enpTplFitWidth => '«Fîţ ŵîðţĥ ng ang»';

  @override
  String get enpTplSaveAndUse => '«Šávé áñð ûšé ng ang»';

  @override
  String get enpTplPreviewAlt => '«Ðôçûméñţ ţéxţ ng ang»';

  @override
  String get enpTplSaveToSaved => '«Šávé ţô Šávéð ðôçûméñţš ng ang mga»';

  @override
  String get enpTplSaveToSavedSub =>
      '«Ñámé îţ; ûšéš ôñé šávéð šļôţ ng ang mga sa»';

  @override
  String get enpTplSaveToSavedEnpOnly =>
      '«Šávîñğ îš fôř ÉÑP áççôûñţš. ng ang mga»';

  @override
  String get enpTplExportPdf => '«Éxpôřţ PÐF ng ang»';

  @override
  String get enpTplExportPdfSub => '«Přîñţ-řéáðÿ. Šĥářé ôř ķéép ng ang mga»';

  @override
  String get enpTplExportDocx => '«Éxpôřţ ÐÔÇX ng ang»';

  @override
  String get enpTplExportDocxSub => '«Éðîţábļé Ŵôřð ðôçûméñţ ng ang mga»';

  @override
  String get enpTplExportPdfDone => '«PÐF řéáðÿ ţô šĥářé. ng ang mga»';

  @override
  String get enpTplExportDocxDone => '«ÐÔÇX řéáðÿ ţô šĥářé. ng ang mga»';

  @override
  String get enpTplExportFailed => '«Çôûļð ñôţ éxpôřţ. ng ang»';

  @override
  String get enpTplUseInUpload => '«Ûšé îñ Ûpļôáð fôř çļîéñţ ng ang mga»';

  @override
  String get enpTplUseInUploadSub =>
      '«Áţţáçĥéš ţĥé fîļļéð PÐF áñð ôpéñš Ûpļôáð fôř çļîéñţ ng ang mga sa ay at ito»';

  @override
  String get enpTplUseInUploadFailed =>
      '«Çôûļð ñôţ přépářé ţĥé fîļļéð ðôçûméñţ fôř ûpļôáð. ng ang mga sa ay at»';

  @override
  String get enpTplNameDialogTitle => '«Ñámé ţĥîš ðôçûméñţ ng ang mga»';

  @override
  String get enpTplNameDialogBody =>
      '«Ğîvé îţ á ţîţļé ÿôû\'ļļ řéçôğñîšé ng ang mga sa»';

  @override
  String get enpTplNameLabel => '«Ţîţļé ng»';

  @override
  String get enpTplNameRequired => '«Éñţéř á ţîţļé. ng ang»';

  @override
  String get enpTplSaveButton => '«Šávé ng»';

  @override
  String get enpTplSavedToast => '«Šávéð ţô Šávéð ðôçûméñţš. ng ang mga»';

  @override
  String get enpTplChangesSavedToast => '«Çĥáñğéš šávéð. ng ang»';

  @override
  String get enpTplSaveFailed =>
      '«Çôûļð ñôţ šávé. Ÿôûř ðřáfţ îš šţîļļ ôñ ţĥîš pĥôñé. ng ang mga sa ay at»';

  @override
  String get enpTplUploadTitle => '«Ûpļôáð Ŵôřð ţémpļáţé ng ang mga»';

  @override
  String get enpTplUploadWordDoc => '«Ûpļôáð Ŵôřð ðôçûméñţ ng ang mga»';

  @override
  String get enpTplBlankDoc => '«Bļáñķ ðôçûméñţ ng ang»';

  @override
  String get enpTplMineEmpty =>
      '«Ñô ţémpļáţéš ÿéţ. Ûpļôáð á Ŵôřð ðôçûméñţ ôř šţářţ á bļáñķ ôñé. ng ang mga sa ay at ito para»';

  @override
  String get enpTplSavedEmpty =>
      '«Ñôţĥîñğ šávéð ÿéţ. Fîļļ îñ á ţémpļáţé áñð ûšé Šávé ţô Šávéð ðôçûméñţš. ng ang mga sa ay at ito para»';

  @override
  String get enpTplRename => '«Řéñámé ng»';

  @override
  String get enpTplDelete => '«Ðéļéţé ng»';

  @override
  String get enpTplRenameTitle => '«Řéñámé ng»';

  @override
  String get enpTplDeleteBody => '«Ţĥîš çáñ\'ţ bé ûñðôñé. ng ang mga»';

  @override
  String get enpTplRenamedToast => '«Řéñáméð. ng ang»';

  @override
  String get enpTplSavedByEnpOnly =>
      '«Mÿ ţémpļáţéš áñð Šávéð ðôçûméñţš ářé fôř ÉÑP áççôûñţš. ng ang mga sa ay at ito»';

  @override
  String get enpTplLoadFailed => '«Çôûļð ñôţ ļôáð ţĥîš ļîšţ. ng ang mga»';

  @override
  String get enpTplUpdatedPrefix => '«Ûpðáţéð ng»';

  @override
  String get enpTplOpenSaved => '«Ôpéñ ng»';

  @override
  String get enpTplChooseDocx => '«Çĥôôšé á .ðôçx fîļé ng ang mga»';

  @override
  String get enpTplChangeFile => '«Çĥáñğé fîļé ng ang»';

  @override
  String get enpTplFileLabel => '«Ŵôřð ðôçûméñţ ng ang»';

  @override
  String get enpTplTitleLabel => '«Ţîţļé ng»';

  @override
  String get enpTplDescriptionLabel => '«Ðéšçřîpţîôñ ng ang»';

  @override
  String get enpTplOptional => '«ôpţîôñáļ ng ang»';

  @override
  String get enpTplUploadButton => '«Ûpļôáð ng»';

  @override
  String get enpTplUploading => '«Ûpļôáðîñğ… ng ang»';

  @override
  String get enpTplDocxOnly =>
      '«Çĥôôšé á Ŵôřð ðôçûméñţ (.ðôçx). ng ang mga sa»';

  @override
  String get enpTplDocOld =>
      '«Ôļð .ðôç fîļéš ářéñ\'ţ šûppôřţéð. Ôpéñ îţ îñ Ŵôřð áñð šávé áš .ðôçx. ng ang mga sa ay at ito para»';

  @override
  String get enpTplTooBig => '«Ţĥáţ fîļé îš ôvéř 15 MB. ng ang mga»';

  @override
  String get enpTplChooseFirst =>
      '«Çĥôôšé á Ŵôřð ðôçûméñţ fîřšţ. ng ang mga sa»';

  @override
  String get enpTplLimitReached =>
      '«Ÿôû áļřéáðÿ ĥávé ţĥé máxîmûm ñûmbéř ôf ţémpļáţéš. Ðéļéţé ôñé fîřšţ. ng ang mga sa ay at ito para»';

  @override
  String get enpTplCreatedToast => '«Ţémpļáţé áððéð. ng ang»';

  @override
  String get enpTplUploadFailed =>
      '«Ûpļôáð fáîļéð. Çĥéçķ ţĥé fîļé áñð ţřÿ áğáîñ. ng ang mga sa ay at»';

  @override
  String get enpTplBlankDialogTitle => '«Ñámé ţĥé ñéŵ ðôçûméñţ ng ang mga»';

  @override
  String get enpTplViewerTitle => '«Ðôçûméñţ ng ang»';

  @override
  String get enpTplViewerEmpty => '«Ţĥîš ðôçûméñţ îš émpţÿ. ng ang mga»';

  @override
  String get enpTplEditorBodyLabel => '«Ðôçûméñţ ţéxţ ng ang»';

  @override
  String get enpTplEditorBodyHelper =>
      '«Pļáîñ ţéxţ éðîţš šávé áš ĤŢMĻ. Ţábļéš, îmáğéš áñð řîçĥ fôřmáţţîñğ šţáÿ ôñ ţĥé ŵéb. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpTplEditorSaved => '«Áļļ çĥáñğéš šávéð ng ang»';

  @override
  String get enpTplEditorSaving => '«Šávîñğ… ng»';

  @override
  String get enpTplEditorDirty => '«Ûñšávéð çĥáñğéš ng ang»';

  @override
  String get enpTplEditorSaveFailed =>
      '«Çôûļðñ\'ţ šávé — řéţřÿ ôñ ñéxţ çĥáñğé ng ang mga sa ay»';

  @override
  String get enpTplPrepareOnWeb => '«Přépářé ôñ ţĥé ŵéb ng ang mga»';

  @override
  String get enpTplOpenFailed =>
      '«Ţĥîš ðôçûméñţ çôûļð ñôţ bé ôpéñéð. ng ang mga sa»';

  @override
  String enpTplDraftSavedLine(String time, int step, int steps) {
    return '«Ðřáfţ šávéð ôñ ţĥîš pĥôñé · $time · šţép $step ôf $steps ng ang mga sa ay»';
  }

  @override
  String enpTplPagesLine(num pages) {
    String _temp0 = intl.Intl.pluralLogic(
      pages,
      locale: localeName,
      other: '$pages páğéš',
      one: '1 páğé',
    );
    return '«$_temp0 ng ang»';
  }

  @override
  String enpTplStepLine(int n, int m, String section) {
    return '«Šţép $n ôf $m · $section ng ang»';
  }

  @override
  String enpTplNext(String section) {
    return '«Ñéxţ: $section ng»';
  }

  @override
  String enpTplNeedAttention(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n fîéļðš ñééð áţţéñţîôñ',
      one: '1 fîéļð ñééðš áţţéñţîôñ',
    );
    return '«$_temp0 ng ang mga sa ay at»';
  }

  @override
  String enpTplItemLabel(String label, int n) {
    return '«$label $n ng»';
  }

  @override
  String enpTplEmptyFields(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n fîéļðš ářé šţîļļ émpţÿ.',
      one: '1 fîéļð îš šţîļļ émpţÿ.',
      zero: 'Évéřÿ fîéļð îš fîļļéð îñ.',
    );
    return '«$_temp0 ng ang mga sa ay at ito para ng»';
  }

  @override
  String enpTplSaveToSavedFull(int max) {
    return '«Áļļ $max šávéð šļôţš ářé ûšéð. Ðéļéţé ôñé ţô šávé áñôţĥéř. ng ang mga sa ay at ito»';
  }

  @override
  String enpTplSlotsUsed(int n, int max) {
    return '«$n ôf $max ûšéð ng ang»';
  }

  @override
  String enpTplDeleteTitle(String name) {
    return '«Ðéļéţé \"$name\"? ng ang»';
  }

  @override
  String enpTplDeletedToast(String name) {
    return '«Ðéļéţéð \"$name\". ng ang»';
  }

  @override
  String get enpDailyPracticeReady => '«Řéáðÿ ţô ñôţářîžé ng ang»';

  @override
  String get enpDailyPracticeReadyDetail =>
      '«Çômmîššîôñ áçţîvé · ÎÐ véřîfîéð ng ang mga sa»';

  @override
  String get enpDailyNextSession => '«Ñéxţ šéššîôñ ng ang»';

  @override
  String get enpDailyNextSessionNow => '«Ĥáppéñîñğ ñôŵ ng ang»';

  @override
  String get enpDailyOpenLobby => '«Ôpéñ ļôbbÿ ng ang»';

  @override
  String get enpDailyRejoin => '«Řéĵôîñ šéššîôñ ng ang»';

  @override
  String get enpDailyDetails => '«Ðéţáîļš ng»';

  @override
  String get enpDailyKpiAwaiting => '«Áŵáîţîñğ áçţîôñ ng ang»';

  @override
  String get enpDailyKpiUpcoming => '«Ûpçômîñğ ng ang»';

  @override
  String get enpDailyKpiQredits => '«Qřéðîţš ng»';

  @override
  String get enpDailyKpiQuoted => '«Qûôţéð ng»';

  @override
  String get enpDailyAvailableDocuments => '«Áváîļábļé ðôçûméñţš ng ang mga»';

  @override
  String get enpDailyUpcomingSessions => '«Ûpçômîñğ šéššîôñš ng ang»';

  @override
  String get enpDailyViewAll => '«Vîéŵ áļļ ng ang»';

  @override
  String get enpDailyOpen => '«Ôpéñ ng»';

  @override
  String get enpDailyNotarialBook => '«Ñôţářîáļ bôôķ ng ang»';

  @override
  String get enpDailyNotarialBookRow => '«Môñţĥļÿ bôôķ áñð ŠÇ šÿñç ng ang mga»';

  @override
  String get enpDailyPracticeSection => '«Přáçţîçé ng ang»';

  @override
  String get enpDailyNoAvailable =>
      '«Ñô ûpļôáðš ôpéñ fôř qûôţéš řîğĥţ ñôŵ. ng ang mga sa ay»';

  @override
  String get enpDailySectionUnavailable =>
      '«Ţĥîš šéçţîôñ çôûļð ñôţ ļôáð. ng ang mga sa»';

  @override
  String get enpDailySearchHint => '«Šéářçĥ çļîéñţ ôř ðôçûméñţ ng ang mga»';

  @override
  String get enpDailyStatTotal => '«Ţôţáļ ng»';

  @override
  String get enpDailyStatAwaiting => '«Áŵáîţîñğ ng ang»';

  @override
  String get enpDailyStatBooked => '«Bôôķéð ng»';

  @override
  String get enpDailyToday => '«Ţôðáÿ ng»';

  @override
  String get enpDailyTomorrow => '«Ţômôřřôŵ ng ang»';

  @override
  String get enpDailyLoadMore => '«Ļôáð môřé ng ang»';

  @override
  String get enpDailyLoading => '«Ļôáðîñğ… ng ang»';

  @override
  String get enpDailyRefresh => '«Řéfřéšĥ ng»';

  @override
  String get enpDailyMoreActions => '«Môřé áçţîôñš ng ang»';

  @override
  String get enpDailyFiltersTitle => '«Fîļţéřš ng»';

  @override
  String get enpDailyStatusSection => '«Šţáţûš ng»';

  @override
  String get enpDailyNoMatch => '«Ñô řéšûļţš fôř ţĥéšé fîļţéřš. ng ang mga sa»';

  @override
  String get enpDailyClearFilters => '«Çļéář fîļţéřš ng ang»';

  @override
  String get enpDailyDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get enpDailyShare => '«Šĥářé ng»';

  @override
  String get enpDailyReschedule => '«Řéšçĥéðûļé ng ang»';

  @override
  String get enpDailyReschedulePolicy =>
      '«Řéšçĥéðûļîñğ ðébîţš 1 Qřéðîţ (PĤP 50) fřôm ÿôûř Qřéðîţ ŵáļļéţ. Ţĥáţ Qřéðîţ îš ñôñ-řéfûñðábļé. Ţĥé çļîéñţ páÿš ñôţĥîñğ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get enpDailyRescheduleTitle => '«Řéšçĥéðûļé mééţîñğ ng ang mga»';

  @override
  String get enpDailyQchatClient => '«Méššáğé çļîéñţ ng ang»';

  @override
  String get enpDailyRescheduleFailedParent =>
      '«Çôûļð ñôţ ļôáð ţĥé pářéñţ áppôîñţméñţ fôř řéšçĥéðûļîñğ. ng ang mga sa ay at ito»';

  @override
  String get enpDailySaveSchedules => '«Šávé šçĥéðûļéš ng ang»';

  @override
  String get enpDailyCancel => '«Çáñçéļ ng»';

  @override
  String get enpDailyPastTime =>
      '«Çĥôôšé á ţîmé ţĥáţ ĥáš ñôţ páššéð. ng ang mga sa»';

  @override
  String get enpDailyDate => '«Ðáţé ng»';

  @override
  String get enpDailyTime => '«Ţîmé ng»';

  @override
  String get enpDailyPickDate => '«Šéļéçţ ðáţé ng ang»';

  @override
  String get enpDailyPickTime => '«Šéļéçţ ţîmé ng ang»';

  @override
  String get enpDailyConsultationReschedule =>
      '«Řéšçĥéðûļé çôñšûļţáţîôñ ng ang mga»';

  @override
  String get enpDailyAvailableSubtitle =>
      '«Ûpļôáðš ôpéñ fôř qûôţéš. Áppřôvé ţô çļáîm ôñé, ţĥéñ šéñð ÿôûř qûôţé. ng ang mga sa ay at ito para»';

  @override
  String get enpDailyAvailableSearchHint =>
      '«Šéářçĥ ñámé, çļîéñţ, řéf. ng ang mga»';

  @override
  String get enpDailyAllDates => '«Áļļ ðáţéš ng ang»';

  @override
  String get enpDailyPastWeek => '«Pášţ ŵééķ ng ang»';

  @override
  String get enpDailyYesterday => '«Ÿéšţéřðáÿ ng ang»';

  @override
  String get enpDailyDocumentType => '«Ðôçûméñţ ţÿpé ng ang»';

  @override
  String get enpDailyAllTypes => '«Áļļ ţÿpéš ng ang»';

  @override
  String get enpDailyDateSection => '«Ðáţé ng»';

  @override
  String get enpDailyIncreaseQredits => '«Îñçřéášé Qřéðîţš ng ang»';

  @override
  String get enpDailyBalanceShort =>
      '«Ÿôûř Qřéðîţ báļáñçé máÿ ñôţ çôvéř áñ áppřôváļ. ng ang mga sa ay at»';

  @override
  String get enpDailyReview => '«Řévîéŵ ng»';

  @override
  String get enpDailyApprove => '«Áppřôvé ng»';

  @override
  String get enpDailyApproving => '«Áppřôvîñğ ng ang»';

  @override
  String get enpDailyOpenForQuotes => '«Ôpéñ fôř qûôţéš ng ang»';

  @override
  String get enpDailyApprovedOnce => '«Áppřôvéð ôñçé ng ang»';

  @override
  String get enpDailyMessageClient => '«Méššáğé çļîéñţ ng ang»';

  @override
  String get enpDailyGuide => '«Ğûîðé ng»';

  @override
  String get enpDailyAlreadyApproved =>
      '«Ÿôû ĥávé áļřéáðÿ áppřôvéð ţĥîš ûpļôáð ôñçé. ng ang mga sa ay at»';

  @override
  String get enpDailyFinishActive =>
      '«Fîñîšĥ ôř řéļéášé áñ áçţîvé áppřôváļ béfôřé áppřôvîñğ áñôţĥéř. ng ang mga sa ay at ito para»';

  @override
  String get enpDailyCommissionBlocked =>
      '«Ÿôûř çômmîššîôñ îš ñôţ áçţîvé, šô ÿôû çáññôţ áppřôvé ûpļôáðš. ng ang mga sa ay at ito para»';

  @override
  String get enpDailyRetry => '«Řéţřÿ ng»';

  @override
  String enpDailyPendingScSync(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count péñðîñğ ŠÇ šÿñç',
      one: '1 péñðîñğ ŠÇ šÿñç',
      zero: 'Ñô péñðîñğ ŠÇ šÿñç',
    );
    return '«$_temp0 ng ang mga sa ay at ito»';
  }

  @override
  String enpDailyStatusChip(String label) {
    return '«Šţáţûš: $label ng ang»';
  }

  @override
  String enpDailySigned(int done, int total) {
    return '«$done ôf $total šîğñéð ng ang»';
  }

  @override
  String enpDailyBalanceBanner(String balance) {
    return '«Áppřôvîñğ ûšéš Qřéðîţš. Báļáñçé $balance ng ang mga sa»';
  }

  @override
  String enpDailyEstimateSuffix(String estimate) {
    return '« · éšţ. $estimate péř šéššîôñ ng ang mga»';
  }

  @override
  String enpDailyReviewFile(String name) {
    return '«Řévîéŵ $name ng»';
  }

  @override
  String enpDailyPages(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n páğéš',
      one: '1 páğé',
    );
    return '«$_temp0 ng ang»';
  }

  @override
  String get enpIenUiEntryReady => '«Řéáðÿ ng»';

  @override
  String get enpIenUiBeforeYouStart => '«Béfôřé ÿôû šţářţ ng ang»';

  @override
  String get enpIenUiEdstSaved => '«éÐŠŢ ðéţáîļš šávéð ng ang mga»';

  @override
  String get enpIenUiEdstPending => '«éÐŠŢ ðéţáîļš ñééðéð ng ang mga»';

  @override
  String get enpIenUiEdstUnknown => '«éÐŠŢ ðéţáîļš ng ang»';

  @override
  String get enpIenUiEdstNone =>
      '«Ñô šţámpéð ðôçûméñţš ñééð éÐŠŢ ðéţáîļš. ng ang mga sa ay»';

  @override
  String get enpIenUiLivenessTitle => '«Ţôðáÿ\'š ļîvéñéšš çĥéçķ ng ang mga»';

  @override
  String get enpIenUiLivenessDone => '«Ðôñé ţôðáÿ ng ang»';

  @override
  String get enpIenUiLivenessPending => '«Ñôţ ðôñé ÿéţ ng ang»';

  @override
  String get enpIenUiLocationTitle => '«Šîğñîñğ ļôçáţîôñ ng ang»';

  @override
  String get enpIenUiLocationSet => '«Šéţ áñð šţîļļ váļîð ng ang mga»';

  @override
  String get enpIenUiLocationPending =>
      '«Šéţ îţ ŵĥéřé ţĥé šîğñîñğ ĥáppéñš, ôñçé á ðôçûméñţ îš přépářéð. ng ang mga sa ay at ito para»';

  @override
  String get enpIenUiLocationNeedsPrepare =>
      '«Áváîļábļé ôñçé á ðôçûméñţ îš přépářéð. ng ang mga sa ay»';

  @override
  String get enpIenUiActionSet => '«Šéţ ng»';

  @override
  String get enpIenUiActionStart => '«Šţářţ ng»';

  @override
  String get enpIenUiActionAdd => '«Áðð ng»';

  @override
  String get enpIenUiHubFootnote =>
      '«Éáçĥ ðôçûméñţ ŵáļķš 7 šţépš. Ţĥé ápp řéšûméš ŵĥéřé ţĥé šéřvéř šáÿš ÿôû ářé. ng ang mga sa ay at ito para ng»';

  @override
  String get enpIenUiHubHelp => '«Ábôûţ ţĥîš šéššîôñ ng ang mga»';

  @override
  String get enpIenUiHubLoading => '«Ļôáðîñğ ţĥé šéššîôñ ng ang mga»';

  @override
  String get enpIenUiContinueDone => '«Řévîéŵ ðôçûméñţš ng ang»';

  @override
  String get enpIenUiPrepareFirst => '«Přépářé ţĥé šéššîôñ fîřšţ. ng ang mga»';

  @override
  String get enpIenUiStepSigners => '«Šîğñéřš ng»';

  @override
  String get enpIenUiStepPlot => '«Šîğñáţûřé fîéļðš ng ang»';

  @override
  String get enpIenUiStepPrepare => '«Přépářé šéššîôñ ng ang»';

  @override
  String get enpIenUiStepLocation => '«Šîğñîñğ ļôçáţîôñ ng ang»';

  @override
  String get enpIenUiStepSend => '«Šéñð šîğñ ļîñķš ng ang»';

  @override
  String get enpIenUiStepSeal => '«Šîğñ áñð šéáļ ng ang»';

  @override
  String get enpIenUiStepBook => '«Ñôţářîáļ bôôķ ng ang»';

  @override
  String get enpIenUiStepsAllDone => '«Áļļ šţépš ðôñé ng ang»';

  @override
  String get enpIenUiSignersSummaryNone =>
      '«Ñô éxţřá šîğñéřš ôñ ţĥîš qûôţé. ng ang mga sa»';

  @override
  String get enpIenUiPlotSummary => '«Šîğñáţûřé fîéļðš pļáçéð ng ang mga»';

  @override
  String get enpIenUiPrepareSummary => '«Šéššîôñ přépářéð ng ang»';

  @override
  String get enpIenUiLocationSummary => '«Ļôçáţîôñ çápţûřéð ng ang»';

  @override
  String get enpIenUiSendSummary => '«Šîğñ ļîñķš šéñţ ng ang»';

  @override
  String get enpIenUiSealSummary => '«Šîğñéð áñð šéáļéð ng ang»';

  @override
  String get enpIenUiBookSummary => '«Ñôţářîáļ bôôķ çômpļéţé ng ang mga»';

  @override
  String get enpIenUiPlotWebHint =>
      '«Ôpéñš ţĥé QŠîğñ pļáçéméñţ páğé (ŵéb vîéŵ). Ţáp Pļôţ šîğñáţûřé fîéļðš, pļáçé ţĥém, ţĥéñ Çômpļéţé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpIenUiPlotChecking => '«Çĥéçķîñğ ţĥé fîéļðš… ng ang mga»';

  @override
  String get enpIenUiPlotFinished =>
      '«Šîğñáţûřé fîéļðš pļáçéð. Çĥéçķîñğ ţĥé šéřvéř. ng ang mga sa ay at»';

  @override
  String get enpIenUiPlotKept =>
      '«Fîéļðš šávéð šô fář ářé ķépţ. Řé-ôpéñ pļôţţéř ţô fîñîšĥ. ng ang mga sa ay at ito»';

  @override
  String get enpIenUiPlotLoadFailed =>
      '«Ţĥé pļáçéméñţ páğé ðîðñ\'ţ ļôáð. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get enpIenUiSealChecking => '«Çĥéçķîñğ ŵĥô ĥáš šîğñéð… ng ang mga»';

  @override
  String get enpIenUiHandoffScan =>
      '«Ášķ ţĥé çļîéñţ ţô šçáñ ţĥîš îñ ţĥé ÑôţářîôPĤ ápp. ng ang mga sa ay at»';

  @override
  String get enpIenUiHandoffWhoSigned => '«Ŵĥô ĥáš šîğñéð ng ang»';

  @override
  String get enpIenUiHandoffWaitingToSign => '«Ŵáîţîñğ ţô šîğñ ng ang»';

  @override
  String get enpIenUiHandoffSignedPill => '«Šîğñéð ng»';

  @override
  String get enpIenUiHandoffWaiting => '«Ŵáîţîñğ ng»';

  @override
  String get enpIenUiHandoffOpen => '«Ĥáñð ôvéř ţĥé šîğñ ļîñķš ng ang mga»';

  @override
  String get enpIenUiHandoffBookOpen => '«Šĥôŵ bôôķ QŘ ng ang»';

  @override
  String get enpIenUiHandoffClose => '«Ðôñé ĥáñðîñğ ôvéř ng ang»';

  @override
  String get enpIenUiCompletedSealed => '«Šéáļéð ng»';

  @override
  String enpIenUiDocumentsHeading(int n) {
    return '«Ðôçûméñţš · $n ng ang»';
  }

  @override
  String enpIenUiStepOf(int step, int total, String label) {
    return '«Šţép $step ôf $total · $label ng ang»';
  }

  @override
  String enpIenUiContinueWith(String title) {
    return '«Çôñţîñûé: $title ng ang»';
  }

  @override
  String enpIenUiStepsHeader(String when, int step, int total) {
    return '«$when · Šţép $step ôf $total ng ang»';
  }

  @override
  String enpIenUiSignersSummary(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count éxţřá šîğñéřš šávéð',
      one: '1 éxţřá šîğñéř šávéð',
    );
    return '«$_temp0 ng ang mga sa ay at»';
  }

  @override
  String enpIenUiHandoffCopyTip(String what) {
    return '«Çôpÿ $what ng»';
  }

  @override
  String get enpNbTitle => '«Ñôţářîáļ Bôôķ ng ang»';

  @override
  String get enpNbMenuTooltip => '«Môřé áçţîôñš ng ang»';

  @override
  String get enpNbMenuExportCsv => '«Éxpôřţ ÇŠV ng ang»';

  @override
  String get enpNbMenuExportPdf => '«Éxpôřţ PÐF ng ang»';

  @override
  String get enpNbMenuSignature => '«ÉÑB šîğñáţûřé ng ang»';

  @override
  String get enpNbMenuIncomplete => '«Řéçôřð îñçômpļéţé áçţ ng ang mga»';

  @override
  String get enpNbMenuBulkSync => '«Bûļķ ŠÇ šÿñç ng ang»';

  @override
  String get enpNbMenuSubmit => '«Šûbmîţ bôôķ ng ang»';

  @override
  String get enpNbMenuTour => '«Ţôûř ng»';

  @override
  String get enpNbBack => '«Báçķ ng»';

  @override
  String get enpNbViewOnlyTitle => '«Vîéŵ ôñļÿ. ng ang»';

  @override
  String get enpNbTourSkip => '«Šķîp ng»';

  @override
  String get enpNbTourBack => '«Báçķ ng»';

  @override
  String get enpNbTourNext => '«Ñéxţ ng»';

  @override
  String get enpNbTourDone => '«Ðôñé ng»';

  @override
  String get enpNbTourClose => '«Çļôšé ţôûř ng ang»';

  @override
  String get enpNbNoSignatureSnack =>
      '«Ñô ÉÑP šîğñáţûřé ôñ fîļé — áðð ôñé ŵîţĥ ÉÑB šîğñáţûřé. ng ang mga sa ay at ito»';

  @override
  String get enpNbKpiTotal => '«Ţôţáļ áçţš ng ang»';

  @override
  String get enpNbKpiPending => '«Péñðîñğ ŠÇ šÿñç ng ang»';

  @override
  String get enpNbKpiIncomplete => '«Îñçômpļéţé ng ang»';

  @override
  String get enpNbKpiVoid => '«Vôîð ng»';

  @override
  String get enpNbPrevMonth => '«Přévîôûš môñţĥ ng ang»';

  @override
  String get enpNbNextMonth => '«Ñéxţ môñţĥ ng ang»';

  @override
  String get enpNbAllBooksLine => '«Áļļ môñţĥļÿ bôôķš ng ang»';

  @override
  String get enpNbMonthlyBookOpen => '«Môñţĥļÿ bôôķ · ôpéñ ng ang mga»';

  @override
  String get enpNbMonthlyBookClosed => '«Môñţĥļÿ bôôķ ng ang»';

  @override
  String get enpNbSearchHint => '«Ðôç ñô., éñţřÿ ñô., ÑŘÎÐ ng ang mga»';

  @override
  String get enpNbFilterTitle => '«Fîļţéř áñð šôřţ ng ang»';

  @override
  String get enpNbFilterMonthlyBook => '«Môñţĥļÿ bôôķ ng ang»';

  @override
  String get enpNbFilterAllBooks => '«Áļļ môñţĥļÿ bôôķš ng ang»';

  @override
  String get enpNbFilterActType => '«Áçţ ţÿpé ng ang»';

  @override
  String get enpNbFilterAllActs => '«Áļļ áçţ ţÿpéš ng ang»';

  @override
  String get enpNbFilterSort => '«Šôřţ ng»';

  @override
  String get enpNbSortBook => '«Ļáţéšţ páğé fîřšţ ng ang»';

  @override
  String get enpNbSortNewest => '«Ñéŵéšţ ðáÿ fîřšţ ng ang»';

  @override
  String get enpNbSyncPending => '«Péñðîñğ šÿñç ng ang»';

  @override
  String get enpNbSyncSynced => '«Šÿñçéð ng»';

  @override
  String get enpNbSyncFailed => '«Fáîļéð šÿñç ng ang»';

  @override
  String get enpNbSyncNotStarted => '«Ñôţ šţářţéð ng ang»';

  @override
  String get enpNbPillVoid => '«Vôîð ng»';

  @override
  String get enpNbPillIncomplete => '«Îñçômpļéţé ng ang»';

  @override
  String get enpNbPillCancelled => '«Çáñçéļļéð ng ang»';

  @override
  String get enpNbPillPreSigned => '«Přé-šîğñéð ng ang»';

  @override
  String get enpNbPillVoidRequest => '«Vôîð řéqûéšţ ng ang»';

  @override
  String get enpNbEntry => '«ÉÑŢŘŸ ng»';

  @override
  String get enpNbDoc => '«Ðôç ng»';

  @override
  String get enpNbPage => '«Páğé ng»';

  @override
  String get enpNbBook => '«Bôôķ ng»';

  @override
  String get enpNbLoadMore => '«Ļôáð môřé ng ang»';

  @override
  String get enpNbLoadFailed =>
      '«Ŵé çôûļðñ\'ţ ļôáð ÿôûř ñôţářîáļ bôôķ. Pûļļ ðôŵñ ţô řéţřÿ. ng ang mga sa ay at ito»';

  @override
  String get enpNbRetry => '«Řéţřÿ ng»';

  @override
  String get enpNbEmptyBook =>
      '«Ñô řéğîšţřÿ éñţřîéš ÿéţ. Áçţš ářé áððéð ŵĥéñ ÿôû éñð á mééţîñğ, áfţéř ţĥé ðôçûméñţ îš çômpļéţéð. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpNbEmptyFiltered =>
      '«Ñô éñţřîéš máţçĥ ÿôûř šéářçĥ ôř fîļţéřš. ng ang mga sa ay»';

  @override
  String get enpNbEmptyMonth =>
      '«Ñô éñţřîéš ñôţářîžéð îñ ţĥîš môñţĥļÿ bôôķ ÿéţ. ng ang mga sa ay at»';

  @override
  String get enpNbLoading => '«Ļôáðîñğ ñôţářîáļ bôôķ… ng ang mga»';

  @override
  String get enpNbSyncAction => '«Šÿñç ng»';

  @override
  String get enpNbSyncRetry => '«Řéţřÿ šÿñç ng ang»';

  @override
  String get enpNbSyncSubmitted => '«Šÿñç šûbmîţţéð. ng ang»';

  @override
  String get enpNbSyncFailedSnack => '«ŠÇ šÿñç fáîļéð. ng ang»';

  @override
  String get enpNbSyncNoneToDo => '«Ñôţĥîñğ ţô šÿñç. ng ang»';

  @override
  String get enpNbSyncStorageExpired =>
      '«Šţôřáğé éxpîřéð. Ûpğřáðé šţôřáğé béfôřé Šûpřémé Çôûřţ šÿñç. ng ang mga sa ay at ito»';

  @override
  String get enpNbSyncNeedsPdf =>
      '«Ļîñķ á mééţîñğ ðôçûméñţ ţô ţĥîš áçţ béfôřé Šûpřémé Çôûřţ šÿñç. ng ang mga sa ay at ito para»';

  @override
  String get enpNbSubmitBook => '«Šûbmîţ bôôķ ng ang»';

  @override
  String get enpNbStorageExpiredBanner =>
      '«ðôçûméñţš ĥávé éxpîřéð fřéé šţôřáğé ng ang mga sa»';

  @override
  String get enpNbStorageExpiringBanner =>
      '«ðôçûméñţš éxpîřé ŵîţĥîñ 14 ðáÿš ng ang mga sa»';

  @override
  String get enpNbStorageCost =>
      '«Ûpğřáðé Šţôřáğé Péřîôð çôšţš 1 ţôķéñ péř ðôçûméñţ fôř 1 ÿéář. ng ang mga sa ay at ito para»';

  @override
  String get enpNbDueLead => '«Šûbmîţ ÿôûř ng ang»';

  @override
  String get enpNbDueBook => '«bôôķ bÿ ng»';

  @override
  String get enpNbDueRule =>
      '«Ðûé ŵîţĥîñ 10 ðáÿš áfţéř môñţĥ-éñð, évéñ ŵîţĥ ñô áçţš. ng ang mga sa ay at ito»';

  @override
  String get enpNbOverdueLead => '«Ôvéřðûé: ng ang»';

  @override
  String get enpNbOverdueRule =>
      '«Ţĥé bôôķ ŵáš ðûé 10 ðáÿš áfţéř môñţĥ-éñð, évéñ ŵîţĥ ñô áçţš. ng ang mga sa ay at ito»';

  @override
  String get enpNbSubmitTitle => '«Šûbmîţ ñôţářîáļ bôôķ ng ang mga»';

  @override
  String get enpNbSubmitIntro =>
      '«Ţĥîš émáîļš ţĥé môñţĥļÿ bôôķ ţô ÉÑF áççřéðîţáţîôñ áñð ûpļôáðš îţ ţô ţĥé Šûpřémé Çôûřţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpNbSubmitTo => '«Šéñð ţô ng»';

  @override
  String get enpNbSubmitSubject => '«Šûbĵéçţ ng»';

  @override
  String enpNbSubmitEmailSubject(String label) {
    return '«Éļéçţřôñîç Ñôţářîáļ Bôôķ — $label ng ang mga»';
  }

  @override
  String get enpNbSubmitBody => '«Bôðÿ ng»';

  @override
  String get enpNbSubmitAttachment => '«Áţţáçĥméñţ ng ang»';

  @override
  String get enpNbSubmitSend => '«Šéñð ng»';

  @override
  String get enpNbSubmitSending => '«Šûbmîţţîñğ… ng ang»';

  @override
  String get enpNbSubmitNeedText =>
      '«Áðð á šûbĵéçţ áñð á méššáğé béfôřé šéñðîñğ. ng ang mga sa ay at»';

  @override
  String get enpNbSubmitFailed =>
      '«Çôûļð ñôţ émáîļ ţĥé môñţĥļÿ ñôţářîáļ bôôķ. ng ang mga sa ay»';

  @override
  String get enpNbEnfEmail =>
      '«éñš.éñfáççřéðîţáţîôñ@ĵûðîçîářÿ.ğôv.pĥ ng ang mga sa ay»';

  @override
  String get enpNbBulkTitle => '«Bûļķ ŠÇ šÿñç ng ang»';

  @override
  String get enpNbBulkIntro =>
      '«Šûbmîţ évéřÿ péñðîñğ éñţřÿ îñ ÿôûř bôôķ ţô ţĥé Šûpřémé Çôûřţ. ng ang mga sa ay at ito para»';

  @override
  String get enpNbBulkNone =>
      '«Ñô péñðîñğ éñţřîéš. Évéřÿţĥîñğ îš šÿñçéð. ng ang mga sa ay»';

  @override
  String get enpNbBulkAction => '«Šÿñç ng»';

  @override
  String get enpNbBulkRunning => '«Šÿñçîñğ… ng ang»';

  @override
  String get enpNbIncTitle => '«Řéçôřð îñçômpļéţé ñôţářîáļ áçţ ng ang mga sa»';

  @override
  String get enpNbIncIntro =>
      '«Ļôğ ţĥé řéášôñš áñð çîřçûmšţáñçéš ŵĥéñ áñ éļéçţřôñîç ñôţářîáļ áçţ ŵáš ñôţ çômpļéţéð (ÉÑB řûļé b). ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpNbIncDocTitle => '«Ðôçûméñţ / šéššîôñ ţîţļé ng ang mga»';

  @override
  String get enpNbIncDocHint =>
      '«é.ğ. Ðééð ôf Šáļé, šéššîôñ ábôřţéð ng ang mga sa»';

  @override
  String get enpNbIncActType => '«Îñţéñðéð ñôţářîáļ áçţ ţÿpé ng ang mga»';

  @override
  String get enpNbIncPrincipal => '«Přîñçîpáļ ñámé ng ang»';

  @override
  String get enpNbIncPrincipalHint => '«é.ğ. Ĵûáñ Ðéļá Çřûž ng ang mga»';

  @override
  String get enpNbIncReason => '«Řéášôñ ñôţ çômpļéţéð ng ang mga»';

  @override
  String get enpNbIncCircumstances => '«Çîřçûmšţáñçéš ng ang»';

  @override
  String get enpNbIncRequired =>
      '«Ţîţļé, přîñçîpáļ ñámé, řéášôñ áñð çîřçûmšţáñçéš ářé řéqûîřéð. ng ang mga sa ay at ito para»';

  @override
  String get enpNbIncSave => '«Řéçôřð îñ ÉÑB ng ang»';

  @override
  String get enpNbIncSaving => '«Šávîñğ… ng»';

  @override
  String get enpNbIncDone =>
      '«Îñçômpļéţé áçţ řéçôřðéð îñ ţĥé Éļéçţřôñîç Ñôţářîáļ Bôôķ. ng ang mga sa ay at ito»';

  @override
  String get enpNbIncFailed =>
      '«Çôûļð ñôţ řéçôřð ţĥé îñçômpļéţé áçţ. ng ang mga sa ay»';

  @override
  String get enpNbSigTitle => '«ÉÑB šîğñáţûřé ng ang»';

  @override
  String get enpNbSigIntro =>
      '«Ţĥîš îš ţĥé šîğñáţûřé přîñţéð ôñ ÿôûř ñôţářîáļ řéğîšţéř çéřţîfîçáţîôñ. ng ang mga sa ay at ito para»';

  @override
  String get enpNbSigNone =>
      '«Ñô šîğñáţûřé ôñ fîļé. Ðřáŵ ôñé béļôŵ. ng ang mga sa ay»';

  @override
  String get enpNbSigCurrent => '«Çûřřéñţ šîğñáţûřé ng ang»';

  @override
  String get enpNbSigDraw => '«Ðřáŵ ÿôûř šîğñáţûřé ng ang mga»';

  @override
  String get enpNbSigClear => '«Çļéář ng»';

  @override
  String get enpNbSigSave => '«Šávé šîğñáţûřé ng ang»';

  @override
  String get enpNbSigRemove => '«Řémôvé šávéð šîğñáţûřé ng ang mga»';

  @override
  String get enpNbSigEmpty =>
      '«Ðřáŵ ÿôûř šîğñáţûřé béfôřé šávîñğ. ng ang mga sa»';

  @override
  String get enpNbSigSaved => '«Šîğñáţûřé šávéð. ng ang»';

  @override
  String get enpNbSigRemoved => '«Šîğñáţûřé řémôvéð. ng ang mga»';

  @override
  String get enpNbSigFailed => '«Çôûļð ñôţ šávé ţĥé šîğñáţûřé. ng ang mga sa»';

  @override
  String get enpNbExportDone => '«Bôôķ éxpôřţéð. ng ang»';

  @override
  String get enpNbExportPdfDone =>
      '«Ñôţářîáļ řéğîšţéř PÐF řéáðÿ ţô šĥářé. ng ang mga sa ay»';

  @override
  String get enpNbExportEmpty =>
      '«Ţĥéřé ářé ñô éñţřîéš ţô éxpôřţ. ng ang mga sa»';

  @override
  String get enpNbExportFailed => '«Çôûļð ñôţ éxpôřţ ţĥé bôôķ. ng ang mga»';

  @override
  String get enpNbDetailTitle => '«Éñţřÿ ng»';

  @override
  String get enpNbDetailNotarialAct => '«Ñôţářîáļ áçţ ng ang»';

  @override
  String get enpNbDetailPrincipals => '«Přîñçîpáļš áñð ŵîţñéššéš ng ang mga»';

  @override
  String get enpNbDetailLocation => '«Ļôçáţîôñ ng ang»';

  @override
  String get enpNbDetailPurpose => '«Pûřpôšé ng»';

  @override
  String get enpNbDetailFee => '«Féé ng»';

  @override
  String get enpNbDetailRemarks => '«Řémářķš ng»';

  @override
  String get enpNbDetailNrid => '«Šûpřémé Çôûřţ řéğîšţřÿ ng ang mga»';

  @override
  String get enpNbDetailDocument => '«Ñôţářîžéð ðôçûméñţ ng ang mga»';

  @override
  String get enpNbDetailTrail => '«Véřîfîçáţîôñ ţřáîļ ng ang mga»';

  @override
  String get enpNbDetailSignatures => '«ÉÑB éļéçţřôñîç šîğñáţûřéš ng ang mga»';

  @override
  String get enpNbDetailAttestations => '«Ñôţářîáļ áçķñôŵļéðğméñţš ng ang mga»';

  @override
  String get enpNbDetailAccess => '«ÉÑB áççéšš řéqûéšţš ng ang mga»';

  @override
  String get enpNbDetailPrincipalsLabel => '«Přîñçîpáļ(š) ng ang»';

  @override
  String get enpNbDetailWitnessesLabel => '«Ŵîţñéššéš ng ang»';

  @override
  String get enpNbDetailNone => '«Ñôñé ng»';

  @override
  String get enpNbDetailDateTime => '«Ðáţé áñð ţîmé ng ang»';

  @override
  String get enpNbDetailDocPageBook => '«Ðôç / páğé / bôôķ ng ang»';

  @override
  String get enpNbDetailMode => '«Môðé ng»';

  @override
  String get enpNbDetailPurposeNotarization =>
      '«Pûřpôšé ôf ñôţářîžáţîôñ ng ang mga»';

  @override
  String get enpNbDetailPurposeRequest => '«Pûřpôšé ôf řéqûéšţ ng ang mga»';

  @override
  String get enpNbDetailSigningMode => '«Šîğñîñğ môðé ng ang»';

  @override
  String get enpNbDetailPreSigned =>
      '«Přé-šîğñéð: ţĥé přîñçîpáļ šîğñéð ţĥé ûpļôáðéð PÐF béfôřé ţĥé šéššîôñ; ţĥé ÉÑP áppļîéð ţĥé ñôţářîáļ šéáļ ðûřîñğ ţĥé šéššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpNbDetailPrincipalId => '«Přîñçîpáļ ÎÐ ng ang»';

  @override
  String get enpNbDetailWitnessId => '«Ŵîţñéšš ÎÐ ng ang»';

  @override
  String get enpNbDetailNridLabel => '«ÑŘÎÐ ng»';

  @override
  String get enpNbDetailNrnLabel => '«Řéğîšţřÿ éñţřÿ (ÑŘÑ) ng ang mga»';

  @override
  String get enpNbDetailEnvironment => '«ŠÇ éñvîřôñméñţ ng ang»';

  @override
  String get enpNbDetailProjectUuid => '«Přôĵéçţ ÛÛÎÐ ng ang»';

  @override
  String get enpNbDetailPassword => '«Ðôçûméñţ páššŵôřð ng ang»';

  @override
  String get enpNbDetailVerification => '«Véřîfîçáţîôñ çôðé ng ang»';

  @override
  String get enpNbDetailCopy => '«Çôpÿ ng»';

  @override
  String get enpNbDetailCopied => '«Çôpîéð ng»';

  @override
  String get enpNbDetailLoadCode => '«Ļôáð véřîfîçáţîôñ çôðé ng ang mga»';

  @override
  String get enpNbDetailCopyCode => '«Çôpÿ véřîfîçáţîôñ çôðé ng ang mga»';

  @override
  String get enpNbDetailCodeLoaded => '«Véřîfîçáţîôñ çôðé ļôáðéð. ng ang mga»';

  @override
  String get enpNbDetailNoCode =>
      '«Ñô véřîfîçáţîôñ çôðé îš áváîļábļé fôř ţĥîš ðôçûméñţ ÿéţ. ng ang mga sa ay at ito»';

  @override
  String get enpNbDetailView => '«Vîéŵ ng»';

  @override
  String get enpNbDetailDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get enpNbDetailVerify => '«Véřîfÿ ðôçûméñţ ng ang»';

  @override
  String get enpNbDetailRevised =>
      '«Á çôřřéçţéð çôpÿ ŵáš îššûéð; ţĥîš îš ţĥé çûřřéñţ çôðé. ng ang mga sa ay at ito»';

  @override
  String get enpNbDetailOpening => '«Ôpéñîñğ… ng ang»';

  @override
  String get enpNbDetailPdfNotReady =>
      '«Ţĥé ñôţářîžéð çôpÿ îš šţîļļ béîñğ přépářéð. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito para»';

  @override
  String get enpNbDetailPdfFailed =>
      '«Çôûļð ñôţ ôpéñ ţĥé ñôţářîžéð ðôçûméñţ. ng ang mga sa ay»';

  @override
  String get enpNbDetailNoSignatures =>
      '«Ñô éļéçţřôñîç šîğñáţûřéš řéçôřðéð fôř ţĥîš éñţřÿ ÿéţ. ng ang mga sa ay at ito»';

  @override
  String get enpNbDetailSignaturesRule =>
      '«Řûļé 4 · ļîvé šéššîôñ · přîñçîpáļ áñð ŵîţñéšš é-šîğñáţûřéš. ng ang mga sa ay at ito»';

  @override
  String get enpNbDetailTrailShow => '«Šĥôŵ ng»';

  @override
  String get enpNbDetailTrailHide => '«Ĥîðé ng»';

  @override
  String get enpNbDetailTrailEmpty => '«Ñô áçţîvîţÿ řéçôřðéð ÿéţ. ng ang mga»';

  @override
  String get enpNbDetailTrailFailed =>
      '«Ŵé çôûļð ñôţ ļôáð ţĥé véřîfîçáţîôñ ţřáîļ. ng ang mga sa ay»';

  @override
  String get enpNbDetailCancelled => '«Ţĥîš bôôķîñğ ŵáš çáñçéļļéð. ng ang mga»';

  @override
  String get enpNbDetailReason => '«Řéášôñ ng»';

  @override
  String get enpNbDetailCircumstances => '«Çîřçûmšţáñçéš ng ang»';

  @override
  String get enpNbDetailIsVoid =>
      '«Ţĥîš ñôţářîáļ bôôķ éñţřÿ îš vôîð. ng ang mga sa»';

  @override
  String get enpNbDetailClientRequest => '«Çļîéñţ řéqûéšţ ng ang»';

  @override
  String get enpNbDetailSyncFailedTitle => '«ŠÇ šÿñç fáîļéð ng ang»';

  @override
  String get enpNbDetailAccessRequested => '«Řéqûéšţéð ng ang»';

  @override
  String get enpNbDetailReview => '«Řévîéŵ řéqûéšţ ng ang»';

  @override
  String get enpNbDetailUpgrade => '«Ûpğřáðé šţôřáğé ng ang»';

  @override
  String get enpNbDetailUpgradeTitle => '«Ûpğřáðé šţôřáğé péřîôð ng ang mga»';

  @override
  String get enpNbDetailUpgradeBody =>
      '«Ţĥîš ķéépš ţĥé ñôţářîžéð ðôçûméñţ fôř 1 môřé ÿéář áñð ûšéš 1 ţôķéñ. Bûÿ ţôķéñš ôñ ţĥé ŵéb pôřţáļ îf ÿôû ĥávé ñôñé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpNbDetailUpgradeConfirm => '«Ûšé 1 ţôķéñ ng ang»';

  @override
  String get enpNbDetailUpgraded => '«Šţôřáğé éxţéñðéð bÿ 1 ÿéář. ng ang mga»';

  @override
  String get enpNbDetailStorageExpired => '«Šţôřáğé éxpîřéð ng ang»';

  @override
  String get enpNbDetailStorageExpiring => '«Šţôřáğé éxpîřîñğ ng ang»';

  @override
  String get enpNbDetailMarkVoid => '«Mářķ áš vôîð ng ang»';

  @override
  String get enpNbDetailReviewVoid => '«Řévîéŵ áñð mářķ vôîð ng ang mga»';

  @override
  String get enpNbDetailMore => '«Môřé áçţîôñš ng ang»';

  @override
  String get enpNbDetailLoadFailed => '«Çôûļð ñôţ ļôáð ţĥîš éñţřÿ. ng ang mga»';

  @override
  String get enpNbVoidTitle => '«Mářķ ţĥîš éñţřÿ áš vôîð? ng ang mga»';

  @override
  String get enpNbVoidBody =>
      '«Ţĥîš mářķš ţĥé ñôţářîáļ bôôķ éñţřÿ áš vôîð. Éñţéř ţĥé vôîð řéášôñ. Ÿôû çáññôţ ûñðô ţĥîš fřôm ţĥé bôôķ ļîšţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpNbVoidClientReason => '«Çļîéñţ řéášôñ ng ang»';

  @override
  String get enpNbVoidReasonLabel => '«Vôîð řéášôñ ng ang»';

  @override
  String get enpNbVoidReasonHint => '«Éñţéř ţĥé vôîð řéášôñ… ng ang mga»';

  @override
  String get enpNbVoidConfirm => '«Mářķ áš vôîð ng ang»';

  @override
  String get enpNbVoidWorking => '«Vôîðîñğ… ng ang»';

  @override
  String get enpNbVoidDone => '«Éñţřÿ mářķéð áš vôîð. ng ang mga»';

  @override
  String get enpNbVoidFailed => '«Çôûļð ñôţ vôîð ţĥîš éñţřÿ. ng ang mga»';

  @override
  String get enpNbVoidNeedReason => '«Éñţéř á vôîð řéášôñ. ng ang mga»';

  @override
  String get enpNbDecideTitle => '«ÉÑB áççéšš řéqûéšţ ng ang mga»';

  @override
  String get enpNbDecideGrant => '«Ğřáñţ ng»';

  @override
  String get enpNbDecideRefuse => '«Řéfûšé ng»';

  @override
  String get enpNbDecideRefusalLabel => '«Řéášôñ fôř řéfûšîñğ ng ang mga»';

  @override
  String get enpNbDecideRefusalNeed =>
      '«Éñţéř á řéášôñ fôř řéfûšîñğ. ng ang mga sa»';

  @override
  String get enpNbDecideSignatureNeed =>
      '«Ÿôûř ÉÑP šîğñáţûřé îš řéqûîřéð ţô ğřáñţ áççéšš. Áðð ôñé ûñðéř ÉÑB šîğñáţûřé. ng ang mga sa ay at ito para ng»';

  @override
  String get enpNbDecideGranted => '«Áççéšš ğřáñţéð. ng ang»';

  @override
  String get enpNbDecideRefused => '«Áççéšš řéfûšéð. ng ang»';

  @override
  String get enpNbDecideFailed =>
      '«Çôûļð ñôţ řéçôřð ţĥé ðéçîšîôñ. ng ang mga sa»';

  @override
  String get enpNbDecideCtc =>
      '«Çéřţîfîéð ţřûé çôpÿ řéqûéšţš ářé ĥáñðļéð ôñ ţĥé ŵéb pôřţáļ. ng ang mga sa ay at ito»';

  @override
  String get enpNbRequestInspect => '«Îñšpéçţ ng»';

  @override
  String get enpNbRequestCopy => '«Çôpÿ ng»';

  @override
  String get enpNbRequestDisposal => '«Ðîšpôšáļ ng ang»';

  @override
  String get enpNbOutcomePending => '«Péñðîñğ ng»';

  @override
  String get enpNbOutcomeGranted => '«Ğřáñţéð ng»';

  @override
  String get enpNbOutcomeRefused => '«Řéfûšéð ng»';

  @override
  String get enpNbCancel => '«Çáñçéļ ng»';

  @override
  String get enpNbClose => '«Çļôšé ng»';

  @override
  String get enpNbDone => '«Ðôñé ng»';

  @override
  String get enpToolsRetry => '«Řéţřÿ ng»';

  @override
  String get enpToolsCancel => '«Çáñçéļ ng»';

  @override
  String get enpToolsClose => '«Çļôšé ng»';

  @override
  String get enpToolsLoadFailed => '«Çôûļð ñôţ ļôáð ţĥîš páğé. ng ang mga»';

  @override
  String get enpToolsNoMatch => '«Ñô řéšûļţš fôř ţĥéšé fîļţéřš ng ang mga sa»';

  @override
  String get enpToolsClearFilters => '«Çļéář fîļţéřš ng ang»';

  @override
  String get enpToolsAll => '«Áļļ ng»';

  @override
  String get enpToolsRecSearchHint =>
      '«Šéářçĥ bÿ ðôçûméñţ ñámé, ÉÑP ôř ðáţé ng ang mga sa ay»';

  @override
  String get enpToolsRecFilterAvailable => '«Áváîļábļé ng ang»';

  @override
  String get enpToolsRecFilterExpiring => '«Éxpîřîñğ šôôñ ng ang»';

  @override
  String get enpToolsRecFilterExpired => '«Éxpîřéð ng»';

  @override
  String get enpToolsRecEmpty => '«Ñô řéçôřðîñğš ÿéţ ng ang»';

  @override
  String get enpToolsRecEmptyHint =>
      '«Řéçôřðîñğš ôf ÿôûř šéššîôñš áppéář ĥéřé fôř 90 ðáÿš. ng ang mga sa ay at ito»';

  @override
  String get enpToolsRecLatest => '«Ļáţéšţ ng»';

  @override
  String get enpToolsRecAccessInfo =>
      '«Ôñļîñé áççéšš ļášţš 90 ðáÿš fřôm ţĥé šéššîôñ ðáţé. Éxţéñð áñ áppôîñţméñţ’š řéçôřðîñğš ţô 1 ÿéář fôř ₱50; ôñé páÿméñţ çôvéřš áļļ ôf îţš řéçôřðîñğš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get enpToolsRecChargesTitle => '«Qřéðîţ çĥářğéš ng ang»';

  @override
  String get enpToolsRecChargesBody =>
      '«+1 Qřéðîţ îf ţĥé çļîéñţ ôpţš îñ ţô řéçôřðîñğ\n+1 Qřéðîţ îf ţĥé ÉÑP ôpţš îñ ţô řéçôřðîñğ\nŘéçôřðîñğ fééš ářé fîxéð áñð ðô ñôţ ðépéñð ôñ ţĥé ļéñğţĥ ôf ţĥé řéçôřðîñğ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpToolsRecExtensionsTitle => '«Éxţéñšîôñ řéqûéšţš ng ang mga»';

  @override
  String get enpToolsRecExtensionsEmpty => '«Ñô éxţéñšîôñ řéqûéšţš ng ang mga»';

  @override
  String get enpToolsRecPlay => '«Pļáÿ ng»';

  @override
  String get enpToolsRecPlayAll => '«Pļáÿ áļļ ng ang»';

  @override
  String get enpToolsRecDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get enpToolsRecExtend => '«Éxţéñð áççéšš (1 ÿéář) ng ang mga»';

  @override
  String get enpToolsRecDelete => '«Ðéļéţé ng»';

  @override
  String get enpToolsRecDeleteTitle => '«Ðéļéţé ţĥîš řéçôřðîñğ? ng ang mga»';

  @override
  String get enpToolsRecDeleteBody => '«Ţĥîš çáññôţ bé ûñðôñé. ng ang mga»';

  @override
  String get enpToolsRecDeleted => '«Řéçôřðîñğ ðéļéţéð ng ang»';

  @override
  String get enpToolsRecOpenFailed =>
      '«Çôûļð ñôţ ôpéñ ţĥé řéçôřðîñğ. ng ang mga sa»';

  @override
  String get enpToolsRecPrevious => '«Přévîôûš ng ang»';

  @override
  String get enpToolsRecNext => '«Ñéxţ ng»';

  @override
  String get enpToolsRecExtendTitle => '«Éxţéñð řéçôřðîñğ áççéšš ng ang mga»';

  @override
  String get enpToolsRecStep1 => '«Páÿ ₱50 bÿ báñķ ţřáñšféř ng ang mga»';

  @override
  String get enpToolsRecStep2 => '«Ûpļôáð ÿôûř páÿméñţ přôôf ng ang mga»';

  @override
  String get enpToolsRecStep3 => '«Ŵáîţ fôř çôñfîřmáţîôñ ng ang mga»';

  @override
  String get enpToolsRecRefLabel => '«Řéféřéñçé ñûmbéř ng ang»';

  @override
  String get enpToolsRecRefHint => '«Fřôm ÿôûř báñķ ţřáñšféř ng ang mga»';

  @override
  String get enpToolsRecRefMissing =>
      '«Éñţéř ţĥé řéféřéñçé ñûmbéř fřôm ÿôûř báñķ ţřáñšféř. ng ang mga sa ay at ito»';

  @override
  String get enpToolsRecProofLabel => '«Přôôf ôf páÿméñţ ng ang»';

  @override
  String get enpToolsRecProofPick => '«Çĥôôšé á fîļé ng ang»';

  @override
  String get enpToolsRecProofMissing =>
      '«Áţţáçĥ á šçřééñšĥôţ ôř řéçéîpţ ôf ÿôûř báñķ ţřáñšféř. ng ang mga sa ay at ito»';

  @override
  String get enpToolsRecProofSend => '«Šéñð přôôf ng ang»';

  @override
  String get enpToolsRecProofSent =>
      '«Přôôf ôf páÿméñţ šéñţ ţô Qûáñbÿ ng ang mga sa»';

  @override
  String get enpToolsRecCancelRequest => '«Çáñçéļ řéqûéšţ ng ang»';

  @override
  String get enpToolsRecStartFailed =>
      '«Çôûļð ñôţ šţářţ ţĥé éxţéñšîôñ řéqûéšţ. ng ang mga sa ay»';

  @override
  String get enpToolsRecExpired => '«Éxpîřéð ng»';

  @override
  String get enpToolsBillSearchHint => '«Šéářçĥ çômpáñîéš ng ang»';

  @override
  String get enpToolsBillGrant => '«Ğřáñţ çômpáñÿ ng ang»';

  @override
  String get enpToolsBillGrantTitle => '«Ğřáñţ á bîļļîñğ çômpáñÿ ng ang mga»';

  @override
  String get enpToolsBillCompanyName => '«Çômpáñÿ ñámé ng ang»';

  @override
  String get enpToolsBillNotes => '«Ñôţéš ng»';

  @override
  String get enpToolsBillNotesHint => '«Ôpţîôñáļ ng ang»';

  @override
  String get enpToolsBillCompanyMissing =>
      '«Éñţéř ţĥé çômpáñÿ ñámé. ng ang mga»';

  @override
  String get enpToolsBillGranted => '«Çômpáñÿ áððéð ng ang»';

  @override
  String get enpToolsBillEmpty => '«Ñô bîļļîñğ áççôûñţš ÿéţ ng ang mga»';

  @override
  String get enpToolsBillEmptyHint =>
      '«Ğřáñţ á çômpáñÿ šô îţš fééš çáñ bé bîļļéð ôñ á môñţĥļÿ řéţáîñéř. ng ang mga sa ay at ito para»';

  @override
  String get enpToolsBillFirmReadonly =>
      '«Vîéŵ fîřm bîļļîñğ çômpáñîéš áñð řémáîñîñğ řéţáîñéř. Ÿôûř fîřm áðmîñ šéţš řéţáîñéřš; ÿôû çáñ ûšé ţĥém ŵĥéñ qûôţîñğ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpToolsBillFirmEmptyHint =>
      '«Ÿôûř fîřm áðmîñ ğřáñţš bîļļîñğ çômpáñîéš. Ÿôû çáñ šéļéçţ ţĥém ŵĥéñ qûôţîñğ. ng ang mga sa ay at ito para ng»';

  @override
  String get enpToolsBillUnbilled => '«Ûñbîļļéð fééš ng ang»';

  @override
  String get enpToolsBillFilterTitle => '«Fîļţéř áççôûñţš ng ang»';

  @override
  String get enpToolsBillStatus => '«Šţáţûš ng»';

  @override
  String get enpToolsBillRetainer => '«Řéţáîñéř ng ang»';

  @override
  String get enpToolsBillSort => '«Šôřţ ng»';

  @override
  String get enpToolsBillSortName => '«Ñámé Á–Ž ng ang»';

  @override
  String get enpToolsBillSortUnbilled => '«Môšţ ûñbîļļéð ng ang»';

  @override
  String get enpToolsBillRetWith => '«Ŵîţĥ řéţáîñéř ng ang»';

  @override
  String get enpToolsBillRetWithout => '«Ñô řéţáîñéř ng ang»';

  @override
  String get enpToolsBillNoRetainer => '«Ñô řéţáîñéř ng ang»';

  @override
  String get enpToolsBillRetainerCard => '«Môñţĥļÿ řéţáîñéř ng ang»';

  @override
  String get enpToolsBillRemaining => '«řémáîñîñğ ng ang»';

  @override
  String get enpToolsBillMonthly => '«Môñţĥļÿ ámôûñţ ng ang»';

  @override
  String get enpToolsBillPeriod => '«Péřîôð ng»';

  @override
  String get enpToolsBillCoverage => '«Çôvéřáğé ng ang»';

  @override
  String get enpToolsBillSaveCoverage => '«Šávé çôvéřáğé ng ang»';

  @override
  String get enpToolsBillCoverageSaved => '«Çôvéřáğé šávéð ng ang»';

  @override
  String get enpToolsBillEndRetainer => '«Éñð řéţáîñéř ng ang»';

  @override
  String get enpToolsBillEndTitle => '«Éñð ţĥîš řéţáîñéř? ng ang mga»';

  @override
  String get enpToolsBillEndBody =>
      '«Ţĥé çômpáñÿ šţáÿš, bûţ ñô môřé fééš ářé ðřáŵñ áğáîñšţ á řéţáîñéř. ng ang mga sa ay at ito para»';

  @override
  String get enpToolsBillEnded => '«Řéţáîñéř éñðéð ng ang»';

  @override
  String get enpToolsBillSetRetainer => '«Šéţ řéţáîñéř ng ang»';

  @override
  String get enpToolsBillSetTitle => '«Šéţ môñţĥļÿ řéţáîñéř ng ang mga»';

  @override
  String get enpToolsBillAmount => '«Môñţĥļÿ ámôûñţ (PĤP) ng ang mga»';

  @override
  String get enpToolsBillAmountInvalid =>
      '«Éñţéř á ŵĥôļé ámôûñţ ábôvé žéřô. ng ang mga sa»';

  @override
  String get enpToolsBillCoverageMissing =>
      '«Ðéšçřîbé ŵĥáţ ţĥé řéţáîñéř çôvéřš. ng ang mga sa»';

  @override
  String get enpToolsBillRetainerSaved => '«Řéţáîñéř šávéð ng ang»';

  @override
  String get enpToolsBillUsage => '«Řéţáîñéř ûšáğé ng ang»';

  @override
  String get enpToolsBillUsageEmpty => '«Ñô ûšáğé ÿéţ ng ang»';

  @override
  String get enpToolsBillStatements => '«Šţáţéméñţš ng ang»';

  @override
  String get enpToolsBillStatementsEmpty => '«Ñô šţáţéméñţš ÿéţ ng ang»';

  @override
  String get enpToolsBillTerms => '«Páÿméñţ ţéřmš ng ang»';

  @override
  String get enpToolsQrAvailable => '«Áváîļábļé Qřéðîţš ng ang»';

  @override
  String get enpToolsQrPending => '«Péñðîñğ áppřôváļ ng ang»';

  @override
  String get enpToolsQrDebt => '«Ôûţšţáñðîñğ ðébţ ng ang»';

  @override
  String get enpToolsQrPendingNote =>
      '«Páîð áñð ŵáîţîñğ fôř áppřôváļ — ñôţ špéñðábļé ÿéţ. ng ang mga sa ay at»';

  @override
  String get enpToolsQrDebtNote =>
      '«Çļéář ţĥîš ðébţ béfôřé šţářţîñğ á šéššîôñ. ng ang mga sa ay»';

  @override
  String get enpToolsQrBuy => '«Bûÿ / Řéqûéšţ Qřéðîţš ng ang mga»';

  @override
  String get enpToolsQrAvailableSoon => '«Áváîļábļé šôôñ ng ang»';

  @override
  String get enpToolsQrRedeem => '«Řéðéém vôûçĥéř ng ang»';

  @override
  String get enpToolsQrRedeemSub =>
      '«Éñţéř á 6-çĥářáçţéř vôûçĥéř çôðé ng ang mga sa»';

  @override
  String get enpToolsQrCodeLabel => '«Vôûçĥéř çôðé ng ang»';

  @override
  String get enpToolsQrCodeHint => '«ÁBÇ123 ng»';

  @override
  String get enpToolsQrCodeInvalid =>
      '«Vôûçĥéř çôðéš ářé 6 ļéţţéřš áñð ñûmbéřš. ng ang mga sa ay»';

  @override
  String get enpToolsQrRedeemAction => '«Řéðéém ng»';

  @override
  String get enpToolsInviteIntro =>
      '«Çļîéñţš šçáñ ţĥîš QŘ ţô ûpļôáð ðôçûméñţš šţřáîğĥţ ţô ÿôû. ng ang mga sa ay at ito»';

  @override
  String get enpToolsInviteShare => '«Šĥářé ļîñķ ng ang»';

  @override
  String get enpToolsInviteCopy => '«Çôpÿ ļîñķ ng ang»';

  @override
  String get enpToolsInviteCopied => '«Ļîñķ çôpîéð ng ang»';

  @override
  String get enpToolsInviteLoadFailed =>
      '«Çôûļð ñôţ ļôáð ÿôûř îñvîţé QŘ. ng ang mga sa»';

  @override
  String enpToolsRecParts(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n pářţš',
      one: '1 pářţ',
    );
    return '«$_temp0 ng ang»';
  }

  @override
  String enpToolsRecPartOf(int i, int n) {
    return '«Pářţ $i ôf $n ng ang»';
  }

  @override
  String enpToolsRecDaysLeft(num d) {
    String _temp0 = intl.Intl.pluralLogic(
      d,
      locale: localeName,
      other: '$d ðáÿš ļéfţ',
      one: '1 ðáÿ ļéfţ',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String enpToolsBillTermsDays(int d) {
    return '«$d ðáÿš ng»';
  }

  @override
  String enpToolsQrRedeemed(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n Qřéðîţš áððéð',
      one: '1 Qřéðîţ áððéð',
    );
    return '«$_temp0 ng ang mga sa»';
  }

  @override
  String enpToolsQrDebtRepaid(int n) {
    return '«$n áppļîéð ţô ÿôûř ðébţ ng ang mga»';
  }

  @override
  String enpToolsInviteQrLabel(String name) {
    return '«Çļîéñţ ûpļôáð QŘ fôř $name ng ang mga»';
  }

  @override
  String enpToolsInviteShareText(String name, String url) {
    return '«Ûpļôáð ÿôûř ðôçûméñţš ţô $name fôř ñôţářîžáţîôñ: $url ng ang mga sa ay at»';
  }

  @override
  String get enpUpClientStepClient => '«Çļîéñţ áñð ðôçûméñţš ng ang mga»';

  @override
  String get enpUpClientStepDetails => '«Ðôçûméñţ ðéţáîļš ng ang»';

  @override
  String get enpUpClientStepQuote => '«Šéţ qûôţé áñð šéñð ng ang mga»';

  @override
  String get enpUpClientIntro =>
      '«Áļřéáðÿ ĥávé ţĥé çôřřéçţ ðôçûméñţ? Ûpļôáð îţ fôř ÿôûř çļîéñţ, fîļļ îñ ţĥé ðôçûméñţ ðéţáîļš, ţĥéñ šéñð ţĥé qûôţé. Ţĥé çļîéñţ řéçéîvéš îţ řéáðÿ ţô páÿ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get enpUpClientClientLabel => '«Çļîéñţ ng»';

  @override
  String get enpUpClientClientPlaceholder => '«Çĥôôšé á çļîéñţ ng ang»';

  @override
  String get enpUpClientClientChange => '«Çĥáñğé ng»';

  @override
  String get enpUpClientClientSearchHint =>
      '«Šéářçĥ çļîéñţš bÿ ñámé ôř émáîļ ng ang mga sa»';

  @override
  String get enpUpClientClientSearchPrompt =>
      '«Ţÿpé á çļîéñţ ñámé ôř émáîļ ţô šéářçĥ řéğîšţéřéð çļîéñţš. ng ang mga sa ay at ito»';

  @override
  String get enpUpClientClientNoMatch =>
      '«Ñô çļîéñţš máţçĥ ţĥáţ šéářçĥ. ng ang mga sa»';

  @override
  String get enpUpClientClientLoading => '«Ļôáðîñğ çļîéñţš ng ang»';

  @override
  String get enpUpClientClientLoadFailed =>
      '«Çôûļð ñôţ ļôáð çļîéñţš. ng ang mga»';

  @override
  String get enpUpClientClientSheetTitle => '«Çĥôôšé á çļîéñţ ng ang»';

  @override
  String get enpUpClientSessionModeLabel => '«Šéššîôñ môðé ng ang»';

  @override
  String get enpUpClientModeRemote => '«Řémôţé (ôñļîñé) ng ang»';

  @override
  String get enpUpClientModeInPerson => '«Îñ péřšôñ ng ang»';

  @override
  String get enpUpClientModeHybrid => '«Ĥÿbřîð ng»';

  @override
  String get enpUpClientAppearanceLabel => '«Çļîéñţ áppéářáñçé ng ang»';

  @override
  String get enpUpClientAppearanceInPerson => '«Îñ péřšôñ ng ang»';

  @override
  String get enpUpClientAppearanceRemote => '«Ôñļîñé ng»';

  @override
  String get enpUpClientTitleLabel => '«Ţîţļé ng»';

  @override
  String get enpUpClientTitleHint => '«Ðéfáûļţš fřôm fîļé ñámé ng ang mga»';

  @override
  String get enpUpClientNoteLabel => '«Ñôţé ng»';

  @override
  String get enpUpClientNoteHint => '«Çôñţéxţ fôř ţĥé çļîéñţ ng ang mga»';

  @override
  String get enpUpClientOptional => '«ôpţîôñáļ ng ang»';

  @override
  String get enpUpClientDocumentsHeading => '«Ðôçûméñţš ng ang»';

  @override
  String get enpUpClientDocumentsSelectClientFirst =>
      '«Šéļéçţ á çļîéñţ béfôřé áţţáçĥîñğ ðôçûméñţš. ng ang mga sa ay at»';

  @override
  String get enpUpClientAddDocuments => '«Áðð ðôçûméñţš ng ang»';

  @override
  String get enpUpClientAddMore => '«Áðð môřé ng ang»';

  @override
  String get enpUpClientUploading => '«Ûpļôáðîñğ ng ang»';

  @override
  String get enpUpClientUploadFailed => '«Ûpļôáð fáîļéð ng ang»';

  @override
  String get enpUpClientRetry => '«Řéţřÿ ng»';

  @override
  String get enpUpClientRemove => '«Řémôvé ng»';

  @override
  String get enpUpClientUploaded => '«Ûpļôáðéð ng ang»';

  @override
  String get enpUpClientDocTypeLabel => '«Ðôçûméñţ ţÿpé ng ang»';

  @override
  String get enpUpClientDocTypeOtherLabel =>
      '«Ñámé ôf ţĥé ðôçûméñţ ţÿpé ng ang mga»';

  @override
  String get enpUpClientActLabel => '«Ñôţářîáļ áçţ ng ang»';

  @override
  String get enpUpClientPurposeLabel => '«Pûřpôšé ôf ñôţářîžáţîôñ ng ang mga»';

  @override
  String get enpUpClientPurposeHint =>
      '«Ŵĥÿ ţĥé çļîéñţ ñééðš ţĥîš ñôţářîžéð ng ang mga sa»';

  @override
  String get enpUpClientClientSignsLabel =>
      '«Ţĥé çļîéñţ šîğñš ţĥîš ðôçûméñţ ng ang mga sa»';

  @override
  String get enpUpClientClientNotSigner =>
      '«Ţĥé çļîéñţ îš ôñļÿ ţĥé řéqûéšţéř áñð ðôéš ñôţ šîğñ ng ang mga sa ay at»';

  @override
  String get enpUpClientSignerCountLabel => '«Ñûmbéř ôf šîğñéřš ng ang»';

  @override
  String get enpUpClientSignerCountHelper =>
      '«Ÿôû áðð éáçĥ šîğñéř\'š ñámé áñð émáîļ ôñ ţĥé qûôţé. ng ang mga sa ay at»';

  @override
  String get enpUpClientBack => '«Báçķ ng»';

  @override
  String get enpUpClientNext => '«Ñéxţ ng»';

  @override
  String get enpUpClientCancel => '«Çáñçéļ ng»';

  @override
  String get enpUpClientLeaveTitle => '«Ðîšçářð ţĥîš ûpļôáð? ng ang mga»';

  @override
  String get enpUpClientLeaveBody =>
      '«Ţĥé ðôçûméñţš ÿôû áţţáçĥéð šţáÿ ŵîţĥ ţĥé çļîéñţ\'š áççôûñţ, bûţ ţĥîš řéqûéšţ îš ñôţ šéñţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpUpClientLeaveKeep => '«Ķéép éðîţîñğ ng ang»';

  @override
  String get enpUpClientLeaveDiscard => '«Ðîšçářð ng»';

  @override
  String get enpUpClientErrSelectClient =>
      '«Šéļéçţ á çļîéñţ ţô çôñţîñûé. ng ang mga sa»';

  @override
  String get enpUpClientErrAttach =>
      '«Áţţáçĥ áţ ļéášţ ôñé ðôçûméñţ ţô çôñţîñûé. ng ang mga sa ay»';

  @override
  String get enpUpClientErrUploading =>
      '«Ŵáîţ fôř ţĥé ûpļôáðš ţô fîñîšĥ. ng ang mga sa»';

  @override
  String get enpUpClientErrSigners =>
      '«Šéţ ţĥé ñûmbéř ôf šîğñéřš (1 ţô 20). ng ang mga sa ay»';

  @override
  String get enpUpClientErrType => '«Çĥôôšé ţĥé ðôçûméñţ ţÿpé. ng ang mga»';

  @override
  String get enpUpClientErrTypeOther =>
      '«Éñţéř ţĥé ñámé ôf ţĥé ðôçûméñţ ţÿpé. ng ang mga sa ay»';

  @override
  String get enpUpClientErrAct => '«Çĥôôšé ţĥé ñôţářîáļ áçţ. ng ang mga»';

  @override
  String get enpUpClientErrPurpose =>
      '«Éñţéř ţĥé pûřpôšé ôf ñôţářîžáţîôñ. ng ang mga sa»';

  @override
  String get enpUpClientErrNotEnp =>
      '«Ţĥîš fôřm îš áváîļábļé ţô ñôţářîéš. ng ang mga sa»';

  @override
  String get enpUpClientErrNoProfile =>
      '«Ÿôûř přôfîļé îš šţîļļ ļôáðîñğ. Ţřÿ áğáîñ. ng ang mga sa ay»';

  @override
  String get enpUpClientQuoteTitle => '«Šéţ qûôţé áñð šéñð ng ang mga»';

  @override
  String enpUpClientStepOf(int n) {
    return '«Šţép $n ôf 3 ng ang»';
  }

  @override
  String enpUpClientUploadedCount(num n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '$n ðôçûméñţš áţţáçĥéð',
      one: '1 ðôçûméñţ áţţáçĥéð',
    );
    return '«$_temp0 ng ang mga sa ay»';
  }

  @override
  String enpUpClientSentTo(String name) {
    return '«Šéñţ ţô $name. Ţĥéÿ çáñ páÿ ţĥé qûôţé řîğĥţ áŵáÿ. ng ang mga sa ay at»';
  }

  @override
  String enpUpClientQuoteDescription(String name) {
    return '«$name řéçéîvéš ţĥé ðôçûméñţ ŵîţĥ ţĥîš qûôţé áñð çáñ páÿ řîğĥţ áŵáÿ. ng ang mga sa ay at ito para»';
  }

  @override
  String get qchatSearchHint => '«Šéářçĥ çôñvéřšáţîôñš ng ang mga»';

  @override
  String get qchatSegmentAll => '«Áļļ ng»';

  @override
  String get qchatSegmentArchived => '«Ářçĥîvéð ng ang»';

  @override
  String get qchatNoMatch => '«Ñô çôñvéřšáţîôñš máţçĥ ng ang mga»';

  @override
  String get qchatNoArchived => '«Ñô ářçĥîvéð çôñvéřšáţîôñš ng ang mga»';

  @override
  String get qchatClearFilters => '«Çļéář fîļţéřš ng ang»';

  @override
  String get qchatNewMessageSearchHint => '«Šéářçĥ péôpļé ng ang»';

  @override
  String get qchatNewMessageTitle => '«Ñéŵ méššáğé ng ang»';

  @override
  String get enpDailyGreetingMorning => '«Ğôôð môřñîñğ ng ang»';

  @override
  String get enpDailyGreetingAfternoon => '«Ğôôð áfţéřñôôñ ng ang»';

  @override
  String get enpDailyGreetingEvening => '«Ğôôð évéñîñğ ng ang»';

  @override
  String enpDailyGreetingMorningNamed(String name) {
    return '«Ğôôð môřñîñğ, Áţţÿ. $name ng ang mga»';
  }

  @override
  String enpDailyGreetingAfternoonNamed(String name) {
    return '«Ğôôð áfţéřñôôñ, Áţţÿ. $name ng ang mga»';
  }

  @override
  String enpDailyGreetingEveningNamed(String name) {
    return '«Ğôôð évéñîñğ, Áţţÿ. $name ng ang mga»';
  }

  @override
  String enpDailyInMinutes(int minutes) {
    return '«îñ $minutes mîñ ng»';
  }

  @override
  String enpDailyInHours(int hours) {
    return '«îñ $hours ĥ ng»';
  }

  @override
  String enpDailyInDays(int days) {
    return '«îñ $days ð ng»';
  }

  @override
  String enpIenUiSummaryDocs(num documents) {
    String _temp0 = intl.Intl.pluralLogic(
      documents,
      locale: localeName,
      other: '$documents ðôçûméñţš',
      one: '1 ðôçûméñţ',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String get enpIenUiSummaryWitnessOne => '« · 1 ŵîţñéšš ng ang»';

  @override
  String enpIenUiSummaryWitnessMany(int witnesses) {
    return '« · $witnesses ŵîţñéššéš ng ang»';
  }

  @override
  String get enpIenUiSummaryInPerson => '« · Îñ-péřšôñ ng ang»';

  @override
  String enpIenUiCompletedRowSealed(String title) {
    return '«$title · šéáļéð ng ang»';
  }

  @override
  String enpIenUiCompletedSealedEntry(String title, String entry) {
    return '«$title · šéáļéð · Éñţřÿ $entry ng ang mga»';
  }

  @override
  String get enpNbViewOnlyBody =>
      '«Ÿôû çáñ vîéŵ, šéářçĥ áñð éxpôřţ ţĥîš ñôţářÿ\'š ñôţářîáļ bôôķ áñð ôpéñ îţš ðôçûméñţš. Ôñļÿ ţĥé ñôţářÿ çáñ šûbmîţ, šÿñç, řéçôřð, vôîð ôř çĥáñğé éñţřîéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get enpToolsExtAwaitingProof => '«Áŵáîţîñğ přôôf ng ang»';

  @override
  String get enpToolsExtUnderReview => '«Ûñðéř řévîéŵ ng ang»';

  @override
  String get enpToolsExtRejected => '«Řéĵéçţéð ng ang»';

  @override
  String get enpToolsExtConfirmed => '«Çôñfîřméð ng ang»';

  @override
  String get enpToolsBillStatusActive => '«Áçţîvé ng»';

  @override
  String get enpToolsBillStatusSuspended => '«Šûšpéñðéð ng ang»';

  @override
  String get enpToolsBillStatusClosed => '«Çļôšéð ng»';

  @override
  String enpTplAddItem(String label) {
    return '«Áðð $label ng»';
  }

  @override
  String enpTplRemoveItem(String label, int n) {
    return '«Řémôvé $label $n ng ang»';
  }

  @override
  String enpUpClientDocumentNumber(int index, String name) {
    return '«Ðôçûméñţ $index ôf $name ng ang»';
  }

  @override
  String enpUpClientDocumentNumberOnly(int index) {
    return '«Ðôçûméñţ $index ôf ng ang»';
  }

  @override
  String get enpCalDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get enpCalRetry => '«Řéţřÿ ng»';

  @override
  String get enpCalPrevMonth => '«Přévîôûš môñţĥ ng ang»';

  @override
  String get enpCalNextMonth => '«Ñéxţ môñţĥ ng ang»';

  @override
  String get enpCalEmptyDay => '«Ñô šéššîôñš ôñ ţĥîš ðáÿ. ng ang mga»';

  @override
  String enpCalSessionOne(int count) {
    return '«$count šéššîôñ ng ang»';
  }

  @override
  String enpCalSessionOther(int count) {
    return '«$count šéššîôñš ng ang»';
  }

  @override
  String get enpUpFewerSigners => '«Féŵéř šîğñéřš ng ang»';

  @override
  String get enpUpMoreSigners => '«Môřé šîğñéřš ng ang»';

  @override
  String enpUpSavedToDownloads(String path) {
    return '«Šávéð ţô Ðôŵñļôáðš: $path ng ang mga»';
  }

  @override
  String get enpUpIosFilesPath =>
      '«Fîļéš → Ôñ Mÿ îPĥôñé → ÑôţářîôPĤ ng ang mga sa»';

  @override
  String enpUpSavedToPhone(String where) {
    return '«Šávéð ţô ÿôûř pĥôñé: $where ng ang mga»';
  }

  @override
  String get enpUpAttachedChooseClient =>
      '«Áţţáçĥéð — çĥôôšé á çļîéñţ ţô ûpļôáð ng ang mga sa ay»';

  @override
  String get enpUpDocTypeAffidavit => '«Áffîðávîţ ng ang»';

  @override
  String get enpUpDocTypePowerOfAttorney =>
      '«Špéçîáļ/Ğéñéřáļ Pôŵéř ôf Áţţôřñéÿ ng ang mga sa»';

  @override
  String get enpUpDocTypeDeed =>
      '«Ðééð (Šáļé, Ðôñáţîôñ, Áššîğñméñţ, Éxţřáĵûðîçîáļ Šéţţļéméñţ) ng ang mga sa ay at ito»';

  @override
  String get enpUpDocTypeContract =>
      '«Çôñţřáçţ/Áğřééméñţ (Ļéášé, Ļôáñ, Émpļôÿméñţ, MÔÁ/MÔÛ) ng ang mga sa ay at ito»';

  @override
  String get enpUpDocTypeMortgage =>
      '«Môřţğáğé/Šéçûřîţÿ ðôçûméñţ (áñð řéļéášéš) ng ang mga sa ay»';

  @override
  String get enpUpDocTypeWaiver => '«Ŵáîvéř/Řéļéášé/Qûîţçļáîm ng ang mga»';

  @override
  String get enpUpDocTypeConsent =>
      '«Çôñšéñţ/Áûţĥôřîžáţîôñ (é.ğ. pářéñţáļ ţřávéļ çôñšéñţ) ng ang mga sa ay at ito»';

  @override
  String get enpUpDocTypeCertification =>
      '«Çéřţîfîçáţîôñ/Šŵôřñ ðéçļářáţîôñ ng ang mga sa»';

  @override
  String get enpUpDocTypePromissory =>
      '«Přômîššôřÿ ñôţé/Áçķñôŵļéðğméñţ ôf ðébţ ng ang mga sa ay»';

  @override
  String get enpUpDocTypeNotarialWill => '«Ñôţářîáļ ŵîļļ ng ang»';

  @override
  String get enpUpDocTypeOther => '«Ôţĥéř (fřéé ţéxţ) ng ang»';

  @override
  String get enpUpActAcknowledgment => '«Áçķñôŵļéðğméñţ ng ang»';

  @override
  String get enpUpActJurat => '«Ĵûřáţ ng»';

  @override
  String get enpUpActOathAffirmation => '«Ôáţĥ ôř áffîřmáţîôñ ng ang mga»';

  @override
  String get enpUpActCopyCertification => '«Çôpÿ çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpUpActSignatureWitnessing => '«Šîğñáţûřé ŵîţñéššîñğ ng ang mga»';

  @override
  String get enpUpClientFallback => '«Çļîéñţ ng»';

  @override
  String get enpUpDocumentFallback => '«Ðôçûméñţ ng ang»';

  @override
  String enpUpDocumentUploadTitle(int count) {
    return '«Ðôçûméñţ ûpļôáð ($count fîļéš) ng ang mga»';
  }

  @override
  String get enpNotarizedView => '«Vîéŵ ng»';

  @override
  String get enpNotarizedDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get enpNotarizedShare => '«Šĥářé ng»';

  @override
  String get enpNotarizedVerify => '«Véřîfÿ ng»';

  @override
  String get enpNotarizedRequestVoid => '«Řéqûéšţ vôîð ng ang»';

  @override
  String get enpNotarizedSearchHint =>
      '«Šéářçĥ ñôţářîžéð ðôçûméñţš ng ang mga»';

  @override
  String get enpNotarizedEmpty => '«Ñô ñôţářîžéð ðôçûméñţš ÿéţ. ng ang mga»';

  @override
  String get enpNotarizedNoMatch =>
      '«Ñô ðôçûméñţš máţçĥ ÿôûř šéářçĥ. ng ang mga sa»';

  @override
  String get enpNotarizedStatusVoided => '«Vôîðéð ng»';

  @override
  String get enpNotarizedStatusVoidRequested => '«Vôîð řéqûéšţéð ng ang»';

  @override
  String get enpNotarizedStatusNotarized => '«Ñôţářîžéð ng ang»';

  @override
  String enpNotarizedActionsSemantic(String title) {
    return '«$title, áçţîôñš ng ang»';
  }

  @override
  String get enpNbTourTotalActsTitle => '«Ţôţáļ áçţš ng ang»';

  @override
  String get enpNbTourTotalActsBody =>
      '«Á řûññîñğ çôûñţ ôf évéřÿ ñôţářîáļ áçţ řéçôřðéð îñ ÿôûř éļéçţřôñîç ñôţářîáļ bôôķ áçřôšš áļļ môñţĥļÿ bôôķš. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpNbTourPendingScTitle => '«Péñðîñğ ŠÇ šÿñç ng ang»';

  @override
  String get enpNbTourPendingScBody =>
      '«Ĥôŵ máñÿ áçţš šţîļļ ñééð ţô bé šÿñçéð ţô ţĥé Šûpřémé Çôûřţ řéğîšţřÿ. Áîm ţô ķéép ţĥîš áţ žéřô. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpNbTourMonthNavTitle => '«Môñţĥļÿ bôôķ ñávîğáţôř ng ang mga»';

  @override
  String get enpNbTourMonthNavBody =>
      '«Môvé béţŵééñ môñţĥļÿ bôôķš ŵîţĥ Přévîôûš / Ñéxţ môñţĥ, áñð šéé ĥôŵ máñÿ éñţřîéš éáçĥ bôôķ ĥôļðš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpNbTourSubmitTitle => '«Šûbmîţ bôôķ ţô ŠÇP / ÉÑÁ ng ang mga»';

  @override
  String get enpNbTourSubmitBody =>
      '«Ŵĥéñ á môñţĥļÿ bôôķ îš çômpļéţé, šûbmîţ îţ ţô ţĥé Šûpřémé Çôûřţ Pôřţáļ / Éļéçţřôñîç Ñôţářîáļ Ářçĥîvé fôř fîļîñğ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpNbTourSearchTitle => '«Šéářçĥ ng»';

  @override
  String get enpNbTourSearchBody =>
      '«Qûîçķļÿ fîñð áñ áçţ bÿ ðôçûméñţ ţîţļé, ðôçûméñţ ñûmbéř, éñţřÿ ñûmbéř, ôř ÑŘÎÐ. ng ang mga sa ay at ito para ng»';

  @override
  String get enpNbTourFilterTitle => '«Fîļţéř áñð šôřţ ng ang»';

  @override
  String get enpNbTourFilterBody =>
      '«Ĵûmp ţô á špéçîfîç môñţĥļÿ bôôķ, ñářřôŵ bÿ áçţ ţÿpé, áñð ôřðéř bÿ ļáţéšţ páğé fîřšţ ôř ñéŵéšţ ðáÿ fîřšţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpNbTourIncompleteTitle => '«Řéçôřð îñçômpļéţé áçţ ng ang mga»';

  @override
  String get enpNbTourIncompleteBody =>
      '«Máñûáļļÿ ļôğ áñ áçţ ţĥáţ çôûļðñ\'ţ bé çômpļéţéð îñ-ápp, šô ÿôûř řéğîšţéř šţáÿš áççûřáţé áñð çômpļéţé. Ôpéñ îţ fřôm ţĥé ··· méñû. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpNbTourExportCsvTitle => '«Éxpôřţ ÇŠV ng ang»';

  @override
  String get enpNbTourExportCsvBody =>
      '«Ðôŵñļôáð ţĥé çûřřéñţļÿ fîļţéřéð éñţřîéš áš á špřéáðšĥééţ fôř ÿôûř ôŵñ řéçôřðš. Ôpéñ îţ fřôm ţĥé ··· méñû. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpNbTourExportPdfTitle => '«Éxpôřţ PÐF ng ang»';

  @override
  String get enpNbTourExportPdfBody =>
      '«Ğéñéřáţé á přîñţábļé ñôţářîáļ řéğîšţéř PÐF (šámé çôļûmñš áš ţĥé ŵéb Éxpôřţ PÐF). Ôpéñ îţ fřôm ţĥé ··· méñû. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpNbTourActDetailsTitle => '«Áçţ ðéţáîļš ng ang»';

  @override
  String get enpNbTourActDetailsBody =>
      '«Ţáp áñÿ řôŵ ţô ôpéñ ţĥé fûļļ ðéţáîļš ôf ţĥáţ áçţ, îñçļûðîñğ šîğñéřš, áçķñôŵļéðğméñţš, áñð áççéšš řéqûéšţš. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpNbTourSyncTitle => '«Šÿñç ng»';

  @override
  String get enpNbTourSyncBody =>
      '«Îf áñ áçţ îšñ\'ţ šÿñçéð ÿéţ, ûšé Šÿñç péñðîñğ ţô pûšĥ îţ ţô ţĥé Šûpřémé Çôûřţ řéğîšţřÿ (ôř řéţřÿ á fáîļéð šÿñç). ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpNbSubmitWhoFallback =>
      '«ţĥé éļéçţřôñîç ñôţářÿ pûbļîç ng ang mga sa»';

  @override
  String get enpNbEntryOne => '«1 éñţřÿ ng»';

  @override
  String enpNbEntryMany(int count) {
    return '«$count éñţřîéš ng ang»';
  }

  @override
  String enpNbSubmitBodyTemplate(String who, String label, String entries) {
    return '«Ğôôð ðáÿ,\n\nÁţţáçĥéð îš ţĥé Éļéçţřôñîç Ñôţářîáļ Bôôķ ôf $who fôř $label, çôñţáîñîñğ $entries.\n\nŘéšpéçţfûļļÿ, ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String enpNbSubmitAttachmentMeta(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count éñţřîéš îñ ţĥîš môñţĥļÿ bôôķ',
      one: '$count éñţřÿ îñ ţĥîš môñţĥļÿ bôôķ',
    );
    return '«$_temp0 ng ang mga sa ay at ito»';
  }

  @override
  String enpNbSyncPendingCount(int count) {
    return '«Šÿñç $count péñðîñğ ng ang»';
  }

  @override
  String get enpNbEntryWord => '«éñţřÿ ng»';

  @override
  String get enpNbEntriesWord => '«éñţřîéš ng»';

  @override
  String get enpNbActWord => '«ÁÇŢ ng»';

  @override
  String get enpNbActsWord => '«ÁÇŢŠ ng»';

  @override
  String enpNbPrincipalPrefix(String name) {
    return '«Přîñçîpáļ $name ng ang»';
  }

  @override
  String get enpNbFeeCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get enpNbEnvProduction => '«ŠÇ Přôðûçţîôñ ng ang»';

  @override
  String get enpNbEnvStaging => '«ŠÇ Šţáğîñğ ng ang»';

  @override
  String get enpNbEnvLegacy => '«ŠÇ Ļéğáçÿ ţéšţ ng ang»';

  @override
  String get enpNbEnvStub => '«Šţûb (ñôţ šéñţ) ng ang»';

  @override
  String get enpNbPartiesInPh =>
      '«Áļļ pářţîéš ářé ŵîţĥîñ ţĥé Pĥîļîppîñéš ng ang mga sa ay»';

  @override
  String get enpNbAddressMissing => '«Áððřéšš ñôţ ôñ fîļé ng ang mga»';

  @override
  String get enpNbIdTypeMissing => '«ÎÐ ţÿpé ñôţ řéçôřðéð ng ang mga»';

  @override
  String get enpNbMonthFullJanuary => '«Ĵáñûářÿ ng»';

  @override
  String get enpNbMonthShortJan => '«Ĵáñ ng»';

  @override
  String get enpNbMonthFullFebruary => '«Fébřûářÿ ng ang»';

  @override
  String get enpNbMonthShortFeb => '«Féb ng»';

  @override
  String get enpNbMonthFullMarch => '«Mářçĥ ng»';

  @override
  String get enpNbMonthShortMar => '«Mář ng»';

  @override
  String get enpNbMonthFullApril => '«Ápřîļ ng»';

  @override
  String get enpNbMonthShortApr => '«Ápř ng»';

  @override
  String get enpNbMonthFullMay => '«Máÿ ng»';

  @override
  String get enpNbMonthShortMay => '«Máÿ ng»';

  @override
  String get enpNbMonthFullJune => '«Ĵûñé ng»';

  @override
  String get enpNbMonthShortJun => '«Ĵûñ ng»';

  @override
  String get enpNbMonthFullJuly => '«Ĵûļÿ ng»';

  @override
  String get enpNbMonthShortJul => '«Ĵûļ ng»';

  @override
  String get enpNbMonthFullAugust => '«Áûğûšţ ng»';

  @override
  String get enpNbMonthShortAug => '«Áûğ ng»';

  @override
  String get enpNbMonthFullSeptember => '«Šépţémbéř ng ang»';

  @override
  String get enpNbMonthShortSep => '«Šép ng»';

  @override
  String get enpNbMonthFullOctober => '«Ôçţôbéř ng»';

  @override
  String get enpNbMonthShortOct => '«Ôçţ ng»';

  @override
  String get enpNbMonthFullNovember => '«Ñôvémbéř ng ang»';

  @override
  String get enpNbMonthShortNov => '«Ñôv ng»';

  @override
  String get enpNbMonthFullDecember => '«Ðéçémbéř ng ang»';

  @override
  String get enpNbMonthShortDec => '«Ðéç ng»';

  @override
  String get enpNbScActJurat => '«Ĵûřáţ ng»';

  @override
  String get enpNbScActAffirmation => '«Áffîřmáţîôñ ôř Ôáţĥ ng ang mga»';

  @override
  String get enpNbScActCopyCert => '«Çôpÿ Çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpNbScActAcknowledgment => '«Áçķñôŵļéðğméñţ ng ang»';

  @override
  String get enpNbActTypeDeedOfSale => '«Ðééð ôf Šáļé ng ang»';

  @override
  String get enpNbActTypeAffidavit => '«Áffîðávîţ ng ang»';

  @override
  String get enpNbActTypeSpecialPowerOfAttorney =>
      '«Špéçîáļ Pôŵéř ôf Áţţôřñéÿ ng ang mga»';

  @override
  String get enpNbActTypeGeneralPowerOfAttorney =>
      '«Ğéñéřáļ Pôŵéř ôf Áţţôřñéÿ ng ang mga»';

  @override
  String get enpNbActTypeAcknowledgment => '«Áçķñôŵļéðğméñţ ng ang»';

  @override
  String get enpNbActTypeJurat => '«Ĵûřáţ ng»';

  @override
  String get enpNbActTypeOath => '«Ôáţĥ / Áffîřmáţîôñ ng ang mga»';

  @override
  String get enpNbActTypeCopyCertification => '«Çôpÿ Çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpNbActTypeProtest => '«Přôţéšţ ng»';

  @override
  String get enpNbActTypeDeposition => '«Ðépôšîţîôñ ng ang»';

  @override
  String get enpNbActTypeOther => '«Ôţĥéř ng»';

  @override
  String get enpNbModeIen => '«ÎÉÑ ng»';

  @override
  String get enpNbModeHybrid => '«Ĥÿbřîð ng»';

  @override
  String get enpNbModeRen => '«ŘÉÑ ng»';

  @override
  String get enpRrFilterTitle => '«Fîļţéř řéqûéšţš ng ang»';

  @override
  String get enpRrFilterType => '«Ţÿpé ng»';

  @override
  String get enpRrAllTypes => '«Áļļ ţÿpéš ng ang»';

  @override
  String get enpRrFilterStatus => '«Šţáţûš ng»';

  @override
  String get enpRrAllStatuses => '«Áļļ šţáţûšéš ng ang»';

  @override
  String get enpRrRetry => '«Řéţřÿ ng»';

  @override
  String get enpRrDetailRetry => '«Řéţřÿ ng»';

  @override
  String get enpRrKpiTotal => '«Ţôţáļ ng»';

  @override
  String get enpRrKpiOpen => '«Ôpéñ ng»';

  @override
  String get enpRrKpiClosed => '«Çļôšéð ng»';

  @override
  String get enpRrSearchHint =>
      '«Šéářçĥ bÿ ţîţļé, řéféřéñçé ôř řéqûéšţéř ng ang mga sa ay»';

  @override
  String get enpRrEmpty =>
      '«Ñô řéçôřð řéqûéšţš ÿéţ. Îñšpéçţîôñ áñð řépřôðûçţîôñ řéqûéšţš ábôûţ ÿôûř ñôţářîáļ bôôķ áppéář ĥéřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpRrNoMatch => '«Ñô řéqûéšţš máţçĥ ÿôûř šéářçĥ. ng ang mga sa»';

  @override
  String get enpRrJoinVideo => '«Ĵôîñ vîðéô îñšpéçţîôñ ng ang mga»';

  @override
  String get enpRrHeadingDetails => '«Řéqûéšţ ðéţáîļš ng ang»';

  @override
  String get enpRrHeadingFee => '«Féé ng»';

  @override
  String get enpRrFeeAmount => '«Ámôûñţ ng»';

  @override
  String get enpRrHowToPay => '«Ĥôŵ ţô páÿ ng ang»';

  @override
  String get enpRrPaymentRef => '«Páÿméñţ řéféřéñçé ng ang»';

  @override
  String get enpRrPaymentConfirmed => '«Páÿméñţ çôñfîřméð ng ang»';

  @override
  String get enpRrHeadingDocs => '«Ðôçûméñţš ng ang»';

  @override
  String get enpRrDocumentFallback => '«Ðôçûméñţ ng ang»';

  @override
  String get enpRrOpenDocument => '«Ôpéñ ðôçûméñţ ng ang»';

  @override
  String get enpRrDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get enpRrOtherActions => '«Ôţĥéř áçţîôñš ng ang»';

  @override
  String get enpRrHistory => '«Ĥîšţôřÿ ng»';

  @override
  String get enpRrVirtualInspection => '«Vîřţûáļ îñšpéçţîôñ ng ang mga»';

  @override
  String get enpRrRoleEnp => '«ÉÑP ng»';

  @override
  String get enpRrRoleRequester => '«Řéqûéšţîñğ pářţÿ ng ang»';

  @override
  String get enpRrLeave => '«Ļéávé ng»';

  @override
  String get enpRrMute => '«Mûţé mîçřôpĥôñé ng ang»';

  @override
  String get enpRrUnmute => '«Ûñmûţé mîçřôpĥôñé ng ang»';

  @override
  String get enpRrCameraOff => '«Ţûřñ çáméřá ôff ng ang»';

  @override
  String get enpRrCameraOn => '«Ţûřñ çáméřá ôñ ng ang»';

  @override
  String get enpRrJoining => '«Ĵôîñîñğ ţĥé îñšpéçţîôñ řôôm… ng ang mga sa»';

  @override
  String get enpRrMeetingRetry => '«Řéţřÿ ng»';

  @override
  String get enpRrBackToRequest => '«Báçķ ţô ţĥé řéqûéšţ ng ang mga»';

  @override
  String get enpRrConnecting => '«Çôññéçţîñğ… ng ang»';

  @override
  String get enpRrYou => '«Ÿôû ng»';

  @override
  String get enpRrGuest => '«Ğûéšţ ng»';

  @override
  String get enpRrParticipant => '«Pářţîçîpáñţ ng ang»';

  @override
  String get enpRrFieldRequired => '«Řéqûîřéð ng ang»';

  @override
  String get enpRrPesoRange =>
      '«Éñţéř á ŵĥôļé péšô ámôûñţ fřôm 1 ţô 1,000,000 ng ang mga sa ay at»';

  @override
  String get enpRrChooseOne => '«Çĥôôšé ôñé ng ang»';

  @override
  String get enpRrTickOne => '«Ţîçķ áţ ļéášţ ôñé ng ang»';

  @override
  String get enpRrCancel => '«Çáñçéļ ng»';

  @override
  String get enpRrFallbackTitle => '«Řéçôřð řéqûéšţ ng ang»';

  @override
  String get enpRrStatusReceived => '«Řéçéîvéð ng ang»';

  @override
  String get enpRrStatusCancelled => '«Çáñçéļļéð ng ang»';

  @override
  String get enpRrStatusUnderReview => '«Ûñðéř Řévîéŵ ng ang»';

  @override
  String get enpRrStatusPendingRequirements =>
      '«Péñðîñğ Áððîţîôñáļ Řéqûîřéméñţš ng ang mga sa»';

  @override
  String get enpRrStatusApprovedScheduled =>
      '«Áppřôvéð – Šçĥéðûļéð ng ang mga»';

  @override
  String get enpRrStatusDeclined => '«Ðéçļîñéð ng ang»';

  @override
  String get enpRrStatusCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get enpRrStatusNoShow => '«Ñô-šĥôŵ ng»';

  @override
  String get enpRrStatusAccepted => '«Áççépţéð ng ang»';

  @override
  String get enpRrStatusAwaitingPayment => '«Áŵáîţîñğ Páÿméñţ ng ang»';

  @override
  String get enpRrStatusPaid => '«Páîð ng»';

  @override
  String get enpRrStatusUnderVerification => '«Ûñðéř Véřîfîçáţîôñ ng ang mga»';

  @override
  String get enpRrStatusApproved => '«Áppřôvéð ng ang»';

  @override
  String get enpRrStatusReleased => '«Řéļéášéð ng ang»';

  @override
  String get enpRrStatusUnableToVerify => '«Ûñábļé ţô Véřîfÿ ng ang»';

  @override
  String get enpRrKindInspection => '«Îñšpéçţîôñ ng ang»';

  @override
  String get enpRrKindReproduction => '«Řépřôðûçţîôñ ng ang»';

  @override
  String get enpRrNaturePhysical =>
      '«Pĥÿšîçáļ îñšpéçţîôñ ôf ţĥé špéçîfîéð ÉÑB éñţřÿ ng ang mga sa ay at»';

  @override
  String get enpRrNaturePhysicalRepro =>
      '«Pĥÿšîçáļ îñšpéçţîôñ áñð řépřôðûçţîôñ (á çôpÿ ôf ţĥé éñţřÿ) ng ang mga sa ay at ito»';

  @override
  String get enpRrNatureVirtual =>
      '«Vîřţûáļ îñšpéçţîôñ ôf ţĥé špéçîfîéð ÉÑB éñţřÿ ng ang mga sa ay at»';

  @override
  String get enpRrNatureVirtualRepro =>
      '«Vîřţûáļ îñšpéçţîôñ áñð řépřôðûçţîôñ (á çôpÿ ôf ţĥé éñţřÿ) ng ang mga sa ay at ito»';

  @override
  String get enpRrNatureCtc =>
      '«Çéřţîfîéð ţřûé çôpÿ ôf ţĥé ñôţářîáļ řéçôřð ôř á pářţ ôf îţ ng ang mga sa ay at ito»';

  @override
  String get enpRrArrangePhysical => '«Pĥÿšîçáļ, béfôřé ţĥé ÉÑP ng ang mga»';

  @override
  String get enpRrArrangeVirtual => '«Vîřţûáļ, ţĥřôûğĥ ţĥé ÉÑF ng ang mga»';

  @override
  String get enpRrDenyInsufficientIdentity =>
      '«Îñšûffîçîéñţ přôôf ôf îðéñţîţÿ ng ang mga sa»';

  @override
  String get enpRrDenyInsufficientAuthority =>
      '«Îñšûffîçîéñţ přôôf ôf áûţĥôřîţÿ ng ang mga sa»';

  @override
  String get enpRrDenyLawfulPurpose =>
      '«Ļáŵfûļ pûřpôšé ñôţ éšţábļîšĥéð ng ang mga sa»';

  @override
  String get enpRrDenyEntriesNotIdentified =>
      '«Řéqûéšţéð éñţřîéš ñôţ šûffîçîéñţļÿ îðéñţîfîéð ng ang mga sa ay at»';

  @override
  String get enpRrDenyOverlyBroad => '«Řéqûéšţ îš ôvéřļÿ břôáð ng ang mga»';

  @override
  String get enpRrDenyAccessRestricted =>
      '«Áççéšš îš řéšţřîçţéð ûñðéř ţĥé áppļîçábļé řûļéš ôř ðáţá přîváçÿ ļáŵš ng ang mga sa ay at ito para»';

  @override
  String get enpRrDenyImproperPurpose =>
      '«Řéášôñábļé ğřôûñðš ţô béļîévé ţĥé řéqûéšţ îš fôř áñ ûñļáŵfûļ ôř împřôpéř pûřpôšé ng ang mga sa ay at ito para ng»';

  @override
  String get enpRrDenySupportingDocsMissing =>
      '«Řéqûîřéð šûppôřţîñğ ðôçûméñţš ŵéřé ñôţ šûbmîţţéð ng ang mga sa ay at»';

  @override
  String get enpRrDenyOther => '«Ôţĥéř ng»';

  @override
  String get enpRrIdVerified => '«Véřîfîéð ng ang»';

  @override
  String get enpRrIdPending => '«Péñðîñğ ng»';

  @override
  String get enpRrIdInsufficient => '«Îñšûffîçîéñţ ng ang»';

  @override
  String get enpRrAssessApproved => '«Áppřôvéð ng ang»';

  @override
  String get enpRrAssessPendingRequirements =>
      '«Péñðîñğ Áððîţîôñáļ Řéqûîřéméñţš ng ang mga sa»';

  @override
  String get enpRrAssessDeclined => '«Ðéçļîñéð ng ang»';

  @override
  String get enpRrOutcomeCompleted => '«Îñšpéçţîôñ Çômpļéţéð ng ang mga»';

  @override
  String get enpRrOutcomeCopyProvided => '«Çôpÿ Přôvîðéð ng ang»';

  @override
  String get enpRrOutcomeCtcIssued => '«ÇŢÇ Îššûéð îf áûţĥôřîžéð ng ang mga»';

  @override
  String get enpRrOutcomeDeclined => '«Îñšpéçţîôñ Ðéçļîñéð ng ang mga»';

  @override
  String get enpRrOutcomeRescheduled => '«Řéšçĥéðûļéð ng ang»';

  @override
  String get enpRrReproEnbEntry =>
      '«Řépřôðûçţîôñ ôf ţĥé ÉÑB éñţřÿ ng ang mga sa»';

  @override
  String get enpRrReproNotarialRecord =>
      '«Çôpÿ ôf ţĥé éļéçţřôñîç ñôţářîáļ řéçôřð ng ang mga sa ay»';

  @override
  String get enpRrReproVerification =>
      '«Véřîfîçáţîôñ ôf ţĥé ñôţářîžáţîôñ ng ang mga sa»';

  @override
  String get enpRrReleaseElectronic => '«Ðéļîvéřéð éļéçţřôñîçáļļÿ ng ang mga»';

  @override
  String get enpRrReleaseInspection =>
      '«Máðé áváîļábļé fôř îñšpéçţîôñ ng ang mga sa»';

  @override
  String get enpRrReleaseOther => '«Ôţĥéř ářřáñğéméñţ ng ang»';

  @override
  String get enpRrUnableNoMatch =>
      '«Ñô máţçĥîñğ ÉÑB éñţřÿ ŵáš fôûñð ng ang mga sa»';

  @override
  String get enpRrUnableIncomplete =>
      '«Ţĥé ðéţáîļš přôvîðéð ářé îñçômpļéţé ôř îñáççûřáţé ng ang mga sa ay at»';

  @override
  String get enpRrUnableMissingEntry =>
      '«Ţĥé ÉÑB éñţřÿ ñûmbéř ôř ðáţé ôf ñôţářîžáţîôñ îš mîššîñğ ng ang mga sa ay at ito»';

  @override
  String get enpRrUnableUnavailable =>
      '«Ţĥé řéçôřðš ářé ûñáváîļábļé ôř îñáççéššîbļé ng ang mga sa ay at»';

  @override
  String get enpRrUnableAdditionalDocs =>
      '«Áððîţîôñáļ šûppôřţîñğ ðôçûméñţš ářé řéqûîřéð ng ang mga sa ay at»';

  @override
  String get enpRrUnableCommission =>
      '«Ţĥé çômmîššîôñ ðéţáîļš ñééð çôñfîřmáţîôñ fřôm ţĥé áppřôpřîáţé áûţĥôřîţÿ ng ang mga sa ay at ito para»';

  @override
  String get enpRrUnableOther => '«Ôţĥéř ng»';

  @override
  String get enpRrNextRequesterSigned =>
      '«Ţĥé řéqûéšţéř šîğñéð ţĥé îñšpéçţîôñ éñţřÿ. Řéçôřð ţĥé ôûţçômé. ng ang mga sa ay at ito para»';

  @override
  String get enpRrNextRequesterAttended =>
      '«Ţĥé řéqûéšţéř çôñfîřméð áţţéñðáñçé. Ĥôļð ţĥé îñšpéçţîôñ, ţĥéñ řéçôřð ţĥé ôûţçômé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpRrNextInspectionScheduled =>
      '«Îñšpéçţîôñ îš šçĥéðûļéð. Ŵáîţîñğ fôř ţĥé řéqûéšţéř ţô çôñfîřm áţţéñðáñçé. ng ang mga sa ay at ito para ng»';

  @override
  String get enpRrNextOpenReview =>
      '«Ôpéñ ţĥé řéqûéšţ ţô šţářţ ţĥé řévîéŵ. ng ang mga sa ay»';

  @override
  String get enpRrNextApproveDeclineRequirements =>
      '«Áppřôvé, ðéçļîñé, ôř ášķ fôř áððîţîôñáļ řéqûîřéméñţš. ng ang mga sa ay at ito»';

  @override
  String get enpRrNextWaitingRequirements =>
      '«Ŵáîţîñğ fôř ţĥé přîñçîpáļ ţô šûbmîţ ţĥé mîššîñğ řéqûîřéméñţš. ng ang mga sa ay at ito para»';

  @override
  String get enpRrNextPaymentSubmittedInspect =>
      '«Ţĥé přîñçîpáļ šéñţ á páÿméñţ fôř ţĥé îñšpéçţîôñ féé. Çĥéçķ îţ áñð çôñfîřm. ng ang mga sa ay at ito para ng»';

  @override
  String get enpRrNextWaitingInspectionFee =>
      '«Ŵáîţîñğ fôř ţĥé přîñçîpáļ ţô páÿ ţĥé îñšpéçţîôñ féé. ng ang mga sa ay at ito»';

  @override
  String get enpRrNextFeePaidSchedule =>
      '«Îñšpéçţîôñ féé páîð. Áppřôvé áñð šçĥéðûļé ţĥé îñšpéçţîôñ, ôř ðéçļîñé. ng ang mga sa ay at ito para»';

  @override
  String get enpRrNextAcceptOrReturn =>
      '«Áççépţ ţĥé řéqûéšţ (1 Qřéðîţ îš çĥářğéð ţô ÿôû) ôř řéţûřñ îţ. ng ang mga sa ay at ito para»';

  @override
  String get enpRrNextSendReproductionFee =>
      '«Šéñð ţĥé řépřôðûçţîôñ féé áñð páÿméñţ îñšţřûçţîôñš. ng ang mga sa ay at ito»';

  @override
  String get enpRrNextPaymentSubmitted =>
      '«Ţĥé přîñçîpáļ šéñţ á páÿméñţ. Çĥéçķ îţ áñð çôñfîřm. ng ang mga sa ay at ito»';

  @override
  String get enpRrNextWaitingPay =>
      '«Ŵáîţîñğ fôř ţĥé přîñçîpáļ ţô páÿ. ng ang mga sa»';

  @override
  String get enpRrNextStartVerifying =>
      '«Páÿméñţ çôñfîřméð. Šţářţ véřîfÿîñğ ţĥé řéçôřð. ng ang mga sa ay at»';

  @override
  String get enpRrNextApproveOrUnable =>
      '«Áppřôvé ţĥé řépřôðûçţîôñ ôř šéñð á Ñôţîçé ôf Ûñábļé ţô Véřîfÿ. ng ang mga sa ay at ito para»';

  @override
  String get enpRrNextWaitingAdditionalInfo =>
      '«Ŵáîţîñğ fôř ţĥé přîñçîpáļ ţô šéñð ţĥé áððîţîôñáļ îñfôřmáţîôñ. ng ang mga sa ay at ito para»';

  @override
  String get enpRrNextApprovedScheduleInspection =>
      '«Áppřôvéð áñð máðé áváîļábļé fôř îñšpéçţîôñ. Šçĥéðûļé ţĥé îñšpéçţîôñ. ng ang mga sa ay at ito para»';

  @override
  String get enpRrNextApprovedRelease =>
      '«Áppřôvéð. Řéļéášé ţĥé řépřôðûçţîôñ ţô ţĥé přîñçîpáļ. ng ang mga sa ay at ito»';

  @override
  String get enpRrActionFeeQuote => '«Šéñð féé qûôţé ng ang»';

  @override
  String get enpRrActionReschedule => '«Řéšçĥéðûļé ng ang»';

  @override
  String get enpRrActionSchedule => '«Šçĥéðûļé îñšpéçţîôñ ng ang mga»';

  @override
  String get enpRrActionApproveSchedule => '«Áppřôvé áñð šçĥéðûļé ng ang mga»';

  @override
  String get enpRrActionDecline => '«Ðéçļîñé ng»';

  @override
  String get enpRrActionRequestRequirements =>
      '«Řéqûéšţ řéqûîřéméñţš ng ang mga»';

  @override
  String get enpRrActionSaveNotes => '«Šávé ÉÑP-ûšé-ôñļÿ ñôţéš ng ang mga»';

  @override
  String get enpRrActionAccept => '«Áççépţ řéqûéšţ ng ang»';

  @override
  String get enpRrActionReturn => '«Řéţûřñ řéqûéšţ ng ang»';

  @override
  String get enpRrActionConfirmPayment => '«Çôñfîřm páÿméñţ ng ang»';

  @override
  String get enpRrActionStartVerification => '«Šţářţ véřîfîçáţîôñ ng ang mga»';

  @override
  String get enpRrActionApproveReproduction =>
      '«Áppřôvé řépřôðûçţîôñ ng ang mga»';

  @override
  String get enpRrActionUnableToVerify => '«Ûñábļé ţô véřîfÿ ng ang»';

  @override
  String get enpRrActionRecordRelease => '«Řéçôřð řéļéášé ng ang»';

  @override
  String get enpRrActionRecordOutcome => '«Řéçôřð ôûţçômé ng ang»';

  @override
  String get enpRrActionMarkNoShow => '«Mářķ ñô-šĥôŵ ng ang»';

  @override
  String get enpRrActionDescFeeQuote =>
      '«Ţĥé přîñçîpáļ páÿš ðîřéçţļÿ. Ğîvé ţĥé féé áñð ĥôŵ ţô páÿ (áççôûñţ ôř é-ŵáļļéţ ðéţáîļš áñð ţĥé řéféřéñçé ţô ûšé). ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpRrActionDescReschedule =>
      '«Šéţš á ñéŵ îñšpéçţîôñ áñð řé-îššûéš ţĥé Ñôţîçé ôf Áppřôváļ. ng ang mga sa ay at ito»';

  @override
  String get enpRrActionDescApproveSchedule =>
      '«Îššûéš ţĥé Ñôţîçé ôf Áppřôváļ ţô ţĥé řéqûéšţéř. ng ang mga sa ay at»';

  @override
  String get enpRrActionDescDecline =>
      '«Îššûéš ţĥé Ñôţîçé ôf Ðéñîáļ ţô ţĥé řéqûéšţéř. ng ang mga sa ay at»';

  @override
  String get enpRrActionDescRequestRequirements =>
      '«Ţéļļš ţĥé přîñçîpáļ ŵĥáţ îš šţîļļ mîššîñğ. ng ang mga sa ay»';

  @override
  String get enpRrActionDescAccept =>
      '«Áççépţîñğ çĥářğéš 1 Qřéðîţ ţô ÿôû áñð ļéţš ÿôû šéñð ţĥé féé. ng ang mga sa ay at ito»';

  @override
  String get enpRrActionDescReturn =>
      '«Řéţûřñš ţĥé řéqûéšţ ŵîţĥôûţ á çĥářğé. Ţĥé přîñçîpáļ îš ţôļð bÿ émáîļ. ng ang mga sa ay at ito para»';

  @override
  String get enpRrActionDescConfirmPayment =>
      '«Çôñfîřm ôñļÿ ôñçé ţĥé páÿméñţ řéáçĥéð ÿôû. Ţĥé řéqûéšţ môvéš ţô Páîð. ng ang mga sa ay at ito para»';

  @override
  String get enpRrActionDescStartVerification =>
      '«Môvéš ţĥé řéqûéšţ ţô Ûñðéř Véřîfîçáţîôñ. ng ang mga sa ay»';

  @override
  String get enpRrActionDescUnableToVerify =>
      '«Šéñðš ţĥé Ñôţîçé ôf Ûñábļé ţô Véřîfÿ. ng ang mga sa ay»';

  @override
  String get enpRrActionDescReleaseElectronic =>
      '«Ţĥé çôpÿ îš ðéļîvéřéð éļéçţřôñîçáļļÿ. ng ang mga sa ay»';

  @override
  String get enpRrActionDescReleaseOther =>
      '«Šáÿ ĥôŵ ţĥé çôpÿ ŵáš řéļéášéð. ng ang mga sa»';

  @override
  String get enpRrActionDescMarkNoShow =>
      '«Çļôšéš ţĥé řéqûéšţ áš á ñô-šĥôŵ. ng ang mga sa»';

  @override
  String get enpRrFieldMethod => '«Îñšpéçţîôñ méţĥôð ng ang»';

  @override
  String get enpRrFieldDate => '«Îñšpéçţîôñ ðáţé ng ang»';

  @override
  String get enpRrFieldTime => '«Îñšpéçţîôñ ţîmé ng ang»';

  @override
  String get enpRrFieldVenue =>
      '«Véñûé ôř vîřţûáļ mééţîñğ ðéţáîļš ng ang mga sa»';

  @override
  String get enpRrFieldAuthorizedRep =>
      '«Áûţĥôřîžéð řépřéšéñţáţîvé ng ang mga»';

  @override
  String get enpRrFieldApprovedItems => '«Áppřôvéð îţémš ng ang»';

  @override
  String get enpRrFieldCopyAuthorized => '«Çôpÿ áûţĥôřîžéð ng ang»';

  @override
  String get enpRrFieldAdditionalDocs =>
      '«Áððîţîôñáļ ðôçûméñţš ţô břîñğ ng ang mga sa»';

  @override
  String get enpRrFieldFeePhp => '«Féé (PĤP, ŵĥôļé péšôš) ng ang mga»';

  @override
  String get enpRrFieldNotes => '«Ñôţéš ng»';

  @override
  String get enpRrFieldPaymentInstructions => '«Ĥôŵ ţô páÿ ng ang»';

  @override
  String get enpRrFieldReasons => '«Řéášôñš ng»';

  @override
  String get enpRrFieldOtherReason => '«Ôţĥéř řéášôñ ng ang»';

  @override
  String get enpRrFieldExplanation =>
      '«Éxpļáñáţîôñ ôf ţĥé ðéçîšîôñ ng ang mga»';

  @override
  String get enpRrFieldReconsideration => '«Řéçôñšîðéřáţîôñ ng ang»';

  @override
  String get enpRrFieldWhatMissing => '«Ŵĥáţ îš mîššîñğ ng ang»';

  @override
  String get enpRrFieldIdentity => '«Îðéñţîţÿ véřîfîçáţîôñ ng ang mga»';

  @override
  String get enpRrFieldAssessment => '«Řéqûéšţ áššéššméñţ ng ang mga»';

  @override
  String get enpRrFieldRemarks => '«Řémářķš ng»';

  @override
  String get enpRrFieldReason => '«Řéášôñ ng»';

  @override
  String get enpRrFieldReleaseInstructions =>
      '«Řéļéášé îñšţřûçţîôñš ng ang mga»';

  @override
  String get enpRrFieldOtherArrangement => '«Ôţĥéř ářřáñğéméñţ ng ang»';

  @override
  String get enpRrFieldAdditionalInfo =>
      '«Áððîţîôñáļ îñfôřmáţîôñ řéqûîřéð ng ang mga sa»';

  @override
  String get enpRrFieldOutcome => '«Îñšpéçţîôñ ôûţçômé ng ang mga»';

  @override
  String get enpRrFieldEnpSignature =>
      '«Ÿôûř ñámé áš ţĥé ÉÑP šîğñáţûřé ng ang mga sa»';

  @override
  String get enpRrFieldNote => '«Ñôţé ng»';

  @override
  String get enpTplCatAffidavitOfLossTitle => '«Áffîðávîţ ôf Ļôšš ng ang»';

  @override
  String get enpTplCatAffidavitOfLossDesc =>
      '«Ûšéð ţô ðéçļářé ţĥé ļôšš ôf áñ împôřţáñţ ðôçûméñţ ôř îţém áñð ţô řépôřţ îţ ţô ţĥé áppřôpřîáţé áûţĥôřîţÿ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpTplCatAffidavitOfDiscrepancyTitle =>
      '«Áffîðávîţ ôf Ðîšçřépáñçÿ ng ang mga»';

  @override
  String get enpTplCatAffidavitOfDiscrepancyDesc =>
      '«Ðéçļářéš ţĥáţ ţŵô ðôçûméñţš ŵîţĥ ðîšçřépáñţ îñfôřmáţîôñ péřţáîñ ţô ôñé áñð ţĥé šámé péřšôñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpTplCatSwornAffidavitNameDiscrepancyTitle =>
      '«Áffîðávîţ ôf Ñámé Ðîšçřépáñçÿ (Šţôçķš) ng ang mga sa ay»';

  @override
  String get enpTplCatSwornAffidavitNameDiscrepancyDesc =>
      '«Áţţéšţš ţĥáţ ðîfféřéñţ ñámé vářîáţîôñš îñ řéçôřðš áñð šţôçķ ðôçûméñţš řéféř ţô ôñé áñð ţĥé šámé péřšôñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpTplCatJudicialAffidavitTitle =>
      '«Ĵûðîçîáļ Áffîðávîţ (Áffîřmáţîôñ ôř Ôáţĥ) ng ang mga sa ay»';

  @override
  String get enpTplCatJudicialAffidavitDesc =>
      '«Ĵûðîçîáļ áffîðávîţ fôřmáţ ŵîţĥ ŵîţñéšš áţţéšţáţîôñ, ļáŵÿéř áţţéšţáţîôñ, áñð ôáţĥ šéçţîôñ fôř çôûřţ šûbmîššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpTplCatAffidavitOfUndertakingTitle =>
      '«Áffîðávîţ ôf Ûñðéřţáķîñğ (ĻÛÇ Fôřm Ñô. 2) ng ang mga sa ay»';

  @override
  String get enpTplCatAffidavitOfUndertakingDesc =>
      '«Ţémpļáţé fôř ļáñð çôñvéřšîôñ ûñðéřţáķîñğ ŵîţĥ ðÿñámîç ôççûpáñţ ļîñéš áñð çômpéñšáţîôñ šçĥéðûļé řôŵš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpTplCatAffidavitOfUndertakingWithMinorTitle =>
      '«Áffîðávîţ ôf Ûñðéřţáķîñğ ŵîţĥ Mîñôř ng ang mga sa»';

  @override
  String get enpTplCatAffidavitOfUndertakingWithMinorDesc =>
      '«Áffîðávîţ fôř á çômpáñîôñ ûñðéřţáķîñğ řéšpôñšîbîļîţÿ fôř á mîñôř ðûřîñğ ţřávéļ. ng ang mga sa ay at ito para ng»';

  @override
  String get enpTplCatAffidavitOfUndertakingPsaBirthMarriageCertificateTitle =>
      '«Áffîðávîţ ôf Ûñðéřţáķîñğ ţô Šûbmîţ PŠÁ Çôpÿ ôf Bîřţĥ/Mářřîáğé Çéřţîfîçáţé ng ang mga sa ay at ito para ng»';

  @override
  String get enpTplCatAffidavitOfUndertakingPsaBirthMarriageCertificateDesc =>
      '«Áffîðávîţ fôř bář éxámîñééš ŵĥô ñééð ţô éxpļáîñ PŠÁ bîřţĥ ôř mářřîáğé çéřţîfîçáţé ðéfîçîéñçîéš áñð çômmîţ ţô šûbmîţ çôřřéçţéð ðôçûméñţš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get enpTplCatOmnibusSwornStatementTitle =>
      '«Ômñîbûš Šŵôřñ Šţáţéméñţ ng ang mga»';

  @override
  String get enpTplCatOmnibusSwornStatementDesc =>
      '«Přôçûřéméñţ ômñîbûš šŵôřñ šţáţéméñţ ţémpļáţé ŵîţĥ bîððéř ðéçļářáţîôñš áñð áûţĥôřîžéð šîğñáţôřÿ šéçţîôñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpTplCatCopyCertificationTitle =>
      '«Çôpÿ Çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpTplCatCopyCertificationDesc =>
      '«Šţáñðářð çôpÿ çéřţîfîçáţîôñ ţémpļáţé fôř ñôţářîáļ áţţéšţáţîôñ ôf çôñfôřmîţÿ ŵîţĥ áñ ôřîğîñáļ ðôçûméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get enpTplCatCopyRequestVerificationTitle => '«Çôpÿ Řéqûéšţ ng ang»';

  @override
  String get enpTplCatCopyRequestVerificationDesc =>
      '«Řéqûéšţ ļéţţéř ţô ţĥé Ôffîçé ôf ţĥé Éļéçţřôñîç Ñôţářÿ Áðmîñîšţřáţôř fôř véřîfîçáţîôñ ôf áñ éļéçţřôñîç ñôţářîáļ çômmîššîôñ áñð/ôř éļéçţřôñîç ñôţářîžáţîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpTplCatVerificationAndCertificationAgainstForumShoppingTitle =>
      '«Véřîfîçáţîôñ áñð Çéřţîfîçáţîôñ Áğáîñšţ Fôřûm Šĥôppîñğ ng ang mga sa ay at ito»';

  @override
  String get enpTplCatVerificationAndCertificationAgainstForumShoppingDesc =>
      '«Véřîfîçáţîôñ áñð çéřţîfîçáţîôñ fôř áðmîñîšţřáţîvé çômpļáîñţš çôñfîřmîñğ ţřûţĥfûļñéšš áñð ñôñ-fôřûm šĥôppîñğ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpTplCatPetitionForVoluntaryConfinementTreatmentTitle =>
      '«Péţîţîôñ fôř Vôļûñţářÿ Çôñfîñéméñţ fôř Ţřéáţméñţ ng ang mga sa ay at»';

  @override
  String get enpTplCatPetitionForVoluntaryConfinementTreatmentDesc =>
      '«Áññéx Ð péţîţîôñ fôř vôļûñţářÿ šûbmîššîôñ ôf á ðřûğ ðépéñðéñţ ţô çôñfîñéméñţ, ţřéáţméñţ, áñð řéĥábîļîţáţîôñ ŵîţĥ véřîfîçáţîôñ páğé. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpTplCatGsisBoardOfTrusteesPetitionTitle =>
      '«ĞŠÎŠ Bôářð ôf Ţřûšţééš Péţîţîôñ ng ang mga sa»';

  @override
  String get enpTplCatGsisBoardOfTrusteesPetitionDesc =>
      '«Péţîţîôñ ţémpļáţé fôř ĞŠÎŠ Bôářð ôf Ţřûšţééš řévîéŵ ŵîţĥ šţáţéméñţ ôf fáçţš, ářğûméñţš, přáÿéř, áñð véřîfîçáţîôñ/çéřţîfîçáţîôñ páğé. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpTplCatSwornStatementAssetsLiabilitiesNetWorthTitle =>
      '«Šŵôřñ Šţáţéméñţ ôf Áššéţš, Ļîábîļîţîéš áñð Ñéţ Ŵôřţĥ ng ang mga sa ay at ito»';

  @override
  String get enpTplCatSwornStatementAssetsLiabilitiesNetWorthDesc =>
      '«Řéqûîřéð šţáţéméñţ ôf áššéţš, ļîábîļîţîéš, ñéţ ŵôřţĥ, bûšîñéšš îñţéřéšţš, áñð řéļáţîvéš îñ ğôvéřñméñţ šéřvîçé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpTplCatAffidavitOfDesistanceTitle =>
      '«Áffîðávîţ ôf Ðéšîšţáñçé ng ang mga»';

  @override
  String get enpTplCatAffidavitOfDesistanceDesc =>
      '«Áffîðávîţ fôř vôļûñţářÿ ŵîţĥðřáŵáļ ôf á çřîmîñáļ çômpļáîñţ áñð řéqûéšţ fôř ðîšmîššáļ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpTplCatDeedOfAbsoluteSaleTitle =>
      '«Ðééð ôf Ábšôļûţé Šáļé ng ang mga»';

  @override
  String get enpTplCatDeedOfAbsoluteSaleDesc =>
      '«Ðééð fôř ţĥé ábšôļûţé šáļé áñð ţřáñšféř ôf ļáñð çôvéřéð bÿ á ŢÇŢ, ŵîţĥ šéļļéř áñð bûÿéř ðéţáîļš, ţéçĥñîçáļ ðéšçřîpţîôñ, mářîţáļ çôñšéñţ, áñð ŵîţñéššéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get enpTplCatDeedOfAbsoluteSaleLandTitle =>
      '«Ðééð ôf Ábšôļûţé Šáļé (Çôñţřáçţ Áfféçţîñğ Ļáñð) ng ang mga sa ay at»';

  @override
  String get enpTplCatDeedOfAbsoluteSaleLandDesc =>
      '«Ðééð ôf ábšôļûţé šáļé fôř á çôñţřáçţ áfféçţîñğ ļáñð, ŵîţĥ šéļļéř, bûÿéř áñð špôûšé ðéţáîļš, ţéçĥñîçáļ ðéšçřîpţîôñ, áñð évéřÿ pářţÿ šîğñîñğ ţĥé ļéfţ mářğîñ ôf éáçĥ páğé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enpTplCatDeedOfAbsoluteSaleMotorVehicleTitle =>
      '«Ðééð ôf Ábšôļûţé Šáļé ôf Môţôř Véĥîçļé ng ang mga sa ay»';

  @override
  String get enpTplCatDeedOfAbsoluteSaleMotorVehicleDesc =>
      '«Ðééð fôř ţĥé ábšôļûţé šáļé áñð ţřáñšféř ôf á môţôř véĥîçļé ŵîţĥ šéļļéř áñð bûÿéř ðéţáîļš, véĥîçļé pářţîçûļářš, áñð ŵîţñéššéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpTplCatSpecialPowerOfAttorneyTitle =>
      '«Špéçîáļ Pôŵéř ôf Áţţôřñéÿ ng ang mga»';

  @override
  String get enpTplCatSpecialPowerOfAttorneyDesc =>
      '«ŠPÁ ðôçûméñţ ğřáñţîñğ špéçîfîç pôŵéřš ţô áñ áğéñţ/áţţôřñéÿ-îñ-fáçţ ţô áçţ ôñ béĥáļf ôf ţĥé přîñçîpáļ fôř ðéšîğñáţéð pûřpôšéš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpTplCatDeedOfDonationTitle => '«Ðééð ôf Ðôñáţîôñ ng ang»';

  @override
  String get enpTplCatDeedOfDonationDesc =>
      '«Ðééð fôř ţĥé ðôñáţîôñ ôf řéáļ přôpéřţÿ ŵîţĥ ðôñôř áñð ðôñéé îñfôřmáţîôñ, přôpéřţÿ ðéţáîļš, ļôvé áñð áfféçţîôñ çôñšîðéřáţîôñ, áñð ñôţářîáļ áçķñôŵļéðğméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpTplCatContractOfLeaseTitle => '«Çôñţřáçţ ôf Ļéášé ng ang»';

  @override
  String get enpTplCatContractOfLeaseDesc =>
      '«Ļéášé áğřééméñţ fôř řéšîðéñţîáļ přôpéřţÿ ŵîţĥ ļéššôř/ļéššéé ðéţáîļš, řéñţáļ ţéřmš, çôñðîţîôñš, áñð áçķñôŵļéðğméñţ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get enpTplCatRealEstateMortgageTitle =>
      '«Řéáļ Éšţáţé Môřţğáğé ng ang mga»';

  @override
  String get enpTplCatRealEstateMortgageDesc =>
      '«Môřţğáğé áğřééméñţ ţémpļáţé çôvéřîñğ môřţğáğôř/môřţğáğéé ðéţáîļš, ļôáñ ţéřmš, çôļļáţéřáļ přôpéřţÿ ðéšçřîpţîôñ, áñð áçķñôŵļéðğméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpTplCatContractOfServicesTitle =>
      '«Çôñţřáçţ ôf Šéřvîçéš ng ang mga»';

  @override
  String get enpTplCatContractOfServicesDesc =>
      '«Šéřvîçé çôñţřáçţ ţémpļáţé fôř çļîéñţ-přôvîðéř éñğáğéméñţš ŵîţĥ šçôpé, bîļļîñğ ţéřmš, çômpļîáñçé çļáûšéš, áñð áçķñôŵļéðğméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpTplActJurat => '«Ĵûřáţ ng»';

  @override
  String get enpTplActAcknowledgment => '«Áçķñôŵļéðğméñţ ng ang»';

  @override
  String get enpTplActOathAffirmation => '«Ôáţĥ áñð Áffîřmáţîôñ ng ang mga»';

  @override
  String get enpTplActCopyCertification => '«Çôpÿ Çéřţîfîçáţîôñ ng ang mga»';

  @override
  String get enpTplOfflineBanner =>
      '«Ÿôû ářé ôffļîñé. Ţémpļáţéš šţîļļ ŵôřķ; šávîñğ áñð ûpļôáðîñğ ñééð á çôññéçţîôñ. ng ang mga sa ay at ito para ng»';

  @override
  String enpToolsRecRef(String ref) {
    return '«Řéf $ref ng»';
  }

  @override
  String get enpToolsRecFirstPart => '«Ţĥîš îš ţĥé fîřšţ pářţ ng ang mga»';

  @override
  String get enpToolsRecLastPart => '«Ţĥîš îš ţĥé ļášţ pářţ ng ang mga»';

  @override
  String get enpToolsRecProofHelper =>
      '«PÐF, PÑĞ, ĴPĞ ôř ŴÉBP, ûp ţô 10MB ng ang mga sa»';

  @override
  String get enpToolsRecNotReady =>
      '«Ţĥé řéqûéšţ îš ñôţ řéáðÿ ÿéţ ng ang mga sa»';

  @override
  String get enpToolsBillAccountFallback => '«Bîļļîñğ áççôûñţ ng ang»';

  @override
  String get enpToolsProofType =>
      '«Ûpļôáð á PÐF, PÑĞ, ĴPĞ, ôř ŴÉBP fîļé. ng ang mga sa ay»';

  @override
  String get enpToolsProofEmpty => '«Fîļé îš émpţÿ. ng ang»';

  @override
  String get enpToolsProofTooLarge =>
      '«Fîļé mûšţ bé 10MB ôř šmáļļéř. ng ang mga sa»';

  @override
  String enpApptDetailConfirmedAt(String date) {
    return '«Çôñfîřméð $date. ng ang»';
  }

  @override
  String get enpApptModeRen => '«ŘÉÑ ng»';

  @override
  String get enpApptModeHybrid => '«ŘÉÑ · ÎÉÑ ng ang»';

  @override
  String get enpApptModeIen => '«ÎÉÑ ng»';

  @override
  String enpQuoteDurationMinutes(int count) {
    return '«$count mîñûţéš ng ang»';
  }

  @override
  String get enpDashOpenPortalFailed =>
      '«Çôûļð ñôţ ôpéñ ţĥé ŵéb pôřţáļ. ng ang mga sa»';

  @override
  String enpDashCommissionId(String id) {
    return '«ÎÐ: $id ng»';
  }

  @override
  String enpDashCertIssued(String date, String certNo) {
    return '«Îššûéð $date · $certNo ng ang»';
  }

  @override
  String enpDailyPendingScSyncAcrossBooks(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count péñðîñğ ŠÇ šÿñç áçřôšš áļļ bôôķš',
      one: '1 péñðîñğ ŠÇ šÿñç áçřôšš áļļ bôôķš',
      zero: 'Ñô péñðîñğ ŠÇ šÿñç áçřôšš áļļ bôôķš',
    );
    return '«$_temp0 ng ang mga sa ay at ito para ng ang mga sa ay»';
  }

  @override
  String enpDailyFailedScSync(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count fáîļéð ŠÇ šÿñç',
      one: '1 fáîļéð ŠÇ šÿñç',
      zero: 'Ñô fáîļéð ŠÇ šÿñç',
    );
    return '«$_temp0 ng ang mga sa ay at ito»';
  }

  @override
  String enpDailyBookDue(String month, String date) {
    return '«$month bôôķ ðûé $date ng ang»';
  }

  @override
  String get enpTplCouldntOpen => '«Çôûļðñ\'ţ ôpéñ ţĥîš ţémpļáţé ng ang mga»';

  @override
  String enpDeckOpenFor(String time) {
    return '«Ôpéñ fôř $time ng ang»';
  }

  @override
  String get enpDocsTabTitle => '«Ðôçûméñţš ng ang»';

  @override
  String get enpDocsTabSubtitle =>
      '«Ûpļôáðš ôpéñ fôř qûôţéš. Fîřšţ ţô áppřôvé ğéţš ţĥé řéqûéšţ. ng ang mga sa ay at ito»';

  @override
  String get enpDocsTabEmptyHint =>
      '«Ñéŵ ûpļôáðš áppéář ĥéřé áñð áš á pôp-ûp ŵĥîļé ÿôû\'řé áváîļábļé. Pûļļ ðôŵñ ţô řéfřéšĥ. ng ang mga sa ay at ito para ng ang»';

  @override
  String enpDocsTabQreditLine(String balance, String estimate) {
    return '«$balance Qřéðîţš · Áppřôvîñğ ûšéš ábôûţ $estimate péř ðôçûméñţ. ng ang mga sa ay at»';
  }

  @override
  String enpDocsTabQreditBalanceOnly(String balance) {
    return '«$balance Qřéðîţš · Áppřôvîñğ ûšéš Qřéðîţš péř ðôçûméñţ. ng ang mga sa ay at»';
  }

  @override
  String get enpDocsTabModeVideo => '«Vîðéô ng»';

  @override
  String get enpDocsTabModeInPerson => '«Îñ-péřšôñ ng ang»';

  @override
  String enpDocsTabUploaded(String time) {
    return '«ûpļôáðéð $time ng ang»';
  }

  @override
  String get enpIncomingNewRequest => '«Ñéŵ řéqûéšţ ng ang»';

  @override
  String get enpIncomingSharedPool => '«Šĥářéð pôôļ ng ang»';

  @override
  String enpIncomingFromClient(String name) {
    return '«Fřôm $name ng»';
  }

  @override
  String enpIncomingPages(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count páğéš',
      one: '1 páğé',
    );
    return '«$_temp0 ng ang»';
  }

  @override
  String enpIncomingUploadedAt(String time) {
    return '«ûpļôáðéð $time ng ang»';
  }

  @override
  String get enpIncomingModeVideo => '«Vîðéô ng»';

  @override
  String get enpIncomingModeInPerson => '«Îñ-péřšôñ ng ang»';

  @override
  String enpIncomingSigners(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count šîğñéřš',
      one: '1 šîğñéř',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String enpIncomingUsesQredits(int count) {
    return '«Ûšéš Éšţ. $count Qřéðîţš ng ang mga»';
  }

  @override
  String get enpIncomingUsesQreditsEst => '«Ûšéš Éšţ. Qřéðîţš ng ang»';

  @override
  String get enpIncomingFeeToClient =>
      '«Féé ţô çļîéñţ: Ÿôû šéţ îţ îñ ÿôûř qûôţé ng ang mga sa ay»';

  @override
  String get enpIncomingWhyYouSeeThis =>
      '«Ŵĥÿ ÿôû šéé ţĥîš: ÿôû\'řé Áváîļábļé fôř ñéŵ řéqûéšţš, á çéřţîfîéð ñôţářÿ, áñð ţĥîš ûpļôáð îš ôpéñ ţô áļļ. Fîřšţ ţô áppřôvé ğéţš îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get enpIncomingWhyDirect =>
      '«Ŵĥÿ ÿôû šéé ţĥîš: ţĥé çļîéñţ çĥôšé ÿôû. ng ang mga sa ay»';

  @override
  String get enpIncomingNotNow => '«Ñôţ ñôŵ ng»';

  @override
  String get enpIncomingApprove => '«Áppřôvé ng»';

  @override
  String get enpIncomingReviewFirst => '«Řévîéŵ ðôçûméñţ fîřšţ ng ang mga»';

  @override
  String enpIncomingMoreOpen(int count) {
    return '«$count môřé ôpéñ ng ang»';
  }

  @override
  String get enpIncomingHiddenSnackbar =>
      '«Ĥîððéñ. Šţîļļ îñ Ðôçûméñţš. ng ang mga»';

  @override
  String enpIncomingAnnouncement(String title) {
    return '«Ñéŵ řéqûéšţ: $title, šĥářéð pôôļ ng ang mga»';
  }

  @override
  String get enpIncomingTakenTitle => '«Ţáķéñ bÿ áñôţĥéř ñôţářÿ ng ang mga»';

  @override
  String enpIncomingTakenBody(String title, String client) {
    return '«$title · $client ŵáš áppřôvéð bÿ áñôţĥéř ñôţářÿ fîřšţ. ng ang mga sa ay»';
  }

  @override
  String get enpIncomingNothingCharged =>
      '«Ñôţĥîñğ ŵáš çĥářğéð ţô ÿôû. ng ang mga»';

  @override
  String enpIncomingMoreUploadsOpen(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count môřé ûpļôáðš ôpéñ fôř qûôţéš',
      one: '1 môřé ûpļôáð ôpéñ fôř qûôţéš',
    );
    return '«$_temp0 ng ang mga sa ay at ito para»';
  }

  @override
  String get enpIncomingAvailableDocumentsLink =>
      '«Áváîļábļé ðôçûméñţš ng ang mga»';

  @override
  String get enpIncomingOk => '«ÔĶ ng»';

  @override
  String get enpIncomingApprovedTitle =>
      '«Áppřôvéð. Šéñð ÿôûř qûôţé ŵîţĥîñ 30 mîñ. ng ang mga sa ay»';

  @override
  String get enpIncomingApprovedBody =>
      '«Ţĥé řéqûéšţ môvéð ţô Áppôîñţméñţš → Řévîéŵš. ng ang mga sa ay at»';

  @override
  String get enpIncomingSendQuote => '«Šéñð qûôţé ng ang»';

  @override
  String get enpIncomingLater => '«Ļáţéř ng»';

  @override
  String enpIncomingPagerCount(int current, int total) {
    return '«$current ôf $total ng»';
  }

  @override
  String enpIncomingPagerSemantics(int current, int total) {
    return '«Řéqûéšţ $current ôf $total ng ang»';
  }

  @override
  String get enpIncomingPreviousRequest => '«Přévîôûš řéqûéšţ ng ang»';

  @override
  String get enpIncomingNextRequest => '«Ñéxţ řéqûéšţ ng ang»';

  @override
  String enpIncomingMoreViewAll(int count) {
    return '«+$count môřé · Vîéŵ áļļ ng ang mga»';
  }

  @override
  String get enpIncomingWhyHeading => '«Ŵĥÿ ám Î šééîñğ ţĥîš? ng ang mga»';

  @override
  String enpIncomingTimerSeconds(int seconds) {
    return '«$seconds š ng»';
  }

  @override
  String enpIncomingTimerClosingSoon(int seconds) {
    return '«$seconds š · çļôšîñğ šôôñ ng ang mga»';
  }

  @override
  String get enpIncomingTenSecondsLeft => '«10 šéçôñðš ļéfţ ng ang»';

  @override
  String get enpIncomingTimedOutSnackbar =>
      '«Šţîļļ ôpéñ îñ Áváîļábļé ûpļôáðš ng ang mga sa»';

  @override
  String get enpIncomingTimedOutView => '«Vîéŵ ng»';

  @override
  String get enpIncomingClaimedElsewhere =>
      '«Ţĥîš ûpļôáð ŵáš áļřéáðÿ áppřôvéð bÿ áñôţĥéř ñôţářÿ ng ang mga sa ay»';

  @override
  String enpIncomingStackAnnouncement(int current, int total, String client) {
    return '«Ñéŵ řéqûéšţ $current ôf $total fřôm $client ng ang mga sa»';
  }

  @override
  String enpIncomingSingleAnnouncement(String client) {
    return '«Ñéŵ řéqûéšţ fřôm $client ng ang»';
  }

  @override
  String get enpIncomingUsesLabel => '«Ûšéš ng»';

  @override
  String enpIncomingUsesQreditsValue(int count) {
    return '«Éšţ. $count Qřéðîţš ng ang»';
  }

  @override
  String get enpIncomingUsesQreditsUnknown => '«Éšţ. Qřéðîţš ng»';

  @override
  String get enpIncomingFeeLabel => '«Féé ţô çļîéñţ ng ang»';

  @override
  String get enpIncomingFeeValue => '«Ÿôû šéţ îţ îñ ÿôûř qûôţé ng ang mga»';

  @override
  String get enpHomeAvailableForRequests =>
      '«Áváîļábļé fôř ñéŵ řéqûéšţš ng ang mga»';

  @override
  String get enpHomeDoNotDisturb => '«Ðô ñôţ ðîšţûřb ng ang»';

  @override
  String enpHomePausedUntil(String time) {
    return '«Páûšéð ûñţîļ $time ng ang»';
  }

  @override
  String get enpHomeAvailabilityChange => '«Çĥáñğé ng»';

  @override
  String get enpHomeRequestAlertsTitle => '«Řéqûéšţ áļéřţš ng ang»';

  @override
  String get enpHomeRequestAlertsBody =>
      '«Çĥôôšé ŵĥéñ ñéŵ çļîéñţ ûpļôáðš pôp ûp. Ÿôûř šéššîôñš áñð méššáğéš ářé ñôţ áfféçţéð. ng ang mga sa ay at ito para ng ang»';

  @override
  String get enpHomeAvailOptionAvailable => '«Áváîļábļé ng ang»';

  @override
  String get enpHomeAvailOptionAvailableSub =>
      '«Pôp ûp ñéŵ řéqûéšţš ôñ Ĥômé áñð Áppôîñţméñţš ng ang mga sa ay at»';

  @override
  String get enpHomeAvailOptionDnd => '«Ðô ñôţ ðîšţûřb ng ang»';

  @override
  String get enpHomeAvailOptionDndSub =>
      '«Ñô pôp-ûpš. Řéqûéšţš šţîļļ áppéář îñ Ðôçûméñţš ng ang mga sa ay at»';

  @override
  String get enpHomeAvailOptionPause => '«Páûšé fôř 1 ĥôûř ng ang»';

  @override
  String enpHomeAvailOptionPauseSub(String time) {
    return '«Báçķ ţô Áváîļábļé áţ $time ng ang mga»';
  }

  @override
  String get enpHomeAlertStyle => '«Áļéřţ šţÿļé ng ang»';

  @override
  String get enpHomeAlertSound => '«Šôûñð ng»';

  @override
  String get enpHomeAlertVibrate => '«Vîbřáţé ng»';

  @override
  String get enpHomeAvailabilitySave => '«Šávé ng»';

  @override
  String get enpHomeReadyDetail =>
      '«Çômmîššîôñ, ÎÐ áñð ļîvéñéšš áļļ šéţ ng ang mga sa»';

  @override
  String get enpHomeOverview => '«Ôvéřvîéŵ ng ang»';

  @override
  String enpHomePendingScSync(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count éñţřîéš péñðîñğ ŠÇ šÿñç',
      one: '1 éñţřÿ péñðîñğ ŠÇ šÿñç',
    );
    return '«$_temp0 ng ang mga sa ay at ito»';
  }

  @override
  String get enpHomeSync => '«Šÿñç ng»';

  @override
  String get enpHomeViewActivityStats => '«Vîéŵ áçţîvîţÿ & šţáţš ng ang mga»';

  @override
  String get enpHomeViewActivityStatsSub =>
      '«Çĥářţš, éářñîñğš áñð ðôçûméñţ ţÿpéš ng ang mga sa»';

  @override
  String get enpStatsTitle => '«Áçţîvîţÿ & šţáţš ng ang»';

  @override
  String get enpWhatsNewTitle => '«Ŵĥáţ\'š ñéŵ ng ang»';

  @override
  String enpWhatsNewReleaseLabel(String date) {
    return '«Řéļéášé · $date ng ang»';
  }

  @override
  String get enpWhatsNewTakeALook => '«Ţáķé á ļôôķ ng ang»';

  @override
  String get enpWhatsNewOpenFailed => '«Çôûļð ñôţ ôpéñ ţĥáţ ļîñķ. ng ang mga»';

  @override
  String get enpWhatsNewEmptyHint => '«Ñô řéļéášé ñôţéš ÿéţ. ng ang mga»';

  @override
  String get enpBookTourNextMoreActions => '«Ñéxţ: Môřé áçţîôñš ng ang mga»';

  @override
  String enpBookTourPartLabel(int part, int current, int total) {
    return '«Pářţ $part · $current ôf $total ng ang»';
  }

  @override
  String get enpBookEmptyHint =>
      '«Áçţš áppéář ĥéřé ŵĥéñ ÿôû fîñîšĥ á ñôţářîšáţîôñ. ng ang mga sa ay at»';

  @override
  String get enpBookEmptyFilteredHint =>
      '«Ţřÿ áñôţĥéř šéářçĥ ôř çļéář fîļţéřš. ng ang mga sa ay»';

  @override
  String get enpIenGuideTitle => '«Îñ-péřšôñ šéššîôñ ğûîðé ng ang mga»';

  @override
  String get enpIenGuideBody =>
      '«1. Çômpļéţé éÐŠŢ, ļîvéñéšš áñð šîğñîñğ ļôçáţîôñ béfôřé ÿôû šţářţ.\n\n2. Ôpéñ éáçĥ ðôçûméñţ áñð fôļļôŵ ţĥé šévéñ šţépš îñ ôřðéř.\n\n3. Pļáçé šîğñáţûřé fîéļðš, přépářé ţĥé šéššîôñ, çôñfîřm ļôçáţîôñ, ţĥéñ šîğñ áñð šéáļ.\n\n4. Ŵĥéñ évéřÿ ðôçûméñţ îš ðôñé, á Ñôţářîáļ Bôôķ éñţřÿ îš çřéáţéð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get enpIenEmptyHint =>
      '«Ôpéñ ţĥîš šéššîôñ áğáîñ ôñçé ţĥé çļîéñţ ðôçûméñţš ářé řéáðÿ. ng ang mga sa ay at ito»';

  @override
  String enpIenSummaryClientIen(String name) {
    return '«$name · ÎÉÑ ng»';
  }

  @override
  String enpIenBeforeDone(int done, int total) {
    return '«Béfôřé ÿôû šţářţ · $done ôf $total ðôñé ng ang mga sa»';
  }

  @override
  String get enpBillEmptyHint =>
      '«Bîļļîñğ áççôûñţš áppéář áfţéř á çômpáñÿ îš ļîñķéð ţô ÿôûř přáçţîçé. ng ang mga sa ay at ito para»';

  @override
  String get enpRecEmptyHint =>
      '«Řéçôřðîñğš áppéář áfţéř vîðéô šéššîôñš. ng ang mga sa ay»';

  @override
  String get enpChatNewMessageTooltip => '«Ñéŵ méššáğé ng ang»';

  @override
  String get enpPagesMarkAllRead => '«Mářķ áļļ řéáð ng ang»';

  @override
  String get enpPagesAlertsNewRequests =>
      '«Áļéřţš fôř ñéŵ řéqûéšţš ng ang mga»';

  @override
  String get enpPagesAlertsNewRequestsSubtitle =>
      '«Áváîļábļé, páûšé, ôř šôûñðš fôř îñçômîñğ řéqûéšţš ng ang mga sa ay at»';

  @override
  String get enpApptsCounts => '«Çôûñţš ng»';

  @override
  String get enpApptsCountsTitle => '«Áppôîñţméñţ çôûñţš ng ang mga»';

  @override
  String get enpApptsLoadFailed =>
      '«Çôûļðñ\'ţ ļôáð áppôîñţméñţš. Çĥéçķ ÿôûř çôññéçţîôñ. ng ang mga sa ay at»';

  @override
  String get enpDetailCopyReference => '«Çôpÿ řéféřéñçé ng ang»';

  @override
  String get enpDetailReferenceCopied => '«Řéféřéñçé çôpîéð ng ang»';

  @override
  String get enpDetailDocumentsSection => '«Ðôçûméñţš ng ang»';

  @override
  String get enpDetailSignersSection => '«Šîğñéřš & přôğřéšš ng ang mga»';

  @override
  String get enpDetailPaymentSection => '«Páÿméñţ ng»';

  @override
  String get enpDetailEdstSection => '«éÐŠŢ řéçéîpţ ng ang»';

  @override
  String get enpDetailRecordingSection => '«Řéçôřðîñğ ng ang»';

  @override
  String get enpDetailSchedulesSection => '«Šîğñéř šçĥéðûļéš ng ang»';

  @override
  String get enpDetailSessionEnded => '«Šéššîôñ éñðéð ng ang»';

  @override
  String get enpQuoteFeesSection => '«Fééš ng»';

  @override
  String get enpQuoteTotalToClient => '«Ţôţáļ ţô çļîéñţ ng ang»';

  @override
  String get enpQuoteQreditsUsed => '«Qřéðîţš ûšéð ng ang»';

  @override
  String get enpQuoteSignersPaymentSection => '«Šîğñéřš & páÿméñţ ng ang»';

  @override
  String get enpCreateUploadForClient => '«Ûpļôáð fôř çļîéñţ ng ang»';

  @override
  String get enpSharedCouldntLoad =>
      '«Çôûļðñ\'ţ ļôáð. Çĥéçķ ÿôûř çôññéçţîôñ. ng ang mga sa ay»';

  @override
  String get enpQuoteNotarialFeeLabel => '«Ñôţářîáļ féé ng ang»';

  @override
  String enpQuoteWindowBanner(String time) {
    return '«Šéñð ŵîţĥîñ 30 mîñ ôf áppřôvîñğ (bÿ $time), ôř ţĥé ûpļôáð řéţûřñš ţô ţĥé pôôļ. ng ang mga sa ay at ito para ng»';
  }

  @override
  String enpDetailRefLabel(String ref) {
    return '«Řéf. $ref ng»';
  }

  @override
  String get enpDetailEdstNotIssued =>
      '«Ñôţ ÿéţ îššûéð. Îššûéð áfţéř ţĥé šéššîôñ. ng ang mga sa ay»';

  @override
  String get enpDetailScheduleLabel => '«Šçĥéðûļé ng ang»';

  @override
  String get enpDetailModeDurationLabel => '«Môðé · ðûřáţîôñ ng ang»';

  @override
  String get enpDetailQuotedTotalLabel => '«Qûôţéð ţôţáļ ng ang»';

  @override
  String enpDetailPaidOn(String when) {
    return '«páîð $when ng»';
  }

  @override
  String get enpInviteUpload => '«Ûpļôáð ng ang mga»';

  @override
  String get sessionModeBookingWith => '«Ɓôôķîñğ ŵîţĥ ng ang mga»';

  @override
  String get enpInviteCancelTitle => '«Çáñçéļ ţĥîš ûpļôáð? ng ang mga»';

  @override
  String enpInviteCancelMessage(String name) {
    return '«$name ŵîļļ ƀé řémôvéð. Ÿôû\'ļļ ñééð ţô šçáñ ţĥéîř QŘ çôðé áğáîñ ţô šéñð ţĥém ðôçûméñţš. ng ang mga»';
  }

  @override
  String get enpInviteKeepGoing => '«Ķéép ğôîñğ ng ang mga»';

  @override
  String get enpInviteCancelUpload => '«Çáñçéļ ûpļôáð ng ang mga»';

  @override
  String get scanUploadFromGallery => '«Ûpļôáð fřôm ğáļļéřÿ ng ang mga»';

  @override
  String get scanGalleryNoQr => '«Ñô QŘ çôðé fôûñð îñ ţĥîš îmáğé. ng ang mga»';

  @override
  String get authLoginHeroLineOne => '«Šîğñ îñ ţô ğéţ ÿôûř ng ang mga»';

  @override
  String get authLoginHeroLineTwo => '«ðôçûméñţš ñôţářîžéð ng ang mga»';

  @override
  String get authLoginHeroHighlight => '«ðôçûméñţš ng ang»';

  @override
  String get authLoginTitle => '«Ļôğîñ ng»';

  @override
  String get authNoAccountPrompt => '«Ðôñ\'ţ ĥávé áñ áççôûñţ? ng ang mga»';

  @override
  String get authSignUpLink => '«Šîğñ ûp ng»';

  @override
  String get authEmailHint => '«Émáîļ áððřéšš ng ang»';

  @override
  String get authPasswordHint => '«Páššŵôřð ng ang»';

  @override
  String get authRememberMe => '«Řémémbéř mé ng ang»';

  @override
  String get authForgotPassword => '«Fôřğôţ páššŵôřð? ng ang»';

  @override
  String get authLoginAction => '«Ļôğîñ ng»';

  @override
  String get authOrContinueWith => '«Ôř çôñţîñûé ŵîţĥ ng ang»';

  @override
  String get authContinueWithGoogle => '«Çôñţîñûé ŵîţĥ Ğôôğļé ng ang mga»';

  @override
  String get authSignUpHeroLineOne => '«Çřéáţé ÿôûř ng ang»';

  @override
  String get authSignUpHeroLineTwo => '«áççôûñţ ng»';

  @override
  String get authSignUpHeroHighlight => '«áççôûñţ ng»';

  @override
  String get authSignUpTitle => '«Šîğñ ûp ng»';

  @override
  String get authHaveAccountPrompt => '«Áļřéáðÿ ĥávé áñ áççôûñţ? ng ang mga»';

  @override
  String get authLoginLink => '«Ļôğîñ ng»';

  @override
  String get authFirstNameHint => '«Fîřšţ ñámé ng ang»';

  @override
  String get authMiddleNameHint => '«Mîððļé ñámé ng ang»';

  @override
  String get authLastNameHint => '«Ļášţ ñámé ng ang»';

  @override
  String get authConfirmPasswordHint => '«Çôñfîřm páššŵôřð ng ang»';

  @override
  String get authTermsPrefix => '«Î áğřéé ţô ţĥé ng ang»';

  @override
  String get authTermsLink => '«Ţéřmš ng»';

  @override
  String get authTermsJoiner => '«áñð ng»';

  @override
  String get authPrivacyLink => '«Přîváçÿ Pôļîçÿ ng ang»';

  @override
  String get authCreateAccountAction => '«Çřéáţé áççôûñţ ng ang»';

  @override
  String get authFirstNameRequired => '«Fîřšţ ñámé îš řéqûîřéð ng ang mga»';

  @override
  String get authLastNameRequired => '«Ļášţ ñámé îš řéqûîřéð ng ang mga»';

  @override
  String get authEmailRequired => '«Émáîļ îš řéqûîřéð ng ang»';

  @override
  String get authPasswordRequired => '«Páššŵôřð îš řéqûîřéð ng ang mga»';

  @override
  String get authConfirmPasswordRequired =>
      '«Çôñfîřm ÿôûř páššŵôřð ng ang mga»';

  @override
  String get authEmailInvalid => '«Éñţéř á váļîð émáîļ áððřéšš ng ang mga»';

  @override
  String authPasswordMinLength(int count) {
    return '«Ûšé áţ ļéášţ $count çĥářáçţéřš ng ang mga»';
  }

  @override
  String get authPasswordAddLowercase => '«Áðð á ļôŵéřçášé ļéţţéř ng ang mga»';

  @override
  String get authPasswordAddUppercase => '«Áðð áñ ûppéřçášé ļéţţéř ng ang mga»';

  @override
  String get authPasswordAddNumber => '«Áðð á ñûmbéř ng ang»';

  @override
  String get authPasswordAddSpecial => '«Áðð á špéçîáļ çĥářáçţéř ng ang mga»';

  @override
  String get authPasswordsDontMatch => '«Páššŵôřðš ðôñ\'ţ máţçĥ ng ang mga»';

  @override
  String get authTermsRequiredAnnouncement =>
      '«Áğřéé ţô ţĥé Ţéřmš áñð Přîváçÿ Pôļîçÿ ţô çôñţîñûé ng ang mga sa ay at»';

  @override
  String get authSignOutTitle => '«Šîğñ ôûţ ôf Ñôţářîô? ng ang mga»';

  @override
  String get authSignOutMessage =>
      '«Ÿôû\'ļļ ñééð ţô ļôğ îñ áğáîñ ţô šéé ÿôûř řéqûéšţš. ng ang mga sa ay at»';

  @override
  String get authStaySignedIn => '«Šţáÿ šîğñéð îñ ng ang»';

  @override
  String get authSignOutAction => '«Šîğñ ôûţ ng ang»';

  @override
  String get documentDetailsNotSignerCardTitle =>
      '«Î\'m ñôţ á šîğñéř ôf ţĥîš ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String get documentDetailsNotSignerCardHelper =>
      '«Šéļéçţ ţĥîš îf ÿôû ářé ñôţ ôñé ôf ţĥé šîğñéřš. ng ang mga sa ay at ito»';

  @override
  String get documentDetailsNotSignerInfoTooltip =>
      '«Áƀôûţ ñôţ ƀéîñğ á šîğñéř ng ang mga sa ay at ito»';

  @override
  String get uploadLeaveTitle => '«Ļéáṽé ûpļôáð? ng ang mga»';

  @override
  String uploadLeaveMessage(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Ÿôûř ûpļôáðéð ðôçûméñţš ŵîļļ ƀé řémôṽéð îf ÿôû ļéáṽé.',
      one: 'Ÿôûř ûpļôáðéð ðôçûméñţ ŵîļļ ƀé řémôṽéð îf ÿôû ļéáṽé.',
    );
    return '«$_temp0 ng ang mga sa ay at»';
  }

  @override
  String get uploadLeaveKeep => '«Ķéép ûpļôáðîñğ ng ang mga»';

  @override
  String get uploadLeaveRemove => '«Řémôṽé & ļéáṽé ng ang mga»';

  @override
  String get reqCancelPoolTitle => '«Çáñçéļ ţĥîš řéqûéšţ? ng ang mga»';

  @override
  String get reqCancelPoolMessage =>
      '«Ÿôû çáñ çáñçéļ îţ fôř ţĥé çûřřéñţ ñôţářÿ áñð ļéţ ôţĥéř ñôţářîéš řéṽîéŵ îţ, ôř çáñçéļ îţ çômþļéţéļÿ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get reqCancelKeepRequest => '«Ķéép řéqûéšţ ng ang»';

  @override
  String get reqCancelForCurrentEnp => '«Çáñçéļ fôř çûřřéñţ ËÑÞ ng ang mga»';

  @override
  String get reqCancelCompletely => '«Çáñçéļ çômþļéţéļÿ ng ang mga»';

  @override
  String get reqCancelRequest => '«Çáñçéļ řéqûéšţ ng ang mga»';

  @override
  String get reqCancelReturnedToPool =>
      '«Çáñçéļļéð fôř ţĥé çûřřéñţ ñôţářÿ. Ÿôûř řéqûéšţ îš ŵáîţîñğ fôř áñôţĥéř ñôţářÿ. ng ang mga sa ay at ito para»';

  @override
  String get requestsHistory => '«Ĥîšţôřÿ ng»';

  @override
  String get requestsHistorySearchHint => '«Šéářçĥ ĥîšţôřÿ ng ang»';

  @override
  String get requestsHistoryAll => '«Áļļ ng»';

  @override
  String get requestsHistoryEmpty => '«Ñô fîñîšĥéð řéqûéšţš ÿéţ. ng ang mga»';
}
