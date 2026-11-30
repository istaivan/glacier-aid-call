#!/usr/bin/env python3
"""Patch local_knowledge skagit_sr20 with Whidbey civilian + fix Burlington MPs.

Old stage_places used fracs on the 7.9 km Sedro→United General stub.
On the extended track (WSDOT MP 65.07→35.14) those fracs land in the wrong
county. Burlington cluster is remapped to WSDOT MPs; Whidbey Island mundane
civilian (Pass→Oak Harbor north→Ault Field) is added by milepost.
"""
from __future__ import annotations

import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, "local_knowledge.json")

# Short-stub frac → WSDOT MP on the Sedro→Burlington band (approx)
# Old track: f=0 Sedro east, f=1 United Gen / Burlington west end
BURLINGTON_REMAP = {
    "burlington_edge": 57.2,
    "burlington_fuel": 56.9,
    "i5_ramp": 56.5,
    "burlington_blvd_jct_drivethru": 56.4,
    "burlington_blvd_corner": 56.35,
    "bl_mcdonalds": 56.3,
    "bl_gunrange": 56.25,
    "bl_dealer_lot": 56.15,
    "bl_strip": 56.2,
    "burlington_centre": 57.5,
    "burlington_avon": 58.0,
    "burlington_dealer": 56.6,
}

# Sedro cluster — stay near start via MP
SEDRO_REMAP = {
    "sw_downtown": 61.0,
    "sw_school": 60.5,
    "sw_industry": 64.8,
    "sw_rail_overpass_sedro": 64.9,
    "sw_chair_crane": 64.7,
    "sw_tire_center": 64.9,
    "sedro_centre": 64.5,
    "sedro_cost_cutter": 64.4,
    "sedro_pharmacy": 64.3,
    "sedro_mcdonalds": 64.2,
    "gardner_field": 60.0,
    "districtline_farm": 59.2,
    "collins_field": 58.8,
    "sw_rail_overpass_bnsf": 59.5,
}

WHIDBEY = [
    # ---- Deception Pass State Park (mundane day-use, not just the arches)
    {
        "id": "dpp_dayuse",
        "name": "STATE PARK",
        "mp": 41.7,
        "side": 1,
        "open": 1935,
        "close": 2100,
        "archetype": "park_gate",
        "confidence": "record",
        "note": "Deception Pass State Park day-use / CCC corridor — gravel pads, "
                "forest, stone work. Mundane park edge, not a monument prop.",
    },
    {
        "id": "dpp_pullout",
        "name": "VIEWPOINT",
        "mp": 41.9,
        "side": -1,
        "open": 1935,
        "close": 2100,
        "archetype": "parking_lot",
        "confidence": "derived",
        "note": "Pass overlook / pull-out class on the Fidalgo approach.",
    },
    # ---- North Whidbey after the Pass — forest houses, island quiet
    {
        "id": "whidbey_forest_house_1",
        "name": "",
        "mp": 40.8,
        "side": 1,
        "open": 1965,
        "close": 2100,
        "archetype": "realtor_aframe",
        "confidence": "derived",
        "note": "North Whidbey residential — cedar A-frame / island house class.",
    },
    {
        "id": "whidbey_forest_house_2",
        "name": "",
        "mp": 40.2,
        "side": -1,
        "open": 1970,
        "close": 2100,
        "archetype": "outbuildings",
        "confidence": "derived",
        "note": "Island outbuilding / shop pad in the trees.",
    },
    {
        "id": "whidbey_mini_storage",
        "name": "STORAGE",
        "mp": 39.6,
        "side": 1,
        "open": 1985,
        "close": 2100,
        "archetype": "mini_storage",
        "confidence": "derived",
        "note": "Mundane mini-storage on the highway — every island has one.",
    },
    {
        "id": "whidbey_fuel_north",
        "name": "FUEL",
        "mp": 39.1,
        "side": -1,
        "open": 1968,
        "close": 2100,
        "archetype": "fuel",
        "confidence": "derived",
        "note": "North Whidbey fuel stop between Pass and town.",
    },
    {
        "id": "whidbey_espresso",
        "name": "ESPRESSO",
        "mp": 38.7,
        "side": 1,
        "open": 1992,
        "close": 2100,
        "archetype": "espresso",
        "confidence": "derived",
        "note": "Drive-up espresso hut — Pacific Northwest baseline infrastructure.",
    },
    {
        "id": "whidbey_motel",
        "name": "MOTEL",
        "mp": 38.2,
        "side": -1,
        "open": 1962,
        "close": 2100,
        "archetype": "motel_strip",
        "confidence": "derived",
        "note": "Low motel strip for park / base visitors — no trade dress.",
    },
    # ---- Cranberry / North Beach residential band
    {
        "id": "cranberry_houses",
        "name": "",
        "mp": 37.8,
        "side": 1,
        "open": 1960,
        "close": 2100,
        "archetype": "village_row",
        "confidence": "derived",
        "note": "Low residential row approaching Oak Harbor from the north.",
    },
    {
        "id": "cranberry_church",
        "name": "CHURCH",
        "mp": 37.4,
        "side": -1,
        "open": 1955,
        "close": 2100,
        "archetype": "church",
        "confidence": "derived",
        "note": "Steeple / hall class — every island town has one.",
    },
    {
        "id": "cranberry_school",
        "name": "SCHOOL",
        "mp": 37.1,
        "side": 1,
        "open": 1965,
        "close": 2100,
        "archetype": "school",
        "confidence": "derived",
        "note": "Public school massing north of Oak Harbor core.",
    },
    # ---- North Oak Harbor civilian strip (not Pioneer downtown — that's south)
    {
        "id": "oh_supermarket",
        "name": "MARKET",
        "mp": 36.8,
        "side": -1,
        "open": 1975,
        "close": 2100,
        "archetype": "supermarket",
        "confidence": "derived",
        "note": "Grocery box on the highway — civilian Oak Harbor mundane.",
    },
    {
        "id": "oh_pharmacy",
        "name": "PHARMACY",
        "mp": 36.6,
        "side": 1,
        "open": 1980,
        "close": 2100,
        "archetype": "pharmacy",
        "confidence": "derived",
    },
    {
        "id": "oh_fuel",
        "name": "FUEL",
        "mp": 36.4,
        "side": -1,
        "open": 1965,
        "close": 2100,
        "archetype": "fuel",
        "confidence": "derived",
    },
    {
        "id": "oh_fastfood_1",
        "name": "DRIVE-THRU",
        "mp": 36.25,
        "side": 1,
        "open": 1978,
        "close": 2100,
        "archetype": "diner",
        "confidence": "derived",
        "note": "Archetype only — no marque.",
    },
    {
        "id": "oh_fastfood_2",
        "name": "BURGER",
        "mp": 36.1,
        "side": -1,
        "open": 1982,
        "close": 2100,
        "archetype": "burger",
        "confidence": "derived",
    },
    {
        "id": "oh_tire",
        "name": "TIRE CENTER",
        "mp": 35.95,
        "side": 1,
        "open": 1970,
        "close": 2100,
        "archetype": "tire_center",
        "confidence": "derived",
    },
    {
        "id": "oh_auto",
        "name": "AUTO",
        "mp": 35.85,
        "side": -1,
        "open": 1968,
        "close": 2100,
        "archetype": "auto_shop",
        "confidence": "derived",
    },
    {
        "id": "oh_strip",
        "name": "STRIP",
        "mp": 35.75,
        "side": 1,
        "open": 1985,
        "close": 2100,
        "archetype": "strip_mall",
        "confidence": "derived",
        "note": "Small strip mall — nail shop / pizza / tax prep class massing.",
    },
    {
        "id": "oh_motel",
        "name": "MOTEL",
        "mp": 35.65,
        "side": -1,
        "open": 1960,
        "close": 2100,
        "archetype": "motel_strip",
        "confidence": "derived",
        "note": "Visitor motel for base families and park traffic.",
    },
    {
        "id": "oh_car_dealer",
        "name": "CAR LOT",
        "mp": 35.55,
        "side": 1,
        "open": 1990,
        "close": 2100,
        "archetype": "car_dealer",
        "confidence": "derived",
        "note": "Used-car lot on the approach — ranked stock, blank pole sign.",
    },
    {
        "id": "oh_storage",
        "name": "STORAGE",
        "mp": 35.45,
        "side": -1,
        "open": 1988,
        "close": 2100,
        "archetype": "mini_storage",
        "confidence": "derived",
    },
    {
        "id": "oh_espresso_gate",
        "name": "ESPRESSO",
        "mp": 35.35,
        "side": 1,
        "open": 1995,
        "close": 2100,
        "archetype": "espresso",
        "confidence": "derived",
        "note": "Last espresso before Ault Field Rd — morning gate traffic.",
    },
    {
        "id": "oh_fuel_gate",
        "name": "FUEL",
        "mp": 35.25,
        "side": -1,
        "open": 1972,
        "close": 2100,
        "archetype": "fuel",
        "confidence": "derived",
        "note": "Fuel at the Ault Field Rd civilian corner.",
    },
    {
        "id": "oh_fastfood_gate",
        "name": "DRIVE-THRU",
        "mp": 35.15,
        "side": 1,
        "open": 1986,
        "close": 2100,
        "archetype": "diner",
        "confidence": "derived",
        "note": "Drive-thru at the base-adjacent civilian node — archetype only.",
    },
]


def main() -> int:
    with open(PATH, "r", encoding="utf-8") as f:
        lk = json.load(f)
    sp = lk.setdefault("stage_places", {}).setdefault("skagit_sr20", [])
    # Remap known ids to mp; drop bare f so build uses mp
    remap = {**SEDRO_REMAP, **BURLINGTON_REMAP}
    for p in sp:
        if p.get("id") in remap:
            p["mp"] = remap[p["id"]]
            p.pop("f", None)
    have = {p.get("id") for p in sp}
    added = 0
    for w in WHIDBEY:
        if w["id"] in have:
            continue
        sp.append(w)
        added += 1
    with open(PATH, "w", encoding="utf-8") as f:
        json.dump(lk, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"skagit_sr20 places now {len(sp)} (+{added} Whidbey civilian)")
    print(f"remapped {len(remap)} Sedro/Burlington entries to WSDOT MPs")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
