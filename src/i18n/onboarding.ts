import { getLocales } from 'expo-localization';

const en = {
  rootLabel: 'First run onboarding',
  appName: 'Calorie Tracker',
  progress: (step: number, total: number) => `Step ${step} of ${total}`,
  progressLabel: (step: number, total: number) => `Onboarding progress: step ${step} of ${total}`,
  welcomeLabel: 'Welcome',
  welcomeTitle: 'A simpler way to stay on track',
  welcomeBody:
    'Set up the essentials now, then get straight to your diary. Your data stays on this device unless you choose a backup provider.',
  getStarted: 'Get started',
  targetLabel: 'Daily target',
  targetTitle: 'Choose your daily calorie target',
  targetBody: 'Use a target you already know, or calculate an estimate from your body details.',
  dailyTarget: (unit: string) => `Daily target (${unit})`,
  targetInputLabel: (unit: string) => `Onboarding daily calorie target input (${unit})`,
  calculateForMe: 'Calculate for me',
  hideCalculator: 'Hide calculator',
  calculatorPrivacy: 'Uses Mifflin-St Jeor. Nothing entered here leaves this device.',
  calculatorResultHint: 'Applied above. You can edit the daily target before continuing.',
  invalidTargetTitle: 'Invalid value',
  invalidTargetBody: (minimum: string, maximum: string) =>
    `Enter a daily calorie target from ${minimum} to ${maximum}.`,
  continue: 'Continue',
  skipForNow: 'Skip for now',
  targetSkipHint: 'You can set this later in Settings → Goals & targets.',
  databaseLabel: 'Offline food data',
  databaseTitle: 'Add branded foods for packaged items',
  databaseBody:
    'The standard database includes common whole foods and everyday ingredients. A branded database adds off-the-shelf foods sold in your country. Downloading it is optional, but highly recommended: it is required for barcode scanning.',
  foodCountry: 'Food country',
  changeCountry: 'Change country',
  checkingDatabase: 'Checking for the recommended branded database…',
  databaseDescription: (country: string, count: string, size: string | null) =>
    `Download the ${country} database to search packaged foods offline. It adds ${count}${size ? ` and is ${size}` : ''}.`,
  databaseUnavailable: 'No branded database is available for this country right now.',
  databaseInstalled: (country: string) => `${country} branded foods are ready to search offline.`,
  downloadNow: 'Download now',
  downloadDatabaseLabel: (country: string) => `Download ${country} branded food database now`,
  skipDatabaseLabel: 'Skip branded database download',
  databaseSkipHint:
    'You can install a branded database or add other countries anytime in Settings → Display & food.',
  retryLaterHint: 'You can retry later in Settings → Display & food.',
  retryDownload: 'Retry download',
  retry: 'Retry',
  cancel: 'Cancel',
  cancelling: 'Cancelling…',
  largeDatabase: 'Large databases can take a few minutes.',
  downloadComplete: 'Download complete',
  integrationsLabel: 'Optional connections',
  integrationsTitle: 'Connect the services you use',
  integrationsBody: 'These are optional. You can keep tracking completely offline.',
  appleHealth: 'Apple Health',
  appleHealthBody: 'Import active and basal energy so your diary reflects calories burned.',
  healthConnect: 'Health Connect',
  healthConnectBody:
    'Import active and total calories from supported health and fitness apps on Android.',
  googleDrive: 'Google Drive',
  googleDriveBody: 'Back up your local diary and settings to your own Google Drive.',
  integrationLater: 'Available after setup',
  integrationsSkipHint: 'You can connect providers later in Settings → Integrations & sync.',
  disclaimerLabel: 'Health notice',
  disclaimerTitle: 'One important note before you begin',
  disclaimerBody:
    'Calorie Tracker provides estimates and general information only. It is not medical advice or a substitute for care from a qualified healthcare professional. You are responsible for your health, nutrition, exercise, and other choices. Using the app, including relying on calorie targets or imported data, may affect your health. To the fullest extent permitted by law, you use the app at your own risk, and its developers are not responsible for health decisions or outcomes resulting from its use. Consult a qualified healthcare professional before making changes, especially if you have a medical condition. In an emergency, contact local emergency services.',
  disclaimerAccessibilityLabel: 'Health disclaimer',
  acceptDisclaimerLabel: 'Accept health disclaimer',
  acceptDisclaimerHint: 'Required to continue',
  acceptDisclaimerBody: 'I have read and accept this health disclaimer.',
  finish: 'Accept and start tracking',
  finishLabel: 'Finish onboarding',
  saving: 'Saving…',
  setupNotSaved: 'Setup not saved',
  setupError: 'Your setup could not be saved. Please try again.',
  countryPickerDismiss: 'Dismiss food country picker',
  countryPickerClose: 'Close food country picker',
  countryPickerUse: (country: string) => `Use ${country} food country`,
};

const catalogs = { en } as const;
export type OnboardingStrings = typeof en;

export function getOnboardingStrings(): OnboardingStrings {
  try {
    const languageCode = getLocales()[0]?.languageCode?.toLowerCase();
    return catalogs[languageCode as keyof typeof catalogs] ?? en;
  } catch {
    return en;
  }
}
