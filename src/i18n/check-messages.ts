export type MessageTree = { [key: string]: string | MessageTree };

/** Flattens a nested message object into dot-separated keys. */
export function flattenKeys(tree: MessageTree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [path] : flattenKeys(value, path);
  });
}

/** Keys present in `reference` but missing in `candidate`, and keys only in `candidate`. */
export function diffKeys(reference: MessageTree, candidate: MessageTree) {
  const ref = new Set(flattenKeys(reference));
  const cand = new Set(flattenKeys(candidate));
  return {
    missing: [...ref].filter((k) => !cand.has(k)).sort(),
    extra: [...cand].filter((k) => !ref.has(k)).sort(),
  };
}

/** Keys whose value is empty or only whitespace. */
export function emptyValues(tree: MessageTree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") return value.trim() === "" ? [path] : [];
    return emptyValues(value, path);
  });
}
