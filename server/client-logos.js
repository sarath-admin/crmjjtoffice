// Faithful SVG & Uploaded Logos for JewelJothi Clients
const fs = require('fs');
const path = require('path');

function svgToDataUri(svgString) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svgString.trim())}`;
}

function loadUploadedOrSavedLogo(uploadedPath, savedFileName, mimeType, fallbackSvg) {
  try {
    const logosDir = path.join(__dirname, '..', 'public', 'logos');
    if (!fs.existsSync(logosDir)) {
      fs.mkdirSync(logosDir, { recursive: true });
    }
    const savedPath = path.join(logosDir, savedFileName);
    if (fs.existsSync(uploadedPath) && !fs.existsSync(savedPath)) {
      fs.copyFileSync(uploadedPath, savedPath);
    }
    const targetPath = fs.existsSync(savedPath) ? savedPath : uploadedPath;
    if (fs.existsSync(targetPath)) {
      const buf = fs.readFileSync(targetPath);
      return `data:${mimeType};base64,${buf.toString('base64')}`;
    }
  } catch {
    // Fallback to SVG if file read fails
  }
  return svgToDataUri(fallbackSvg);
}

const CLIENT_LOGOS = {
  'COVAI MATS & CARPETS': loadUploadedOrSavedLogo(
    'C:/Users/ELCOT/.gemini/antigravity/brain/c39b8b76-f13f-47ee-971f-399d352d493c/.user_uploaded/media_1793268434966_6ad637e0.jpg',
    'covai-mats-carpets.jpg',
    'image/jpeg',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120">
      <rect x="10" y="6" width="180" height="108" rx="14" fill="#FFFFFF" stroke="#111827" stroke-width="3"/>
      <circle cx="95" cy="46" r="30" fill="none" stroke="#C8A951" stroke-width="5"/>
      <path d="M72 48 H108 L130 68 H85 Z" fill="#DC2626"/>
      <text x="100" y="92" text-anchor="middle" font-family="Georgia, serif" font-weight="900" font-size="26" fill="#7F1D1D">Covai</text>
      <text x="100" y="106" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="11" fill="#C8A951">Mats &amp; carpets</text>
    </svg>`
  ),

  'BKM JEWELLERY': loadUploadedOrSavedLogo(
    'C:/Users/ELCOT/.gemini/antigravity/brain/c39b8b76-f13f-47ee-971f-399d352d493c/.user_uploaded/media_1793268457705_082be443.png',
    'bkm-jewellery.png',
    'image/png',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120">
      <rect width="180" height="120" rx="8" fill="#FFFFFF"/>
      <path d="M90 12 C100 26 114 34 90 52 C66 34 80 26 90 12 Z" fill="none" stroke="#C5912C" stroke-width="2.5"/>
      <text x="90" y="82" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="32" fill="#C5912C">BKM</text>
      <text x="90" y="100" text-anchor="middle" font-family="Georgia, serif" font-size="13" fill="#C5912C" letter-spacing="2">JEWELLERY</text>
      <text x="90" y="112" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" fill="#64748B" letter-spacing="1">100 YEARS OF TRADITION</text>
    </svg>`
  ),
  'SREE THANGAM JEWELLERY': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect x="25" y="5" width="110" height="100" rx="6" fill="#18202C"/>
      <circle cx="80" cy="55" r="42" fill="none" stroke="#E5B84B" stroke-width="3.5"/>
      <path d="M60 36 H98 M74 36 V74 M88 46 V72 C88 80 78 82 72 77" fill="none" stroke="#E5B84B" stroke-width="6.5" stroke-linecap="round"/>
      <circle cx="96" cy="22" r="4" fill="#E5B84B"/>
    </svg>
  `),

  'SRI MPM JEWELLERY': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect width="160" height="110" rx="8" fill="#F8FAFC"/>
      <g transform="translate(80,38)" fill="none" stroke="#C89D54" stroke-width="2">
        <polygon points="0,-22 16,-6 22,0 16,6 0,22 -16,6 -22,0 -16,-6" fill="#FBF5E9"/>
        <circle cx="0" cy="0" r="9"/>
        <circle cx="0" cy="0" r="3" fill="#C89D54"/>
      </g>
      <text x="80" y="80" text-anchor="middle" font-family="Georgia, serif" font-size="16" font-weight="bold" fill="#C89D54" letter-spacing="2">MPM</text>
      <text x="80" y="95" text-anchor="middle" font-family="Arial, sans-serif" font-size="8.5" font-weight="bold" fill="#B5893D" letter-spacing="1.5">SINCE 1942</text>
    </svg>
  `),

  'JOAILLIER PRIVÉ': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect width="160" height="110" rx="8" fill="#F8FAFC"/>
      <path d="M74 22 V72 C74 84 56 84 56 72 C56 65 62 60 68 62" fill="none" stroke="#111827" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M84 22 V86 M84 22 C104 22 104 54 84 54" fill="none" stroke="#111827" stroke-width="3.5" stroke-linecap="round"/>
    </svg>
  `),

  'MAGIZHI': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 110">
      <rect width="200" height="110" rx="8" fill="#F8FAFC"/>
      <text x="100" y="64" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="27" letter-spacing="1">
        <tspan fill="#374151">MA</tspan><tspan fill="#F59E0B">G</tspan><tspan fill="#06B6D4">I</tspan><tspan fill="#84CC16">Z</tspan><tspan fill="#374151">HI</tspan>
      </text>
    </svg>
  `),

  'SHREE VALUE GOLD': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect x="25" y="5" width="110" height="100" rx="6" fill="#09090B"/>
      <circle cx="80" cy="55" r="42" fill="#7F1D1D" stroke="#EAB308" stroke-width="4"/>
      <circle cx="80" cy="55" r="32" fill="none" stroke="#FDE047" stroke-width="1.5" stroke-dasharray="3,2"/>
      <path d="M80 30 V74 M60 44 H100 M60 44 L53 60 H67 Z M100 44 L93 60 H107 Z" fill="#FACC15" stroke="#FACC15" stroke-width="2"/>
      <text x="80" y="24" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold" fill="#FDE047">SHREE VALUE</text>
      <text x="80" y="91" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold" fill="#FDE047">GOLD BUYERS</text>
    </svg>
  `),

  'SMART SPACES': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 110">
      <rect width="220" height="110" rx="8" fill="#F8FAFC"/>
      <text x="110" y="56" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="19" letter-spacing="1.5">
        <tspan fill="#EC4899">S</tspan><tspan fill="#8B5CF6">M</tspan><tspan fill="#06B6D4">A</tspan><tspan fill="#10B981">R</tspan><tspan fill="#F59E0B">T</tspan>
        <tspan fill="#6366F1"> S</tspan><tspan fill="#EC4899">P</tspan><tspan fill="#3B82F6">A</tspan><tspan fill="#10B981">C</tspan><tspan fill="#8B5CF6">E</tspan><tspan fill="#F43F5E">S</tspan>
      </text>
      <text x="110" y="73" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#94A3B8" letter-spacing="1.5">EMPOWERING YOUR PROPERTY</text>
    </svg>
  `),

  'GREEN CITY CONSTRUCTION & PROMOTERS': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 110">
      <rect width="220" height="110" rx="8" fill="#F8FAFC"/>
      <text x="110" y="54" text-anchor="middle" font-family="Impact, Arial Black, sans-serif" font-size="28" fill="#15803D" letter-spacing="1">GREEN CITY</text>
      <text x="110" y="74" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="10.5" fill="#1E293B" letter-spacing="0.8">CONSTRUCTION &amp; PROMOTERS</text>
    </svg>
  `),

  'AKSHARA JEWELLERY': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <defs>
        <radialGradient id="akGold" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stop-color="#FDE68A"/>
          <stop offset="65%" stop-color="#D97706"/>
          <stop offset="100%" stop-color="#92400E"/>
        </radialGradient>
      </defs>
      <rect x="22" y="8" width="116" height="94" rx="8" fill="url(#akGold)"/>
      <circle cx="80" cy="55" r="35" fill="none" stroke="#FEF3C7" stroke-width="1.5" stroke-dasharray="4,3"/>
      <circle cx="80" cy="55" r="28" fill="none" stroke="#78350F" stroke-width="1.2"/>
      <text x="80" y="69" text-anchor="middle" font-family="Georgia, serif" font-size="42" font-weight="bold" fill="#1C1917">A</text>
    </svg>
  `),

  'MAHANE JEWELLERS': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect width="160" height="110" rx="8" fill="#F8FAFC"/>
      <rect x="42" y="16" width="76" height="76" fill="none" stroke="#D4AF37" stroke-width="2.5"/>
      <text x="78" y="66" text-anchor="middle" font-family="Georgia, serif" font-size="36" fill="#D4AF37">M</text>
      <path d="M96 34 V72 C96 82 82 82 78 74" fill="none" stroke="#C59B27" stroke-width="3"/>
    </svg>
  `),

  'DURGAA DIAMONDS & JEWELS': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 110">
      <rect width="180" height="110" rx="8" fill="#F8FAFC"/>
      <g transform="translate(90,28)" fill="#14B8A6">
        <polygon points="0,-12 6,0 0,8 -6,0"/>
        <polygon points="-14,-6 -5,2 -9,9 -18,1"/>
        <polygon points="14,-6 5,2 9,9 18,1"/>
      </g>
      <text x="90" y="60" text-anchor="middle" font-family="Georgia, cursive, serif" font-style="italic" font-weight="bold" font-size="21" fill="#0F172A">Durgaa</text>
      <text x="90" y="75" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#64748B" letter-spacing="1.2">DIAMONDS &amp; JEWELS</text>
    </svg>
  `),

  'BMN JEWELLERY': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect width="160" height="110" rx="8" fill="#F8FAFC"/>
      <text x="80" y="29" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="11" fill="#78350F" letter-spacing="1.5">BMN</text>
      <polygon points="60,34 100,34 110,48 80,80 50,48" fill="#D97706" stroke="#FEF3C7" stroke-width="1.5"/>
      <polyline points="50,48 110,48 M65,34 80,80 95,34" fill="none" stroke="#FDE68A" stroke-width="1.5"/>
      <text x="80" y="95" text-anchor="middle" font-family="Georgia, serif" font-size="10" font-weight="bold" fill="#92400E">Since 1939</text>
    </svg>
  `),

  'MANGALA JEWELLERS': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect width="160" height="110" rx="8" fill="#F8FAFC"/>
      <g transform="translate(80,46)" fill="none" stroke="#EAB308" stroke-width="3">
        <path d="M0,-24 C12,-12 12,8 0,18 C-12,8 -12,-12 0,-24 Z" fill="#FEF9C3"/>
        <path d="M-22,-8 C-8,-14 -2,4 -6,16 C-18,12 -26,2 -22,-8 Z"/>
        <path d="M22,-8 C8,-14 2,4 6,16 C18,12 26,2 22,-8 Z"/>
      </g>
      <text x="80" y="88" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="15" fill="#CA8A04" letter-spacing="1.5">SMJ</text>
    </svg>
  `),

  'MAJESTIN JEWELS': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect width="160" height="110" rx="8" fill="#F8FAFC"/>
      <path d="M52 78 L66 28 L80 56 L94 28 L108 78 L80 94 Z" fill="none" stroke="#B4833E" stroke-width="4.5" stroke-linejoin="round"/>
      <polygon points="80,18 86,28 80,38 74,28" fill="#B4833E"/>
    </svg>
  `),

  'NAKKUBETTA GOLD': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect width="160" height="110" rx="8" fill="#F0F7FF"/>
      <circle cx="80" cy="55" r="40" fill="#14532D" stroke="#D97706" stroke-width="3.5"/>
      <path d="M56 50 Q80 24 104 50 Z" fill="#16A34A" stroke="#FDE047" stroke-width="2"/>
      <line x1="80" y1="34" x2="80" y2="66" stroke="#FDE047" stroke-width="3"/>
      <text x="80" y="76" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" font-size="8" fill="#FEF08A">NAKKUBETTA</text>
      <text x="80" y="86" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" font-size="8.5" fill="#FDE047">GOLD</text>
    </svg>
  `),

  'AVATHAR JEWELLERS': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 110">
      <rect x="14" y="14" width="172" height="82" rx="4" fill="#09090B"/>
      <text x="100" y="56" text-anchor="middle" font-family="Georgia, Impact, serif" font-weight="bold" font-size="28" fill="#B91C1C" letter-spacing="1.5">AVATHAR</text>
      <text x="100" y="80" text-anchor="middle" font-family="Georgia, cursive, serif" font-style="italic" font-size="18" fill="#991B1B" letter-spacing="2">Jewellers</text>
    </svg>
  `),

  'LEGENDS': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 110">
      <rect x="20" y="14" width="140" height="82" rx="4" fill="#09090B"/>
      <polygon points="90,24 102,36 90,48 78,36" fill="none" stroke="#DC2626" stroke-width="3.5"/>
      <polygon points="94,28 104,36 94,44" fill="#DC2626"/>
      <text x="90" y="76" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="22" fill="#DC2626">Legends</text>
    </svg>
  `),

  'NM NELMANI GOLD': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110">
      <rect x="25" y="7" width="110" height="96" rx="4" fill="#111827"/>
      <circle cx="80" cy="55" r="36" fill="none" stroke="#D4AF37" stroke-width="2.5" stroke-dasharray="5,3"/>
      <circle cx="80" cy="55" r="29" fill="none" stroke="#EAB308" stroke-width="1.2"/>
      <text x="80" y="56" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="20" fill="#FACC15">NM</text>
      <text x="80" y="70" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.5" font-weight="bold" fill="#EAB308" letter-spacing="1">NELMANI GOLD</text>
    </svg>
  `),

  'VERVE': svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 110">
      <rect x="12" y="18" width="176" height="74" rx="10" fill="#9A7B56" stroke="#785A3C" stroke-width="2"/>
      <path d="M24 30 L42 78 L62 30" fill="none" stroke="#EA580C" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="118" y="69" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="38" fill="#F8FAFC" stroke="#475569" stroke-width="1">erve</text>
    </svg>
  `)
};

const REFERENCE_CLIENTS_DATA = [
  { code: 'JP', name: 'JOAILLIER PRIVÉ', category: 'Bespoke Fine & Couture Jewellery', location: 'Chennai / Coimbatore', pkg: 'Couture Luxury Branding Suite', reels: 8, videos: 6, posters: 12, posts: 24, seo: 10 },
  { code: 'MG', name: 'MAGIZHI', category: 'Lifestyle & Contemporary Brand', location: 'Coimbatore', pkg: 'Digital Brand Growth Package', reels: 10, videos: 4, posters: 15, posts: 25, seo: 12 },
  { code: 'SV', name: 'SHREE VALUE GOLD', category: 'Gold Buyers & Bullion Services', location: 'Coimbatore', pkg: 'Lead Gen & Performance Ads', reels: 6, videos: 4, posters: 12, posts: 20, seo: 15 },
  { code: 'GC', name: 'GREEN CITY CONSTRUCTION & PROMOTERS', category: 'Construction & Land Promoters', location: 'Coimbatore', pkg: 'Project Launch & Web Suite', reels: 6, videos: 4, posters: 12, posts: 20, seo: 10 },
  { code: 'AK', name: 'AKSHARA JEWELLERY', category: 'Gold & Diamond Showroom', location: 'Coimbatore', pkg: 'Festive Jewellery Growth Plan', reels: 8, videos: 4, posters: 15, posts: 25, seo: 12 },
  { code: 'MJ', name: 'MAHANE JEWELLERS', category: 'Fine Gold & Bridal Ornaments', location: 'Coimbatore', pkg: 'Muhurtham Social & Video Plan', reels: 8, videos: 4, posters: 12, posts: 22, seo: 10 },
  { code: 'DD', name: 'DURGAA DIAMONDS & JEWELS', category: 'Uncut Diamonds & Fine Jewels', location: 'Coimbatore', pkg: 'Diamond Showcase & AI Video', reels: 10, videos: 6, posters: 14, posts: 24, seo: 12 },
  { code: 'BM', name: 'BMN JEWELLERY', category: 'Traditional Jewellers (Since 1939)', location: 'Coimbatore', pkg: 'Legacy Trust & Local SEO Plan', reels: 6, videos: 4, posters: 12, posts: 20, seo: 15 },
  { code: 'SM', name: 'MANGALA JEWELLERS', category: 'SMJ Gold & Silver Showroom', location: 'Coimbatore', pkg: 'Full-Stack Showroom Marketing', reels: 8, videos: 4, posters: 14, posts: 24, seo: 12 },
  { code: 'MA', name: 'MAJESTIN JEWELS', category: 'Designer & Boutique Jewellery', location: 'Coimbatore', pkg: 'Boutique Reels & Meta Ads', reels: 8, videos: 4, posters: 12, posts: 20, seo: 10 },
  { code: 'NG', name: 'NAKKUBETTA GOLD', category: 'Regional Gold & Bullion Brand', location: 'Nilgiris / Coimbatore', pkg: 'Regional Brand & Video Suite', reels: 8, videos: 5, posters: 14, posts: 24, seo: 12 },
  { code: 'AV', name: 'AVATHAR JEWELLERS', category: 'Gold & Antique Temple Jewellery', location: 'Coimbatore', pkg: 'Temple Collection Reels Plan', reels: 8, videos: 4, posters: 12, posts: 20, seo: 10 },
  { code: 'LG', name: 'LEGENDS', category: 'Premium Lifestyle & Retail', location: 'Coimbatore', pkg: 'Performance & Creative Retainer', reels: 6, videos: 4, posters: 10, posts: 18, seo: 10 },
  { code: 'NM', name: 'NM NELMANI GOLD', category: 'Hallmarked Gold & Bridal Showroom', location: 'Coimbatore', pkg: 'Gold Chit & Festive Campaign', reels: 8, videos: 4, posters: 15, posts: 25, seo: 12 },
  { code: 'VR', name: 'VERVE', category: 'Modern Interiors & Commercial', location: 'Coimbatore', pkg: 'Brand Identity & Digital Growth', reels: 6, videos: 3, posters: 10, posts: 18, seo: 10 },
  { code: 'CM', name: 'COVAI MATS & CARPETS', category: '', location: '', pkg: '', reels: 0, videos: 0, posters: 0, posts: 0, seo: 0 },
  { code: 'BK', name: 'BKM JEWELLERY', category: '', location: '', pkg: '', reels: 0, videos: 0, posters: 0, posts: 0, seo: 0 }
];

module.exports = {
  CLIENT_LOGOS,
  REFERENCE_CLIENTS_DATA
};

