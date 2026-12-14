import Font from '../src/Font';

describe('Font families', () => {
  test.each(['SansSerif', 'sans-serif'])('uses the CSS generic family for %s before measuring text', family => {
    const font = new Font(`${family},bold-italic,12.5`);
    const context = document.createElement('canvas').getContext('2d');
    font.width(context, 'Caption');
    expect(context.font).toBe('italic bold 12.5px sans-serif');
    expect(font.cssScaled(2)).toBe('italic bold 25px sans-serif');
    expect(font.string).toBe('sans-serif,bold-italic,12.5');
  });

  test('normalizes legacy object and property values while preserving named families', () => {
    const font = new Font({family: 'SansSerif', style: 'italic', size: 14});
    expect(font.family).toBe('sans-serif');
    font.family = 'Times New Roman';
    expect(font.css).toBe('italic 14px Times New Roman');
    font.family = 'SansSerif';
    expect(font.css).toBe('italic 14px sans-serif');
  });
});
