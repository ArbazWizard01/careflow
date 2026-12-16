import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';

export function GET() {
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: 96,
        color: '#102E35',
        backgroundColor: '#F0F7F6',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 36 }}>
        <svg width="96" height="96" viewBox="0 0 40 40">
          <rect width="40" height="40" rx="10" fill="#115E59" />
          <path
            d="M10 21h6l3-8 4 15 3-7h4"
            fill="none"
            stroke="#CCFBF1"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div style={{ fontSize: 88, fontWeight: 700 }}>CareFlow</div>
      </div>
      <div style={{ marginTop: 42, fontSize: 42, color: '#115E59' }}>
        Healthcare, connected around you.
      </div>
      <div style={{ marginTop: 30, fontSize: 26 }}>
        Appointments, doctor schedules and care records
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
