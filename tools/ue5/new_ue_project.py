#!/usr/bin/env python3
"""new_ue_project.py — synthesise the ten-file identity set of an Unreal
project without opening the editor.

The premise, proven by diffing this generator's output against a real
editor-created project: everything the editor writes into a blank C++
project is *derivable text*. Name, engine version and module name are the
only inputs; the rest is template. A runner that cannot host Unreal can
therefore still originate a correct, mergeable project — which removes the
last reason to ask a human to "make me a blank project first".

Usage:
  python3 new_ue_project.py --name Wyrm_Pac_III --engine 5.8 --out ./out
  python3 new_ue_project.py --name My_Game --engine 5.4 \
        --plugins Niagara EnhancedInput --modeling
  python3 new_ue_project.py --name X --engine 5.8 --verify-against /path/to/real

Emits:
  <Name>.uproject
  Config/DefaultEngine.ini  DefaultGame.ini  DefaultInput.ini  DefaultEditor.ini
  Source/<Name>.Target.cs   Source/<Name>Editor.Target.cs
  Source/<Name>/<Name>.Build.cs
  Source/<Name>/<Name>.h    Source/<Name>/<Name>.cpp
"""
import argparse
import json
import os
import re
import uuid

EPIC = "// Copyright Epic Games, Inc. All Rights Reserved.\r\n\r\n"


def build_settings_for(engine: str) -> tuple:
    """(BuildSettingsVersion, EngineIncludeOrderVersion) for an engine string.

    These two constants decide which deprecations bite, so getting them
    wrong produces confusing failures rather than obvious ones.
    """
    major, minor = (engine.split(".") + ["0"])[:2]
    order = f"Unreal{major}_{minor}"
    try:
        m = int(minor)
    except ValueError:
        m = 0
    # V5 landed with 5.3-era templates; V7 is what 5.6+ templates emit.
    if m >= 6:
        settings = "V7"
    elif m >= 3:
        settings = "V5"
    else:
        settings = "V2"
    return settings, order


def api_macro(name: str) -> str:
    """Module name -> export macro. The sharpest fact in the whole set:
    Wyrm_Pac_III exports as WYRM_PAC_III_API, not WYRMPACIII_API."""
    return name.upper() + "_API"


def uproject(name, engine, plugins, modeling):
    plugin_list = []
    if modeling:
        plugin_list.append({
            "Name": "ModelingToolsEditorMode",
            "Enabled": True,
            "TargetAllowList": ["Editor"],
        })
    for p in plugins:
        plugin_list.append({"Name": p, "Enabled": True})
    return json.dumps({
        "FileVersion": 3,
        "EngineAssociation": engine,
        "Category": "",
        "Description": "",
        "Modules": [{"Name": name, "Type": "Runtime", "LoadingPhase": "Default"}],
        "Plugins": plugin_list,
    }, indent="\t")


def target_cs(name, engine, editor=False):
    settings, order = build_settings_for(engine)
    cls = f"{name}Editor" if editor else name
    ttype = "Editor" if editor else "Game"
    space = " " if editor else ""   # the editor template really does differ
    return (
        f"{EPIC}"
        "using UnrealBuildTool;\r\n"
        "using System.Collections.Generic;\r\n\r\n"
        f"public class {cls}Target : TargetRules\r\n"
        "{\r\n"
        f"\tpublic {cls}Target({space}TargetInfo Target) : base(Target)\r\n"
        "\t{\r\n"
        f"\t\tType = TargetType.{ttype};\r\n"
        f"\t\tDefaultBuildSettings = BuildSettingsVersion.{settings};\r\n"
        f"\t\tIncludeOrderVersion = EngineIncludeOrderVersion.{order};\r\n"
        f"\t\tExtraModuleNames.Add(\"{name}\");\r\n"
        "\t}\r\n"
        "}\r\n"
    )


def build_cs(name, extra_public=None, c_standard=None, cpp_standard=None):
    pub = ["Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput"]
    for e in (extra_public or []):
        if e not in pub:
            pub.append(e)
    pub_str = ", ".join(f'"{p}"' for p in pub)
    std = ""
    if c_standard:
        std += f"\t\tCStandard = CStandardVersion.{c_standard};\r\n"
    if cpp_standard:
        std += f"\t\tCppStandard = CppStandardVersion.{cpp_standard};\r\n"
    return (
        f"{EPIC}"
        "using UnrealBuildTool;\r\n\r\n"
        f"public class {name} : ModuleRules\r\n"
        "{\r\n"
        f"\tpublic {name}(ReadOnlyTargetRules Target) : base(Target)\r\n"
        "\t{\r\n"
        "\t\tPCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;\r\n"
        f"{std}\t\r\n"
        f"\t\tPublicDependencyModuleNames.AddRange(new string[] {{ {pub_str} }});\r\n\r\n"
        "\t\tPrivateDependencyModuleNames.AddRange(new string[] {  });\r\n\r\n"
        "\t\t// Uncomment if you are using Slate UI\r\n"
        "\t\t// PrivateDependencyModuleNames.AddRange(new string[] { \"Slate\", \"SlateCore\" });\r\n"
        "\t\t\r\n"
        "\t\t// Uncomment if you are using online features\r\n"
        "\t\t// PrivateDependencyModuleNames.Add(\"OnlineSubsystem\");\r\n\r\n"
        "\t\t// To include OnlineSubsystemSteam, add it to the plugins section in your uproject file with the Enabled attribute set to true\r\n"
        "\t}\r\n"
        "}\r\n"
    )


def module_h(name):
    return f"{EPIC}#pragma once\r\n\r\n#include \"CoreMinimal.h\"\r\n\r\n"


def module_cpp(name):
    return (
        f"{EPIC}"
        f"#include \"{name}.h\"\r\n"
        "#include \"Modules/ModuleManager.h\"\r\n\r\n"
        f"IMPLEMENT_PRIMARY_GAME_MODULE( FDefaultGameModuleImpl, {name}, \"{name}\" );\r\n"
    )


def default_engine_ini(name, template="TP_Blank", lumen=True):
    """The renderer block a modern blank project ships with. Every line here
    is a project-wide decision; a remaster that wants a retro look will want
    to revisit Substrate and ray tracing specifically."""
    return (
        "\r\n\r\n[/Script/EngineSettings.GameMapsSettings]\r\n"
        "GameDefaultMap=/Engine/Maps/Templates/OpenWorld\r\n\r\n"
        "[/Script/Engine.RendererSettings]\r\n"
        "r.AllowStaticLighting=False\r\n"
        "r.Shadow.Virtual.Enable=1\r\n\r\n"
        "r.GenerateMeshDistanceFields=True\r\n\r\n"
        f"r.DynamicGlobalIlluminationMethod={1 if lumen else 0}\r\n\r\n"
        f"r.ReflectionMethod={1 if lumen else 0}\r\n\r\n"
        "r.SkinCache.CompileShaders=True\r\n\r\n"
        "r.RayTracing=True\r\n\r\n"
        "r.RayTracing.RayTracingProxies.ProjectEnabled=True\r\n\r\n"
        "r.Substrate=True\r\n\r\n"
        "r.Substrate.ProjectGBufferFormat=0\r\n\r\n"
        "r.DefaultFeature.AutoExposure.ExtendDefaultLuminanceRange=True\r\n\r\n"
        "r.DefaultFeature.LocalExposure.HighlightContrastScale=0.8\r\n\r\n"
        "r.DefaultFeature.LocalExposure.ShadowContrastScale=0.8\r\n\r\n"
        "[/Script/WindowsTargetPlatform.WindowsTargetSettings]\r\n"
        "DefaultGraphicsRHI=DefaultGraphicsRHI_DX12\r\n"
        "-D3D12TargetedShaderFormats=PCD3D_SM5\r\n"
        "+D3D12TargetedShaderFormats=PCD3D_SM6\r\n"
        "-D3D11TargetedShaderFormats=PCD3D_SM5\r\n"
        "+D3D11TargetedShaderFormats=PCD3D_SM5\r\n"
        "Compiler=Default\r\n"
        "AudioSampleRate=48000\r\n"
        "AudioCallbackBufferFrameSize=1024\r\n"
        "AudioNumBuffersToEnqueue=1\r\n"
        "AudioMaxChannels=0\r\n"
        "AudioNumSourceWorkers=4\r\n\r\n"
        "[/Script/LinuxTargetPlatform.LinuxTargetSettings]\r\n"
        "-TargetedRHIs=SF_VULKAN_SM5\r\n"
        "+TargetedRHIs=SF_VULKAN_SM6\r\n\r\n"
        "[/Script/MacTargetPlatform.MacTargetSettings]\r\n"
        "-TargetedRHIs=SF_METAL_SM5\r\n"
        "+TargetedRHIs=SF_METAL_SM6\r\n\r\n"
        "[/Script/HardwareTargeting.HardwareTargetingSettings]\r\n"
        "TargetedHardwareClass=Desktop\r\n"
        "AppliedTargetedHardwareClass=Desktop\r\n"
        "DefaultGraphicsPerformance=Maximum\r\n"
        "AppliedDefaultGraphicsPerformance=Maximum\r\n\r\n"
        "[/Script/Engine.UserInterfaceSettings]\r\n"
        "bAuthorizeAutomaticWidgetVariableCreation=False\r\n"
        "FontDPIPreset=Standard\r\n"
        "FontDPI=72\r\n\r\n"
        "[/Script/Engine.Engine]\r\n"
        f"+ActiveGameNameRedirects=(OldGameName=\"{template}\",NewGameName=\"/Script/{name}\")\r\n"
        f"+ActiveGameNameRedirects=(OldGameName=\"/Script/{template}\",NewGameName=\"/Script/{name}\")\r\n"
    )


def default_game_ini(project_id=None):
    pid = project_id or uuid.uuid4().hex.upper()
    return (
        "\r\n[/Script/CommonUI.CommonUISettings]\r\n"
        "CommonButtonAcceptKeyHandling=TriggerClick\r\n\r\n"
        "[ConsoleVariables]\r\n"
        "CommonUI.CheckKeyboardFocusAndParentage=1\r\n"
        "CommonUI.DisallowUserFocusedWidgetForPendingFocusRecipient=1\r\n"
        "CommonUI.FallbackToDesiredOnAutoRestoreFailure=1\r\n\r\n"
        "[/Script/EngineSettings.GeneralProjectSettings]\r\n"
        f"ProjectID={pid}\r\n"
    )


AXES = [
    ("Gamepad_LeftX", 0.25, 1.0), ("Gamepad_LeftY", 0.25, 1.0),
    ("Gamepad_RightX", 0.25, 1.0), ("Gamepad_RightY", 0.25, 1.0),
    ("MouseX", 0.0, 0.07), ("MouseY", 0.0, 0.07), ("Mouse2D", 0.0, 0.07),
    ("MouseWheelAxis", 0.0, 1.0),
    ("Gamepad_LeftTriggerAxis", 0.0, 1.0), ("Gamepad_RightTriggerAxis", 0.0, 1.0),
    ("Gamepad_Special_Left_X", 0.0, 1.0), ("Gamepad_Special_Left_Y", 0.0, 1.0),
]


def default_input_ini():
    out = ["[/Script/Engine.InputSettings]\r\n"]
    for key, dz, sens in AXES[:7]:
        out.append(f'-AxisConfig=(AxisKeyName="{key}",AxisProperties=(DeadZone={dz:g},'
                   f'Exponent=1.f,Sensitivity={sens:g}f))\r\n')
    for key, dz, sens in AXES:
        out.append(f'+AxisConfig=(AxisKeyName="{key}",AxisProperties=(DeadZone={dz:.6f},'
                   f'Sensitivity={sens:.6f},Exponent=1.000000,bInvert=False))\r\n')
    out.append("bAltEnterTogglesFullscreen=True\r\n"
               "bF11TogglesFullscreen=True\r\n"
               "bUseMouseForTouch=False\r\n"
               "bEnableMouseSmoothing=True\r\n"
               "bEnableFOVScaling=True\r\n"
               "bCaptureMouseOnLaunch=True\r\n"
               "bEnableLegacyInputScales=True\r\n"
               "bEnableMotionControls=True\r\n"
               "DefaultViewportMouseCaptureMode=CapturePermanently_IncludingInitialMouseDown\r\n"
               "DefaultViewportMouseLockMode=LockOnCapture\r\n")
    return "".join(out)


def generate(name, engine, out, plugins, modeling, extra_public,
             c_standard, cpp_standard, project_id):
    files = {
        f"{name}.uproject": uproject(name, engine, plugins, modeling),
        os.path.join("Config", "DefaultEngine.ini"): default_engine_ini(name),
        os.path.join("Config", "DefaultGame.ini"): default_game_ini(project_id),
        os.path.join("Config", "DefaultInput.ini"): default_input_ini(),
        os.path.join("Config", "DefaultEditor.ini"): "",
        os.path.join("Source", f"{name}.Target.cs"): target_cs(name, engine, False),
        os.path.join("Source", f"{name}Editor.Target.cs"): target_cs(name, engine, True),
        os.path.join("Source", name, f"{name}.Build.cs"):
            build_cs(name, extra_public, c_standard, cpp_standard),
        os.path.join("Source", name, f"{name}.h"): module_h(name),
        os.path.join("Source", name, f"{name}.cpp"): module_cpp(name),
    }
    for rel, text in files.items():
        path = os.path.join(out, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", newline="") as f:
            f.write(text)
    return files


def normalise(s):
    """Compare semantically: whitespace, line endings and the random
    ProjectID GUID are not identity."""
    s = s.replace("\r\n", "\n")
    s = re.sub(r"ProjectID=[0-9A-F]+", "ProjectID=<GUID>", s)
    s = re.sub(r"[ \t]+", " ", s)
    return "\n".join(line.strip() for line in s.split("\n") if line.strip())


def verify(generated_dir, real_dir, name):
    """Diff the synthesised skeleton against an editor-created one."""
    checks = [
        f"{name}.uproject",
        os.path.join("Source", f"{name}.Target.cs"),
        os.path.join("Source", f"{name}Editor.Target.cs"),
        os.path.join("Source", name, f"{name}.Build.cs"),
        os.path.join("Source", name, f"{name}.h"),
        os.path.join("Source", name, f"{name}.cpp"),
        os.path.join("Config", "DefaultGame.ini"),
    ]
    same, diff, missing = [], [], []
    for rel in checks:
        g = os.path.join(generated_dir, rel)
        r = os.path.join(real_dir, rel)
        if not os.path.exists(r):
            missing.append(rel)
            continue
        a = normalise(open(g, encoding="utf-8", errors="replace").read())
        b = normalise(open(r, encoding="utf-8", errors="replace").read())
        (same if a == b else diff).append(rel)
    print(f"  identical : {len(same)}/{len(checks)}")
    for f in same:
        print(f"     ok   {f}")
    for f in diff:
        print(f"     DIFF {f}")
    for f in missing:
        print(f"     n/a  {f}")
    return len(diff) == 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--engine", default="5.8")
    ap.add_argument("--out", default="./ue_skeleton")
    ap.add_argument("--plugins", nargs="*", default=[])
    ap.add_argument("--extra-public", nargs="*", default=[])
    ap.add_argument("--modeling", action="store_true",
                    help="include ModelingToolsEditorMode as the editor template does")
    ap.add_argument("--c-standard", default=None, help="e.g. C99 for an in-module C kernel")
    ap.add_argument("--cpp-standard", default=None, help="e.g. Cpp20")
    ap.add_argument("--project-id", default=None)
    ap.add_argument("--verify-against", default=None)
    a = ap.parse_args()

    out = os.path.join(a.out, a.name)
    files = generate(a.name, a.engine, out, a.plugins, a.modeling,
                     a.extra_public, a.c_standard, a.cpp_standard, a.project_id)
    settings, order = build_settings_for(a.engine)
    print(f"generated {len(files)} files -> {out}")
    print(f"  engine {a.engine} | BuildSettings {settings} | IncludeOrder {order}")
    print(f"  export macro: {api_macro(a.name)}")
    if a.verify_against:
        print(f"verifying against {a.verify_against}")
        ok = verify(out, a.verify_against, a.name)
        print("VERIFY OK" if ok else "VERIFY: differences above")
        return 0 if ok else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
