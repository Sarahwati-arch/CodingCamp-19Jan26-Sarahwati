(() => {
  "use strict";

  // DOM
  const todoForm = document.getElementById("todoForm");
  const taskInput = document.getElementById("taskInput");
  const dateInput = document.getElementById("dateInput");
  const filterSelect = document.getElementById("filterSelect");
  const searchInput = document.getElementById("searchInput");
  const deleteAllBtn = document.getElementById("deleteAllBtn");
  const tbody = document.getElementById("todoTbody");
  const errorBox = document.getElementById("errorBox");
  const countInfo = document.getElementById("countInfo");

  // Storage
  const STORAGE_KEY = "todo_app_v1";
  /** @type {{id:string, task:string, due:string, done:boolean, created:number}[]} */
  let todos = loadTodos();

  // Helpers
  const pad2 = (n) => String(n).padStart(2, "0");
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };
  const toPrettyDate = (iso) => {
    // iso: YYYY-MM-DD
    const [y, m, d] = iso.split("-").map(Number);
    return `${pad2(d)}/${pad2(m)}/${y}`;
  };
  const isOverdue = (isoDue, done) => {
    if (done) return false;
    const due = new Date(isoDue + "T23:59:59");
    return due.getTime() < Date.now();
  };
  const uid = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  function showError(msg) {
    errorBox.textContent = msg || "";
  }

  function loadTodos() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      // basic sanitization
      return parsed
        .filter(t => t && typeof t.id === "string")
        .map(t => ({
          id: String(t.id),
          task: String(t.task || "").slice(0, 80),
          due: String(t.due || ""),
          done: Boolean(t.done),
          created: Number(t.created || Date.now())
        }))
        .filter(t => t.task && t.due);
    } catch {
      return [];
    }
  }

  function saveTodos() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  }

  function validate(task, due) {
    const trimmed = task.trim();
    if (!trimmed) return "Task cannot be empty.";
    if (!due) return "Due date is required.";
    // Optional: prevent invalid date format
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return "Invalid date.";
    return "";
  }

  function getFilteredTodos() {
    const q = searchInput.value.trim().toLowerCase();
    const mode = filterSelect.value;

    return todos.filter(t => {
      const matchesSearch = !q || t.task.toLowerCase().includes(q);

      let matchesFilter = true;
      if (mode === "pending") matchesFilter = !t.done && !isOverdue(t.due, t.done);
      if (mode === "completed") matchesFilter = t.done;
      if (mode === "overdue") matchesFilter = isOverdue(t.due, t.done);

      return matchesSearch && matchesFilter;
    });
  }

  function render() {
    const view = getFilteredTodos();

    // Count info (total)
    const total = todos.length;
    const doneCount = todos.filter(t => t.done).length;
    countInfo.textContent = `${total} task${total === 1 ? "" : "s"} • ${doneCount} completed`;

    // Empty state
    if (view.length === 0) {
      tbody.innerHTML = `
        <tr class="emptyRow">
          <td colspan="4">No task found</td>
        </tr>
      `;
      return;
    }

    // Render rows
    tbody.innerHTML = view.map(t => {
      const overdue = isOverdue(t.due, t.done);
      const status = t.done
        ? `<span class="badge ok">Completed</span>`
        : overdue
          ? `<span class="badge warn">Overdue</span>`
          : `<span class="badge muted">Pending</span>`;

      const safeTask = escapeHtml(t.task);

      return `
        <tr data-id="${t.id}">
          <td>
            <div class="taskCell">
              <input class="check" type="checkbox" ${t.done ? "checked" : ""} aria-label="toggle done" />
              <span>${safeTask}</span>
            </div>
          </td>
          <td>${toPrettyDate(t.due)}</td>
          <td>${status}</td>
          <td class="right">
            <div class="actions">
              <button class="btn small ghost" data-action="edit">Edit</button>
              <button class="btn small danger" data-action="delete">Delete</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function escapeHtml(str) {
    return str
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  // Events
  todoForm.addEventListener("submit", (e) => {
    e.preventDefault();
    showError("");

    const task = taskInput.value;
    const due = dateInput.value;

    const err = validate(task, due);
    if (err) {
      showError(err);
      return;
    }

    todos.unshift({
      id: uid(),
      task: task.trim(),
      due,
      done: false,
      created: Date.now()
    });

    saveTodos();
    taskInput.value = "";
    dateInput.value = "";
    render();
  });

  filterSelect.addEventListener("change", () => render());
  searchInput.addEventListener("input", () => render());

  deleteAllBtn.addEventListener("click", () => {
    showError("");
    if (todos.length === 0) return;
    const ok = confirm("Delete all tasks?");
    if (!ok) return;
    todos = [];
    saveTodos();
    render();
  });

  // Table actions (event delegation)
  tbody.addEventListener("click", (e) => {
    const row = e.target.closest("tr[data-id]");
    if (!row) return;
    const id = row.getAttribute("data-id");

    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const action = btn.getAttribute("data-action");

    if (action === "delete") {
      todos = todos.filter(t => t.id !== id);
      saveTodos();
      render();
      return;
    }

    if (action === "edit") {
      const t = todos.find(x => x.id === id);
      if (!t) return;

      // Simple edit with prompt (still valid and fast)
      const newTask = prompt("Edit task:", t.task);
      if (newTask === null) return;

      const trimmed = newTask.trim();
      if (!trimmed) {
        alert("Task cannot be empty.");
        return;
      }

      const newDue = prompt("Edit due date (YYYY-MM-DD):", t.due);
      if (newDue === null) return;

      const err = validate(trimmed, newDue);
      if (err) {
        alert(err);
        return;
      }

      t.task = trimmed.slice(0, 80);
      t.due = newDue;
      saveTodos();
      render();
      return;
    }
  });

  // Checkbox toggle done (separate handler to catch input)
  tbody.addEventListener("change", (e) => {
    const checkbox = e.target.closest("input.check");
    if (!checkbox) return;
    const row = e.target.closest("tr[data-id]");
    if (!row) return;

    const id = row.getAttribute("data-id");
    const t = todos.find(x => x.id === id);
    if (!t) return;

    t.done = checkbox.checked;
    saveTodos();
    render();
  });

  // Initialize: set min date (optional UX) and render
  dateInput.setAttribute("min", todayISO());
  render();
})();
