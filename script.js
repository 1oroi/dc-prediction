const SOCKET_DROP_MOHM = 0.19;
const IDLE_TEMP = 30.0;
const TVB_BASE_TEMP = 70.0;
const TVB_SATURATION_AMP = 140.0;
const TVB_SLOPE_MV_PER_C = 1.2;

const els = {
  vBase: document.getElementById('vBase'),
  offset: document.getElementById('offset'),
  ac: document.getElementById('ac'),
  dc: document.getElementById('dc'),
  llc: document.getElementById('llc'),
  cur: document.getElementById('cur'),
  tvb: document.getElementById('tvb'),
  vBaseVal: document.getElementById('vBaseVal'),
  offsetVal: document.getElementById('offsetVal'),
  acVal: document.getElementById('acVal'),
  dcVal: document.getElementById('dcVal'),
  llcVal: document.getElementById('llcVal'),
  curVal: document.getElementById('curVal'),
  mCur: document.getElementById('mCur'),
  mTemp: document.getElementById('mTemp'),
  mVid: document.getElementById('mVid'),
  mSubVolt: document.getElementById('mSubVolt'),
  mRealPwr: document.getElementById('mRealPwr'),
  mCorePwr: document.getElementById('mCorePwr'),
  mIaPwr: document.getElementById('mIaPwr'),
  mDiffPwr: document.getElementById('mDiffPwr'),
  statusBar: document.getElementById('statusBar'),
  canvas: document.getElementById('vrmChart')
};

function getTempAtCurrent(i) {
  const slope = (TVB_BASE_TEMP - IDLE_TEMP) / TVB_SATURATION_AMP;
  return IDLE_TEMP + i * slope;
}

function calcPoint(i, vBase, offset, ac, dc, llc, tvbOn) {
  const temp = getTempAtCurrent(i);
  const tvbDrop = (tvbOn && temp < TVB_BASE_TEMP)
    ? ((TVB_BASE_TEMP - temp) * TVB_SLOPE_MV_PER_C) / 1000
    : 0;
  const vEffBase = vBase - tvbDrop + offset;

  const vid = vEffBase + (i * (ac - dc)) / 1000;
  const vout = vEffBase + (i * (ac - llc)) / 1000;
  const vcore = vout - (i * SOCKET_DROP_MOHM) / 1000;
  return { vid, vout, vcore, temp, tvbDrop };
}

function drawChart(state) {
  const canvas = els.canvas;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  const padL = 54;
  const padR = 20;
  const padT = 38;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const minV = 0.95;
  const maxV = 1.45;
  const maxI = 200;

  ctx.clearRect(0, 0, w, h);

  const xOf = i => padL + (i / maxI) * plotW;
  const yOf = v => padT + ((maxV - v) / (maxV - minV)) * plotH;

  // Legend above chart area
  ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const legends = Array.of(
    { label: 'Core VID', color: '#22d3ee', dash: Array.of() },
    { label: 'VOUT', color: '#f59e0b', dash: Array.of(5, 4) },
    { label: 'VCore', color: '#10b981', dash: Array.of() }
  );

  let lx = padL;
  legends.forEach(item => {
    ctx.save();
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash(item.dash);
    ctx.beginPath();
    ctx.moveTo(lx, 14);
    ctx.lineTo(lx + 22, 14);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#e6e9f0';
    ctx.fillText(item.label, lx + 28, 18);
    lx += ctx.measureText(item.label).width + 52;
  });

  // Grid & Y labels
  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (let v = minV; v <= maxV + 0.0001; v += 0.05) {
    const y = yOf(v);
    ctx.strokeStyle = '#2a3040';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();

    ctx.fillStyle = '#949cb0';
    ctx.textAlign = 'right';
    ctx.fillText(v.toFixed(2) + ' V', padL - 8, y + 4);
  }

  // Grid & X labels
  for (let i = 0; i <= maxI; i += 20) {
    const x = xOf(i);
    ctx.strokeStyle = '#2a3040';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, h - padB);
    ctx.stroke();

    ctx.fillStyle = '#949cb0';
    ctx.textAlign = 'center';
    ctx.fillText(i + ' A', x, h - padB + 18);
  }

  // 70C TVB saturation marker at 140A
  if (state.tvbOn) {
    const x140 = xOf(TVB_SATURATION_AMP);
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 156, 176, 0.35)';
    ctx.setLineDash(Array.of(3, 3));
    ctx.beginPath();
    ctx.moveTo(x140, padT);
    ctx.lineTo(x140, h - padB);
    ctx.stroke();
    ctx.restore();
  }

  // Clipped plotting region (6px margin above 1.45V and below 0.95V)
  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT - 6, plotW, plotH + 12);
  ctx.clip();

  const samples = Array.of();
  for (let i = 0; i <= maxI; i += 2) {
    samples.push({ i, p: calcPoint(i, state.vBase, state.offset, state.ac, state.dc, state.llc, state.tvbOn) });
  }

  const drawCurve = (key, color, dash) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.setLineDash(dash);
    ctx.beginPath();
    samples.forEach((s, idx) => {
      const x = xOf(s.i);
      const y = yOf(s.p[key]);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  };

  drawCurve('vcore', '#10b981', Array.of());
  drawCurve('vout', '#f59e0b', Array.of(6, 4));
  drawCurve('vid', '#22d3ee', Array.of());

  // Active load point vertical line & markers
  const curX = xOf(state.cur);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.setLineDash(Array.of(4, 4));
  ctx.beginPath();
  ctx.moveTo(curX, padT);
  ctx.lineTo(curX, h - padB);
  ctx.stroke();
  ctx.restore();

  const pt = calcPoint(state.cur, state.vBase, state.offset, state.ac, state.dc, state.llc, state.tvbOn);
  Array.of(
    { val: pt.vcore, color: '#10b981' },
    { val: pt.vout, color: '#f59e0b' },
    { val: pt.vid, color: '#22d3ee' }
  ).forEach(dot => {
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(curX, yOf(dot.val), 4.2, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function update() {
  const state = {
    vBase: parseFloat(els.vBase.value),
    offset: parseFloat(els.offset.value),
    ac: parseFloat(els.ac.value),
    dc: parseFloat(els.dc.value),
    llc: parseFloat(els.llc.value),
    cur: parseInt(els.cur.value, 10),
    tvbOn: els.tvb.checked
  };

  els.vBaseVal.textContent = state.vBase.toFixed(3) + ' V';
  els.offsetVal.textContent = (state.offset >= 0 ? '+' : '') + state.offset.toFixed(3) + ' V';
  els.acVal.textContent = `${state.ac.toFixed(2)} mOhm (${Math.round(state.ac * 100)})`;
  els.dcVal.textContent = `${state.dc.toFixed(2)} mOhm (${Math.round(state.dc * 100)})`;
  els.llcVal.textContent = `${state.llc.toFixed(2)} mOhm`;
  els.curVal.textContent = `${state.cur} A`;

  const pt = calcPoint(state.cur, state.vBase, state.offset, state.ac, state.dc, state.llc, state.tvbOn);
  const realPower = pt.vout * state.cur;
  const vcorePower = pt.vcore * state.cur;
  const reportedCurrent = (state.llc / state.dc) * state.cur;
  const iaPower = pt.vid * reportedCurrent;
  const powerError = iaPower - realPower;

  els.mCur.textContent = state.cur;
  els.mTemp.textContent = Math.round(pt.temp);
  els.mVid.textContent = pt.vid.toFixed(3) + ' V';
  els.mSubVolt.textContent = `VOUT: ${pt.vout.toFixed(3)} V | VCore: ${pt.vcore.toFixed(3)} V`;
  els.mRealPwr.textContent = realPower.toFixed(1) + ' W';
  els.mCorePwr.textContent = `VCore Power: ${vcorePower.toFixed(1)} W | TVB: -${Math.round(pt.tvbDrop * 1000)} mV`;
  els.mIaPwr.textContent = iaPower.toFixed(1) + ' W';
  els.mDiffPwr.textContent = `Power error: ${powerError >= 0 ? '+' : ''}${powerError.toFixed(1)} W`;

  const dcDiff = Math.abs(state.dc - state.llc);
  const vDiffMv = Math.round((pt.vid - pt.vout) * 1000);

  if (dcDiff <= 0.03) {
    els.statusBar.className = 'status-bar status-ok';
    els.statusBar.textContent = `DC ≈ LLC calibrated (Δ ${dcDiff.toFixed(2)} mOhm): Core VID matches VOUT, power reporting accurate.`;
  } else if (state.dc < state.llc) {
    els.statusBar.className = 'status-bar status-warn';
    els.statusBar.textContent = `DC < LLC: Core VID is +${vDiffMv} mV higher than VOUT; IA Cores Power overreports real draw.`;
  } else {
    els.statusBar.className = 'status-bar status-warn';
    els.statusBar.textContent = `DC > LLC: Core VID is ${vDiffMv} mV lower than VOUT; IA Cores Power underreports real draw.`;
  }

  drawChart(state);
}

document.querySelectorAll('.preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    els.llc.value = btn.dataset.llc;
    update();
  });
});

els.llc.addEventListener('input', () => {
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
  update();
});

Array.of('vBase', 'offset', 'ac', 'dc', 'cur', 'tvb').forEach(id => {
  els[id].addEventListener('input', update);
});

window.addEventListener('resize', update);
update();
