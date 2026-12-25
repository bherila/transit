/** A westbound streetcar with the bay behind it. */
export function BayArt() {
  return (
    <svg viewBox="0 0 620 390" aria-hidden="true" className="bay-art">
      <defs>
        <linearGradient id="bay-sky" x2="0" y2="1">
          <stop stopColor="#a9d9da" />
          <stop offset="1" stopColor="#ffecc6" />
        </linearGradient>
        <linearGradient id="bay-glass" x2="0.2" y2="1">
          <stop stopColor="#13272e" />
          <stop offset="1" stopColor="#34616a" />
        </linearGradient>
        <linearGradient id="bay-paint">
          <stop stopColor="#c13122" />
          <stop offset=".12" stopColor="#ef4526" />
          <stop offset=".74" stopColor="#f14a26" />
          <stop offset="1" stopColor="#ca3020" />
        </linearGradient>
      </defs>

      {/* Morning over the headlands. */}
      <path fill="url(#bay-sky)" d="M0 0h620v242H0z" />
      <circle cx="441" cy="86" r="66" fill="#ffbc32" />
      <circle cx="441" cy="86" r="57" fill="#ffcc44" />
      <g fill="#fff5d8">
        <path d="M-5 55h40q8-11 24-10 19-27 53-14 15 5 20 16 18-7 35 6h42l12 3H-5zM111 66h86l-12 3h-64zM210 97h30q5-7 14-6 13-21 36-9 6 3 10 10 14-2 19 4h33l10 2H204z" />
        <path d="M394 85h101q7-9 19-8 7-17 31-18 22 0 29 14 9-5 19 1 7-9 29-12v26H418zM365 94h64l-10 2h-57zM509 38h82l-9 3h-58z" />
      </g>
      <g fill="none" stroke="#24515b" strokeWidth="2" strokeLinecap="round">
        <path d="M193 68q8-1 12 5 4-8 13-8m9-12q5 0 8 4 3-6 8-6m-68 34q5 0 8 4 3-5 9-5" />
      </g>
      <path fill="#88b6ad" d="M0 152l55 7 52-15q30-7 52-1l79 27 59-10 70 10 55-9 68 8 76-25 54 5v76H0z" />
      <path fill="#518a85" d="M0 133l30 12 35 22 25 6 20 16 68-22 36 9 44 23 192-2 170-25v61H0z" />
      <path fill="#245961" d="M0 163l28 7 26 16 19 4 34 22H0z" />
      <g fill="#629b9b">
        <path d="M442 196v-55h18v-18h15v17h13v-32h17v38h17v-23h15v21h8v-32h10v-8h10v8h9v25h14v-15h11v-11h21v85z" />
        <path d="M516 144l14-62 14 62z" />
      </g>
      <path fill="#386c73" d="M483 194v-46h11v-16h11v19h17v-16h9v25h15v-28h7v-10h16v27h7V98q0-11 11-11t11 11v35h11v-18h11v95z" />
      <path fill="#fff0c9" d="M518 141l12-59v59zm61-9V97q0-6 5-7v42zm-24 2v-10h5v10zm-62-6v-18h4v18z" />
      <path fill="#17494e" d="M503 201l51-42 14 2 23-13 12 1 17-12v103H503z" />

      {/* Bay, suspension bridge and the opening between its towers. */}
      <path fill="#419ca4" d="M0 211h620v129H0z" />
      <path fill="#73c1bd" d="M0 217h240v12l-170 9H0zm0 34l191-10-57 12L0 266zm0 25l151-15L0 297z" />
      <g fill="#fff3d5">
        <path d="M0 220h42l-10 2H0zm81 5h48l-19 2H81zm42 6h53l-26 2h-27zm-108 7h72l-24 2H26zm73 8h49l-13 2H84zm-91 13h36l-13 2H0zm70 8h95l-36 3H63zm-56 12h42l-19 2H11zm90 0h45l-19 2H95z" />
        <path d="M50 261l27-37v34zm31-2v-28l12 26z" />
      </g>
      <path fill="#18424c" d="M46 263l51-4-8 6-32 2z" />
      <g stroke="#bd4427" fill="none">
        <path strokeWidth="3" d="M-8 134Q30 117 67 50q85 168 207 75M-8 144Q41 118 109 53q79 161 180 73" />
        <path d="M3 128v58m14-67v67m15-82v82m16-104v104m79-101v104m15-82v83m15-65v67m14-54v54m14-45v46m13-40v40m13-37v37m13-36v37m13-39v39m13-41v41" />
      </g>
      <path fill="#903523" d="M0 181l257 10v7L0 192z" />
      <path fill="#e96132" d="M0 179l257 11v3L0 184z" />
      <path fill="#bd3f26" fillRule="evenodd" d="M59 215l6-173h7v10l31 3V46h7l8 169h-15l-1-20H75v20zm15-153v13l27 3V65zm1 23v18l26 2V87zm0 28v24l27 1v-23zm0 34v33l27 2v-34z" />
      <path fill="#fc7842" d="M65 42l-6 173h6l4-173zm38 4l6 169h5l-8-169zM72 53l31 3v3l-31-3zm2 23l28 2v3l-28-2zm0 28l29 2v3l-29-2zm0 33l29 1v3l-29-1z" />
      <path fill="#20474a" d="M51 205h29v10H51zm47 0h26v10H98z" />

      {/* Tracks, shadows and overhead wires. */}
      <path fill="#ffc86a" d="M0 312l620-79v157H0z" />
      <path fill="#e8a45d" d="M0 313l620-79v24L0 353z" />
      <path fill="#263941" d="M0 366l588-117 4 2L0 377zm177 24l443-133v4L210 390z" />
      <path fill="#fff4d4" d="M0 363l590-116v2L0 368zm165 27l455-134v2L180 390z" />
      <path fill="#7e492f" d="M51 341l180-30 367-44-216 85-201 8z" />
      <path fill="#151c21" d="M126 334l311-62 153-10-195 77-143 13z" />
      <g stroke="#192d35" fill="none">
        <path strokeWidth="1.5" d="M-4 114L620 5M0 125L620 13M314 0l288 40m-84-40l-15 32" />
        <path strokeWidth="4" d="M316 117L518 25m-179 93L531 31" />
        <path strokeWidth="5" d="M507 24l21-4m-8 12l22-4" />
      </g>

      {/* PCC car. */}
      <path fill="#151c21" d="M188 284l379-72-3 59-177 58-176 3z" />
      {([[390, 309, 24], [425, 299, 21], [519, 275, 16], [542, 268, 14]] as const).map(([x, y, r]) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={r * .82} ry={r} fill="#151c21" />
          <ellipse cx={x + 4} cy={y} rx={r * .45} ry={r * .68} fill="#536367" />
          <ellipse cx={x + 5} cy={y} rx={r * .23} ry={r * .42} fill="#1a292e" />
        </g>
      ))}
      <path fill="#171f22" d="M241 111l3-17 27-3 8-9 80-2 16 8 58 15 2 12z" />
      <path fill="#4b6468" d="M275 93l8-8 67-2 11 7zM364 85l10 9 44 11z" />
      <path fill="#fff1c8" stroke="#151c21" strokeWidth="4" strokeLinejoin="round" d="M166 169q1-43 29-56 24-13 107-18 39-2 64 5l179 53q27 8 28 30l2 72q-1 11-13 15l-227 66q-60 16-149-9-19-6-20-26z" />
      <path fill="#dcac77" d="M310 97q29-2 56 5l179 53q23 6 26 25l1 76-224 66 6-180q-1-34-44-45" />
      <path fill="#b13023" d="M346 222l226-2v37q-1 7-10 11l-219 64z" />
      <path fill="#f1582c" d="M351 228l222-4v8l-222 13z" />
      <path fill="#fce2ad" d="M348 253l224-16v5l-224 21z" />
      <path fill="#253639" d="M351 139l210 35q8 1 8 11v31l-219 2z" />
      {Array.from({ length: 8 }, (_, index) => {
        const x = 412 + 27 * index - .93 * index * index;
        const w = 22 - index * 1.85;
        const y = 153 + (x - 412) * .16;
        return (
          <g key={index}>
            <path d={`M${x} ${y}l${w} ${w * .15}V212h-${w}z`} fill="url(#bay-glass)" />
            <path d={`M${x} ${y}l${w} ${w * .15}L${x} ${y + w * 1.7}z`} fill="#5a8b8e" />
            <path d={`M${x - 3} ${y - 8}V219`} stroke="#efcd98" strokeWidth="4" />
          </g>
        );
      })}
      <path d="M352 141l49 9 2 150-50 14z" fill="#17282f" stroke="#101a1e" strokeWidth="3" />
      <path d="M360 150l16 3v61h-16zm22 4l17 3v56h-17z" fill="#54808a" />
      <path d="M360 220h16v80l-16 5zm22 0h17v72l-17 6z" fill="#374c4c" />
      <path d="M361 161l14 3-14 27zm22 7l15 3-15 21z" fill="#93bfbb" />
      <path d="M379 150v155m-25-177l210 42" stroke="#73382b" strokeWidth="2" />

      <path fill="#6f251f" stroke="#7e3025" strokeWidth="2" d="M415 281l46-8m-46 12 46-9m-46 13 46-10m-46 14 46-11" />
      <path fill="none" stroke="#4b251f" strokeWidth="2" d="M477 250v38l29-9v-33m-72 7v19" />
      <path fill="#fad9a2" d="M481 253l9-1v3l-9 1z" />
      <path fill="#161f24" d="M353 317l29-8q13-14 29-9l10-3q11-12 23-6l58-16q12-11 19-7l14-3q9-8 16-4l17-3-2 10-214 64z" />
      <path fill="none" stroke="#67757a" strokeWidth="5" d="M387 312q2 19 13 11m23-22q1 18 12 10m77-34q1 12 8 8m17-15q1 11 8 7" />
      {/* Front, windscreen, headlight and chrome. */}
      <path fill="url(#bay-paint)" d="M168 220q91 9 183-1l1 102q-65 16-165-2-18-5-19-25z" />
      <path fill="#fff1cb" d="M169 236q88 11 182-1v12q-100 30-182 0z" />
      <path fill="#992c21" d="M169 270q85 18 182-1v5q-96 21-182 0z" />
      <path fill="#232b2e" stroke="#efb669" strokeWidth="3" d="M186 135q1-13 13-15l107-10q18-1 21 14l2 14-144 9z" />
      <text x="257" y="135" textAnchor="middle" transform="rotate(-4 257 135)" fill="#fff3c1" fontFamily="Helvetica Neue, Arial, sans-serif" fontWeight="800" fontSize="19" letterSpacing="1.5">F MARKET</text>
      <path fill="url(#bay-glass)" stroke="#18282c" strokeWidth="5" d="M178 169q0-12 12-13l131-9q15-1 17 13l3 48q0 5-7 6-77 8-151 2-7 0-7-8z" />
      <path fill="#72abad" d="M183 173q0-12 9-12l55-4-57 48h-8zm79-17l53-4-52 45z" />
      <path fill="#9ac6bf" d="M184 175l16-15 18-1-35 33zm80-7l14-13 14-1-28 26z" />
      <path fill="#16252a" d="M287 214q0-15 12-21-9-2-9-14l-5-4q21-13 32 0l-3 8q-1 8-6 10 20 5 19 19z" />
      <path d="M254 151l1 68" stroke="#ffebbd" strokeWidth="6" />
      <path d="M193 208l42-22m35 23l48-18" stroke="#101b20" strokeWidth="3" />
      <path d="M173 304q75 22 169 0m-162 9q78 21 159 0" stroke="#8e2d20" strokeWidth="3" fill="none" />
      <path d="M165 306q79 31 189 4v13q-90 30-189-1z" fill="#233339" stroke="#151c21" strokeWidth="3" />
      <path d="M167 308q79 29 185 4" stroke="#f7dcaa" strokeWidth="4" fill="none" />
      <circle cx="255" cy="271" r="24" fill="#ad3321" />
      <circle cx="255" cy="266" r="20" fill="#f7d7a4" stroke="#1a272c" strokeWidth="4" />
      <circle cx="255" cy="266" r="14" fill="#ffce4d" />
      <circle cx="251" cy="262" r="10" fill="#fff9df" />
      {[193, 319].map((x) => <circle key={x} cx={x} cy="273" r="7" fill="#ffc044" stroke="#592d24" strokeWidth="3" />)}
    </svg>
  );
}
