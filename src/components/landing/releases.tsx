import { RELEASES } from "@/lib/releases";

const SHOWN = 3;
const RELEASES_URL = "https://github.com/kushal1o1/ZeroRelay/releases";

/** Timeline of the latest versions. */
export function Releases() {
  return (
    <>
      <ol className="border-l border-border">
        {RELEASES.slice(0, SHOWN).map((release, i) => (
          <li key={release.version} className="relative pb-10 pl-6 last:pb-0 md:pl-8">
            <span
              aria-hidden="true"
              className={`absolute -left-[5.5px] top-1.5 size-2.5 rounded-full border border-signal ${
                i === 0 ? "bg-signal" : "bg-background"
              }`}
            />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <a
                href={`${RELEASES_URL}/tag/v${release.version}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono font-semibold text-foreground underline-offset-4 hover:underline"
              >
                v{release.version}
              </a>
              <span>{release.date}</span>
              {i === 0 && (
                <span className="rounded-full border border-border bg-card px-2 py-0.5 text-xs text-foreground">
                  Latest
                </span>
              )}
            </div>
            <h3 className="mt-2 text-lg font-semibold">{release.title}</h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed text-muted-foreground">
              {release.highlights.map(({ text, suggestedBy }) => (
                <li key={text}>
                  {text}
                  {suggestedBy && (
                    <span className="text-xs">
                      {" "}
                      Suggested by{" "}
                      <a
                        href={`https://github.com/${suggestedBy}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-foreground underline-offset-4 hover:underline"
                      >
                        @{suggestedBy}
                      </a>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p className="mt-10 text-center">
        <a
          href={RELEASES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          See all releases on GitHub →
        </a>
      </p>
    </>
  );
}
