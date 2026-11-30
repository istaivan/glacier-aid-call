#!/usr/bin/env python3
"""uht_lint.py - stand in for the compiler we cannot run.

UBT needs the engine's headers, a .NET host and a platform toolchain. None of
that fits here, so lint for the errors it would raise instead. Per the
WEB_TO_UE5_MODERNIZATION_PLAYBOOK's "UBT substitute" chapter, these six checks
catch the whole class of first-compile killers:

  1. .generated.h must be the LAST include in any header with reflected types,
     present if there are any and absent if there are none
  2. every UCLASS/USTRUCT/UINTERFACE needs GENERATED_BODY()
  3. #pragma once in every header
  4. exported types in Public/ carry the <MODULE>_API macro
  5. anything bound with AddDynamic must be UFUNCTION()
  6. braces balance

State the caveat plainly wherever this is reported: the lint stands in for
UHT's rejections, not for the compiler's. A first pass of ordinary compile
fixes on a real machine is normal and should be predicted, not apologised for.

    python tools/ue5/uht_lint.py
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "ue5", "Source", "GlacierAidCall")
API = "GLACIERAIDCALL_API"

problems = []
checked = 0


def add(p, msg):
    problems.append(f"{os.path.relpath(p, ROOT)}: {msg}")


for base, _dirs, files in os.walk(SRC):
    for fn in sorted(files):
        if not fn.endswith((".h", ".cpp", ".c", ".cs")):
            continue
        p = os.path.join(base, fn)
        with open(p, "r", encoding="utf-8", errors="replace") as f:
            s = f.read()
        checked += 1

        # 6. braces
        if s.count("{") != s.count("}"):
            add(p, f"brace mismatch ({s.count('{')} open, {s.count('}')} close)")

        if not fn.endswith(".h"):
            continue

        reflected = bool(re.search(r"\b(UCLASS|USTRUCT|UINTERFACE|UENUM)\s*\(", s))
        gen = fn.replace(".h", ".generated.h")

        # 3. pragma once
        if "#pragma once" not in s:
            add(p, "missing #pragma once")

        # 1. generated.h presence and position
        includes = re.findall(r'#include\s+"([^"]+)"', s)
        if reflected and "UENUM" in s and not re.search(r"\b(UCLASS|USTRUCT|UINTERFACE)\s*\(", s):
            # a header with only UENUM still needs generated.h unless the enum
            # is declared in another reflected header's generated file
            pass
        if reflected:
            if gen not in includes:
                add(p, f"has reflected types but does not include {gen}")
            elif includes[-1] != gen:
                add(p, f"{gen} must be the LAST include (found {includes[-1]})")
        else:
            if any(i.endswith(".generated.h") for i in includes):
                add(p, "includes a .generated.h but declares no reflected types")

        # 2. GENERATED_BODY
        n_types = len(re.findall(r"\b(UCLASS|USTRUCT|UINTERFACE)\s*\(", s))
        n_bodies = len(re.findall(r"GENERATED_(BODY|UCLASS_BODY)\s*\(", s))
        if n_types and n_bodies < n_types:
            add(p, f"{n_types} reflected type(s) but {n_bodies} GENERATED_BODY()")

        # 4. export macro on Public/ types
        # Enums do not take the export macro -- only classes and structs do.
        # Flagging `enum class E...` here was a false positive on ACKernel.h.
        if os.sep + "Public" + os.sep in p:
            for m in re.finditer(r"\b(class|struct)\s+(\w+)\s*[:{]", s):
                kind, name = m.group(1), m.group(2)
                # skip `enum class` -- the regex sees the `class` keyword
                if re.search(r"enum\s+class\s+" + re.escape(name), s):
                    continue
                if name.startswith(("F", "U", "A", "I")) and API not in s:
                    add(p, f"{kind} {name} in Public/ but {API} never appears")
                    break

# 5. AddDynamic targets must be UFUNCTION - check across the module
for base, _dirs, files in os.walk(SRC):
    for fn in files:
        if not fn.endswith(".cpp"):
            continue
        p = os.path.join(base, fn)
        with open(p, "r", encoding="utf-8", errors="replace") as f:
            s = f.read()
        for m in re.finditer(r"AddDynamic\s*\(\s*this\s*,\s*&\s*\w+::(\w+)", s):
            fname = m.group(1)
            hdr = p.replace("Private", "Public").replace(".cpp", ".h")
            if os.path.isfile(hdr):
                with open(hdr, "r", encoding="utf-8", errors="replace") as f:
                    h = f.read()
                idx = h.find(fname)
                if idx < 0 or "UFUNCTION" not in h[max(0, idx - 200):idx]:
                    add(p, f"{fname} bound with AddDynamic but not UFUNCTION()")

print(f"UHT lint: {checked} files checked")
if problems:
    print("PROBLEMS:")
    for pr in problems:
        print("  - " + pr)
    sys.exit(1)
print("  clean")
print("  NOTE: this stands in for UHT's rejections, not the compiler's.")
print("  Expect an ordinary first-compile pass on a real machine.")
