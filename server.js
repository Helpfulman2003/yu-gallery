import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'images.json');
const DIST_DIR = path.join(__dirname, 'dist');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, '[]', 'utf8');
}

function readImages() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeImages(images) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(images, null, 2), 'utf8');
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    const safeExt = /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '.png';
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    cb(null, `${unique}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB / ảnh
    files: 20,
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ hỗ trợ file ảnh (image/*).'));
    }
  },
});

const app = express();
app.use(express.json());
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.get('/api/images', (_req, res) => {
  res.json({ images: readImages() });
});

app.post('/api/images', upload.array('files', 20), (req, res) => {
  const files = req.files || [];
  if (files.length === 0) {
    return res.status(400).json({ error: 'Không có file ảnh nào được gửi lên.' });
  }

  const current = readImages();
  const created = files.map((file) => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.originalname || file.filename,
    src: `/uploads/${file.filename}`,
    filename: file.filename,
    createdAt: Date.now(),
  }));

  writeImages([...current, ...created]);
  res.status(201).json({ images: created });
});

app.post('/api/images/url', (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    return res.status(400).json({ error: 'URL ảnh phải bắt đầu bằng http:// hoặc https://' });
  }

  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: String(req.body?.name || rawUrl),
    src: rawUrl,
    createdAt: Date.now(),
  };

  const current = readImages();
  writeImages([...current, item]);
  res.status(201).json({ image: item });
});

app.delete('/api/images/:id', (req, res) => {
  const { id } = req.params;
  const current = readImages();
  const target = current.find((item) => item.id === id);

  if (!target) {
    return res.status(404).json({ error: 'Không tìm thấy ảnh.' });
  }

  if (target.filename) {
    const filePath = path.join(UPLOAD_DIR, path.basename(target.filename));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  writeImages(current.filter((item) => item.id !== id));
  res.json({ ok: true });
});

app.delete('/api/images', (_req, res) => {
  const current = readImages();
  for (const item of current) {
    if (item.filename) {
      const filePath = path.join(UPLOAD_DIR, path.basename(item.filename));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  }
  writeImages([]);
  res.json({ ok: true });
});

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || 'Có lỗi xảy ra khi xử lý yêu cầu.' });
});

app.listen(PORT, () => {
  console.log(`Egg gallery server running at http://localhost:${PORT}`);
});
