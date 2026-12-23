import Image, { type StaticImageData } from "next/image";

type Props = {
  /** A built-in picture, or the address of one the owner sent. */
  src: StaticImageData | string;
  /** Empty when the text beside the photo already says it all. */
  alt: string;
  sizes: string;
  className?: string;
  /** Part of the picture to keep in view when it is cropped, e.g. "50% 20%". */
  position?: string;
};

/** Photograph filling a frame whose size comes from `className`. */
export function Photo({ src, alt, sizes, className = "", position }: Props) {
  return (
    <span className={`photo block ${className}`}>
      <Image src={src} alt={alt} fill sizes={sizes} placeholder={typeof src === "string" ? "empty" : "blur"} className="object-cover" style={position ? { objectPosition: position } : undefined} />
    </span>
  );
}
