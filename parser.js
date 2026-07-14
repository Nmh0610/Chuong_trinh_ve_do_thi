/**
 * Chuyển đổi chuỗi cú pháp Toán học ký tự LaTeX sang mã JavaScript thực thi
 * @param {string} latex - Chuỗi định dạng ký tự nhận từ MathQuill
 * @returns {Function|null} Hàm số ẩn danh nhận biến đầu vào x hoặc null nếu lỗi cú pháp
 */
/**
 * Chuyển đổi chuỗi cú pháp Toán học ký tự LaTeX sang mã JavaScript thực thi
 * KÈM THEO HỆ THỐNG BẮT LỖI TOÁN HỌC CHUYÊN SÂU
 */
function compileMath(latex) {

    if (!latex || latex.trim() === '') return { fn: null, error: '' };
    let expr = latex;
    
    if (expr.includes('=')) {
        let parts = expr.split('=');
        if (parts[0].trim() === 'y') {
            if (parts[1].trim() === '') return { fn: null, error: '' };
            expr = parts[1];
        }
        else return { fn: null, error: 'Lỗi: Chỉ hỗ trợ hàm số dạng y = f(x)' }; 
    }

    expr = expr.replace(/\s+/g, '');
    expr = expr.replace(/\\left\(/g, '(').replace(/\\right\)/g, ')');
    expr = expr.replace(/\\left\|(.*?)\\right\|/g, 'Math.abs($1)');
    expr = expr.replace(/\|(.*?)\|/g, 'Math.abs($1)');
    expr = expr.replace(/\\sin/g, 'Math.sin');
    expr = expr.replace(/\\cos/g, 'Math.cos');
    expr = expr.replace(/\\tan/g, 'Math.tan');
    expr = expr.replace(/\\ln/g, 'Math.log');
    expr = expr.replace(/\\sqrt{([^}]+)}/g, 'Math.sqrt($1)');
    expr = expr.replace(/\\sqrt/g, 'Math.sqrt'); 

    let prev = "";
    while(expr !== prev) {
        prev = expr;
        expr = expr.replace(/\\frac{([^\{\}]+)}{([^\{\}]+)}/g, '(($1)/($2))');
    }
    expr = expr.replace(/\\frac{(.*?)}{(.*?)}/g, '(($1)/($2))');
    expr = expr.replace(/\\pi/g, 'Math.PI');
    expr = expr.replace(/\\cdot/g, '*');
    expr = expr.replace(/(Math\.(?:sin|cos|tan|log|log10|abs|sqrt))([xX\d\.e]+)/g, '$1($2)');
    expr = expr.replace(/(\d)([xXe])/g, '$1*$2');
    expr = expr.replace(/([xXe])([xXe])/g, '$1*$2');
    expr = expr.replace(/([xXe])([xXe])/g, '$1*$2'); 
    expr = expr.replace(/e/g, 'Math.E'); 
    expr = expr.replace(/\^{([^}]+)}/g, '**($1)');
    expr = expr.replace(/\^([0-9a-zA-Z\.\-]+)/g, '**$1');
    expr = expr.replace(/(\d)(Math)/g, '$1*$2');
    expr = expr.replace(/([xX])(Math)/g, '$1*$2');
    expr = expr.replace(/\)(x)/g, ')*$1');
    expr = expr.replace(/\)\(/g, ')*(');
    expr = expr.replace(/([xX\d])\(/g, '$1*(');
    expr = expr.replace(/X/g, 'x');
    expr = expr.replace(/(^|[\(\=\+\-\*\/])\s*-/g, '$1(-1)*');
    try { 
        let fn = new Function('x', 'return ' + expr + ';'); 
        if (!expr.includes('x')) {
            let testVal = fn(1);
            if (isNaN(testVal)) return { fn: null, error: 'Lỗi toán học: Căn số âm hoặc vô định!' };
            if (!isFinite(testVal)) return { fn: null, error: 'Lỗi toán học: Phép chia cho 0!' };
        } else {
            fn(1); 
        }
        return { fn: fn, error: '' }; 
    } catch(e) { 
        if (e instanceof ReferenceError) {
            return { fn: null, error: 'Lỗi cú pháp: Biểu thức chứa chữ cái không hợp lệ!' };
        }
        return { fn: null, error: 'Lỗi cú pháp: Cấu trúc toán học không hoàn chỉnh!' }; 
    }
}