/* Da desordem ao fluxo.
   900 folhas de papel em WebGL2, sem bibliotecas. Cada trecho da página tem uma
   formação com os dados do case (10 colunas viram 2, 15 grupos, a tela do site...)
   e a rolagem leva as folhas de uma formação para a seguinte. */
(() => {
  'use strict';

  const raiz = document.documentElement;
  const tela = document.getElementById('cena');
  const gl = tela.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { raiz.classList.add('sem-cena'); return; }

  const calmo = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- ajustes: podem mudar ao vivo pelo painel (ajustes.js) ---------- */
  const PADRAO = {
    cor: 'carbono', cases: 'vias', letra: 118, peso: 800,
    folhas: 900, tamanho: 1, velocidade: 1, veu: 0.9, alternar: true, calmo: false
  };
  const aj = { ...PADRAO };
  const lento = () => calmo.matches || aj.calmo;
  const CORES = { // [fundo da abertura, cor do texto nos cases]
    carbono: ['#1a1fb0', '#0d0f4a'], noite: ['#14163c', '#0b0c26'], garrafa: ['#0c5a3c', '#062e20'],
    vinho: ['#7a1233', '#3d0819'], terra: ['#b93c14', '#4a1507']
  };
  const FUNDOS = { azul: '#a8d4ff', canario: '#ffd84a', branca: '#f3f5fd', rosa: '#ffa9bd', verde: '#9fe0b3' };

  /* ---------- cores ---------- */
  const cor = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  let CARBONO, TINTA, CASO;
  const BRANCA = cor('#ffffff'), CANARIO = cor('#ffd84a'), ROSA = cor('#ff9db4');
  const AZUL = cor('#a8d4ff'), VERDE = cor('#9fe0b3');
  const VIAS = [BRANCA, CANARIO, ROSA, AZUL, VERDE];
  const mistura = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  /* ---------- sorteio repetível: a página abre sempre igual ---------- */
  let semente = 7;
  const sorte = () => {
    semente = (semente + 0x6D2B79F5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const entre = (a, b) => a + (b - a) * sorte();

  /* ---------- quatérnios ---------- */
  const eixo = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
  const vezes = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const RETO = [0, 0, 0, 1];
  const aleatorio = () => vezes(eixo(0, 1, 0, entre(0, 6.28)), vezes(eixo(1, 0, 0, entre(0, 6.28)), eixo(0, 0, 1, entre(0, 6.28))));

  /* ---------- formações ---------- */
  const N = 900, COLS = 36, LINHAS = 25, CAMPOS = 12;
  const formar = fn => {
    const d = new Float32Array(N * CAMPOS);
    for (let i = 0; i < N; i++) {
      const { p, q = RETO, t, c } = fn(i);
      d.set([p[0], p[1], p[2], q[0], q[1], q[2], q[3], t[0], t[1], c[0], c[1], c[2]], i * CAMPOS);
    }
    return d;
  };

  const coresSoltas = Array.from({ length: N }, () => {
    const s = sorte();
    return s < 0.46 ? BRANCA : s < 0.66 ? CANARIO : s < 0.81 ? ROSA : s < 0.93 ? AZUL : VERDE;
  });

  const PROP = 1280 / 760, LARG = 5.2, ALT = LARG / PROP;
  // cada folha é um pedaço da imagem; nas telas do aplicativo, as colunas entre um celular e outro somem
  const mosaico = celulares => formar(i => {
    const c = i % COLS, l = Math.floor(i / COLS), w = LARG / COLS, h = ALT / LINHAS;
    const some = celulares && c % 13 > 9;
    return { p: [(c + 0.5) * w - LARG / 2, ALT / 2 - (l + 0.5) * h, 0], t: some ? [0, 0] : [w * 1.004, h * 1.004], c: BRANCA };
  });

  const DEITADA = eixo(1, 0, 0, -Math.PI / 2);
  const pilhas = (alturas, passo, torta, corDe) => formar(i => {
    let g = 0, k = i;
    while (k >= alturas[g]) k -= alturas[g++];
    return {
      p: [(g - 2.5) * 0.98 + entre(-0.09, 0.09) * torta, k * passo - 1.75, entre(-0.09, 0.09) * torta],
      q: vezes(eixo(0, 1, 0, entre(-0.45, 0.45) * torta), DEITADA), t: [0.66, 0.86], c: corDe(i)
    };
  });

  /* mov: [giro, tombo, curvatura, imagem]   tam: caixa ocupada, usada para enquadrar */
  const limiar = Array.from({ length: N }, sorte); // quais folhas saem quando há menos na abertura
  let FORMAS = [];
  const montarFormas = () => (semente = 11, [
    { // 0 · maço fechado, só na abertura
      fundo: CARBONO, inteira: 'centro', veu: aj.veu, mov: [0.05, 0, 0, 0], incl: [0.5, -0.5],
      dados: formar(i => ({ p: [0, 0, (i / N - 0.5) * 1.2], t: limiar[i] * N < aj.folhas ? [0.9, 1.25] : [0, 0], c: coresSoltas[i] }))
    },
    { // 1 · desordem
      fundo: CARBONO, inteira: 'centro', veu: aj.veu, mov: [0.05, 1, 1, 0], incl: [0.12, 0],
      dados: formar(i => {
        const a = entre(0, 6.283), r = 0.7 + Math.pow(sorte(), 0.75) * 7.2, e = entre(0.75, 1.35) * (limiar[i] * N < aj.folhas ? aj.tamanho : 0);
        return { p: [Math.cos(a) * r, entre(-1, 1) * (1.2 + r * 0.42), Math.sin(a) * r], q: aleatorio(), t: [0.33 * e, 0.45 * e], c: coresSoltas[i] };
      })
    },
    { // 2 · piso: tudo no lugar
      fundo: CARBONO, inteira: 'piso', veu: 0, mov: [0, 0, 0, 0], incl: [0, 0],
      dados: formar(i => {
        const c = i % 45, l = Math.floor(i / 45);
        return { p: [(c - 22) * 0.42, 0, 4.2 - l * 0.58], q: eixo(1, 0, 0, -Math.PI / 2), t: [0.35, 0.49], c: VIAS[l % 5] };
      })
    },
    // 3 a 6 · as quatro telas do ModaMax
    ...['painel', 'reposicao', 'curva-abc', 'app'].map(tela => ({
      fundo: CASO.rosa, tam: [5.2, 3.3], veu: 0, mov: [0, 0, 0, 1], incl: [0.05, -0.3], img: 'modamax-' + tela, dados: mosaico(tela === 'app')
    })),
    // 7 · o site
    { fundo: CASO.branca, lado: -1, tam: [5.2, 3.3], veu: 0, mov: [0, 0, 0, 1], incl: [0.05, -0.3], img: 'integrall', dados: mosaico() },
    { // 8 · um site montado em camadas: janela, conteúdo, cartões e a versão de celular na frente
      fundo: CARBONO, tam: [5.9, 3.9], veu: 0, mov: [0, 0, 0, 0], incl: [0.16, -0.52],
      dados: (() => {
        const M = 0.18, claro = mistura(BRANCA, CARBONO, 0.28);
        const celular = (c, l) => (c === 0 || c === 5 || l === 0 || l === 10 ? TINTA : l < 5 ? ROSA : l === 7 ? CANARIO : BRANCA);
        // [coluna, linha, largura, altura, profundidade, cor]
        const blocos = [
          [0, 0, 30, 2, 0, claro], [1, 0.5, 1, 1, 0.12, ROSA], [2.4, 0.5, 1, 1, 0.12, CANARIO], [3.8, 0.5, 1, 1, 0.12, VERDE],
          [0, 2, 30, 17, 0, BRANCA],
          [2, 4, 12, 2, 0.3, CARBONO], [2, 6.6, 9, 1, 0.3, claro], [2, 8.6, 6, 2, 0.5, CANARIO],
          [16, 3.5, 12, 8, 0.45, AZUL],
          [2, 13, 8, 5, 0.65, ROSA], [11, 13, 8, 5, 0.65, VERDE], [20, 13, 8, 5, 0.65, CANARIO],
          [26, 9.5, 6, 11, 1.35, celular]
        ];
        const pecas = blocos.flatMap(([x, y, w, h, z, c]) => Array.from({ length: w * h }, (_, k) => {
          const col = k % w, lin = Math.floor(k / w);
          return { p: [(x + col - 14.5) * M, (9 - y - lin) * M, z], t: [M * 1.004, M * 1.004], c: typeof c === 'function' ? c(col, lin) : c };
        }));
        return formar(i => pecas[i] || { p: [0, 0, 0], t: [0, 0], c: BRANCA });
      })()
    },
    { // 9 · três departamentos
      fundo: CASO.azul, lado: -1, tam: [6.3, 3.9], veu: 0, mov: [0, 0, 0, 0], incl: [0.32, -0.55],
      dados: formar(i => {
        const g = Math.floor(i / 300), k = i % 300;
        const x = k % 5, y = Math.floor(k / 5) % 6, z = Math.floor(k / 30);
        return { p: [(g - 1) * 1.95 + (x - 2) * 0.31, (y - 2.5) * 0.43, (4.5 - z) * 0.2], t: [0.27, 0.38], c: [BRANCA, CARBONO, CANARIO][g] };
      })
    },
    { // 10 · a fila: pilhas tortas de pendências
      fundo: CASO.canario, tam: [6, 4.3], veu: 0, mov: [0, 0, 0, 0], incl: [0.36, -0.4],
      dados: pilhas([120, 205, 95, 230, 150, 100], 0.016, 1, i => (coresSoltas[i] === CANARIO ? BRANCA : coresSoltas[i]))
    },
    { // 11 · o fluxo: pilhas alinhadas e cada vez menores (ilustração, não é gráfico de dados)
      fundo: CASO.canario, tam: [6, 4.3], veu: 0, mov: [0, 0, 0, 0], incl: [0.36, -0.4],
      dados: pilhas([250, 205, 165, 130, 90, 60], 0.0145, 0, i => (i % 16 < 3 ? CARBONO : BRANCA))
    },
    { // 12 · o caminho do cliente: cinco etapas ligadas, do primeiro contato ao fechamento
      fundo: CASO.branca, lado: -1, tam: [6.2, 3], veu: 0, mov: [0, 0, 0, 0], incl: [0.52, -0.3],
      dados: formar(i => {
        const trilha = t => [(t - 0.5) * 5.4, Math.sin(t * 6.283) * 1.25];
        if (i < 500) { // as etapas
          const g = Math.floor(i / 100), k = i % 100, [x, z] = trilha(g / 4);
          return { p: [x, k * 0.0125 - 0.72, z], q: vezes(eixo(0, 1, 0, 0.25), DEITADA), t: [0.7, 0.92], c: k % 20 < 2 && g < 4 ? BRANCA : [AZUL, ROSA, CANARIO, VERDE, CARBONO][g] };
        }
        const k = i - 500, t = Math.floor(k / 4) / 99, [x, z] = trilha(t); // o caminho entre elas
        const rumo = Math.atan2(5.4, Math.cos(t * 6.283) * 1.25 * 6.283), lado = (k % 4 - 1.5) * 0.17;
        return {
          p: [x - Math.cos(rumo) * lado, -0.76, z + Math.sin(rumo) * lado],
          q: vezes(eixo(0, 1, 0, rumo), DEITADA), t: [0.15, 0.052], c: mistura(BRANCA, CARBONO, 0.45)
        };
      })
    },
    { // 13 · ponta a ponta: de um lado o problema solto, do outro a entrega em ordem
      fundo: CASO.verde, inteira: 'faixa', veu: 0, mov: [0, 0, 0, 0], incl: [0.16, 0],
      dados: formar(i => {
        const n = i % 5, t = Math.floor(i / 5) / 179, solto = Math.pow(Math.max(0, 1 - t * 1.7), 1.3);
        const alvo = eixo(0, 1, 0, 0.5), livre = aleatorio();
        const sinal = alvo.reduce((s, v, k) => s + v * livre[k], 0) < 0 ? -1 : 1;
        const q = alvo.map((v, k) => v * (1 - solto) + sinal * livre[k] * solto), m = Math.hypot(...q);
        return {
          p: [(t - 0.5) * 10.4 + entre(-1, 1) * solto, (2 - n) * 0.36 + Math.sin(t * 5.2) * 0.25 + entre(-1.5, 0.15) * solto, Math.cos(t * 5.2) * 0.7 + entre(-1.6, 1) * solto],
          q: q.map(v => v / m), t: [0.27, 0.36], c: [BRANCA, CANARIO, ROSA, AZUL, CARBONO][n]
        };
      })
    },
    { // 14 · o mesmo giro do início, agora em ordem
      fundo: CARBONO, inteira: 'anel', veu: aj.veu, mov: [0.09, 0, 0, 0], incl: [0.34, 0],
      dados: formar(i => {
        const n = i % 5, a = (Math.floor(i / 5) / 180) * 6.283;
        return { p: [Math.sin(a) * 3.5, (2 - n) * 0.56, Math.cos(a) * 3.5], q: eixo(0, 1, 0, a + 0.9), t: [0.36, 0.5], c: VIAS[n] };
      })
    }
  ]);

  /* ---------- shaders ---------- */
  const VERT = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aCanto;
  layout(location=1) in vec4 aSorte;
  layout(location=2) in vec2 aCelula;
  layout(location=3) in vec3 aPosA; layout(location=4) in vec4 aGiroA; layout(location=5) in vec2 aTamA; layout(location=6) in vec3 aCorA;
  layout(location=7) in vec3 aPosB; layout(location=8) in vec4 aGiroB; layout(location=9) in vec2 aTamB; layout(location=10) in vec3 aCorB;
  uniform mat4 uProj;
  uniform float uT, uTempo, uProporcao, uAgito;
  uniform vec4 uLugarA, uLugarB, uMovA, uMovB;
  uniform vec2 uInclA, uInclB;
  uniform vec3 uPonteiro;
  out vec2 vUv, vCel; out vec3 vPos, vCorA, vCorB; out float vE;
  const float PI = 3.14159265;
  vec4 qv(vec4 a, vec4 b){ return vec4(a.w*b.xyz + b.w*a.xyz + cross(a.xyz,b.xyz), a.w*b.w - dot(a.xyz,b.xyz)); }
  vec3 qr(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz,v) + q.w*v); }
  vec4 qe(vec3 e, float a){ return vec4(e*sin(a*0.5), cos(a*0.5)); }
  vec4 ql(vec4 a, vec4 b, float t){ return normalize(mix(a, dot(a,b) < 0.0 ? -b : b, t)); }
  void main(){
    vec4 gA = qv(qe(vec3(1,0,0), uInclA.x), qe(vec3(0,1,0), uInclA.y + uMovA.x*uTempo));
    vec4 gB = qv(qe(vec3(1,0,0), uInclB.x), qe(vec3(0,1,0), uInclB.y + uMovB.x*uTempo));
    vec3 pA = qr(gA, aPosA)*uLugarA.w + uLugarA.xyz;
    vec3 pB = qr(gB, aPosB)*uLugarB.w + uLugarB.xyz;

    float atraso = 0.42*mix(aSorte.x, aCelula.x/36.0, 0.55);
    float e = smoothstep(0.0, 1.0, clamp((uT - atraso)/0.58, 0.0, 1.0));
    float meio = sin(PI*e)*uAgito;
    float tombo = mix(uMovA.y, uMovB.y, e);

    vec3 c = mix(pA, pB, e) + (aSorte.yzw - 0.5)*meio*vec3(3.2, 2.6, 3.0);
    c += tombo*0.22*sin(uTempo*(0.3 + aSorte.yzw*0.5) + aSorte.zwx*6.28);
    vec4 q = ql(qv(gA, aGiroA), qv(gB, aGiroB), e);
    vec3 ax = normalize(aSorte.yzw - 0.5 + 0.001);
    q = ql(q, qv(q, qe(ax, uTempo*(0.25 + aSorte.y*0.6) + aSorte.z*6.28)), tombo);
    q = qv(q, qe(ax, meio*(1.0 + aSorte.w*3.5)));

    vec4 s = uProj*vec4(c.xy, c.z - 10.0, 1.0);
    vec2 d = (s.xy/max(s.w, 0.1) - uPonteiro.xy)*vec2(uProporcao, 1.0);
    float sopro = uPonteiro.z*exp(-dot(d,d)*11.0);
    c.xy += normalize(d + 0.0001)*sopro*0.75;
    c.z += sopro*1.1;
    q = qv(q, qe(ax, sopro*1.6));

    vec2 tam = mix(aTamA*uLugarA.w, aTamB*uLugarB.w, e);
    float curva = max(mix(uMovA.z, uMovB.z, e), meio*0.8);
    float onda = sin(aCanto.y*3.6 + uTempo*1.3 + aSorte.x*6.28)*0.16*curva*tam.y;
    vec3 v = c + qr(q, vec3(aCanto*tam, onda));
    vUv = vec2(aCanto.x + 0.5, 0.5 - aCanto.y);
    vCel = (aCelula + vUv)/vec2(36.0, 25.0);
    vPos = v; vCorA = aCorA; vCorB = aCorB; vE = e;
    gl_Position = uProj*vec4(v.xy, v.z - 10.0, 1.0);
  }`;

  const FRAG = `#version 300 es
  precision highp float;
  in vec2 vUv, vCel; in vec3 vPos, vCorA, vCorB; in float vE;
  uniform sampler2D uImgA, uImgB;
  uniform vec4 uMovA, uMovB;
  uniform vec2 uQuadro;
  uniform vec3 uFundo, uImpresso;
  uniform float uVeu, uEmPe, uTopo, uTexto;
  out vec4 cor;
  float faixa(float v, float a, float b, float w){ return smoothstep(a-w, a+w, v) - smoothstep(b-w, b+w, v); }
  void main(){
    vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
    if (n.z < 0.0) n = -n;
    float luz = 0.66 + 0.40*max(dot(n, normalize(vec3(-0.35, 0.55, 0.85))), 0.0);

    // impresso do formulário: cabeçalho e linhas
    vec2 w = max(fwidth(vUv), 0.0005);
    float fio = 0.0;
    fio += faixa(vUv.x, 0.12, 0.55, w.x)*faixa(vUv.y, 0.10, 0.17, w.y);
    float l = fract(vUv.y*9.0);
    fio += 0.55*faixa(vUv.x, 0.12, 0.88, w.x)*faixa(vUv.y, 0.26, 0.90, w.y)*faixa(l, 0.40, 0.60, w.y*9.0);
    fio *= 1.0 - smoothstep(0.05, 0.14, w.y);

    vec3 a = vCorA, b = vCorB;
    float cA = dot(a, vec3(0.3,0.6,0.1)), cB = dot(b, vec3(0.3,0.6,0.1));
    a = mix(a, cA > 0.45 ? uImpresso : vec3(1.0), fio*0.5);
    b = mix(b, cB > 0.45 ? uImpresso : vec3(1.0), fio*0.5);
    a = mix(a, texture(uImgA, vCel).rgb, uMovA.w);
    b = mix(b, texture(uImgB, vCel).rgb, uMovB.w);
    vec3 c = mix(a, b, vE);
    float imagem = mix(uMovA.w, uMovB.w, vE);
    c *= mix(luz, 1.0, imagem*0.85*smoothstep(0.7, 1.0, max(vE, 1.0 - vE)));

    float longe = smoothstep(-1.0, -9.0, vPos.z);
    c = mix(c, uFundo, longe*0.72);
    vec2 f = gl_FragCoord.xy/uQuadro;
    float veu = uEmPe > 0.5 ? smoothstep(uTexto + 0.15, uTexto - 0.02, f.y) : smoothstep(0.88, 0.50, f.x);
    veu = max(veu, 0.9*smoothstep(1.0 - 1.9*uTopo, 1.0 - 0.9*uTopo, f.y)); // o menu continua legível
    c = mix(c, uFundo, veu*uVeu);
    cor = vec4(c, 1.0);
  }`;

  const compilar = (tipo, fonte) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fonte); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (erro) {
    console.error('Cena desligada:', erro);
    raiz.classList.add('sem-cena');
    return;
  }
  gl.useProgram(prog);
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) {
    const nome = gl.getActiveUniform(prog, i).name;
    u[nome] = gl.getUniformLocation(prog, nome);
  }

  /* ---------- geometria ---------- */
  gl.bindVertexArray(gl.createVertexArray());
  const buffer = dados => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, dados, gl.STATIC_DRAW);
    return b;
  };
  const DOBRAS = 6, faixaDeCantos = [];
  for (let i = 0; i <= DOBRAS; i++) faixaDeCantos.push(0.5, i / DOBRAS - 0.5, -0.5, i / DOBRAS - 0.5);
  buffer(new Float32Array(faixaDeCantos));
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const extras = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) extras.set([sorte(), sorte(), sorte(), sorte(), i % COLS, Math.floor(i / COLS)], i * 6);
  buffer(extras);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(2, 1);

  const buffers = [];
  const carregarFormas = () => {
    FORMAS = montarFormas();
    FORMAS.forEach((f, i) => {
      if (!buffers[i]) buffers[i] = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, f.buf = buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER, f.dados, gl.STATIC_DRAW);
      f.dados = null;
    });
  };
  for (let l = 3; l <= 10; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
  const ligar = (base, buf) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    [[3, 0], [4, 12], [2, 28], [3, 36]].forEach(([n, o], k) => gl.vertexAttribPointer(base + k, n, gl.FLOAT, false, CAMPOS * 4, o));
  };

  const texturas = {};
  const novaTextura = nome => {
    const t = texturas[nome] = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    return t;
  };
  novaTextura('vazia');
  for (const nome of ['modamax-painel', 'modamax-reposicao', 'modamax-curva-abc', 'modamax-app', 'integrall']) {
    const t = novaTextura(nome), im = new Image();
    im.onload = () => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic');
      if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    };
    im.src = `img/${nome}.jpg`;
  }
  gl.uniform1i(u.uImgA, 0); gl.uniform1i(u.uImgB, 1);

  /* ---------- enquadramento ---------- */
  const CAMPO = 35 * Math.PI / 180, ALTURA = 2 * 10 * Math.tan(CAMPO / 2);
  let qualidade = 1, lentos = 0; // cai se o aparelho não acompanhar
  let proporcao = 1, emPe = false, marcos = [], folhaDe = 0, folhaAte = 0, fimDoTexto = 0;

  const ladoDe = f => (aj.alternar && !emPe && f.lado) || 1; // -1: cena à esquerda, texto à direita
  const enquadrar = f => {
    const L = ALTURA * proporcao;
    if (f.inteira === 'centro') return emPe ? [0.2, ALTURA * f.texto * 0.46, -2, 0.8] : [L * 0.27, 0.2, -1.5, 1];
    if (f.inteira === 'piso') return emPe ? [0, -2.0, 0, 1] : [0, -1.75, 0, 1];
    if (f.inteira === 'faixa') { // logo abaixo do texto
      const escala = emPe ? 0.55 : L / 9.6;
      return [0, Math.max(-ALTURA * 0.5 - 0.3, Math.min(-1.5, fimDoTexto - 1.35 * escala)), 0, escala];
    }
    if (f.inteira === 'anel') return emPe ? [0, 1.25, -2, 0.5] : [L * 0.27, 0.6, -2, 0.85];
    const [w, h] = f.tam;
    return emPe // no espaço livre entre o menu e o texto
      ? [0, (f.livre[0] + f.livre[1]) / 2, 0, Math.min(L * 0.92 / w, Math.max(f.livre[0] - f.livre[1], 0.4) * 0.88 / h)]
      : [L * 0.225 * ladoDe(f), -0.1, 0, Math.min(L * 0.455 / w, ALTURA * 0.76 / h)];
  };

  const palcos = [...document.querySelectorAll('.palco')];
  const folha = document.getElementById('folha');
  const topo = document.querySelector('.topo');
  const passos = [...document.querySelectorAll('#passos li')];

  const medir = () => {
    const larg = innerWidth, alt = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, larg < 800 ? 1.75 : 2) * qualidade;
    tela.width = Math.round(larg * dpr); tela.height = Math.round(alt * dpr);
    gl.viewport(0, 0, tela.width, tela.height);
    proporcao = larg / alt;
    emPe = matchMedia('(max-width: 800px), (max-aspect-ratio: 1/1)').matches;

    const k = 1 / Math.tan(CAMPO / 2), perto = 0.5, longe = 40;
    gl.uniformMatrix4fv(u.uProj, false, [k / proporcao, 0, 0, 0, 0, k, 0, 0, 0, 0, (longe + perto) / (perto - longe), -1, 0, 0, 2 * longe * perto / (perto - longe), 0]);
    gl.uniform1f(u.uProporcao, proporcao);
    gl.uniform2f(u.uQuadro, tela.width, tela.height);
    gl.uniform1f(u.uEmPe, emPe ? 1 : 0);
    gl.uniform1f(u.uTopo, topo.offsetHeight / alt);
    // altura em que o texto começa (0 embaixo, 1 em cima): as folhas se apagam a partir dali
    const texto = [document.querySelector('h1'), document.getElementById('t-contato')].map(t =>
      1 - (t.getBoundingClientRect().top - t.parentElement.getBoundingClientRect().top) / alt);
    const praticas = document.querySelector('.praticas');
    fimDoTexto = ALTURA * (0.5 - (praticas.getBoundingClientRect().bottom - praticas.parentElement.getBoundingClientRect().top) / alt);
    FORMAS.forEach((f, i) => { f.texto = texto[i >= FORMAS.length - 2 ? 1 : 0]; });
    const altura = px => ALTURA * (0.5 - px / alt);
    for (const p of palcos) {
      const bloco = p.querySelector('.texto');
      if (!bloco) continue;
      const livre = [altura(topo.offsetHeight), altura(bloco.getBoundingClientRect().top - p.firstElementChild.getBoundingClientRect().top)];
      for (let i = +p.dataset.f; i <= +(p.dataset.f2 || p.dataset.f); i++) FORMAS[i].livre = livre;
    }
    for (const f of FORMAS) { f.lugar = enquadrar(f); f.giro = [f.incl[0], f.incl[1] * ladoDe(f)]; }

    // marcos: em que ponto da rolagem cada formação está completa
    const topoDe = el => el.getBoundingClientRect().top + scrollY;
    marcos = [];
    for (const p of palcos) {
      const y = topoDe(p), f = +p.dataset.f, f2 = +(p.dataset.f2 || f), preso = Math.max(p.offsetHeight - alt, 0);
      // cada formação do palco para um pouco antes de dar lugar à próxima
      const partes = 2 * (f2 - f) + 1;
      for (let k = 0; k <= f2 - f; k++) marcos.push([y + preso * 2 * k / partes, f + k], [y + preso * (2 * k + 1) / partes, f + k]);
    }
    folhaDe = topoDe(folha); folhaAte = folhaDe + folha.offsetHeight - alt;
    marcos.push([folhaDe, FORMAS.length - 2], [Math.max(folhaAte, folhaDe + 1), FORMAS.length - 1]);
    marcos.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  };

  const formaEm = y => {
    if (y <= marcos[0][0]) return marcos[0][1];
    for (let i = 1; i < marcos.length; i++) {
      const [y0, f0] = marcos[i - 1], [y1, f1] = marcos[i];
      if (y <= y1) return y1 === y0 ? f1 : f0 + (f1 - f0) * (y - y0) / (y1 - y0);
    }
    return marcos[marcos.length - 1][1];
  };

  /* ---------- ponteiro ---------- */
  const alvo = { x: 0, y: 0, forca: 0 }, mao = { x: 0, y: 0, forca: 0 };
  addEventListener('pointermove', e => {
    const x = e.clientX / innerWidth * 2 - 1, y = 1 - e.clientY / innerHeight * 2;
    alvo.forca = Math.min(1, alvo.forca + Math.hypot(x - alvo.x, y - alvo.y) * 2.2);
    alvo.x = x; alvo.y = y;
  }, { passive: true });

  /* ---------- laço ---------- */
  gl.enable(gl.DEPTH_TEST);
  let f = lento() || scrollY > 10 ? null : 0;
  let antes = performance.now(), tempo = 0, pronta = false, parada = false;
  const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  const quadro = agora => {
    if (parada) return;
    requestAnimationFrame(quadro);
    // o primeiro carimbo pode ser anterior ao performance.now() acima
    const dt = Math.min(Math.max((agora - antes) / 1000, 0), 0.1); antes = agora;
    const y = scrollY;
    const naFolha = y > folhaDe - 60 && y < folhaAte + innerHeight - 60;
    topo.classList.toggle('na-folha', naFolha);
    let destino = formaEm(y);
    if (lento()) destino = Math.round(destino);
    if (f === null) f = destino;
    if (f < 1) f = destino > 1.02 ? 1 : Math.min(1, f + dt * aj.velocidade / 2.1);
    else f = lento() ? destino : f + (destino - f) * (1 - Math.exp(-dt * 8 * aj.velocidade));
    if (Math.abs(destino - f) < 0.0004) f = destino;

    const ia = Math.min(FORMAS.length - 2, Math.floor(f)), t = f - ia;
    const A = FORMAS[ia], B = FORMAS[ia + 1];
    const fundo = mistura(A.fundo, B.fundo, suave(0.34, 0.62, t));
    const claro = fundo[0] * 0.3 + fundo[1] * 0.6 + fundo[2] * 0.1 > 0.45;
    topo.classList.toggle('claro', claro || naFolha);
    topo.classList.toggle('no-inicio', f < 1.35 && !naFolha);

    for (const p of palcos) {
      const de = +p.dataset.f, ate = +(p.dataset.f2 || de);
      const dist = f < de ? de - f : f > ate ? f - ate : 0;
      const op = de === 1 && f < 1 ? 1 : 1 - suave(0.08, 0.32, dist);
      if (p._op !== op) { p.firstElementChild.style.opacity = p._op = op; p.firstElementChild.style.visibility = op ? '' : 'hidden'; }
    }
    const passo = Math.min(3, Math.max(0, Math.round(f - 3)));
    passos.forEach((li, i) => li.classList.toggle('ativo', i === passo));

    if (document.hidden || (y >= folhaDe && y <= folhaAte)) return; // a folha cobre a cena
    if (!lento()) tempo += dt * aj.velocidade;
    lentos = dt > 0.026 && dt < 0.1 ? lentos + 1 : Math.max(0, lentos - 1);
    if (lentos > 45 && qualidade > 0.5) { qualidade *= 0.75; lentos = 0; medir(); }

    const s = 1 - Math.exp(-dt * 9);
    mao.x += (alvo.x - mao.x) * s; mao.y += (alvo.y - mao.y) * s; mao.forca += (alvo.forca - mao.forca) * s;
    alvo.forca *= Math.exp(-dt * 1.6);
    const px = lento() ? 0 : mao.x * 0.09, py = lento() ? 0 : -mao.y * 0.05;

    gl.clearColor(fundo[0], fundo[1], fundo[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    ligar(3, A.buf); ligar(7, B.buf);
    gl.uniform1f(u.uT, t); gl.uniform1f(u.uTempo, tempo + 20);
    gl.uniform4fv(u.uLugarA, A.lugar); gl.uniform4fv(u.uLugarB, B.lugar);
    gl.uniform4fv(u.uMovA, A.mov); gl.uniform4fv(u.uMovB, B.mov);
    gl.uniform2f(u.uInclA, A.giro[0] + py, A.giro[1] + px); gl.uniform2f(u.uInclB, B.giro[0] + py, B.giro[1] + px);
    gl.uniform1f(u.uAgito, A.img && B.img && A.fundo === B.fundo ? 0.3 : 1); // entre telas do mesmo projeto, troca mais contida
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texturas[A.img] || texturas.vazia);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texturas[B.img] || texturas.vazia);
    gl.uniform3fv(u.uFundo, fundo);
    gl.uniform1f(u.uTexto, A.texto + (B.texto - A.texto) * t);
    gl.uniform1f(u.uVeu, A.veu + (B.veu - A.veu) * t);
    gl.uniform3f(u.uPonteiro, mao.x, mao.y, lento() ? 0 : mao.forca);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (DOBRAS + 1) * 2, N);
    if (!pronta) { pronta = true; raiz.classList.add('cena-pronta'); }
  };

  // se a placa de vídeo for interrompida, a página vira uma versão comum, com todo o texto
  tela.addEventListener('webglcontextlost', () => {
    parada = true;
    for (const p of palcos) p.firstElementChild.removeAttribute('style');
    topo.classList.remove('claro', 'na-folha', 'no-inicio');
    passos.forEach(li => li.classList.remove('ativo'));
    raiz.classList.add('sem-cena');
  });
  addEventListener('resize', medir);
  addEventListener('load', medir);
  if (document.fonts) document.fonts.ready.then(medir);

  const hex = c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const aplicar = novos => {
    Object.assign(aj, novos);
    [CARBONO, TINTA] = CORES[aj.cor].map(cor);
    CASO = {};
    raiz.style.setProperty('--carbono', hex(CARBONO));
    raiz.style.setProperty('--tinta', hex(TINTA));
    for (const nome in FUNDOS) {
      const viva = cor(FUNDOS[nome]);
      CASO[nome] = aj.cases === 'suaves' ? mistura(viva, BRANCA, 0.55) : aj.cases === 'uma' ? mistura(BRANCA, CARBONO, 0.22) : viva;
      raiz.style.setProperty('--' + nome, hex(CASO[nome]));
    }
    raiz.style.setProperty('--letra', aj.letra + '%');
    raiz.style.setProperty('--peso', aj.peso);
    raiz.style.setProperty('--corpo', aj.letra < 90 ? 1.35 : aj.letra < 110 ? 1.12 : 1); // letra estreita pede corpo maior
    raiz.classList.toggle('alternado', aj.alternar);
    raiz.classList.toggle('calmo', aj.calmo);
    document.querySelector('meta[name="theme-color"]').content = hex(CARBONO);
    gl.uniform3fv(u.uImpresso, CARBONO);
    carregarFormas();
    medir();
  };
  aplicar({});
  requestAnimationFrame(quadro);

})();
