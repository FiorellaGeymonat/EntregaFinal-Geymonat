//Planificador de Dieta//

// --- CONFIG ---
const HARD_RESET_ON_LOAD = true;
const LS_KEYS = { CURRENT: "pfd_current_day", HISTORY: "pfd_history" };

// --- ESTADO ---
const state = {
  dayType: "entreno",
  goals: { kcal: "", prot: "" },
  items: [],
  foods: [],
  history: []
};

// --- UTILS ---
const calcFrom100g = (macroPer100, grams) => (macroPer100 * grams) / 100;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const getFood = id => state.foods.find(f => f.id === id);

// --- RESET DURO ---
function hardReset() {
  localStorage.removeItem(LS_KEYS.CURRENT);
  localStorage.removeItem(LS_KEYS.HISTORY);
  state.items = [];
  state.history = [];
  state.goals = { kcal: "", prot: "" };
}

// --- PERSISTENCIA ---
function saveCurrent(){
  localStorage.setItem(LS_KEYS.CURRENT, JSON.stringify({
    dayType: state.dayType,
    items: state.items
  }));
}
function loadHistory(){
  const raw = localStorage.getItem(LS_KEYS.HISTORY);
  if(!raw) return;
  try{ state.history = JSON.parse(raw) ?? []; }catch{}
}
function saveHistory(){
  localStorage.setItem(LS_KEYS.HISTORY, JSON.stringify(state.history));
}

// --- CARGA DE ALIMENTOS ---
async function loadFoods(){
  try {
    const res = await fetch("data/foods.json");
    state.foods = await res.json();
    renderFoodOptions();
  } catch (e) {
    Swal.fire({ icon:"error", title:"Error al cargar alimentos" });
  }
}
function renderFoodOptions(){
  const sel = document.getElementById("foodSelect");
  sel.innerHTML = `<option disabled selected>Elegí un alimento…</option>` +
    state.foods.map(f => `<option value="${f.id}">${f.name}</option>`).join("");
}

// --- METAS / UI ---
function paintGoals(){
  document.getElementById("dayType").value = state.dayType || "entreno";
  document.getElementById("goalKcal").value = state.goals.kcal || "";
  document.getElementById("goalProt").value = state.goals.prot || "";
}

// --- TOTALES ---
function updateTotals(){
  const totals = state.items.reduce((a, it)=>{ a.kcal+=it.kcal; a.prot+=it.prot; return a; }, {kcal:0, prot:0});
  const goalK = Number(document.getElementById("goalKcal").value) || 0;
  const goalP = Number(document.getElementById("goalProt").value) || 0;

  document.getElementById("totalKcal").textContent = totals.kcal.toFixed(0);
  document.getElementById("totalProt").textContent = totals.prot.toFixed(1);
  document.getElementById("leftKcal").textContent = (goalK - totals.kcal).toFixed(0);
  document.getElementById("leftProt").textContent = (goalP - totals.prot).toFixed(1);

  document.getElementById("kcalBar").style.width = `${clamp(goalK? (totals.kcal/goalK)*100 : 0, 0, 100)}%`;
  document.getElementById("protBar").style.width = `${clamp(goalP? (totals.prot/goalP)*100 : 0, 0, 100)}%`;

  saveCurrent();
}

// --- RENDER TABLA ---
function renderItems(){
  const tbody = document.getElementById("itemsBody");
  if(state.items.length===0){
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Agregá tu primera comida ✨</td></tr>`;
    updateTotals(); return;
  }
  tbody.innerHTML = state.items.map(item=>{
    const food = getFood(item.foodId);
    return `<tr>
      <td>${item.meal}</td>
      <td>${food ? food.name : "-"}</td>
      <td class="text-end">${item.grams}</td>
      <td class="text-end">${item.kcal.toFixed(0)}</td>
      <td class="text-end">${item.prot.toFixed(1)}</td>
      <td class="text-end">
        <button class="btn btn-sm btn-outline-primary me-1" data-action="edit" data-id="${item.id}"><i class="bi bi-pencil"></i></button>
        <button class="btn btn-sm btn-outline-danger" data-action="del" data-id="${item.id}"><i class="bi bi-trash"></i></button>
      </td>
    </tr>`;
  }).join("");
  updateTotals();
}

// --- CRUD ITEMS ---
function onAddItem(e){
  e.preventDefault();
  const foodId = document.getElementById("foodSelect").value;
  const grams  = Number(document.getElementById("gramsInput").value);
  const meal   = document.getElementById("mealType").value;
  const food   = getFood(foodId);
  if(!food || grams<=0){
    return Swal.fire({ icon:"warning", title:"Completá alimento y gramos válidos" });
  }
  state.items.push({
    id: crypto.randomUUID(), meal, foodId, grams,
    kcal: calcFrom100g(food.kcal, grams),
    prot: calcFrom100g(food.protein, grams)
  });
  e.target.reset();
  renderItems();
  Swal.fire({toast:true,position:"top-end",timer:1200,showConfirmButton:false,icon:"success",title:"Comida agregada"});
}

async function onTableClick(e){
  const btn = e.target.closest("button"); if(!btn) return;
  const id = btn.dataset.id;
  const item = state.items.find(i=>i.id===id); if(!item) return;

  if(btn.dataset.action==="del"){
    const res = await Swal.fire({title:"¿Borrar item?",icon:"question",showCancelButton:true,confirmButtonText:"Sí"});
    if(res.isConfirmed){ state.items = state.items.filter(i=>i.id!==id); renderItems(); }
    return;
  }
  if(btn.dataset.action==="edit"){
    const { value } = await Swal.fire({
      title:"Editar item",
      html:`<div class="text-start">
              <label class="form-label">Gramos</label>
              <input id="swal-grams" type="number" class="form-control" value="${item.grams}"/>
            </div>`,
      preConfirm: ()=>({ grams: Number(document.getElementById('swal-grams').value) })
    });
    if(value && value.grams>0){
      item.grams = value.grams;
      const food = getFood(item.foodId);
      item.kcal = calcFrom100g(food.kcal, item.grams);
      item.prot = calcFrom100g(food.protein, item.grams);
      renderItems();
    }
  }
}

// --- CERRAR DÍA / HISTORIAL ---
async function closeDay(){
  const totals = state.items.reduce((a,it)=>{a.kcal+=it.kcal; a.prot+=it.prot; return a;},{kcal:0,prot:0});
  const res = await Swal.fire({title:"¿Cerrar día?", text:`${totals.kcal.toFixed(0)} kcal / ${totals.prot.toFixed(1)} g`, icon:"question", showCancelButton:true});
  if(!res.isConfirmed) return;
  state.history.unshift({
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    dayType: state.dayType,
    goals: {
      kcal: Number(document.getElementById("goalKcal").value)||0,
      prot: Number(document.getElementById("goalProt").value)||0
    },
    totals,
    items: [...state.items]
  });
  state.items = [];
  renderItems();
  renderHistory();
  saveHistory();
}

function renderHistory(){
  const wrap = document.getElementById("historyList");
  if(state.history.length===0){ wrap.innerHTML = `<p class="text-muted mb-0">Sin días cerrados todavía.</p>`; return; }
  wrap.innerHTML = state.history.map(h=>{
    const d = new Date(h.date).toLocaleString();
    return `<div class="col-12 col-md-6 col-lg-4">
      <div class="card history-card h-100">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-start">
            <h6 class="mb-1">${d}</h6>
            <span class="badge ${h.dayType==='entreno'?'bg-success':'bg-secondary'}">${h.dayType}</span>
          </div>
          <p class="mb-1 small text-muted">Meta: ${h.goals.kcal} kcal / ${h.goals.prot} g</p>
          <p class="mb-2"><strong>${h.totals.kcal.toFixed(0)}</strong> kcal · <strong>${h.totals.prot.toFixed(1)}</strong> g prot</p>
        </div>
      </div>
    </div>`;
  }).join("");
}

// --- BOTÓN REINICIAR ---
function resetAll(){
  hardReset();
  renderItems(); paintGoals(); renderHistory();
  Swal.fire({toast:true,position:"top-end",timer:1200,showConfirmButton:false,icon:"success",title:"Reiniciado"});
}

// --- EVENTOS ---
function wireEvents(){
  document.getElementById("itemForm").addEventListener("submit", onAddItem);
  document.getElementById("itemsTable").addEventListener("click", onTableClick);
  document.getElementById("btnCloseDay").addEventListener("click", closeDay);
  document.getElementById("goalKcal").addEventListener("input", updateTotals);
  document.getElementById("goalProt").addEventListener("input", updateTotals);
  document.getElementById("dayType").addEventListener("change", e=>{ state.dayType = e.target.value; saveCurrent(); });
  document.getElementById("btnReset")?.addEventListener("click", resetAll);
}

// --- INIT ---
window.addEventListener("DOMContentLoaded", async ()=>{
  if (HARD_RESET_ON_LOAD) hardReset();
  await loadFoods();
  loadHistory();
  paintGoals();
  renderItems();
  renderHistory();
  wireEvents();
});
