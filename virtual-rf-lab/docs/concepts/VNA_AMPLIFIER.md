# VNA amplifier experiment — Keysight E5063A-265 learning profile

## Instrument selection and scope

Decision recorded 2026-10-11: use the **Keysight E5063A ENA, option 265**
(two ports, 100 kHz–6.5 GHz, 50 Ω) for the private hardware-free learning
site. The official product page offers configuration/quotation and the
official option table lists 265. This is the current-sale reference selected
to make later practice on real laboratory equipment more transferable.

The E5063A is a benchtop instrument with a touch display, a rotary control,
numeric entry, and grouped front-panel keys. The learning surface follows
the documented **Meas, Format, Scale, Display, Avg, Cal, Start, Stop,
Center, Span, Sweep Setup, Trigger, Marker and Save/Recall** workflow.
The existing connection diagram and linked Smith-chart visualization remain
teaching aids alongside that instrument surface.

Sources: [current product](https://www.keysight.com/us/en/product/E5063A/e5063a-ena-vector-network-analyzer.html),
[option table](https://helpfiles.keysight.com/csg/e5063a/product_information/options.htm),
[front panel](https://helpfiles.keysight.com/csg/e5063a/quick_start/overview/front_panel.htm).
The datasheet used is **5991-3615EN**, published **2019-08-26**, retrieved
2026-10-11. The live E5063A WebHelp supplies operation and command references;
its [home page](https://helpfiles.keysight.com/csg/e5063a/home.htm) identifies
firmware **A.07.0x**, Help Edition **3.03**, dated **2023-04-12**.
No physical unit or installed firmware was tested; this source revision
is not a firmware compatibility claim.

This document records the implementation contract and learning procedure.
Current validation and publication state belong in the existing
[README](../../README.md). The bounded profile covers **one channel, four
linked traces, a linear sweep**, marker/format controls, trace memory, source
level, IF bandwidth, averaging, Continuous/Single/Hold, an educational
two-port calibration workflow and selected offline SCPI operations. Extra
channels, segment sweeps, ECal, time-domain options and full vendor
automation coverage are outside this slice.

| Setting | Documented E5063A-265 behavior | Lab scope |
|---|---|---|
| Test ports | Two N-female ports, 50 Ω nominal | Virtual connections |
| Frequency | Specified 100 kHz–6.5 GHz, 1 Hz resolution | Amplifier data valid only at 1–3 GHz |
| Points | 2–10,001; preset 201 | Linear grid; the 12-channel/4-trace configuration supports this maximum |
| Source power in 1–3 GHz | −20 to 0 dBm, 0.05 dB steps; preset −5 dBm | Teaching start −20 dBm; standalone lessons stay linear; the connected bench can enable a teaching compression model |
| IF bandwidth | 10 Hz–300 kHz; preset 70 kHz | Discrete supported values below |
| Averaging | 1–999, preset factor 16, initially off | Average repeated sweeps and show progress |

The alternate 32-channel/16-trace configuration limits points to 1601; the
simulator does not offer that configuration. E5063A can set frequencies below
100 kHz, but the datasheet labels 50–100 kHz performance typical. This profile
uses the specified option range. The old generic model's −30 dBm setting is
not legal for the E5063A source; the browser profile therefore starts at
−20 dBm.

Allowed IF bandwidths, in Hz:

```text
10, 15, 20, 30, 40, 50, 70, 100, 150, 200, 300, 400, 500, 700,
1000, 1500, 2000, 3000, 4000, 5000, 7000, 10000, 15000, 20000,
30000, 40000, 50000, 70000, 100000, 150000, 200000, 300000
```

Sources: [datasheet pp. 12 and 18](https://www.keysight.com/content/dam/keysight/en/doc/ungate/data-sheets/5991-3615.pdf),
[channel/trace configurations](https://helpfiles.keysight.com/csg/e5063a/measurement/setting_measurement_conditions/setting_channels_and_traces.htm),
[power command](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/source/sour_pow.htm),
[IF bandwidth command](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/sense/sens_band.htm),
[averaging factor](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/sense/sens_aver_coun.htm),
[averaging state](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/sense/sens_aver.htm).

## Model and evidence

For `u=(f−2 GHz)/1 GHz`, the original teaching model defines:

```
S11 = ρ exp(−jπ/3) (1+0.8ju)/(1+0.4ju)
S21 = G/(1+0.6ju) exp[−j2π(f−2 GHz) × 0.35 ns]
S12 = 0.01/(1+0.25ju) exp[−j2π(f−2 GHz) × 0.10 ns]
S22 = 0.15 exp(jπ/4) (1−0.6ju)/(1+0.3ju)
```

Preset A uses `ρ=0.2, G=10`; B uses `ρ=0.55, G=10^(26/20)`.
They are different examples, not a bias adjustment or a causal claim that gain
causes mismatch. These equations are a band-limited teaching approximation;
they are not claimed to describe a realizable wideband circuit or a stable PA.
Active gain is allowed and reciprocity is not imposed.

The original Python VNA computes outgoing power waves with `b = S a`. Forward excitation has
`a2=0`; ratios `b1/a1` and `b2/a1` give S11 and S21. Reverse excitation has
`a1=0`; `b1/a2` and `b2/a2` give S12 and S22. The E5063A-profiled tutorial uses
−20 dBm, with amplitude `sqrt(10^((-20−30)/10))` in sqrt(W). Only the legacy
generic dataset generator retains −30 dBm. In a linear noiseless ratio model
the absolute amplitude cancels. The Python instrument disables virtual output
in `finally`.
The amplifier remains an original, fixed-bias, small-signal teaching DUT;
choosing a real VNA does not turn it into measured amplifier data. NF,
harmonics, thermal drift, compression and stability certification require
additional models and are outside this experiment.

Definitions: [Keysight measurement parameters](https://helpfiles.keysight.com/csg/e5055a/S1_Settings/Measurement_Parameters.htm).
Small-signal data limits: [Mini-Circuits amplifier model discussion](https://blog.minicircuits.com/using-s-parameter-files-to-model-small-and-large-signal-amplifier-performance-in-ads/).

## Marker and Smith chart

`Z=50(1+Γ)/(1−Γ)`, `RL=−20log10|Γ|`, `VSWR=(1+|Γ|)/(1−|Γ|)`.
S11 and S22 have an impedance interpretation only with the opposite port
matched. S21 and S12 are transmission ratios; do not convert them to impedance.
The chart uses normalized constant-resistance circles and reactance arcs.

At 2 GHz, A gives `S11=0.2∠−60°`, `Z≈57.142857−j20.619652 Ω`,
RL≈13.9794 dB, VSWR=1.5, S21=20 dB and S12=−40 dB (40 dB isolation).
Open Γ=1 has singular impedance; matched Γ=0 has infinite RL. The API returns
None for unbounded/undefined values; the browser shows an em dash. VSWR is
undefined for |Γ|≥1. These cases are tested separately.

Source: [Keysight complex impedance](https://helpfiles.keysight.com/csg/m9485a/tutorials/comp_imped.htm).

## Browser receivers and calibration

`scripts/build_vna_site.py` generates 2001 samples per amplifier profile at
1 MHz spacing from the official Python model. The browser uses those same
samples, interpolating real and imaginary components onto the requested
linear grid. The source equations remain the only amplifier definition.
Interpolation does not provide independently measured data or establish
1 Hz physical accuracy. No amplifier behavior is extrapolated outside
1–3 GHz.

Receiver noise, estimated acquisition time and setup errors are separate
from the DUT. Narrower IF bandwidth reduces random receiver noise; the
manual describes a 10 dB noise-floor reduction for tenfold IF narrowing.
The legacy receiver's absolute noise scale and the timing formula are original
educational assumptions. The new SPEC receiver below uses conditional
datasheet anchors with explicit statistical assumptions. Averaging acts across acquisitions, not by smoothing
neighbouring frequencies. Sweep timing is not a benchmark of the physical
instrument.

Source: [dynamic range and averaging](https://helpfiles.keysight.com/csg/e5063a/measurement/optimizing_measurements/expanding_the_dynamic_range.htm).

### Specification-anchored receiver reference

The opt-in E5063A SPEC model is confined to the amplifier's **1–3 GHz** band.
It does not change the ideal `VirtualVNA`, amplifier equations or canonical
`teaching_dataset`. Its anchors come from the existing
[5991-3615EN datasheet](https://www.keysight.com/content/dam/keysight/en/doc/ungate/data-sheets/5991-3615.pdf),
pp. 3–4 and 13–15. The general conditions are 23±5 °C after 90 minutes
warm-up; specified corrected performance additionally uses the stated
calibration procedure and less than 1 °C change from calibration temperature.
The 5–40 °C operating range does not extend every room-temperature specification.

The RMS receiver floor is **−127 dBm at a 1 Hz IFBW reference** in the
100 MHz–4.34 GHz table row, and is a specification. No typical value is
published in that floor column. Both noise profiles therefore use the same
floor anchor. The minimum selectable IFBW remains 10 Hz. An original white
receiver-noise assumption gives:

```text
floor_dBm(B) = −127 + 10 log10(B / 1 Hz)
q = 10^((floor_dBm − source_power_dBm)/10)
n = sqrt(q/2) (X + jY), with independent standard-normal X,Y
```

Thus a zero-ratio measurement has mean |n|²=q. No spectrum-analyzer log
correction or extra thermal-noise term is added. At 0 dBm source, the implied
range is 117 dB at 10 Hz and about 92.23 dB at 3 kHz, consistent with the
datasheet's rounded 117/92 dB specified dynamic-range entries. The published
122 dB typical dynamic range is retained as reference information, not silently
converted into an unpublished typical receiver-floor value. Actual effective
dynamic range also depends on calibration, uncertainty and interference.

At the stated 0 dBm source / 70 kHz IFBW reference, the trace RMS anchors are:

| Trace family | Typical magnitude / phase | Spec magnitude / phase |
|---|---|---|
| S21/S12 transmission | 0.002 dB / 0.015° | 0.005 dB / 0.035° |
| S11/S22 reflection | 0.003 dB / 0.020° | 0.009 dB / 0.060° |

These are RMS noise values, not deterministic accuracy errors. To avoid
double-counting, use unit complex ratio at that reference condition and
subtract the small-signal contribution of additive noise in variance:

```text
sigma_add_mag_dB = (20/ln(10)) sqrt(q_ref/2)
sigma_add_phase_deg = (180/pi) sqrt(q_ref/2)
sigma_residual = sqrt(max(0, sigma_anchor² − sigma_add²))
measured = input_ratio * 10^(sigma_residual_mag X/20)
           * exp(j pi/180 sigma_residual_phase Y) + n
```

The residual magnitude/phase RMS is held constant as IFBW changes: an explicit
**trace-noise plateau assumption**, not an inferred manufacturer IFBW curve.
Consequently narrow IFBW reduces weak-signal additive noise while strong
traces can retain multiplicative jitter. Independent complex acquisitions
are averaged; neighboring frequency samples are not smoothed. The stochastic
distribution and independence of channels/frequencies are original choices.
The SPEC and TYPICAL selectors choose conditional RMS anchors; neither makes
an individual trace a certified measurement.

For tracking drift, the datasheet's typical temperature-stability magnitudes
in 300 kHz–6 GHz are 0.01 dB/°C for transmission, 0.02 dB/°C for reflection
and 0.2°/°C for both phase families. A fixed virtual unit chooses signed uniform
slopes within these magnitudes, then uses the original linear shape:

```text
K(T) = K(23 °C) * 10^(magnitude_slope (T−23)/20)
       * exp(j pi/180 phase_slope (T−23))
```

The same unit seed gives the same slopes across sweeps and temperatures.
Only tracking coefficients change; no unspecified temperature coefficients
are invented for directivity/mismatch D/Q or the DUT. The shape and unit
distribution are assumptions, not measured factory distributions. Warm-up
is a condition flag only, with no invented warm-up transient. No VNA phase
noise, source-frequency error or aging model is added in this slice.

Browser SPEC acquisition uses a separate uint32 LCG with
`state=1664525*state+1013904223`, `U=(state+0.5)/2^32`, followed by Box–Muller.
At each frequency it processes S11/S21/S12/S22 in order: one Gaussian pair
for magnitude/phase, then another for additive real/imaginary noise. Unit
slopes use a separate LCG seed and two uniform draws per trace. Legacy
sessions keep the previous noise model; new setups can select SPEC, and ideal
receiver mode bypasses all these effects. Environment controls are project
controls outside the instrument chassis, not invented Keysight hardkeys.

`E5063aEnvironment` in `instruments/e5063a_receiver.py` validates the profile,
5–40 °C, warm-up 0–240 minutes and uint32 unit seed; defaults are TYPICAL,
23 °C, 90 minutes and seed 1. Python helpers expose RMS components, tracking
factors and a noisy complex observation. `capture_receiver` provides an
isolated receiver/thermal notebook experiment after an ideal E5063A sweep,
with optional **ideal tracking-only** reference correction. It does not
duplicate the browser's eight-term calibration. Its averaging is actual
independent complex acquisitions; output remains disabled.

Six generated helper fixtures compare Python and browser floor/noise,
conditional profiles, random observations and unit tracking. Independent
tests check statistical RMS, source scaling, IFBW and averaging, preserved
ideal behavior, thermal residuals and condition flags. A matching-temperature
synthetic calibration removes this model's tracking drift; averaging alone
does not. No result demonstrates actual Keysight calibration accuracy.

The virtual calibration follows **Cal → Calibrate → 2-Port Cal**:
Reflection captures Open, Short and Load on each port; Transmission captures
the Thru connection; **Done** calculates and enables correction. Actual ENA
full two-port calibration uses twelve error terms and offers an optional
isolation measurement. The lab's seven standard captures fit the following
smaller, project-authored model:

```text
M = D + K ∘ [S (I − Q S)^−1]
D = diag(d1, d2)
Q = diag(q1, q2)
```

Here `M` is the synthetic observed matrix. `D` contains reflection offsets,
`Q` contains mismatch terms and `K` contains complex elementwise tracking
gains; `∘` is elementwise multiplication. Coupling through the matrix inverse
means that correcting S11 without considering the two-port network is
insufficient for this model.

Ideal Open/Short/Load captures solve each port's offset, tracking and
mismatch; an ideal Thru determines cross-port tracking. Correction forms
`T=(M−D) ⊘ K` and recovers `S=(I+TQ)^−1 T`, where `⊘` is elementwise
division. A singular or ill-conditioned fit must report failure. Verification
must recover an independent coupled network, not merely refit the standards.

This is **simplified synthetic SOLT**, not Keysight's twelve-term algorithm.
Cross-port leakage, independent switch terms, real-kit parasitics and
connector repeatability are omitted. SPEC mode adds only the bounded tracking
temperature drift described above. The fitted coefficients and
corrected accuracy are synthetic. The operation manual supports the workflow,
not these invented coefficients or topology.

Source: [E5063A full two-port calibration](https://helpfiles.keysight.com/csg/e5063a/measurement/calibration/basic_calibrations/full_2_port_calibration.htm).

The ENA calibration indicators have specific meanings:

| Indicator | Documented meaning |
|---|---|
| Cor | Correction enabled; blue for all traces, gray for some |
| C? | Interpolated coefficients, or changed IFBW, power, power range, sweep time/delay or sweep type |
| C! | Extrapolated coefficients |
| Off | Correction disabled |
| --- | Correction enabled but no calibration data |
| F2 on a trace | Full two-port or two-port TRL correction |

Use these labels only for operations the simulator actually performs, and
retain an explicit simplified-calibration label. A changed frequency grid
does not mean the physical analyzer discards its calibration. Preset does
clear calibration coefficients. More realistic kits, switch terms,
interpolation validation and measured receiver comparisons remain future
work.

SPEC calibration records its model, unit seed and temperature. A changed
temperature keeps correction available but marks changed conditions; model
or unit mismatch must not silently apply that calibration. The less-than-1 °C
condition is displayed separately from a claim of real calibration validity.

Source: [checking calibration status](https://helpfiles.keysight.com/csg/e5063a/measurement/calibration/overview/checking_calibration_status.htm).

An amplifier can overdrive a VNA receiver even at a legal source setting.
At −20 dBm, the ideal +26 dB profile B reaches +6 dBm at 2 GHz, the specified
maximum receiver input used in the datasheet's input range. That leaves no
headroom. An overrange indication must not be presented as amplifier
compression or precise S-parameter data. Real active-device work may need
attenuation and a calibration plan accounting for that fixture; those
choices require the actual device and setup.

## Instrument operation and offline control

The active trace determines which measurement, format, scale and marker a
control changes. Start/Stop, power, IFBW and averaging belong to the channel.
The teaching layout assigns S11, S21, S12 and S22 explicitly; this arrangement
is a lab preset rather than the instrument's default trace assignment.
Smith R+jX is `SMIT`, logarithmic magnitude is `MLOG`, and phase is `PHAS`.
The linked marker frequency keeps the four teaching views comparable.
For `CALC1:MARK1:Y?`, the real ENA returns formatted primary and secondary
values: `SMIT` gives resistance/reactance in ohms; `MLOG` gives dB/0,
`PHAS` gives degrees/0, and `MLIN` gives magnitude/0.

Sources: [channels and traces](https://helpfiles.keysight.com/csg/e5063a/measurement/setting_measurement_conditions/setting_channels_and_traces.htm),
[trace definition](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_par_def.htm),
[formats](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_form.htm),
[marker response](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_mark_y.htm).

| Operation | Behavior to preserve |
|---|---|
| Continuous + Internal | Repeat acquisitions |
| Continuous + Manual or Bus | Remain armed; each selected trigger starts an acquisition |
| Hold | Stop initiating further measurements and retain the completed record |
| Single | From an idle channel with continuous off, initiate one acquisition; completion returns to idle/Hold |
| Trigger command | Require the trigger-wait state; an unarmed command reports an error |

In E5063A, `TRIG:SING` is documented as an immediate trigger independent of
trigger-mode selection, but it still requires a waiting trigger system.
Do not import another vendor's additional Bus-only restriction. A Bus-source
example avoids ambiguity. `*TRG` instead requires the Bus source.
The global average-trigger command is `TRIG:AVER`, enabled only after sweep
averaging is on; it is distinct from the per-channel averaging factor.
`INIT` must reject a channel already initiated or
with continuous initiation on. `*RST` and front-panel Preset are not identical:
`SYST:PRES` enables continuous initiation on channel 1, unlike `*RST`.

Sources: [trigger system](https://helpfiles.keysight.com/csg/e5063a/programming/remote_control/making_measurement/trigger_system.htm),
[INIT](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/init/init.htm),
[TRIG:SING](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/trigger/trig_sing.htm),
[*TRG](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/ieee/trg.htm),
[average trigger](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/trigger/trig_aver.htm),
[system preset](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/system/syst_pres.htm).

The offline console exercises a bounded selection of ENA commands. It does
not connect VISA, USB, LAN or a real instrument. Unsupported commands need an
error rather than a successful-looking no-op. This sequence configures a
single Bus-triggered acquisition; averaging is explicitly disabled:

```text
INIT1:CONT OFF
TRIG:SOUR BUS
SENS1:FREQ:STAR 1E9
SENS1:FREQ:STOP 3E9
SENS1:SWE:POIN 201
SENS1:BAND 1000
SOUR1:POW -20
SENS1:AVER OFF
CALC1:PAR2:DEF S21
CALC1:PAR2:SEL
CALC1:FORM MLOG
CALC1:MARK1 ON
CALC1:MARK1:X 2E9
INIT1
TRIG:SING
*OPC?
CALC1:DATA:SDAT?
INIT1:CONT OFF
```

The console's implemented-command list defines this simulator's supported
subset. Commands, markers, controls and exported data must refer to the same
completed acquisition. `SDAT?` supplies two complex components per frequency
point according to the manual's internal-data description. One sentence in
the separate command topic describes zero imaginary values outside circular
formats, conflicting with that corrected-data definition; the simulator
uses the explicit **corrected array = complex Re/Im** definition. Formatted
data and the Smith R/X display are separate.

Sources: [trace selection](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_par_sel.htm),
[marker frequency](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_mark_x.htm),
[internal data arrays](https://helpfiles.keysight.com/csg/e5063a/programming/remote_control/reading-writing_measurement_data/internal_data_processing.htm),
[SDAT command](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_data_sdat.htm).

## Beginner walkthrough

1. Load amplifier A and follow the diagram: Port 1 → amplifier input;
   amplifier output → Port 2. Set Start 1 GHz, Stop 3 GHz, 201 points,
   source −20 dBm and IFBW 1 kHz.
2. Open Cal and the two-port calibration workflow. Measure Open, Short and
   Load on each port and the Thru. Finish with Done, then reconnect the
   virtual amplifier.
3. Choose Internal trigger and Single. Wait for Hold. Select S21 and inspect
   gain; select S11 and inspect the Smith chart. Set the marker to 2 GHz.
4. Compare with A's analytical values above. Receiver noise prevents exact
   equality to noiseless results. Compare correction on/off to see the
   effect of the synthetic measurement setup.
5. Narrow IF bandwidth or enable averaging and acquire several sweeps.
   Observe trace variation, averaging count and the estimated time. Do not
   interpret that time as measured hardware throughput.
6. Store A in trace memory and compare B with the same settings. B has
   greater ideal gain and poorer input matching; the two examples do not
   imply that gain causes mismatch. Observe receiver-level/overrange status
   before trusting the comparison.
7. Try the command sequence and export the record if needed. Finish in
   Hold and disable virtual output. Exported files remain simulation data.

## Connectable 3D bench

The **3D Bench** uses an independent ideal connection graph alongside the
detailed E5063A panel. The VNA on the bench retains the exact **Keysight E5063A
ENA Option 265** reference; the SG is a **Generic CW signal generator** and
the SA is **RIGOL RSA3030N + RSA3000-PA**, in GPSA mode. The
catalog also contains original amplifier A/B, an ideal matched 10 dB
attenuator and a 50 Ω load. The bench accepts up to twelve devices, with at
most one VNA, one SG and one SA; amplifiers, attenuators and loads can repeat. Its
measurements follow the actual port connections, not the visual proximity of
boxes. Unconnected instruments do not become connected by moving them closer.

The detailed panel keeps its own controls, synthetic receiver noise,
calibration and acquisitions. A bench chain is not silently inserted into
that panel's DUT or calibration state. Bench S-parameters and the CW power
delivered to SA RF input are ideal chain calculations. The separate RSA3030N
receiver adds RBW, noise, VBW and detector behavior after that chain; the SA
panel and its 3D screen share the same capture. The [RSA3030N contract](RSA3030N.md)
defines those synthetic receiver assumptions. README records implementation
and verification state; this section defines the chain calculation.

All ports use real `Z0 = 50 Ω`. A cable is an ideal matched, lossless,
**zero-delay** connection; its drawn length and bend add no electrical phase
or loss. A load has `Γ = 0`. The attenuator has `S11 = S22 = 0` and
`S21 = S12 = 10^(−10/20)` with zero phase. This is a project assumption, not a
particular attenuator's measured response. [Matched attenuator reference](https://scikit-rf.readthedocs.io/en/latest/_modules/skrf/media/media.html#Media.attenuator)

For two networks A then B, join A port 2 to B port 1 and solve the internal
power waves. With `D = 1 − A22 B11`, the original cascade calculation is:

```text
C11 = A11 + A12 B11 A21 / D
C21 = B21 A21 / D
C12 = A12 B12 / D
C22 = B22 + B21 A22 B12 / D
```

Every quantity is complex. Repeated internal reflections remain in `D`;
adding dB gains alone would lose that behavior. Singular or unsupported
connections must report an invalid measurement rather than fabricate a finite
result. Reversing a two-port swaps `S11 ↔ S22` and `S21 ↔ S12`; a reversed
amplifier therefore presents its reverse isolation in the forward path.
The calculation is confined to simple supported serial paths, not a general
multiport or nonlinear circuit solver. Amplifier data remains valid only from
1 to 3 GHz. [Connection reference](https://scikit-rf.readthedocs.io/en/latest/tutorials/Connecting_Networks.html),
[port reversal](https://scikit-rf.readthedocs.io/en/latest/api/generated/skrf.network.Network.flip.html)

The CW source starts at **2 GHz, −30 dBm, output OFF**. This generic source
setting is independent of the E5063A's legal −20 dBm VNA lesson setting. For a
matched source and matched SA, use available source power and the complete
chain's transmission: `P_SA,dBm = P_SG,dBm + 20 log10(|S21_chain|)`. This is
power at the analyzer input, not necessarily the power accepted at the
amplifier input. At 2 GHz, source → amplifier A → SA gives −10 dBm; adding the
ideal 10 dB attenuator gives −20 dBm. Reversing A gives −70 dBm before adding
attenuation. Source OFF, a broken path or an invalid connection has no valid
CW tone. A new SA capture with source OFF can still show modeled receiver
noise; Hold retains its previous capture until the next acquisition. The
original version 4 schematic SA view has been replaced by the shared
RSA3030N capture with the bounded receiver model described above. Compression,
harmonics, measured noise figure and actual instrument dynamic range remain
outside that model.
[Signal-chain reference locations](https://helpfiles.keysight.com/csg/n7614/Content/RT/RT_PA.htm)

Beginner exercise:

1. Place the VNA and amplifier A. Connect VNA Port 1 to amplifier IN and
   amplifier OUT to VNA Port 2. Inspect all four S parameters, the Smith
   readout and the S21 sweep at the same 2 GHz point: ideal gain is 20 dB.
2. Reverse the amplifier connections and predict the change before reading
   the result: forward transmission now uses the original S12, −40 dB at
   2 GHz. Reversing its 3D appearance alone does not exchange its ports.
3. Use the direct SG → amplifier → SA preset, or make an SG OUT → amplifier
   IN → amplifier OUT → SA IN path. The preset's attenuator is initially
   unconnected.
   Set the generic source to 2 GHz and −30 dBm, then enable output. Expect
   ideal −10 dBm at the SA input and capture with Single/Peak. Add the matched
   attenuator between amplifier and SA, predict −20 dBm, and capture again
   to confirm the 10 dB drop; noise and detector behavior affect displayed data.
4. Disable source output and acquire again: the tone disappears while receiver
   noise remains. Explain why the
   SA power result alone does not reveal the amplifier's S11 or S22. Finish
   with source output OFF.

Three.js **0.186.0 / r186** supplies rendering only, with its MIT license
retained. Devices, cables and mini screen illustrations use original
schematic geometry; they are not vendor CAD or manual assets. 3D animation
does not change numerical measurement results. [Upstream license](https://raw.githubusercontent.com/mrdoob/three.js/r186/LICENSE)

## Exports and verification boundary

Touchstone export uses the limited v1 form `# Hz S RI R 50`, in the order
S11 S21 S12 S22, with synthetic provenance. Session JSON is a project-owned
local format, not a Keysight state file or cloud database. A session restores
validated instrument/experiment settings and any explicitly stored comparison
data in Hold; it must not silently claim that newly generated noisy data is
the original acquisition. [Touchstone specification](https://ibis.org/touchstone_ver2.1/)

The baseline verification covers an independent scattering fixture, the
analytical marker, generated A/B model data, RI export, invalid settings and
output cleanup. The ENA extension additionally needs boundary, interpolation,
trigger-state, control/command agreement, noise/averaging and coupled
calibration recovery checks. This document does not assert that the new
checks or a deployment have passed; consult the README for verified state.

The existing [offline tutorial](../../tutorials/vna/01_VNA_Amplifier.ipynb)
retains the official Python model as the reproducible small-signal reference.
It explicitly selects the E5063A profile and legal −20 dBm teaching setting;
the generic dataset generator's legacy −30 dBm setting remains separate.

## Private hosting decision

Generated buildless assets retain Python as the single amplifier source.
The hosted slice requires neither a Python server nor raw instrument TCP.
`site/dist` is regenerated output, not another canonical project. Only the
deployable slice and license records belong in the Sites source repository;
the existing MSO work and unrelated local changes remain in this project.
Rebuild and verify after changing model or UI sources.

The connected browser bench now has opt-in fundamental gain compression and input validity limits. See [model limits](../MODEL_LIMITS.md#amplifier-fundamental-gain-compression). Earlier small-signal equations and Python datasets remain the linear reference; they are not a nonlinear hardware model.
