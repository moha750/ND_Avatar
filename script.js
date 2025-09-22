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
// زر إعادة القص سيُضاف لاحقًا إلى HTML عبر JS إن لم يكن موجودًا


// رسم نص تمهيدي في وسط اللوحة قبل رفع أي صورة
function drawPlaceholder(){
  const msg = 'هنا ستعرض الصورة بعد رفعها';
  // تأكد أن أبعاد اللوحة مضبوطة على الحجم الافتراضي في الـ HTML
  canvas.width = canvas.width; // يمسح المحتوى ويحافظ على الأبعاد المحددة سلفًا
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // حجم خط نسبي ليتناسب مع 1080×1080 ويعمل جيدًا عند تصغير المعاينة
  const fontSize = Math.max(24, Math.floor(CANVAS_SIZE * 0.04));
  ctx.font = `${fontSize}px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
  ctx.fillStyle = '#702414';
  ctx.fillText(msg, canvas.width / 2, canvas.height / 2);
  ctx.restore();
}

// عرض النص التمهيدي عند بدء الصفحة
drawPlaceholder();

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
  // قصّ اللوحة إلى دائرة لعرض وتصدير الصورة بشكل دائري (مع شفافية في الزوايا)
  ctx.save();
  ctx.beginPath();
  ctx.arc(CANVAS_SIZE/2, CANVAS_SIZE/2, CANVAS_SIZE/2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  // أرسم الصورة مغطيّة كامل المربع
  const { sx, sy, sw, sh, dx, dy, dw, dh } = fitCover(img.naturalWidth, img.naturalHeight, CANVAS_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

  // أرسم الإطار إن وُجد
  if (frameLoaded){
    ctx.drawImage(frameImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  }

  // استعادة السياق بعد القصّ
  ctx.restore();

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

// إعداد القص باستخدام Cropper.js
const cropperModal = document.getElementById('cropper-modal');
const cropperImg = document.getElementById('cropper-image');
const cropConfirm = document.getElementById('crop-confirm');
const cropCancel = document.getElementById('crop-cancel');
const backdrop = cropperModal?.querySelector('.modal-backdrop');
let cropper = null;
let lastSelectedDataUrl = null; // للاحتفاظ بآخر صورة تم اختيارها قبل القص
let scaleX = 1, scaleY = 1; // حالات القلب

function openCropper(dataUrl){
  lastSelectedDataUrl = dataUrl;
  // حدّث حالة زر إعادة القص عند اختيار صورة
  try { ensureRecropButton(); } catch(_) {}
  cropperImg.src = dataUrl;
  cropperModal.classList.add('show');
  cropperModal.setAttribute('aria-hidden', 'false');
  // انتظر تحميل الصورة قبل إنشاء القص
  cropperImg.onload = () => {
    if (cropper) { cropper.destroy(); cropper = null; }
    // إعادة تعيين حالات القلب عند الفتح
    scaleX = 1; scaleY = 1;
    cropper = new Cropper(cropperImg, {
      viewMode: 1,
      aspectRatio: 1,
      dragMode: 'move',
      autoCropArea: 1,
      background: false,
      movable: true,
      zoomable: true,
      rotatable: true,
      scalable: true,
    });
    inform('أداة القص جاهزة — يمكنك التحريك، التكبير، التدوير والقلب');
  };
}

function closeCropper(){
  if (cropper) { cropper.destroy(); cropper = null; }
  cropperModal.classList.remove('show');
  cropperModal.setAttribute('aria-hidden', 'true');
}

async function handleFileForCrop(file){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// تأكيد/إلغاء القص
cropConfirm.addEventListener('click', async () => {
  if (!cropper) return;
  const croppedCanvas = cropper.getCroppedCanvas({ width: CANVAS_SIZE, height: CANVAS_SIZE, imageSmoothingEnabled: true, imageSmoothingQuality: 'high' });
  // مرّر الناتج إلى مسار المعالجة الحالي
  const dataUrl = croppedCanvas.toDataURL('image/png');
  // استخدم مسار القراءة الحالي عبر إنشاء Image من dataUrl
  const img = new Image();
  img.onload = async () => {
    // سنبني Blob مؤقت من dataUrl لاستخدام نفس renderWithFrame(file)؟ بدلاً من ذلك نكتب نسخة مخصصة ترسم من Image مباشرة
    await renderFromImage(img);
    closeCropper();
    try { ensureRecropButton(); } catch(_) {}
  };
  img.src = dataUrl;
});

cropCancel.addEventListener('click', () => closeCropper());
backdrop?.addEventListener('click', () => closeCropper());

// توصيل أزرار التدوير والقلب وإعادة الضبط
const rotateLeftBtn = document.getElementById('rotate-left');
const rotateRightBtn = document.getElementById('rotate-right');
const flipHBtn = document.getElementById('flip-h');
const flipVBtn = document.getElementById('flip-v');
const resetBtn = document.getElementById('reset');

rotateLeftBtn?.addEventListener('click', () => {
  if (!cropper) { warn('افتح أداة القص أولاً'); return; }
  cropper.rotate(-90);
  inform('تم تدوير الصورة 90° يسار');
});
rotateRightBtn?.addEventListener('click', () => {
  if (!cropper) { warn('افتح أداة القص أولاً'); return; }
  cropper.rotate(90);
  inform('تم تدوير الصورة 90° يمين');
});
flipHBtn?.addEventListener('click', () => {
  if (!cropper) { warn('افتح أداة القص أولاً'); return; }
  scaleX = scaleX * -1; cropper.scaleX(scaleX);
  inform(scaleX === -1 ? 'تم قلب الصورة أفقيًا' : 'تم إرجاع الاتجاه الأفقي');
});
flipVBtn?.addEventListener('click', () => {
  if (!cropper) { warn('افتح أداة القص أولاً'); return; }
  scaleY = scaleY * -1; cropper.scaleY(scaleY);
  inform(scaleY === -1 ? 'تم قلب الصورة عموديًا' : 'تم إرجاع الاتجاه العمودي');
});
resetBtn?.addEventListener('click', () => {
  if (!cropper) { warn('افتح أداة القص أولاً'); return; }
  cropper.reset(); scaleX = 1; scaleY = 1; inform('تمت إعادة الضبط');
});

// دالة ترسم من Image مباشرة (بديلة عن renderWithFrame(file) بعد القص)
async function renderFromImage(img){
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  ctx.save();
  ctx.beginPath();
  ctx.arc(CANVAS_SIZE/2, CANVAS_SIZE/2, CANVAS_SIZE/2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  // الصورة من cropper بالفعل مربعة بحجم 1080، لكن نستخدم drawImage لملء الكل
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  if (frameLoaded){
    ctx.drawImage(frameImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  }
  ctx.restore();
  downloadBtn.disabled = false;
  inform('جاهز للتنزيل بعد القص');
}

// أحداث الواجهة
browseBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (file) {
    const dataUrl = await handleFileForCrop(file);
    openCropper(dataUrl);
  }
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
    const dataUrl = await handleFileForCrop(file);
    openCropper(dataUrl);
  } else {
    warn('رجاءً أفلت ملف صورة صالح');
  }
});

// زر إعادة القص بجانب التنزيل
let recropBtn = document.getElementById('recrop-btn');
function ensureRecropButton(){
  if (!recropBtn){
    recropBtn = document.createElement('button');
    recropBtn.id = 'recrop-btn';
    recropBtn.className = 'btn primary';
    recropBtn.textContent = 'إعادة قص';
    const actions = document.querySelector('.actions');
    actions?.insertBefore(recropBtn, actions.firstChild);
  }
  recropBtn.disabled = !lastSelectedDataUrl;
}

ensureRecropButton();
recropBtn.addEventListener('click', () => {
  if (!lastSelectedDataUrl) return;
  openCropper(lastSelectedDataUrl);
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
