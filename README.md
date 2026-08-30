synthogram
==========

HTML5 Synthesizer for canvas paintings

http://www.synthogram.com

## Overview

Synthogram is an experiment in synthesizing sound from visual input. It uses HTML5 Web Audio API to enable real-time sound synthesis directly in the browser. You draw on a canvas, and the application synthesizes musical tones based on the visual patterns you create.

**Note:** Requires a modern browser with Web Audio API support (Chrome, Firefox, Safari, Edge).

## Features

- **Real-time Sound Synthesis**: Draw on canvas and hear the sound immediately
- **Multiple Oscillators**: Adjustable number of concurrent oscillators for rich harmonics
- **Musical Scales**: Support for various musical scales (major, minor, pentatonic, etc.)
- **Audio Effects**: Built-in delay effect with feedback control
- **Visual Feedback**: Overlay canvas shows playhead position
- **Customizable Parameters**: Control volume, wave shape, frequency range, and more
- **Saveable Sessions**: Store and share your creations via Firebase

## Architecture

### Core Components

- **CanvasSource**: Reads pixel data from the drawing canvas and converts it to amplitude values for each oscillator
- **OscSynth**: Manages Web Audio API oscillators, effects, and audio graph routing
- **Sequencer**: Drives the playback loop, incrementing through canvas columns and triggering sound synthesis
- **Model**: Central state management with observable properties and change listeners
- **View**: UI components and canvas management
- **Controller**: Connects model, view, sequencer, and synth to orchestrate the application

### Data Flow

```
Canvas Drawing → CanvasSource (pixel→amplitude) → Sequencer (step sequencing)
                                                      ↓
                                              OscSynth (audio synthesis)
                                                      ↓
                                         Web Audio API → Speaker Output
```

## Getting Started

### Prerequisites

- Node.js (for build tooling)
- Modern web browser with Web Audio API support

### Installation & Development

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Build the project:
   ```bash
   grunt build
   ```

4. Run tests:
   ```bash
   npm test
   ```

5. Watch for changes during development:
   ```bash
   grunt watch
   ```

6. Open `index.html` in your browser to run Synthogram

## Usage

1. **Draw**: Use the painting tools to draw on the canvas
2. **Play**: Click the Play button to start synthesizing sound from your drawing
3. **Navigate**: Use the sequencer controls to move through your drawing
4. **Adjust**: Modify synthesis parameters (volume, wave shape, scale, etc.) to change the sound
5. **Save**: Save your creation and share via the generated URL

## Configuration

Key parameters can be adjusted in the UI:

- **Volume**: Master output level
- **Wave Shape**: sine, square, sawtooth, triangle
- **Start Note**: Base note for synthesis (C, D, E, etc.)
- **Octave Range**: Number of octaves to span
- **Musical Scale**: Major, minor, pentatonic, etc.
- **Delay Time**: Echo delay in seconds
- **Delay Feedback**: Feedback amount for delay effect
- **Steps Per Second**: Playback speed

## Project Structure

```
├── js/
│   ├── app.js              # Application entry point
│   ├── model.js            # State management
│   ├── view.js             # UI rendering
│   ├── controller.js       # Application logic & event handling
│   ├── sequencer.js        # Playback sequencing
│   ├── oscSynth.js         # Web Audio synthesis engine
│   ├── canvasSource.js     # Canvas pixel-to-audio data conversion
│   ├── eventReporter.js    # Analytics
│   ├── resources.js        # Shared constants
│   ├── ui.js               # UI utilities
│   └── wPaintPlugins.js    # Painting tool plugins
├── css/                    # Stylesheets
├── lib/                    # Third-party libraries
├── index.html              # Main application page
├── Gruntfile.js            # Build configuration
└── README.md               # This file
```

## Browser Support

- Chrome/Chromium: ✓ Full support
- Firefox: ✓ Full support
- Safari: ✓ Full support (iOS 14.5+)
- Edge: ✓ Full support

## Limitations & Notes

- **iOS Audio**: Requires user interaction to initialize audio (click to start)
- **Performance**: Large canvases or many oscillators may impact performance on slower devices
- **Audio Context**: Web Audio is initialized on first use and cannot be modified after initialization

## License

BSD-2-Clause

## Author

Amitay Dobo
