import json, pathlib
p=pathlib.Path(__file__).parent.parent / "audit" / "competency-source-evidence.json"
d=json.loads(p.read_text(encoding="utf-8"))
ids=[x["competencyId"] for x in d["records"]]
assert len(ids)==len(set(ids)), "IDs duplicados"
assert len(ids)==21, f"Se esperaban 21 registros de evidencia, hay {len(ids)}"
assert all(x["sourcePages"] and all(1 <= q["pdfPage"] <= 256 for q in x["sourcePages"]) for x in d["records"])
assert all(x["evidenceStatus"] != "verified" for x in d["records"]), "No elevar estado sin cotejo curricular"
print("OK: 21 IDs únicos; páginas físicas dentro del PDF; estados sin falsa verificación")
