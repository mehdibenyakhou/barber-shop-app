/** Family of a service, read from its name: picks its photo and its default description. */
export const SERVICE_KINDS = ["cutBeard", "kids", "shave", "fade", "beard", "care", "cut"] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

const PATTERNS: [ServiceKind, RegExp][] = [
  ["kids", /enfant|gar[cç]on|junior|kid|child|boy/i],
  ["shave", /rasage|shav/i],
  ["fade", /d[ée]grad[ée]|fade|taper/i],
  ["beard", /barbe|beard|moustache/i],
  ["care", /soin|visage|masque|facial|face|care|spa|color|couleur/i],
];

export function serviceKind(service: { name_fr: string; name_en: string }): ServiceKind {
  const name = `${service.name_fr} ${service.name_en}`;
  if (/barbe|beard/i.test(name) && /coupe|cut|d[ée]grad/i.test(name)) return "cutBeard";
  return PATTERNS.find(([, pattern]) => pattern.test(name))?.[0] ?? "cut";
}
