import React from 'react';
import { DiaryDataSection, FileBackupSection, SyncBackupSection } from '../DataPrivacySection';

describe('Settings backup and deletion sections', () => {
  const styles = {
    cardStyle: { backgroundColor: '#fff', borderColor: '#eee' },
    cardTitleStyle: { color: '#111' },
    sectionTitleStyle: { color: '#666' },
  };

  it('keeps portable file backup separate from destructive diary deletion', () => {
    const backup = SyncBackupSection({
      sectionTitleStyle: styles.sectionTitleStyle,
      children: FileBackupSection({
        ...styles,
        importing: false,
        lastExportedAt: null,
        onExport: jest.fn(),
        onImport: jest.fn(),
      }),
    });
    const deletion = DiaryDataSection({
      ...styles,
      onClearDiaryData: jest.fn(),
    });

    expect(collectText(backup).join(' ')).toContain('Sync & backup File backup');
    expect(collectText(backup).join(' ')).not.toContain('Clear all diary data');
    expect(collectText(deletion).join(' ')).toContain('Delete data Diary data');
    expect(collectText(deletion).join(' ')).toContain(
      'Delete all diary entries. Foods, targets, and preferences stay on this device.'
    );
    expect(collectText(deletion).join(' ')).not.toContain('Export food diary as CSV');
  });
});

function collectText(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) return node.flatMap(collectText);
    return [];
  }
  return collectText((node.props as { children?: unknown }).children);
}
