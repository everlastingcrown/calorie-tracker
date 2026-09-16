import { getSettingsDescriptions } from '../settingsDescriptions';

describe('getSettingsDescriptions', () => {
  it('uses only iOS features in iOS Settings descriptions', () => {
    const descriptions = getSettingsDescriptions('ios');

    expect(descriptions.integrations).toContain('Apple Health');
    expect(descriptions.integrations).not.toContain('Health Connect');
    expect(descriptions.sync).not.toContain('Google Drive');
    expect(Object.values(descriptions).join(' ')).not.toContain('OneDrive');
  });

  it('uses only Android features in Android Settings descriptions', () => {
    const descriptions = getSettingsDescriptions('android');

    expect(descriptions.integrations).toContain('Health Connect');
    expect(descriptions.integrations).not.toContain('Apple Health');
    expect(descriptions.sync).toContain('Google Drive');
    expect(Object.values(descriptions).join(' ')).not.toContain('OneDrive');
  });

  it('uses Android descriptions for the web test surface', () => {
    expect(getSettingsDescriptions('web')).toEqual(getSettingsDescriptions('android'));
  });
});
