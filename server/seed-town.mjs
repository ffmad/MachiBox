import fs from 'node:fs';
import path from 'node:path';
import { parseKamiExcel } from './kami-excel.mjs';
import {
  getAppSpec,
  provisionApp,
  approveAndPublishApp,
  updateRecord,
  queryRecords,
} from './app-runtime.mjs';
import { ensureTownDbSeeded } from './town-db.mjs';
import { DEFAULT_TOWN_PRESET } from './town-presets.mjs';

/**
 * Real-Geography Municipal Sandbox & SQLite Database Seeder
 * Default Town: ニセコ町 (Niseko Town, Hokkaido, JIS 01395-1, Pop. 5,061 — Demo Sandbox)
 *
 * Idempotently seeds 3 real, security-hardened, Ringi-approved local SQLite apps
 * under data/apps/<slug>/ grounded in real Niseko districts, landmarks, Google Maps links,
 * and local field photos — with 100% synthetic resident records (zero real PII!).
 */

export const TOWN_PROFILE = {
  ...DEFAULT_TOWN_PRESET,
  staffCount: 6,
  mayorOfficeJa: 'ニセコ町役場 総務・企画環境課（デモ環境）',
  mayorOfficeEn: 'Niseko Town Hall (Demo Sandbox)',
};

const NISEKO_DISTRICT_MAP = [
  '富士見地区（役場周辺）',
  '本通・中央通',
  '元町・ニセコ駅前',
  '有島地区',
  '曽我・アンヌプリ',
  '近藤・羊蹄山麓',
];

export function ensureSakuragawaTownSeeded() {
  ensureTownDbSeeded();
  if (process.env.MACHIBOX_SKIP_SEED === '1') return [];
  const seeded = [];

  // 1. Niseko Evacuation-Assistance Roster (Real Kami-Excel -> SQLite, 20 My Numbers stripped locally)
  if (!getAppSpec('hinan-meibo')) {
    const sampleFile = path.resolve(process.cwd(), 'sample-data/hinan-yoshien-meibo-kami-excel.xlsx');
    if (fs.existsSync(sampleFile)) {
      const parsed = parseKamiExcel(fs.readFileSync(sampleFile), 'hinan-yoshien-meibo-kami-excel.xlsx');
      const fields = parsed.columns.map((c, idx) => {
        let publicVisibility = 'public';
        if (c.pii === 'phone' || c.pii === 'name' || c.pii === 'email') publicVisibility = 'masked';
        else if (c.pii === 'address' || c.pii === 'postal') publicVisibility = 'district_only';
        else if (c.pii === 'birthdate' || c.pii === 'sensitive_health') publicVisibility = 'clerk_only';
        return {
          slug: c.slug,
          label: c.label,
          type: c.type || 'text',
          pii: c.pii || 'none',
          publicVisibility,
          required: idx === 0 || c.slug === 'district',
        };
      });
      fields.push({
        slug: 'evacuation_status',
        label: '安否・避難状況',
        type: 'select',
        options: ['未確認', '支援向かい中', '避難完了', '要緊急支援'],
        pii: 'none',
        publicVisibility: 'public',
        required: false,
      });

      // Localize synthetic districts cleanly to real Niseko neighborhoods while preserving synthetic names/phones/dates
      const districtSlug = fields.find((f) => f.slug === 'district')?.slug;
      const addrSlug = fields.find((f) => f.pii === 'address')?.slug;
      const postalSlug = fields.find((f) => f.pii === 'postal')?.slug;
      const localizedRows = parsed.rows.map((r, i) => {
        const next = { ...r };
        const nd = NISEKO_DISTRICT_MAP[i % NISEKO_DISTRICT_MAP.length];
        if (districtSlug) next[districtSlug] = nd;
        if (addrSlug && next[addrSlug]) {
          const area = nd.replace(/（.*）/, '');
          next[addrSlug] = `北海道虻田郡ニセコ町字${area.split('・')[0]}${10 + i * 3}番地${(i % 4) + 1}`;
        }
        if (postalSlug && next[postalSlug]) {
          next[postalSlug] = `048-15${String(10 + (i % 50)).padStart(2, '0')}`;
        }
        return next;
      });

      provisionApp({
        spec: {
          slug: 'hinan-meibo',
          version: 1,
          titleJa: 'ニセコ町 避難行動要支援者名簿',
          titleEn: 'Niseko Evacuation-Assistance Roster',
          departmentJa: '防災・町民生活課',
          departmentEn: 'Disaster & Resident Welfare',
          theme: 'civic-paper',
          branding: {
            logoUrl: '/app-icons/evacuation.png',
            accentColor: '#B83227',
            taglineJa: '吹雪・停電時も手元で守る避難支援名簿',
            taglineEn: 'Offline field roster for winter & quake rescue',
          },
          ui: {
            appType: 'evacuation-command',
            heroSubtitleJa: '地区別の避難進捗と75歳以上の要支援者をひと目で把握',
            heroSubtitleEn: 'District rescue progress & 75+ senior cohort triage',
            primaryUnitJa: '名',
            ageThreshold: 75,
            completedStatus: '避難完了',
            urgentStatus: '要緊急支援',
            quickActionLabelJa: '避難完了にする',
            quickActionLabelEn: 'Mark Evacuated',
            highlightField: fields.find((f) => f.pii === 'sensitive_health')?.slug || null,
            showDistrictBoard: true,
          },
          primaryDisplayField: fields[0]?.slug || 'full_name',
          districtField: districtSlug || null,
          fields,
          security: {
            clerkPin: '2026',
            requirePinForFullRoster: true,
            maskPiiInPublic: true,
            enableAuditLog: true,
            enablePinRateLimit: true,
            blockMyNumber: true,
            lanOnlyDefault: true,
            offlinePwaEnabled: true,
            ringiGateRequired: true,
          },
          gbrainCitations: [
            '[[use-cases/01-evacuation-roster]]',
            '[[regulations/my-number-act]]',
            '[[regulations/appi-local-gov]]',
          ],
          answersSummary: { seeded: true },
        },
        rows: localizedRows,
        blockedColumns: parsed.blockedColumns,
        importStats: parsed.stats,
      });

      approveAndPublishApp('hinan-meibo', {
        approverName: '佐藤 健一（防災・町民生活課・課長）',
        ringiSummary: 'ニセコ町デモ環境 初期稼働アプリ（合成データ・マイナンバー20件ローカル除外・職員PIN保護済）',
      });
      const recs = queryRecords('hinan-meibo', { role: 'clerk', pin: '2026' }).records || [];
      const statusSamples = [
        [0, '避難完了'],
        [1, '支援向かい中'],
        [2, '避難完了'],
        [3, '要緊急支援'],
        [5, '支援向かい中'],
        [7, '避難完了'],
      ];
      for (const [i, st] of statusSamples) {
        if (recs[i]) {
          updateRecord('hinan-meibo', recs[i].id, { evacuation_status: st }, { pin: '2026' });
        }
      }
      seeded.push('hinan-meibo');
    }
  }

  // 2. Niseko Roads, Snow Patrol & Streetlight Repairs (with real local Niseko places & field photos!)
  if (!getAppSpec('road-repair')) {
    const fields = [
      { slug: 'location', label: '場所・目印', type: 'text', pii: 'none', publicVisibility: 'public', required: true },
      { slug: 'district', label: '地区', type: 'text', pii: 'none', publicVisibility: 'public', required: true },
      { slug: 'issue', label: '現場の状況・不具合', type: 'text', pii: 'none', publicVisibility: 'public', required: false },
      { slug: 'photo_url', label: '現場写真', type: 'photo', pii: 'none', publicVisibility: 'public', required: false },
      { slug: 'reporter_name', label: '通報者氏名', type: 'text', pii: 'name', publicVisibility: 'masked', required: false },
      { slug: 'reporter_phone', label: '連絡先', type: 'tel', pii: 'phone', publicVisibility: 'masked', required: false },
      {
        slug: 'evacuation_status',
        label: '対応状況',
        type: 'select',
        options: ['受付済', '現場確認中', '対応完了'],
        pii: 'none',
        publicVisibility: 'public',
        required: false,
      },
    ];
    const rows = [
      {
        location: '道道66号 富士見通学路（ニセコ町役場北側）',
        district: '富士見地区（役場周辺）',
        issue: '吹きだまりによる歩道狭小・早朝除雪および凍結砂散布が必要',
        photo_url: '/town/field-snow-road.jpg',
        reporter_name: '中村 浩',
        reporter_phone: '090-1200-4411',
        evacuation_status: '現場確認中',
      },
      {
        location: '道の駅ニセコビュープラザ 入口交差点 街灯14号',
        district: '元町・ニセコ駅前',
        issue: 'LED街灯の点滅（夕方の横断歩道が見えづらい）',
        photo_url: '/town/niseko-station.jpg',
        reporter_name: '木村 美咲',
        reporter_phone: '080-2300-5522',
        evacuation_status: '受付済',
      },
      {
        location: '有島記念館前 公園歩道・外灯',
        district: '有島地区',
        issue: '落ち葉・雪解け水による側溝詰まりの点検',
        photo_url: '/town/field-park-flowers.jpg',
        reporter_name: '林 健太',
        reporter_phone: '090-3400-6633',
        evacuation_status: '受付済',
      },
      {
        location: 'ニセコ大橋 北詰 カーブミラー',
        district: '本通・中央通',
        issue: '強風による角度ずれ（要調整）',
        photo_url: '',
        reporter_name: '松本 洋子',
        reporter_phone: '070-4500-7744',
        evacuation_status: '対応完了',
      },
      {
        location: '曽我・アンヌプリ連絡道 退避帯',
        district: '曽我・アンヌプリ',
        issue: '融雪剤ボックス補充およびポール破損確認',
        photo_url: '',
        reporter_name: '斉藤 健',
        reporter_phone: '090-6100-9912',
        evacuation_status: '現場確認中',
      },
    ];

    provisionApp({
      spec: {
        slug: 'road-repair',
        version: 1,
        titleJa: 'ニセコ町 道路・除雪・街灯台帳',
        titleEn: 'Niseko Roads, Snow & Streetlights',
        departmentJa: '建設・除雪管理課',
        departmentEn: 'Public Works & Snow Control',
        theme: 'civic-paper',
        branding: {
          logoUrl: '/app-icons/roads.png',
          accentColor: '#1E4268',
          taglineJa: '現場写真と地図リンクで1タップ共有',
          taglineEn: '1-tap field log with photos & map links',
        },
        ui: {
          appType: 'field-dispatch',
          heroSubtitleJa: '町道・街灯・除雪の現場写真と地区別の対応状況を即共有',
          heroSubtitleEn: 'Field photos, map pins & live public works progress',
          primaryUnitJa: '件',
          completedStatus: '対応完了',
          quickActionLabelJa: '対応完了にする',
          quickActionLabelEn: 'Mark Resolved',
          highlightField: 'issue',
          showDistrictBoard: true,
        },
        primaryDisplayField: 'location',
        districtField: 'district',
        fields,
        security: {
          clerkPin: '2026',
          requirePinForFullRoster: true,
          maskPiiInPublic: true,
          enableAuditLog: true,
          enablePinRateLimit: true,
          blockMyNumber: true,
          lanOnlyDefault: true,
          offlinePwaEnabled: true,
          ringiGateRequired: true,
        },
        gbrainCitations: ['[[use-cases/02-road-park-311]]', '[[use-cases/11-snow-removal-dispatch]]'],
        answersSummary: { seeded: true },
      },
      rows,
      blockedColumns: [],
      importStats: { filename: 'niseko-road-snow.seeded', totalRows: rows.length },
    });

    approveAndPublishApp('road-repair', {
      approverName: '佐藤 健一（防災・町民生活課・課長）',
      ringiSummary: 'ニセコ町デモ環境 初期稼働アプリ（現場写真ローカル保存・通報者連絡先マスク有効）',
    });
    seeded.push('road-repair');
  }

  // 3. Niseko Community Center & Town Vehicle Booking (Real Niseko facilities!)
  if (!getAppSpec('niseko-facilities')) {
    const fields = [
      { slug: 'facility_name', label: '施設・車両名', type: 'text', pii: 'none', publicVisibility: 'public', required: true },
      { slug: 'district', label: 'エリア', type: 'text', pii: 'none', publicVisibility: 'public', required: true },
      { slug: 'next_slot', label: '直近の利用予定', type: 'text', pii: 'none', publicVisibility: 'public', required: false },
      { slug: 'capacity_note', label: '定員・設備メモ', type: 'text', pii: 'none', publicVisibility: 'public', required: false },
      { slug: 'contact_name', label: '利用責任者', type: 'text', pii: 'name', publicVisibility: 'masked', required: false },
      { slug: 'contact_phone', label: '連絡先', type: 'tel', pii: 'phone', publicVisibility: 'masked', required: false },
      {
        slug: 'evacuation_status',
        label: '利用状況',
        type: 'select',
        options: ['予約可', '利用中', '点検・清掃中'],
        pii: 'none',
        publicVisibility: 'public',
        required: false,
      },
    ];
    const rows = [
      { facility_name: 'ニセコ町民センター 大ホール', district: '富士見地区（役場周辺）', next_slot: '明日 10:00〜12:00（住民まちづくり懇談会）', capacity_note: '120名・プロジェクター／同時通訳ブース可', contact_name: '小林 節子', contact_phone: '090-5100-8811', evacuation_status: '予約可' },
      { facility_name: 'あそぶっく（ニセコ町図書館）学習室', district: '富士見地区（役場周辺）', next_slot: '本日 14:00〜16:00（読み聞かせ準備）', capacity_note: '24席・Wi-Fi・床暖房あり', contact_name: '渡辺 勇', contact_phone: '080-5200-8822', evacuation_status: '利用中' },
      { facility_name: 'ニセコ中央倉庫群 多目的スペース', district: '元町・ニセコ駅前', next_slot: '土曜 09:00〜15:00（冬のマルシェ設営）', capacity_note: '歴史的石造倉庫・ストーブ完備', contact_name: '伊藤 恵美', contact_phone: '090-5300-8833', evacuation_status: '予約可' },
      { facility_name: '公用車 4WD福祉ワゴン（1号車）', district: '富士見地区（役場周辺）', next_slot: '明日 08:30〜14:00（倶知安厚生病院送迎）', capacity_note: '冬タイヤ・車椅子リフト付', contact_name: '加藤 隆', contact_phone: '080-5400-8844', evacuation_status: '予約可' },
      { facility_name: '公用車 除雪パトロール軽トラ（2号車）', district: '本通・中央通', next_slot: '本日 道路巡回出動中', capacity_note: '4WD・凍結防止剤・スコップ積載', contact_name: '山本 誠', contact_phone: '090-5500-8855', evacuation_status: '利用中' },
      { facility_name: '有島記念館 地域会議室', district: '有島地区', next_slot: '日曜 13:00〜16:00 空き', capacity_note: '18名・羊蹄山眺望コーナー併設', contact_name: '吉田 弘', contact_phone: '070-5600-8866', evacuation_status: '予約可' },
    ];

    provisionApp({
      spec: {
        slug: 'niseko-facilities',
        version: 1,
        titleJa: 'ニセコ町 町民センター・公用車予約',
        titleEn: 'Niseko Community Center & Fleet',
        departmentJa: '総務・企画環境課',
        departmentEn: 'General Affairs & Planning',
        theme: 'warm-town',
        branding: {
          logoUrl: '/app-icons/facilities.png',
          accentColor: '#6B4F3B',
          taglineJa: '町民センター・倉庫群・4WD公用車の予約管理',
          taglineEn: 'Calm booking for Niseko halls & 4WD town vehicles',
        },
        ui: {
          appType: 'booking-board',
          heroSubtitleJa: '町民センター・倉庫群・4WD公用車の空き状況をリアルタイム表示',
          heroSubtitleEn: 'Live room & 4WD fleet availability board',
          primaryUnitJa: '施設',
          completedStatus: '予約可',
          quickActionLabelJa: '利用中 / 予約可を切替',
          quickActionLabelEn: 'Toggle Availability',
          highlightField: 'next_slot',
          showDistrictBoard: true,
        },
        primaryDisplayField: 'facility_name',
        districtField: 'district',
        fields,
        security: {
          clerkPin: '2026',
          requirePinForFullRoster: true,
          maskPiiInPublic: true,
          enableAuditLog: true,
          enablePinRateLimit: true,
          blockMyNumber: true,
          lanOnlyDefault: true,
          offlinePwaEnabled: true,
          ringiGateRequired: true,
        },
        gbrainCitations: ['[[use-cases/12-facility-public-vehicle-booking]]'],
        answersSummary: { seeded: true },
      },
      rows,
      blockedColumns: [],
      importStats: { filename: 'niseko-facilities.seeded', totalRows: rows.length },
    });
    approveAndPublishApp('niseko-facilities', {
      approverName: '渡辺 久美（総務・企画環境課・課長）',
      ringiSummary: 'ニセコ町デモ環境 初期稼働アプリ（責任者連絡先マスク有効）',
    });
    seeded.push('niseko-facilities');
  }

  return seeded;
}

export const ensureTownAppsSeeded = ensureSakuragawaTownSeeded;
