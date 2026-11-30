/* aidgl.c — Glacier Aid Call, rendered by compiled C.
 *
 * (c) 2026 Douglas P. Stoothoff · Micro Jam 062
 *
 * WHAT THIS IS, AND WHY IT EXISTS
 *
 * Douglas wanted UE5-class 3D in the browser, in compiled C/C++, shipped as an
 * itch HTML zip. Unreal cannot do that — HTML5 left the engine at 4.24 and the
 * surviving community fork tops out at UE 4.27 and needs the editor built from
 * source. So this is the next best thing, and it is genuinely good:
 *
 *   the whole renderer is C, compiled by clang through Emscripten to
 *   WebAssembly, driving WebGL2 directly through sokol_gfx.
 *
 * No JavaScript engine sits between the game and the GPU. The vertex work, the
 * spline, the camera and the simulation are all native code. And the payoff
 * Douglas has been asking for since the start: aid_kernel.c — the same file
 * UE5 compiles natively — is compiled straight into this binary. One kernel,
 * one truth, running compiled on the web path.
 *
 * The visual register is the late-90s Namco one he named: flat-shaded
 * geometry, long draw distance, heavy distance fog, a low chase camera that
 * leans, and a horizon that does the work. Ridge Racer got its look from
 * exactly these constraints rather than in spite of them.
 *
 * Build: tools/native/build_web.ps1
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

#define SOKOL_IMPL
#define SOKOL_GLES3
#include "third_party/sokol_app.h"
#include "third_party/sokol_gfx.h"
#include "third_party/sokol_log.h"
#include "third_party/sokol_glue.h"

/* the shared arithmetic kernel, compiled in natively */
#include "../wasm/aid_kernel.c"

/* ------------------------------------------------------------------ track -- */

typedef struct {
    int n, lanes;
    float step, length, mpStart;
    int *offsets;
    float *x, *z, *roadZ, *head, *curv, *grade, *bank;
    float **corridor;
} Track;

static Track TR;

static float *read_floats(FILE *f, int n) {
    float *p = (float *)malloc(sizeof(float) * (size_t)n);
    if (!p) return NULL;
    if (fread(p, sizeof(float), (size_t)n, f) != (size_t)n) { free(p); return NULL; }
    return p;
}

static int track_load(const char *path) {
    FILE *f = fopen(path, "rb");
    if (!f) { printf("aidgl: cannot open %s\n", path); return 0; }
    char magic[4];
    unsigned ver, n, lanes;
    if (fread(magic, 1, 4, f) != 4 || memcmp(magic, "AIDT", 4) != 0) {
        printf("aidgl: bad magic\n"); fclose(f); return 0;
    }
    fread(&ver, 4, 1, f);
    fread(&n, 4, 1, f);
    fread(&TR.step, 4, 1, f);
    fread(&TR.length, 4, 1, f);
    fread(&TR.mpStart, 4, 1, f);
    fread(&lanes, 4, 1, f);
    TR.n = (int)n;
    TR.lanes = (int)lanes;
    TR.offsets = (int *)malloc(sizeof(int) * lanes);
    fread(TR.offsets, sizeof(int), lanes, f);
    TR.x = read_floats(f, TR.n);
    TR.z = read_floats(f, TR.n);
    TR.roadZ = read_floats(f, TR.n);
    TR.head = read_floats(f, TR.n);
    TR.curv = read_floats(f, TR.n);
    TR.grade = read_floats(f, TR.n);
    TR.bank = read_floats(f, TR.n);
    TR.corridor = (float **)malloc(sizeof(float *) * lanes);
    for (unsigned L = 0; L < lanes; ++L) TR.corridor[L] = read_floats(f, TR.n);
    fclose(f);
    printf("aidgl: track %d stations, %d lanes, %.1f km\n",
           TR.n, TR.lanes, TR.length / 1000.0f);
    return 1;
}

/* ------------------------------------------------------------- geometry -- */
/* Catmull-Rom, matching live/js/render3d.js exactly. The two renderers draw
 * the same road or one of them is lying. */
static float cr(float p0, float p1, float p2, float p3, float t) {
    float t2 = t * t, t3 = t2 * t;
    return 0.5f * ((2.0f * p1) + (-p0 + p2) * t +
                   (2.0f * p0 - 5.0f * p1 + 4.0f * p2 - p3) * t2 +
                   (-p0 + 3.0f * p1 - 3.0f * p2 + p3) * t3);
}

typedef struct { float x, y, z, head, bank; } Pt;

static void centre_at(float metres, Pt *out) {
    float f = metres / TR.step;
    if (f < 0) f = 0;
    if (f > (float)TR.n - 1.001f) f = (float)TR.n - 1.001f;
    int i = (int)f;
    float fr = f - (float)i;
    int i0 = i > 0 ? i - 1 : 0;
    int i2 = i + 1 < TR.n ? i + 1 : TR.n - 1;
    int i3 = i + 2 < TR.n ? i + 2 : TR.n - 1;
    out->x = cr(TR.x[i0], TR.x[i], TR.x[i2], TR.x[i3], fr);
    out->z = cr(TR.z[i0], TR.z[i], TR.z[i2], TR.z[i3], fr);
    out->y = cr(TR.roadZ[i0], TR.roadZ[i], TR.roadZ[i2], TR.roadZ[i3], fr);
    out->bank = TR.bank[i] + (TR.bank[i2] - TR.bank[i]) * fr;
}

/* Heading from the drawn geometry, never from the analytic table — the same
 * lesson the JS renderer learned at the 27 m hairpin. */
static void pos_at(float metres, float lateral, float dz, Pt *out) {
    Pt a, b;
    centre_at(metres, out);
    centre_at(metres - 1.0f, &a);
    centre_at(metres + 1.0f, &b);
    out->head = atan2f(b.x - a.x, b.z - a.z);
    out->x += cosf(out->head) * lateral;
    out->z -= sinf(out->head) * lateral;
    out->y += out->bank * lateral + dz;
}

/* ------------------------------------------------------------------ mesh -- */

#define AHEAD   170
#define BEHIND  12
#define SUBDIV  3
#define MAX_LANES 24

typedef struct { float px, py, pz, nx, ny, nz, r, g, b; } Vtx;

static Vtx *VB;
static int VB_cap, VB_n;
static int base_station = -99999;

static void vpush(Vtx *v) { if (VB_n < VB_cap) VB[VB_n++] = *v; }

static void face(Pt *a, Pt *b, Pt *c, float r, float g, float bl) {
    /* flat normal, computed per triangle — this is what gives the faceted
     * look the whole art direction rests on */
    float ux = b->x - a->x, uy = b->y - a->y, uz = b->z - a->z;
    float vx = c->x - a->x, vy = c->y - a->y, vz = c->z - a->z;
    float nx = uy * vz - uz * vy;
    float ny = uz * vx - ux * vz;
    float nz = ux * vy - uy * vx;
    float m = sqrtf(nx * nx + ny * ny + nz * nz);
    if (m > 1e-6f) { nx /= m; ny /= m; nz /= m; } else { nx = 0; ny = 1; nz = 0; }
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    Vtx t;
    t.nx = nx; t.ny = ny; t.nz = nz; t.r = r; t.g = g; t.b = bl;
    t.px = a->x; t.py = a->y; t.pz = a->z; vpush(&t);
    t.px = b->x; t.py = b->y; t.pz = b->z; vpush(&t);
    t.px = c->x; t.py = c->y; t.pz = c->z; vpush(&t);
}

static float clamp_near_road(float h, float off) {
    float a = fabsf(off);
    float lim = 0.15f + (a > 20.0f ? (a - 20.0f) * 0.6f : 0.0f);
    return h > lim ? lim : h;
}

static float lane_h(int L, float sf) {
    int a = (int)sf;
    if (a < 0) a = 0;
    if (a > TR.n - 2) a = TR.n - 2;
    float fr = sf - (float)a;
    return TR.corridor[L][a] + (TR.corridor[L][a + 1] - TR.corridor[L][a]) * fr;
}

/* Era palette, matching live/js/era.js entries. */
static void ground_colour(float z, float rel, float *r, float *g, float *b) {
    float cr_, cg, cb;
    if (z > 1250.0f)      { cr_ = 0.92f; cg = 0.94f; cb = 0.96f; }  /* snow */
    else if (z > 1050.0f) { cr_ = 0.40f; cg = 0.39f; cb = 0.36f; }  /* rock */
    else if (z > 780.0f)  { cr_ = 0.41f; cg = 0.47f; cb = 0.26f; }  /* meadow */
    else                  { cr_ = 0.16f; cg = 0.26f; cb = 0.16f; }  /* forest */
    float steep = fabsf(rel) / 90.0f;
    if (steep > 1.0f) steep = 1.0f;
    *r = cr_ + (0.40f - cr_) * steep;
    *g = cg + (0.39f - cg) * steep;
    *b = cb + (0.36f - cb) * steep;
}

static void rebuild(int station) {
    base_station = station;
    VB_n = 0;
    int start = station - BEHIND;
    if (start < 0) start = 0;
    int rows = AHEAD + BEHIND;
    if (start + rows > TR.n - 1) rows = TR.n - 1 - start;

    Pt v00, v01, v10, v11;
    float r, g, b;

    /* terrain */
    for (int i = 0; i < rows - 1; ++i) {
        for (int s = 0; s < SUBDIV; ++s) {
            float f0 = (float)(start + i) + (float)s / SUBDIV;
            float f1 = (float)(start + i) + (float)(s + 1) / SUBDIV;
            for (int L = 0; L < TR.lanes - 1; ++L) {
                float oA = (float)TR.offsets[L], oB = (float)TR.offsets[L + 1];
                float hA0 = clamp_near_road(lane_h(L, f0), oA);
                float hB0 = clamp_near_road(lane_h(L + 1, f0), oB);
                float hA1 = clamp_near_road(lane_h(L, f1), oA);
                float hB1 = clamp_near_road(lane_h(L + 1, f1), oB);
                pos_at(f0 * TR.step, oA, hA0, &v00);
                pos_at(f0 * TR.step, oB, hB0, &v01);
                pos_at(f1 * TR.step, oA, hA1, &v10);
                pos_at(f1 * TR.step, oB, hB1, &v11);
                ground_colour((v00.y + v11.y) * 0.5f,
                              (hA0 + hB0 + hA1 + hB1) * 0.25f, &r, &g, &b);
                face(&v00, &v10, &v11, r, g, b);
                face(&v00, &v11, &v01, r, g, b);
            }
        }
    }

    /* road: shoulder, two lanes, shoulder */
    const float half = 3.6f, sh = 1.9f;
    float edges[5] = { -half - sh, -half, 0.0f, half, half + sh };
    for (int i = 0; i < rows - 1; ++i) {
        for (int s = 0; s < SUBDIV; ++s) {
            float f0 = (float)(start + i) + (float)s / SUBDIV;
            float f1 = (float)(start + i) + (float)(s + 1) / SUBDIV;
            for (int e = 0; e < 4; ++e) {
                int shoulder = (e == 0 || e == 3);
                float rr = shoulder ? 0.40f : 0.25f;
                float gg = shoulder ? 0.37f : 0.25f;
                float bb = shoulder ? 0.31f : 0.25f;
                float oA = edges[e], oB = edges[e + 1];
                pos_at(f0 * TR.step, oA, 0.07f, &v00);
                pos_at(f0 * TR.step, oB, 0.07f, &v01);
                pos_at(f1 * TR.step, oA, 0.07f, &v10);
                pos_at(f1 * TR.step, oB, 0.07f, &v11);
                face(&v00, &v10, &v11, rr, gg, bb);
                face(&v00, &v11, &v01, rr, gg, bb);
            }
            /* centre line, dashed */
            int seg = (start + i) * SUBDIV + s;
            if (seg % 2 == 0) {
                pos_at(f0 * TR.step, -0.09f, 0.10f, &v00);
                pos_at(f0 * TR.step, 0.09f, 0.10f, &v01);
                pos_at(f1 * TR.step, -0.09f, 0.10f, &v10);
                pos_at(f1 * TR.step, 0.09f, 0.10f, &v11);
                face(&v00, &v10, &v11, 0.92f, 0.79f, 0.25f);
                face(&v00, &v11, &v01, 0.92f, 0.79f, 0.25f);
            }
        }
    }
}

/* ------------------------------------------------------------------ math -- */

typedef struct { float m[16]; } Mat4;

static Mat4 mat4_identity(void) {
    Mat4 r = {{0}};
    r.m[0] = r.m[5] = r.m[10] = r.m[15] = 1.0f;
    return r;
}

static Mat4 mat4_mul(Mat4 a, Mat4 b) {
    Mat4 r;
    for (int c = 0; c < 4; ++c)
        for (int rw = 0; rw < 4; ++rw) {
            float s = 0;
            for (int k = 0; k < 4; ++k) s += a.m[k * 4 + rw] * b.m[c * 4 + k];
            r.m[c * 4 + rw] = s;
        }
    return r;
}

static Mat4 mat4_perspective(float fovy, float aspect, float zn, float zf) {
    Mat4 r = {{0}};
    float t = 1.0f / tanf(fovy * 0.5f);
    r.m[0] = t / aspect;
    r.m[5] = t;
    r.m[10] = (zf + zn) / (zn - zf);
    r.m[11] = -1.0f;
    r.m[14] = (2.0f * zf * zn) / (zn - zf);
    return r;
}

static Mat4 mat4_lookat(float ex, float ey, float ez,
                        float cx, float cy, float cz) {
    float fx = cx - ex, fy = cy - ey, fz = cz - ez;
    float fm = sqrtf(fx * fx + fy * fy + fz * fz);
    if (fm < 1e-6f) fm = 1.0f;
    fx /= fm; fy /= fm; fz /= fm;
    float ux = 0, uy = 1, uz = 0;
    float sx = fy * uz - fz * uy, sy = fz * ux - fx * uz, sz = fx * uy - fy * ux;
    float sm = sqrtf(sx * sx + sy * sy + sz * sz);
    if (sm < 1e-6f) sm = 1.0f;
    sx /= sm; sy /= sm; sz /= sm;
    float tx = sy * fz - sz * fy, ty = sz * fx - sx * fz, tz = sx * fy - sy * fx;
    Mat4 r = mat4_identity();
    r.m[0] = sx; r.m[4] = sy; r.m[8] = sz;
    r.m[1] = tx; r.m[5] = ty; r.m[9] = tz;
    r.m[2] = -fx; r.m[6] = -fy; r.m[10] = -fz;
    r.m[12] = -(sx * ex + sy * ey + sz * ez);
    r.m[13] = -(tx * ex + ty * ey + tz * ez);
    r.m[14] = fx * ex + fy * ey + fz * ez;
    return r;
}

/* ------------------------------------------------------------------ state - */

static struct {
    sg_pipeline pip;
    sg_bindings bind;
    sg_buffer vbuf;
    float distance, camx, camy, camz, lookx, looky, lookz;
    int inited, era, throttle, brake;
    float steer;
} G_;

typedef struct { float mvp[16]; float fogColor[3]; float fogPad; float fogNear, fogFar, pad2, pad3; } VsParams;

static const char *VS =
    "#version 300 es\n"
    "uniform vec4 vs_params[6];\n"
    "layout(location=0) in vec3 pos;\n"
    "layout(location=1) in vec3 nrm;\n"
    "layout(location=2) in vec3 col;\n"
    "out vec3 v_col;\n"
    "out float v_fog;\n"
    "void main() {\n"
    "  mat4 mvp = mat4(vs_params[0], vs_params[1], vs_params[2], vs_params[3]);\n"
    "  vec4 p = mvp * vec4(pos, 1.0);\n"
    "  gl_Position = p;\n"
    "  vec3 L = normalize(vec3(-0.35, 0.86, 0.37));\n"
    "  float d = max(dot(normalize(nrm), L), 0.0);\n"
    "  v_col = col * (0.42 + 0.72 * d);\n"
    "  float fogNear = vs_params[5].x;\n"
    "  float fogFar  = vs_params[5].y;\n"
    "  float dist = p.w;\n"
    "  v_fog = clamp((dist - fogNear) / max(fogFar - fogNear, 1.0), 0.0, 1.0);\n"
    "}\n";

static const char *FS =
    "#version 300 es\n"
    "precision mediump float;\n"
    "uniform vec4 fs_params[1];\n"
    "in vec3 v_col;\n"
    "in float v_fog;\n"
    "out vec4 frag;\n"
    "void main() {\n"
    "  vec3 fog = fs_params[0].xyz;\n"
    "  frag = vec4(mix(v_col, fog, v_fog), 1.0);\n"
    "}\n";

static void init(void) {
    sg_setup(&(sg_desc){
        .environment = sglue_environment(),
        .logger.func = slog_func,
    });

    if (!track_load("track_baker_stjoe.bin")) {
        printf("aidgl: no track, nothing to draw\n");
        return;
    }

    /* worst case: terrain + road + line, all subdivided */
    VB_cap = (AHEAD + BEHIND) * SUBDIV * ((MAX_LANES - 1) + 5) * 6;
    VB = (Vtx *)malloc(sizeof(Vtx) * (size_t)VB_cap);
    VB_n = 0;

    G_.vbuf = sg_make_buffer(&(sg_buffer_desc){
        .size = sizeof(Vtx) * (size_t)VB_cap,
        .usage = { .stream_update = true, .vertex_buffer = true },
        .label = "aid-verts",
    });

    G_.pip = sg_make_pipeline(&(sg_pipeline_desc){
        .shader = sg_make_shader(&(sg_shader_desc){
            .vertex_func.source = VS,
            .fragment_func.source = FS,
            .uniform_blocks[0] = {
                .stage = SG_SHADERSTAGE_VERTEX,
                .size = sizeof(VsParams),
                .layout = SG_UNIFORMLAYOUT_STD140,
                .glsl_uniforms = {
                    [0] = { .glsl_name = "vs_params", .type = SG_UNIFORMTYPE_FLOAT4, .array_count = 6 },
                },
            },
            .uniform_blocks[1] = {
                .stage = SG_SHADERSTAGE_FRAGMENT,
                .size = 16,
                .layout = SG_UNIFORMLAYOUT_STD140,
                .glsl_uniforms = {
                    [0] = { .glsl_name = "fs_params", .type = SG_UNIFORMTYPE_FLOAT4, .array_count = 1 },
                },
            },
        }),
        .layout = {
            .attrs = {
                [0].format = SG_VERTEXFORMAT_FLOAT3,
                [1].format = SG_VERTEXFORMAT_FLOAT3,
                [2].format = SG_VERTEXFORMAT_FLOAT3,
            }
        },
        .depth = { .compare = SG_COMPAREFUNC_LESS_EQUAL, .write_enabled = true },
        .cull_mode = SG_CULLMODE_NONE,
        .label = "aid-pipeline",
    });

    G_.bind.vertex_buffers[0] = G_.vbuf;

    /* the shared kernel drives the rig, exactly as on the JS path */
    float p, b, gr, top, mass;
    G_.era = 5;
    ac_era_vehicle(G_.era, &p, &b, &gr, &top, &mass);
    ac_set_vehicle(p, b, gr, top, mass);
    ac_set_surface(0.16f);
    ac_sim_reset(14.0f);
    G_.distance = 0.0f;
    G_.throttle = 1;
    G_.inited = 1;
    printf("aidgl: kernel v%d, ready\n", ac_version());
}

static void frame(void) {
    if (!G_.inited) { sg_commit(); return; }
    float dt = (float)sapp_frame_duration();
    if (dt > 0.05f) dt = 0.05f;

    /* --- sim, in the shared kernel --------------------------------------- */
    float f = G_.distance / TR.step;
    int si = (int)f;
    if (si < 0) si = 0;
    if (si > TR.n - 2) si = TR.n - 2;
    float curv = TR.curv[si], grade = TR.grade[si], bank = TR.bank[si];
    ac_sim_step(dt, G_.throttle ? 1.0f : 0.0f, G_.brake ? 1.0f : 0.0f,
                G_.steer, curv, grade, bank, 1.0f);
    G_.distance += ac_get_speed() * dt;
    if (G_.distance > TR.length - 60.0f) { G_.distance = 0.0f; ac_sim_reset(14.0f); }

    int station = (int)(G_.distance / TR.step);
    if (station != base_station) {
        rebuild(station);
        sg_update_buffer(G_.vbuf, &(sg_range){ .ptr = VB, .size = sizeof(Vtx) * (size_t)VB_n });
    }

    /* --- camera: low, behind, leaning ------------------------------------ */
    float lateral = ac_get_lateral();
    float speed = ac_get_speed();
    Pt cam, look;
    float back = 9.0f + (speed * 0.14f > 6.0f ? 6.0f : speed * 0.14f);
    pos_at(G_.distance - back, lateral * 0.9f, 3.2f + speed * 0.03f, &cam);
    pos_at(G_.distance + 46.0f + speed * 2.1f, lateral * 0.25f, 1.5f, &look);

    float k = 1.0f - expf(-12.0f * dt);
    if (G_.camx == 0.0f && G_.camz == 0.0f) {
        G_.camx = cam.x; G_.camy = cam.y; G_.camz = cam.z;
        G_.lookx = look.x; G_.looky = look.y; G_.lookz = look.z;
    }
    G_.camx += (cam.x - G_.camx) * k;
    G_.camy += (cam.y - G_.camy) * k;
    G_.camz += (cam.z - G_.camz) * k;
    float lk = 1.0f - expf(-9.0f * dt);
    G_.lookx += (look.x - G_.lookx) * lk;
    G_.looky += (look.y - G_.looky) * lk;
    G_.lookz += (look.z - G_.lookz) * lk;

    Mat4 proj = mat4_perspective(66.0f * 3.14159265f / 180.0f,
                                 sapp_widthf() / sapp_heightf(), 0.6f, 6000.0f);
    Mat4 view = mat4_lookat(G_.camx, G_.camy, G_.camz,
                            G_.lookx, G_.looky, G_.lookz);
    Mat4 mvp = mat4_mul(proj, view);

    VsParams vsp;
    memcpy(vsp.mvp, mvp.m, sizeof(mvp.m));
    vsp.fogColor[0] = 0.68f; vsp.fogColor[1] = 0.71f; vsp.fogColor[2] = 0.71f;
    vsp.fogNear = 340.0f; vsp.fogFar = 2050.0f;

    float fsp[4] = { 0.68f, 0.71f, 0.71f, 1.0f };

    sg_begin_pass(&(sg_pass){
        .action = {
            .colors[0] = { .load_action = SG_LOADACTION_CLEAR,
                           .clear_value = { 0.68f, 0.71f, 0.71f, 1.0f } },
        },
        .swapchain = sglue_swapchain(),
    });
    sg_apply_pipeline(G_.pip);
    sg_apply_bindings(&G_.bind);
    sg_apply_uniforms(0, &(sg_range){ .ptr = &vsp, .size = sizeof(vsp) });
    sg_apply_uniforms(1, &(sg_range){ .ptr = fsp, .size = sizeof(fsp) });
    sg_draw(0, VB_n, 1);
    sg_end_pass();
    sg_commit();
}

static void event(const sapp_event *e) {
    int down = (e->type == SAPP_EVENTTYPE_KEY_DOWN);
    if (e->type == SAPP_EVENTTYPE_KEY_DOWN || e->type == SAPP_EVENTTYPE_KEY_UP) {
        switch (e->key_code) {
            case SAPP_KEYCODE_UP:    case SAPP_KEYCODE_W: G_.throttle = down; break;
            case SAPP_KEYCODE_DOWN:  case SAPP_KEYCODE_S: G_.brake = down; break;
            case SAPP_KEYCODE_LEFT:  case SAPP_KEYCODE_A: G_.steer = down ? 1.0f : 0.0f; break;
            case SAPP_KEYCODE_RIGHT: case SAPP_KEYCODE_D: G_.steer = down ? -1.0f : 0.0f; break;
            default: break;
        }
    }
}

static void cleanup(void) { sg_shutdown(); }

sapp_desc sokol_main(int argc, char *argv[]) {
    (void)argc; (void)argv;
    return (sapp_desc){
        .init_cb = init,
        .frame_cb = frame,
        .event_cb = event,
        .cleanup_cb = cleanup,
        .width = 1280,
        .height = 720,
        .sample_count = 4,
        .window_title = "Glacier Aid Call - native",
        .logger.func = slog_func,
    };
}
