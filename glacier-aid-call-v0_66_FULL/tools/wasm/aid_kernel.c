/* aid_kernel.c — AID CALL shared arithmetic kernel.
 *
 * Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * One file, three homes:
 *   web    clang --target=wasm32 -nostdlib  ->  live/aid_kernel.wasm
 *   UE5    compiled into the game module    ->  ue5/Source/.../Private/
 *   parity gcc -DAC_SELFTEST                ->  tools/wasm/parity battery
 *
 * Everything numeric the game is judged on lives here: the OutRun handling
 * step, the patient-stability model that makes SPEED cost something, the
 * era ladders for posted limits and pole heads, and the rank curve. If a
 * number matters, it is computed once, in this file, and the JS twin is
 * checked against it.
 *
 * Freestanding rules: no libc, no libm, no globals that need init. Trig is
 * avoided entirely by working in road-relative coordinates -- the renderer
 * owns the only sin/cos in the project.
 */

/* ---- portable intrinsics ------------------------------------------------ */
/* MSVC has no __builtin_sqrtf/__builtin_floor; UE5 builds with MSVC on
 * Windows, so route through <math.h> there and keep the builtins for the
 * clang/gcc paths where -nostdlib means math.h is unavailable. */
#if defined(_MSC_VER)
  #include <math.h>
  #define AC_SQRT(x)  ((float)sqrt((double)(x)))
  #define AC_FLOOR(x) ((float)floor((double)(x)))
  #define AC_FABS(x)  ((float)fabs((double)(x)))
#else
  #define AC_SQRT(x)  __builtin_sqrtf(x)
  #define AC_FLOOR(x) __builtin_floorf(x)
  #define AC_FABS(x)  __builtin_fabsf(x)
#endif

#define AC_VERSION 50   /* 0.50, matched against live/js/main.js VERSION */

static float ac_min(float a, float b) { return a < b ? a : b; }
static float ac_max(float a, float b) { return a > b ? a : b; }
static float ac_clamp(float v, float lo, float hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

/* ---- the run ------------------------------------------------------------ */

typedef struct {
    float speed;      /* m/s along the road                                  */
    float lateral;    /* metres from centreline, + = left of travel          */
    float drift;      /* lateral velocity, m/s -- the OutRun slide           */
    float yaw;        /* body angle relative to the road, radians-ish        */
    float patient;    /* 1 = stable on arrival, 0 = you lost them            */
    float strain;     /* smoothed insult rate, drives the monitor's tone     */
    float airborne;   /* seconds since the wheels left the crest             */
    float odo;        /* metres travelled this run                           */
    float roughness;  /* 0..1 surface, era + season set it                   */
    /* vehicle envelope, filled by ac_set_vehicle */
    float power, brake, grip, topSpeed, mass;
} ACSim;

static ACSim G;

/* Road half-width in metres. SR-542 above Glacier is a genuine two-lane;
 * the shoulder is where the rumble and the patient's opinion begin. */
#define AC_ROAD_HALF   4.6f
#define AC_SHOULDER    2.2f

void ac_sim_reset(float start_speed) {
    G.speed = start_speed;
    G.lateral = 0.0f;
    G.drift = 0.0f;
    G.yaw = 0.0f;
    G.patient = 1.0f;
    G.strain = 0.0f;
    G.airborne = 0.0f;
    G.odo = 0.0f;
}

/* Vehicle envelope per era. The 1950s Cadillac ambulance and a 2020s Type I
 * box on a chassis cab are not the same instrument, and the run should feel
 * it: early rigs are quicker to lean, slower to stop, and much worse for the
 * patient in a corner. */
void ac_set_vehicle(float power, float brake, float grip,
                    float top_speed, float mass) {
    G.power = power;
    G.brake = brake;
    G.grip = grip;
    G.topSpeed = top_speed;
    G.mass = mass;
}

void ac_set_surface(float roughness) { G.roughness = ac_clamp(roughness, 0.0f, 1.0f); }

/* One integration step.
 *   dt         seconds
 *   throttle   0..1
 *   brake      0..1
 *   steer      -1..1, + = left
 *   curvature  1/m, signed, + = road bends left
 *   grade      rise/run, + = climbing
 *   bank       superelevation e, + = banked to the left
 *   grip_mul   surface multiplier (ice, snow, wet) 0..1
 */
void ac_sim_step(float dt, float throttle, float brake, float steer,
                 float curvature, float grade, float bank, float grip_mul) {
    if (dt <= 0.0f) return;
    if (dt > 0.05f) dt = 0.05f;          /* never let a stall become a launch */

    const float g = 9.81f;
    float grip = ac_max(0.05f, G.grip * ac_clamp(grip_mul, 0.05f, 1.2f));

    /* --- longitudinal ---------------------------------------------------- */
    float v = G.speed;
    float drive = throttle * G.power * (1.0f - v / (G.topSpeed * 1.35f));
    if (drive < 0.0f) drive = 0.0f;
    float slow = brake * G.brake * grip;
    float drag = 0.0016f * v * v + 0.35f;
    float hill = -grade * g;                         /* downhill accelerates */
    float rough = G.roughness * 1.4f;

    /* off the shoulder: the gravel takes the speed and shakes the patient */
    float off = AC_FABS(G.lateral) - AC_ROAD_HALF;
    float off_amt = off > 0.0f ? ac_min(1.0f, off / AC_SHOULDER) : 0.0f;
    drag += off_amt * (6.0f + v * 0.25f);

    v += (drive - slow - drag + hill - rough) * dt;
    if (v < 0.0f) v = 0.0f;
    if (v > G.topSpeed * 1.35f) v = G.topSpeed * 1.35f;

    /* --- lateral: the OutRun feel ---------------------------------------- */
    /* Centrifugal push scales with v^2 * curvature, exactly as the arcade
     * cabinets did; superelevation gives some of it back. Steering authority
     * falls off with speed so the wheel stays honest at 90 mph. */
    float centri = v * v * curvature;
    float bank_help = bank * g * 1.15f;
    float net_lat = centri - bank_help;              /* m/s^2 pushing right  */

    float steer_auth = grip * (13.0f / (1.0f + v * 0.055f));
    float commanded = steer * steer_auth * (v > 0.4f ? 1.0f : v * 2.5f);

    float accel_lat = commanded - net_lat;
    float limit = grip * g;                          /* the friction circle  */
    float slip = 0.0f;
    if (AC_FABS(accel_lat) > limit) {
        slip = (AC_FABS(accel_lat) - limit) / limit;
        accel_lat = accel_lat > 0.0f ? limit : -limit;
    }

    G.drift += accel_lat * dt;
    G.drift *= (1.0f - ac_min(0.85f, (5.5f * grip) * dt));   /* tyres bite back */
    G.lateral += G.drift * dt;
    G.yaw = ac_clamp(G.drift * 0.11f + steer * 0.16f, -0.9f, 0.9f);

    /* the guardrail of last resort -- you can leave the road, not the world */
    float bound = AC_ROAD_HALF + AC_SHOULDER + 3.0f;
    if (G.lateral > bound)  { G.lateral = bound;  G.drift *= -0.25f; }
    if (G.lateral < -bound) { G.lateral = -bound; G.drift *= -0.25f; }

    /* --- the patient ------------------------------------------------------ */
    /* This is the whole design argument for a SPEED jam: an ambulance is the
     * one vehicle where going fast is not free. Lateral g, braking g, gravel
     * and landings all insult the person in the back; smooth speed does not.
     * Under about 0.35 g nothing accumulates, so a clean fast line is
     * genuinely the optimal play rather than a slow one. */
    /* THE LOAD, NOT THE RESIDUAL.
     *
     * This was wrong and it hollowed out the whole design. `accel_lat` is the
     * NET of the corner's push and the driver's correction — so a driver who
     * successfully holds a line through a fast bend produces a net near zero,
     * and the patient felt nothing at all. The harness caught it: a reckless
     * flat-out run scored 0.995 against a clean run's 1.000.
     *
     * What a body in the back actually feels is the cornering load itself:
     * v^2 * curvature, less whatever the banking gives back. Holding the line
     * perfectly does not spare them — only slowing down does. Which is the
     * entire argument of the game. */
    float corner_load = AC_FABS(net_lat);
    float lat_g = corner_load / g;
    float brake_g = (slow / g);
    float insult = 0.0f;
    if (lat_g > 0.35f)   insult += (lat_g - 0.35f) * 1.60f;
    if (brake_g > 0.45f) insult += (brake_g - 0.45f) * 0.85f;
    insult += off_amt * 0.55f;
    insult += slip * 0.40f;
    insult += G.roughness * 0.10f;

    G.strain += (insult - G.strain) * ac_min(1.0f, 3.0f * dt);
    G.patient -= insult * dt * 0.055f;
    if (G.patient < 0.0f) G.patient = 0.0f;
    /* a stretch of smooth driving recovers a little, but never all of it */
    if (insult < 0.05f && G.patient < 1.0f)
        G.patient = ac_min(1.0f, G.patient + dt * 0.006f);

    G.speed = v;
    G.odo += v * dt;
}

/* Landing after a crest: airtime is fun, the landing is not. */
void ac_land(float air_seconds) {
    float hit = ac_clamp(air_seconds, 0.0f, 2.0f);
    G.patient -= hit * hit * 0.035f;
    if (G.patient < 0.0f) G.patient = 0.0f;
    G.drift *= 0.5f;
}

float ac_get_speed(void)   { return G.speed; }
float ac_get_lateral(void) { return G.lateral; }
float ac_get_drift(void)   { return G.drift; }
float ac_get_yaw(void)     { return G.yaw; }
float ac_get_patient(void) { return G.patient; }
float ac_get_strain(void)  { return G.strain; }
float ac_get_odo(void)     { return G.odo; }
int   ac_version(void)     { return AC_VERSION; }

/* ---- era ladders -------------------------------------------------------- */

/* Posted limits on Mount Baker Highway by decade. Washington signed rural
 * two-lane at 60 before the 1974 federal 55, dropped to 55, and the modern
 * mountain section is posted well below both -- which is why the old eras
 * feel faster even in a worse vehicle. class: 0 mountain two-lane,
 * 1 valley two-lane, 2 town, 3 freeway. */
int ac_era_limit_mph(int year, int road_class) {
    int base;
    if      (year < 1956) base = 50;
    else if (year < 1966) base = 60;
    else if (year < 1974) base = 60;
    else if (year < 1987) base = 55;   /* the national maximum speed limit   */
    else if (year < 1996) base = 55;
    else if (year < 2006) base = 60;
    else                  base = 60;

    switch (road_class) {
        case 0: return base - 15;                     /* mountain two-lane  */
        case 1: return base - 5;
        case 2: return year < 1966 ? 30 : 25;         /* town               */
        case 3:                                       /* freeway            */
            if (year < 1974) return 70;
            if (year < 1987) return 55;
            if (year < 1996) return 65;
            return 70;
        default: return base;
    }
}

/* Pole head design index for a pole last rebuilt in `year`.
 * The ladder is documented in docs/POLE_LINE.md; index 0 is the old
 * braced-crossarm "backward 4" with upright pin insulators, index 8 the
 * modern composite vertical. Kept here so web and UE5 cannot disagree. */
int ac_pole_design(int rebuilt_year) {
    static const int since[9] = {
        1900, 1935, 1958, 1972, 1986, 1996, 2004, 2014, 2021
    };
    int i, k = 0;
    for (i = 0; i < 9; ++i) if (rebuilt_year >= since[i]) k = i;
    return k;
}

/* Design 9 is a LOCAL variant, not a rung on the ladder.
 *
 * Douglas: on the straight between Maple Falls and Kendall, heading toward
 * Al Leavitt's gravel pit, the old heads terminate in what reads as an E
 * lying on its side -- the tines pointing straight up. That is a crossarm
 * with three TALL upright pins and no knee brace: the arm is the E's spine,
 * the three pins are its tines. It is visibly not the braced "backward 4"
 * that runs the rest of the line, which is exactly why it is memorable.
 *
 * milepost_x10 is the milepost times ten, so this stays integer-only for the
 * freestanding wasm build. The segment is roughly MP 25 to MP 28. */
int ac_pole_design_at(int rebuilt_year, int milepost_x10) {
    int base = ac_pole_design(rebuilt_year);
    if (base <= 2 && milepost_x10 >= 250 && milepost_x10 <= 283) return 9;
    return base;
}

/* Vehicle envelope for the era's rig. Returns via out params so the twin can
 * mirror one table rather than nine. index: 0=1950s .. 7=2020s */
void ac_era_vehicle(int era_idx, float *power, float *brake, float *grip,
                    float *top_speed, float *mass) {
    /* The era tradeoff, and it is a real one rather than a balance decision:
     * a 1950s professional car is built on a big passenger chassis and is
     * genuinely FASTER flat out than a modern Type I box, which is a truck
     * with a governor. What the old rig does not have is brakes, grip, or any
     * kindness toward the person in the back. Top speeds below are the
     * chassis families' realistic figures, m/s:
     *   94, 100, 85, 85, 76, 78, 80, 80 mph */
    static const float P[8] = { 5.4f, 6.1f, 6.8f, 6.2f, 6.6f, 7.2f, 7.8f, 8.1f };
    static const float B[8] = { 5.8f, 6.4f, 7.0f, 7.6f, 8.6f, 9.4f, 10.2f, 10.8f };
    static const float G_[8] = { 0.62f, 0.66f, 0.70f, 0.74f, 0.80f, 0.86f, 0.90f, 0.93f };
    static const float T[8] = { 42.0f, 45.0f, 38.0f, 38.0f, 34.0f, 35.0f, 36.0f, 36.0f };
    static const float M[8] = { 2600.f, 2750.f, 2900.f, 3100.f, 3900.f, 4400.f, 4900.f, 5200.f };
    int i = era_idx < 0 ? 0 : (era_idx > 7 ? 7 : era_idx);
    if (power) *power = P[i];
    if (brake) *brake = B[i];
    if (grip) *grip = G_[i];
    if (top_speed) *top_speed = T[i];
    if (mass) *mass = M[i];
}

/* ---- gearboxes ---------------------------------------------------------- */

/* Ambulances are built on commercial chassis, so the transmission is whatever
 * the chassis family carried that decade -- and the count really does climb
 * from three speeds to ten across the eras, which is why the 1960s rig feels
 * like it is straining and the modern one never is.
 *
 *   1950s  4-speed Hydra-Matic (Cadillac/Superior professional chassis)
 *   1960s  3-speed Turbo Hydra-Matic
 *   1970s  3-speed TorqueFlite, modular van
 *   1980s  4-speed automatic with overdrive
 *   1990s  4-speed electronic overdrive, diesel chassis cab
 *   2000s  5-speed TorqShift-class
 *   2010s  6-speed TorqShift-class
 *   2020s  10-speed
 *
 * These are the chassis FAMILIES a district would have run, not a claim about
 * a specific vehicle -- docs/ERA_RESEARCH.md says so plainly. Ratios are
 * expressed as the fraction of the era's top speed at which each gear tops
 * out, which is what the tachometer and the shift logic actually need. */

#define AC_MAX_GEARS 10

static const int AC_GEAR_N[8] = { 4, 3, 3, 4, 4, 5, 6, 10 };

static const float AC_GEAR_TOP[8][AC_MAX_GEARS] = {
    { .22f, .42f, .68f, 1.00f },
    { .30f, .62f, 1.00f },
    { .30f, .62f, 1.00f },
    { .26f, .48f, .74f, 1.00f },
    { .25f, .47f, .73f, 1.00f },
    { .20f, .38f, .58f, .79f, 1.00f },
    { .17f, .32f, .48f, .64f, .82f, 1.00f },
    { .12f, .21f, .30f, .40f, .50f, .60f, .71f, .82f, .91f, 1.00f }
};

static int ac_era_clamp(int e) { return e < 0 ? 0 : (e > 7 ? 7 : e); }

int ac_gear_count(int era) { return AC_GEAR_N[ac_era_clamp(era)]; }

/* Road speed at which `gear` tops out, m/s. */
float ac_gear_top_mps(int era, int gear) {
    int e = ac_era_clamp(era);
    int n = AC_GEAR_N[e];
    float top;
    if (gear < 0) gear = 0;
    if (gear >= n) gear = n - 1;
    ac_era_vehicle(e, 0, 0, 0, &top, 0);
    return AC_GEAR_TOP[e][gear] * top;
}

/* Which gear a slushbox would have selected at this road speed. */
int ac_gear_for_speed(int era, float v) {
    int e = ac_era_clamp(era), n = AC_GEAR_N[e], g;
    for (g = 0; g < n; ++g)
        if (v <= ac_gear_top_mps(e, g)) return g;
    return n - 1;
}

/* Tachometer 0..1 for the Pole-Position-style needle: where this speed sits
 * inside the selected gear's band. */
float ac_gear_rev(int era, int gear, float v) {
    int e = ac_era_clamp(era);
    float lo = gear <= 0 ? 0.0f : ac_gear_top_mps(e, gear - 1);
    float hi = ac_gear_top_mps(e, gear);
    if (hi <= lo) return 0.0f;
    return ac_clamp(0.18f + 0.82f * (v - lo) / (hi - lo), 0.0f, 1.0f);
}

/* ---- scoring ------------------------------------------------------------ */

/* Arrival score. Time matters (it is a SPEED jam) but a patient delivered at
 * 0.2 is worth less than a slower one delivered whole -- the multiplier is
 * the design statement. */
int ac_score(float seconds_remaining, float patient, float distance_m,
             int checkpoints) {
    float t = ac_max(0.0f, seconds_remaining);
    float base = distance_m * 0.55f + t * 240.0f + (float)checkpoints * 1500.0f;
    float mult = 0.25f + patient * patient * 1.75f;
    float s = base * mult;
    return (int)AC_FLOOR(s);
}

/* Letter rank, 0=D 1=C 2=B 3=A 4=S. */
int ac_rank(float seconds_remaining, float patient, float frac_complete) {
    if (frac_complete < 0.999f) return 0;
    float q = patient * 0.68f + ac_min(1.0f, seconds_remaining / 90.0f) * 0.32f;
    if (q > 0.94f) return 4;
    if (q > 0.84f) return 3;
    if (q > 0.70f) return 2;
    if (q > 0.52f) return 1;
    return 0;
}

/* ---- deterministic noise ------------------------------------------------ */

/* xorshift32 -- traffic, weather cells and incident placement all draw from
 * this so a seed reproduces a run exactly on web and in UE5. */
unsigned ac_rand(unsigned *state) {
    unsigned x = *state ? *state : 0x9E3779B9u;
    x ^= x << 13; x ^= x >> 17; x ^= x << 5;
    *state = x;
    return x;
}

/* Avalanche a weak seed before it is used. Raw xorshift32 seeded with small
 * neighbouring integers produces near-identical first draws -- seeds 1..10
 * came out within 1e-4 of each other, which would have made every winter
 * look the same. Finalise first, then shift. */
unsigned ac_mix(unsigned x) {
    x += 0x9E3779B9u;
    x ^= x >> 16; x *= 0x7FEB352Du;
    x ^= x >> 15; x *= 0x846CA68Bu;
    x ^= x >> 16;
    return x ? x : 0x9E3779B9u;
}

float ac_randf(unsigned *state) {
    return (float)(ac_rand(state) >> 8) / 16777216.0f;
}

/* Snow/ice grip for a milepost in a given month. Douglas's brief: the aid
 * calls are always above Glacier, ice starts around MP 44 and the ski area
 * at MP 55 is the worst of it. Below Glacier the road is merely wet. */
float ac_surface_grip(float milepost, int month, unsigned seed) {
    unsigned s = ac_mix(seed ^ ((unsigned)(milepost * 4.0f) * 2654435761u)
                             ^ ((unsigned)month * 40503u));
    float r = ac_randf(&s);
    /* winter severity 0 in August, 1 in January */
    static const float sev[12] = {
        1.00f, 0.95f, 0.80f, 0.55f, 0.25f, 0.05f,
        0.00f, 0.00f, 0.10f, 0.40f, 0.75f, 0.95f
    };
    int m = month < 1 ? 0 : (month > 12 ? 11 : month - 1);
    float winter = sev[m];
    /* altitude proxy: nothing below MP 33, ramping hard past MP 44 */
    float alt = ac_clamp((milepost - 33.0f) / 22.0f, 0.0f, 1.0f);
    float ice = winter * alt * alt * (0.65f + r * 0.35f);
    return ac_clamp(1.0f - ice * 0.72f, 0.24f, 1.0f);
}

/* ---- traffic ------------------------------------------------------------ */

/* Other road users, simulated in the kernel so a seed reproduces the same
 * near-miss on web and in UE5.
 *
 * Bodies are period silhouettes, not makes: the reference Douglas gave is the
 * reverse of the old US $10 note, where the cars parked around the Treasury
 * are unmistakably of their decade and unmistakably nobody's model. `kind`
 * indexes a silhouette family, and the era decides which families exist.
 *
 * Behaviour matters more than geometry here. Most drivers on SR-542 are
 * tourists doing well under the limit; a few are locals who know the road;
 * and some are genuinely reckless -- crossing the centre line on blind
 * curves, braking late, overtaking into oncoming traffic. Those are the ones
 * an ambulance actually has to read. */

#define AC_MAX_TRAFFIC 48

#define AC_BEH_CRUISE   0   /* at or under the limit, holds its lane        */
#define AC_BEH_SLOW     1   /* tourist, sightseeing, unpredictable braking  */
#define AC_BEH_LOCAL    2   /* quick, tidy, uses the whole lane             */
#define AC_BEH_RECKLESS 3   /* crosses the line, overtakes blind            */
#define AC_BEH_ONCOMING 4   /* climbing, in the opposing lane               */

typedef struct {
    float s;        /* metres along the route (same axis as the player)     */
    float lat;      /* metres from centreline, + = left of the player's travel */
    float v;        /* m/s, signed along the player's direction of travel   */
    float cruise;   /* the speed this driver WANTS -- corners ease off this,
                     * never off the current speed, or every car decays to a
                     * standstill over a long descent */
    float want;     /* target lane offset                                   */
    float phase;    /* per-car timer for behaviour changes                  */
    float cool;     /* seconds of collision immunity after a shunt          */
    int   kind;     /* silhouette family                                    */
    int   beh;
    int   live;
} ACCar;

static ACCar T[AC_MAX_TRAFFIC];
static int   T_n = 0;
static int   T_era = 0;
static unsigned T_seed = 1;
static int   T_hit = 0;
static float T_hit_speed = 0.0f;

/* Lane centres. The player descends; oncoming climbs. */
#define AC_LANE 2.4f

static void ac_spawn(int i, float s, int oncoming) {
    unsigned st = ac_mix(T_seed ^ ((unsigned)i * 2654435761u)
                                ^ ((unsigned)(s * 8.0f)));
    float r1 = ac_randf(&st), r2 = ac_randf(&st), r3 = ac_randf(&st);
    float top;
    ac_era_vehicle(T_era, 0, 0, 0, &top, 0);

    T[i].s = s;
    T[i].live = 1;
    T[i].phase = r3 * 6.0f;
    T[i].cool = 0.0f;
    T[i].kind = (int)(r2 * 6.0f) % 6;

    if (oncoming) {
        T[i].beh = AC_BEH_ONCOMING;
        T[i].lat = AC_LANE;
        T[i].want = AC_LANE;
        T[i].cruise = -(top * (0.42f + r1 * 0.20f));
    } else {
        /* ~18% reckless: enough that every blind curve is a real question,
         * not so many that the road stops reading as ordinary traffic */
        if (r1 < 0.18f)      T[i].beh = AC_BEH_RECKLESS;
        else if (r1 < 0.48f) T[i].beh = AC_BEH_SLOW;
        else if (r1 < 0.74f) T[i].beh = AC_BEH_CRUISE;
        else                 T[i].beh = AC_BEH_LOCAL;
        T[i].lat = -AC_LANE;
        T[i].want = -AC_LANE;
        switch (T[i].beh) {
            case AC_BEH_SLOW:     T[i].cruise = top * (0.26f + r2 * 0.12f); break;
            case AC_BEH_CRUISE:   T[i].cruise = top * (0.40f + r2 * 0.12f); break;
            case AC_BEH_LOCAL:    T[i].cruise = top * (0.52f + r2 * 0.14f); break;
            default:              T[i].cruise = top * (0.55f + r2 * 0.22f); break;
        }
    }
    T[i].v = T[i].cruise;
}

void ac_traffic_reset(unsigned seed, int era, float player_s, int count) {
    int i;
    T_seed = ac_mix(seed);
    T_era = ac_era_clamp(era);
    T_n = count < 0 ? 0 : (count > AC_MAX_TRAFFIC ? AC_MAX_TRAFFIC : count);
    T_hit = 0;
    T_hit_speed = 0.0f;
    for (i = 0; i < AC_MAX_TRAFFIC; ++i) T[i].live = 0;
    for (i = 0; i < T_n; ++i) {
        unsigned st = ac_mix(T_seed ^ (unsigned)(i * 7919));
        float ahead = 120.0f + ac_randf(&st) * 2400.0f;
        ac_spawn(i, player_s + ahead, (i & 1) ? 1 : 0);
    }
}

/* dt seconds; the player's station and lateral drive recycling and contact.
 * `curv` lets reckless drivers know a curve is blind. */
void ac_traffic_step(float dt, float player_s, float player_lat,
                     float curv, float grip_mul) {
    int i;
    if (dt <= 0.0f) return;
    if (dt > 0.05f) dt = 0.05f;

    for (i = 0; i < T_n; ++i) {
        if (!T[i].live) continue;
        ACCar *c = &T[i];
        c->phase += dt;

        /* --- decide a lane ------------------------------------------------ */
        if (c->beh == AC_BEH_RECKLESS) {
            /* drifts wide out of curves and overtakes on a whim; the blinder
             * the curve, the more likely they are already over the line */
            float blind = AC_FABS(curv) * 260.0f;
            if (c->phase > 2.2f) {
                unsigned st = ac_mix((unsigned)(c->s * 4.0f) ^ (unsigned)i);
                float r = ac_randf(&st);
                c->want = (r < 0.35f + blind * 0.25f) ? AC_LANE * 0.75f : -AC_LANE;
                c->phase = 0.0f;
            }
        } else if (c->beh == AC_BEH_SLOW) {
            if (c->phase > 3.5f) {
                unsigned st = ac_mix((unsigned)(c->s * 2.0f) ^ (unsigned)(i * 31));
                c->want = -AC_LANE + (ac_randf(&st) - 0.5f) * 1.6f;
                c->phase = 0.0f;
            }
        } else if (c->beh == AC_BEH_LOCAL) {
            /* clips the apex: leans into the curve the way a local does */
            c->want = -AC_LANE + curv * 130.0f;
        } else if (c->beh == AC_BEH_ONCOMING) {
            c->want = AC_LANE - curv * 60.0f;
        }
        c->lat += (c->want - c->lat) * ac_min(1.0f, 1.8f * dt);

        /* --- speed -------------------------------------------------------- */
        /* everyone slows for a real corner; tourists overdo it */
        float corner = AC_FABS(curv) * (c->cruise * c->cruise);
        float ease = 1.0f - ac_min(0.55f, corner * 0.030f);
        if (c->beh == AC_BEH_SLOW) ease *= 0.86f;
        if (c->beh == AC_BEH_RECKLESS) ease = 1.0f - ac_min(0.30f, corner * 0.016f);
        float target = c->cruise * ease * ac_clamp(grip_mul, 0.4f, 1.0f);
        c->v += (target - c->v) * ac_min(1.0f, 1.2f * dt);

        /* --- yield to the siren ------------------------------------------- */
        /* Same-direction traffic that hears you coming edges right. Not all of
         * them: the reckless ones never do, which is the point of them.
         *
         * The yield MUST clear the contact threshold or it is theatre. It did
         * not: a car yielding to -4.1 while the player held -2.2 left a 1.9 m
         * gap against a 2.05 m threshold, so the ambulance collided with every
         * single vehicle it overtook — the harness measured 120 to 194 hits in
         * one descent, which is what was killing the patient every run. */
        float gap = c->s - player_s;
        if (c->beh != AC_BEH_ONCOMING && c->beh != AC_BEH_RECKLESS
            && gap > 0.0f && gap < 110.0f) {
            c->want = -AC_LANE - 2.3f * (1.0f - gap / 110.0f);
        }

        if (c->cool > 0.0f) c->cool -= dt;
        c->s += c->v * dt;

        /* --- contact ------------------------------------------------------ */
        /* Half-width of two vehicles is about 1.8 m. Anything wider than that
         * counts a clean overtake as a crash. */
        float ds = c->s - player_s;
        if (c->cool <= 0.0f
            && ds > -4.2f && ds < 4.2f
            && AC_FABS(c->lat - player_lat) < 1.80f) {
            T_hit = 1;
            T_hit_speed = AC_FABS(c->v - G.speed);
            /* shunt them clear, and give a moment of immunity so a single
             * scrape is one event rather than sixty consecutive frames */
            c->lat += (c->lat > player_lat) ? 3.0f : -3.0f;
            c->want = c->lat;
            c->cool = 2.5f;
        }

        /* --- recycle ------------------------------------------------------ */
        if (ds < -260.0f || ds > 3200.0f) {
            unsigned st = ac_mix(T_seed ^ (unsigned)(i * 104729)
                                        ^ (unsigned)(player_s * 2.0f));
            float ahead = 700.0f + ac_randf(&st) * 2200.0f;
            ac_spawn(i, player_s + ahead, (ac_randf(&st) < 0.45f) ? 1 : 0);
        }
    }
}

int   ac_traffic_count(void)     { return T_n; }
float ac_traffic_s(int i)        { return (i >= 0 && i < T_n) ? T[i].s : 0.0f; }
float ac_traffic_lat(int i)      { return (i >= 0 && i < T_n) ? T[i].lat : 0.0f; }
float ac_traffic_speed(int i)    { return (i >= 0 && i < T_n) ? T[i].v : 0.0f; }
int   ac_traffic_kind(int i)     { return (i >= 0 && i < T_n) ? T[i].kind : 0; }
int   ac_traffic_behaviour(int i){ return (i >= 0 && i < T_n) ? T[i].beh : 0; }

/* Consumes the collision flag; returns the closing speed of the last hit. */
float ac_traffic_take_hit(void) {
    if (!T_hit) return -1.0f;
    T_hit = 0;
    /* a shunt costs the patient real condition, scaled by how hard it was */
    float sev = ac_clamp(T_hit_speed / 22.0f, 0.05f, 1.0f);
    G.patient -= sev * 0.11f;
    if (G.patient < 0.0f) G.patient = 0.0f;
    G.drift += (G.drift >= 0.0f ? 1.0f : -1.0f) * sev * 3.5f;
    G.speed *= (1.0f - sev * 0.35f);
    return T_hit_speed;
}

/* ---- parity battery ----------------------------------------------------- */
#ifdef AC_SELFTEST
#include <stdio.h>
int main(void) {
    printf("aid_kernel v%d\n", ac_version());

    printf("\n-- era limits (mountain/valley/town/freeway) --\n");
    int years[] = { 1955, 1965, 1972, 1980, 1990, 2000, 2015, 2025 };
    for (int i = 0; i < 8; ++i) {
        int y = years[i];
        printf("%d  %2d %2d %2d %2d\n", y,
               ac_era_limit_mph(y, 0), ac_era_limit_mph(y, 1),
               ac_era_limit_mph(y, 2), ac_era_limit_mph(y, 3));
    }

    printf("\n-- pole designs --\n");
    int py[] = { 1912, 1940, 1961, 1975, 1988, 1999, 2007, 2016, 2023 };
    for (int i = 0; i < 9; ++i)
        printf("rebuilt %d -> design %d\n", py[i], ac_pole_design(py[i]));

    printf("\n-- ten-seed surface grip, MP 48, January --\n");
    for (unsigned s = 1; s <= 10; ++s)
        printf("seed %u -> %.6f\n", s, ac_surface_grip(48.0f, 1, s));

    printf("\n-- 600-step drive, era 2, 1/400m left bend, -4%% grade --\n");
    float p, b, g, t, m;
    ac_era_vehicle(2, &p, &b, &g, &t, &m);
    ac_set_vehicle(p, b, g, t, m);
    ac_set_surface(0.25f);
    ac_sim_reset(18.0f);
    for (int i = 0; i < 600; ++i)
        ac_sim_step(1.0f / 60.0f, 1.0f, 0.0f, 0.10f,
                    1.0f / 400.0f, -0.04f, 0.05f, 1.0f);
    printf("speed   %.6f\n", ac_get_speed());
    printf("lateral %.6f\n", ac_get_lateral());
    printf("drift   %.6f\n", ac_get_drift());
    printf("patient %.6f\n", ac_get_patient());
    printf("odo     %.6f\n", ac_get_odo());
    printf("score   %d\n", ac_score(42.0f, ac_get_patient(), ac_get_odo(), 3));
    printf("rank    %d\n", ac_rank(42.0f, ac_get_patient(), 1.0f));

    /* The sweeper above stays under the 0.35 g floor on purpose -- smooth
     * speed must be free. This one is a genuine 80 m switchback taken flat
     * on a 1950s rig, and it has to cost the patient. */
    printf("\n-- 600-step drive, era 0, 1/80m bend, ice, flat out --\n");
    ac_era_vehicle(0, &p, &b, &g, &t, &m);
    ac_set_vehicle(p, b, g, t, m);
    ac_set_surface(0.55f);
    ac_sim_reset(26.0f);
    for (int i = 0; i < 600; ++i)
        ac_sim_step(1.0f / 60.0f, 1.0f, 0.0f, -0.25f,
                    -1.0f / 80.0f, -0.07f, 0.02f, 0.55f);
    printf("speed   %.6f\n", ac_get_speed());
    printf("lateral %.6f\n", ac_get_lateral());
    printf("strain  %.6f\n", ac_get_strain());
    printf("patient %.6f\n", ac_get_patient());
    printf("rank    %d\n", ac_rank(20.0f, ac_get_patient(), 1.0f));

    printf("\n-- crest landings --\n");
    ac_sim_reset(30.0f);
    for (int i = 0; i < 4; ++i) { ac_land(0.5f * (float)(i + 1)); }
    printf("patient after 4 landings %.6f\n", ac_get_patient());

    printf("\n-- gearboxes --\n");
    for (int e = 0; e < 8; ++e) {
        printf("era %d: %2d gears  tops", e, ac_gear_count(e));
        for (int gg = 0; gg < ac_gear_count(e); ++gg)
            printf(" %.1f", ac_gear_top_mps(e, gg) * 2.23694f);
        printf(" mph\n");
    }
    printf("era 5 at 20 m/s -> gear %d, rev %.4f\n",
           ac_gear_for_speed(5, 20.0f),
           ac_gear_rev(5, ac_gear_for_speed(5, 20.0f), 20.0f));

    printf("\n-- traffic, seed 7, era 3, 900 steps --\n");
    ac_era_vehicle(3, &p, &b, &g, &t, &m);
    ac_set_vehicle(p, b, g, t, m);
    ac_set_surface(0.2f);
    ac_sim_reset(22.0f);
    ac_traffic_reset(7u, 3, 0.0f, 16);
    float ps = 0.0f;
    int hits = 0, beh_count[5] = { 0, 0, 0, 0, 0 };
    for (int i = 0; i < 900; ++i) {
        ac_sim_step(1.0f / 60.0f, 1.0f, 0.0f, 0.02f, 1.0f / 600.0f, -0.03f, 0.02f, 1.0f);
        ps += ac_get_speed() * (1.0f / 60.0f);
        ac_traffic_step(1.0f / 60.0f, ps, ac_get_lateral(), 1.0f / 600.0f, 1.0f);
        if (ac_traffic_take_hit() >= 0.0f) hits++;
    }
    for (int i = 0; i < ac_traffic_count(); ++i) beh_count[ac_traffic_behaviour(i)]++;
    printf("player  %.4f m\n", ps);
    printf("hits    %d\n", hits);
    printf("mix     cruise=%d slow=%d local=%d reckless=%d oncoming=%d\n",
           beh_count[0], beh_count[1], beh_count[2], beh_count[3], beh_count[4]);
    printf("car0    s=%.4f lat=%.4f v=%.4f kind=%d beh=%d\n",
           ac_traffic_s(0), ac_traffic_lat(0), ac_traffic_speed(0),
           ac_traffic_kind(0), ac_traffic_behaviour(0));
    printf("patient %.6f\n", ac_get_patient());
    return 0;
}
#endif
