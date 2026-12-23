// Screen capture stays entirely in the browser. No camera, microphone,
// analytics, upload, or automatic start. Permission is requested on every start.
export const MAX_BYTES = 250 * 1024 * 1024;
export const MAX_ACTIVE_MS = 30 * 60 * 1000;
export function chooseMime(Recorder) {
  if (typeof Recorder.isTypeSupported !== 'function') return '';
  return ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(t => Recorder.isTypeSupported(t)) || '';
}
export function filenameFor(type, date = new Date()) {
  const ext = type.startsWith('video/mp4') ? 'mp4' : 'webm';
  return 'Nusantara-Math-Adventure-' + date.toISOString().replace(/[:.]/g,'-') + '.' + ext;
}
export class ScreenRecorder {
  constructor({mediaDevices, Recorder, urls = URL, now = () => Date.now(), notify = () => {}, maxBytes = MAX_BYTES, maxMs = MAX_ACTIVE_MS} = {}) {
    Object.assign(this, {mediaDevices, Recorder, urls, now, notify, maxBytes, maxMs});
    this.state = 'idle'; this.message = ''; this.result = null; this.session = null; this.started = 0; this.elapsed = 0; this.intentDownload = false;
  }
  supported() { return !!this.mediaDevices?.getDisplayMedia && typeof this.Recorder === 'function'; }
  totalMs() { return this.elapsed + (this.state === 'recording' ? Math.max(0, this.now() - this.started) : 0); }
  set(state, message = '') { this.state = state; this.message = message; this.notify(this); }
  release(stream) { for (const track of stream?.getTracks?.() || []) { try { track.stop(); } catch {} } }
  cleanSession(s) { this.release(s?.stream); if (this.session === s) this.session = null; }
  async start() {
    if (['requesting','recording','paused','stopping'].includes(this.state)) return false;
    if (!this.supported()) { this.set('error','Browser ini belum mendukung rekam layar. Buka lewat Chrome atau Edge di laptop/PC, atau gunakan perekam layar bawaan HP.'); return false; }
    this.elapsed = 0; this.started = 0; this.intentDownload = false;
    this.set('requesting','Pilih tab Nusantara Math Adventure pada dialog browser. Centang audio tab bila ingin suara permainan.');
    let stream;
    try {
      stream = await this.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:24,max:30}}, audio:true, preferCurrentTab:true, selfBrowserSurface:'include', systemAudio:'exclude'});
      const videos = stream.getVideoTracks();
      if (!videos.length || videos[0].readyState === 'ended') throw new Error('Tidak ada layar yang aktif.');
      const mimeType = chooseMime(this.Recorder);
      const options = {videoBitsPerSecond: 1800000, audioBitsPerSecond: 96000};
      let recorder;
      try { recorder = new this.Recorder(stream, mimeType ? {...options,mimeType} : options); }
      catch { recorder = new this.Recorder(stream); }
      const s = {stream, recorder, chunks:[], bytes:0, mimeType, error:'', endedReason:''};
      this.session = s;
      recorder.addEventListener('dataavailable', e => {
        if (this.session !== s || !e.data?.size) return;
        s.chunks.push(e.data);s.bytes += e.data.size;
        if (s.bytes >= this.maxBytes && ['recording','paused'].includes(this.state)) this.stop('Batas ukuran video tercapai.');
      });
      recorder.addEventListener('error', () => {
        if (this.session !== s) return;
        s.error = 'Browser menghentikan perekaman karena masalah encoding.';
        this.stop(s.error);
      });
      recorder.addEventListener('stop', () => this.finish(s), {once:true});
      videos[0].addEventListener('ended', () => {
        if (this.session === s) this.stop('Perekaman layar dihentikan dari browser.');
      }, {once:true});
      recorder.start(1000);
      this.started = this.now();
      this.set('recording', stream.getAudioTracks().length ? 'Merekam layar beserta audio yang dibagikan.' : 'Merekam layar tanpa audio. Aktifkan audio tab di pemilih layar untuk rekaman berikutnya.');
      return true;
    } catch (e) {
      if (this.session && this.session.stream === stream) this.cleanSession(this.session);
      else this.release(stream);
      const msg = e?.name === 'NotAllowedError' || e?.name === 'AbortError'
        ? 'Izin rekam layar dibatalkan atau tidak tersedia. Klik Rekam lagi untuk mencoba.'
        : 'Perekaman gagal dimulai. Pastikan halaman dibuka langsung di browser desktop yang mendukung.';
      this.set('error',msg);return false;
    }
  }
  togglePause() {
    const s = this.session;
    if (!s) return;
    if (this.state === 'recording') {
      try { s.recorder.pause(); this.elapsed = this.totalMs(); this.set('paused','Rekaman dijeda. Klik Lanjutkan untuk meneruskan.'); }
      catch { this.stop('Rekaman berhenti karena jeda gagal.'); }
    } else if (this.state === 'paused') {
      try { s.recorder.resume(); this.started = this.now(); this.set('recording','Merekam layar kembali.'); }
      catch { this.stop('Rekaman berhenti karena gagal dilanjutkan.'); }
    }
  }
  tick() {
    if (this.state === 'recording' && this.totalMs() >= this.maxMs) this.stop('Batas perekaman 30 menit tercapai.');
    else if (this.state === 'recording' || this.state === 'paused') this.notify(this);
  }
  stop(reason = '', download = false) {
    const s = this.session;
    if (!s || !['recording','paused','stopping'].includes(this.state)) return;
    if (this.state === 'stopping') return;
    this.intentDownload = download;
    this.elapsed = this.totalMs(); s.endedReason = reason;
    this.set('stopping','Menyelesaikan file video…');
    // MediaRecorder emits its remaining data before the stop event.
    try { if (s.recorder.state !== 'inactive') s.recorder.stop();
      if (this.session === s) s.stopTimeout = setTimeout(() => this.finish(s), 3000);
    }
    catch { s.error = 'Rekaman berhenti tidak normal.'; this.finish(s); }
    this.release(s.stream);
  }
  finish(s) {
    if (this.session !== s) return;
    clearTimeout(s.stopTimeout);
    this.elapsed = this.totalMs();
    this.cleanSession(s);
    const type = s.recorder.mimeType || s.chunks.find(c => c.type)?.type || s.mimeType || 'video/webm';
    const blob = new Blob(s.chunks, {type});
    if (!blob.size) { this.intentDownload = false; this.set('error',s.error || 'Rekaman kosong. Mulai lagi dan tunggu beberapa detik sebelum berhenti.'); return; }
    if (this.result) this.urls.revokeObjectURL(this.result.url);
    this.result = {url:this.urls.createObjectURL(blob), filename:filenameFor(type), size:blob.size, type};
    const status = s.error ? s.error + ' Bagian rekaman yang tersedia dapat diunduh.' : (s.endedReason ? s.endedReason+' ' : '')+'Video siap diunduh.';
    this.set('ready',status);
  }
  dispose() {
    this.release(this.session?.stream);
    if (this.result) this.urls.revokeObjectURL(this.result.url);
  }
}

export function timeText(ms) {
  const n=Math.floor(ms/1000); return [Math.floor(n/3600), Math.floor(n/60)%60, n%60].map(x=>String(x).padStart(2,'0')).join(':');
}
