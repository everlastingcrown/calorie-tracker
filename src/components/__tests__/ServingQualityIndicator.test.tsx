import { Alert } from 'react-native';
import {
  SERVING_QUALITY_EXPLANATION,
  ServingQualityIndicator,
} from '@/components/ServingQualityIndicator';

describe('ServingQualityIndicator', () => {
  it('renders the label with an accessible help control', () => {
    const indicator = ServingQualityIndicator({ label: 'Medium' });
    const [label, help] = indicator.props.children;

    expect(label.props.children).toBe('Medium');
    expect(help.props.accessibilityRole).toBe('button');
    expect(help.props.accessibilityLabel).toBe('Medium serving quality help');
    expect(help.props.accessibilityHint).toContain('high, medium, and low');
    expect(help.props.className).toContain('ml-auto');
  });

  it('explains by weight and every quality level without selecting the serving', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const stopPropagation = jest.fn();
    const indicator = ServingQualityIndicator({ label: 'By weight' });
    const help = indicator.props.children[1];

    help.props.onPress({ stopPropagation });

    expect(stopPropagation).toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Serving quality', SERVING_QUALITY_EXPLANATION);
    expect(SERVING_QUALITY_EXPLANATION).toContain('By weight:');
    expect(SERVING_QUALITY_EXPLANATION).toContain('High:');
    expect(SERVING_QUALITY_EXPLANATION).toContain('Medium:');
    expect(SERVING_QUALITY_EXPLANATION).toContain('Low:');
    alert.mockRestore();
  });
});
