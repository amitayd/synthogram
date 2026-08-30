# Synthogram Technical Documentation

## Overview

Synthogram is a real-time audio synthesis application that converts visual drawings into sound. This document provides technical details for developers working with or extending the codebase.

## Architecture

### High-Level Data Flow

```
User Input (Drawing) → Canvas Pixel Data
                            ↓
                      CanvasSource (Sampling)
                            ↓
                      Amplitude Array (0-1 per oscillator)
                            ↓
                      Sequencer (Step Timing)
                            ↓
                      OscSynth (Web Audio API)
                            ↓
                      Audio Output (Speaker)
```

### Component Breakdown

#### 1. **app.js** - Application Bootstrap
- **Entry Point**: `synthogramInit()`
- Initializes all components in the correct order
- Sets up event reporting, model, view, canvas processing, synthesis engine, and sequencer
- Loads social media widgets asynchronously

#### 2. **model.js** - State Management
- **Core Classes**:
  - `ModelProperty`: Observable value holder with change notification
  - `Model`: Collection of observable properties
- **Key Responsibilities**:
  - Maintains all application state
  - Notifies listeners when values change
  - Handles computed property relationships (e.g., mute ↔ volume)
  - Manages bidirectional note conversion (note letter + accidental → unified string)

**Example Usage**:
```javascript
var model = sgModel().createSynthogramModel();
var volumeProperty = model.get('volume');
volumeProperty.addChangeListener(function(newValue) {
  console.log('Volume changed to', newValue);
});
volumeProperty.set(0.8);
```

**Computed Properties**:
- `isSynthPlaying` → updates `isPlaying` (playback state synchronization)
- `isMuted` ↔ `volume` (mute remembers previous volume)
- `startNoteKey` + `startNoteAccidental` → `startNote` (bidirectional)

#### 3. **oscSynth.js** - Audio Synthesis Engine
- **Constructor**: `OscSynth(numOscillators, startNote, startOctave, musicalScale, numOctaves, volume, delayTime, delayFeedbackGain, delayWetGain, waveShape, isSynthPlaying)`
- **Web Audio Graph**:
  ```
  Oscillators (array)
         ↓
    Gain Nodes (per oscillator)
         ↓
    Delay Input (SlapbackDelayNode)
         ↓
    Delay Line → Feedback Loop
         ↓
    Wet/Dry Mixing
         ↓
    Compressor (Dynamics)
         ↓
    Master Gain
         ↓
    Destination (speakers)
  ```

**Key Features**:
- Creates an oscillator for each frequency in the selected scale
- Supports two modes:
  - **Scale Mode**: Uses musical scales (major, minor, pentatonic, etc.)
  - **Quarter-Note Mode**: 12 equal-tempered divisions per octave
- Implements slapback delay with feedback
- Uses dynamics compression for audio leveling
- Handles iOS audio initialization quirk (requires user interaction)

**Public API**:
```javascript
synth.play(step)                    // Update oscillator gains from amplitude array
synth.setOscillatorsType()          // Change wave shape (sine, square, etc.)
synth.getOscillatorData(index)      // Get frequency and name of oscillator
synth.compressor                    // Access compressor node for effects
```

#### 4. **canvasSource.js** - Pixel-to-Audio Conversion
- **Constructor**: `CanvasSource(canvas, overlayCanvas, numOscillators)`
- **Sampling Algorithm**:
  1. Reads one vertical column of pixels from canvas
  2. For each oscillator, averages pixels in its vertical band
  3. Computes amplitude from brightness: `amp = (255 - brightness) × (alpha / 255)`
  4. Normalizes to 0-1 range
  5. Marks current position on overlay canvas

**Pixel Mapping**:
- Dark pixels → High amplitude (loud)
- Light pixels → Low amplitude (quiet)
- Transparent areas → Silence
- Canvas height is divided equally among oscillators

**Public API**:
```javascript
source.getStep(stepIndex)           // Get amplitude array for a column
source.numSteps                     // Canvas width (constant)
source.getOscillatorForY(y)         // Map Y pixel to oscillator index
```

#### 5. **sequencer.js** - Playback Engine
- **Constructor**: `Sequencer(synth, source, stepsPerSecond, currentStep)`
- **Responsibilities**:
  - Drives the main playback loop
  - Steps through canvas columns at configurable tempo
  - Triggers synthesis for each step
  - Manages play/pause state

**Flow**:
```
start() → Timer Loop (1000/stepsPerSecond ms)
    ↓
playAndIncrement()
    ↓
source.getStep(currentStep) → amplitude array
    ↓
synth.play(step)
    ↓
currentStep++
```

**Public API**:
```javascript
seq.start()                         // Begin playback loop (idempotent)
seq.setIsPlaying(boolean)           // Pause/resume auto-advance
seq.isPlaying()                     // Get play state
```

#### 6. **controller.js** - Application Logic
- Connects UI events to model changes
- Manages image saving/loading with Firebase
- Handles routing (URL hash parameters)
- Orchestrates initialization of all components

#### 7. **view.js** - UI Rendering
- Manages canvas elements
- Provides UI controls binding to model properties
- Handles visual feedback and dialogs

## Music Theory

### Frequency Calculation
Synthogram uses equal temperament (12-tone system):
```
f = f₀ × 2^(n/12)
```
where:
- f₀ = base frequency
- n = semitone offset from base

### Supported Scales
Scales are provided by a music theory library and include:
- **Major**: Root, M2, M3, P4, P5, M6, M7
- **Minor**: Root, M2, m3, P4, P5, m6, m7
- **Pentatonic**: Major and minor variants
- **Quarter Notes**: 12 equal divisions (chromatic)

### Note Representation
- **Western**: C, D, E, F, G, A, B (plus accidentals ♯/♭)
- **Octaves**: Numbered starting from 0
- **Full Note**: C4, D#5, Eb3 (displayed as letter + octave)

## State Management Flow

### Observable Pattern Implementation

```javascript
// Create property
var prop = model.get('volume');

// Listen for changes
prop.addChangeListener(function(newValue) {
  console.log('Volume is now', newValue);
});

// Set value (triggers all listeners)
prop.set(0.8);
```

### Computed Property Example: Mute/Volume Coupling

```
User mutes audio:
  isMuted.set(true)
    → volume.set(0)
    → [all volume listeners called]
    → OscSynth receives volume=0
    → Audio goes silent

User adjusts volume to 0.5:
  volume.set(0.5)
    → isMuted.set(false)
    → [all isMuted listeners called]
    → UI unmute button updates
```

## Audio Processing Pipeline

### Web Audio Graph (Detailed)

1. **Oscillators**: Each frequency in scale
   - Type: sine, square, sawtooth, triangle (selectable)
   - Frequency: Fixed at creation, controlled by scale selection
   - Gain: Modulated per-step from canvas amplitude

2. **Per-Oscillator Gain Node**: Reduces amplitude
   - Receives step data from sequencer
   - Uses threshold to minimize redundant parameter updates

3. **Delay Effect** (SlapbackDelayNode)
   - Input gain: Unity
   - Delay line: Feedback connection
   - Wet/dry mix: Controllable
   - Feedback gain: Controls echo decay

4. **Dynamics Compressor**
   - Prevents clipping
   - Smooths amplitude changes
   - Threshold, ratio, attack, release (default parameters)

5. **Master Gain**
   - Volume control
   - Mute switch (sets to 0)

6. **Destination**
   - Hardware audio output

## Performance Considerations

### Canvas Size vs. Performance
- **Width** (numSteps): Directly affects playback duration
  - Max recommended: 4000 pixels (at 40 Hz = 100 seconds)
- **Height** (oscillator count): Affects CPU usage
  - 80 oscillators is default; more may cause lag on older devices

### Optimization Tips
1. Reduce `stepsPerSecond` if audio drops
2. Reduce oscillator count via shorter canvas height
3. Use simpler wave shapes (sine uses less CPU than sawtooth)
4. Minimize drawing complexity (fewer color updates)

### iOS Limitations
- Audio Context is suspended by browser until user interaction
- Synthogram works around this with silent oscillator on first click
- Audio latency may be 100-300ms due to OS buffering

## Key Algorithms

### Amplitude from Canvas Pixels

```javascript
// For each vertical band (oscillator):
let ampSum = 0;
for each pixel in band:
  red = pixel[0];
  green = pixel[1];
  blue = pixel[2];
  alpha = pixel[3];
  
  brightness = (red + green + blue) / 3;
  amp = (255 - brightness) × (alpha / 255);
  ampSum += amp;

finalAmp = (ampSum / pixelCount) / 255;
// Result: 0 (light/transparent) to 1 (black/opaque)
```

### Frequency Generation for Scale

```javascript
// For each note in scale across octave range:
for octave in [startOctave, startOctave + numOctaves):
  note = Note.fromLatin(startNote + octave);
  
  if scale == "quarter notes":
    // Chromatic: 12 semitones per octave
    for i in [0, 11]:
      freq = baseFreq × 2^(i/12);
  else:
    // Musical scale: use scale degrees
    scaleNotes = note.scale(scale);
    for each scaleNote:
      freq = scaleNote.frequency();
```

## Extending Synthogram

### Adding a New Synthesis Parameter

1. **Add to Model** (model.js):
   ```javascript
   var model = new Model({
     // ... existing properties ...
     newParam: 0.5  // default value
   });
   ```

2. **Wire in OscSynth** (oscSynth.js):
   ```javascript
   function OscSynth(..., newParam, ...) {
     newParam.addChangeListener(function(value) {
       // Update audio processing based on value
     });
   }
   ```

3. **Add UI Control** (view.js):
   ```javascript
   // Create slider or input
   // Bind to model property
   model.get('newParam').addChangeListener(updateUI);
   ```

### Adding a New Scale

Requires modification to the music theory library (outside Synthogram). Scales are provided by the external `Note` class.

### Custom Wave Shapes

The Web Audio API supports: sine, square, sawtooth, triangle. To add custom:
```javascript
var real = new Float32Array([0, 0, 1, 0, 1]);    // Fourier coefficients
var imag = new Float32Array(real.length);
var customWave = context.createPeriodicWave(real, imag);
oscillator.setPeriodicWave(customWave);
```

## Testing

### Key Components to Test

1. **Model Property Updates**
   - Verify listeners are called
   - Check that redundant sets don't trigger listeners
   - Test computed property chains

2. **Canvas Sampling**
   - Test with solid colors (should map to consistent amplitude)
   - Test with alpha transparency
   - Verify oscillator mapping is correct

3. **Frequency Calculation**
   - Verify frequencies match music theory
   - Test scale generation across octaves

4. **Sequencer Timing**
   - Check step increment matches canvas width
   - Verify wrap-around at end

## Browser Support

- Chrome/Chromium: Full support
- Firefox: Full support
- Safari: Full support (iOS 14.5+)
- Edge: Full support
- IE: Not supported (no Web Audio API)

## Debugging Tips

### Enable Verbose Logging
Uncomment console.log statements in:
- oscSynth.js (oscillator creation)
- sequencer.js (playback events)
- canvasSource.js (step sampling)
- model.js (property changes)

### Check Audio Graph
```javascript
// In browser console:
console.log(synthInstance.compressor);  // Access compressor node
// Inspect connection state via Web Audio debugger (DevTools)
```

### Performance Profiling
- Use Chrome DevTools Performance tab
- Record during playback
- Look for frequent GC or long tasks

## References

- [Web Audio API MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- [Equal Temperament](https://en.wikipedia.org/wiki/Equal_temperament)
- [Dynamics Compression](https://www.sweetwater.com/sweetcare/articles/what-is-compression/)
- [Slapback Delay](https://en.wikipedia.org/wiki/Slapback_echo)
