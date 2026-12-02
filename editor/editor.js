import {artPath, handHighlights, keywordOrder, palettes, rarities, renderCard, types} from "./render.js?v=11";
import {setupDescriptionEditor} from "./description-editor.js?v=11";

const $ = (id) => document.getElementById(id);
const catalog = await loadCatalog();
const artIndex = new Map(catalog.art.map(([id, zh, en]) => [id, {id, zh, en}]));
const poolLabels = {
  IroncladCardPool: "战士", SilentCardPool: "猎手", DefectCardPool: "故障机器人",
  NecrobinderCardPool: "亡灵契约师", RegentCardPool: "储君", FoolCardPool: "愚者",
  ColorlessCardPool: "无色", TokenCardPool: "衍生", EventCardPool: "事件",
  CurseCardPool: "诅咒", StatusCardPool: "状态", QuestCardPool: "任务",
  DeprecatedCardPool: "弃用",
};
const defaultArt = () => ({
  kind: "native", value: artIndex.has("pommel_strike") ? "pommel_strike" : "strike_ironclad",
  filter: [100, 100, 100], zoom: 100, offsetX: 0, offsetY: 0, flipX: false, flipY: false,
});
const initial = {
  name: "剑柄打击", language: "auto", palette: "ironclad", color: "#9c62b1",
  type: "attack", rarity: "common", highlight: "none", costKind: "fixed", cost: 1, stars: "",
  upgradeStyle: "base", upgradeLevel: 1, greenCost: false, greenStars: false,
  keywords: [], description: "造成9点伤害。\n抽1张牌。", tips: [], art: defaultArt(),
};
const maxTips = 8;
const codePrefix = "STS2C1.";
const maxCodeLength = 2_500_000;
let state = structuredClone(initial);
let revision = 0;
let artOperation = 0;
let renderQueued = false;
let hover = false;
let dialogMode = "share";

async function loadCatalog() {
  try {
    const response = await fetch("assets/catalog.json?v=8");
    if (!response.ok) throw new Error("目录不可用");
    return await response.json();
  } catch {
    $("message").hidden = false;
    $("message").textContent = "无法载入原版卡图目录，请刷新在线页面重试。";
    throw new Error("Card editor catalog unavailable");
  }
}

function options(id, values) {
  for (const [key, value] of Object.entries(values)) {
    $(id).add(new Option(value, key));
  }
}

function bounded(value, min, max, fallback) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

function string(value, length) {
  return typeof value === "string" ? value.slice(0, length) : "";
}

function choice(value, choices, fallback) {
  return Object.hasOwn(choices, value) ? value : fallback;
}

function stars(value) {
  return /^(?:\d{1,2}|x)$/i.test(value) ? value.toUpperCase() : "";
}

function validateState(input) {
  if (!input || typeof input !== "object" || typeof input.description !== "string") {
    throw new Error("代码没有有效的卡牌数据。");
  }
  const art = input.art || {};
  const artwork = {...defaultArt(), kind: "none", value: ""};
  if (art.kind === "native" && artIndex.has(art.value)) {
    artwork.kind = "native";
    artwork.value = art.value;
  } else if (art.kind === "upload" && typeof art.value === "string" &&
    /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(art.value) &&
    art.value.length < 1_700_000) {
    artwork.kind = "upload";
    artwork.value = art.value;
  }
  artwork.filter = [0, 1, 2].map((i) => bounded(art.filter?.[i], 0, 200, 100));
  artwork.zoom = bounded(art.zoom, 100, 240, 100);
  artwork.offsetX = bounded(art.offsetX, -100, 100, 0);
  artwork.offsetY = bounded(art.offsetY, -100, 100, 0);
  artwork.flipX = art.flipX === true;
  artwork.flipY = art.flipY === true;
  return {
    name: string(input.name, 60),
    language: ["zhs", "eng"].includes(input.language) ? input.language : "auto",
    palette: choice(input.palette, palettes, initial.palette),
    color: /^#[a-f\d]{6}$/i.test(input.color) ? input.color.toLowerCase() : initial.color,
    type: choice(input.type, types, initial.type),
    rarity: choice(input.rarity, rarities, initial.rarity),
    highlight: choice(input.highlight, handHighlights, initial.highlight),
    upgradeStyle: ["base", "plus", "numbered"].includes(input.upgradeStyle) ? input.upgradeStyle : "base",
    upgradeLevel: bounded(input.upgradeLevel, 1, 99, 1),
    greenCost: input.greenCost === true,
    greenStars: input.greenStars === true,
    costKind: ["fixed", "x", "none"].includes(input.costKind) ? input.costKind : "fixed",
    cost: bounded(input.cost, 0, 99, initial.cost),
    stars: stars(string(input.stars, 2)),
    description: string(input.description, 1400),
    keywords: Array.isArray(input.keywords) ? keywordOrder.filter((key) => input.keywords.includes(key)) : [],
    tips: Array.isArray(input.tips) ? input.tips.slice(0, maxTips).map((tip) => ({
      title: string(tip?.title, 60), body: string(tip?.body, 420),
    })) : [],
    art: artwork,
  };
}

function message(text = "") {
  $("message").hidden = !text;
  $("message").textContent = text;
}

function schedulePreview() {
  revision++;
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(async () => {
    renderQueued = false;
    const frame = revision;
    try {
      await renderCard($("preview"), structuredClone(state), catalog, {
        showTips: $("show-tips").checked || hover || document.activeElement === $("preview"),
        isCurrent: () => frame === revision,
      });
    } catch (error) {
      if (frame === revision) message(error.message);
    }
  });
}

function updatePaletteControls() {
  $("custom-color").hidden = state.palette !== "custom";
  $("color").value = state.color;
  ["r", "g", "b"].forEach((key, i) => {
    $("color-" + key).value = Number.parseInt(state.color.slice(1 + i * 2, 3 + i * 2), 16);
  });
}

function updateArtSummary() {
  const label = state.art.kind === "upload" ? "已选：上传图片" :
    state.art.kind === "native" ? "已选：" + artIndex.get(state.art.value)?.zh : "未选择卡图";
  $("art-summary").textContent = label;
}

const artRanges = [
  ["filter-r", "filter", 0], ["filter-g", "filter", 1], ["filter-b", "filter", 2],
  ["zoom", "zoom"], ["offset-x", "offsetX"], ["offset-y", "offsetY"],
];

function refreshArtControls() {
  for (const [id, key, channel] of artRanges) {
    $(id).value = channel === undefined ? state.art[key] : state.art[key][channel];
    $(id).previousElementSibling.value = $(id).value + "%";
  }
  $("flip-x").checked = state.art.flipX;
  $("flip-y").checked = state.art.flipY;
  updateArtSummary();
}

function renderTipEditors() {
  const root = $("tips");
  root.replaceChildren();
  state.tips.forEach((tip, index) => {
    const template = $("tip-template").content.cloneNode(true);
    for (const input of template.querySelectorAll("[data-field]")) {
      const key = input.dataset.field;
      input.value = tip[key];
      input.addEventListener("input", () => {
        tip[key] = input.value;
        schedulePreview();
      });
    }
    template.querySelector("[data-remove]").addEventListener("click", () => {
      state.tips.splice(index, 1);
      renderTipEditors();
      $("add-tip").focus();
      schedulePreview();
    });
    root.append(template);
  });
  $("add-tip").disabled = state.tips.length >= maxTips;
}

function syncForm() {
  for (const id of ["name", "language", "palette", "type", "rarity", "highlight", "cost", "stars"]) $(id).value = state[id];
  $("cost-kind").value = state.costKind;
  $("cost-field").hidden = state.costKind !== "fixed";
  $("upgrade-style").value = state.upgradeStyle;
  $("upgrade-level").value = state.upgradeLevel;
  $("green-cost").checked = state.greenCost;
  $("green-stars").checked = state.greenStars;
  updateUpgradeControls();
  descriptionEditor.set(state.description);
  updatePaletteControls();
  refreshArtControls();
  renderTipEditors();
  for (const input of $("keywords").querySelectorAll("input")) input.checked = state.keywords.includes(input.value);
}

function searchArts() {
  const results = $("art-results");
  const query = $("art-search").value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  results.replaceChildren();
  results.hidden = !query.length;
  if (!query.length) return;
  let count = 0;
  for (const [id, zh, en, pool] of catalog.art) {
    const poolLabel = poolLabels[pool] || "";
    const searchable = [zh, en, id, poolLabel, pool.replace(/CardPool$/, "")].join(" ").toLocaleLowerCase();
    if (!query.every((term) => searchable.includes(term))) continue;
    const row = document.createElement("li");
    const pick = document.createElement("button");
    pick.type = "button";
    pick.dataset.art = id;
    const thumb = new Image();
    thumb.src = artPath(id);
    thumb.alt = "";
    thumb.loading = "lazy";
    const labels = document.createElement("span");
    const alias = document.createElement("small");
    labels.textContent = zh;
    alias.textContent = poolLabel ? en + " · " + poolLabel : en;
    labels.append(alias);
    pick.append(thumb, labels);
    row.append(pick);
    results.append(row);
    count++;
  }
  if (!count) {
    const empty = document.createElement("li");
    empty.textContent = "没有找到匹配的卡图。";
    results.append(empty);
  }
}

async function prepareUpload(file) {
  if (!file || !file.type.startsWith("image/") || file.size > 24 * 1024 * 1024) {
    throw new Error("请选择 24 MB 以内的图片。");
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("无法读取这张图片，请尝试 PNG、JPG 或 WebP。");
  });
  try {
    const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.88, .72, .55]) {
      const value = canvas.toDataURL("image/webp", quality);
      if (value.length < 1_700_000) return value;
    }
    throw new Error("图片太大，无法加入分享代码。");
  } finally {
    image.close();
  }
}

function updateUpgradeControls() {
  $("upgrade-level-field").hidden = state.upgradeStyle !== "numbered";
  $("green-cost").disabled = state.costKind !== "fixed";
  $("green-stars").disabled = !state.stars || state.stars === "X";
}

function codeForCard() {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return codePrefix + btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function cardFromCode(value) {
  const trimmed = value.trim();
  if (!trimmed.startsWith(codePrefix) || trimmed.length > maxCodeLength) throw new Error("请输入完整的 STS2C1 卡牌代码。");
  let payload;
  try {
    const data = trimmed.slice(codePrefix.length);
    if (!/^[a-z\d_-]+$/i.test(data)) throw new Error();
    const bytes = Uint8Array.from(atob(data.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
    payload = JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(bytes));
  } catch {
    throw new Error("卡牌代码已损坏，或被复制得不完整。");
  }
  const next = validateState(payload);
  if (payload.art?.kind === "upload") {
    if (next.art.kind !== "upload") throw new Error("代码中的上传图片无效。");
    const image = new Image();
    image.src = next.art.value;
    await image.decode().catch(() => { throw new Error("无法读取代码中的图片。"); });
  }
  return next;
}

function codeStatus(text = "") {
  $("code-status").textContent = text;
  $("code-status").hidden = !text;
}

function openCode(mode) {
  dialogMode = mode;
  const sharing = mode === "share";
  $("dialog-title").textContent = sharing ? "分享代码" : "导入代码";
  $("dialog-help").textContent = sharing ? "代码包含整张卡牌及上传的卡图，可在此编辑器中导入。" : "粘贴卡牌代码，导入后将替换当前编辑内容。";
  $("code").value = sharing ? codeForCard() : "";
  $("code").readOnly = sharing;
  $("code-action").textContent = sharing ? "复制代码" : "导入卡牌";
  codeStatus();
  $("code-dialog").showModal();
  $("code").focus();
  if (sharing) $("code").select();
}

options("palette", palettes);
options("highlight", Object.fromEntries(Object.entries(handHighlights).map(([id, preset]) => [id, preset.label])));
options("type", types);
options("rarity", rarities);
for (const id of keywordOrder) {
  const [label, description] = catalog.keywords[id];
  const wrapper = document.createElement("label");
  wrapper.className = "check";
  wrapper.title = description.replace(/\[\/?\w+\]/g, "");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = id;
  input.addEventListener("change", () => {
    state.keywords = [...$("keywords").querySelectorAll("input:checked")].map((item) => item.value);
    schedulePreview();
  });
  wrapper.append(input, label);
  $("keywords").append(wrapper);
}
for (const id of ["name", "language", "type", "rarity", "highlight"]) {
  $(id).addEventListener("input", () => { state[id] = $(id).value; schedulePreview(); });
}
$("palette").addEventListener("input", () => {
  state.palette = $("palette").value;
  updatePaletteControls();
  descriptionEditor.updatePalette();
  schedulePreview();
});
$("color").addEventListener("input", () => {
  state.color = $("color").value;
  updatePaletteControls();
  schedulePreview();
});
for (const id of ["color-r", "color-g", "color-b"]) {
  $(id).addEventListener("input", () => {
    if (!Number.isFinite($(id).valueAsNumber)) return;
    state.color = "#" + ["r", "g", "b"].map((key) =>
      bounded($("color-" + key).valueAsNumber, 0, 255, 0).toString(16).padStart(2, "0")).join("");
    $("color").value = state.color;
    schedulePreview();
  });
  $(id).addEventListener("change", updatePaletteControls);
}
$("cost-kind").addEventListener("input", () => {
  state.costKind = $("cost-kind").value;
  $("cost-field").hidden = state.costKind !== "fixed";
  updateUpgradeControls();
  schedulePreview();
});
$("cost").addEventListener("input", () => {
  state.cost = bounded($("cost").valueAsNumber, 0, 99, 0);
  schedulePreview();
});
$("cost").addEventListener("change", () => { $("cost").value = state.cost; });
$("stars").addEventListener("input", () => {
  state.stars = stars($("stars").value);
  updateUpgradeControls();
  schedulePreview();
});
$("stars").addEventListener("change", () => { $("stars").value = state.stars; });
$("upgrade-style").addEventListener("input", () => {
  state.upgradeStyle = $("upgrade-style").value;
  updateUpgradeControls();
  schedulePreview();
});
$("upgrade-level").addEventListener("input", () => {
  state.upgradeLevel = bounded($("upgrade-level").valueAsNumber, 1, 99, 1);
  schedulePreview();
});
$("upgrade-level").addEventListener("change", () => { $("upgrade-level").value = state.upgradeLevel; });
for (const [id, key] of [["green-cost", "greenCost"], ["green-stars", "greenStars"]]) {
  $(id).addEventListener("change", () => {
    state[key] = $(id).checked;
    schedulePreview();
  });
}
const descriptionEditor = setupDescriptionEditor({
  rich: $("description-rich"), source: $("description"), tools: $("format-tools"),
  mode: $("description-mode"), color: $("markup-color"), palette: () => state.palette,
  onChange(text) { state.description = text; schedulePreview(); },
  onLimit() { message("描述已超过可编辑长度。"); },
});

$("art-search").addEventListener("input", searchArts);
$("art-results").addEventListener("click", (event) => {
  const pick = event.target.closest("button[data-art]");
  if (!pick) return;
  artOperation++;
  state.art.kind = "native";
  state.art.value = pick.dataset.art;
  $("art-search").value = "";
  searchArts();
  updateArtSummary();
  message();
  schedulePreview();
});
$("upload").addEventListener("change", async () => {
  const file = $("upload").files[0];
  if (!file) return;
  const token = ++artOperation;
  try {
    const value = await prepareUpload(file);
    if (token !== artOperation) return;
    state.art.kind = "upload";
    state.art.value = value;
    updateArtSummary();
    schedulePreview();
    message();
  } catch (error) {
    if (token === artOperation) message(error.message);
  } finally {
    $("upload").value = "";
  }
});
$("clear-art").addEventListener("click", () => {
  artOperation++;
  state.art.kind = "none";
  state.art.value = "";
  updateArtSummary();
  schedulePreview();
});
$("reset-art").addEventListener("click", () => {
  state.art = {...defaultArt(), kind: state.art.kind, value: state.art.value};
  refreshArtControls();
  schedulePreview();
});
for (const [id, key, channel] of artRanges) {
  $(id).addEventListener("input", () => {
    if (channel === undefined) state.art[key] = Number($(id).value);
    else state.art[key][channel] = Number($(id).value);
    $(id).previousElementSibling.value = $(id).value + "%";
    schedulePreview();
  });
}
for (const [id, key] of [["flip-x", "flipX"], ["flip-y", "flipY"]]) {
  $(id).addEventListener("change", () => { state.art[key] = $(id).checked; schedulePreview(); });
}
$("add-tip").addEventListener("click", () => {
  if (state.tips.length >= maxTips) return;
  state.tips.push({title: "", body: ""});
  renderTipEditors();
  $("tips").lastElementChild.querySelector("input").focus();
});
$("stage").addEventListener("pointerenter", () => { hover = true; schedulePreview(); });
$("stage").addEventListener("pointerleave", () => { hover = false; schedulePreview(); });
$("preview").addEventListener("focus", schedulePreview);
$("preview").addEventListener("blur", schedulePreview);
$("show-tips").addEventListener("change", schedulePreview);

$("import").addEventListener("click", () => openCode("import"));
$("share").addEventListener("click", () => openCode("share"));
$("code-action").addEventListener("click", async () => {
  codeStatus();
  if (dialogMode === "share") {
    try {
      await navigator.clipboard.writeText($("code").value);
      codeStatus("已复制。");
    } catch {
      $("code").focus();
      $("code").select();
      codeStatus("已选中代码，可手动复制。");
    }
    return;
  }
  $("code-action").disabled = true;
  try {
    state = await cardFromCode($("code").value);
    artOperation++;
    syncForm();
    schedulePreview();
    $("code-dialog").close();
    message("已导入卡牌。");
  } catch (error) {
    codeStatus(error.message);
  } finally {
    $("code-action").disabled = false;
  }
});

$("export").addEventListener("click", async () => {
  $("export").disabled = true;
  message();
  try {
    const snapshot = structuredClone(state);
    const canvas = document.createElement("canvas");
    await renderCard(canvas, snapshot, catalog, {showTips: true, scale: 2});
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("无法导出图片。");
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = (snapshot.name.trim().replace(/[<>:"/\\|?*]+/g, "_") || "STS2-卡牌") + ".png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
  } catch (error) {
    message(error.message);
  } finally {
    $("export").disabled = false;
  }
});

syncForm();
schedulePreview();
