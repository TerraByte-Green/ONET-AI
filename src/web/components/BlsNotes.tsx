import type { BlsReleaseInfo, OewsMatch } from "@/lib/bls";
import { formatWage, TOP_CODE_ANNUAL, TOP_CODE_HOURLY } from "@/lib/bls-metrics";
import type { ReleaseInfo } from "@/lib/onet";

/** Shown when a job has no OEWS match (e.g. military). */
export function NoBlsEstimate({ title }: { title: string }) {
  return (
    <p className="tbg-prose">
      No BLS estimate for {title}. BLS does not publish employment or wages for some jobs, such as military jobs.
    </p>
  );
}

/**
 * "BLS reports this job as part of <group>". Covers OEWS aggregate codes and
 * O*NET specialties (codes not ending in .00), which share the numbers of
 * their parent SOC code. Renders nothing when the job has its own estimate.
 */
export function BlsGroupNote({ code, match, className = "" }: { code: string; match: OewsMatch; className?: string }) {
  if (match.match_type === "direct" && code.endsWith(".00")) return null;
  return (
    <p className={`tbg-prose ${className}`}>
      BLS reports this job as part of {match.occ_title} ({match.occ_code}). The numbers below are for that whole group.
    </p>
  );
}

/** Sources with versions, and what each marker in the tables, map and CSV means. */
export function BlsDataNotes({ onet, bls }: { onet: ReleaseInfo | null; bls: BlsReleaseInfo | null }) {
  const markers: [string, string][] = [
    ["Not released", "BLS withheld the number, usually to protect employers' privacy or because the estimate was not reliable enough."],
    ["No estimate", "BLS published no number for this job in this area."],
    [
      `At least ${formatWage("annual", TOP_CODE_ANNUAL)}`,
      `BLS does not publish exact wages at or above ${formatWage("annual", TOP_CODE_ANNUAL)} a year or ${formatWage("hourly", TOP_CODE_HOURLY)} an hour.`,
    ],
    ["Hourly wage only, annual wage only", "BLS released only that kind of wage for this job."],
  ];
  return (
    <div className="tbg-prose flex flex-col gap-4">
      <dl className="flex flex-col gap-2">
        {markers.map(([term, meaning]) => (
          <div key={term}>
            <dt className="font-medium">{term}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
      <p>
        States or areas missing from a table have no published estimate for the job. In CSV files, numbers BLS withheld
        or capped are blank and the notes column says why.
      </p>
      <p>
        BLS groups some jobs together. When it does, a note above the numbers names the group. Estimates count wage and
        salary workers, not self-employed people.
      </p>
      <div>
        <h3 className="mb-2">Sources</h3>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Employment and wages:{" "}
            <a href={bls?.source_url ?? "https://www.bls.gov/oes/tables.htm"}>
              Occupational Employment and Wage Statistics (OEWS){bls ? `, ${bls.release}` : ""}
            </a>
            , U.S. Bureau of Labor Statistics.
          </li>
          <li>
            Job details:{" "}
            <a href={onet?.source_url ?? "https://www.onetcenter.org/database.html"}>
              O*NET{onet ? ` ${onet.release}` : ""} Database
            </a>
            , U.S. Department of Labor, Employment and Training Administration (USDOL/ETA).
          </li>
          <li>State map shapes: U.S. Census Bureau, 2025 cartographic boundary files.</li>
        </ul>
      </div>
    </div>
  );
}
