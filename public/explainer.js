const scenes = [
  {
    eyebrow: 'THE PROBLEM · FAST-MOVING MARKETS',
    title: 'The market moves.<br><span class="accent">The record should stay clear.</span>',
    description: 'When people look back, they need to know what data was shown, where it came from, and whether the saved record changed.',
    narration: 'Crypto prices move quickly. But when people look back at a chart or report, it can be hard to know exactly what data was shown, where it came from, or whether the saved record changed.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>MARKET MOVEMENT</span><span class="tag">LIVE DATA</span></div><div class="data-row"><span>SOL price</span><strong>$142.80 <small class="up">+4.2%</small></strong></div><div class="bars"><i class="h32"></i><i class="h48"></i><i class="h40"></i><i class="h66"></i><i class="h54"></i><i class="h76"></i><i class="h61"></i><i class="h91"></i><i class="h72"></i><i class="h100"></i></div></div>',
  },
  {
    eyebrow: 'THE PRODUCT · SOLANA INTELLIGENCE',
    title: 'Meet <span class="accent">CryptInfo.</span>',
    description: 'Market intelligence and data provenance in one place, designed to help people explore information and check recorded data.',
    narration: 'CryptInfo is a Solana ecosystem market intelligence and provenance dashboard. It brings market information and related media together, then lets people check a recorded snapshot’s integrity.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>CRYPTINFO WORKSPACE</span><span class="tag">SOLANA</span></div><div class="flow"><div class="flow-card"><span>◫</span>Markets</div><div class="flow-card"><span>▤</span>Research<br>& media</div><div class="flow-card"><span>◈</span>Verification</div></div><div class="stamp"><b>ONE WORKSPACE</b><span>Market context · Sources · Integrity</span></div></div>',
  },
  {
    eyebrow: '01 · MARKET INTELLIGENCE',
    title: 'Start with a<br><span class="accent">named source.</span>',
    description: 'CryptInfo requests Solana ecosystem market data from CoinGecko and shows prices, market cap, volume, and changes.',
    narration: 'Market data comes from CoinGecko’s API, filtered for Solana ecosystem assets. CryptInfo shows token prices, market capitalization, trading volume, and changes, with the source and retrieval time.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>SOLANA ECOSYSTEM</span><span class="tag">SOURCE · COINGECKO</span></div><div class="data-row"><span>SOL · Price</span><strong>$142.80</strong></div><div class="data-row"><span>Market cap</span><strong>$68.4B</strong></div><div class="data-row"><span>24h volume</span><strong>$2.1B</strong></div><div class="data-row"><span>Retrieved</span><strong>09:58 UTC</strong></div></div>',
  },
  {
    eyebrow: '02 · MEDIA & ATTRIBUTION',
    title: 'See the context.<br><span class="accent">Keep the source.</span>',
    description: 'News, guides, provider insights, and CryptInfo commentary are labeled so readers can tell who published them.',
    narration: 'The media area links to crypto news and guides, labels CoinGecko insights, and separates provider content from CryptInfo’s own analyst commentary. Author and source details appear when available.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>RESEARCH & MEDIA</span><span class="tag">SOURCED</span></div><div class="data-row"><span>NEWS</span><strong>Original publisher ↗</strong></div><div class="data-row"><span>INSIGHT</span><strong>CoinGecko</strong></div><div class="data-row"><span>COMMENTARY</span><strong>CryptInfo · Byline</strong></div><div class="stamp"><b>ATTRIBUTION</b><span>Author · Publisher · Published time</span></div></div>',
  },
  {
    eyebrow: '03 · CAPTURE A MOMENT',
    title: 'Make a dated<br><span class="accent">snapshot.</span>',
    description: 'The full market response and its retrieval metadata are stored in MongoDB for later inspection.',
    narration: 'When a user creates a snapshot, CryptInfo stores the full market response and its metadata in MongoDB. That gives the project a dated record to inspect later.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>SNAPSHOT RECORD</span><span class="tag">SAVED</span></div><div class="data-row"><span>Source</span><strong>CoinGecko</strong></div><div class="data-row"><span>Retrieved at</span><strong>2026-12-09 09:58</strong></div><div class="data-row"><span>Assets</span><strong>25 · USD</strong></div><div class="stamp"><b>DATABASE</b><span>Full snapshot saved to MongoDB</span></div></div>',
  },
  {
    eyebrow: '04 · FINGERPRINT',
    title: 'Give the record<br><span class="accent">a unique seal.</span>',
    description: 'SHA-256 turns the captured snapshot into a fixed fingerprint. Change the data, and the fingerprint changes too.',
    narration: 'Next, CryptInfo calculates a SHA-256 fingerprint. Think of it as a unique seal for that exact snapshot. A small data change produces a different fingerprint.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>SHA-256 FINGERPRINT</span><span class="tag">64 HEX CHARACTERS</span></div><div class="hash">a677216abaec9486e7e1f468f6d61cf4<br>010a5733b6e2165deeb1a7268671191</div><div class="stamp"><b>ONE SNAPSHOT</b><span>One matching fingerprint</span></div></div>',
  },
  {
    eyebrow: '05 · SOLANA DEVNET',
    title: 'Register the proof<br><span class="accent">on-chain.</span>',
    description: 'CryptInfo records the snapshot ID and fingerprint on Devnet. The full price data stays in MongoDB.',
    narration: 'The fingerprint and snapshot ID are then registered in a Solana Devnet transaction. The complete price data stays in MongoDB; it is not uploaded to Solana.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>PUBLIC INTEGRITY ANCHOR</span><span class="tag">DEVNET</span></div><div class="chain"><div class="chain-node">ID</div><div class="chain-line"></div><div class="chain-node">HASH</div><div class="chain-line"></div><div class="chain-node">TX</div></div><div class="stamp"><b>ON SOLANA</b><span>Snapshot ID + fingerprint only</span></div></div>',
  },
  {
    eyebrow: '06 · CHECK IT LATER',
    title: 'Compare the record<br><span class="accent">with its seal.</span>',
    description: 'CryptInfo recalculates the snapshot fingerprint and checks it against the original and the Devnet registration.',
    narration: 'Later, CryptInfo reloads the snapshot, calculates the fingerprint again, and compares it with the original and the transaction. A mismatch means investigate: the record differs.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>INTEGRITY CHECK</span><span class="tag">VERIFY</span></div><div class="compare"><div class="compare-box"><strong>RECALCULATED</strong><code>a677216abaec…</code></div><div class="compare-eq">=</div><div class="compare-box"><strong>REGISTERED</strong><code>a677216abaec…</code></div></div><div class="stamp"><b>RESULT</b><span>Fingerprints match</span></div></div>',
  },
  {
    eyebrow: '07 · A CLEAR LIMIT',
    title: 'Integrity is not<br><span class="accent">accuracy.</span>',
    description: 'A match can show the saved record is unchanged since registration. It cannot prove the original price was correct.',
    narration: 'This helps users check provenance and detect changes after registration. It does not prove CoinGecko was accurate, prevent price changes, or identify who changed a record or why.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>WHAT THE CHECK MEANS</span><span class="tag">BE PRECISE</span></div><div class="stamp"><b>✓ MATCH</b><span>Record matches registered fingerprint</span></div><div class="warning">It does not prove the original market data was accurate or reveal who changed a record.</div></div>',
  },
  {
    eyebrow: 'CRYPTINFO · KNOW THE DATA',
    title: 'Verify the source.<br><span class="accent">Check the record.</span>',
    description: 'A clearer view of Solana ecosystem data, with provenance and integrity checks built into the workflow.',
    narration: 'Today the feature uses Devnet for testing, not Mainnet. CryptInfo’s promise is simple: know the data, verify the source, and check the integrity of what was recorded.',
    visual: '<div class="visual-card"><div class="visual-card-title"><span>CRYPTINFO</span><span class="tag">DEVNET PROTOTYPE</span></div><div class="flow"><div class="flow-card"><span>◫</span>Know<br>the data</div><div class="flow-card"><span>↗</span>Verify<br>the source</div><div class="flow-card"><span>◈</span>Check<br>the record</div></div><p class="disclaimer">Integrity evidence for recorded data. Not a guarantee of original market accuracy.</p></div>',
  },
];

const durationMs = 120_000;
const totalWords = scenes.reduce((sum, scene) => sum + scene.narration.trim().split(/\s+/).length, 0);
const sceneDurations = scenes.map((scene) => (
  durationMs * scene.narration.trim().split(/\s+/).length / totalWords
));
const state = { startedAt: 0, frame: 0, index: -1, recorder: null, stream: null, chunks: [] };
const $ = (id) => document.getElementById(id);

function showScene(index) {
  const scene = scenes[index];
  state.index = index;
  $('eyebrow').textContent = scene.eyebrow;
  $('title').innerHTML = scene.title;
  $('description').textContent = scene.description;
  $('caption').textContent = scene.narration;
  $('visual').innerHTML = scene.visual;
}

function getSceneAt(elapsed) {
  let boundary = 0;
  for (let index = 0; index < sceneDurations.length; index += 1) {
    boundary += sceneDurations[index];
    if (elapsed < boundary) return index;
  }
  return scenes.length - 1;
}

function speakNarration() {
  if (!('speechSynthesis' in window)) {
    $('status').textContent = 'Narration voice is unavailable; the video captions still explain every scene.';
    return;
  }
  window.speechSynthesis.cancel();
  const narration = new SpeechSynthesisUtterance(scenes.map((scene) => scene.narration).join(' '));
  narration.lang = 'en-US';
  narration.rate = 1;
  window.speechSynthesis.speak(narration);
}

function stopRecording() {
  if (state.recorder?.state === 'recording') state.recorder.stop();
}

function finishPlayback() {
  cancelAnimationFrame(state.frame);
  state.frame = 0;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  document.body.classList.remove('playing');
  document.body.classList.add('finished');
  $('elapsed').textContent = '02:00';
  $('status').textContent = 'Explainer finished.';
  if (state.recorder?.state === 'recording') stopRecording();
  else document.body.classList.remove('recording');
}

function tick(now) {
  const elapsed = now - state.startedAt;
  if (elapsed >= durationMs) {
    finishPlayback();
    return;
  }

  const index = getSceneAt(elapsed);
  if (index !== state.index) showScene(index);
  const seconds = Math.floor(elapsed / 1000);
  $('elapsed').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  state.frame = requestAnimationFrame(tick);
}

function startPlayback({ recording = false } = {}) {
  cancelAnimationFrame(state.frame);
  state.startedAt = performance.now();
  state.index = -1;
  document.body.classList.remove('finished');
  document.body.classList.add('playing');
  if (recording) document.body.classList.add('recording');
  $('status').textContent = recording ? 'Recording 02:00. Captions are included.' : 'Playing narration and scenes…';
  speakNarration();
  state.frame = requestAnimationFrame(tick);
}

function saveRecording() {
  const type = state.recorder?.mimeType || 'video/webm';
  const blob = new Blob(state.chunks, { type });
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = 'cryptinfo-two-minute-explainer.webm';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 30_000);
  $('status').textContent = state.stream?.getAudioTracks().length
    ? 'Video downloaded. Captions and tab narration were recorded.'
    : 'Video downloaded with captions. Browser tab audio was not shared.';
  document.body.classList.remove('recording');
  state.stream?.getTracks().forEach((track) => track.stop());
  state.stream = null;
}

async function recordVideo() {
  if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) {
    $('status').textContent = 'This browser cannot record a WebM here. Use Play with narration and screen-record the tab.';
    return;
  }

  $('record-button').disabled = true;
  try {
    $('status').textContent = 'Choose this browser tab in the share dialog; enable tab audio for the narration.';
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 30 },
      audio: true,
    });
    state.stream = stream;
    state.chunks = [];
    const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find((type) => MediaRecorder.isTypeSupported(type));
    state.recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    state.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) state.chunks.push(event.data);
    };
    state.recorder.onstop = saveRecording;
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (state.recorder?.state === 'recording') stopRecording();
    }, { once: true });
    document.body.classList.add('recording');
    await new Promise((resolve) => setTimeout(resolve, 350));
    state.recorder.start(1000);
    startPlayback({ recording: true });
  } catch (error) {
    document.body.classList.remove('recording');
    $('status').textContent = error.name === 'NotAllowedError'
      ? 'Screen sharing was cancelled. Choose Record WebM and allow tab capture to try again.'
      : `Could not start recording: ${error.message}`;
  } finally {
    $('record-button').disabled = false;
  }
}

function resetPlayback() {
  cancelAnimationFrame(state.frame);
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (state.recorder?.state === 'recording') stopRecording();
  document.body.classList.remove('recording', 'playing', 'finished');
  state.index = -1;
  $('elapsed').textContent = '00:00';
  $('status').textContent = 'Ready. Recording saves a two-minute WebM video.';
  showScene(0);
}

$('play-button').addEventListener('click', () => startPlayback());
$('record-button').addEventListener('click', recordVideo);
$('reset-button').addEventListener('click', resetPlayback);
showScene(0);
