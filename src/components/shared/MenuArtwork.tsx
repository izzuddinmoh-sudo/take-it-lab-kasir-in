import type { MotifMenu } from '../../types/warkop';

interface MenuArtworkProps {
  motif: MotifMenu;
  label: string;
}

/**
 * Ilustrasi editorial minimalis 4:3 bernada keramik abu-abu muda yang serasi
 * dengan foto produk utama. Dipakai untuk menu tambahan dan fallback gambar.
 */
export function MenuArtwork({ motif, label }: MenuArtworkProps) {
  return (
    <div
      className="relative flex h-full w-full items-center justify-center bg-[#f5f5f5] overflow-hidden"
      role="img"
      aria-label={label}
    >
      <svg
        viewBox="0 0 400 300"
        className="h-full w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Bidang dinding dan meja abu-abu muda */}
        <rect width="400" height="300" fill="#f5f5f5" />
        <rect y="198" width="400" height="102" fill="#e5e5e5" />
        <line x1="0" y1="198" x2="400" y2="198" stroke="#d4d4d4" strokeWidth="1" />
        <ellipse cx="200" cy="236" rx="74" ry="12" fill="#a3a3a3" opacity="0.35" />

        {(motif === 'kopi_es' || motif === 'teh_tarik' || motif === 'jeruk_es') && (
          <g>
            {/* Gelas tinggi bening */}
            <path
              d="M158 76H242L233 226C232.6 232 227.6 236 221.6 236H178.4C172.4 236 167.4 232 167 226L158 76Z"
              fill="#ffffff"
              stroke="#1f2622"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Isi minuman sesuai motif */}
            <path
              d="M161.5 112H238.5L232 222C231.7 227 227.5 231 222.5 231H177.5C172.5 231 168.3 227 168 222L161.5 112Z"
              fill={
                motif === 'kopi_es'
                  ? '#7c4a27'
                  : motif === 'teh_tarik'
                  ? '#c48341'
                  : '#d98a1f'
              }
              opacity="0.88"
            />
            {motif === 'kopi_es' && (
              <>
                <path
                  d="M164.5 160H235.5L232 212H168L164.5 160Z"
                  fill="#efe5d8"
                  opacity="0.92"
                />
                <path
                  d="M167.5 208H232.5L232 222C231.7 227 227.5 231 222.5 231H177.5C172.5 231 168.3 227 168 222L167.5 208Z"
                  fill="#472812"
                />
              </>
            )}
            {motif === 'teh_tarik' && (
              <rect x="160.5" y="102" width="79" height="14" rx="5" fill="#f7f1e7" />
            )}
            {motif === 'jeruk_es' && (
              <circle cx="206" cy="148" r="18" fill="#f5b841" stroke="#b45309" strokeWidth="1.8" />
            )}
            {/* Es batu */}
            <rect x="176" y="118" width="22" height="22" rx="4" transform="rotate(-10 176 118)" fill="#ffffff" fillOpacity="0.45" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.2" />
            <rect x="202" y="122" width="20" height="20" rx="4" transform="rotate(12 202 122)" fill="#ffffff" fillOpacity="0.45" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.2" />
            {/* Aksen tatakan hitam monokrom */}
            <ellipse cx="200" cy="238" rx="52" ry="7" fill="#7c2d12" />
          </g>
        )}

        {(motif === 'kopi_panas' || motif === 'jahe_susu') && (
          <g>
            {/* Uap tipis */}
            <path d="M184 96C184 84 192 80 192 68" stroke="#6b756f" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M204 92C204 78 212 74 212 62" stroke="#6b756f" strokeWidth="1.8" strokeLinecap="round" />
            {/* Gagang cangkir */}
            <path d="M242 142H256C268 142 276 151 276 163C276 175 268 184 256 184H238" stroke="#1f2622" strokeWidth="2.4" strokeLinecap="round" />
            {/* Badan cangkir */}
            <path
              d="M150 120H244L236 208C235 218 226.5 225 216.5 225H177.5C167.5 225 159 218 158 208L150 120Z"
              fill={motif === 'kopi_panas' ? '#ffffff' : '#f7f4ee'}
              stroke="#1f2622"
              strokeWidth="2.2"
            />
            <ellipse
              cx="197"
              cy="120"
              rx="47"
              ry="10"
              fill={motif === 'kopi_panas' ? '#2c1b10' : '#d6b483'}
              stroke="#1f2622"
              strokeWidth="2.2"
            />
            {motif === 'jahe_susu' && (
              <ellipse cx="197" cy="120" rx="34" ry="5" fill="#ecd5b0" />
            )}
            {/* Lepek hitam monokrom */}
            <ellipse cx="197" cy="229" rx="76" ry="12" fill="#7c2d12" stroke="#431407" strokeWidth="2" />
            <ellipse cx="197" cy="227" rx="50" ry="6" fill="#9a3412" />
          </g>
        )}

        {(motif === 'mie_bowl' || motif === 'nasi_telur') && (
          <g>
            {/* Mangkuk keramik */}
            <path
              d="M116 146H284L272 204C267 222 251 234 232 234H168C149 234 133 222 128 204L116 146Z"
              fill="#ffffff"
              stroke="#1f2622"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Aksen garis hitam minimalis */}
            <path d="M124 166H276" stroke="#c2410c" strokeWidth="3" />
            {/* Isi mangkuk */}
            <ellipse
              cx="200"
              cy="146"
              rx="84"
              ry="20"
              fill={motif === 'mie_bowl' ? '#d9a452' : '#faf9f5'}
              stroke="#1f2622"
              strokeWidth="2.2"
            />
            {/* Telur mata sapi */}
            <ellipse cx="198" cy="144" rx="36" ry="11" fill="#ffffff" stroke="#d4d7d4" strokeWidth="1.5" />
            <ellipse cx="198" cy="143" rx="14" ry="6" fill="#d97706" />
            {/* Daun bawang / sawi */}
            <circle cx="242" cy="145" r="4.5" fill="#166534" />
            <circle cx="252" cy="149" r="3.5" fill="#166534" />
            <circle cx="152" cy="148" r="4" fill="#166534" />
            {/* Sumpit untuk mie */}
            {motif === 'mie_bowl' && (
              <>
                <line x1="222" y1="138" x2="298" y2="96" stroke="#5c4028" strokeWidth="4" strokeLinecap="round" />
                <line x1="228" y1="144" x2="306" y2="108" stroke="#755336" strokeWidth="4" strokeLinecap="round" />
              </>
            )}
          </g>
        )}

        {(motif === 'roti_bakar' || motif === 'pisang_goreng' || motif === 'kentang_sosis') && (
          <g>
            {/* Piring bundar */}
            <ellipse cx="200" cy="212" rx="96" ry="22" fill="#ffffff" stroke="#1f2622" strokeWidth="2.2" />
            <ellipse cx="200" cy="210" rx="70" ry="13" fill="#f5f6f4" />
            {motif === 'kentang_sosis' ? (
              <>
                {/* Stik kentang */}
                <rect x="148" y="138" width="12" height="66" rx="3" transform="rotate(-12 148 138)" fill="#e2a83b" stroke="#1f2622" strokeWidth="1.6" />
                <rect x="168" y="130" width="12" height="72" rx="3" transform="rotate(-4 168 130)" fill="#ebb64f" stroke="#1f2622" strokeWidth="1.6" />
                <rect x="188" y="134" width="12" height="68" rx="3" transform="rotate(6 188 134)" fill="#e2a83b" stroke="#1f2622" strokeWidth="1.6" />
                <rect x="208" y="138" width="12" height="64" rx="3" transform="rotate(14 208 138)" fill="#d6982b" stroke="#1f2622" strokeWidth="1.6" />
                {/* Sosis */}
                <rect x="220" y="170" width="44" height="18" rx="9" transform="rotate(-18 220 170)" fill="#a84332" stroke="#1f2622" strokeWidth="1.6" />
                {/* Mangkuk saus kecil */}
                <ellipse cx="244" cy="202" rx="18" ry="8" fill="#7c2d12" stroke="#431407" strokeWidth="1.5" />
                <ellipse cx="244" cy="201" rx="12" ry="4.5" fill="#b91c1c" />
              </>
            ) : motif === 'roti_bakar' ? (
              <>
                <rect x="140" y="170" width="120" height="32" rx="6" fill="#d99a4e" stroke="#1f2622" strokeWidth="2" />
                <rect x="146" y="160" width="108" height="14" rx="3" fill="#4f2d18" />
                <rect x="140" y="132" width="120" height="30" rx="6" fill="#e6b066" stroke="#1f2622" strokeWidth="2" />
              </>
            ) : (
              <>
                <ellipse cx="164" cy="192" rx="28" ry="14" transform="rotate(-12 164 192)" fill="#d9912b" stroke="#1f2622" strokeWidth="1.8" />
                <ellipse cx="200" cy="186" rx="30" ry="15" fill="#e4a440" stroke="#1f2622" strokeWidth="1.8" />
                <ellipse cx="236" cy="192" rx="28" ry="14" transform="rotate(12 236 192)" fill="#d9912b" stroke="#1f2622" strokeWidth="1.8" />
              </>
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
