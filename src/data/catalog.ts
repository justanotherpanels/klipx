import type { IconName } from '../lib/icons';

/* -------------------------------------------------------------------------- */
/*                                   Tipe                                     */
/* -------------------------------------------------------------------------- */

export type TabId = 'home' | 'tv' | 'short' | 'movie' | 'music';
export type MediaKind = 'movie' | 'live' | 'music' | 'short';

export interface HeroSlide {
  catalogId: string;
  badge: string;
  tone: 'brand' | 'live' | 'soft';
  meta: string;
  title: string;
  description: string;
  image: string;
  alt: string;
}

export type ChannelCategory = 'Nasional' | 'Berita' | 'Olahraga' | 'Hiburan' | 'Musik';

export interface Channel {
  id: string;
  title: string;
  channel: string;
  category: ChannelCategory;
  viewers: number;
  image: string;
  alt: string;
  description: string;
}

export interface ShortComment {
  id: string;
  user: string;
  initial: string;
  color: string;
  text: string;
  time: string;
  likes: number;
}

export interface ShortItem {
  id: string;
  creator: string;
  creatorName: string;
  initial: string;
  avatarBg: string;
  label: string;
  duration: string;
  image: string;
  alt: string;
  caption: string;
  tags: string[];
  audio: string;
  likes: number;
  comments: number;
  saves: number;
  commentList: ShortComment[];
}

export type MovieFormat = 'Film' | 'Series' | 'Film Pendek';

export interface Movie {
  id: string;
  title: string;
  genre: string;
  format: MovieFormat;
  year: number;
  rating: number;
  duration: string;
  poster: string;
  backdrop: string;
  alt: string;
  description: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  mood: string;
  views: number;
  age: string;
  duration: string;
  durationSeconds: number;
  image: string;
  alt: string;
}

export interface CatalogItem {
  id: string;
  kind: MediaKind;
  title: string;
  meta: string;
  description: string;
  image: string;
  alt: string;
  badge: string;
  isLive: boolean;
  durationSeconds: number;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  icon: IconName;
  tone: 'brand' | 'amber' | 'violet' | 'emerald';
  targetKind: 'catalog' | 'short';
  targetId: string;
  unread: boolean;
}

/* -------------------------------------------------------------------------- */
/*                                  Helper                                    */
/* -------------------------------------------------------------------------- */

/** Format angka gaya ringkas: 24500 -> "24.5K", 1200000 -> "1.2M". */
export function formatCompact(value: number): string {
  if (value >= 1_000_000) {
    const n = value / 1_000_000;
    const rounded = n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
    return `${rounded}M`;
  }
  if (value >= 1_000) {
    const n = value / 1_000;
    const rounded = n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
    return `${rounded}K`;
  }
  return String(value);
}

/* -------------------------------------------------------------------------- */
/*                                    Home                                    */
/* -------------------------------------------------------------------------- */

export const heroSlides: HeroSlide[] = [
  {
    catalogId: 'malam-terakhir',
    badge: 'Baru',
    tone: 'brand',
    meta: 'Drama • Thriller',
    title: 'Malam Terakhir di Jakarta',
    description: 'Konspirasi besar di balik kemegahan gedung pencakar langit ibu kota.',
    image: '/images/hero-jakarta.webp',
    alt: 'Siluet gedung pencakar langit Jakarta saat senja',
  },
  {
    catalogId: 'final-liga',
    badge: 'LIVE',
    tone: 'live',
    meta: 'Olahraga • 124K Menonton',
    title: 'Final Liga Nusantara 2026',
    description: 'Siaran langsung dari Stadion Utama Gelora Bung Karno.',
    image: '/images/hero-liga.webp',
    alt: 'Stadion sepak bola penuh penonton saat pertandingan malam',
  },
  {
    catalogId: 'kopi-senja',
    badge: 'Pilihan',
    tone: 'soft',
    meta: 'Romansa • Indie',
    title: 'Kopi & Senja di Jogja',
    description: 'Pertemuan singkat yang mengubah arah hidup dua orang asing.',
    image: '/images/hero-kopi.webp',
    alt: 'Dua tangan memegang cangkir kopi latte art',
  },
];

export const homeLiveIds = ['news-malam', 'motogp', 'komedi-malam'];
export const homePopularMovieIds = ['jejak-bayangan', 'rumah-di-ujung-gang', 'catatan-hati', 'misi-antariksa'];
export const homeShortIds = ['short-kuliner', 'short-foto', 'short-kos'];

/* -------------------------------------------------------------------------- */
/*                                 TV Langsung                               */
/* -------------------------------------------------------------------------- */

export const tvCategories = ['Semua', 'Nasional', 'Berita', 'Olahraga', 'Hiburan', 'Musik'] as const;
export type TvFilter = (typeof tvCategories)[number];

export const channels: Channel[] = [
  {
    id: 'final-liga',
    title: 'Final Liga Nusantara 2026',
    channel: 'Nusantara Sport',
    category: 'Olahraga',
    viewers: 124_000,
    image: '/images/hero-liga.webp',
    alt: 'Stadion sepak bola penuh penonton',
    description:
      'Siaran langsung dari Stadion Utama Gelora Bung Karno. Babak final yang menentukan juara musim ini, lengkap dengan analisis pascapertandingan.',
  },
  {
    id: 'motogp',
    title: 'Highlights MotoGP',
    channel: 'SportOne HD',
    category: 'Olahraga',
    viewers: 45_100,
    image: '/images/tv-sport1.webp',
    alt: 'Pembalap motor melaju di lintasan saat matahari terbenam',
    description: 'Sorotan tikungan tajam dan duel roda ke roda dari seri balap terakhir.',
  },
  {
    id: 'liga-pelajar',
    title: 'Liga Pelajar: Babak Final',
    channel: 'Arena TV',
    category: 'Olahraga',
    viewers: 21_000,
    image: '/images/tv-arena.webp',
    alt: 'Pemain sepak bola muda merayakan kemenangan di lapangan',
    description: 'Generasi muda unjuk gigi. Saksikan laga puncak liga pelajar musim ini.',
  },
  {
    id: 'news-malam',
    title: 'Berita Malam Nasional',
    channel: 'Kabar Nusantara TV',
    category: 'Berita',
    viewers: 12_400,
    image: '/images/tv-news24.webp',
    alt: 'Seseorang membaca koran di depan wajahnya',
    description: 'Rangkuman peristiwa penting hari ini dari dalam dan luar negeri.',
  },
  {
    id: 'komedi-malam',
    title: 'Komedi Tengah Malam',
    channel: 'KTV Entertainment',
    category: 'Hiburan',
    viewers: 8_400,
    image: '/images/tv-ktv.webp',
    alt: 'Panggung teater dengan pencahayaan biru dan penonton',
    description: 'Obrolan ringan, sketsa lucu, dan penampilan spesial untuk menemani malammu.',
  },
  {
    id: 'kabar-pagi',
    title: 'Kabar Pagi Nusantara',
    channel: 'Nusantara News',
    category: 'Berita',
    viewers: 7_100,
    image: '/images/tv-nusantara.webp',
    alt: 'Tumpukan surat kabar',
    description: 'Kabar terkini sejak dini hari, dikemas santai untuk menemani sarapanmu.',
  },
  {
    id: 'jelajah-rasa',
    title: 'Jelajah Rasa Nusantara',
    channel: 'Kuliner TV',
    category: 'Hiburan',
    viewers: 6_800,
    image: '/images/tv-kuliner.webp',
    alt: 'Aneka hidangan Nusantara di atas meja',
    description: 'Berburu resep dan warung legendaris dari Sabang sampai Merauke.',
  },
  {
    id: 'musik-akustik',
    title: 'Musik Akustik Malam',
    channel: 'Musik TV',
    category: 'Musik',
    viewers: 5_200,
    image: '/images/tv-music.webp',
    alt: 'Mikrofon retro dengan latar bokeh hangat',
    description: 'Penampilan akustik intim dari musisi pilihan, disiarkan langsung setiap malam.',
  },
  {
    id: 'bumi-angkasa',
    title: 'Nusantara dari Angkasa',
    channel: 'Dunia Explorer',
    category: 'Nasional',
    viewers: 3_900,
    image: '/images/tv-dunia.webp',
    alt: 'Bumi terlihat dari angkasa pada malam hari',
    description: 'Menyaksikan kepulauan Indonesia dari orbit, dalam dokumenter sinematik.',
  },
];

/* -------------------------------------------------------------------------- */
/*                                   Short                                    */
/* -------------------------------------------------------------------------- */

export const shorts: ShortItem[] = [
  {
    id: 'short-kuliner',
    creator: '@kuliner.malam',
    creatorName: 'Kuliner Malam',
    initial: 'K',
    avatarBg: 'linear-gradient(135deg, #f97316, #dc2626)',
    label: 'Kuliner',
    duration: '0:42',
    image: '/images/short-kuliner.webp',
    alt: 'Semangkuk mie tek-tek dengan telur dan ayam suwir',
    caption: 'Nyobain mie tek-tek legend di pinggir jalan Semarang jam 12 malem, antreannya gila!',
    tags: ['kuliner', 'semarang', 'short'],
    audio: 'Suara Asli - Kuliner Malam',
    likes: 24_500,
    comments: 842,
    saves: 12_000,
    commentList: [
      {
        id: 'c-kuliner-1',
        user: 'dimas.eats',
        initial: 'D',
        color: '#f97316',
        text: 'Jam 12 malem gini bikin lapar aja 😭',
        time: '2 jam lalu',
        likes: 128,
      },
      {
        id: 'c-kuliner-2',
        user: 'sasa.jajan',
        initial: 'S',
        color: '#ec4899',
        text: 'Mie tek-teknya juara banget, porsinya niat!',
        time: '1 jam lalu',
        likes: 64,
      },
      {
        id: 'c-kuliner-3',
        user: 'bima.kuliner',
        initial: 'B',
        color: '#22c55e',
        text: 'Catat lokasinya dong, besok langsung gas.',
        time: '45 mnt lalu',
        likes: 21,
      },
    ],
  },
  {
    id: 'short-foto',
    creator: '@lensa.malam',
    creatorName: 'Lensa Malam',
    initial: 'L',
    avatarBg: 'linear-gradient(135deg, #38bdf8, #6366f1)',
    label: 'Fotografi',
    duration: '0:58',
    image: '/images/short-foto.webp',
    alt: 'Kamera mirrorless dengan lensa besar di atas meja gelap',
    caption: 'Trik foto HP estetik waktu malam cuma pakai lampu jalan. Simpan buat liburan nanti!',
    tags: ['fotografi', 'tips', 'nightphotography'],
    audio: 'Suara Asli - Lensa Malam',
    likes: 1_200_000,
    comments: 1_204,
    saves: 86_000,
    commentList: [
      {
        id: 'c-foto-1',
        user: 'nadia.kreatif',
        initial: 'N',
        color: '#38bdf8',
        text: 'Setelah coba, hasilnya jauh lebih bagus dari ekspektasi!',
        time: '5 jam lalu',
        likes: 342,
      },
      {
        id: 'c-foto-2',
        user: 'rio.snaps',
        initial: 'R',
        color: '#a78bfa',
        text: 'Tips nomor duanya works banget buat HP mid-range.',
        time: '3 jam lalu',
        likes: 197,
      },
      {
        id: 'c-foto-3',
        user: 'tara.visual',
        initial: 'T',
        color: '#f472b6',
        text: 'Tolong bikin part 2 buat golden hour dong!',
        time: '1 jam lalu',
        likes: 88,
      },
    ],
  },
  {
    id: 'short-kos',
    creator: '@anakkos.relate',
    creatorName: 'Anak Kos Relate',
    initial: 'A',
    avatarBg: 'linear-gradient(135deg, #f59e0b, #ef4444)',
    label: 'Humor',
    duration: '0:36',
    image: '/images/short-kos.webp',
    alt: 'Semangkuk ramen dengan telur setengah matang dan sumpit',
    caption: 'Pov: anak kos akhir bulan, menu andalan cuma mie instan plus telur. Tetap bersyukur!',
    tags: ['anakkos', 'relate', 'humor'],
    audio: 'Suara Asli - Anak Kos Relate',
    likes: 890_000,
    comments: 4_310,
    saves: 42_000,
    commentList: [
      {
        id: 'c-kos-1',
        user: 'andi.kos',
        initial: 'A',
        color: '#f59e0b',
        text: 'Telur ceplok setengah matang itu penyelamat hidup.',
        time: '4 jam lalu',
        likes: 512,
      },
      {
        id: 'c-kos-2',
        user: 'putri.ngekos',
        initial: 'P',
        color: '#fb7185',
        text: 'Aku merasa tertuduh banget 😂',
        time: '2 jam lalu',
        likes: 281,
      },
      {
        id: 'c-kos-3',
        user: 'joko.mager',
        initial: 'J',
        color: '#34d399',
        text: 'Tanggal 25 udah hitung koin buat beli telur.',
        time: '50 mnt lalu',
        likes: 96,
      },
    ],
  },
  {
    id: 'short-akustik',
    creator: '@senja.akustik',
    creatorName: 'Senja Akustik',
    initial: 'S',
    avatarBg: 'linear-gradient(135deg, #a78bfa, #ec4899)',
    label: 'Musik',
    duration: '0:51',
    image: '/images/short-akustik.webp',
    alt: 'Mikrofon dengan latar cahaya hangat di atas panggung',
    caption: 'Live akustik di rooftop senja: satu gitar, satu mikrofon, dan langit jingga.',
    tags: ['musik', 'akustik', 'senja'],
    audio: 'Suara Asli - Senja Akustik',
    likes: 312_000,
    comments: 684,
    saves: 21_000,
    commentList: [
      {
        id: 'c-akustik-1',
        user: 'melodi.hujan',
        initial: 'M',
        color: '#a78bfa',
        text: 'Suaranya adem banget, bikin kangen senja di kampung.',
        time: '6 jam lalu',
        likes: 143,
      },
      {
        id: 'c-akustik-2',
        user: 'yoga.petik',
        initial: 'Y',
        color: '#34d399',
        text: 'Chord gitarnya simpel tapi rasanya dapet.',
        time: '3 jam lalu',
        likes: 57,
      },
      {
        id: 'c-akustik-3',
        user: 'laras.senja',
        initial: 'L',
        color: '#fb7185',
        text: 'Semoga next upload versi full-nya ya!',
        time: '1 jam lalu',
        likes: 24,
      },
    ],
  },
];

/* -------------------------------------------------------------------------- */
/*                              Film & Series                                 */
/* -------------------------------------------------------------------------- */

export const movieFilters = [
  'Semua',
  'Action',
  'Horor',
  'Drama',
  'Sci-Fi',
  'Thriller',
  'Inspirasi',
  'Romansa',
  'Series',
] as const;
export type MovieFilter = (typeof movieFilters)[number];

export const movies: Movie[] = [
  {
    id: 'jejak-bayangan',
    title: 'Jejak Bayangan',
    genre: 'Action',
    format: 'Film',
    year: 2025,
    rating: 8.4,
    duration: '1j 54m',
    poster: '/images/movie-jejak.webp',
    backdrop: '/images/backdrop-jejak.webp',
    alt: 'Poster film Jejak Bayangan: pria berjas hitam dengan tangan bersedekap',
    description:
      'Seorang mantan agen kembali ke Jakarta untuk satu misi terakhir—sebelum bayangannya sendiri mengejarnya.',
  },
  {
    id: 'rumah-di-ujung-gang',
    title: 'Rumah di Ujung Gang',
    genre: 'Horor',
    format: 'Film',
    year: 2026,
    rating: 7.9,
    duration: '1j 42m',
    poster: '/images/movie-rumah.webp',
    backdrop: '/images/backdrop-rumah.webp',
    alt: 'Poster film Rumah di Ujung Gang: jalan setapak di tengah hutan gelap',
    description:
      'Rumah tua di ujung gang menyimpan rahasia yang tak pernah basi. Siapa pun yang masuk tak pernah benar-benar pulang.',
  },
  {
    id: 'catatan-hati',
    title: 'Catatan Hati',
    genre: 'Drama',
    format: 'Film',
    year: 2025,
    rating: 8.1,
    duration: '2j 01m',
    poster: '/images/movie-catatan.webp',
    backdrop: '/images/backdrop-catatan.webp',
    alt: 'Poster film Catatan Hati: dua tangan membentuk hati saat matahari terbenam',
    description:
      'Sepucuk catatan lama di buku bekas mempertemukan dua hati yang hampir menyerah pada cinta.',
  },
  {
    id: 'misi-antariksa',
    title: 'Misi Antariksa',
    genre: 'Sci-Fi',
    format: 'Film',
    year: 2026,
    rating: 8.8,
    duration: '2j 15m',
    poster: '/images/movie-antariksa.webp',
    backdrop: '/images/backdrop-antariksa.webp',
    alt: 'Poster film Misi Antariksa: awan dan permukaan Bumi dilihat dari orbit',
    description:
      'Misi penyelamatan terakhir di orbit Bumi berubah menjadi perjalanan tanpa jalan pulang.',
  },
  {
    id: 'pengejaran-malam',
    title: 'Pengejaran Malam',
    genre: 'Thriller',
    format: 'Film',
    year: 2025,
    rating: 7.6,
    duration: '1j 48m',
    poster: '/images/movie-pengejaran.webp',
    backdrop: '/images/backdrop-pengejaran.webp',
    alt: 'Poster film Pengejaran Malam: gang kota dengan lampu neon',
    description: 'Satu malam, satu kota, dan seseorang yang tahu terlalu banyak.',
  },
  {
    id: 'langkah-pertama',
    title: 'Langkah Pertama',
    genre: 'Inspirasi',
    format: 'Film',
    year: 2026,
    rating: 8.0,
    duration: '1j 36m',
    poster: '/images/movie-langkah.webp',
    backdrop: '/images/backdrop-langkah.webp',
    alt: 'Poster film Langkah Pertama: pelari bersiap di garis start lintasan',
    description:
      'Dari garis start yang sama, seorang pelari belajar arti bangkit kembali setelah kehilangan yang terbesar.',
  },
  {
    id: 'malam-terakhir',
    title: 'Malam Terakhir di Jakarta',
    genre: 'Drama',
    format: 'Series',
    year: 2026,
    rating: 8.7,
    duration: '8 Episode',
    poster: '/images/movie-malam.webp',
    backdrop: '/images/hero-jakarta.webp',
    alt: 'Poster series Malam Terakhir di Jakarta: panorama gedung kota saat senja',
    description:
      'Konspirasi besar di balik kemegahan gedung pencakar langit ibu kota. Setiap episode membuka satu lapisan rahasia.',
  },
  {
    id: 'senja-di-kota-tua',
    title: 'Senja di Kota Tua',
    genre: 'Romansa',
    format: 'Film',
    year: 2025,
    rating: 8.2,
    duration: '1j 44m',
    poster: '/images/movie-senja.webp',
    backdrop: '/images/backdrop-senja.webp',
    alt: 'Poster film Senja di Kota Tua: pemandangan kota dari ketinggian',
    description: 'Dua orang asing bertemu di kota tua dan belajar melambatkan waktu.',
  },
  {
    id: 'kopi-senja',
    title: 'Kopi & Senja di Jogja',
    genre: 'Romansa',
    format: 'Film Pendek',
    year: 2026,
    rating: 8.0,
    duration: '14m',
    poster: '/images/movie-kopi.webp',
    backdrop: '/images/hero-kopi.webp',
    alt: 'Poster film pendek Kopi & Senja di Jogja: secangkir kopi dengan latte art',
    description:
      'Pertemuan singkat di sebuah kedai kopi mengubah arah hidup dua orang asing.',
  },
];

/* -------------------------------------------------------------------------- */
/*                                    Musik                                   */
/* -------------------------------------------------------------------------- */

export const tracks: Track[] = [
  {
    id: 'senja-di-kota-tua',
    title: 'Senja di Kota Tua (Official MV)',
    artist: 'Arjuna & The Band',
    mood: 'Indie Pop',
    views: 2_400_000,
    age: '2 hari lalu',
    duration: '03:45',
    durationSeconds: 225,
    image: '/images/music-senja.webp',
    alt: 'Vokalis band bernyanyi di atas panggung dengan asap dan lampu panggung',
  },
  {
    id: 'lari-dari-kenangan',
    title: 'Lari dari Kenangan (Live Session)',
    artist: 'Nadia Larasati',
    mood: 'Acoustic Live',
    views: 890_000,
    age: '5 hari lalu',
    duration: '04:12',
    durationSeconds: 252,
    image: '/images/music-lari.webp',
    alt: 'Penonton konser dengan lampu panggung biru dan merah',
  },
  {
    id: 'malam-tanpa-bintang',
    title: 'Malam Tanpa Bintang (Lo-Fi Mix)',
    artist: 'Ruang Tenang Audio',
    mood: 'Lo-Fi',
    views: 1_100_000,
    age: '1 minggu lalu',
    duration: '12:00',
    durationSeconds: 720,
    image: '/images/music-malam.webp',
    alt: 'DJ memutar musik di bawah lampu ungu',
  },
  {
    id: 'hujan-di-bulan-juni',
    title: 'Hujan di Bulan Juni',
    artist: 'Purnama',
    mood: 'Folk Pop',
    views: 640_000,
    age: '3 hari lalu',
    duration: '04:28',
    durationSeconds: 268,
    image: '/images/music-hujan.webp',
    alt: 'Suasana konser dengan confetti dan lampu panggung hijau biru',
  },
  {
    id: 'pulang',
    title: 'Pulang (Akustik)',
    artist: 'Langit Sore',
    mood: 'Akustik',
    views: 1_800_000,
    age: '2 minggu lalu',
    duration: '03:58',
    durationSeconds: 238,
    image: '/images/music-pulang.webp',
    alt: 'Siluet penonton konser di bawah lampu panggung keemasan',
  },
];

/* -------------------------------------------------------------------------- */
/*                              Katalog terpadu                               */
/* -------------------------------------------------------------------------- */

/**
 * Katalog datar untuk pencarian & pemutar. Semua konten yang bisa dibuka
 * dari hero, hasil pencarian, atau notifikasi berasal dari sini.
 */
export const catalog: CatalogItem[] = [
  ...movies.map<CatalogItem>((movie) => ({
    id: movie.id,
    kind: 'movie',
    title: movie.title,
    meta: `${movie.genre} • ${movie.year} • ${movie.duration}`,
    description: movie.description,
    image: movie.backdrop,
    alt: movie.alt,
    badge: movie.format === 'Series' ? 'Series' : movie.format === 'Film Pendek' ? 'Film Pendek' : 'Film',
    isLive: false,
    durationSeconds: 240,
  })),
  ...channels.map<CatalogItem>((channel) => ({
    id: channel.id,
    kind: 'live',
    title: channel.title,
    meta: `${channel.channel} • LIVE • ${formatCompact(channel.viewers)} menonton`,
    description: channel.description,
    image: channel.image,
    alt: channel.alt,
    badge: 'LIVE',
    isLive: true,
    durationSeconds: 0,
  })),
  ...tracks.map<CatalogItem>((track) => ({
    id: track.id,
    kind: 'music',
    title: track.title,
    meta: `Musik • ${track.artist} • ${track.mood}`,
    description: `${formatCompact(track.views)} ditonton • ${track.age}`,
    image: track.image,
    alt: track.alt,
    badge: 'Musik',
    isLive: false,
    durationSeconds: track.durationSeconds,
  })),
  ...shorts.map<CatalogItem>((short) => ({
    id: short.id,
    kind: 'short',
    title: short.caption,
    meta: `Short • ${short.creator}`,
    description: `${formatCompact(short.likes)} suka • ${formatCompact(short.comments)} komentar`,
    image: short.image,
    alt: short.alt,
    badge: 'Short',
    isLive: false,
    durationSeconds: 0,
  })),
];

export function getCatalogItem(id: string): CatalogItem | undefined {
  return catalog.find((item) => item.id === id);
}

/* -------------------------------------------------------------------------- */
/*                               Notifikasi                                   */
/* -------------------------------------------------------------------------- */

export const notifications: AppNotification[] = [
  {
    id: 'notif-episode',
    title: 'Episode baru sudah tayang',
    body: 'Malam Terakhir di Jakarta Eps 1 siap ditonton. Jangan sampai ketinggalan.',
    time: '2 mnt lalu',
    icon: 'play-circle',
    tone: 'brand',
    targetKind: 'catalog',
    targetId: 'malam-terakhir',
    unread: true,
  },
  {
    id: 'notif-live',
    title: 'Siaran langsung dimulai',
    body: 'Final Liga Nusantara 2026 sedang berlangsung. 124K penonton sudah bergabung.',
    time: '18 mnt lalu',
    icon: 'tv',
    tone: 'brand',
    targetKind: 'catalog',
    targetId: 'final-liga',
    unread: true,
  },
  {
    id: 'notif-rekomendasi',
    title: 'Rekomendasi untukmu',
    body: 'Karena kamu suka Action: tonton Jejak Bayangan (2025).',
    time: '1 jam lalu',
    icon: 'film',
    tone: 'amber',
    targetKind: 'catalog',
    targetId: 'jejak-bayangan',
    unread: true,
  },
  {
    id: 'notif-short',
    title: 'Klip baru dari @kuliner.malam',
    body: 'Jajanan Malam Terenak di Blok M! sudah tayang di Short.',
    time: '3 jam lalu',
    icon: 'zap',
    tone: 'violet',
    targetKind: 'short',
    targetId: 'short-kuliner',
    unread: false,
  },
  {
    id: 'notif-playlist',
    title: 'Playlist akhir pekan',
    body: '5 lagu indie untuk menemani senja. Mulai dari Senja di Kota Tua.',
    time: 'Kemarin',
    icon: 'music',
    tone: 'emerald',
    targetKind: 'catalog',
    targetId: 'senja-di-kota-tua',
    unread: false,
  },
];

/* -------------------------------------------------------------------------- */
/*                               Pencarian                                    */
/* -------------------------------------------------------------------------- */

export const popularSearches = ['Malam Terakhir', 'MotoGP', 'Jejak Bayangan', 'Kopi', 'Senja'];
export const trendingSearches = ['Film horor', 'Liga Nusantara', 'Musik akustik'];
