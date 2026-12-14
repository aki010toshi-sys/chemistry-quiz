"use strict";
const byId = id => document.getElementById(id);
const exam = byId("exam");
const session = byId("session");
const year = byId("year");
const topic = byId("topic");
const question = byId("question");
const options = byId("options");
const feedback = byId("feedback");
const source = byId("source");
const next = byId("next");
let queue = [];
let pool = [];
let previous;
let answered = 0;
let correct = 0;
const reviews = new Map();
const attempts = [];
const roundSize = 20;
const questionIndexes = new Map(bank.map((item, index) => [item, index]));
const analysisUrl = "../../api/chemistry-quiz/analysis";
let analysisCsrf = "";
let round = 0;
let lastRequest = Promise.resolve();

const historyKey = "chemistry-quiz.advice.v1";

function readAdvice() {
  try {
    const entries = JSON.parse(localStorage.getItem(historyKey));
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
}

function renderAdviceHistory() {
  const list = byId("advice-entries");
  list.replaceChildren();
  const entries = readAdvice();
  if (!entries.length) list.textContent = "保存されたアドバイスはありません。";
  for (const entry of entries) {
    const details = document.createElement("details");
    const title = document.createElement("summary");
    const body = document.createElement("p");
    title.textContent = `${new Date(entry.date).toLocaleString("ja-JP")} · ${entry.score}/20問 正解`;
    body.textContent = entry.analysis;
    body.style.whiteSpace = "pre-wrap";
    details.append(title, body);
    list.append(details);
  }
}

function saveAdvice(entry) {
  try {
    localStorage.setItem(historyKey, JSON.stringify([entry, ...readAdvice()]));
    renderAdviceHistory();
    return true;
  } catch {
    return false;
  }
}

async function loadAnalysisAccess() {
  try {
    const response = await fetch(analysisUrl, { cache: "no-store" });
    if (response.ok) ({ csrf: analysisCsrf } = await response.json());
  } catch {
    // The score is available offline.
  }
}

const analysisAccess = loadAnalysisAccess();

async function analyzeRound() {
  const current = round;
  const batch = [...attempts];
  const score = correct;
  const date = new Date().toISOString();
  await analysisAccess;
  if (!analysisCsrf) return;
  if (current === round) {
    byId("analysis-panel").hidden = false;
    byId("analyze").hidden = true;
    byId("analysis-status").textContent = "分析中…";
  }
  lastRequest = lastRequest.then(async () => {
    try {
      const response = await fetch(analysisUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF": analysisCsrf },
        body: JSON.stringify({ attempts: batch })
      });
      if (!response.ok) throw new Error("Analysis unavailable");
      const { analysis } = await response.json();
      if (typeof analysis !== "string" || !analysis.trim()) throw new Error("Empty analysis");
      const saved = saveAdvice({ date, score, analysis });
      if (current !== round) return;
      byId("analysis-result").textContent = analysis;
      byId("analysis-status").textContent = saved ? "アドバイスを保存しました。" : "分析は完了しましたが、このブラウザに保存できませんでした。";
    } catch {
      if (current !== round) return;
      byId("analysis-status").textContent = "分析できませんでした。";
      byId("analyze").hidden = false;
    }
  });
}

function showResults() {
  byId("quiz").hidden = true;
  byId("summary").hidden = false;
  byId("score").textContent = `${correct} / ${roundSize}問 正解`;
  const chart = byId("chart");
  chart.replaceChildren();
  for (let start = 0; start < roundSize; start += 5) {
    const label = document.createElement("label");
    const bar = document.createElement("progress");
    const hits = attempts.slice(start, start + 5).filter(attempt => attempt.correct).length;
    label.textContent = `${start + 1}〜${start + 5}問目　${hits * 20}%`;
    bar.max = 5;
    bar.value = hits;
    label.append(bar);
    chart.append(label);
  }
  const repeated = attempts.filter(attempt => attempt.review);
  byId("review-score").textContent = repeated.length
    ? `解き直しは ${repeated.filter(attempt => attempt.correct).length} / ${repeated.length}問 正解`
    : "今回の解き直しは0問です。";
  byId("summary-title").focus();
  void analyzeRound();
}

byId("analyze").addEventListener("click", analyzeRound);

function shuffle(items) {
  const result = [...items];
  for (let position = result.length - 1; position > 0; position--) {
    const other = Math.floor(Math.random() * (position + 1));
    [result[position], result[other]] = [result[other], result[position]];
  }
  return result;
}

function updateStats() {
  byId("stats").textContent = `${answered}/20問解答 · ${correct}問正解`;
}

function showQuestion(moveFocus = false) {
  options.replaceChildren();
  feedback.hidden = true;
  source.hidden = true;
  next.disabled = true;
  next.textContent = "次の問題";
  if (!pool.length) {
    byId("tag").textContent = "該当なし";
    byId("count").textContent = "0問";
    question.textContent = "この条件に合う問題はありません。";
    return;
  }
  const due = [...reviews].find(([item, review]) =>
    review.due <= answered && item !== previous && pool.includes(item));
  if (!queue.length) {
    queue = shuffle(pool);
    if (queue.length > 1 && queue[0] === previous) {
      queue.push(queue.shift());
    }
  }
  const item = due ? due[0] : queue.shift();
  const review = reviews.get(item);
  if (review && review.due > answered) {
    const freshIndex = queue.findIndex(candidate => !reviews.has(candidate));
    if (freshIndex >= 0) {
      queue.push(item);
      const [fresh] = queue.splice(freshIndex, 1);
      renderQuestion(fresh, false, moveFocus);
      return;
    }
  }
  renderQuestion(item, Boolean(due), moveFocus);
}

function renderQuestion(item, isReview, moveFocus) {
  previous = item;
  byId("tag").textContent = `${item.year}年度 · ${item.exam} · ${item.session} · ${item.topic}${isReview ? " · 復習" : ""}`;
  byId("count").textContent = `対象 ${pool.length}問`;
  question.textContent = item.prompt;
  if (moveFocus) question.focus();

  for (const choice of [{ value: true, label: "○ 正しい" }, { value: false, label: "× 誤り" }, { value: null, label: "わからない" }]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice";
    button.textContent = choice.label;
    button.dataset.answer = String(choice.value);
    button.addEventListener("click", () => {
      const wasCorrect = choice.value === item.answer;
      answered++;
      correct += Number(wasCorrect);
      updateStats();
      for (const candidate of options.children) {
        candidate.disabled = true;
        if (candidate.dataset.answer === String(item.answer)) candidate.classList.add("correct");
      }
      if (!wasCorrect) {
        button.classList.add("wrong");
        reviews.set(item, { due: answered + 3, passes: 0 });
      }
      if (wasCorrect && isReview) {
        if (reviews.get(item).passes === 0) {
          reviews.set(item, { due: answered + 8, passes: 1 });
        } else {
          reviews.delete(item);
        }
      }
      attempts.push({ index: questionIndexes.get(item), selected: choice.value, review: isReview, correct: wasCorrect });
      next.disabled = false;
      if (answered === roundSize) next.textContent = "結果を見る";
      byId("result").textContent = wasCorrect ? "正解" : `${choice.value === null ? "わからない" : "不正解"} · 正解は ${item.answer ? "○" : "×"}`;
      byId("explanation").textContent = item.explanation;
      byId("detail").textContent = item.detail;
      source.href = item.url;
      source.textContent = `元の設問を確認（${item.reference}）`;
      source.hidden = false;
      feedback.hidden = false;
      next.focus();
    }, { once: true });
    options.append(button);
  }
}

function applyFilters() {
  pool = bank.filter(item => (!exam.value || item.exam === exam.value)
    && (!year.value || item.year === Number(year.value))
    && (!session.value || (session.value === "main"
      ? item.session === "本試験" || item.session === "第1日程"
      : item.session.startsWith("追・") || item.session.startsWith("第2日程")))
    && (!topic.value || item.topic === topic.value));
  byId("start").disabled = !pool.length;
  byId("availability").textContent = pool.length ? `対象 ${pool.length}問 · 1セット20問` : "この条件に合う問題はありません。";
}

for (const name of ["理論化学", "無機化学", "有機化学", "高分子化学"]) {
  topic.add(new Option(name));
}
for (const value of [...new Set(bank.map(item => item.year))].sort((a, b) => b - a)) {
  year.add(new Option(`${value}年度`, String(value)));
}
for (const filter of [exam, year, session, topic]) filter.addEventListener("change", applyFilters);
function startRound() {
  if (!pool.length) return;
  round++;
  queue = [];
  previous = undefined;
  answered = 0;
  correct = 0;
  attempts.length = 0;
  reviews.clear();
  byId("analysis-panel").hidden = true;
  byId("analysis-result").textContent = "";
  byId("summary").hidden = true;
  byId("menu").hidden = true;
  byId("quiz").hidden = false;
  updateStats();
  showQuestion(true);
}

next.addEventListener("click", () => {
  if (answered === roundSize) showResults();
  else showQuestion(true);
});
byId("start").addEventListener("click", startRound);
byId("retry").addEventListener("click", startRound);
byId("back").addEventListener("click", () => {
  round++;
  byId("summary").hidden = true;
  byId("menu").hidden = false;
  byId("stats").textContent = "";
  byId("start").focus();
});
applyFilters();

renderAdviceHistory();
