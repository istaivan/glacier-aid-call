import json
import urllib.parse
import urllib.request

base = "https://data.wsdot.wa.gov/arcgis/rest/services/Shared/BridgeData/MapServer/0/query"

def q(where, fields="*", n=5, geom=False):
    params = urllib.parse.urlencode({
        "where": where,
        "outFields": fields,
        "returnGeometry": "true" if geom else "false",
        "outSR": "4326",
        "f": "json",
        "resultRecordCount": n,
    })
    with urllib.request.urlopen(base + "?" + params, timeout=90) as r:
        return json.loads(r.read().decode())

d = q("1=1", n=3)
print("any err", d.get("error"), "n", len(d.get("features") or []))
for f in d.get("features") or []:
    a = f["attributes"]
    print({k: a.get(k) for k in [
        "StructureName", "RouteNumber", "RouteMilepost", "CountyName",
        "StructureLocation", "LRSRouteId", "CityName"]})

d = q("CountyName = 'King'", fields="RouteNumber,RouteMilepost,StructureName,StructureLocation", n=100)
print("King n", len(d.get("features") or []), d.get("error"))
routes = {}
for f in d.get("features") or []:
    rn = str(f["attributes"].get("RouteNumber"))
    routes[rn] = routes.get(rn, 0) + 1
print("King routes", sorted(routes.items(), key=lambda x: -x[1])[:40])

# try ship canal by name
for where in [
    "StructureName LIKE '%SHIP%CANAL%'",
    "StructureLocation LIKE '%SHIP%CANAL%'",
    "StructureName LIKE '%Ship Canal%'",
    "UPPER(StructureName) LIKE '%SHIP%'",
]:
    d = q(where, fields="StructureName,RouteNumber,RouteMilepost,CountyName,StructureLocation", n=10)
    print(where, "->", len(d.get("features") or []), d.get("error"))
    for f in (d.get("features") or [])[:5]:
        print(" ", f["attributes"])
