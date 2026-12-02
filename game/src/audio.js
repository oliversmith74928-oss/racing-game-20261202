// audio.js — every sound is synthesised with WebAudio: an engine hum that
// follows the player's speed, a skid hiss, countdown beeps and a finish
// fanfare. There are no audio files; if the browser has no audio, it stays
// silent instead of failing.

export function createRaceAudio() {
  const state = {
    context: null,
    engineOscillator: null,
    engineGain: null,
    engineFilter: null,
    skidSource: null,
    skidGain: null,
    started: false,
    muted: false,
  };

  function ensureContext() {
    if (state.context) return state.context;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      state.context = new AudioContextClass();
    } catch (error) {
      state.context = null;
    }
    return state.context;
  }

  // Start the engine loop. Called from the first user gesture (or demo start);
  // browsers keep the context suspended until then, so resume on the gesture.
  function startEngine() {
    const context = ensureContext();
    if (!context || state.started) return;
    if (context.state === 'suspended') {
      context.resume().catch(() => {});
    }
    try {
      state.engineOscillator = context.createOscillator();
      state.engineOscillator.type = 'sawtooth';
      state.engineOscillator.frequency.value = 70;
      state.engineFilter = context.createBiquadFilter();
      state.engineFilter.type = 'lowpass';
      state.engineFilter.frequency.value = 420;
      state.engineGain = context.createGain();
      state.engineGain.gain.value = 0.0;
      state.engineOscillator
        .connect(state.engineFilter)
        .connect(state.engineGain)
        .connect(context.destination);
      state.engineOscillator.start();
      state.started = true;
    } catch (error) {
      state.started = false;
    }
  }

  // The engine note climbs with speed; the filter opens up with it.
  function setEngineSpeed(ratio, racing) {
    if (!state.started || !state.engineOscillator) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const now = state.context.currentTime;
    state.engineOscillator.frequency.setTargetAtTime(68 + clamped * 210, now, 0.08);
    state.engineFilter.frequency.setTargetAtTime(380 + clamped * 1500, now, 0.1);
    state.engineGain.gain.setTargetAtTime(racing && !state.muted ? 0.05 + clamped * 0.05 : 0.0, now, 0.12);
  }

  function skidNoiseBuffer(context) {
    const length = context.sampleRate * 0.5;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function setSkidding(active) {
    const context = ensureContext();
    if (!context || state.muted) {
      if (state.skidGain) state.skidGain.gain.value = 0;
      return;
    }
    if (active && !state.skidSource) {
      try {
        state.skidSource = context.createBufferSource();
        state.skidSource.buffer = skidNoiseBuffer(context);
        state.skidSource.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 900;
        filter.Q.value = 0.8;
        state.skidGain = context.createGain();
        state.skidGain.gain.value = 0.0;
        state.skidSource.connect(filter).connect(state.skidGain).connect(context.destination);
        state.skidSource.start();
      } catch (error) {
        state.skidSource = null;
      }
    }
    if (state.skidGain) {
      state.skidGain.gain.setTargetAtTime(active ? 0.09 : 0.0, context.currentTime, 0.06);
    }
  }

  function beep(frequency, durationSeconds, whenSeconds = 0) {
    const context = ensureContext();
    if (!context || state.muted) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
    try {
      const startAt = context.currentTime + whenSeconds;
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.22, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSeconds);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + durationSeconds + 0.05);
    } catch (error) {
      // Silence is acceptable; the race goes on.
    }
  }

  function countdownBeep(final) {
    beep(final ? 880 : 440, final ? 0.5 : 0.18);
  }

  function finishFanfare() {
    beep(523, 0.16, 0);
    beep(659, 0.16, 0.16);
    beep(784, 0.2, 0.32);
    beep(1047, 0.45, 0.52);
  }

  function setMuted(muted) {
    state.muted = muted;
    if (state.engineGain && state.context) {
      state.engineGain.gain.setTargetAtTime(0, state.context.currentTime, 0.05);
    }
    if (state.skidGain && state.context) {
      state.skidGain.gain.setTargetAtTime(0, state.context.currentTime, 0.05);
    }
  }

  return { startEngine, setEngineSpeed, setSkidding, countdownBeep, finishFanfare, setMuted };
}
