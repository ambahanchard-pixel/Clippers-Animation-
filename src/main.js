import './style.css';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

const $ = (id) => document.getElementById(id);

const fileInput = $('file');
const fileInfo = $('file-info');
const editor = $('editor');
const preview = $('preview');
const startRange = $('start');
const endRange = $('end');
const startLabel = $('start-label');
const endLabel = $('end-label');
const lengthLabel = $('length-label');
const previewBtn = $('preview-btn');
const exportBtn = $('export-btn');
const progressWrap = $('progress-wrap');
const progressBar = $('progress-bar');
const statusEl = $('status');
const outputSection = $('output');
const outputVideo = $('output-video');
const downloadLink = $('download');

const MIN_CLIP = 0.1;

let file = null;
let fileUrl = null;
let duration = 0;
let start = 0;
let end = 0;
let ffmpeg = null;
let outputUrl = null;

function formatTime(seconds) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function setProgress(fraction) {
  progressBar.style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`;
}

function updateLabels() {
  startLabel.textContent = formatTime(start);
  endLabel.textContent = formatTime(end);
  lengthLabel.textContent = formatTime(end - start);
}

function clampRange() {
  start = Math.max(0, Math.min(start, duration - MIN_CLIP));
  end = Math.max(start + MIN_CLIP, Math.min(end, duration));
  if (duration < MIN_CLIP) {
    start = 0;
    end = duration;
  }
  startRange.value = String(start);
  endRange.value = String(end);
  updateLabels();
}

function resetOutput() {
  if (outputUrl) {
    URL.revokeObjectURL(outputUrl);
    outputUrl = null;
  }
  outputVideo.removeAttribute('src');
  outputVideo.load();
  outputSection.hidden = true;
  progressWrap.hidden = true;
  setProgress(0);
}

function onFileChosen(chosen) {
  if (!chosen) return;
  if (!chosen.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|m4v|avi)$/i.test(chosen.name)) {
    setStatus('Pumili ng video file.');
    return;
  }

  file = chosen;
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = URL.createObjectURL(chosen);
  fileInfo.textContent = `${chosen.name} (${(chosen.size / (1024 * 1024)).toFixed(1)} MB)`;
  editor.hidden = false;
  resetOutput();
  setStatus('');
  exportBtn.disabled = true;
  preview.src = fileUrl;
  preview.load();
}

// Some recordings (e.g. MediaRecorder WebM files) report Infinity until seeked.
function readDuration() {
  if (Number.isFinite(preview.duration) && preview.duration > 0) {
    onDurationReady(preview.duration);
  } else {
    preview.currentTime = 1e101;
    const onSeeked = () => {
      preview.removeEventListener('seeked', onSeeked);
      preview.currentTime = 0;
      onDurationReady(Number.isFinite(preview.duration) ? preview.duration : 0);
    };
    preview.addEventListener('seeked', onSeeked);
  }
}

function onDurationReady(value) {
  duration = value;
  start = 0;
  end = duration;
  startRange.min = '0';
  endRange.min = '0';
  startRange.max = String(duration);
  endRange.max = String(duration);
  clampRange();
  exportBtn.disabled = duration < MIN_CLIP;
  if (duration < MIN_CLIP) {
    setStatus('Masyadong maikli ang video para i-export.');
  }
}

preview.addEventListener('loadedmetadata', readDuration);

fileInput.addEventListener('change', (event) => {
  onFileChosen(event.target.files[0]);
});

startRange.addEventListener('input', () => {
  start = Number(startRange.value);
  if (start > end - MIN_CLIP) {
    start = Math.max(0, end - MIN_CLIP);
    startRange.value = String(start);
  }
  clampRange();
  if (!preview.paused) preview.pause();
  preview.currentTime = start;
});

endRange.addEventListener('input', () => {
  end = Number(endRange.value);
  if (end < start + MIN_CLIP) {
    end = Math.min(duration, start + MIN_CLIP);
    endRange.value = String(end);
  }
  clampRange();
});

previewBtn.addEventListener('click', () => {
  if (!file) return;
  preview.currentTime = start;
  preview.play().catch(() => {});
});

preview.addEventListener('timeupdate', () => {
  if (!preview.paused && preview.currentTime >= end) {
    preview.pause();
    if (preview.currentTime > end) preview.currentTime = end;
  }
});

async function loadFFmpeg() {
  if (ffmpeg) return ffmpeg;
  setStatus('Nilo-load ang video engine (isang beses lang ito)...');
  progressWrap.hidden = false;
  setProgress(0);

  const base = import.meta.env.BASE_URL;
  const coreURL = await toBlobURL(`${base}ffmpeg/ffmpeg-core.js`, 'text/javascript');
  const wasmURL = await toBlobURL(`${base}ffmpeg/ffmpeg-core.wasm`, 'application/wasm');

  const instance = new FFmpeg();
  instance.on('progress', ({ progress }) => {
    if (Number.isFinite(progress)) setProgress(progress);
  });
  await instance.load({ coreURL, wasmURL });
  ffmpeg = instance;
  return ffmpeg;
}

function inputFileName(name) {
  const match = /\.([a-z0-9]{2,5})$/i.exec(name);
  if (match) return `input.${match[1].toLowerCase()}`;
  return 'input.mp4';
}

function outputFileName(name) {
  const base = name.replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '_') || 'clip';
  return `${base}-clip.mp4`;
}

async function exportClip() {
  if (!file || duration < MIN_CLIP) return;
  exportBtn.disabled = true;
  previewBtn.disabled = true;
  resetOutput();
  progressWrap.hidden = false;

  const inputName = inputFileName(file.name);
  const outName = 'output.mp4';
  const clipLength = end - start;

  try {
    const engine = await loadFFmpeg();
    setStatus('Ini-export ang clip...');
    setProgress(0);

    await engine.writeFile(inputName, await fetchFile(file));
    const exitCode = await engine.exec([
      '-ss', start.toFixed(3),
      '-i', inputName,
      '-t', clipLength.toFixed(3),
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      outName,
    ]);

    const data = await engine.readFile(outName);
    await engine.deleteFile(inputName).catch(() => {});
    await engine.deleteFile(outName).catch(() => {});

    if (exitCode !== 0) throw new Error(`ffmpeg exit code ${exitCode}`);

    const blob = new Blob([data], { type: 'video/mp4' });
    outputUrl = URL.createObjectURL(blob);
    outputVideo.src = outputUrl;
    downloadLink.href = outputUrl;
    downloadLink.download = outputFileName(file.name);
    outputSection.hidden = false;
    setProgress(1);
    setStatus(`Handa na ang clip (${formatTime(clipLength)}). I-download mo na.`);
  } catch (error) {
    console.error(error);
    setStatus('Hindi na-export ang clip. Subukan muli o pumili ng ibang video.');
  } finally {
    exportBtn.disabled = !file || duration < MIN_CLIP;
    previewBtn.disabled = false;
  }
}

exportBtn.addEventListener('click', exportClip);
updateLabels();
