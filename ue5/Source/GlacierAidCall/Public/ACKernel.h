// Copyright 2026 Douglas P. Stoothoff. All Rights Reserved.
//
// ACKernel.h - the shared arithmetic kernel, declared for C++.
//
// Private/aid_kernel.c is BYTE-FOR-BYTE the file that clang compiles to
// WebAssembly for the itch client and that gcc compiles for the parity
// battery. It is not a port, a mirror, or a translation. UBT compiles it as
// part of this module, so the handling model, the patient-stability model, the
// per-decade gearboxes, the traffic AI and the scoring are literally the same
// machine code path on every target.
//
// That is the whole point of the dual path: when the web build and the UE
// build disagree about how fast a 1972 rig corners, one of them is wrong. This
// arrangement makes that impossible.
//
// The `extern "C"` block is required. Without it the C++ compiler mangles the
// names and the link fails with symbols nobody recognises.

#pragma once

#include "CoreMinimal.h"
// Must be the LAST include, and must be present because of the UENUM below.
// The static lint caught its absence here before it could cost a round trip
// through a real machine, which is exactly what that lint is for.
#include "ACKernel.generated.h"

extern "C"
{
    // ---- lifecycle ---------------------------------------------------------
    void  ac_sim_reset(float StartSpeed);
    void  ac_set_vehicle(float Power, float Brake, float Grip,
                         float TopSpeed, float Mass);
    void  ac_set_surface(float Roughness);

    /** Patient fragility and the lateral g below which cornering is free.
     *  Slides with difficulty; see DIFFICULTY in the web client's game.js. */
    void  ac_set_patient_frailty(float Frailty, float CornerFloor);

    /** THE DRIVABLE CROSS-SECTION, both metres, both from the centreline of
     *  the carriageway the player is on. Zero or negative restores the
     *  two-lane mountain default.
     *
     *  This exists because a six-lane carriageway is 11 m half-width and the
     *  sim was hemming the driver into the middle lanes of six with a figure
     *  sized for SR-542. Whoever LAYS OUT the lanes tells the kernel how wide
     *  the result was -- in UE that is whatever builds the road mesh. */
    void  ac_set_roadway(float HalfWidth, float Shoulder);
    float ac_road_half(void);
    float ac_road_shoulder(void);

    /** ONE definition of what an impact does, shared by the traffic shunt and
     *  by a deer strike. Severity 0..1. */
    void  ac_impact(float Severity);

    /** One integration step. dt seconds; throttle/brake 0..1; steer -1..1;
     *  curvature 1/m signed; grade rise/run; bank superelevation; grip_mul
     *  surface multiplier. */
    void  ac_sim_step(float DeltaSeconds, float Throttle, float Brake,
                      float Steer, float Curvature, float Grade, float Bank,
                      float GripMultiplier);

    /** Landing after a crest. Airtime is fun; the landing is not. */
    void  ac_land(float AirSeconds);

    // ---- readback ----------------------------------------------------------
    float ac_get_speed(void);
    float ac_get_lateral(void);
    float ac_get_drift(void);
    float ac_get_yaw(void);
    float ac_get_patient(void);
    float ac_get_strain(void);
    float ac_get_odo(void);
    int   ac_version(void);

    // ---- era ladders -------------------------------------------------------
    int   ac_era_limit_mph(int Year, int RoadClass);
    int   ac_pole_design(int RebuiltYear);
    int   ac_pole_design_at(int RebuiltYear, int MilepostTimesTen);
    void  ac_era_vehicle(int EraIndex, float* Power, float* Brake, float* Grip,
                         float* TopSpeed, float* Mass);

    // ---- gearboxes ---------------------------------------------------------
    int   ac_gear_count(int Era);
    float ac_gear_top_mps(int Era, int Gear);
    int   ac_gear_for_speed(int Era, float Speed);
    float ac_gear_rev(int Era, int Gear, float Speed);

    // ---- traffic -----------------------------------------------------------
    void  ac_traffic_reset(unsigned Seed, int Era, float PlayerS, int Count);
    void  ac_traffic_step(float DeltaSeconds, float PlayerS, float PlayerLat,
                          float Curvature, float GripMultiplier);
    int   ac_traffic_count(void);
    float ac_traffic_s(int Index);
    float ac_traffic_lat(int Index);
    float ac_traffic_speed(int Index);
    int   ac_traffic_kind(int Index);
    int   ac_traffic_behaviour(int Index);
    float ac_traffic_take_hit(void);

    /** Write a car's lateral back, so the position that is DRAWN is the
     *  position that COLLIDES.
     *
     *  The traffic model is written for a two-lane road and places opposing
     *  cars at +/-2.4 m. Any renderer that draws a divided highway has to put
     *  them across the median instead -- and if it does that without telling
     *  the kernel, the player is hit by a car thirty metres away that they
     *  cannot see. That shipped in the web client through v2.57. Whatever
     *  places traffic in UE must write its decision back through here. */
    void  ac_traffic_set_lat(int Index, float LateralM);

    // ---- weather -----------------------------------------------------------
    float ac_black_ice(float Milepost, int Month, unsigned Seed);
    int   ac_ice_kind(float Milepost, int Month, unsigned Seed);
    float ac_fog_density(float Milepost, int Month, unsigned Seed);
    float ac_fog_visibility(float Density, float ClearMetres);
    float ac_fog_grip_penalty(float Density);

    /** The checkpoint rally: a patient in real trouble gets a chance of a
     *  chunk back for what the driver actually threaded. VETERAN and ARCADE
     *  only. Returns the fraction recovered, or 0. */
    float ac_checkpoint_rally(int CheckpointIndex, int Difficulty,
                              float Pressure, unsigned Seed);

    // ---- rotary wing -------------------------------------------------------
    /** The flight model. Deliberately NOT ac_sim_step: that is a road model,
     *  works in lateral offset from a centreline, and has no business flying.
     *  This carries its own world-space state.
     *
     *  Heading is a unit VECTOR rather than an angle, because the kernel is
     *  freestanding and owns no trig -- it rotates by small-angle
     *  approximation and the renderer does the only sine in the system.
     *
     *  Controls, as specified: ONE cyclic axis forward through the hover into
     *  genuine rearward flight (there is no brake on a helicopter),
     *  collective, and pedal whose authority falls off with speed. */
    void  ac_heli_set(int EraArchetype);
    void  ac_heli_reset(float X, float Z, float Alt, float HeadingX,
                        float HeadingZ);
    void  ac_heli_step(float DeltaSeconds, float Cyclic, float Collective,
                       float Yaw, float GroundAlt);
    float ac_heli_x(void);
    float ac_heli_z(void);
    float ac_heli_alt(void);
    float ac_heli_hx(void);
    float ac_heli_hz(void);
    float ac_heli_speed(void);
    float ac_heli_climb(void);
    float ac_heli_bank(void);
    /** 1 while settling with power. Adding collective makes it worse; the
     *  escape is to fly forward and regain translational lift. */
    float ac_heli_vrs(void);

    // ---- scoring and noise -------------------------------------------------
    int      ac_score(float SecondsRemaining, float Patient, float DistanceM,
                      int Checkpoints);
    int      ac_rank(float SecondsRemaining, float Patient, float FracComplete);
    unsigned ac_rand(unsigned* State);
    float    ac_randf(unsigned* State);
    unsigned ac_mix(unsigned X);
    float    ac_surface_grip(float Milepost, int Month, unsigned Seed);
}

/** Traffic behaviour, mirroring the AC_BEH_* constants in the kernel. */
UENUM(BlueprintType)
enum class EACTrafficBehaviour : uint8
{
    Cruise   UMETA(DisplayName = "Cruise"),
    Slow     UMETA(DisplayName = "Slow / sightseeing"),
    Local    UMETA(DisplayName = "Local"),
    Reckless UMETA(DisplayName = "Reckless"),
    Oncoming UMETA(DisplayName = "Oncoming")
};

/** Surface ice, mirroring ac_ice_kind(). */
UENUM(BlueprintType)
enum class EACIceKind : uint8
{
    Dry      UMETA(DisplayName = "Dry"),
    BlackIce UMETA(DisplayName = "Black ice"),
    SheetIce UMETA(DisplayName = "Sheet ice")
};

/**
 * Era archetype for the airframe, mirroring the table in ac_heli_set().
 * A 1950s piston at 75 kt against a modern twin at 140 kt is twice the speed
 * across seventy years, which is the era story of air ambulance in one number.
 */
UENUM(BlueprintType)
enum class EACAirframe : uint8
{
    Piston50s      UMETA(DisplayName = "Piston, 1950s"),
    TurbineSingle  UMETA(DisplayName = "Turbine single, 1970s"),
    TwinEMS        UMETA(DisplayName = "Twin EMS, 1980s"),
    ModernLightTwin UMETA(DisplayName = "Modern light twin"),
    NavySAR        UMETA(DisplayName = "Navy SAR medium"),
    CanadianSAR    UMETA(DisplayName = "Canadian SAR heavy")
};
