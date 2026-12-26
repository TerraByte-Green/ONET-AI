"""Convert the BLS OEWS "all data" workbook into load-ready CSVs in data/bls/.

Usage:
    python scripts/build_bls_csv.py [--source ../ref/all_data.xlsx] [--out data]

Writes data/bls/*.csv (headers match supabase/migrations/) and a "bls" entry in
data/manifest.json, which scripts/load.py uses. Also builds the O*NET to OEWS
crosswalk from data/occupation_data.csv, so run scripts/build_csv.py first.

Reads the xlsx with the standard library (zipfile + iterparse); openpyxl is too
slow for a 500 MB sheet.

Fails on anything unexpected, so a new OEWS release can't quietly load wrong data:
  * header must match COLUMNS exactly;
  * every value must be numeric, blank, or a marker documented in the
    "Field Descriptions" sheet, and that sheet must list exactly MARKERS;
  * markers must cover a whole column group (e.g. all hourly wages);
  * codes, titles and categories must be consistent;
  * row count must match the sheet's dimension and the key must be unique;
  * every OEWS detailed occupation and every O*NET occupation must be
    crosswalked or listed in ONET_NOT_IN_OEWS.
"""

import argparse
import csv
import json
import re
import sys
import zipfile
from collections import defaultdict
from decimal import Decimal
from pathlib import Path
from xml.etree.ElementTree import iterparse

RELEASE = "May 2025"
RELEASE_NAME = "OEWS May 2025 estimates (all data)"
SOURCE_URL = "https://www.bls.gov/oes/tables.htm"
DATA_SHEET = "All May 2025 data"
FIELDS_SHEET = "Field Descriptions"

COLUMNS = ["AREA", "AREA_TITLE", "AREA_TYPE", "PRIM_STATE", "NAICS", "NAICS_TITLE",
           "I_GROUP", "OWN_CODE", "OCC_CODE", "OCC_TITLE", "O_GROUP", "TOT_EMP",
           "EMP_PRSE", "JOBS_1000", "LOC_QUOTIENT", "PCT_TOTAL", "PCT_RPT", "H_MEAN",
           "A_MEAN", "MEAN_PRSE", "H_PCT10", "H_PCT25", "H_MEDIAN", "H_PCT75",
           "H_PCT90", "A_PCT10", "A_PCT25", "A_MEDIAN", "A_PCT75", "A_PCT90",
           "ANNUAL", "HOURLY"]

# Notes in the Field Descriptions sheet: marker -> start of its description.
MARKERS = {
    "*": "indicates that a wage estimate is not available",
    "**": "indicates that an employment estimate is not available",
    "#": "indicates a wage equal to or greater than",
    "~": "indicates that the percent of establishments reporting",
}

HOURLY = ["H_MEAN", "H_PCT10", "H_PCT25", "H_MEDIAN", "H_PCT75", "H_PCT90"]
ANNUAL = ["A_MEAN", "A_PCT10", "A_PCT25", "A_MEDIAN", "A_PCT75", "A_PCT90"]

# Column groups whose "not available" marker must be all-or-nothing.
# flag column -> (marker, source columns)
NA_GROUPS = {
    "emp_na": ("**", ["TOT_EMP", "EMP_PRSE"]),
    "area_share_na": ("**", ["JOBS_1000", "LOC_QUOTIENT"]),
    "industry_share_na": ("**", ["PCT_TOTAL", "PCT_RPT"]),
    "hourly_na": ("*", HOURLY),
    "annual_na": ("*", ANNUAL),
    "mean_prse_na": ("*", ["MEAN_PRSE"]),
}
INTEGER_COLS = {"TOT_EMP", "PCT_RPT", *ANNUAL}

AREA_TYPES = {"1", "2", "3", "4", "6"}
AREA_CODE_LEN = {"1": 2, "2": 2, "3": 2, "4": 5, "6": 7}
I_GROUPS = {"cross-industry", "cross-industry, ownership", "sector", "3-digit",
            "3-digit, ownership", "4-digit", "4-digit, ownership", "5-digit", "6-digit"}
O_GROUPS = {"total", "major", "minor", "broad", "detailed"}

# Labels from the own_code description in the Field Descriptions sheet.
OWNERSHIP = {
    1: "Federal Government",
    2: "State Government",
    3: "Local Government",
    5: "Private",
    35: "Private and Local Government",
    57: "Private, Local Government Gambling Establishments (Sector 71), and Local Government Casino Hotels (Sector 72)",
    58: "Private plus State and Local Government Hospitals",
    59: "Private and Postal Service",
    123: "Federal, State, and Local Government",
    235: "Private, State, and Local Government",
    1235: "Federal, State, and Local Government and Private Sector",
}

# OEWS codes that combine several SOC detailed occupations, with their parts.
# Source: BLS OEWS FAQ (https://www.bls.gov/oes/oes_ques.htm), "Implementing the
# 2018 SOC" table. Checked 2026-11-14.
OEWS_AGGREGATES = {
    "13-1020": ["13-1021", "13-1022", "13-1023"],
    "13-2020": ["13-2022", "13-2023"],
    "21-1018": ["21-1011", "21-1014"],
    "25-2052": ["25-2055", "25-2056"],
    "25-9045": ["25-9042", "25-9043", "25-9049"],
    "29-2010": ["29-2011", "29-2012"],
    "31-1120": ["31-1121", "31-1122"],
    "39-7010": ["39-7011", "39-7012"],
    "47-4090": ["47-4091", "47-4099"],
    "51-2028": ["51-2022", "51-2023"],
    "51-2090": ["51-2092", "51-2099"],
    "53-1047": ["53-1042", "53-1043", "53-1044", "53-1049"],
}

# O*NET SOC6 codes with no OEWS estimate. OEWS excludes the military and the
# self-employed, and does not publish legislators in this file.
ONET_NOT_IN_OEWS = {
    "11-1031",  # Legislators
    "45-3031",  # Fishing and Hunting Workers
    "55-1011", "55-1012", "55-1013", "55-1014", "55-1015", "55-1016", "55-1017",
    "55-1019", "55-2011", "55-2012", "55-2013", "55-3011", "55-3012", "55-3013",
    "55-3014", "55-3015", "55-3016", "55-3018", "55-3019",  # Military
}

ESTIMATE_COLS = [
    "area", "area_type", "naics", "i_group", "own_code", "occ_code", "o_group",
    "tot_emp", "emp_prse", "jobs_1000", "loc_quotient", "pct_total", "pct_rpt",
    "h_mean", "a_mean", "mean_prse",
    "h_pct10", "h_pct25", "h_median", "h_pct75", "h_pct90",
    "a_pct10", "a_pct25", "a_median", "a_pct75", "a_pct90",
    "annual_only", "hourly_only",
    *NA_GROUPS, "pct_rpt_under_half", "top_coded",
]

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
NUMBER = re.compile(r"-?\d+(\.\d+)?([eE][-+]?\d+)?")


# --- xlsx reading ---------------------------------------------------------------

class Workbook:
    def __init__(self, path):
        self.zip = zipfile.ZipFile(path)
        rels = {}
        for _, el in iterparse(self.zip.open("xl/_rels/workbook.xml.rels")):
            if el.tag.endswith("Relationship"):
                rels[el.get("Id")] = el.get("Target").lstrip("/")
        self.sheets = {}
        for _, el in iterparse(self.zip.open("xl/workbook.xml")):
            if el.tag == NS + "sheet":
                target = rels[el.get(REL_NS + "id")]
                self.sheets[el.get("name")] = target if target.startswith("xl/") else "xl/" + target
        self.strings = []
        if "xl/sharedStrings.xml" in self.zip.namelist():
            for _, el in iterparse(self.zip.open("xl/sharedStrings.xml")):
                if el.tag == NS + "si":
                    self.strings.append("".join(t.text or "" for t in el.iter(NS + "t")))
                    el.clear()

    def dimension_rows(self, name):
        """Row count from the sheet's <dimension ref="A1:AF413528">."""
        for _, el in iterparse(self.zip.open(self.sheets[name]), events=("start",)):
            if el.tag == NS + "dimension":
                return int(re.search(r"(\d+)$", el.get("ref")).group(1))
        raise ValueError(f"{name}: no dimension element")

    def rows(self, name):
        """Yield each row as a list of strings ('' for empty cells)."""
        for _, el in iterparse(self.zip.open(self.sheets[name])):
            if el.tag != NS + "row":
                continue
            row = []
            for c in el.iter(NS + "c"):
                idx = col_index(c.get("r"))
                row.extend([""] * (idx + 1 - len(row)))
                row[idx] = self.cell(c)
            yield row
            el.clear()

    def cell(self, c):
        t = c.get("t")
        v = c.find(NS + "v")
        if t == "inlineStr":
            return "".join(x.text or "" for x in c.iter(NS + "t"))
        if v is None or v.text is None:
            return ""
        if t == "s":
            return self.strings[int(v.text)]
        if t in (None, "n", "str"):
            return v.text
        raise ValueError(f"cell {c.get('r')}: unsupported cell type {t!r}")


def col_index(ref):
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group():
        n = n * 26 + ord(ch) - 64
    return n - 1


# --- checks and conversion ----------------------------------------------------

def check_field_notes(wb):
    """The marker notes in Field Descriptions must be exactly the ones we handle."""
    notes = {}
    for row in wb.rows(FIELDS_SHEET):
        m = re.fullmatch(r"\s*([*#~]+)\s*=\s*(.+)", row[0] if row else "")
        if m:
            notes[m[1]] = m[2].strip()
    if set(notes) != set(MARKERS):
        raise ValueError(f"{FIELDS_SHEET}: markers {sorted(notes)}, expected {sorted(MARKERS)}")
    for marker, start in MARKERS.items():
        if not notes[marker].startswith(start):
            raise ValueError(f"{FIELDS_SHEET}: marker {marker!r} now reads {notes[marker]!r}")


def number(v, integer):
    if not NUMBER.fullmatch(v):
        raise ValueError(f"non-numeric value {v!r}")
    if integer:
        f = float(v)
        if not f.is_integer():
            raise ValueError(f"expected a whole number, got {v!r}")
        return str(int(f))
    # Shortest round-trip form drops float noise (74.180000000000007 -> 74.18);
    # Decimal formatting removes exponents (9.8E-2 -> 0.098).
    s = format(Decimal(repr(float(v))), "f")
    return s[:-2] if s.endswith(".0") else s


def flag(v):
    if v not in ("", "TRUE"):
        raise ValueError(f"unexpected flag value {v!r}")
    return "t" if v == "TRUE" else "f"


def same(store, key, value, what):
    if store.setdefault(key, value) != value:
        raise ValueError(f"{what} {key}: {store[key]!r} vs {value!r}")


def convert(d):
    """One source row (dict) -> estimate CSV row."""
    if d["AREA_TYPE"] not in AREA_TYPES:
        raise ValueError(f"unknown AREA_TYPE {d['AREA_TYPE']!r}")
    if len(d["AREA"]) != AREA_CODE_LEN[d["AREA_TYPE"]] or not d["AREA"].isdigit():
        raise ValueError(f"bad AREA {d['AREA']!r} for type {d['AREA_TYPE']}")
    # 6-digit NAICS, sectors ("11", "31-33"), or OEWS groupings ("3250A1").
    if not re.fullmatch(r"\d{6}|\d{2}(-\d{2})?|\d{4}A\d", d["NAICS"]):
        raise ValueError(f"bad NAICS {d['NAICS']!r}")
    if d["I_GROUP"] not in I_GROUPS:
        raise ValueError(f"unknown I_GROUP {d['I_GROUP']!r}")
    if int(d["OWN_CODE"]) not in OWNERSHIP:
        raise ValueError(f"unknown OWN_CODE {d['OWN_CODE']!r}")
    if not re.fullmatch(r"\d{2}-\d{4}", d["OCC_CODE"]):
        raise ValueError(f"bad OCC_CODE {d['OCC_CODE']!r}")
    if d["O_GROUP"] not in O_GROUPS:
        raise ValueError(f"unknown O_GROUP {d['O_GROUP']!r}")

    values = {}
    flags = {}
    for name, (marker, cols) in NA_GROUPS.items():
        hits = [d[c] == marker for c in cols]
        if any(hits) and not all(hits):
            raise ValueError(f"marker {marker!r} on only part of {cols}")
        flags[name] = "t" if all(hits) else "f"
        if all(hits):
            values.update(dict.fromkeys(cols, ""))

    pct_rpt_under_half = d["PCT_RPT"] == "~"
    if pct_rpt_under_half:
        values["PCT_RPT"] = ""

    top_coded = []
    for c in HOURLY + ANNUAL:
        if d[c] == "#":
            top_coded.append(c.lower())
            values[c] = ""

    for c in COLUMNS[11:30]:
        if c not in values:
            v = d[c]
            values[c] = "" if v == "" else number(v, c in INTEGER_COLS)

    return [
        d["AREA"], d["AREA_TYPE"], d["NAICS"], d["I_GROUP"], d["OWN_CODE"],
        d["OCC_CODE"], d["O_GROUP"],
        *(values[c] for c in COLUMNS[11:30]),
        flag(d["ANNUAL"]), flag(d["HOURLY"]),
        *flags.values(), "t" if pct_rpt_under_half else "f",
        "{" + ",".join(top_coded) + "}",
    ]


# --- crosswalk ------------------------------------------------------------------

def build_crosswalk(onet_codes, detailed):
    """Rows (onetsoc_code, occ_code, match_type) linking O*NET to OEWS detailed codes."""
    by_soc6 = defaultdict(list)
    for code in onet_codes:
        by_soc6[code[:7]].append(code)

    rows = []
    for occ in sorted(detailed):
        if occ in OEWS_AGGREGATES:
            parts = OEWS_AGGREGATES[occ]
            missing = [p for p in parts if p not in by_soc6]
            if missing:
                raise ValueError(f"crosswalk: {occ} parts {missing} not in O*NET")
            if any(p in detailed for p in parts):
                raise ValueError(f"crosswalk: {occ} part also published on its own")
            rows += [(c, occ, "aggregate") for p in parts for c in sorted(by_soc6[p])]
        elif occ in by_soc6:
            rows += [(c, occ, "direct") for c in sorted(by_soc6[occ])]
        else:
            raise ValueError(f"crosswalk: OEWS detailed code {occ} has no O*NET match")

    unknown_aggs = set(OEWS_AGGREGATES) - set(detailed)
    if unknown_aggs:
        raise ValueError(f"crosswalk: aggregates not in this release: {sorted(unknown_aggs)}")
    mapped = {r[0][:7] for r in rows}
    unmatched = set(by_soc6) - mapped
    if unmatched != ONET_NOT_IN_OEWS:
        raise ValueError(f"crosswalk: unmatched O*NET codes changed. New: "
                         f"{sorted(unmatched - ONET_NOT_IN_OEWS)}; now matched: "
                         f"{sorted(ONET_NOT_IN_OEWS - unmatched)}")
    return rows


# --- main -------------------------------------------------------------------------

def write_csv(path, header, rows):
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(header)
        w.writerows(rows)
    return len(rows)


def main():
    root = Path(__file__).resolve().parent.parent
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--source", type=Path, default=root.parent / "ref" / "all_data.xlsx",
                    help="OEWS all-data workbook")
    ap.add_argument("--out", type=Path, default=root / "data",
                    help="data directory holding manifest.json; CSVs go in <out>/bls/")
    args = ap.parse_args()

    out_dir = args.out / "bls"
    out_dir.mkdir(parents=True, exist_ok=True)
    wb = Workbook(args.source)
    for name in (DATA_SHEET, FIELDS_SHEET):
        if name not in wb.sheets:
            sys.exit(f"Sheet {name!r} not found; sheets are {list(wb.sheets)}")
    check_field_notes(wb)
    expected_rows = wb.dimension_rows(DATA_SHEET) - 1
    print(f"BLS OEWS {RELEASE}: reading {expected_rows:,} rows (about a minute)")

    areas, industries, occupations = {}, {}, {}
    detailed = set()
    keys = set()
    count = 0
    est_path = out_dir / "bls_oews_estimate.csv"
    with est_path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(ESTIMATE_COLS)
        rows = wb.rows(DATA_SHEET)
        header = next(rows)
        if header != COLUMNS:
            sys.exit(f"Unexpected header in {DATA_SHEET!r}:\n  got      {header}\n  expected {COLUMNS}")
        for line, row in enumerate(rows, start=2):
            row += [""] * (len(COLUMNS) - len(row))
            d = {c: v.strip() for c, v in zip(COLUMNS, row)}
            try:
                out = convert(d)
                same(areas, d["AREA"], (d["AREA_TITLE"], d["AREA_TYPE"], d["PRIM_STATE"]), "area")
                same(industries, d["NAICS"], d["NAICS_TITLE"], "naics")
                same(occupations, d["OCC_CODE"], d["OCC_TITLE"], "occ_code")
            except ValueError as e:
                sys.exit(f"{DATA_SHEET}, row {line}: {e}")
            key = (d["AREA"], d["NAICS"], d["I_GROUP"], d["OWN_CODE"], d["OCC_CODE"], d["O_GROUP"])
            if key in keys:
                sys.exit(f"{DATA_SHEET}, row {line}: duplicate key {key}")
            keys.add(key)
            if d["O_GROUP"] == "detailed":
                detailed.add(d["OCC_CODE"])
            w.writerow(out)
            count += 1
    if count != expected_rows:
        sys.exit(f"Read {count:,} rows, sheet dimension says {expected_rows:,}")

    onet_path = args.out / "occupation_data.csv"
    with onet_path.open(encoding="utf-8") as fh:
        onet_codes = [r["onetsoc_code"] for r in csv.DictReader(fh)]
    try:
        crosswalk = build_crosswalk(onet_codes, detailed)
    except ValueError as e:
        sys.exit(str(e))

    counts = {
        "bls_area": write_csv(out_dir / "bls_area.csv",
                              ["area", "area_title", "area_type", "prim_state"],
                              [(a, *v) for a, v in sorted(areas.items())]),
        "bls_industry": write_csv(out_dir / "bls_industry.csv", ["naics", "naics_title"],
                                  sorted(industries.items())),
        "bls_ownership": write_csv(out_dir / "bls_ownership.csv", ["own_code", "label"],
                                   sorted(OWNERSHIP.items())),
        "bls_occupation": write_csv(out_dir / "bls_occupation.csv", ["occ_code", "occ_title"],
                                    sorted(occupations.items())),
        "bls_oews_estimate": count,
        "onet_oews_crosswalk": write_csv(out_dir / "onet_oews_crosswalk.csv",
                                         ["onetsoc_code", "occ_code", "match_type"], crosswalk),
    }
    for table, n in counts.items():
        print(f"  {table:<36} {n:>8,} rows")
    direct = len({r[1] for r in crosswalk if r[2] == "direct"})
    agg_soc6 = len({r[0][:7] for r in crosswalk if r[2] == "aggregate"})
    print(f"  crosswalk: {direct} direct OEWS codes, {len(OEWS_AGGREGATES)} aggregates "
          f"covering {agg_soc6} O*NET SOC6 codes, {len(ONET_NOT_IN_OEWS)} O*NET SOC6 codes not in OEWS")

    manifest_path = args.out / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    manifest["bls"] = {
        "release": RELEASE,
        "release_name": RELEASE_NAME,
        "source_url": SOURCE_URL,
        "license": "Public domain (U.S. Bureau of Labor Statistics)",
        "tables": [{"table": t, "rows": n} for t, n in counts.items()],
    }
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"Wrote {len(counts)} CSVs to {out_dir} and updated {manifest_path}")


if __name__ == "__main__":
    main()
