export default function Cover() {
  return (
    <svg className="demo-art" viewBox="0 0 640 360" aria-hidden="true">
      <defs>
        <linearGradient id="dusk" x2=".18" y2="1">
          <stop stopColor="#201249" />
          <stop offset=".3" stopColor="#7f4cae" />
          <stop offset=".52" stopColor="#ef7794" />
          <stop offset=".67" stopColor="#ffca87" />
          <stop offset="1" stopColor="#904889" />
        </linearGradient>
        <radialGradient id="glow">
          <stop stopColor="#ffe9a3" />
          <stop offset=".3" stopColor="#ffad5d" stopOpacity=".68" />
          <stop offset="1" stopColor="#fb9696" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="water" x2="0" y2="1">
          <stop stopColor="#ed9c96" />
          <stop offset=".59" stopColor="#9859a0" />
          <stop offset="1" stopColor="#453370" />
        </linearGradient>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency=".66" numOctaves="2" stitchTiles="stitch" />
        </filter>
        <g id="pines" fill="currentColor">
          <path d="M0 0 8-20H5L12-34H9L16-48 23-34H20L27-20H24L32 0Z" />
          <path d="M19 0 29-18H25L32-32 39-18H35L44 0Z" />
        </g>
        <g id="pole" stroke="#1c1737" fill="none">
          <path strokeWidth="7" d="M0 0V265" />
          <path strokeWidth="4" d="M-29 11H30M-26 34H24M-21 3V9M15 2V9M-10 3V9M25 3V11" />
          <path strokeWidth="2" d="M-24 12L0 31 26 12M-24 36 0 50 20 36" />
        </g>
        <g id="scene">
          <path fill="url(#dusk)" d="M0 0H640V360H0Z" />
          <circle cx="391" cy="195" r="213" fill="url(#glow)" />
          <circle cx="391" cy="195" r="52" fill="#ffefb8" />
          <path
            fill="#44326d"
            opacity=".55"
            d="M0 71q19-30 44-21 19-40 48-12 29-7 38 23 29-4 43 11l61 6H0ZM460 99q42-13 69-10 4-22 30-17 12-29 28-21 8-34 53-31v89H420Z"
          />
          <path
            fill="#f6a6b1"
            opacity=".7"
            d="m0 103 266 16-67 2-109-7-90-2zm379-5 261-32v13L496 90zm-111 53 187 21-30 1-154-17zm81-11 201-15-110 14zm-35 42 83 8-91-4zm122 9 183-36-43 19z"
          />
          {Array.from({ length: 45 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 143) % 639}
              cy={(i + 7) ** 3 % 107}
              r={i % 4 === 0 ? 1.1 : 0.6}
              fill="white"
              opacity=".68"
            />
          ))}
          <path fill="#985786" d="M0 158 127 175l91 38 27-20 64 34 30-7 56 22 79-38 11 7 54-39 101 56v60H0Z" />
          <path fill="#5e4281" d="m0 147 78 29 51 4 125 48 43-2 48 24H0Zm640 5-56 21-46 36-27-3-86 40H640Z" />
          <path fill="url(#water)" d="M0 237H640V360H0Z" />
          <path
            fill="#ffdda4"
            d="M350 238h84l-60 4 31 3-44 4 70 5-82 3 56 5-30 5 49 4-97 6 80 5-24 5 66 11-117-10 44-5-62-6 83-6-45-5 28-5-58-4 60-5-34-4 19-5z"
          />
          <path
            stroke="#ffc1bf"
            strokeWidth="2"
            d="M176 241h98m37 1h29m87 4h25m-227 4h59m-16 5h37m-95 10h142m61-3h115m-109 17h69m-189 5h54"
          />
          <path
            fill="#36295d"
            d="M0 169l52 14 100 35 96 22 38 6-118 10 65 17-135 34L0 292zm640-8-75 44-46 7-57 33 74 6-93 23 197 13z"
          />
          <g stroke="#301f47" strokeWidth="2" fill="none">
            <path d="M282 144q7 0 10 5 2-7 10-8m-52-2q9-2 13 4 1-6 9-6m33 19q4-1 7 3 3-4 6-4" />
          </g>
          <g color="#272142">
            {Array.from({ length: 15 }, (_, i) => (
              <use
                key={i}
                href="#pines"
                transform={`translate(${485 + i * 13} ${247 - i * 2}) scale(${0.42 + ((i * 5) % 7) / 9})`}
              />
            ))}
          </g>
          <path fill="#231b3f" d="M0 200l157 49 90 45H0Zm640 13-76 20-34 46H640Z" />
          <use href="#pole" x="103" y="68" />
          <use href="#pole" transform="translate(201 162) scale(.6)" />
          <g stroke="#1c1737" fill="none">
            <path
              strokeWidth="2.5"
              d="M0 35 83 75Q298 157 640 1M0 28 119 72Q327 174 640 39M0 81 83 101Q270 189 640 86"
            />
            <path
              strokeWidth="1.8"
              d="M0 61 92 73Q251 197 640 59M0 84 125 100Q227 208 640 92M83 72q40 76 111 95l128 134M124 77q46 77 86 90l138 138"
            />
          </g>
          <path fill="#17152d" d="M0 219 99 271l131 23 91 26 319-35v75H0Z" />
          <g fill="#15132e">
            <path d="M0 235 205 269 640 246v10l-429 21L0 247Zm0 42 215 17L640 272v5l-425 22L0 286Z" />
            {Array.from({ length: 9 }, (_, i) => (
              <rect key={i} x={i * 87 - 24} y={i < 2 ? 240 : 271 - i * 3} width="8" height="77" />
            ))}
          </g>
        </g>
      </defs>
      <use href="#scene" />
      <path fill="#fff" filter="url(#grain)" opacity=".11" d="M0 0H640V360H0Z" />
    </svg>
  );
}
