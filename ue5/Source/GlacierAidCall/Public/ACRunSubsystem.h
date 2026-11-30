// Copyright 2026 Douglas P. Stoothoff. All Rights Reserved.
//
// ACRunSubsystem.h - the run, driven by the shared kernel.
//
// STANDS-ALONE RULE (WEB_TO_UE5_MODERNIZATION_PLAYBOOK): this must work with
// ZERO authored assets. No .umap, no material, no imported texture, no
// Blueprint, no input asset. Drop the module into an empty project, set the
// GameMode, press play, and the road is there. Everything below is procedural
// or comes from Bridge JSON.
//
// Stable IDs are shared with the web client: stage ids ("baker_stjoe"),
// mission ids ("transport_glacier"), era ids ("e1970"). Same strings both
// sides, per the additive-philosophy playbook.

#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "ACRunSubsystem.generated.h"

/** One resampled station of the real road. Mirrors live/data/track_*.json. */
USTRUCT(BlueprintType)
struct GLACIERAIDCALL_API FACStation
{
    GENERATED_BODY()

    /** Metres along the route from the start of the stage. */
    UPROPERTY(BlueprintReadOnly, Category = "Road")
    float DistanceM = 0.f;

    /** Signed curvature, 1/m. Positive bends left. */
    UPROPERTY(BlueprintReadOnly, Category = "Road")
    float Curvature = 0.f;

    /** Rise over run. Negative is descending, which is most of this road. */
    UPROPERTY(BlueprintReadOnly, Category = "Road")
    float Grade = 0.f;

    /** Superelevation e, banked into the turn. */
    UPROPERTY(BlueprintReadOnly, Category = "Road")
    float Bank = 0.f;

    /** USGS 3DEP elevation, metres. */
    UPROPERTY(BlueprintReadOnly, Category = "Road")
    float ElevationM = 0.f;

    /** WSDOT milepost. SR-542 counts down from 57.26 at Artist Point. */
    UPROPERTY(BlueprintReadOnly, Category = "Road")
    float Milepost = 0.f;
};

/** Live run state, read straight out of the kernel each tick. */
USTRUCT(BlueprintType)
struct GLACIERAIDCALL_API FACRunState
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "Run") float SpeedMps = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Run") float LateralM = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Run") float Yaw = 0.f;

    /** 1 = stable on arrival, 0 = you lost them. The whole design argument. */
    UPROPERTY(BlueprintReadOnly, Category = "Run") float Patient = 1.f;

    UPROPERTY(BlueprintReadOnly, Category = "Run") float DistanceM = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Run") float SecondsLeft = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Run") int32 Gear = 0;
    UPROPERTY(BlueprintReadOnly, Category = "Run") float Rev = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Run") int32 Contacts = 0;

    /** Half-width of the carriageway the rig is on, metres. Two-lane roads
     *  report 4.6; a six-lane interstate reports 11.0. Published so the UI
     *  and any lane-keeping aid read the same figure the sim does. */
    UPROPERTY(BlueprintReadOnly, Category = "Run") float RoadHalfM = 4.6f;

    /** Lanes each way. 1 on an undivided road. */
    UPROPERTY(BlueprintReadOnly, Category = "Run") int32 LanesEachWay = 1;
};

/**
 * Loads a stage from Bridge JSON, steps the shared kernel, and answers where
 * the road is. The UE side of the dual path.
 */
UCLASS()
class GLACIERAIDCALL_API UACRunSubsystem : public UTickableWorldSubsystem
{
    GENERATED_BODY()

public:
    // USubsystem
    virtual void Initialize(FSubsystemCollectionBase& Collection) override;

    // FTickableGameObject
    virtual void Tick(float DeltaTime) override;
    virtual TStatId GetStatId() const override;
    virtual bool IsTickable() const override { return bRunning; }

    /** Load Content/GlacierAidCall/Bridge/track_<StageId>.json. */
    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    bool LoadStage(const FString& StageId);

    /** Begin a run. EraIndex 0=1950s .. 7=2020s. */
    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    void StartRun(int32 EraIndex, int32 RigIndex, int32 Month, int32 Seed);

    /** Driver input for this frame, all -1..1 or 0..1. */
    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    void SetInput(float InThrottle, float InBrake, float InSteer);

    /** Interpolated road properties at a distance along the route. */
    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    FACStation SampleAt(float DistanceM) const;

    /** World-space centreline point, in UE centimetres.
     *  Coordinate convention, declared once: the track's local metres map
     *  X_ue = x_m * 100, Y_ue = z_m * 100 (forward), Z_ue = elevation * 100. */
    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    FVector WorldAt(float DistanceM, float LateralM) const;

    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    FACRunState GetRunState() const { return RunState; }

    /** Kernel version, x100. Must equal the web client's VERSION. */
    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    int32 GetKernelVersion() const;

    /**
     * Declare the cross-section of the road the rig is on.
     *
     * MUST be called by whatever builds the road mesh, and it must be told
     * the truth, because the sim's opinion of where the shoulder starts comes
     * from nowhere else. Leave it unset and a six-lane interstate hems the
     * driver into its middle lanes with gravel drag, which is exactly what
     * the web client did until v2.75.
     */
    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    void SetCarriageway(int32 InLanesEachWay, bool bDivided);

    /**
     * Place a traffic car, in metres from the centreline of the PLAYER'S
     * carriageway.
     *
     * The kernel's traffic model is written for a two-lane road and puts
     * opposing cars 2.4 m away. On a divided highway they belong across the
     * median -- and if the renderer moves them there without telling the
     * kernel, the player is shunted by a car they cannot see. That shipped in
     * the web client through v2.57 and it is the reason this function is
     * public rather than an internal detail: ONE lateral per car, and this is
     * where it is set.
     */
    UFUNCTION(BlueprintCallable, Category = "Glacier Aid Call")
    void PlaceTraffic();

private:
    void RebuildWorldPath();

    /** Lane geometry, mirroring DIV in the web client's render3d.js. */
    static constexpr float LaneWidthM = 3.66f;
    static constexpr float ShoulderM = 3.0f;
    static constexpr float MedianM = 15.0f;

    UPROPERTY() FString LoadedStage;
    UPROPERTY() FACRunState RunState;

    TArray<float> Curv, Grade, Bank, RoadZ, PathX, PathY, Head;
    float StepM = 20.f;
    float LengthM = 0.f;
    float MilepostStart = 57.2f;
    int32 EraIdx = 5;
    uint32 RunSeed = 1;
    int32 RunMonth = 7;

    float Throttle = 0.f, Brake = 0.f, Steer = 0.f;
    bool bRunning = false;
    bool bDividedStage = false;
};
