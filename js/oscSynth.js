/*exported OscSynth*/
/*globals window, console, Note */
'use strict';

/**
 * Web Audio API synthesis engine for Synthogram.
 *
 * Creates and manages a bank of oscillators with dynamic frequency selection based on
 * musical scales or quarter-note divisions. Includes delay effects and dynamics compression.
 * Oscillator frequencies and gains are controlled via observable model properties that can
 * be updated in real-time.
 *
 * Note: iOS devices require user interaction to initialize audio; this is handled via
 * initializeFromUserInteraction().
 *
 * @constructor OscSynth
 * @param {ModelProperty} numOscillators - Number of concurrent oscillators to create
 * @param {ModelProperty} startNote - Base note letter (C, D, E, etc.)
 * @param {ModelProperty} startOctave - Starting octave number
 * @param {ModelProperty} musicalScale - Scale type (major, minor, pentatonic, etc.) or 'quarter notes'
 * @param {ModelProperty} numOctaves - Number of octaves to span
 * @param {ModelProperty} volume - Master volume (0-1)
 * @param {ModelProperty} delayTime - Delay effect time in seconds
 * @param {ModelProperty} delayFeedbackGain - Delay feedback coefficient (0-1)
 * @param {ModelProperty} delayWetGain - Wet/dry mix for delay (0-1)
 * @param {ModelProperty} waveShape - Oscillator wave type (sine, square, sawtooth, triangle)
 * @param {ModelProperty} isSynthPlaying - Boolean indicating if synthesis is active
 *
 * @returns {Object} Public API with play(), setOscillatorsType(), getOscillatorData(), and compressor
 */
function OscSynth(numOscillators, startNote, startOctave, musicalScale, numOctaves,
  volume, delayTime, delayFeedbackGain, delayWetGain, waveShape, isSynthPlaying) {


  var createAudioContext = function() {
    if (window.AudioContext) {
      return new window.AudioContext();
    } else {
      throw new Error("Web Audio not supported (could not create audio context");
    }
  };

  /**
   * Binds a Web Audio parameter to a model property.
   * Updates the parameter whenever the property value changes.
   *
   * @private
   * @param {AudioParam} parameter - Web Audio parameter (e.g., gain.value, delayTime.value)
   * @param {ModelProperty} property - Observable model property
   */
  function bindParameterToProperty(parameter, property) {
    parameter.value = property.get();
    property.addChangeListener(function(value) {
      parameter.value = value;
      console.log('set Parameter value', property.name, parameter.value);

    });
  }

  // Audio routing based on slapback delay architecture from:
  // http://www.html5rocks.com/en/tutorials/casestudies/jamwithchrome-audio/

  /**
   * Creates a slapback delay effect node.
   * Routes input through a delay line with feedback and wet/dry mixing.
   *
   * @private
   * @constructor SlapbackDelayNode
   * @param {AudioContext} audioContext - Web Audio context
   * @param {ModelProperty} delayTime - Delay time parameter
   * @param {ModelProperty} delayFeedbackGain - Feedback amount (controls echo decay)
   * @param {ModelProperty} delayWetGain - Wet signal level for mixing
   */
  function SlapbackDelayNode(audioContext, delayTime, delayFeedbackGain, delayWetGain) {
    //create the nodes we'll use
    this.input = audioContext.createGain();
    var output = audioContext.createGain(),
      delay = audioContext.createDelay(),
      feedback = audioContext.createGain(),
      wetLevel = audioContext.createGain();

    bindParameterToProperty(delay.delayTime, delayTime);
    bindParameterToProperty(feedback.gain, delayFeedbackGain);
    bindParameterToProperty(wetLevel.gain, delayWetGain);

    //set up the routing
    this.input.connect(delay);
    this.input.connect(output);
    delay.connect(feedback);
    delay.connect(wetLevel);
    feedback.connect(delay);
    wetLevel.connect(output);

    this.connect = function(target) {
      output.connect(target);
    };
  }

  var oscillators = [];
  var context = createAudioContext();
  var initializedOnUserInteraction = false;

  var masterGain = context.createGain();
  //bindParameterToProperty(masterGain.gain, volume);
  masterGain.gain.value = 0;
  masterGain.connect(context.destination);

  var compressor = context.createDynamicsCompressor();
  compressor.connect(masterGain);

  var delayNode = new SlapbackDelayNode(context, delayTime, delayFeedbackGain, delayWetGain);
  delayNode.connect(compressor);

  var inputForOscillators = delayNode.input;

  /**
   * Initializes the synthesis engine.
   * Sets up change listeners for all model properties and creates initial oscillator bank.
   *
   * @private
   */
  var init = function() {
    volume.addChangeListener(function(val) {
      if (isSynthPlaying.get()) {
        masterGain.gain.value = val;
      }
    });
    startNote.addChangeListener(rebuildOscillators);
    startOctave.addChangeListener(rebuildOscillators);
    musicalScale.addChangeListener(rebuildOscillators);
    numOctaves.addChangeListener(rebuildOscillators);
    waveShape.addChangeListener(setOscillatorsType);
    isSynthPlaying.addChangeListener(isSynthPlayingChange);
    createOscillators();

  };

  /**
   * Initializes audio on user interaction.
   * iOS requires a noteOn triggered by user click to enable audio output.
   * This creates a silent oscillator and immediately stops it to unlock audio.
   *
   * @private
   */
  var initializeFromUserInteraction = function() {
    if (!initializedOnUserInteraction) {
      console.log('initializing from user interaction');
      var oscillator = context.createOscillator();
      var gainNode = context.createGain();
      gainNode.gain.value = 0.0;
      oscillator.connect(gainNode);
      gainNode.connect(context.destination);
      oscillator.start(0);
      initializedOnUserInteraction = true;
      setTimeout(function() {
        gainNode.disconnect();
        oscillator.disconnect();

      }, 100);
    }
  };

  /**
   * Disconnects all current oscillators and rebuilds the oscillator bank.
   * Called when scale or frequency parameters change.
   *
   * @private
   */
  var rebuildOscillators = function() {
    console.log('rebuildOscillators');
    var i = oscillators.length;
    while (i > 0) {
      i--;
      oscillators[i].gainNode.disconnect();
      oscillators[i].oscillator.disconnect();
    }

    oscillators = [];

    createOscillators();
  };

  /**
   * Creates the oscillator bank based on current scale and frequency parameters.
   * Generates frequencies for the selected scale across the specified octave range.
   *
   * @private
   */
  var createOscillators = function() {
    console.log("createOscillators");
    var frequencies = getFrequencies(startNote.get(), startOctave.get(), musicalScale.get(), numOctaves.get());
    var i = frequencies.length;
    while (i > 0) {
      i--;
      oscillators.push(createOscillator(frequencies[i]));
    }
    numOscillators.set(frequencies.length);
  };

  /**
   * Handles changes to the isSynthPlaying state.
   * Mutes audio when stopped, restores volume when playing.
   *
   * @private
   * @param {boolean} value - Whether synthesis should be playing
   */
  var isSynthPlayingChange = function(value) {
    if (value) {
      initializeFromUserInteraction();
      masterGain.gain.value = volume.get();
    } else {
      masterGain.gain.value = 0;
    }
  };


  /**
   * Creates a single oscillator with gain control.
   * Routes through the delay and compression network.
   *
   * @private
   * @param {Object} frequency - Object with {value: number, name: string}
   * @returns {Object} Oscillator data object with oscillator, gain, frequency, and name
   */
  var createOscillator = function(frequency) {
    //console.log('createOscillator', frequency);

    // Create oscillator and gain node.
    var oscillator = context.createOscillator(),
      gainNode = context.createGain();

    // Set the type and frequency of the oscillator.
    oscillator.type = waveShape.get();
    oscillator.frequency.value = frequency.value;

    // Set volume of the oscillator.
    gainNode.gain.value = 0;

    // Route oscillator through gain node to speakers.
    oscillator.connect(gainNode);
    gainNode.connect(inputForOscillators);

    // Start oscillator playing.
    oscillator.start(0);

    return {
      oscillator: oscillator,
      gain: gainNode.gain,
      gainNode: gainNode,
      frequency: frequency.value,
      name: frequency.name
    };
  };

  /**
   * Updates all oscillator wave types.
   * Handles webkit compatibility by checking for typeByName fallback.
   *
   * @private
   */
  function setOscillatorsType() {
    for (var i = 0; i < oscillators.length; i++) {
      var osc = oscillators[i].oscillator;
      // Hack for the webkit shim
      if (osc.typeByName) {
        osc.typeByName(waveShape.get());
      } else {
        osc.type = waveShape.get();
      }
    }
  }


  /**
   * Calculates frequency at semitone offset n from a base frequency.
   * Uses the equal temperament formula: f = f0 * 2^(n/12)
   *
   * Based on: http://www.phy.mtu.edu/~suits/NoteFreqCalcs.html
   *
   * @private
   * @param {number} n - Semitone offset
   * @param {number} startFrequency - Base frequency in Hz
   * @returns {number} Calculated frequency
   */
  function getFrequency(n, startFrequency) {
    var f0 = startFrequency;
    var a = Math.pow(2, 1 / 12.0);
    var freq = f0 * Math.pow(a, n);
    return freq;
  }


  /**
   * Generates all frequencies for the oscillator bank.
   * Creates either equal-tempered scale tones or quarter-note divisions across
   * the specified octave range.
   *
   * @private
   * @param {string} startNote - Base note (C, D, etc.)
   * @param {number} startOctave - Starting octave
   * @param {string} scale - Scale type or 'quarter notes'
   * @param {number} numOctaves - Number of octaves to span
   * @returns {Array} Array of {value: frequency, name: noteName} objects
   */
  function getFrequencies(startNote, startOctave, scale, numOctaves) {
    var frequencies = [];
    for (var octave = startOctave; octave < startOctave + numOctaves; octave++) {
      var noteLatin = startNote + octave;
      var n = Note.fromLatin(noteLatin);
      if (scale === 'quarter notes') {
        // Create 12 quarter-tone divisions
        for (var quarterIndex = 0; quarterIndex < 12; quarterIndex++) {
          frequencies.push({
            value: getFrequency(quarterIndex, n.frequency()),
            name: n.latin() + octave + '_' + (quarterIndex + 1)
          });
        }
      } else {
        // Use scale library to get scale notes
        var majorScale = n.scale(scale);
        // then loop through scale array for each note object 
        for (var noteIndex = 0; noteIndex < majorScale.length - 1; noteIndex++) {
          frequencies.push({
            value: majorScale[noteIndex].frequency(),
            name: majorScale[noteIndex].latin() + octave
          });
        }
      }
    }

    return frequencies;
  }

  /**
   * Retrieves metadata for a specific oscillator.
   *
   * @private
   * @param {number} oscillatorNum - Index of oscillator
   * @returns {Object} Object with {frequency, name}
   */
  function getOscillatorData(oscillatorNum) {
    //console.log('getOscillatorData', oscillatorNum)
    var oscillator = oscillators[oscillatorNum];
    return {
      frequency: oscillator.frequency,
      name: oscillator.name
    };
  }



  var gainThreshold = 0.001;
  
  /**
   * Updates oscillator gains for a step of audio data.
   * Prevents redundant parameter updates when gain change is below threshold.
   *
   * @param {Array} step - Array of amplitude values (0-1) for each oscillator
   */
  var play = function(step) {
    for (var i = 0; i < oscillators.length; i++) {
      // TODO: better gain normalization (perhaps based on the number of active oscillators?)
      var normalizedGain = step[i] * 0.1;
      if (Math.abs(oscillators[i].gain.value - normalizedGain) > gainThreshold) {
        //console.log('set gain', oscillators[i].frequency, normalizedGain, oscillators[i].gain.value);
        oscillators[i].gain.value = normalizedGain;
      }
    }
  };

  init();

  return {
    play: play,
    setOscillatorsType: setOscillatorsType,
    compressor: compressor,
    getOscillatorData: getOscillatorData
  };
}

