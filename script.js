const STRINGS = 6;
const FRETS_SHOWN = 5;
const STRING_NAMES = ["E", "A", "D", "G", "B", "e"];
const pagesContainer = document.getElementById("pagesContainer");

// --- STATE MANAGEMENT ---
let chords = JSON.parse(localStorage.getItem("myChords")) || [];
let resolution = parseInt(localStorage.getItem("myRes")) || 8;
let strummingPattern =
  JSON.parse(localStorage.getItem("myStrumming")) || Array(16).fill("");
let chordSequence =
  JSON.parse(localStorage.getItem("mySequence")) || Array(16).fill(null);
let selectedLibraryIdx = null;
let editingIndex = null;
let currentStep = 0;
let timerId = null;
let bpm = 120;
let audioCtx = null;
let pages = JSON.parse(localStorage.getItem("myPages")) || [];
let pageIndex = 0;
let loop = false;

class PageObject {
  constructor(strummingPattern, chordSequence, resolution) {
    this.strummingPattern = [...strummingPattern];
    this.chordSequence = [...chordSequence];
    this.resolution = resolution;
  }
}

function changeLoopValue() {
  loop = !loop;
}

function initPages() {
  for (let i = 0; i < pages.length; i++) {
    const newDiv = document.createElement("div");
    newDiv.onclick = changePage;
    newDiv.innerText = i + 1;
    newDiv.classList.add("page-slide");
    pagesContainer.appendChild(newDiv);
  }
}

function addNewPage() {
  let newPage = new PageObject(
    strummingPattern
      .slice(0, resolution)
      .concat(Array(16 - resolution).fill("")),
    chordSequence,
    resolution,
  );
  pages.push(newPage);
  const newDiv = document.createElement("div");
  newDiv.onclick = changePage;
  newDiv.innerText = pages.length;
  newDiv.classList.add("page-slide");
  pagesContainer.appendChild(newDiv);
  localStorage.setItem("myPages", JSON.stringify(pages));
}

function changePage(event) {
  changePageIndex(parseInt(event.target.innerText) - 1);
}

function changePageIndex(newPageIndex) {
  let loadedPage = pages[newPageIndex];
  strummingPattern = [...loadedPage.strummingPattern];
  resolution = loadedPage.resolution;
  chordSequence = [...loadedPage.chordSequence];

  renderStrumming();
  renderChordLane();
  document.getElementById("resolution").value = resolution;
}

// --- AUDIO ---
function playTick(isDownbeat) {
  if (!audioCtx)
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(isDownbeat ? 880 : 440, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.1);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.1);
}

// --- TIMER / METRONOME ---
function toggleTimer() {
  const btn = document.getElementById("playBtn");
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
    btn.textContent = "Start";
    btn.classList.remove("playing");
  } else {
    currentStep = -1;
    pageIndex = 0;
    startInterval();
    btn.textContent = "Stop";
    btn.classList.add("playing");
  }
}

function startInterval() {
  if (timerId) clearInterval(timerId);
  const interval = 60000 / bpm / (resolution / 4);
  changePageIndex(0);
  timerId = setInterval(() => {
    currentStep = currentStep + 1;
    if (currentStep >= resolution) {
      if (pageIndex >= pages.length - 1 && !loop) {
        toggleTimer();
        return;
      } else if (pageIndex >= pages.length - 1 && loop) {
        currentStep = 0;
        pageIndex = 0;
      } else {
        currentStep = 0;
        pageIndex++;
      }
      changePageIndex(pageIndex);
    }

    updateUIBeat();
  }, interval);
}

function updateUIBeat() {
  // Update Lanes
  const sBoxes = document.querySelectorAll(
    ".strummings-container .chord-label",
  );
  const cBoxes = document.querySelectorAll(".chord-lane .lane-slot");

  sBoxes.forEach((el, i) => el.classList.toggle("active", i === currentStep));
  cBoxes.forEach((el, i) => el.classList.toggle("active", i === currentStep));

  // Update Slideshow
  const activeChordIdx = chordSequence[currentStep];
  const display = document.getElementById("activeChordDisplay");
  if (activeChordIdx !== null && chords[activeChordIdx]) {
    display.textContent = chords[activeChordIdx].name;
    display.style.opacity = "1";
  } else if (currentStep === 0) {
    display.textContent = "---";
  }

  // Audio & Beat Label
  const stepsPerBeat = resolution / 4;
  if (currentStep % stepsPerBeat === 0) {
    playTick(currentStep === 0);
    document.getElementById("beatLabel").textContent =
      "Beat: " + (Math.floor(currentStep / stepsPerBeat) + 1);
  }
}

// --- LOGIC FUNCTIONS ---
function changeBpm() {
  bpm = parseInt(document.getElementById("bpm").value) || 120;
  if (timerId) startInterval();
}

function changeResolution() {
  resolution = parseInt(document.getElementById("resolution").value);
  localStorage.setItem("myRes", resolution);
  // Sync arrays to length 16 max, but only show 'resolution'
  renderStrumming();
  renderChordLane();
  if (timerId) toggleTimer();
}

function renderStrumming() {
  const container = document.getElementById("strummingsContainer");
  container.innerHTML = "";
  const marks = ["", "D", "U", "X"];
  for (let i = 0; i < resolution; i++) {
    const el = document.createElement("div");
    el.className = "chord-label";
    el.textContent = strummingPattern[i] || "";
    el.onclick = () => {
      let curIdx = marks.indexOf(strummingPattern[i]);
      strummingPattern[i] = marks[(curIdx + 1) % marks.length];
      localStorage.setItem("myStrumming", JSON.stringify(strummingPattern));
      el.textContent = strummingPattern[i];
    };
    container.appendChild(el);
  }
  container.style.gridTemplateColumns = `repeat(${resolution}, 1fr)`;
}

function renderChordLane() {
  const container = document.getElementById("chordLane");
  container.innerHTML = "";
  for (let i = 0; i < resolution; i++) {
    const el = document.createElement("div");
    el.className = "lane-slot";
    const chordIdx = chordSequence[i];
    if (chordIdx !== null && chords[chordIdx])
      el.textContent = chords[chordIdx].name;

    el.onclick = () => {
      chordSequence[i] = selectedLibraryIdx;
      localStorage.setItem("mySequence", JSON.stringify(chordSequence));
      renderChordLane();
    };
    container.appendChild(el);
  }
  container.style.gridTemplateColumns = `repeat(${resolution}, 1fr)`;
}

// --- FRETBOARD DRAWING ---
function drawFretboard(canvas, frets) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const W = canvas.width,
    H = canvas.height;
  const padL = 25,
    padR = 15,
    padT = 30,
    padB = 15;
  const boardW = W - padL - padR,
    boardH = H - padT - padB;
  const stringGap = boardW / 5;
  const fretGap = boardH / 5;

  const validFrets = frets.filter((f) => f !== null && f > 0);
  const startFret =
    validFrets.length && Math.min(...validFrets) > 1
      ? Math.min(...validFrets) - 1
      : 0;

  ctx.fillStyle = "#fffcf9";
  ctx.fillRect(0, 0, W, H);
  if (startFret > 0) {
    ctx.fillStyle = "#7a3b10";
    ctx.font = "bold 12px Arial";
    ctx.fillText(startFret + "fr", 2, padT + fretGap * 0.5);
  }
  for (let f = 0; f <= 5; f++) {
    const y = padT + f * fretGap;
    ctx.strokeStyle = f === 0 && startFret === 0 ? "#442200" : "#d1b399";
    ctx.lineWidth = f === 0 && startFret === 0 ? 5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + boardW, y);
    ctx.stroke();
  }
  for (let s = 0; s < 6; s++) {
    const x = padL + s * stringGap;
    ctx.strokeStyle = "#a88a70";
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + boardH);
    ctx.stroke();
  }
  frets.forEach((f, i) => {
    const x = padL + i * stringGap;
    if (f === null) {
      ctx.strokeStyle = "#c26520";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 4, padT - 14);
      ctx.lineTo(x + 4, padT - 6);
      ctx.moveTo(x + 4, padT - 14);
      ctx.lineTo(x - 4, padT - 6);
      ctx.stroke();
    } else if (f === 0) {
      ctx.strokeStyle = "#e8923a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, padT - 10, 4, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const relFret = f - startFret;
      if (relFret >= 1 && relFret <= 5) {
        const y = padT + (relFret - 0.5) * fretGap;
        ctx.fillStyle = "#e8923a";
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";
        ctx.fillText(f, x, y + 4);
      }
    }
  });
}

// --- MODAL / LIBRARY ---
function renderChords() {
  const container = document.getElementById("chordsContainer");
  container.innerHTML = "";
  chords.forEach((chord, idx) => {
    const card = document.createElement("div");
    card.className = "chord-card";
    if (selectedLibraryIdx === idx) card.classList.add("selected");
    card.onclick = () => {
      selectedLibraryIdx = selectedLibraryIdx === idx ? null : idx;
      renderChords();
    };
    card.ondblclick = () => openAddModal(idx);
    card.innerHTML = `<div class="chord-card-name">${chord.name}</div><canvas width="100" height="90"></canvas>`;
    container.appendChild(card);
    drawFretboard(card.querySelector("canvas"), chord.frets);
  });
  const addBtn = document.createElement("div");
  addBtn.className = "add-chord-area";
  addBtn.onclick = () => openAddModal();
  addBtn.innerHTML = `<span>+</span><small>Add Chord</small>`;
  container.appendChild(addBtn);
}

function openAddModal(idx) {
  editingIndex = idx !== undefined ? idx : null;
  const div = document.getElementById("stringInputs");
  div.innerHTML = "";
  for (let i = 0; i < 6; i++) {
    const group = document.createElement("div");
    group.className = "string-input-group";
    group.innerHTML = `<label>${STRING_NAMES[i]}</label><input type="text" id="s${i}" placeholder="X" oninput="updatePreview()"/>`;
    div.appendChild(group);
  }
  document.getElementById("modalOverlay").classList.add("open");
  document.getElementById("removeBtn").style.visibility =
    idx !== undefined ? "visible" : "hidden";
  if (idx !== undefined) {
    document.getElementById("chordName").value = chords[idx].name;
    chords[idx].frets.forEach(
      (f, i) => (document.getElementById("s" + i).value = f === null ? "x" : f),
    );
  } else {
    document.getElementById("chordName").value = "";
  }
  updatePreview();
}

function updatePreview() {
  const frets = Array.from({ length: 6 }, (_, i) => {
    const v = document
      .getElementById("s" + i)
      .value.trim()
      .toLowerCase();
    return v === "x" || v === ""
      ? null
      : isNaN(parseInt(v))
        ? null
        : parseInt(v);
  });
  drawFretboard(document.getElementById("previewCanvas"), frets);
}

function saveChord() {
  const name = document.getElementById("chordName").value.trim() || "???";
  const frets = Array.from({ length: 6 }, (_, i) => {
    const v = document
      .getElementById("s" + i)
      .value.trim()
      .toLowerCase();
    return v === "x" || v === ""
      ? null
      : isNaN(parseInt(v))
        ? null
        : parseInt(v);
  });
  if (editingIndex !== null) chords[editingIndex] = { name, frets };
  else chords.push({ name, frets });
  localStorage.setItem("myChords", JSON.stringify(chords));
  closeModal();
  renderChords();
  renderChordLane();
}

function removeChord() {
  chords.splice(editingIndex, 1);
  localStorage.setItem("myChords", JSON.stringify(chords));
  closeModal();
  renderChords();
  renderChordLane();
}

function closeModal() {
  document.getElementById("modalOverlay").classList.remove("open");
}
function clearAllChords() {
  if (confirm("Clear everything?")) {
    localStorage.clear();
    location.reload();
  }
}
initPages();
renderChords();
renderStrumming();
renderChordLane();
document.getElementById("resolution").value = resolution;
