/*exported sgModel */
'use strict';

/**
 * Observable model system for Synthogram application state.
 *
 * Provides ModelProperty and Model classes implementing the observer pattern
 * with change listeners. Manages the Synthogram synthesizer state including
 * audio parameters, playback state, and note information.
 *
 * @function sgModel
 * @returns {Object} Object with createSynthogramModel() factory function
 */
function sgModel() {
  
  /**
   * A single observable property with change notification.
   * When the value is set, all registered change listeners are invoked.
   *
   * @private
   * @constructor ModelProperty
   * @param {string} name - Property name for logging
   * @param {*} value - Initial value
   * @param {Array} changeListeners - Array of listener functions
   */
  function ModelProperty(name, value, changeListeners) {
    this.name = name;
    this.value = value;
    this.changeListeners = changeListeners;
  }

  /**
   * Sets the property value and notifies all listeners if the value changed.
   * Prevents redundant notifications if the new value equals the current value.
   *
   * @param {*} value - New value
   */
  ModelProperty.prototype.set = function (value) {
    if (value === this.value) {
      return;
    }
    //console.log('set', this.name, value);
    this.value = value;
    var listeners = this.changeListeners;
    for (var i = 0; i < listeners.length; i++) {
      listeners[i].call(this, this.value);
    }
  };

  /**
   * Gets the current property value.
   *
   * @returns {*} Current value
   */
  ModelProperty.prototype.get = function () {
    return this.value;
  };


  /**
   * Registers a change listener function.
   * The listener will be called with the new value whenever this property changes.
   *
   * @param {Function} listener - Callback function(newValue)
   */
  ModelProperty.prototype.addChangeListener = function (listener) {
    this.changeListeners.push(listener);
  };


  /**
   * Central model holding observable properties.
   * Wraps default property values in ModelProperty instances.
   *
   * @private
   * @constructor Model
   * @param {Object} defaultProperties - Object mapping property names to initial values
   */
  function Model(defaultProperties) {
    this.properties = defaultProperties;

    for (var propName in defaultProperties) {
      var value = defaultProperties[propName];
      this.properties[propName] = new ModelProperty(propName, value, []);
    }
  }

  /**
   * Gets a ModelProperty by name.
   * Allows registration of change listeners and direct value access.
   *
   * @param {string} propName - Property name
   * @returns {ModelProperty} The observable property object
   * @throws {Error} If property does not exist
   */
  Model.prototype.get = function (propName) {
    if (!this.exists(propName)) {
      throw new Error('property "' + propName + '" is not in model.');
    }

    return this.properties[propName];
  };

  /**
   * Sets a property value by name.
   *
   * @param {string} propName - Property name
   * @param {*} val - New value
   */
  Model.prototype.setVal = function (propName, val) {
    this.get(propName).set(val);
  };

  /**
   * Gets a property value by name.
   *
   * @param {string} propName - Property name
   * @returns {*} Property value
   */
  Model.prototype.getVal = function (propName) {
    return this.get(propName).get();
  };

  /**
   * Checks if a property exists in the model.
   *
   * @param {string} propName - Property name
   * @returns {boolean} True if property exists
   */
  Model.prototype.exists = function (propName) {
    return (propName in this.properties);
  };

  /**
   * Factory function that creates the Synthogram model with all default properties
   * and establishes computed property relationships (e.g., mute/volume coupling).
   *
   * @returns {Model} Initialized Synthogram model
   */
  function createSynthogramModel() {
    var model = new Model({
      stepsPerSecond: 40,
      volume: 0.5,
      numOscillators: 80,
      startFrequency: 55,
      delayTime: 0.125,
      delayFeedbackGain: 0.25,
      delayWetGain: 0.3,
      startNote: 'C',
      startNoteKey: 'C',
      startNoteAccidental: '',
      startOctave: 4,
      musicalScale: 'major',
      numOctaves: 2,
      waveShape: 'sine',
      isPlaying: false,
      isSynthPlaying: false,
      currentStep: 0,
      isMuted: false
    });

    // Property computations

    // When synthesis playing state changes, update playback state
    model.get('isSynthPlaying').addChangeListener(function (value) {
      model.get('isPlaying').set(value);
    });

    // TODO: refactor into some way to add computed properties
    // Two-way conversion: note <==> (key,accidental)
    // Synthesize startNote from key and accidental
    model.get('startNoteKey').addChangeListener(function () {
      model.get('startNote').set(model.getVal('startNoteKey') + model.getVal('startNoteAccidental'));
    });

    model.get('startNoteAccidental').addChangeListener(function () {
      model.get('startNote').set(model.getVal('startNoteKey') + model.getVal('startNoteAccidental'));
    });

    // Parse startNote into key and accidental
    model.get('startNote').addChangeListener(function (value) {
      model.setVal('startNoteKey', value[0]);
      if (value.length > 1) {
        model.setVal('startNoteAccidental', value[1]);
      }
    });

    var unMuteVolume = 0.5;
    // When mute is toggled, save/restore the volume
    model.get('isMuted').addChangeListener(function (isMuted) {
      if (isMuted) {
        var currentVolume = model.getVal('volume');
        if (currentVolume !== 0) {
          unMuteVolume = currentVolume;
          model.setVal('volume', 0);
        }
      } else {
        if (model.getVal('volume') === 0) {
          model.setVal('volume', unMuteVolume);
        }
      }
    });

    // When volume is set to 0, automatically mute; when set to non-zero, unmute
    model.get('volume').addChangeListener(function (volume) {
      if (volume === 0) {
        model.setVal("isMuted", true);
      } else {
        model.setVal("isMuted", false);
      }
    });

    return model;
  }

  return {
    createSynthogramModel: createSynthogramModel
  };
}