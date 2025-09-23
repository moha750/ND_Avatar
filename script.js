// إعدادات عامة
const CANVAS_SIZE = 1080;
const FRAME_PATH = 'assets/avatar.png'; // تأكد من وضع الملف في هذا المسار

// عناصر DOM
const fileInput = document.getElementById('file-input');
const browseBtn = document.getElementById('browse-btn');
const dropZone = document.getElementById('drop-zone');
const startBtn = document.getElementById('start-btn');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const downloadBtn = document.getElementById('download-btn');
// زر إعادة القص سيُضاف لاحقًا إلى HTML عبر JS إن لم يكن موجودًا


// رسم نص تمهيدي في وسط اللوحة قبل رفع أي صورة
async function drawPlaceholder(){
  const msg = 'هنا ستعرض الصورة بعد رفعها';
  // تأكد أن أبعاد اللوحة مضبوطة على الحجم الافتراضي في الـ HTML
  canvas.width = canvas.width; // يمسح المحتوى ويحافظ على الأبعاد المحددة سلفًا
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // حجم خط نسبي ليتناسب مع 1080×1080 ويعمل جيدًا عند تصغير المعاينة
  const fontSize = Math.max(24, Math.floor(CANVAS_SIZE * 0.04));
  // حاول تحميل خط Saudi قبل الرسم لضمان ظهوره على اللوحة
  try { await document.fonts?.load(`${fontSize}px 'Saudi'`); } catch(_) {}
  ctx.font = `${fontSize}px 'Saudi', system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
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
let frameReadyResolve;
let frameReadyPromise = new Promise((resolve) => { frameReadyResolve = resolve; });
frameImage.onload = () => { frameLoaded = true; frameReadyResolve?.(); };
frameImage.onerror = () => { frameLoaded = false; warn('تعذر العثور على الإطار assets/avatar.png — سيتم المتابعة بدون إطار'); frameReadyResolve?.(); };

// انتظار إطار الهوية لفترة قصيرة قبل الرسم لضمان دمجه في النتيجة
async function waitForFrame(timeoutMs = 1200){
  if (frameLoaded) return true;
  try{
    await Promise.race([
      frameReadyPromise,
      new Promise((resolve) => setTimeout(resolve, timeoutMs))
    ]);
  }catch(_){/* تجاهل */}
  return frameLoaded;
}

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

  // أرسم الإطار بعد التأكد من جاهزيته قدر الإمكان
  if (await waitForFrame()){
    try { ctx.drawImage(frameImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE); } catch(_){}
  }

  // استعادة السياق بعد القصّ
  ctx.restore();

  downloadBtn.disabled = false;
  clearStatus();
  try { ensureDeleteButton(); } catch(_) {}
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
  // فعّل زر الحذف عند وجود صورة محددة
  try { ensureDeleteButton(); } catch(_) {}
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
  if (await waitForFrame()){
    try { ctx.drawImage(frameImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE); } catch(_){}
  }
  ctx.restore();
  downloadBtn.disabled = false;
  clearStatus();
  try { ensureDeleteButton(); } catch(_) {}
}

// أحداث الواجهة
startBtn?.addEventListener('click', () => {
  document.getElementById('drop-zone')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  // لم يعد يفتح منتقي الملفات تلقائيًا — فقط ينتقل إلى قسم الرفع
});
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
    recropBtn.className = 'btn';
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

// زر حذف الصورة
let deleteBtn = document.getElementById('delete-btn');
function ensureDeleteButton(){
  if (!deleteBtn){
    deleteBtn = document.createElement('button');
    deleteBtn.id = 'delete-btn';
    deleteBtn.className = 'btn';
    deleteBtn.textContent = 'حذف الصورة';
    const actions = document.querySelector('.actions');
    // ضع زر الحذف قبل زر إعادة القص ليكون ترتيبه: حذف، إعادة قص، تنزيل
    actions?.insertBefore(deleteBtn, actions.firstChild);
  }
  deleteBtn.disabled = !lastSelectedDataUrl;
}

function clearImage(){
  // مسح اللوحة وإظهار النص التمهيدي
  drawPlaceholder();
  // تعطيل التنزيل وإعادة القص
  downloadBtn.disabled = true;
  lastSelectedDataUrl = null;
  ensureRecropButton();
  ensureDeleteButton();
  clearStatus();
}

ensureDeleteButton();
deleteBtn.addEventListener('click', clearImage);

// تنزيل الناتج
downloadBtn.addEventListener('click', () => {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'كُل عام وسعوديتنا بخير.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    // افتح نافذة المشاركة بعد بدء التنزيل
    try { openShareModal(); } catch(_) {}
  }, 'image/png');
});

// نموذج تواصل معنا — إرسال عبر mailto
const contactForm = document.getElementById('contact-form');
contactForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const to = form?.dataset?.email || 'clubadeeb@example.com';
  const name = form.querySelector('input[name="name"]')?.value?.trim() || '';
  const email = form.querySelector('input[name="email"]')?.value?.trim() || '';
  const message = form.querySelector('textarea[name="message"]')?.value?.trim() || '';

  const subject = encodeURIComponent(`رسالة من ${name || 'زائر'}`);
  const bodyLines = [
    `الاسم: ${name}`,
    `البريد: ${email}`,
    '',
    'الرسالة:',
    message,
    '',
    '— مرسلة من موقع مولّد صورة أدِيب —'
  ];
  const body = encodeURIComponent(bodyLines.join('\n'));

  const href = `mailto:${to}?subject=${subject}&body=${body}`;
  window.location.href = href;
  inform('تم فتح برنامج البريد لإرسال رسالتك');
  form.reset();
});

// ——— نافذة مشاركة الرابط بعد التنزيل ———
const shareModal = document.getElementById('share-modal');
const shareXBtn = document.getElementById('share-x');
const shareWhatsappBtn = document.getElementById('share-whatsapp');
const shareInstagramBtn = document.getElementById('share-instagram');
const copyLinkBtn = document.getElementById('copy-link');
const copyHintEl = document.getElementById('copy-hint');
const shareCloseBtn = document.getElementById('share-close');
const shareBackdrop = shareModal?.querySelector('.modal-backdrop');

function getShareUrl(){
  try { return window.location.origin + window.location.pathname; } catch(_) { return window.location.href; }
}

function populateShareLinks(){
  const url = encodeURIComponent(getShareUrl());
  const text = encodeURIComponent('جرّبت مولّد صورة أدِيب – كُل عام وسعوديتنا بخير 🇸🇦');
  if (shareXBtn) shareXBtn.href = `https://twitter.com/intent/tweet?text=${text}&url=${url}`;
  if (shareWhatsappBtn) shareWhatsappBtn.href = `https://wa.me/?text=${text}%20${url}`;
  // Instagram لا يدعم مشاركة روابط عبر واجهة ويب مباشرة؛ سنعالجها بنسخ الرابط وفتح التطبيق/الموقع.
}

function openShareModal(){
  populateShareLinks();
  if (!shareModal) return;
  shareModal.classList.add('show');
  shareModal.setAttribute('aria-hidden', 'false');
}

function closeShareModal(){
  if (!shareModal) return;
  shareModal.classList.remove('show');
  shareModal.setAttribute('aria-hidden', 'true');
  if (copyHintEl) copyHintEl.textContent = '';
}

// تمت إزالة زر المشاركة النظامية من الواجهة

copyLinkBtn?.addEventListener('click', async () => {
  const url = getShareUrl();
  try{
    await navigator.clipboard?.writeText(url);
    if (copyHintEl) copyHintEl.textContent = 'تم نسخ الرابط!';
  }catch(_){
    // بديل بسيط إن فشل الوصول للحافظة
    const temp = document.createElement('input');
    temp.value = url;
    document.body.appendChild(temp);
    temp.select();
    try { document.execCommand('copy'); if (copyHintEl) copyHintEl.textContent = 'تم نسخ الرابط!'; } catch(__){ if (copyHintEl) copyHintEl.textContent = url; }
    temp.remove();
  }
});

shareCloseBtn?.addEventListener('click', closeShareModal);
shareBackdrop?.addEventListener('click', closeShareModal);

// مشاركة إنستغرام: انسخ الرابط وافتح instagram.com ليقوم المستخدم باللصق يدويًا
shareInstagramBtn?.addEventListener('click', async (e) => {
  e.preventDefault();
  const url = getShareUrl();
  try { await navigator.clipboard?.writeText(url); if (copyHintEl) copyHintEl.textContent = 'تم نسخ الرابط!'; } catch(_) {}
  window.open('https://instagram.com/', '_blank', 'noopener');
});
