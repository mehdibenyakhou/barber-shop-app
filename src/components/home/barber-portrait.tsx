import { Photo } from "@/components/ui/photo";
import { barberPortraits } from "@/features/home/photos";

type Props = { id: string; name: string; className?: string; sizes: string };

/** The barber's portrait, or their initial set large while the shop has not supplied one. */
export function BarberPortrait({ id, name, className = "", sizes }: Props) {
  const portrait = barberPortraits[id];
  if (portrait) return <Photo src={portrait} alt="" sizes={sizes} position="50% 20%" className={className} />;
  return (
    <span aria-hidden className={`@container relative block overflow-hidden bg-surface-raised ${className}`}>
      <span className="display absolute inset-0 grid place-items-center text-[72cqw] leading-none text-gold/80 transition-colors duration-500 group-hover:text-gold">
        {[...name.trim()][0]?.toLocaleUpperCase()}
      </span>
    </span>
  );
}
