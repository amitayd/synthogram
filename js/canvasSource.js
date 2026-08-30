/*exported CanvasSource */
'use strict';

/**
 * Reads pixel data from a drawing canvas and converts it to amplitude values for synthesis.
 *
 * Samples a vertical column of pixels from the canvas (one for each oscillator) and
 * computes amplitude by averaging pixel brightness and alpha values. Darker pixels
 * produce higher amplitudes. Also maintains a visual indicator (overlay) showing the
 * current playhead position.
 *
 * @constructor CanvasSource
 * @param {HTMLCanvasElement} canvas - The paint canvas containing the drawing
 * @param {HTMLCanvasElement} overlayCanvas - Overlay canvas for playhead visualization
 * @param {ModelProperty} numOscillators - Observable property for oscillator count
 */
function CanvasSource(canvas, overlayCanvas, numOscillators) {

  //var canvas = document.getElementById(elementId);
  var context = canvas.getContext('2d');
  var overlayContext = overlayCanvas.getContext('2d');
  var numSteps = canvas.width;
  var markedStep = 0;

  /**
   * Computes the vertical pixel scale factor.
   * Divides canvas height by oscillator count to determine pixels per oscillator.
   *
   * @private
   * @returns {number} Pixels per oscillator
   */
  var getHeightScale = function() {
    return canvas.height / numOscillators.get();
  };

  /**
   * Marks the current playhead position on the overlay canvas.
   * Erases the previous mark and draws a new vertical line.
   *
   * @private
   * @param {number} stepIndex - Horizontal pixel position (0 to canvas.width)
   */
  var markStep = function(stepIndex) {
    overlayContext.clearRect(markedStep - 1, 0, markedStep + 1, overlayCanvas.height);
    overlayContext.beginPath();
    overlayContext.moveTo(stepIndex, 0);
    overlayContext.lineTo(stepIndex, overlayCanvas.height);
    overlayContext.stroke();
    markedStep = stepIndex;
  };


  return {
    /**
     * Extracts audio amplitude data for a single step (vertical column) from the canvas.
     *
     * For each oscillator:
     * 1. Determines the pixel range in the canvas corresponding to that oscillator
     * 2. Averages the brightness (red+green+blue)/3 of those pixels
     * 3. Applies alpha blending: amp = (255 - brightness) * (alpha / 255)
     * 4. Normalizes to 0-1 range
     *
     * Darker pixels produce higher amplitude values.
     *
     * @param {number} stepIndex - Horizontal position in canvas (0 to canvas.width)
     * @returns {Array} Array of amplitude values (0-1), one per oscillator
     */
    getStep: function(stepIndex) {
      // get just the corresponding row for this step
      var imageData = context.getImageData(stepIndex, 0, 1, canvas.height);
      var data = imageData.data;
      var heightScale = getHeightScale();

      var step = [];
      for (var y = 0, numOsc = numOscillators.get(); y < numOsc; y++) {

        // Use scaling by averging the pixels in the scale
        var scaledY = Math.floor(y * heightScale);
        var scaledYEnd = Math.floor((y + 1) * heightScale);
        var pixelsToSum = scaledYEnd - scaledY;
        var ampSum = 0;
        while (scaledY < scaledYEnd) {
          // get the channels (RGBA)
          var red = data[(scaledY) * 4 + 0];
          var green = data[(scaledY) * 4 + 1];
          var blue = data[(scaledY) * 4 + 2];
          var alpha = data[(scaledY) * 4 + 3];

          // compute amplitude as the avg of all colors divided by alpha
          // darker pixels = higher amplitude
          var amp = 0;
          if (alpha !== 0) {

            amp = (255 - ((red + green + blue) / 3)) * (alpha / 255);
          }
          ampSum += amp;
          scaledY++;
        }
        var finalAmp = ampSum / pixelsToSum / 255;
        step.push(finalAmp);
      }

      markStep(stepIndex);
      //console.log("step", step);
      return step;
    },
    
    /**
     * Total number of horizontal steps in the canvas (canvas width in pixels).
     * @type {number}
     */
    numSteps: numSteps,
    
    /**
     * Maps a Y pixel coordinate to an oscillator index.
     *
     * @param {number} y - Vertical pixel position in canvas
     * @returns {number} Oscillator index (0 to numOscillators-1)
     */
    getOscillatorForY: function(y) {
      var oscIndex = parseInt(y / getHeightScale(), 10);
      return oscIndex;
    }
  };
}