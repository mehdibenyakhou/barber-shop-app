import type { CardProgress } from "@/features/loyalty/card";

type Props = { shopName: string; clientName: string; reward: string; progress: CardProgress; label: string };

/** The loyalty card: a gold disc per stamp, a gift on the last place. */
export function StampCard({ shopName, clientName, reward, progress, label }: Props) {
  return (
    <section className="stamp-card flex flex-col gap-5 rounded-3xl p-5 sm:p-7" aria-label={label} data-testid="stamp-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-gold-light">{shopName}</p>
          <p className="truncate text-sm text-neutral-600">{clientName}</p>
        </div>
        <p className="text-2xl font-bold text-gold-light tabular-nums" dir="ltr" data-testid="stamp-count">
          {progress.stamps}/{progress.required}
        </p>
      </div>
      <ol className="grid grid-cols-5 gap-2.5 sm:gap-3" aria-hidden="true">
        {Array.from({ length: progress.required }, (_, i) => {
          const stamped = i < progress.stamps;
          const last = i === progress.required - 1;
          return (
            <li
              key={i}
              className={`stamp ${stamped ? "stamp-on" : ""}`}
              style={stamped ? { animationDelay: `${i * 60}ms` } : undefined}
              data-testid={stamped ? "stamp" : undefined}
            >
              {last ? <GiftIcon /> : stamped ? <ScissorsIcon /> : <span className="text-sm">{i + 1}</span>}
            </li>
          );
        })}
      </ol>
      <p className="border-t border-gold/25 pt-4 text-center font-medium" data-testid="reward">
        {reward}
      </p>
    </section>
  );
}

const icon = "size-1/2 fill-none stroke-current";

function ScissorsIcon() {
  return (
    <svg viewBox="0 0 24 24" className={icon} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg viewBox="0 0 24 24" className={icon} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8S10.5 3 7.8 3a2.5 2.5 0 0 0 0 5H12zm0 0s1.5-5 4.2-5a2.5 2.5 0 0 1 0 5H12z" />
    </svg>
  );
}
