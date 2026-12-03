// 10 位正裝外交官動物角色（SVG）
(function () {
  const C = (cx, cy, r, f, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}" ${extra}/>`;
  const E = (cx, cy, rx, ry, f, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f}" ${extra}/>`;
  const P = (d, f, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;

  // 西裝紳士
  function suit(jacket, tie, opts = {}) {
    const lap = opts.lapel || 'rgba(0,0,0,.22)';
    let s = opts.neck ? P('M46,68 L74,68 L75,94 L45,94 Z', opts.neck) : '';
    s += P('M10,124 C14,100 32,90 60,88 C88,90 106,100 110,124 Z', jacket);
    s += P('M47,88 L60,114 L73,88 Z', opts.shirt || '#FBFAF6');
    s += P('M47,88 L60,114 L52,116 L40,96 Z', lap) + P('M73,88 L60,114 L68,116 L80,96 Z', lap);
    if (opts.vest) s += P('M51,96 L60,114 L69,96 L69,124 L51,124 Z', opts.vest) + C(60, 112, 0.9, '#D8C07A') + C(60, 118, 0.9, '#D8C07A');
    if (opts.bow) {
      s += P('M60,93 L50,88 L50,98 Z', tie) + P('M60,93 L70,88 L70,98 Z', tie) + C(60, 93, 2.2, tie, 'stroke="rgba(0,0,0,.25)" stroke-width=".6"');
    } else {
      s += P('M57,90 L63,90 L62,94 L58,94 Z', tie) + P('M58,94 L62,94 L64.5,111 L60,116 L55.5,111 Z', tie);
    }
    s += P('M84,102 L92,100 L91,104 Z', opts.pocket || '#E9D9A8');
    if (opts.sash) s += P('M30,96 L38,92 L92,124 L80,124 Z', '#8E1F2E') + C(56, 109, 4, '#D4AF37', 'stroke="#9C7A1E" stroke-width=".8"') + C(56, 109, 1.8, '#F4E3A1');
    if (opts.flag) s += `<rect x="79" y="95" width="5" height="3.5" fill="#1F2F55"/><rect x="79" y="95" width="5" height="1.2" fill="#C9A227"/>`;
    return s;
  }
  // 禮服淑女
  function gown(color, neck, opts = {}) {
    let s = '';
    s += P('M42,74 C42,88 44,96 46,104 L74,104 C76,96 78,88 78,74 Z', neck);
    s += P('M8,124 C12,104 30,94 44,93 C50,104 70,104 76,93 C90,94 108,104 112,124 Z', color);
    s += P('M44,93 C50,104 70,104 76,93', 'none', 'stroke="rgba(255,255,255,.35)" stroke-width="1"');
    // pearls
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, x = 47 + 26 * t, y = 95 + Math.sin(Math.PI * t) * 6.5;
      s += C(x.toFixed(1), y.toFixed(1), 1.35, '#FBF7EE', 'stroke="#CFC6B2" stroke-width=".35"');
    }
    if (opts.brooch) s += C(91, 108, 3, '#D4AF37', 'stroke="#9C7A1E" stroke-width=".7"') + C(91, 108, 1.4, opts.brooch);
    if (opts.stole) s += P('M8,124 C14,108 26,100 38,98 C30,108 28,116 30,124 Z', opts.stole) + P('M112,124 C106,108 94,100 82,98 C90,108 92,116 90,124 Z', opts.stole);
    return s;
  }
  const eye = (x, y, r = 2.4, iris = '#2a1d12') => C(x, y, r, iris) + C(x + r * 0.35, y - r * 0.35, r * 0.32, '#fff');

  const A = {
    lion: {
      zh: '獅子', title: '大使',
      body: () => suit('#1F2F55', '#8E1F2E', { neck: '#C98F45' }),
      head: () => {
        let s = '';
        for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; s += C((60 + Math.cos(a) * 24).toFixed(1), (50 + Math.sin(a) * 25).toFixed(1), 10, i % 2 ? '#A8652A' : '#B97633'); }
        s += C(60, 50, 26, '#B06E2F');
        s += C(42, 33, 5, '#D9A55B') + C(78, 33, 5, '#D9A55B') + C(42, 33, 2.5, '#B37B3E') + C(78, 33, 2.5, '#B37B3E');
        s += E(60, 52, 17, 19, '#E3B567');
        s += E(60, 62, 10, 7.5, '#F3D9A4');
        s += eye(53, 48) + eye(67, 48);
        s += P('M50,44 Q53,42 56,44', 'none', 'stroke="#7a4a1e" stroke-width="1"') + P('M64,44 Q67,42 70,44', 'none', 'stroke="#7a4a1e" stroke-width="1"');
        s += P('M56,57 L64,57 L60,61.5 Z', '#5A3420');
        s += P('M60,61.5 L60,64 M60,64 Q56,67 53,65 M60,64 Q64,67 67,65', 'none', 'stroke="#5A3420" stroke-width="1" stroke-linecap="round"');
        return s;
      }
    },
    owl: {
      zh: '貓頭鷹', title: '參事',
      body: () => suit('#6B5642', '#1F2F55', { bow: true, vest: '#8A7358', pocket: '#C9A227', neck: '#8C6C4C' }),
      head: () => {
        let s = '';
        s += P('M34,30 L42,40 L36,44 Z', '#7A5E43') + P('M86,30 L78,40 L84,44 Z', '#7A5E43');
        s += E(60, 55, 27, 28, '#8C6C4C');
        s += C(48, 52, 12, '#E9DCC3') + C(72, 52, 12, '#E9DCC3');
        s += C(48, 52, 6.5, '#E0A030') + C(72, 52, 6.5, '#E0A030') + eye(48, 52, 3.6, '#1a1208') + eye(72, 52, 3.6, '#1a1208');
        s += C(48, 52, 10, 'none', 'stroke="#C9A227" stroke-width="1.6"') + C(72, 52, 10, 'none', 'stroke="#C9A227" stroke-width="1.6"') + P('M58,51 Q60,49 62,51', 'none', 'stroke="#C9A227" stroke-width="1.6"');
        s += P('M57,60 L63,60 L60,68 Z', '#D9A23A');
        s += P('M42,72 Q48,76 54,72 M66,72 Q72,76 78,72', 'none', 'stroke="#6B5038" stroke-width="1"');
        return s;
      }
    },
    fox: {
      zh: '狐狸', title: '公使',
      body: () => gown('#7A1E2C', '#F4ECDF', { brooch: '#1F6B4A' }),
      head: () => {
        let s = '';
        s += P('M36,22 L46,44 L32,46 Z', '#D0702A') + P('M84,22 L74,44 L88,46 Z', '#D0702A');
        s += P('M37,26 L44,42 L36,43 Z', '#3a2418') + P('M83,26 L76,42 L84,43 Z', '#3a2418');
        s += P('M30,44 C34,34 48,32 60,32 C72,32 86,34 90,44 C92,58 78,72 60,78 C42,72 28,58 30,44 Z', '#D9792F');
        s += P('M36,54 C44,58 52,66 60,78 C68,66 76,58 84,54 C80,66 70,74 60,78 C50,74 40,66 36,54 Z', '#FBF3E6');
        s += eye(50, 50, 2.6, '#3a2010') + eye(70, 50, 2.6, '#3a2010');
        s += P('M46,46 L54,48 M74,46 L66,48', 'none', 'stroke="#3a2010" stroke-width="1"');
        s += E(60, 72, 3.2, 2.4, '#2a1a12');
        return s;
      }
    },
    penguin: {
      zh: '企鵝', title: '禮賓官',
      body: () => suit('#1b1d22', '#1b1d22', { bow: true, pocket: '#FBFAF6' }),
      head: () => {
        let s = '';
        s += P('M42,74 C42,88 46,96 48,100 L72,100 C74,96 78,88 78,74 Z', '#FBFAF6');
        s += E(60, 52, 25, 27, '#1e2027');
        s += P('M40,58 C44,72 54,80 60,80 C66,80 76,72 80,58 C76,66 68,70 60,70 C52,70 44,66 40,58 Z', '#FBFAF6');
        s += P('M38,46 C36,54 38,60 42,62 C42,56 41,50 38,46 Z', '#F2B33D') + P('M82,46 C84,54 82,60 78,62 C78,56 79,50 82,46 Z', '#F2B33D');
        s += eye(51, 50, 2.4, '#000') + eye(69, 50, 2.4, '#000');
        s += C(51, 50, 3.4, 'none', 'stroke="#fff" stroke-width=".8"') + C(69, 50, 3.4, 'none', 'stroke="#fff" stroke-width=".8"');
        s += P('M54,58 L66,58 L60,68 Z', '#E8952F') + P('M56,58 L64,58 L60,62 Z', '#C9701F');
        return s;
      }
    },
    swan: {
      zh: '天鵝', title: '文化參事',
      body: () => gown('#1F2F55', '#FBFAF6', { stole: '#E9E4F2' }),
      head: () => {
        let s = '';
        s += P('M50,104 C46,86 50,70 56,58 C60,50 58,42 54,38 L64,34 C72,42 70,54 66,62 C62,72 62,86 70,104 Z', '#FBFAF6', 'stroke="#D8D2C4" stroke-width=".6"');
        s += E(60, 38, 13, 11, '#FBFAF6', 'stroke="#D8D2C4" stroke-width=".6"');
        s += P('M70,36 L86,42 L70,44 Z', '#E8892F') + P('M66,34 L72,36 L72,44 L66,44 Z', '#1b1b1b');
        s += eye(62, 37, 2.2, '#000');
        s += P('M48,30 L52,22 L56,28 L60,20 L64,28 L68,22 L72,30 Z', '#D4AF37', 'stroke="#9C7A1E" stroke-width=".6"');
        s += C(60, 24, 1.5, '#8E1F2E');
        return s;
      }
    },
    deer: {
      zh: '雄鹿', title: '參贊',
      body: () => suit('#5B6270', '#1F2F55', { flag: true, neck: '#C08E5E' }),
      head: () => {
        let s = '';
        const ant = 'fill="none" stroke="#7A5A3A" stroke-width="3" stroke-linecap="round"';
        s += `<path d="M48,32 C42,22 38,16 30,12 M42,22 L32,22 M38,16 L40,8" ${ant}/>`;
        s += `<path d="M72,32 C78,22 82,16 90,12 M78,22 L88,22 M82,16 L80,8" ${ant}/>`;
        s += P('M30,40 C22,36 18,40 22,44 C26,46 32,46 38,44 Z', '#B9875A') + P('M90,40 C98,36 102,40 98,44 C94,46 88,46 82,44 Z', '#B9875A');
        s += P('M42,34 C48,28 72,28 78,34 C82,46 74,72 60,80 C46,72 38,46 42,34 Z', '#C08E5E');
        s += P('M50,64 C54,72 58,78 60,80 C62,78 66,72 70,64 C66,68 54,68 50,64 Z', '#F1E3CC');
        s += eye(51, 48, 2.6) + eye(69, 48, 2.6);
        s += E(60, 74, 3.4, 2.4, '#2a1d14');
        return s;
      }
    },
    cat: {
      zh: '貓咪', title: '一等秘書',
      body: () => gown('#1C1C22', '#9AA0A8', { brooch: '#8E1F2E' }),
      head: () => {
        let s = '';
        s += P('M34,24 L48,38 L32,44 Z', '#8E949D') + P('M86,24 L72,38 L88,44 Z', '#8E949D');
        s += P('M37,30 L45,38 L36,41 Z', '#E8B8B8') + P('M83,30 L75,38 L84,41 Z', '#E8B8B8');
        s += E(60, 54, 27, 24, '#9AA0A8');
        s += P('M52,36 L54,44 M60,34 L60,43 M68,36 L66,44', 'none', 'stroke="#6E747C" stroke-width="1.6" stroke-linecap="round"');
        s += E(50, 52, 4, 3.6, '#7FB069') + E(70, 52, 4, 3.6, '#7FB069') + E(50, 52, 1.2, 3.2, '#111') + E(70, 52, 1.2, 3.2, '#111');
        s += P('M57,61 L63,61 L60,64 Z', '#D98A94');
        s += P('M60,64 Q57,68 54,66 M60,64 Q63,68 66,66', 'none', 'stroke="#555" stroke-width=".9"');
        s += P('M44,62 L30,60 M44,65 L30,66 M76,62 L90,60 M76,65 L90,66', 'none', 'stroke="#F4F4F4" stroke-width=".7"');
        return s;
      }
    },
    rabbit: {
      zh: '兔子', title: '新聞官',
      body: () => gown('#C9A24A', '#F7F2E8', { brooch: '#1F2F55' }),
      head: () => {
        let s = '';
        s += E(48, 20, 7, 20, '#F3EEE4', 'transform="rotate(-10 48 20)"') + E(72, 20, 7, 20, '#F3EEE4', 'transform="rotate(10 72 20)"');
        s += E(48, 21, 3.5, 15, '#EDC1C4', 'transform="rotate(-10 48 21)"') + E(72, 21, 3.5, 15, '#EDC1C4', 'transform="rotate(10 72 21)"');
        s += E(60, 56, 23, 23, '#F7F2E8', 'stroke="#E2D9C6" stroke-width=".6"');
        s += eye(51, 52, 2.6, '#3b2a22') + eye(69, 52, 2.6, '#3b2a22');
        s += E(60, 63, 2.6, 2, '#D98A94');
        s += P('M60,65 L60,68 M60,68 Q57,70 55,68 M60,68 Q63,70 65,68', 'none', 'stroke="#8a6e66" stroke-width=".9"');
        s += C(46, 61, 3.2, '#F3D6D6') + C(74, 61, 3.2, '#F3D6D6');
        s += P('M66,32 C70,28 80,28 82,32 L80,36 L66,36 Z', '#1F2F55') + P('M64,36 L84,36', 'none', 'stroke="#1F2F55" stroke-width="1.6"') + C(70, 31, 1.6, '#C9A227');
        return s;
      }
    },
    bear: {
      zh: '棕熊', title: '代表',
      body: () => suit('#2E3138', '#7A1E2C', { vest: '#4A4E57', pocket: '#C9A227', neck: '#8A5C3C' }),
      head: () => {
        let s = '';
        s += C(38, 32, 9, '#7B5136') + C(82, 32, 9, '#7B5136') + C(38, 32, 4.5, '#A5774F') + C(82, 32, 4.5, '#A5774F');
        s += E(60, 54, 26, 25, '#8A5C3C');
        s += E(60, 64, 12, 9.5, '#C69A6E');
        s += eye(50, 50, 2.5) + eye(70, 50, 2.5);
        s += C(70, 50, 5.2, 'none', 'stroke="#C9A227" stroke-width="1.2"') + P('M75,52 C78,60 78,70 76,82', 'none', 'stroke="#C9A227" stroke-width=".6"');
        s += E(60, 60, 4.2, 3, '#2a1a12');
        s += P('M60,63 L60,66 M60,66 Q56,69 53,67 M60,66 Q64,69 67,67', 'none', 'stroke="#2a1a12" stroke-width="1"');
        return s;
      }
    },
    elephant: {
      zh: '大象', title: '特命全權大使',
      body: () => suit('#1F2F55', '#C9A227', { sash: true, neck: '#AEB4BD' }),
      head: () => {
        let s = '';
        s += P('M38,36 C20,30 10,44 14,60 C18,72 30,74 40,66 Z', '#9EA4AE') + P('M82,36 C100,30 110,44 106,60 C102,72 90,74 80,66 Z', '#9EA4AE');
        s += P('M36,40 C24,38 18,48 20,58 C24,66 32,66 38,62 Z', '#C3B3B6');
        s += P('M84,40 C96,38 102,48 100,58 C96,66 88,66 82,62 Z', '#C3B3B6');
        s += E(60, 48, 22, 22, '#AEB4BD');
        s += P('M53,60 C52,72 54,84 60,92 C63,95 68,94 68,90 C64,86 66,74 67,60 Z', '#AEB4BD');
        s += P('M55,72 Q60,73 66,72 M55,78 Q60,79 66,78 M56,84 Q61,85 66,84', 'none', 'stroke="#8E949E" stroke-width=".7"');
        s += P('M49,62 C46,68 44,72 40,74', 'none', 'stroke="#FBF7EE" stroke-width="2.4" stroke-linecap="round"') + P('M71,62 C74,68 76,72 80,74', 'none', 'stroke="#FBF7EE" stroke-width="2.4" stroke-linecap="round"');
        s += eye(50, 46, 2.3) + eye(70, 46, 2.3);
        return s;
      }
    },
  };

  const ORDER = ['lion', 'owl', 'fox', 'penguin', 'swan', 'deer', 'cat', 'rabbit', 'bear', 'elephant'];

  function svg(key, id) {
    const a = A[key] || A.lion;
    const uid = 'av' + (id || key) + Math.random().toString(36).slice(2, 6);
    return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" class="avatar"><defs><clipPath id="${uid}"><circle cx="60" cy="60" r="56"/></clipPath>` +
      `<radialGradient id="${uid}g" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#FFFDF7"/><stop offset="1" stop-color="#EFE6D2"/></radialGradient></defs>` +
      `<circle cx="60" cy="60" r="58" fill="#fff" stroke="#C9A227" stroke-width="2"/>` +
      `<g clip-path="url(#${uid})"><circle cx="60" cy="60" r="56" fill="url(#${uid}g)"/>${a.body()}${a.head()}</g>` +
      `<circle cx="60" cy="60" r="56" fill="none" stroke="#1F2F55" stroke-width="1.2"/></svg>`;
  }

  window.ANIMALS = { ORDER, svg, info: (k) => A[k] };
})();
