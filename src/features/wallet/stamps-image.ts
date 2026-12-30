/** Size Google recommends for the wide picture of a loyalty card. */
export const WIDTH = 1032;
export const HEIGHT = 812;

const PADDING = 56;
const GAP = 34;

// Same drawings as the card of the site (components/loyalty/stamp-card.tsx), in a 24 x 24 box.
const SCISSORS =
  '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>';
const GIFT =
  '<path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8S10.5 3 7.8 3a2.5 2.5 0 0 0 0 5H12zm0 0s1.5-5 4.2-5a2.5 2.5 0 0 1 0 5H12z"/>';

/** Public address of the picture. It changes with every stamp, so no phone keeps an old one. */
export const stampsImagePath = (stamps: number, required: number) => `/api/wallet/stamps/${stamps}-${required}.png`;

/** Reads "3-10.png"; null for anything a shop cannot have (2 to 20 stamps, see the database). */
export function parseStamps(file: string): { stamps: number; required: number } | null {
  const match = /^(\d{1,2})-(\d{1,2})\.png$/.exec(file);
  if (!match) return null;
  const [stamps, required] = [Number(match[1]), Number(match[2])];
  return required >= 2 && required <= 20 && stamps <= required ? { stamps, required } : null;
}

/** Stamps per row, the longest rows in the middle: 10 gives 3, 4, 3. */
function rowSizes(total: number, rows: number): number[] {
  const sizes = Array.from({ length: rows }, () => Math.floor(total / rows));
  const middle = (rows - 1) / 2;
  const fromMiddle = sizes.map((_, i) => i).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  for (const row of fromMiddle.slice(0, total % rows)) sizes[row]!++;
  return sizes;
}

/** The arrangement that gives the largest stamps. */
function layout(total: number) {
  const options = Array.from({ length: total }, (_, i) => {
    const rows = i + 1;
    const columns = Math.ceil(total / rows);
    const size = Math.min((WIDTH - 2 * PADDING - (columns - 1) * GAP) / columns, (HEIGHT - 2 * PADDING - (rows - 1) * GAP) / rows);
    return { rows, size: Math.min(size, 300) };
  });
  const { rows, size } = options.reduce((best, option) => (option.size > best.size ? option : best));
  const top = (HEIGHT - rows * size - (rows - 1) * GAP) / 2;
  const centers = rowSizes(total, rows).flatMap((count, row) => {
    const left = (WIDTH - count * size - (count - 1) * GAP) / 2;
    return Array.from({ length: count }, (_, column) => ({
      x: left + column * (size + GAP) + size / 2,
      y: top + row * (size + GAP) + size / 2,
    }));
  });
  return { size, centers };
}

/** The stamps as an SVG: a gold coin each, an empty circle for the missing ones, a gift on the last place. */
export function stampsSvg(stamps: number, required: number): string {
  const { size, centers } = layout(required);
  const radius = size / 2;
  const drawing = (content: string, x: number, y: number, color: string) =>
    `<g transform="translate(${x - radius / 2} ${y - radius / 2}) scale(${radius / 24})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${content}</g>`;
  const places = centers.map(({ x, y }, i) => {
    const last = i === required - 1;
    if (i < stamps) {
      return (
        `<circle cx="${x}" cy="${y}" r="${radius}" fill="url(#coin)"/>` +
        `<circle cx="${x}" cy="${y}" r="${radius - 5}" fill="none" stroke="#0c0b0a" stroke-opacity="0.25" stroke-width="10"/>` +
        drawing(last ? GIFT : SCISSORS, x, y, "#0c0b0a")
      );
    }
    return (
      `<circle cx="${x}" cy="${y}" r="${radius - 2}" fill="none" stroke="#d6a64f" stroke-opacity="0.6" stroke-width="4" stroke-dasharray="12 10"/>` +
      (last ? drawing(GIFT, x, y, "#9b958b") : "")
    );
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">` +
    `<defs><radialGradient id="coin" cx="0.32" cy="0.28" r="0.95"><stop offset="0" stop-color="#f6e2b0"/><stop offset="0.35" stop-color="#e8c98d"/><stop offset="0.68" stop-color="#d6a64f"/><stop offset="1" stop-color="#8f6a30"/></radialGradient></defs>` +
    `${places.join("")}</svg>`
  );
}
