// Original landscape plates. Pre-render once to keep all artwork local and lightweight.
import sharp from "sharp";
let seed = 157;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const path = (d, c, extra = "") =>
  '<path d="' + d + '" fill="' + c + '" ' + extra + "/>";
const rect = (x, y, w, h, c) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" fill="' +
  c +
  '"/>';
const circle = (x, y, r, c) =>
  '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>';
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const move = (x, y, s, inner) =>
  '<g transform="translate(' +
  x +
  " " +
  y +
  ") scale(" +
  s +
  ')">' +
  inner +
  "</g>";
const grad = (name, a, b, h = false) =>
  '<linearGradient id="' +
  name +
  '" x2="' +
  (h ? 1 : 0) +
  '" y2="' +
  (h ? 0 : 1) +
  '"><stop stop-color="' +
  a +
  '"/><stop offset="1" stop-color="' +
  b +
  '"/></linearGradient>';
function hills(points, color, rough = 4) {
  let line = "M" + points[0].join(" ");
  function segment([x, y], [a, b], r) {
    if (a - x < 2) {
      line += "L" + a + " " + b;
      return;
    }
    const mid = [(x + a) / 2, (y + b) / 2 + (rnd() - 0.5) * r];
    segment([x, y], mid, r * 0.66);
    segment(mid, [a, b], r * 0.66);
  }
  points.slice(1).forEach((p, i) => segment(points[i], p, rough));
  return path(line + " V500 H0Z", color);
}
function pine(x, y, h, c) {
  let d = "M0 -100";
  for (let i = 0; i < 17; i++)
    d +=
      " L" +
      (4 + i * 0.97 + rnd() * 3) +
      " " +
      (-92 + i * 5.1) +
      " l-" +
      (2 + i * 0.55) +
      " -" +
      (2 + rnd() * 4);
  d += "L0 -8";
  for (let i = 16; i >= 0; i--)
    d +=
      " L-" +
      (4 + i * 0.97 + rnd() * 3) +
      " " +
      (-92 + i * 5.1) +
      " l" +
      (2 + i * 0.55) +
      " -" +
      (2 + rnd() * 4);
  return move(x, y, h / 100, rect(-1.5, -66, 3, 67, c) + path(d + "Z", c));
}
const woods = (a, b, fn, size, color) =>
  repeat(Math.floor((b - a) * 1.25), () => {
    const x = a + rnd() * (b - a);
    return pine(x, fn(x), size * (0.15 + rnd() ** 2), color);
  });
const birds = (x, y, c) =>
  repeat(6, (i) =>
    move(
      x + i * 14,
      y + (i < 3 ? -i * 6 : (i - 4) * 5) + rnd() * 8,
      0.35 + rnd() * 0.6,
      path("M-10 -5 Q-5 -5 0 0 Q4 -7 11 -6 Q3 -4 0 3 Q-4 -3 -10 -5", c),
    ),
  );
function train() {
  let s =
    rect(140, 275, 1160, 10, "#203735") + rect(140, 273, 1160, 3, "#b1a28c");
  for (let x = 140; x < 1350; x += 68) {
    s += move(
      x,
      283,
      1,
      path("M0 0h68v136h-6V41C62 0 6 0 6 41v95H0Z", "#384743") +
        path("M6 45C6 -2 62 -2 62 45C60 10 13 8 13 49V136H6Z", "#1b3232"),
    );
  }
  s +=
    repeat(180, (i) => rect(150 + i * 6, 268, 1, 6, "#2e3934")) +
    rect(140, 267, 1120, 1, "#2e3934");
  for (let i = 0; i < 5; i++)
    s += move(
      750 + i * 87,
      247,
      1,
      rect(0, 5, 85, 17, "#b63820") +
        rect(0, 4, 85, 2, "#fa7641") +
        rect(1, 1, 83, 3, "#525453") +
        rect(0, 17, 85, 2, "#ffe5b8") +
        rect(3, 22, 77, 4, "#1d3130") +
        repeat(
          8,
          (k) =>
            rect(4 + k * 10, 8, 8, 6, "#253433") +
            rect(4 + k * 10, 8, 2, 6, "#fdce8e"),
        ),
    );
  return (
    s +
    move(
      713,
      247,
      1,
      path("M0 20Q0 15 12 3H36V22H0Z", "#c53922") +
        path("M3 14L12 5H17V14Z", "#1a3336") +
        rect(21, 7, 11, 7, "#213334") +
        rect(1, 17, 35, 2, "#ffd295") +
        rect(6, 22, 30, 4, "#17302c"),
    )
  );
}
function skyline(c) {
  return repeat(54, (i) => {
    let h = rnd() * 135 + 32;
    return move(
      420 + i * 17,
      356 - h,
      1,
      rect(0, 0, 18, 200, c) +
        rect(0, 0, 5, 200, "#ffffff27") +
        repeat(18, (j) => rect(7, j * 8 + 4, 8, 3, "#ffeec482")),
    );
  });
}
function village() {
  return repeat(22, (i) => {
    const x = 720 + rnd() * 470;
    return move(
      x,
      255 + rnd() * 85,
      0.5 + rnd(),
      rect(0, 0, 35, 25, "#f8eccb") +
        rect(20, 0, 15, 25, "#d6a480") +
        path("M-3 0L10 -12H28L38 0H17L10 -9L2 0Z", "#9b4532") +
        rect(7, 7, 5, 9, "#223e3c") +
        rect(26, 7, 5, 7, "#5a504b"),
    );
  });
}
function boat(x, y, s) {
  return move(
    x,
    y,
    s,
    path("M-29 0H28L18 8H-21Z", "#38393a") +
      rect(0, -70, 1.6, 71, "#453d34") +
      path("M-2 -68L-2 -5H-28Z", "#fff8de") +
      path("M4 -55L23 -6H4Z", "#f8d19c"),
  );
}
function render(p, n) {
  const [sky, fog, far, mid, near, dark, sun] = p;
  let a =
    grad("sky", sky, fog) +
    grad("far", far, fog) +
    grad("mid", mid, near) +
    rect(0, 0, 1280, 410, "url(#sky)") +
    circle(n === 0 ? 834 : 934, 112, 53, sun);
  a += repeat(40, () => {
    let x = rnd() * 1250,
      y = 35 + rnd() * 150;
    return path("M" + x + " " + y + "q65 -6 109 0q-76 4 -109 0", "#fffbe72b");
  });
  a += hills(
    [
      [0, 185],
      [460, 189],
      [604, 120],
      [665, 139],
      [785, 92],
      [884, 165],
      [994, 94],
      [1150, 125],
      [1280, 57],
    ],
    "url(#far)",
    25,
  );
  a += hills(
    [
      [0, 306],
      [480, 136],
      [675, 222],
      [746, 169],
      [808, 183],
      [948, 117],
      [1034, 57],
      [1096, 95],
      [1180, 43],
      [1280, 126],
    ],
    mid,
    19,
  );
  a += path(
    "M942 122L1034 57L1096 95L1061 83L1034 66L1036 78L1022 75L998 102L1003 84Z M1102 92L1180 43L1260 110L1197 69L1201 83L1175 56L1160 80L1164 67Z",
    "#fff9e592",
  );
  a += hills(
    [
      [0, 190],
      [320, 150],
      [500, 210],
      [602, 176],
      [734, 216],
      [823, 229],
      [920, 189],
      [1028, 161],
      [1122, 180],
      [1280, 86],
    ],
    "url(#mid)",
    18,
  );
  if (n % 4 === 1) a += skyline(near);
  a += hills(
    [
      [0, 230],
      [430, 157],
      [590, 220],
      [659, 222],
      [806, 281],
      [908, 253],
      [1010, 228],
      [1140, 206],
      [1280, 135],
    ],
    near,
    14,
  );
  a +=
    woods(460, 820, (x) => 173 + (x - 460) * 0.33, 20, near) +
    woods(835, 1280, (x) => 281 - (x - 835) * 0.28, 22, near);
  a +=
    rect(0, 276, 1280, 130, mid) +
    repeat(240, () =>
      rect(
        400 + rnd() * 880,
        278 + rnd() * 115,
        rnd() * 84,
        0.5 + rnd() * 1.4,
        "#fff7d65c",
      ),
    );
  if (n % 4 === 0) a += train();
  if (n % 4 === 2) a += village();
  if (n % 4 === 3) a += boat(943, 335, 1.55) + boat(799, 313, 0.68);
  a += hills(
    [
      [0, 273],
      [424, 198],
      [598, 272],
      [691, 329],
      [781, 361],
      [877, 406],
      [977, 398],
      [1128, 320],
      [1280, 238],
    ],
    dark,
    18,
  );
  a +=
    woods(475, 804, (x) => 238 + (x - 475) * 0.46, 57, dark) +
    woods(1037, 1280, (x) => 399 - (x - 1037) * 0.57, 58, dark);
  a +=
    pine(1178, 351, 143, dark) +
    pine(1213, 332, 203, dark) +
    pine(1240, 326, 145, dark) +
    pine(672, 352, 97, dark) +
    birds(685, 82, dark);
  return a;
}
const palettes = [
  ["#a9cbd0", "#fff1ce", "#8eaeb2", "#739a9f", "#3c6966", "#163f39", "#fff5d7"],
  ["#e0b9b5", "#ffebbc", "#cf9e91", "#b47e70", "#905f50", "#443737", "#ffeccc"],
  ["#acc6df", "#ffdcc6", "#a9a3c2", "#85819f", "#505e7d", "#2b3548", "#fff5db"],
  ["#8dbecc", "#fae2c3", "#aac0bc", "#80afb5", "#487c87", "#243e49", "#fff5de"],
  ["#f0c88f", "#fbe5ab", "#d6ad81", "#c99664", "#975932", "#443531", "#fff5bf"],
  ["#b0c5c2", "#fff7d4", "#8eada0", "#689284", "#426459", "#203936", "#fff6cc"],
  ["#ebcec1", "#fcebc3", "#d4b09a", "#b28970", "#936553", "#563f39", "#ffefda"],
  ["#abaec8", "#fdd0b2", "#b796a4", "#886882", "#584e67", "#352c44", "#ffe0ba"],
  ["#adb6cf", "#f0eccf", "#9eabb1", "#7d8992", "#515a70", "#243540", "#fff2ca"],
  ["#ebcb9e", "#fff3d5", "#d8b386", "#bf9968", "#796854", "#413528", "#fff8dc"],
];
for (let i = 0; i < 3; i++) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="800" viewBox="0 0 1280 400">' +
    render(palettes[i], i) +
    "</svg>";
  const { data, info } = await sharp(Buffer.from(svg))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let j = 0; j < data.length; j += 3) {
    const v = (rnd() + rnd() + rnd() - 1.5) * 17;
    for (let k = 0; k < 3; k++)
      data[j + k] = Math.max(0, Math.min(255, data[j + k] + v));
  }
  const img = sharp(data, { raw: info });
  if (i > 2)
    img.extract({ left: 1000, top: 0, width: 1560, height: 800 }).resize(920);
  await img.webp({ quality: 89 }).toFile("public/art/" + i + ".webp");
}
function tower(x, y, w, height, c, d, wins) {
  return move(
    x,
    y,
    1,
    rect(0, 0, w, height, c) +
      rect(0, 0, w * 0.3, height, d) +
      repeat(Math.floor(w / 12), (j) =>
        repeat(Math.floor(height / 16), (k) =>
          rect(4 + j * 12, k * 16 + 5, 6, 10, wins),
        ),
      ),
  );
}
function city() {
  return (
    rect(0, 0, 720, 330, "url(#peach)") +
    circle(510, 120, 74, "#fff1c3") +
    birds(500, 58, "#633d34") +
    repeat(28, (i) =>
      tower(i * 28, 175 + rnd() * 97, 40, 170, "#cd9a81", "#dfad8f", "#e0af91"),
    ) +
    tower(60, 133, 93, 246, "#e9bf93", "#a65f49", "#ac7662") +
    tower(576, 158, 122, 205, "#f0c6a0", "#b76c51", "#a9614d") +
    tower(417, 155, 84, 200, "#955444", "#c98461", "#d0916b") +
    move(
      145,
      48,
      1,
      rect(9, 167, 330, 110, "#854432") +
        rect(14, 134, 312, 32, "#cc8e62") +
        rect(30, 113, 286, 30, "#fce1ac") +
        repeat(7, (i) =>
          move(
            i * 45 + 28,
            152,
            1,
            rect(0, 0, 23, 160, "#ebba85") +
              rect(0, 0, 10, 160, "#ffe2b2") +
              rect(-5, 1, 33, 14, "#d49b6a") +
              rect(-7, 0, 37, 6, "#ffdfa1"),
          ),
        ) +
        path("M-3 132L175 40L351 132V145H-3Z", "#ffe0a5") +
        path("M11 129L175 50L333 129Z", "#94523f") +
        path("M31 128L175 60L313 128Z", "#dc9869") +
        rect(-4, 141, 357, 8, "#ae6145") +
        circle(173, 102, 18, "#f4c68c") +
        circle(173, 102, 12, "#9a593b"),
    ) +
    repeat(36, (i) =>
      circle(
        i < 18 ? rnd() * 151 : 530 + rnd() * 192,
        282 + rnd() * 95,
        28 + rnd() * 55,
        i % 2 ? "#583e36" : "#79513e",
      ),
    )
  );
}
function farm() {
  return (
    rect(0, 0, 720, 330, "url(#blue)") +
    circle(242, 91, 57, "#ffedbd") +
    birds(106, 89, "#365053") +
    hills(
      [
        [0, 117],
        [173, 175],
        [293, 142],
        [505, 184],
        [720, 123],
      ],
      "#7d9b81",
      18,
    ) +
    hills(
      [
        [0, 183],
        [210, 138],
        [435, 228],
        [720, 162],
      ],
      "#516f56",
      11,
    ) +
    path("M0 183 Q280 173 720 260 V400H0Z", "#d4ae50") +
    repeat(20, (i) =>
      move(i * 21, 196 + i, 1, path("M0 0l5 -37 7 39Z", "#405f4a")),
    ) +
    move(
      313,
      75,
      1,
      rect(112, 23, 43, 149, "#f7e5b5") +
        rect(135, 22, 20, 163, "#b5a289") +
        path("M109 25Q133 -13 158 25Z", "#63645c") +
        rect(0, 81, 177, 102, "#a63b24") +
        rect(0, 87, 77, 96, "#de6336") +
        path("M0 90L38 40L82 90Z", "#e57445") +
        path("M-6 90L38 34H138L185 92H78L38 43L0 90Z", "#404e44") +
        rect(19, 115, 40, 60, "#fcde92") +
        rect(22, 119, 33, 56, "#69392a") +
        rect(32, 77, 13, 15, "#f6eab8") +
        repeat(
          3,
          (i) =>
            rect(91 + i * 29, 108, 16, 20, "#eab379") +
            rect(93 + i * 29, 110, 12, 16, "#442e24"),
        ),
    ) +
    path("M0 305 Q243 245 720 186V400H0Z", "#edcc70") +
    path("M0 366Q310 235 720 226V400H0Z", "#8b953d") +
    repeat(10, (i) =>
      path(
        "M" +
          (i * 100 - 100) +
          " 350Q470 245 705 229Q495 250 " +
          (i * 100 - 60) +
          " 350",
        "#d8aa46",
      ),
    ) +
    repeat(50, (i) =>
      move(
        rnd() * 720,
        350,
        1,
        path("M0 0q-3 -62 3 -" + (rnd() * 43 + 20) + "L6 0Z", "#68662b"),
      ),
    )
  );
}
function cafe() {
  return (
    rect(0, 0, 720, 330, "url(#lilac)") +
    circle(148, 84, 61, "#ffeacc") +
    birds(163, 47, "#46343d") +
    repeat(20, (i) =>
      tower(i * 40, 128 + rnd() * 86, 48, 220, "#a299aa", "#b6acb4", "#e2c7ae"),
    ) +
    rect(228, 40, 398, 300, "#5f3840") +
    rect(224, 55, 400, 91, "#b66445") +
    repeat(
      7,
      (i) =>
        rect(237 + i * 55, 63, 45, 78, "#f5b376") +
        rect(256 + i * 55, 65, 4, 80, "#95554b"),
    ) +
    path("M178 52L234 -10H618L677 54Z", "#3b3846") +
    path("M163 190L222 126H636L683 188Z", "#333543") +
    repeat(34, (i) =>
      path(
        "M" + (220 + i * 12.3) + " 128l" + (-53 + 3 * i) + " 58h4Z",
        "#74616b",
      ),
    ) +
    rect(162, 185, 523, 10, "#292939") +
    rect(232, 198, 377, 141, "#f9c67e") +
    repeat(22, (i) => rect(230 + i * 18, 200, 5, 150, "#6d403a")) +
    repeat(
      6,
      (i) =>
        rect(264 + i * 52, 199, 49, 61, "#a0392d") +
        circle(288 + i * 52, 233, 6, "#f5e5be"),
    ) +
    repeat(2, (i) =>
      move(
        209 + i * 421,
        192,
        1,
        rect(-3, 0, 6, 85, "#312736") +
          rect(-11, 19, 22, 66, "#312736") +
          circle(0, 52, 28, "#e74e31") +
          circle(-6, 49, 19, "#ff9a45") +
          repeat(6, (j) => rect(-21, 35 + j * 7, 42, 1, "#b13825")),
      ),
    ) +
    path(
      "M0 330L45 209L39 101L61 177L91 91L136 60L104 102L70 222L63 330Z",
      "#342938",
    ) +
    repeat(132, (i) =>
      circle(
        rnd() * 198,
        32 + rnd() * 112 - 44,
        rnd() * 29 + 7,
        ["#df8993", "#f7b5ad", "#bd7286"][i % 3],
      ),
    ) +
    repeat(34, (i) => circle(rnd() * 720, rnd() * 329, rnd() * 3.2, "#ffd2bb"))
  );
}
for (let i = 0; i < 10; i++) {
  let art =
    [farm, city, cafe][i]?.() ?? move(-615, -35, 1.12, render(palettes[i], i));
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="660" viewBox="0 0 720 330">' +
    grad("peach", "#e4a58a", "#fff0c3") +
    grad("blue", "#86b4b4", "#fbe8ba") +
    grad("lilac", "#a09ebd", "#ffd4be") +
    art +
    "</svg>";
  const { data, info } = await sharp(Buffer.from(svg))
    .resize(960)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let j = 0; j < data.length; j += 3) {
    const v = (rnd() + rnd() + rnd() - 1.5) * 24;
    for (let k = 0; k < 3; k++)
      data[j + k] = Math.max(0, Math.min(255, data[j + k] + v));
  }
  await sharp(data, { raw: info })
    .webp({ quality: 88 })
    .toFile("public/art/card-" + i + ".webp");
}
