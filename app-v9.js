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
const mistakes = new Map();
const reviews = new Map();
const analysisInterval = 5;
let autoAnalysisDue = false;
const questionIndexes = new Map(bank.map((item, index) => [item, index]));
const analyze = byId("analyze");
const analysisStatus = byId("analysis-status");
const analysisResult = byId("analysis-result");
const analysisUrl = "../../api/chemistry-quiz/analysis";
let analysisCsrf = "";
let analysisPending = false;

function updateAnalysisButton() {
  analyze.disabled = analysisPending || mistakes.size === 0;
  analyze.textContent = `ChatGPTで誤答を分析（未分析 ${Math.min(mistakes.size, 25)}問）`;
}

async function loadAnalysisAccess() {
  try {
    const response = await fetch(analysisUrl, { cache: "no-store" });
    if (!response.ok) return;
    ({ csrf: analysisCsrf } = await response.json());
    byId("analysis-panel").hidden = !analysisCsrf;
    maybeAnalyze();
  } catch {
    // The public drill remains usable when analysis is unavailable.
  }
}

function maybeAnalyze() {
  if (autoAnalysisDue && analysisCsrf && !analysisPending && mistakes.size) {
    autoAnalysisDue = false;
    void analyzeMistakes();
  }
}

async function analyzeMistakes() {
  if (!analysisCsrf || analysisPending || !mistakes.size) return;
  const batch = [...mistakes].slice(-25);
  analysisPending = true;
  updateAnalysisButton();
  analysisStatus.textContent = "分析中…";

  try {
    const response = await fetch(analysisUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF": analysisCsrf },
      body: JSON.stringify({ mistakes: batch.map(([index]) => index) })
    });
    if (response.status === 401 || response.status === 403) {
      analysisStatus.textContent = "学習サイトに再ログインしてから、このページを開き直してください。";
      return;
    }
    if (!response.ok) throw new Error("Analysis unavailable");
    const { analysis } = await response.json();
    for (const [index, attempt] of batch) {
      if (mistakes.get(index) === attempt) mistakes.delete(index);
    }
    analysisResult.textContent = analysis;
    analysisStatus.textContent = "分析が完了しました。";
  } catch {
    analysisStatus.textContent = "分析を実行できませんでした。少し待ってからお試しください。";
  } finally {
    analysisPending = false;
    updateAnalysisButton();
    maybeAnalyze();
  }
}

analyze.addEventListener("click", analyzeMistakes);

function shuffle(items) {
  const result = [...items];
  for (let position = result.length - 1; position > 0; position--) {
    const other = Math.floor(Math.random() * (position + 1));
    [result[position], result[other]] = [result[other], result[position]];
  }
  return result;
}

function updateStats() {
  byId("stats").textContent = `${answered}問解答 · ${correct}問正解`;
}

function showQuestion(moveFocus = false) {
  options.replaceChildren();
  feedback.hidden = true;
  source.hidden = true;
  next.disabled = pool.length === 0;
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
        const index = questionIndexes.get(item);
        mistakes.delete(index);
        mistakes.set(index, answered);
        reviews.set(item, { due: answered + 3, passes: 0 });
        updateAnalysisButton();
      }
      if (wasCorrect && isReview) {
        if (reviews.get(item).passes === 0) {
          reviews.set(item, { due: answered + 8, passes: 1 });
        } else {
          reviews.delete(item);
        }
      }
      if (answered % analysisInterval === 0 && mistakes.size) {
        autoAnalysisDue = true;
        maybeAnalyze();
      }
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
  queue = [];
  showQuestion();
}

for (const name of ["理論化学", "無機化学", "有機化学", "高分子化学"]) {
  topic.add(new Option(name));
}
for (const value of [...new Set(bank.map(item => item.year))].sort((a, b) => b - a)) {
  year.add(new Option(`${value}年度`, String(value)));
}
for (const filter of [exam, year, session, topic]) filter.addEventListener("change", applyFilters);
next.addEventListener("click", () => showQuestion(true));
updateStats();
applyFilters();

void loadAnalysisAccess();
