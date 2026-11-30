#!/usr/bin/env python3
"""extend_track_suture.py — lengthen a finished track WITHOUT re-draping it.

LAW (Douglas 2026-08-05, Chuckanut / Burlington Blvd):
  If a centreline is already surveyed + 3DEP'd, do NOT rebuild the whole
  stage to add a few kilometres on one end. That double-pays DEM cost and
  freezes the machine for no gain.

  1. Keep the existing track file as the long segment.
  2. Register a STUB stage in build_track.STAGES (short only).
  3. Build the stub alone (python tools/geo/build_track.py <stub_id>).
  4. Suture: this script concatenates stub + existing (or existing + stub).
  5. Wire STAGE_ENTRY / forks once; re-check lat/lon join residual.

Usage:
  python tools/geo/extend_track_suture.py \\
      --stage chuckanut_sr11 \\
      --stub chuckanut_south_stub \\
      --side south \\
      --title "Burlington Blvd / SR-20 -> Chuckanut SR-11 -> Lakeway Drive" \\
      --build-stub

  --side south  stub is BEFORE the existing track (new start)
  --side north  stub is AFTER  the existing track (new end)

  --build-stub  call build_track.build(stub) first
  --backup      write track_<stage>_<tag>.json once if missing
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DATA = os.path.join(ROOT, "live", "data")
sys.path.insert(0, HERE)


def load(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def remap_way(arr, old_names, name_index):
    if not arr or not old_names:
        return list(arr or [])
    out = []
    for idx in arr:
        if idx is None or idx < 0 or idx >= len(old_names):
            out.append(0)
        else:
            out.append(name_index[old_names[idx]])
    return out


def suture(base, stub, side, stage_id, title):
    """side=south: stub then base[1:]; side=north: base then stub[1:]."""
    if side == "south":
        first, second = stub, base
        drop = 1 if base["count"] > 1 else 0  # drop first of base at join
    else:
        first, second = base, stub
        drop = 1 if stub["count"] > 1 else 0

    sn = list(first.get("wayNames") or [])
    nn = list(second.get("wayNames") or [])
    name_index = {nm: i for i, nm in enumerate(sn)}
    for nm in nn:
        if nm not in name_index:
            name_index[nm] = len(sn)
            sn.append(nm)

    s_way = remap_way(first.get("wayName") or [], first.get("wayNames") or [], name_index)
    n_way = remap_way(second.get("wayName") or [], second.get("wayNames") or [], name_index)

    count = first["count"] + (second["count"] - drop)
    step = first.get("stepM") or second.get("stepM") or 20.0
    keys_1d = ["roadZ", "curv", "grade", "bank", "lat", "lon", "limitNow", "bridge"]

    out = {
        "id": stage_id,
        "title": title or (
            (first.get("title") or "") + " + " + (second.get("title") or "")
        ),
        "source": {
            "centreline": "OpenStreetMap contributors (ODbL)",
            "elevation": "USGS 3DEP via The National Map (public domain)",
            "note": (
                "SUTURED extension — only the stub segment was newly draped. "
                "Long segment retained. See tools/geo/extend_track_suture.py."
            ),
            "deck": (first.get("source") or {}).get("deck")
                    or (second.get("source") or {}).get("deck"),
        },
        "origin": first.get("origin") or second.get("origin"),
        "stepM": step,
        "count": count,
        "lengthM": round((count - 1) * step, 1),
        "offsets": first.get("offsets") or second.get("offsets"),
        "wayNames": sn,
    }

    for k in keys_1d:
        sa = first.get(k) or []
        na = second.get(k) or []
        if not sa and not na:
            continue
        out[k] = list(sa) + list(na[drop:])

    if s_way or n_way:
        out["wayName"] = list(s_way) + list(n_way[drop:])

    sc = first.get("corridor") or []
    nc = second.get("corridor") or []
    if sc and nc and len(sc) == len(nc):
        out["corridor"] = [list(sc[i]) + list(nc[i][drop:]) for i in range(len(sc))]
    elif sc:
        out["corridor"] = sc
    elif nc:
        out["corridor"] = nc

    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--stage", required=True, help="live stage id (output track id)")
    ap.add_argument("--stub", required=True, help="stub stage id in build_track.STAGES")
    ap.add_argument("--side", choices=("south", "north"), required=True,
                    help="south=new start, north=new end")
    ap.add_argument("--title", default="", help="combined track title")
    ap.add_argument("--build-stub", action="store_true",
                    help="run build_track.build(stub) before suture")
    ap.add_argument("--backup", default="",
                    help="optional backup tag for the pre-suture long segment")
    args = ap.parse_args()

    long_path = os.path.join(DATA, f"track_{args.stage}.json")
    stub_path = os.path.join(DATA, f"track_{args.stub}.json")
    if not os.path.isfile(long_path):
        raise SystemExit(f"missing long segment {long_path}")

    long = load(long_path)
    if args.backup:
        bak = os.path.join(DATA, f"track_{args.stage}_{args.backup}.json")
        if not os.path.isfile(bak):
            with open(bak, "w", encoding="utf-8") as f:
                json.dump(long, f)
            print(f"backed up long segment -> {bak}")

    if args.build_stub:
        import build_track
        if args.stub not in build_track.STAGES:
            raise SystemExit(
                f"stub {args.stub!r} not in build_track.STAGES — add a SHORT "
                f"recipe first (join pin = existing end/start, not the far coast)."
            )
        print(f"building stub only: {args.stub}")
        build_track.build(args.stub)

    if not os.path.isfile(stub_path):
        raise SystemExit(f"missing stub track {stub_path} (pass --build-stub?)")

    stub = load(stub_path)
    print(f"long : {long['count']} samples, {long['lengthM']/1000:.2f} km")
    print(f"stub : {stub['count']} samples, {stub['lengthM']/1000:.2f} km")

    out = suture(long, stub, args.side, args.stage, args.title)
    with open(long_path, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    sca = 1e5
    print(f"wrote {long_path}")
    print(f"  combined {out['count']} samples, {out['lengthM']/1000:.2f} km")
    print(f"  start {out['lat'][0]/sca:.5f},{out['lon'][0]/sca:.5f}")
    print(f"  end   {out['lat'][-1]/sca:.5f},{out['lon'][-1]/sca:.5f}")
    print("next: STAGE_ENTRY + forks + lat/lon co-location check; dual zip.")


if __name__ == "__main__":
    main()
