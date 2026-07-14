// Khởi tạo các thành phần cốt lõi điều khiển Canvas đồ họa
const canvas = document.getElementById('graphCanvas');
const ctx = canvas.getContext('2d', { alpha: false });

let view = { cx: 0, cy: 0, scale: 50 }; 
let graphData = {}; 
let hoverPt = null; 
let cw, ch; 
let globalIntersections = [];

function resizeCanvas() {
    const parent = canvas.parentElement;
    cw = parent.clientWidth;
    ch = parent.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = cw * dpr; canvas.height = ch * dpr;
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); 
    drawGraph();
}
window.addEventListener('resize', resizeCanvas);

// Giải pháp chuyển hóa mâu thuẫn hệ tọa độ kép
function mathToPx(x, y) { return { x: cw / 2 + (x - view.cx) * view.scale, y: ch / 2 - (y - view.cy) * view.scale }; }
function pxToMath(px, py) { return { x: view.cx + (px - cw / 2) / view.scale, y: view.cy - (py - ch / 2) / view.scale }; }

// Lõi kết xuất đồ họa trung tâm
function drawGraph() {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cw, ch);
    ctx.setLineDash([]); 

    // Thuật toán tự động tính toán bước nhảy co giãn khoảng cách vạch lưới logic
    let desiredPx = 80;
    let mathStep = desiredPx / view.scale;
    let exponent = Math.floor(Math.log10(mathStep));
    let fraction = mathStep / Math.pow(10, exponent);
    
    let niceFraction;
    if (fraction < 1.5) niceFraction = 1;
    else if (fraction < 3) niceFraction = 2;
    else if (fraction < 7) niceFraction = 5;
    else niceFraction = 10;
    
    let step = niceFraction * Math.pow(10, exponent);
    let bounds = {
        minX: pxToMath(0, 0).x, maxX: pxToMath(cw, 0).x,
        minY: pxToMath(0, ch).y, maxY: pxToMath(0, 0).y
    };

    // Kết xuất trục và lưới dọc dọc theo trục X
    let startX = Math.floor(bounds.minX / step) * step;
    ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = "13px 'Segoe UI', Arial";
    for (let x = startX; x <= bounds.maxX; x += step) {
        let px = mathToPx(x, 0).x;
        let isZero = Math.abs(x) < 0.001;
        ctx.strokeStyle = isZero ? "#000000" : "#e0e0e0"; 
        ctx.lineWidth = isZero ? 2 : 1; 
        ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, ch); ctx.stroke();
        if (!isZero) {
            ctx.fillStyle = "#020202"; 
            let precision = Math.max(0, -exponent);
            ctx.fillText(parseFloat(x.toFixed(precision)), px, mathToPx(0, 0).y + 6);
        }
    }

    // Kết xuất trục và lưới ngang dọc theo trục Y
    let startY = Math.floor(bounds.minY / step) * step;
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (let y = startY; y <= bounds.maxY; y += step) {
        let py = mathToPx(0, y).y;
        let isZero = Math.abs(y) < 0.001;
        ctx.strokeStyle = isZero ? "#000000" : "#e0e0e0";
        ctx.lineWidth = isZero ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(cw, py); ctx.stroke();
        if (!isZero) {
            ctx.fillStyle = "#222";
            let precision = Math.max(0, -exponent);
            ctx.fillText(parseFloat(y.toFixed(precision)), mathToPx(0, 0).x - 6, py);
        }
    }
    ctx.fillStyle = "#222"; ctx.fillText("0", mathToPx(0,0).x - 6, mathToPx(0,0).y + 12);

    // Thuật toán vẽ đồ thị liên tục và xử lý điểm mù tiệm cận đứng
    for (let id in graphData) {
        let item = graphData[id];
        if (!item.fn) continue;
        
        ctx.beginPath();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.width || 2.5;
        
        if (item.style === 'DASHED') ctx.setLineDash([10, 8]);
        else if (item.style === 'DOTTED') ctx.setLineDash([3, 6]);
        else ctx.setLineDash([]);
        
        let prevPy = null, prevY = null, prevX = null, prevPx = null;
        let lastInvalidX = null;
        
        for (let px = 0; px <= cw + 1; px += 0.5) { 
            let x = pxToMath(px, 0).x;
            if (Math.abs(x) < 1e-14) x = 1e-14;

            let y = item.fn(x);
            let isValid = !isNaN(y) && isFinite(y);

            if (!isValid) {
                if (prevPy !== null) {
                    let x0 = prevX, x1 = x;
                    for (let k = 0; k < 20; k++) {
                        let mid = (x0 + x1) / 2;
                        let midY = item.fn(mid);
                        if (!isNaN(midY) && isFinite(midY)) x0 = mid; else x1 = mid;
                    }
                    let boundY = item.fn(x0);
                    if (!isNaN(boundY) && isFinite(boundY)) {
                        let boundPx = mathToPx(x0, 0).x;
                        let dy = Math.abs(boundY - prevY) * view.scale;
                        if (dy > 20) {
                            let offY = boundY > prevY ? -20000 : ch + 20000;
                            ctx.lineTo(boundPx, offY);
                        } else {
                            let clampY = Math.max(-20000, Math.min(ch + 20000, mathToPx(x0, boundY).y));
                            ctx.lineTo(boundPx, clampY);
                        }
                    }
                }
                prevPy = null; prevY = null; prevX = null; prevPx = null;
                lastInvalidX = x; 
                continue;
            }

            let py = mathToPx(x, y).y;
            let drawPy = Math.max(-20000, Math.min(ch + 20000, py));

            if (prevPy === null) {
                if (lastInvalidX !== null) {
                    let x0 = lastInvalidX, x1 = x;
                    for (let k = 0; k < 20; k++) {
                        let mid = (x0 + x1) / 2;
                        let midY = item.fn(mid);
                        if (!isNaN(midY) && isFinite(midY)) x1 = mid; else x0 = mid;
                    }
                    let boundY = item.fn(x1);
                    if (!isNaN(boundY) && isFinite(boundY)) {
                        let boundPx = mathToPx(x1, 0).x;
                        let dy = Math.abs(boundY - y) * view.scale;
                        if (dy > 20) {
                            let offY = boundY > y ? -20000 : ch + 20000;
                            ctx.moveTo(boundPx, offY);
                            ctx.lineTo(px, drawPy);
                        } else {
                            let clampY = Math.max(-20000, Math.min(ch + 20000, mathToPx(x1, boundY).y));
                            ctx.moveTo(boundPx, clampY);
                            ctx.lineTo(px, drawPy);
                        }
                    } else {
                        ctx.moveTo(px, drawPy);
                    }
                } else {
                    ctx.moveTo(px, drawPy);
                }
            } else {
                let isAsymptote = false;
                let dy = y - prevY;
                if (Math.abs(drawPy - prevPy) > 20) {
                    let eps = (x - prevX) * 0.1;
                    let yPrevEps = item.fn(prevX - eps); 
                    let yNextEps = item.fn(x + eps); 

                    if (!isNaN(yPrevEps) && !isNaN(yNextEps) && isFinite(yPrevEps) && isFinite(yNextEps)) {
                        let d1 = prevY - yPrevEps; 
                        let d2 = yNextEps - y; 
                        if (d1 * d2 > 0 && dy * d1 < 0) {
                            isAsymptote = true;
                        } else {
                            let yMid = item.fn((prevX + x) / 2);
                            let avg = (prevY + y) / 2;
                            let pyMid = 0;
                            if (isNaN(yMid) || !isFinite(yMid)) pyMid = -20000; 
                            else pyMid = mathToPx(0, yMid).y;
                            if (isNaN(yMid) || !isFinite(yMid) || 
                               (Math.abs(yMid - avg) > Math.abs(dy) * 5 && (pyMid < -1000 || pyMid > ch + 1000))) {
                                isAsymptote = true;
                            }
                        }
                    } else {
                        let yMid = item.fn((prevX + x) / 2);
                        if (isNaN(yMid) || !isFinite(yMid)) isAsymptote = true;
                    }
                }
                
                if (isAsymptote) { 
                    let offY1 = drawPy < prevPy ? ch + 20000 : -20000;
                    ctx.lineTo(prevPx, offY1);
                    let offY2 = drawPy < prevPy ? -20000 : ch + 20000;
                    ctx.moveTo(px, offY2);
                    ctx.lineTo(px, drawPy);
                } else {
                    ctx.lineTo(px, drawPy);
                }
            }
            prevPy = drawPy; prevY = y; prevX = x; prevPx = px;
        }
        ctx.stroke();
        ctx.setLineDash([]); 
    }

    // Thuật toán quét và tìm kiếm giao điểm (Phương pháp đổi dấu kết hợp Chia đôi - Bisection)
    globalIntersections = [];
    let curves = Object.keys(graphData).map(k => graphData[k]).filter(c => c.fn);
    if (curves.length >= 2) {
        let intersectStep = (bounds.maxX - bounds.minX) / cw; 
        for (let i = 0; i < curves.length; i++) {
            for (let j = i + 1; j < curves.length; j++) {
                let fnA = curves[i].fn; let fnB = curves[j].fn;
                let prevDiff = null, prevX = null;
                for (let x = bounds.minX; x <= bounds.maxX; x += intersectStep) {
                    let yA = fnA(x); let yB = fnB(x);
                    if (isNaN(yA) || isNaN(yB) || !isFinite(yA) || !isFinite(yB)) {
                        prevDiff = null; prevX = null; continue;
                    }
                    let diff = yA - yB;
                    if (prevDiff !== null && diff * prevDiff <= 0) {
                        let x0 = prevX, x1 = x; let rootX = x0;
                        for (let k = 0; k < 15; k++) { 
                            rootX = (x0 + x1) / 2;
                            let midDiff = fnA(rootX) - fnB(rootX);
                            if (midDiff * prevDiff <= 0) x1 = rootX; else x0 = rootX;
                        }
                        let finalYa = fnA(rootX); let finalYb = fnB(rootX);
                        if (Math.abs(finalYa - finalYb) * view.scale < 5) {
                            let isDup = globalIntersections.some(pt => Math.abs(pt.x - rootX) < 1e-3);
                            if (!isDup) {
                                globalIntersections.push({ x: rootX, y: finalYa });
                                let p = mathToPx(rootX, finalYa);
                                ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, 2 * Math.PI);
                                ctx.fillStyle = "#fff"; ctx.fill();
                                ctx.strokeStyle = "#555"; ctx.lineWidth = 1.5; ctx.stroke();
                            }
                        }
                    }
                    prevDiff = diff; prevX = x;
                }
            }
        }
    }

    // Hiển thị bóng tròn Hover và nhãn tọa độ khi rê chuột qua đồ thị/giao điểm
    if (hoverPt && hoverPt.visible) {
        let p = mathToPx(hoverPt.x, hoverPt.y);
        ctx.beginPath(); ctx.arc(p.x, p.y, hoverPt.isIntersect ? 7 : 6, 0, 2*Math.PI); 
        ctx.fillStyle = hoverPt.isIntersect ? "#fff" : hoverPt.color; ctx.fill();
        ctx.strokeStyle = hoverPt.isIntersect ? "#000" : "#333"; ctx.lineWidth = hoverPt.isIntersect ? 3 : 2; ctx.stroke();
        let text = `(${hoverPt.x.toFixed(2)}, ${hoverPt.y.toFixed(2)})`;
        ctx.font = "bold 13px 'Segoe UI'"; let tw = ctx.measureText(text).width;
        ctx.fillStyle = "rgba(255, 255, 255, 0.95)"; ctx.fillRect(p.x + 12, p.y - 28, tw + 10, 24);
        ctx.strokeStyle = "#888"; ctx.lineWidth = 1; ctx.strokeRect(p.x + 12, p.y - 28, tw + 10, 24);
        ctx.fillStyle = hoverPt.color || "#000000"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(text, p.x + 17, p.y - 15);
    }
}

// Xử lý các sự kiện Drag-to-Move và Hover tương tác chuột
let isDraggingCanvas = false; let lastMouseCanvas = null;

canvas.addEventListener('mousedown', (e) => {
    isDraggingCanvas = true; lastMouseCanvas = { x: e.clientX, y: e.clientY };
});

window.addEventListener('mousemove', (e) => {
    if (isDraggingCanvas) {
        let dx = e.clientX - lastMouseCanvas.x; let dy = e.clientY - lastMouseCanvas.y;
        view.cx -= dx / view.scale; view.cy += dy / view.scale; 
        lastMouseCanvas = { x: e.clientX, y: e.clientY }; drawGraph(); App.syncTextBoxes(); return;
    }
    if(e.target !== canvas) return;
    const rect = canvas.getBoundingClientRect();
    let mousePx = e.clientX - rect.left; let mousePy = e.clientY - rect.top;
    let mouseMath = pxToMath(mousePx, mousePy);
    let foundHover = null; let minDist = 25; 
    for (let pt of globalIntersections) {
        let px = mathToPx(pt.x, pt.y);
        let dist = Math.hypot(px.x - mousePx, px.y - mousePy);
        if (dist < minDist) { minDist = dist; foundHover = { x: pt.x, y: pt.y, color: '#000', visible: true, isIntersect: true }; }
    }
    if (!foundHover) {
        for (let id in graphData) {
            let fn = graphData[id].fn; if(!fn) continue;
            let yVal = fn(mouseMath.x); if(isNaN(yVal)) continue;
            let curvePy = mathToPx(mouseMath.x, yVal).y; let dist = Math.abs(curvePy - mousePy);
            if (dist < minDist) { minDist = dist; foundHover = { x: mouseMath.x, y: yVal, color: graphData[id].color, visible: true, isIntersect: false }; }
        }
    }
    hoverPt = foundHover; drawGraph();
});

window.addEventListener('mouseup', () => { isDraggingCanvas = false; });
canvas.addEventListener('mouseleave', () => { hoverPt = null; drawGraph(); });

// Thao tác cuộn chuột điều khiển Zoom thu phóng tâm toán học
canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); const rect = canvas.getBoundingClientRect();
    let mousePx = e.clientX - rect.left; let mousePy = e.clientY - rect.top;
    let mathBefore = pxToMath(mousePx, mousePy);
    if (e.deltaY > 0) view.scale *= 0.9; else view.scale *= 1.1;
    let mathAfter = pxToMath(mousePx, mousePy);
    view.cx += (mathBefore.x - mathAfter.x); view.cy += (mathBefore.y - mathAfter.y);
    drawGraph(); App.syncTextBoxes();
}, {passive: false});

// Liên kết các hàm xử lý dữ liệu giao diện và MathQuill
const MQ = MathQuill.getInterface(2);
let activeField = null; let mathCount = 0;
const COLORS = ['#1a73e8', '#c74440', '#34a853', '#fbbc04', '#9c27b0', '#e91e63'];
let typingTimer = {}; 
const doneTypingInterval = 800;
const App = {
    addMath: function() {
        mathCount++; const id = 'm_' + mathCount; const defaultColor = COLORS[(mathCount - 1) % COLORS.length];
        const html = `
            <div class="card" id="card_${id}">
                <div class="math-row">
                    <div class="color-well" id="well_${id}" style="background:${defaultColor}">
                        <input type="color" value="${defaultColor}" oninput="App.syncMath('${id}')">
                    </div>
                    <div class="math-input is-empty" id="mq_${id}"></div>
                    <button style="border:none; background:none; cursor:pointer; font-size:18px; color:#ccc;" onclick="App.removeMath('${id}')" title="Xóa hàm số">🗑</button>
                </div>
                <div class="error-msg" id="err_${id}" style="color: #ea4335; font-size: 12px; margin-top: 5px; display: none; font-style: italic;">Cú pháp không hợp lệ!</div>
                <div class="options-row">
                    <label>Độ dày: <input type="number" id="w_${id}" value="2.5" step="0.5" min="1" max="10" style="width:45px;" oninput="App.syncMath('${id}')"></label>
                    <label>Nét: 
                        <select id="s_${id}" onchange="App.syncMath('${id}')">
                            <option value="SOLID">Liền</option><option value="DASHED">Đứt</option><option value="DOTTED">Chấm</option>
                        </select>
                    </label>
                </div>
                <div class="calc-row">
                    f( <input type="text" class="calc-input" id="calc_x_${id}" placeholder="x" readonly onmousedown="event.stopPropagation(); App.openNumpad('${id}')"> ) = 
                    <span class="calc-result" id="calc_res_${id}">?</span>
                </div>
            </div>`;
        $('#math-list').append(html);
        graphData[id] = { fn: null, color: defaultColor, width: 2.5, style: 'SOLID' };

        const mf = MQ.MathField(document.getElementById(`mq_${id}`), {
            handlers: { 
                edit: () => {
                    const currentLatex = mf.latex();
                    if (currentLatex.trim() === '') $(`#mq_${id}`).addClass('is-empty'); else $(`#mq_${id}`).removeClass('is-empty');
                    this.syncMath(id);
                }
            }
        });
        $(`#card_${id}`).mousedown(() => { $('.card').removeClass('active'); $(`#card_${id}`).addClass('active'); });
        $(`#mq_${id}`).mousedown(() => { activeField = mf; this.toggleKb(true); mf.focus(); });
        $('.card').removeClass('active'); $(`#card_${id}`).addClass('active');
    },

   syncMath: function(id) {
        const mf = MQ(document.getElementById(`mq_${id}`)); 
        const latex = mf.latex();
        const color = $(`#well_${id} input`).val(); 
        const width = parseFloat($(`#w_${id}`).val()) || 2.5; 
        const style = $(`#s_${id}`).val(); 
        $(`#well_${id}`).css('background', color);

        let result = compileMath(latex);
        const errBox = $(`#err_${id}`);

        // --- CƠ CHẾ DEBOUNCE: CHỜ DỪNG GÕ MỚI BÁO LỖI ---
        
        // 1. Mỗi khi có thao tác gõ, lập tức hủy bộ đếm giờ cũ (đồng hồ cát lật lại)
        clearTimeout(typingTimer[id]); 
        
        // 2. Ẩn chữ đỏ đi ngay lập tức để không gây phiền khi đang gõ
        errBox.hide();

        // 3. Phân luồng xử lý
        if (result.fn !== null) {
            // NẾU HỢP LỆ: Lưu dữ liệu và vẽ đồ thị ngay lập tức (0ms trễ)
            graphData[id] = { fn: result.fn, color: color, width: width, style: style };
            drawGraph(); 
            this.calcY(id);
        } else {
            // NẾU BỊ LỖI: Cập nhật hàm thành null để xóa đồ thị cũ trên Canvas
            graphData[id] = { fn: null, color: color, width: width, style: style };
            drawGraph();
            this.calcY(id);

            // 4. Bắt đầu đếm ngược 800ms
            let cleanLatex = latex.replace(/\s+/g, ''); // Dọn rác khoảng trắng
            
            // Chỉ bắt đầu hẹn giờ báo lỗi nếu biểu thức không trống
            if (cleanLatex !== '' && result.error !== '') { 
                typingTimer[id] = setTimeout(() => {
                    errBox.text(result.error).fadeIn(200); // Hết 800ms -> Hiện chữ đỏ!
                }, doneTypingInterval);
            }
        }
    },

    calcY: function(id) {
        const xVal = document.getElementById(`calc_x_${id}`).value; 
        const resSpan = document.getElementById(`calc_res_${id}`); 
        const fn = graphData[id].fn;
        const errBox = $(`#err_${id}`); // Thẻ hiển thị lỗi

        if (!xVal || !fn) { resSpan.innerText = '?'; return; }
        const cleanXVal = parseFloat(xVal.replace(',', '.'));
        if (isNaN(cleanXVal)) { resSpan.innerText = '?'; return; }
        
        let val = fn(cleanXVal);
        
        // 4. Bắt lỗi toán học tại điểm x cụ thể (VD: Hàm y=1/x, tính tại x=0)
        if (isNaN(val)) {
            resSpan.innerText = 'Err';
            errBox.text(`Lỗi tính toán: Căn số âm hoặc vô định tại x = ${cleanXVal}`).show();
        } else if (!isFinite(val)) {
            resSpan.innerText = 'Err';
            errBox.text(`Lỗi tính toán: Phép chia cho 0 tại x = ${cleanXVal}`).show();
        } else {
            resSpan.innerText = Number.isInteger(val) ? val : parseFloat(val.toFixed(4));
            // Chỉ ẩn đi nếu biểu thức gốc không bị lỗi cú pháp trước đó
            if (errBox.text().includes('Lỗi tính toán')) errBox.hide();
        }
    },

    addTextBox: function() {
        const wrapper = $(`
            <div class="textbox-wrapper" data-mx="${view.cx}" data-my="${view.cy}" data-basescale="${view.scale}">
                <div class="powerpoint-textbox" contenteditable="true" spellcheck="false"></div>
                <div class="delete-txt" onclick="$(this).parent().remove()" title="Xóa">×</div>
            </div>
        `).appendTo('#main-area');
        
        this.syncTextBoxes();
        setTimeout(() => {
            wrapper.find('.powerpoint-textbox').focus();
            App.toggleKb(false); App.toggleNumpad(false);
        }, 50);
    },

    syncTextBoxes: function() {
        $('.textbox-wrapper').each(function() {
            let mx = parseFloat($(this).attr('data-mx'));
            let my = parseFloat($(this).attr('data-my'));
            let baseScale = parseFloat($(this).attr('data-basescale')) || 50;
            
            if(!isNaN(mx) && !isNaN(my)) {
                let px = mathToPx(mx, my);
                let rawRatio = view.scale / baseScale;
                
                let alpha = 1;
                if (rawRatio < 0.1) {
                    alpha = Math.max(0, (rawRatio - 0.02) / 0.08); 
                } else if (rawRatio > 10.0) {
                    alpha = Math.max(0, (15.0 - rawRatio) / 5.0); 
                }
                
                let renderScale = rawRatio < 1 ? rawRatio : 1;
                let cssRatio = rawRatio >= 1 ? rawRatio : 1;

                $(this).css({ 
                    left: px.x + 'px', 
                    top: px.y + 'px',
                    transform: `translate(-50%, -50%) scale(${renderScale})`,
                    opacity: alpha,
                    visibility: alpha <= 0 ? 'hidden' : 'visible',
                    'pointer-events': alpha <= 0.05 ? 'none' : 'auto'
                });
                
                $(this).find('.powerpoint-textbox').css({
                    'font-size': (18 * cssRatio) + 'px',
                    'padding': (4 * cssRatio) + 'px ' + (10 * cssRatio) + 'px',
                    'min-width': (60 * cssRatio) + 'px',
                    'min-height': (30 * cssRatio) + 'px'
                });

                let invScale = 1 / renderScale;
                $(this).find('.delete-txt').css({
                    'transform': `scale(${invScale})`
                });
            }
        });
    },

    removeMath: function(id) { $(`#card_${id}`).fadeOut(200, function() { $(this).remove(); }); delete graphData[id]; drawGraph(); },
    toggleKb: function(show) { $('#kb').toggleClass('active', show); if(show) this.toggleNumpad(false); },
    openNumpad: function(id) { this.toggleKb(false); activeNumId = id; $('.card').removeClass('active'); $(`#card_${id}`).addClass('active'); this.toggleNumpad(true); },
    toggleNumpad: function(show) { $('#numpad').toggleClass('active', show); if(!show) activeNumId = null; }
};

// Đăng ký tương tác di chuyển Textbox ghi chú
let dragTxt = null; let startMousePx = null; let startMathPos = null;

$(document).on('mousedown', '.textbox-wrapper', function(e) {
    if ($(e.target).hasClass('delete-txt') || $(e.target).is(':focus')) return;
    dragTxt = $(this);
    startMousePx = { x: e.clientX, y: e.clientY };
    startMathPos = { x: parseFloat(dragTxt.attr('data-mx')), y: parseFloat(dragTxt.attr('data-my')) };
    e.stopPropagation();
});

$(document).on('mousemove', function(e) {
    if (dragTxt) {
        let dx = e.clientX - startMousePx.x;
        let dy = e.clientY - startMousePx.y;
        let dMathX = dx / view.scale;
        let dMathY = -dy / view.scale; 
        dragTxt.attr('data-mx', startMathPos.x + dMathX);
        dragTxt.attr('data-my', startMathPos.y + dMathY);
        App.syncTextBoxes();
    }
});
$(document).on('mouseup', () => dragTxt = null);

// Các hàm bổ trợ điều khiển nút bấm bàn phím ảo
function K(s) { if(activeField) activeField.typedText(s); activeField.focus(); }
function W(s) { if(activeField) activeField.write(s); activeField.focus(); }
function C(s) { if(activeField) activeField.cmd(s); activeField.focus(); }
function back() { activeField?.keystroke('Backspace'); }
function KF(f) { if(activeField) { activeField.write(`\\${f}()`); activeField.keystroke('Left'); activeField.focus(); } }
function switchTab(el, t) { $('#kb .grid').hide(); $(`#pane-${t}`).css('display', 'grid'); $('#kb .tab').removeClass('active'); $(el).addClass('active'); }

let activeNumId = null;
function N(char) { if (activeNumId) { const el = document.getElementById(`calc_x_${activeNumId}`); if (el) { el.value += char; App.calcY(activeNumId); } } }
function NBack() { if (activeNumId) { const el = document.getElementById(`calc_x_${activeNumId}`); if (el && el.value.length > 0) { el.value = el.value.slice(0, -1); App.calcY(activeNumId); } } }

// Kích hoạt chu trình khởi tạo hệ thống ban đầu
window.onload = function() { resizeCanvas(); App.addMath(); };