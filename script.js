// إعدادات عامة
const CANVAS_SIZE = 1080;
const FRAME_PATH = 'assets/avatar.png'; // تأكد من وضع الملف في هذا المسار

// عناصر DOM
const fileInput = document.getElementById('file-input');
const browseBtn = document.getElementById('browse-btn');
const dropZone = document.getElementById('drop-zone');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const downloadBtn = document.getElementById('download-btn');

// تحميل إطار الصورة مسبقاً
let frameImage = new Image();
frameImage.src = FRAME_PATH;
let frameLoaded = false;
frameImage.onload = () => { frameLoaded = true; inform('تم تحميل الإطار بنجاح'); };
frameImage.onerror = () => { frameLoaded = false; warn('تعذر العثور على الإطار assets/avatar.png — سيتم المتابعة بدون إطار'); };

// أدوات مساعدة
function inform(msg){ statusEl.textContent = msg; statusEl.style.color = '#d5c4bd'; }
function warn(msg){ statusEl.textContent = msg; statusEl.style.color = '#d3624c'; }
function clearStatus(){ statusEl.textContent = ''; }

// نص افتراضي داخل لوحة الرسم قبل رفع الصورة
function drawPlaceholder(){
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  // الخلفية مرئية من CSS (#d5c4bd)، لذا نتركها شفافة هنا
  ctx.clearRect(0,0,canvas.width,canvas.height);

  const message = 'اسحب صورتك هنا أو اضغط "اختر صورة"';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // ظل خفيف لتحسين الوضوح
  ctx.shadowColor = 'rgba(0,0,0,0.08)';
  ctx.shadowBlur = 2;

  ctx.font = '700 42px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
  ctx.fillStyle = '#702414'; // var(--text-b)
  ctx.fillText(message, canvas.width/2, canvas.height/2);

  ctx.shadowBlur = 0;
  ctx.font = '400 22px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
  ctx.fillStyle = '#9f3b2a'; // var(--text-a)
  ctx.fillText('النتيجة ستكون 1080×1080', canvas.width/2, canvas.height/2 + 48);
}

function fitCover(srcW, srcH, dst){
  // يحسب مستطيل القص لرسم الصورة مغطيةً كامل المربع
  const sRatio = srcW / srcH;
  const dRatio = 1; // لأننا نرسم داخل مربع
  let sx, sy, sw, sh;
  if (sRatio > dRatio){
    // الصورة أعرض من المطلوب: قص من العرض
    sh = srcH;
    sw = sh * dRatio;
    sx = (srcW - sw) / 2;
    sy = 0;
  } else {
    // الصورة أطول من المطلوب: قص من الارتفاع
    sw = srcW;
    sh = sw / dRatio;
    sx = 0;
    sy = (srcH - sh) / 2;
  }
  return { sx, sy, sw, sh, dx:0, dy:0, dw:dst, dh:dst };
}

async function renderWithFrame(file){
  clearStatus();
  if (!file) return;

  const img = await readImageFromFile(file);

  // حضّر لوحة الرسم
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  // خلفية داكنة في حال كانت الصورة بها شفافية
  ctx.fillStyle = '#111';
  ctx.fillRect(0,0,canvas.width,canvas.height);

  // أرسم الصورة مغطيّة كامل المربع
  const { sx, sy, sw, sh, dx, dy, dw, dh } = fitCover(img.naturalWidth, img.naturalHeight, CANVAS_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

  // أرسم الإطار إن وُجد
  if (frameLoaded){
    ctx.drawImage(frameImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  }

  downloadBtn.disabled = false;
  inform('جاهز للتنزيل');
}

function readImageFromFile(file){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// أحداث الواجهة
browseBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (file) await renderWithFrame(file);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));

dropZone.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer.files?.[0];
  if (file && file.type.startsWith('image/')){
    await renderWithFrame(file);
  } else {
    warn('رجاءً أفلت ملف صورة صالح');
  }
});

// تنزيل الناتج
downloadBtn.addEventListener('click', () => {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'image-1080.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, 'image/png');
});

// عرض الجملة الافتراضية في لوحة الرسم عند تحميل الصفحة
drawPlaceholder();
