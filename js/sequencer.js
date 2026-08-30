/*exported  Sequencer */
'use strict';

/**
 * Drives playback sequencing for Synthogram.
 *
 * Controls step-by-step iteration through the canvas drawing, triggering synthesis
 * for each step. Manages playback state (playing/paused) and communicates with the
 * audio synthesis engine via the play() function.
 *
 * The sequencer runs a timer loop at a configurable speed (stepsPerSecond) and
 * increments through canvas columns. On each tick, it retrieves amplitude data
 * from the CanvasSource and passes it to the OscSynth for sound generation.
 *
 * @constructor Sequencer
 * @param {OscSynth} synth - Audio synthesis engine
 * @param {CanvasSource} source - Canvas input processor
 * @param {ModelProperty} stepsPerSecond - Observable playback speed in Hz
 * @param {ModelProperty} currentStep - Observable current step position (0 to canvas.width)
 */
function Sequencer(synth, source, stepsPerSecond, currentStep) {

  var numSteps = source.numSteps;
  var isPlaying = false;
  var isStarted = false;


  /**
   * Advances to the next step (if playing) and triggers audio synthesis.
   * If not playing, it advances to the newStep only if explicitly called.
   *
   * @private
   */
  var playAndIncrement = function() {
    var step = currentStep.get();
    if (isPlaying) {
      step = (step + 1) % numSteps;
    }
    playStep(step);

  };

  /**
   * Plays a single step of audio data.
   * Retrieves amplitude data from CanvasSource for the given step and
   * passes it to the synthesizer.
   *
   * @private
   * @param {number} newStep - Step index to play
   */
  var playStep = function(newStep) {
    newStep = parseInt(newStep, 10);
    var step = source.getStep(currentStep.get());
    //console.log(step);
    synth.play(step);
    currentStep.set(newStep);
  };

  /**
   * Starts the playback loop.
   * Begins a recurring timer that calls playAndIncrement() at the rate
   * specified by stepsPerSecond. Can only be called once; subsequent calls
   * are ignored if the sequencer is already started.
   *
   * @public
   */
  var start = function() {
    console.log('seq.play');
    if (isStarted) {
      return;
    }

    isStarted = true;

    function loop() {
      playAndIncrement();
      setTimeout(loop, 1000 / stepsPerSecond.get());
    }

    loop();
  };

  /**
   * Sets the playing/paused state.
   * When paused (isPlayingParam = false), playAndIncrement() will not advance
   * the step counter, but can still be manually stepped via currentStep changes.
   *
   * @public
   * @param {boolean} isPlayingParam - True to play, false to pause
   */
  var setIsPlaying = function(isPlayingParam) {
    isPlaying = isPlayingParam;
    console.log('pauseToggle', isPlaying);
  };

  currentStep.addChangeListener(playStep);

  return {
    /**
     * Starts the playback sequencer loop.
     * @function start
     */
    start: start,
    
    /**
     * Sets whether the sequencer is playing (auto-advancing) or paused.
     * @function setIsPlaying
     * @param {boolean} playing
     */
    setIsPlaying: setIsPlaying,
    
    /**
     * Gets the current playing state.
     * @function isPlaying
     * @returns {boolean} True if sequencer is advancing automatically
     */
    isPlaying: function() {
      return isPlaying;
    }
  };
}