import {descriptionColors, descriptionTokens, inlineIcon, inlineIconAsset} from "./render.js?v=11";

const maxLength = 1400;

function richContent(text, palette) {
  const root = document.createElement("div");
  const stack = [root];
  let offset = 0;
  for (const match of text.matchAll(descriptionTokens)) {
    const parent = stack.at(-1);
    parent.append(text.slice(offset, match.index));
    offset = match.index + match[0].length;
    if (match[2]) {
      const format = match[2].toLowerCase();
      if (match[1]) {
        const index = stack.findLastIndex((element) => element.dataset.format === format);
        if (index > 0) stack.length = index;
        else parent.append(match[0]);
      } else {
        const element = document.createElement(format === "b" || format === "i" ? format : "span");
        element.dataset.format = format;
        if (descriptionColors[format]) element.style.color = descriptionColors[format];
        parent.append(element);
        stack.push(element);
      }
    } else if (/^(?:\n|\\n|\[br\])$/i.test(match[0])) {
      const br = document.createElement("br");
      br.dataset.line = "";
      parent.append(br);
    } else {
      const {icon, pool, count} = inlineIcon(match);
      const chip = document.createElement("span");
      chip.className = "description-icon";
      chip.contentEditable = "false";
      chip.dataset.markup = match[0];
      chip.title = icon === "star" ? "星星" : "能量";
      if (count <= 0 || count >= 5) chip.append(String(count));
      for (let i = 0; i < (count > 0 && count < 5 ? count : 1); i++) {
        const image = document.createElement("img");
        image.dataset.icon = icon;
        image.dataset.pool = pool || "";
        image.src = inlineIconAsset(icon, pool, palette);
        image.alt = chip.title;
        image.draggable = false;
        chip.append(image);
      }
      parent.append(chip);
    }
  }
  stack.at(-1).append(text.slice(offset));
  return root;
}

function markup(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.data.replaceAll("\u00a0", " ").replaceAll("\u200b", "");
  if (node.nodeName === "BR") {
    return node.hasAttribute("data-line") || node.nextSibling ? "\n" : "";
  }
  if (node.dataset?.markup) return node.dataset.markup;
  let text = "";
  let previous;
  const isBlock = (child) => child.nodeName === "DIV" || child.nodeName === "P";
  for (const child of node.childNodes) {
    if (previous && previous.nodeName !== "BR" && (isBlock(previous) || isBlock(child))) text += "\n";
    text += markup(child);
    previous = child;
  }
  const format = node.dataset?.format || ({B: "b", STRONG: "b", I: "i", EM: "i"})[node.nodeName];
  return format && text ? "[" + format + "]" + text + "[/" + format + "]" : text;
}

function applyFormat(text, format) {
  if (Object.hasOwn(descriptionColors, format)) {
    text = text.replace(/\[\/?(?:gold|blue|red|purple|green|aqua|afterlife)\]/gi, "");
  }
  return "[" + format + "]" + text + "[/" + format + "]";
}

const insertions = {energy: "{energyPrefix:energyIcons(1)}", stars: "{singleStarIcon}", line: "\n"};

export function setupDescriptionEditor({rich, source, tools, mode, color, palette, onChange, onLimit}) {
  let range;
  function set(text) {
    range = null;
    source.value = text;
    rich.replaceChildren(...richContent(text, palette()).childNodes);
  }

  function saveSelection() {
    const selection = getSelection();
    if (selection.rangeCount && rich.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      range = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    if (!range || !rich.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(rich);
      range.collapse(false);
    }
    rich.focus();
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }

  function insert(text, format) {
    if (!source.hidden) {
      const start = source.selectionStart;
      const end = source.selectionEnd;
      const selected = source.value.slice(start, end);
      if (format) text = applyFormat(selected || text, format);
      if (source.value.length - selected.length + text.length > maxLength) return onLimit();
      source.setRangeText(text, start, end, "end");
      source.focus();
      source.dispatchEvent(new Event("input"));
      return;
    }
    restoreSelection();
    const selected = markup(range.cloneContents());
    if (format) text = applyFormat(selected || text, format);
    if (markup(rich).length - selected.length + text.length > maxLength) return onLimit();
    const content = richContent(text, palette());
    // Give Chromium a valid caret position after a non-editable icon or an
    // explicit line break, and keep the toolbar edit in browser undo history.
    const caret = document.createElement("span");
    caret.dataset.caret = "";
    caret.textContent = "\u200b";
    content.append(caret);
    document.execCommand("insertHTML", false, content.innerHTML);
    saveSelection();
  }

  function format(name) {
    if (Object.hasOwn(insertions, name)) insert(insertions[name]);
    else insert(name === "gold" ? "关键词" : name === "green" ? "升级数值" : "文字", name);
  }

  document.addEventListener("selectionchange", saveSelection);
  rich.addEventListener("input", (event) => {
    if (event.isComposing) return;
    const text = markup(rich);
    if (text.length > maxLength) {
      set(source.value);
      return onLimit();
    }
    source.value = text;
    onChange(text);
  });
  rich.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      saveSelection();
      insert("\n");
    }
  });
  rich.addEventListener("paste", (event) => {
    event.preventDefault();
    saveSelection();
    insert(event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n"));
  });
  rich.addEventListener("drop", (event) => event.preventDefault());
  for (const type of ["copy", "cut"]) {
    rich.addEventListener(type, (event) => {
      saveSelection();
      if (!range || range.collapsed) return;
      event.clipboardData.setData("text/plain", markup(range.cloneContents()));
      event.preventDefault();
      if (type === "cut") document.execCommand("delete");
    });
  }
  source.addEventListener("input", () => onChange(source.value));
  mode.addEventListener("click", () => {
    const showSource = source.hidden;
    if (!showSource) set(source.value);
    source.hidden = !showSource;
    rich.hidden = showSource;
    mode.setAttribute("aria-pressed", String(showSource));
    mode.textContent = showSource ? "可视化" : "源码";
    (showSource ? source : rich).focus();
  });
  tools.addEventListener("mousedown", (event) => {
    if (event.target.closest("button")) event.preventDefault();
  });
  tools.addEventListener("click", (event) => {
    const name = event.target.closest("[data-format]")?.dataset.format;
    if (name) format(name);
  });
  color.addEventListener("change", () => {
    if (color.value) format(color.value);
    color.value = "";
  });
  return {
    set,
    updatePalette() {
      for (const image of rich.querySelectorAll("img[data-icon]")) {
        image.src = inlineIconAsset(image.dataset.icon, image.dataset.pool, palette());
      }
    },
  };
}
