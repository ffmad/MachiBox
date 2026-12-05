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

/**
 * Fictional Municipal Town Profile & Real SQLite Database Seeder
 * Town: 桜川町 (Sakuragawa Town, Pop. 8,420)
 *
 * Idempotently seeds 3 real, security-hardened, Ringi-approved local SQLite apps
 * under data/apps/<slug>/ so "Your Apps" immediately opens onto a living town hall
 * (without overwriting any existing user apps or edits!).
 *
 * Note: "city-plants-watering" is intentionally NOT pre-seeded so clerks/judges
 * can type "I need something to water my city's plants" and watch Machibako build
 * a brand-new 4th SQLite app live in seconds.
 */

export const TOWN_PROFILE = {
  slug: 'sakuragawa',
  nameJa: '桜川町',
  nameEn: 'Sakuragawa Town',
  prefectureJa: '長野県',
  prefectureEn: 'Nagano Pref.',
  population: 8420,
  staffCount: 48,
  sloganJa: '川と桜が寄り添う、静かな暮らし',
  sloganEn: 'A quiet riverside town of 8,420 residents',
  crestUrl: '/mascots/sakuragawa-crest.png',
  mayorOfficeJa: '桜川町役場 総務防災課',
  mayorOfficeEn: 'Sakuragawa Town Hall',
};

export function ensureSakuragawaTownSeeded() {
  ensureTownDbSeeded();
  if (process.env.MACHIBOX_SKIP_SEED === '1') return [];
  const seeded = [];

  // 1. Evacuation Assistance Roster (Real Kami-Excel -> SQLite, 20 My Numbers stripped)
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

      provisionApp({
        spec: {
          slug: 'hinan-meibo',
          version: 1,
          titleJa: '桜川町 避難行動要支援者名簿',
          titleEn: 'Sakuragawa Evacuation-Assistance Roster',
          departmentJa: '防災福祉課',
          departmentEn: 'Disaster & Welfare Division',
          theme: 'civic-paper',
          branding: {
            logoUrl: '/app-icons/evacuation.png',
            accentColor: '#B83227',
            taglineJa: '停電時も手元で守る避難支援名簿',
            taglineEn: 'Offline field roster for neighborhood rescue',
          },
          primaryDisplayField: fields[0]?.slug || 'full_name',
          districtField: fields.find((f) => f.slug === 'district')?.slug || null,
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
        rows: parsed.rows,
        blockedColumns: parsed.blockedColumns,
        importStats: parsed.stats,
      });

      approveAndPublishApp('hinan-meibo', {
        approverName: '佐藤 課長（防災福祉課）',
        ringiSummary: '桜川町 初期稼働アプリ（デモ用初期データ・マイナンバー除去＆職員PIN保護有効）',
      });
      // Realistic live drill state across a few rows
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

  // 2. Road & Streetlight Repair Ledger (Real Kami-Excel + Sakuragawa spots -> SQLite)
  if (!getAppSpec('road-repair')) {
    const sampleFile = path.resolve(process.cwd(), 'sample-data/road-repair-kami-excel.xlsx');
    let parsed = null;
    if (fs.existsSync(sampleFile)) {
      parsed = parseKamiExcel(fs.readFileSync(sampleFile), 'road-repair-kami-excel.xlsx');
    }
    const columns = parsed?.columns?.length
      ? parsed.columns
      : [
          { slug: 'location', label: '場所・目印', type: 'text', pii: 'none' },
          { slug: 'district', label: '地区', type: 'text', pii: 'none' },
          { slug: 'issue', label: '不具合の内容', type: 'text', pii: 'none' },
          { slug: 'reporter_name', label: '通報者氏名', type: 'text', pii: 'name' },
          { slug: 'reporter_phone', label: '連絡先', type: 'tel', pii: 'phone' },
        ];
    const fields = columns.map((c, idx) => {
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
        required: idx === 0,
      };
    });
    if (!fields.some((f) => f.slug === 'evacuation_status' || f.slug === 'status')) {
      fields.push({
        slug: 'evacuation_status',
        label: '修繕状況',
        type: 'select',
        options: ['受付済', '現場確認中', '修繕完了'],
        pii: 'none',
        publicVisibility: 'public',
        required: false,
      });
    }
    const rows = parsed?.rows?.length
      ? parsed.rows
      : [
          { location: '桜川橋 北詰 街灯14号', district: '川原地区', issue: 'LED点滅・夜間暗がり', reporter_name: '中村 浩', reporter_phone: '090-1200-4411' },
          { location: '朝日台小学校 通学路カーブミラー', district: '朝日台', issue: '角度ずれ（強風後）', reporter_name: '木村 美咲', reporter_phone: '080-2300-5522' },
          { location: '桜川駅前 駐輪場入口の舗装', district: '駅前地区', issue: 'アスファルトひび割れ・水たまり', reporter_name: '林 健太', reporter_phone: '090-3400-6633' },
          { location: '山手町 3丁目 側溝グレーチング', district: '山手町', issue: 'ガタつき・異音', reporter_name: '松本 洋子', reporter_phone: '070-4500-7744' },
        ];

    provisionApp({
      spec: {
        slug: 'road-repair',
        version: 1,
        titleJa: '桜川町 道路・街灯補修台帳',
        titleEn: 'Sakuragawa Road & Streetlight Repairs',
        departmentJa: '建設管理課',
        departmentEn: 'Public Works Division',
        theme: 'civic-paper',
        branding: {
          logoUrl: '/app-icons/roads.png',
          accentColor: '#1E4268',
          taglineJa: '現場から1タップで進む修繕台帳',
          taglineEn: '1-tap field log for streetlights & roads',
        },
        primaryDisplayField: fields[0]?.slug || 'location',
        districtField: fields.find((f) => f.slug === 'district')?.slug || null,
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
        gbrainCitations: ['[[use-cases/02-road-streetlight-repair]]'],
        answersSummary: { seeded: true },
      },
      rows,
      blockedColumns: parsed?.blockedColumns || [],
      importStats: parsed?.stats || { filename: 'road-repair-seeded', totalRows: rows.length },
    });

    approveAndPublishApp('road-repair', {
      approverName: '佐藤 課長（総務防災課）',
      ringiSummary: '桜川町 初期稼働アプリ（デモ用初期データ・通報者連絡先マスク有効）',
    });
    const recs = queryRecords('road-repair', { role: 'clerk', pin: '2026' }).records || [];
    if (recs[0]) updateRecord('road-repair', recs[0].id, { evacuation_status: '現場確認中' }, { pin: '2026' });
    if (recs[1]) updateRecord('road-repair', recs[1].id, { evacuation_status: '修繕完了' }, { pin: '2026' });
    seeded.push('road-repair');
  }

  // 3. Sakuragawa Community Hall & Official Vehicle Booking (Prompt-built example in real SQLite)
  if (!getAppSpec('sakuragawa-facilities')) {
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
      { facility_name: '桜川中央公民館 第1和室', district: '桜川一丁目', next_slot: '明日 10:00〜12:00（俳句会）', capacity_note: '24名・お茶道具あり', contact_name: '小林 節子', contact_phone: '090-5100-8811', evacuation_status: '予約可' },
      { facility_name: '川原地区集会所 多目的室', district: '川原地区', next_slot: '本日 14:00〜16:00（民生委員会）', capacity_note: '40名・プロジェクター可', contact_name: '渡辺 勇', contact_phone: '080-5200-8822', evacuation_status: '利用中' },
      { facility_name: '朝日台 学習図書コーナー', district: '朝日台', next_slot: '本日 17:00まで開放中', capacity_note: '16席・Wi-Fiあり', contact_name: '伊藤 恵美', contact_phone: '090-5300-8833', evacuation_status: '予約可' },
      { facility_name: '公用車 福祉ワゴン（1号車）', district: '役場本庁舎', next_slot: '明日 09:00〜15:00（健診送迎）', capacity_note: '車椅子リフト付・AT', contact_name: '加藤 隆', contact_phone: '080-5400-8844', evacuation_status: '予約可' },
      { facility_name: '公用車 軽トラック（資材用）', district: '役場本庁舎', next_slot: '本日 現場パトロール使用中', capacity_note: '4WD・スコップ積載', contact_name: '山本 誠', contact_phone: '090-5500-8855', evacuation_status: '利用中' },
      { facility_name: '桜川体育館 会議室B', district: '山手町', next_slot: '土曜 09:00〜12:00 空き', capacity_note: '18名・エアコン整備済', contact_name: '吉田 弘', contact_phone: '070-5600-8866', evacuation_status: '予約可' },
    ];

    provisionApp({
      spec: {
        slug: 'sakuragawa-facilities',
        version: 1,
        titleJa: '桜川町 公民館・公用車予約',
        titleEn: 'Sakuragawa Hall & Vehicle Booking',
        departmentJa: '総務管財課',
        departmentEn: 'General Affairs Division',
        theme: 'warm-town',
        branding: {
          logoUrl: '/app-icons/facilities.png',
          accentColor: '#6B4F3B',
          taglineJa: '公民館と公用車のすっきり予約管理',
          taglineEn: 'Calm booking for halls & town vehicles',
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
      importStats: { filename: 'sakuragawa-facilities.seeded', totalRows: rows.length },
    });
    approveAndPublishApp('sakuragawa-facilities', {
      approverName: '佐藤 課長（総務防災課）',
      ringiSummary: '桜川町 初期稼働アプリ（デモ用初期データ・責任者連絡先マスク有効）',
    });
    seeded.push('sakuragawa-facilities');
  }

  return seeded;
}
