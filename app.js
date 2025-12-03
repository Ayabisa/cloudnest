// ========== CONFIG ========== 
const SUPABASE_URL = "https://kmxiqqyqiizargxgxxqp.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtteGlxcXlxaWl6YXJneGd4eHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQzMDQ1MjMsImV4cCI6MjA3OTg4MDUyM30.H44rtv-USgI6sK391cnK_BYwKM4gpNDuZrVLKlHsy-s";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const STORAGE_BUCKET = "cloudnest-files";

// DOM
const fileInput = document.getElementById('fileInput');
const filesGrid = document.getElementById('filesGrid');
const foldersList = document.getElementById('foldersList');
const newFolderBtn = document.getElementById('newFolderBtn');
const reloadBtn = document.getElementById('reloadBtn');
const detailsEl = document.getElementById('details');
const logEl = document.getElementById('log');
const searchInput = document.getElementById('searchInput');
const breadcrumb = document.getElementById('breadcrumb');

let currentPath = "";
let folderSet = new Set([""]);

// UTIL
function log(msg){
  const t = new Date().toLocaleTimeString();
  logEl.textContent += `[${t}] ${msg}\n`;
  logEl.scrollTop = logEl.scrollHeight;
}

function humanSize(bytes){
  if(bytes < 1024) return bytes + ' B';
  if(bytes < 1024*1024) return (bytes/1024).toFixed(1) + ' KB';
  return (bytes/(1024*1024)).toFixed(2) + ' MB';
}

// LIST FILES
async function listFiles(path = ""){
  filesGrid.innerHTML = "<em>Loading...</em>";
  breadcrumb.textContent = path ? `/${path}` : "/";

  const { data, error } = await supabaseClient
    .storage
    .from(STORAGE_BUCKET)
    .list(path, { limit: 200, sortBy: { column: "name", order: "asc" }});

  if(error){
    log("List error: " + error.message);
    filesGrid.innerHTML = "<div style='color:red'>Error loading files</div>";
    return;
  }

  filesGrid.innerHTML = "";
  if(!data || data.length === 0){
    filesGrid.innerHTML = "<div style='color:var(--muted)'>No files</div>";
    return;
  }

  data.forEach(item => {
    const card = document.createElement("div");
    card.className = "file-card";

    card.innerHTML = `
      <div style="font-weight:700">${item.name}</div>
      <div class="meta">
        ${item.updated_at ? "Updated: " + new Date(item.updated_at).toLocaleString() : ""}
        ${item.size ? " • " + humanSize(item.size) : ""}
      </div>
    `;

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "8px";

    const prevBtn = document.createElement("button");
    prevBtn.className = "btn outline";
    prevBtn.textContent = "Preview";
    prevBtn.onclick = () => previewFile(path ? `${path}/${item.name}` : item.name);

    const delBtn = document.createElement("button");
    delBtn.className = "btn";
    delBtn.style.background = "#ef4444";
    delBtn.textContent = "Delete";
    delBtn.onclick = async () => {
      if(!confirm(`Delete ${item.name}?`)) return;

      await supabaseClient.storage
        .from(STORAGE_BUCKET)
        .remove([path ? `${path}/${item.name}` : item.name]);

      listFiles(currentPath);
    };

    actions.appendChild(prevBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);
    filesGrid.appendChild(card);
  });

  log(`Listed ${data.length} items`);
}

// UPLOAD
fileInput.addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  if(!file) return;

  const filePath = currentPath ? `${currentPath}/${file.name}` : file.name;

  const { error } = await supabaseClient.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, file, { upsert: true });

  if(error){
    alert("Upload error: " + error.message);
    return;
  }

  log("Uploaded: " + file.name);
  fileInput.value = "";
  listFiles(currentPath);
});

// PREVIEW
async function previewFile(path){
  const { data, error } = await supabaseClient.storage
    .from(STORAGE_BUCKET)
    .download(path);

  if(error){
    alert("Preview error: " + error.message);
    return;
  }

  window.open(URL.createObjectURL(data), "_blank");
}

// NEW FOLDER
newFolderBtn.addEventListener("click", async () => {
  const name = prompt("Nama folder?");
  if(!name) return;

  const folderPath = currentPath ? `${currentPath}/${name}` : name;

  await supabaseClient.storage
    .from(STORAGE_BUCKET)
    .upload(folderPath + "/.placeholder", new Blob([""]), { upsert: true });

  folderSet.add(folderPath);
  refreshFolders();
  listFiles(currentPath);
});

// FOLDER LIST
async function refreshFolders(){
  foldersList.innerHTML = "";
  const arr = Array.from(folderSet).sort();

  arr.forEach(f => {
    const li = document.createElement("li");
    li.textContent = f === "" ? "(root)" : f;
    li.onclick = () => {
      currentPath = f;
      listFiles(currentPath);
    };
    foldersList.appendChild(li);
  });
}

// SEARCH
searchInput.addEventListener("input", async (e) => {
  const q = e.target.value.toLowerCase();

  const { data } = await supabaseClient.storage
    .from(STORAGE_BUCKET)
    .list(currentPath, { limit: 200 });

  const filtered = data.filter(f => f.name.toLowerCase().includes(q));

  filesGrid.innerHTML = "";
  filtered.forEach(item => {
    const c = document.createElement("div");
    c.className = "file-card";
    c.innerHTML = `
      <div style="font-weight:700">${item.name}</div>
      <div class="meta">${item.size ? humanSize(item.size) : ""}</div>
    `;
    filesGrid.appendChild(c);
  });

  log(`Search "${q}" → ${filtered.length} result(s)`);
});

// INIT
(async function init(){
  log("App started...");
  refreshFolders();
  listFiles("");
  log("Ready.");
})();
