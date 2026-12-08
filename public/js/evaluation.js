// public/js/evaluation.js
// Shows eval/results.json (via GET /api/evaluation) as cards, a table and two charts.

const pct = (x) => (x === null || x === undefined ? 'n/a' : (x * 100).toFixed(1) + '%');

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  Object.assign(node, attrs);
  if (text !== undefined) node.textContent = text;
  return node;
}

function card(label, value, note) {
  const box = el('div', { className: 'eval-card' });
  box.append(el('div', { className: 'label' }, label), el('div', { className: 'value' }, value));
  if (note) box.append(el('div', { className: 'note' }, note));
  return box;
}

function showNotice(text, kind) {
  const notice = document.getElementById('eval-notice');
  notice.textContent = text;
  notice.className = 'ai-notice ' + kind;
  notice.hidden = false;
}

function render(data) {
  const s = data.summary;
  const ai = s.methods[0];
  const t = data.testSet;

  document.getElementById('eval-subtitle').textContent =
    `Model: ${data.model} (${data.provider}) · run on ${new Date(data.createdAt).toLocaleString()}`;
  document.getElementById('eval-size').textContent =
    `${s.usersSucceeded} users, ${s.labelsEvaluated} labelled movies, k = ${s.k}`;

  if (data.isMock) {
    showNotice('These numbers come from the MOCK provider used for testing, not from a real AI model. '
      + 'Run "npm run eval" with a real API key before submitting.', 'ai-notice-warn');
  } else if (s.usersFailed) {
    showNotice(`${s.usersFailed} of ${s.usersEvaluated} requests failed and are left out of every method's numbers.`, 'ai-notice-info');
  }

  // Summary cards
  const cards = document.getElementById('eval-cards');
  cards.append(
    card('Precision@10 (AI)', pct(ai.precisionAtK), 'share of the 10 picks the user went on to like'),
    card('Recall@10 (AI)', pct(ai.recallAtK), 'share of the liked movies found'),
    card('Hallucination rate', pct(s.hallucination.itemRate),
      `${s.hallucination.itemsHallucinated} of ${s.hallucination.itemsReturned} picks not backed by our database`),
    card('Latency', `${s.latencyMs.mean} ms`, `median ${s.latencyMs.p50} ms · 95th percentile ${s.latencyMs.p95} ms`),
    card('Cost per 100 requests', s.costPer100RequestsUsd === null ? 'n/a' : '$' + s.costPer100RequestsUsd.toFixed(4),
      `about ${s.tokens.meanInput} input + ${s.tokens.meanOutput} output tokens each`),
  );

  // Table
  const tbody = document.querySelector('#eval-table tbody');
  for (const m of s.methods) {
    const tr = el('tr');
    tr.append(el('td', {}, m.method), el('td', {}, pct(m.precisionAtK)), el('td', {}, pct(m.recallAtK)),
      el('td', {}, String(m.totalHits)), el('td', {}, `${m.usersWithAHit} / ${s.usersSucceeded}`));
    tbody.append(tr);
  }

  // Chart 1: precision and recall per method
  Chart.defaults.color = '#ccc';
  Chart.defaults.borderColor = '#2c2c2c';
  new Chart(document.getElementById('metrics-chart'), {
    type: 'bar',
    data: {
      labels: s.methods.map((m) => m.method),
      datasets: [
        { label: 'Precision@10', data: s.methods.map((m) => m.precisionAtK * 100), backgroundColor: '#c52b32' },
        { label: 'Recall@10', data: s.methods.map((m) => m.recallAtK * 100), backgroundColor: '#6f8fb3' },
      ],
    },
    options: {
      maintainAspectRatio: false,
      plugins: { title: { display: true, text: `AI vs. baselines on ${s.usersSucceeded} test users (%)` } },
      scales: { y: { beginAtZero: true, title: { display: true, text: '%' } } },
    },
  });

  // Chart 2: latency of every request
  const okUsers = data.perUser.filter((r) => r.ok);
  new Chart(document.getElementById('latency-chart'), {
    type: 'bar',
    data: {
      labels: okUsers.map((r) => 'user ' + r.userId),
      datasets: [{ label: 'Latency (ms)', data: okUsers.map((r) => r.latencyMs), backgroundColor: '#a83250' }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: { title: { display: true, text: `Latency per request (mean ${s.latencyMs.mean} ms)` }, legend: { display: false } },
      scales: { y: { beginAtZero: true, title: { display: true, text: 'ms' } }, x: { ticks: { display: false } } },
    },
  });

  // Wrong answers
  const hallBox = document.getElementById('eval-hallucinations');
  if (data.examples.hallucinations.length) {
    for (const h of data.examples.hallucinations) {
      const box = el('div', { className: 'eval-example' });
      box.append(el('strong', {}, `User ${h.userId}: ${h.problem}. `),
        document.createTextNode(`The model answered id ${h.movieId} "${h.title ?? '(no title)'}"`
          + (h.dbTitle ? `, but in our database id ${h.movieId} is "${h.dbTitle}".` : '.')
          + ' It was removed before the user saw it.'));
      hallBox.append(box);
    }
  } else {
    hallBox.append(el('div', { className: 'eval-example' },
      'No hallucinated picks in this run: every id and title the model returned matched the candidate list.'));
  }

  const missBox = document.getElementById('eval-misses');
  for (const m of data.examples.misses) {
    const box = el('div', { className: 'eval-example' });
    box.append(el('strong', {}, `A miss — user ${m.userId}: `),
      document.createTextNode(`AI suggested ${m.aiPicks.join(', ')}; the user actually went on to like ${m.userActuallyLiked.join(', ')}.`));
    missBox.append(box);
  }

  if (data.examples.hit) {
    const box = el('div', { className: 'eval-example' });
    box.append(el('strong', {}, `A hit — user ${data.examples.hit.userId}: `));
    box.append(document.createTextNode(data.examples.hit.hits.map((h) => `${h.title} ("${h.reason}")`).join('; ')));
    document.getElementById('eval-hit').append(box);
  }

  // Method
  const method = document.getElementById('eval-method');
  [
    `Data: ${t.source}. Test set (${t.file}): ${t.selection}.`,
    `Split: ${t.split}.`,
    `Label: ${t.label}. A recommendation is a hit when it is one of these labels.`,
    'Precision@10 = hits ÷ 10. Recall@10 = hits ÷ number of labels. Both are averaged over users.',
    'The AI may only pick from a candidate list built from our database (most-rated movies in the user\'s top genres). '
      + `On average ${pct(s.meanCandidateCoverage)} of a user's labels were in that list, which caps how high recall can go.`,
    'Hallucination: a pick whose id is not in our database or the candidate list, or whose title does not match the id.',
    'Latency is measured on the server around each AI call. Cost = tokens × the provider\'s price per million tokens'
      + (s.pricesUsed ? ` ($${s.pricesUsed.inputPerMillionTokens} input / $${s.pricesUsed.outputPerMillionTokens} output).` : '.'),
  ].forEach((line) => method.append(el('li', {}, line)));

  document.getElementById('eval-content').hidden = false;
}

fetch('/api/evaluation')
  .then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load the evaluation results.');
    render(data);
  })
  .catch((error) => {
    document.getElementById('eval-subtitle').textContent = '';
    showNotice(error.message, 'ai-notice-warn');
  });
