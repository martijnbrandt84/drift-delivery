// Logo's van de bedrijven (gekozen in de logoronde; gemaakt als SVG in de stijl van het spel).
// full = met de naam in het logo; mark = alleen het beeld, voor een bord met de naam ernaast (logoSignTexture).
// Dit bestand is gegenereerd uit de logopitch; pas een logo daar aan en exporteer opnieuw.
import { fitLines, fitSize, signCanvas, signTexture } from './sign-text.js';

export const LOGOS = {
  // North Beach Motel (L2): schuin paneel als het bord, met een ster
  "motel": {
    "full": "<polygon points=\"10,140 190,156 172,52 18,66\" fill=\"#3a6ea5\" class=\"i\"/><polygon points=\"172,22 178.8,36.6 194.8,38.4 182.9,49.4 186.1,65.2 172,57.3 157.9,65.2 161.1,49.4 149.2,38.4 165.2,36.6\" fill=\"#f2c14e\" class=\"i\"/><text x=\"96\" y=\"100\" font-size=\"22\" fill=\"#f7ead9\" stroke=\"#2a1810\" stroke-width=\"3.6\" paint-order=\"stroke\" text-anchor=\"middle\" textLength=\"150\" lengthAdjust=\"spacingAndGlyphs\">NORTH BEACH</text><text x=\"98\" y=\"134\" font-size=\"34\" fill=\"#f2c14e\" stroke=\"#2a1810\" stroke-width=\"4.6\" paint-order=\"stroke\" text-anchor=\"middle\" textLength=\"124\" lengthAdjust=\"spacingAndGlyphs\">MOTEL</text>",
    "mark": "<polygon points=\"10,140 190,156 172,52 18,66\" fill=\"#3a6ea5\" class=\"i\"/><polygon points=\"172,22 178.8,36.6 194.8,38.4 182.9,49.4 186.1,65.2 172,57.3 157.9,65.2 161.1,49.4 149.2,38.4 165.2,36.6\" fill=\"#f2c14e\" class=\"i\"/><text x=\"96\" y=\"100\" font-size=\"22\" fill=\"#f7ead9\" stroke=\"#2a1810\" stroke-width=\"3.6\" paint-order=\"stroke\" text-anchor=\"middle\" textLength=\"150\" lengthAdjust=\"spacingAndGlyphs\">NORTH BEACH</text><text x=\"98\" y=\"134\" font-size=\"34\" fill=\"#f2c14e\" stroke=\"#2a1810\" stroke-width=\"4.6\" paint-order=\"stroke\" text-anchor=\"middle\" textLength=\"124\" lengthAdjust=\"spacingAndGlyphs\">MOTEL</text>",
    "markBox": [
      4.0,
      4.0,
      192,
      192
    ],
    "fullBox": [
      4.0,
      4.0,
      192,
      192
    ]
  },
  "burger": {
    "full": "<circle cx=\"100\" cy=\"100\" r=\"88\" fill=\"#d62839\" class=\"i\"/> <g transform=\"translate(100 84) scale(0.95)\"><path d=\"M-44 -4 Q-44 -44 0 -44 Q44 -44 44 -4Z\" fill=\"#e0a04a\" class=\"i\"/><ellipse cx=\"-20\" cy=\"-26\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><ellipse cx=\"0\" cy=\"-34\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><ellipse cx=\"20\" cy=\"-26\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><ellipse cx=\"-6\" cy=\"-16\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><ellipse cx=\"14\" cy=\"-14\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><path d=\"M-48 -4 Q-36 6 -24 -2 Q-12 6 0 -2 Q12 6 24 -2 Q36 6 48 -4 V4 H-48Z\" fill=\"#7fd14f\" class=\"i\"/><rect x=\"-46\" y=\"3\" width=\"92\" height=\"9\" rx=\"4.5\" fill=\"#ff4f3a\" class=\"i\"/><rect x=\"-46\" y=\"11\" width=\"92\" height=\"16\" rx=\"8\" fill=\"#5a3220\" class=\"i\"/><path d=\"M-44 29 H44 Q44 45 28 45 H-28 Q-44 45 -44 29Z\" fill=\"#e0a04a\" class=\"i\"/></g> <text x=\"100\" y=\"160\" font-size=\"26\" fill=\"#f7ead9\" stroke=\"#2a1810\" stroke-width=\"4.2\" paint-order=\"stroke\" text-anchor=\"middle\">BURGER</text>",
    "mark": "<circle cx=\"100\" cy=\"100\" r=\"88\" fill=\"#d62839\" class=\"i\"/><g transform=\"translate(100 100) scale(1.0)\"><path d=\"M-44 -4 Q-44 -44 0 -44 Q44 -44 44 -4Z\" fill=\"#e0a04a\" class=\"i\"/><ellipse cx=\"-20\" cy=\"-26\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><ellipse cx=\"0\" cy=\"-34\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><ellipse cx=\"20\" cy=\"-26\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><ellipse cx=\"-6\" cy=\"-16\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><ellipse cx=\"14\" cy=\"-14\" rx=\"3.5\" ry=\"2\" fill=\"#f7ead9\"/><path d=\"M-48 -4 Q-36 6 -24 -2 Q-12 6 0 -2 Q12 6 24 -2 Q36 6 48 -4 V4 H-48Z\" fill=\"#7fd14f\" class=\"i\"/><rect x=\"-46\" y=\"3\" width=\"92\" height=\"9\" rx=\"4.5\" fill=\"#ff4f3a\" class=\"i\"/><rect x=\"-46\" y=\"11\" width=\"92\" height=\"16\" rx=\"8\" fill=\"#5a3220\" class=\"i\"/><path d=\"M-44 29 H44 Q44 45 28 45 H-28 Q-44 45 -44 29Z\" fill=\"#e0a04a\" class=\"i\"/></g>",
    "markBox": [
      8.0,
      8.0,
      184,
      184
    ],
    "fullBox": [
      8.0,
      8.0,
      184,
      184
    ]
  },
  "coffee": {
    "full": "<path d=\"M136 74 Q166 74 166 98 Q166 124 134 124\" fill=\"none\" stroke=\"#2a1810\" stroke-width=\"16\" stroke-linecap=\"round\"/> <path d=\"M136 74 Q166 74 166 98 Q166 124 134 124\" fill=\"none\" stroke=\"#f7ead9\" stroke-width=\"7\" stroke-linecap=\"round\"/> <path d=\"M34 50 H146 L138 146 Q136 156 124 156 H56 Q44 156 42 146Z\" fill=\"#f7ead9\" class=\"i\"/> <path d=\"M90 66 L109.76 93.72 H100.4 L116.0 132 H64.0 L79.6 93.72 H70.24Z\" fill=\"#2f6b45\" class=\"i\"/> <text x=\"100\" y=\"190\" font-size=\"24\" fill=\"#1f6b45\" text-anchor=\"middle\">PINE COFFEE</text>",
    "mark": "<path d=\"M136 74 Q166 74 166 98 Q166 124 134 124\" fill=\"none\" stroke=\"#2a1810\" stroke-width=\"16\" stroke-linecap=\"round\"/> <path d=\"M136 74 Q166 74 166 98 Q166 124 134 124\" fill=\"none\" stroke=\"#f7ead9\" stroke-width=\"7\" stroke-linecap=\"round\"/> <path d=\"M34 50 H146 L138 146 Q136 156 124 156 H56 Q44 156 42 146Z\" fill=\"#f7ead9\" class=\"i\"/> <path d=\"M90 66 L109.76 93.72 H100.4 L116.0 132 H64.0 L79.6 93.72 H70.24Z\" fill=\"#2f6b45\" class=\"i\"/> ",
    "markBox": [
      30.0,
      33.0,
      140,
      140
    ],
    "fullBox": [
      21.0,
      44.5,
      157,
      157
    ]
  },
  "mall": {
    "full": "<path d=\"M72 62 V50 A28 28 0 0 1 128 50 V62\" fill=\"none\" class=\"i\"/> <path d=\"M44 62 H156 L166 184 H34Z\" fill=\"#c9643b\" class=\"i\"/> <path d=\"M100 76 L126.6 103.72 H114.0 L135.0 142 H65.0 L86.0 103.72 H73.4Z\" fill=\"#f7ead9\" class=\"i\"/> <text x=\"100\" y=\"172\" font-size=\"30\" fill=\"#f7ead9\" stroke=\"#2a1810\" stroke-width=\"4.8\" paint-order=\"stroke\" text-anchor=\"middle\">MALL</text>",
    "mark": "<path d=\"M72 62 V50 A28 28 0 0 1 128 50 V62\" fill=\"none\" class=\"i\"/> <path d=\"M44 62 H156 L166 184 H34Z\" fill=\"#c9643b\" class=\"i\"/> <path d=\"M100 76 L126.6 103.72 H114.0 L135.0 142 H65.0 L86.0 103.72 H73.4Z\" fill=\"#f7ead9\" class=\"i\"/> ",
    "markBox": [
      15.0,
      18.0,
      170,
      170
    ],
    "fullBox": [
      15.0,
      18.0,
      170,
      170
    ]
  },
  "timber": {
    "full": "<polygon points=\"166.0,90.0 180.1,107.6 161.0,115.3 161.0,115.3 167.3,136.9 146.7,136.7 146.7,136.7 144.2,159.1 125.3,151.0 125.3,151.0 114.4,170.7 100.0,156.0 100.0,156.0 82.4,170.1 74.7,151.0 74.7,151.0 53.1,157.3 53.3,136.7 53.3,136.7 30.9,134.2 39.0,115.3 39.0,115.3 19.3,104.4 34.0,90.0 34.0,90.0 19.9,72.4 39.0,64.7 39.0,64.7 32.7,43.1 53.3,43.3 53.3,43.3 55.8,20.9 74.7,29.0 74.7,29.0 85.6,9.3 100.0,24.0 100.0,24.0 117.6,9.9 125.3,29.0 125.3,29.0 146.9,22.7 146.7,43.3 146.7,43.3 169.1,45.8 161.0,64.7 161.0,64.7 180.7,75.6 166.0,90.0\" fill=\"#cfd8dc\" class=\"i\"/> <circle cx=\"100\" cy=\"90\" r=\"46\" fill=\"#8a5a32\" class=\"i\"/> <path d=\"M100 58 L118.24000000000001 80.68 H109.6 L124.0 112 H76.0 L90.4 80.68 H81.75999999999999Z\" fill=\"#2f6b45\" class=\"i\"/> <text x=\"100\" y=\"196\" font-size=\"28\" fill=\"#8a5a32\" text-anchor=\"middle\">TIMBER</text>",
    "mark": "<polygon points=\"166.0,90.0 180.1,107.6 161.0,115.3 161.0,115.3 167.3,136.9 146.7,136.7 146.7,136.7 144.2,159.1 125.3,151.0 125.3,151.0 114.4,170.7 100.0,156.0 100.0,156.0 82.4,170.1 74.7,151.0 74.7,151.0 53.1,157.3 53.3,136.7 53.3,136.7 30.9,134.2 39.0,115.3 39.0,115.3 19.3,104.4 34.0,90.0 34.0,90.0 19.9,72.4 39.0,64.7 39.0,64.7 32.7,43.1 53.3,43.3 53.3,43.3 55.8,20.9 74.7,29.0 74.7,29.0 85.6,9.3 100.0,24.0 100.0,24.0 117.6,9.9 125.3,29.0 125.3,29.0 146.9,22.7 146.7,43.3 146.7,43.3 169.1,45.8 161.0,64.7 161.0,64.7 180.7,75.6 166.0,90.0\" fill=\"#cfd8dc\" class=\"i\"/> <circle cx=\"100\" cy=\"90\" r=\"46\" fill=\"#8a5a32\" class=\"i\"/> <path d=\"M100 58 L118.24000000000001 80.68 H109.6 L124.0 112 H76.0 L90.4 80.68 H81.75999999999999Z\" fill=\"#2f6b45\" class=\"i\"/> ",
    "markBox": [
      15.3,
      5.3,
      169.4,
      169.4
    ],
    "fullBox": [
      -1.5,
      5.0,
      202,
      202
    ]
  },
  "air": {
    "full": "<path d=\"M78 92 Q40 70 10 76 Q30 86 40 92 Q24 96 16 104 Q48 104 78 112Z\" fill=\"#f4b41a\" class=\"i\"/> <path d=\"M122 92 Q160 70 190 76 Q170 86 160 92 Q176 96 184 104 Q152 104 122 112Z\" fill=\"#f4b41a\" class=\"i\"/> <circle cx=\"100\" cy=\"100\" r=\"28\" fill=\"#d62839\" class=\"i\"/> <path d=\"M100 80 L111.4 94.28 H106.0 L115.0 114 H85.0 L94.0 94.28 H88.6Z\" fill=\"#f7ead9\" class=\"i\"/> <text x=\"100\" y=\"172\" font-size=\"34\" fill=\"#d62839\" text-anchor=\"middle\">AIR</text>",
    "mark": "<path d=\"M78 92 Q40 70 10 76 Q30 86 40 92 Q24 96 16 104 Q48 104 78 112Z\" fill=\"#f4b41a\" class=\"i\"/> <path d=\"M122 92 Q160 70 190 76 Q170 86 160 92 Q176 96 184 104 Q152 104 122 112Z\" fill=\"#f4b41a\" class=\"i\"/> <circle cx=\"100\" cy=\"100\" r=\"28\" fill=\"#d62839\" class=\"i\"/> <path d=\"M100 80 L111.4 94.28 H106.0 L115.0 114 H85.0 L94.0 94.28 H88.6Z\" fill=\"#f7ead9\" class=\"i\"/> ",
    "markBox": [
      6.0,
      6.0,
      188,
      188
    ],
    "fullBox": [
      6.0,
      32.5,
      188,
      188
    ]
  },
  "icecream": {
    "full": "<defs><clipPath id=\"pw1\"><path d=\"M70 108 L100.0 168 L130 108Z\"/></clipPath></defs><path d=\"M70 108 L100.0 168 L130 108Z\" fill=\"#e7b066\"/><g clip-path=\"url(#pw1)\"><path d=\"M0 104 l70 70 M70 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M14 104 l70 70 M84 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M28 104 l70 70 M98 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M42 104 l70 70 M112 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M56 104 l70 70 M126 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M70 104 l70 70 M140 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M84 104 l70 70 M154 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M98 104 l70 70 M168 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M112 104 l70 70 M182 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M126 104 l70 70 M196 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/></g><path d=\"M70 108 L100.0 168 L130 108Z\" fill=\"none\" class=\"i\"/> <path d=\"M100 20 L134 66 H120 L146 108 H54 L80 66 H66Z\" fill=\"#9fdcae\" class=\"i\"/> <circle cx=\"88\" cy=\"80\" r=\"5\" fill=\"#f07197\"/><circle cx=\"112\" cy=\"94\" r=\"5\" fill=\"#f07197\"/><circle cx=\"104\" cy=\"56\" r=\"5\" fill=\"#f07197\"/> <text x=\"100\" y=\"194\" font-size=\"26\" fill=\"#f07197\" text-anchor=\"middle\">PINEY&#x27;S</text>",
    "mark": "<defs><clipPath id=\"pw1\"><path d=\"M70 108 L100.0 168 L130 108Z\"/></clipPath></defs><path d=\"M70 108 L100.0 168 L130 108Z\" fill=\"#e7b066\"/><g clip-path=\"url(#pw1)\"><path d=\"M0 104 l70 70 M70 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M14 104 l70 70 M84 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M28 104 l70 70 M98 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M42 104 l70 70 M112 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M56 104 l70 70 M126 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M70 104 l70 70 M140 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M84 104 l70 70 M154 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M98 104 l70 70 M168 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M112 104 l70 70 M182 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/><path d=\"M126 104 l70 70 M196 104 l-70 70\" stroke=\"#b07a45\" stroke-width=\"4\"/></g><path d=\"M70 108 L100.0 168 L130 108Z\" fill=\"none\" class=\"i\"/> <path d=\"M100 20 L134 66 H120 L146 108 H54 L80 66 H66Z\" fill=\"#9fdcae\" class=\"i\"/> <circle cx=\"88\" cy=\"80\" r=\"5\" fill=\"#f07197\"/><circle cx=\"112\" cy=\"94\" r=\"5\" fill=\"#f07197\"/><circle cx=\"104\" cy=\"56\" r=\"5\" fill=\"#f07197\"/> ",
    "markBox": [
      20.0,
      14.0,
      160,
      160
    ],
    "fullBox": [
      4.5,
      14.0,
      191,
      191
    ]
  },
  "lodge": {
    "full": "<circle cx=\"100\" cy=\"100\" r=\"88\" fill=\"#f4a259\" class=\"i\"/><circle cx=\"62\" cy=\"76\" r=\"20\" fill=\"#ffd23f\"/><path d=\"M46 90 L55.88 111.84 H51.2 L59.0 142 H33.0 L40.8 111.84 H36.12Z\" fill=\"#2f6b45\" class=\"i\"/><path d=\"M162 88 L171.12 110.68 H166.8 L174.0 142 H150.0 L157.2 110.68 H152.88Z\" fill=\"#2f6b45\" class=\"i\"/><path d=\"M25 146 Q100 132 175 146 A88 88 0 0 1 25 146Z\" fill=\"#3f7a4a\" class=\"i\"/><path d=\"M70 108 V146\" stroke=\"#2a1810\" stroke-width=\"12\" stroke-linecap=\"round\"/><path d=\"M70 108 V146\" stroke=\"#8b7a64\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M84 108 V148\" stroke=\"#2a1810\" stroke-width=\"12\" stroke-linecap=\"round\"/><path d=\"M84 108 V148\" stroke=\"#8b7a64\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M116 108 V148\" stroke=\"#2a1810\" stroke-width=\"12\" stroke-linecap=\"round\"/><path d=\"M116 108 V148\" stroke=\"#8b7a64\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M128 108 V146\" stroke=\"#2a1810\" stroke-width=\"12\" stroke-linecap=\"round\"/><path d=\"M128 108 V146\" stroke=\"#8b7a64\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M64 104 Q60 92 70 86 Q76 82 86 82 L100 78 Q110 66 124 70 Q136 74 136 88 L134 104 Q130 116 116 116 H76 Q66 114 64 104Z\" fill=\"#4a2e1c\" class=\"i\"/><path d=\"M66 92 Q60 94 60 100\" fill=\"none\" stroke=\"#2a1810\" stroke-width=\"5\" stroke-linecap=\"round\"/><path d=\"M126 72 L144 78 Q158 82 166 96 Q174 108 168 117 Q162 123 153 119 L145 112 Q138 104 128 98Z\" fill=\"#4a2e1c\" class=\"i\"/><path d=\"M157 108 Q165 103 168 112 Q164 120 156 116Z\" fill=\"#6b4a32\"/><path d=\"M137 104 Q140 116 134 120\" fill=\"none\" stroke=\"#2a1810\" stroke-width=\"9\" stroke-linecap=\"round\"/><path d=\"M137 104 Q140 116 134 120\" fill=\"none\" stroke=\"#4a2e1c\" stroke-width=\"4\" stroke-linecap=\"round\"/><path d=\"M140 80 Q134 70 138 64 Q146 70 146 80Z\" fill=\"#4a2e1c\" class=\"i\"/><path d=\"M142 82 Q128 72 114 68 L120 63 L111 56 L124 56 L119 45 L130 51 L132 40 L139 52 L144 44 L147 58 Q151 72 148 82Z\" fill=\"#e8c896\" class=\"i\"/><circle cx=\"150\" cy=\"91\" r=\"4.6\" fill=\"#fff\" stroke=\"#2a1810\" stroke-width=\"2.2\"/><circle cx=\"151.5\" cy=\"91.5\" r=\"2.3\" fill=\"#2a1810\"/>",
    "mark": "<circle cx=\"100\" cy=\"100\" r=\"88\" fill=\"#f4a259\" class=\"i\"/><circle cx=\"62\" cy=\"76\" r=\"20\" fill=\"#ffd23f\"/><path d=\"M46 90 L55.88 111.84 H51.2 L59.0 142 H33.0 L40.8 111.84 H36.12Z\" fill=\"#2f6b45\" class=\"i\"/><path d=\"M162 88 L171.12 110.68 H166.8 L174.0 142 H150.0 L157.2 110.68 H152.88Z\" fill=\"#2f6b45\" class=\"i\"/><path d=\"M25 146 Q100 132 175 146 A88 88 0 0 1 25 146Z\" fill=\"#3f7a4a\" class=\"i\"/><path d=\"M70 108 V146\" stroke=\"#2a1810\" stroke-width=\"12\" stroke-linecap=\"round\"/><path d=\"M70 108 V146\" stroke=\"#8b7a64\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M84 108 V148\" stroke=\"#2a1810\" stroke-width=\"12\" stroke-linecap=\"round\"/><path d=\"M84 108 V148\" stroke=\"#8b7a64\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M116 108 V148\" stroke=\"#2a1810\" stroke-width=\"12\" stroke-linecap=\"round\"/><path d=\"M116 108 V148\" stroke=\"#8b7a64\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M128 108 V146\" stroke=\"#2a1810\" stroke-width=\"12\" stroke-linecap=\"round\"/><path d=\"M128 108 V146\" stroke=\"#8b7a64\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M64 104 Q60 92 70 86 Q76 82 86 82 L100 78 Q110 66 124 70 Q136 74 136 88 L134 104 Q130 116 116 116 H76 Q66 114 64 104Z\" fill=\"#4a2e1c\" class=\"i\"/><path d=\"M66 92 Q60 94 60 100\" fill=\"none\" stroke=\"#2a1810\" stroke-width=\"5\" stroke-linecap=\"round\"/><path d=\"M126 72 L144 78 Q158 82 166 96 Q174 108 168 117 Q162 123 153 119 L145 112 Q138 104 128 98Z\" fill=\"#4a2e1c\" class=\"i\"/><path d=\"M157 108 Q165 103 168 112 Q164 120 156 116Z\" fill=\"#6b4a32\"/><path d=\"M137 104 Q140 116 134 120\" fill=\"none\" stroke=\"#2a1810\" stroke-width=\"9\" stroke-linecap=\"round\"/><path d=\"M137 104 Q140 116 134 120\" fill=\"none\" stroke=\"#4a2e1c\" stroke-width=\"4\" stroke-linecap=\"round\"/><path d=\"M140 80 Q134 70 138 64 Q146 70 146 80Z\" fill=\"#4a2e1c\" class=\"i\"/><path d=\"M142 82 Q128 72 114 68 L120 63 L111 56 L124 56 L119 45 L130 51 L132 40 L139 52 L144 44 L147 58 Q151 72 148 82Z\" fill=\"#e8c896\" class=\"i\"/><circle cx=\"150\" cy=\"91\" r=\"4.6\" fill=\"#fff\" stroke=\"#2a1810\" stroke-width=\"2.2\"/><circle cx=\"151.5\" cy=\"91.5\" r=\"2.3\" fill=\"#2a1810\"/>",
    "markBox": [
      8.0,
      8.0,
      184,
      184
    ],
    "fullBox": [
      8.0,
      8.0,
      184,
      184
    ]
  }
};

const SVG_STYLE = '<style>.i{stroke:#2a1810;stroke-width:5;stroke-linejoin:round;stroke-linecap:round}' +
  'text{font-family:system-ui,"Segoe UI",Arial,sans-serif;font-weight:900}</style>';

// Tekent een logo (asynchroon: een SVG wordt als plaatje geladen) en ververst daarna de textuur.
// Zonder browser (de headless tests) wordt het beeld overgeslagen; de tekst staat er dan wel.
function drawLogo(ctx, svg, x, y, size, tex, viewBox = '0 0 200 200') {
  if (typeof Image === 'undefined') return;
  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, x, y, size, size);
    tex.needsUpdate = true;
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}">${SVG_STYLE}${svg}</svg>`);
}

// Bord of opschrift met het logo links en de naam rechts, in de verhouding van het bord (worldW x worldH m).
// lines: de naam (een of meer regels); bg: achtergrond (null = doorzichtig, voor een opschrift op een voertuig);
// plate: kleur van een rondje achter het logo (als het logo dezelfde kleur heeft als het bord); role: zie fitText.
// Zonder lines: alleen het volledige logo, gecentreerd.
// fit: deel van het bord dat het volledige logo inneemt (0,7 voor een rond bord, zodat een vierkant logo erin past).
export function logoSignTexture(key, { lines = null, worldW, worldH, bg = null, fg = '#ffffff', plate = null, role = 'name', weight = 900, fit = 1, stack = false } = {}) {
  const logo = LOGOS[key];
  if (!logo) throw new Error(`geen logo voor ${key}`);
  const c = signCanvas(worldW, worldH, 1024);
  const W = c.width;
  const H = c.height;
  const ctx = c.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }
  const tex = signTexture(c, 4);
  if (!lines) {
    const size = Math.min(W, H) * fit;
    drawLogo(ctx, logo.full, (W - size) / 2, (H - size) / 2, size, tex, logo.fullBox.join(' '));
    return tex;
  }
  // stack: beeldmerk bovenaan, de regels eronder over de volle breedte (hoge borden zoals de zuil van de mall)
  if (stack) {
    const pad = Math.round(W * 0.05);
    const size = Math.min(W - pad * 2, H * 0.42);
    let markSize = size;
    if (plate) {
      ctx.fillStyle = plate;
      ctx.beginPath();
      ctx.arc(W / 2, pad + size / 2, size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2a1810';
      ctx.lineWidth = Math.max(2, size * 0.03);
      ctx.stroke();
      markSize = size * 0.68;
    }
    drawLogo(ctx, logo.mark, (W - markSize) / 2, pad + (size - markSize) / 2, markSize, tex, logo.markBox.join(' '));
    ctx.fillStyle = fg;
    const y0 = pad * 2 + size;
    const boxW = W - pad * 2;
    const boxH = H - y0 - pad;
    const lineH = boxH / lines.length;
    const px = Math.min(...lines.map((l) => fitSize(ctx, l, boxW, lineH, { weight })));
    fitLines(ctx, lines, pad, y0, boxW, boxH, null, { role, weight, maxPx: px });
    return tex;
  }
  const pad = Math.round(H * 0.06);
  const size = H - pad * 2;
  // beeldmerk gecentreerd in zijn vak (eigen uitsnede, markBox); op een rondje kleiner, zodat het erin past
  let markSize = size;
  if (plate) {
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.arc(pad + size / 2, H / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a1810';
    ctx.lineWidth = Math.max(2, size * 0.03);
    ctx.stroke();
    markSize = size * 0.68;
  }
  ctx.fillStyle = fg;
  const x0 = pad * 2 + size;
  // alle regels van de naam even groot (de breedste regel bepaalt de maat)
  const boxW = W - x0 - pad;
  const lineH = (H - pad * 2) / lines.length;
  const px = Math.min(...lines.map((l) => fitSize(ctx, l, boxW, lineH, { weight })));
  fitLines(ctx, lines, x0, pad, boxW, H - pad * 2, null, { role, weight, maxPx: px });
  drawLogo(ctx, logo.mark, pad + (size - markSize) / 2, pad + (size - markSize) / 2, markSize, tex, logo.markBox.join(' '));
  return tex;
}
