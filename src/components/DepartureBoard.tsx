import { useEffect, useState } from 'react';
import { Clock, Play, Square, Volume2, VolumeX } from 'lucide-react';
import {
  formatRemainingCountdown,
  parseJstDateTimeMs,
  type BilogSchedule,
} from '../lib/bilogSchedule';
import { SCHEDULE_DATA, type BoardCategory, type ScheduleItem } from '../lib/portalData';
import type { FavoriteLine } from '../lib/csmProfileSchema';

type FilterType = 'ALL' | BoardCategory;

interface DepartureBoardProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectTrack: (tab: FavoriteLine) => void;
  onFilterSound: () => void;
  schedule: BilogSchedule | null;
  broadcastText: string | null;
  isBroadcasting: boolean;
  onTriggerBilogApproach: () => void;
  onStopBroadcast: () => void;
}

const FILTER_OPTIONS: { value: FilterType; label: string; colorClass: string }[] = [
  { value: 'ALL', label: 'すべて', colorClass: 'text-slate-100' },
  { value: 'WEB', label: 'WEB', colorClass: 'text-white' },
  { value: '物販', label: '物販', colorClass: 'text-led-green' },
  { value: 'アカウント', label: 'アカウント', colorClass: 'text-led-cyan' },
  { value: 'サービス', label: 'サービス', colorClass: 'text-sky-300' },
];

export function DepartureBoard({
  soundEnabled,
  onToggleSound,
  onSelectTrack,
  onFilterSound,
  schedule,
  broadcastText,
  isBroadcasting,
  onTriggerBilogApproach,
  onStopBroadcast,
}: DepartureBoardProps) {
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [clockText, setClockText] = useState('--:--:--');
  const [countdown, setCountdown] = useState<string | null>(null);

  useEffect(() => {
    const targetMs =
      schedule && schedule.enabled
        ? parseJstDateTimeMs(schedule.publishDate, schedule.publishTime)
        : null;

    const update = () => {
      const now = new Date();
      const h = String(now.getHours()).padStart(2, '0');
      const m = String(now.getMinutes()).padStart(2, '0');
      const s = String(now.getSeconds()).padStart(2, '0');
      setClockText(`${h}:${m}:${s}`);
      setCountdown(targetMs !== null ? formatRemainingCountdown(targetMs, now.getTime()) : null);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [schedule]);

  const rows: ScheduleItem[] =
    filter === 'ALL'
      ? SCHEDULE_DATA
      : SCHEDULE_DATA.filter((item) => item.type === filter);

  return (
    <section
      aria-label="CSM-Hub 案内板"
      className="led-board csm-leaf-lg border border-csm-cyan/30 p-5 md:p-7 font-dot relative overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between border-b border-slate-800/90 pb-3.5 mb-4 gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="flex items-center gap-2.5 text-led-orange text-glow-orange text-base md:text-lg font-bold tracking-wider">
            <span className="inline-flex items-center bg-white px-2.5 py-0 h-7 md:h-8 csm-leaf-sm shrink-0 overflow-hidden">
              <img
                src="/assets/aistudio/CSM-Hub____bc7a083d.png"
                alt="CSM-Hub"
                referrerPolicy="no-referrer"
                className="h-7 md:h-8 w-auto object-contain block"
              />
            </span>
            <span>路線案内</span>
          </h2>
          <span className="text-slate-500 text-xs font-chakra hidden sm:inline">
            · TERMINAL
          </span>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-900/90 rounded-lg border border-slate-800 font-sans">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onFilterSound();
                    setFilter(opt.value);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-slate-800 text-white shadow-sm'
                      : `${opt.colorClass} hover:bg-slate-800/60 opacity-85 hover:opacity-100`
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-3 py-1.5 rounded-lg tabular-nums">
            <Clock className="w-3.5 h-3.5 text-led-orange shrink-0" />
            <span className="font-clock text-sm text-led-orange text-glow-orange tracking-wider">
              {clockText}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? '接近放送・改札音をオフにする' : '接近放送・改札音をオンにする'}
            aria-label={soundEnabled ? '音響をミュート' : '音響を有効化'}
            className="bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white p-2 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-led-cyan" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[540px]">
          <thead>
            <tr className="text-slate-400 text-xs font-sans border-b border-slate-800/70">
              <th className="py-2 px-2.5 w-24 font-medium">のりば</th>
              <th className="py-2 px-2.5 w-28 font-medium">種別</th>
              <th className="py-2 px-3 w-40 font-medium">行先 / サービス</th>
              <th className="py-2 px-3 font-medium">案内</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50 text-sm tracking-wide">
            {rows.map((item) => (
              <tr
                key={item.track}
                onClick={() => onSelectTrack(item.tab)}
                className="hover:bg-slate-900/75 transition-colors cursor-pointer"
              >
                <td className="py-3 px-2.5 font-bold text-slate-200 whitespace-nowrap">
                  {item.track}
                </td>
                <td className={`py-3 px-2.5 font-bold whitespace-nowrap ${item.colorClass}`}>
                  {item.tab === 'bilog' ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-xs bg-black border border-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{item.type}</span>
                    </span>
                  ) : (
                    item.type
                  )}
                </td>
                <td className="py-3 px-3 text-white font-bold whitespace-nowrap">
                  {item.dest}
                </td>
                <td className="py-3 px-3 text-slate-300 font-sans text-xs md:text-sm truncate">
                  {item.tab === 'bilog' && schedule && schedule.enabled ? (
                    <>
                      次回{' '}
                      <span className="font-clock tabular-nums">{schedule.publishTime}</span>
                      {`：「${schedule.title}」`}
                    </>
                  ) : (
                    item.title
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bilog Pre-18:00 Approach Broadcast Bar */}
      <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className={`text-xs font-sans font-bold shrink-0 ${
              isBroadcasting ? 'text-led-cyan' : 'text-white'
            }`}
          >
            1番線 接近放送
          </span>
          <div className="overflow-hidden w-full relative min-w-0">
            {isBroadcasting && broadcastText ? (
              <div className="text-xs md:text-sm truncate text-led-cyan text-glow-cyan">
                {broadcastText}
              </div>
            ) : schedule && schedule.enabled ? (
              <div className="text-xs text-slate-200 font-sans truncate">
                {schedule.publishDate}{' '}
                <span className="font-clock tabular-nums">{schedule.publishTime}</span>
                {` 更新予定：「${schedule.title}」`}
                {countdown && (
                  <>
                    （<span className="font-clock tabular-nums">{countdown}</span>）
                  </>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-400 font-sans truncate">
                Bilog更新5分前（<span className="font-clock tabular-nums">17:55</span>頃）に接近放送が流れます
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 font-sans">
          {isBroadcasting ? (
            <button
              type="button"
              onClick={onStopBroadcast}
              aria-label="接近放送を停止"
              className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-red-950 border border-red-700 text-red-300 px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Square className="w-3 h-3" />
              <span>停止</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onTriggerBilogApproach}
              className="inline-flex items-center gap-1.5 bg-black hover:bg-neutral-800 border border-slate-600 text-white px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>試聴</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
