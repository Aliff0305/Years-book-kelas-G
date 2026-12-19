(() => {
  const DATA = window.ALBUM_DATA;
  const STORAGE_KEYS = {
    captions: "yb2026_captions",
    notes: "yb2026_notes",
    uploads: "yb2026_uploads"
  };

  const state = {
    currentLeaf: 0,
    mobilePage: 0,
    viewMode: "book", // 'book' | 'gallery'
    galleryFilter: "all",
    editMode: false,
    pages: [],
    totalLeaves: 0,
    chapterStarts: {},
    allPhotos: [],
    allVideos: [],
    modalPhotoIndex: 0,
    uploadTargetChapter: null,
    zIndexTimer: null,
    justDragged: false
  };

  // Safe localStorage helpers
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn("Gagal menyimpan ke localStorage:", err);
    }
  }

  let savedCaptions = loadJSON(STORAGE_KEYS.captions, {});
  let savedNotes = loadJSON(STORAGE_KEYS.notes, null);
  let savedUploads = loadJSON(STORAGE_KEYS.uploads, {});

  if (!Array.isArray(savedNotes)) {
    savedNotes = [...DATA.defaultNotes];
  }

  function getCaption(photo) {
    return savedCaptions[photo.id] ?? photo.caption ?? "";
  }

  function setCaption(photoId, newText) {
    savedCaptions[photoId] = newText;
    saveJSON(STORAGE_KEYS.captions, savedCaptions);
  }

  function getChapterPhotos(chapter) {
    const extra = Array.isArray(savedUploads[chapter.id]) ? savedUploads[chapter.id] : [];
    return [...chapter.photos, ...extra];
  }

  // Escape HTML to prevent injection from user notes/captions
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Build flat list of pages from chapters
  function buildPages() {
    const pages = [];
    const chapterStarts = {};
    const allPhotos = [];
    const allVideos = [];

    DATA.chapters.forEach((ch) => {
      const photos = getChapterPhotos(ch);
      photos.forEach((p) => allPhotos.push({ ...p, chapterTitle: ch.title, chapterId: ch.id }));
      ch.videos.forEach((v) => allVideos.push({ ...v, chapterTitle: ch.title, chapterId: ch.id }));
    });

    state.allPhotos = allPhotos;
    state.allVideos = allVideos;

    // 0: Front Cover
    pages.push({
      id: "cover-front",
      label: "Sampul Depan",
      chapterId: "cover",
      isCover: true,
      render: () => renderFrontCover(allPhotos)
    });

    // 1: Prologue / Endpaper
    pages.push({
      id: "prologue",
      label: "Kata Pengantar",
      chapterId: "toc",
      isEndpaper: true,
      render: () => renderPrologue(allPhotos.length, allVideos.length)
    });

    // 2: Table of Contents
    pages.push({
      id: "toc",
      label: "Daftar Isi",
      chapterId: "toc",
      render: () => renderTOC()
    });

    // Chapters
    DATA.chapters.forEach((ch) => {
      const photos = getChapterPhotos(ch);
      chapterStarts[ch.id] = pages.length;

      if (ch.id === "tulungagung" && photos.length >= 16) {
        // Curated storytelling layout for Tulungagung
        pages.push({
          id: `${ch.id}-opener`,
          label: `${ch.title} · Pembuka`,
          chapterId: ch.id,
          render: () => renderChapterOpenerWithHero(ch, photos[0])
        });
        pages.push({
          id: `${ch.id}-crew`,
          label: `${ch.title} · Formasi Pantai`,
          chapterId: ch.id,
          render: () => renderPhotoGridPage(ch, photos.slice(1, 4), "layout-stack-3", "FORMASI LENGKAP", 4)
        });
        pages.push({
          id: `${ch.id}-sunset`,
          label: `${ch.title} · Senja Pesisir`,
          chapterId: ch.id,
          render: () => renderPhotoGridPage(ch, photos.slice(4, 7), "layout-stack-3", "WARNA SENJA", 5)
        });
        pages.push({
          id: `${ch.id}-waves`,
          label: `${ch.title} · Garis Ombak`,
          chapterId: ch.id,
          render: () => renderPhotoGridPage(ch, photos.slice(7, 9), "layout-duo-portrait", "GARIS OMBAK", 6)
        });
        pages.push({
          id: `${ch.id}-sand`,
          label: `${ch.title} · Tawa di Pasir`,
          chapterId: ch.id,
          render: () => renderPhotoGridPage(ch, photos.slice(9, 12), "layout-trio-portrait", "TAWA SPONTAN", 7)
        });
        pages.push({
          id: `${ch.id}-splash`,
          label: `${ch.title} · Bermain Ombak`,
          chapterId: ch.id,
          render: () => renderPhotoGridPage(ch, photos.slice(12, 15), "layout-trio-portrait", "BERMAIN OMBAK", 8)
        });
        pages.push({
          id: `${ch.id}-night`,
          label: `${ch.title} · Singgah Malam`,
          chapterId: ch.id,
          render: () => renderNightFeaturePage(ch, photos[15], 9)
        });
        if (ch.videos.length > 0) {
          pages.push({
            id: `${ch.id}-videos`,
            label: `${ch.title} · Arsip Video`,
            chapterId: ch.id,
            render: () => renderVideoPage(ch, ch.videos, 10)
          });
        } else {
          pages.push({
            id: `${ch.id}-closing`,
            label: `${ch.title} · Penutup Trip`,
            chapterId: ch.id,
            isEndpaper: true,
            render: () => renderTripClosingPage(ch, photos.length)
          });
        }
      } else {
        // Dynamic layout for Buka Bersama, Vila, or expanded chapters
        pages.push({
          id: `${ch.id}-opener`,
          label: `${ch.title} · Pembuka`,
          chapterId: ch.id,
          render: () => renderChapterOpenerOnly(ch, photos)
        });

        if (photos.length === 0) {
          pages.push({
            id: `${ch.id}-slots`,
            label: `${ch.title} · Slot Album`,
            chapterId: ch.id,
            render: () => renderEmptyChapterSlots(ch)
          });
        } else {
          for (let i = 0; i < photos.length; i += 3) {
            const slice = photos.slice(i, i + 3);
            const layout =
              slice.length === 1
                ? "layout-night-feature"
                : slice.length === 2
                  ? "layout-duo-portrait"
                  : "layout-stack-3";
            pages.push({
              id: `${ch.id}-p-${i}`,
              label: `${ch.title} · Hal ${Math.floor(i / 3) + 1}`,
              chapterId: ch.id,
              render: () => renderPhotoGridPage(ch, slice, layout, `${ch.title.toUpperCase()}`, pages.length)
            });
          }
          if (ch.videos.length > 0) {
            pages.push({
              id: `${ch.id}-videos`,
              label: `${ch.title} · Video`,
              chapterId: ch.id,
              render: () => renderVideoPage(ch, ch.videos, pages.length)
            });
          }
        }
      }
    });

    // Ensure guestbook sits cleanly on a two-page spread [left, right] before back cover
    if (pages.length % 2 === 0) {
      pages.push({
        id: "interlude",
        label: "Jeda Cerita 2026",
        chapterId: "notes",
        isEndpaper: true,
        render: () => renderInterludePage()
      });
    }

    chapterStarts.notes = pages.length;
    pages.push({
      id: "notes-wall",
      label: "Pesan & Kesan 2026",
      chapterId: "notes",
      render: () => renderNotesWallPage()
    });

    pages.push({
      id: "notes-form",
      label: "Tulis Pesan 2026",
      chapterId: "notes",
      render: () => renderNotesFormPage()
    });

    // Final Back Cover (must be odd index = back of last sheet)
    pages.push({
      id: "cover-back",
      label: "Sampul Belakang",
      chapterId: "cover-back",
      isCover: true,
      render: () => renderBackCover()
    });

    state.pages = pages;
    state.totalLeaves = pages.length / 2;
    state.chapterStarts = chapterStarts;
  }

  /* ==================== PAGE RENDERERS ==================== */

  function renderFrontCover(allPhotos) {
    const preview = allPhotos.slice(0, 3);
    const previewHtml = preview
      .map((p) => `<img class="cover-mini-photo" src="${esc(p.thumb || p.src)}" alt="${esc(p.caption)}" />`)
      .join("");

    return `
      <div class="cover-inner">
        <div class="cover-ribbon" aria-hidden="true"></div>
        <div class="cover-frame">
          <span class="cover-top-tag">${esc(DATA.edition)}</span>
          <div class="cover-center">
            <div class="cover-year-emblem">${esc(DATA.year)}</div>
            <h1 class="cover-title">${esc(DATA.title)}</h1>
            <div class="cover-divider"></div>
            <p class="cover-subtitle">${esc(DATA.subtitle)}</p>
            <div class="cover-preview-strip">${previewHtml}</div>
          </div>
          <div>
            <button class="cover-cta" data-action="open-book">
              Buka Buku Album &rarr;
            </button>
            <p class="cover-slide-hint">Geser (slide) ke kiri atau klik untuk membuka</p>
          </div>
        </div>
      </div>
    `;
  }

  function renderBackCover() {
    return `
      <div class="cover-inner">
        <div class="cover-frame">
          <span class="cover-top-tag">ARCHIVE EDITION</span>
          <div class="cover-center">
            <div class="cover-year-emblem" style="font-size: 46px;">2026</div>
            <h2 class="cover-title" style="font-size: 20px;">TERIMA KASIH 2026</h2>
            <div class="cover-divider"></div>
            <p class="cover-subtitle">
              "Foto boleh diam, tapi setiap kali halaman ini dibuka, tawa di dalamnya kembali hidup."
            </p>
          </div>
          <button class="cover-cta" data-action="first-page">
            &larr; Kembali ke Sampul
          </button>
        </div>
      </div>
    `;
  }

  function renderPrologue(photoCount, videoCount) {
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">PROLOG · 2026</span>
          <span class="page-folio">i</span>
        </div>
        <div class="prologue-box">
          <span class="stamp-2026">COLLECTION · 2026</span>
          <h2 class="editorial-h1">Lembaran Cerita Tahun 2026</h2>
          <p class="editorial-lead">${esc(DATA.dedication)}</p>
          <div class="stats-row">
            <div class="stat-card">
              <span class="stat-num">${DATA.chapters.length}</span>
              <span class="stat-lbl">Bab Cerita</span>
            </div>
            <div class="stat-card">
              <span class="stat-num">${photoCount}</span>
              <span class="stat-lbl">Foto Tersimpan</span>
            </div>
            <div class="stat-card">
              <span class="stat-num">${videoCount > 0 ? videoCount : esc(DATA.year)}</span>
              <span class="stat-lbl">${videoCount > 0 ? "Video Klip" : "Edisi Tahun"}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderTOC() {
    const itemsHtml = DATA.chapters
      .map((ch) => {
        const photos = getChapterPhotos(ch);
        const rightThumb =
          photos.length > 0
            ? `<img class="toc-thumb" src="${esc(photos[0].thumb || photos[0].src)}" alt="${esc(ch.title)}" />`
            : `<span class="toc-badge-empty">Siap Diisi</span>`;
        const meta =
          photos.length > 0
            ? `${ch.date} · ${photos.length} Foto${ch.videos.length ? ` · ${ch.videos.length} Video` : ""}`
            : `${ch.date} · Menunggu foto di ${ch.folder}`;

        return `
          <button class="toc-item" data-jump-chapter="${esc(ch.id)}">
            <span class="toc-num" style="color:${esc(ch.themeColor)}">${esc(ch.number)}</span>
            <div class="toc-info">
              <div class="toc-title">${esc(ch.title)}</div>
              <div class="toc-meta">${esc(meta)}</div>
            </div>
            ${rightThumb}
          </button>
        `;
      })
      .join("");

    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">DAFTAR ISI</span>
          <span class="page-folio">ii</span>
        </div>
        <div>
          <h2 class="editorial-h1" style="font-size: clamp(22px, 2.2vw, 28px);">Bab Kenangan 2026</h2>
          <p class="chapter-desc">Pilih salah satu bab di bawah untuk langsung membuka halamannya.</p>
        </div>
        <div class="toc-list">
          ${itemsHtml}
          <button class="toc-item" data-jump-chapter="notes">
            <span class="toc-num" style="color:#8f6a2e">04</span>
            <div class="toc-info">
              <div class="toc-title">Pesan &amp; Tanda Tangan</div>
              <div class="toc-meta">${savedNotes.length} catatan tersimpan · Tulis pesanmu</div>
            </div>
            <span class="toc-badge-empty">Guestbook</span>
          </button>
        </div>
      </div>
    `;
  }

  function renderPhotoCard(photo, extraClass = "") {
    const caption = getCaption(photo);
    const imgSrc = photo.thumb || photo.src;
    const orientClass = photo.orientation === "portrait" ? "is-portrait" : "";
    return `
      <article class="photo-card ${extraClass}">
        <div class="photo-frame ${orientClass}" data-open-photo="${esc(photo.id)}" title="Klik untuk memperbesar foto">
          <img src="${esc(imgSrc)}" alt="${esc(caption)}" loading="lazy" />
        </div>
        <div class="photo-caption-wrap">
          <p class="photo-caption" title="${esc(caption)}">${esc(caption)}</p>
          <button class="caption-edit-btn" data-edit-caption="${esc(photo.id)}" title="Ubah keterangan foto">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </button>
        </div>
      </article>
    `;
  }

  function renderChapterOpenerWithHero(ch, heroPhoto) {
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">BAB ${esc(ch.number)} · ${esc(ch.title)}</span>
          <span class="page-folio">01</span>
        </div>
        <div class="chapter-opener">
          <div>
            <div class="chapter-badge-row">
              <span class="chapter-num-pill" style="background:${esc(ch.themeColor)}">CHAPTER ${esc(ch.number)}</span>
              <span class="chapter-date-pill">${esc(ch.date)} · ${esc(ch.location)}</span>
            </div>
            <h2 class="chapter-title-lg" style="margin-top:6px;">${esc(ch.title)}</h2>
            <p class="chapter-sub-italic">${esc(ch.subtitle)}</p>
            <p class="chapter-desc" style="margin-top:6px;">${esc(ch.description)}</p>
          </div>
          <div class="layout-hero">
            ${renderPhotoCard(heroPhoto, "tilt-left")}
          </div>
        </div>
      </div>
    `;
  }

  function renderChapterOpenerOnly(ch, photos) {
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">BAB ${esc(ch.number)} · ${esc(ch.title)}</span>
          <span class="page-folio">—</span>
        </div>
        <div class="prologue-box">
          <div class="chapter-badge-row">
            <span class="chapter-num-pill" style="background:${esc(ch.themeColor)}">CHAPTER ${esc(ch.number)}</span>
            <span class="chapter-date-pill">${esc(ch.date)}</span>
          </div>
          <h2 class="chapter-title-lg">${esc(ch.title)}</h2>
          <p class="chapter-sub-italic">${esc(ch.subtitle)}</p>
          <p class="chapter-desc" style="font-size:13.5px;">${esc(ch.description)}</p>
          <div class="upload-helper-bar">
            <p class="upload-helper-text">
              Status bab: <strong>${photos.length ? `${photos.length} foto siap dilihat` : "Menunggu dokumentasi"}</strong>.<br />
              Simpan foto di <code>${esc(ch.folder)}</code> lalu jalankan <code>sync-assets.mjs</code>, atau tambah langsung di halaman sebelah.
            </p>
          </div>
        </div>
      </div>
    `;
  }

  function renderEmptyChapterSlots(ch) {
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">SLOT ALBUM · ${esc(ch.title)}</span>
          <span class="page-folio">Draft</span>
        </div>
        <div class="empty-album-board">
          <div class="polaroid-slots">
            <button class="slot-frame" data-upload-chapter="${esc(ch.id)}">
              <span class="slot-icon">+</span>
              <span class="slot-label">Momen Pertama</span>
              <small>Klik untuk pratinjau foto</small>
            </button>
            <button class="slot-frame" data-upload-chapter="${esc(ch.id)}">
              <span class="slot-icon">+</span>
              <span class="slot-label">Foto Bersama</span>
              <small>Klik untuk pratinjau foto</small>
            </button>
            <button class="slot-frame" data-upload-chapter="${esc(ch.id)}">
              <span class="slot-icon">+</span>
              <span class="slot-label">Cerita Candid</span>
              <small>Klik untuk pratinjau foto</small>
            </button>
            <button class="slot-frame" data-upload-chapter="${esc(ch.id)}">
              <span class="slot-icon">+</span>
              <span class="slot-label">Penutup Malam</span>
              <small>Klik untuk pratinjau foto</small>
            </button>
          </div>
          <div class="upload-helper-bar">
            <p class="upload-helper-text">Ingin langsung mengisi halaman <strong>${esc(ch.title)}</strong> sekarang?</p>
            <button class="btn-chapter-upload" data-upload-chapter="${esc(ch.id)}">+ Pilih Foto</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderPhotoGridPage(ch, photos, layoutClass, kickerRight, folioNum) {
    const tilts = ["tilt-left", "tilt-right", ""];
    const cards = photos.map((p, idx) => renderPhotoCard(p, tilts[idx % tilts.length])).join("");
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">${esc(ch.title)} · ${esc(kickerRight)}</span>
          <span class="page-folio">${String(folioNum).padStart(2, "0")}</span>
        </div>
        <div class="${layoutClass}">
          ${cards}
        </div>
      </div>
    `;
  }

  function renderNightFeaturePage(ch, photo, folioNum) {
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">${esc(ch.title)} · SINGGAH MALAM</span>
          <span class="page-folio">${String(folioNum).padStart(2, "0")}</span>
        </div>
        <div class="layout-night-feature">
          <p class="chapter-desc">
            Perjalanan pulang selalu punya ceritanya sendiri — berhenti sebentar di bawah lampu masjid, helm masih terpasang, tapi tawa belum habis.
          </p>
          ${renderPhotoCard(photo, "tilt-right")}
        </div>
      </div>
    `;
  }

  function renderVideoPage(ch, videos, folioNum) {
    const sprockets = Array.from({ length: 9 }, () => "<span></span>").join("");
    const cards = videos
      .map(
        (v) => `
        <article class="film-card" data-open-video="${esc(v.id)}">
          <div class="film-sprockets" aria-hidden="true">${sprockets}</div>
          <div class="film-preview">
            <video src="${esc(v.src)}#t=0.5" muted preload="metadata" playsinline></video>
            <div class="film-play-overlay">
              <div class="play-circle" aria-label="Putar Video">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </div>
            </div>
          </div>
          <div class="film-meta">
            <div>
              <div class="film-title">${esc(v.title)}</div>
              <div class="film-sub">${esc(v.caption)}</div>
            </div>
            <span class="chapter-num-pill" style="background:rgba(217,181,108,0.2);color:#edd193;">MP4</span>
          </div>
          <div class="film-sprockets" aria-hidden="true">${sprockets}</div>
        </article>
      `
      )
      .join("");

    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">${esc(ch.title)} · ARSIP VIDEO</span>
          <span class="page-folio">${String(folioNum).padStart(2, "0")}</span>
        </div>
        <div class="cinema-stack">
          ${cards}
        </div>
      </div>
    `;
  }

  function renderTripClosingPage(ch, count) {
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">${esc(ch.title)} · PENUTUP TRIP</span>
          <span class="page-folio">10</span>
        </div>
        <div class="prologue-box" style="align-items:center; text-align:center;">
          <span class="stamp-2026">${esc(ch.date)}</span>
          <h2 class="editorial-h1">Sampai Jumpa di Perjalanan Berikutnya</h2>
          <p class="editorial-lead" style="max-width:340px;">
            ${count} frame kenangan dari pesisir selatan Tulungagung — dari senja keemasan sampai singgah malam sebelum pulang.
          </p>
          <div class="stats-row" style="width:100%; max-width:320px;">
            <div class="stat-card">
              <span class="stat-num">${count}</span>
              <span class="stat-lbl">Momen Foto</span>
            </div>
            <div class="stat-card">
              <span class="stat-num">05</span>
              <span class="stat-lbl">Oktober</span>
            </div>
            <div class="stat-card">
              <span class="stat-num">2026</span>
              <span class="stat-lbl">Tulungagung</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderInterludePage() {
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">CATATAN AKHIR</span>
          <span class="page-folio">—</span>
        </div>
        <div class="prologue-box" style="align-items:center; text-align:center;">
          <span class="stamp-2026">2026 MEMORIES</span>
          <h2 class="editorial-h1">Masih Banyak Bab yang Menunggu</h2>
          <p class="editorial-lead" style="max-width:340px;">
            Halaman berikutnya adalah ruang pesan dan kesan. Titipkan satu kalimat untuk diri sendiri atau teman seperjalanan di 2026.
          </p>
        </div>
      </div>
    `;
  }

  function renderNotesWallPage() {
    const notesHtml = savedNotes
      .map(
        (n) => `
        <div class="sticky-note" style="background:${esc(n.color || "#fdf1c7")}">
          <p class="sticky-text">${esc(n.text)}</p>
          <div class="sticky-foot">
            <span>— ${esc(n.author)} · ${esc(n.date)}</span>
            <button class="sticky-delete" data-delete-note="${esc(n.id)}" title="Hapus catatan">&times;</button>
          </div>
        </div>
      `
      )
      .join("");

    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">DINDING PESAN 2026</span>
          <span class="page-folio">Penutup</span>
        </div>
        <h3 class="editorial-h1" style="font-size:22px;">Jejak Kata &amp; Harapan</h3>
        <div class="notes-wall" id="notesWall">
          ${notesHtml}
        </div>
      </div>
    `;
  }

  function renderNotesFormPage() {
    return `
      <div class="page-body">
        <div class="page-header">
          <span class="page-kicker">TANDA TANGAN &amp; PESAN</span>
          <span class="page-folio">Akhir</span>
        </div>
        <div class="prologue-box" style="justify-content:space-between;">
          <div>
            <h2 class="editorial-h1" style="font-size:24px;">Tinggalkan Pesanmu di Tahun 2026</h2>
            <p class="chapter-desc" style="margin-top:6px;">
              Catatan akan langsung ditempel di halaman sebelah dan tersimpan di browser ini.
            </p>
          </div>
          <form class="note-form" data-note-form="true">
            <input type="text" name="author" placeholder="Nama kamu (mis. Alif, Tim HI...)" maxlength="36" required />
            <textarea name="text" rows="4" placeholder="Tulis pesan, kenangan paling lucu, atau harapan untuk kita semua..." maxlength="220" required></textarea>
            <button type="submit" class="note-submit-btn">Tempel Catatan</button>
          </form>
          <div class="upload-helper-bar">
            <p class="upload-helper-text">
              Selesai membaca? Klik <strong>Mode Galeri</strong> di pojok kanan atas untuk melihat semua foto dalam grid besar.
            </p>
          </div>
        </div>
      </div>
    `;
  }

  /* ==================== BOOK RENDERING & FLIP ENGINE ==================== */

  function renderBook() {
    const bookEl = document.getElementById("book");
    bookEl.innerHTML = "";

    for (let i = 0; i < state.totalLeaves; i++) {
      const frontPage = state.pages[i * 2];
      const backPage = state.pages[i * 2 + 1];

      const sheet = document.createElement("div");
      sheet.className = "sheet";
      sheet.dataset.leaf = String(i);

      const frontDiv = document.createElement("div");
      frontDiv.className = `sheet-face sheet-front ${frontPage.isCover ? "cover-face" : ""} ${frontPage.isEndpaper ? "endpaper-bg" : ""}`;
      frontDiv.innerHTML =
        frontPage.render() +
        (!frontPage.isCover ? `<button class="page-turn-zone" data-action="next-leaf">Balik &rarr;</button>` : "");

      const backDiv = document.createElement("div");
      backDiv.className = `sheet-face sheet-back ${backPage.isCover ? "cover-face cover-back-face" : ""} ${backPage.isEndpaper ? "endpaper-bg" : ""}`;
      backDiv.innerHTML =
        backPage.render() +
        (!backPage.isCover ? `<button class="page-turn-zone" data-action="prev-leaf">&larr; Kembali</button>` : "");

      sheet.appendChild(frontDiv);
      sheet.appendChild(backDiv);
      bookEl.appendChild(sheet);
    }

    applyLeafState(state.currentLeaf, false);
    renderMobileReader();
    renderTopbarPills();
    renderDrawerList();
    renderGallery();
    updateControlsUI();
  }

  function applyLeafState(targetLeaf, animate = true) {
    const clamped = Math.max(0, Math.min(state.totalLeaves, targetLeaf));
    const prevLeaf = state.currentLeaf;
    state.currentLeaf = clamped;

    const wrapper = document.getElementById("bookWrapper");
    wrapper.classList.toggle("state-cover-front", clamped === 0);
    wrapper.classList.toggle("state-cover-back", clamped === state.totalLeaves);

    const sheets = Array.from(document.querySelectorAll(".sheet"));
    if (state.zIndexTimer) {
      clearTimeout(state.zIndexTimer);
      state.zIndexTimer = null;
    }

    const movingForward = clamped > prevLeaf;

    sheets.forEach((sheet, idx) => {
      const shouldFlip = idx < clamped;
      const wasFlipped = sheet.classList.contains("flipped");

      if (animate && shouldFlip !== wasFlipped) {
        // Keep moving sheet on top of both piles during turn
        sheet.style.zIndex = String(
          state.totalLeaves + 15 + (movingForward ? state.totalLeaves - idx : idx)
        );
      } else {
        sheet.style.zIndex = shouldFlip
          ? String(idx + 1)
          : String(state.totalLeaves - idx);
      }

      sheet.classList.toggle("flipped", shouldFlip);
    });

    if (animate) {
      state.zIndexTimer = setTimeout(() => {
        sheets.forEach((sheet, idx) => {
          const isFlipped = idx < state.currentLeaf;
          sheet.style.zIndex = isFlipped
            ? String(idx + 1)
            : String(state.totalLeaves - idx);
        });
      }, 780);
    }

    // Keep mobile page synced
    state.mobilePage = Math.min(state.pages.length - 1, clamped * 2);
    renderMobileReader();
    updateControlsUI();
  }

  function goToPageIndex(pageIdx) {
    const clampedPage = Math.max(0, Math.min(state.pages.length - 1, pageIdx));
    state.mobilePage = clampedPage;
    // Page 0 -> leaf 0; Page 1 or 2 -> leaf 1; Page 3 or 4 -> leaf 2; etc.
    const targetLeaf = clampedPage === 0 ? 0 : Math.ceil(clampedPage / 2);
    applyLeafState(targetLeaf, true);
    renderMobileReader();
  }

  function renderMobileReader() {
    const container = document.getElementById("mobileReader");
    if (!container) return;
    const page = state.pages[state.mobilePage];
    if (!page) return;
    container.innerHTML = `
      <div class="mobile-page-card ${page.isCover ? "cover-face" : ""} ${page.isEndpaper ? "endpaper-bg" : ""}">
        ${page.render()}
      </div>
    `;
  }

  function updateControlsUI() {
    const isMobile = window.matchMedia("(max-width: 880px)").matches;
    const statusEl = document.getElementById("pageStatusText");
    const fillEl = document.getElementById("progressFill");

    if (isMobile) {
      const p = state.pages[state.mobilePage];
      statusEl.textContent = p ? `${p.label} (${state.mobilePage + 1}/${state.pages.length})` : "";
      const pct = (state.mobilePage / Math.max(1, state.pages.length - 1)) * 100;
      fillEl.style.width = `${pct}%`;

      document.getElementById("btnPrevPage").disabled = state.mobilePage === 0;
      document.getElementById("btnFirstPage").disabled = state.mobilePage === 0;
      document.getElementById("btnNextPage").disabled = state.mobilePage >= state.pages.length - 1;
      document.getElementById("btnLastPage").disabled = state.mobilePage >= state.pages.length - 1;
    } else {
      let label = "Sampul Depan";
      if (state.currentLeaf === state.totalLeaves) {
        label = "Sampul Belakang";
      } else if (state.currentLeaf > 0) {
        const leftPage = state.pages[state.currentLeaf * 2 - 1];
        const rightPage = state.pages[state.currentLeaf * 2];
        label = `${leftPage?.label || ""} · ${rightPage?.label || ""}`;
      }
      statusEl.textContent = label;
      const pct = (state.currentLeaf / Math.max(1, state.totalLeaves)) * 100;
      fillEl.style.width = `${pct}%`;

      const atStart = state.currentLeaf === 0;
      const atEnd = state.currentLeaf === state.totalLeaves;
      document.getElementById("btnPrevPage").disabled = atStart;
      document.getElementById("btnFirstPage").disabled = atStart;
      document.getElementById("btnPrevSide").disabled = atStart;
      document.getElementById("btnNextPage").disabled = atEnd;
      document.getElementById("btnLastPage").disabled = atEnd;
      document.getElementById("btnNextSide").disabled = atEnd;
    }

    // Highlight active chapter pill
    const activePage = isMobile
      ? state.pages[state.mobilePage]
      : state.currentLeaf === 0
        ? state.pages[0]
        : state.pages[Math.min(state.pages.length - 1, state.currentLeaf * 2)];
    const activeChapter = activePage?.chapterId || "cover";

    document.querySelectorAll(".chapter-pill").forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.pillId === activeChapter);
    });
    document.querySelectorAll(".drawer-item").forEach((item) => {
      const idx = Number(item.dataset.jumpPage);
      const isCurrent = isMobile
        ? idx === state.mobilePage
        : idx === state.currentLeaf * 2 || idx === state.currentLeaf * 2 - 1;
      item.classList.toggle("active", isCurrent);
    });
  }

  function renderTopbarPills() {
    const container = document.getElementById("chapterPills");
    const pills = [
      { id: "cover", label: "Sampul", page: 0 },
      { id: "toc", label: "Daftar Isi", page: 2 },
      ...DATA.chapters.map((ch) => ({
        id: ch.id,
        label: ch.title,
        page: state.chapterStarts[ch.id]
      })),
      { id: "notes", label: "Catatan 2026", page: state.chapterStarts.notes }
    ];

    container.innerHTML = pills
      .map(
        (p) =>
          `<button class="chapter-pill" data-pill-id="${esc(p.id)}" data-jump-page="${p.page}">${esc(p.label)}</button>`
      )
      .join("");
  }

  function renderDrawerList() {
    const list = document.getElementById("drawerList");
    list.innerHTML = state.pages
      .map(
        (p, idx) => `
        <button class="drawer-item" data-jump-page="${idx}">
          <div>
            <div class="drawer-item-title">${esc(p.label)}</div>
            <div class="drawer-item-sub">Halaman ${idx + 1} dari ${state.pages.length}</div>
          </div>
          <span>&rarr;</span>
        </button>
      `
      )
      .join("");
  }

  /* ==================== GALLERY MODE ==================== */

  function renderGallery() {
    const filtersEl = document.getElementById("galleryFilters");
    const gridEl = document.getElementById("galleryGrid");

    const filterBtns = [
      { id: "all", label: `Semua (${state.allPhotos.length + state.allVideos.length})` },
      ...DATA.chapters.map((ch) => {
        const count = getChapterPhotos(ch).length + ch.videos.length;
        return { id: ch.id, label: `${ch.title} (${count})` };
      }),
      ...(state.allVideos.length > 0 ? [{ id: "videos", label: `Video (${state.allVideos.length})` }] : [])
    ];

    filtersEl.innerHTML = filterBtns
      .map(
        (f) =>
          `<button class="filter-chip ${state.galleryFilter === f.id ? "active" : ""}" data-gallery-filter="${esc(f.id)}">${esc(f.label)}</button>`
      )
      .join("");

    const items = [];
    if (state.galleryFilter !== "videos") {
      state.allPhotos
        .filter((p) => state.galleryFilter === "all" || p.chapterId === state.galleryFilter)
        .forEach((p) => items.push({ kind: "photo", data: p }));
    }
    if (state.galleryFilter === "all" || state.galleryFilter === "videos" || DATA.chapters.some((c) => c.id === state.galleryFilter)) {
      state.allVideos
        .filter((v) => state.galleryFilter === "all" || state.galleryFilter === "videos" || v.chapterId === state.galleryFilter)
        .forEach((v) => items.push({ kind: "video", data: v }));
    }

    if (items.length === 0) {
      gridEl.innerHTML = `<p style="color:rgba(249,244,234,0.7);padding:24px 0;">Belum ada foto atau video di bab ini.</p>`;
      return;
    }

    gridEl.innerHTML = items
      .map((item) => {
        if (item.kind === "photo") {
          const p = item.data;
          const cap = getCaption(p);
          return `
            <article class="gallery-card" data-open-photo="${esc(p.id)}">
              <img src="${esc(p.thumb || p.src)}" alt="${esc(cap)}" loading="lazy" />
              <div class="gallery-card-meta">
                <span class="gallery-card-tag">${esc(p.chapterTitle)}</span>
                <p class="gallery-card-caption">${esc(cap)}</p>
              </div>
            </article>
          `;
        }
        const v = item.data;
        return `
          <article class="gallery-card" data-open-video="${esc(v.id)}">
            <video src="${esc(v.src)}#t=0.5" muted preload="metadata" playsinline></video>
            <div class="gallery-card-meta">
              <span class="gallery-card-tag">VIDEO · ${esc(v.chapterTitle)}</span>
              <p class="gallery-card-caption">${esc(v.title)}</p>
            </div>
          </article>
        `;
      })
      .join("");
  }

  /* ==================== MODALS (PHOTO & VIDEO) ==================== */

  function openPhotoModalById(photoId) {
    const idx = state.allPhotos.findIndex((p) => p.id === photoId);
    if (idx === -1) return;
    state.modalPhotoIndex = idx;
    updatePhotoModal();
    document.getElementById("photoModal").classList.remove("hidden");
  }

  function updatePhotoModal() {
    const p = state.allPhotos[state.modalPhotoIndex];
    if (!p) return;
    const cap = getCaption(p);
    document.getElementById("modalImg").src = p.src;
    document.getElementById("modalImg").alt = cap;
    document.getElementById("modalChapterTag").textContent = `BAB ${p.chapterTitle.toUpperCase()} · ${state.modalPhotoIndex + 1}/${state.allPhotos.length}`;
    document.getElementById("modalCaptionText").textContent = cap;
    document.getElementById("modalMetaText").textContent = `${p.filename || "Foto"} · ${p.width || ""}x${p.height || ""}`;
    const dl = document.getElementById("btnModalDownload");
    dl.href = p.src;
    dl.download = p.filename || "kenangan-2026.jpg";
  }

  function openVideoModalById(videoId) {
    const v = state.allVideos.find((item) => item.id === videoId);
    if (!v) return;
    const vidEl = document.getElementById("modalVideo");
    const fallbackEl = document.getElementById("videoFallback");
    const fallbackText = document.getElementById("videoFallbackText");
    const fallbackBtn = document.getElementById("btnVideoFallbackOpen");
    const dlBtn = document.getElementById("btnVideoDownload");

    fallbackEl.classList.add("hidden");
    dlBtn.href = v.src;
    dlBtn.download = v.filename || "video-2026.mp4";
    fallbackBtn.href = v.src;
    fallbackBtn.download = v.filename || "video-2026.mp4";

    vidEl.oncanplay = () => fallbackEl.classList.add("hidden");
    vidEl.onplaying = () => fallbackEl.classList.add("hidden");
    vidEl.onerror = () => {
      fallbackText.textContent =
        "Video tidak dapat diputar langsung di browser (pastikan server lokal berjalan atau gunakan tombol di bawah untuk memutar di pemutar video perangkat).";
      fallbackEl.classList.remove("hidden");
    };

    vidEl.src = v.src;
    vidEl.load();
    document.getElementById("videoChapterTag").textContent = `VIDEO · ${v.chapterTitle.toUpperCase()}`;
    document.getElementById("videoTitleText").textContent = v.title;
    document.getElementById("videoCaptionText").textContent = v.caption;
    document.getElementById("videoModal").classList.remove("hidden");
    vidEl.play().catch(() => {});
  }

  function closeModals() {
    document.getElementById("photoModal").classList.add("hidden");
    const vidModal = document.getElementById("videoModal");
    if (!vidModal.classList.contains("hidden")) {
      const vidEl = document.getElementById("modalVideo");
      vidEl.pause();
      vidEl.removeAttribute("src");
      vidEl.load();
      vidModal.classList.add("hidden");
    }
  }

  /* ==================== ACTIONS & EVENT DELEGATION ==================== */

  function stepPrev() {
    const isMobile = window.matchMedia("(max-width: 880px)").matches;
    if (isMobile) {
      if (state.mobilePage > 0) {
        state.mobilePage -= 1;
        renderMobileReader();
        updateControlsUI();
      }
    } else if (state.currentLeaf > 0) {
      applyLeafState(state.currentLeaf - 1, true);
    }
  }

  function stepNext() {
    const isMobile = window.matchMedia("(max-width: 880px)").matches;
    if (isMobile) {
      if (state.mobilePage < state.pages.length - 1) {
        state.mobilePage += 1;
        renderMobileReader();
        updateControlsUI();
      }
    } else if (state.currentLeaf < state.totalLeaves) {
      applyLeafState(state.currentLeaf + 1, true);
    }
  }

  function handleCaptionEdit(photoId) {
    const photo = state.allPhotos.find((p) => p.id === photoId);
    if (!photo) return;
    const current = getCaption(photo);
    const updated = window.prompt("Ubah keterangan foto:", current);
    if (updated === null) return;
    setCaption(photoId, updated.trim() || current);
    const activeLeaf = state.currentLeaf;
    const activeMobile = state.mobilePage;
    buildPages();
    renderBook();
    state.mobilePage = activeMobile;
    applyLeafState(activeLeaf, false);
    if (!document.getElementById("photoModal").classList.contains("hidden")) {
      updatePhotoModal();
    }
  }

  // Handle global clicks cleanly via delegation
  document.addEventListener("click", (e) => {
    if (state.justDragged) return;

    const openBookBtn = e.target.closest('[data-action="open-book"]');
    if (openBookBtn) {
      goToPageIndex(1);
      return;
    }

    const firstBtn = e.target.closest('[data-action="first-page"]');
    if (firstBtn) {
      goToPageIndex(0);
      return;
    }

    const nextZone = e.target.closest('[data-action="next-leaf"]');
    if (nextZone) {
      stepNext();
      return;
    }

    const prevZone = e.target.closest('[data-action="prev-leaf"]');
    if (prevZone) {
      stepPrev();
      return;
    }

    const jumpChapterBtn = e.target.closest("[data-jump-chapter]");
    if (jumpChapterBtn) {
      const chId = jumpChapterBtn.dataset.jumpChapter;
      const targetPage = state.chapterStarts[chId];
      if (typeof targetPage === "number") {
        if (state.viewMode === "gallery") toggleViewMode("book");
        goToPageIndex(targetPage);
      }
      return;
    }

    const jumpPageBtn = e.target.closest("[data-jump-page]");
    if (jumpPageBtn) {
      const idx = Number(jumpPageBtn.dataset.jumpPage);
      if (state.viewMode === "gallery") toggleViewMode("book");
      goToPageIndex(idx);
      document.getElementById("pagesDrawer").classList.add("hidden");
      return;
    }

    const editCapBtn = e.target.closest("[data-edit-caption]");
    if (editCapBtn) {
      e.stopPropagation();
      handleCaptionEdit(editCapBtn.dataset.editCaption);
      return;
    }

    const photoTrigger = e.target.closest("[data-open-photo]");
    if (photoTrigger) {
      openPhotoModalById(photoTrigger.dataset.openPhoto);
      return;
    }

    const videoTrigger = e.target.closest("[data-open-video]");
    if (videoTrigger) {
      openVideoModalById(videoTrigger.dataset.openVideo);
      return;
    }

    const uploadBtn = e.target.closest("[data-upload-chapter]");
    if (uploadBtn) {
      state.uploadTargetChapter = uploadBtn.dataset.uploadChapter;
      document.getElementById("chapterFileInput").click();
      return;
    }

    const delNoteBtn = e.target.closest("[data-delete-note]");
    if (delNoteBtn) {
      const noteId = delNoteBtn.dataset.deleteNote;
      savedNotes = savedNotes.filter((n) => n.id !== noteId);
      saveJSON(STORAGE_KEYS.notes, savedNotes);
      const leaf = state.currentLeaf;
      buildPages();
      renderBook();
      applyLeafState(leaf, false);
      return;
    }

    const filterBtn = e.target.closest("[data-gallery-filter]");
    if (filterBtn) {
      state.galleryFilter = filterBtn.dataset.galleryFilter;
      renderGallery();
    }
  });

  // Guestbook form submission
  document.addEventListener("submit", (e) => {
    const form = e.target.closest('[data-note-form="true"]');
    if (!form) return;
    e.preventDefault();
    const author = form.author.value.trim();
    const text = form.text.value.trim();
    if (!author || !text) return;

    const colors = ["#fdf1c7", "#e6f2ec", "#fce7df", "#eae6f7"];
    savedNotes.unshift({
      id: `note-${Date.now()}`,
      author,
      date: "2026",
      color: colors[savedNotes.length % colors.length],
      text
    });
    saveJSON(STORAGE_KEYS.notes, savedNotes);

    const leaf = state.currentLeaf;
    buildPages();
    renderBook();
    applyLeafState(leaf, false);
  });

  // File input upload for empty chapters (stores resized data URLs in localStorage for instant preview)
  document.getElementById("chapterFileInput").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    const chapterId = state.uploadTargetChapter;
    if (!files.length || !chapterId) return;

    const list = Array.isArray(savedUploads[chapterId]) ? savedUploads[chapterId] : [];
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const dataUrl = await resizeImageFile(file, 1200);
      list.push({
        id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        filename: file.name,
        src: dataUrl,
        thumb: dataUrl,
        width: 1200,
        height: 900,
        caption: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")
      });
    }
    savedUploads[chapterId] = list;
    saveJSON(STORAGE_KEYS.uploads, savedUploads);
    e.target.value = "";

    buildPages();
    renderBook();
    goToPageIndex(state.chapterStarts[chapterId] + 1);
  });

  function resizeImageFile(file, maxDim) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1);
          const w = Math.round(img.width * ratio);
          const h = Math.round(img.height * ratio);
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function toggleViewMode(forceMode) {
    const next = forceMode || (state.viewMode === "book" ? "gallery" : "book");
    state.viewMode = next;
    const isGallery = next === "gallery";
    document.getElementById("bookStage").classList.toggle("hidden", isGallery);
    document.getElementById("bottomDock").classList.toggle("hidden", isGallery);
    document.getElementById("galleryStage").classList.toggle("hidden", !isGallery);
    const btn = document.getElementById("btnViewToggle");
    btn.classList.toggle("is-active", isGallery);
    btn.querySelector(".btn-label").textContent = isGallery ? "Buku" : "Galeri";
  }

  // Bind static UI buttons
  document.getElementById("btnPrevPage").addEventListener("click", stepPrev);
  document.getElementById("btnNextPage").addEventListener("click", stepNext);
  document.getElementById("btnPrevSide").addEventListener("click", stepPrev);
  document.getElementById("btnNextSide").addEventListener("click", stepNext);
  document.getElementById("btnFirstPage").addEventListener("click", () => goToPageIndex(0));
  document.getElementById("btnLastPage").addEventListener("click", () => goToPageIndex(state.pages.length - 1));

  document.getElementById("progressTrack").addEventListener("click", (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetLeaf = Math.round(ratio * state.totalLeaves);
    applyLeafState(targetLeaf, true);
  });

  document.getElementById("btnViewToggle").addEventListener("click", () => toggleViewMode());
  document.getElementById("btnEditToggle").addEventListener("click", (e) => {
    state.editMode = !state.editMode;
    document.body.classList.toggle("edit-mode", state.editMode);
    e.currentTarget.classList.toggle("is-active", state.editMode);
  });

  document.getElementById("btnPagesDrawer").addEventListener("click", () => {
    document.getElementById("pagesDrawer").classList.remove("hidden");
  });
  document.getElementById("btnCloseDrawer").addEventListener("click", () => {
    document.getElementById("pagesDrawer").classList.add("hidden");
  });
  document.getElementById("drawerBackdrop").addEventListener("click", () => {
    document.getElementById("pagesDrawer").classList.add("hidden");
  });

  document.getElementById("btnResetEdits").addEventListener("click", () => {
    if (!window.confirm("Kembalikan semua keterangan foto, catatan, dan pratinjau lokal ke awal?")) return;
    localStorage.removeItem(STORAGE_KEYS.captions);
    localStorage.removeItem(STORAGE_KEYS.notes);
    localStorage.removeItem(STORAGE_KEYS.uploads);
    savedCaptions = {};
    savedNotes = [...DATA.defaultNotes];
    savedUploads = {};
    buildPages();
    renderBook();
    applyLeafState(0, false);
  });

  document.getElementById("btnFullscreen").addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  });

  // Modal controls
  document.getElementById("btnClosePhotoModal").addEventListener("click", closeModals);
  document.getElementById("photoModalBackdrop").addEventListener("click", closeModals);
  document.getElementById("btnCloseVideoModal").addEventListener("click", closeModals);
  document.getElementById("videoModalBackdrop").addEventListener("click", closeModals);

  document.getElementById("btnModalPrev").addEventListener("click", () => {
    state.modalPhotoIndex = (state.modalPhotoIndex - 1 + state.allPhotos.length) % state.allPhotos.length;
    updatePhotoModal();
  });
  document.getElementById("btnModalNext").addEventListener("click", () => {
    state.modalPhotoIndex = (state.modalPhotoIndex + 1) % state.allPhotos.length;
    updatePhotoModal();
  });
  document.getElementById("btnModalEditCaption").addEventListener("click", () => {
    const p = state.allPhotos[state.modalPhotoIndex];
    if (p) handleCaptionEdit(p.id);
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;

    const photoOpen = !document.getElementById("photoModal").classList.contains("hidden");
    const videoOpen = !document.getElementById("videoModal").classList.contains("hidden");

    if (e.key === "Escape") {
      closeModals();
      document.getElementById("pagesDrawer").classList.add("hidden");
      return;
    }

    if (photoOpen) {
      if (e.key === "ArrowLeft") document.getElementById("btnModalPrev").click();
      if (e.key === "ArrowRight") document.getElementById("btnModalNext").click();
      return;
    }

    if (videoOpen || state.viewMode !== "book") return;

    if (e.key === "ArrowRight") stepNext();
    if (e.key === "ArrowLeft") stepPrev();
  });

  // Interactive slide-to-flip (mouse drag, touch swipe, and trackpad horizontal scroll)
  const bookViewportEl = document.getElementById("bookViewport");
  let drag = null;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  bookViewportEl.addEventListener("pointerdown", (e) => {
    if (state.viewMode !== "book") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest("input, textarea, select, .notes-wall")) return;

    drag = {
      active: false,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      dir: 0,
      sheet: null,
      progress: 0
    };
  });

  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const isMobile = window.matchMedia("(max-width: 880px)").matches;

    if (!drag.active) {
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) {
        drag = null;
        return;
      }
      if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy)) {
        drag.active = true;
        drag.dir = dx < 0 ? 1 : -1;

        if (!isMobile) {
          const sheets = document.querySelectorAll(".sheet");
          if (drag.dir === 1 && state.currentLeaf < state.totalLeaves) {
            drag.sheet = sheets[state.currentLeaf];
          } else if (drag.dir === -1 && state.currentLeaf > 0) {
            drag.sheet = sheets[state.currentLeaf - 1];
          }
          if (drag.sheet) {
            drag.sheet.style.transition = "none";
            drag.sheet.style.zIndex = String(state.totalLeaves + 25);
            document.getElementById("book").classList.add("is-dragging");
          }
        }
      }
    }

    if (!drag.active) return;

    if (isMobile) {
      const card = document.querySelector(".mobile-page-card");
      if (card) {
        card.style.transition = "none";
        card.style.transform = `translateX(${dx * 0.42}px) rotate(${dx * 0.015}deg)`;
      }
    } else if (drag.sheet) {
      const bookEl = document.getElementById("book");
      const span = Math.max(200, bookEl.clientWidth * 0.42);
      const progress = drag.dir === 1 ? clamp(-dx / span, 0, 1) : clamp(dx / span, 0, 1);
      const angle = drag.dir === 1 ? -180 * progress : -180 + 180 * progress;
      drag.progress = progress;
      drag.sheet.style.transform = `rotateY(${angle}deg)`;
    }
  });

  function finishDrag(e) {
    if (!drag) return;
    const currentDrag = drag;
    drag = null;

    if (!currentDrag.active) return;

    state.justDragged = true;
    setTimeout(() => {
      state.justDragged = false;
    }, 120);

    const dx = e.clientX - currentDrag.startX;
    const elapsed = Math.max(1, performance.now() - currentDrag.startTime);
    const velocity = dx / elapsed;
    const isMobile = window.matchMedia("(max-width: 880px)").matches;
    const fastFlick =
      (currentDrag.dir === 1 && velocity < -0.35) ||
      (currentDrag.dir === -1 && velocity > 0.35);

    if (isMobile) {
      const card = document.querySelector(".mobile-page-card");
      if (card) {
        card.style.transition = "";
        card.style.transform = "";
      }
      if (Math.abs(dx) > 48 || fastFlick) {
        if (currentDrag.dir === 1) stepNext();
        else stepPrev();
      }
      return;
    }

    document.getElementById("book").classList.remove("is-dragging");
    if (currentDrag.sheet) {
      currentDrag.sheet.style.transition = "";
      currentDrag.sheet.style.transform = "";
      // Force layout flush so CSS animates cleanly from dragged angle
      void currentDrag.sheet.offsetWidth;
    }

    const shouldFlip = currentDrag.sheet && (currentDrag.progress > 0.22 || fastFlick);
    if (shouldFlip) {
      applyLeafState(state.currentLeaf + currentDrag.dir, true);
    } else {
      applyLeafState(state.currentLeaf, true);
    }
  }

  window.addEventListener("pointerup", finishDrag);
  window.addEventListener("pointercancel", finishDrag);

  // Two-finger trackpad horizontal swipe support
  let lastWheelFlip = 0;
  bookViewportEl.addEventListener(
    "wheel",
    (e) => {
      if (state.viewMode !== "book") return;
      if (e.target.closest(".notes-wall")) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 28) {
        const now = performance.now();
        if (now - lastWheelFlip < 550) return;
        lastWheelFlip = now;
        if (e.deltaX > 0) stepNext();
        else stepPrev();
      }
    },
    { passive: true }
  );

  window.addEventListener("resize", updateControlsUI);

  // Initialize
  buildPages();
  renderBook();
})();
