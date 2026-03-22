/* ═══════════════════════════════════════════════
   SentiAI — Frontend JavaScript
   ═══════════════════════════════════════════════ */

const API = 'http://localhost:5000/api';
let history = [];

// ── Sample texts ─────────────────────────────────────────────────────────────
const SAMPLES = {
  positive: "I absolutely love this product! The quality is outstanding and the customer service team was incredibly helpful and friendly. Best purchase I've made all year! 😊💯",
  negative: "Terrible experience from start to finish. The product arrived broken, customer support was rude and unhelpful, and I've been waiting 3 weeks for a refund. Complete waste of money. 😡👎",
  neutral:  "I received the package on Tuesday. The item matches the description. Shipping took about 5 days. I haven't tried all the features yet. It seems okay for the price."
};

// ── Tab switching ─────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(el => el.classList.remove('active'));
  document.getElementById(`panel-${tab}`).classList.add('active');
  document.getElementById(`tab-${tab}`).classList.add('active');
  if (tab === 'history') renderHistory();
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function updateCharCount(ta) {
  document.getElementById('char-count').textContent =
    `${ta.value.length.toLocaleString()} / 10,000`;
}

function loadSample(type) {
  const ta = document.getElementById('text-input');
  ta.value = SAMPLES[type];
  updateCharCount(ta);
}

function clearAll() {
  document.getElementById('text-input').value = '';
  document.getElementById('char-count').textContent = '0 / 10,000';
  document.getElementById('results-section').classList.add('hidden');
}

function showToast(msg, ms = 3000) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), ms);
}

function setLoading(btnId, spinnerId, loading) {
  const btn = document.getElementById(btnId);
  const spinner = btn.querySelector('.btn-spinner');
  const text = btn.querySelector('.btn-text');
  btn.disabled = loading;
  spinner.classList.toggle('hidden', !loading);
  text.style.opacity = loading ? '0.5' : '1';
}

function badgeClass(label) {
  return { positive: 'badge-positive', negative: 'badge-negative', neutral: 'badge-neutral' }[label] || 'badge-neutral';
}

function labelColor(label) {
  return { positive: 'var(--teal)', negative: 'var(--pink)', neutral: 'var(--purple)' }[label] || 'var(--purple)';
}

function sentimentEmoji(label) {
  return { positive: '😊', negative: '😞', neutral: '😐' }[label] || '😐';
}

function animateBar(el, pct, delay = 0) {
  setTimeout(() => { el.style.width = pct + '%'; }, delay);
}

function animateRing(pct, delay = 0) {
  const circ = 2 * Math.PI * 50; // r=50
  setTimeout(() => {
    const offset = circ * (1 - pct / 100);
    document.getElementById('ring-progress').style.strokeDashoffset = offset;
    document.getElementById('ring-score').textContent = Math.round(pct) + '%';
  }, delay);
}

// ── Main Analysis ─────────────────────────────────────────────────────────────
async function analyzeSingle() {
  const text = document.getElementById('text-input').value.trim();
  if (!text) { showToast('⚠️ Please enter some text first'); return; }

  setLoading('analyze-btn', 'btn-spinner', true);

  try {
    const res = await fetch(`${API}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Server error'); }
    const data = await res.json();
    renderResults(data);

    // Save to history
    history.unshift({ text: text.slice(0, 120), label: data.sentiment.label, confidence: data.sentiment.confidence, time: new Date() });
    if (history.length > 30) history.pop();

  } catch (err) {
    showToast(`❌ Error: ${err.message}`);
  } finally {
    setLoading('analyze-btn', 'btn-spinner', false);
  }
}

// ── Render Results ────────────────────────────────────────────────────────────
function renderResults(d) {
  const s = d.sentiment;
  const section = document.getElementById('results-section');
  section.classList.remove('hidden');

  // Banner
  const banner = document.getElementById('sentiment-banner');
  banner.style.borderColor = `${labelColor(s.label)}44`;
  banner.style.boxShadow = `0 0 30px ${labelColor(s.label)}15`;

  const emoji = sentimentEmoji(s.label);
  document.getElementById('sent-emoji').textContent = emoji;
  const lbl = document.getElementById('sent-label');
  lbl.textContent = s.label.charAt(0).toUpperCase() + s.label.slice(1);
  lbl.style.color = labelColor(s.label);
  document.getElementById('sent-sub').textContent = `Ensemble confidence: ${s.confidence}%`;

  animateRing(s.confidence, 200);

  // Score cards
  const pos = Math.round(s.vader.positive * 100);
  const neg = Math.round(s.vader.negative * 100);
  const neu = Math.round(s.vader.neutral * 100);
  document.getElementById('score-pos').textContent = pos + '%';
  document.getElementById('score-neg').textContent = neg + '%';
  document.getElementById('score-neu').textContent = neu + '%';
  animateBar(document.getElementById('bar-pos'), pos, 300);
  animateBar(document.getElementById('bar-neg'), neg, 400);
  animateBar(document.getElementById('bar-neu'), neu, 500);

  // Model breakdown
  document.getElementById('vader-label').textContent = s.vader.label;
  document.getElementById('vader-label').className = `model-badge ${badgeClass(s.vader.label)}`;
  document.getElementById('vader-score').textContent = s.vader.compound.toFixed(3);

  document.getElementById('tb-label').textContent = s.textblob.label;
  document.getElementById('tb-label').className = `model-badge ${badgeClass(s.textblob.label)}`;
  document.getElementById('tb-score').textContent = s.textblob.polarity.toFixed(3);
  document.getElementById('tb-subj').textContent = s.textblob.subjectivity.toFixed(3);

  document.getElementById('ens-label').textContent = s.label;
  document.getElementById('ens-score').textContent = s.compound.toFixed(3);

  // Stats
  const stats = d.stats;
  document.getElementById('stats-grid').innerHTML = `
    <div class="stat-item"><div class="stat-value">${stats.word_count}</div><div class="stat-label">Words</div></div>
    <div class="stat-item"><div class="stat-value">${stats.char_count}</div><div class="stat-label">Characters</div></div>
    <div class="stat-item"><div class="stat-value">${stats.sentence_count}</div><div class="stat-label">Sentences</div></div>
    <div class="stat-item"><div class="stat-value">${stats.avg_word_len}</div><div class="stat-label">Avg Word Len</div></div>
  `;

  // Emotions
  const emotionColors = [
    '#00d4aa','#f472b6','#a78bfa','#fbbf24','#34d399','#60a5fa','#f97316','#e879f9'
  ];
  const emotionHTML = Object.entries(d.emotions)
    .sort((a, b) => b[1] - a[1])
    .map(([name, val], i) => {
      const pct = Math.round(val * 100);
      const col = emotionColors[i % emotionColors.length];
      return `
        <div class="emotion-row">
          <div class="emotion-name">${EMOTION_ICONS[name] || '▸'} ${name.charAt(0).toUpperCase()+name.slice(1)}</div>
          <div class="emotion-track">
            <div class="emotion-fill" id="eFill-${name}" style="background:${col};width:0"></div>
          </div>
          <div class="emotion-pct">${pct}%</div>
        </div>`;
    }).join('');
  document.getElementById('emotion-bars').innerHTML = emotionHTML;
  // Animate after paint
  setTimeout(() => {
    Object.entries(d.emotions).forEach(([name, val]) => {
      const el = document.getElementById(`eFill-${name}`);
      if (el) el.style.width = Math.round(val * 100) + '%';
    });
  }, 200);

  // Sentences
  const sents = d.sentences;
  document.getElementById('sentence-list').innerHTML = sents.length
    ? sents.map((s, i) => `
        <div class="sent-item s-${s.label}">
          <div class="sent-text">${escHtml(s.sentence)}</div>
          <div class="sent-meta">
            <span class="model-badge ${badgeClass(s.label)}">${s.label}</span><br/>
            <span class="sent-score" style="margin-top:4px;display:block">Score: ${s.vader_compound.toFixed(2)}</span>
          </div>
        </div>`).join('')
    : '<p style="color:var(--text-3);font-size:.85rem">No sentences found.</p>';

  // Keywords
  const kwHTML = d.keywords.map(k => {
    const cls = { positive:'kw-pos', negative:'kw-neg', neutral:'kw-neu' }[k.sentiment] || 'kw-neu';
    return `<span class="kw-chip ${cls}">${escHtml(k.word)}<span class="kw-count">×${k.count}</span></span>`;
  }).join('');
  document.getElementById('keyword-cloud').innerHTML = kwHTML || '<p style="color:var(--text-3)">No keywords extracted.</p>';

  // Aspects
  const aspects = d.aspects;
  const aspectCard = document.getElementById('aspects-card');
  if (Object.keys(aspects).length) {
    aspectCard.style.display = 'block';
    document.getElementById('aspect-chips').innerHTML = Object.entries(aspects).map(([aspect, label]) => `
      <div class="aspect-chip">
        <span class="aspect-dot dot-${label}"></span>
        <span class="aspect-name">${aspect}</span>
        <span class="model-badge ${badgeClass(label)}">${label}</span>
      </div>`).join('');
  } else {
    aspectCard.style.display = 'none';
  }

  // Word cloud
  const wcCard = document.getElementById('wc-card');
  if (d.wordcloud) {
    wcCard.style.display = 'block';
    document.getElementById('wordcloud-img').src = `data:image/png;base64,${d.wordcloud}`;
  } else {
    wcCard.style.display = 'none';
  }

  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const EMOTION_ICONS = {
  joy:'😄', anger:'😡', sadness:'😢', fear:'😨',
  surprise:'😲', trust:'🤝', anticipation:'🔮', disgust:'🤢'
};

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Batch Analysis ────────────────────────────────────────────────────────────
document.getElementById('batch-input').addEventListener('input', function() {
  const lines = this.value.split('\n').filter(l => l.trim()).length;
  document.getElementById('batch-count').textContent = `${lines} line${lines !== 1 ? 's' : ''}`;
});

async function analyzeBatch() {
  const raw = document.getElementById('batch-input').value;
  const texts = raw.split('\n').filter(l => l.trim());
  if (!texts.length) { showToast('⚠️ Please enter at least one text'); return; }
  if (texts.length > 50) { showToast('⚠️ Max 50 texts per batch'); return; }

  setLoading('batch-btn', 'btn-spinner', true);

  try {
    const res = await fetch(`${API}/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts })
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Server error'); }
    const data = await res.json();
    renderBatch(data);
  } catch (err) {
    showToast(`❌ Error: ${err.message}`);
  } finally {
    setLoading('batch-btn', 'btn-spinner', false);
  }
}

function renderBatch(data) {
  const wrap = document.getElementById('batch-results');
  wrap.classList.remove('hidden');

  const s = data.summary;
  document.getElementById('batch-summary').innerHTML = `
    <div class="batch-stat"><div class="batch-stat-val">${s.total}</div><div class="batch-stat-label">Total</div></div>
    <div class="batch-stat"><div class="batch-stat-val" style="color:var(--teal)">${s.positive}</div><div class="batch-stat-label">Positive</div></div>
    <div class="batch-stat"><div class="batch-stat-val" style="color:var(--pink)">${s.negative}</div><div class="batch-stat-label">Negative</div></div>
    <div class="batch-stat"><div class="batch-stat-val" style="color:var(--purple)">${s.neutral}</div><div class="batch-stat-label">Neutral</div></div>
    <div class="batch-stat"><div class="batch-stat-val">${s.avg_compound.toFixed(3)}</div><div class="batch-stat-label">Avg Score</div></div>
  `;

  document.getElementById('batch-list').innerHTML = data.results.map((r, i) => `
    <div class="batch-item" style="animation-delay:${i*30}ms">
      <span class="batch-num">#${r.index + 1}</span>
      <span class="batch-text">${escHtml(r.text || r.error || '')}</span>
      ${r.label ? `<span class="batch-badge model-badge ${badgeClass(r.label)}">${r.label}</span>` : ''}
      ${r.confidence !== undefined ? `<span class="batch-conf">${r.confidence}%</span>` : ''}
    </div>`).join('');

  wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── History ───────────────────────────────────────────────────────────────────
function renderHistory() {
  const list = document.getElementById('history-list');
  const empty = document.getElementById('history-empty');

  if (!history.length) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  list.innerHTML = history.map((item, i) => `
    <div class="history-item" onclick="loadFromHistory(${i})">
      <span class="history-text">${escHtml(item.text)}${item.text.length >= 120 ? '…' : ''}</span>
      <span class="model-badge ${badgeClass(item.label)}">${item.label}</span>
      <span class="history-time">${formatTime(item.time)}</span>
    </div>`).join('');
}

function loadFromHistory(i) {
  const item = history[i];
  if (!item) return;
  document.getElementById('text-input').value = item.text;
  updateCharCount(document.getElementById('text-input'));
  switchTab('single');
  analyzeSingle();
}

function clearHistory() {
  history = [];
  renderHistory();
  showToast('History cleared');
}

function formatTime(d) {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ── Keyboard shortcut ─────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    const activePanel = document.querySelector('.tab-content.active');
    if (activePanel?.id === 'panel-single') analyzeSingle();
    else if (activePanel?.id === 'panel-batch') analyzeBatch();
  }
});
