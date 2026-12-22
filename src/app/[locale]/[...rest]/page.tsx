import { notFound } from "next/navigation";

/** Any address no other route matches: shows the translated not-found page of this language. */
export default function UnknownPage() {
  notFound();
}
