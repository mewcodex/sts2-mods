export const palettes = {
  ironclad: "战士 · 红",
  silent: "猎手 · 绿",
  defect: "故障机器人 · 蓝",
  necrobinder: "亡灵契约师 · 粉",
  regent: "储君 · 橙",
  fool: "愚者 · 黄",
  colorless: "无色",
  curse: "诅咒 · 深灰",
  quest: "任务 · 石纹",
  custom: "自定义 RGB",
};

export const types = {
  attack: "攻击", skill: "技能", power: "能力", status: "状态",
  curse: "诅咒", quest: "任务", event: "事件", none: "无类型",
};

export const rarities = {
  basic: "基础", common: "普通", uncommon: "罕见", rare: "稀有",
  ancient: "先古", event: "事件", token: "衍生", status: "状态",
  curse: "诅咒", quest: "任务", none: "无稀有度",
};

export const keywordOrder = ["Ethereal", "Sly", "Retain", "Innate", "Unplayable", "Exhaust", "Eternal"];

export const descriptionColors = {
  gold: "#efc851", blue: "#87ceeb", red: "#ff5555", purple: "#ee82ee",
  green: "#7fff00", aqua: "#2aebbe", afterlife: "#d2abea",
};
const upgradeColor = descriptionColors.green;
const outlineColors = {
  common: "#4d4b40", uncommon: "#005c75", rare: "#6b4b00", ancient: "#4d4b40",
  event: "#1b6131", curse: "#550b9e", status: "#4f522f", quest: "#7e3e15",
};
const energyOutline = {
  ironclad: "#802020", silent: "#1a6625", defect: "#1d5673", necrobinder: "#803367",
  regent: "#803d0e", fool: "#5a4411", quest: "#431e14", colorless: "#5c5440",
};
// Frame material uniforms from the game's v0.114 card-frame resources.
const frameMaterial = {
  ironclad: [.025, .85, 1], silent: [.32, .45, 1.2], defect: [.55, .9, 1],
  necrobinder: [.965, .55, 1.2], regent: [.12, 1.5, 1.2], fool: [.16, .4, 1.3],
  colorless: [1, 0, 1.2], curse: [.85, .05, .55], quest: [1, 1, 1],
};
const baseText = "#fff6e2";
const englishTypes = {
  attack: "Attack", skill: "Skill", power: "Power", status: "Status",
  curse: "Curse", quest: "Quest", event: "Event",
};
function cardLanguage(card) {
  if (card.language === "eng" || card.language === "zhs") return card.language;
  const text = card.name + card.description;
  return /[\p{Script=Han}]/u.test(text) || !/\p{Script=Latin}/u.test(text) ? "zhs" : "eng";
}
const frameWidth = 300;
const frameHeight = 422;
const cardScale = 1.6;
const cardWidth = frameWidth * cardScale;
const cardHeight = Math.round(frameHeight * cardScale);
export const handHighlights = {
  none: {label: "无高亮"},
  playable: {label: "青色 · 可打出"},
  gold: {label: "黄色"},
  red: {label: "红色"},
};
const energyPools = ["ironclad", "silent", "defect", "necrobinder", "regent", "fool", "colorless"];
const loadedImages = new Map();
const tintedFrames = new Map();
const fallbackArt = "assets/placeholder.webp";
const imageAsset = (name) => "assets/" + name + ".webp?v=8";
let uploadCache;

export function artPath(id) {
  return "assets/portraits/" + id + ".webp?v=8";
}

function loadImage(path) {
  if (!loadedImages.has(path)) loadedImages.set(path, createImage(path));
  return loadedImages.get(path);
}

function createImage(path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("无法加载卡牌素材。"));
    image.src = path;
  });
}

function loadPortrait(art) {
  if (art.kind === "native") return loadImage(artPath(art.value));
  if (art.kind === "upload") {
    if (uploadCache?.path !== art.value) uploadCache = {path: art.value, image: createImage(art.value)};
    return uploadCache.image;
  }
  return loadImage(fallbackArt);
}

function drawCover(context, image, x, y, width, height, zoom = 1, panX = 0, panY = 0) {
  const scale = Math.max(width / image.width, height / image.height) * zoom;
  const w = image.width * scale;
  const h = image.height * scale;
  context.drawImage(image, x + (width - w) * (1 - panX) / 2, y + (height - h) * (1 - panY) / 2, w, h);
}

function offscreen(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function frameTint(image, palette, color) {
  const key = image.src + palette + (palette === "custom" ? color : "");
  if (tintedFrames.has(key)) return tintedFrames.get(key);
  const canvas = offscreen(image.width, image.height);
  const context = canvas.getContext("2d", {willReadFrequently: true});
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const {data} = pixels;
  if (palette === "custom") {
    const rgb = color.slice(1).match(/../g).map((part) => Number.parseInt(part, 16));
    for (let i = 0; i < data.length; i += 4) {
      const luminance = (data[i] * .2989 + data[i + 1] * .587 + data[i + 2] * .114) / 255;
      for (let channel = 0; channel < 3; channel++) {
        data[i + channel] = luminance < .5
          ? luminance * (rgb[channel] * 1.15 + 15)
          : (rgb[channel] * .575 + 7.5) * (2 - 2 * luminance) + 255 * (2 * luminance - 1);
      }
    }
  } else {
    // The original hue shader rotates and scales chroma in YIQ space.
    const [hue, saturation, brightness] = frameMaterial[palette];
    const angle = (1 - hue) * 2 * Math.PI;
    const cos = Math.cos(angle) * saturation * brightness;
    const sin = Math.sin(angle) * saturation * brightness;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const y = (.2989 * r + .587 * g + .114 * b) * brightness;
      const inPhase = .5959 * r - .2774 * g - .3216 * b;
      const quadrature = .2115 * r - .5229 * g + .3114 * b;
      const shiftedI = inPhase * cos - quadrature * sin;
      const shiftedQ = inPhase * sin + quadrature * cos;
      data[i] = y + .956 * shiftedI + .621 * shiftedQ;
      data[i + 1] = y - .272 * shiftedI - .647 * shiftedQ;
      data[i + 2] = y - 1.106 * shiftedI + 1.704 * shiftedQ;
    }
  }
  context.putImageData(pixels, 0, 0);
  if (tintedFrames.size >= 12) tintedFrames.clear();
  tintedFrames.set(key, canvas);
  return canvas;
}

function portraitLayer(image, art, width, height, mask) {
  const canvas = offscreen(Math.round(width * 3.2), Math.round(height * 3.2));
  const context = canvas.getContext("2d", {willReadFrequently: true});
  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(art.flipX ? -1 : 1, art.flipY ? -1 : 1);
  drawCover(context, image, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height,
    art.zoom / 100, art.offsetX / 100, art.offsetY / 100);
  context.restore();
  if (art.filter.some((value) => value !== 100)) {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] *= art.filter[0] / 100;
      pixels.data[i + 1] *= art.filter[1] / 100;
      pixels.data[i + 2] *= art.filter[2] / 100;
    }
    context.putImageData(pixels, 0, 0);
  }
  if (mask) {
    context.globalCompositeOperation = "destination-in";
    context.drawImage(mask, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

export const descriptionTokens = /\[(\/?)(gold|blue|red|purple|green|aqua|afterlife|b|i)\]|\[img(?:=\d+(?:x\d+)?)?\](res:\/\/images\/packed\/sprite_fonts\/(?:[a-z_]+_energy_icon|star_icon)\.png)\[\/img\]|(\[E\]|\[star\]|\{singleStarIcon\}|\{singleEnergyIcon\}|\{\w+:energyIcons\(-?\d*\)\}|\{\w+:starIcons\(-?\d*\)\}|\[br\]|\\n|\n)/gi;

export function inlineIcon(match) {
  const icon = /star/i.test(match[0]) ? "star" : "energy";
  const pool = icon === "energy" && match[3] ? match[3].split("/").pop().replace("_energy_icon.png", "") : null;
  const count = Number(match[0].match(/\((-?\d+)\)/)?.[1] || 1);
  const dimensions = match[0].match(/^\[img=(\d+)(?:x(\d+))?\]/i);
  const width = Math.min(243, Number(dimensions?.[1]) || 24);
  const height = Math.min(136, Number(dimensions?.[2]) || width);
  return {icon, pool, count, width, height, fitWidth: 24, fitHeight: 24};
}

export function inlineIconAsset(icon, pool, palette) {
  const energy = energyPools.includes(pool) ? pool : energyPools.includes(palette) ? palette : "colorless";
  return imageAsset(icon === "star" ? "star" : "energy-" + energy);
}

const wordSegmenter = new Intl.Segmenter(undefined, {granularity: "word"});
const graphemeSegmenter = new Intl.Segmenter(undefined, {granularity: "grapheme"});
const lineOpen = /[（〔［｛〈《「『【〖〘〚“‘([{]$/u;
const lineClose = /^[、。，；：？！％）〕］｝〉》】」』〗〙〛”’…,.?!:;%)\]}]/u;

function tokenize(text) {
  const atoms = [];
  const stack = [];
  const style = () => ({
    color: [...stack].reverse().find((tag) => descriptionColors[tag]) || "",
    bold: stack.includes("b"),
    italic: stack.includes("i"),
  });
  function pushText(value) {
    const format = style();
    for (const {segment} of wordSegmenter.segment(value)) {
      if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(segment)) {
        for (const {segment: grapheme} of graphemeSegmenter.segment(segment)) atoms.push({text: grapheme, ...format});
      } else {
        atoms.push({text: segment, ...format});
      }
    }
  }
  let offset = 0;
  for (const match of text.matchAll(descriptionTokens)) {
    pushText(text.slice(offset, match.index));
    offset = match.index + match[0].length;
    if (match[2]) {
      const color = match[2].toLowerCase();
      if (!match[1]) stack.push(color);
      else if (stack.lastIndexOf(color) >= 0) stack.splice(stack.lastIndexOf(color), 1);
      else pushText(match[0]);
      continue;
    }
    if (/^(?:\n|\\n|\[br\])$/i.test(match[0])) {
      atoms.push({newline: true});
      continue;
    }
    const {count, ...icon} = inlineIcon(match);
    if (count <= 0 || count >= 5) pushText(String(count));
    for (let i = 0; i < (count > 0 && count < 5 ? count : 1); i++) atoms.push(icon);
  }
  pushText(text.slice(offset));
  return atoms;
}

function font(size, style = {}, language = "eng") {
  if (language === "zhs") {
    // Match the measured NCard glyph advances in Canvas coordinates.
    if (style.italic) return `italic 400 ${size}px "Card Studio Serif", serif`;
    if (style.bold) return `700 ${size}px "Card Studio Serif", serif`;
    return `400 ${size}px "Card Studio Mono", monospace`;
  }
  if (style.emphasis && (style.bold || style.italic)) return `600 ${size}px "Card Studio Emphasis", sans-serif`;
  return `${style.bold ? 700 : 400} ${size}px "Kreon Card", "Card Studio Mono", serif`;
}

async function loadCardFonts(state, language, typeLabel) {
  const text = [state.name, state.description, typeLabel, ...state.tips.flatMap((tip) => [tip.title, tip.body])].join(" ");
  const loads = [document.fonts.load(font(21, {}, language), text + "AX123")];
  if (language === "eng") loads.push(document.fonts.load(font(26, {bold: true}), text + "AX123"));
  for (const format of ["bold", "italic"]) {
    const tag = format === "bold" ? "b" : "i";
    if (new RegExp("\\[" + tag + "\\]", "i").test(text)) {
      loads.push(document.fonts.load(font(21, {[format]: true, emphasis: true}, language), text));
    }
  }
  await Promise.all(loads);
}

function wrapAtoms(context, atoms, width, size, language, measureForFit = false) {
  const lines = [];
  let items = [];
  let total = 0;
  let continued = false;
  const finish = () => {
    while (items.length && /^\s+$/u.test(items.at(-1).text || "")) total -= items.pop().width;
    const iconHeight = Math.max(0, ...items.map((atom) => measureForFit ? atom.fitHeight || 0 : atom.height || 0));
    lines.push({items, width: total, continued, iconHeight});
    items = [];
    total = 0;
  };
  function add(segment) {
    const space = segment.every((atom) => /^\s+$/u.test(atom.text || ""));
    if (space && !items.length) return;
    const measured = segment.map((atom) => {
      context.font = font(size, measureForFit ? {} : {...atom, emphasis: true}, language);
      const width = atom.icon ? (measureForFit ? atom.fitWidth : atom.width) : context.measureText(atom.text).width;
      return {...atom, width};
    });
    const measure = measured.reduce((sum, atom) => sum + atom.width, 0);
    if (!space && total + measure > width && items.length) {
      finish();
      continued = true;
    }
    if (!measureForFit && measure > width) {
      const parts = segment.flatMap((atom) => atom.text
        ? Array.from(graphemeSegmenter.segment(atom.text), ({segment: text}) => ({...atom, text}))
        : [atom]);
      if (parts.length > 1) {
        for (const part of parts) add([part]);
        return;
      }
    }
    items.push(...measured);
    total += measure;
  }
  let segment = [];
  for (const atom of atoms) {
    if (atom.newline) {
      if (segment.length) add(segment);
      segment = [];
      finish();
      continued = false;
    } else {
      const previous = segment.at(-1);
      const keepTogether = previous && (lineOpen.test(previous.text || "") ||
        lineClose.test(atom.text || "") || (previous.icon && atom.icon));
      if (previous && !keepTogether) {
        add(segment);
        segment = [];
      }
      segment.push(atom);
    }
  }
  if (segment.length) add(segment);
  if (items.length || !lines.length || atoms.at(-1)?.newline) finish();
  return lines;
}

function drawLines(context, lines, style, icons) {
  const {x, y, width, size, lineHeight, language, wrapTightening = 0, baselineShift = 0, align = "center"} = style;
  context.textAlign = "left";
  context.textBaseline = "middle";
  let top = y;
  for (const line of lines) {
    let start = x + (align === "center" ? (width - line.width) / 2 : 0);
    if (line.continued) top -= wrapTightening;
    const height = Math.max(lineHeight, line.iconHeight);
    const center = top + height / 2;
    top += height;
    for (const atom of line.items) {
      if (atom.icon) {
        const image = atom.icon === "star" ? icons.star : icons[atom.pool] || icons.energy;
        context.drawImage(image, start, center - atom.height / 2, atom.width, atom.height);
      } else {
        context.font = font(size, {...atom, emphasis: true}, language);
        context.fillStyle = descriptionColors[atom.color] || baseText;
        context.fillText(atom.text, start, center - (language === "zhs" ? 1.5 : 0) + baselineShift);
      }
      start += atom.width;
    }
  }
}

function drawTitle(context, text, x, y, width, size, options = {}) {
  const {outline, fill = baseText, align = "center", stroke = 4, language = "eng", bold = true, tracking = 0, shadow = false} = options;
  context.save();
  context.letterSpacing = tracking + "px";
  context.font = font(size, {bold}, language);
  while (context.measureText(text).width > width && size > 15) {
    size--;
    context.font = font(size, {bold}, language);
  }
  context.fillStyle = fill;
  context.textAlign = align;
  context.textBaseline = "middle";
  if (outline) {
    context.strokeStyle = outline;
    context.lineWidth = stroke;
    context.lineJoin = "round";
    if (shadow) {
      context.save();
      context.strokeStyle = "rgba(0, 0, 0, .19)";
      context.strokeText(text, x + 2, y + 2, width);
      context.restore();
    }
    context.strokeText(text, x, y, width);
  }
  context.fillText(text, x, y, width);
  context.restore();
}

function drawEnergyCost(context, image, value, outline, tint, language, upgraded) {
  if (tint) {
    const chip = offscreen(image.width, image.height);
    const ink = chip.getContext("2d");
    ink.drawImage(image, 0, 0);
    ink.globalCompositeOperation = "source-atop";
    ink.fillStyle = tint + "75";
    ink.fillRect(0, 0, chip.width, chip.height);
    image = chip;
  }
  context.drawImage(image, -16, -16, 64, 64);
  const labelY = language === "zhs" ? 16.55 : 18;
  drawTitle(context, value, 16, labelY, 46, 32, {outline: upgraded ? "#1f5923" : outline,
    fill: upgraded ? upgradeColor : baseText, stroke: 5.5, shadow: true, language, bold: language === "eng"});
}

function formatDescription(state, catalog, language) {
  const period = language === "eng" ? "." : "。";
  const lines = keywordOrder.map((id) => {
    if (!state.keywords.includes(id)) return "";
    const text = language === "eng" ? catalog.keywordNamesEn[id] : catalog.keywords[id][0];
    return "[gold]" + text + "[/gold]" + period;
  });
  return [...lines.slice(0, 5).reverse(), state.description, ...lines.slice(5)].filter(Boolean).join("\n");
}

function drawTypePlaque(context, plaque, label, language) {
  context.font = font(16, {bold: language === "eng"}, language);
  const width = Math.max(61, context.measureText(label).width + 17);
  const x = (frameWidth - width) / 2;
  const y = 212;
  // Native NinePatchRect keeps its end caps at 13 and 12 units.
  const left = 13;
  const right = 12;
  const middle = plaque.width - left - right;
  context.drawImage(plaque, 0, 0, left, 37, x, y, left, 37);
  context.drawImage(plaque, left, 0, middle, 37, x + left, y, width - left - right, 37);
  context.drawImage(plaque, left + middle, 0, right, 37, x + width - right, y, right, 37);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "rgba(0, 0, 0, .753)";
  context.fillText(label, frameWidth / 2, y + (language === "zhs" ? 18 : 18.5));
}

function drawDescription(context, state, catalog, icons, language) {
  // DescriptionLabel in card.tscn has a 243 × 136 rectangle and autofits from 21 to 12.
  const [x, y, width, height] = [28, 248, 243, 136];
  const atoms = tokenize(formatDescription(state, catalog, language));
  let size = 21;

  // NCard measures with the normal font and includes every line's full
  // height when fitting. Its RichTextLabel only tightens soft line breaks.
  const lineHeightAt = (fontSize) => Math.ceil(fontSize * (language === "zhs" ? 1.5 : 26.6875 / 21));
  const wrapTightening = 3;
  while (size > 12) {
    const measured = wrapAtoms(context, atoms, width, size, language, true);
    const measuredHeight = measured.reduce((sum, line) => sum + Math.max(lineHeightAt(size), line.iconHeight), 0);
    if (measuredHeight <= height) break;
    size--;
  }
  const lineHeight = lineHeightAt(size);
  const lines = wrapAtoms(context, atoms, width, size, language);
  const totalHeight = lines.reduce((sum, line) => sum + Math.max(lineHeight, line.iconHeight) - (line.continued ? wrapTightening : 0), 0);
  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  context.shadowColor = "rgba(0, 0, 0, .25)";
  context.shadowOffsetX = 2 * cardScale;
  context.shadowOffsetY = 2 * cardScale;
  drawLines(context, lines, {x, y: y + Math.max(0, (height - totalHeight) / 2), width, size, lineHeight, language, wrapTightening,
    baselineShift: language === "eng" ? .55 : 0}, icons);
  context.restore();
}

function drawAncientFace(context, portrait, art, assets) {
  const picture = portraitLayer(portrait, art, 299, 421, assets.mask);
  const glass = offscreen(picture.width, picture.height);
  const glassContext = glass.getContext("2d");
  glassContext.filter = "blur(3px) brightness(1.15)";
  glassContext.drawImage(picture, 0, 0);
  glassContext.filter = "none";
  glassContext.globalCompositeOperation = "destination-in";
  glassContext.drawImage(assets.glass, glass.width * .01517, glass.height * .01019,
    glass.width * .98751, glass.height * .98814);
  const pictureContext = picture.getContext("2d");
  pictureContext.globalCompositeOperation = "source-atop";
  pictureContext.drawImage(glass, 0, 0);
  context.save();
  context.shadowColor = "#0a0606a6";
  context.shadowBlur = 18;
  context.shadowOffsetY = 6;
  context.drawImage(picture, -3, -4, 299, 421);
  context.restore();
  context.save();
  context.globalAlpha = .502;
  context.globalCompositeOperation = "lighter";
  const borderHeight = 306 * assets.border.height / assets.border.width;
  context.drawImage(assets.border, -4, 208 - borderHeight / 2, 306, borderHeight);
  context.restore();
  context.save();
  context.globalAlpha = .66;
  context.filter = "brightness(0)";
  // The three text masks retain their own atlas padding inside this scene rectangle.
  context.drawImage(assets.text, 17, 189, 264, 203);
  context.restore();
}

function drawHandHighlight(context, highlight) {
  if (!highlight) return;
  // The v0.114 card_ripple shader was captured at width 0.075 on black at
  // twice the editor scale, with the Godot card origin at the image center.
  const width = highlight.width / 2;
  const height = highlight.height / 2;
  context.save();
  context.globalCompositeOperation = "lighter";
  context.drawImage(highlight, (cardWidth - width) / 2,
    (frameHeight * cardScale - height) / 2, width, height);
  context.restore();
}

function drawCardBanner(context, banner, ancient) {
  // Restore AtlasTexture.margin before applying the scene's cover scaling.
  const logicalWidth = banner.width + (ancient ? 0 : 2);
  const logicalHeight = banner.height + (ancient ? 0 : 25);
  const offsetX = ancient ? 0 : 1;
  const offsetY = ancient ? 0 : 23;
  const scale = Math.max(327 / logicalWidth, 83 / logicalHeight);
  const x = -13 + (327 - logicalWidth * scale) / 2 + offsetX * scale;
  const y = 4 + (83 - logicalHeight * scale) / 2 + offsetY * scale;
  context.drawImage(banner, x, y, banner.width * scale, banner.height * scale);
}

function drawCard(context, state, catalog, layers, icons, rarity, language, typeLabel) {
  const {portrait, frame, border, banner, plaque, cost, starCost, ancient} = layers;
  // CardContainer coordinates translated from the frame center to its top-left.
  context.save();
  context.scale(cardScale, cardScale);
  if (ancient) {
    drawAncientFace(context, portrait, state.art, ancient);
  } else {
    context.save();
    context.shadowColor = "#0a0606a6";
    context.shadowBlur = 18;
    context.shadowOffsetY = 6;
    context.drawImage(frame, 0, 0, frameWidth, frameHeight);
    context.restore();
    // The frame texture clips the bottom of the rectangular portrait to the card type.
    const pictureY = state.art.kind === "native" && state.art.value === "pommel_strike" ? 41.1 : 43;
    context.drawImage(portraitLayer(portrait, state.art, 250, 190), 25, pictureY, 250, 190);
    context.drawImage(frame, 0, 0, frameWidth, frameHeight);
  }
  drawDescription(context, state, catalog, icons, language);
  if (!ancient) context.drawImage(border, 12.5, 47, 275, 210);

  drawCardBanner(context, banner, Boolean(ancient));
  if (ancient) {
    const {flame} = ancient;
    context.drawImage(flame, 152 - flame.width * .3, -1 - flame.height * .3, flame.width * .6, flame.height * .6);
  }
  const titleY = language === "zhs" ? 32.4 : 34.65;
  const upgraded = state.upgradeStyle === "plus" || state.upgradeStyle === "numbered";
  const name = state.name.trim() || (language === "eng" ? "Untitled" : "未命名卡牌");
  const suffix = upgraded ? "+" + (state.upgradeStyle === "numbered" ? state.upgradeLevel : "") : "";
  drawTitle(context, name + suffix, 150, titleY, 210, 26,
    {outline: upgraded ? "#1b6131" : outlineColors[rarity], fill: upgraded ? upgradeColor : baseText,
      shadow: true, language, bold: false, tracking: language === "eng" ? 1 : 0});
  if (typeLabel) drawTypePlaque(context, plaque, typeLabel, language);

  if (state.costKind !== "none") {
    const value = state.costKind === "x" ? "X" : String(state.cost);
    drawEnergyCost(context, cost, value, energyOutline[state.palette] || energyOutline.colorless,
      state.palette === "custom" ? state.color : null, language, state.greenCost && state.costKind === "fixed");
  }
  if (state.stars) {
    context.drawImage(starCost, -36, 22, 58, 58);
    const starLabelY = language === "zhs" ? 49 : 51.45;
    const green = state.greenStars && state.stars !== "X";
    drawTitle(context, state.stars, -7, starLabelY, 30, 22,
      {outline: green ? "#1f5923" : "#175561", fill: green ? upgradeColor : baseText,
        stroke: 4.5, shadow: true, language, bold: language === "eng"});
  }
  context.restore();
}

function addTooltipLayout(context, tips, language) {
  const width = 310;
  return tips.map((tip) => {
    const lines = wrapAtoms(context, tokenize(tip.body), width - 36, 20, language);
    return {...tip, lines, width, height: 65 + lines.length * 25};
  });
}

async function loadAncientFace(shape) {
  const [mask, glass, border, text, flame] = await Promise.all([
    loadImage(imageAsset("ancient-mask")), loadImage(imageAsset("ancient-glass")),
    loadImage(imageAsset("ancient-border")), loadImage(imageAsset("ancient-text-" + shape)),
    loadImage(imageAsset("ancient-flame")),
  ]);
  return {mask, glass, border, text, flame};
}

export async function renderCard(canvas, state, catalog, options = {}) {
  const language = cardLanguage(state);
  const typeLabel = state.type === "none" ? "" : language === "eng" ? englishTypes[state.type] : types[state.type];
  const shape = ["attack", "power", "quest"].includes(state.type) ? state.type : "skill";
  const portraitShape = shape === "quest" ? "skill" : shape;
  const rarity = Object.hasOwn(outlineColors, state.rarity) ? state.rarity : "common";
  const isAncient = rarity === "ancient";
  const energyPool = energyPools.includes(state.palette) ? state.palette : "colorless";
  const highlightAsset = state.highlight !== "none" && Object.hasOwn(handHighlights, state.highlight)
    ? loadImage(imageAsset("hand-highlight-" + state.highlight)) : null;
  const [background, frame, border, banner, plaque, cost, starCost, star, tipTexture, portrait, ancient, energy, highlight] = await Promise.all([
    loadImage(imageAsset("main-menu")),
    isAncient ? null : loadImage(imageAsset("frame-" + shape)),
    isAncient ? null : loadImage(imageAsset(rarity + "-border-" + portraitShape)),
    loadImage(imageAsset(rarity + "-banner")),
    loadImage(imageAsset(rarity + "-type-plaque")),
    loadImage(imageAsset("cost-" + energyPool)),
    state.stars ? loadImage(imageAsset("cost-star")) : null,
    loadImage(imageAsset("star")), loadImage(imageAsset("tooltip")),
    loadPortrait(state.art).catch(() => loadImage(fallbackArt)),
    isAncient ? loadAncientFace(portraitShape) : null,
    Promise.all(energyPools.map((key) => loadImage(imageAsset("energy-" + key)))),
    highlightAsset,
    loadCardFonts(state, language, typeLabel),
  ]);
  if (options.isCurrent && !options.isCurrent()) return;
  const icons = Object.fromEntries(energyPools.map((key, i) => [key, energy[i]]));
  icons.energy = icons[energyPool];
  icons.star = star;
  const context = canvas.getContext("2d");
  const rawTips = options.showTips ? state.tips.filter((tip) => tip.title.trim() || tip.body.trim()) : [];
  const tips = addTooltipLayout(context, rawTips, language);
  const tipsHeight = tips.reduce((height, tip) => height + tip.height + 10, -10);
  const margin = 43;
  const leftMargin = state.stars ? 70 : margin;
  const width = cardWidth + leftMargin + margin + (tips.length ? tips[0].width + 32 : 0);
  const height = Math.max(cardHeight, tipsHeight) + margin * 2;
  const scale = options.scale ?? 1;
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  context.scale(scale, scale);
  drawCover(context, background, 0, 0, width, height);
  context.fillStyle = "rgba(16, 14, 25, .18)";
  context.fillRect(0, 0, width, height);
  context.save();
  context.translate(leftMargin, (height - cardHeight) / 2);
  drawHandHighlight(context, highlight);
  drawCard(context, state, catalog, {
    portrait,
    frame: frame && frameTint(frame, state.palette, state.color),
    border, banner, plaque, cost, starCost, ancient,
  }, icons, rarity, language, typeLabel);
  context.restore();

  let y = (height - tipsHeight) / 2;
  for (const tip of tips) {
    const x = leftMargin + cardWidth + 32;
    context.drawImage(tipTexture, x, y, tip.width, tip.height);
    drawTitle(context, tip.title.trim(), x + 18, y + 30, tip.width - 36, 24, {outline: "#462e23", align: "left", language, bold: language === "eng"});
    drawLines(context, tip.lines, {x: x + 18, y: y + 51, width: tip.width - 36, size: 20, lineHeight: 25, language, align: "left"}, icons);
    y += tip.height + 10;
  }
}
