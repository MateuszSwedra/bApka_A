import { isLargeText, layoutScaleFor } from '../utils/textScale';

describe('textScale', () => {
  it('never shrinks the layout below 100%', () => {
    expect(layoutScaleFor(0.85)).toBe(1);
    expect(layoutScaleFor(undefined)).toBe(1);
  });

  it('follows the system font size up to at least 200%', () => {
    expect(layoutScaleFor(1.3)).toBe(1.3);
    expect(layoutScaleFor(2)).toBe(2);
  });

  it('switches to the large-text layout from the 130% system step', () => {
    expect(isLargeText(1.15)).toBe(false);
    expect(isLargeText(1.3)).toBe(true);
    expect(isLargeText(2)).toBe(true);
  });
});
