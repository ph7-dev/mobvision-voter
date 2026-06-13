(function () {
  "use strict";

  var STORAGE_KEY = "esc-voter-workspace-v1";
  var THEME_KEY = "mobvision-voter-theme";
  var POINTS = [12, 10, 8, 7, 6, 5, 4, 3, 2, 1];
  var state = loadState();
  var theme = loadTheme();
  var draggedId = null;
  var dragState = null;
  var saveTimer = null;
  var toastTimer = null;

  var els = {
    contestList: document.getElementById("contestList"),
    newContestBtn: document.getElementById("newContestBtn"),
    duplicateContestBtn: document.getElementById("duplicateContestBtn"),
    deleteContestBtn: document.getElementById("deleteContestBtn"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    exportJsonBtn: document.getElementById("exportJsonBtn"),
    importJsonBtn: document.getElementById("importJsonBtn"),
    importFileInput: document.getElementById("importFileInput"),
    themeToggle: document.getElementById("themeToggle"),
    themeToggleText: document.getElementById("themeToggleText"),
    contestTitleInput: document.getElementById("contestTitleInput"),
    stageInput: document.getElementById("stageInput"),
    songInput: document.getElementById("songInput"),
    addSongsBtn: document.getElementById("addSongsBtn"),
    rankList: document.getElementById("rankList"),
    emptyState: document.getElementById("emptyState"),
    rankTitle: document.getElementById("rankTitle"),
    rankCount: document.getElementById("rankCount"),
    saveStatus: document.getElementById("saveStatus"),
    toast: document.getElementById("toast")
  };

  applyTheme(theme);

  if (!state.contests.length) {
    state.contests.push(createContest("New contest", ""));
    state.activeId = state.contests[0].id;
    saveNow();
  }

  wireEvents();
  render();

  function wireEvents() {
    els.newContestBtn.addEventListener("click", function () {
      var contest = createContest("New contest", "");
      state.contests.unshift(contest);
      state.activeId = contest.id;
      saveNow();
      render();
      els.contestTitleInput.focus();
      els.contestTitleInput.select();
    });

    els.duplicateContestBtn.addEventListener("click", function () {
      var active = getActiveContest();
      if (!active) {
        return;
      }
      var copy = {
        id: createId("contest"),
        title: active.title + " copy",
        stage: active.stage,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        songs: active.songs.map(function (song) {
          return {
            id: createId("song"),
            name: song.name,
            note: song.note || "",
            createdAt: new Date().toISOString()
          };
        })
      };
      state.contests.unshift(copy);
      state.activeId = copy.id;
      saveNow();
      render();
      showToast("Contest duplicated");
    });

    els.deleteContestBtn.addEventListener("click", function () {
      var active = getActiveContest();
      if (!active) {
        return;
      }
      if (!window.confirm("Delete this contest?")) {
        return;
      }
      state.contests = state.contests.filter(function (contest) {
        return contest.id !== active.id;
      });
      if (!state.contests.length) {
        state.contests.push(createContest("New contest", ""));
      }
      state.activeId = state.contests[0].id;
      saveNow();
      render();
      showToast("Contest deleted");
    });

    els.exportCsvBtn.addEventListener("click", function () {
      var active = getActiveContest();
      if (!active) {
        return;
      }
      downloadText(toCsv(active), safeFileName(active.title) + ".csv", "text/csv");
      showToast("CSV exported");
    });

    els.exportJsonBtn.addEventListener("click", function () {
      downloadText(JSON.stringify(state, null, 2), "mobvision-voter-backup.json", "application/json");
      showToast("Backup exported");
    });

    els.importJsonBtn.addEventListener("click", function () {
      els.importFileInput.click();
    });

    els.importFileInput.addEventListener("change", function () {
      var file = els.importFileInput.files && els.importFileInput.files[0];
      if (file) {
        importJson(file);
      }
      els.importFileInput.value = "";
    });

    els.themeToggle.addEventListener("click", function () {
      theme = theme === "dark" ? "light" : "dark";
      window.localStorage.setItem(THEME_KEY, theme);
      applyTheme(theme);
    });

    els.contestTitleInput.addEventListener("input", function () {
      var active = getActiveContest();
      if (!active) {
        return;
      }
      active.title = els.contestTitleInput.value.trim() || "Untitled contest";
      touch(active);
      queueSave();
      renderContestList();
    });

    els.stageInput.addEventListener("input", function () {
      var active = getActiveContest();
      if (!active) {
        return;
      }
      active.stage = els.stageInput.value.trim();
      touch(active);
      queueSave();
      renderContestList();
    });

    els.addSongsBtn.addEventListener("click", addSongs);

    els.songInput.addEventListener("keydown", function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        addSongs();
      }
    });

    els.rankList.addEventListener("pointerdown", beginPointerDrag);
    els.rankList.addEventListener("pointermove", movePointerDrag);
    els.rankList.addEventListener("pointerup", finishPointerDrag);
    els.rankList.addEventListener("pointercancel", cancelPointerDrag);
  }

  function loadTheme() {
    var saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") {
      return saved;
    }
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
    return "light";
  }

  function applyTheme(nextTheme) {
    document.documentElement.dataset.theme = nextTheme;
    document.documentElement.style.colorScheme = nextTheme;
    els.themeToggle.setAttribute("aria-pressed", String(nextTheme === "dark"));
    els.themeToggleText.textContent = nextTheme === "dark" ? "Light" : "Dark";
  }

  function loadState() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        return { activeId: null, contests: [] };
      }
      var parsed = JSON.parse(saved);
      if (!parsed || !Array.isArray(parsed.contests)) {
        return { activeId: null, contests: [] };
      }
      parsed.contests = parsed.contests.map(normalizeContest).filter(Boolean);
      if (!parsed.contests.some(function (contest) { return contest.id === parsed.activeId; })) {
        parsed.activeId = parsed.contests[0] ? parsed.contests[0].id : null;
      }
      return parsed;
    } catch (error) {
      return { activeId: null, contests: [] };
    }
  }

  function createContest(title, stage) {
    var now = new Date().toISOString();
    return {
      id: createId("contest"),
      title: title,
      stage: stage,
      createdAt: now,
      updatedAt: now,
      songs: []
    };
  }

  function normalizeContest(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    var now = new Date().toISOString();
    return {
      id: String(raw.id || createId("contest")),
      title: String(raw.title || "Untitled contest"),
      stage: String(raw.stage || ""),
      createdAt: String(raw.createdAt || now),
      updatedAt: String(raw.updatedAt || raw.createdAt || now),
      songs: Array.isArray(raw.songs) ? raw.songs.map(normalizeSong).filter(Boolean) : []
    };
  }

  function normalizeSong(raw) {
    var now = new Date().toISOString();
    if (typeof raw === "string") {
      var name = raw.trim();
      return name ? { id: createId("song"), name: name, note: "", createdAt: now } : null;
    }
    if (!raw || typeof raw !== "object") {
      return null;
    }
    var songName = String(raw.name || "").trim();
    if (!songName) {
      return null;
    }
    return {
      id: String(raw.id || createId("song")),
      name: songName,
      note: String(raw.note || ""),
      createdAt: String(raw.createdAt || now)
    };
  }

  function createId(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function getActiveContest() {
    return state.contests.find(function (contest) {
      return contest.id === state.activeId;
    }) || state.contests[0] || null;
  }

  function render() {
    var active = getActiveContest();
    if (!active) {
      return;
    }
    state.activeId = active.id;
    els.contestTitleInput.value = active.title;
    els.stageInput.value = active.stage;
    els.rankTitle.textContent = active.stage ? active.stage : "Ranking";
    renderContestList();
    renderSongs(active);
  }

  function renderContestList() {
    var active = getActiveContest();
    els.contestList.textContent = "";

    state.contests.forEach(function (contest) {
      var tab = document.createElement("button");
      tab.type = "button";
      tab.className = "contest-tab" + (active && contest.id === active.id ? " active" : "");
      tab.addEventListener("click", function () {
        state.activeId = contest.id;
        saveNow();
        render();
      });

      var title = document.createElement("span");
      title.className = "tab-title";
      title.textContent = contest.title;

      var meta = document.createElement("span");
      meta.className = "tab-meta";
      meta.textContent = formatMeta(contest);

      tab.append(title, meta);
      els.contestList.appendChild(tab);
    });
  }

  function renderSongs(contest) {
    els.rankList.textContent = "";
    els.rankCount.textContent = contest.songs.length + (contest.songs.length === 1 ? " song" : " songs");
    els.emptyState.hidden = contest.songs.length > 0;

    contest.songs.forEach(function (song, index) {
      var row = document.createElement("li");
      row.className = "song-row";
      row.dataset.id = song.id;
      row.title = "Drag to reorder";

      var rank = document.createElement("div");
      rank.className = "rank-number";
      rank.textContent = String(index + 1);

      var pointValue = POINTS[index] || 0;
      var points = document.createElement("div");
      points.className = "points" + (pointValue ? "" : " zero");
      points.textContent = String(pointValue);

      var nameInput = document.createElement("input");
      nameInput.className = "song-name-input";
      nameInput.type = "text";
      nameInput.value = song.name;
      nameInput.setAttribute("aria-label", "Song name");
      nameInput.addEventListener("input", function () {
        song.name = nameInput.value.trim() || "Untitled song";
        touch(contest);
        queueSave();
      });

      var songDetails = document.createElement("div");
      songDetails.className = "song-details";

      var noteInput = document.createElement("textarea");
      noteInput.className = "song-note-input";
      noteInput.rows = 2;
      noteInput.value = song.note || "";
      noteInput.placeholder = "Thoughts, staging, vocals, hook...";
      noteInput.setAttribute("aria-label", "Song note");
      noteInput.addEventListener("input", function () {
        song.note = noteInput.value;
        touch(contest);
        queueSave();
      });

      songDetails.append(nameInput, noteInput);

      var actions = document.createElement("div");
      actions.className = "row-actions";

      var drag = makeIconButton("", "Drag to reorder");
      drag.classList.add("drag-handle");

      var up = makeIconButton("^", "Move up");
      up.disabled = index === 0;
      up.addEventListener("click", function () {
        moveSong(song.id, -1);
      });

      var down = makeIconButton("v", "Move down");
      down.disabled = index === contest.songs.length - 1;
      down.addEventListener("click", function () {
        moveSong(song.id, 1);
      });

      var remove = makeIconButton("x", "Remove");
      remove.classList.add("delete-song");
      remove.addEventListener("click", function () {
        contest.songs = contest.songs.filter(function (item) {
          return item.id !== song.id;
        });
        touch(contest);
        saveNow();
        render();
      });

      actions.append(drag, up, down, remove);
      row.append(rank, points, songDetails, actions);
      els.rankList.appendChild(row);
    });
  }

  function makeIconButton(text, label) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "icon-button";
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.title = label;
    return button;
  }

  function addSongs() {
    var active = getActiveContest();
    if (!active) {
      return;
    }
    var names = els.songInput.value
      .split(/\r?\n/)
      .map(function (line) { return line.trim(); })
      .filter(Boolean);

    if (!names.length) {
      els.songInput.focus();
      return;
    }

    names.forEach(function (name) {
      active.songs.push({
        id: createId("song"),
        name: name,
        note: "",
        createdAt: new Date().toISOString()
      });
    });

    els.songInput.value = "";
    touch(active);
    saveNow();
    render();
    showToast(names.length + (names.length === 1 ? " song added" : " songs added"));
  }

  function moveSong(songId, direction) {
    var active = getActiveContest();
    if (!active) {
      return;
    }
    var index = active.songs.findIndex(function (song) {
      return song.id === songId;
    });
    var nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= active.songs.length) {
      return;
    }
    var moved = active.songs[index];
    active.songs.splice(index, 1);
    active.songs.splice(nextIndex, 0, moved);
    touch(active);
    saveNow();
    render();
  }

  function getDragAfterElement(container, y) {
    var rows = Array.prototype.slice.call(container.querySelectorAll(".song-row:not(.dragging)"));
    return rows.reduce(function (closest, child) {
      var box = child.getBoundingClientRect();
      var offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset: offset, element: child };
      }
      return closest;
    }, { offset: Number.NEGATIVE_INFINITY, element: null }).element;
  }

  function beginPointerDrag(event) {
    if (event.button && event.button !== 0) {
      return;
    }
    var row = event.target.closest(".song-row");
    var handle = event.target.closest(".drag-handle");
    var isTouch = event.pointerType === "touch";
    if (!row || event.target.closest("input, textarea") || event.target.closest("button:not(.drag-handle)") || (isTouch && !handle)) {
      return;
    }
    dragState = {
      id: row.dataset.id,
      pointerId: event.pointerId,
      row: row,
      startY: event.clientY,
      started: false
    };
    if (row.setPointerCapture) {
      row.setPointerCapture(event.pointerId);
    }
  }

  function movePointerDrag(event) {
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }
    if (!dragState.started) {
      if (Math.abs(event.clientY - dragState.startY) < 5) {
        return;
      }
      dragState.started = true;
      draggedId = dragState.id;
      dragState.row.classList.add("dragging");
      els.rankList.classList.add("sorting");
    }

    event.preventDefault();
    var afterElement = getDragAfterElement(els.rankList, event.clientY);
    var dragging = els.rankList.querySelector(".dragging");
    if (!dragging) {
      return;
    }
    if (afterElement == null) {
      els.rankList.appendChild(dragging);
    } else {
      els.rankList.insertBefore(dragging, afterElement);
    }
    updateVisibleScores();
  }

  function finishPointerDrag(event) {
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }
    releaseDragCapture(event.pointerId);
    if (dragState.started) {
      commitDragOrder();
    }
    dragState = null;
  }

  function cancelPointerDrag(event) {
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }
    releaseDragCapture(event.pointerId);
    dragState = null;
    draggedId = null;
    els.rankList.classList.remove("sorting");
    render();
  }

  function releaseDragCapture(pointerId) {
    if (dragState && dragState.row.releasePointerCapture) {
      try {
        dragState.row.releasePointerCapture(pointerId);
      } catch (error) {
        // The pointer may already have been released by the browser.
      }
    }
  }

  function updateVisibleScores() {
    var rows = Array.prototype.slice.call(els.rankList.querySelectorAll(".song-row"));
    rows.forEach(function (row, index) {
      var pointValue = POINTS[index] || 0;
      row.querySelector(".rank-number").textContent = String(index + 1);
      var points = row.querySelector(".points");
      points.textContent = String(pointValue);
      points.classList.toggle("zero", !pointValue);
    });
  }

  function commitDragOrder() {
    if (!draggedId) {
      return;
    }
    var active = getActiveContest();
    var rows = Array.prototype.slice.call(els.rankList.querySelectorAll(".song-row"));
    rows.forEach(function (row) {
      row.classList.remove("dragging");
    });
    els.rankList.classList.remove("sorting");
    draggedId = null;
    if (!active || rows.length !== active.songs.length) {
      render();
      return;
    }
    var order = rows.map(function (row) {
      return row.dataset.id;
    });
    active.songs.sort(function (a, b) {
      return order.indexOf(a.id) - order.indexOf(b.id);
    });
    touch(active);
    saveNow();
    render();
  }

  function touch(contest) {
    contest.updatedAt = new Date().toISOString();
  }

  function queueSave() {
    els.saveStatus.textContent = "Saving";
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, 220);
  }

  function saveNow() {
    window.clearTimeout(saveTimer);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    els.saveStatus.textContent = "Saved";
  }

  function formatMeta(contest) {
    var parts = [];
    if (contest.stage) {
      parts.push(contest.stage);
    }
    parts.push(contest.songs.length + (contest.songs.length === 1 ? " song" : " songs"));
    return parts.join(" / ");
  }

  function toCsv(contest) {
    var rows = [["Rank", "Points", "Song", "Note", "Contest", "Stage"]];
    contest.songs.forEach(function (song, index) {
      rows.push([
        String(index + 1),
        String(POINTS[index] || 0),
        song.name,
        song.note || "",
        contest.title,
        contest.stage
      ]);
    });
    return rows.map(function (row) {
      return row.map(csvCell).join(",");
    }).join("\r\n");
  }

  function csvCell(value) {
    var text = String(value == null ? "" : value);
    if (/[",\r\n]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function downloadText(text, filename, type) {
    var blob = new Blob([text], { type: type + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function importJson(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ""));
        var imported = [];
        if (Array.isArray(parsed)) {
          imported = parsed;
        } else if (parsed && Array.isArray(parsed.contests)) {
          imported = parsed.contests;
        }
        imported = imported.map(normalizeImportedContest).filter(Boolean);
        if (!imported.length) {
          showToast("No contests found");
          return;
        }
        state.contests = imported.concat(state.contests);
        state.activeId = imported[0].id;
        saveNow();
        render();
        showToast(imported.length + (imported.length === 1 ? " contest imported" : " contests imported"));
      } catch (error) {
        showToast("Import failed");
      }
    };
    reader.readAsText(file);
  }

  function normalizeImportedContest(raw) {
    var contest = normalizeContest(raw);
    if (!contest) {
      return null;
    }
    contest.id = createId("contest");
    contest.createdAt = new Date().toISOString();
    contest.updatedAt = contest.createdAt;
    contest.songs = contest.songs.map(function (song) {
      return {
        id: createId("song"),
        name: song.name,
        note: song.note || "",
        createdAt: song.createdAt
      };
    });
    return contest;
  }

  function safeFileName(value) {
    return String(value || "mobvision-voter")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "mobvision-voter";
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add("show");
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove("show");
    }, 1800);
  }
}());
