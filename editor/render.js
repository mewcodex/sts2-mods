export const palettes = {
  ironclad: ["战士 · 红", "#bc5854"],
  silent: ["猎手 · 绿", "#699c60"],
  defect: ["故障机器人 · 蓝", "#5e8fb7"],
  necrobinder: ["亡灵契约师 · 粉", "#ba6995"],
  regent: ["储君 · 橙", "#bc7a44"],
  fool: ["愚者 · 黄", "#bea04b"],
  colorless: ["无色", null],
  curse: ["诅咒 · 深紫", "#76528f"],
  custom: ["自定义 RGB", null],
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

const colors = {
  gold: "#f4cd6d", blue: "#8ecaef", red: "#ff8785", purple: "#d9b0fc",
  green: "#a3e695", aqua: "#7de6e5", afterlife: "#d2abea", b: null, i: null,
};
const outlineColors = {
  common: "#3f3b36", uncommon: "#13475c", rare: "#67410b", ancient: "#235e34",
  event: "#235e34", curse: "#40156b", status: "#42452a", quest: "#723a1a",
};
const baseText = "#fff4df";
const bodyFont = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif';
const cardWidth = 480;
const cardHeight = 678;
const loadedImages = new Map();
const tintedFrames = new Map();
const fallbackArt = "assets/placeholder.webp";
const imageAsset = (name) => "assets/" + name + ".webp";
let uploadCache;

export function artPath(id) {
  return "assets/portraits/" + id + ".webp";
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

function coloredFrame(image, tint) {
  if (!tint) return image;
  const key = image.src + tint;
  if (tintedFrames.has(key)) return tintedFrames.get(key);
  const canvas = offscreen(image.width, image.height);
  const context = canvas.getContext("2d", {willReadFrequently: true});
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const rgb = tint.slice(1).match(/../g).map((part) => Number.parseInt(part, 16));
  for (let i = 0; i < pixels.data.length; i += 4) {
    const brightness = pixels.data[i] / 255;
    for (let channel = 0; channel < 3; channel++) {
      pixels.data[i + channel] = brightness < .5
        ? brightness * (rgb[channel] * 1.15 + 15)
        : (rgb[channel] * .575 + 7.5) * (2 - 2 * brightness) + 255 * (2 * brightness - 1);
    }
  }
  context.putImageData(pixels, 0, 0);
  if (tintedFrames.size >= 12) tintedFrames.clear();
  tintedFrames.set(key, canvas);
  return canvas;
}

function portraitLayer(image, art) {
  const canvas = offscreen(814, 620);
  const context = canvas.getContext("2d", {willReadFrequently: true});
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(art.flipX ? -1 : 1, art.flipY ? -1 : 1);
  drawCover(context, image, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height,
    art.zoom / 100, art.offsetX / 100, art.offsetY / 100);
  if (art.filter.every((value) => value === 100)) return canvas;
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] *= art.filter[0] / 100;
    pixels.data[i + 1] *= art.filter[1] / 100;
    pixels.data[i + 2] *= art.filter[2] / 100;
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

const tokenPattern = /\[(\/?)(gold|blue|red|purple|green|aqua|afterlife|b|i)\]|\[img(?:=\d+(?:x\d+)?)?\](res:\/\/images\/packed\/sprite_fonts\/(?:[a-z_]+_energy_icon|star_icon)\.png)\[\/img\]|(\[E\]|\[star\]|\{singleStarIcon\}|\{singleEnergyIcon\}|\{\w+:energyIcons\(-?\d*\)\}|\{\w+:starIcons\(-?\d*\)\}|\[br\]|\\n|\n)/gi;

function tokenize(text) {
  const atoms = [];
  const stack = [];
  const segmenter = new Intl.Segmenter(undefined, {granularity: "word"});
  const style = () => ({
    color: [...stack].reverse().find((tag) => colors[tag]) || "",
    bold: stack.includes("b"),
    italic: stack.includes("i"),
  });
  function pushText(value) {
    const format = style();
    for (const {segment} of segmenter.segment(value)) {
      const parts = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(segment) ? [...segment] : [segment];
      for (const part of parts) atoms.push({text: part, ...format});
    }
  }
  let offset = 0;
  for (const match of text.matchAll(tokenPattern)) {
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
    const isStar = /star/i.test(match[0]);
    const icon = isStar ? "star" : "energy";
    const pool = !isStar && match[3] ? match[3].split("/").pop().replace("_energy_icon.png", "") : null;
    const count = Number(match[0].match(/\((-?\d+)\)/)?.[1] || 1);
    if (count <= 0 || count >= 5) pushText(String(count));
    for (let i = 0; i < (count > 0 && count < 5 ? count : 1); i++) atoms.push({icon, pool});
  }
  pushText(text.slice(offset));
  return atoms;
}

function font(size, style = {}) {
  return (style.italic ? "italic " : "") + (style.bold ? "700 " : "400 ") + size + "px " + bodyFont;
}

function wrapAtoms(context, atoms, width, size) {
  const lines = [];
  let items = [];
  let total = 0;
  const finish = () => {
    while (items.length && /^\s+$/u.test(items.at(-1).text || "")) total -= items.pop().width;
    lines.push({items, width: total});
    items = [];
    total = 0;
  };
  function add(atom) {
    context.font = font(size, atom);
    const space = /^\s+$/u.test(atom.text || "");
    const measure = atom.icon ? size * 1.03 : context.measureText(atom.text).width;
    if (measure > width && atom.text?.length > 1) {
      for (const text of [...atom.text]) add({...atom, text});
      return;
    }
    if (total + measure > width && items.length) finish();
    if (space && items.length === 0) return;
    items.push({...atom, width: measure});
    total += measure;
  }
  for (const atom of atoms) {
    if (atom.newline) finish();
    else add(atom);
  }
  if (items.length || !lines.length || atoms.at(-1)?.newline) finish();
  return lines;
}

function drawLines(context, lines, style, icons) {
  const {x, y, width, size, lineHeight, align = "center"} = style;
  context.textAlign = "left";
  context.textBaseline = "middle";
  for (let row = 0; row < lines.length; row++) {
    const line = lines[row];
    let start = x + (align === "center" ? (width - line.width) / 2 : 0);
    const center = y + (row + .5) * lineHeight;
    for (const atom of line.items) {
      if (atom.icon) {
        const image = atom.icon === "star" ? icons.star : icons[atom.pool] || icons.energy;
        context.drawImage(image, start + 1, center - size * .47, size * .94, size * .94);
      } else {
        context.font = font(size, atom);
        context.fillStyle = colors[atom.color] || baseText;
        context.fillText(atom.text, start, center + 1);
      }
      start += atom.width;
    }
  }
}

function drawTitle(context, text, x, y, width, size, outline = null, align = "center") {
  context.font = font(size, {bold: true});
  while (context.measureText(text).width > width && size > 15) {
    size--;
    context.font = font(size, {bold: true});
  }
  context.fillStyle = baseText;
  context.textAlign = align;
  context.textBaseline = "middle";
  if (outline) {
    context.strokeStyle = outline;
    context.lineWidth = 4;
    context.lineJoin = "round";
    context.strokeText(text, x, y, width);
  }
  context.fillText(text, x, y, width);
}

function drawCost(context, image, value, x, y, size, tint = null) {
  if (tint) {
    const chip = offscreen(image.width, image.height);
    const ink = chip.getContext("2d");
    ink.drawImage(image, 0, 0);
    ink.globalCompositeOperation = "source-atop";
    ink.fillStyle = tint + "75";
    ink.fillRect(0, 0, chip.width, chip.height);
    image = chip;
  }
  context.drawImage(image, x, y, size, size);
  drawTitle(context, value, x + size / 2, y + size / 2 + 1, size * .68, size * .53, "#301b1c");
}

function formatDescription(state, keywords) {
  const lines = keywordOrder.map((id) => state.keywords.includes(id) ? "[gold]" + keywords[id][0] + "[/gold]。" : "");
  return [...lines.slice(0, 5), state.description, ...lines.slice(5)].filter(Boolean).join("\n");
}

function drawCard(context, state, keywords, layers, icons, shape, rarity, tint) {
  const {pixels, frame, border, banner, plaque, cost, starCost} = layers;
  context.save();
  context.shadowColor = "#0a0606a6";
  context.shadowBlur = 22;
  context.shadowOffsetY = 9;
  context.drawImage(frame, 0, 0, cardWidth, cardHeight);
  context.restore();

  context.save();
  const x = 37;
  const y = 69;
  const w = 406;
  const h = 308;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x + w, y);
  context.lineTo(x + w, y + h * .74);
  if (shape === "attack") {
    context.lineTo(x + w / 2, y + h);
    context.lineTo(x, y + h * .74);
  } else if (shape === "power") {
    context.quadraticCurveTo(x + w, y + h, x + w / 2, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h * .74);
  } else {
    context.lineTo(x + w * .92, y + h);
    context.lineTo(x + w * .08, y + h);
    context.lineTo(x, y + h * .74);
  }
  context.closePath();
  context.clip();
  context.drawImage(pixels, x, y, w, h);
  context.restore();
  context.drawImage(frame, 0, 0, cardWidth, cardHeight);
  context.drawImage(border, 20, 75, 440, 336);
  context.drawImage(banner, -19, 15, 518, 132);
  drawTitle(context, state.name.trim() || "未命名卡牌", cardWidth / 2, 48, 350, 38, outlineColors[rarity]);

  if (state.type !== "none") {
    context.drawImage(plaque, 187, 343, 106, 58);
    context.font = font(23, {bold: true});
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#241b19";
    context.fillText(types[state.type], 240, 369, 82);
  }
  if (state.costKind !== "none") {
    drawCost(context, cost, state.costKind === "x" ? "X" : String(state.cost), -20, -12, 92,
      ["custom", "curse"].includes(state.palette) ? tint : null);
  }
  if (state.stars) {
    // v0.114 card scene: a 58-unit star at (-36, 22) relative to the 300-unit frame.
    const scale = cardWidth / 300;
    const x = -36 * scale;
    const y = 22 * scale;
    const size = 58 * scale;
    context.drawImage(starCost, x, y, size, size);
    drawTitle(context, state.stars, x + size / 2, y + size / 2, 30 * scale, 22 * scale, "#175561");
  }
  let size = 30;
  const atoms = tokenize(formatDescription(state, keywords));
  let lines = wrapAtoms(context, atoms, 393, size);
  while (lines.length * size * 1.21 > 226 && size > 9) {
    size--;
    lines = wrapAtoms(context, atoms, 393, size);
  }
  context.save();
  context.beginPath();
  context.rect(34, 406, 412, 226);
  context.clip();
  context.shadowColor = "#1b111192";
  context.shadowOffsetY = 2;
  drawLines(context, lines, {x: 43.5, y: 406 + Math.max(0, (226 - lines.length * size * 1.21) / 2), width: 393, size, lineHeight: size * 1.21}, icons);
  context.restore();
}

function addTooltipLayout(context, tips) {
  const width = 310;
  return tips.map((tip) => {
    const lines = wrapAtoms(context, tokenize(tip.body), width - 36, 20);
    return {...tip, lines, width, height: 65 + lines.length * 25};
  });
}

export async function renderCard(canvas, state, keywords, options = {}) {
  const shape = ["attack", "power"].includes(state.type) ? state.type : "skill";
  const rarity = Object.hasOwn(outlineColors, state.rarity) ? state.rarity : "common";
  const tint = state.palette === "custom" ? state.color : palettes[state.palette][1];
  const energyPool = ["custom", "curse"].includes(state.palette) ? "colorless" : state.palette;
  const paletteKeys = Object.keys(palettes).slice(0, 7);
  const [background, frame, border, banner, plaque, cost, starCost, star, tipTexture, portrait, ...energy] = await Promise.all([
    loadImage(imageAsset("main-menu")), loadImage(imageAsset("frame-" + shape)),
    loadImage(imageAsset(rarity + "-border-" + shape)), loadImage(imageAsset(rarity + "-banner")),
    loadImage(imageAsset(rarity + "-type-plaque")),
    loadImage(imageAsset("cost-" + energyPool)),
    state.stars ? loadImage(imageAsset("cost-star")) : null,
    loadImage(imageAsset("star")), loadImage(imageAsset("tooltip")),
    loadPortrait(state.art).catch(() => loadImage(fallbackArt)),
    ...paletteKeys.map((key) => loadImage(imageAsset("energy-" + key))),
  ]);
  if (options.isCurrent && !options.isCurrent()) return;
  const icons = Object.fromEntries(paletteKeys.map((key, i) => [key, energy[i]]));
  icons.energy = icons[energyPool];
  icons.star = star;
  const context = canvas.getContext("2d");
  const rawTips = options.showTips ? state.tips.filter((tip) => tip.title.trim() || tip.body.trim()) : [];
  const tips = addTooltipLayout(context, rawTips);
  const tipsHeight = tips.reduce((height, tip) => height + tip.height + 10, -10);
  const margin = 43;
  const leftMargin = state.stars ? 70 : margin;
  const width = cardWidth + leftMargin + margin + (tips.length ? tips[0].width + 32 : 0);
  const height = Math.max(cardHeight, tipsHeight) + margin * 2;
  const scale = options.scale ?? 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  context.scale(scale, scale);
  drawCover(context, background, 0, 0, width, height);
  context.fillStyle = "rgba(16, 14, 25, .18)";
  context.fillRect(0, 0, width, height);
  context.save();
  context.translate(leftMargin, (height - cardHeight) / 2);
  drawCard(context, state, keywords, {
    pixels: portraitLayer(portrait, state.art),
    frame: coloredFrame(frame, tint),
    border, banner, plaque, cost, starCost,
  }, icons, shape, rarity, tint);
  context.restore();

  let y = (height - tipsHeight) / 2;
  for (const tip of tips) {
    const x = leftMargin + cardWidth + 32;
    context.drawImage(tipTexture, x, y, tip.width, tip.height);
    drawTitle(context, tip.title.trim(), x + 18, y + 30, tip.width - 36, 24, "#462e23", "left");
    drawLines(context, tip.lines, {x: x + 18, y: y + 51, width: tip.width - 36, size: 20, lineHeight: 25, align: "left"}, icons);
    y += tip.height + 10;
  }
}
