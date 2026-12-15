const $ = (selector) => document.querySelector(selector);
const state = {
  market: [], media: null, snapshot: null, mediaTab: 'news',
  phantomProvider: null, walletAddress: null,
};

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const currencyFormat = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
});

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function formatCurrency(value, compact = false) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (!compact && Math.abs(value) < 0.01 && value !== 0) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumSignificantDigits: 4 }).format(value);
  }
  return (compact ? currencyFormat : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })).format(value);
}

function formatDate(value) {
  if (!value) return 'Time unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleString();
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || body.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body;
}

function setNotice(message = '') {
  const notice = $('#dashboard-notice');
  notice.textContent = message;
  notice.hidden = !message;
}

function renderMarket(result) {
  const records = Array.isArray(result.data) ? result.data : [];
  state.market = records;
  const caps = records.map((coin) => coin.market_cap).filter(Number.isFinite);
  const volumes = records.map((coin) => coin.total_volume).filter(Number.isFinite);
  const changes = records.map((coin) => coin.price_change_percentage_24h).filter(Number.isFinite);
  const sum = (values) => values.reduce((total, value) => total + value, 0);

  $('#asset-count').textContent = numberFormat.format(records.length);
  $('#total-market-cap').textContent = formatCurrency(sum(caps), true);
  $('#total-volume').textContent = formatCurrency(sum(volumes), true);
  $('#average-change').textContent = changes.length ? `${changes.reduce((a, b) => a + b, 0) / changes.length >= 0 ? '+' : ''}${(changes.reduce((a, b) => a + b, 0) / changes.length).toFixed(2)}%` : '—';
  $('#last-updated').textContent = formatDate(result.retrievedAt);
  $('#market-retrieved').textContent = formatDate(result.retrievedAt);

  $('#market-rows').innerHTML = records.slice(0, 10).map((coin) => {
    const change = coin.price_change_percentage_24h;
    const symbol = escapeHtml((coin.symbol || '').toUpperCase());
    return `<tr>
      <td><div class="asset-cell">${coin.image ? `<img class="coin-image" src="${escapeHtml(safeUrl(coin.image) || '')}" alt="" loading="lazy">` : '<span class="coin-placeholder">◆</span>'}<span><strong>${escapeHtml(coin.name)}</strong><small>${symbol}</small></span></div></td>
      <td>${formatCurrency(coin.current_price)}</td>
      <td class="${change >= 0 ? 'positive' : 'negative'}">${Number.isFinite(change) ? `${change >= 0 ? '+' : ''}${change.toFixed(2)}%` : '—'}</td>
      <td>${formatCurrency(coin.market_cap, true)}</td><td>${formatCurrency(coin.total_volume, true)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="5" class="empty-state">No market assets returned.</td></tr>';

  const top = [...records].sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0)).slice(0, 5);
  const maxCap = Math.max(...top.map((coin) => coin.market_cap || 0), 1);
  $('#footprint-total').textContent = formatCurrency(sum(caps), true);
  $('#footprint-list').innerHTML = top.map((coin) => `<div class="footprint-item">
    <div class="footprint-label"><span>${escapeHtml(coin.name)} <small>${escapeHtml((coin.symbol || '').toUpperCase())}</small></span><strong>${formatCurrency(coin.market_cap, true)}</strong></div>
    <div class="footprint-track"><span style="width:${Math.max(2, (coin.market_cap || 0) / maxCap * 100)}%"></span></div>
  </div>`).join('') || '<div class="empty-inline">No market cap data available</div>';
}

function mediaCard(item, kind = '') {
  const link = safeUrl(item.url);
  const attribution = [item.author?.name || item.author, item.publisher].filter(Boolean).join(' · ');
  const linkOpen = link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || 'Untitled')}</a>` : escapeHtml(item.title || 'Untitled');
  return `<article class="media-item ${kind}"><div class="media-item-meta"><span>${escapeHtml(item.type || 'article')}</span><time>${escapeHtml(formatDate(item.publishedAt))}</time></div><h3>${linkOpen}</h3>${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ''}<div class="media-byline">${escapeHtml(attribution || 'Source attribution unavailable')}</div>${item.fingerprint ? `<div class="fingerprint-short">SHA-256 · ${escapeHtml(item.fingerprint.slice(0, 18))}…</div>` : ''}</article>`;
}

function getMediaItems(tab = state.mediaTab) {
  const media = state.media;
  if (!media) return [];
  if (tab === 'articles') return media.articles?.items || [];
  if (tab === 'insights') return media.analystCommentary?.providerInsights?.items || [];
  return media.news?.items || [];
}

function renderMedia() {
  if (!state.media) return;
  const media = state.media;
  const commentary = media.analystCommentary?.authoredByCryptInfo?.items || [];
  const insights = media.analystCommentary?.providerInsights?.items || [];
  $('#news-count').textContent = (media.news?.items || []).length;
  $('#article-count').textContent = (media.articles?.items || []).length;
  $('#insight-count').textContent = insights.length;
  $('#media-list').innerHTML = getMediaItems().map((item) => mediaCard(item)).join('') || `<div class="empty-state">${escapeHtml(media[state.mediaTab === 'articles' ? 'articles' : 'news']?.error || 'No items are available in this section.')}</div>`;
  $('#commentary-list').innerHTML = commentary.map((item) => mediaCard(item, 'commentary-item')).join('') || '<div class="empty-state compact">No CryptInfo commentary has been published yet.</div>';
  const insight = insights[0];
  $('#provider-insight').innerHTML = insight ? mediaCard(insight, 'provider-item') : '<div class="empty-state compact">No provider insight is available right now.</div>';
}

function renderSnapshot(snapshot) {
  state.snapshot = snapshot;
  const hasFingerprint = typeof snapshot.fingerprint === 'string' && /^[a-f\d]{64}$/i.test(snapshot.fingerprint);
  $('#snapshot-result').innerHTML = `<div class="snapshot-details"><div class="snapshot-detail-top"><strong>Snapshot selected</strong><span>${escapeHtml(snapshot.hashAlgorithm || 'SHA-256')}</span></div><div class="snapshot-meta"><span>Record ID</span><code>${escapeHtml(snapshot.id)}</code></div><div class="snapshot-meta"><span>Retrieved</span><strong>${escapeHtml(formatDate(snapshot.retrievedAt))}</strong></div><div class="snapshot-meta"><span>Assets</span><strong>${escapeHtml(snapshot.count)} · ${escapeHtml(snapshot.currency?.toUpperCase() || 'USD')}</strong></div><div class="snapshot-meta"><span>Fingerprint</span><code class="fingerprint">${hasFingerprint ? escapeHtml(snapshot.fingerprint) : 'Missing or invalid in this record'}</code></div>${snapshot.solanaRegistration ? `<div class="registration-state">Registered on ${escapeHtml(snapshot.solanaRegistration.cluster || 'Solana Devnet')} · ${escapeHtml(snapshot.solanaRegistration.status || 'submitted')}</div>` : ''}</div>`;
  $('#register-snapshot').disabled = !hasFingerprint || !state.walletAddress;
  $('#register-snapshot').innerHTML = snapshot.solanaRegistration
    ? 'Check / retry Phantom registration <span>↗</span>'
    : 'Register with Phantom <span>↗</span>';
  $('#verify-snapshot').disabled = !Array.isArray(snapshot.marketData) || !hasFingerprint;
}

function getPhantomProvider() {
  const provider = window.phantom?.solana;
  return provider?.isPhantom ? provider : null;
}

function updatePhantomWallet(publicKey) {
  state.walletAddress = publicKey?.toString() || null;
  $('#phantom-wallet-status').textContent = state.walletAddress
    ? `Connected Phantom wallet: ${state.walletAddress}`
    : 'Phantom is not connected.';
  $('#connect-phantom').textContent = state.walletAddress ? 'Phantom connected' : 'Connect Phantom';
  if (state.snapshot) renderSnapshot(state.snapshot);
}

async function connectPhantom({ onlyIfTrusted = false } = {}) {
  const provider = getPhantomProvider();
  if (!provider) {
    throw new Error('Phantom was not detected. Open this dashboard in a browser with the Phantom extension installed.');
  }

  state.phantomProvider = provider;
  const connection = await provider.connect(onlyIfTrusted ? { onlyIfTrusted: true } : undefined);
  updatePhantomWallet(connection.publicKey);
  return provider;
}

function setAction(message, kind = '') {
  const element = $('#action-result');
  element.textContent = message;
  element.className = `action-result ${kind}`;
  element.hidden = !message;
}

function renderHistory(result) {
  const snapshots = Array.isArray(result?.data) ? result.data : [];
  $('#history-list').innerHTML = snapshots.map((snapshot) => {
    const fingerprint = typeof snapshot?.fingerprint === 'string' ? snapshot.fingerprint : '';
    const recordId = typeof snapshot?.id === 'string' ? snapshot.id : '';
    const fingerprintLabel = fingerprint ? `${escapeHtml(fingerprint.slice(0, 14))}…` : 'Fingerprint missing';
    if (!recordId) return `<div class="history-row"><span class="history-mark">!</span><span class="history-main"><strong>Incomplete snapshot record</strong><small>${escapeHtml(fingerprintLabel)}</small></span></div>`;
    return `<button class="history-row" type="button" data-snapshot-id="${escapeHtml(recordId)}"><span class="history-mark">${snapshot.solanaRegistration ? '✓' : '◈'}</span><span class="history-main"><strong>${escapeHtml(formatDate(snapshot.recordedAt || snapshot.retrievedAt))}</strong><small>${escapeHtml(snapshot.count)} assets · ${snapshot.solanaRegistration ? 'Registered on Devnet' : 'Not registered'}</small></span><code>${fingerprintLabel}</code><span class="history-arrow">→</span></button>`;
  }).join('') || '<div class="empty-state compact">No saved snapshots yet. Create one to begin an audit trail.</div>';
  $('#history-list').querySelectorAll('[data-snapshot-id]').forEach((button) => button.addEventListener('click', () => loadSnapshot(button.dataset.snapshotId)));
}

async function loadSnapshot(id) {
  try {
    setAction('Loading saved snapshot…');
    renderSnapshot(await request(`/api/snapshots/${encodeURIComponent(id)}`));
    setAction('Snapshot loaded. You can verify it or register its fingerprint on Devnet.');
  } catch (error) { setAction(error.message, 'error'); }
}

async function refreshHistory() {
  $('#history-list').innerHTML = '<div class="empty-state compact">Loading saved snapshots…</div>';
  try {
    const result = await request('/api/snapshots/solana?limit=5');
    renderHistory(result);
  } catch (error) {
    $('#history-list').innerHTML = `<div class="empty-state compact">Could not load snapshot history: ${escapeHtml(error.message)}</div>`;
  }
}

async function loadDashboard() {
  $('#connection-label').textContent = 'Connecting';
  const [marketResult, mediaResult] = await Promise.allSettled([
    request('/api/markets/solana?currency=usd&page=1&perPage=25'),
    request('/api/media/solana?currency=usd&page=1&perPage=5'),
  ]);
  if (marketResult.status === 'fulfilled') {
    renderMarket(marketResult.value);
    $('#connection-label').textContent = 'Live data';
  } else {
    $('#connection-label').textContent = 'Market unavailable';
    $('#market-rows').innerHTML = `<tr><td colspan="5" class="empty-state">${escapeHtml(marketResult.reason.message)}</td></tr>`;
    setNotice('Market data could not load. Check the server and CoinGecko configuration.');
  }
  if (mediaResult.status === 'fulfilled') {
    state.media = mediaResult.value;
    renderMedia();
  } else {
    $('#media-list').innerHTML = `<div class="empty-state">${escapeHtml(mediaResult.reason.message)}</div>`;
    $('#connection-label').textContent = marketResult.status === 'fulfilled' ? 'Live data · media unavailable' : 'API unavailable';
  }
  await refreshHistory();
}

document.querySelectorAll('[data-media-tab]').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('[data-media-tab]').forEach((tab) => tab.classList.toggle('active', tab === button));
  state.mediaTab = button.dataset.mediaTab;
  renderMedia();
}));

$('#refresh-button').addEventListener('click', loadDashboard);
$('#refresh-history').addEventListener('click', refreshHistory);

$('#connect-phantom').addEventListener('click', async () => {
  try {
    await connectPhantom();
  } catch (error) {
    $('#phantom-wallet-status').textContent = error.message || 'Could not connect to Phantom.';
  }
});

const initialPhantomProvider = getPhantomProvider();
if (initialPhantomProvider) {
  state.phantomProvider = initialPhantomProvider;
  initialPhantomProvider.on('disconnect', () => updatePhantomWallet(null));
  initialPhantomProvider.on('accountChanged', (publicKey) => updatePhantomWallet(publicKey));
  connectPhantom({ onlyIfTrusted: true }).catch(() => {});
}

$('#create-snapshot').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  setAction('Fetching and saving a fresh market snapshot…');
  try {
    const createdSnapshot = await request('/api/snapshots/solana', {
      method: 'POST',
      body: JSON.stringify({ currency: 'usd', page: 1, perPage: Number($('#snapshot-page-size').value) }),
    });
    // The create endpoint returns the fingerprint and metadata. Verification
    // also needs the stored marketData, so load the complete record by ID.
    renderSnapshot(createdSnapshot);
    const snapshot = await request(`/api/snapshots/${encodeURIComponent(createdSnapshot.id)}`);
    renderSnapshot(snapshot);
    setAction(`Snapshot saved with SHA-256 fingerprint ${snapshot.fingerprint}.`);
    await refreshHistory();
  } catch (error) { setAction(error.message, 'error'); }
  finally { button.disabled = false; }
});

$('#register-snapshot').addEventListener('click', async (event) => {
  if (!state.snapshot || !state.walletAddress || !state.phantomProvider) return;
  const button = event.currentTarget;
  button.disabled = true;
  setAction('Preparing the snapshot fingerprint transaction for Phantom…');
  try {
    const prepared = await request(`/api/snapshots/${encodeURIComponent(state.snapshot.id)}/register/prepare`, {
      method: 'POST',
      body: JSON.stringify({ walletAddress: state.walletAddress }),
    });

    let result = prepared;
    if (!prepared.alreadyRegistered) {
      setAction('Review and approve the fingerprint memo transaction in Phantom.');
      const phantomResult = await state.phantomProvider.request({
        method: 'signAndSendTransaction',
        params: { message: prepared.transactionBase58 },
      });
      const signature = typeof phantomResult === 'string' ? phantomResult : phantomResult?.signature;
      if (typeof signature !== 'string') throw new Error('Phantom did not return a transaction signature.');

      setAction('Transaction sent. Waiting for Devnet finalization…');
      for (let attempt = 0; attempt < 12; attempt += 1) {
        try {
          result = await request(`/api/snapshots/${encodeURIComponent(state.snapshot.id)}/register/confirm`, {
            method: 'POST',
            body: JSON.stringify({ signature }),
          });
          break;
        } catch (error) {
          if (error.status !== 409 || attempt === 11) throw error;
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }
    }

    state.snapshot.solanaRegistration = result;
    renderSnapshot(state.snapshot);
    setAction(`${result.alreadyRegistered ? 'Already registered' : 'Registered'} on ${result.cluster}: ${result.transactionSignature}`);
    if (safeUrl(result.explorerUrl)) setAction(`${result.alreadyRegistered ? 'Already registered' : 'Registered'} on ${result.cluster}: ${result.transactionSignature} · Explorer: ${result.explorerUrl}`);
    await refreshHistory();
  } catch (error) {
    button.disabled = false;
    setAction(error.message || 'Phantom registration failed.', 'error');
  }
});

$('#verify-snapshot').addEventListener('click', async (event) => {
  if (!state.snapshot?.marketData) return;
  const button = event.currentTarget;
  button.disabled = true;
  setAction('Checking the saved content against its fingerprint and registration…');
  try {
    const snapshot = state.snapshot;
    const snapshotData = {
      source: snapshot.source, category: snapshot.category, currency: snapshot.currency,
      page: snapshot.page, perPage: snapshot.perPage, count: snapshot.count,
      retrievedAt: snapshot.retrievedAt, marketData: snapshot.marketData,
    };
    if (snapshot.attribution) snapshotData.attribution = snapshot.attribution;
    const result = await request(`/api/snapshots/${encodeURIComponent(snapshot.id)}/verify`, {
      method: 'POST', body: JSON.stringify({ snapshotData }),
    });
    const message = result.verified
      ? `Verified: the saved data matches its SHA-256 fingerprint${result.registered ? ' and Solana record' : ''}.`
      : `Verification did not match. Data fingerprint match: ${Boolean(result.fingerprintMatches)}; registered on Solana: ${Boolean(result.registered)}.`;
    setAction(message, result.verified ? 'success' : 'error');
  } catch (error) { setAction(error.message, 'error'); }
  finally { button.disabled = false; }
});

$('#transaction-verification-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = $('#verify-transaction-button');
  const resultElement = $('#transaction-verification-result');
  const signature = $('#transaction-signature').value.trim();
  button.disabled = true;
  resultElement.hidden = false;
  resultElement.className = 'transaction-verification-result';
  resultElement.textContent = 'Looking up the transaction on Solana Devnet…';

  try {
    const result = await request('/api/verification/transaction', {
      method: 'POST',
      body: JSON.stringify({ signature }),
    });
    const statusClass = result.status === 'verified'
      ? 'verified'
      : result.status === 'not_verified'
        ? 'not-verified'
        : 'unable-to-verify';
    const statusLabel = result.status === 'verified'
      ? 'Verified'
      : result.status === 'not_verified'
        ? 'Not verified'
        : 'Unable to verify';
    const explorerUrl = safeUrl(result.explorerUrl);
    const details = [
      result.snapshot?.id ? `<div>Snapshot ID: <code>${escapeHtml(result.snapshot.id)}</code></div>` : '',
      result.snapshot?.retrievedAt ? `<div>Retrieved: ${escapeHtml(formatDate(result.snapshot.retrievedAt))}</div>` : '',
      result.authorityAddress ? `<div>CryptInfo Devnet wallet: <code>${escapeHtml(result.authorityAddress)}</code></div>` : '',
      typeof result.fingerprintMatches === 'boolean'
        ? `<div>Snapshot fingerprint matches transaction: <strong>${result.fingerprintMatches ? 'Yes' : 'No'}</strong></div>`
        : '',
      typeof result.storedFingerprintMatches === 'boolean' && !result.storedFingerprintMatches
        ? '<div>The fingerprint field saved in MongoDB differs from the Devnet record.</div>'
        : '',
      explorerUrl ? `<div><a href="${escapeHtml(explorerUrl)}" target="_blank" rel="noopener noreferrer">View Devnet transaction</a></div>` : '',
    ].filter(Boolean).join('');

    resultElement.className = `transaction-verification-result ${statusClass}`;
    resultElement.innerHTML = `<strong>${statusLabel}</strong><p>${escapeHtml(result.message || 'Verification completed.')}</p>${details ? `<div class="verification-result-meta">${details}</div>` : ''}`;
  } catch (error) {
    const resultClass = error.status === 503 || error.status === 429 ? 'unable-to-verify' : 'not-verified';
    resultElement.className = `transaction-verification-result ${resultClass}`;
    resultElement.innerHTML = `<strong>${resultElement.classList.contains('unable-to-verify') ? 'Unable to verify' : 'Not verified'}</strong><p>${escapeHtml(error.message)}</p>`;
  } finally {
    button.disabled = false;
    form.querySelector('input').focus();
  }
});

loadDashboard();
