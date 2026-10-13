import { getLocales } from 'expo-localization';

import en from './healthConnectDisclosure.en.json';

const catalogs = { en } as const;

export function getHealthConnectDisclosureStrings(): typeof en {
  try {
    const languageCode = getLocales()[0]?.languageCode?.toLowerCase();
    return catalogs[languageCode as keyof typeof catalogs] ?? en;
  } catch {
    return en;
  }
}
