/**
 * Runs in the page: the visible text under 18px that has less than 4.5:1 on what
 * is painted behind it. Text over an image or a gradient is not measured.
 */
export function lowContrastText(known = []) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const toRgba = color => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const paint = (top, below) => below.map((value, i) => top[i] * top[3] + value * (1 - top[3]));
  const luminance = rgb =>
    rgb
      .map(value => value / 255)
      .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
      .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);

  const found = new Set();
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const element = texts.currentNode.parentElement;
    const text = texts.currentNode.textContent.trim();
    if (!text || element.closest('script, style, option, noscript, .modal-backdrop')) continue;
    if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    if (known.some(selector => element.closest(selector))) continue;
    const { color, fontSize } = getComputedStyle(element);
    if (parseFloat(fontSize) >= 18) continue;

    const parents = [];
    for (let node = element; node; node = node.parentElement) parents.unshift(node);
    let behind = [255, 255, 255];
    let opacity = 1;
    let picture = false;
    for (const node of parents) {
      const style = getComputedStyle(node);
      const surface = toRgba(style.backgroundColor);
      if (surface[3] === 1) picture = false;
      if (style.backgroundImage !== 'none') picture = true;
      behind = paint(surface, behind);
      opacity *= style.opacity;
    }
    if (picture) continue;

    const ink = toRgba(color);
    ink[3] *= opacity;
    const [light, dark] = [luminance(paint(ink, behind)), luminance(behind)].sort((a, b) => b - a);
    const ratio = (light + 0.05) / (dark + 0.05);
    if (ratio < 4.5) found.add(`${ratio.toFixed(2)}:1 "${text.slice(0, 40)}"`);
  }
  return [...found];
}
