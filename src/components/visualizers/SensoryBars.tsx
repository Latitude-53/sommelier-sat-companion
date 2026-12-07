import type { ProfileAxis } from '@/engine/structuralProfile';
import type { PalateOverrides } from '@/types/tasting';
import { T } from '@/lib/tr';

/**
 * Печатная лента (v15 → v17): чёрные бары на белом для печатного листа
 * и формальных экспортов — школьный порядок осей, градации не нужны,
 * только числа. Экранная визуализация профиля с v17 — «Кольцо баланса»
 * (RingGauge) со строками расчёта; лента и «Полнота профиля» с экрана
 * убраны (полнота читается из формы кольца).
 *
 * v24 «по ощущениям»: если у оси есть личная цифра дегустатора — бар рисует
 * ощущение, тонкая риска — расчёт машины, в колонке значения оба числа;
 * легенда поясняет риску (только когда ощущения есть).
 */

const pct = (v: number): number => Math.min(10, Math.max(0, v)) * 10;

/** Печатная лента: чёрные бары на белом, градации не нужны — только числа. */
export function SensoryBarsPrint({ axes, overrides = {} }: { axes: ProfileAxis[]; overrides?: PalateOverrides }) {
  const cell: React.CSSProperties = { display: 'grid', gridTemplateColumns: '96px 1fr 58px', gap: 9, alignItems: 'center', padding: '4.5px 0' };
  const anyFeel = Object.keys(overrides).length > 0;
  return (
    <div style={{ width: 286 }}>
      {axes.map((a) => {
        const assessed = a.contributions.length > 0;
        const feel = overrides[a.key];
        const hasFeel = typeof feel === 'number';
        return (
          <div key={a.key} style={cell}>
            <span style={{ fontSize: 10.5, fontWeight: 600, color: assessed || hasFeel ? '#1d1a15' : '#999' }}>{T(a.label)}</span>
            <span
              style={{
                position: 'relative',
                display: 'block',
                height: 9,
                borderRadius: 999,
                border: assessed || hasFeel ? '1px solid #b9b2a0' : '1px dashed #b9b2a0',
                background: assessed || hasFeel ? '#f3efe6' : 'transparent',
              }}
            >
              {(assessed || hasFeel) && (
                <span
                  style={{ position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 999, background: '#1d1a15', opacity: 0.82, width: `${pct(hasFeel ? (feel as number) : a.value)}%` }}
                />
              )}
              {/* v24: риска расчёта машины поверх барa ощущения */}
              {hasFeel && assessed && (
                <span
                  style={{ position: 'absolute', top: -2, bottom: -2, left: `calc(${pct(a.value)}% - 1px)`, width: 2, borderRadius: 1, background: '#1d1a15', opacity: 0.55 }}
                  aria-hidden
                />
              )}
            </span>
            <span style={{ textAlign: 'right', fontSize: 10.5, color: assessed || hasFeel ? '#1d1a15' : '#999', fontStyle: assessed || hasFeel ? 'normal' : 'italic', lineHeight: 1.25 }}>
              {hasFeel ? (
                <>
                  <b>{(feel as number).toFixed(1)}</b>
                  {assessed && <i style={{ display: 'block', fontSize: 8.5, color: '#999', fontStyle: 'normal' }}>{T('расчёт')} {a.value.toFixed(1)}</i>}
                </>
              ) : assessed ? (
                a.value.toFixed(1)
              ) : (
                T('н/о')
              )}
            </span>
          </div>
        );
      })}
      {anyFeel && (
        <p style={{ fontSize: 8.5, color: '#999', marginTop: 4 }}>
          {T('жирная цифра — по ощущениям, риска — расчёт движка')}
        </p>
      )}
    </div>
  );
}
