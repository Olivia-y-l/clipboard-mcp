import { mkdirSync, writeFileSync } from 'node:fs';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="560" viewBox="0 0 960 560" font-family="Segoe UI, PingFang SC, system-ui, sans-serif">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a0f14"/>
      <stop offset="1" stop-color="#0f1720"/>
    </linearGradient>
    <linearGradient id="card" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#141c26"/>
      <stop offset="1" stop-color="#111821"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#4cc9b0"/>
      <stop offset="1" stop-color="#6ea8ff"/>
    </linearGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="18" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <rect width="960" height="560" fill="url(#bg)"/>
  <g opacity="0.35">
    ${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 80}" y1="0" x2="${i * 80}" y2="560" stroke="#15202b" stroke-width="1"/>`).join('')}
    ${Array.from({ length: 7 }, (_, i) => `<line x1="0" y1="${i * 80}" x2="960" y2="${i * 80}" stroke="#15202b" stroke-width="1"/>`).join('')}
  </g>
  <circle cx="820" cy="70" r="140" fill="#4cc9b0" opacity="0.055" filter="url(#glow)"/>

  <g>
    <rect x="44" y="36" width="36" height="36" rx="10" fill="#14232a" stroke="#2c4a4a"/>
    <rect x="54" y="46" width="16" height="17" rx="3" fill="none" stroke="#4cc9b0" stroke-width="2"/>
    <path d="M58 46v-3a4 4 0 0 1 8 0v3" fill="none" stroke="#4cc9b0" stroke-width="2"/>
    <text x="96" y="63" fill="#e8eef6" font-size="26" font-weight="700" letter-spacing="0.5">clipboard-mcp</text>
    <text x="96" y="86" fill="#6d7c8e" font-size="13">a local clipboard for your AI agent · stdio · no network</text>
    <rect x="760" y="43" width="156" height="28" rx="14" fill="#10241f" stroke="#265045"/>
    <circle cx="778" cy="57" r="4" fill="#4cc9b0"/>
    <text x="790" y="61" fill="#7fd8c4" font-size="12">running locally</text>
  </g>

  <!-- OS clipboard -->
  <g>
    <rect x="44" y="128" width="246" height="268" rx="16" fill="url(#card)" stroke="#22303d"/>
    <text x="66" y="160" fill="#6d7c8e" font-size="11" letter-spacing="1.6">OS CLIPBOARD</text>
    <rect x="66" y="178" width="202" height="112" rx="10" fill="#0c1219" stroke="#1e2a36"/>
    <text x="80" y="202" fill="#4f6072" font-size="10" font-family="ui-monospace, Menlo, monospace">[error] TypeError: cannot</text>
    <text x="80" y="220" fill="#4f6072" font-size="10" font-family="ui-monospace, Menlo, monospace">read properties of undefined</text>
    <text x="80" y="238" fill="#4f6072" font-size="10" font-family="ui-monospace, Menlo, monospace">(reading 'token')</text>
    <text x="80" y="262" fill="#2e4256" font-size="10" font-family="ui-monospace, Menlo, monospace">— copied 2s ago</text>
    <text x="66" y="316" fill="#8ea0b4" font-size="12">Text you copy lands here.</text>
    <text x="66" y="336" fill="#5a6a7c" font-size="11">Errors, URLs, JSON, SQL, logs.</text>
    <rect x="66" y="356" width="96" height="24" rx="12" fill="#0f1a24" stroke="#263646"/>
    <text x="80" y="372" fill="#6d7c8e" font-size="10">plain text</text>
  </g>

  <!-- arrows -->
  <g stroke="url(#accent)" stroke-width="2" fill="none">
    <path d="M296 262h40"/>
    <path d="M330 256l8 6-8 6"/>
    <path d="M634 262h40"/>
    <path d="M668 256l8 6-8 6"/>
  </g>

  <!-- server -->
  <g>
    <rect x="342" y="128" width="288" height="268" rx="16" fill="url(#card)" stroke="#2a4a52"/>
    <text x="366" y="160" fill="#6d7c8e" font-size="11" letter-spacing="1.6">MCP SERVER</text>
    <text x="366" y="190" fill="#e8eef6" font-size="18" font-weight="600">clipboard-mcp</text>
    <text x="366" y="210" fill="#5a6a7c" font-size="11">five tools, one JSON history file</text>
    ${[
      ['read_clipboard', 'current text'],
      ['write_clipboard', 'set text'],
      ['clipboard_history', 'search earlier'],
      ['clear_clipboard_history', 'confirm: true'],
      ['clipboard_stats', 'diagnose'],
    ]
      .map(
        ([name, desc], i) => `
    <g>
      <rect x="366" y="${228 + i * 30}" width="240" height="24" rx="6" fill="#0c141c" stroke="#1e323c"/>
      <text x="376" y="${244 + i * 30}" fill="#7fd8c4" font-size="10.5" font-family="ui-monospace, Menlo, monospace">${name}</text>
      <text x="596" y="${244 + i * 30}" fill="#42546a" font-size="9.5" text-anchor="end">${desc}</text>
    </g>`,
      )
      .join('')}
  </g>

  <!-- agent -->
  <g>
    <rect x="674" y="128" width="242" height="268" rx="16" fill="url(#card)" stroke="#22303d"/>
    <text x="696" y="160" fill="#6d7c8e" font-size="11" letter-spacing="1.6">YOUR AGENT</text>
    <rect x="696" y="178" width="198" height="54" rx="10" fill="#101c26" stroke="#223542"/>
    <text x="708" y="200" fill="#a9bacd" font-size="11">“look at the error I</text>
    <text x="708" y="218" fill="#a9bacd" font-size="11">just copied”</text>
    <path d="M782 232v10" stroke="#2b4152" stroke-width="1.5"/>
    <rect x="696" y="250" width="198" height="46" rx="10" fill="#0f2420" stroke="#2b5a4f"/>
    <text x="708" y="270" fill="#7fd8c4" font-size="10" font-family="ui-monospace, Menlo, monospace">→ read_clipboard</text>
    <text x="708" y="286" fill="#547a70" font-size="10">returns the full text</text>
    <text x="696" y="330" fill="#5a6a7c" font-size="10">works with</text>
    <text x="696" y="350" fill="#8ea0b4" font-size="11">Claude Desktop · Cursor</text>
    <text x="696" y="368" fill="#8ea0b4" font-size="11">ZCode · any MCP client</text>
    <rect x="696" y="380" width="118" height="22" rx="11" fill="#0f1a24" stroke="#263646"/>
    <text x="708" y="395" fill="#6d7c8e" font-size="9.5">stdio transport</text>
  </g>

  <!-- footer -->
  <g>
    <rect x="44" y="420" width="872" height="96" rx="16" fill="#0c131a" stroke="#1b2835"/>
    <text x="66" y="450" fill="#4cc9b0" font-size="11" font-family="ui-monospace, Menlo, monospace">~/.clipboard-mcp/history.json</text>
    <text x="66" y="472" fill="#5a6a7c" font-size="11">500 entries · 20k chars each · mode 0600 · consecutive duplicates collapsed</text>
    <text x="66" y="496" fill="#3f4e60" font-size="11">History never leaves the machine. The model only sees it when a tool is called.</text>
    <rect x="762" y="440" width="132" height="26" rx="13" fill="#14232a" stroke="#2c4a4a"/>
    <text x="778" y="457" fill="#7fd8c4" font-size="10.5">local by design</text>
    <text x="66" y="538" fill="#33404f" font-size="11">MIT · node 20+ · mcp sdk + clipboardy · no telemetry, no cloud, no key</text>
    <text x="916" y="538" fill="#33404f" font-size="11" text-anchor="end">github.com/Olivia-y-l/clipboard-mcp</text>
  </g>
</svg>`;

mkdirSync('docs', { recursive: true });
writeFileSync('docs/demo.svg', svg);
console.log('wrote docs/demo.svg', svg.length);
