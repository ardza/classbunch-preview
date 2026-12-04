/* Loudness measuring. The microphone is only turned into ONE number (a level 0-100) many times a second.
   Audio is never recorded, stored or sent anywhere - there is no code here that could do that.        */
(function () {
  const DB_FLOOR = -60, DB_CEIL = -10;     // un-calibrated mapping: -60 dB -> 0, -10 dB -> 100
  function mapDb(db, cal) {
    if (cal && cal.talkDb - cal.quietDb >= 6) { // calibrated: quiet room -> 8, normal talking -> 50
      return Math.max(0, Math.min(100, 8 + (db - cal.quietDb) / (cal.talkDb - cal.quietDb) * 42));
    }
    return Math.max(0, Math.min(100, (db - DB_FLOOR) / (DB_CEIL - DB_FLOOR) * 100));
  }
  const Audio = {
    mode: 'none',             // 'mic' | 'sim' | 'none'
    rawDb: -80, level: 0, fastDb: -80, fastLevel: 0, stream: null, ctx: null, analyser: null, buf: null, src: null,
    simLevel: 0,              // 0-100 slider for demo mode
    cal: null,
    supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); },
    async listDevices() {
      try { const d = await navigator.mediaDevices.enumerateDevices(); return d.filter(x => x.kind === 'audioinput'); } catch (e) { return []; }
    },
    async startMic(deviceId) {
      this.stop();
      if (!this.supported()) throw Object.assign(new Error('unsupported'), { code: 'unsupported' });
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }, deviceId ? { deviceId: { exact: deviceId } } : {}), video: false });
      } catch (e) {
        const n = e && e.name;
        throw Object.assign(e, { code: (n === 'NotFoundError' || n === 'OverconstrainedError') ? 'missing' : 'denied' });
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC(); if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) {} }
      this.src = this.ctx.createMediaStreamSource(stream);
      this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = 0;
      this.src.connect(this.analyser);              // NOTE: analyser is NOT connected to the speakers
      this.buf = new Float32Array(this.analyser.fftSize);
      this.stream = stream; this.mode = 'mic';
      stream.getAudioTracks().forEach(t => t.addEventListener('ended', () => { if (this.stream === stream) { this.mode = 'none'; this.onLost && this.onLost(); } }));
    },
    startSim() { this.stop(); this.mode = 'sim'; },
    stop() {
      if (this.stream) this.stream.getTracks().forEach(t => t.stop());
      if (this.ctx) { try { this.ctx.close(); } catch (e) {} }
      this.stream = null; this.ctx = null; this.analyser = null; this.mode = 'none'; this.rawDb = -80; this.level = 0; this.fastDb = -80; this.fastLevel = 0;
    },
    /* call every frame with dt in real seconds */
    sample(dt) {
      let db = -80;
      if (this.mode === 'mic' && this.analyser && this.buf) {
        // RMS of the waveform with the DC bias removed. A quiet mic often sits at a
        // constant offset (not zero); counting that offset as loudness made a silent
        // room look loud, so the lava lamp never heated and other quiet-time scenes
        // stayed in the "too loud" state.
        try { this.analyser.getFloatTimeDomainData(this.buf); } catch (e) { this.rawDb = -80; this.fastDb = -80; this.fastLevel = this.level = 0; return this.level; }
        const B = this.buf, q = B.length >> 2; let rms = 0;
        for (let b = 0; b < 4; b++) {
          const i0 = b * q, i1 = i0 + q; let mean = 0, s = 0;
          for (let i = i0; i < i1; i++) mean += B[i];
          mean /= q || 1;
          for (let i = i0; i < i1; i++) { const v = B[i] - mean; s += v * v; }
          rms = Math.max(rms, Math.sqrt(s / (q || 1)));
        }
        db = rms > 1e-6 ? 20 * Math.log10(rms) : -80;
      } else if (this.mode === 'sim') {
        db = DB_FLOOR + this.simLevel / 100 * (DB_CEIL - DB_FLOOR);
      }
      // two readings of the same sound:
      //  rawDb/level  - for the on-screen meter: instant attack, gradual release (jumps up with the voice, eases down between syllables)
      //  fastDb/fastLevel - for the "too loud" decision: instant attack AND quick release, so one knock stays a ~50 ms blip
      //                     (the engine then wants ~0.1 s of cumulative over-the-line time and latches, so speech trips it at once)
      if (db > this.rawDb) this.rawDb = db;
      else this.rawDb += (db - this.rawDb) * (1 - Math.exp(-dt / 0.35));
      if (db > this.fastDb || this.mode === 'sim') this.fastDb = db;
      else this.fastDb += (db - this.fastDb) * (1 - Math.exp(-dt / 0.06));
      this.fastLevel = mapDb(this.fastDb, this.cal);
      this.level = mapDb(this.rawDb, this.cal);
      return this.level;
    },
    mapDb
  };
  window.QAudio = Audio;
})();
