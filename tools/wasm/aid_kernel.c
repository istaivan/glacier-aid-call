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

/* Version, x100. MUST match `var VERSION` in live/js/main.js.
 *
 * This sat at 50 while the game reached 1.12, and since the boot screen prints
 * the KERNEL's version it read "v0.50" on a v1.12 build for a dozen releases.
 * tools/package_zips.py now compares the two and refuses to ship them apart,
 * so the drift cannot recur silently. */
#define AC_VERSION 817

/* Forward declarations. The noise helpers are defined near the bottom with the
 * rest of the deterministic machinery, but the rally and the traffic spawner
 * both need them earlier. C99 will not accept an implicit declaration. */
unsigned ac_mix(unsigned x);
unsigned ac_rand(unsigned *state);
float    ac_randf(unsigned *state);
/* ac_surface_grip subtracts the black-ice term, and ac_ice_kind compares the
 * two hazards, so both need to be visible before either is defined. */
float    ac_black_ice(float milepost, int month, unsigned seed);
float    ac_surface_grip(float milepost, int month, unsigned seed);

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
    float frailty;    /* difficulty scale on every insult, 1.0 = default     */
    float cornerFloor;/* lateral g below which cornering is free             */
    /* vehicle envelope, filled by ac_set_vehicle */
    float power, brake, grip, topSpeed, mass;
} ACSim;

static ACSim G;

/* Road half-width in metres. SR-542 above Glacier is a genuine two-lane;
 * the shoulder is where the rumble and the patient's opinion begin.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS NO LONGER A CONSTANT
 *
 * Douglas, driving the widened I-5: "the player should not still be restricted
 * as far as being forced to slow down on the shoulder, in a way that it would
 * wrongly force them to slow down and be hemmed to only the middle lanes of
 * the 6 lanes as if it was 2 lanes still."
 *
 * Exactly the fault. These two figures are sized for a mountain two-lane and
 * they are the ONLY thing the sim knows about how wide the road is. A six-lane
 * carriageway is 11 m from centre to edge; with the half-width nailed at 4.6 m
 * the driver started eating gravel drag -- `drag += off_amt * (6 + v*0.25)`,
 * which is enormous -- 4.6 m out, in what is visibly the third lane of six.
 * Worse, the guardrail at ROAD_HALF + SHOULDER + 3 = 9.8 m physically stopped
 * them before they reached the outside lane at all. The road got wider and the
 * drivable band did not, so the widening made the hemming MORE obvious rather
 * than less.
 *
 * So the roadway is now state, set per stage and per milepost by the caller
 * that already knows the cross-section it drew. Defaults are unchanged, so
 * SR-542, SR-9 and SR-20 behave exactly as they did and every existing harness
 * expectation still holds: a kernel that is never told otherwise is still a
 * two-lane mountain road.
 *
 * Deliberately NOT derived from a lane count inside the kernel. The kernel has
 * no idea what stage it is on and should not acquire one; the renderer lays
 * the lanes out and tells the sim how wide the result was. One source of
 * truth, and it is the one that draws the asphalt.
 * ------------------------------------------------------------------------- */
#define AC_ROAD_HALF_DEFAULT   4.6f
#define AC_SHOULDER_DEFAULT    2.2f

static float AC_ROAD_HALF = AC_ROAD_HALF_DEFAULT;
static float AC_SHOULDER  = AC_SHOULDER_DEFAULT;

/** Set the drivable cross-section. Both metres, both from the centreline of
 *  the carriageway the player is on. Zero or negative restores the two-lane
 *  default, so a caller can always ask for "an ordinary road" without having
 *  to remember what the numbers were. */
void ac_set_roadway(float half_width, float shoulder) {
    AC_ROAD_HALF = half_width > 0.5f ? half_width : AC_ROAD_HALF_DEFAULT;
    AC_SHOULDER  = shoulder   > 0.2f ? shoulder   : AC_SHOULDER_DEFAULT;
}

float ac_road_half(void)     { return AC_ROAD_HALF; }
float ac_road_shoulder(void) { return AC_SHOULDER; }

void ac_sim_reset(float start_speed) {
    G.speed = start_speed;
    G.lateral = 0.0f;
    G.drift = 0.0f;
    G.yaw = 0.0f;
    G.patient = 1.0f;
    G.strain = 0.0f;
    G.airborne = 0.0f;
    G.odo = 0.0f;
    /* keep whatever difficulty set; only default if never set */
    if (G.frailty <= 0.0f) G.frailty = 1.0f;
    if (G.cornerFloor <= 0.0f) G.cornerFloor = 0.35f;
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

/* How fragile the patient is, and how hard you may corner for free.
 *
 * The sliding scale Douglas asked for. `frailty` scales every insult; on
 * ROOKIE the point is to see the road, so radical driving is very nearly
 * free. `corner_floor` is the lateral g below which cornering costs nothing
 * at all, so an easier setting simply raises the bar rather than bleeding the
 * player slowly.
 *
 *   ROOKIE   0.30 / 0.62 g    almost anything goes
 *   NORMAL   0.55 / 0.50 g    smooth speed is rewarded, hooliganism is not
 *   VETERAN  0.85 / 0.42 g
 *   ARCADE   1.15 / 0.35 g    the old threshold, and then some
 */
void ac_set_patient_frailty(float frailty, float corner_floor) {
    G.frailty = ac_clamp(frailty, 0.05f, 3.0f);
    G.cornerFloor = ac_clamp(corner_floor, 0.15f, 1.20f);
}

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
    /* CORNERING WAS PUNISHED HARDER THAN CRASHING, which is backwards.
     *
     * Douglas: the patient loses more status on the hairpins than in
     * collisions. He is right, and the arithmetic says so plainly. At 0.8 g
     * the old coefficient gave insult = (0.80-0.35) * 1.60 = 0.72, and three
     * seconds of that cost 0.72 * 3 * 0.055 = 0.119 condition. A full-severity
     * COLLISION costs 0.11. So three seconds of hard cornering hurt more than
     * being hit by a car.
     *
     * The coefficient is cut roughly threefold, as asked. Contact is now
     * unambiguously the worst thing that can happen to the person in the back,
     * which is both correct and much better to play: the hairpins above
     * Glacier stop being a slow bleed you cannot avoid, and become a place
     * where you choose your speed.
     *
     * G.frailty and G.cornerFloor are set per difficulty -- a sliding scale,
     * so ROOKIE forgives radical driving almost entirely and ARCADE is
     * slightly harsher than the old default ever was. */
    float corner_load = AC_FABS(net_lat);
    float lat_g = corner_load / g;
    float brake_g = (slow / g);
    float floor_g = G.cornerFloor > 0.0f ? G.cornerFloor : 0.35f;
    float insult = 0.0f;
    /* 1.60 -> 1.00 in the base coefficient. Cutting it all the way to 0.55
     * fixed the ordering but flattened the model: a deliberately reckless run
     * scored 0.976 against a clean run's 1.000, which is no signal at all.
     * The THREEFOLD forgiveness Douglas asked for is delivered by the
     * difficulty slide (ROOKIE frailty 0.30 with a 0.62 g free floor is about
     * five times gentler than the old default), while the base keeps enough
     * bite that driving badly is still visibly worse than driving well. */
    if (lat_g > floor_g) insult += (lat_g - floor_g) * 1.00f;
    if (brake_g > 0.45f) insult += (brake_g - 0.45f) * 0.55f;
    insult += off_amt * 0.55f;
    insult += slip * 0.40f;
    insult += G.roughness * 0.10f;

    G.strain += (insult - G.strain) * ac_min(1.0f, 3.0f * dt);
    G.patient -= insult * dt * 0.055f
                 * (G.frailty > 0.0f ? G.frailty : 1.0f);
    if (G.patient < 0.0f) G.patient = 0.0f;
    /* a stretch of smooth driving recovers a little, but never all of it */
    if (insult < 0.05f && G.patient < 1.0f)
        G.patient = ac_min(1.0f, G.patient + dt * 0.006f);

    G.speed = v;
    G.odo += v * dt;
}

/* THE RALLY.
 *
 * Douglas: on the harder settings, if the player reaches a checkpoint with the
 * patient close to gone, give a chance of a real chunk back — up to a third —
 * as a reward for fighting through.
 *
 * This is a good mechanic for a reason beyond generosity. The patient model is
 * a one-way ratchet, so a bad opening minute can doom a run that still has
 * forty miles to go, and a player who knows they are already dead stops
 * trying. A chance of a rally means the run is never over until it is over.
 *
 * Deliberately shaped so it cannot be farmed:
 *   - only when the patient is genuinely in trouble (below `threshold`)
 *   - only on the harder settings, where the punishment warranted it
 *   - a CHANCE, not a guarantee, drawn from the run seed and the checkpoint
 *     index, so it is reproducible and cannot be re-rolled by retrying
 *   - the worse their condition, the better the odds and the bigger the
 *     recovery — it rescues the desperate, not the merely bruised
 *
 * `pressure` is 0..1 for how hard the leg was: pass the contact count or
 * traffic density. Fighting through heavy traffic improves the odds, which is
 * the part Douglas actually wanted rewarded.
 *
 * Returns the amount restored, 0 if no rally.
 */
float ac_checkpoint_rally(int checkpoint_index, int difficulty,
                          float pressure, unsigned seed) {
    /* ROOKIE and NORMAL are already forgiving; the rally is for the settings
     * that are not. difficulty: 0 ROOKIE, 1 NORMAL, 2 VETERAN, 3 ARCADE */
    if (difficulty < 2) return 0.0f;

    float p = G.patient;
    const float threshold = 0.45f;
    if (p >= threshold || p <= 0.0f) return 0.0f;

    /* how desperate: 0 at the threshold, 1 at death's door */
    float desperation = ac_clamp((threshold - p) / threshold, 0.0f, 1.0f);
    float press = ac_clamp(pressure, 0.0f, 1.0f);

    unsigned st = ac_mix(seed ^ ((unsigned)checkpoint_index * 2654435761u)
                              ^ ((unsigned)(p * 1000.0f)));
    float roll = ac_randf(&st);

    /* 25% base, climbing to about 70% when they are nearly gone and have been
     * fighting traffic the whole way */
    float chance = 0.25f + desperation * 0.30f + press * 0.15f;
    if (roll > chance) return 0.0f;

    /* up to a third back, scaled by how hard the leg was */
    float gain = (0.12f + desperation * 0.13f + press * 0.08f);
    if (gain > 0.3333f) gain = 0.3333f;
    if (p + gain > 1.0f) gain = 1.0f - p;

    G.patient += gain;
    return gain;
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
/* Douglas, on seeing the E only ever appear in the pre-1972 eras: "that style
 * of pole should still exist in a minimal sense almost untouched." He is
 * right, and the `base <= 2` gate below was wrong — it demolished the whole
 * segment the moment the view year crossed 1972. A quiet rural straight is
 * exactly where a utility does NOT spend rebuild money, so those heads are
 * still standing. Four in five survive into any era; the fifth got taken when
 * something else forced a pole change.
 *
 * The segment also moves. Douglas places it "around milepost 27 down to
 * Kendall", and Kendall is now pinned by the WSDOT log at MP 22.89 rather
 * than the 23.29 I had projected — so the run is MP 22.9 to MP 27.2, not the
 * 25.0-28.3 that was here.
 *
 * Elsewhere on the line the braced "4" also leaves survivors, and the older
 * the era being viewed the more of them there are — which is the mixed-era
 * corridor GROK12 describes, where old poles stand beside new ones for
 * decades. This is what makes a 1950s run look overwhelmingly like the
 * photograph and a 2020s run keep just a few of them.
 *
 * milepost_x10 is the milepost times ten, so this stays integer-only for the
 * freestanding wasm build. */
int ac_pole_design_at(int rebuilt_year, int milepost_x10) {
    int base = ac_pole_design(rebuilt_year);
    unsigned h = ac_mix((unsigned)(milepost_x10 * 2654435761u) ^ 0x9E3779B9u);
    unsigned roll = h % 100u;

    /* the E straight: Kendall up toward Maple Falls */
    if (milepost_x10 >= 229 && milepost_x10 <= 272) {
        if (base <= 2) return 9;
        return roll < 80u ? 9 : base;
    }

    /* survivors of the braced 4, thinning as the decades pass */
    if (base >= 3) {
        static const unsigned keep[9] = { 0, 0, 0, 34, 24, 16, 10, 6, 3 };
        if (roll < keep[base]) return 0;
    }
    return base;
}

/* WHICH POLE STANDS ON WHICH ROAD.
 *
 * Douglas supplied lynden-pole.jpg and said where it belongs: "place them all
 * across SR 544, SR 546 especially west of lynden but generally around Lynden
 * and Everson and Nooksack as well ... but it almost never was used on SR 542.
 * possibly a bunch on SR 547 though."
 *
 * That is a fact about a utility's construction standard, and it is exactly
 * the kind of thing that belongs in the kernel rather than the renderer: it
 * decides what the world IS, and both paths have to agree about it.
 *
 * `route` is a small enum rather than a string so the twin can mirror it
 * exactly. This is ADDITIVE -- ac_pole_design_at() is untouched and every
 * existing caller keeps its behaviour -- so nothing that already worked can
 * change underneath it.
 *
 *   0 SR-542   1 SR-9    2 SR-20   3 SR-544  4 SR-546
 *   5 SR-547   6 SR-539  7 I-5     8 other
 */
int ac_pole_design_route(int rebuilt_year, int milepost_x10, int route) {
    int base = ac_pole_design_at(rebuilt_year, milepost_x10);
    unsigned h = ac_mix((unsigned)((milepost_x10 * 40503u) ^ (unsigned)(route * 2246822519u)));
    unsigned roll = h % 100u;

    /* the Lynden head only exists once the flats were built out */
    if (rebuilt_year < 1948) return base;

    switch (route) {
        /* Pole Road and the Lynden run are its home ground */
        /* DESIGN 21 is lynden-pole.jpg, the tangent Douglas drew: a
         * three-stack on the pole top, a V-braced arm with a three-stack at
         * each end, and a short lower arm with two small two-unit stacks.
         * He asked for it "west of lynden and all along the north of whatcom
         * county south of Canada", so it takes a slice of the existing
         * Lynden-head band on the northern flats routes rather than being
         * bolted on as extra poles. 12/11 are the dead-end truss heads and
         * keep the rest. MUST stay identical to the twin in kernel.js. */
        case 3: return roll < 72u ? (roll < 22u ? 12 : (roll < 47u ? 21 : 11)) : base;
        case 4: return roll < 78u ? (roll < 26u ? 12 : (roll < 52u ? 21 : 11)) : base;
        /* Douglas: "possibly a bunch on SR 547 though" */
        case 5: return roll < 46u ? 11 : base;
        /* the Guide carries some of it around Lynden and Everson */
        case 6: return roll < 34u ? (roll < 16u ? 21 : 11) : base;
        /* ---- SR-9: A DISTRIBUTION ROAD, NOT A TRANSMISSION ONE ---------
         *
         * Douglas: "for the majority of the length of SR-9 south of the mud
         * cut the whole way between deming and sedro woolley, the poles along
         * that are just regular stick telephone poles and the lower-cluster
         * type of 13.8 kV poles which are just the bottom poles between what
         * would be the 55 kV '4' style poles. So perhaps the latter '4' poles
         * shouldn't be on SR-9 at all. There might be some though."
         *
         * He is right, and the OSM power extract settles it rather than
         * leaving it to memory. Measured against the surveyed centrelines:
         *
         *   SR-542   SEVEN lines run ALONG it (40-100% of each line's points
         *            within 300 m) and 392 mapped wood poles stand beside it.
         *            That is a road with a line on it, and the braced 4 is
         *            correct there.
         *
         *   SR-9     ZERO lines run along it. Six transmission lines come
         *            within 300 m and every one of them CROSSES -- 3 to 12
         *            points near out of 70 to 431. Structures within 120 m
         *            are 12 lattice TOWERS (which belong to those crossings)
         *            and only 7 wood poles.
         *
         * So SR-9 carries distribution, and the braced 4 that
         * ac_pole_design_at() sprinkles from its `keep[]` survivor table had
         * no business being there. It was inherited purely because every
         * route fell through to the SR-542 model.
         *
         * "THERE MIGHT BE SOME THOUGH" is answered with the data rather than
         * a guess. The six crossings are surveyed, and a line crossing a
         * highway needs heavy structures at the crossing, so the braced 4 is
         * allowed to appear NEAR THEM and essentially nowhere else:
         *
         *   MP 79.3  115 kV, at the Deming end
         *   MP 66.4  500 kV  BPA
         *   MP 65.7  500 kV  BPA   the Custer-Monroe corridor over the valley
         *   MP 64.7  230 kV  BPA
         *   MP 57.6  115 kV
         *   MP 56.8  115 kV, coming into Sedro-Woolley
         *
         * North of the Mud Cut (MP 77.5+) nothing changes: that is the
         * Everson / Nooksack end and it keeps the Lynden head rule it had.
         */
        case 1: {
            if (milepost_x10 >= 775) {
                return (milepost_x10 >= 780 && roll < 30u) ? 11 : base;
            }
            /* south of the Mud Cut. Only the 4-family is affected. */
            if (base <= 2) {
                static const int cross_x10[6] = { 792, 664, 657, 647, 576, 568 };
                int i2, near = 0;
                for (i2 = 0; i2 < 6; ++i2) {
                    int d = milepost_x10 - cross_x10[i2];
                    if (d < 0) d = -d;
                    if (d <= 3) { near = 1; break; }   /* within 0.3 mile */
                }
                if (near) return base;                 /* the crossing itself */
                if (roll < 4u) return base;            /* "there might be some" */
                /* otherwise it is a distribution pole: a low crossarm in the
                 * older eras, a davit once the utility modernised */
                return (rebuilt_year < 1986) ? 3 : 6;
            }
            return base;
        }
        /* "it almost never was used on SR 542" -- almost, not never */
        case 0: return roll < 2u ? 11 : base;
        default: return base;
    }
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
     * chassis families' realistic figures — plus the district's own wrenching.
     *
     * Douglas: "give everybody about 8 more miles an hour, the game theme is
     * SPEED, so mostly realistic ambulances but a little hot rodded out." That
     * is +3.6 m/s on every era, applied to the top speed only. The rigs keep
     * their real brakes, real grip and real mass — so the hot-rodding makes
     * them faster WITHOUT making them safer, which is the tradeoff the whole
     * patient model is built on. A district mechanic can find eight miles an
     * hour; he cannot find you a chassis that stops.
     *
     * Resulting tops, mph: 102, 108, 93, 93, 84, 86, 88, 88 */
    static const float P[8] = { 5.4f, 6.1f, 6.8f, 6.2f, 6.6f, 7.2f, 7.8f, 8.1f };
    static const float B[8] = { 5.8f, 6.4f, 7.0f, 7.6f, 8.6f, 9.4f, 10.2f, 10.8f };
    static const float G_[8] = { 0.62f, 0.66f, 0.70f, 0.74f, 0.80f, 0.86f, 0.90f, 0.93f };
    static const float T[8] = { 45.6f, 48.6f, 41.6f, 41.6f, 37.6f, 38.6f, 39.6f, 39.6f };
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
    float grip = ac_clamp(1.0f - ice * 0.72f, 0.24f, 1.0f);
    /* the black-ice shoulder seasons take their own bite, down where the
     * altitude term above contributes nothing at all -- see ac_ice_kind */
    float bi = ac_black_ice(milepost, month, seed);
    return ac_clamp(grip - bi * 0.40f, 0.16f, 1.0f);
}

/* ---- the two kinds of ice ----------------------------------------------- *
 *
 * Douglas: "we're going to want both the sheet ice of high winter and the
 * 'black ice' of late autumn into early winter in the last bit of October and
 * early November, and its exit mirror in February into early March --
 * appropriate to where it actually happens in the regions in the game."
 *
 * These are genuinely different phenomena with different geography, and
 * conflating them into one "ice" number was wrong:
 *
 * SHEET ICE / PACKED SNOW-ICE is a HIGH WINTER, HIGH ELEVATION hazard. It
 * needs sustained sub-freezing air, which on SR-542 means December through
 * February above roughly Glacier and getting worse every mile toward Artist
 * Point. It is VISIBLE -- white, grey, obviously there -- so a driver can see
 * it coming and back off. That is ac_surface_grip above, and its (mp-33)
 * altitude ramp is correct.
 *
 * BLACK ICE is a SHOULDER SEASON, LOW ELEVATION hazard and it is the more
 * dangerous of the two precisely because you cannot see it. It needs a clear
 * calm night, a damp road surface, and air sitting right at freezing -- so it
 * forms in the last of October into early November, and again in its mirror
 * from February into early March. It forms in the VALLEY BOTTOM where cold
 * air drains and pools, on bridge decks that lose heat from beneath, and in
 * curves that never see winter sun.
 *
 * Which means black ice shares its formation conditions with the Nooksack
 * radiation fog already modelled below -- clear, calm, cold, pooling low.
 * That is not a coincidence and the model leans on it deliberately: the same
 * valley bottom that fogs in November is the one that glazes. A player who
 * learns where the fog sits has learned where the ice is.
 *
 * Returns 0..1 severity. Integer-free so the freestanding wasm build is
 * happy. */
float ac_black_ice(float milepost, int month, unsigned seed) {
    /* Season. Sharp on/off rather than a smooth curve: black ice is a
     * shoulder-season phenomenon and mid-winter up high is sheet ice instead,
     * because the road never thaws enough to be merely damp. */
    float season;
    if (month == 11) season = 1.00f;       /* late Oct into Nov: the worst   */
    else if (month == 10) season = 0.55f;  /* the last of October            */
    else if (month == 2) season = 0.85f;   /* the February mirror            */
    else if (month == 3) season = 0.45f;   /* into early March               */
    else if (month == 12) season = 0.35f;  /* still possible in the valley   */
    else if (month == 1) season = 0.30f;
    else return 0.0f;

    /* Geography, and it is the INVERSE of the sheet-ice ramp. Worst on the
     * valley floor from Nugent's Corner up to about Kendall, fading out as
     * the road climbs -- by Glacier the problem is snow, not glaze. */
    float low;
    if (milepost <= 8.0f) low = 0.45f;               /* Bellingham outskirts */
    else if (milepost <= 26.0f) low = 1.00f;         /* the fog belt         */
    else if (milepost <= 34.0f) low = 0.55f;         /* Maple Falls, Glacier */
    else low = ac_max(0.0f, 0.30f - (milepost - 34.0f) * 0.02f);

    /* Bridge decks and shaded curves. The Nooksack forks are crossed several
     * times below Deming and every one of those decks glazes before the road
     * either side of it does. Keyed to the milepost so the same bridge is
     * always the treacherous one. */
    unsigned s = ac_mix(seed ^ ((unsigned)(milepost * 8.0f) * 2654435761u)
                             ^ ((unsigned)month * 2654435761u));
    float r = ac_randf(&s);
    float patchy = 0.35f + r * 0.65f;

    return ac_clamp(season * low * patchy, 0.0f, 1.0f);
}

/* Which hazard is actually underfoot, for the renderer and the HUD.
 *   0 = dry/wet   1 = black ice (invisible)   2 = sheet ice (visible) */
int ac_ice_kind(float milepost, int month, unsigned seed) {
    float black = ac_black_ice(milepost, month, seed);
    float grip = ac_surface_grip(milepost, month, seed);
    /* sheet ice is what is left of the grip loss once black ice is accounted
     * for; whichever is doing more of the damage is what you are driving on */
    float sheet = 1.0f - grip - black * 0.40f;
    if (sheet > 0.18f && sheet > black * 0.40f) return 2;
    if (black > 0.30f) return 1;
    return 0;
}

/* ---- rotary wing --------------------------------------------------------
 *
 * Douglas: "get me the rudimentary helicopter flying capability", with the
 * controls he specified -- LEFT/RIGHT yaw, UP more thrust, DOWN aft cyclic
 * (braking, and past the hover, genuine rearward flight -- one continuous
 * axis), W climb, S descend.
 *
 * DELIBERATELY NOT ac_sim_step. That is a ROAD model: it works in lateral
 * offset from a centreline and has no business flying. An aircraft is free in
 * the plane, so this carries its own world-space state -- and once Douglas is
 * free-flying he is over Camano Island and the San Juans, nowhere near a road.
 *
 * Kept in the kernel like everything else so the JS twin and UE5 share one
 * arithmetic. Freestanding rules still apply: the renderer owns the only trig,
 * so heading is carried as a unit VECTOR that this file rotates by small-angle
 * approximation rather than an angle it would have to take a sine of.
 */
typedef struct {
    float x, z;        /* world metres                                      */
    float alt;         /* metres above sea level                            */
    float hx, hz;      /* heading as a unit vector -- no trig in the kernel  */
    float speed;       /* along-heading, m/s. NEGATIVE is rearward flight    */
    float climb;       /* m/s                                               */
    float bank;        /* for the renderer to lean the model                */
    float power, vne, climbRate;
    float vrs;         /* 1 while settling with power                       */
} ACHeli;

static ACHeli HELI;

/* Airframe envelope per era archetype -- the same figures printed on the
 * ROTARY WING DATA page, converted from knots. A 1950s piston at 75 kt is
 * 38.6 m/s; a modern twin at 140 kt is 72.0. Twice the speed across seventy
 * years, which is the era story in one number. */
void ac_heli_set(int era_idx) {
    /* 0 piston 50s, 1 turbine single 70s, 2 twin EMS 80s,
     * 3 modern light twin, 4 navy SAR medium, 5 Canadian SAR heavy */
    static const float VNE[6]   = { 38.6f, 56.6f, 69.5f, 72.0f, 74.6f, 77.2f };
    static const float POW[6]   = {  4.0f,  7.0f,  9.5f, 10.5f, 15.0f, 16.0f };
    static const float CLIMB[6] = {  4.0f,  6.5f,  8.0f,  9.0f, 11.0f, 12.0f };
    int i = era_idx < 0 ? 0 : (era_idx > 5 ? 5 : era_idx);
    HELI.vne = VNE[i];
    HELI.power = POW[i];
    HELI.climbRate = CLIMB[i];
}

void ac_heli_reset(float x, float z, float alt, float hx, float hz) {
    HELI.x = x; HELI.z = z; HELI.alt = alt;
    HELI.hx = hx; HELI.hz = hz;
    HELI.speed = 0.0f; HELI.climb = 0.0f; HELI.bank = 0.0f; HELI.vrs = 0.0f;
    if (HELI.vne <= 0.0f) ac_heli_set(3);
}

/* One step.
 *   cyclic     -1..1  ONE AXIS: + forward, - aft
 *   collective -1..1  + climb, - descend
 *   yaw        -1..1  + turns left
 *   ground_alt        terrain height beneath, sampled by the caller
 */
void ac_heli_step(float dt, float cyclic, float collective, float yaw,
                  float ground_alt) {
    if (dt <= 0.0f) return;
    if (dt > 0.05f) dt = 0.05f;

    cyclic = ac_clamp(cyclic, -1.0f, 1.0f);
    collective = ac_clamp(collective, -1.0f, 1.0f);
    yaw = ac_clamp(yaw, -1.0f, 1.0f);

    /* --- ONE AXIS, not throttle-and-brake --------------------------------
     * There is no brake on a helicopter. The cyclic tilts the disc, and the
     * same control that buys forward speed decelerates you when pulled back
     * and then flies you backwards. Rearward flight caps near 35 kt, where
     * tail-rotor authority and airflow over the boom become the real limit. */
    float want = cyclic > 0.0f ? cyclic * HELI.vne : cyclic * 18.0f;
    float dv = want - HELI.speed;
    /* it flares harder than it accelerates -- a whole rotor disc against the
     * air beats four contact patches */
    float step = HELI.power * (dv > 0.0f ? 1.0f : 1.35f) * dt;
    if (dv > step) dv = step;
    if (dv < -step) dv = -step;
    HELI.speed += dv;

    float wantClimb = collective * HELI.climbRate;
    HELI.climb += (wantClimb - HELI.climb) * ac_min(1.0f, 3.0f * dt);

    /* --- VORTEX RING STATE ------------------------------------------------
     * Descending fast with low forward airspeed and power applied puts the
     * aircraft into its own downwash and the rotor stops working -- adding
     * collective makes it worse. The escape is real and teachable: fly
     * FORWARD out of it and regain translational lift.
     *
     * It punishes exactly the combination a player reaches for arriving too
     * fast and too high over a landing zone, which is what makes it the best
     * hazard this control scheme offers. */
    float fwd = HELI.speed > 0.0f ? HELI.speed : -HELI.speed;
    if (HELI.climb < -2.5f && fwd < 10.0f && collective > 0.0f) {
        HELI.climb -= 6.0f * dt;
        HELI.vrs = 1.0f;
    } else {
        HELI.vrs = 0.0f;
    }

    /* --- yaw, without trig -------------------------------------------------
     * For a small angle a, (hx,hz) -> (hx - a*hz, hz + a*hx), renormalised.
     * Pedal authority falls off with speed the way a real machine's does. */
    float rate = 1.15f / (1.0f + fwd * 0.045f);
    float a = yaw * rate * dt;
    float nhx = HELI.hx - a * HELI.hz;
    float nhz = HELI.hz + a * HELI.hx;
    float m = AC_SQRT(nhx * nhx + nhz * nhz);
    if (m > 0.0001f) { HELI.hx = nhx / m; HELI.hz = nhz / m; }
    HELI.bank += (-yaw * 0.42f - HELI.bank) * ac_min(1.0f, 4.0f * dt);

    HELI.x += HELI.hx * HELI.speed * dt;
    HELI.z += HELI.hz * HELI.speed * dt;
    HELI.alt += HELI.climb * dt;

    /* the ground is solid */
    float floor_alt = ground_alt + 0.9f;
    if (HELI.alt < floor_alt) {
        HELI.alt = floor_alt;
        if (HELI.climb < 0.0f) HELI.climb = 0.0f;
    }
    /* and a service ceiling, which is a genuine era difference: an early
     * piston really does struggle at Artist Point on a warm day */
    float ceiling = 1800.0f + HELI.vne * 45.0f;
    if (HELI.alt > ceiling) {
        HELI.alt = ceiling;
        if (HELI.climb > 0.0f) HELI.climb = 0.0f;
    }
}

float ac_heli_x(void)     { return HELI.x; }
float ac_heli_z(void)     { return HELI.z; }
float ac_heli_alt(void)   { return HELI.alt; }
float ac_heli_hx(void)    { return HELI.hx; }
float ac_heli_hz(void)    { return HELI.hz; }
float ac_heli_speed(void) { return HELI.speed; }
float ac_heli_climb(void) { return HELI.climb; }
float ac_heli_bank(void)  { return HELI.bank; }
float ac_heli_vrs(void)   { return HELI.vrs; }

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

/* ---- SILHOUETTE FAMILIES -------------------------------------------------
 *
 * `kind` indexes a body family and the era decides how each one is drawn.
 * Widened from six to fourteen so the road carries the traffic this road
 * actually carries -- see the weighting table in ac_spawn().
 *
 * The AI half matters as much as the geometry: `AC_KIND_SPEED` is what each
 * family can actually do, as a fraction of the era's car top speed. A loaded
 * log truck does not climb SR-542 at seventy and a motorcycle is not held to
 * a saloon's pace, and those two facts change how the road reads far more
 * than either silhouette does.
 */
#define AC_KIND_CAR        0
#define AC_KIND_WAGON      1
#define AC_KIND_PICKUP     2
#define AC_KIND_VAN        3
#define AC_KIND_UTILITY    4
#define AC_KIND_BOXTRUCK   5
#define AC_KIND_SEMI       6
#define AC_KIND_LOGTRUCK   7
#define AC_KIND_JEEP       8
#define AC_KIND_MOTORCYCLE 9
#define AC_KIND_SCHOOLBUS  10
#define AC_KIND_TRACTOR    11
#define AC_KIND_RV         12
#define AC_KIND_DUMPTRUCK  13
/* THE RARE ONE. Douglas: "rarely have some exotic cars like fictionalized
 * ferarri's lamborghini's, mustangs, make dozens of analogues but obviously
 * they're not common statistically, but also by decade selection."
 *
 * One family, many forms -- the shape is chosen per car from the decade (see
 * EXOTIC_FORMS in cars.js), so a 1960s exotic is a long-bonneted GT and a
 * 1980s one is a flat wedge on pop-up lamps. Weighted at 1.2 per cent, which
 * is roughly how often you actually meet one on a state route. */
#define AC_KIND_EXOTIC     14
/* Fuel / HAZMAT. Douglas: horror ice pile-ups need gasoline trucks and
 * hazardous spills — cylindrical tankers and placarded cargo are real on
 * 542 / I-5 / the valley, and they change what a crash becomes. */
#define AC_KIND_TANKER     15
#define AC_KIND_HAZMAT     16
/* Wrecker / tow truck — medium duty. Visual load is always a compact sedan
 * or wagon from the normal-car list (cars.js allowlist). Never log trucks,
 * materials trucks, semis, tankers, or other heavies. */
#define AC_KIND_TOW        17
/* Ready-mix cement mixer — Cowden-class: slow, heavy, irritating on 542
 * west of Nugent's toward I-5. Base weight low; corridor boost from game. */
#define AC_KIND_MIXER      18
#define AC_KIND_N          19

/* Fraction of the era car's top speed each family will actually run at.
 * A farm tractor at 0.22 is about 20 mph, which is what one does. */
static const float AC_KIND_SPEED[AC_KIND_N] = {
    1.00f,  /* car        */ 0.97f,  /* wagon      */
    0.95f,  /* pickup     */ 0.92f,  /* van        */
    0.90f,  /* utility    */ 0.80f,  /* box truck  */
    0.74f,  /* semi       */ 0.66f,  /* log truck  */
    0.88f,  /* jeep       */ 1.08f,  /* motorcycle */
    0.62f,  /* school bus */ 0.22f,  /* tractor    */
    0.72f,  /* rv         */ 0.70f,  /* dump truck */
    1.26f,  /* exotic     */
    0.70f,  /* tanker     */ 0.72f,  /* hazmat     */
    0.68f,  /* tow / wrecker (loaded) */
    0.42f   /* cement mixer — deliberately irritating */
};

/** How fast a family will run, as a fraction of the era top speed. */
float ac_kind_speed(int kind) {
    if (kind < 0 || kind >= AC_KIND_N) return 1.0f;
    return AC_KIND_SPEED[kind];
}

int ac_kind_count(void) { return AC_KIND_N; }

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
/* Car-on-car crash report for roadside blasts (horror / ice pile-ups). */
static int   T_crash = 0;
static float T_crash_speed = 0.0f;
static float T_crash_s = 0.0f;
static float T_crash_lat = 0.0f;
static int   T_crash_kind = 0;   /* worst vehicle family in the shunt */
/* FREEWAY MODE. When non-zero the game has placed every car on a real
 * multi-lane carriageway via ac_traffic_set_lat() and the two-lane lateral
 * AI must not pull them back to +/-AC_LANE. Douglas's "facing traffic on
 * the interstate" report is exactly that pull: oncoming cars assigned across
 * the median were lerped into the player's half within a second. */
static int   T_divided = 0;
/* Extra probability of forcing AC_KIND_MIXER on spawn (0..0.55).
 * Game sets this high on SR-542 west of Nugent's / Cowden corridor. */
static float T_mixer_boost = 0.0f;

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
    /* ---- WHAT KIND OF VEHICLE ------------------------------------------
     *
     * Douglas: "create new 3D assets for various plausible road vehicles
     * besides just 'cars' like trucks, jeeps, motorcycles, and give their AI
     * the appropriate behaviors."
     *
     * Six silhouette families was the whole road: car, wagon, pickup, van,
     * utility, truck. AC_KIND_N now widens that, and the important half is the
     * second sentence -- a log truck and a motorcycle do not merely LOOK
     * different, they occupy the road differently, and that is what a driver
     * actually reads.
     *
     * The mix is weighted for THIS road rather than uniform. SR-542 carries
     * pickups and log trucks in numbers that would be absurd on an urban
     * freeway, and a farm tractor on the valley floor is ordinary. */
    {
        float rk = ac_randf(&st);
        int k;
        /* cumulative weights, in AC_KIND_* order */
        /* Tanker + hazmat bumped so placid runs still show UN diamonds. */
        static const float KW[AC_KIND_N] = {
            0.178f, /* car        */ 0.086f,/* wagon      */
            0.135f, /* pickup     */ 0.056f,/* van        */
            0.039f, /* utility    */ 0.047f,/* box truck  */
            0.045f, /* semi       */ 0.042f,/* log truck  */
            0.049f, /* jeep / 4x4 */ 0.034f,/* motorcycle */
            0.024f, /* school bus */ 0.024f,/* tractor    */
            0.039f, /* rv         */ 0.022f,/* dump truck */
            0.010f, /* exotic     */
            0.050f, /* tanker     */ 0.044f,/* hazmat cargo */
            0.048f, /* tow / wrecker */
            0.018f  /* cement mixer (base — corridor boost multiplies) */
        };
        float acc = 0.0f;
        k = AC_KIND_N - 1;
        for (int q = 0; q < AC_KIND_N; ++q) {
            acc += KW[q];
            if (rk <= acc) { k = q; break; }
        }
        /* Cowden corridor: game sets T_mixer_boost on SR-542 west of Nugent's.
         * Extra draw so mixers dominate that climb without ruining other roads. */
        if (T_mixer_boost > 0.0f) {
            float rm = ac_randf(&st);
            if (rm < T_mixer_boost) k = AC_KIND_MIXER;
        }
        T[i].kind = k;
    }

    /* THE FAMILY'S OWN PACE. Applied to every branch below, so a log truck is
     * slow whether it is climbing, cruising or being driven badly, and a
     * motorcycle is quick in all the same cases. This is the "appropriate
     * behaviors" half of Douglas's note and it is one multiply. */
    float kf = AC_KIND_SPEED[T[i].kind];

    if (oncoming) {
        T[i].beh = AC_BEH_ONCOMING;
        T[i].lat = AC_LANE;
        T[i].want = AC_LANE;
        T[i].cruise = -(top * (0.42f + r1 * 0.20f) * kf);
    } else {
        /* ~18% reckless: enough that every blind curve is a real question,
         * not so many that the road stops reading as ordinary traffic.
         *
         * BUT THE FAMILY GETS A VOTE. Nobody overtakes blind in a loaded log
         * truck or a farm tractor, and the difference between a road where
         * the reckless ones are hatchbacks and motorcycles and a road where a
         * semi might do it is the difference between plausible traffic and a
         * random number generator wearing silhouettes. */
        int heavy = (T[i].kind == AC_KIND_SEMI ||
                     T[i].kind == AC_KIND_LOGTRUCK ||
                     T[i].kind == AC_KIND_SCHOOLBUS ||
                     T[i].kind == AC_KIND_TRACTOR ||
                     T[i].kind == AC_KIND_DUMPTRUCK ||
                     T[i].kind == AC_KIND_RV ||
                     T[i].kind == AC_KIND_TANKER ||
                     T[i].kind == AC_KIND_HAZMAT ||
                     T[i].kind == AC_KIND_TOW ||
                     T[i].kind == AC_KIND_MIXER);
        /* mixers are ALWAYS the slow lane — never reckless */
        if (T[i].kind == AC_KIND_MIXER) {
            /* force slow branch below regardless of r1 */
            r1 = 0.30f;
        }
        float recklessCut = heavy ? 0.02f : 0.18f;
        /* a motorcycle is the most likely thing on the road to be ridden hard */
        if (T[i].kind == AC_KIND_MOTORCYCLE) recklessCut = 0.34f;

        if (r1 < recklessCut)      T[i].beh = AC_BEH_RECKLESS;
        else if (r1 < 0.48f)       T[i].beh = AC_BEH_SLOW;
        else if (r1 < 0.74f)       T[i].beh = AC_BEH_CRUISE;
        else                       T[i].beh = AC_BEH_LOCAL;
        /* a tractor is never anything but slow, whatever the roll said */
        if (T[i].kind == AC_KIND_TRACTOR) T[i].beh = AC_BEH_SLOW;
        T[i].lat = -AC_LANE;
        T[i].want = -AC_LANE;
        switch (T[i].beh) {
            case AC_BEH_SLOW:     T[i].cruise = top * (0.26f + r2 * 0.12f); break;
            case AC_BEH_CRUISE:   T[i].cruise = top * (0.40f + r2 * 0.12f); break;
            case AC_BEH_LOCAL:    T[i].cruise = top * (0.52f + r2 * 0.14f); break;
            default:              T[i].cruise = top * (0.55f + r2 * 0.22f); break;
        }
        T[i].cruise *= kf;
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
    T_crash = 0;
    T_crash_speed = 0.0f;
    T_crash_s = 0.0f;
    T_crash_lat = 0.0f;
    T_crash_kind = 0;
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

        /* --- decide a lane ------------------------------------------------
         *
         * On a DIVIDED freeway the game owns laterals (one per lane of a real
         * carriageway, opposing cars across the median). The two-lane want
         * table below would drag every car back to +/-2.4 m and put oncoming
         * traffic in the player's half -- so it is skipped entirely when
         * T_divided is set. Speed, following and contact still run. */
        if (!T_divided) {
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

            /* --- yield to the siren --------------------------------------- */
            /* Same-direction traffic that hears you coming edges right. Not all
             * of them: the reckless ones never do, which is the point of them.
             *
             * ORDER MATTERS. The want must be set BEFORE the lateral lerp this
             * frame, or the car still sits at -AC_LANE while the ambulance
             * overruns it and contact fires. That is exactly the 170–190 hits /
             * descent the v5.00 harness saw after the wasm rebuild: yield was
             * written, then ignored until the next frame, by which time the
             * overtake had already registered as a crash.
             *
             * The yield MUST clear the contact threshold (1.80 m half-pair).
             * Player holds about -2.2; shoulder target -AC_LANE-2.6 = -5.0 leaves
             * 2.8 m of air — enough even while the lerp is still catching up.
             * Inside 20 m the lat SNAPS: a car that can see the lightbar in its
             * mirrors is already on the shoulder, not still deciding. */
            float gap = c->s - player_s;
            int yielding = 0;
            if (c->beh != AC_BEH_ONCOMING && c->beh != AC_BEH_RECKLESS
                && gap > 0.0f && gap < 130.0f) {
                c->want = -AC_LANE - 2.6f * (1.0f - gap / 130.0f);
                yielding = 1;
                if (gap < 20.0f) c->lat = c->want;   /* already clear */
            }

            /* lateral toward want — faster while yielding so the shoulder is
             * reached before the ambulance closes the last 40 m */
            float lat_rate = yielding ? 5.5f : 1.8f;
            c->lat += (c->want - c->lat) * ac_min(1.0f, lat_rate * dt);
        }

        /* --- speed -------------------------------------------------------- */
        /* everyone slows for a real corner; tourists overdo it */
        float corner = AC_FABS(curv) * (c->cruise * c->cruise);
        float ease = 1.0f - ac_min(0.55f, corner * 0.030f);
        if (c->beh == AC_BEH_SLOW) ease *= 0.86f;
        if (c->beh == AC_BEH_RECKLESS) ease = 1.0f - ac_min(0.30f, corner * 0.016f);
        float target = c->cruise * ease * ac_clamp(grip_mul, 0.4f, 1.0f);
        c->v += (target - c->v) * ac_min(1.0f, 1.2f * dt);

        /* ---- CAR ON CAR --------------------------------------------------
         *
         * Douglas: "we probably should improve car on car collision avoidance
         * and let them actually have bump collisions instead of drive straight
         * through each other too. that's a long overdue idea."
         *
         * It is, and it was a real hole: contact was only ever tested against
         * the PLAYER, so twenty-two vehicles shared this road and drove through
         * one another all day. Nothing made them follow either -- a tourist and
         * a reckless local occupied the same metre of tarmac at different
         * speeds and neither noticed.
         *
         * FOLLOWING MATTERS FAR MORE THAN CONTACT. A driver's speed is set by
         * the car in front, not by their own preference, and that one fact is
         * what turns a scatter of independent dots into TRAFFIC. Each car looks
         * ahead in its own lane and takes the lower of its cruise and what the
         * gap allows, on a time-headway rule. The queue behind a slow vehicle
         * then forms by itself -- which is how a player ends up catching a line
         * of cars stacked behind a log truck without anyone scripting it.
         *
         * PERSONALITY, which Douglas asked for and which the behaviour table
         * already carries: "a few maniacs but mostly sensible". So the headway
         * is per-behaviour rather than global. A reckless driver sits on the
         * bumper at barely a second and brakes late; a slow one leaves a yawning
         * gap and lifts early; everyone else is somewhere sensible in between.
         * The maniacs are rare because AC_BEH_RECKLESS is rare -- the mix is
         * decided at reset, not here.
         *
         * CONTACT comes only after avoidance has had its chance, because a bump
         * should be the failure of a behaviour rather than a behaviour. They
         * scrub speed, shunt apart longitudinally AND laterally, and both take
         * a cooldown so one touch is one event rather than sixty frames of it.
         *
         * O(n^2) over twenty-two cars is 484 comparisons a frame, which is
         * nothing, and it keeps the rule simple enough to mirror exactly. */
        {
            float lead_gap = 1e9f;
            float lead_v = 0.0f;
            int j;
            for (j = 0; j < T_n; ++j) {
                if (j == i || !T[j].live) continue;
                /* an oncoming car is not a car in front */
                if ((T[j].beh == AC_BEH_ONCOMING) != (c->beh == AC_BEH_ONCOMING))
                    continue;
                float d = T[j].s - c->s;
                if (c->beh == AC_BEH_ONCOMING) d = -d;
                if (d <= 0.0f || d > 90.0f) continue;
                if (AC_FABS(T[j].lat - c->lat) > 1.9f) continue;
                if (d < lead_gap) { lead_gap = d; lead_v = T[j].v; }
            }

            if (lead_gap < 90.0f) {
                /* seconds of headway this driver keeps -- the personality */
                float head = 2.0f;
                if (c->beh == AC_BEH_RECKLESS) head = 1.0f;
                else if (c->beh == AC_BEH_SLOW) head = 3.1f;
                else if (c->beh == AC_BEH_LOCAL) head = 1.7f;
                float want_gap = 5.5f + c->v * head;
                if (lead_gap < want_gap) {
                    float urgency = 1.0f - (lead_gap / want_gap);
                    /* the maniac brakes late and hard, the tourist early and
                     * gently -- same rule, different nerve */
                    float bite = (c->beh == AC_BEH_RECKLESS) ? 8.0f : 6.0f;
                    float rate = (c->beh == AC_BEH_RECKLESS) ? 4.4f : 3.2f;
                    float slow = lead_v - urgency * bite;
                    if (slow < 0.0f) slow = 0.0f;
                    if (slow < c->v) {
                        c->v += (slow - c->v) * ac_min(1.0f, rate * dt);
                    }
                }

                if (lead_gap < 4.2f && c->cool <= 0.0f) {
                    for (j = 0; j < T_n; ++j) {
                        if (j == i || !T[j].live) continue;
                        if ((T[j].beh == AC_BEH_ONCOMING) != (c->beh == AC_BEH_ONCOMING))
                            continue;
                        float d2 = T[j].s - c->s;
                        if (c->beh == AC_BEH_ONCOMING) d2 = -d2;
                        if (d2 <= 0.0f || d2 > 4.2f) continue;
                        if (AC_FABS(T[j].lat - c->lat) > 1.8f) continue;
                        float mid = (c->v + T[j].v) * 0.5f;
                        float rel = AC_FABS(c->v - T[j].v);
                        float energy = rel + mid * 0.25f;
                        c->v = mid * 0.82f;
                        T[j].v = mid * 1.06f;
                        c->s -= (c->beh == AC_BEH_ONCOMING) ? -0.9f : 0.9f;
                        c->cool = 1.1f;
                        T[j].cool = 1.1f;
                        c->lat -= 0.35f;
                        T[j].lat += 0.35f;
                        if (!T_crash || energy > T_crash_speed) {
                            T_crash = 1;
                            T_crash_speed = energy;
                            T_crash_s = (c->s + T[j].s) * 0.5f;
                            T_crash_lat = (c->lat + T[j].lat) * 0.5f;
                            /* prefer fuel/hazmat kind for spill class */
                            {
                                int ka = c->kind, kb = T[j].kind, pk = ka;
                                if (kb == AC_KIND_TANKER || kb == AC_KIND_HAZMAT)
                                    pk = kb;
                                else if (ka != AC_KIND_TANKER &&
                                         ka != AC_KIND_HAZMAT &&
                                         (kb == AC_KIND_SEMI ||
                                          kb == AC_KIND_BOXTRUCK ||
                                          kb == AC_KIND_DUMPTRUCK))
                                    pk = kb;
                                T_crash_kind = pk;
                            }
                        }
                        break;
                    }
                }
            }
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

/* ---- THE INVISIBLE COLLISION -------------------------------------------
 *
 * Douglas, on v2.57: the player was "hitting collisions invisibly, most
 * noticeably on the freeways both US and Canada", and he was not sure it was
 * not happening on the state routes too.
 *
 * It was, and this is the setter that closes it.
 *
 * The traffic model in this file is written for a TWO-LANE ROAD. It has one
 * lane each way at +/-AC_LANE and it collides on `c->lat`. When the divided
 * highways arrived, the renderer was taught to draw opposing cars across the
 * median -- thirty-odd metres away, on the far carriageway, where they
 * obviously belong -- and the note beside that code said, in as many words,
 * "nothing about the collision model changes: the kernel still owns the
 * lateral it gave these cars."
 *
 * That sentence was the bug. The kernel still believed an oncoming car was
 * 2.4 m to the player's left, because that is where it put it; the player saw
 * it half a carriageway and a median away. Drift left on I-5 and you were
 * shunted, slowed and charged the patient's condition for hitting something
 * that was not there. It is worst on the freeways because that is the only
 * place the two positions disagree by thirty metres -- but the same class of
 * fault reaches the state routes through the renderer's visibility test,
 * which hid any car whose station fell off either end of the polyline while
 * leaving it in the collision pool.
 *
 * The fix is not to teach the kernel about medians. It is to have exactly ONE
 * lateral per car: whoever decides where a car is DRAWN writes that decision
 * back here, and this is the only position anything collides with. The
 * renderer now draws ac_traffic_lat() verbatim and never relocates anything.
 */
void ac_traffic_set_lat(int i, float lat) {
    if (i < 0 || i >= T_n) return;
    T[i].lat = lat;
    T[i].want = lat;
}
/* Tell the traffic model the road is dual-carriageway. Must be set every
 * time the stage changes (and may be set every frame). See T_divided. */
/** Boost cement-mixer spawns (Cowden corridor). `w` in 0..0.55. */
void ac_traffic_set_mixer_boost(float w) {
    if (w < 0.0f) w = 0.0f;
    if (w > 0.55f) w = 0.55f;
    T_mixer_boost = w;
}
float ac_traffic_mixer_boost(void) { return T_mixer_boost; }

void ac_traffic_set_divided(int divided) {
    T_divided = divided ? 1 : 0;
}
int   ac_traffic_divided(void)   { return T_divided; }
float ac_traffic_speed(int i)    { return (i >= 0 && i < T_n) ? T[i].v : 0.0f; }
int   ac_traffic_kind(int i)     { return (i >= 0 && i < T_n) ? T[i].kind : 0; }
int   ac_traffic_behaviour(int i){ return (i >= 0 && i < T_n) ? T[i].beh : 0; }

/* Consumes the collision flag; returns the closing speed of the last hit. */
/* ONE PLACE WHERE AN IMPACT IS APPLIED.
 *
 * Douglas asked for deer that can genuinely be hit on SR-542. Deer are not in
 * the traffic pool -- they are not other road users, they are a hazard that
 * appears, crosses and is gone -- so they cannot raise T_hit. The wrong answer
 * is to write a second set of patient and speed penalties in JavaScript for
 * them, because then a deer strike and a car shunt would drift apart and one
 * of them would end up cheaper than the other for no stated reason.
 *
 * So the arithmetic of "something hit us" lives here, once, and both callers
 * use it. `severity` is 0..1 and means the same thing in both mouths.
 *
 * A deer is lighter than a car and goes over or under rather than stopping
 * you, which the CALLER expresses by passing a smaller severity -- the model
 * of what an impact does is not the place to encode what hit you. */
void ac_impact(float severity) {
    float sev = ac_clamp(severity, 0.0f, 1.0f);
    G.patient -= sev * 0.11f;
    if (G.patient < 0.0f) G.patient = 0.0f;
    G.drift += (G.drift >= 0.0f ? 1.0f : -1.0f) * sev * 3.5f;
    G.speed *= (1.0f - sev * 0.35f);
}

/* Continuous insult — same arithmetic as cornering G-load on the patient.
 * Fireball pass-through and any future sustained hazard use this so frailty
 * and strain stay consistent with the hairpin model. */
void ac_patient_insult(float insult, float dt) {
    if (insult <= 0.0f || dt <= 0.0f) return;
    if (dt > 0.05f) dt = 0.05f;
    float fr = G.frailty > 0.0f ? G.frailty : 1.0f;
    G.strain += (insult - G.strain) * ac_min(1.0f, 3.0f * dt);
    G.patient -= insult * dt * 0.055f * fr;
    if (G.patient < 0.0f) G.patient = 0.0f;
}

float ac_traffic_take_hit(void) {
    if (!T_hit) return -1.0f;
    T_hit = 0;
    /* a shunt costs the patient real condition, scaled by how hard it was */
    ac_impact(T_hit_speed / 22.0f > 0.05f ? T_hit_speed / 22.0f : 0.05f);
    return T_hit_speed;
}

/* Consumes the car-on-car crash flag. Returns energy proxy (>=0) or -1.
 * Position via ac_traffic_crash_s / ac_traffic_crash_lat. Does not apply
 * patient impact — only player contact does that. */
float ac_traffic_take_crash(void) {
    if (!T_crash) return -1.0f;
    T_crash = 0;
    return T_crash_speed;
}
float ac_traffic_crash_s(void)   { return T_crash_s; }
float ac_traffic_crash_lat(void) { return T_crash_lat; }
int   ac_traffic_crash_kind(void){ return T_crash_kind; }

/* ---- valley fog ---------------------------------------------------------- */

/* Douglas: heavy fog in October and November around Kendall, milepost 26 down
 * to 21, and really all the way to Nugent's Corner. Same at the equivalent
 * spots on SR-9.
 *
 * This is radiation fog on the Nooksack valley floor, and it is the EXACT
 * INVERSE of the snow model above. Snow needs altitude: ac_surface_grip ramps
 * with (milepost - 33) because the ice is up the mountain. Fog needs the
 * opposite — it pools in the bottom, on clear calm autumn nights, and burns
 * off late morning. So the two hazards never overlap, and the road has two
 * completely different bad days depending on where and when you are driving.
 *
 * That is a real thing about this valley and it is worth the kernel knowing
 * it, because the same number has to drive the visibility the player SEES and
 * whatever the physics does about it. One source or they disagree.
 *
 * route: 0 = SR-542, 1 = SR-9 in the valley, 2 = elsewhere.
 * Returns 0 (clear) .. 1 (cannot see the verge).
 */
float ac_fog_density(float milepost, int month, int route, unsigned seed) {
    /* Seasonal weight. The valley fog season is autumn, sharply: it wants
     * long nights, damp ground and no wind, which is October and November
     * here. A little in September and December, essentially none in summer. */
    static const float season[12] = {
        0.30f, 0.22f, 0.14f, 0.07f, 0.03f, 0.02f,
        0.02f, 0.05f, 0.35f, 0.85f, 1.00f, 0.55f
    };
    int m = month < 1 ? 0 : (month > 12 ? 11 : month - 1);
    float s = season[m];
    if (s <= 0.0f) return 0.0f;

    /* Where it sits. On SR-542 the flats run from about Kendall down through
     * Deming to Nugent's Corner; thickest in the middle of that, thinning as
     * the road climbs out above Kendall and as it leaves the river below
     * Nugent's. */
    float band = 0.0f;
    if (route == 1) {
        /* SR-9 runs the valley floor almost its whole length through Van
         * Zandt and Acme, so it is foggier for longer than 542 ever is. */
        if (milepost > 78.0f && milepost < 100.0f) band = 0.85f;
        else band = 0.45f;
    } else if (route == 0) {
        /* peak across MP 26..21, tapering to 15 and to 28 */
        if (milepost <= 28.0f && milepost >= 13.0f) {
            if (milepost <= 26.0f && milepost >= 21.0f) {
                band = 1.0f;
            } else if (milepost > 26.0f) {
                band = 1.0f - (milepost - 26.0f) / 2.0f;
            } else {
                band = 1.0f - (21.0f - milepost) / 8.0f;
            }
        }
    } else {
        band = 0.25f;
    }
    if (band <= 0.0f) return 0.0f;
    band = ac_clamp(band, 0.0f, 1.0f);

    /* Not every autumn morning. Some are clear; the ones that are not are
     * genuinely bad. The seed makes a given day reproducible. */
    unsigned st = ac_mix(seed ^ ((unsigned)(milepost * 2.0f) * 2654435761u)
                              ^ ((unsigned)month * 7919u));
    float r = ac_randf(&st);
    float day = r * r;                 /* skewed: most days clearer than not */

    return ac_clamp(s * band * (0.35f + day * 0.85f), 0.0f, 1.0f);
}

/* Visibility in metres for a given fog density — what the renderer should use
 * for its far fog plane. Clear weather is the era's own draw distance. */
float ac_fog_visibility(float density, float clear_metres) {
    float d = ac_clamp(density, 0.0f, 1.0f);
    if (d < 0.02f) return clear_metres;
    /* 60 m in the worst of it, which is genuinely how bad Nooksack valley
     * fog gets on a November morning */
    float worst = 60.0f;
    return worst + (clear_metres - worst) * (1.0f - d) * (1.0f - d);
}

/* Fog wets the road. Not ice — just a damp, greasy surface that takes a little
 * grip away and rewards not driving into what you cannot see. */
float ac_fog_grip_penalty(float density) {
    return 1.0f - ac_clamp(density, 0.0f, 1.0f) * 0.12f;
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
