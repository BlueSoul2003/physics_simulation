# References

Original reference baseline: 2026-08-13. Hardware-free research sources below
were checked on 2026-10-11; this does not reverify every older vendor link.

This file records public links and how they relate to Virtual RF Lab. Vendor
PDFs and controlled material are stored outside this Git repository.

## Software ecosystem

| Reference | Role in the ecosystem | Project decision |
|---|---|---|
| [IVI Foundation specifications](https://www.ivifoundation.org/specifications/default.html) | Official download point for SCPI-99 and VISA specifications | Treat SCPI as a standardized command language; still verify every model against its official programming manual |
| [SCPI-99](https://previous.ivifoundation.org/docs/scpi-99.pdf) | Published hierarchical syntax, common-command, and error-queue baseline | Reference for the small original Generic MSO profile; not evidence of full SCPI or vendor compatibility |
| [PyVISA resource API](https://pyvisa.readthedocs.io/en/1.16.0/api/resources.html) | Python resource operations such as write, query, and ASCII/binary transfer | Client layer for the localhost simulator; future real adapters keep raw model commands below capability APIs |
| [PyVISA-py](https://pyvisa.readthedocs.io/projects/pyvisa-py/en/stable/) | Pure-Python VISA backend with TCPIP socket resource support | Checkpoint 3 client path to the loopback-only Generic SCPI endpoint |
| [PyVISA-sim](https://pyvisa.readthedocs.io/projects/pyvisa-sim/en/stable/) | Simulated PyVISA backend | Use for model-specific transport dialogues when useful, not as the RF physics model |
| [Tektronix oscilloscope performance primer](https://www.tek.com/en/documents/primer/evaluating-oscilloscopes) | Public explanation of sample rate, record length, aliasing, and trigger purpose | Generic time-domain concept reference only; do not copy its expression or graphics |
| [Tektronix oscilloscope systems primer](https://www.tek.com/en/documents/primer/oscilloscope-systems-and-controls) | Public explanation of vertical, horizontal, and trigger systems | Generic edge-trigger concept reference only; project implementation and UI remain original |
| [Tektronix oscilloscope basics](https://www.tek.com/en/documents/primer/oscilloscope-basics) | Public definitions of frequency, peak-to-peak, mean, and RMS measurements | Generic measurement meaning only; project crossing estimator is original and explicitly simplified |
| [Tektronix 2 Series MSO Quick Start](https://www.tek.com/en/manual/oscilloscope/2-series-mso-quick-start-2-series-mso-portable-oscilloscope) | Public Run/Stop/Single behaviour, including retention of the last completed waveform | Behaviour reference only; no product UI, command set, prose, or code is copied |
| [Python `csv` module](https://docs.python.org/3/library/csv.html) | Standard-library tabular CSV writer | Used for dependency-free waveform export with project-owned metadata rows |
| [QCoDeS](https://microsoft.github.io/Qcodes/) | Instruments, parameters, validation, measurement, and data acquisition | Learn its interfaces and safety validation patterns |
| [QCoDeS contributed drivers](https://qcodes.github.io/Qcodes_contrib_drivers/) | Community drivers, examples, and tests | Search before creating a model-specific driver |
| [PyMeasure](https://pymeasure.readthedocs.io/) | Instruments, procedures, live plotting, and GUIs | Study before adding orchestration or UI layers |
| [Qibolab](https://qibo.science/qibolab/stable/) | Quantum hardware platforms and pulse experiments | Long-term quantum abstraction reference |
| [QICK](https://docs.qick.dev/latest/) | Open RFSoC/FPGA qubit control and readout | Long-term FPGA reference, not a current dependency |
| [spectrometry_public](https://github.com/ec175/spectrometry_public) | Independent engines, examples, frames, and catalogues | Architecture inspiration only until reuse permission is clear |

SCPI and VISA solve different layers. SCPI defines command syntax and common
instrument behaviour; VISA/PyVISA carries messages to a resource and returns
responses. PyVISA therefore does not decide which model-specific command is
correct. A real adapter must map a stable project capability to commands
confirmed in the exact instrument's official programming manual.

PyVISA-sim can exercise the same resource-level `write()` and `query()` flow
without hardware. Its definition files describe command dialogues, properties,
ranges, error responses, and simulated resources. That is useful for adapter
tests, but it does not replace Virtual RF Lab's frequency-domain physics model,
nor does it prove compatibility with a real instrument.

`spectrometry_public` did not expose a standard OSI license file at the
repository root when checked. Do not copy or adapt its code without confirming
permission; learn from its separation of primitives, engines, compositions,
renderers, example frames, and generated catalogues.

## Public datasheet comparison links

- [Tektronix 5 Series B MSO](https://www.tek.com/en/datasheet/5-series-b-mso-mixed-signal-oscilloscope-datasheet), literature `48W-73851-10`.
- [Tektronix 6 Series B MSO](https://www.tek.com/en/datasheet/6series-b-mso-mixed-signal-oscilloscope-datasheet), literature `48W-61716-15`.
- [Tektronix 7 Series DPO](https://www.tek.com/en/products/oscilloscopes/7-series-dpo), local comparison copy literature `55W-74139-5`.

These are comparison references, not confirmed laboratory inventory and not
authorization to connect to or control an instrument.

## Tektronix MSO control references

| Reference | What it establishes | Project use |
|---|---|---|
| [4, 5, 6 Series MSO Programmer Manual](https://www.tek.com/en/manual/oscilloscope/4-5-6-series-mso-programmer-manual-5-series-mso-low-profile) | Official remote-command reference; the current English page lists part `077189804`, firmware 2.14+, and 5 Series B models | Restricted gate only: the current-product download agreement licenses owners for internal/personal use; this project has no qualifying ownership or permission and does not use the manual to implement an exact adapter |
| [Tektronix Programmatic Control Examples](https://github.com/tektronix/Programmatic-Control-Examples/tree/master/Examples/Oscilloscopes/TekSeriesScopes_HighSpeedDigitizers) | Vendor-maintained learning examples for 4/5/6 Series scopes, including basic control and waveform fetching | Workflow comparison only. Its Sample Source Code License limits reuse to use in or with Tektronix products, so its code is not copied or adapted into the generic simulator |
| [TekSeriesScope IVI-COM driver](https://www.tek.com/en/support/software/driver/2-4-5-6-and-4b-5b-6b-series-mso-5-and-6-series-low-profile-digitizers-ivicom-driver-v190) | Tektronix IVI Scope class-compliant driver covering MSO54B, MSO56B, and MSO58B | Study the standardized oscilloscope capability boundary before inventing a public API |
| [Automating Double Pulse Tests with Python](https://www.tek.com/tw/documents/application-note/automating-double-pulse-tests-with-python) | Official example of 5 Series B automation using SCPI, PyVISA, PyVISA-py, waveform/result transfer, and an identified firmware version | Evidence for the intended Python control stack and for recording firmware-dependent behaviour |

The local datasheet copies remain outside this public repository. The latest
programmer manual is neither downloaded nor bundled. The current-product
agreement grants download and reproduction rights to instrument owners for
internal or personal use; the project owner has confirmed that this condition
is not met. Exact MSO54B compatibility therefore remains permission- and
hardware-gated. The public implementation uses the IVI Foundation's published
SCPI material and original project behaviour instead.

## Record required for a model source

- manufacturer and exact model or family;
- document title, literature number, revision, and date;
- official URL and relevant section or page;
- model behaviour or test supported by the source;
- public/private/restricted status;
- license or written permission for the intended use;
- every simplifying assumption made by the simulator.

## Hardware-free research sources

Checked: 2026-10-11. The following are first-party documentation, standards,
vendor engineering explanations, or the authors' own project documentation.
Each URL was opened, rather than retained from a search snippet. Live HTML
pages generally have no fixed document revision; before implementing a feature,
record the selected package version or dated source and the actual equation or
section used. Displayed development-documentation versions are not recommended
dependency pins.

These records support the [implemented model boundaries](MODEL_LIMITS.md).
They provide information for the first VNA amplifier experiment, RBW and later model
selection; they are not an exhaustive library for every RF instrument.
Only original summaries, metadata, and links are retained. Public reading access
does not establish permission to redistribute a document, copy sample code, or
claim vendor compatibility. Third-party code reuse requires its own license
review. No vendor PDF or private measurement dataset was downloaded or copied.

### Instrument control and established frameworks

| ID and official source | Relevant section | What it supports | Use in this project |
|---|---|---|---|
| R01 [IVI Foundation Specification Downloads](https://www.ivifoundation.org/specifications/default.html) | SCPI, VISA and IVI class specifications | Published control-language and interface baselines | Existing Generic SCPI remains a small original subset; no full-compliance claim |
| R02 [PyVISA](https://pyvisa.readthedocs.io/en/stable/) | General overview, Resources and backend architecture | Resource client and message API | Retain existing localhost client; not an RF physics engine |
| R03 [PyVISA-sim](https://pyvisa.readthedocs.io/projects/pyvisa-sim/en/stable/) | Introduction, Building your own simulated instruments | Hardware-free resource/dialogue testing | Evaluate for fixed adapter conversations; not a physical waveform simulator |
| R04 [QCoDeS](https://microsoft.github.io/Qcodes/) | Parameters, Station, DataSet and driver examples | Existing experiment/instrument architecture | Search before adding generic validation or orchestration |
| R05 [QCoDeS contributed drivers](https://qcodes.github.io/Qcodes_contrib_drivers/) | Driver catalogue and examples | Existing community driver landscape | Future driver lookup, without enabling hardware access |
| R06 [PyMeasure](https://pymeasure.readthedocs.io/en/latest/) | Instruments, procedures and experiment execution | Established control/measurement framework | Evaluate only when a concrete procedure needs it |
| R07 [Qibolab](https://qibo.science/qibolab/stable/) | Platforms and pulse execution | Quantum-control abstractions | Long-term study; no current dependency or hardware execution |
| R08 [QICK](https://docs.qick.dev/latest/) | Overview and control documentation | RFSoC/FPGA control ecosystem | Long-term study; does not replace RF modelling |

### Measurement physics and numerical reference methods

| ID and official source | Relevant section or document | Behaviour supported | Important scope limit |
|---|---|---|---|
| R09 [Keysight Noise Measurements](https://helpfiles.keysight.com/csg/89600B/Webhelp/Subsystems/powerspectrum/content/ps_noisemeasurements.htm) | Average Detector, VBW-to-RBW Ratio, Power Vs. Log Scale | Linear-power averaging, detector effects and VBW smoothing | Product-help explanation; do not copy its implementation or assume all analyzers use the same smoothing |
| R10 [Keysight Spectrum Analyzer help](https://helpfiles.keysight.com/csg/pxivna/Applications/Spectrum_Analyzer.htm) | Processing Resolution Bandwidth, Detector Type, Specificities versus legacy Spectrum Analyzer setups | RBW versus resolution/noise/sweep; mapping internal bins to display buckets | This is spectrum analysis on VNA hardware; its precise timing and settings are not universal swept-analyzer specifications |
| R11 [Tektronix Evaluating Oscilloscopes](https://www.tek.com/en/documents/primer/evaluating-oscilloscopes) | Bandwidth, sample rate, record length and performance | Scope acquisition concepts and separation of relevant limits | Generic concept/reference only; no exact 5 Series B frontend, UI or command reproduction |
| R12 [SciPy Welch API](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.welch.html) | scaling, return_onesided, Notes and examples | PSD versus power spectrum; window ENBW normalization; averaging | Reference calculations need an explicit installed version, voltage convention and impedance |
| R13 [SciPy Signal Processing](https://docs.scipy.org/doc/scipy/tutorial/signal.html#spectral-analysis) | Spectral Analysis | Windows, leakage, normalization and finite-record effects | Zero padding is not an independent increase in physical resolving power |
| R14 [scikit-rf Networks](https://scikit-rf.readthedocs.io/en/latest/tutorials/Networks.html) | Creating Networks, Basic Properties, Plotting and network operations | Complex S parameters, Z0, Touchstone and connected linear networks | No nonlinear PA behaviour inferred from ordinary small-signal S data |
| R15 [scikit-rf Calibration](https://scikit-rf.readthedocs.io/en/latest/tutorials/Calibration.html) | Calibration workflow and one-port example | Ideal/observed standards and correction workflow | Synthetic calibration is an educational model; standards and error assumptions must be explicit |
| R16 [openEMS Microstrip Notch Filter](https://docs.openems.de/en/latest/python/openEMS/Tutorials/MSL_NotchFilter.html) | Geometry, mesh, excitation, ports and post-processing; documentation 0.37.0 at lookup | Full-wave microstrip example and S-parameter output | Independent benchmark needs mesh/time convergence, substrate/port definitions and original geometry; not a fast browser instrument |
| R17 [ADI AN-1067](https://www.analog.com/en/resources/app-notes/an-1067.html) | Definitions, Power Spectral Density and phase-noise/jitter examples | Phase modulation, sidebands, clock jitter and spectral interpretation | Record one/two-sided conventions and integration bounds; do not claim a universal oscillator noise mask |
| R18 [ADI IP3 and Intermodulation Guide](https://www.analog.com/en/resources/technical-articles/ip3-and-intermodulation-guide.html) | Intermodulation, intercept and compression discussions | Two-tone IM products and linearity concepts | Cubic teaching models need an amplitude validity range; no device-specific compression curve implied |
| R19 [ADI AN-1039](https://www.analog.com/en/resources/app-notes/an-1039.html) | Correcting Imperfections in IQ Modulators to Improve RF Signal Fidelity | IQ gain/phase imbalance, unwanted sideband and carrier leakage | Use original parameterized models, not vendor sample assets or copied correction code |
| R20 [ADI Understanding ADC Noise](https://www.analog.com/en/resources/technical-articles/understanding-adc-noise-for-small-and-large-signal-inputs-for-receiver-applications.html) | Determining the Effective Noise Figure, Steps 1–5, Notes; published 2003-03-26 | 290 K thermal noise, bandwidth normalization, receiver noise cascade and input-level dependence | The old component example is not a current product target; use physical relationships and state matched-load/flat-noise assumptions |
| R21 [IBIS Touchstone Version 2.1](https://ibis.org/touchstone_ver2.1/) | Official specification index; ratified 2024-01-26 | Authoritative file-format reference | Existing neighbouring teaching reader supports only a limited v1 subset; do not claim v2.1 support without implementation/tests |

### Offline solvers and browser runtime candidates

| ID and official source | Relevant section | Role | Current decision |
|---|---|---|---|
| R22 [Qucs-S Choosing a Simulation Backend](https://qucs-s-help.readthedocs.io/en/latest/overview/choosing-a-sim-backend.html) | Backend comparison, ngspice and QucsatorRF | Select circuit/RF solver by supported analysis | Candidate only; not installed or adopted by this research |
| R23 [ngspice Resources](https://ngspice.sourceforge.io/resources.html) | Schematic entry, simulation environments and Python interfaces | Circuit/transient reference ecosystem | Use standalone comparisons before any integration |
| R24 [Pyodide Using Pyodide](https://pyodide.org/en/stable/usage/index.html) | Python in the browser, loading packages and Web Workers | Assess browser-side Python reuse | Performance/package/worker compatibility unverified; localhost VISA/TCP is not a browser feature |

The GNU Radio Dynamic Channel Model was found in official search results but
its page returned a retrieval error. It is not counted among the opened sources
and is not used to justify a selected implementation. Communication-channel
modelling can be investigated later when that slice begins.

### VNA amplifier and Smith chart sources

Checked on 2026-10-11 after Greg selected a generic 50-ohm, 1–3 GHz teaching
amplifier for the first experiment. These four additional pages were opened;
the initial hardware-free research baseline contains records R01–R28. The
E5063A-specific additions below extend that baseline.

| ID and official source | Relevant section | Behaviour supported | Scope limit |
|---|---|---|---|
| R25 [Keysight Measurement Parameters](https://helpfiles.keysight.com/csg/e5055a/S1_Settings/Measurement_Parameters.htm) | S-Parameters, Common Measurements, Ratioed Measurements and receiver notation | Source/receiver direction, reflection/transmission, complex wave ratios | Functional measurement concepts only; no vendor command implementation |
| R26 [Keysight Complex Impedance](https://helpfiles.keysight.com/csg/m9485a/tutorials/comp_imped.htm) | What Is Complex Impedance, Accuracy Considerations and marker workflow | S11/S22 Smith chart, impedance mapping and opposite-port termination | Exact impedance interpretation requires the stated reference impedance and termination; one-port calibration is not full two-port correction |
| R27 [Mini-Circuits amplifier S-parameter modelling](https://blog.minicircuits.com/using-s-parameter-files-to-model-small-and-large-signal-amplifier-performance-in-ads/) | Small-signal S-file use and additional amplifier behavioural models | Distinguish small-signal network data from power-dependent behaviour | No downloaded dataset, copied ADS model or redistribution permission; generic first model remains original |
| R28 [Keysight FieldFox NA Mode](https://helpfiles.keysight.com/csg/B_Series_FieldFox_WebHelp/Chapter_5_NA_%28Network_Analyzer%29_Mode.htm) | Measurement formats, Smith and marker readouts | Smith is chiefly a reflection display; transmission magnitude/phase has different interpretation | UI/commands and device-specific capabilities are not copied |

### Keysight E5063A-265 instrument profile and ENA operation

Checked: 2026-10-11. Greg requested a current-sale Keysight or Rigol model
that can prepare him for later hands-on use. The selected profile is the
**Keysight E5063A ENA, option 265**, a two-port 100 kHz–6.5 GHz, 50 Ω
benchtop VNA. The official product page currently offers configuration and
quotation; the official option table lists 265. Availability and a specific
future purchase still depend on the supplier's actual quotation.

The decision, beginner procedure and numerical assumptions are kept in the
existing [VNA amplifier concept](concepts/VNA_AMPLIFIER.md). The hardware
source is **5991-3615EN**, published **2019-08-26**, 24 pages. The live
E5063A online help provides the operation and command reference; its
[home page](https://helpfiles.keysight.com/csg/e5063a/home.htm) identifies
firmware **A.07.0x**, Help Edition **3.03**, dated **2023-04-12**.
No physical unit or installed firmware was tested. Datasheet throughput
examples explicitly name A.04.0x and their own conditions; they are not a
claim of browser timing accuracy or current firmware compatibility.

Only public source metadata, functional summaries and links are retained.
No vendor PDF, software, source code, logo or manual illustration is bundled.
The front-panel-inspired learning interface and reduced numerical model
are project work; public documentation does not imply vendor endorsement.

| ID and official source | Document / section | Supported profile behavior | Scope or condition |
|---|---|---|---|
| R29 [E5063A product](https://www.keysight.com/us/en/product/E5063A/e5063a-ena-vector-network-analyzer.html) and [options](https://helpfiles.keysight.com/csg/e5063a/product_information/options.htm) | Current product and option 265 | Real currently offered model, two ports, 100 kHz–6.5 GHz, 50 Ω | Browser lesson uses 1–3 GHz; this is not a purchase or availability guarantee |
| R30 [E5063A data sheet](https://www.keysight.com/content/dam/keysight/en/doc/ungate/data-sheets/5991-3615.pdf) | 5991-3615EN, 2019-08-26; conditions pp. 3–4, source p. 12, receiver pp. 13–15, general p. 18 | Two N-female ports; 1 Hz frequency resolution; 2–10,001 points; 10 Hz–300 kHz IFBW; source −20 to 0 dBm in the 1–3 GHz teaching band; maximum receiver input +6 dBm | Receiver floor −127 dBm at 1 Hz reference is specified, not typical; trace RMS uses 0 dBm/70 kHz conditions; temperature-stability values are typical. Noise decomposition, IFBW plateau and seeded linear tracking drift are original assumptions. Accuracy requires stated conditions. The +26 dBm damage level is not an acceptable operating level. No real DUT is connected |
| R31 [Front panel](https://helpfiles.keysight.com/csg/e5063a/quick_start/overview/front_panel.htm) | Touch display, rotary/numeric entry, response/stimulus keys | Meas, Format, Scale, Display, Avg, Cal, Start/Stop/Center/Span, Sweep Setup, Trigger, Marker and Save/Recall workflows | E5063A has a real benchtop front panel; only functional workflows and original visual design are reproduced |
| R32 [IF bandwidth command](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/sense/sens_band.htm) and [dynamic range](https://helpfiles.keysight.com/csg/e5063a/measurement/optimizing_measurements/expanding_the_dynamic_range.htm) | SENS:BAND; preset 70 kHz | Explicit legal list spans 10 Hz–300 kHz with 1, 1.5, 2, 3, 4, 5, 7 sequence; narrower IFBW reduces noise and increases measurement time | Simulator absolute noise and timing formulas are educational assumptions, not measured ENA performance |
| R33 [Averaging factor](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/sense/sens_aver_coun.htm), [state](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/sense/sens_aver.htm) and [average trigger](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/trigger/trig_aver.htm) | SENS:AVER:COUN; SENS:AVER; TRIG:AVER | Factor 1–999, preset 16; averaging and average trigger preset OFF; averaging must be ON before average trigger is enabled | Average-trigger command is global TRIG:AVER, not SENS:AVER:TRIG; any numerical averaging approximation must remain identified |
| R34 [Trigger system](https://helpfiles.keysight.com/csg/e5063a/programming/remote_control/making_measurement/trigger_system.htm), [INIT](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/init/init.htm), [INIT:CONT](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/init/init_cont.htm), [TRIG:SING](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/trigger/trig_sing.htm) and [*TRG](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/ieee/trg.htm) | Channel Idle/Initiate and system Hold/Waiting/Measurement states | INIT arms an idle noncontinuous channel; TRIG:SING triggers while Waiting regardless of source; *TRG only triggers with Bus source | Continuous internal triggering, Hold and one-shot acquisition need separate state transitions; actual trigger hardware and full multichannel scheduling are excluded |
| R35 [System preset](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/system/syst_pres.htm) and [trigger source](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/trigger/trig_sour.htm) | SYST:PRES versus *RST; INT/EXT/MAN/BUS | SYST:PRES makes channel 1 continuous; *RST leaves continuous OFF. Changing trigger source aborts a sweep | The lab's four-trace amplifier preset is a lesson configuration, not a claim of exact factory preset state |
| R36 [Full two-port calibration](https://helpfiles.keysight.com/csg/e5063a/measurement/calibration/basic_calibrations/full_2_port_calibration.htm) | Cal > Calibrate > 2-Port Cal | Reflection: O/S/L on both ports; Transmission: Port 1–2 Thru; Done computes coefficients and enables correction | Real full two-port calibration corrects twelve terms and offers isolation measurement. Browser's seven-capture reduced synthetic model omits leakage, switch terms and real-kit parasitics |
| R37 [Calibration status](https://helpfiles.keysight.com/csg/e5063a/measurement/calibration/overview/checking_calibration_status.htm) | Cor, C?, C!, Off, --- and trace F2 | Cor is current correction; C? includes interpolation or changed IFBW/power/timing conditions; C! indicates extrapolation; F2 denotes full two-port or TRL method | Status must reflect implemented behavior. Do not show exact correction when grid/conditions changed; a reduced simulator does not earn real F2 metrological accuracy |
| R38 [Channels and traces](https://helpfiles.keysight.com/csg/e5063a/measurement/setting_measurement_conditions/setting_channels_and_traces.htm) | Configuration choices and channel/trace ownership | Stimulus/IFBW/averaging belong to channel; formats and markers belong to trace. Instrument configurations include 12 channels × 4 traces × 10,001 points or 32 × 16 × 1,601 | Simulator scope is one channel, four linked traces, linear sweep; S11/S21/S12/S22 trace assignment is the lab's teaching preset |
| R39 [Format command](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_form.htm) and [internal data processing](https://helpfiles.keysight.com/csg/e5063a/programming/remote_control/reading-writing_measurement_data/internal_data_processing.htm) | CALC:FORM and formatting stages | MLOG dB, PHAS degrees, MLIN magnitude and SMIT resistance/reactance are distinct representations of the same complex S data | Implement only explicitly supported formats. Smith impedance conversion applies to reflection coefficients with the selected reference impedance |
| R40 [Sweep points](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/sense/sens_swe_poin.htm), [source power](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/source/sour_pow.htm) and R30 | SENS:SWE:POIN, SOUR:POW | Points 2–10,001, preset 201; source −20 to 0 dBm at 0.05 dB resolution, command preset −5 dBm | Datasheet source limits are frequency-dependent; the teaching preset uses −20 dBm in 1–3 GHz. Earlier generic −30 dBm remains a separate ideal model, not an E5063A setting |
| R41 [Parameter definition](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_par_def.htm) and [selection](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_par_sel.htm) | CALC:PAR:DEF and CALC:PAR:SEL | Define S11/S21/S12/S22; select the trace affected by later format/marker actions | Reject unsupported channel, trace or parameter requests explicitly; command pages preset a parameter to S11 |
| R42 [Marker stimulus](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_mark_x.htm) and [marker response](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_mark_y.htm) | CALC:MARK:X and CALC:MARK:Y? | Marker frequency and a pair of formatted response values; SMIT gives R,X ohms; MLOG gives dB,0; PHAS degrees,0; MLIN magnitude,0 | The browser's common linked marker is a teaching aid; real per-trace markers and full marker search are broader than the bounded profile |
| R43 [SDAT command](https://helpfiles.keysight.com/csg/e5063a/programming/command_reference/calculate/calc_data_sdat.htm) and [internal data processing](https://helpfiles.keysight.com/csg/e5063a/programming/remote_control/reading-writing_measurement_data/internal_data_processing.htm) | Corrected complex data versus formatted data; SENS:FREQ:DATA? | SDAT is interleaved complex real/imaginary values before display formatting, with 2N elements; stimulus array aligns one-to-one with points | SDAT page contains an inconsistent formatted-data sentence. Follow the explicit processing-stage definition; do not zero imaginary data merely because the display is MLOG. Offline commands only, no VISA/hardware transport |
| R44 [Saving and recalling instrument state](https://helpfiles.keysight.com/csg/e5063a/measurement/outputting_data/saving_and_recalling_instrument_state.htm) and [file operations](https://helpfiles.keysight.com/csg/e5063a/programming/remote_control/saving_and_recalling/saving_and_recalling_file.htm) | State, state/calibration, state/trace and all-data choices; trace export | Distinguish saved settings, calibration coefficients and acquired traces; recalling traces places the real instrument in Manual trigger source | Browser JSON sessions and retained A/B records are project formats, not Keysight .sta files; CSV/Touchstone exports must say simulated |

The original coupled receiver model in the concept document uses
`M = D + K ∘ [S(I − QS)^−1]`, with diagonal reflection offsets `D`, diagonal
mismatch `Q`, and elementwise complex tracking `K`. It is a project-authored
teaching approximation; the manuals justify the measurement workflow, not
these chosen coefficients or this reduced topology. Open/Short/Load and Thru
observations fit its own parameters. Correction tests must use an independent
two-port network and explicitly retain the distinction between a noiseless
synthetic recovery and real metrological accuracy. Leakage, switch terms,
real-kit parasitics and connector repeatability remain outside this model.

### Connectable 3D bench sources

Checked: 2026-10-11. The bench is a separate ideal connection experiment:
it does not inherit the detailed ENA panel's noise or calibration state.
In the published version 4 baseline, only the VNA has the selected E5063A
Option 265 identity; the SG/SA and passive parts are generic teaching models.
The subsequent RSA3030N work selects the SA identity and adds a separate
receiver model using the references below. The SG and passive parts stay generic.
No instrument geometry, vendor image or third-party RF dataset is imported.

| ID and official source | Relevant section | Supported behavior | Scope or condition |
|---|---|---|---|
| R45 [scikit-rf Connecting Networks](https://scikit-rf.readthedocs.io/en/latest/tutorials/Connecting_Networks.html) and [Network.flip](https://scikit-rf.readthedocs.io/en/latest/api/generated/skrf.network.Network.flip.html) | Cascading two-port/one-port networks; port renumbering | Compose complex two-port networks and preserve orientation; reversing a two-port swaps both reflections and transmission directions | Bench uses a small original equal-50 Ω serial-chain calculation, not a general multiport circuit solver or a copied scikit-rf implementation |
| R46 [scikit-rf Media.attenuator](https://scikit-rf.readthedocs.io/en/latest/_modules/skrf/media/media.html#Media.attenuator) | Ideal matched attenuator and dB/linear amplitude convention | A reciprocal matched attenuator has zero reflections and equal forward/reverse transmission; 10 dB loss means amplitude `10^(−10/20)` | Original zero-delay, frequency-independent 10 dB teaching element; no real attenuator tolerance, power rating or noise-temperature claim |
| R47 [Keysight Signal Studio PA configuration](https://helpfiles.keysight.com/csg/n7614/Content/RT/RT_PA.htm) | Loss In, Loss Out, PA Gain, input/output reference locations | Distinguish generator output, amplifier input/output and analyzer-input power; account for gain and path loss | Source supports measurement-chain concepts only. The bench SG/SA is generic, CW-only, matched and linear; it does not emulate Signal Studio, power servo, modulation or an analyzer's actual detector/RBW |
| R48 [Three.js r186 license](https://raw.githubusercontent.com/mrdoob/three.js/r186/LICENSE) and [upstream project](https://github.com/mrdoob/three.js/tree/r186) | MIT license; release r186 / npm 0.186.0 | Local 3D rendering dependency with its upstream copyright and license retained | Renderer does not supply RF physics. Bench geometry and illustrations are original; no vendor models or artwork. Redistribution of the library retains its own license rather than relicensing it as project code |

The chain equations, CW power examples and geometry assumptions are recorded
in [VNA amplifier / 3D bench contract](concepts/VNA_AMPLIFIER.md#connectable-3d-bench).
The non-executable bench exercise in the existing VNA notebook accompanies
the website; executable notebook cells continue to import the Python model.

### RIGOL RSA3030N GPSA and receiver teaching sources

Checked: 2026-10-11. Selected **RSA3030N + RSA3000-PA**, GPSA only. This is a
separate model from the existing generic 5 GHz analyzer. The [RSA3030N
contract](concepts/RSA3030N.md) records version conflicts, original equations,
explicit manual settings, detector sampling and excluded modes. The receiver
statistics, filter shape, bounded VBW smoothing, timing and controller policies
are original approximations. A public manual is not a measured validation.

| ID and primary source | Version or section | Use in this project | Boundary |
|---|---|---|---|
| R49 [RIGOL RSA3030N product](https://www.rigolna.com/products/spectrum-analyzers/rsa3000/rsa3030n/) | Exact model product/purchase page; checked 2026-10-11 | Confirms selected model is currently offered | No purchase, stock-duration or installed-option guarantee; only GPSA with PA is modeled |
| R50 [RSA3000 datasheet](https://download.rigol.com/en/Manual/Spectrum%20Analyzer/RSA3000/RSA3000_Datasheet_EN.pdf) | DSD21107-1110, 2024.12; catalog V3.0 2025-02-07; pp. 5–9 | Frequency/bandwidth/attenuation/reference limits, PA, conditional Typical/Limit DANL, 500 MHz PN offsets and Standard/OCXO calibration/temperature/aging bounds | Current standard RBW starts at 1 Hz. DANL averaging/ENBW convention is unspecified; no PN temperature coefficient or 2 GHz mask is inferred. Warm-up/acclimation conditions do not establish actual calibration validity |
| R51 [RSA3000 User Guide](https://download.rigol.com/en/Manual/Spectrum%20Analyzer/RSA3000/RSA3000_UserGuide_EN.pdf) | UGD21102-1110; 2018 cover / 2020 copyright; software 00.01.00; GPSA chapter 2, preset chapter 5 | Frequency/BW/amplitude, sweep, detector, trace and marker workflows | Older 10 Hz minimum RBW yields to R50; real DSP, Auto behavior and full factory reset are not presumed from the teaching approximation |
| R52 [RSA3000 Programming Guide](https://download.rigol.com/en/Manual/Spectrum%20Analyzer/RSA3000/RSA3000_ProgrammingGuide_EN.pdf) | PGD21101-1110, 2018-01-29; software 00.01.00; catalog 2019-08-29 | Cross-check of settings/defaults and source for any later SA command layer | This slice has no SA SCPI interpreter or hardware transport. POS in detector table differs from Normal in preset appendix; lab setup is explicitly named |
| R53 [Keysight Noise Measurements](https://helpfiles.keysight.com/csg/89600B/Webhelp/Subsystems/powerspectrum/content/ps_noisemeasurements.htm) | Power spectrum help, averaging and Power Vs. Log Scale; 2026 Update 2.0 | Linear-power versus log averaging and noise statistics | General theory only; the chosen 2.50682 dB conversion is not a RIGOL calibration formula |
| R54 [R&S spectrum analyzer fundamentals](https://www.rohde-schwarz.com/au/products/test-and-measurement/essentials-test-equipment/spectrum-analyzers/understanding-basic-spectrum-analyzer-operation_256005.html) | Center/span, reference level, RBW and VBW | Resolution versus smoothing, input attenuation and RBW-dependent noise | Our exact Gaussian ENBW, independent samples, cap64 and timing are stated assumptions, not an R&S or RIGOL receiver implementation |
| R55 [R&S Measuring phase noise](https://www.rohde-schwarz.com/us/products/test-and-measurement/analyzers/signal-and-spectrum-analyzers/measuring-phase-noise_258363.html) | Phase noise and reciprocal mixing; spectrum analyzer measurement; checked 2026-10-11 | Noisy LO spreads input energy through an IF filter; SSB noise is relative to carrier power and normalized bandwidth | General receiver physics only. The bounded PSD interpolation, normalized carrier/sideband kernel, Gaussian integration and off-reference reuse are original approximations, not RIGOL algorithms |
| R56 [ADI Quantization and thermal noise](https://www.analog.com/en/resources/technical-articles/how-quantization-and-thermal-noise-determine-an-adcs-effective-noise-figure.html) | Thermal noise kTB and input-referred density; checked 2026-10-11 | Noise power depends on absolute temperature and bandwidth under the stated thermal model | Does not prove RSA3030N's temperature response. Scaling its complete anchored noise by T/298.15 is an explicit constant-NF sensitivity scenario; no additional kT term is added |

The offline Python lesson imports the project module. The twelve small browser
parity fixtures are generated from that module and contain only synthetic
values. The source register stores links and original summaries, not vendor
PDFs, firmware, screenshots or copied command tables.

### Course-to-instrument learning source

Checked: 2026-10-13. The lab's curriculum uses original practical prompts and
the existing instrument models; it does not bundle course originals or
assessment answers. Exact lesson content is maintained in
`app/vna/learning-catalog.js`. Instrument behavior remains supported by the
existing records above.

| ID and primary source | Relevant section | Use in this project | Boundary |
|---|---|---|---|
| R57 [Coursera RF/Microwave Design - S-parameter Analysis](https://www.coursera.org/learn/rfmicrowave-design---s-parameter-analysis) | Public three-module course outline: foundations, applications and advanced/wideband considerations | Map enrolled-course concepts to the original E5063A practical modules; distinguish optional RSA3030N measurement extensions | Not an official course simulator or completion record. Downloaded handouts and assignment datasets are not included. The 1–3 GHz teaching DUT cannot supply HOL 2 at 3.6 GHz, a FR4 EM model or the missing 3–5 GHz final-project data |

### Related-work boundaries

Related original learning projects informed the research context but are not
runtime dependencies. Their lossless-line, ideal LC, reflection, and limited
Touchstone teaching models were not copied into this repository.

Course data with inconsistent headers is not a measured benchmark or a basis
for calibration claims. No company documents, instruments, private data, or
course originals are included in this distribution.
