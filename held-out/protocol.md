# Causal exploration on held-out clips: predeclared protocol

Frozen 2026-12-07, before any held-out score, branch summary or rollout was opened. The scorer is
`tools/report_context_study.py`. It records this file's sha256 in every report. Any change after this date is
listed in an amendment log at the end, with its date and reason. Nothing below may be tuned from held-out outcomes.
A run chosen, repeated or reconfigured after a held-out outcome was seen is labelled *post hoc* and kept out of the
primary tables.

## Units

Four held-out demonstrations, one clip per task, from the pinned pack `spider-oakinkv2-right-10task-v3`
(`oakinkv2_right_10task_v1`, right Inspire, the official pinned SPIDER simulator and scene):

| Task | OakInk2 sequence | Scored rigid object |
|---|---|---|
| `pour_tube` | `scene_03__A004++seq__f2d09be48f383f8caf97__2023-04-22-18-52-52` | `O02@0011@00003` |
| `rearrange_toothbrush` | `scene_04__A008++seq__ff070467cd91f735acab__2023-04-23-11-28-29` | `O02@0025@00001` |
| `stir_beaker` | `scene_01__A005++seq__65ef09f4bf2106cb735d__2023-04-24-20-20-31` | `O02@0033@00001` |
| `uncap_alcohol_burner` | `scene_03__A007++seq__2bae9f0f317c19cd1b5d__2023-05-15-20-32-31` | `O02@0206@00001` (cap) |

The burner cap is tracked as its own rigid body with its official pack pose and mesh. The burner body is omitted,
as in the pack. The scorer finds every object by its free-joint name in the official scene and never assumes a qpos
width.

Development tasks (`pick_spoon_bowl`, `pour_tall_blue_mug`, `rearrange_pencil`, `shake_conical_flask`, `wipe_board`,
`rearrange_blue_cup`) never enter an evaluation table. A development-only pooled bank or a donor demo must exclude
development demos from the same person as the held-out clip **when a person ID is recorded**. The pack does not document
the `A###` sequence token as a person ID, so the scorer does not infer people from it. It reports person overlap as
`recorded`, `excluded` or `unavailable` for each unit.

## Fixed settings

* Forecast RNG seeds 42 and 43, matched across every forecast arm. Optimizer seeds 973506, 973507 and 973508.
* 1,024 particles per update. 4 s episodes, 400 executed 10 ms steps, commits at 0, 1.5 and 3 s (150/150/100 steps).
* Budgets of 4, 8 and 16 optimizer updates per commit. Each budget is its own run with the host's full annealing,
  never a truncated 16-update run. 16 is the primary budget, and 4 and 8 are companions.
* Shared reference-centered start: every arm starts each commit's finger horizon at the scored reference poses.

## Arms

* **Main (M16).** 16 GTF forecasts conditioned on the latest observed **human** frame at or before the commit, plus the
  scored full future object path. They are retargeted to Inspire. Proposal: matched magnitude. Each stochastic
  particle keeps its native noise norm, with direction `sqrt(.8)·native + sqrt(.2)·forecast` (80% native, 20% forecast
  power). Finger controls only; the center and wrist stay native.
* **Literal diagonal + low-rank.** `center + s·(F z + σ ε)`. A separate arm, never pooled with Main.
* **Controls.** Stock SPIDER IID and prior-release EigenDEXplore, both from the shared reference-centered start.
  Also: *frozen* (the first commit's factor reused at every commit), *development-only pooled* (bank drawn only from
  development demos), *cross-demo donor* (a different demo's forecast at the same relative commit time), and an
  *A/A repeat*.
* A donor forecast at the same relative commit time is **not** evidence of a matched contact phase. Phase matching is
  claimed only if a donor record shows it was measured.

## Outcomes

The scorer recomputes every outcome from the executed trajectory and the official scene.

**Primary, per episode.**
1. Stock integrated mean cost. This is the mean over the 400 executed steps of the stock per-step physics cost
   (weighted pose norm plus velocity norm). It is recomputed in float64 and must match the recorded per-step cost
   within 2e-5 and the recorded mean within 1e-7.
2. Object position RMSE (mm) and orientation RMSE (°) against the reference at the executed reference index.
3. Physical grasp-and-place check. This is binary and passes only if all three parts hold:
   * **G (sustained grasp):** some 100 ms window (10 consecutive executed steps) where, at every step, a thumb geom
     and at least one non-thumb finger geom are each within 1 mm signed distance of an object collision geom, and
     the object is within 20 mm and 15° of the reference. Distances come from MuJoCo `mj_geomDistance` at the
     recorded state.
   * **L (lift, only if the reference lifts):** the reference lifts if its object rises 10 mm or more above its
     first-frame height. If it does, the executed object's maximum rise must be at least 50% of the reference's
     maximum rise. If the reference does not lift, L is recorded as not applicable.
   * **P (place):** every one of the final 10 steps (100 ms) is within 20 mm and 15° of the reference.

**Primary, per branch.** These come from `causal_branch.py` outputs, ingested as written. The measure is the fraction
of branches that sustain thumb + non-thumb contact and stay within 20 mm / 15° of the reference for 100 ms, with
reference-relative lift where the reference lifts. The report shows the definition **recorded in the branch
output**, not this paraphrase. A branch comparison is shown as interpretable only if its records show an A/A repeat
and a common physical center, meaning every compared branch starts from the same executed state. Otherwise it is
shown and flagged.

**Caveat: cost vs contact.** Stock cost is dominated by pose tracking. It does not reward contact. Lower cost with
fewer grasps is possible and is reported as such, never as a win.

## Analysis

* **Units.** Seeds and draws are not units. For each demo, arm and budget, scored episodes are first averaged over
  optimizer seeds × forecast draws. Demos are then weighted equally.
* **Paired deltas.** For each demo, arm − control, using only the optimizer seeds and budgets that both have scored.
  Negative values mean lower cost or error. Each delta is reported per demo, as the equal-weight mean, and as a sign
  count (k of n demos).
* **Uncertainty.** The 2.5–97.5% interval over all n^n demo resamples (exact enumeration, 256 for n = 4). With four
  demos this is descriptive, not a test.
* **Independent-seed sensitivity.** The same per-demo means and deltas, recomputed for each single optimizer seed and
  each single forecast seed.
* **Coverage.** Every expected cell (demo × arm × budget × optimizer seed × forecast seed) is listed as `scored`,
  `pending`, `incomplete`, `failed` or `excluded`, with its reason. Exclusions come only from a named exclusion file
  (`path: reason`), and the report records them. Means state their n. A missing cell is never imputed.
* **Acceptance per episode.** `completed`; task and optimizer seed identity; 400 × nq states; a 150/150/100 commit
  schedule; updates per commit equal to the budget, both recorded and in the trajectory; 1,024 particles; reference
  center at all 3 commits; stock planning weights; and the stock-cost recomputation above. Any failure is shown as
  `failed`, with the check that failed.

## Observed horizon

At each commit, the forecast sees the human hand only at the latest frame at or before that commit. The object path
is the scored reference's full future, the same path the cost scores against. That is privileged retargeting
information, not prediction. The forecast horizon is 300 steps (3 s) per commit, and the episode horizon is 4 s.

## Amendments

* 2026-12-07, before any held-out run existed, clarification only (no setting changed). This maps the arm names to the
  modes that `tools/run_context_mpc.py` records in `context_mpc.mode`:

  | Protocol arm | `context_mpc.mode` |
  |---|---|
  | Main | `gtf-refreshed` |
  | Literal diagonal + low-rank | `additive-factor` |
  | Frozen | `gtf-frozen` |
  | Development-only pooled | `gtf-pooled` |
  | Cross-demo donor | `gtf-donor` |
  | Stock | `iid` |
  | Prior-release EigenDEXplore | `eigen-reference` |

  `eigen-published` and any `--upstream-center` run do not use the shared reference start, so they fall outside
  this protocol. The forecast seed is the `rng_seed` recorded in the issues each run loaded.
* The branch measure is `causal_branch.py`'s `summary.counts.success` over stochastic candidates at update 0, read
  with its `config.success` text. Update 0 is the only update where every arm shares the physical center. The
  update-0 A/A draw (`native_aa` minus `native`) is reported as the noise floor.
