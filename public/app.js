const form = document.getElementById("form");
const textEl = document.getElementById("text");
const imageEl = document.getElementById("image");
const langEl = document.getElementById("lang");
const preview = document.getElementById("preview");
const fileLabel = document.getElementById("file-label");
const submit = document.getElementById("submit");
const result = document.getElementById("result");

let imageData = null;

// Shrink photos before upload so they stay small and fast.
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

imageEl.addEventListener("change", async () => {
  const file = imageEl.files[0];
  if (!file) return;
  imageData = await loadImage(file);
  preview.src = imageData;
  preview.hidden = false;
  fileLabel.textContent = `📷 ${file.name}`;
});

// Tiny, safe Markdown renderer: escapes HTML first, then handles headings, lists and bold.
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function renderMarkdown(md) {
  const lines = escapeHtml(md).split(/\r?\n/);
  let html = "";
  let list = null;
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  for (const line of lines) {
    let m;
    if ((m = line.match(/^#{1,6}\s+(.*)/))) { close(); html += `<h2>${inline(m[1])}</h2>`; }
    else if ((m = line.match(/^\s*[-*]\s+(.*)/))) { if (list !== "ul") { close(); html += "<ul>"; list = "ul"; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== "ol") { close(); html += "<ol>"; list = "ol"; } html += `<li>${inline(m[1])}</li>`; }
    else if (line.trim()) { close(); html += `<p>${inline(line)}</p>`; }
    else close();
  }
  close();
  return html;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = textEl.value.trim();
  if (!text && !imageData) {
    textEl.focus();
    return;
  }
  submit.disabled = true;
  submit.textContent = "Lendo o documento...";
  result.hidden = false;
  result.innerHTML = "<p>⏳ Um momento...</p>";
  try {
    const res = await fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, image: imageData, lang: langEl.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Erro desconhecido");
    result.innerHTML = renderMarkdown(data.answer);
  } catch (err) {
    result.innerHTML = `<p class="error">Não foi possível explicar: ${escapeHtml(err.message)}</p>`;
  } finally {
    submit.disabled = false;
    submit.textContent = "Explicar";
  }
});
