import { Injectable } from '@angular/core';

/** A box with rounded corners, in window coordinates */
export interface LinkBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Corner radii: top left, top right, bottom right, bottom left */
  radii: [number, number, number, number];
}

/**
 * One end of a link. By default the shape joined is the border box of the element, cut out of
 * the link (the link never covers it). `box` gives another shape, e.g. the band of a page drawn
 * by a pseudo-element: grey like the link, it is not cut out, and only the position of the
 * element is watched (not its height).
 */
export interface LinkEnd {
  element: HTMLElement;
  box?: () => LinkBox;
  /**
   * How far (px) the link may go over the edge of the element, when its border is grey like the
   * link (the card shown): cut out exactly on its edge, a light seam would show along its round
   * corners
   */
  overlap?: number;
  /**
   * It may go on beyond its panel (a sheet taller than the window): joined where it shows. Else it
   * must be whole in its panel to be joined (a field half scrolled out is not)
   */
  partial?: boolean;
}

export interface LinkOptions {
  /**
   * The link follows its ends when they move (a panel scrolled…) instead of breaking; it only
   * breaks when disconnected or when an end leaves the page. Until they can be joined (a card half
   * scrolled out of its panel, not facing the other end yet…), it waits for them instead of giving
   * up: joined as soon as they can be, once in place
   */
  follow?: boolean;
  /**
   * The left end lower than the right one, not facing it (a card under the end of the band of the
   * page): the link goes from it, along its height, to under the right one, then up into it (see
   * `elbow`). For a right end one cell wide (a band)
   */
  elbow?: boolean;
  /**
   * Not facing each other (one end higher than the other, neither can move: the kilometres at the
   * top of the worksheet, the last card of the transcript): the link goes in an S, across from the
   * left end, down (or up) between their panels, then across into the right end: along the height
   * of each end, an end much taller than the other one entered by a part as thin as the one going
   * down (see `bend`)
   */
  bend?: boolean;
  /**
   * The ends one above the other (the hours above the invoice, on a narrow page): the first one
   * joined by its bottom, the second one by its top. The same link turned a quarter round (worked
   * out with x and y swapped); never an elbow nor an S
   */
  vertical?: boolean;
  /** Called once when the link, joined, lets go (it breaks, or an end leaves the page) */
  onBreak?: () => void;
  /**
   * Where it is drawn, instead of the layer over the page (FluidLinks): a layer (global
   * .fluid-link-layer) in what moves with the ends, e.g. the content of the page when both scroll
   * with it (the settings). The browser scrolls it with them at once; drawn over the page, a frame
   * later, it would trail behind them while they scroll
   */
  layer?: SVGSVGElement;
}

type Phase = 'pending' | 'in' | 'shown' | 'out';

interface Link {
  key: string;
  /** The left end joins the link by its right side, the right end by its left side */
  ends: [LinkEnd, LinkEnd];
  follow: boolean;
  elbow: boolean;
  bend: boolean;
  vertical: boolean;
  onBreak?: () => void;
  phase: Phase;
  /** Start of the phase (ms) */
  start: number;
  /** Progress when the link started to break */
  from: number;
  /** 0: no link, 1: fully joined */
  progress: number;
  stableFrames: number;
  /** Position (and size) of each end on the previous frame */
  last: number[] | null;
  /** Areas that cut each end (scrolling ancestors) */
  clips: [HTMLElement[], HTMLElement[]];
  /** Breaking, it goes into that end (its panel closing), or into both at that pace (`apart`) */
  toward?: Side | 'apart';
  /** What is between the ends (a field, a title…): the link passes under them */
  under: HTMLElement[];
  /**
   * Elbow: what has a border beside the end of the right one (see `beside`), and where that end
   * was when they were looked for
   */
  beside: HTMLElement[];
  besideAt: string;
  /**
   * The pills touching an end above or under it (cards of the side panel), whose line goes along
   * its edge (see `touching`), and where the ends were when they were looked for
   */
  touching: HTMLElement[];
  touchingAt: string;
  layer?: SVGSVGElement;
  /** Holds its mask and its path; moved back to window coordinates in its own layer */
  group?: SVGGElement;
  path?: SVGPathElement;
  cut?: SVGPathElement;
  mask?: SVGMaskElement;
}

interface Shape {
  /** The ends, as they are (`l` and `r` are turned a quarter round for a vertical link) */
  ends: [LinkBox, LinkBox];
  l: LinkBox;
  r: LinkBox;
  /** Visible part (top, bottom) of each end, in its panel */
  leftRange: [number, number];
  rightRange: [number, number];
  /** Where both ends are, visible */
  top: number;
  bottom: number;
  /**
   * How far the left end shows above `top`: the line it shares with the pill above (shared-border),
   * grey like the link (`overlap`, the card shown), one line above its box. The top of the link
   * starts that much higher against it, level with it
   */
  rise: number;
  /**
   * How much of `rise` the right end goes up too (its box that high, e.g. a band from the line of
   * its first field): the top of the link stays level up to it, else goes down to `top` across
   * the gap
   */
  riseRight: number;
  /**
   * Not facing each other, the left end lower (link option `elbow`): where it shows, the height
   * of the part going across
   */
  low: { top: number; bottom: number } | null;
  /**
   * Not facing each other (link option `bend`): the heights of the parts going across from each
   * end (where it shows: along its height, an end much taller than the other one thin), and the
   * part going down or up between them (from x1 to x2)
   */
  bend: Bend | null;
}

interface Bend {
  left: { top: number; bottom: number };
  right: { top: number; bottom: number };
  x1: number;
  x2: number;
}

type Point = [number, number];
type Side = 'left' | 'right';

const SVG = 'http://www.w3.org/2000/svg';
const DURATION_IN = 520;
const DURATION_OUT = 380;
/** Going into one end, before its panel closes (--duration-link-away) */
const DURATION_AWAY = 200;
/** Frames the ends must stay in place before they are joined (page still loading, scrolling…) */
const STABLE_FRAMES = 5;
/**
 * Ends that never settle are not joined (a first visit can move for a while: fonts, icons); a link
 * that follows its ends waits for them as long as it is not disconnected
 */
const PENDING_TIMEOUT = 10000;
/**
 * How high (cells) the ends must face each other to be joined: half a cell, so a card facing the
 * top of a page that starts lower (the invoice under the hours) is joined by a thinner neck, never
 * by a thread. With an elbow, the elbow is taken under one cell (see `low`)
 */
const MIN_FACING = 0.5;
/** The part of an S going down or up between the panels: its width, in cells (as wide as a band) */
const BEND_WIDTH = 1;
/**
 * An end of an S more than this many times as high as the other one (where they show) is entered
 * thin (see `bend`); ends closer in height are both gone across along their height
 */
const TALL_END = 2;
/** Points along the neck */
const SAMPLES = 48;

/**
 * Fluid links between two elements side by side, e.g. the card of a side panel and the content
 * it opens: they join like two drops (metaball look). The end of each one stretches out towards
 * the other, the two meet and merge into a neck as high as where both are, which rounds into
 * their edges where they go on above or under it (hollow quarter circle of one cell at most,
 * along their round corners too). Breaking, the neck pinches in the middle and each part goes
 * back into its end. Its panel closing, an end takes the link with it: the link lets go of the
 * other end and goes into it as the panel slides out.
 *
 * The links are drawn by FluidLinks, over the page (they never cover the elements they join).
 */
@Injectable({ providedIn: 'root' })
export class FluidLinkService {
  private svg: SVGSVGElement | null = null;
  private links: Link[] = [];
  private frame = 0;
  private serial = 0;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /** The layer the links are drawn in (FluidLinks) */
  attach(svg: SVGSVGElement): void {
    this.svg = svg;
    this.run();
  }

  /**
   * Joins `left` (by its right side) and `right` (by its left side) once they stay in place, if
   * they face each other: visible, at the same height for at least half a cell, with nothing between
   * them. Replaces the link of the same key (one breaks while the other grows). Unless it
   * `follow`s them, the link breaks as soon as one of them moves, and is dropped if they cannot be
   * joined once in place; one that follows them waits until they can be.
   */
  connect(
    key: string,
    left: LinkEnd,
    right: LinkEnd,
    { follow = false, elbow = false, bend = false, vertical = false, onBreak, layer }: LinkOptions = {},
  ): void {
    this.disconnect(key);
    this.links.push({
      key,
      ends: [left, right],
      follow,
      elbow: elbow && !vertical,
      bend: bend && !vertical,
      vertical,
      onBreak,
      layer,
      phase: 'pending',
      start: performance.now(),
      from: 0,
      progress: 0,
      stableFrames: 0,
      last: null,
      clips: [clipsOf(left.element), clipsOf(right.element)],
      under: [],
      beside: [],
      besideAt: '',
      touching: [],
      touchingAt: '',
    });
    this.run();
  }

  /**
   * The link breaks: it pinches, then goes back into its ends; or, `toward` one end (its panel
   * sliding out), it lets go of the other one and goes into that end; or `apart`, it pinches and
   * goes into both, as fast (its panel closing, the other end going away too); drawn from then on
   * `into` a layer of that panel if given (cut with the panel as it goes); or it disappears at
   * once (`now`: its panel closed without sliding out), unless it is already going into its end
   */
  disconnect(
    key: string,
    {
      now = false,
      toward,
      into,
    }: { now?: boolean; toward?: Side | 'apart'; into?: SVGSVGElement | null } = {},
  ): void {
    const time = performance.now();
    for (const link of this.links.filter((l) => l.key === key && !l.toward && (now || l.phase !== 'out'))) {
      if (now || link.phase === 'pending') this.remove(link);
      else {
        if (toward && into) {
          link.layer = into;
          if (link.group) into.append(link.group);
        }
        this.break(link, time, toward);
      }
    }
  }

  private run(): void {
    if (!this.frame && this.links.length) this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    this.frame = 0;
    for (const link of [...this.links]) this.step(link, now);
    this.run();
  }

  private step(link: Link, now: number): void {
    // An end gone from the page (its panel closed): the link goes with it, nothing is left behind
    if (!link.ends.every((end) => end.element.isConnected)) return this.remove(link);
    const position = link.ends.flatMap(positionOf);
    const moved = !link.last || position.some((value, i) => Math.abs(value - link.last![i]) > 0.5);
    link.last = position;

    if (link.phase === 'pending') {
      link.stableFrames = moved ? 0 : link.stableFrames + 1;
      if (!link.follow && now - link.start > PENDING_TIMEOUT) return this.remove(link);
      if (link.stableFrames < STABLE_FRAMES) return;
      if (!this.canJoin(link)) {
        if (!link.follow) return this.remove(link);
        // Waits for its ends: checked again a few frames later (scrolled into view, an end that
        // grew without moving, a panel resized…)
        link.stableFrames = 0;
        return;
      }
      link.phase = 'in';
      link.start = now;
    } else if (link.phase !== 'out' && moved && !link.follow) {
      this.break(link, now);
    }

    const fast = this.reducedMotion.matches;
    if (link.phase === 'in') {
      const t = fast ? 1 : Math.min(1, (now - link.start) / DURATION_IN);
      link.progress = easeInOut(t);
      if (t >= 1) link.phase = 'shown';
    } else if (link.phase === 'out') {
      const t = fast ? 1 : Math.min(1, (now - link.start) / (link.toward ? DURATION_AWAY : DURATION_OUT));
      // Going into an end: faster and faster, pulled by its panel
      link.progress = link.from * (1 - (link.toward ? t * t : easeInOut(t)));
      if (t >= 1) return this.remove(link);
    }
    this.render(link);
  }

  /**
   * Both ends visible, facing each other at the same height (MIN_FACING), or joined by an elbow.
   * What is between
   * them is noted: the link passes under it
   */
  private canJoin(link: Link): boolean {
    const shape = this.shape(link);
    const facing = shape.bottom - shape.top >= MIN_FACING * cellSize();
    if ((!facing && !shape.low && !shape.bend) || shape.r.left < shape.l.right - 0.5) return false;
    // The elements are whole (not cut by their panel)
    const ranges = [shape.leftRange, shape.rightRange];
    const whole = link.ends.every((end, i) => {
      if (end.box || end.partial) return true;
      const rect = end.element.getBoundingClientRect();
      const [start, stop] = link.vertical ? [rect.left, rect.right] : [rect.top, rect.bottom];
      return start >= ranges[i][0] - 1 && stop <= ranges[i][1] + 1;
    });
    if (whole) link.under = this.between(link, shape);
    return whole;
  }

  /**
   * What is between the ends, e.g. the field next to the one joined (not what it passes over,
   * `data-link-over`: the actions of a page, the damage diagram and its legend): in the area of each end (its panel), what is found there
   * apart from that end and what holds it. For each one, the nearest box that shows (a background,
   * a border), or the text itself
   */
  private between(link: Link, shape: Shape): HTMLElement[] {
    const found = new Set<HTMLElement>();
    // Along the neck, or along the part going across (elbow), or along the three parts of an S
    const { top, bottom } = shape.low ?? shape;
    const { bend } = shape;
    const parts: [number, number, number, number][] = bend
      ? [
          [shape.l.right, bend.x2, bend.left.top, bend.left.bottom],
          [bend.x1, bend.x2, Math.min(bend.left.top, bend.right.top), Math.max(bend.left.bottom, bend.right.bottom)],
          [bend.x1, shape.r.left, bend.right.top, bend.right.bottom],
        ]
      : [[shape.l.right, shape.r.left, top, bottom]];
    // Worked out turned a quarter round for a vertical link: looked for where they really are
    const points: Point[] = [];
    const at = (x: number, y: number): Point => (link.vertical ? [y, x] : [x, y]);
    for (const [left, right, partTop, partBottom] of parts) {
      const height = partBottom - partTop;
      for (let x = left + 2; x < right - 1; x += 6) {
        for (const y of [partTop + height / 4, partTop + height / 2, partBottom - height / 4]) points.push(at(x, y));
      }
      // The part going down: along its height too
      if (bend && left === bend.x1 && right === bend.x2) {
        for (let y = partTop + 2; y < partBottom - 1; y += 6) points.push([(left + right) / 2, y]);
      }
    }
    for (const [x, y] of points) {
      {
        const hit = document.elementFromPoint(x, y);
        // What the link passes over (`data-link-over`: the actions of a page, the damage diagram)
        // is not cut out
        if (!(hit instanceof HTMLElement) || hit.closest('[data-link-over]')) continue;
        link.ends.forEach((end, i) => {
          const area = link.clips[i][0];
          if (!area?.contains(hit) || hit.contains(end.element)) return;
          const box = shownBox(hit, end.element);
          if (box) found.add(box);
        });
      }
    }
    return [...found];
  }

  private break(link: Link, now: number, toward?: Side | 'apart'): void {
    link.phase = 'out';
    link.start = now;
    link.from = link.progress;
    link.toward = toward;
    this.letGo(link);
  }

  private remove(link: Link): void {
    this.links = this.links.filter((l) => l !== link);
    link.group?.remove();
    // Removed while joined (an end left the page): it lets go too; never joined: nothing to tell
    if (link.phase === 'in' || link.phase === 'shown') this.letGo(link);
  }

  private letGo(link: Link): void {
    const onBreak = link.onBreak;
    link.onBreak = undefined;
    onBreak?.();
  }

  /**
   * Both ends (live: the link follows them) and their visible parts. A vertical link is worked out
   * turned a quarter round (x and y swapped): its ends side by side, their visible parts across
   */
  private shape(link: Link): Shape {
    const ends = link.ends.map(boxOf) as [LinkBox, LinkBox];
    const [l, r] = link.vertical ? ends.map(transpose) : ends;
    const [leftRange, rightRange] = link.clips.map(link.vertical ? visibleColumns : visibleRange);
    const top = Math.max(l.top, r.top, leftRange[0], rightRange[0]);
    const bottom = Math.min(l.bottom, r.bottom, leftRange[1], rightRange[1]);
    const low = this.low(link, l, r, leftRange, rightRange, bottom - top);
    const bend = low ? null : this.bend(link, l, r, leftRange, rightRange, bottom - top);
    // Its top the top of the link (not cut by its panel there), no pill on it (the line is theirs)
    const start = link.ends[0];
    const free =
      !link.vertical && !!start.overlap && !start.box && Math.abs(l.top - top) < 0.5 && top - 1 > leftRange[0];
    const rise =
      free && !this.touching(link, { l, r }).some((pill) => {
        const rect = pill.getBoundingClientRect();
        return rect.bottom <= l.top + 1 && rect.left < l.right && rect.right > l.left;
      })
        ? sharedLineOut(start.element)
        : 0;
    const riseRight = Math.min(rise, Math.max(0, top - r.top));
    return { ends, l, r, leftRange, rightRange, top, bottom, rise, riseRight, low, bend };
  }

  /**
   * The S (link option `bend`): not facing each other over half a cell, each end showing over a
   * cell at least; the part going down or up between their panels (in the middle of the space
   * between them, a cell wide like a band), a cell at least from each end. Ends closer than that:
   * in the middle of the space between them, as wide (the whole space when it is narrower)
   */
  private bend(
    link: Link,
    l: LinkBox,
    r: LinkBox,
    leftRange: [number, number],
    rightRange: [number, number],
    facing: number,
  ): Bend | null {
    const cell = cellSize();
    if (!link.bend || facing >= MIN_FACING * cell) return null;
    const leftShown = { top: Math.max(l.top, leftRange[0]), bottom: Math.min(l.bottom, leftRange[1]) };
    const rightShown = { top: Math.max(r.top, rightRange[0]), bottom: Math.min(r.bottom, rightRange[1]) };
    if (leftShown.bottom - leftShown.top < cell || rightShown.bottom - rightShown.top < cell) return null;
    // Each end gone across along its height (a line and a card, close in height); an end much
    // taller than the other one (an invoice taller than the window) entered by a part as thin as
    // the one going down, on the side of the other end: never a grey block as high as a tall end
    const leftHeight = leftShown.bottom - leftShown.top;
    const rightHeight = rightShown.bottom - rightShown.top;
    const thin = Math.min(leftHeight, rightHeight, BEND_WIDTH * cell);
    const tall = (height: number, other: number) => height > TALL_END * other;
    const left = tall(leftHeight, rightHeight)
      ? facingPart(leftShown, rightShown, thin)
      : leftShown;
    const right = tall(rightHeight, leftHeight)
      ? facingPart(rightShown, leftShown, thin)
      : rightShown;
    // Between the panels (the edge of the area that scrolls, of each end), else between the ends
    const scrolling = (clips: HTMLElement[]) => clips.find((clip) => /auto|scroll/.test(getComputedStyle(clip).overflowY));
    const from = scrolling(link.clips[0])?.getBoundingClientRect().right ?? l.right;
    const to = scrolling(link.clips[1])?.getBoundingClientRect().left ?? r.left;
    const width = BEND_WIDTH * cell;
    // Columns close together (no room for a cell on each side): the part going down or up against
    // the left end, as thin as elsewhere (the whole space when narrower: a cell apart, the
    // settings). In the middle, less than a cell from the left end, its hollow inside would pinch
    // the round corner of the pill under that end (the next card): against it, it follows that corner
    const gap = r.left - l.right;
    if (gap < 2 * cell + width) {
      if (gap < cell / 2) return null;
      const thin = Math.min(width, gap);
      return { left, right, x1: l.right, x2: l.right + thin };
    }
    let middle = from <= to + 1 ? (from + to) / 2 : (l.right + r.left) / 2;
    middle = Math.min(Math.max(middle, l.right + cell + width / 2), r.left - cell / 2 - width / 2);
    return { left, right, x1: middle - width / 2, x2: middle + width / 2 };
  }

  /**
   * The elbow (link option `elbow`): not facing the right end over a cell, the left one goes
   * lower than it (one cell of it at least shows), and the end of the right one shows
   */
  private low(
    link: Link,
    l: LinkBox,
    r: LinkBox,
    leftRange: [number, number],
    rightRange: [number, number],
    facing: number,
  ): { top: number; bottom: number } | null {
    if (!link.elbow || facing >= cellSize()) return null;
    const top = Math.max(l.top, leftRange[0], rightRange[0]);
    const bottom = Math.min(l.bottom, leftRange[1], rightRange[1]);
    const lower = top >= r.top && bottom > r.bottom + 0.5;
    const shown = r.bottom >= rightRange[0] && r.bottom <= rightRange[1];
    return lower && shown && bottom - top >= cellSize() ? { top, bottom } : null;
  }

  private render(link: Link): void {
    if (!(link.layer ?? this.svg)) return;
    if (!link.path) this.create(link);
    // Its own layer: drawn in window coordinates, moved back to where the layer is. The browser
    // draws the layer on a pixel of the screen (its place rounded, as it does for the ends): moved
    // back by that place, else at a fraction of a pixel (a tile of the design system) the link would
    // be half a pixel off its ends, a step along their edges
    if (link.layer) {
      const origin = link.layer.getBoundingClientRect();
      link.group!.setAttribute('transform', `translate(${-snap(origin.left)} ${-snap(origin.top)})`);
    }
    const shape = this.shape(link);
    // Going into one end: the other one lets go first
    const p = link.progress;
    const [left, right] = link.toward === 'left' ? [p, p ** 3] : link.toward === 'right' ? [p ** 3, p] : [p, p];
    const solid = link.ends.map((end) => !!end.box) as [boolean, boolean];
    const d = shape.low
      ? elbow(shape, left, right, cellSize())
      : shape.bend
        ? bendPath(shape, shape.bend, left, right, cellSize())
        : drop(shape, left, right, cellSize(), solid);
    link.path!.setAttribute('d', link.vertical ? transposePath(d) : d);
    // Cut out on their very edge: the link never covers their border (but its `overlap`)
    const ends = link.ends.map((end, i) => (end.box ? '' : roundedRect(shape.ends[i], overlapPx(end))));
    // Vertical: across the scrolling, cut where the ends are cut (never over the header)
    if (link.vertical) {
      const [top, bottom] = link.clips.map(visibleRange).reduce((a, b) => [Math.max(a[0], b[0]), Math.min(a[1], b[1])]);
      ends.push(`M-100000,-100000 H100000 V${top} H-100000 Z M-100000,${bottom} H100000 V100000 H-100000 Z`);
    }
    // It passes under what is between them (cut out), the pictures too; under the border of what
    // is beside the end of an elbow; and under the line of the pills touching an end
    const under = [
      ...link.under,
      ...(shape.low ? this.beside(link, shape.r) : []),
      ...this.touching(link, shape),
    ]
      .filter((element) => element.isConnected)
      .map((element) => roundedRect(shows(element) ? drawnBox(element) : textBox(element), 0));
    link.cut!.setAttribute('d', [...ends, ...under].join(' '));
  }

  /**
   * Elbow: the white space rounding beside the end of the right one goes 1px over what is next to
   * that end (no light seam with its grey ground), e.g. "Add a vehicle", the last line of the
   * worksheet. What has a border there is cut out of the link: the grey stays under the border.
   * Looked for again when that end moves
   */
  private beside(link: Link, r: LinkBox): HTMLElement[] {
    const at = `${Math.round(r.right)},${Math.round(r.bottom)}`;
    if (link.besideAt === at) return link.beside;
    link.besideAt = at;
    const found = new Set<HTMLElement>();
    for (let x = r.right + 1; x < r.right + cellSize(); x += 4) {
      const hit = document.elementFromPoint(x, r.bottom - 0.5);
      const box = hit instanceof HTMLElement ? borderedBox(hit, link.ends[1].element) : null;
      if (box) found.add(box);
    }
    link.beside = [...found];
    return link.beside;
  }

  /**
   * The pills touching an end just above or under it (the cards next to the card shown): their
   * line along its edge is drawn by them (shared-border), the link stays under it. Looked for again
   * when an end moves
   */
  private touching(link: Link, shape: Pick<Shape, 'l' | 'r'>): HTMLElement[] {
    // Vertical: no pills touching the side of an end are looked for (the hours, the invoice)
    if (link.vertical) return [];
    const at = [shape.l, shape.r].map((box) => [box.left, box.top, box.right, box.bottom].map(Math.round)).join();
    if (link.touchingAt === at) return link.touching;
    link.touchingAt = at;
    const found = new Set<HTMLElement>();
    [shape.l, shape.r].forEach((box, i) => {
      const end = link.ends[i].element;
      const x = (box.left + box.right) / 2;
      for (const y of [box.top - 0.5, box.bottom + 0.5]) {
        // Every element there, not only the top one: something over the edge between them (the
        // hidden + of the settings, inserting a line there) would hide the pill. A pill that is not
        // hit itself (inert: the lines of the settings preview) is found in the one holding it
        for (const hit of document.elementsFromPoint(x, y)) {
          const pill = hit instanceof HTMLElement ? (sharedLinePill(hit, end) ?? sharedLineChild(hit, x, y, end)) : null;
          if (pill) {
            found.add(pill);
            break;
          }
        }
      }
    });
    link.touching = [...found];
    return link.touching;
  }

  private create(link: Link): void {
    const id = `fluid-link-${++this.serial}`;
    const mask = document.createElementNS(SVG, 'mask');
    mask.id = id;
    mask.setAttribute('maskUnits', 'userSpaceOnUse');
    // The whole window (in window coordinates, whatever the size of the layer)
    const region = [['x', '-100000'], ['y', '-100000'], ['width', '200000'], ['height', '200000']];
    for (const [name, value] of region) mask.setAttribute(name, value);
    const all = document.createElementNS(SVG, 'rect');
    for (const [name, value] of [...region, ['fill', 'white']]) all.setAttribute(name, value);
    const cut = document.createElementNS(SVG, 'path');
    cut.setAttribute('fill', 'black');
    mask.append(all, cut);
    const path = document.createElementNS(SVG, 'path');
    path.style.fill = 'var(--color-grey-light)';
    path.setAttribute('mask', `url(#${id})`);
    const group = document.createElementNS(SVG, 'g');
    group.append(mask, path);
    (link.layer ?? this.svg!).append(group);
    Object.assign(link, { group, mask, cut, path });
  }
}

/**
 * The link with the lobe of each end at `pL` / `pR` of its growth (0: none, 1: joined). Each end
 * grows a lobe (half an ellipse as high as the link) from inside its round end, or from its edge:
 * at first hidden in the end, it stretches towards the other one; where both lobes are, they merge
 * smoothly (metaballs). At 1 the lobes reach so far that the neck is straight. Hollow corners
 * round the neck into the edges of the ends that go on above or under it.
 */
function drop(shape: Shape, pL: number, pR: number, cell: number, solid: [boolean, boolean]): string {
  const { l, r } = shape;
  const half = (shape.bottom - shape.top) / 2;
  if (half <= 0.5 || Math.max(pL, pR) <= 0.001) return '';
  const middle = (shape.top + shape.bottom) / 2;
  // Each lobe starts inside its end, where its edge is over the whole height of the link (the
  // centre of a round end; the edge itself if it is straight there), its top raised by the line
  // of the card (rise) included: no notch between the link and a round corner just above `top`
  const insetL = Math.max(edgeInset(l, 'right', shape.top - shape.rise), edgeInset(l, 'right', shape.bottom));
  const insetR = Math.max(edgeInset(r, 'left', shape.top - shape.riseRight), edgeInset(r, 'left', shape.bottom));
  const startL = l.right - insetL;
  const startR = r.left + insetR;
  if (startR <= startL) return '';
  // How far each lobe goes out of its end: the two meet at about 40% of the growth
  const gap = Math.max(r.left - l.right, cell);
  const reach = (p: number) => (p >= 1 ? Infinity : (0.75 * gap * p) / (1 - p));
  const outL = reach(pL);
  const outR = reach(pR);
  const lobe = (distance: number, reach: number) =>
    distance <= 0 ? 1 : distance >= reach ? 0 : Math.sqrt(1 - (distance / reach) ** 2);
  const height = (x: number) =>
    half * Math.min(1, Math.hypot(lobe(x - startL, insetL + outL), lobe(startR - x, insetR + outR)));

  // The top level with the left end where it shows its line above the link (rise): level up to
  // the right end if it goes that high, else down to the top of the link across the gap
  // (smoothly: a pixel at most, no step)
  const across = Math.max(r.left - l.right, 1);
  const lift = (x: number) => {
    const t = Math.min(1, Math.max(0, (x - l.right) / across));
    return shape.rise + (shape.riseRight - shape.rise) * t * t * (3 - 2 * t);
  };

  const top: Point[] = [];
  const bottom: Point[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const x = startL + ((startR - startL) * i) / SAMPLES;
    const h = height(x);
    top.push([x, middle - h - (lift(x) * h) / half]);
    bottom.push([x, middle + h]);
  }
  const shapes: Point[][] = [[...top, ...bottom.reverse()]];

  // Hollow corners where an end goes on above or under the link, within its visible part
  for (const side of [-1, 1] as const) {
    for (const end of ['left', 'right'] as const) {
      const box = end === 'left' ? l : r;
      const goesOn = side < 0 ? box.top < shape.top - 0.5 : box.bottom > shape.bottom + 0.5;
      if (!goesOn) continue;
      const edge = end === 'left' ? l.right : r.left;
      const line = middle + side * height(Math.min(startR, Math.max(startL, edge)));
      const range = end === 'left' ? shape.leftRange : shape.rightRange;
      const room = side < 0 ? line - range[0] : range[1] - line;
      const radius = Math.min(cell, 0.35 * (end === 'left' ? outL : outR), room);
      if (radius < 0.5) continue;
      const corner = cornerOf(box, end, side);
      const kept = solid[end === 'left' ? 0 : 1];
      const points = hollowCorner(edge, line, radius, corner, end === 'left' ? 1 : -1, side, half, kept);
      if (points) shapes.push(points);
    }
  }
  return shapes.map(polygon).join(' ');
}

/**
 * The link from a left end lower than the right one (a card under the end of the band of the
 * page, link option `elbow`): across, as high as the left end, to the far side of the right one,
 * then up into it, as wide as it. Each part grows from its end (`pL` / `pR` of its growth) with a
 * round tip, the one across from inside the round end of the left one, the one going down from
 * inside the right one (solid: its round corner is filled); they meet in the corner, round outside
 * (one cell). Then the inside of the corner rounds (hollow quarter circle of one cell), and so does
 * the white space beside the right end where it stops.
 */
function elbow(shape: Shape, pL: number, pR: number, cell: number): string {
  const { l, r, low } = shape;
  if (!low || Math.max(pL, pR) <= 0.001) return '';
  // Across as high as the left end as it shows: its line above its box too (rise)
  const top = low.top - shape.rise;
  const { bottom } = low;
  const shapes: Point[][] = [];

  // Once they have met (the end of the growth): the tips become the corner, round outside (one
  // cell at most), and the inside of the corner rounds
  const met = Math.min(1, Math.max(0, (Math.min(pL, pR) - 0.9) / 0.1));
  const width = r.right - r.left;
  const outside = Math.min(cell, width, bottom - top);

  // Across
  const startX = l.right - Math.min(cell, (l.right - l.left) / 2);
  const tipX = l.right + (r.right - l.right) * pL;
  const across = Math.min((bottom - top) / 2, cell, tipX - startX);
  if (tipX - startX > 0.5) {
    const corner = across + (outside - across) * met;
    shapes.push(boxPoints(startX, top, tipX, bottom, [0, across * (1 - met), corner, 0]));
  }

  // Down
  const startY = r.bottom - Math.min(cell, r.bottom - r.top);
  const tipY = r.bottom + (bottom - r.bottom) * pR;
  const down = Math.min(width / 2, tipY - startY);
  const corner = down + (outside - down) * met;
  if (tipY - startY > 0.5) shapes.push(boxPoints(r.left, startY, r.right, tipY, [0, 0, corner, down * (1 - met)]));

  const inner = Math.min(cell, r.left - l.right, top - r.top) * met;
  if (inner > 0.5) {
    const points = arc(r.left - inner, top - inner, inner, Math.PI / 2, 0);
    points.push([r.left + 1, top - inner], [r.left + 1, top + 1], [r.left - inner, top + 1]);
    shapes.push(points);
  }
  // The white space beside the right end, where it stops
  const beside = Math.min(cell, Math.max(0, tipY - r.bottom - corner));
  if (beside > 0.5) {
    const points = arc(r.right + beside, r.bottom + beside, beside, -Math.PI / 2, -Math.PI);
    points.push([r.right - 1, r.bottom + beside], [r.right - 1, r.bottom - 1], [r.right + beside, r.bottom - 1]);
    shapes.push(points);
  }
  return shapes.map(polygon).join(' ');
}

/**
 * The S (link option `bend`): across from the left end to the part going down (or up) between the
 * panels, then across into the right end: along the height of each end (where it shows), an end
 * much taller than the other one by a part as thin as the one going down. Round
 * outside where it turns (one cell at most), hollow inside (quarter circles of one cell at most).
 * Each end grows its part (`pL` / `pR` of its growth) with a round tip, from inside the end; they
 * meet halfway along the S, then it is whole. Worked out going down, turned upside down to go up
 */
function bendPath(shape: Shape, bend: Bend, pL: number, pR: number, cell: number): string {
  if (Math.max(pL, pR) <= 0.001) return '';
  const { l, r } = shape;
  const up = (bend.right.top + bend.right.bottom) / 2 < (bend.left.top + bend.left.bottom) / 2;
  // Upside down: y becomes -y (back at the end)
  const flip = (range: { top: number; bottom: number }) => (up ? { top: -range.bottom, bottom: -range.top } : range);
  const a = flip(bend.left);
  const c = flip(bend.right);
  const { x1, x2 } = bend;
  const startX = l.right - Math.min(cell, (l.right - l.left) / 2);
  const endX = r.left + Math.min(cell, (r.right - r.left) / 2);
  const width = x2 - x1;

  let shapes: Point[][];
  if (Math.min(pL, pR) >= 0.999) {
    // Whole: one outline, round outside, hollow inside where it turns
    const outerTop = Math.min(cell, width, Math.max(0, (c.top - a.top) / 2));
    const innerTop = Math.min(cell, Math.max(0, c.top - a.top - outerTop), endX - x2);
    // The part going down against the left end (columns close together, see Link.bend): the hollow
    // inside is the round corner of the end, so the pill under it (the next card, cut out of the
    // link) covers it: the grey fills the corner of that pill along its curve, no pinch between two
    // curves. It comes first, the round outside takes what is left
    const against = x1 - l.right < 0.5;
    const span = Math.max(0, c.bottom - a.bottom);
    const corner = Math.min(l.radii[up ? 1 : 2], span);
    const outerBottom = Math.min(cell, width, against ? span - corner : span / 2);
    const innerBottom = against ? corner : Math.min(cell, Math.max(0, span - outerBottom), x1 - startX);
    shapes = [
      [
        [startX, a.top],
        ...arc(x2 - outerTop, a.top + outerTop, outerTop, -Math.PI / 2, 0),
        ...arc(x2 + innerTop, c.top - innerTop, innerTop, Math.PI, Math.PI / 2),
        [endX, c.top],
        [endX, c.bottom],
        ...arc(x1 + outerBottom, c.bottom - outerBottom, outerBottom, Math.PI / 2, Math.PI),
        ...arc(x1 - innerBottom, a.bottom + innerBottom, innerBottom, 0, -Math.PI / 2),
        [startX, a.bottom],
      ],
    ];
  } else {
    // Growing (or breaking): each end its part, along the S, with a round tip
    const acrossLeft = x2 - startX;
    const acrossRight = endX - x1;
    const down = Math.max(0, c.top - a.bottom);
    const half = (acrossLeft + acrossRight + down) / 2;
    shapes = [];
    const grownL = pL * half;
    const tipL = Math.min(x2, startX + grownL);
    const roundL = Math.min(cell, (a.bottom - a.top) / 2, tipL - startX);
    if (tipL - startX > 0.5) shapes.push(boxPoints(startX, a.top, tipL, a.bottom, [0, roundL, roundL, 0]));
    if (grownL > acrossLeft) {
      const tip = Math.min(c.bottom, a.bottom + grownL - acrossLeft);
      const round = Math.min(width / 2, (tip - a.top) / 2);
      shapes.push(boxPoints(x1, a.top, x2, tip, [0, Math.min(cell, width, (tip - a.top) / 2), round, round]));
    }
    const grownR = pR * half;
    const tipR = Math.max(x1, endX - grownR);
    const roundR = Math.min(cell, (c.bottom - c.top) / 2, endX - tipR);
    if (endX - tipR > 0.5) shapes.push(boxPoints(tipR, c.top, endX, c.bottom, [roundR, 0, 0, roundR]));
    if (grownR > acrossRight) {
      const tip = Math.max(a.top, c.top - (grownR - acrossRight));
      const round = Math.min(width / 2, (c.bottom - tip) / 2);
      shapes.push(boxPoints(x1, tip, x2, c.bottom, [round, round, 0, Math.min(cell, width, (c.bottom - tip) / 2)]));
    }
  }
  if (up) shapes = shapes.map((points) => points.map(([x, y]): Point => [x, -y]));
  return shapes.map(polygon).join(' ');
}

/** Points of an arc of a circle, from one angle to another (radians, y down) */
function arc(cx: number, cy: number, radius: number, from: number, to: number): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= 12; i++) {
    const angle = from + ((to - from) * i) / 12;
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return points;
}

/** Outline of a box with round corners (top left, top right, bottom right, bottom left) */
function boxPoints(
  left: number,
  top: number,
  right: number,
  bottom: number,
  [tl, tr, br, bl]: [number, number, number, number],
): Point[] {
  return [
    ...arc(left + tl, top + tl, tl, Math.PI, 1.5 * Math.PI),
    ...arc(right - tr, top + tr, tr, -Math.PI / 2, 0),
    ...arc(right - br, bottom - br, br, 0, Math.PI / 2),
    ...arc(left + bl, bottom - bl, bl, Math.PI / 2, Math.PI),
  ];
}

/**
 * A hollow corner of `radius` joining the neck (its edge on the line y = `line`) to the edge of
 * an end at x = `edge`, straight or along its round corner. Worked out in a frame where u goes
 * from the edge into the gap (`dirX`) and v from the line away from the neck (`dirY`); it goes on
 * into the end and into the neck, so no light seam shows: under its round corner when the end is
 * cut out with it, else only 1px (the band of a page: never past it, over what is next to it).
 */
function hollowCorner(
  edge: number,
  line: number,
  radius: number,
  corner: { radius: number; centre: number },
  dirX: 1 | -1,
  dirY: 1 | -1,
  depth: number,
  solid: boolean,
): Point[] | null {
  const at = (u: number, v: number): Point => [edge + dirX * u, line + dirY * v];
  // Centre of the round corner of the end, from the line (beyond it: positive)
  const cornerV = (corner.centre - line) * dirY;
  let centreU: number;
  let touch: Point;
  if (radius <= cornerV) {
    // Along the straight edge
    centreU = radius;
    touch = [0, radius];
  } else {
    // Along the round corner (outside it)
    const d = corner.radius + radius;
    const dv = radius - cornerV;
    if (dv >= d) return null;
    centreU = -corner.radius + Math.sqrt(d * d - dv * dv);
    if (centreU < 0) return null;
    const k = radius / d;
    touch = [centreU + (-corner.radius - centreU) * k, radius + (cornerV - radius) * k];
  }
  // From the line to the edge, the short way round the hollow
  const start = -Math.PI / 2;
  let sweep = Math.atan2(touch[1] - radius, touch[0] - centreU) - start;
  if (sweep > Math.PI) sweep -= 2 * Math.PI;
  if (sweep < -Math.PI) sweep += 2 * Math.PI;
  const points: Point[] = [];
  for (let i = 0; i <= 12; i++) {
    const angle = start + (sweep * i) / 12;
    points.push(at(centreU + radius * Math.cos(angle), radius + radius * Math.sin(angle)));
  }
  const inside = solid ? Math.min(touch[0], 0) - 1 : -corner.radius - 1;
  points.push(at(inside, touch[1]), at(inside, -depth), at(centreU, -depth));
  return points;
}

/** How far the edge of a box facing `side` is inside its box at the height y (round corners) */
function edgeInset(box: LinkBox, facing: 'left' | 'right', y: number): number {
  const [top, bottom] = facing === 'right' ? [box.radii[1], box.radii[2]] : [box.radii[0], box.radii[3]];
  const round = (radius: number, dy: number) => radius - Math.sqrt(Math.max(0, radius * radius - dy * dy));
  if (y < box.top + top) return round(top, box.top + top - y);
  if (y > box.bottom - bottom) return round(bottom, y - (box.bottom - bottom));
  return 0;
}

/** The round corner of an end on the side of the link, above (-1) or under (1) it */
function cornerOf(box: LinkBox, end: 'left' | 'right', side: -1 | 1): { radius: number; centre: number } {
  const radius = end === 'left' ? box.radii[side < 0 ? 1 : 2] : box.radii[side < 0 ? 0 : 3];
  return { radius, centre: side < 0 ? box.top + radius : box.bottom - radius };
}

/** A closed outline, always drawn the same way round, so all of them make one filled shape */
function polygon(points: Point[]): string {
  let area = 0;
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    area += x * ny - nx * y;
  });
  const ordered = area < 0 ? [...points].reverse() : points;
  return 'M' + ordered.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' L') + ' Z';
}

/** Outline of a box (with its corners), `inset` px inside it */
function roundedRect(box: LinkBox, inset: number): string {
  const l = box.left + inset;
  const t = box.top + inset;
  const r = box.right - inset;
  const b = box.bottom - inset;
  const max = Math.max(0, Math.min(r - l, b - t) / 2);
  const [tl, tr, br, bl] = box.radii.map((radius) => Math.max(0, Math.min(radius - inset, max)));
  return (
    `M${l + tl},${t} H${r - tr} A${tr},${tr} 0 0 1 ${r},${t + tr} V${b - br} ` +
    `A${br},${br} 0 0 1 ${r - br},${b} H${l + bl} A${bl},${bl} 0 0 1 ${l},${b - bl} V${t + tl} ` +
    `A${tl},${tl} 0 0 1 ${l + tl},${t} Z`
  );
}

/**
 * On the pixels of the screen, as the browser draws a box: an element at a fraction of a pixel (a
 * centred invoice, a cell fitted to the window) has its border drawn on the nearest pixel; the link
 * cut on the exact edge would leave a light seam between them
 */
function snap(value: number): number {
  const ratio = window.devicePixelRatio || 1;
  return Math.round(value * ratio) / ratio;
}

/**
 * How far the link goes over the edge of an end (LinkEnd.overlap), plus one pixel of the screen
 * when it does: the browser rounds the card to its pixels in its own way (a tile at a fraction of a
 * pixel, a scale of 125 % or 150 %), up to one pixel from where the link is cut (snap). With only
 * the `overlap`, their soft edges could then fall on the same pixel: a light seam along the round
 * corners of the card shown
 */
function overlapPx(end: LinkEnd): number {
  const overlap = end.overlap ?? 0;
  return overlap > 0 ? overlap + 1 / (window.devicePixelRatio || 1) : 0;
}

function boxOf(end: LinkEnd): LinkBox {
  if (end.box) return end.box();
  const rect = end.element.getBoundingClientRect();
  const style = getComputedStyle(end.element);
  const radius = (property: string) => radiusPx(style.getPropertyValue(property), rect);
  return {
    left: snap(rect.left),
    top: snap(rect.top),
    right: snap(rect.right),
    bottom: snap(rect.bottom),
    radii: [
      radius('border-top-left-radius'),
      radius('border-top-right-radius'),
      radius('border-bottom-right-radius'),
      radius('border-bottom-left-radius'),
    ],
  };
}

/**
 * The box an element draws: a pill sharing its line with its neighbours (shared-border) draws it
 * one line out at the top and on the left, its round corners there one line wider
 */
function drawnBox(element: HTMLElement): LinkBox {
  const box = boxOf({ element });
  const out = sharedLineOut(element);
  if (!out) return box;
  const [tl, tr, br, bl] = box.radii;
  return { ...box, left: box.left - out, top: box.top - out, radii: [tl + out, tr, br, bl] };
}

/** How far out of its border box a pill draws its shared line (shared-border); 0 for others */
function sharedLineOut(element: HTMLElement): number {
  const style = getComputedStyle(element);
  if (!style.getPropertyValue('--shared-border-width').trim()) return 0;
  const line = getComputedStyle(element, '::after');
  if (line.content === 'none' || line.position !== 'absolute' || line.borderTopStyle !== 'solid') return 0;
  return Math.max(0, -parseFloat(line.top) - parseFloat(style.borderTopWidth));
}

/**
 * Where the text of an element is (a title as wide as its panel, its words in the middle): only
 * that is cut out of a link passing under it, not the whole width of the title
 */
function textBox(element: HTMLElement): LinkBox {
  const range = document.createRange();
  range.selectNodeContents(element);
  const rect = range.getBoundingClientRect();
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, radii: [0, 0, 0, 0] };
}

/** What is at a point, or its nearest parent, that draws a shared line (not one holding `end`) */
function sharedLinePill(hit: HTMLElement, end: HTMLElement): HTMLElement | null {
  for (let element: HTMLElement | null = hit; element && !element.contains(end); element = element.parentElement) {
    if (sharedLineOut(element)) return element;
  }
  return null;
}

/**
 * A child of `element` at (x, y) drawing a shared line, e.g. an inert line in its wrapper. Never
 * the end itself: its edge at a fraction of a pixel, the point half a pixel past its snapped edge
 * is still on it; cut out on its exact edge, it would undo its `overlap` (a light seam along its
 * round corners)
 */
function sharedLineChild(element: HTMLElement, x: number, y: number, end: HTMLElement): HTMLElement | null {
  for (const child of Array.from(element.children)) {
    if (!(child instanceof HTMLElement) || child.contains(end) || !sharedLineOut(child)) continue;
    const rect = child.getBoundingClientRect();
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return child;
  }
  return null;
}

/** Watched: where the element is, and its size (only its position for a shape given by `box`) */
function positionOf(end: LinkEnd): number[] {
  const rect = end.element.getBoundingClientRect();
  return end.box ? [rect.left, rect.top, rect.width] : [rect.left, rect.top, rect.width, rect.height];
}

/** "32px", "32px 16px" (the first one), "50%" (of the smaller side) */
function radiusPx(value: string, rect: DOMRect): number {
  const first = value.trim().split(/\s+/)[0] ?? '0';
  const amount = parseFloat(first) || 0;
  const px = first.endsWith('%') ? (amount / 100) * Math.min(rect.width, rect.height) : amount;
  return Math.min(px, rect.width / 2, rect.height / 2);
}

/**
 * The box that shows of what is at a point: the hit element or its nearest parent with a
 * background or a border (not one holding `end`); else the hit itself if it is text or an icon (a
 * box without anything inside it), never an empty area
 */
function shownBox(hit: HTMLElement, end: HTMLElement): HTMLElement | null {
  for (let element: HTMLElement | null = hit; element && !element.contains(end); element = element.parentElement) {
    if (shows(element)) return element;
  }
  return hit.childElementCount === 0 ? hit : null;
}

function shows(element: HTMLElement): boolean {
  const style = getComputedStyle(element);
  if (style.backgroundImage !== 'none') return true;
  if (!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor)) return true;
  return hasBorder(style);
}

/** What is at a point, or its nearest parent, with a border (not one holding `end`) */
function borderedBox(hit: HTMLElement, end: HTMLElement): HTMLElement | null {
  for (let element: HTMLElement | null = hit; element && !element.contains(end); element = element.parentElement) {
    if (hasBorder(getComputedStyle(element))) return element;
  }
  return null;
}

function hasBorder(style: CSSStyleDeclaration): boolean {
  return (['Top', 'Right', 'Bottom', 'Left'] as const).some(
    (side) => parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none',
  );
}

/** The areas that cut an element: its scrolling ancestors, nearest first */
function clipsOf(element: HTMLElement): HTMLElement[] {
  const clips: HTMLElement[] = [];
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowY !== 'visible') clips.push(parent);
  }
  return clips;
}

/** The visible part across (left, right) of what the areas cut: for a vertical link */
function visibleColumns(clips: HTMLElement[]): [number, number] {
  let left = 0;
  let right = window.innerWidth;
  for (const clip of clips) {
    const rect = clip.getBoundingClientRect();
    left = Math.max(left, rect.left);
    right = Math.min(right, rect.right);
  }
  return [left, right];
}

/** A box turned a quarter round (x and y swapped): its corners mirrored across the diagonal */
function transpose(box: LinkBox): LinkBox {
  const [tl, tr, br, bl] = box.radii;
  return { left: box.top, top: box.left, right: box.bottom, bottom: box.right, radii: [tl, bl, br, tr] };
}

/** A path of points (polygon) turned back: x and y swapped */
function transposePath(d: string): string {
  return d.replace(/(-?[\d.]+),(-?[\d.]+)/g, '$2,$1');
}

function visibleRange(clips: HTMLElement[]): [number, number] {
  let top = 0;
  let bottom = window.innerHeight;
  for (const clip of clips) {
    const rect = clip.getBoundingClientRect();
    top = Math.max(top, rect.top);
    bottom = Math.min(bottom, rect.bottom);
  }
  return [top, bottom];
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function cellSize(): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell-size')) || 32;
}

/**
 * The part of an end (where it shows) that the S goes across from: `height` high, at its top when
 * the other end is higher, else at its bottom
 */
function facingPart(
  end: { top: number; bottom: number },
  other: { top: number; bottom: number },
  height: number,
): { top: number; bottom: number } {
  return other.top + other.bottom < end.top + end.bottom
    ? { top: end.top, bottom: end.top + height }
    : { top: end.bottom - height, bottom: end.bottom };
}
