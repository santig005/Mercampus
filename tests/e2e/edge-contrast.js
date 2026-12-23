// T-205: the edge is all that tells a quiet control from the page, and in
// the dark theme it measured 1.0-1.1:1. WCAG 1.4.11 asks for 3:1. Measured on
// the painted colours, not on class names (see T-100 in CLAUDE.md).
export function edgeContrastInPage(element) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const luminance = colors => {
    for (const color of colors) {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
    }
    const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map(value => {
      const s = value / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const surfaces = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    surfaces.unshift(getComputedStyle(node).backgroundColor);
  }
  const { backgroundColor, borderTopColor } = getComputedStyle(element);
  const page = luminance(['white', ...surfaces]);
  const edge = luminance(['white', ...surfaces, backgroundColor, borderTopColor]);
  return (Math.max(page, edge) + 0.05) / (Math.min(page, edge) + 0.05);
}
