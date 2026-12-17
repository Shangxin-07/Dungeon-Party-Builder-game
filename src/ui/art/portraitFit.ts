/**
 * Headgear that covers the hair: hoods, helms and hats (M8.10). Hair drawn
 * under them pokes out round the edges, so it's left off. Circlets (9, 11),
 * the porter's headband (14) and the fur collar (15) keep the hair.
 */
const HIDES_HAIR = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13]);

/**
 * The heads aren't all built alike: wide heads (1, 5) reach further out, ears
 * and mouths and eyes sit a pixel or two apart (M8.34, measured against
 * Mike's marked-up grids). Details that follow one of them move with it, in
 * 96px cell pixels, by head: [dx per head] and [dy per head].
 */
const WIDE_DX = [0, 2, 0, 0, 0, 2, 0, 0];
const EAR_DX = [0, 1, 1, 0, -2, 4, -1, -1];
const NOSE_DY = [0, -2, 2, 0, 1, -1, 2, 1];
const LIP_DY = [0, -2, 1, -1, 0, -3, 0, 0];
const EYE_DY = [0, -2, 2, 0, -2, 0, 0, 0];
const NONE = [0, 0, 0, 0, 0, 0, 0, 0];
const FOLLOWS: Record<string, [number[], number[]]> = {
  "extras:1": [WIDE_DX, NONE], // cheek scar
  "extras:3": [NONE, NOSE_DY], // nose ring
  "extras:6": [EAR_DX, NONE], // earring
  "injuries:2": [NONE, EYE_DY], // black eye
  "injuries:3": [NONE, LIP_DY], // cut lip
};
// Width adjustments in 96px artwork coordinates, centred on the nose.
// The jaw varies more than the skull. Full collars must still span the frame.
const SKULL = [0, 4, 0, 0, -4, 6, -2, -2];
const JAW = [0, 8, 0, 0, -8, 12, -6, -4];

type Layer = "heads" | "hair" | "beards" | "extras" | "injuries" | "hats";

// A few atlas cells contain separate headgear and clothing. The cut follows
// the cheek guards where they meet the collar, in 96px sprite coordinates.
const SEAMS: Partial<Record<number, number[][]>> = {
  0: [[0, 67], [25, 67], [28, 64], [28, 61], [73, 61], [73, 65], [76, 67], [96, 67]],
  1: [[0, 68], [27, 68], [27, 66], [67, 66], [67, 68], [96, 68]],
  3: [[0, 52], [96, 52]],
  9: [[0, 44], [96, 44]],
  11: [[0, 44], [96, 44]],
  12: [[0, 61], [96, 61]],
};

function garmentClip(cell: number, shoulders: boolean) {
  const seam = SEAMS[cell];
  if (!seam) return undefined;
  // Omit the detached patch above the red hat.
  const edge = shoulders ? "100% 100%, 0 100%" : cell === 3
    ? "100% 8%, 82% 8%, 82% 0, 0 0" : "100% 0, 0 0";
  const line = seam.map(([x, y]) => (x! * 100 / 96) + "% " + (y! * 100 / 96) + "%");
  return "polygon(" + line.join(", ") + ", " + edge + ")";
}

export function portraitLayers(f: {
  head: number; hair?: number; hat?: number; beard?: number; extra?: number; injury?: number;
}) {
  const parts: { layer: Layer; cell: number; shoulders?: boolean }[] = [{ layer: "heads", cell: f.head }];
  const covered = f.hat !== undefined && HIDES_HAIR.has(f.hat);
  if (f.extra !== undefined && !(f.extra === 6 && covered))
    parts.push({ layer: "extras", cell: f.extra });
  // Bruises and cuts sit on skin, wraps and slings go over the hair.
  const wrap = f.injury === 0 || f.injury === 1 || f.injury === 4 || f.injury === 5;
  if (f.injury !== undefined && !wrap) parts.push({ layer: "injuries", cell: f.injury });
  if (f.hat !== undefined && SEAMS[f.hat])
    parts.push({ layer: "hats", cell: f.hat, shoulders: true });
  if (f.beard !== undefined) parts.push({ layer: "beards", cell: f.beard });
  if (f.hair !== undefined && !covered) parts.push({ layer: "hair", cell: f.hair });
  if (f.injury !== undefined && wrap) parts.push({ layer: "injuries", cell: f.injury });
  if (f.hat !== undefined) parts.push({ layer: "hats", cell: f.hat });
  return parts;
}

// The pointed goatee starts at row 42, above every nose. Fit its top
// just below the nostrils and its two sides to the jaw, then the chin.
const GOATEE_WIDTH = [110, 122, 112, 110, 98, 144, 100, 104];
const BELOW_NOSE = [52, 50, 54, 51, 52, 50, 53, 52];

// Strap begins at row 68. Keep the buckle in frame on low shoulders.
const SHOULDER_TOP = [75, 73, 74, 77, 79, 72, 79, 77];
// The bruise runs from the right cheek down to the centre of the chin.
const CHIN_BOTTOM = [71, 71, 73, 71, 72, 74, 71, 72];
const BRUISE_WIDTH = [94, 106, 92, 90, 82, 112, 84, 86];

export function portraitFit(
  layer: Layer,
  cell: number,
  head: number,
  shoulders = false,
) {
  const skull = SKULL[head]!;
  const jaw = JAW[head]!;
  const brow = Math.min(0, EYE_DY[head]!);
  let width = 96, height = 96, x = 0, y = 0;
  if (layer === "hair") {
    width += skull;
    y = brow;
  } else if (layer === "beards" && cell === 4) {
    width += skull;
    y = BELOW_NOSE[head]! - 43;
  } else if (layer === "beards" && cell === 5) {
    width = GOATEE_WIDTH[head]!;
    height = head === 5 ? 106 : 88;
    y = BELOW_NOSE[head]! - Math.round(42 * height / 96);
  } else if (layer === "beards") {
    width += jaw;
    y = LIP_DY[head]!;
    if (cell === 3 || cell === 6) height -= y;
  } else if (layer === "hats" && shoulders) {
    // Broader necks need both a wider opening and more room below the chin.
    const wide = head === 1 || head === 5;
    width = (cell === 9 || cell === 11 ? 108 : 116) + jaw;
    x = cell === 0 ? -1 : 1;
    y = (cell === 9 || cell === 11 ? 14 : cell === 1 ? 4 : 7) + (wide ? 3 : 0);
  } else if (layer === "hats" && cell === 15) {
    width = 166;
    height = 168;
    y = 96 - height;
  } else if (layer === "hats" && cell === 0) {
    width = 112 + skull;
    x = -2;
    y = -6 + brow;
    height = 104;
  } else if (layer === "hats" && cell === 3) {
    width = 104 + skull;
    y = -4 + brow;
  } else if (layer === "hats" && (cell === 9 || cell === 11)) {
    width = 92 + skull;
    x = -1;
    y = -5 + brow;
  } else if (layer === "hats" && cell === 12) {
    width = 116 + skull;
    height = 101;
    y = -4 + brow;
  } else if (layer === "hats") {
    // Raise low rims clear of the pupils. Anchor full outfits at the hem.
    const lift = ([1, 2, 5].includes(cell) ? 3 : 0) - brow;
    y = -lift;
    if (cell === 14) width += skull;
    else {
      height += lift;
      width += Math.max(0, skull);
    }
  } else if (layer === "injuries" && cell === 4) {
    x = WIDE_DX[head]! - 2;
    // Place the bottom of the buckle (row 94) at the frame edge.
    height = (96 - SHOULDER_TOP[head]!) * 96 / (94 - 68);
    y = SHOULDER_TOP[head]! - 68 * height / 96;
  } else if (layer === "injuries" && cell === 7) {
    width = BRUISE_WIDTH[head]!;
    x = -3;
    y = CHIN_BOTTOM[head]! - 70;
  } else if (layer === "extras" || layer === "injuries") {
    const follow = FOLLOWS[layer + ":" + cell];
    if (follow) {
      x = follow[0][head]!;
      y = follow[1][head]!;
    } else if (layer === "extras") {
      width += skull;
      y = EYE_DY[head]!;
    } else {
      width += cell === 6 ? jaw : skull;
      if (cell === 1) y = EYE_DY[head]!;
    }
  }
  const clipPath = layer === "hats" ? garmentClip(cell, shoulders) : undefined;
  return { x: x + (96 - width) / 2, y, width, height, clipPath };
}
