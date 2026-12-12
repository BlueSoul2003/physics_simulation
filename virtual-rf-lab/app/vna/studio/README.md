# Virtual RF Lab · Studio

[Launch the interactive lab](https://bluesoul2003.github.io/physics_simulation/virtual-rf-lab/app/vna/studio/) · [Open the original lab](https://bluesoul2003.github.io/physics_simulation/virtual-rf-lab/app/vna/)

RF Studio is a browser-based simulator for learning how to read, set up and interpret RF measurements. The interface, lesson checks, field guide and notebook are available in English and Traditional Chinese. Nothing connects to physical instruments.

## Build your own experiment

Open [Free Bench](https://bluesoul2003.github.io/physics_simulation/virtual-rf-lab/app/vna/studio/#free). Use **New / Examples** for a blank bench or one of seven editable examples. From a guided lesson, **Edit this setup in Free Bench** copies the equipment and settings into an editable circuit. The guided mixer becomes an adjustable ideal mixer. The two modes keep separate state.

1. Choose **Add equipment** to place up to 16 devices. You can use multiple copies of any instrument, rename a device or set exact values in its numeric fields. Drag devices to arrange them. Switch between **Patch bay** and **3D bench** at any time.
2. Click an output and an input, drag between jacks on the diagram or use **Cables**. Selecting a spare port before adding equipment connects the new device automatically. Click a wire to remove it. The + next to a connection inserts a stage. **Bypass and reconnect** joins the adjoining leads and leaves that stage on the bench. Undo and Redo cover layout, cabling, settings and changes of example.
3. For a quick power measurement, wire a generator directly to a power meter. Enter 0 dBm and check for 1 mW. Insert the ideal 10 dB attenuator and look for 0.1 mW. To monitor a microwave signal in two places, insert the ideal coupler, leave A connected and attach B to another receiver. The 10 dB setting sends 90% of the power through A and 10% to B.
4. Use the receiver menu above the graph to switch measurements. For a two-port sweep, connect VNA OUT through the network to VNA IN. For a reflection measurement, connect OUT to a load or antenna and leave IN free. Pin a trace to compare changes. Set B, then move A to compare frequencies and amplitudes.
5. The last edit is saved in local browser storage when available. **Save** makes an independent named copy in **My benches**. Use **Import / Export** for portable JSON projects and setup links. Links include bench and device names, wiring and values. Imported measurements stay out of links. Project files contain the parsed response data. CSV exports the selected receiver’s traces or tone powers.

### Use measured responses

Choose **Import / Export → Choose .s2p**, then open the response in a new VNA sweep or insert it into a circuit. **Try sample data** demonstrates this workflow with a synthetic filter. The parser reads a subset of [Touchstone](https://www.ibis.org/touchstone_ver2.1/touchstone_ver2_1.pdf) 1.x two-port S-parameter files with an option line, a common 50 Ω reference, increasing frequencies and DB, MA or RI values. It supports Hz through GHz, up to 20,000 points per bench and 6 MB per file. Use network data only, without appended noise parameters. The program uses S₁₁ magnitude and S₂₁ magnitude and phase. It interpolates in dB and uses the shortest arc between phase samples. S₁₂, S₂₂ and S₁₁ phase are discarded. Retain the original file separately.

Free Bench computes directed paths to the selected instrument. Each port takes one cable. Use a splitter or coupler for branches. Unused outputs are matched. Supported analytical networks include repeated reflections. Scalar cascades assume matched 50 Ω interfaces, and the lab flags unsupported return paths and missing data. Coupling is ideal and independent of frequency. The free mixer uses sum and difference tones and accepts an external single-tone LO. Amplifier compression uses total drive with no intermodulation products. Patch leads are ideal, so insert an explicit cable model to study loss and delay.

## Start with one guided sweep

1. Open the low-pass filter bench. Select **400** below Marker frequency and read the output power.
2. Select **440** and check the measurement. Compare the typical 2.84 dB insertion loss with the nominal 3 dB cutoff.
3. Move to **580**, read the stopband level and finish the quiz. Save a reading with a note about what changed.
4. Select **Wiring** to remove the cables. Reconnect the matching ends in the 3D view or on the schematic.

Drag the bench to orbit. Click the analyzer display or drag its large knob to tune. With the 3D view focused, use arrows to orbit, + and − to zoom and Home to reset. Select a numeric field for precise entry. Use the graph’s arrow keys for 1 MHz steps, Shift for 10 or Alt for 0.1. Click a point on the Smith trace to select the closest sample. The pin button keeps a dashed reference for the current experiment. CSV exports include sweep points, the current marker and settings. The share link includes device settings only. Notebook readings and progress stay in local browser storage.

## Which quantities are modeled?

| Bench | Evidence | What to try |
| --- | --- | --- |
| Low-pass filter | [Mini-Circuits SLP-450+, page 1](https://www.minicircuits.com/pdfs/SLP-450.pdf#page=1) | Compare transmission, reflection and delay. |
| Attenuator | [VAT-10A+, page 2](https://www.minicircuits.com/pdfs/VAT-10A%2B.pdf#page=2) | Add an ideal matched pad and compare power ratios. |
| Splitter | [ZFSC-2-1+, page 1](https://www.minicircuits.com/WebStore/dashboardPdf?model=ZFSC-2-1%2B#page=1) | Switch branches with the other output terminated. |
| Amplifier | [ZFL-500LN+, page 2](https://www.minicircuits.com/pages/pdfs/ZFL-500LN.pdf#page=2) | Find the input for 1 dB of compression. |
| Load and line | [Steer, lossless line theory](https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Fundamentals_of_Microwave_and_RF_Design_(Steer)/03%3A_Transmission_Lines/3.03%3A_The_Lossless_Terminated_Line) | Match a load and design a quarter-wave transformer. |
| Resonator | Series RLC with two 50 Ω reference impedances | Compare loaded Q with half-power bandwidth. |
| Dipole | [NBSIR 88-3084, appendix](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nbsir88-3084.pdf#page=23) and Balanis, Antenna Theory, 4th ed., §4.5 | Tune a thin, center-fed conductor and inspect its normalized pattern. |
| Spectrum analyzer | [Keysight, resolution bandwidth](https://helpfiles.keysight.com/csg/89600B/Webhelp/Subsystems/gui/content/rbw_about_rbw.htm) | Resolve two tones and observe the mean white noise level. |
| Mixer | [ADE-1+ typical data, pages 1 and 3](https://www.minicircuits.com/pages/s-params/ADE-1%2B_VIEW.pdf) | Compare sum, difference and leakage tones. |

The **Signal chain** calculator treats stages as matched to 50 Ω. It models cable attenuation from the [LMR-240 datasheet](https://timesmicrowave.com/wp-content/uploads/2022/06/lmr-240-datasheet.pdf#page=2) and cascades small-signal noise factors using Friis' equation. Compare amplifier-first and pad-first configurations. Compression invalidates the linear noise figure estimate.

The **Experiments** menu includes a separate one-port calibration exercise. Capture three ideal standards at 1 GHz, then compare the true, raw and corrected reflection coefficients of a variable load. This is a synthetic three-term error model. The main workbench already assumes calibrated reference planes.

### Limits

- Manufacturer tables contain typical values. The lab interpolates in the displayed units and constrains sweeps to the supported ranges. Magnitude alone does not supply phase. No full complex two-port model is implied by these scalar readings.
- The amplifier is a smooth single-tone model fitted to the typical 1 dB point. Its displayed gain under compression is the fundamental ratio. Mixer sum power and conversion away from the 30 MHz reference IF are estimates. The analyzer uses a Gaussian power filter, an assumed 18 dB noise figure and mean noise at 290 K.
- The dipole approximation is most useful near half a wavelength. No surrounding objects, wire loss or feed structure are modeled. A line’s second reference impedance equals its selected resistive load. Reflection magnitude displays have a −160 dB floor for the analytical networks.
- Hardware models, schematics and cable pulses illustrate signal paths. The main bench treats leads as lossless and shifts the reference plane to the device. Results are for learning and have not been verified on physical test equipment.

## Local use and tests

In the source archive, open a terminal in the extracted `virtual-rf-lab` folder and run `python3 -m http.server 8000 --bind 127.0.0.1`. Visit [the local studio](http://127.0.0.1:8000/app/vna/studio/). For a checkout of the full GitHub Pages branch, start in its `virtual-rf-lab` folder. The sibling `vendor` directory contains the matching Three.js build. No npm install or build step is needed.

Run `node --test app/vna/studio/tests/*.test.mjs` from that same folder with Node 22.12+ or Node 24. Cases cover the manufacturer anchors, interpolation and limits, signal chain, complex loads, power conservation, antenna patterns, calibration, spectrum, lesson targets, circuit routing, project validation, power conservation across branches and Touchstone imports.

The standalone HTML edition bundles the studio, fonts and rendering code. Internet access is only needed to follow external links such as datasheets and the original lab. A recent WebGL 2 browser is recommended. Schematic mode works without WebGL.

## Credits

Apache-2.0 applies to the original lab code, subject to the project LICENSE and NOTICE. Three.js is bundled under MIT. Inter and IBM Plex Mono are bundled under the SIL Open Font License. Manufacturer marks belong to their owners. No endorsement is implied.
