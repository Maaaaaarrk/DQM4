import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HaveFlag } from "@/components/have-flag";
import { MonsterCard } from "@/components/monster-card";
import { WildcardCard } from "@/components/wildcard-card";
import {
  familyMembers,
  fourParentIds,
  fourPedigree,
  monster,
  parentKey,
  type Family,
  type ParentRef,
  type Rank,
} from "@/lib/monsters";
import { canScoutNow, earliestScout, synthesisFirst, synthesisPair } from "@/lib/team";

export type TreeOrient = "horizontal" | "vertical";

type Size = { w: number; h: number; ax: number; ay: number };
type Metrics = Record<string, Size>;
export type Picks = Record<string, string>;

type NodeKind =
  | { type: "species"; id: string }
  | { type: "family"; tokenId: string; family: Family; rank: Rank }
  | { type: "pair"; left: string; right: string };

type Lineage =
  | { kind: "pair"; parents: [ParentRef, ParentRef] }
  | { kind: "four"; monsterId: number };

type Box = {
  path: string;
  node: NodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
  focus: boolean;
  expandable: boolean;
};

type Wire =
  | {
      type: "root";
      x0: number;
      y0: number;
      railX: number;
      y1a: number;
      y1b: number;
      ax: number;
      ay: number;
      bx: number;
      by: number;
      jx: number;
      jy: number;
    }
  | {
      type: "tee";
      ax: number;
      ay: number;
      bx: number;
      by: number;
      cx: number;
      cy: number;
      jx: number;
      jy: number;
    };

const FALLBACK: Size = { w: 260, h: 84, ax: 42, ay: 42 };
const MIN_LINE = 24;
const CARD_GAP = 12;
const ROW_GAP = 28;
const SUBTREE_GAP = 32;
const V_STACK = 32;
const H_GAP = 32;
const PAD = 28;
const NODE_R = 6;

function childPath(parentPath: string, slot: "0" | "1" | "up" | "dn", key: string) {
  return `${parentPath}/${slot}:${key}`;
}

function fromRef(ref: ParentRef): NodeKind {
  if (ref.type === "species") return { type: "species", id: ref.id };
  return {
    type: "family",
    tokenId: ref.tokenId,
    family: ref.family,
    rank: ref.rank,
  };
}

function speciesId(node: NodeKind, path: string, picks: Picks): string | null {
  if (node.type === "species") return node.id;
  return picks[path] || null;
}

function sz(path: string, metrics: Metrics): Size {
  return metrics[path] ?? FALLBACK;
}

/** Species pair, the four grandparents, or the family recipe when this tree may show it. */
function lineageOf(id: string, recipes: boolean): Lineage | null {
  const row = monster(id);
  if (row.parents.length === 2) return { kind: "pair", parents: row.parents };
  if (fourParentIds(row.monsterId).length === 4) return { kind: "four", monsterId: row.monsterId };
  if (!recipes) return null;
  const pair = synthesisPair(row);
  return pair.length === 2 ? { kind: "pair", parents: pair } : null;
}

function pairNodes(path: string, monsterId: number): [NodeKind, string, NodeKind, string] | null {
  const ped = fourPedigree(path, monsterId);
  if (!ped) return null;
  return [
    { type: "pair", left: ped.pairs[0].kids[0].id, right: ped.pairs[0].kids[1].id },
    ped.pairs[0].path,
    { type: "pair", left: ped.pairs[1].kids[0].id, right: ped.pairs[1].kids[1].id },
    ped.pairs[1].path,
  ];
}

function rootBranches(rootId: string, line: Lineage): [NodeKind, string, NodeKind, string] | null {
  if (line.kind === "pair") {
    const [a, b] = line.parents;
    return [
      fromRef(a),
      childPath(rootId, "up", parentKey(a)),
      fromRef(b),
      childPath(rootId, "dn", parentKey(b)),
    ];
  }
  return pairNodes(rootId, line.monsterId);
}

function canOpen(
  node: NodeKind,
  path: string,
  picks: Picks,
  ancestors: Set<string>,
  recipes: boolean,
): boolean {
  const id = speciesId(node, path, picks);
  if (!id || ancestors.has(id) || !lineageOf(id, recipes)) return false;
  return true;
}



function directChildren(path: string, boxes: Box[]): Box[] {
  const prefix = `${path}/`;
  return boxes.filter((b) => {
    if (!b.path.startsWith(prefix)) return false;
    return !b.path.slice(prefix.length).includes("/");
  });
}

function overlaps(a: Box, b: Box, gap: number): boolean {
  return !(
    a.x + a.w + gap <= b.x ||
    b.x + b.w + gap <= a.x ||
    a.y + a.h + gap <= b.y ||
    b.y + b.h + gap <= a.y
  );
}

function translate(boxes: Box[], dx: number, dy: number): Box[] {
  return boxes.map((b) => ({ ...b, x: b.x + dx, y: b.y + dy }));
}

function clearFocus(boxes: Box[]) {
  const focus = boxes.find((b) => b.focus);
  if (!focus) return;
  let dx = 0;
  for (const b of boxes) {
    if (b.focus) continue;
    if (!overlaps(b, focus, CARD_GAP)) continue;
    dx = Math.max(dx, focus.x + focus.w + CARD_GAP - b.x);
  }
  if (dx > 0.5) {
    for (const b of boxes) {
      if (!b.focus) b.x += dx;
    }
  }
}

type Packed = {
  boxes: Box[];
  w: number;
  h: number;
  cardX: number;
  cardY: number;
  ax: number;
  ay: number;
};

function bare(card: Box): Packed {
  return {
    boxes: [card],
    w: card.w,
    h: card.h,
    cardX: 0,
    cardY: 0,
    ax: card.ax,
    ay: card.ay,
  };
}

function placeKids(card: Box, L: Packed, R: Packed, dir: "up" | "down"): Packed {
  const rX0 = L.w + SUBTREE_GAP;
  const mid0 = (L.cardX + L.ax + rX0 + R.cardX + R.ax) / 2;
  let childX = mid0 - card.ax;
  let shift = 0;
  if (childX < 0) {
    shift = -childX;
    childX = 0;
  }
  const lX = shift;
  const rX = shift + rX0;
  const mid = (lX + L.cardX + L.ax + rX + R.cardX + R.ax) / 2;
  childX = mid - card.ax;
  const totalW = Math.max(childX + card.w, rX + R.w);

  if (dir === "down") {
    card.x = childX;
    card.y = 0;
    const pY = card.h + ROW_GAP;
    return {
      boxes: [card, ...translate(L.boxes, lX, pY), ...translate(R.boxes, rX, pY)],
      w: totalW,
      h: card.h + ROW_GAP + Math.max(L.h, R.h),
      cardX: childX,
      cardY: 0,
      ax: card.ax,
      ay: card.ay,
    };
  }

  const pH = Math.max(L.h, R.h);
  card.x = childX;
  card.y = pH + ROW_GAP;
  return {
    boxes: [...translate(L.boxes, lX, pH - L.h), ...translate(R.boxes, rX, pH - R.h), card],
    w: totalW,
    h: pH + ROW_GAP + card.h,
    cardX: childX,
    cardY: card.y,
    ax: card.ax,
    ay: card.ay,
  };
}

function layoutSubtree(
  node: NodeKind,
  path: string,
  dir: "up" | "down",
  open: Set<string>,
  metrics: Metrics,
  picks: Picks,
  ancestors: Set<string>,
  owned: ReadonlySet<string>,
  recipes: boolean,
): Packed {
  const self = sz(path, metrics);
  const card: Box = {
    path,
    node,
    x: 0,
    y: 0,
    w: self.w,
    h: self.h,
    ax: self.ax,
    ay: self.ay,
    focus: false,
    expandable: false,
  };

  if (node.type === "pair") {
    if (owned.has(path)) return bare(card);
    const next = new Set(ancestors);
    const L = layoutSubtree(
      { type: "species", id: node.left },
      childPath(path, "0", node.left),
      dir,
      open,
      metrics,
      picks,
      next,
      owned,
      recipes,
    );
    const R = layoutSubtree(
      { type: "species", id: node.right },
      childPath(path, "1", node.right),
      dir,
      open,
      metrics,
      picks,
      next,
      owned,
      recipes,
    );
    return placeKids(card, L, R, dir);
  }

  const id = speciesId(node, path, picks);
  const looping = Boolean(id && ancestors.has(id));
  const expandable = !owned.has(path) && canOpen(node, path, picks, ancestors, recipes);
  card.expandable = expandable;

  if (looping || !open.has(path) || !expandable || !id) return bare(card);

  const lin = lineageOf(id, recipes);
  if (!lin) return bare(card);
  const next = new Set(ancestors);
  next.add(id);
  const args = [dir, open, metrics, picks, next, owned, recipes] as const;
  if (lin.kind === "pair") {
    const [pa, pb] = lin.parents;
    return placeKids(
      card,
      layoutSubtree(fromRef(pa), childPath(path, "0", parentKey(pa)), ...args),
      layoutSubtree(fromRef(pb), childPath(path, "1", parentKey(pb)), ...args),
      dir,
    );
  }
  const pairs = pairNodes(path, lin.monsterId);
  if (!pairs) return bare(card);
  const [left, leftPath, right, rightPath] = pairs;
  return placeKids(
    card,
    layoutSubtree(left, leftPath, ...args),
    layoutSubtree(right, rightPath, ...args),
    dir,
  );
}

function clamp(n: number, lo: number, hi: number) {
  if (hi < lo) return (lo + hi) / 2;
  return Math.max(lo, Math.min(hi, n));
}

function buildWires(rootId: string, boxes: Box[], orient: TreeOrient): Wire[] {
  const wires: Wire[] = [];
  const focus = boxes.find((b) => b.focus);
  if (focus && orient === "horizontal") {
    const kids = directChildren(rootId, boxes).sort((a, b) => a.y - b.y);
    if (kids.length === 2) {
      const [p1, p2] = kids;
      const ax = p1.x + p1.ax;
      const ay = p1.y + p1.ay;
      const bx = p2.x + p2.ax;
      const by = p2.y + p2.ay;
      const x0 = focus.x + focus.w;
      const y0 = focus.y + focus.ay;
      // Keep the rail in the gutter left of the parent cards. Anchoring it on
      // the portrait center draws the join through the cards, so after a
      // collapse it looks like a stub that never reaches the focus.
      const parentsLeft = Math.min(p1.x, p2.x);
      let railX = (x0 + parentsLeft) / 2;
      if (parentsLeft - x0 < 16) railX = x0 + Math.max(0, parentsLeft - x0) / 2;
      else railX = Math.min(Math.max(railX, x0 + 8), parentsLeft - 8);
      wires.push({
        type: "root",
        x0,
        y0,
        railX,
        y1a: ay,
        y1b: by,
        ax,
        ay,
        bx,
        by,
        jx: railX,
        jy: y0,
      });
    }
  }

  for (const b of boxes) {
    if (b.focus && orient === "horizontal") continue;
    const kids = directChildren(b.path, boxes);
    if (kids.length !== 2) continue;
    const [p1, p2] = kids[0].x <= kids[1].x ? kids : [kids[1], kids[0]];
    const ax = p1.x + p1.ax;
    const ay = p1.y + p1.ay;
    const bx = p2.x + p2.ax;
    const by = p2.y + p2.ay;
    const cx = b.x + b.ax;
    const cy = b.y + b.ay;
    const parentMidY = (p1.y + p1.h / 2 + p2.y + p2.h / 2) / 2;
    const parentsAbove = parentMidY < b.y;
    let barY: number;
    if (parentsAbove) {
      const parentBottom = Math.max(p1.y + p1.h, p2.y + p2.h);
      barY = parentBottom + (b.y - parentBottom) / 2;
    } else {
      const parentTop = Math.min(p1.y, p2.y);
      barY = (b.y + b.h + parentTop) / 2;
    }
    const left = Math.min(ax, bx);
    const right = Math.max(ax, bx);
    const jx = clamp(cx, left, right);
    wires.push({
      type: "tee",
      ax,
      ay,
      bx,
      by,
      cx,
      cy,
      jx,
      jy: barY,
    });
  }
  return wires;
}

function layout(
  rootId: string,
  open: Set<string>,
  metrics: Metrics,
  picks: Picks,
  orient: TreeOrient,
  owned: ReadonlySet<string>,
  gateRoot: boolean,
  recipes: boolean,
) {
  const boxes: Box[] = [];
  const rootPath = rootId;
  const focus = sz(rootPath, metrics);
  const rootNode: NodeKind = { type: "species", id: rootId };
  const collapseRoot = gateRoot && !open.has(rootPath);
  const rootLine = owned.has(rootPath) || collapseRoot ? null : lineageOf(rootId, recipes);
  const branches = rootLine ? rootBranches(rootId, rootLine) : null;

  if (!branches) {
    boxes.push({
      path: rootPath,
      node: rootNode,
      x: 0,
      y: 0,
      w: focus.w,
      h: focus.h,
      ax: focus.ax,
      ay: focus.ay,
      focus: true,
      expandable: false,
    });
  } else {
    const [n1, path1, n2, path2] = branches;
    const seen = new Set([rootId]);
    const L = layoutSubtree(
      n1,
      path1,
      orient === "vertical" ? "down" : "up",
      open,
      metrics,
      picks,
      seen,
      owned,
      recipes,
    );
    const R = layoutSubtree(n2, path2, "down", open, metrics, picks, seen, owned, recipes);

    if (orient === "vertical") {
      const rX0 = L.w + SUBTREE_GAP;
      const mid0 = (L.cardX + L.ax + rX0 + R.cardX + R.ax) / 2;
      let childX = mid0 - focus.ax;
      let shift = 0;
      if (childX < 0) {
        shift = -childX;
        childX = 0;
      }
      const lX = shift;
      const rX = shift + rX0;
      const mid = (lX + L.cardX + L.ax + rX + R.cardX + R.ax) / 2;
      childX = mid - focus.ax;
      const pY = focus.h + ROW_GAP;
      boxes.push({
        path: rootPath,
        node: rootNode,
        x: childX,
        y: 0,
        w: focus.w,
        h: focus.h,
        ax: focus.ax,
        ay: focus.ay,
        focus: true,
        expandable: false,
      });
      boxes.push(...translate(L.boxes, lX, pY));
      boxes.push(...translate(R.boxes, rX, pY));
    } else {
      const colX = focus.w + H_GAP;
      const upOX = colX - L.cardX;
      const dnOX = colX - R.cardX;
      const upOY = 0;
      const dnOY = L.h + V_STACK;
      boxes.push(...translate(L.boxes, upOX, upOY));
      boxes.push(...translate(R.boxes, dnOX, dnOY));
      const p1ay = upOY + L.cardY + L.ay;
      const p2ay = dnOY + R.cardY + R.ay;
      boxes.push({
        path: rootPath,
        node: rootNode,
        x: 0,
        y: (p1ay + p2ay) / 2 - focus.ay,
        w: focus.w,
        h: focus.h,
        ax: focus.ax,
        ay: focus.ay,
        focus: true,
        expandable: false,
      });
      clearFocus(boxes);
    }
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    maxX = Math.max(maxX, b.x + b.w);
    minY = Math.min(minY, b.y);
    maxY = Math.max(maxY, b.y + b.h);
  }
  const dx = PAD - minX;
  const dy = PAD - minY;
  for (const b of boxes) {
    b.x += dx;
    b.y += dy;
  }
  const wires = buildWires(rootId, boxes, orient);
  return {
    boxes,
    wires,
    width: maxX - minX + PAD * 2,
    height: maxY - minY + PAD * 2,
  };
}

function expandDeep(
  id: string,
  path: string,
  into: Set<string>,
  ancestors: Set<string> = new Set(),
  picks: Picks = {},
  recipes = false,
) {
  const line = lineageOf(id, recipes);
  if (ancestors.has(id) || !line) return;
  into.add(path);
  const next = new Set(ancestors);
  next.add(id);
  if (line.kind === "four") {
    const ped = fourPedigree(path, line.monsterId);
    if (!ped) return;
    for (const grand of ped.grandparents) expandDeep(grand.id, grand.path, into, next, picks, recipes);
    return;
  }
  const [a, b] = line.parents;
  const pathA = childPath(path, "0", parentKey(a));
  const pathB = childPath(path, "1", parentKey(b));
  const idA = a.type === "species" ? a.id : picks[pathA];
  const idB = b.type === "species" ? b.id : picks[pathB];
  if (idA) expandDeep(idA, pathA, into, next, picks, recipes);
  if (idB) expandDeep(idB, pathB, into, next, picks, recipes);
}

/** Like expandDeep, but stops after `depth` more generations. */
function expandDepth(
  id: string,
  path: string,
  into: Set<string>,
  depth: number,
  ancestors: Set<string>,
  picks: Picks,
  recipes: boolean,
) {
  if (depth <= 0) return;
  const line = lineageOf(id, recipes);
  if (ancestors.has(id) || !line) return;
  into.add(path);
  const next = new Set(ancestors);
  next.add(id);
  if (line.kind === "four") {
    const ped = fourPedigree(path, line.monsterId);
    if (!ped) return;
    for (const grand of ped.grandparents) expandDepth(grand.id, grand.path, into, depth - 1, next, picks, recipes);
    return;
  }
  const [a, b] = line.parents;
  const pathA = childPath(path, "0", parentKey(a));
  const pathB = childPath(path, "1", parentKey(b));
  const idA = a.type === "species" ? a.id : picks[pathA];
  const idB = b.type === "species" ? b.id : picks[pathB];
  if (idA) expandDepth(idA, pathA, into, depth - 1, next, picks, recipes);
  if (idB) expandDepth(idB, pathB, into, depth - 1, next, picks, recipes);
}

/**
 * Open paths that show `depth` generations above the root: 1 is the monster and its parents,
 * 2 adds the grandparents, and so on. A four-parent synthesis counts its four grandparents as one generation.
 */
export function expandToDepth(rootId: string, picks: Picks, depth: number, gateRoot: boolean, recipes = false): Set<string> {
  const s = new Set<string>();
  const line = lineageOf(rootId, recipes);
  if (!line || depth <= 0) return s;
  if (gateRoot) s.add(rootId);
  const seen = new Set([rootId]);
  if (line.kind === "four") {
    const ped = fourPedigree(rootId, line.monsterId);
    if (!ped) return s;
    for (const grand of ped.grandparents) expandDepth(grand.id, grand.path, s, depth - 1, seen, picks, recipes);
    return s;
  }
  const [p1, p2] = line.parents;
  const path1 = childPath(rootId, "up", parentKey(p1));
  const path2 = childPath(rootId, "dn", parentKey(p2));
  const id1 = p1.type === "species" ? p1.id : picks[path1];
  const id2 = p2.type === "species" ? p2.id : picks[path2];
  if (id1) expandDepth(id1, path1, s, depth - 1, seen, picks, recipes);
  if (id2) expandDepth(id2, path2, s, depth - 1, seen, picks, recipes);
  return s;
}

/** Generations expandToDepth can open for this root before nothing new appears (at least 1). */
export function treeDepth(rootId: string, picks: Picks, recipes = false): number {
  const memo = new Map<string, number>();
  const below = (id: string, path: string, ancestors: Set<string>): number => {
    const line = lineageOf(id, recipes);
    if (ancestors.has(id) || !line) return 0;
    // A species with no family picks below it has the same depth wherever it sits, unless an ancestor cuts it short.
    const cacheKey = `${id}|${[...ancestors].sort().join(",")}`;
    const known = memo.get(cacheKey);
    if (known !== undefined) return known;
    const next = new Set(ancestors);
    next.add(id);
    let deepest = 0;
    if (line.kind === "four") {
      const ped = fourPedigree(path, line.monsterId);
      for (const grand of ped?.grandparents ?? []) deepest = Math.max(deepest, below(grand.id, grand.path, next));
    } else {
      const [a, b] = line.parents;
      const pathA = childPath(path, "0", parentKey(a));
      const pathB = childPath(path, "1", parentKey(b));
      const idA = a.type === "species" ? a.id : picks[pathA];
      const idB = b.type === "species" ? b.id : picks[pathB];
      if (idA) deepest = Math.max(deepest, below(idA, pathA, next));
      if (idB) deepest = Math.max(deepest, below(idB, pathB, next));
    }
    const depth = deepest + 1;
    if (!Object.keys(picks).length) memo.set(cacheKey, depth);
    return depth;
  };
  const line = lineageOf(rootId, recipes);
  if (!line) return 1;
  const seen = new Set([rootId]);
  let deepest = 0;
  if (line.kind === "four") {
    const ped = fourPedigree(rootId, line.monsterId);
    for (const grand of ped?.grandparents ?? []) deepest = Math.max(deepest, below(grand.id, grand.path, seen));
  } else {
    const [p1, p2] = line.parents;
    const path1 = childPath(rootId, "up", parentKey(p1));
    const path2 = childPath(rootId, "dn", parentKey(p2));
    const id1 = p1.type === "species" ? p1.id : picks[path1];
    const id2 = p2.type === "species" ? p2.id : picks[path2];
    if (id1) deepest = Math.max(deepest, below(id1, path1, seen));
    if (id2) deepest = Math.max(deepest, below(id2, path2, seen));
  }
  return Math.max(1, deepest + 1);
}

function expandScoutable(
  id: string,
  path: string,
  into: Set<string>,
  ancestors: Set<string> = new Set(),
  picks: Picks = {},
  recipes = false,
) {
  const line = lineageOf(id, recipes);
  if (ancestors.has(id) || !line) return;
  if (!monster(id).synthOnly) return;
  into.add(path);
  const next = new Set(ancestors);
  next.add(id);
  if (line.kind === "four") {
    const ped = fourPedigree(path, line.monsterId);
    if (!ped) return;
    for (const grand of ped.grandparents) {
      expandScoutable(grand.id, grand.path, into, next, picks, recipes);
    }
    return;
  }
  const [a, b] = line.parents;
  const pathA = childPath(path, "0", parentKey(a));
  const pathB = childPath(path, "1", parentKey(b));
  const idA = a.type === "species" ? a.id : picks[pathA];
  const idB = b.type === "species" ? b.id : picks[pathB];
  if (idA) expandScoutable(idA, pathA, into, next, picks, recipes);
  if (idB) expandScoutable(idB, pathB, into, next, picks, recipes);
}

function expandScoutablePaths(rootId: string, picks: Picks, recipes = false): Set<string> {
  const s = new Set<string>();
  const line = lineageOf(rootId, recipes);
  if (!line) return s;
  const seen = new Set([rootId]);
  if (line.kind === "four") {
    const ped = fourPedigree(rootId, line.monsterId);
    if (!ped) return s;
    for (const grand of ped.grandparents) expandScoutable(grand.id, grand.path, s, seen, picks, recipes);
    return s;
  }
  const [p1, p2] = line.parents;
  const path1 = childPath(rootId, "up", parentKey(p1));
  const path2 = childPath(rootId, "dn", parentKey(p2));
  const id1 = p1.type === "species" ? p1.id : picks[path1];
  const id2 = p2.type === "species" ? p2.id : picks[path2];
  if (id1) expandScoutable(id1, path1, s, seen, picks, recipes);
  if (id2) expandScoutable(id2, path2, s, seen, picks, recipes);
  return s;
}

function isScoutStop(id: string, mode: "now" | "all", progress: number): boolean {
  const row = monster(id);
  if (!earliestScout(row)) return false;
  if (mode === "all") return true;
  return canScoutNow(row, progress);
}

function expandStopped(
  ref: ParentRef,
  path: string,
  into: Set<string>,
  ancestors: Set<string>,
  picks: Picks,
  mode: "now" | "all",
  progress: number,
  recipes: boolean,
) {
  const id = ref.type === "species" ? ref.id : picks[path];
  if (!id || ancestors.has(id) || isScoutStop(id, mode, progress)) return;
  const line = lineageOf(id, recipes);
  if (!line) return;
  into.add(path);
  const next = new Set(ancestors);
  next.add(id);
  if (line.kind === "four") {
    const ped = fourPedigree(path, line.monsterId);
    if (!ped) return;
    for (const grand of ped.grandparents) {
      expandStopped(
        { type: "species", id: grand.id },
        grand.path,
        into,
        next,
        picks,
        mode,
        progress,
        recipes,
      );
    }
    return;
  }
  const [a, b] = line.parents;
  expandStopped(a, childPath(path, "0", parentKey(a)), into, next, picks, mode, progress, recipes);
  expandStopped(b, childPath(path, "1", parentKey(b)), into, next, picks, mode, progress, recipes);
}

function expandToScout(
  rootId: string,
  picks: Picks,
  mode: "now" | "all",
  progress: number,
  gateRoot: boolean,
  recipes = false,
): Set<string> {
  const s = new Set<string>();
  const line = lineageOf(rootId, recipes);
  if (!line) return s;
  if (gateRoot && isScoutStop(rootId, mode, progress) && !synthesisFirst(rootId, progress)) return s;
  if (gateRoot) s.add(rootId);
  const seen = new Set([rootId]);
  if (line.kind === "four") {
    const ped = fourPedigree(rootId, line.monsterId);
    if (!ped) return s;
    for (const grand of ped.grandparents) {
      expandStopped({ type: "species", id: grand.id }, grand.path, s, seen, picks, mode, progress, recipes);
    }
    return s;
  }
  const [p1, p2] = line.parents;
  expandStopped(p1, childPath(rootId, "up", parentKey(p1)), s, seen, picks, mode, progress, recipes);
  expandStopped(p2, childPath(rootId, "dn", parentKey(p2)), s, seen, picks, mode, progress, recipes);
  return s;
}

function expandAllPaths(rootId: string, picks: Picks, includeRoot = false, recipes = false): Set<string> {
  const s = new Set<string>();
  const line = lineageOf(rootId, recipes);
  if (!line) return s;
  if (includeRoot) s.add(rootId);
  const seen = new Set([rootId]);
  if (line.kind === "four") {
    const ped = fourPedigree(rootId, line.monsterId);
    if (!ped) return s;
    for (const grand of ped.grandparents) expandDeep(grand.id, grand.path, s, seen, picks, recipes);
    return s;
  }
  const [p1, p2] = line.parents;
  const path1 = childPath(rootId, "up", parentKey(p1));
  const path2 = childPath(rootId, "dn", parentKey(p2));
  const id1 = p1.type === "species" ? p1.id : picks[path1];
  const id2 = p2.type === "species" ? p2.id : picks[path2];
  if (id1) expandDeep(id1, path1, s, seen, picks, recipes);
  if (id2) expandDeep(id2, path2, s, seen, picks, recipes);
  return s;
}

function readSize(el: HTMLElement): Size {
  const w = Math.ceil(el.offsetWidth);
  const h = Math.ceil(el.offsetHeight);
  const anchor = el.querySelector("[data-anchor]");
  if (!(anchor instanceof HTMLElement) || w === 0 || h === 0) {
    return { w, h, ax: 42, ay: h / 2 };
  }
  // offsetLeft/Top ignore the viewport's CSS zoom. Screen rects do not, and
  // once the tree is larger than the screen those rects get clipped, so the
  // next expand draws the wires off the portraits.
  return {
    w,
    h,
    ax: Math.round(anchor.offsetLeft + anchor.offsetWidth / 2),
    ay: Math.round(anchor.offsetTop + anchor.offsetHeight / 2),
  };
}

function sameSize(a: Size | undefined, b: Size): boolean {
  if (!a) return false;
  return a.w === b.w && a.h === b.h && a.ax === b.ax && a.ay === b.ay;
}

export type ExpandCommand = {
  action: "all" | "scoutable" | "now" | "scouts" | "none" | "depth";
  seq: number;
  progress?: number;
  /** Generations to show above the root, for "depth". */
  depth?: number;
};

function openForCommand(
  rootId: string,
  picks: Picks,
  command: ExpandCommand | undefined,
  gateRoot: boolean,
  recipes = false,
): Set<string> | null {
  if (!command || command.seq === 0) return null;
  const progress = command.progress ?? 0;
  if (command.action === "none") return new Set();
  if (command.action === "depth") return expandToDepth(rootId, picks, command.depth ?? 1, gateRoot, recipes);
  if (command.action === "scoutable") return expandScoutablePaths(rootId, picks, recipes);
  if (command.action === "now" || command.action === "scouts") {
    return expandToScout(
      rootId,
      picks,
      command.action === "now" ? "now" : "all",
      progress,
      gateRoot,
      recipes,
    );
  }
  return expandAllPaths(rootId, picks, gateRoot, recipes);
}

const NO_OWNED: ReadonlySet<string> = new Set();

function AnyParentCard({ owned = false, onHave }: { owned?: boolean; onHave?: () => void }) {
  return (
    <div className="flex w-max items-center gap-2 rounded-[18px] bg-parent px-2.5 py-2 pr-3 text-parent-fg ring-2 ring-parent-edge shadow-[0_4px_0_var(--color-parent-edge),inset_0_1px_0_rgb(255_255_255_/0.18)]">
      <span
        data-anchor
        className="grid size-16 shrink-0 place-items-center rounded-[14px] bg-parchment font-display text-sm font-extrabold text-ink ring-[3px] ring-white shadow-[3px_4px_0_rgb(0_0_0_/0.12),0_0_0_2px_var(--color-gold-ring)]"
      >
        Any
      </span>
      <span className="flex min-w-0 flex-col items-start gap-1">
        <span className="whitespace-nowrap font-display text-xl font-extrabold leading-none tracking-tight drop-shadow-[0_2px_0_rgb(0_0_0_/0.28)]">
          Any monster
        </span>
        <span className="max-w-52 text-[11px] font-bold leading-tight">
          Pair the two grandparents. Either pairing works.
        </span>
        {onHave ? <HaveFlag checked={owned} onChange={onHave} label="Have it" /> : null}
      </span>
    </div>
  );
}

export function FamilyTree({
  rootId,
  orient = "horizontal",
  expandCommand,
  onStructureChange,
  startExpanded = false,
  owned,
  onHave,
  detailFor,
  picks: picksProp,
  onPicksChange,
  gateRoot = false,
  recipes = false,
}: {
  rootId: string;
  orient?: TreeOrient;
  expandCommand?: ExpandCommand;
  /** Fired after expand/minimize. `path` is the toggled card; omitted for the whole tree. */
  onStructureChange?: (path?: string) => void;
  startExpanded?: boolean;
  /** Paths in this tree whose parents stay hidden. Scoped to the node, not the species. */
  owned?: ReadonlySet<string>;
  onHave?: (path: string) => void;
  detailFor?: (id: string, path: string) => string | undefined;
  /** Family choices. When set, the tree does not keep its own copy. */
  picks?: Picks;
  onPicksChange?: (picks: Picks) => void;
  /** When set, the root's parents show only while the root path is open. */
  gateRoot?: boolean;
  /** Show the family recipe for a scoutable monster whose stored pedigree is empty. */
  recipes?: boolean;
}) {
  const [open, setOpen] = useState<Set<string>>(() => {
    const commanded = openForCommand(rootId, picksProp ?? {}, expandCommand, gateRoot, recipes);
    if (commanded) return commanded;
    if (startExpanded) return expandAllPaths(rootId, picksProp ?? {}, gateRoot, recipes);
    const s = new Set<string>();
    if (rootId === "warhog") {
      const root = monster(rootId);
      if (root.parents.length === 2) {
        const [p1, p2] = root.parents;
        if (p1.type === "species") {
          expandDeep(p1.id, childPath(rootId, "up", p1.id), s);
        }
        if (p2.type === "species") {
          expandDeep(p2.id, childPath(rootId, "dn", p2.id), s);
        }
      }
    }
    return s;
  });
  const [localPicks, setLocalPicks] = useState<Picks>({});
  const picks = picksProp ?? localPicks;
  const [metrics, setMetrics] = useState<Metrics>({});
  const nodeRefs = useRef(new Map<string, HTMLDivElement>());
  const pendingFrame = useRef<string | null | undefined>(undefined);
  const onStructureChangeRef = useRef(onStructureChange);
  onStructureChangeRef.current = onStructureChange;
  const ownedKey = owned ? Array.from(owned).sort().join("\n") : "";
  const ownedKeyRef = useRef(ownedKey);
  const orientRef = useRef(orient);

  function requestRecenter(path?: string) {
    pendingFrame.current = path ?? null;
  }

  const { boxes, wires, width, height } = useMemo(
    () => layout(rootId, open, metrics, picks, orient, owned ?? NO_OWNED, gateRoot, recipes),
    // ownedKey tracks the path set contents. The set identity changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rootId, open, metrics, picks, orient, ownedKey, gateRoot, recipes],
  );

  useEffect(() => {
    if (!expandCommand || expandCommand.seq === 0) return;
    const progress = expandCommand.progress ?? 0;
    if (expandCommand.action === "none") setOpen(new Set());
    else if (expandCommand.action === "depth") {
      setOpen(expandToDepth(rootId, picks, expandCommand.depth ?? 1, gateRoot, recipes));
    } else if (expandCommand.action === "scoutable") {
      setOpen(expandScoutablePaths(rootId, picks, recipes));
    } else if (expandCommand.action === "now" || expandCommand.action === "scouts") {
      setOpen(
        expandToScout(
          rootId,
          picks,
          expandCommand.action === "now" ? "now" : "all",
          progress,
          gateRoot,
          recipes,
        ),
      );
    } else setOpen(expandAllPaths(rootId, picks, gateRoot, recipes));
    requestRecenter();
  }, [expandCommand, rootId, recipes]);

  useLayoutEffect(() => {
    if (ownedKeyRef.current !== ownedKey || orientRef.current !== orient) {
      ownedKeyRef.current = ownedKey;
      orientRef.current = orient;
      pendingFrame.current = null;
    }
    const next: Metrics = { ...metrics };
    let changed = false;
    for (const b of boxes) {
      const el = nodeRefs.current.get(b.path);
      if (!el) continue;
      const s = readSize(el);
      if (!sameSize(metrics[b.path], s)) {
        next[b.path] = s;
        changed = true;
      }
    }
    if (changed) {
      setMetrics(next);
      return;
    }
    if (pendingFrame.current !== undefined) {
      const path = pendingFrame.current ?? undefined;
      pendingFrame.current = undefined;
      onStructureChangeRef.current?.(path);
    }
  }, [boxes, metrics, ownedKey, orient]);

  function toggle(path: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        for (const p of next) {
          if (p === path || p.startsWith(`${path}/`)) next.delete(p);
        }
      } else {
        next.add(path);
      }
      return next;
    });
    requestRecenter(path);
  }

  function pick(path: string, id: string) {
    const nextPicks: Picks = { ...picks };
    for (const key of Object.keys(nextPicks)) {
      if (key.startsWith(`${path}/`)) delete nextPicks[key];
    }
    if (id) nextPicks[path] = id;
    else delete nextPicks[path];
    if (onPicksChange) onPicksChange(nextPicks);
    else setLocalPicks(nextPicks);
    setOpen((prev) => {
      const next = new Set(prev);
      for (const openPath of [...next]) {
        if (openPath.startsWith(`${path}/`)) next.delete(openPath);
      }
      if (!id) next.delete(path);
      else if (startExpanded || !monster(id).synthOnly) {
        expandDeep(id, path, next, new Set(), nextPicks, recipes);
      }
      return next;
    });
    requestRecenter(path);
  }

  return (
    <div className="relative" style={{ width, height }}>
      <svg
        className="pointer-events-none absolute inset-0"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden
      >
        {wires.map((w, i) =>
          w.type === "root" ? (
            <g key={i}>
              <path
                d={`M ${w.x0} ${w.y0} H ${w.railX} M ${w.ax} ${w.ay} H ${w.railX} M ${w.bx} ${w.by} H ${w.railX} M ${w.railX} ${w.y1a} V ${w.y1b}`}
                fill="none"
                stroke="var(--color-line)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={w.jx}
                cy={w.jy}
                r={NODE_R}
                fill="var(--color-line)"
                stroke="var(--color-parchment)"
                strokeWidth="2"
              />
            </g>
          ) : (
            <g key={i}>
              <path
                d={`M ${w.ax} ${w.ay} V ${w.jy} M ${w.bx} ${w.by} V ${w.jy} M ${w.ax} ${w.jy} H ${w.bx} M ${w.cx} ${w.cy} V ${w.jy} H ${w.jx}`}
                fill="none"
                stroke="var(--color-line)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={w.jx}
                cy={w.jy}
                r={NODE_R}
                fill="var(--color-line)"
                stroke="var(--color-parchment)"
                strokeWidth="2"
              />
            </g>
          ),
        )}
      </svg>
      {boxes.map((b) => (
        <div
          key={b.path}
          data-path={b.path}
          className="absolute"
          style={{ left: b.x, top: b.y }}
          ref={(el) => {
            if (el) nodeRefs.current.set(b.path, el);
            else nodeRefs.current.delete(b.path);
          }}
        >
          {b.node.type === "pair" ? (
            <AnyParentCard
              owned={Boolean(owned?.has(b.path))}
              onHave={onHave ? () => onHave(b.path) : undefined}
            />
          ) : b.node.type === "family" ? (
            <WildcardCard
              family={b.node.family}
              rank={b.node.rank}
              members={familyMembers(b.node.family, b.node.rank)}
              value={picks[b.path] ?? ""}
              onChange={(id) => pick(b.path, id)}
              expandable={b.expandable}
              expanded={open.has(b.path)}
              onToggle={() => toggle(b.path)}
              owned={Boolean(owned?.has(b.path))}
              onHave={onHave ? () => onHave(b.path) : undefined}
              detail={detailFor?.(picks[b.path] ?? "", b.path)}
            />
          ) : (
            <MonsterCard
              monster={monster(b.node.id)}
              variant={b.focus ? "focus" : "parent"}
              expandable={b.expandable}
              expanded={open.has(b.path)}
              onToggle={() => toggle(b.path)}
              owned={Boolean(owned?.has(b.path))}
              onHave={onHave ? () => onHave(b.path) : undefined}
              detail={detailFor?.(b.node.id, b.path)}
            />
          )}
        </div>
      ))}
    </div>
  );
}
