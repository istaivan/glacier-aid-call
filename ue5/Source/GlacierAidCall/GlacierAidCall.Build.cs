// Copyright Epic Games, Inc. All Rights Reserved.

using UnrealBuildTool;

public class GlacierAidCall : ModuleRules
{
	public GlacierAidCall(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;

		PublicDependencyModuleNames.AddRange(new string[] {
			"Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput"
		});

		// Json reads the Bridge track files. The web client and this module
		// load the SAME data, so the two paths cannot disagree about the road.
		PrivateDependencyModuleNames.AddRange(new string[] {
			"Json", "JsonUtilities"
		});

		// Private/aid_kernel.c is the shared arithmetic kernel -- byte for byte
		// the file clang compiles to WebAssembly for the itch build. UBT picks
		// up .c files in the module automatically and compiles them as C, so
		// nothing needs adding here. This note exists so nobody "tidies" it
		// into a .cpp and silently changes its linkage. See Public/ACKernel.h.
		//
		// ONE kernel, FOUR targets: clang/wasm, clang/native, MSVC/UE5,
		// gcc/parity-battery.
	}
}
