import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const ASET_DIR = path.join(ROOT, "aset");
const DATA_FILE = path.join(ROOT, "data", "album-data.js");

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
const VIDEO_EXT = new Set([".mp4", ".mov", ".webm"]);

function loadExistingData() {
  const code = fs.readFileSync(DATA_FILE, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.ALBUM_DATA;
}

function scanFolder(folderRel) {
  const abs = path.join(ROOT, folderRel);
  if (!fs.existsSync(abs)) return { photos: [], videos: [] };
  const entries = fs.readdirSync(abs, { withFileTypes: true }).filter((d) => d.isFile());
  const photos = [];
  const videos = [];

  for (const entry of entries) {
    const ext = path.extname(entry.name).toLowerCase();
    const relSrc = `${folderRel.replace(/\\/g, "/")}/${entry.name}`;
    if (IMAGE_EXT.has(ext)) {
      const thumbCandidate = path.join(
        ROOT,
        "thumbs",
        path.relative(ASET_DIR, path.join(abs, `${path.parse(entry.name).name}.jpg`))
      );
      const hasThumb = fs.existsSync(thumbCandidate);
      photos.push({
        id: `${path.basename(folderRel)}-${entry.name}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        filename: entry.name,
        src: relSrc,
        thumb: hasThumb ? path.relative(ROOT, thumbCandidate).replace(/\\/g, "/") : relSrc,
        caption: path.parse(entry.name).name.replace(/[_-]+/g, " ")
      });
    } else if (VIDEO_EXT.has(ext)) {
      videos.push({
        id: `${path.basename(folderRel)}-vid-${entry.name}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        filename: entry.name,
        src: relSrc,
        title: path.parse(entry.name).name.replace(/[_-]+/g, " "),
        caption: `Rekaman video ${entry.name}`
      });
    }
  }
  return { photos, videos };
}

const album = loadExistingData();

for (const ch of album.chapters) {
  const existingPhotoMap = new Map(ch.photos.map((p) => [p.filename, p]));
  const existingVideoMap = new Map(ch.videos.map((v) => [v.filename, v]));
  const scanned = scanFolder(ch.folder);

  // Keep curated order for existing files, append any newly added files
  const keptPhotos = ch.photos.filter((p) => scanned.photos.some((sp) => sp.filename === p.filename));
  const newPhotos = scanned.photos.filter((sp) => !existingPhotoMap.has(sp.filename));
  ch.photos = [...keptPhotos, ...newPhotos];

  const keptVideos = ch.videos.filter((v) => scanned.videos.some((sv) => sv.filename === v.filename));
  const newVideos = scanned.videos.filter((sv) => !existingVideoMap.has(sv.filename));
  ch.videos = [...keptVideos, ...newVideos];
}

const output = `window.ALBUM_DATA = ${JSON.stringify(album, null, 2)};\n`;
fs.writeFileSync(DATA_FILE, output, "utf8");
console.log("Album data berhasil disinkronkan dari folder aset/.");
