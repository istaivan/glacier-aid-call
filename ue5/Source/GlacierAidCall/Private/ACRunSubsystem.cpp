// Copyright 2026 Douglas P. Stoothoff. All Rights Reserved.

#include "ACRunSubsystem.h"
#include "ACKernel.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

namespace
{
    /** De-quantise an int array from the Bridge JSON. The web client's
     *  track.js applies exactly these divisors; if one side changes, both
     *  must. */
    void ReadScaled(const TSharedPtr<FJsonObject>& Obj, const FString& Key,
                    float Scale, TArray<float>& Out)
    {
        Out.Reset();
        const TArray<TSharedPtr<FJsonValue>>* Arr = nullptr;
        if (!Obj->TryGetArrayField(Key, Arr) || !Arr)
        {
            return;
        }
        Out.Reserve(Arr->Num());
        for (const TSharedPtr<FJsonValue>& V : *Arr)
        {
            Out.Add(static_cast<float>(V->AsNumber()) / Scale);
        }
    }
}

void UACRunSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
    Super::Initialize(Collection);
    UE_LOG(LogTemp, Log, TEXT("[GlacierAidCall] kernel v%d"), ac_version());
}

TStatId UACRunSubsystem::GetStatId() const
{
    RETURN_QUICK_DECLARE_CYCLE_STAT(UACRunSubsystem, STATGROUP_Tickables);
}

int32 UACRunSubsystem::GetKernelVersion() const
{
    return ac_version();
}

bool UACRunSubsystem::LoadStage(const FString& StageId)
{
    const FString Path = FPaths::ProjectContentDir() /
        TEXT("GlacierAidCall/Bridge") / (TEXT("track_") + StageId + TEXT(".json"));

    FString Raw;
    if (!FFileHelper::LoadFileToString(Raw, *Path))
    {
        UE_LOG(LogTemp, Warning,
               TEXT("[GlacierAidCall] no bridge file at %s"), *Path);
        return false;
    }

    TSharedPtr<FJsonObject> Root;
    const TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(Raw);
    if (!FJsonSerializer::Deserialize(Reader, Root) || !Root.IsValid())
    {
        UE_LOG(LogTemp, Warning, TEXT("[GlacierAidCall] %s is not valid JSON"),
               *Path);
        return false;
    }

    StepM = static_cast<float>(Root->GetNumberField(TEXT("stepM")));
    LengthM = static_cast<float>(Root->GetNumberField(TEXT("lengthM")));

    // scale factors mirror live/js/track.js exactly
    ReadScaled(Root, TEXT("roadZ"), 4.f, RoadZ);
    ReadScaled(Root, TEXT("curv"), 100000.f, Curv);
    ReadScaled(Root, TEXT("grade"), 10000.f, Grade);
    ReadScaled(Root, TEXT("bank"), 10000.f, Bank);

    if (Curv.Num() < 2)
    {
        UE_LOG(LogTemp, Warning, TEXT("[GlacierAidCall] %s has no geometry"),
               *Path);
        return false;
    }

    RebuildWorldPath();
    LoadedStage = StageId;
    UE_LOG(LogTemp, Log,
           TEXT("[GlacierAidCall] stage %s: %d stations, %.2f km"),
           *StageId, Curv.Num(), LengthM / 1000.f);
    return true;
}

void UACRunSubsystem::RebuildWorldPath()
{
    // Integrate the centreline from curvature, exactly as track.js does:
    //   ang += curv * step;  x += sin(ang) * step;  y += cos(ang) * step
    // Both renderers must agree about where the road is or one is lying.
    const int32 N = Curv.Num();
    PathX.SetNumZeroed(N);
    PathY.SetNumZeroed(N);
    Head.SetNumZeroed(N);
    float Ang = 0.f;
    for (int32 i = 1; i < N; ++i)
    {
        Ang += Curv[i - 1] * StepM;
        Head[i] = Ang;
        PathX[i] = PathX[i - 1] + FMath::Sin(Ang) * StepM;
        PathY[i] = PathY[i - 1] + FMath::Cos(Ang) * StepM;
    }
}

void UACRunSubsystem::StartRun(int32 EraIndex, int32 RigIndex, int32 Month,
                               int32 Seed)
{
    EraIdx = FMath::Clamp(EraIndex, 0, 7);
    RunMonth = FMath::Clamp(Month, 1, 12);
    RunSeed = static_cast<uint32>(Seed == 0 ? 1 : Seed);

    float Power = 0.f, BrakeF = 0.f, Grip = 0.f, TopSpeed = 0.f, Mass = 0.f;
    ac_era_vehicle(EraIdx, &Power, &BrakeF, &Grip, &TopSpeed, &Mass);
    ac_set_vehicle(Power, BrakeF, Grip, TopSpeed, Mass);
    ac_set_surface(EraIdx <= 2 ? 0.30f : 0.16f);
    ac_sim_reset(14.f);
    ac_traffic_reset(RunSeed, EraIdx, 0.f, 22);

    RunState = FACRunState();
    RunState.SecondsLeft = 120.f;
    bRunning = true;
}

void UACRunSubsystem::SetInput(float InThrottle, float InBrake, float InSteer)
{
    Throttle = FMath::Clamp(InThrottle, 0.f, 1.f);
    Brake = FMath::Clamp(InBrake, 0.f, 1.f);
    Steer = FMath::Clamp(InSteer, -1.f, 1.f);
}

void UACRunSubsystem::SetCarriageway(int32 InLanesEachWay, bool bDivided)
{
    RunState.LanesEachWay = FMath::Clamp(InLanesEachWay, 1, 6);
    bDividedStage = bDivided;

    if (!bDivided || RunState.LanesEachWay <= 1)
    {
        // zero restores the two-lane mountain default -- see ac_set_roadway
        ac_set_roadway(0.f, 0.f);
    }
    else
    {
        const float HalfW = LaneWidthM * RunState.LanesEachWay * 0.5f;
        ac_set_roadway(HalfW, ShoulderM);
    }
    RunState.RoadHalfM = ac_road_half();
}

void UACRunSubsystem::PlaceTraffic()
{
    // Nothing to reconcile on an undivided road: the kernel's own two-lane
    // placement IS the drawn placement, and it must be left alone.
    if (!bDividedStage || RunState.LanesEachWay <= 1)
    {
        return;
    }

    const int32 N = RunState.LanesEachWay;
    const float HalfW = LaneWidthM * N * 0.5f;
    const int32 Count = ac_traffic_count();
    for (int32 i = 0; i < Count; ++i)
    {
        // a stable lane per car, so nothing wanders across the carriageway
        const uint32 Mixed = ac_mix(static_cast<uint32>(i) * 2654435761u);
        const int32 Lane = static_cast<int32>((Mixed >> 7) % static_cast<uint32>(N));

        float Lat;
        if (ac_traffic_speed(i) >= 0.f)
        {
            Lat = -HalfW + LaneWidthM * (Lane + 0.5f);
        }
        else
        {
            // ACROSS THE MEDIAN in the collision model as well as on screen
            Lat = -(HalfW + ShoulderM + MedianM + ShoulderM + HalfW)
                  + LaneWidthM * (Lane + 0.5f);
        }
        ac_traffic_set_lat(i, Lat);
    }
}

FACStation UACRunSubsystem::SampleAt(float DistanceM) const
{
    FACStation Out;
    if (Curv.Num() < 2)
    {
        return Out;
    }
    const float F = FMath::Clamp(DistanceM / StepM, 0.f,
                                 static_cast<float>(Curv.Num()) - 1.001f);
    const int32 i = static_cast<int32>(F);
    const int32 j = FMath::Min(i + 1, Curv.Num() - 1);
    const float T = F - static_cast<float>(i);

    Out.DistanceM = DistanceM;
    Out.Curvature = FMath::Lerp(Curv[i], Curv[j], T);
    Out.Grade = FMath::Lerp(Grade[i], Grade[j], T);
    Out.Bank = FMath::Lerp(Bank[i], Bank[j], T);
    Out.ElevationM = RoadZ.IsValidIndex(j) ? FMath::Lerp(RoadZ[i], RoadZ[j], T) : 0.f;
    Out.Milepost = FMath::Max(0.f, MilepostStart - DistanceM / 1609.344f);
    return Out;
}

FVector UACRunSubsystem::WorldAt(float DistanceM, float LateralM) const
{
    if (PathX.Num() < 2)
    {
        return FVector::ZeroVector;
    }
    const float F = FMath::Clamp(DistanceM / StepM, 0.f,
                                 static_cast<float>(PathX.Num()) - 1.001f);
    const int32 i = static_cast<int32>(F);
    const int32 j = FMath::Min(i + 1, PathX.Num() - 1);
    const float T = F - static_cast<float>(i);

    const float H = FMath::Lerp(Head[i], Head[j], T);
    const float X = FMath::Lerp(PathX[i], PathX[j], T) + FMath::Cos(H) * LateralM;
    const float Y = FMath::Lerp(PathY[i], PathY[j], T) - FMath::Sin(H) * LateralM;
    const float Z = RoadZ.IsValidIndex(j) ? FMath::Lerp(RoadZ[i], RoadZ[j], T) : 0.f;

    // metres -> UE centimetres, per the convention in the header
    return FVector(X * 100.f, Y * 100.f, Z * 100.f);
}

void UACRunSubsystem::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);
    if (!bRunning || Curv.Num() < 2)
    {
        return;
    }

    const FACStation Road = SampleAt(RunState.DistanceM);
    const float GripMul = ac_surface_grip(Road.Milepost, RunMonth, RunSeed);

    ac_sim_step(DeltaTime, Throttle, Brake, Steer,
                Road.Curvature, Road.Grade, Road.Bank, GripMul);

    RunState.SpeedMps = ac_get_speed();
    RunState.LateralM = ac_get_lateral();
    RunState.Yaw = ac_get_yaw();
    RunState.Patient = ac_get_patient();
    RunState.DistanceM += RunState.SpeedMps * DeltaTime;
    RunState.SecondsLeft -= DeltaTime;

    // ONE lateral per car: place them BEFORE the step that collides with
    // them, exactly as the web client does. See PlaceTraffic().
    PlaceTraffic();

    ac_traffic_step(DeltaTime, RunState.DistanceM, RunState.LateralM,
                    Road.Curvature, GripMul);
    if (ac_traffic_take_hit() >= 0.f)
    {
        ++RunState.Contacts;
        RunState.Patient = ac_get_patient();
    }

    RunState.Gear = ac_gear_for_speed(EraIdx, RunState.SpeedMps);
    RunState.Rev = ac_gear_rev(EraIdx, RunState.Gear, RunState.SpeedMps);

    if (RunState.DistanceM >= LengthM - 40.f || RunState.SecondsLeft <= 0.f ||
        RunState.Patient <= 0.f)
    {
        bRunning = false;
    }
}
