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
    rawDb: -80, level: 0, stream: null, ctx: null, analyser: null, buf: null, src: null,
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
      this.stream = null; this.ctx = null; this.analyser = null; this.mode = 'none'; this.rawDb = -80; this.level = 0;
    },
    /* call every frame with dt in real seconds */
    sample(dt) {
      let db = -80;
      if (this.mode === 'mic' && this.analyser) {
        this.analyser.getFloatTimeDomainData(this.buf);
        let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
        const rms = Math.sqrt(s / this.buf.length); db = rms > 1e-6 ? 20 * Math.log10(rms) : -80;
      } else if (this.mode === 'sim') {
        db = DB_FLOOR + this.simLevel / 100 * (DB_CEIL - DB_FLOOR);
      }
      // smooth: fast rise, slower fall (so one syllable doesn't flicker the meter)
      const k = db > this.rawDb ? 1 - Math.exp(-dt / 0.06) : 1 - Math.exp(-dt / 0.35);
      this.rawDb += (db - this.rawDb) * (this.mode === 'sim' ? 1 - Math.exp(-dt / 0.05) : k);
      this.level = mapDb(this.rawDb, this.cal);
      return this.level;
    },
    mapDb
  };
  window.QAudio = Audio;
})();
