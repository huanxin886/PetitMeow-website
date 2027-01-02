/**
 * 零外部依赖构建期静态 Mermaid Flowchart/Graph SVG 渲染器：
 * - 支持 `flowchart` / `graph`（`TD` / `TB` / `LR` / `RL` / `BT`）、嵌套/平级 `subgraph`、
 *   带引号节点标签、多形状节点、链式边、边标签（`|label|` / `-- label -->`）、实线/虚线/粗线箭头、
 *   以 subgraph ID 为端点的连线、多连通分量与有环回边；
 * - 配色全部绑定站点语义 CSS 变量（`var(--bg-elev)` / `var(--border-strong)` / `var(--text)` /
 *   `var(--accent)` / `var(--pastel-sky)` / `var(--bg-subtle)`），亮/暗双主题零 JS 自动切换、零 CLS；
 * - 遇不支持的图表类型（如 sequenceDiagram / gantt）或空图时返回 `null`，由调用方优雅回退为高亮代码块。
 */

const HEADER_RE = /^(flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/i;
const SUBGRAPH_START_RE = /^subgraph\b\s*(.*)$/i;
const IGNORED_DIRECTIVE_RE = /^(?:classDef|class|style|linkStyle|click|direction|accTitle|accDescr)\b/i;

const NODE_FONT_SIZE = 13;
const NODE_LINE_HEIGHT = 18;
const NODE_PAD_X = 16;
const NODE_PAD_Y = 12;
const NODE_MIN_W = 104;
const NODE_MAX_W_TD = 228;
const NODE_MAX_W_LR = 240;

const SUBGRAPH_PAD_X = 20;
const SUBGRAPH_PAD_TOP = 40;
const SUBGRAPH_PAD_BOTTOM = 20;

const RANK_GAP_TD = 46;
const CROSS_GAP_TD = 24;
const RANK_GAP_LR = 64;
const CROSS_GAP_LR = 24;
const EDGE_LABEL_FONT_SIZE = 11;
const EDGE_LABEL_LINE_HEIGHT = 15;
const EDGE_LABEL_MAX_W = 164;
const COMPONENT_GAP = 32;
const CANVAS_PAD = 24;

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isWideChar(cp) {
  return (
    (cp >= 0x2e80 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xff00 && cp <= 0xffef) ||
    (cp >= 0x3000 && cp <= 0x303f)
  );
}

function measureTextPx(text, fontSize = NODE_FONT_SIZE) {
  let w = 0;
  for (const ch of String(text ?? "")) {
    const cp = ch.codePointAt(0);
    if (isWideChar(cp)) w += fontSize * 1.02;
    else if (ch === " " || ch === "\t") w += fontSize * 0.32;
    else if ("ilI1|.,:;!'`".includes(ch)) w += fontSize * 0.36;
    else if ("mwMW@#%&".includes(ch)) w += fontSize * 0.84;
    else w += fontSize * 0.58;
  }
  return w;
}

function wrapLabelLines(rawLabel, maxTextWidth, fontSize = NODE_FONT_SIZE) {
  const normalized = String(rawLabel ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\\n/g, "\n")
    .trim();
  if (!normalized) return [""];

  const out = [];
  for (const rawPara of normalized.split("\n")) {
    const para = rawPara.trim();
    if (!para) continue;
    if (measureTextPx(para, fontSize) <= maxTextWidth) {
      out.push(para);
      continue;
    }

    let cur = "";
    let curW = 0;
    // 按空格、斜杠、加号或 CJK 字符切分，并将孤立右括号/标点吸附到前一片段防止单独换行
    const rawPieces = para.match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]|\s+|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef/+-]+[\/+-]?|[\/+-]/g) || [para];
    const pieces = [];
    for (const p of rawPieces) {
      if (pieces.length > 0 && /^[)\]\}）】，。.,;:!?]+$/.test(p)) {
        pieces[pieces.length - 1] += p;
      } else {
        pieces.push(p);
      }
    }
    for (const piece of pieces) {
      const pw = measureTextPx(piece, fontSize);
      if (cur && curW + pw > maxTextWidth) {
        const trimmedCur = cur.trim();
        if (trimmedCur) out.push(trimmedCur);
        const trimmedPiece = piece.trimStart();
        cur = trimmedPiece;
        curW = measureTextPx(cur, fontSize);
        // 超长无空格单词硬切（仅剩余 >= 3 字符时切分，避免末行落单字）
        while (curW > maxTextWidth && cur.length > 6) {
          let splitAt = cur.length - 3;
          while (splitAt > 4 && measureTextPx(cur.slice(0, splitAt), fontSize) > maxTextWidth) {
            splitAt--;
          }
          if (cur.length - splitAt < 3) break;
          out.push(cur.slice(0, splitAt));
          cur = cur.slice(splitAt);
          curW = measureTextPx(cur, fontSize);
        }
      } else {
        cur += piece;
        curW += pw;
      }
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out.length > 0 ? out : [""];
}

function stripInlineComment(line) {
  let inQuote = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === "\\" && i + 1 < line.length) {
        i++;
        continue;
      }
      if (ch === inQuote) inQuote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
    } else if (ch === "%" && line[i + 1] === "%") {
      return line.slice(0, i);
    }
  }
  return line;
}

function unquote(s) {
  const t = String(s ?? "").trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
  }
  return t;
}

function parseSubgraphHeader(rest, fallbackIdx) {
  const trimmed = rest.trim();
  if (!trimmed) {
    return { id: `subgraph_${fallbackIdx}`, title: `Group ${fallbackIdx}` };
  }
  const bracketMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\s*\[([\s\S]+)\]$/);
  if (bracketMatch) {
    return { id: bracketMatch[1], title: unquote(bracketMatch[2]) };
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    const title = unquote(trimmed);
    return { id: `subgraph_${fallbackIdx}`, title };
  }
  const spaceIdx = trimmed.indexOf(" ");
  if (spaceIdx > 0) {
    return {
      id: trimmed.slice(0, spaceIdx).trim(),
      title: unquote(trimmed.slice(spaceIdx + 1).trim()),
    };
  }
  return { id: trimmed, title: trimmed };
}

/**
 * 解析单个节点声明（如 `A["Label"]`、`B(["Pill"])`、`C{Cond}` 或裸 `ID`）。
 */
function parseNodeToken(rawToken) {
  const trimmed = String(rawToken ?? "").trim();
  if (!trimmed) return null;

  // 忽略节点尾部可选的 `:::className`
  const noClass = trimmed.replace(/:::[A-Za-z0-9_-]+$/, "").trim();
  const idMatch = noClass.match(/^([A-Za-z0-9_.-]+)/);
  if (!idMatch) return null;

  const id = idMatch[1];
  const rest = noClass.slice(id.length).trim();
  if (!rest) {
    return { id, label: null, shape: null };
  }

  const shapes = [
    ["([", "])", "stadium"],
    ["((", "))", "circle"],
    ["[(", ")]", "cylinder"],
    ["[[", "]]", "rect"],
    ["[", "]", "rect"],
    ["(", ")", "round"],
    ["{", "}", "diamond"],
  ];
  for (const [open, close, shape] of shapes) {
    if (rest.startsWith(open) && rest.endsWith(close) && rest.length >= open.length + close.length) {
      const inner = rest.slice(open.length, rest.length - close.length);
      return { id, label: unquote(inner), shape };
    }
  }
  return { id, label: null, shape: null };
}

/**
 * 引号与括号感知语句切分器：在顶层识别 Mermaid 边运算符，彻底避免误切节点标签内的 `->` 或 `|`。
 */
function splitStatementParts(line) {
  const parts = [];
  const len = line.length;
  let i = 0;
  let bufStart = 0;
  let inQuote = "";
  let depthSquare = 0;
  let depthParen = 0;
  let depthBrace = 0;

  const matchEdgeAt = (pos) => {
    const slice = line.slice(pos);
    // 1. 虚线带标签 `-. label .->`
    let m = slice.match(/^-\.\s+([^.\n]+?)\s+\.->/);
    if (m) return { len: m[0].length, style: "dashed", arrow: true, label: unquote(m[1]) };
    // 2. 粗线带标签 `== label ==>`
    m = slice.match(/^==\s+([^=\n]+?)\s+==>/);
    if (m) return { len: m[0].length, style: "thick", arrow: true, label: unquote(m[1]) };
    // 3. 实线带标签 `-- label -->`
    m = slice.match(/^--\s+([^-\n>]+?)\s+-->/);
    if (m) return { len: m[0].length, style: "solid", arrow: true, label: unquote(m[1]) };
    // 4. 标准运算符（支持可选紧随 `|label|`）
    m = slice.match(/^(-+\.->|-+\.-|={2,}>|-{2,}>|-{3,})(?:\s*\|([^|]*)\|)?/);
    if (m) {
      const op = m[1];
      const style = op.includes(".") ? "dashed" : op.includes("=") ? "thick" : "solid";
      const arrow = op.endsWith(">");
      return { len: m[0].length, style, arrow, label: m[2] ? unquote(m[2]) : "" };
    }
    return null;
  };

  while (i < len) {
    const ch = line[i];
    if (inQuote) {
      if (ch === "\\" && i + 1 < len) {
        i += 2;
        continue;
      }
      if (ch === inQuote) inQuote = "";
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      i++;
      continue;
    }
    if (ch === "[") {
      depthSquare++;
      i++;
      continue;
    }
    if (ch === "]" && depthSquare > 0) {
      depthSquare--;
      i++;
      continue;
    }
    if (ch === "(") {
      depthParen++;
      i++;
      continue;
    }
    if (ch === ")" && depthParen > 0) {
      depthParen--;
      i++;
      continue;
    }
    if (ch === "{") {
      depthBrace++;
      i++;
      continue;
    }
    if (ch === "}" && depthBrace > 0) {
      depthBrace--;
      i++;
      continue;
    }

    if (depthSquare === 0 && depthParen === 0 && depthBrace === 0 && (ch === "-" || ch === "=")) {
      const edge = matchEdgeAt(i);
      if (edge) {
        const left = line.slice(bufStart, i).trim();
        if (left) parts.push({ kind: "nodes", raw: left });
        parts.push({ kind: "edge", ...edge });
        i += edge.len;
        bufStart = i;
        continue;
      }
    }
    i++;
  }

  const tail = line.slice(bufStart).trim();
  if (tail) parts.push({ kind: "nodes", raw: tail });
  return parts;
}

/**
 * 切分以 `&` 连接的并行节点组（忽略引号与括号内的 `&`）。
 */
function splitParallelNodes(rawGroup) {
  const out = [];
  let inQuote = "";
  let depth = 0;
  let start = 0;
  for (let i = 0; i < rawGroup.length; i++) {
    const ch = rawGroup[i];
    if (inQuote) {
      if (ch === "\\" && i + 1 < rawGroup.length) i++;
      else if (ch === inQuote) inQuote = "";
      continue;
    }
    if (ch === '"' || ch === "'") inQuote = ch;
    else if (ch === "[" || ch === "(" || ch === "{") depth++;
    else if ((ch === "]" || ch === ")" || ch === "}") && depth > 0) depth--;
    else if (ch === "&" && depth === 0) {
      const seg = rawGroup.slice(start, i).trim();
      if (seg) out.push(seg);
      start = i + 1;
    }
  }
  const rest = rawGroup.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/**
 * 解析 Mermaid `flowchart` / `graph` 源码为节点、子图与边集合。
 */
function parseMermaidFlowchart(source) {
  const rawLines = String(source ?? "").replace(/\r\n?/g, "\n").split("\n");
  let direction = null;
  let startIdx = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const cleaned = stripInlineComment(rawLines[i]).trim();
    if (!cleaned) continue;
    const hm = cleaned.match(HEADER_RE);
    if (!hm) return null;
    direction = hm[2].toUpperCase();
    startIdx = i + 1;
    break;
  }
  if (!direction) return null;

  const isHorizontal = direction === "LR" || direction === "RL";
  const isReversed = direction === "RL" || direction === "BT";

  const nodes = new Map();
  const subgraphs = new Map();
  const subgraphOrder = [];
  const edges = [];
  const stack = [];
  let subgraphSeq = 0;

  const ensureNode = (parsed, parentSubId) => {
    if (!parsed || !parsed.id) return null;
    // 若边引用了已声明的 subgraph ID（如 `Agent --> PIV2`），绝不覆写为普通节点
    if (subgraphs.has(parsed.id) && parsed.label === null) {
      return parsed.id;
    }
    let existing = nodes.get(parsed.id);
    if (!existing) {
      existing = {
        id: parsed.id,
        label: parsed.label ?? parsed.id,
        shape: parsed.shape || "rect",
        parent: parentSubId || null,
        order: nodes.size,
      };
      nodes.set(parsed.id, existing);
    } else {
      if (parsed.label !== null) existing.label = parsed.label;
      if (parsed.shape !== null) existing.shape = parsed.shape;
      if (!existing.parent && parentSubId) existing.parent = parentSubId;
    }
    return parsed.id;
  };

  for (let i = startIdx; i < rawLines.length; i++) {
    const cleaned = stripInlineComment(rawLines[i]).trim();
    if (!cleaned) continue;
    if (IGNORED_DIRECTIVE_RE.test(cleaned)) continue;

    if (/^end$/i.test(cleaned)) {
      if (stack.length > 0) stack.pop();
      continue;
    }

    const subMatch = cleaned.match(SUBGRAPH_START_RE);
    if (subMatch) {
      subgraphSeq++;
      const parsedSub = parseSubgraphHeader(subMatch[1], subgraphSeq);
      const parentId = stack.length > 0 ? stack[stack.length - 1] : null;
      if (!subgraphs.has(parsedSub.id)) {
        subgraphs.set(parsedSub.id, {
          id: parsedSub.id,
          title: parsedSub.title,
          parent: parentId,
          order: subgraphOrder.length,
        });
        subgraphOrder.push(parsedSub.id);
      }
      stack.push(parsedSub.id);
      continue;
    }

    const curSubId = stack.length > 0 ? stack[stack.length - 1] : null;
    const parts = splitStatementParts(cleaned);
    if (parts.length === 0) continue;

    if (parts.length === 1 && parts[0].kind === "nodes") {
      for (const piece of splitParallelNodes(parts[0].raw)) {
        ensureNode(parseNodeToken(piece), curSubId);
      }
      continue;
    }

    let prevIds = [];
    let pendingEdge = null;
    for (const part of parts) {
      if (part.kind === "nodes") {
        const curIds = splitParallelNodes(part.raw)
          .map((piece) => ensureNode(parseNodeToken(piece), curSubId))
          .filter(Boolean);
        if (pendingEdge && prevIds.length > 0 && curIds.length > 0) {
          for (const fromId of prevIds) {
            for (const toId of curIds) {
              edges.push({
                from: fromId,
                to: toId,
                style: pendingEdge.style,
                arrow: pendingEdge.arrow,
                label: pendingEdge.label,
              });
            }
          }
        }
        prevIds = curIds;
        pendingEdge = null;
      } else if (part.kind === "edge") {
        pendingEdge = part;
      }
    }
  }

  // 移除纯占位且被声明为子图 ID 的误建节点（防止先出现边再声明子图）
  for (const subId of subgraphs.keys()) {
    if (nodes.has(subId)) nodes.delete(subId);
  }

  if (nodes.size === 0 && subgraphs.size === 0) return null;
  return { direction, isHorizontal, isReversed, nodes, subgraphs, edges };
}

/**
 * 分层 DAG 排布器（支持多连通分量、DFS 破环、重心交叉减少与纵/横双方向）。
 * items: [{ id, w, h, order }]
 * links: [{ from, to }]
 * 返回：{ width, height, positions: Map<id, { x, y, w, h, rank }> }
 */
function layoutLayeredItems(items, links, { isHorizontal, isReversed }) {
  if (items.length === 0) {
    return { width: 0, height: 0, positions: new Map() };
  }

  const itemById = new Map(items.map((it) => [it.id, it]));
  const adj = new Map(items.map((it) => [it.id, []]));
  const undir = new Map(items.map((it) => [it.id, new Set()]));
  const uniqueLinks = [];
  const seenEdge = new Set();

  for (const lk of links) {
    if (!itemById.has(lk.from) || !itemById.has(lk.to) || lk.from === lk.to) continue;
    const key = `${lk.from}\0${lk.to}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);
    uniqueLinks.push(lk);
    adj.get(lk.from).push(lk.to);
    undir.get(lk.from).add(lk.to);
    undir.get(lk.to).add(lk.from);
  }

  // 按无向连通分量分组，保持声明顺序
  const visitedComp = new Set();
  const components = [];
  for (const it of items) {
    if (visitedComp.has(it.id)) continue;
    const comp = [];
    const q = [it.id];
    visitedComp.add(it.id);
    while (q.length > 0) {
      const u = q.shift();
      comp.push(itemById.get(u));
      for (const v of undir.get(u)) {
        if (!visitedComp.has(v)) {
          visitedComp.add(v);
          q.push(v);
        }
      }
    }
    comp.sort((a, b) => a.order - b.order);
    components.push(comp);
  }

  const rankGap = isHorizontal ? RANK_GAP_LR : RANK_GAP_TD;
  const crossGap = isHorizontal ? CROSS_GAP_LR : CROSS_GAP_TD;
  const positions = new Map();
  let crossCursor = 0;
  let totalMainSpan = 0;

  for (const comp of components) {
    const compIds = new Set(comp.map((c) => c.id));
    // 1. DFS 识别回边并构建无环邻接表，避免环路卡死层级计算
    const color = new Map();
    const dagOut = new Map(comp.map((c) => [c.id, []]));
    const dagIn = new Map(comp.map((c) => [c.id, []]));

    const dfs = (u) => {
      color.set(u, 1);
      for (const v of adj.get(u) || []) {
        if (!compIds.has(v)) continue;
        const st = color.get(v) || 0;
        if (st === 1) continue; // 回边跳过，保持无环
        dagOut.get(u).push(v);
        dagIn.get(v).push(u);
        if (st === 0) dfs(v);
      }
      color.set(u, 2);
    };
    for (const c of comp) {
      if (!color.has(c.id)) dfs(c.id);
    }

    // 2. Kahn 拓扑排序 + 最长路径分层
    const inDeg = new Map(comp.map((c) => [c.id, dagIn.get(c.id).length]));
    const rank = new Map(comp.map((c) => [c.id, 0]));
    const queue = comp.filter((c) => inDeg.get(c.id) === 0).map((c) => c.id);
    const topo = [];
    while (queue.length > 0) {
      const u = queue.shift();
      topo.push(u);
      for (const v of dagOut.get(u)) {
        const nextRank = rank.get(u) + 1;
        if (nextRank > rank.get(v)) rank.set(v, nextRank);
        inDeg.set(v, inDeg.get(v) - 1);
        if (inDeg.get(v) === 0) queue.push(v);
      }
    }
    for (const c of comp) {
      if (!topo.includes(c.id)) topo.push(c.id);
    }

    const maxRank = Math.max(0, ...[...rank.values()]);
    if (isReversed) {
      for (const [id, r] of rank.entries()) rank.set(id, maxRank - r);
    }

    const layers = Array.from({ length: maxRank + 1 }, () => []);
    for (const c of comp) {
      layers[rank.get(c.id)].push(c);
    }
    for (const layer of layers) {
      layer.sort((a, b) => a.order - b.order);
    }

    // 3. 两轮重心排序（前向 + 后向）减少连线交叉
    const orderIndex = new Map();
    const refreshOrderIndex = () => {
      for (const layer of layers) {
        layer.forEach((it, idx) => orderIndex.set(it.id, idx));
      }
    };
    refreshOrderIndex();

    for (let pass = 0; pass < 2; pass++) {
      for (let r = 1; r < layers.length; r++) {
        layers[r].sort((a, b) => {
          const pa = dagIn.get(a.id);
          const pb = dagIn.get(b.id);
          const ba = pa.length > 0 ? pa.reduce((s, p) => s + (orderIndex.get(p) ?? 0), 0) / pa.length : orderIndex.get(a.id);
          const bb = pb.length > 0 ? pb.reduce((s, p) => s + (orderIndex.get(p) ?? 0), 0) / pb.length : orderIndex.get(b.id);
          return ba - bb || a.order - b.order;
        });
        refreshOrderIndex();
      }
      for (let r = layers.length - 2; r >= 0; r--) {
        layers[r].sort((a, b) => {
          const ca = dagOut.get(a.id);
          const cb = dagOut.get(b.id);
          const ba = ca.length > 0 ? ca.reduce((s, p) => s + (orderIndex.get(p) ?? 0), 0) / ca.length : orderIndex.get(a.id);
          const bb = cb.length > 0 ? cb.reduce((s, p) => s + (orderIndex.get(p) ?? 0), 0) / cb.length : orderIndex.get(b.id);
          return ba - bb || a.order - b.order;
        });
        refreshOrderIndex();
      }
    }

    // 4. 计算各层主轴深度、按边标签宽度动态扩展相邻层间距，以及交叉轴居中坐标
    const layerMainSizes = layers.map((layer) =>
      Math.max(...layer.map((it) => (isHorizontal ? it.w : it.h))),
    );
    const layerCrossSizes = layers.map(
      (layer) =>
        layer.reduce((sum, it) => sum + (isHorizontal ? it.h : it.w), 0) +
        Math.max(0, layer.length - 1) * crossGap,
    );
    const compCrossSpan = Math.max(0, ...layerCrossSizes);

    const gapAfterRank = Array.from({ length: Math.max(0, layers.length - 1) }, () => rankGap);
    for (const lk of uniqueLinks) {
      if (!lk.labelSize || !compIds.has(lk.from) || !compIds.has(lk.to)) continue;
      const rFrom = rank.get(lk.from);
      const rTo = rank.get(lk.to);
      if (Math.abs(rTo - rFrom) === 1) {
        const idx = Math.min(rFrom, rTo);
        const needed = isHorizontal ? lk.labelSize.w + 28 : lk.labelSize.h + 24;
        if (needed > gapAfterRank[idx]) gapAfterRank[idx] = needed;
      }
    }
    const compMainSpan =
      layerMainSizes.reduce((sum, s) => sum + s, 0) +
      gapAfterRank.reduce((sum, g) => sum + g, 0);

    let mainOffset = 0;
    for (let r = 0; r < layers.length; r++) {
      const layer = layers[r];
      const mainSize = layerMainSizes[r];
      let localCross = crossCursor + (compCrossSpan - layerCrossSizes[r]) / 2;

      for (const it of layer) {
        if (isHorizontal) {
          const x = mainOffset + (mainSize - it.w) / 2;
          const y = localCross;
          positions.set(it.id, { x, y, w: it.w, h: it.h, rank: r });
          localCross += it.h + crossGap;
        } else {
          const x = localCross;
          const y = mainOffset + (mainSize - it.h) / 2;
          positions.set(it.id, { x, y, w: it.w, h: it.h, rank: r });
          localCross += it.w + crossGap;
        }
      }
      mainOffset += mainSize + (gapAfterRank[r] || 0);
    }

    totalMainSpan = Math.max(totalMainSpan, compMainSpan);
    crossCursor += compCrossSpan + COMPONENT_GAP;
  }

  const totalCrossSpan = Math.max(0, crossCursor - COMPONENT_GAP);
  return {
    width: isHorizontal ? totalMainSpan : totalCrossSpan,
    height: isHorizontal ? totalCrossSpan : totalMainSpan,
    positions,
  };
}

/**
 * 构建期将 Mermaid `flowchart`/`graph` 静态渲染为自适应双主题内联 SVG HTML。
 * 不支持的图表语法自动返回 `null`，供上层安全回退为代码块。
 */
export function renderMermaidSvg(code, { diagramId = "mmd-1", ariaLabel = "Architecture diagram" } = {}) {
  const parsed = parseMermaidFlowchart(code);
  if (!parsed) return null;

  const { isHorizontal, isReversed, nodes, subgraphs, edges } = parsed;
  const maxNodeW = isHorizontal ? NODE_MAX_W_LR : NODE_MAX_W_TD;

  // 1. 预计算每个节点的换行文本与盒尺寸
  const nodeMetrics = new Map();
  for (const node of nodes.values()) {
    const lines = wrapLabelLines(node.label, maxNodeW - NODE_PAD_X * 2, NODE_FONT_SIZE);
    const maxLineW = Math.max(...lines.map((ln) => measureTextPx(ln, NODE_FONT_SIZE)), 0);
    const w = Math.max(NODE_MIN_W, Math.ceil(maxLineW + NODE_PAD_X * 2));
    const h = Math.max(44, lines.length * NODE_LINE_HEIGHT + NODE_PAD_Y * 2);
    nodeMetrics.set(node.id, { lines, w, h });
  }

  // 统计全局入度，用于为起始入口节点赋予柔和强调色
  const globalInDegree = new Map([...nodes.keys()].map((id) => [id, 0]));
  for (const e of edges) {
    if (globalInDegree.has(e.to)) {
      globalInDegree.set(e.to, globalInDegree.get(e.to) + 1);
    }
  }

  // 映射任意节点/子图到其直属子图链，用于递归复合集群排布
  const getParent = (id) => {
    if (nodes.has(id)) return nodes.get(id).parent;
    if (subgraphs.has(id)) return subgraphs.get(id).parent;
    return null;
  };

  const ancestorInScope = (id, scopeParent) => {
    let cur = id;
    let guard = 0;
    while (cur && guard < 32) {
      const p = getParent(cur);
      if (p === scopeParent) return cur;
      cur = p;
      guard++;
    }
    return null;
  };

  const subLayouts = new Map();

  const edgeLabelMetrics = edges.map((e) => {
    if (!e.label) return null;
    const lines = wrapLabelLines(e.label, EDGE_LABEL_MAX_W, EDGE_LABEL_FONT_SIZE);
    const maxLineW = Math.max(...lines.map((ln) => measureTextPx(ln, EDGE_LABEL_FONT_SIZE)), 0);
    const w = Math.ceil(maxLineW + 14);
    const h = lines.length * EDGE_LABEL_LINE_HEIGHT + 6;
    return { lines, w, h };
  });

  // 2. 递归自底向上排布每个子图与根图（保证子图边界紧凑、零重叠）
  const layoutScope = (scopeParent) => {
    const items = [];
    for (const sub of subgraphs.values()) {
      if (sub.parent !== scopeParent) continue;
      const inner = layoutScope(sub.id);
      const titleW = Math.ceil(measureTextPx(sub.title, 12) + SUBGRAPH_PAD_X * 2 + 12);
      const w = Math.max(titleW, inner.width + SUBGRAPH_PAD_X * 2, 160);
      const h = Math.max(SUBGRAPH_PAD_TOP + SUBGRAPH_PAD_BOTTOM + 44, inner.height + SUBGRAPH_PAD_TOP + SUBGRAPH_PAD_BOTTOM);
      subLayouts.set(sub.id, { inner, w, h });
      items.push({ id: sub.id, w, h, order: sub.order + 0.5, isSubgraph: true });
    }
    for (const node of nodes.values()) {
      if (node.parent !== scopeParent) continue;
      const m = nodeMetrics.get(node.id);
      items.push({ id: node.id, w: m.w, h: m.h, order: node.order, isSubgraph: false });
    }
    items.sort((a, b) => a.order - b.order);

    const scopeLinks = [];
    edges.forEach((e, idx) => {
      const fromRep = ancestorInScope(e.from, scopeParent);
      const toRep = ancestorInScope(e.to, scopeParent);
      if (fromRep && toRep && fromRep !== toRep) {
        scopeLinks.push({ from: fromRep, to: toRep, labelSize: edgeLabelMetrics[idx] });
      }
    });

    return layoutLayeredItems(items, scopeLinks, { isHorizontal, isReversed });
  };

  const rootLayout = layoutScope(null);
  const globalBoxes = new Map();

  const flattenBoxes = (layout, offsetX, offsetY) => {
    for (const [id, pos] of layout.positions.entries()) {
      const gx = Math.round(offsetX + pos.x);
      const gy = Math.round(offsetY + pos.y);
      globalBoxes.set(id, { x: gx, y: gy, w: pos.w, h: pos.h, isSubgraph: subgraphs.has(id) });
      if (subLayouts.has(id)) {
        const sub = subLayouts.get(id);
        const innerOffsetX = gx + Math.max(SUBGRAPH_PAD_X, (pos.w - sub.inner.width) / 2);
        const innerOffsetY = gy + SUBGRAPH_PAD_TOP;
        flattenBoxes(sub.inner, innerOffsetX, innerOffsetY);
      }
    }
  };
  flattenBoxes(rootLayout, CANVAS_PAD, CANVAS_PAD);

  const svgWidth = Math.max(240, Math.ceil(rootLayout.width + CANVAS_PAD * 2));
  const svgHeight = Math.max(120, Math.ceil(rootLayout.height + CANVAS_PAD * 2));
  const safeMarkerId = `pm-mmd-arrow-${String(diagramId).replace(/[^a-zA-Z0-9_-]/g, "")}`;

  // 3. 计算端口分配与平滑贝塞尔边路径，避免多条连线叠在同一点与标签互相遮挡
  const outCount = new Map();
  const inCount = new Map();
  for (const e of edges) {
    outCount.set(e.from, (outCount.get(e.from) || 0) + 1);
    inCount.set(e.to, (inCount.get(e.to) || 0) + 1);
  }
  const outCursor = new Map();
  const inCursor = new Map();
  const placedLabelRects = [];

  const allNodeBoxes = [...nodes.keys()]
    .map((id) => globalBoxes.get(id))
    .filter(Boolean);

  const edgePathsSvg = [];
  const edgeLabelsSvg = [];

  for (let edgeIdx = 0; edgeIdx < edges.length; edgeIdx++) {
    const e = edges[edgeIdx];
    const src = globalBoxes.get(e.from);
    const dst = globalBoxes.get(e.to);
    if (!src || !dst) continue;

    const oi = outCursor.get(e.from) || 0;
    outCursor.set(e.from, oi + 1);
    const ii = inCursor.get(e.to) || 0;
    inCursor.set(e.to, ii + 1);
    const oTotal = outCount.get(e.from) || 1;
    const iTotal = inCount.get(e.to) || 1;

    const oFrac = oTotal === 1 ? 0.5 : 0.25 + (0.5 * oi) / (oTotal - 1);
    const iFrac = iTotal === 1 ? 0.5 : 0.25 + (0.5 * ii) / (iTotal - 1);

    const srcCx = src.x + src.w / 2;
    const srcCy = src.y + src.h / 2;
    const dstCx = dst.x + dst.w / 2;
    const dstCy = dst.y + dst.h / 2;
    const dx = dstCx - srcCx;
    const dy = dstCy - srcCy;

    let x1;
    let y1;
    let x2;
    let y2;
    let c1x;
    let c1y;
    let c2x;
    let c2y;

    const preferHorizontal = isHorizontal
      ? Math.abs(dx) >= Math.abs(dy) * 0.45
      : Math.abs(dx) > Math.abs(dy) * 1.45;

    if (preferHorizontal) {
      const goRight = dx >= 0;
      x1 = goRight ? src.x + src.w : src.x;
      y1 = src.y + src.h * oFrac;
      x2 = goRight ? dst.x : dst.x + dst.w;
      y2 = dst.y + dst.h * iFrac;
      const pull = Math.max(28, Math.min(96, Math.abs(x2 - x1) * 0.45));
      c1x = goRight ? x1 + pull : x1 - pull;
      c1y = y1;
      c2x = goRight ? x2 - pull : x2 + pull;
      c2y = y2;
    } else {
      const goDown = dy >= 0;
      x1 = src.x + src.w * oFrac;
      y1 = goDown ? src.y + src.h : src.y;
      x2 = dst.x + dst.w * iFrac;
      y2 = goDown ? dst.y : dst.y + dst.h;
      const pull = Math.max(24, Math.min(84, Math.abs(y2 - y1) * 0.45));
      c1x = x1;
      c1y = goDown ? y1 + pull : y1 - pull;
      c2x = x2;
      c2y = goDown ? y2 - pull : y2 + pull;

      // 跨多层长纵边若直穿中间节点，向较空一侧平滑外弧绕行，避免穿框
      const minY = Math.min(y1, y2) + 8;
      const maxY = Math.max(y1, y2) - 8;
      const blockers = allNodeBoxes.filter((nb) => {
        if (nb === src || nb === dst) return false;
        if (nb.y + nb.h <= minY || nb.y >= maxY) return false;
        const midX = (x1 + x2) / 2;
        return midX >= nb.x - 10 && midX <= nb.x + nb.w + 10;
      });
      if (blockers.length > 0) {
        const minBlockerX = Math.min(...blockers.map((b) => b.x));
        const maxBlockerRight = Math.max(...blockers.map((b) => b.x + b.w));
        const leftClear = Math.max(12, minBlockerX - 24);
        const rightClear = Math.min(svgWidth - 12, maxBlockerRight + 24);
        const midX = (x1 + x2) / 2;
        const arcX = Math.abs(midX - leftClear) <= Math.abs(rightClear - midX) ? leftClear : rightClear;
        c1x = arcX;
        c2x = arcX;
      }
    }

    const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    const edgeClasses = ["mermaid-svg__edge"];
    if (e.style === "dashed") edgeClasses.push("mermaid-svg__edge--dashed");
    else if (e.style === "thick") edgeClasses.push("mermaid-svg__edge--thick");

    const markerAttr = e.arrow ? ` marker-end="url(#${safeMarkerId})"` : "";
    edgePathsSvg.push(`<path class="${edgeClasses.join(" ")}" d="${d}" fill="none"${markerAttr}/>`);

    const lm = edgeLabelMetrics[edgeIdx];
    if (e.label && lm) {
      const lw = lm.w;
      const lh = lm.h;
      const evalBezier = (t) => {
        const mt = 1 - t;
        return {
          x: mt * mt * mt * x1 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x2,
          y: mt * mt * mt * y1 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y2,
        };
      };
      const hitsObstacle = (cx, cy) => {
        const x0 = cx - lw / 2;
        const y0 = cy - lh / 2;
        for (const r of placedLabelRects) {
          if (Math.abs(cx - r.cx) < (lw + r.w) / 2 + 4 && Math.abs(cy - r.cy) < (lh + r.h) / 2 + 4) {
            return true;
          }
        }
        for (const nb of allNodeBoxes) {
          if (x0 < nb.x + nb.w + 2 && x0 + lw > nb.x - 2 && y0 < nb.y + nb.h + 2 && y0 + lh > nb.y - 2) {
            return true;
          }
        }
        return false;
      };

      // 优先沿曲线中点尝试，再微调位置以避开所有节点框与已放边标签
      const basePt = evalBezier(0.5);
      const candidates = [
        basePt,
        evalBezier(0.42),
        evalBezier(0.58),
        { x: basePt.x, y: basePt.y - lh - 6 },
        { x: basePt.x, y: basePt.y + lh + 6 },
        evalBezier(0.32),
        evalBezier(0.68),
      ];
      let chosen = basePt;
      for (const pt of candidates) {
        const cx = Math.max(lw / 2 + 6, Math.min(svgWidth - lw / 2 - 6, pt.x));
        const cy = Math.max(lh / 2 + 6, Math.min(svgHeight - lh / 2 - 6, pt.y));
        if (!hitsObstacle(cx, cy)) {
          chosen = { x: cx, y: cy };
          break;
        }
      }
      const mx = Math.max(lw / 2 + 6, Math.min(svgWidth - lw / 2 - 6, chosen.x));
      const my = Math.max(lh / 2 + 6, Math.min(svgHeight - lh / 2 - 6, chosen.y));
      placedLabelRects.push({ cx: mx, cy: my, w: lw, h: lh });

      const textStartY = my - ((lm.lines.length - 1) * EDGE_LABEL_LINE_HEIGHT) / 2 + 4;
      const tspans = lm.lines
        .map(
          (ln, li) =>
            `<tspan x="${mx.toFixed(1)}" y="${(textStartY + li * EDGE_LABEL_LINE_HEIGHT).toFixed(1)}">${escapeXml(ln)}</tspan>`,
        )
        .join("");

      edgeLabelsSvg.push(
        `<g><rect class="mermaid-svg__edge-bg" x="${(mx - lw / 2).toFixed(1)}" y="${(my - lh / 2).toFixed(1)}" width="${lw}" height="${lh}" rx="6"/><text class="mermaid-svg__edge-label" text-anchor="middle">${tspans}</text></g>`,
      );
    }
  }

  // 4. 渲染子图（按嵌套深度升序，外层先画、内层后画）
  const subgraphDepth = (id) => {
    let d = 0;
    let cur = subgraphs.get(id)?.parent;
    while (cur && d < 16) {
      d++;
      cur = subgraphs.get(cur)?.parent;
    }
    return d;
  };
  const subgraphsSvg = [...subgraphs.values()]
    .sort((a, b) => subgraphDepth(a.id) - subgraphDepth(b.id) || a.order - b.order)
    .map((sub) => {
      const box = globalBoxes.get(sub.id);
      if (!box) return "";
      return `<g><rect class="mermaid-svg__subgraph-box" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="12"/><text class="mermaid-svg__subgraph-title" x="${box.x + 14}" y="${box.y + 24}">${escapeXml(sub.title)}</text></g>`;
    })
    .join("");

  // 5. 渲染节点（入口节点轻度强调，其余节点走语义卡片表面）
  const nodesSvg = [...nodes.values()]
    .map((node) => {
      const box = globalBoxes.get(node.id);
      const m = nodeMetrics.get(node.id);
      if (!box || !m) return "";
      const isEntry = globalInDegree.get(node.id) === 0 && edges.length > 0;
      const cls = isEntry ? "mermaid-svg__node mermaid-svg__node--entry" : "mermaid-svg__node";
      const rx = node.shape === "stadium" || node.shape === "circle" ? Math.round(box.h / 2) : node.shape === "round" ? 14 : 10;

      let shapeEl = `<rect class="mermaid-svg__node-box" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="${rx}"/>`;
      if (node.shape === "diamond") {
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        shapeEl = `<polygon class="mermaid-svg__node-box" points="${cx},${box.y} ${box.x + box.w},${cy} ${cx},${box.y + box.h} ${box.x},${cy}"/>`;
      }

      const cx = box.x + box.w / 2;
      const textBlockH = m.lines.length * NODE_LINE_HEIGHT;
      const firstLineY = box.y + (box.h - textBlockH) / 2 + NODE_FONT_SIZE;
      const tspans = m.lines
        .map(
          (ln, idx) =>
            `<tspan x="${cx.toFixed(1)}" y="${(firstLineY + idx * NODE_LINE_HEIGHT).toFixed(1)}">${escapeXml(ln)}</tspan>`,
        )
        .join("");
      return `<g class="${cls}">${shapeEl}<text class="mermaid-svg__node-label" text-anchor="middle">${tspans}</text></g>`;
    })
    .join("");

  // 汇总可读文本供全文搜索索引使用
  const plainParts = [];
  for (const sub of subgraphs.values()) plainParts.push(sub.title);
  for (const node of nodes.values()) plainParts.push(node.label);
  for (const e of edges) {
    if (e.label) plainParts.push(e.label);
  }
  const plainText = plainParts.join(" ").replace(/\s+/g, " ").trim();

  const svgHtml = `<figure class="mermaid-diagram"><div class="mermaid-diagram__scroll"><svg class="mermaid-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}" width="${svgWidth}" height="${svgHeight}" role="img" aria-label="${escapeXml(ariaLabel)}"><defs><marker id="${safeMarkerId}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="mermaid-svg__arrow" d="M 1 1.5 L 9 5 L 1 8.5 z"/></marker></defs><g>${subgraphsSvg}</g><g>${edgePathsSvg.join("")}</g><g>${nodesSvg}</g><g>${edgeLabelsSvg.join("")}</g></svg></div></figure>\n`;

  return { svgHtml, plainText };
}
